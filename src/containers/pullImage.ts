import logger from "../config/logger";
import docker from "./dockerClient";

const ready = new Map<string, Promise<void>>();

async function pullIfMissing(imageName: string) : Promise<void> {
    try {
        await docker.getImage(imageName).inspect();
        return;
    } catch (error) {
        if((error as { statusCode?: number }).statusCode !== 404) throw error;
    }

    logger.info(`Pulling ${imageName}`);
    const stream = await docker.pull(imageName);
    await new Promise<void>((res, rej) => {
        docker.modem.followProgress(stream, (err: Error | null) => err ? rej(err) : res());
    });
    logger.info(`Pulled ${imageName}`);
}

/** Pulls an image at most once per process. A failed pull is tried again on the next call. */
export default function ensureImage(imageName: string) : Promise<void> {
    let pending = ready.get(imageName);
    if(!pending) {
        pending = pullIfMissing(imageName).catch(error => {
            ready.delete(imageName);
            throw error;
        });
        ready.set(imageName, pending);
    }
    return pending;
}
