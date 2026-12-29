# CodeDex evaluator service

Takes jobs from `SubmissionQueue`, runs each submission in its own Docker container and adds the verdict to `EvaluationQueue`. Jobs from `RunQueue` are code that a user tries out: their output goes to the Redis pub/sub channel `run:result` and stays in the queue for 10 minutes. Jobs from `ValidationQueue` are reference solutions of problems, which are checked before a problem is published or used to make the expected outputs. Their results go to the problem service.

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
| `TLE` | A test ran longer than 2 s (4 s for Java and Python). The container is killed |
| `MLE` | The kernel killed a process at 256 MB, or the language reported running out of memory |
| `RE` | Non-zero exit code, or more than 1 MB of output |
| `CE` | Compilation failed |
| `IE` | The judge itself failed three times |

2 s and 256 MB are the defaults: a problem can set its own. Compiling has separate limits: 20 s and 1 GB.

A checker compares text, numbers with a tolerance, or lists in any order (`utils/compare.ts`). For anything else, a problem can bring a checker in Python, which runs in a sandbox of its own (`customChecker.ts`).

## Memory

An accepted verdict has `memoryKb`, the most that any test needed. The container's own counter includes the compiler, so a small Perl wrapper around the program (`memoryMeter.ts`) asks the kernel for the peak of that process alone. It takes about 5 ms per test, and is only a statistic: the limit is enforced by the container.

## When it stops

On `SIGTERM` it finishes its current jobs first. If it crashes, their locks run out and the jobs start again in about 25 seconds, in this evaluator or another one. Containers it left behind remove themselves.

Every 5 seconds it writes to Redis that it is there. The admin panel shows this, along with the queues.

## Sandbox

No network, 1 CPU, 64 processes, no swap, no Linux capabilities, a non-root user, and a read-only file system except for 64 MB of memory at `/sandbox`. Code is copied in as a tar archive and never passes through a shell. Expected outputs never enter the container of a submission. Up to `WORKER_CONCURRENCY` submissions and as many runs are handled at the same time.

## Adding a language

Extend `BaseExecutor` with an image that has Perl, a file name and the compile and run commands, then add it to `ExecutorFactory`. Also add it to `LANGUAGES` in [codedex-shared](https://github.com/vdroid1331/codedex-shared), and see `scripts/leetcode/README.md` in the problem service for its driver code.

In Java, a problem's driver code has to put `main` in a class named `Main`.
