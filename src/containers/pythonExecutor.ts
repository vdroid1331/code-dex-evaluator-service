import { PYTHON_IMAGE, RUN_TIMEOUT_MS } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

export default class PythonExecutor extends BaseExecutor {
    protected readonly image = PYTHON_IMAGE;
    protected readonly sourceFile = "main.py";
    protected readonly solutionFile = "solution.py";
    protected readonly compileCommand = ["python3", "-m", "py_compile", "main.py"]; // reports syntax errors as CE
    protected readonly runCommand = ["python3", "main.py"];
    protected readonly outOfMemoryError = "MemoryError";
    protected readonly runTimeoutMs = RUN_TIMEOUT_MS * 2; // interpreted
}
