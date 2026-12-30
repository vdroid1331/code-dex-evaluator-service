import assert from "node:assert/strict";
import { test } from "node:test";

import addGoImports from "./goImports";

const START = "package main\n\nimport (\n    \"fmt\"\n    \"math/rand\"\n    driverDebug \"runtime/debug\"\n)\n";
const firstLine = (solution: string) => addGoImports(START + solution).split("\n")[0];
const GODS = "github.com/emirpasic/gods";

test("code that needs nothing else stays as it is", () => {
    assert.equal(addGoImports(`${START}func f() { fmt.Println(rand.Intn(2)) }`), `${START}func f() { fmt.Println(rand.Intn(2)) }`);
    // Only in comments, texts, fields and variables of its own
    assert.equal(firstLine("// time.Now\nvar s = \"big.Int\"\nfunc f() { x.time.Now() }"), "package main");
    assert.equal(firstLine("type ring struct{ Len int }\nfunc f() { ring.Do() }"), "package main");
});

test("adds packages that a solution uses, in the version that it was written for", () => {
    assert.equal(firstLine("func f() { time.Now() }"), "package main; import \"time\"");
    assert.equal(firstLine("var t = redblacktree.New[int, int]()"), `package main; import "${GODS}/v2/trees/redblacktree"`);
    assert.equal(firstLine("var t = redblacktree.NewWith(func(a, b pair) int { return a.x - b.x })"), `package main; import "${GODS}/v2/trees/redblacktree"`);
    assert.equal(firstLine("var t = redblacktree.NewWithIntComparator()"), `package main; import "${GODS}/trees/redblacktree"`);
    assert.equal(firstLine("var t = treeset.NewWith(func(a, b any) int { return 0 })"), `package main; import "${GODS}/sets/treeset"`);
    assert.equal(firstLine("var t = treeset.NewWith(utils.IntComparator)"), `package main; import "${GODS}/sets/treeset"; import "${GODS}/utils"`);
});

test("moves the imports of a solution to the first line, and keeps the lines", () => {
    const solution = "import (\n    \"fmt\"\n    \"time\" // for Now\n    \"os\"\n    rbt \"github.com/emirpasic/gods/v2/trees/redblacktree\"\n)\nimport \"math/big\"\nvar x = big.NewInt(1)\nvar t = rbt.New[int, int]()\nvar n = time.Now()";
    const code = addGoImports(START + solution);
    // Neither those that are there nor those that aren't used
    assert.equal(code.split("\n")[0], `package main; import "time"; import rbt "${GODS}/v2/trees/redblacktree"; import "math/big"`);
    const lineOf = (text: string, line: string) => text.split("\n").indexOf(line);
    assert.equal(lineOf(code, "var n = time.Now()"), lineOf(START + solution, "var n = time.Now()"));
    assert.equal(code.match(/^import/gm)?.length, 1);
});
