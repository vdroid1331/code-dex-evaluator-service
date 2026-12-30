// Comments and texts come first, so that nothing inside of them is taken for code
const TOKENS = /\/\/.*|\/\*[^]*?\*\/|"""[^]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<![\w$.])import\s[^;"'{}()]*;|(?<![\w$.])(?:class|interface|enum|record)\s/g;

/**
 * Java wants all imports before the first class, but a solution can come after ListNode or TreeNode.
 * So its imports move to the first line. Those that are in the right place stay there, and lines keep their numbers.
 */
export default function moveJavaImports(code: string) : string {
    const moved: string[] = [];
    let isAfterClass = false;
    const rest = code.replace(TOKENS, token => {
        if(/^(?:class|interface|enum|record)\s/.test(token)) isAfterClass = true;
        if(!isAfterClass || !/^import\s/.test(token)) return token;
        moved.push(token.replace(/\s+/g, " "));
        return token.replace(/[^\n]/g, "");
    });
    return moved.length > 0 ? `${moved.join(" ")} ${rest}` : code;
}
