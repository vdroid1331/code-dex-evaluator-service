import assert from "node:assert/strict";
import { test } from "node:test";

import isCorrect from "./checker";

test("ignores trailing whitespace and line-ending style", () => {
    assert.ok(isCorrect("1 2 \r\n3\n\n", "1 2\n3"));
});

test("keeps differences that matter", () => {
    assert.ok(!isCorrect("12", "1 2"));
    assert.ok(!isCorrect("1\n2", "1 2"));
    assert.ok(!isCorrect(" 1", "1"));
    assert.ok(!isCorrect("", "0"));
});
