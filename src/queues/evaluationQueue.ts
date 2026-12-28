import { Queue } from "bullmq";
import { EVALUATION_QUEUE } from "codedex-shared/contracts";

import redisConnection from "../config/redisConfig";

export default new Queue(EVALUATION_QUEUE, { connection: redisConnection});