import bodyParser from "body-parser";
import { SUBMISSION_QUEUE } from "codedex-shared/contracts";
import { errorHandler, healthHandler, requestLogger } from "codedex-shared/server";
import express, { Express } from "express";

import bullBoardAdapter from "./config/bullBoardConfig";
import logger from "./config/logger";
import redisConnection from "./config/redisConfig";
import serverConfig from "./config/serverConfig";
import docker from "./containers/dockerClient";
import ensureImage from "./containers/pullImage";
import apiRouter from "./routes";
import { CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE } from "./utils/constants";
import SampleWorker from "./workers/SampleWorker";
import SubmissionWorker from "./workers/SubmissionWorker";

const app: Express = express();

app.use(requestLogger(logger));

app.get('/health', healthHandler({ redis: () => redisConnection.ping(), docker: () => docker.ping() }));

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(bodyParser.text());

app.use('/api', apiRouter);
app.use('/ui', bullBoardAdapter.getRouter());

app.use(errorHandler(logger));

app.listen(serverConfig.PORT, () => {
  logger.info(`Listening on port ${serverConfig.PORT}, queue dashboard at /ui`);

  SampleWorker('SampleQueue');
  SubmissionWorker(SUBMISSION_QUEUE);

  // Pull images now, so that the first submission in each language doesn't have to wait
  for(const image of [CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE]) {
    ensureImage(image).catch(error => logger.error({ err: error }, `could not pull ${image}`));
  }
});
