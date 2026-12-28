import Docker from "dockerode";
import { pack } from "tar-stream";

import { MAX_OUTPUT_BYTES } from "../utils/constants";
import createContainer, { SANDBOX_DIR, SANDBOX_USER } from "./containerFactory";
import decodeDockerStream from "./dockerHelper";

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

    static async start(imageName: string, lifetimeSeconds: number) : Promise<Sandbox> {
        const container = await createContainer(imageName, lifetimeSeconds);
        const sandbox = new Sandbox(container);
        try {
            await container.start();
        } catch (error) {
            await sandbox.destroy();
            throw error;
        }
        return sandbox;
    }

    /** Copies files in as a tar archive, so their content never passes through a shell. */
    async writeFiles(files: Record<string, string>) : Promise<void> {
        const owner = { uid: SANDBOX_USER, gid: SANDBOX_USER };
        const archive = pack();
        archive.entry({ name: SANDBOX_DIR.slice(1), type: "directory", mode: 0o755, ...owner });
        for(const [name, content] of Object.entries(files)) {
            archive.entry({ name: `${SANDBOX_DIR.slice(1)}/${name}`, mode: 0o644, ...owner }, content);
        }
        archive.finalize();
        await this.container.putArchive(archive as unknown as NodeJS.ReadableStream, { path: "/" });
    }

    /** Runs a command. If it exceeds the time or output limit, the whole container is killed. */
    async run(command: string[], timeoutMs: number) : Promise<CommandResult> {
        const exec = await this.container.exec({
            Cmd: command,
            WorkingDir: SANDBOX_DIR,
            AttachStdout: true,
            AttachStderr: true,
        });

        const startedAt = performance.now();
        const stream = await exec.start({});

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
            stream.on("error", (error: Error) => {
                if(timedOut || outputExceeded) return;
                clearTimeout(timer);
                rej(error);
            });
        });

        const timeMs = Math.round(performance.now() - startedAt);
        const exitCode = timedOut || outputExceeded ? null : (await exec.inspect()).ExitCode;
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

// 404: already removed, 409: already stopped or being removed by AutoRemove
async function ignoreMissing(action: Promise<unknown>) : Promise<void> {
    try {
        await action;
    } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if(status !== 404 && status !== 409) throw error;
    }
}
