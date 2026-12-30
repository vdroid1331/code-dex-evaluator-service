import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";

import { pack } from "tar-stream";

import logger from "../config/logger";
import { BUILDS } from "../utils/constants";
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

    const isBuilt = imageName in BUILDS;
    logger.info(`${isBuilt ? "Building" : "Pulling"} ${imageName}`);
    await (isBuilt ? build(imageName) : docker.pull(imageName).then(finished));
    logger.info(`Got ${imageName}`);
}

/** Those that leave something behind run one after the other: cleaning up after one could remove what another still needs. */
function build(imageName: string) : Promise<void> {
    if(!BUILDS[imageName].dockerfile.includes("LABEL codedex.temporary=true")) return buildNow(imageName);
    const building = lastBuild.then(async () => {
        await buildNow(imageName);
        // Only images without a name: what the first part of the Dockerfile left behind
        await docker.pruneImages({ filters: { dangling: ["true"], label: ["codedex.temporary=true"] } })
            .catch(error => logger.warn({ err: error }, "could not remove what is left of a build"));
    });
    lastBuild = building.catch(() => {});
    return building;
}

async function buildNow(imageName: string) : Promise<void> {
    const { dockerfile, files } = BUILDS[imageName];
    const context = pack();
    for(const [name, text] of Object.entries({ Dockerfile: dockerfile, ...files })) context.entry({ name }, text);
    context.finalize();
    await finished(await docker.buildImage(Readable.from([await buffer(context)]), { t: imageName }));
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
