import { createHash } from "node:crypto";

import { JAVA_PAIR, JAVAFX_PAIR, KOTLIN_WARMUP, NODE_LIBRARIES, SITE_CUSTOMIZE } from "./libraryFiles";

export const CPP_IMAGE = "gcc:14";
const PYTHON = "python:3.12-slim";

// The libraries that LeetCode has, too. Each language finds them without an import.
const PYTHON_BUILD = {
    dockerfile: `
FROM ${PYTHON}
RUN pip install --no-cache-dir sortedcontainers==2.4.0 numpy==2.6.0
COPY sitecustomize.py /usr/local/lib/python3.12/site-packages/
RUN python3 -m compileall -q /usr/local/lib/python3.12/site-packages/sitecustomize.py
ENV OPENBLAS_NUM_THREADS=1
`,
    files: { "sitecustomize.py": SITE_CUSTOMIZE }
};

// The version is exact, because older ones don't know --max-old-space-size-percentage
const NODE_BUILD = {
    dockerfile: `
FROM node:24.24.0-slim
RUN npm install --global --ignore-scripts --no-audit --no-fund lodash@4.18.1 datastructures-js@13.0.0 && npm cache clean --force
ENV NODE_PATH=/usr/local/lib/node_modules
COPY libraries.cjs /usr/local/lib/
`,
    files: { "libraries.cjs": NODE_LIBRARIES }
};

const JAVA_BUILD = {
    dockerfile: `
FROM eclipse-temurin:21-jdk
COPY Pair.java JavaFxPair.java /usr/local/libraries/
RUN cd /usr/local/libraries && mkdir fx && mv JavaFxPair.java fx/Pair.java && javac -d . Pair.java fx/Pair.java && rm -r Pair.java fx
`,
    files: { "Pair.java": JAVA_PAIR, "JavaFxPair.java": JAVAFX_PAIR }
};

const C_BUILD = {
    dockerfile: `
FROM ${CPP_IMAGE}
RUN curl --fail --silent --show-error --location --output /usr/local/include/uthash.h https://raw.githubusercontent.com/troydhanson/uthash/v2.4.0/src/uthash.h \\
 && echo "1636295b3b97fe8b7b76677bba2de782b0daef5d5f0fa26c471d39967c505d3b  /usr/local/include/uthash.h" | sha256sum --check
`
};

