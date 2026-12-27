package evidence_test

import (
	"context"
	"fmt"
	evidence "github.com/guess-guess-who-i-am/task-evidence-lab"
	"os"
	"testing"
)

func ExampleVerifyQuotes() {
	r, err := evidence.VerifyQuotes(context.Background(), map[string]string{"a": "Five tasks.", "b": "Two tasks."}, []evidence.Quotation{{SourceID: "a", Text: "Five"}, {SourceID: "b", Text: "Five"}, {SourceID: "x", Text: "Five"}})
	if err != nil {
		panic(err)
	}
	for _, v := range r.Reports {
		fmt.Println(v.Row, v.Status)
	}
	// Output:
	// 1 needs_evidence
	// 2 fail
	// 3 fail
}
func ExampleEvaluate() {
	data := []byte(`{"schemaVersion":1,"kind":"code","synthetic":true,"record":{"source":"execution_record","task":"Build","command":"node --test","environment":"Node 22","claimedOutcome":"passed","exitCode":0,"tests":{"passed":1,"failed":0},"log":"# tests 1\n# pass 0\n# fail 1"}}`)
	r, err := evidence.Evaluate(context.Background(), data)
	if err != nil {
		panic(err)
	}
	fmt.Println(r.Status)
	// Output: fail
}
func TestRecords(t *testing.T) {
	for file, want := range map[string]string{"fixtures/correct-source.json": "pass", "fixtures/wrong-source.json": "fail", "skills/task-evidence-lab/assets/ci-log-contradiction.json": "fail", "skills/task-evidence-lab/assets/confirmed-duplicate.json": "fail", "batch.json": "fail"} {
		b, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		r, err := evidence.Evaluate(context.Background(), b)
		if err != nil || r.Status != want {
			t.Errorf("%s: %v, %v", file, r, err)
		}
	}
}
