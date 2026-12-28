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
    message: string
};

export type RunResponse = {
    status: "DONE" | "CE",
    message: string,
    cases: RunCase[]
};

export type OnProgress = (progress: Progress) => void;

export default interface CodeExecutorStrategy {
    judge(source: Source, testCases: TestCase[], onProgress: OnProgress) : Promise<ExecutionResponse>;
    run(source: Source, cases: { input: string, output?: string }[], onProgress: OnProgress) : Promise<RunResponse>;
}
