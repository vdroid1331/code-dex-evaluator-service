# CodeDex evaluator service

Takes jobs from `SubmissionQueue`, runs each submission in its own Docker container and adds the verdict to `EvaluationQueue`. Jobs from `RunQueue` are code that a user tries out: their output goes to the Redis pub/sub channel `run:result` and stays in the queue for 10 minutes. Jobs from `ValidationQueue` are reference solutions of problems, which are checked before a problem is published, or used to make expected outputs or whole tests. Code that makes the inputs of tests runs in a Python sandbox of its own, with 5 seconds and 512 MB, and one that fails doesn't stop the others. Their results go to the problem service. Jobs from `ProjectRunQueue` run a project with many files.

[codedex-infra](https://github.com/vdroid1331/codedex-infra) explains how to run it with the other services.

## Run it

You need Node.js 24, Redis and Docker.

    npm install
    cp .env.example .env
    npm run dev

Fill in `INTERNAL_API_KEY` in `.env` first, with the same value as in the problem service, which the tests come from.

`npm test` and `npm run lint` check the code. `GET /health` tells whether Redis and Docker can be reached.

## Verdicts

| Verdict | When |
|---|---|
| `AC` | Every test case passed |
| `WA` | Wrong output, according to the problem's checker |
| `TLE` | A test ran longer than 2 s (4 s in Java, Kotlin, Python, JavaScript, TypeScript, PostgreSQL, MySQL, Pandas and Bash, 8 s in PyTorch). The container is killed |
| `MLE` | The kernel killed a process at 256 MB, or the language reported running out of memory, even if it was then too slow to stop by itself. Too many threads in Java are an `RE`, although Java calls that out of memory, too |
| `RE` | Non-zero exit code, or more than 1 MB of output |
| `CE` | Compilation failed |
| `IE` | The judge itself failed three times |

Judging stops at the first test that fails, and its message says what happened there, such as
"Took longer than 4 s on hidden test 7" (`utils/describeFailure.ts`). For a sample test, the input, the error and both
outputs follow. For a hidden one there is no more, because the output could give its input away.

2 s and 256 MB are the defaults: a problem can set its own. Compiling has separate limits: 20 s and 1 GB.

A checker compares text, numbers with a tolerance, or lists in any order (`utils/compare.ts`). For anything else, a problem can bring a checker in Python, which runs in a sandbox of its own (`customChecker.ts`).

## Memory

An accepted verdict has `memoryKb`, the most that any test needed. The container's own counter includes the compiler, so a small Perl wrapper around the program (`memoryMeter.ts`) asks the kernel for the peak of that process alone. It takes about 5 ms per test, and is only a statistic: the limit is enforced by the container.

## When it stops

On `SIGTERM` it finishes its current jobs first. If it crashes, their locks run out and the jobs start again in about 25 seconds, in this evaluator or another one. Containers it left behind remove themselves.

Every 5 seconds it writes to Redis that it is there. The admin panel shows this, along with the queues.

## Sandbox

No network, 1 CPU, 64 processes, no swap, no core dumps, no Linux capabilities, a non-root user, and a read-only file system except for 64 MB of memory at `/sandbox` (192 MB for MySQL). Code is copied in as a tar archive and never passes through a shell. Expected outputs never enter the container of a submission. Up to `WORKER_CONCURRENCY` submissions and as many runs are handled at the same time.

## Projects

A job in `ProjectRunQueue` only names a project, a milestone and a user. `ProjectRunJob.ts` gets the saved files and the tests from the problem service, so they never lie in Redis, and `containers/projectRunner.ts` runs them in the sandbox described above, with 128 MB for files, and 512 MB of memory and 10 seconds for each test.

- One container does all tests of a milestone. Each test has a process of its own in a new copy of the folder, so none finds what another has left. If a container has to be killed, the next test gets a new one.
- A small runner loads the test and writes what happened to stderr, behind a sign that separates it from what the program prints. A program that ends before that has failed. Like in any judge where tests and code share a process, somebody could write a false result there. All they get is a mark on their own project, and no coins.
- Without a milestone, the command of the project runs, and its output is the result.
- Node.js runs in the image of JavaScript, and Python in that of Pandas.

The result stays in the queue for 10 minutes. What has passed goes to the problem service. `npm run check:projects` runs every solution, and the files that users start with, which have to fail somewhere in each milestone. It needs the problem service next to this folder, or its place in `PROBLEMS`. `npm run check:projects -- pipeline` only checks those with "pipeline" in their title, and `LOUD=1` shows why something failed.

## Libraries

Solutions find the libraries that LeetCode has, without an import. The evaluator builds an image for each language that has them, once, from the Dockerfiles in `utils/constants.ts` and the files in `utils/libraryFiles.ts`. After a change there it builds a new one.

| Language | What is there |
|---|---|
| C | [uthash](https://troydhanson.github.io/uthash/) |
| Java | `Pair`, also as `javafx.util.Pair` |
| Kotlin | `java.util`, `kotlin.math` and the standard library. Other imports go to the top of a solution |
| Python | `SortedList`, `SortedKeyList`, `SortedSet` and `SortedDict` of [sortedcontainers](https://grantjenks.com/docs/sortedcontainers/), and `ascii_lowercase` and the like. NumPy needs an `import` |
| JavaScript, TypeScript | [Lodash](https://lodash.com) as `_`, and of [datastructures-js](https://github.com/datastructures-js) `PriorityQueue`, `MinPriorityQueue`, `MaxPriorityQueue`, `Queue`, `Deque`, `Stack`, `Heap`, `MinHeap`, `MaxHeap`, `LinkedList`, `DoublyLinkedList`, `BinarySearchTree` and `AvlTree`. They are only loaded when a program uses them |
| Go | [gods](https://github.com/emirpasic/gods), in versions 1 and 2 |
| Pandas | NumPy as `np`. [DuckDB](https://duckdb.org) needs an `import`, and its queries find DataFrames by their names |
| PyTorch | `torch`, `nn` and `F`, but no NumPy without an `import` |
| Bash | GNU `awk`, `sed`, `grep` and coreutils, `bc`, `column`, `rev` and Perl |

A solution can define or import something with the same name.

## JavaScript and TypeScript

Both run in Node.js. 70% of the memory is for its heap, so that running out of it is reported as `MLE`, and the stack is large enough for deep recursion. `require` works, `import` doesn't.

Types in TypeScript are removed, but not checked: the real compiler would take seconds for each submission. Blanks replace the types, so lines and columns in errors stay right. Only code with enums and the like has to be rewritten, with a source map.

## C

C++ is compiled as C++23, as on LeetCode. C uses the same compiler. It has no exception for running out of memory, so only the kernel can tell, when it kills the program.

## Java

Java wants all imports before the first class, but a solution can come after `ListNode` or `TreeNode` of the driver code. So `utils/javaImports.ts` moves its imports to the first line.

## Go

Go doesn't come with a compiled standard library, and compiling it takes longer than a submission may. So the evaluator builds an image that has it, together with the compiler and the linker (`GO_DOCKERFILE` in `utils/constants.ts`). This takes less than a minute, once, and again after the Dockerfile has changed. A submission then compiles in less than 0.1 s.

`GOMEMLIMIT` is set to 90% of the memory: otherwise Go would let garbage pile up until the kernel kills the program. The driver code limits the stack to 100 MB, so that endless recursion is an `RE` with a stack trace, and not an `MLE`.

Go wants all imports before any other code, but a solution comes after the driver code, which has those that are usually needed. So `utils/goImports.ts` moves the imports of a solution to the first line, and adds those that are missing. As on LeetCode, one that isn't used is no error.

## SQL and Pandas

Problems about tables have three languages. The input of a test is SQL that makes the tables, and the output is CSV with the names of the columns, and `NULL` for nothing.

**PostgreSQL** (`SQL`): a solution is a query, and each sandbox has its own server. The evaluator builds an image with an empty database that is ready to be copied (`POSTGRES_DOCKERFILE` in `utils/constants.ts`), so starting it takes a moment instead of seconds.

- Every test gets a new database.
- The user's role owns that database, but can't run programs, read files or become another role.
- An error in the query is an `RE`, because PostgreSQL only finds errors when it runs. `memoryKb` is missing: only the client could be measured, not the server that does the work.

**MySQL** (`MYSQL`) works the same. Its image has only the server of the official one, and a client in Python that writes the same CSV. Texts are compared exactly, so `'a'` is not `'A'`, as in the other two. As on LeetCode, names of tables can be written in any case, and a query with `GROUP BY` can select other columns. The server needs 160 MB for itself, which are on top of the limit of a problem.

**Pandas** (`PANDAS`): a solution is a function named `solve`. Its parameters are the names of the tables that it wants, as DataFrames, and it returns another one. The tables are made in SQLite, so an input has to be plain SQL that all three understand. Integers are `Int64`, decimals `float64`, dates `datetime64[ns]` and texts `str`. What a solution prints goes to stderr, and is no part of its answer.

The three don't write everything alike: decimals can have more zeros (`1.50` and `1.5`), so such a problem has to compare numbers with a tolerance, and truth values differ (`t` and `1`).

## Bash

Problems about files have one language, Bash. The input of a test is what is in the file, and the code before a solution saves it, such as `sed '$a\' > words.txt` (`scriptStart` in codedex-shared). The answer is what the script prints.

- Syntax errors are found before the first test, with `bash -n`, so they are a `CE`.
- A script ends with the exit code of its last command. 1 is no crash, because `grep` says it when it finds nothing. Any other is an `RE`, such as 127 for a command that doesn't exist.
- If the kernel stops a command in the middle for using too much memory, and the script goes on, only its wrong answer is noticed.

## Machine learning

Problems about machine learning are functions in Python, with NumPy (`PYTHON`) or in PyTorch (`PYTORCH`). Each argument is a line of JSON, which the driver code turns into arrays or tensors.

- What a solution prints goes to stderr, as in Pandas, so it is no part of its answer.
- PyTorch is the build for processors only, a small part of the one for graphics cards. Numbers have double precision, unless a solution asks for less.
- Loading it takes a second or two for each test, so it has 8 s, and 256 MB on top of the limit of a problem.

## Adding a language

1. Add it to `LANGUAGES` and `LANGUAGE_INFO` in [codedex-shared](https://github.com/vdroid1331/codedex-shared), and update that in all services.
2. Here, extend `BaseExecutor` with an image that has Perl, a file name and the compile and run commands. Then add it to `ExecutorFactory`, and the image to `IMAGES` in `utils/constants.ts`. If there is none with everything it needs, add a Dockerfile with `built`. `utils/sourceLines.ts` makes line numbers in its errors those of the solution.
3. Write its driver code in `src/drivers` of the problem service, and solutions for the sample problems.
4. Register it in `src/utils/monaco.ts` and `ClassicDescription.tsx` of the frontend, for colors in the editors.
5. Add programs to `scripts/verdicts.js` of the submission service, and the image to `ci.yml` in codedex-infra.

In Java, a problem's driver code has to put `main` in a class named `Main`.
