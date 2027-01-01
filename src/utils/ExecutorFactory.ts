import { Language } from "codedex-shared/contracts";

import BashExecutor from "../containers/bashExecutor";
import CExecutor from "../containers/cExecutor";
import CppExecutor from "../containers/cppExecutor";
import GoExecutor from "../containers/goExecutor";
import JavaExecutor from "../containers/javaExecutor";
import JavaScriptExecutor from "../containers/javaScriptExecutor";
import KotlinExecutor from "../containers/kotlinExecutor";
import MySqlExecutor from "../containers/mysqlExecutor";
import PandasExecutor from "../containers/pandasExecutor";
import PythonExecutor from "../containers/pythonExecutor";
import PyTorchExecutor from "../containers/pyTorchExecutor";
import SqlExecutor from "../containers/sqlExecutor";
import TypeScriptExecutor from "../containers/typeScriptExecutor";
import CodeExecutorStrategy from "../types/CodeExecutorStrategy";

export default function createExecutor(codeLanguage: Language) : CodeExecutorStrategy {
    switch(codeLanguage) {
        case "BASH": return new BashExecutor();
        case "C": return new CExecutor();
        case "CPP": return new CppExecutor();
        case "GO": return new GoExecutor();
        case "JAVA": return new JavaExecutor();
        case "PYTHON": return new PythonExecutor();
        case "JAVASCRIPT": return new JavaScriptExecutor();
        case "KOTLIN": return new KotlinExecutor();
        case "MYSQL": return new MySqlExecutor();
        case "PANDAS": return new PandasExecutor();
        case "PYTORCH": return new PyTorchExecutor();
        case "SQL": return new SqlExecutor();
        case "TYPESCRIPT": return new TypeScriptExecutor();
    }
}
