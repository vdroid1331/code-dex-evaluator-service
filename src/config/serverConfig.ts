import { envTypes, loadEnv } from "codedex-shared/server";
import dotenv from "dotenv";

dotenv.config();

export default loadEnv({
  PORT: envTypes.port(3002),
  REDIS_HOST: envTypes.text().default("127.0.0.1"),
  REDIS_PORT: envTypes.port(6379),
  WORKER_CONCURRENCY: envTypes.count(2),
});
