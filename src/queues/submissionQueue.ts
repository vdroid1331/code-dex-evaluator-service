import { Queue } from "bullmq";
import { SUBMISSION_QUEUE } from "codedex-shared/contracts";

import redisConnection from "../config/redisConfig";

export default new Queue(SUBMISSION_QUEUE, { connection: redisConnection});