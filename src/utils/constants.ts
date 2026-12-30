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

FROM ${PYTHON_IMAGE}
RUN pip install --no-cache-dir pymysql==1.2.4 && useradd --uid 1000 --no-create-home sandbox && install -d -o sandbox /sandbox
COPY --from=build --chown=1000 /out /usr/local/mysql
USER sandbox
RUN cd /usr/local/mysql && sbin/mysqld --defaults-file=my.cnf --datadir=/usr/local/mysql/data --log-error=/sandbox/log --initialize-insecure \\
 || { cat /sandbox/log; exit 1; }
`;

// One thread each, because a submission has one CPU
const PANDAS_DOCKERFILE = `
FROM ${PYTHON_IMAGE}
RUN pip install --no-cache-dir pandas==3.1.2 numpy==2.6.0
ENV OPENBLAS_NUM_THREADS=1
`;

/** Another Dockerfile makes another name, and so a new image. */
const nameOf = (name: string, dockerfile: string) => `${name}:${createHash("sha256").update(dockerfile).digest("hex").slice(0, 12)}`;
export const GO_IMAGE = nameOf("codedex-go", GO_DOCKERFILE);
export const POSTGRES_IMAGE = nameOf("codedex-postgres", POSTGRES_DOCKERFILE);
export const MYSQL_IMAGE = nameOf("codedex-mysql", MYSQL_DOCKERFILE);
export const PANDAS_IMAGE = nameOf("codedex-pandas", PANDAS_DOCKERFILE);

/** Images that are built here. All others are pulled. */
export const DOCKERFILES: Record<string, string> = {
    [GO_IMAGE]: GO_DOCKERFILE, [POSTGRES_IMAGE]: POSTGRES_DOCKERFILE, [MYSQL_IMAGE]: MYSQL_DOCKERFILE, [PANDAS_IMAGE]: PANDAS_DOCKERFILE
};
export const IMAGES = [CPP_IMAGE, JAVA_IMAGE, PYTHON_IMAGE, NODE_IMAGE, GO_IMAGE, POSTGRES_IMAGE, MYSQL_IMAGE, PANDAS_IMAGE];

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
