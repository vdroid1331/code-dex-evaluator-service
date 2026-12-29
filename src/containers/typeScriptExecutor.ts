import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { NODE_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";
import { NODE, OUT_OF_HEAP } from "./javaScriptExecutor";

// Types are removed, not checked: the TypeScript compiler would take seconds. Blanks replace them,
// so every line stays where it was. Only for enums and the like, code has to be rewritten, and
// then a source map tells where it came from.
const COMPILER = `
const { readFileSync, writeFileSync } = require("fs");
const { stripTypeScriptTypes } = require("module");
const { compileFunction } = require("vm");
const source = readFileSync("main.ts", "utf8");
const sourceUrl = "main.ts";
let code;
try {
    code = stripTypeScriptTypes(source, { sourceUrl });
} catch (error) {
    if (error.code !== "ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX") {
        console.error(error.stack); // has the place in the code
        process.exit(1);
    }
    code = stripTypeScriptTypes(source, { mode: "transform", sourceMap: true, sourceUrl });
}
compileFunction(code, ["exports", "require", "module", "__filename", "__dirname"], { filename: sourceUrl });
writeFileSync("main.cjs", code);`;

export default class TypeScriptExecutor extends BaseExecutor {
    protected readonly language = {
        image: NODE_IMAGE,
        sourceFile: "main.ts",
        solutionFile: "solution.ts",
        compileCommand: ["node", "--disable-warning=ExperimentalWarning", "--eval", COMPILER],
        runCommand: [...NODE, "--enable-source-maps", "main.cjs"],
        outOfMemoryError: OUT_OF_HEAP,
        timeFactor: LANGUAGE_INFO.TYPESCRIPT.timeFactor,
    };
}
