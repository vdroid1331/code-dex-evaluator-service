import assert from "node:assert/strict";
import { test } from "node:test";

import { failureOf } from "./program";

const OUT_OF_MEMORY = "heap out of memory";
const result = { stdout: "", stderr: "", exitCode: 0, timeMs: 10, timedOut: false, outputExceeded: false };
const stopped = { ...result, exitCode: null };

test("tells why a program failed", () => {
    assert.equal(failureOf(result, false, OUT_OF_MEMORY), undefined);
    assert.equal(failureOf({ ...result, exitCode: 1 }, false, OUT_OF_MEMORY), "RE");
    assert.equal(failureOf({ ...result, exitCode: 137 }, true), "MLE");
    assert.equal(failureOf({ ...result, exitCode: 134, stderr: `FATAL: ${OUT_OF_MEMORY}` }, false, OUT_OF_MEMORY), "MLE");
    assert.equal(failureOf({ ...stopped, timedOut: true }, false, OUT_OF_MEMORY), "TLE");
    assert.equal(failureOf({ ...stopped, outputExceeded: true }, false, OUT_OF_MEMORY), "RE");
});

test("running out of memory counts even if the crash took until the time limit", () => {
    assert.equal(failureOf({ ...stopped, timedOut: true, stderr: `FATAL: ${OUT_OF_MEMORY}` }, false, OUT_OF_MEMORY), "MLE");
    // C has no such message
    assert.equal(failureOf({ ...stopped, timedOut: true, stderr: OUT_OF_MEMORY }, false), "TLE");
});

test("too many threads are not too much memory", () => {
    const stderr = "java.lang.OutOfMemoryError: unable to create native thread: possibly out of memory or process/resource limits reached";
    assert.equal(failureOf({ ...result, exitCode: 1, stderr }, false, "java.lang.OutOfMemoryError"), "RE");
    assert.equal(failureOf({ ...result, exitCode: 1, stderr: "java.lang.OutOfMemoryError: Java heap space" }, false, "java.lang.OutOfMemoryError"), "MLE");
});
