import { Job, Worker } from "bullmq";

import redisConnection from "../config/redisConfig";
import serverConfig from "../config/serverConfig";
import SubmissionJob from "../jobs/SubmissionJob";

export default function SubmissionWorker(queueName: string) {
    const worker = new Worker(
        queueName, 
        async (job: Job) => {
            if(job.name === "SubmissionJob") {
                await new SubmissionJob(job.data).handle();
            }
        },
        {
            connection: redisConnection,
            concurrency: serverConfig.WORKER_CONCURRENCY
        }
    );

    worker.on("failed", async (job, error) => {
        console.log(`Submission job ${job?.id} failed`, error);
        try {
            // A job waiting for its next attempt is "delayed", not "failed"
            if(job && await job.isFailed()) {
                await new SubmissionJob(job.data).failed();
            }
        } catch (handlerError) {
            console.log("Could not report the failed submission", handlerError);
        }
    });

    return worker;
}
