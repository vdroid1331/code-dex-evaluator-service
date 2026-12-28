import dotenv from "dotenv";
dotenv.config();

export default {
  PORT: process.env.PORT || 3002,
  REDIS_HOST: process.env.REDIS_HOST || "127.0.0.1",
  REDIS_PORT: parseInt(process.env.REDIS_PORT || "6379", 10),
  WORKER_CONCURRENCY: parseInt(process.env.WORKER_CONCURRENCY || "2", 10),
};
