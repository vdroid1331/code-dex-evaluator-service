import { RUN_RESULT_CHANNEL, RunMessage, RunResult } from "codedex-shared/contracts";

import logger from "../config/logger";
import redisConnection from "../config/redisConfig";

/** If the browser misses this message, it asks the submission service for the result. */
export default function publishRunResult(userId: string, result: RunResult) : void {
    const message: RunMessage = { userId, result };
    redisConnection
        .publish(RUN_RESULT_CHANNEL, JSON.stringify(message))
        .catch(error => logger.warn({ err: error }, "could not publish a run"));
}
