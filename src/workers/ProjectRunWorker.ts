import { Job, Worker } from "bullmq";
import { withRequestId } from "codedex-shared/server";

import logger from "../config/logger";
import ProjectRunJob from "../jobs/ProjectRunJob";
import workerOptions from "./workerOptions";

/** One at a time, because a project can take longer than many submissions. */
export default function ProjectRunWorker(queueName: string) {
    const worker = new Worker(queueName, async (job: Job) => {
        const projectRunJob = new ProjectRunJob(job.data);
        return withRequestId(projectRunJob.payload.requestId, projectRunJob.handle);
    }, workerOptions);

    worker.on("failed", (job, error) => logger.error({ err: error, runId: job?.id, requestId: job?.data?.requestId }, "project run failed"));

    // Without a listener, losing Redis for a moment would stop the service
    worker.on("error", error => logger.error({ err: error }, "project run worker"));

    return worker;
}
