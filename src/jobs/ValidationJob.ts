import { ValidationJobData, validationJobSchema } from "codedex-shared/contracts";

import { fetchValidationData, sendValidationResult } from "../apis/validationApi";
import logger from "../config/logger";
import createExecutor from "../utils/ExecutorFactory";

/** Runs a reference solution: to see whether it is accepted, or to get the expected outputs from it. */
export default class ValidationJob {
    payload: ValidationJobData;
    constructor(payload: unknown) {
        this.payload = validationJobSchema.parse(payload);
    }

    /** Throws only when the judge itself fails, so that BullMQ retries the job. */
    handle = async () : Promise<void> => {
        const { problemId, version, language, kind } = this.payload;
        const { code, solutionPosition, testCases, checker, limits } = await fetchValidationData(this.payload);
        const source = { code, solutionPosition, checker, limits };
        // Its author knows the tests, so failures of all of them are explained
        const visible = testCases.map(testCase => ({ ...testCase, isSample: true }));

        const executor = createExecutor(language);
        const result = kind === "check"
            ? await executor.judge(source, visible, () => {})
            : await executor.collectOutputs(source, visible);
        await sendValidationResult(this.payload, { ...result, message: result.message.replace("Failed on sample test", "Failed on test") });
        logger.info({ problemId, version, language, kind, verdict: result.verdict }, "validated");
    };

    /** Called once there are no retries left. */
    failed = () : Promise<void> => sendValidationResult(this.payload, {
        verdict: "IE", passed: 0, total: 0, timeMs: 0, message: "The judge could not run this solution. A custom checker that fails can be the reason.",
    });
}
