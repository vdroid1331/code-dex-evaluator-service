import redisConnection from "../config/redisConfig";

/**
 * A worker keeps renewing the lock of its jobs. When it dies, the lock runs out and another
 * worker, or this one after a restart, starts the job again within about 25 seconds.
 */
export default {
    connection: redisConnection,
    lockDuration: 15000,
    stalledInterval: 10000,
    maxStalledCount: 3, // a job that kills the evaluator every time has to end at some point
};
