import DockerStreamOutput from "../types/dockerStreamOutput";
import { DOCKER_STREAM_HEADER_SIZE } from "../utils/constants";

/**
 * Without a TTY, docker sends stdout and stderr over one stream as frames:
 *   byte 0     stream type (1 = stdout, 2 = stderr)
 *   bytes 1-3  unused
 *   bytes 4-7  payload length, big-endian uint32
 *   then the payload itself
 */
export default function decodeDockerStream(buffer: Buffer) : DockerStreamOutput {
    // Collected as bytes and decoded at the end, because a multi-byte
    // character can be split across two frames
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let offset = 0;

    // A killed container can leave an incomplete frame at the end
    while(offset + DOCKER_STREAM_HEADER_SIZE <= buffer.length) {
        const typeOfStream = buffer[offset];
        const length = buffer.readUInt32BE(offset + 4);
        offset += DOCKER_STREAM_HEADER_SIZE;

        const payload = buffer.subarray(offset, offset + length);
        if(typeOfStream === 1) {
            stdout.push(payload);
        } else if(typeOfStream === 2) {
            stderr.push(payload);
        }

        offset += length;
    }

    return {
        stdout: Buffer.concat(stdout).toString("utf-8"),
        stderr: Buffer.concat(stderr).toString("utf-8"),
    };
}
