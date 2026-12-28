import redisConnection from "../config/redisConfig";
import { Progress } from "../types/CodeExecutorStrategy";
import { PROGRESS_CHANNEL } from "../utils/constants";

/**
 * Sends live progress over Redis pub/sub. Messages are lost if nobody is
 * listening, which is fine here: final verdicts go through EvaluationQueue.
 */
export default function publishProgress(userId: string, submissionId: string, progress: Progress) : void {
    redisConnection
        .publish(PROGRESS_CHANNEL, JSON.stringify({ userId, submissionId, ...progress }))
        .catch(error => console.log("Could not publish progress", error));
}
