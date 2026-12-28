import { SubmissionJobData, submissionJobSchema } from "codedex-shared/contracts";

import logger from "../config/logger";
import evaluationQueueProducer from "../producers/evaluationQueueProducer";
import publishProgress from "../producers/progressPublisher";
import { IJob } from "../types/bullMqJobDefinition";
import createExecutor from "../utils/ExecutorFactory";

export default class SubmissionJob implements IJob {
    name: string;
    payload: SubmissionJobData;
    constructor(payload: unknown) {
        this.payload = submissionJobSchema.parse(payload);
        this.name = this.constructor.name;
    }

    /** Throws only when the judge itself fails, so that BullMQ retries the job. */
    handle = async () => {
        const { submissionId, userId, language, code, testCases, solutionPosition, requestId } = this.payload;

        const result = await createExecutor(language).execute(
            code,
            testCases,
            progress => publishProgress(userId, submissionId, progress),
            solutionPosition
        );

        await evaluationQueueProducer({ submissionId, userId, requestId, ...result });
        logger.info({ submissionId, language, verdict: result.verdict, passed: result.passed, total: result.total, timeMs: result.timeMs }, "judged");
    };

    /** Called once there are no retries left. */
    failed = async () => {
        const { submissionId, userId, testCases, requestId } = this.payload;
        await evaluationQueueProducer({
            submissionId,
            userId,
            requestId,
            verdict: "IE",
            passed: 0,
            total: testCases.length,
            timeMs: 0,
            message: "The judge could not run this submission",
        });
    };
}