// Go comes without a compiled standard library, and compiling it takes longer than any submission may.
// So the evaluator builds an image that has it, with the compiler and the linker but nothing else.
// Both versions of gods are in it: solutions for LeetCode use either.
const GO_DOCKERFILE = `
FROM golang:1.27.5-alpine AS build
LABEL codedex.temporary=true
ENV CGO_ENABLED=0
RUN mkdir -p /out/bin /out/lib /libraries && cd /libraries && go mod init libraries \\
 && go get github.com/emirpasic/gods@v1.18.1 github.com/emirpasic/gods/v2@v2.0.0-alpha \\
 && go list -export -f '{{if .Export}}{{.ImportPath}} {{.Export}}{{end}}' std \\
        $(go list github.com/emirpasic/gods/... github.com/emirpasic/gods/v2/... | grep -vE '/(examples|testutils)' | sort -u) > /tmp/packages \\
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

// The official image has neither Perl nor Python, so only the server is taken from it. Its database is
// ready to be copied, too, with files as small as MySQL lets them be. Texts are compared as in the
// other languages: 'a' is not 'A'. As on LeetCode, names of tables can be written in any case, and GROUP BY
// doesn't need every column.
const MYSQL_DOCKERFILE = `
FROM mysql:9.7 AS build
LABEL codedex.temporary=true
RUN mkdir -p /out/sbin /out/lib64/mysql/plugin /out/share/mysql-9.7/english && cd /out \\
 && cp /usr/sbin/mysqld sbin/ && cp -r /usr/lib64/mysql/private lib64/mysql/ \\
 && cp -L /lib64/libssl.so.3 /lib64/libcrypto.so.3 /lib64/libaio.so.1 /lib64/libstdc++.so.6 /lib64/libgcc_s.so.1 /lib64/libz.so.1 lib64/mysql/private/ \\
 && cp /usr/lib64/mysql/plugin/component_reference_cache.so lib64/mysql/plugin/ \\
 && cp "$(find /usr/share -name errmsg.sys -path '*english*')" share/mysql-9.7/english/ \\
 && printf '%s\\n' "[mysqld]" "basedir = /usr/local/mysql" "datadir = /sandbox/data" "socket = /sandbox/mysql.sock" "log-error = /sandbox/mysql.log" \\
        "pid-file = /sandbox/mysql.pid" "tmpdir = /sandbox" "skip-networking" "mysqlx = OFF" "secure-file-priv = NULL" "event-scheduler = OFF" \\
        "character-set-server = utf8mb4" "collation-server = utf8mb4_0900_bin" "default-time-zone = +00:00" "cte-max-recursion-depth = 1000000" \\
        "lower-case-table-names = 1" "sql-mode = STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION" \\
        "performance-schema = OFF" "skip-log-bin" "max-connections = 5" "table-open-cache = 64" "innodb-buffer-pool-size = 16M" "temptable-max-ram = 16M" \\
        "innodb-log-buffer-size = 1M" "innodb-redo-log-capacity = 8M" "innodb-doublewrite = OFF" "innodb-flush-method = nosync" \\
        "innodb-flush-log-at-trx-commit = 0" "innodb-use-native-aio = OFF" "innodb-autoextend-increment = 1" \\
        "innodb-data-file-path = ibdata1:5M:autoextend" "innodb-temp-data-file-path = ibtmp1:12M:autoextend" > my.cnf

FROM ${PYTHON}
RUN pip install --no-cache-dir pymysql==1.2.4 && useradd --uid 1000 --no-create-home sandbox && install -d -o sandbox /sandbox
COPY --from=build --chown=1000 /out /usr/local/mysql
USER sandbox
RUN cd /usr/local/mysql && sbin/mysqld --defaults-file=my.cnf --datadir=/usr/local/mysql/data --log-error=/sandbox/log --initialize-insecure \\
 || { cat /sandbox/log; exit 1; }
`;

// One thread each, because a submission has one CPU
const PANDAS_DOCKERFILE = `
FROM ${PYTHON}
RUN pip install --no-cache-dir pandas==3.1.2 numpy==2.6.0 duckdb==2.0.1
ENV OPENBLAS_NUM_THREADS=1
`;

// The build for processors only, which is a fraction of the one for graphics cards
const PYTORCH_DOCKERFILE = `
FROM ${PYTHON}
RUN pip install --no-cache-dir numpy==2.6.0 && pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.16.0
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
`;

// What scripts on LeetCode use, too: Debian has the rest, but only a small awk
const BASH_DOCKERFILE = `
FROM debian:trixie-slim
RUN apt-get update && apt-get install --yes --no-install-recommends gawk bc bsdextrautils && rm -r /var/lib/apt/lists/*
ENV LANG=C.UTF-8
`;

// Only the parts of the compiler that a program needs. Compiling a small one leaves an archive behind, with
// which it starts much faster
const KOTLIN_BUILD = {
    dockerfile: `
FROM eclipse-temurin:21-jdk AS build
LABEL codedex.temporary=true
RUN cd /tmp && curl --fail --silent --show-error --location --retry 5 --retry-all-errors --speed-limit 20000 --speed-time 15 --output kotlin.zip https://github.com/JetBrains/kotlin/releases/download/v2.5.0/kotlin-compiler-2.5.0.zip \\
 && echo "eed3e0c994d7588d27f74e80c5623a97118006d78ed2c5bb756af97903815a27  kotlin.zip" | sha256sum --check && jar xf kotlin.zip && mkdir -p /out/lib && cd kotlinc/lib \\
 && cp kotlin-compiler.jar kotlin-stdlib.jar kotlin-script-runtime.jar kotlin-reflect.jar kotlinx-coroutines-core-jvm.jar annotations-13.0.jar /out/lib/

FROM eclipse-temurin:21-jdk
COPY --from=build /out /usr/local/kotlin
COPY Warmup.kt /tmp/
ENV KOTLIN_COMPILER=${["kotlin-compiler", "kotlin-stdlib", "kotlin-script-runtime", "kotlin-reflect", "kotlinx-coroutines-core-jvm", "annotations-13.0"].map(name => `/usr/local/kotlin/lib/${name}.jar`).join(":")}
RUN cd /tmp && java -Xlog:cds=off -Xlog:cds+dynamic=off -XX:ArchiveClassesAtExit=/usr/local/kotlin/compiler.jsa -cp "$KOTLIN_COMPILER" \\
        org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-reflect -nowarn -kotlin-home /usr/local/kotlin -d out Warmup.kt && rm -r out Warmup.kt
`,
    files: { "Warmup.kt": KOTLIN_WARMUP }
};

type Build = { dockerfile: string, files?: Record<string, string> };

/** Images that are built here. All others are pulled. */
export const BUILDS: Record<string, Build> = {};

