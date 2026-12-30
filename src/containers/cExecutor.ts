import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { C_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class CExecutor extends BaseExecutor {
    protected readonly language = {
        image: C_IMAGE,
        sourceFile: "main.c",
        solutionFile: "solution.c",
        compileCommand: ["gcc", "-std=gnu17", "-O2", "-include", "uthash.h", "-o", "main", "main.c", "-lm"],
        runCommand: ["./main"],
        timeFactor: LANGUAGE_INFO.C.timeFactor,
    };
}
