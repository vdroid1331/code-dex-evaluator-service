const GODS = "github.com/emirpasic/gods/";

/** What a solution may use without an import, and a name in each package: Go refuses imports that aren't used. */
const STANDARD: Record<string, [path: string, name: string]> = {
    atomic: ["sync/atomic", "AddInt64"], big: ["math/big", "NewInt"], cmplx: ["math/cmplx", "Abs"], regexp: ["regexp", "Compile"],
    ring: ["container/ring", "New"], sync: ["sync", "OnceFunc"], time: ["time", "Now"], utf8: ["unicode/utf8", "RuneLen"]
};
/** Those of gods, with the function that all versions have and how many types it is made for. */
const STRUCTURES: Record<string, [path: string, name: string, types: number]> = {
    arraylist: ["lists", "New", 1], doublylinkedlist: ["lists", "New", 1], singlylinkedlist: ["lists", "New", 1],
    hashbidimap: ["maps", "New", 2], hashmap: ["maps", "New", 2], linkedhashmap: ["maps", "New", 2], treebidimap: ["maps", "NewWith", 2], treemap: ["maps", "NewWith", 2],
    arrayqueue: ["queues", "New", 1], circularbuffer: ["queues", "New", 1], linkedlistqueue: ["queues", "New", 1], priorityqueue: ["queues", "NewWith", 1],
    hashset: ["sets", "New", 1], linkedhashset: ["sets", "New", 1], treeset: ["sets", "NewWith", 1],
    arraystack: ["stacks", "New", 1], linkedliststack: ["stacks", "New", 1],
    avltree: ["trees", "NewWith", 2], binaryheap: ["trees", "NewWith", 1], btree: ["trees", "NewWith", 2], redblacktree: ["trees", "NewWith", 2]
};

const IMPORT = /^import[ \t]*(?:\(([^)]*)\)|([^\n(]+))/gm;
const COMMENTS_AND_TEXTS = /\/\/.*|\/\*[^]*?\*\/|`[^`]*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;

type Import = { path: string, alias?: string };

function parseImports(block: string) : Import[] {
    return [...block.replace(/\/\/.*/g, "").matchAll(/(?:([\w.]+)[ \t]+)?["`]([^"`\n]+)["`]/g)].map(([, alias, path]) => ({ alias, path }));
}

/** The last part of its path, but not if that is a version. */
const nameOf = ({ alias, path }: Import) => alias ?? path.replace(/\/v\d+$/, "").replace(/^.*\//, "");

/** Version 2 has type parameters, and version 1 values of any type. */
function isFirstVersion(code: string) : boolean {
    const names = Object.keys(STRUCTURES).join("|");
    if(new RegExp(`(?<![\\w.])(?:${names})\\.\\w+\\[`).test(code)) return false;
    return new RegExp(`(?<![\\w.])(?:${names})\\.New(?:\\(|With\\w+Comparator)|(?<![\\w.])utils\\.\\w+Comparator|\\b(?:any|interface\\{\\})\\) int\\b`).test(code);
}

/**
 * Go wants all imports before any other code, but a solution comes after the driver code. So its
 * imports move to the first line, together with those that it needs and doesn't have. Lines keep their numbers.
 */
export default function addGoImports(code: string) : string {
    const found = [...code.matchAll(IMPORT)].map(([, block, line]) => parseImports(block ?? line));
    if(!/^package main\b/.test(code)) return code;

    const [own = [], ...others] = found;
    let isFirst = true;
    const rest = code.replace(IMPORT, text => {
        if(!isFirst) return text.replace(/[^\n]/g, "");
        isFirst = false;
        return text;
    });
    const plain = rest.replace(COMMENTS_AND_TEXTS, "");
    const isUsed = (name: string) => new RegExp(`(?<![\\w.])${name}\\.[A-Z]`).test(plain);
    const isDeclared = (name: string) => new RegExp(`^(?:func|var|type|const)[ \\t]+${name}\\b`, "m").test(plain);

    const names = new Set(own.map(nameOf));
    const added: Import[] = [];
    const uses: string[] = [];
    // As on LeetCode, one that isn't used is no error
    for(const item of others.flat()) {
        const name = nameOf(item);
        if(names.has(name) || !(isUsed(name) || name === "_" || name === ".")) continue;
        if(name !== "_" && name !== ".") names.add(name);
        added.push(item);
    }
    const add = (name: string, path: string, use: string) => {
        if(names.has(name) || !isUsed(name) || isDeclared(name)) return;
        added.push({ path });
        // It could be used only by a variable with the same name
        uses.push(`var _ = ${name}.${use}`);
    };
    for(const [name, [path, use]] of Object.entries(STANDARD)) add(name, path, use);
    const isFirstOne = isFirstVersion(plain);
    for(const [name, [folder, use, types]] of Object.entries(STRUCTURES)) {
        add(name, `${GODS}${isFirstOne ? "" : "v2/"}${folder}/${name}`, isFirstOne ? use : `${use}[${Array(types).fill("int").join(", ")}]`);
    }
    if(isFirstOne) add("utils", `${GODS}utils`, "IntComparator");

    if(added.length === 0 && others.length === 0) return code;
    const line = added.map(({ alias, path }) => `; import ${alias ? `${alias} ` : ""}"${path}"`).join("");
    return [rest.replace("package main", `package main${line}`), ...uses].join("\n");
}
