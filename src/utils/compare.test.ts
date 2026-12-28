import assert from "node:assert/strict";
import { test } from "node:test";

import { hasSameItems, isClose, isSame } from "./compare";

test("exact: ignores trailing whitespace and line-ending style", () => {
    assert.ok(isSame("1 2 \r\n3\n\n", "1 2\n3"));
});

test("exact: keeps differences that matter", () => {
    assert.ok(!isSame("12", "1 2"));
    assert.ok(!isSame("1\n2", "1 2"));
    assert.ok(!isSame(" 1", "1"));
    assert.ok(!isSame("", "0"));
});

test("float: numbers may differ by the tolerance, absolute or relative", () => {
    assert.ok(isClose("0.3000000001", "0.3", 1e-6));
    assert.ok(isClose("2", "2.0", 1e-6));
    assert.ok(isClose("1.0000001E10", "10000000000", 1e-6));
    assert.ok(isClose("[1.5, 2]", "[1.5000001,2.0]", 1e-6));
    assert.ok(!isClose("0.31", "0.3", 1e-6));
});

test("float: everything else has to match", () => {
    assert.ok(!isClose("nan", "0.3", 1));
    assert.ok(!isClose("", "0.3", 1));
    assert.ok(!isClose("0x1", "1", 1e-6));
    assert.ok(!isClose("[1,2]", "[1]", 1));
    assert.ok(!isClose("1 2", "[1,2]", 1));
    assert.ok(!isClose("true", "false", 1));
});

test("unordered: items of a list", () => {
    assert.ok(hasSameItems("[3,1,2]\n", "[1,2,3]"));
    assert.ok(hasSameItems("[[1, 2],[]]", "[[],[1, 2]]"));
    assert.ok(hasSameItems("[\"b]\",\"a,\\\"\"]", "[\"a,\\\"\",\"b]\"]"));
    assert.ok(hasSameItems("[]", "[ ]"));
    assert.ok(!hasSameItems("[]", "[[]]"));
    assert.ok(!hasSameItems("[1,1,2]", "[1,2,2]"));
    assert.ok(!hasSameItems("[[2,1]]", "[[1,2]]"));
    assert.ok(!hasSameItems("[9007199254740993]", "[9007199254740992]"));
});

test("unordered: lines", () => {
    assert.ok(hasSameItems("b\na\n", "a\nb"));
    assert.ok(!hasSameItems("a\na", "a\nb"));
});
