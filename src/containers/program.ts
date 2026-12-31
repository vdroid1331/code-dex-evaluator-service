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
    /** Changes the source file, but not the numbers of its lines. */
    prepareCode?: (code: string) => string,
    /** Runs first, for what a program needs around it. If it fails, that is the fault of the judge. */
    startCommand?: string[],
    compileCommand: string[],
    runCommand: string[],
    /** Found in stderr when the language runtime reports running out of memory by itself. */
    outOfMemoryError?: string,
    /** For slower languages: what the time limit of a problem is multiplied by. */
    timeFactor: number,
    /** If its memory can't be measured. */
    hidesMemory?: boolean,
    /** On top of the limit of a problem, if something else runs beside the program. */
    extraMemoryMb?: number,
    /** If it needs more than the usual space for files. That is in memory, too. */
    diskMb?: number
};

export type RunOutcome = CommandResult & {
    /** Missing if the program finished by itself, without an error. */
    failure?: "TLE" | "MLE" | "RE",
    /** The program had to be stopped, and the sandbox with it: nothing else can run. */
    stopped: boolean
};

/** `wasKilled`: by the kernel, for using too much memory. */
export function failureOf(result: CommandResult, wasKilled: boolean, outOfMemoryError?: string) : RunOutcome["failure"] {
    // Java says the same when a program starts too many threads
    const reported = outOfMemoryError !== undefined && result.stderr.includes(outOfMemoryError) && !result.stderr.includes("unable to create native thread");
    const ranOutOfMemory = wasKilled || reported;
    // A language runtime can take so long to crash that it is stopped before it is done
    if(result.timedOut) return ranOutOfMemory ? "MLE" : "TLE";
    if(result.outputExceeded) return "RE";
    if(result.exitCode === 0) return undefined;
    return ranOutOfMemory ? "MLE" : "RE";
}

/** One program in its own sandbox: compiled once, then run any number of times. */
export default class Program {
    private oomKills = 0;
    private memoryMb = RUN_MEMORY_MB;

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
        const sandbox = await Sandbox.start(language.image, Math.ceil(lifetimeMs / 1000), language.diskMb);
        return new Program(sandbox, language, timeoutMs);
    }

    /** Returns the compiler's errors, or null if there are none. */
    async compile(code: string, { memoryMb = RUN_MEMORY_MB }: Limits) : Promise<string | null> {
        const { sourceFile, startCommand, prepareCode, compileCommand } = this.language;
        if(startCommand) {
            const { exitCode, stderr } = await this.sandbox.run(startCommand, COMPILE_TIMEOUT_MS);
            if(exitCode !== 0) throw new Error(`Could not prepare the sandbox: ${stderr}`);
        }
        await this.sandbox.writeFiles({ [sourceFile]: prepareCode?.(code) ?? code });
        const compiled = await this.sandbox.run(compileCommand, COMPILE_TIMEOUT_MS);
        if(compiled.timedOut) return "Compilation took too long";
        if(compiled.exitCode !== 0) return compiled.stderr || compiled.stdout || "Compilation failed";

        // The compiler may itself have hit its limit, so only count kills from here on
        this.oomKills = await this.sandbox.oomKillCount();
        await this.sandbox.setMemoryLimit((memoryMb + (this.language.extraMemoryMb ?? 0)) * MB);
        this.memoryMb = memoryMb;
        return null;
    }

    /** Those that a run really has, after the factor of the language. */
    get limits() : Required<Limits> {
        return { timeMs: this.timeoutMs, memoryMb: this.memoryMb };
    }

    async run(input: string) : Promise<RunOutcome> {
        const result = await this.sandbox.run(measured(this.language.runCommand), this.timeoutMs, input);
        const stopped = result.timedOut || result.outputExceeded;
        return { ...result, stopped, failure: await this.findFailure(result) };
    }

    /** The most memory that any run so far needed. Only a statistic, so it can be missing. */
    async peakMemoryKb() : Promise<number | undefined> {
        if(this.language.hidesMemory) return undefined;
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
