import { LANGUAGE_INFO } from "codedex-shared/contracts";

import { PANDAS_IMAGE } from "../utils/constants";
import BaseExecutor from "./baseExecutor";

// The tables are made in SQLite, which comes with Python and understands plain SQL.
const RUNNER = String.raw`
import csv, inspect, re, sqlite3, sys, traceback

output = sys.stdout
sys.stdout = sys.stderr # so that what a solution prints is no part of its answer

def fail(message, code=1):
    print(message, file=sys.stderr)
    sys.exit(code)

import numpy as np
import pandas as pd

def column_type(declared):
    """The same for each test, whatever is in the table."""
    declared = declared.upper()
    if "INT" in declared or "SERIAL" in declared: return "Int64"
    if re.search("NUM|DEC|REAL|FLOA|DOUB", declared): return "float64"
    if "BOOL" in declared: return "boolean"
    if "DATE" in declared or "TIMESTAMP" in declared: return "datetime64[ns]"
    return "str" if re.search("CHAR|TEXT", declared) else None

def read_table(database, name):
    quoted = '"' + name.replace('"', '""') + '"'
    columns = [(column[1], column[2]) for column in database.execute(f"PRAGMA table_info({quoted})")]
    rows = database.execute(f"SELECT * FROM {quoted}").fetchall()
    table = pd.DataFrame(rows, columns=[column for column, _ in columns], dtype=object)
    for column, declared in columns:
        kind = column_type(declared)
        if kind == "datetime64[ns]": table[column] = pd.to_datetime(table[column], format="ISO8601").astype(kind)
        elif kind == "boolean": table[column] = table[column].map(bool, na_action="ignore").astype(kind)
        elif kind: table[column] = table[column].astype(kind)
        else: table[column] = table[column].infer_objects()
    return table

def read_tables(sql):
    database = sqlite3.connect(":memory:")
    database.executescript(sql)
    names = [name for name, in database.execute("SELECT name FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'")]
    return {name: read_table(database, name) for name in names}

def text(value):
    """As PostgreSQL writes it."""
    if value is None or (pd.api.types.is_scalar(value) and pd.isna(value)): return "NULL"
    if pd.api.types.is_bool(value): return "t" if value else "f"
    if pd.api.types.is_float(value): return re.sub(r"\.0$", "", repr(float(value)))
    if isinstance(value, pd.Timestamp): return re.sub(" 00:00:00$", "", str(value))
    return str(value)

def describe(error):
    """Without what happens inside of pandas."""
    trace = traceback.TracebackException.from_exception(error)
    trace.stack = traceback.StackSummary.from_list([frame for frame in trace.stack if frame.filename == "main.py"])
    trace.__cause__ = trace.__context__ = None
    return "".join(trace.format()).rstrip()

try:
    tables = read_tables(sys.stdin.read())
except Exception as error:
    fail(f"{error}\nThe tables could not be made", 4)

try:
    solution = {"__name__": "solution", "np": np, "pd": pd}
    exec(compile(open("main.py").read(), "main.py", "exec"), solution)
    solve = solution.get("solve")
    if not callable(solve): fail("There is no function named solve")
    parameters = list(inspect.signature(solve).parameters)
    unknown = [name for name in parameters if name not in tables]
    if unknown: fail(f"There is no table named {unknown[0]}. The parameters of solve can be: {', '.join(tables)}")
    result = solve(**{name: tables[name] for name in parameters})
except Exception as error:
    fail(describe(error))

if not isinstance(result, pd.DataFrame): fail(f"solve has to return a DataFrame, not {type(result).__name__}")
writer = csv.writer(output, lineterminator="\n")
writer.writerow([text(column) for column in result.columns])
writer.writerows([text(value) for value in row] for row in result.astype(object).itertuples(index=False, name=None))
`;

/** A solution is a function that takes the tables that it needs as DataFrames, and returns another one. */
export default class PandasExecutor extends BaseExecutor {
    protected readonly language = {
        image: PANDAS_IMAGE,
        sourceFile: "main.py",
        solutionFile: "solution.py",
        compileCommand: ["python3", "-m", "py_compile", "main.py"], // reports syntax errors as CE
        runCommand: ["python3", "-c", RUNNER],
        outOfMemoryError: "MemoryError",
        timeFactor: LANGUAGE_INFO.PANDAS.timeFactor,
    };
}
