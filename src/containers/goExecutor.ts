import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { GO_IMAGE } from "../utils/constants";
import addGoImports from "../utils/goImports";
import BaseExecutor from "./baseExecutor";

const GO = "/usr/local/go";

export default class GoExecutor extends BaseExecutor {
    protected readonly language = {
        image: GO_IMAGE,
        sourceFile: "main.go",
        solutionFile: "solution.go",
        prepareCode: addGoImports,
        // What `go build` does, but without looking for changes in the standard library
        compileCommand: ["sh", "-c", `${GO}/bin/compile -p main -importcfg ${GO}/importcfg -pack -o main.a main.go`
            + ` && ${GO}/bin/link -importcfg ${GO}/importcfg -s -w -o main main.a`],
        // Go doesn't know the limit of the container, and would let garbage pile up until it is killed
        runCommand: ["sh", "-c", "max=$(cat /sys/fs/cgroup/memory.max 2>/dev/null) && export GOMEMLIMIT=$((max / 10 * 9)); exec ./main"],
        outOfMemoryError: "runtime: out of memory",
        timeFactor: LANGUAGE_INFO.GO.timeFactor,
    };
}
