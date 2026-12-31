import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { BASH_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

// A script ends like its last command, and that is 1 if `grep` finds nothing or `[ ]` is false, which
// is no crash. Unknown commands, mistakes in awk and the like have other numbers.
const RUN = "bash main.sh; code=$?; [ $code -eq 1 ] && exit 0; exit $code";

/** The code before a solution saves the input as the file that the problem is about. */
export default class BashExecutor extends BaseExecutor {
    protected readonly language = {
        image: BASH_IMAGE,
        sourceFile: "main.sh",
        solutionFile: "solution.sh",
        compileCommand: ["bash", "-n", "main.sh"], // reports syntax errors as CE
        runCommand: ["bash", "-c", RUN],
        timeFactor: LANGUAGE_INFO.BASH.timeFactor,
    };
}
