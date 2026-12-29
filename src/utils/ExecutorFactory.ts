import { Language } from "codedex-shared/contracts";

import CppExecutor from "../containers/cppExecutor";
import JavaExecutor from "../containers/javaExecutor";
import JavaScriptExecutor from "../containers/javaScriptExecutor";
import PythonExecutor from "../containers/pythonExecutor";
import TypeScriptExecutor from "../containers/typeScriptExecutor";
import CodeExecutorStrategy from "../types/CodeExecutorStrategy";

export default function createExecutor(codeLanguage: Language) : CodeExecutorStrategy {
    switch(codeLanguage) {
        case "CPP": return new CppExecutor();
        case "JAVA": return new JavaExecutor();
        case "PYTHON": return new PythonExecutor();
        case "JAVASCRIPT": return new JavaScriptExecutor();
        case "TYPESCRIPT": return new TypeScriptExecutor();
    }
}
