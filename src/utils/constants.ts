import { createHash } from "node:crypto";

export const PYTHON_IMAGE = "python:3.12-slim";
export const JAVA_IMAGE = "eclipse-temurin:21-jdk";
/** For C, too */
export const CPP_IMAGE = "gcc:14";
// Exact, because older ones don't know --max-old-space-size-percentage
export const NODE_IMAGE = "node:24.24.0-slim";

// Go comes without a compiled standard library, and compiling it takes longer than any submission may.
// So the evaluator builds an image that has it, with the compiler and the linker but nothing else.
const GO_DOCKERFILE = `
FROM golang:1.27.5-alpine AS build
LABEL codedex.temporary=true
ENV CGO_ENABLED=0
RUN mkdir -p /out/bin /out/lib && cd "$(go env GOROOT)/src" \\
 && go list -export -f '{{if .Export}}{{.ImportPath}} {{.Export}}{{end}}' std > /tmp/packages \\
 && while read -r name file; do \\
        saved="lib/$(echo "$name" | tr / _).a"; \\
        cp "$file" "/out/$saved" && echo "packagefile $name=/usr/local/go/$saved" >> /out/importcfg || exit 1; \\
    done < /tmp/packages \\
 && cp "$(go tool -n compile)" "$(go tool -n link)" /out/bin/

FROM debian:trixie-slim
COPY --from=build /out /usr/local/go
`;

// Making a new database takes seconds, so the image has one that only has to be copied. PostgreSQL
// refuses users without a name, so that of the sandbox gets one. Nothing has to survive a crash.
const POSTGRES_DOCKERFILE = `
FROM postgres:18-trixie
RUN useradd --uid 1000 --no-create-home sandbox && install -d -o sandbox /usr/local/pgdata
USER sandbox
RUN initdb --pgdata /usr/local/pgdata --username postgres --auth trust --encoding UTF8 --locale C.UTF-8 --wal-segsize 1 --no-sync \\
 && printf '%s\\n' "listen_addresses = ''" "unix_socket_directories = '/sandbox'" "timezone = 'UTC'" \\
        "shared_buffers = 16MB" "dynamic_shared_memory_type = mmap" "max_connections = 10" "io_method = sync" \\
        "fsync = off" "full_page_writes = off" "synchronous_commit = off" "wal_level = minimal" "max_wal_senders = 0" "max_wal_size = 8MB" "min_wal_size = 2MB" \\
        "autovacuum = off" "jit = off" "max_parallel_workers_per_gather = 0" >> /usr/local/pgdata/postgresql.conf
`;

/** Another Dockerfile makes another name, and so a new image. */
const nameOf = (name: string, dockerfile: string) => `${name}:${createHash("sha256").update(dockerfile).digest("hex").slice(0, 12)}`;
export const GO_IMAGE = nameOf("codedex-go", GO_DOCKERFILE);
export const POSTGRES_IMAGE = nameOf("codedex-postgres", POSTGRES_DOCKERFILE);

/** Images that are built here. All others are pulled. */
export const DOCKERFILES: Record<string, string> = { [GO_IMAGE]: GO_DOCKERFILE, [POSTGRES_IMAGE]: POSTGRES_DOCKERFILE };
export const IMAGES = [CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE, NODE_IMAGE, GO_IMAGE, POSTGRES_IMAGE];

// Header size of each frame in a multiplexed docker stream: stream type and payload length
export const DOCKER_STREAM_HEADER_SIZE = 8; // in bytes

export const MB = 1024 * 1024;

// Limits of problems that don't set their own
export const RUN_MEMORY_MB = 256;
export const RUN_TIMEOUT_MS = 2000;

export const COMPILE_MEMORY_BYTES = 1024 * MB; // g++ and javac can need more than a solution does
export const COMPILE_TIMEOUT_MS = 20000;
export const MAX_OUTPUT_BYTES = MB;
export const SANDBOX_DISK = "64m";
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_ERROR_LENGTH = 500; // of one test, if many are described together

/** For the code that makes tests, whatever the limits of the problem are */
export const GENERATOR_LIMITS = { timeMs: 5000, memoryMb: 512 };
export const MAX_RUN_TEXT_LENGTH = 10000; // of each input and output of a run
