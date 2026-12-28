import { RunJobData, runJobSchema, RunResult } from "codedex-shared/contracts";

import logger from "../config/logger";
import publishProgress from "../producers/progressPublisher";
import publishRunResult from "../producers/runResultPublisher";
import createExecutor from "../utils/ExecutorFactory";

/** Runs code that a user is trying out. Nothing is saved: the result only stays in the queue for a while. */
export default class RunJob {
    payload: RunJobData;
    constructor(payload: unknown) {
        this.payload = runJobSchema.parse(payload);
    }

    /** Throws only when the judge itself fails, so that BullMQ retries the job. */
    handle = async () : Promise<RunResult> => {
        const { runId, userId, language, code, solutionPosition, checker, limits, cases } = this.payload;

        const response = await createExecutor(language).run(
            { code, solutionPosition, checker, limits },
            cases,
            progress => publishProgress(userId, runId, progress)
        );

        const result = { runId, ...response };
        publishRunResult(userId, result);
        logger.info({ runId, language, status: result.status, cases: result.cases.map(({ verdict }) => verdict ?? "ran") }, "ran");
        return result;
    };

    /** Called once there are no retries left. */
    failed = () => {
        const { runId, userId } = this.payload;
        publishRunResult(userId, { runId, status: "IE", message: "The judge could not run this code", cases: [] });
    };
}
