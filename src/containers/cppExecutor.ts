import { CPP_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class CppExecutor extends BaseExecutor {
    protected readonly image = CPP_IMAGE;
    protected readonly sourceFile = "main.cpp";
    protected readonly solutionFile = "solution.cpp";
    protected readonly compileCommand = ["g++", "-std=c++17", "-O2", "-o", "main", "main.cpp"];
    protected readonly runCommand = ["./main"];
    protected readonly outOfMemoryError = "std::bad_alloc";
}
