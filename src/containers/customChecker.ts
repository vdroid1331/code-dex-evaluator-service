import { Answer, OutputChecker } from "../utils/checker";
import { MB, PYTHON_IMAGE } from "../utils/constants";
import ensureImage from "./ensureImage";
import Sandbox from "./sandbox";

const CHECK_TIMEOUT_MS = 10000;
const WRONG = 10; // any other exit code but 0 means that the checker itself failed

const RUNNER = `import json, sys
from checker import check
sys.exit(0 if check(**json.load(sys.stdin)) else ${WRONG})
`;

/**
 * Runs the checker of a problem that has several right answers: Python code that defines
 * check(input, expected, actual). It has a sandbox of its own, so submissions never see
 * the expected outputs.
 */
export default class CustomChecker implements OutputChecker {
    private sandbox?: Promise<Sandbox>;

    constructor(private readonly code: string, private readonly tests: number) {}

    private async start() : Promise<Sandbox> {
        await ensureImage(PYTHON_IMAGE);
        const lifetimeSeconds = 60 + this.tests * 30;
        const sandbox = await Sandbox.start(PYTHON_IMAGE, lifetimeSeconds);
        try {
            await sandbox.setMemoryLimit(256 * MB);
            await sandbox.writeFiles({ "checker.py": this.code, "runner.py": RUNNER });
        } catch (error) {
            await sandbox.destroy();
            throw error;
        }
        return sandbox;
    }

    async isCorrect({ input, output }: Answer, actual: string) : Promise<boolean> {
        this.sandbox ??= this.start(); // only once a program has finished
        const sandbox = await this.sandbox;
        const result = await sandbox.run(["python3", "runner.py"], CHECK_TIMEOUT_MS, JSON.stringify({ input, expected: output, actual }));
        if(result.exitCode === 0) return true;
        if(result.exitCode === WRONG) return false;
        throw new Error(`The checker of this problem failed: ${result.timedOut ? "it took too long" : result.stderr.slice(-1000)}`);
    }

    async close() : Promise<void> {
        // If it could not start, there is nothing to remove
        await this.sandbox?.then(sandbox => sandbox.destroy(), () => {});
    }
}
