import { Limits, TestCase } from "codedex-shared/contracts";

import type { RunOutcome } from "../containers/program";
import { normalize } from "./compare";
import { MAX_MESSAGE_LENGTH } from "./constants";

/** 128 and the number of the signal that ended a program. Those that print why need no other words. */
const SIGNALS: Record<number, string> = {
    132: "Illegal instruction. In C and C++, this can be a function that ends without returning a value",
    133: "Trap. In C and C++, this can be a function that ends without returning a value",
    134: "Aborted",
    136: "Arithmetic error, such as a division by zero",
    138: "Bus error, which is an invalid access to memory",
    139: "Segmentation fault: an invalid access to memory, or too deep a recursion"
};

/** Why a program crashed, if it didn't say so itself. */
export function crashReason({ failure, exitCode }: RunOutcome) : string {
    return failure === "RE" ? SIGNALS[exitCode ?? 0] ?? "" : "";
}

/**
 * What a user reads about the first test that failed. What a program printed is only shown for
 * sample tests: it could print the input of a hidden one.
 */
export default function describeFailure(outcome: RunOutcome, testCase: TestCase, testNumber: number, limits: Required<Limits>) : string {
    const test = `${testCase.isSample ? "sample" : "hidden"} test ${testNumber}`;
    const title = describe(outcome, testCase, test, limits);
    if(!testCase.isSample || outcome.outputExceeded) return title;

    const input = `Input:\n${testCase.input}`;
    const details = outcome.failure
        ? [outcome.stderr.trim(), input].filter(Boolean).join("\n\n")
        : `${input}\n\nExpected:\n${testCase.output}\n\nYour output:\n${outcome.stdout}`;
    return `${title}\n\n${details}`.trim().slice(0, MAX_MESSAGE_LENGTH);
}

function describe(outcome: RunOutcome, { output }: TestCase, test: string, { timeMs, memoryMb }: Required<Limits>) : string {
    if(outcome.outputExceeded) return `Too much output on ${test}`;
    if(outcome.failure === "TLE") return `Took longer than ${timeMs / 1000} s on ${test}`;
    if(outcome.failure === "MLE") return `Needed more than ${memoryMb} MB on ${test}`;
    if(outcome.failure === "RE") return [`Crashed on ${test}`, crashReason(outcome)].filter(Boolean).join(". ");
    const isSpoiled = normalize(outcome.stdout).endsWith(`\n${normalize(output)}`);
    return `Wrong output on ${test}${isSpoiled ? ". Your answer is right, but your code also prints something else. For debugging, print to stderr" : ""}`;
}
