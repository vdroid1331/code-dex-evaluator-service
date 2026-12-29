import { Limits } from "codedex-shared/contracts";

import { COMPILE_TIMEOUT_MS, MB, RUN_MEMORY_MB } from "../utils/constants";
import ensureImage from "./ensureImage";
import { measured, peakOf, READ_RESULTS } from "./memoryMeter";
import Sandbox, { CommandResult } from "./sandbox";

/** How a language is compiled and run. */
export type LanguageConfig = {
    image: string,
    sourceFile: string,
    /** What error messages call the user's part of the source file. */
    solutionFile: string,
    compileCommand: string[],
    runCommand: string[],
    /** Found in stderr when the language runtime reports running out of memory by itself. */
    outOfMemoryError?: string,
    /** For slower languages: what the time limit of a problem is multiplied by. */
    timeFactor: number
};

export type RunOutcome = CommandResult & {
    /** Missing if the program finished by itself, without an error. */
    failure?: "TLE" | "MLE" | "RE",
    /** The program had to be stopped, and the sandbox with it: nothing else can run. */
    stopped: boolean
};

/** `wasKilled`: by the kernel, for using too much memory. */
export function failureOf(result: CommandResult, wasKilled: boolean, outOfMemoryError?: string) : RunOutcome["failure"] {
    const ranOutOfMemory = wasKilled || (outOfMemoryError !== undefined && result.stderr.includes(outOfMemoryError));
    // A language runtime can take so long to crash that it is stopped before it is done
    if(result.timedOut) return ranOutOfMemory ? "MLE" : "TLE";
    if(result.outputExceeded) return "RE";
    if(result.exitCode === 0) return undefined;
    return ranOutOfMemory ? "MLE" : "RE";
}

/** One program in its own sandbox: compiled once, then run any number of times. */
export default class Program {
    private oomKills = 0;

    private constructor(
        private readonly sandbox: Sandbox,
        private readonly language: LanguageConfig,
        private readonly timeoutMs: number
    ) {}

    static async start(language: LanguageConfig, timeLimitMs: number, runs: number) : Promise<Program> {
        const timeoutMs = timeLimitMs * language.timeFactor;
        // Longer than it can ever take: it only matters if this process crashes
        const lifetimeMs = COMPILE_TIMEOUT_MS + runs * (timeoutMs + 15000) + 30000;
        await ensureImage(language.image);
        return new Program(await Sandbox.start(language.image, Math.ceil(lifetimeMs / 1000)), language, timeoutMs);
    }

    /** Returns the compiler's errors, or null if there are none. */
    async compile(code: string, { memoryMb = RUN_MEMORY_MB }: Limits) : Promise<string | null> {
        const { sourceFile, compileCommand } = this.language;
        await this.sandbox.writeFiles({ [sourceFile]: code });
        const compiled = await this.sandbox.run(compileCommand, COMPILE_TIMEOUT_MS);
        if(compiled.timedOut) return "Compilation took too long";
        if(compiled.exitCode !== 0) return compiled.stderr || compiled.stdout || "Compilation failed";

        // The compiler may itself have hit its limit, so only count kills from here on
        this.oomKills = await this.sandbox.oomKillCount();
        await this.sandbox.setMemoryLimit(memoryMb * MB);
        return null;
    }

    async run(input: string) : Promise<RunOutcome> {
        const result = await this.sandbox.run(measured(this.language.runCommand), this.timeoutMs, input);
        const stopped = result.timedOut || result.outputExceeded;
        return { ...result, stopped, failure: await this.findFailure(result) };
    }

    /** The most memory that any run so far needed. Only a statistic, so it can be missing. */
    async peakMemoryKb() : Promise<number | undefined> {
        return peakOf((await this.sandbox.run(READ_RESULTS, 5000)).stdout);
    }

    private async findFailure(result: CommandResult) : Promise<RunOutcome["failure"]> {
        const oomKills = result.exitCode ? await this.sandbox.oomKillCount() : this.oomKills;
        const wasKilled = oomKills > this.oomKills;
        this.oomKills = oomKills;
        return failureOf(result, wasKilled, this.language.outOfMemoryError);
    }

    destroy() : Promise<void> {
        return this.sandbox.destroy();
    }
}
