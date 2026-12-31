import assert from "node:assert/strict";
import { test } from "node:test";

import toSolutionLines from "./sourceLines";

const position = { offset: 10, count: 5 }; // the solution is on lines 11 to 15

test("C++ errors and the code they show", () => {
    const text = "main.cpp: In member function 'int Solution::f()':\nmain.cpp:13:9: error: 'x' was not declared\n   13 |  return x;\n      |         ^\n";
    assert.equal(
        toSolutionLines(text, "main.cpp", "solution.cpp", position),
        "solution.cpp: In member function 'int Solution::f()':\nsolution.cpp:3:9: error: 'x' was not declared\n    3 |  return x;\n      |         ^\n"
    );
});

test("Java errors and stack traces", () => {
    assert.equal(toSolutionLines("Main.java:11: error: ';' expected", "Main.java", "Solution.java", position), "Solution.java:1: error: ';' expected");
    assert.equal(
        toSolutionLines("Exception in thread \"main\" E\n\tat java.base/A.b(A.java:12)\n\tat Solution.f(Main.java:15)\n\tat Main.main(Main.java:40)\n", "Main.java", "Solution.java", position),
        "Exception in thread \"main\" E\n\tat java.base/A.b(A.java:12)\n\tat Solution.f(Solution.java:5)\n"
    );
});

test("Python stack traces without the driver's frames", () => {
    const text = "Traceback (most recent call last):\n  File \"/sandbox/main.py\", line 42, in <module>\n    _answer = Solution().f(*_args)\n              ^^^^^^^\n  File \"/sandbox/main.py\", line 13, in f\n    return a[9]\n           ~^^^\nIndexError: list index out of range\n";
    assert.equal(
        toSolutionLines(text, "main.py", "solution.py", position),
        "Traceback (most recent call last):\n  File \"solution.py\", line 3, in f\n    return a[9]\n           ~^^^\nIndexError: list index out of range\n"
    );
});

test("Python syntax errors that end up in the driver code", () => {
    const text = "  File \"main.py\", line 17\n    def _line():\n    ^\nIndentationError: expected an indented block after 'if' statement on line 15\n";
    assert.equal(toSolutionLines(text, "main.py", "solution.py", position), "IndentationError: expected an indented block after 'if' statement on line 5\n");
});

test("Python indentation errors", () => {
    const fix = (text: string) => toSolutionLines(text, "main.py", "solution.py", position);
    assert.equal(
        fix("Sorry: IndentationError: expected an indented block after 'if' statement on line 15 (main.py, line 18)"),
        "IndentationError: expected an indented block after 'if' statement on line 5"
    );
    assert.equal(fix("Sorry: IndentationError: unexpected indent (main.py, line 13)"), "IndentationError: unexpected indent (solution.py, line 3)");
});

test("lines outside the solution, and jobs without a position", () => {
    assert.equal(toSolutionLines("main.cpp:10:1: error\nmain.cpp:16:1: error", "main.cpp", "solution.cpp", position), "driver code:1: error\ndriver code:1: error");
    assert.equal(toSolutionLines("main.cpp:13:9: error", "main.cpp", "solution.cpp"), "main.cpp:13:9: error");
});

test("Node.js errors without its own frames", () => {
    const text = "/sandbox/main.cjs:13\n  return a.b.c;\n             ^\n\nTypeError: no\n    at f (/sandbox/main.cjs:13:14)\n    at Object.<anonymous> (/sandbox/main.cjs:30:5)\n    at Module._compile (node:internal/modules/cjs/loader:1:2)\n\nNode.js v24.24.0\n";
    assert.equal(toSolutionLines(text, "main.cjs", "solution.js", position), "solution.js:3\n  return a.b.c;\n             ^\n\nTypeError: no\n    at f (solution.js:3:14)\n");
    assert.equal(toSolutionLines("main.ts:11\nlet x: = 3;\n       ^\n\nSyntaxError: no\n", "main.ts", "solution.ts", position), "solution.ts:1\nlet x: = 3;\n       ^\n\nSyntaxError: no\n");
});

test("Go errors without the frames of the driver", () => {
    const fix = (text: string) => toSolutionLines(text, "main.go", "solution.go", position);
    assert.equal(fix("main.go:13:3: declared and not used: x\n"), "solution.go:3:3: declared and not used: x\n");
    assert.equal(
        fix("panic: runtime error: index out of range [3] with length 1\n\ngoroutine 1 [running]:\nmain.at(...)\n\t/sandbox/main.go:13\nmain.main()\n\t/sandbox/main.go:40 +0x20\n"),
        "panic: runtime error: index out of range [3] with length 1\n\ngoroutine 1 [running]:\nmain.at(...)\n\tsolution.go:3\n"
    );
    assert.equal(
        fix("runtime: goroutine stack exceeds 1-byte limit\nruntime: sp=0x5f stack=[0x5f, 0x60]\nfatal error: stack overflow\n\nruntime stack:\nruntime.throw({0x9?, 0x2?})\n\t$GOROOT/src/runtime/panic.go:1245 +0x38 fp=0xf\n\ngoroutine 1 gp=0x5f m=0 mp=0x14 [running]:\nmain.rec(0x3?)\n\t/sandbox/main.go:13 +0x3c fp=0x5f sp=0x5f pc=0x8d\n"),
        "runtime: goroutine stack exceeds 1-byte limit\nfatal error: stack overflow\n\ngoroutine 1 [running]:\nmain.rec(...)\n\tsolution.go:3\n"
    );
});

test("Bash errors, also those after the last line", () => {
    const fix = (text: string) => toSolutionLines(text, "main.sh", "solution.sh", position);
    assert.equal(fix("main.sh: line 12: foo: command not found\n"), "solution.sh: line 2: foo: command not found\n");
    assert.equal(fix("main.sh: line 13: syntax error near unexpected token `fi'\nmain.sh: line 13: `fi'\n"), "solution.sh: line 3: syntax error near unexpected token `fi'\nsolution.sh: line 3: `fi'\n");
    assert.equal(fix("main.sh: line 16: syntax error: unexpected end of file from `if' command on line 12\n"), "solution.sh: line 5: syntax error: unexpected end of file from `if' command on line 2\n");
});
