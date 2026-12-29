import assert from "node:assert/strict";
import { test } from "node:test";

import type { RunOutcome } from "../containers/program";
import describeFailure, { crashReason } from "./describeFailure";

const sample = { input: "2\n1 2", output: "[0,1]", isSample: true };
const hidden = { ...sample, isSample: false };
const limits = { timeMs: 4000, memoryMb: 256 };
const outcome = (changes: Partial<RunOutcome>) : RunOutcome => ({
    stdout: "", stderr: "", exitCode: 0, timeMs: 5, timedOut: false, outputExceeded: false, stopped: false, ...changes
});
const describe = (changes: Partial<RunOutcome>, testCase = hidden) => describeFailure(outcome(changes), testCase, 7, limits);

test("says what happened on a hidden test, but not what was printed", () => {
    assert.equal(describe({ stdout: "[1,0]" }), "Wrong output on hidden test 7");
    assert.equal(describe({ failure: "TLE", exitCode: null, stdout: "[0,1]", stderr: "secret" }), "Took longer than 4 s on hidden test 7");
    assert.equal(describe({ failure: "MLE", exitCode: 137 }), "Needed more than 256 MB on hidden test 7");
    assert.equal(describe({ failure: "RE", exitCode: 1, stderr: "secret" }), "Crashed on hidden test 7");
    assert.match(describe({ failure: "RE", exitCode: 139 }), /^Crashed on hidden test 7\. Segmentation fault/);
    assert.equal(describe({ failure: "RE", exitCode: null, outputExceeded: true }), "Too much output on hidden test 7");
});

test("shows everything about a sample test", () => {
    assert.equal(describe({ stdout: "[1,0]\n" }, sample), "Wrong output on sample test 7\n\nInput:\n2\n1 2\n\nExpected:\n[0,1]\n\nYour output:\n[1,0]");
    assert.equal(describe({ failure: "RE", exitCode: 1, stderr: "IndexError\n" }, sample), "Crashed on sample test 7\n\nIndexError\n\nInput:\n2\n1 2");
    assert.equal(describe({ failure: "TLE", exitCode: null }, sample), "Took longer than 4 s on sample test 7\n\nInput:\n2\n1 2");
});

test("notices a right answer after something else", () => {
    assert.match(describe({ stdout: "debug\n[0,1]\n" }), /Your answer is right, but your code also prints something else/);
    assert.doesNotMatch(describe({ stdout: "[[0,1]" }), /right/);
});

test("explains only crashes", () => {
    assert.equal(crashReason(outcome({ exitCode: 139, failure: "MLE" })), "");
    assert.equal(crashReason(outcome({ exitCode: 1, failure: "RE" })), "");
});
