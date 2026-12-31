import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { PYTORCH_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

/** Python with PyTorch. The code around a solution reads the tensors and prints the answer. */
export default class PyTorchExecutor extends BaseExecutor {
    protected readonly language = {
        image: PYTORCH_IMAGE,
        sourceFile: "main.py",
        solutionFile: "solution.py",
        compileCommand: ["python3", "-m", "py_compile", "main.py"], // reports syntax errors as CE
        runCommand: ["python3", "main.py"],
        outOfMemoryError: "DefaultCPUAllocator", // "not enough memory", or "can't allocate memory"
        timeFactor: LANGUAGE_INFO.PYTORCH.timeFactor,
        extraMemoryMb: 256, // PyTorch itself, before a solution does anything
    };
}
