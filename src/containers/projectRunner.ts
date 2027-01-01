import { ProjectEnvironment, ProjectRunData, ProjectRunResult } from "codedex-shared/contracts";

import { MB, NODE_IMAGE, PANDAS_IMAGE, SANDBOX_DISK_MB } from "../utils/constants";
import ensureImage from "./ensureImage";
import { OUT_OF_HEAP } from "./javaScriptExecutor";
import Sandbox, { CommandResult } from "./sandbox";

const TIMEOUT_MS = 10000; // of one test, and of the program
const MEMORY_MB = 512;
const MAX_TEXT = 4000;
/** Comes before what a runner says about a test. What the code of the user prints is in front of it. */
const MARK = "\u001e";

// Names with a dot in front can't be files of a user
const NODE_RUNNER = `
import { writeSync } from "node:fs";
import { relative } from "node:path";
const say = (result) => writeSync(2, ${JSON.stringify(MARK)} + JSON.stringify(result));
const describe = (error) => {
    const place = String(error?.stack).split("\\n").map(line => line.match(/file:\\/\\/([^)]+):(\\d+):\\d+/)).find(found => found && !/\\/\\.codedex|node_modules/.test(found[1]));
    return (error instanceof Error ? (error.code === "ERR_ASSERTION" ? error.message : error.name + ": " + error.message) : "Thrown: " + String(error))
        .replaceAll("file://" + process.cwd() + "/", "").replaceAll(process.cwd() + "/", "") + (place ? " (line " + place[2] + " of " + relative(process.cwd(), place[1]) + ")" : "");
};
const fail = (error) => { say({ isPassed: false, message: describe(error) }); process.exit(1); };
process.on("uncaughtException", fail);
process.on("unhandledRejection", fail);
// Something that nobody will ever answer ends the process without an error
process.on("exit", (code) => { if(code === 13) say({ isPassed: false, message: "The test waits for something that never comes" }); });
try {
    await import("./.codedex-test.mjs");
    say({ isPassed: true, message: "" });
    process.exit(0); // also if a server still listens
} catch (error) { fail(error); }
`;

const PYTHON_RUNNER = `
import json, os, runpy, sys, traceback
def say(is_passed, message):
    sys.stdout.flush()
    sys.stderr.flush()
    os.write(2, (${JSON.stringify(MARK)} + json.dumps({"isPassed": is_passed, "message": message})).encode())
    os._exit(0 if is_passed else 1)
def describe(error):
    frames = traceback.extract_tb(error.__traceback__)
    name = lambda frame: os.path.relpath(frame.filename)
    own = [frame for frame in frames if not name(frame).startswith((".", "<"))]
    text = str(error)
    if isinstance(error, AssertionError):
        text = text or "This isn't true: " + str(frames[-1].line)
    else:
        text = type(error).__name__ + (": " + text if text else "")
    return text.replace(os.getcwd() + "/", "") + (f" (line {own[-1].lineno} of {name(own[-1])})" if own else "")
try:
    runpy.run_path(".codedex-test.py", run_name="test")
except BaseException as error:
    say(False, describe(error))
say(True, "")
`;

type Environment = { image: string, ending: string, runner: string, command: string[] };
const ENVIRONMENTS: Record<ProjectEnvironment, Environment> = {
    node: { image: NODE_IMAGE, ending: "mjs", runner: NODE_RUNNER, command: ["node", "--no-warnings", "--max-old-space-size-percentage=70"] },
    // The one for Pandas: that of the problems imports things by itself, which a project should not rely on
    python: { image: PANDAS_IMAGE, ending: "py", runner: PYTHON_RUNNER, command: ["python3", "-B"] },
};

/** In a new copy of the folder each time, so that no test sees what another one has left behind. */
const IN_COPY = 'rm -rf work && cp -r project work && { [ -z "$1" ] || cp -r "$1/." work; } && cd work && shift && exec timeout -s KILL "$0" "$@"';

/** Runs the tests of a milestone, each in a process of its own, or the program. */
export default async function runProject({ environment, files, setup, tests, command }: ProjectRunData) : Promise<Omit<ProjectRunResult, "runId">> {
    const { image, ending, runner, command: interpreter } = ENVIRONMENTS[environment];
    await ensureImage(image);

    const all: Record<string, string> = {};
    for(const [path, text] of Object.entries(files)) all[`project/${path}`] = text;
    tests.forEach(({ code }, i) => {
        all[`tests/${i}/.codedex-test.${ending}`] = `${setup}\n${code}`;
        all[`tests/${i}/.codedex-run.${ending}`] = runner;
    });

    let sandbox: Sandbox | undefined;
    const open = async () => {
        const lifetime = Math.ceil((tests.length + 1) * (TIMEOUT_MS + 5000) / 1000) + 30;
        sandbox = await Sandbox.start(image, lifetime, SANDBOX_DISK_MB * 2);
        await sandbox.writeFiles(all);
        await sandbox.setMemoryLimit(MEMORY_MB * MB);
        return sandbox;
    };
    const run = async (folder: string, command: string[]) => {
        const box = sandbox ?? await open();
        const killedBefore = await box.oomKillCount();
        const result = await box.run(["sh", "-c", IN_COPY, String(TIMEOUT_MS / 1000), folder, ...command], TIMEOUT_MS + 5000);
        const wasStopped = result.exitCode === null;
        const isOutOfMemory = !wasStopped && result.exitCode !== 0 && await box.oomKillCount() > killedBefore;
        if(wasStopped) {
            // The container is gone. The next test gets a new one
            await box.destroy();
            sandbox = undefined;
        }
        return { ...result, reason: reasonOf(result, isOutOfMemory) };
    };

    try {
        if(command) {
            const { stdout, stderr, exitCode, timeMs, reason } = await run("", command);
            return { status: "DONE", message: "", tests: [], program: { output: cut(stdout), errors: cut(stderr), exitCode, timeMs, message: reason } };
        }
        const results = [];
        for(const i of tests.keys()) {
            const { stdout, stderr, timeMs, reason } = await run(`tests/${i}`, [...interpreter, `.codedex-run.${ending}`]);
            const at = stderr.lastIndexOf(MARK);
            const { isPassed, message } = readResult(at < 0 ? "" : stderr.slice(at + 1));
            const printed = [stdout, at < 0 ? stderr : stderr.slice(0, at)].filter(text => text.trim()).join("\n");
            results.push({ isPassed: isPassed && !reason, message: cut(reason || message), output: cut(printed), timeMs });
        }
        return { status: "DONE", message: "", tests: results };
    } finally {
        await sandbox?.destroy();
    }
}

function reasonOf({ stderr, exitCode, timeMs, outputExceeded, timedOut }: CommandResult, isOutOfMemory: boolean) : string {
    if(outputExceeded) return "It printed more than 1 MB, so it was stopped.";
    if(isOutOfMemory || (exitCode !== 0 && stderr.includes(OUT_OF_HEAP))) return `It needed more than ${MEMORY_MB} MB of memory, so it was stopped.`;
    if(timedOut || (exitCode === 137 && timeMs >= TIMEOUT_MS)) return `It took more than ${TIMEOUT_MS / 1000} seconds, so it was stopped.`;
    return "";
}

/** Without a result, the code of the user has ended the process. */
function readResult(text: string) : { isPassed: boolean, message: string } {
    try {
        const { isPassed, message } = JSON.parse(text);
        return { isPassed: isPassed === true, message: String(message) };
    } catch {
        return { isPassed: false, message: "The program ended before the test was over. Does something call exit?" };
    }
}

function cut(text: string) : string {
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n… (${text.length - MAX_TEXT} more characters)` : text;
}
