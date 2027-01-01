// Checks the projects for the sandbox: their solution has to pass everything, and with the first files, something has
// to fail in each milestone. npm run check:projects, with a part of a title behind "--" if not all are wanted
import { ProjectRunData } from "codedex-shared/contracts";
import { createRequire } from "module";
import { resolve } from "path";

import runProject from "./containers/projectRunner";

type Files = Record<string, string>;
type Project = {
    title: string,
    workspace?: { files: Files, setup: string, solution: Files, sandbox?: { environment: ProjectRunData["environment"], command: string } },
    milestones: { id: string, tests: { name: string, code: string }[] }[]
};

async function main() {
    const service = resolve(process.env.PROBLEMS ?? "../code-dex-problem-service");
    const { projects } = createRequire(__filename)(resolve(service, "src/utils/learnFiles.js")).readLearnFiles() as { projects: Project[] };
    const only = process.argv[2]?.toLowerCase() ?? "";
    const wanted = projects.filter(({ title, workspace }) => workspace?.sandbox && title.toLowerCase().includes(only));
    if(wanted.length === 0) throw new Error("There is no such project");

    let failed = 0;
    const say = (isRight: boolean, text: string) => {
        if(!isRight) failed++;
        console.log(`${isRight ? "ok  " : "FAIL"} ${text}`);
    };
    await Promise.all(wanted.map(async ({ title, workspace, milestones }) => {
        const { files, setup, solution, sandbox } = workspace!;
        const { environment, command } = sandbox!;
        for(const [name, folder] of [["solution", solution], ["what users start with", files]] as const) {
            const { program } = await runProject({ environment, files: folder, setup, tests: [], command: command.split(" ") });
            say(program?.exitCode === 0, `${title}, ${name}, ${command} (${program?.timeMs} ms)${program?.exitCode === 0 ? "" : `\n${program?.errors}${program?.message}`}`);
            for(const { id, tests } of milestones) {
                const { tests: results } = await runProject({ environment, files: folder, setup, tests: tests.map(({ name, code }) => ({ id: name, code })) });
                const passed = results.filter(({ isPassed }) => isPassed).length;
                const isRight = name === "solution" ? passed === tests.length : passed < tests.length;
                const reasons = results.flatMap(({ isPassed, message }, i) => (!isPassed && (name === "solution" || process.env.LOUD) ? [`\n       ${tests[i].name}: ${message}`] : []));
                say(isRight, `${title}, ${name}, ${id} (${passed}/${tests.length}, ${results.reduce((sum, { timeMs }) => sum + timeMs, 0)} ms)${reasons.join("")}`);
            }
        }
    }));
    if(failed > 0) process.exitCode = 1;
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
