import { buffer } from "node:stream/consumers";

import Docker from "dockerode";
import { pack } from "tar-stream";

import { MAX_OUTPUT_BYTES } from "../utils/constants";
import createContainer, { SANDBOX_DIR } from "./containerFactory";
import decodeDockerStream from "./dockerHelper";

const WRITE_TIMEOUT_MS = 10000;

export type CommandResult = {
    stdout: string,
    stderr: string,
    exitCode: number | null, // null when the command was cut off
    timeMs: number,
    timedOut: boolean,
    outputExceeded: boolean
};

/** One running container, for one submission. */
export default class Sandbox {
    private constructor(private readonly container: Docker.Container) {}

    static async start(imageName: string, lifetimeSeconds: number, diskMb?: number) : Promise<Sandbox> {
        const container = await createContainer(imageName, lifetimeSeconds, diskMb);
        const sandbox = new Sandbox(container);
        try {
            await container.start();
        } catch (error) {
            await sandbox.destroy();
            throw error;
        }
        return sandbox;
    }

    /**
     * Copies files in as a tar archive, so their content never passes through a shell.
     * Docker's own way to copy files refuses containers with a read-only root.
     */
    async writeFiles(files: Record<string, string>) : Promise<void> {
        const archive = pack();
        for(const [name, content] of Object.entries(files)) {
            archive.entry({ name, mode: 0o644 }, content);
        }
        archive.finalize();
        const { exitCode, stderr } = await this.run(["tar", "-x"], WRITE_TIMEOUT_MS, await buffer(archive));
        if(exitCode !== 0) throw new Error(`Could not copy files into the sandbox: ${stderr}`);
    }

    /**
     * Runs a command, with `input` as its stdin. If it exceeds the time or output limit, the
     * whole container is killed.
     */
    async run(command: string[], timeoutMs: number, input: string | Buffer = "") : Promise<CommandResult> {
        const exec = await this.container.exec({
            Cmd: command,
            WorkingDir: SANDBOX_DIR,
            AttachStdin: true,
            AttachStdout: true,
            AttachStderr: true,
        });

        const startedAt = performance.now();
        const stream = await exec.start({ hijack: true, stdin: true });

        const chunks: Buffer[] = [];
        let size = 0;
        let timedOut = false;
        let outputExceeded = false;

        await new Promise<void>((res, rej) => {
            const stop = () => {
                clearTimeout(timer);
                this.kill().then(res, rej);
            };
            const timer = setTimeout(() => {
                timedOut = true;
                stop();
            }, timeoutMs);

            stream.on("data", (chunk: Buffer) => {
                if(timedOut || outputExceeded) return;
                size += chunk.length;
                if(size > MAX_OUTPUT_BYTES) {
                    outputExceeded = true;
                    stop();
                    return;
                }
                chunks.push(chunk);
            });
            stream.on("end", () => {
                if(timedOut || outputExceeded) return;
                clearTimeout(timer);
                res();
            });
            stream.on("error", (error: NodeJS.ErrnoException) => {
                if(timedOut || outputExceeded) return;
                clearTimeout(timer);
                // Happens when a program exits without reading all of its input
                if(error.code === "EPIPE" || error.code === "ECONNRESET") res();
                else rej(error);
            });
            stream.end(input);
        });

        const timeMs = Math.round(performance.now() - startedAt);
        const exitCode = timedOut || outputExceeded ? null : await exitCodeOf(exec);
        return { ...decodeDockerStream(Buffer.concat(chunks)), exitCode, timeMs, timedOut, outputExceeded };
    }

    async setMemoryLimit(bytes: number) : Promise<void> {
        await this.container.update({ Memory: bytes, MemorySwap: bytes });
    }

    /** How many processes the kernel has killed in this container for using too much memory. */
    async oomKillCount() : Promise<number> {
        const { stdout } = await this.run(["cat", "/sys/fs/cgroup/memory.events"], 5000);
        const match = stdout.match(/^oom_kill (\d+)$/m);
        if(match) return Number(match[1]);

        // cgroup v1 hosts don't have that file
        const { State } = await this.container.inspect();
        return State.OOMKilled ? 1 : 0;
    }

    private async kill() : Promise<void> {
        await ignoreMissing(this.container.kill());
    }

    async destroy() : Promise<void> {
        await ignoreMissing(this.container.remove({ force: true }));
    }
}

async function exitCodeOf(exec: Docker.Exec) : Promise<number> {
    for(let attempt = 0; attempt < 50; attempt++) {
        const { Running, ExitCode } = await exec.inspect();
        if(!Running && ExitCode !== null) return ExitCode;
        await new Promise(res => setTimeout(res, 20));
    }
    throw new Error("Lost the connection to a command in the sandbox");
}

// 404: already removed, 409: already stopped or being removed by AutoRemove
async function ignoreMissing(action: Promise<unknown>) : Promise<void> {
    try {
        await action;
    } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if(status !== 404 && status !== 409) throw error;
    }
}
