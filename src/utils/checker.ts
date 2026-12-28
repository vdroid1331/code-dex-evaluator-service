/**
 * Ignores trailing spaces on each line, blank lines at the end and Windows line
 * endings. Everything else has to match exactly.
 */
export function normalize(output: string) : string {
    return output
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map(line => line.trimEnd())
        .join("\n")
        .trimEnd();
}

export default function isCorrect(actual: string, expected: string) : boolean {
    return normalize(actual) === normalize(expected);
}
