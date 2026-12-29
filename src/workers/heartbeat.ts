import { WORKER_KEY, WorkerInfo } from "codedex-shared/contracts";
import { hostname } from "os";

import logger from "../config/logger";
import redisConnection from "../config/redisConfig";
import serverConfig from "../config/serverConfig";
import docker from "../containers/dockerClient";
import { MB } from "../utils/constants";

const INTERVAL_MS = 5000;
const EXPIRES_SECONDS = 15;

const key = `${WORKER_KEY}${hostname()}-${process.pid}`;
const startedAt = new Date().toISOString();

/** Tells the admin panel that this evaluator is there, every few seconds. Returns a function that stops it. */
export default function startHeartbeat(countActive: () => number) : () => Promise<void> {
    const beat = async () => {
        try {
            const info: WorkerInfo = {
                name: hostname(),
                startedAt,
                concurrency: serverConfig.WORKER_CONCURRENCY,
                active: countActive(),
                memoryMb: Math.round(process.memoryUsage().rss / MB),
                docker: await docker.ping().then(() => true, () => false),
            };
            await redisConnection.set(key, JSON.stringify(info), "EX", EXPIRES_SECONDS);
        } catch (error) {
            logger.warn({ err: error }, "could not send a heartbeat");
        }
    };
    beat();
    const timer = setInterval(beat, INTERVAL_MS);
    return async () => {
        clearInterval(timer);
        await redisConnection.del(key);
    };
}
