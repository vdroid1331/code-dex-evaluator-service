import { Job } from "bullmq";

import logger from "../config/logger";
import { IJob } from "../types/bullMqJobDefinition";

export default class SampleJob implements IJob {
    name: string;
    payload: Record<string, unknown>;
    constructor(payload: Record<string, unknown>) {
        this.payload = payload;
        this.name = this.constructor.name;
    }

    handle = (job?: Job) => {
        logger.debug({ jobId: job?.id }, "handling a sample job");
    };

    failed = (job?: Job) : void => {
        logger.debug({ jobId: job?.id }, "a sample job failed");
    };
}
