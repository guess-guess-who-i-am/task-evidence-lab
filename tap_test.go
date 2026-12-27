package evidence_test

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"

	evidence "github.com/guess-guess-who-i-am/task-evidence-lab"
)

func ExampleCheckTAPPass() {
	// The archived job claims success despite one failure in its TAP summary.
	exitCode := 0
	check := evidence.CheckTAPPass("# tests 1\n# pass 0\n# fail 1", &exitCode)
	fmt.Println(check.Status, check.Code)
	// Output: fail code.outcome_conflict
}

func TestCheckTAPPassFixtures(t *testing.T) {
	data, err := os.ReadFile("examples.json")
	if err != nil {
		t.Fatal(err)
	}
	var examples []struct {
		ID    string
		Input struct {
			Record struct {
				Log            string
				ClaimedOutcome string
				ExitCode       json.RawMessage
			}
		}
	}
	if err := json.Unmarshal(data, &examples); err != nil {
		t.Fatal(err)
	}
	want := map[string]string{
		"code-log-contradiction": "fail code.outcome_conflict",
		"code-consistent":        "needs_evidence code.boundary",
		"code-missing-log":       "needs_evidence code.log_unrecognized",
		"code-partial-summary":   "needs_evidence code.log_unrecognized",
		"code-failed":            "fail code.claim_conflict",
	}
	for _, e := range examples {
		r := e.Input.Record
		if want[e.ID] == "" || r.ClaimedOutcome != "passed" {
			continue
		}
		var exit int
		if err := json.Unmarshal(r.ExitCode, &exit); err != nil {
			t.Fatal(err)
		}
		c := evidence.CheckTAPPass(r.Log, &exit)
		t.Log(e.ID, c.Status, c.Code)
		if c.Status+" "+c.Code != want[e.ID] {
			t.Errorf("%s: got %+v, want %s", e.ID, c, want[e.ID])
		}
		delete(want, e.ID)
	}
	if len(want) > 0 {
		t.Errorf("missing pass claims: %v", want)
	}
}

func TestCheckTAPPassBoundaries(t *testing.T) {
	const clean = "# tests 2\n# pass 2\n# fail 0"
	for log, want := range map[string]string{
		"# fail 1":                                     "fail code.outcome_conflict",
		"# cancelled 1":                                "fail code.outcome_conflict",
		"not ok 1\n" + clean:                           "fail code.outcome_conflict",
		clean + "\n# fail 1":                           "fail code.log_conflict",
		clean + "\n# skipped 1":                        "fail code.log_total_mismatch",
		clean + "\n# fail 0":                           "needs_evidence code.log_unrecognized",
		clean + "\nℹ pass 2":                           "needs_evidence code.log_unrecognized",
		"# tests 0\n# pass 0\n# fail 0":                "needs_evidence code.log_no_pass",
		"# tests 9007199254740992\n# pass 2\n# fail 0": "needs_evidence code.log_unrecognized",
		"    # fail 1\n\x1b[32m# tests 2\x1b[0m\r\n# pass 1\r\n# fail 0\r\n# todo 1": "needs_evidence code.boundary",
	} {
		c := evidence.CheckTAPPass(log, nil)
		if c.Status+" "+c.Code != want {
			t.Errorf("%q: got %+v, want %s", log, c, want)
		}
	}
}
