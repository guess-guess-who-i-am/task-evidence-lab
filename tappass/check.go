// Package tappass compares a CI report's claimed pass count with an archived
// Node.js TAP summary in pure Go without rerunning tests. Skips are not passes.
// Use [CheckPassCount] for passes alone or [Check] for total, passed and failed
// counts. Neither can authenticate the log or prove that the run passed.
package tappass

import (
	"fmt"

	evidence "github.com/guess-guess-who-i-am/task-evidence-lab"
)

// Counts holds the three reported counts. Zero is an explicit claim.
// Tests includes skipped and TODO tests, which do not count as passes.
type Counts struct {
	Tests, Pass, Fail int
}

// CheckPassCount compares claimed with the root # pass count, even in a
// truncated summary. It makes no claim about total or failed tests. Use nil
// for an unknown exit code. The claim must be in [0, 2^53-1], as in Node.js.
//
// A mismatch fails with code.counts_mismatch. Failures from [evidence.InspectTAPPass]
// take precedence. Agreement or a missing # pass still needs evidence.
func CheckPassCount(log string, exitCode *int, claimed int) evidence.Check {
	if claimed < 0 || int64(claimed) > 1<<53-1 {
		return evidence.Check{Code: "code.counts_invalid", Status: "rejected", Message: "Reported passes must be a nonnegative safe integer."}
	}
	return compare(log, exitCode, claim{"pass", claimed})
}

// Check rejects negative counts and preserves failures from [evidence.CheckTAPPass].
// It compares each available root count, even in a truncated summary. A mismatch
// fails with code.counts_mismatch. Agreement still needs evidence, never pass.
// Use nil for an unknown exit code.
func Check(log string, exitCode *int, claimed Counts) evidence.Check {
	if claimed.Tests < 0 || claimed.Pass < 0 || claimed.Fail < 0 {
		return evidence.Check{Code: "code.counts_invalid", Status: "rejected", Message: "Claimed counts must be nonnegative."}
	}
	return compare(log, exitCode, claim{"tests", claimed.Tests}, claim{"pass", claimed.Pass}, claim{"fail", claimed.Fail})
}

type claim struct {
	name string
	want int
}

func compare(log string, exitCode *int, fields ...claim) evidence.Check {
	check, counts := evidence.InspectTAPPass(log, exitCode)
	if check.Status == "fail" {
		return check
	}
	for _, field := range fields {
		if got, ok := counts[field.name]; ok && got != uint64(field.want) {
			return evidence.Check{
				Code:    "code.counts_mismatch",
				Status:  "fail",
				Message: fmt.Sprintf("Claimed %s: %d; TAP # %s: %d.", field.name, field.want, field.name, got),
			}
		}
		if field.name == "fail" && field.want > 0 {
			return evidence.Check{Code: "code.claim_conflict", Status: "fail", Message: "Reported failures contradict the pass claim."}
		}
	}
	return check
}
