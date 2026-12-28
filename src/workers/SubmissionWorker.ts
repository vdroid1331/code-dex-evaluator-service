import { Job, Worker } from "bullmq";
import { SUBMISSION_JOB } from "codedex-shared/contracts";
import { withRequestId } from "codedex-shared/server";

import logger from "../config/logger";
import redisConnection from "../config/redisConfig";
import serverConfig from "../config/serverConfig";
import SubmissionJob from "../jobs/SubmissionJob";

export default function SubmissionWorker(queueName: string) {
    const worker = new Worker(
        queueName, 
        async (job: Job) => {
            if(job.name === SUBMISSION_JOB) {
                const submissionJob = new SubmissionJob(job.data);
                await withRequestId(submissionJob.payload.requestId, submissionJob.handle);
            }
        },
        {
            connection: redisConnection,
            concurrency: serverConfig.WORKER_CONCURRENCY
        }
    );

    worker.on("failed", async (job, error) => {
        logger.error({ err: error, submissionId: job?.id, requestId: job?.data?.requestId }, "submission job failed");
        try {
            // A job waiting for its next attempt is "delayed", not "failed"
            if(job && await job.isFailed()) {
                await new SubmissionJob(job.data).failed();
            }
        } catch (handlerError) {
            logger.error({ err: handlerError, submissionId: job?.id }, "could not report the failed submission");
        }
    });

    // Without a listener, losing Redis for a moment would stop the service
    worker.on("error", error => logger.error({ err: error }, "submission worker"));

    return worker;
}
