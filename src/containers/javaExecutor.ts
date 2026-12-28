import { JAVA_IMAGE, RUN_TIMEOUT_MS } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

/** The driver code of a problem has to define its main method in a class named Main. */
export default class JavaExecutor extends BaseExecutor {
    protected readonly image = JAVA_IMAGE;
    protected readonly sourceFile = "Main.java";
    protected readonly solutionFile = "Solution.java";
    protected readonly compileCommand = ["javac", "Main.java"];
    // Leaves room for the JVM's own memory inside the container limit
    protected readonly runCommand = ["java", "-XX:MaxRAMPercentage=70", "Main"];
    protected readonly outOfMemoryError = "java.lang.OutOfMemoryError";
    protected readonly runTimeoutMs = RUN_TIMEOUT_MS * 2; // JVM startup
}
