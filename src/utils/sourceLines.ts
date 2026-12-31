import { SolutionPosition } from "codedex-shared/contracts";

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

    if(/\.(cjs|ts)$/.test(sourceFile)) text = cleanNodeError(text, new RegExp(`\\b${file}:(\\d+)`), toSolutionLine);
    if(sourceFile.endsWith(".go")) text = cleanGoError(text, new RegExp(`${file}:(\\d+)`), toSolutionLine);
    if(sourceFile.endsWith(".sh")) text = cleanBashError(text, new RegExp(`^${file}: line (\\d+)`, "gm"), solutionFile, position);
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

/** Something that is never closed is only noticed after the last line. The code before the solution has no errors. */
function cleanBashError(text: string, start: RegExp, solutionFile: string, { offset, count }: SolutionPosition) : string {
    const toLine = (line: string) => Math.min(Math.max(Number(line) - offset, 1), count);
    return text
        .replace(start, (_, line) => `${solutionFile}: line ${toLine(line)}`)
        .replace(/( command on line )(\d+)$/gm, (_, before, line) => before + toLine(line));
}

const MAX_GO_FRAMES = 10;

/** Go shows a function and then where it is, and its own state if the stack was too small. */
function cleanGoError(text: string, position: RegExp, toSolutionLine: (line: string) => number | null) : string {
    let frames = 0;
    return text
        .replace(/^[^\t\n]+\n\t\S+:\d+.*(?:\n|$)/gm, frame => {
            const line = frame.match(position)?.[1];
            if(line === undefined || toSolutionLine(line) === null || ++frames > MAX_GO_FRAMES) return "";
            // Without addresses
            return frame.replace(/\([^\n]*\b0x[^\n]*\)\n/, "(...)\n").replace(/ (?:\+0x|fp=)[^\n]*/, "");
        })
        .replace(/^(?:runtime: sp=|\[signal |\.\.\.).*\n/gm, "")
        .replace(/^runtime stack:\n+/m, "")
        .replace(/^(goroutine \d+) gp=.* (\[.*\]:)$/gm, "$1 $2");
}

/** Node.js also shows its own frames, its version and the code of the error. */
function cleanNodeError(text: string, position: RegExp, toSolutionLine: (line: string) => number | null) : string {
    return text
        .replace(/^ {4}at .*(?:\n|$)/gm, frame => {
            const line = frame.match(position)?.[1];
            return line !== undefined && toSolutionLine(line) !== null ? frame : "";
        })
        .replace(/ \{\n {2}code: '\w+'\n\}/, "")
        .replace(/\s*^Node\.js v[\d.]+\s*$/m, "\n");
}
