import CodeExecutorStrategy, { ExecutionResponse, OnProgress, Verdict } from "../types/CodeExecutorStrategy";
import { TestCase } from "../types/submissionPayload";
import isCorrect from "../utils/checker";
import { COMPILE_TIMEOUT_MS, MAX_MESSAGE_LENGTH, RUN_MEMORY_BYTES, RUN_TIMEOUT_MS } from "../utils/constants";
import toSolutionLines, { SolutionPosition } from "../utils/sourceLines";
import ensureImage from "./pullImage";
import Sandbox, { CommandResult } from "./sandbox";

const INPUT_FILE = "input.txt";

/**
 * Compiles a submission once, then runs it on each test case until one fails.
 * Subclasses only describe their language.
 */
export default abstract class BaseExecutor implements CodeExecutorStrategy {
    protected abstract readonly image: string;
    protected abstract readonly sourceFile: string;

    /** What error messages call the user's part of the source file. */
    protected abstract readonly solutionFile: string;

    protected abstract readonly compileCommand: string[];
    protected abstract readonly runCommand: string[];

    /** Found in stderr when the language runtime reports running out of memory by itself. */
    protected abstract readonly outOfMemoryError: string;

    protected readonly runTimeoutMs: number = RUN_TIMEOUT_MS;

    async execute(code: string, testCases: TestCase[], onProgress: OnProgress, solutionPosition?: SolutionPosition) : Promise<ExecutionResponse> {
        const explain = (errors: string) => toSolutionLines(errors, this.sourceFile, this.solutionFile, solutionPosition);
        const total = testCases.length;
        await ensureImage(this.image);

        const lifetimeMs = COMPILE_TIMEOUT_MS + total * (this.runTimeoutMs + 5000) + 30000;
        const sandbox = await Sandbox.start(this.image, Math.ceil(lifetimeMs / 1000));

        try {
            onProgress({ stage: "compiling" });
            await sandbox.writeFiles({ [this.sourceFile]: code });
            const compiled = await sandbox.run(this.compileCommand, COMPILE_TIMEOUT_MS);
            if(compiled.exitCode !== 0) {
                const message = compiled.timedOut ? "Compilation took too long" : explain(compiled.stderr || compiled.stdout);
                return { verdict: "CE", passed: 0, total, timeMs: 0, message: message.slice(0, MAX_MESSAGE_LENGTH) };
            }

            // The compiler may itself have hit its limit, so only count kills from here on
            const oomKillsBefore = await sandbox.oomKillCount();
            await sandbox.setMemoryLimit(RUN_MEMORY_BYTES);

            let slowest = 0;
            for(const [index, testCase] of testCases.entries()) {
                onProgress({ stage: "running", test: index + 1, total });
                await sandbox.writeFiles({ [INPUT_FILE]: testCase.input });
                const result = await sandbox.run(
                    // A fixed script: the submission is never part of the command
                    ["sh", "-c", `exec "$@" < ${INPUT_FILE}`, "sh", ...this.runCommand],
                    this.runTimeoutMs
                );
                slowest = Math.max(slowest, result.timeMs);

                const verdict = await this.judge(result, testCase, sandbox, oomKillsBefore);
                if(verdict !== "AC") {
                    return {
                        verdict,
                        passed: index,
                        total,
                        timeMs: slowest,
                        message: describeFailure({ ...result, stderr: explain(result.stderr) }, testCase, index + 1),
                    };
                }
            }

            return { verdict: "AC", passed: total, total, timeMs: slowest, message: "" };
        } finally {
            await sandbox.destroy();
        }
    }

    private async judge(result: CommandResult, testCase: TestCase, sandbox: Sandbox, oomKillsBefore: number) : Promise<Verdict> {
        if(result.timedOut) return "TLE";
        if(result.outputExceeded) return "RE";
        if(result.exitCode !== 0) {
            if(result.stderr.includes(this.outOfMemoryError)) return "MLE";
            return await sandbox.oomKillCount() > oomKillsBefore ? "MLE" : "RE";
        }
        return isCorrect(result.stdout, testCase.output) ? "AC" : "WA";
    }
}

/** Program output is only shown for sample tests: it could print a hidden test's input. */
function describeFailure(result: CommandResult, testCase: TestCase, testNumber: number) : string {
    if(result.outputExceeded) return `Too much output on test ${testNumber}`;
    if(!testCase.isSample) return `Failed on hidden test ${testNumber}`;

    const details = result.exitCode === 0
        ? `Input:\n${testCase.input}\n\nExpected:\n${testCase.output}\n\nYour output:\n${result.stdout}`
        : result.stderr;
    return `Failed on sample test ${testNumber}\n\n${details}`.trim().slice(0, MAX_MESSAGE_LENGTH);
}
