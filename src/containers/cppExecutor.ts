import { CPP_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class CppExecutor extends BaseExecutor {
    protected readonly language = {
        image: CPP_IMAGE,
        sourceFile: "main.cpp",
        solutionFile: "solution.cpp",
        compileCommand: ["g++", "-std=c++17", "-O2", "-o", "main", "main.cpp"],
        runCommand: ["./main"],
        outOfMemoryError: "std::bad_alloc",
        timeFactor: 1,
    };
}
