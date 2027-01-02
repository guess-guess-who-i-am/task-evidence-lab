package tappass_test

import (
	"fmt"
	"testing"

	"github.com/guess-guess-who-i-am/task-evidence-lab/tappass"
)

func ExampleCheck() {
	// The report counted a skipped test as a pass despite a zero exit code.
	log := "# tests 3\n# pass 2\n# fail 0\n# skipped 1"
	exit := 0
	check := tappass.Check(log, &exit, tappass.Counts{Tests: 3, Pass: 3, Fail: 0})
	fmt.Println(check.Status, check.Code)
	fmt.Println(check.Message)
	// Output:
	// fail code.counts_mismatch
	// Claimed pass: 3; TAP # pass: 2.
}

func TestCheck(t *testing.T) {
	const clean = "# tests 2\n# pass 2\n# fail 0"
	claim := tappass.Counts{Tests: 2, Pass: 2}
	one := 1
	for _, tc := range []struct {
		name, log string
		exit      *int
		claimed   tappass.Counts
		want      string
	}{
		{"agreement", clean, nil, claim, "needs_evidence code.boundary"},
		{"total", clean, nil, tappass.Counts{Tests: 3, Pass: 2}, "fail code.counts_mismatch"},
		{"failed", clean, nil, tappass.Counts{Tests: 2, Pass: 2, Fail: 1}, "fail code.counts_mismatch"},
		{"empty", "", nil, claim, "needs_evidence code.log_unrecognized"},
		{"missing", "# pass 2", nil, claim, "needs_evidence code.log_unrecognized"},
		{"partial conflict", "# pass 1", nil, claim, "fail code.counts_mismatch"},
		{"reported failure", "", nil, tappass.Counts{Tests: 1, Fail: 1}, "fail code.claim_conflict"},
		{"zero", "# tests 0\n# pass 0\n# fail 0", nil, tappass.Counts{}, "needs_evidence code.log_no_pass"},
		{"nested and color", "    # pass 1\r\n\x1b[32m# pass 2\x1b[0m\r\n# tests 2\r\n# fail 0", nil, claim, "needs_evidence code.boundary"},
		{"out of range", "# tests 9007199254740992", nil, claim, "needs_evidence code.log_unrecognized"},
		{"duplicate", clean + "\n# pass 2", nil, claim, "needs_evidence code.log_unrecognized"},
		{"conflict first", clean + "\n# pass 1", nil, claim, "fail code.log_conflict"},
		{"exit first", "# pass 1", &one, claim, "fail code.claim_conflict"},
		{"outcome first", "# tests 1\n# pass 0\n# fail 1", nil, claim, "fail code.outcome_conflict"},
		{"sum first", clean + "\n# todo 1", nil, tappass.Counts{}, "fail code.log_total_mismatch"},
		{"negative total", clean, nil, tappass.Counts{Tests: -1}, "rejected code.counts_invalid"},
		{"negative pass", clean, nil, tappass.Counts{Pass: -1}, "rejected code.counts_invalid"},
		{"negative fail", clean, &one, tappass.Counts{Fail: -1}, "rejected code.counts_invalid"},
	} {
		c := tappass.Check(tc.log, tc.exit, tc.claimed)
		if c.Status+" "+c.Code != tc.want {
			t.Errorf("%s: got %+v, want %s", tc.name, c, tc.want)
		}
	}
}

func ExampleCheckPassCount() {
	// Only the pass count was reported. The archived summary includes a skip.
	log := "# tests 3\n# pass 2\n# fail 0\n# skipped 1"
	check := tappass.CheckPassCount(log, nil, 3)
	fmt.Println(check.Status, check.Message)
	fmt.Println(tappass.CheckPassCount(log, nil, 2).Status)
	// An absent # pass is not evidence of zero passes.
	fmt.Println(tappass.CheckPassCount("# tests 3\n# fail 0", nil, 0).Code)
	// Output:
	// fail Claimed pass: 3; TAP # pass: 2.
	// needs_evidence
	// code.log_unrecognized
}

func TestCheckPassCount(t *testing.T) {
	const log = "# tests 3\n# pass 2\n# fail 0\n# skipped 1"
	one := 1
	for _, tc := range []struct {
		name, log string
		exit      *int
		claimed   int
		want      string
	}{
		{"passes only", log, nil, 2, "needs_evidence code.boundary"},
		{"skip counted", log, nil, 3, "fail code.counts_mismatch"},
		{"missing pass", "# tests 3\n# fail 0", nil, 2, "needs_evidence code.log_unrecognized"},
		{"zero claim", log, nil, 0, "fail code.counts_mismatch"},
		{"zero in archive", "# tests 1\n# pass 0\n# fail 0\n# skipped 1", nil, 0, "needs_evidence code.log_no_pass"},
		{"truncated", "# pass 0", nil, 1, "fail code.counts_mismatch"},
		{"conflict first", log + "\n# pass 1", nil, 3, "fail code.log_conflict"},
		{"outcome first", "# pass 2\n# fail 1", nil, 3, "fail code.outcome_conflict"},
		{"total first", log + "\n# todo 1", nil, 3, "fail code.log_total_mismatch"},
		{"exit first", log, &one, 3, "fail code.claim_conflict"},
		{"negative", log, &one, -1, "rejected code.counts_invalid"},
	} {
		c := tappass.CheckPassCount(tc.log, tc.exit, tc.claimed)
		if c.Status+" "+c.Code != tc.want {
			t.Errorf("%s: got %+v, want %s", tc.name, c, tc.want)
		}
	}
}
