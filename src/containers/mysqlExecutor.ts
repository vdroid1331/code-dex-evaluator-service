import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { MYSQL_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

// Does what psql does for PostgreSQL. The mysql client can't write CSV, and would mix up NULL and 'NULL'.
const CLIENT = String.raw`
import os, re, subprocess, sys, time
import pymysql
from pymysql.constants import CLIENT

SOCKET = "/sandbox/mysql.sock"
# When there is no room for a result, in memory or on the disk, which is in memory too
FULL = {3, 1021, 1037, 1038, 1041, 1114, 1135, 3675}

def connect(user, database=None):
    # Without converters, values stay the text that the server sent
    return pymysql.connect(unix_socket=SOCKET, user=user, database=database, autocommit=True, conv={},
        collation="utf8mb4_0900_bin", client_flag=CLIENT.MULTI_STATEMENTS, cursorclass=pymysql.cursors.SSCursor)

def start():
    # Most of the files is empty, which takes no space like this
    subprocess.run("rm -rf data && cp -r --sparse=always /usr/local/mysql/data data && chmod 700 data", shell=True, check=True)
    server = subprocess.Popen(["/usr/local/mysql/sbin/mysqld", "--defaults-file=/usr/local/mysql/my.cnf"],
        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    while True:
        try:
            root = connect("root")
            break
        except pymysql.err.OperationalError:
            if server.poll() is not None:
                sys.exit("MySQL did not start:\n" + open("mysql.log").read()[-2000:])
            time.sleep(0.01)
    root.cursor().execute("CREATE USER solver@localhost; GRANT ALL ON test.* TO solver@localhost")
    root.close()

def results(connection, sql):
    cursor = connection.cursor()
    cursor.execute(sql)
    while True:
        if cursor.description:
            yield cursor
        if not cursor.nextset():
            return

def field(value):
    if value is None:
        return "NULL"
    if isinstance(value, bytes):
        value = "\\x" + value.hex()
    return '"' + value.replace('"', '""') + '"' if re.search('[",\r\n]', value) else value

def describe(error, sql):
    number, message = (*error.args, "")[:2]
    if number in FULL:
        return f"ERROR: out of memory: {message}"
    # The server counts lines from the first that isn't blank, and again for each statement
    skipped = sql[:len(sql) - len(sql.lstrip())].count("\n")
    match = re.search(r" at line (\d+)$", message)
    where = f"main.sql:{int(match[1]) + skipped}: " if match and ";" not in sql.strip().rstrip(";") else ""
    return f"{where}ERROR {number}: {message[:match.start()] if match else message}"

def run():
    try:
        root = connect("root")
    except pymysql.err.OperationalError: # an earlier query took all memory, and the server with it
        start()
        root = connect("root")
    root.cursor().execute("DROP DATABASE IF EXISTS test; CREATE DATABASE test")
    root.close()

    tables = sys.stdin.read()
    connection = connect("solver", "test")
    if tables.strip():
        try:
            for cursor in results(connection, tables):
                cursor.fetchall()
        except pymysql.err.MySQLError as error:
            print(describe(error, tables).replace("main.sql:", "line "), "The tables could not be made", sep="\n", file=sys.stderr)
            sys.exit(4)
    connection.close()

    query = open("main.sql").read()
    try:
        for cursor in results(connect("solver", "test"), query):
            print(",".join(field(column[0]) for column in cursor.description))
            for row in cursor:
                print(",".join(map(field, row)))
    except pymysql.err.MySQLError as error:
        sys.stdout.flush()
        print(describe(error, query), file=sys.stderr)
        sys.exit(3)

start() if sys.argv[1] == "start" else run()
`;

/** Like PostgreSQL: each sandbox has its own server, and each test a new database. The user's role can only use that. */
export default class MySqlExecutor extends BaseExecutor {
    protected readonly language = {
        image: MYSQL_IMAGE,
        sourceFile: "main.sql",
        solutionFile: "solution.sql",
        startCommand: ["python3", "-c", CLIENT, "start"],
        compileCommand: ["true"], // errors only show when a query runs
        runCommand: ["python3", "-c", CLIENT, "run"],
        outOfMemoryError: "ERROR: out of memory",
        timeFactor: LANGUAGE_INFO.MYSQL.timeFactor,
        // Only the client could be measured, not the server that does the work
        hidesMemory: true,
        // What the server needs for itself, half of it for its files
        extraMemoryMb: 160,
        diskMb: 192,
    };
}
