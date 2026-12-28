export const PYTHON_IMAGE = "python:3.12-slim";
export const JAVA_IMAGE = "eclipse-temurin:21-jdk";
export const CPP_IMAGE = "gcc:14";

export const SUBMISSION_QUEUE = "SubmissionQueue";

// Redis pub/sub channel for live progress. The socket service subscribes to it.
export const PROGRESS_CHANNEL = "submission:progress";

// Header size of each frame in a multiplexed docker stream: stream type and payload length
export const DOCKER_STREAM_HEADER_SIZE = 8; // in bytes

const MB = 1024 * 1024;

export const RUN_MEMORY_BYTES = 256 * MB;
export const COMPILE_MEMORY_BYTES = 1024 * MB; // g++ and javac can need more than a solution does
export const RUN_TIMEOUT_MS = 2000;
export const COMPILE_TIMEOUT_MS = 20000;
export const MAX_OUTPUT_BYTES = MB;
export const MAX_MESSAGE_LENGTH = 4000;
