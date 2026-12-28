import { JudgingData, judgingDataSchema, REQUEST_ID_HEADER } from "codedex-shared/contracts";
import { currentRequestId, serviceTokenHeader } from "codedex-shared/server";

import serverConfig from "../config/serverConfig";
import LatestCache from "../utils/latestCache";

const cache = new LatestCache<JudgingData>(100);

async function request(problemId: string) : Promise<JudgingData> {
    const url = `${serverConfig.PROBLEM_ADMIN_SERVICE_URL}/internal/problems/${encodeURIComponent(problemId)}/judging`;
    const requestId = currentRequestId();
    const response = await fetch(url, {
        headers: { ...await serviceTokenHeader(serverConfig.INTERNAL_API_KEY, 'problem'), ...(requestId && { [REQUEST_ID_HEADER]: requestId }) },
        signal: AbortSignal.timeout(10000),
    });
    if(!response.ok) throw new Error(`The problem service answered ${response.status} for the tests of ${problemId}`);
    const { data } = await response.json() as { data: unknown };
    return judgingDataSchema.parse(data);
}

/**
 * The tests of a problem, its checker and its limits. They are only fetched if they have
 * changed since the last submission. If the problem was changed after this submission was
 * made, it is judged by the new tests.
 */
export default async function fetchJudgingData(problemId: string, version?: string) : Promise<JudgingData> {
    const cached = cache.get(problemId, version);
    if(cached) return cached;
    const data = await request(problemId);
    cache.set(problemId, data);
    return data;
}
