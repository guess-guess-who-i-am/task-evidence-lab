"""TaskEvidence Lab: verify verbatim quotations by source ID in two local CSVs.

Requires task-evidence-files on PATH. No Python packages or network needed.
A text match still needs human review; it does not prove a claim.
"""

import json
import subprocess
import sys


def _run(sources, quotes):
    return subprocess.run(["task-evidence-files", "csv", sources, quotes],
                          capture_output=True)


def check_csv(sources, quotes):
    """Return ordered Line, SourceID and Check records from two file paths.

    Raise ValueError for an invalid table, OSError for a missing file or CLI.
    Rejected individual rows remain in the report.
    """
    result = _run(sources, quotes)
    # Exit 4 is shared by rejected rows (JSON) and invalid tables (no JSON).
    if result.returncode in (2, 3, 4) and result.stdout:
        return json.loads(result.stdout)
    message = result.stderr.decode("utf-8", errors="replace").strip()
    if result.returncode == 4:
        raise ValueError(message)
    raise OSError(message or f"task-evidence-files exited {result.returncode} without a valid report")


if __name__ == "__main__":
    if sys.argv[1:] in (["-h"], ["--help"]):
        print(__doc__)
        print("Usage: python3 task_evidence_csv.py sources.csv quotes.csv")
        sys.exit(0)
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 task_evidence_csv.py sources.csv quotes.csv")
    try:
        result = _run(*sys.argv[1:])
    except OSError as exc:
        sys.exit(f"Cannot run task-evidence-files: {exc}")
    sys.stdout.buffer.write(result.stdout)
    sys.stderr.buffer.write(result.stderr)
    sys.exit(result.returncode)
