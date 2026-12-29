import { JudgingData, SubmissionJobData, submissionJobSchema } from "codedex-shared/contracts";

import fetchJudgingData from "../apis/problemApi";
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
        const { submissionId, userId, language, code, solutionPosition, rejudgeId, requestId } = this.payload;
        const { testCases, checker, limits } = await this.judgingData();

        const result = await createExecutor(language).judge(
            { code, solutionPosition, checker, limits },
            testCases,
            // Nobody waits for a submission that is judged again
            progress => rejudgeId || publishProgress(userId, submissionId, progress)
        );

        await evaluationQueueProducer({ submissionId, userId, rejudgeId, requestId, ...result });
        logger.info({ submissionId, rejudgeId, language, verdict: result.verdict, passed: result.passed, total: result.total, timeMs: result.timeMs, memoryKb: result.memoryKb }, "judged");
    };

    private async judgingData() : Promise<Omit<JudgingData, "version">> {
        const { problemId, problemVersion, testCases } = this.payload;
        if(problemId) return fetchJudgingData(problemId, problemVersion);
        // Queued before version 1.1 of the contracts, which makes sure that one of the two is there
        return { testCases: testCases!, checker: { type: "exact" }, limits: {} };
    }

    /** Called once there are no retries left. */
    failed = async () => {
        const { submissionId, userId, testCases, rejudgeId, requestId } = this.payload;
        await evaluationQueueProducer({
            submissionId,
            userId,
            rejudgeId,
            requestId,
            verdict: "IE",
            passed: 0,
            total: testCases?.length ?? 0,
            timeMs: 0,
            message: "The judge could not run this submission",
        });
    };
}
