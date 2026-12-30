import { SANDBOX_DIR } from "./containerFactory";

const RESULTS = `${SANDBOX_DIR}/.memory`;

// Every image has Perl, but no other tool that can tell how much memory a program needed: the
// container's own counter has the compiler in it. The call is getrusage(RUSAGE_CHILDREN), and
// its fifth number is the peak in KB. All of this takes about 5 ms.
const SCRIPT = `
my $pid = fork() // exit 126;
if(!$pid) { exec { $ARGV[0] } @ARGV or exit 127; }
waitpid $pid, 0;
my $status = $?;
my $usage = "\\0" x 144;
if(syscall(-e "/lib64/ld-linux-x86-64.so.2" ? 98 : 165, -1, $usage) == 0 && open(my $file, ">>", "${RESULTS}")) {
    print $file((unpack "q18", $usage)[4], "\\n");
    close($file); # else Perl would complain if the disk is full
}
exit($status & 127 ? 128 + ($status & 127) : $status >> 8);`;

/** The same command, which also writes down how much memory it needed. The exit code stays. */
export const measured = (command: string[]) => ["perl", "-e", SCRIPT, "--", ...command];

export const READ_RESULTS = ["cat", RESULTS];

/** The most that any run needed. A program could write to the file itself, but would only fool its own statistics. */
export function peakOf(results: string) : number | undefined {
    const peaks = results.split("\n").filter(line => /^\d{1,9}$/.test(line)).map(Number);
    return peaks.length > 0 ? Math.max(...peaks) : undefined;
}
