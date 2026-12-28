import { EVALUATION_JOB, EvaluationJobData } from "codedex-shared/contracts";

import evaluationQueue from "../queues/evaluationQueue";

export default async function(payload: EvaluationJobData) {
    await evaluationQueue.add(EVALUATION_JOB, payload, {
        jobId: payload.submissionId, // a repeated result for the same submission is ignored
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { count: 1000 },
    });
}
