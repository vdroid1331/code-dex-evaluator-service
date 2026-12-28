import evaluationQueueProducer from "../producers/evaluationQueueProducer";
import publishProgress from "../producers/progressPublisher";
import { IJob } from "../types/bullMqJobDefinition";
import { SubmissionPayload, submissionPayloadSchema } from "../types/submissionPayload";
import createExecutor from "../utils/ExecutorFactory";

export default class SubmissionJob implements IJob {
    name: string;
    payload: SubmissionPayload;
    constructor(payload: unknown) {
        this.payload = submissionPayloadSchema.parse(payload);
        this.name = this.constructor.name;
    }

    /** Throws only when the judge itself fails, so that BullMQ retries the job. */
    handle = async () => {
        const { submissionId, userId, language, code, testCases, solutionPosition } = this.payload;

        const result = await createExecutor(language).execute(
            code,
            testCases,
            progress => publishProgress(userId, submissionId, progress),
            solutionPosition
        );

        await evaluationQueueProducer({ submissionId, userId, ...result });
        console.log(`Submission ${submissionId}: ${result.verdict} (${result.passed}/${result.total})`);
    };

    /** Called once there are no retries left. */
    failed = async () => {
        const { submissionId, userId, testCases } = this.payload;
        await evaluationQueueProducer({
            submissionId,
            userId,
            verdict: "IE",
            passed: 0,
            total: testCases.length,
            timeMs: 0,
            message: "The judge could not run this submission",
        });
    };
}
