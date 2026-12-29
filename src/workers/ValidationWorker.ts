import { Job, Worker } from "bullmq";
import { withRequestId } from "codedex-shared/server";

import logger from "../config/logger";
import ValidationJob from "../jobs/ValidationJob";
import workerOptions from "./workerOptions";

/** One at a time, because users who submit are more important. */
export default function ValidationWorker(queueName: string) {
    const worker = new Worker(queueName, async (job: Job) => {
        const validationJob = new ValidationJob(job.data);
        await withRequestId(validationJob.payload.requestId, validationJob.handle);
    }, workerOptions);

    worker.on("failed", async (job, error) => {
        logger.error({ err: error, jobId: job?.id }, "validation job failed");
        try {
            if(job && await job.isFailed()) await new ValidationJob(job.data).failed();
        } catch (handlerError) {
            logger.error({ err: handlerError, jobId: job?.id }, "could not report the failed validation");
        }
    });

    // Without a listener, losing Redis for a moment would stop the service
    worker.on("error", error => logger.error({ err: error }, "validation worker"));

    return worker;
}
