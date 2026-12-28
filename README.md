# CodeDex evaluator service

Takes jobs from `SubmissionQueue`, runs each submission in its own Docker container and adds the verdict to `EvaluationQueue`.

[codedex-infra](https://github.com/vdroid1331/codedex-infra) explains how to run it with the other services.

## Run it

You need Node.js 24, Redis and Docker.

    npm install
    cp .env.example .env
    npm run dev

`npm test` and `npm run lint` check the code. http://localhost:3002/ui shows the queues, and `GET /health` tells whether Redis and Docker can be reached.

## Verdicts

| Verdict | When |
|---|---|
| `AC` | Every test case passed |
| `WA` | Wrong output. Trailing whitespace is ignored |
| `TLE` | A test ran longer than 2 s (4 s for Java and Python). The container is killed |
| `MLE` | The kernel killed a process at 256 MB, or the language reported running out of memory |
| `RE` | Non-zero exit code, or more than 1 MB of output |
| `CE` | Compilation failed |
| `IE` | The judge itself failed three times |

Compiling has separate limits: 20 s and 1 GB.

## Sandbox

No network, 1 CPU, 64 processes, no swap, no Linux capabilities, a non-root user. Code is copied in as a tar archive and never passes through a shell. Expected outputs never enter the container.

## Adding a language

Extend `BaseExecutor` with an image, a file name and the compile and run commands, then add it to `ExecutorFactory`. Also add it to `LANGUAGES` in [codedex-shared](https://github.com/vdroid1331/codedex-shared), and see `scripts/leetcode/README.md` in the problem service for its driver code.

In Java, a problem's driver code has to put `main` in a class named `Main`.
