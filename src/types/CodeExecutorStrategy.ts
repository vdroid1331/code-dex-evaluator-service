import { Checker, Limits, Progress, RunCase, SolutionPosition, TestCase, Verdict } from "codedex-shared/contracts";

/** A program, and how to judge it. */
export type Source = {
    code: string,
    solutionPosition?: SolutionPosition,
    checker: Checker,
    limits: Limits
};

export type ExecutionResponse = {
    verdict: Verdict,
    passed: number,
    total: number,
    timeMs: number, // slowest test, including the overhead of starting the process
    memoryKb?: number, // the most that any test needed, if all were passed
    message: string
};

/** `outputs` has one for each test, if none of them went wrong. */
export type OutputsResponse = ExecutionResponse & { outputs?: string[] };

/** What a program printed for one input, or what went wrong. */
export type EachResult = { output: string, error?: undefined } | { output?: undefined, error: string };

/** `results` has one for each input, if the program compiles. */
export type EachResponse = { compileErrors: string } | { compileErrors?: undefined, results: EachResult[], slowestMs: number };

export type RunResponse = {
    status: "DONE" | "CE",
    message: string,
    cases: RunCase[]
};

export type OnProgress = (progress: Progress) => void;

export default interface CodeExecutorStrategy {
    judge(source: Source, testCases: TestCase[], onProgress: OnProgress) : Promise<ExecutionResponse>;
    collectOutputs(source: Source, testCases: TestCase[]) : Promise<OutputsResponse>;
    collectEach(source: Source, inputs: string[]) : Promise<EachResponse>;
    run(source: Source, cases: { input: string, output?: string }[], onProgress: OnProgress) : Promise<RunResponse>;
}
