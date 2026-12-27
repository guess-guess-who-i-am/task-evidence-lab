// Package tappass checks a CI report's claimed total, passed and failed test
// counts against an archived TAP summary and flags contradictions to a pass claim.
// It reads one Node-style log in pure Go without running tests or authenticating it.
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

// Check rejects negative counts and preserves failures from [evidence.CheckTAPPass].
// It compares each available root count, even in a truncated summary. A mismatch
// fails with code.counts_mismatch. Agreement still needs evidence, never pass.
// Use nil for an unknown exit code.
func Check(log string, exitCode *int, claimed Counts) evidence.Check {
	if claimed.Tests < 0 || claimed.Pass < 0 || claimed.Fail < 0 {
		return evidence.Check{Code: "code.counts_invalid", Status: "rejected", Message: "Claimed counts must be nonnegative."}
	}
	check, counts := evidence.InspectTAPPass(log, exitCode)
	if check.Status == "fail" {
		return check
	}
	for _, field := range []struct {
		name string
		want int
	}{
		{"tests", claimed.Tests},
		{"pass", claimed.Pass},
		{"fail", claimed.Fail},
	} {
		if got, ok := counts[field.name]; ok && got != uint64(field.want) {
			return evidence.Check{
				Code:    "code.counts_mismatch",
				Status:  "fail",
				Message: fmt.Sprintf("Claimed %s: %d; TAP # %s: %d.", field.name, field.want, field.name, got),
			}
		}
	}
	if claimed.Fail > 0 {
		return evidence.Check{Code: "code.claim_conflict", Status: "fail", Message: "Reported failures contradict the pass claim."}
	}
	return check
}
