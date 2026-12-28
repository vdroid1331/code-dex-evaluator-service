import evaluationQueue from "../queues/evaluationQueue";
import { ExecutionResponse } from "../types/CodeExecutorStrategy";

export type EvaluationPayload = ExecutionResponse & { submissionId: string, userId: string };

export default async function(payload: EvaluationPayload) {
    await evaluationQueue.add("EvaluationJob", payload, {
        jobId: payload.submissionId, // a repeated result for the same submission is ignored
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { count: 1000 },
    });
}
