import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { NODE_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

/** Leaves room for what is outside of V8's heap, and allows recursion that is about as deep as in C++. */
export const NODE = ["node", "--max-old-space-size-percentage=70", "--stack-size=6000", "--require=/usr/local/lib/libraries.cjs"];
export const OUT_OF_HEAP = "JavaScript heap out of memory";

export default class JavaScriptExecutor extends BaseExecutor {
    protected readonly language = {
        image: NODE_IMAGE,
        sourceFile: "main.cjs", // .js would become a module once it has an import
        solutionFile: "solution.js",
        compileCommand: ["node", "--no-warnings", "--check", "main.cjs"],
        runCommand: [...NODE, "main.cjs"],
        outOfMemoryError: OUT_OF_HEAP,
        timeFactor: LANGUAGE_INFO.JAVASCRIPT.timeFactor,
    };
}
