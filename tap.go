package evidence

import (
	"regexp"
	"strconv"
	"strings"
)

var (
	tapColor    = regexp.MustCompile(`\x1b\[[0-9;]*m`)
	tapCount    = regexp.MustCompile(`^(#|ℹ) (tests|pass|fail|cancelled|skipped|todo)(?:[\s\v]+(.*))?$`)
	tapNegative = regexp.MustCompile(`^not ok(?:[\s\v]|$)`)
)

// CheckTAPPass checks a claim that a saved CI run passed. Supply one Node-style
// TAP log and its recorded exit code (nil if unknown). No Node.js or JSON is
// required. Only unindented # tests, # pass, # fail and optional # cancelled,
// # skipped and # todo counts are used. Like Evaluate, this treats a root
// "not ok" as negative evidence even with directives; it is not a TAP parser.
//
// A contradiction returns fail. Otherwise the status is needs_evidence, never
// pass: a summary alone cannot prove execution. Use Evaluate for full records.
func CheckTAPPass(log string, exitCode *int) Check {
	check, _ := InspectTAPPass(log, exitCode)
	return check
}

// InspectTAPPass returns the CheckTAPPass verdict and any recognized root
// counters keyed by their TAP names (tests, pass, fail, cancelled, skipped,
// todo). Missing counters are absent, not zero. A fail verdict takes
// precedence over comparisons and returns no counters.
func InspectTAPPass(log string, exitCode *int) (Check, map[string]uint64) {
	if exitCode != nil && *exitCode != 0 {
		return Check{"code.claim_conflict", "fail", "Nonzero exit code contradicts the pass claim."}, nil
	}
	counts := make(map[string]uint64)
	invalid, negative, conflict := false, false, false
	for _, line := range strings.Split(tapColor.ReplaceAllString(log, ""), "\n") {
		negative = negative || tapNegative.MatchString(line)
		m := tapCount.FindStringSubmatch(line)
		if m == nil {
			continue
		}
		// Match core.mjs's safe integer range; never round an archived count.
		n, err := strconv.ParseUint(strings.TrimSpace(m[3]), 10, 53)
		if err != nil || m[1] != "#" {
			invalid = true
			continue
		}
		key := m[2]
		if old, seen := counts[key]; seen {
			invalid = true
			conflict = conflict || old != n
		}
		counts[key] = n
	}
	if conflict {
		return Check{"code.log_conflict", "fail", "Repeated TAP counts disagree."}, nil
	}
	if negative || counts["fail"] > 0 || counts["cancelled"] > 0 {
		return Check{"code.outcome_conflict", "fail", "Failure or cancellation contradicts the pass claim."}, nil
	}
	_, tests := counts["tests"]
	_, passed := counts["pass"]
	_, failed := counts["fail"]
	if invalid || !tests || !passed || !failed {
		return Check{"code.log_unrecognized", "needs_evidence", "Expected one complete TAP summary."}, counts
	}
	if counts["tests"] != counts["pass"]+counts["skipped"]+counts["todo"] {
		return Check{"code.log_total_mismatch", "fail", "TAP counts do not add up to the total."}, nil
	}
	if counts["pass"] == 0 {
		return Check{"code.log_no_pass", "needs_evidence", "No passing tests recorded."}, counts
	}
	return Check{"code.boundary", "needs_evidence", "No conflict found. A summary alone cannot verify a pass."}, counts
}
