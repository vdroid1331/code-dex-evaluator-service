import bodyParser from "body-parser";
import express, { Express } from "express";

import bullBoardAdapter from "./config/bullBoardConfig";
import serverConfig from "./config/serverConfig";
import ensureImage from "./containers/pullImage";
import apiRouter from "./routes";
import { CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE, SUBMISSION_QUEUE } from "./utils/constants";
import SampleWorker from "./workers/SampleWorker";
import SubmissionWorker from "./workers/SubmissionWorker";

const app: Express = express();

app.use(bodyParser.urlencoded());
app.use(bodyParser.json());
app.use(bodyParser.text());

app.use('/api', apiRouter);
app.use('/ui', bullBoardAdapter.getRouter());

app.listen(serverConfig.PORT, () => {
  console.log(`Server started at *:${serverConfig.PORT}`);
  console.log(`BullBoard dashboard running on: http://localhost:${serverConfig.PORT}/ui`);
  
  SampleWorker('SampleQueue');
  SubmissionWorker(SUBMISSION_QUEUE);

  // Pull images now, so that the first submission in each language doesn't have to wait
  for(const image of [CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE]) {
    ensureImage(image).catch(error => console.log(`Could not pull ${image}`, error));
  }
});
