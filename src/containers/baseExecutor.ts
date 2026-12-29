import { RunCase, TestCase } from "codedex-shared/contracts";

import CodeExecutorStrategy, { EachResponse, EachResult, ExecutionResponse, OnProgress, OutputsResponse, RunResponse, Source } from "../types/CodeExecutorStrategy";
import createChecker from "../utils/checker";
import { MAX_ERROR_LENGTH, MAX_MESSAGE_LENGTH, MAX_RUN_TEXT_LENGTH, RUN_TIMEOUT_MS } from "../utils/constants";
import toSolutionLines from "../utils/sourceLines";
import Program, { LanguageConfig, RunOutcome } from "./program";

/** Judges and runs programs. Subclasses only describe their language. */
export default abstract class BaseExecutor implements CodeExecutorStrategy {
    protected abstract readonly language: LanguageConfig;

    /** Compiles a submission once, then runs it on each test case until one fails. */
    async judge(source: Source, testCases: TestCase[], onProgress: OnProgress) : Promise<ExecutionResponse> {
        const checker = createChecker(source.checker, testCases.length);
        try {
            return await this.runTests(source, testCases, onProgress, (testCase, output) => checker.isCorrect(testCase, output));
        } finally {
            await checker.close();
        }
    }

    /** Takes what the program prints as the right outputs. */
    async collectOutputs(source: Source, testCases: TestCase[]) : Promise<OutputsResponse> {
        const outputs: string[] = [];
        const result = await this.runTests(source, testCases, () => {}, (_, output) => outputs.push(output.trimEnd()) > 0);
        return result.verdict === "AC" ? { ...result, outputs } : result;
    }

    private async runTests(
        source: Source, testCases: TestCase[], onProgress: OnProgress, isCorrect: (testCase: TestCase, output: string) => boolean | Promise<boolean>
    ) : Promise<ExecutionResponse> {
        const total = testCases.length;
        const program = await Program.start(this.language, source.limits.timeMs ?? RUN_TIMEOUT_MS, total);

        try {
            onProgress({ stage: "compiling" });
            const errors = await program.compile(source.code, source.limits);
            if(errors !== null) {
                return { verdict: "CE", passed: 0, total, timeMs: 0, message: this.explain(errors, source).slice(0, MAX_MESSAGE_LENGTH) };
            }

            let slowest = 0;
            for(const [index, testCase] of testCases.entries()) {
                onProgress({ stage: "running", test: index + 1, total });
                const outcome = await program.run(testCase.input);
                slowest = Math.max(slowest, outcome.timeMs);

                const verdict = outcome.failure ?? (await isCorrect(testCase, outcome.stdout) ? "AC" : "WA");
                if(verdict !== "AC") {
                    const message = describeFailure({ ...outcome, stderr: this.explain(outcome.stderr, source) }, testCase, index + 1);
                    return { verdict, passed: index, total, timeMs: slowest, message };
                }
            }
            return { verdict: "AC", passed: total, total, timeMs: slowest, memoryKb: await program.peakMemoryKb(), message: "" };
        } finally {
            await program.destroy();
        }
    }

    /** Like collectOutputs, but an input that fails doesn't stop the others. */
    async collectEach(source: Source, inputs: string[]) : Promise<EachResponse> {
        const results: EachResult[] = [];
        let slowestMs = 0;
        // A run that has to be stopped takes its sandbox with it, so the rest gets a new one
        while(results.length < inputs.length) {
            const program = await Program.start(this.language, source.limits.timeMs ?? RUN_TIMEOUT_MS, inputs.length - results.length);
            try {
                const errors = await program.compile(source.code, source.limits);
                if(errors !== null) return { compileErrors: this.explain(errors, source).slice(0, MAX_MESSAGE_LENGTH) };
                let isStopped = false;
                while(!isStopped && results.length < inputs.length) {
                    const outcome = await program.run(inputs[results.length]);
                    isStopped = outcome.stopped;
                    slowestMs = Math.max(slowestMs, outcome.timeMs);
                    results.push(outcome.failure ? { error: this.describeError(outcome, source) } : { output: outcome.stdout.trimEnd() });
                }
            } finally {
                await program.destroy();
            }
        }
        return { results, slowestMs };
    }

    private describeError({ failure, outputExceeded, stderr }: RunOutcome, source: Source) : string {
        if(outputExceeded) return "Too much output";
        if(failure === "TLE") return "Time limit exceeded";
        if(failure === "MLE") return "Memory limit exceeded";
        return this.explain(stderr, source).trim().slice(-MAX_ERROR_LENGTH) || "It crashed";
    }

    /** Runs a program on every input and returns what it printed. */
    async run(source: Source, cases: { input: string, output?: string }[], onProgress: OnProgress) : Promise<RunResponse> {
        const program = await Program.start(this.language, source.limits.timeMs ?? RUN_TIMEOUT_MS, cases.length);
        const checker = createChecker(source.checker, cases.length);

        try {
            onProgress({ stage: "compiling" });
            const errors = await program.compile(source.code, source.limits);
            if(errors !== null) {
                return { status: "CE", message: this.explain(errors, source).slice(0, MAX_MESSAGE_LENGTH), cases: [] };
            }

            const results: RunCase[] = [];
            for(const [index, { input, output: expected }] of cases.entries()) {
                onProgress({ stage: "running", test: index + 1, total: cases.length });
                const outcome = await program.run(input);
                let verdict: RunCase["verdict"] = outcome.failure;
                if(!verdict && expected !== undefined) {
                    verdict = await checker.isCorrect({ input, output: expected }, outcome.stdout) ? "AC" : "WA";
                }
                results.push({
                    input: clip(input),
                    expected: expected === undefined ? undefined : clip(expected),
                    output: clip(outcome.stdout),
                    error: clip(outcome.outputExceeded ? "Too much output" : this.explain(outcome.stderr, source)),
                    verdict,
                    timeMs: outcome.timeMs,
                });
                if(outcome.stopped) break;
            }
            return { status: "DONE", message: "", cases: results };
        } finally {
            await Promise.all([program.destroy(), checker.close()]);
        }
    }

    private explain(errors: string, { solutionPosition }: Source) : string {
        return toSolutionLines(errors, this.language.sourceFile, this.language.solutionFile, solutionPosition);
    }
}

function clip(text: string) : string {
    return text.length > MAX_RUN_TEXT_LENGTH ? `${text.slice(0, MAX_RUN_TEXT_LENGTH)}\n… (cut off)` : text;
}

/** Program output is only shown for sample tests: it could print a hidden test's input. */
function describeFailure(outcome: RunOutcome, testCase: TestCase, testNumber: number) : string {
    if(outcome.outputExceeded) return `Too much output on test ${testNumber}`;
    if(!testCase.isSample) return `Failed on hidden test ${testNumber}`;

    const details = outcome.exitCode === 0
        ? `Input:\n${testCase.input}\n\nExpected:\n${testCase.output}\n\nYour output:\n${outcome.stdout}`
        : outcome.stderr;
    return `Failed on sample test ${testNumber}\n\n${details}`.trim().slice(0, MAX_MESSAGE_LENGTH);
}
