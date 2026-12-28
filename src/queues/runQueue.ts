import { Queue } from "bullmq";
import { RUN_QUEUE } from "codedex-shared/contracts";

import redisConnection from "../config/redisConfig";

export default new Queue(RUN_QUEUE, { connection: redisConnection });
