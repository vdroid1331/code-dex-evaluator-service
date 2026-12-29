import { EVALUATION_JOB, EvaluationJobData } from "codedex-shared/contracts";

import evaluationQueue from "../queues/evaluationQueue";

export default async function(payload: EvaluationJobData) {
    await evaluationQueue.add(EVALUATION_JOB, payload, {
        // A repeated result for the same submission is ignored, unless it was judged again on purpose
        jobId: payload.rejudgeId ? `${payload.submissionId}-${payload.rejudgeId}` : payload.submissionId,
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: { count: 1000 },
    });
}
