import bodyParser from "body-parser";
import { RUN_QUEUE, SUBMISSION_QUEUE, VALIDATION_QUEUE } from "codedex-shared/contracts";
import { errorHandler, healthHandler, requestLogger } from "codedex-shared/server";
import express, { Express } from "express";

import logger from "./config/logger";
import redisConnection from "./config/redisConfig";
import serverConfig from "./config/serverConfig";
import docker from "./containers/dockerClient";
import ensureImage from "./containers/pullImage";
import apiRouter from "./routes";
import { CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE } from "./utils/constants";
import startHeartbeat from "./workers/heartbeat";
import RunWorker from "./workers/RunWorker";
import SampleWorker from "./workers/SampleWorker";
import SubmissionWorker from "./workers/SubmissionWorker";
import ValidationWorker from "./workers/ValidationWorker";

const app: Express = express();

app.use(requestLogger(logger));

app.get('/health', healthHandler({ redis: () => redisConnection.ping(), docker: () => docker.ping() }));

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(bodyParser.text());

app.use('/api', apiRouter);

app.use(errorHandler(logger));

app.listen(serverConfig.PORT, () => {
  logger.info(`Listening on port ${serverConfig.PORT}`);

  SampleWorker('SampleQueue');
  const workers = [SubmissionWorker(SUBMISSION_QUEUE), RunWorker(RUN_QUEUE), ValidationWorker(VALIDATION_QUEUE)];

  let active = 0;
  for(const worker of workers) {
    worker.on('active', () => active++);
    for(const event of ['completed', 'failed'] as const) worker.on(event, () => active--);
  }
  const stopHeartbeat = startHeartbeat(() => Math.max(active, 0));

  // Finish the jobs that are running. If that takes too long and this process is killed,
  // they are started again, here or in another evaluator.
  process.once('SIGTERM', async () => {
    logger.info('Stopping after the current jobs');
    await Promise.all(workers.map(worker => worker.close()));
    await stopHeartbeat().catch(() => {}); // it runs out by itself
    process.exit(0);
  });

  // Pull images now, so that the first submission in each language doesn't have to wait
  for(const image of [CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE]) {
    ensureImage(image).catch(error => logger.error({ err: error }, `could not pull ${image}`));
  }
});
