import { REQUEST_ID_HEADER, ValidationData, validationDataSchema, ValidationJobData, ValidationResult } from "codedex-shared/contracts";
import { currentRequestId, serviceTokenHeader } from "codedex-shared/server";

import serverConfig from "../config/serverConfig";

async function request(path: string, body?: ValidationResult) : Promise<unknown> {
    const requestId = currentRequestId();
    const response = await fetch(`${serverConfig.PROBLEM_ADMIN_SERVICE_URL}/internal/problems/${path}`, {
        method: body ? "POST" : "GET",
        headers: {
            ...(body && { "content-type": "application/json" }),
            ...await serviceTokenHeader(serverConfig.INTERNAL_API_KEY, "problem"),
            ...(requestId && { [REQUEST_ID_HEADER]: requestId }),
        },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(20000), // the tests can be 10 MB
    });
    if(!response.ok) throw new Error(`The problem service answered ${response.status} for a validation`);
    return (await response.json() as { data: unknown }).data;
}

const pathOf = ({ problemId, version }: ValidationJobData) => `${encodeURIComponent(problemId)}/versions/${version}/validation`;

/** A reference solution, and the tests of a version that may not be published yet. */
export async function fetchValidationData(job: ValidationJobData) : Promise<ValidationData> {
    return validationDataSchema.parse(await request(`${pathOf(job)}?language=${job.language}`));
}

export async function sendValidationResult(job: ValidationJobData, result: Omit<ValidationResult, "validationId" | "language" | "kind">) : Promise<void> {
    const { validationId, language, kind } = job;
    await request(pathOf(job), { validationId, language, kind, ...result });
}
