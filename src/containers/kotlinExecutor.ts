import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { KOTLIN_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

const KOTLIN = "/usr/local/kotlin";

/** The driver code of a problem has to define a function named main outside of any class. */
export default class KotlinExecutor extends BaseExecutor {
    protected readonly language = {
        image: KOTLIN_IMAGE,
        sourceFile: "Main.kt",
        solutionFile: "solution.kt",
        // The archive has the classes of the compiler as they are in memory, so that it starts in a third of the time
        compileCommand: ["sh", "-c", `java -XX:-UsePerfData -XX:SharedArchiveFile=${KOTLIN}/compiler.jsa -XX:TieredStopAtLevel=1 -XX:+UseSerialGC -Xmx700m`
            + " -Djava.io.tmpdir=/sandbox -cp \"$KOTLIN_COMPILER\" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler"
            + ` -no-reflect -nowarn -kotlin-home ${KOTLIN} -d . Main.kt`],
        // Leaves room for the JVM's own memory inside the container limit
        runCommand: ["java", "-XX:-UsePerfData", "-XX:MaxRAMPercentage=70", "-cp", `.:${KOTLIN}/lib/kotlin-stdlib.jar`, "MainKt"],
        outOfMemoryError: "java.lang.OutOfMemoryError",
        timeFactor: LANGUAGE_INFO.KOTLIN.timeFactor,
    };
}
