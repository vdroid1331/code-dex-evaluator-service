import { Job, Worker } from "bullmq";
import { withRequestId } from "codedex-shared/server";

import logger from "../config/logger";
import serverConfig from "../config/serverConfig";
import RunJob from "../jobs/RunJob";
import workerOptions from "./workerOptions";

export default function RunWorker(queueName: string) {
    const worker = new Worker(
        queueName,
        async (job: Job) => {
            const runJob = new RunJob(job.data);
            return withRequestId(runJob.payload.requestId, runJob.handle);
        },
        {
            ...workerOptions,
            concurrency: serverConfig.WORKER_CONCURRENCY
        }
    );

    worker.on("failed", async (job, error) => {
        logger.error({ err: error, runId: job?.id, requestId: job?.data?.requestId }, "run job failed");
        try {
            if(job && await job.isFailed()) new RunJob(job.data).failed();
        } catch (handlerError) {
            logger.error({ err: handlerError, runId: job?.id }, "could not report the failed run");
        }
    });

    // Without a listener, losing Redis for a moment would stop the service
    worker.on("error", error => logger.error({ err: error }, "run worker"));

    return worker;
}
