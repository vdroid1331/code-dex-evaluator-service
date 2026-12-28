import { Checker } from "codedex-shared/contracts";

import CustomChecker from "../containers/customChecker";
import { hasSameItems, isClose, isSame } from "./compare";

export type Answer = { input: string, output: string };

export interface OutputChecker {
    /** `answer` has the input of a test and the expected output. */
    isCorrect(answer: Answer, actual: string) : boolean | Promise<boolean>;
    close() : Promise<void>;
}

const textChecker = (isCorrect: OutputChecker["isCorrect"]) : OutputChecker => ({ isCorrect, close: async () => {} });

/** `tests` is how many outputs will be checked at most. */
export default function createChecker(checker: Checker, tests: number) : OutputChecker {
    switch(checker.type) {
        case "exact": return textChecker(({ output }, actual) => isSame(actual, output));
        case "float": return textChecker(({ output }, actual) => isClose(actual, output, checker.tolerance));
        case "unordered": return textChecker(({ output }, actual) => hasSameItems(actual, output));
        case "custom": return new CustomChecker(checker.code, tests);
    }
}
