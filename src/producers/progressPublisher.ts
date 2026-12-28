import { Progress, PROGRESS_CHANNEL, ProgressMessage } from "codedex-shared/contracts";

import logger from "../config/logger";
import redisConnection from "../config/redisConfig";

/**
 * Sends live progress over Redis pub/sub. Messages are lost if nobody is
 * listening, which is fine here: final verdicts go through EvaluationQueue.
 */
export default function publishProgress(userId: string, submissionId: string, progress: Progress) : void {
    const message: ProgressMessage = { userId, submissionId, ...progress };
    redisConnection
        .publish(PROGRESS_CHANNEL, JSON.stringify(message))
        .catch(error => logger.warn({ err: error }, "could not publish progress"));
}