/** Another Dockerfile or file makes another name, and so a new image. */
function built(name: string, build: Build) : string {
    const hash = createHash("sha256").update([build.dockerfile, ...Object.values(build.files ?? {})].join("")).digest("hex");
    const image = `${name}:${hash.slice(0, 12)}`;
    BUILDS[image] = build;
    return image;
}
export const C_IMAGE = built("codedex-c", C_BUILD);
export const JAVA_IMAGE = built("codedex-java", JAVA_BUILD);
export const PYTHON_IMAGE = built("codedex-python", PYTHON_BUILD);
export const NODE_IMAGE = built("codedex-node", NODE_BUILD);
export const GO_IMAGE = built("codedex-go", { dockerfile: GO_DOCKERFILE });
export const POSTGRES_IMAGE = built("codedex-postgres", { dockerfile: POSTGRES_DOCKERFILE });
export const MYSQL_IMAGE = built("codedex-mysql", { dockerfile: MYSQL_DOCKERFILE });
export const PANDAS_IMAGE = built("codedex-pandas", { dockerfile: PANDAS_DOCKERFILE });
export const BASH_IMAGE = built("codedex-bash", { dockerfile: BASH_DOCKERFILE });
export const KOTLIN_IMAGE = built("codedex-kotlin", KOTLIN_BUILD);
export const PYTORCH_IMAGE = built("codedex-pytorch", { dockerfile: PYTORCH_DOCKERFILE });

export const IMAGES = [CPP_IMAGE, C_IMAGE, JAVA_IMAGE, PYTHON_IMAGE, NODE_IMAGE, GO_IMAGE, POSTGRES_IMAGE, MYSQL_IMAGE, PANDAS_IMAGE, BASH_IMAGE, PYTORCH_IMAGE, KOTLIN_IMAGE];

// Header size of each frame in a multiplexed docker stream: stream type and payload length
export const DOCKER_STREAM_HEADER_SIZE = 8; // in bytes

export const MB = 1024 * 1024;

// Limits of problems that don't set their own
export const RUN_MEMORY_MB = 256;
export const RUN_TIMEOUT_MS = 2000;

export const COMPILE_MEMORY_BYTES = 1024 * MB; // g++ and javac can need more than a solution does
export const COMPILE_TIMEOUT_MS = 20000;
export const MAX_OUTPUT_BYTES = MB;
export const SANDBOX_DISK_MB = 64;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_ERROR_LENGTH = 500; // of one test, if many are described together

/** For the code that makes tests, whatever the limits of the problem are */
export const GENERATOR_LIMITS = { timeMs: 5000, memoryMb: 512 };
export const MAX_RUN_TEXT_LENGTH = 10000; // of each input and output of a run
