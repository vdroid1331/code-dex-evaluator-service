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

export function isSame(actual: string, expected: string) : boolean {
    return normalize(actual) === normalize(expected);
}

/** Compares numbers with a tolerance, absolute or relative, and everything between them as text. */
export function isClose(actual: string, expected: string, tolerance: number) : boolean {
    const actualTokens = tokens(actual);
    const expectedTokens = tokens(expected);
    return actualTokens.length === expectedTokens.length && expectedTokens.every((wanted, i) => {
        if(actualTokens[i] === wanted) return true;
        const [a, b] = [toNumber(actualTokens[i]), toNumber(wanted)];
        return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(b)); // false for NaN
    });
}

const tokens = (text: string) => text.match(/[[\],]|[^\s[\],]+/g) ?? [];
const toNumber = (text: string) => /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text) ? Number(text) : NaN;

/** Whether two lists have the same items, or two texts the same lines, in any order. */
export function hasSameItems(actual: string, expected: string) : boolean {
    const [a, b] = [items(actual).sort(), items(expected).sort()];
    return a.length === b.length && a.every((item, i) => item === b[i]);
}

/** Splits "[[1,2],"a,b"]" into "[1,2]" and "\"a,b\"". Not parsed as JSON, which would round big numbers. */
function items(output: string) : string[] {
    const text = normalize(output);
    if(!text.startsWith("[") || !text.endsWith("]")) return text.split("\n");

    const found: string[] = [];
    let depth = 0;
    let start = 1;
    const end = text.length - 1;
    for(const { 0: token, index } of text.matchAll(/"(?:[^"\\]|\\.)*"|[[\],]/g)) {
        if(token === "[") depth++;
        else if(token === "]") depth--;
        else if(token === "," && depth === 1) {
            found.push(text.slice(start, index).trim());
            start = index + 1;
        }
    }
    const last = text.slice(start, end).trim();
    return last === "" && found.length === 0 ? [] : [...found, last];
}
