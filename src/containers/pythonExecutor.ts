import { PYTHON_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class PythonExecutor extends BaseExecutor {
    protected readonly language = {
        image: PYTHON_IMAGE,
        sourceFile: "main.py",
        solutionFile: "solution.py",
        compileCommand: ["python3", "-m", "py_compile", "main.py"], // reports syntax errors as CE
        runCommand: ["python3", "main.py"],
        outOfMemoryError: "MemoryError",
        timeFactor: 2, // interpreted
    };
}
