import assert from "node:assert/strict";
import { test } from "node:test";

import decodeDockerStream from "./dockerHelper";

function frame(type: number, payload: Buffer | string) : Buffer {
    const body = Buffer.from(payload);
    const header = Buffer.alloc(8);
    header[0] = type;
    header.writeUInt32BE(body.length, 4);
    return Buffer.concat([header, body]);
}

test("separates interleaved stdout and stderr", () => {
    const stream = Buffer.concat([frame(1, "a"), frame(2, "warn"), frame(1, "b\n")]);
    assert.deepEqual(decodeDockerStream(stream), { stdout: "ab\n", stderr: "warn" });
});

test("reads lengths above 255 bytes", () => {
    const text = "x".repeat(70000);
    assert.equal(decodeDockerStream(frame(1, text)).stdout, text);
});

test("joins a character split across frames", () => {
    const bytes = Buffer.from("é");
    const stream = Buffer.concat([frame(1, bytes.subarray(0, 1)), frame(1, bytes.subarray(1))]);
    assert.equal(decodeDockerStream(stream).stdout, "é");
});

test("tolerates an empty stream and a cut-off header", () => {
    assert.deepEqual(decodeDockerStream(Buffer.alloc(0)), { stdout: "", stderr: "" });
    const stream = Buffer.concat([frame(1, "ok"), Buffer.from([1, 0, 0])]);
    assert.equal(decodeDockerStream(stream).stdout, "ok");
});
