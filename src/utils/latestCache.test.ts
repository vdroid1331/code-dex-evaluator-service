import assert from "node:assert/strict";
import { test } from "node:test";

import LatestCache from "./latestCache";

test("only returns the version that was asked for", () => {
    const cache = new LatestCache(2);
    cache.set("a", { version: "1" });
    assert.ok(cache.get("a", "1"));
    assert.equal(cache.get("a", "2"), undefined);
    assert.equal(cache.get("a"), undefined);
});

test("forgets what was used least recently", () => {
    const cache = new LatestCache(2);
    cache.set("a", { version: "1" });
    cache.set("b", { version: "1" });
    cache.get("a", "1");
    cache.set("c", { version: "1" });
    assert.deepEqual(["a", "b", "c"].map(key => cache.get(key, "1") !== undefined), [true, false, true]);
});
