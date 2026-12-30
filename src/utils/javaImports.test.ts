import assert from "node:assert/strict";
import { test } from "node:test";

import moveJavaImports from "./javaImports";

const START = "import java.util.*;\n\nclass ListNode {\n    int val;\n}\n\n";

test("imports after a class move to the first line, and all lines stay where they are", () => {
    const solution = "import java.util.regex.Pattern;\nimport static java.lang.Math.max; import java.time.*;\nclass Solution {\n}";
    assert.equal(
        moveJavaImports(START + solution),
        `import java.util.regex.Pattern; import static java.lang.Math.max; import java.time.*; ${START}\n \nclass Solution {\n}`
    );
});

test("everything else stays as it is", () => {
    const same = (code: string) => assert.equal(moveJavaImports(code), code);
    same("import java.util.*;\n\nimport java.util.regex.Pattern;\nclass Solution {}");
    same(`${START}// import a.B;\n/*\nimport a.B;\n*/\nclass Solution { String s = "import a.B;"; String t = """\n  import a.B;\n  """; }`);
    same(`${START}class Solution { int important = 1; int f() { return this.important; } }`);
    same("// a class for this\nimport java.util.regex.Pattern;\nclass Solution {}");
});
