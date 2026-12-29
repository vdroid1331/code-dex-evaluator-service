import { ValidationData, ValidationJobData, validationJobSchema, ValidationResult } from "codedex-shared/contracts";

import { fetchValidationData, sendValidationResult } from "../apis/validationApi";
import logger from "../config/logger";
import { Source } from "../types/CodeExecutorStrategy";
import { GENERATOR_LIMITS } from "../utils/constants";
import createExecutor from "../utils/ExecutorFactory";

type Result = Omit<ValidationResult, "validationId" | "language" | "kind">;

/** Runs a reference solution: to see whether it is accepted, to get the expected outputs from it, or to make new tests. */
export default class ValidationJob {
    payload: ValidationJobData;
    constructor(payload: unknown) {
        this.payload = validationJobSchema.parse(payload);
    }

    /** Throws only when the judge itself fails, so that BullMQ retries the job. */
    handle = async () : Promise<void> => {
        const { language, kind } = this.payload;
        const { code, solutionPosition, testCases, checker, limits, generator } = await fetchValidationData(this.payload);
        const source = { code, solutionPosition, checker, limits };
        if(kind === "tests") return this.report(await this.makeTests(source, generator));

        // Its author knows the tests, so failures of all of them are explained
        const visible = testCases.map(testCase => ({ ...testCase, isSample: true }));

        const executor = createExecutor(language);
        const result = kind === "check"
            ? await executor.judge(source, visible, () => {})
            : await executor.collectOutputs(source, visible);
        await this.report({ ...result, message: result.message.replace("Failed on sample test", "Failed on test") });
    };

    /** The inputs come from the generators, and the expected outputs only from the solution. */
    private async makeTests(source: Source, generator: ValidationData["generator"]) : Promise<Result> {
        if(!generator) throw new Error("There is nothing that makes tests"); // a newer validation was started
        const { code, count } = generator;
        const numbers = Array.from({ length: count }, (_, i) => String(i));
        const made = await createExecutor("PYTHON").collectEach({ code, checker: { type: "exact" }, limits: GENERATOR_LIMITS }, numbers);
        if(made.compileErrors !== undefined) throw new Error(`The program around the generators is broken: ${made.compileErrors}`);

        const inputs = made.results.flatMap(({ output }) => output ?? []);
        const solved = await createExecutor(this.payload.language).collectEach(source, inputs);
        if(solved.compileErrors !== undefined) return { verdict: "CE", passed: 0, total: count, timeMs: 0, message: solved.compileErrors };

        const outputs = solved.results.values();
        const tests = made.results.map(({ output: input, error }) => {
            if(input === undefined) return { error: `This code made no input. ${error}` };
            const { output, error: reason } = outputs.next().value!;
            return output === undefined ? { error: `The reference solution failed on this input. ${reason}` } : { input, output };
        });
        const passed = tests.filter(test => "input" in test).length;
        return { verdict: passed === count ? "AC" : "RE", passed, total: count, timeMs: solved.slowestMs, message: "", tests };
    }

    private report = async (result: Result) : Promise<void> => {
        const { problemId, version, language, kind } = this.payload;
        await sendValidationResult(this.payload, result);
        logger.info({ problemId, version, language, kind, verdict: result.verdict }, "validated");
    };

    /** Called once there are no retries left. */
    failed = () : Promise<void> => sendValidationResult(this.payload, {
        verdict: "IE", passed: 0, total: 0, timeMs: 0, message: "The judge could not run this solution. A custom checker that fails can be the reason.",
    });
}
