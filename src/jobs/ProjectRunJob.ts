import { ProjectRunJobData, projectRunJobSchema, ProjectRunResult } from "codedex-shared/contracts";

import { fetchProjectRun, sendPassed } from "../apis/projectApi";
import logger from "../config/logger";
import runProject from "../containers/projectRunner";

/** Tests a milestone of a project, or runs its program. The result stays in the queue for a while, and only what is done is saved. */
export default class ProjectRunJob {
    payload: ProjectRunJobData;
    constructor(payload: unknown) {
        this.payload = projectRunJobSchema.parse(payload);
    }

    /** Throws only when the judge itself fails, so that BullMQ retries the job. */
    handle = async () : Promise<ProjectRunResult> => {
        const { runId, project, milestone } = this.payload;
        const data = await fetchProjectRun(this.payload);
        const result = await runProject(data);
        const passed = data.tests.filter((_, i) => result.tests[i]?.isPassed).map(({ id }) => id);
        if(passed.length > 0) await sendPassed(this.payload, passed);
        logger.info({ runId, project, milestone, passed: passed.length, total: data.tests.length }, "ran a project");
        return { runId, ...result };
    };
}
