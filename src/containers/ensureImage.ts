import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";

import { pack } from "tar-stream";

import logger from "../config/logger";
import { DOCKERFILES } from "../utils/constants";
import docker from "./dockerClient";

const ready = new Map<string, Promise<void>>();
let lastBuild = Promise.resolve();

async function getIfMissing(imageName: string) : Promise<void> {
    try {
        await docker.getImage(imageName).inspect();
        return;
    } catch (error) {
        if((error as { statusCode?: number }).statusCode !== 404) throw error;
    }

    const dockerfile = DOCKERFILES[imageName];
    logger.info(`${dockerfile ? "Building" : "Pulling"} ${imageName}`);
    await (dockerfile ? build(imageName, dockerfile) : docker.pull(imageName).then(finished));
    logger.info(`Got ${imageName}`);
}

/** One after the other: cleaning up after one could remove what another still needs. */
function build(imageName: string, dockerfile: string) : Promise<void> {
    const building = lastBuild.then(() => buildNow(imageName, dockerfile));
    lastBuild = building.catch(() => {});
    return building;
}

async function buildNow(imageName: string, dockerfile: string) : Promise<void> {
    const context = pack();
    context.entry({ name: "Dockerfile" }, dockerfile);
    context.finalize();
    await finished(await docker.buildImage(Readable.from([await buffer(context)]), { t: imageName }));
    // Only images without a name: what the first part of the Dockerfile left behind
    await docker.pruneImages({ filters: { dangling: ["true"], label: ["codedex.temporary=true"] } })
        .catch(error => logger.warn({ err: error }, "could not remove what is left of a build"));
}

/** Docker reports errors as the last line of an otherwise successful response. */
function finished(stream: NodeJS.ReadableStream) : Promise<void> {
    return new Promise((res, rej) => {
        docker.modem.followProgress(stream, (error: Error | null, lines?: { error?: string }[]) => {
            const failure = lines?.find(line => line.error)?.error;
            if(error || failure) rej(error ?? new Error(failure));
            else res();
        });
    });
}

/** Pulls or builds an image at most once per process. If that fails, it is tried again on the next call. */
export default function ensureImage(imageName: string) : Promise<void> {
    let pending = ready.get(imageName);
    if(!pending) {
        pending = getIfMissing(imageName).catch(error => {
            ready.delete(imageName);
            throw error;
        });
        ready.set(imageName, pending);
    }
    return pending;
}
