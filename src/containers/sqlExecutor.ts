import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { POSTGRES_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

/** Exits with 3 on an error, like psql with ON_ERROR_STOP. */
const PSQL = "psql --no-psqlrc --quiet -v ON_ERROR_STOP=1 --host /sandbox";

// A new database for each test, so that no query can leave anything for the next one. The user's
// role owns it, but may not do anything outside of it, such as running programs.
const RUN = `
export PGOPTIONS="-c client_min_messages=warning"
${PSQL} -U postgres -c "DROP DATABASE IF EXISTS test WITH (FORCE)" -c "CREATE DATABASE test OWNER solver" || exit 4
${PSQL} -U solver -d test -f - > /dev/null || { echo "The tables could not be made" >&2; exit 4; }
exec ${PSQL} -U solver -d test --csv --pset null=NULL -f main.sql`;

/** Each sandbox has its own PostgreSQL. The input of a test makes the tables, and the output is what the query finds, as CSV. */
export default class SqlExecutor extends BaseExecutor {
    protected readonly language = {
        image: POSTGRES_IMAGE,
        sourceFile: "main.sql",
        solutionFile: "solution.sql",
        // Without a network, only a socket in the sandbox leads to it
        startCommand: ["sh", "-c", `cp -r /usr/local/pgdata data && chmod 700 data && pg_ctl -D data -l log -w start > /dev/null 2>&1 \\
            && ${PSQL} -U postgres -c "CREATE ROLE solver LOGIN"`],
        compileCommand: ["true"], // errors only show when a query runs
        runCommand: ["sh", "-c", RUN],
        outOfMemoryError: "out of memory",
        timeFactor: LANGUAGE_INFO.SQL.timeFactor,
        // Only psql could be measured, not the server that does the work
        hidesMemory: true,
    };
}
