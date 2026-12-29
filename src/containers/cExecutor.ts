import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { CPP_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class CExecutor extends BaseExecutor {
    protected readonly language = {
        image: CPP_IMAGE,
        sourceFile: "main.c",
        solutionFile: "solution.c",
        compileCommand: ["gcc", "-std=gnu17", "-O2", "-o", "main", "main.c", "-lm"],
        runCommand: ["./main"],
        timeFactor: LANGUAGE_INFO.C.timeFactor,
    };
}
