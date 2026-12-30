import { COMPILE_MEMORY_BYTES, SANDBOX_DISK_MB } from "../utils/constants";
import docker from "./dockerClient";

const SANDBOX_USER = 1000;
export const SANDBOX_DIR = "/sandbox";

/**
 * Creates the container that one submission runs in. It idles until commands
 * are run inside it, and removes itself after `lifetimeSeconds` even if this
 * process has crashed.
 */
export default function createContainer(imageName: string, lifetimeSeconds: number, diskMb = SANDBOX_DISK_MB) {
    const owner = `uid=${SANDBOX_USER},gid=${SANDBOX_USER},mode=755`;
    return docker.createContainer({
        Image: imageName,
        Entrypoint: ["sleep", String(lifetimeSeconds)],
        Cmd: [],
        User: `${SANDBOX_USER}:${SANDBOX_USER}`,
        Env: [`HOME=${SANDBOX_DIR}`, `TMPDIR=${SANDBOX_DIR}`],
        Tty: false,
        HostConfig: {
            AutoRemove: true,
            Init: true, // reaps processes the submission leaves behind
            NetworkMode: "none",
            ReadonlyRootfs: true,
            // The only place that can be written to. It is in memory, and counts towards the limit
            Tmpfs: { [SANDBOX_DIR]: `rw,exec,nosuid,nodev,size=${diskMb}m,${owner}` },
            Memory: COMPILE_MEMORY_BYTES, // lowered before the submission runs
            MemorySwap: COMPILE_MEMORY_BYTES, // same as Memory, so there is no swap
            NanoCpus: 1e9, // 1 CPU
            PidsLimit: 64,
            // No core dumps, which can take seconds. Linux ignores 0 if they are piped to a program, but not 1
            Ulimits: [{ Name: "core", Soft: 1, Hard: 1 }],
            CapDrop: ["ALL"],
            SecurityOpt: ["no-new-privileges"],
        },
    });
}
