import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { CPP_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class CppExecutor extends BaseExecutor {
    protected readonly language = {
        image: CPP_IMAGE,
        sourceFile: "main.cpp",
        solutionFile: "solution.cpp",
        compileCommand: ["g++", "-std=c++23", "-O2", "-o", "main", "main.cpp"],
        runCommand: ["./main"],
        outOfMemoryError: "std::bad_alloc",
        timeFactor: LANGUAGE_INFO.CPP.timeFactor,
    };
}
