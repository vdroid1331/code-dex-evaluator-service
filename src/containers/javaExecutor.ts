import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { JAVA_IMAGE } from "../utils/constants";
import moveJavaImports from "../utils/javaImports";
import BaseExecutor from "./baseExecutor";

const CLASSPATH = ".:/usr/local/libraries";

/** The driver code of a problem has to define its main method in a class named Main. */
export default class JavaExecutor extends BaseExecutor {
    protected readonly language = {
        image: JAVA_IMAGE,
        sourceFile: "Main.java",
        solutionFile: "Solution.java",
        prepareCode: moveJavaImports,
        // UsePerfData would write to /tmp, which is read-only
        compileCommand: ["javac", "-J-XX:-UsePerfData", "-cp", CLASSPATH, "Main.java"],
        // Leaves room for the JVM's own memory inside the container limit
        runCommand: ["java", "-XX:-UsePerfData", "-XX:MaxRAMPercentage=70", "-cp", CLASSPATH, "Main"],
        outOfMemoryError: "java.lang.OutOfMemoryError",
        timeFactor: LANGUAGE_INFO.JAVA.timeFactor,
    };
}
