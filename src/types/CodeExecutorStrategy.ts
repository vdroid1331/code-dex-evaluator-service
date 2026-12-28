import { Progress, SolutionPosition, TestCase, Verdict } from "codedex-shared/contracts";

export type ExecutionResponse = {
    verdict: Verdict,
    passed: number,
    total: number,
    timeMs: number, // slowest test, including the overhead of starting the process
    message: string
};

export type OnProgress = (progress: Progress) => void;

export default interface CodeExecutorStrategy {
    execute(
        code: string,
        testCases: TestCase[],
        onProgress: OnProgress,
        solutionPosition?: SolutionPosition
    ) : Promise<ExecutionResponse>;
}
