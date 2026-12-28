/** Where the user's solution is in the source file. The driver code is around it. */
export type SolutionPosition = {
    /** Lines before the solution */
    offset: number,
    /** Lines in the solution */
    count: number
};

/**
 * Rewrites compiler errors and stack traces so that lines are numbered as in the
 * user's editor. Stack frames of the driver code are left out.
 */
export default function toSolutionLines(
    text: string,
    sourceFile: string,
    solutionFile: string,
    position?: SolutionPosition
) : string {
    if(!position) return text; // queued before positions were sent

    const { offset, count } = position;
    const toSolutionLine = (line: string) => {
        const number = Number(line) - offset;
        return number >= 1 && number <= count ? number : null;
    };
    const file = `(?:/sandbox/)?${sourceFile.replace(".", "\\.")}`;

    return text
        // Python: a frame is its File line, then the indented code it shows
        .replace(new RegExp(`^ +File "${file}", line (\\d+)(.*)\\n((?: {4,}.*(?:\\n|$))*)`, "gm"), (_, line, rest, code) => {
            const number = toSolutionLine(line);
            return number === null ? "" : `  File "${solutionFile}", line ${number}${rest}\n${code}`;
        })
        // Python reports bad indentation as "Sorry: IndentationError: ... (main.py, line 5)"
        .replace(new RegExp(`^Sorry: (.*) \\(${file}, line (\\d+)\\)`, "gm"), (_, message, line) => {
            const number = toSolutionLine(line);
            return number === null ? message : `${message} (${solutionFile}, line ${number})`;
        })
        // Python: "expected an indented block after 'if' statement on line 5"
        .replace(/^(\w+Error: .* on line )(\d+)/gm, (all, start, line) => {
            const number = toSolutionLine(line);
            return number === null ? all : start + number;
        })
        // Java: a frame is one line
        .replace(new RegExp(`^\\tat .*\\(${file}:(\\d+)\\)(?:\\n|$)`, "gm"), (frame, line) =>
            toSolutionLine(line) === null ? "" : frame)
        // C++: the code it shows has line numbers too
        .replace(/^( *\d+) \|/gm, (all, line) => {
            const number = toSolutionLine(line);
            return number === null ? all : `${String(number).padStart(line.length)} |`;
        })
        .replace(new RegExp(`${file}(?::(\\d+))?`, "g"), (_, line) => {
            if(line === undefined) return solutionFile;
            const number = toSolutionLine(line);
            return number === null ? "driver code" : `${solutionFile}:${number}`;
        });
}
