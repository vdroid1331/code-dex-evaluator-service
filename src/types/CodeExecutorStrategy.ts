import { SolutionPosition } from "../utils/sourceLines";
import { TestCase } from "./submissionPayload";

// Keep in sync with the Submission model in codedex-submission-service
export type Verdict = "AC" | "WA" | "TLE" | "MLE" | "RE" | "CE" | "IE";

export type ExecutionResponse = {
    verdict: Verdict,
    passed: number,
    total: number,
    timeMs: number, // slowest test, including the overhead of starting the process
    message: string
};

export type Progress = { stage: "compiling" } | { stage: "running", test: number, total: number };

export type OnProgress = (progress: Progress) => void;

export default interface CodeExecutorStrategy {
    execute(
        code: string,
        testCases: TestCase[],
        onProgress: OnProgress,
        solutionPosition?: SolutionPosition
    ) : Promise<ExecutionResponse>;
}
