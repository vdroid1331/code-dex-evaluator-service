import { ProjectRunData, projectRunDataSchema, ProjectRunJobData, REQUEST_ID_HEADER } from "codedex-shared/contracts";
import { currentRequestId, serviceTokenHeader } from "codedex-shared/server";

import serverConfig from "../config/serverConfig";

async function request(path: string, body?: unknown) : Promise<unknown> {
    const requestId = currentRequestId();
    const response = await fetch(`${serverConfig.PROBLEM_ADMIN_SERVICE_URL}/internal/projects/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
            ...(body !== undefined && { "content-type": "application/json" }),
            ...await serviceTokenHeader(serverConfig.INTERNAL_API_KEY, "problem"),
            ...(requestId && { [REQUEST_ID_HEADER]: requestId }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
    });
    if(!response.ok) throw new Error(`The problem service answered ${response.status} for a project`);
    return (await response.json() as { data: unknown }).data;
}

/** The files of the user, and the tests of the milestone or the command of the program. */
export async function fetchProjectRun({ project, milestone, userId }: ProjectRunJobData) : Promise<ProjectRunData> {
    const query = new URLSearchParams({ userId, ...(milestone && { milestone }) });
    return projectRunDataSchema.parse(await request(`${project}/run?${query}`));
}

/** From here and not from the browser, so that what is done is true. */
export async function sendPassed({ project, milestone, userId }: ProjectRunJobData, passed: string[]) : Promise<void> {
    await request(`${project}/milestones/${milestone}/passed`, { userId, passed });
}
