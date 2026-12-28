import { Language } from "codedex-shared/contracts";

import CppExecutor from "../containers/cppExecutor";
import JavaExecutor from "../containers/javaExecutor";
import PythonExecutor from "../containers/pythonExecutor";
import CodeExecutorStrategy from "../types/CodeExecutorStrategy";

export default function createExecutor(codeLanguage: Language) : CodeExecutorStrategy {
    switch(codeLanguage) {
        case "CPP": return new CppExecutor();
        case "JAVA": return new JavaExecutor();
        case "PYTHON": return new PythonExecutor();
    }
}
