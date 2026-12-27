// Package evidence provides offline checks of pass claims against TAP test
// reports, verbatim quote verification by source ID and synthetic double
// booking detection for TaskEvidence Lab.
//
// [CheckTAPPass] and [CheckQuotes] run in pure Go without Node.js.
// [VerifyQuotes] calls [Evaluate] for a full report.
//
// Evaluate runs the embedded core.mjs locally using Node.js 22+ on PATH. It
// passes supplied JSON via stdin and never executes commands from the record.
// The Go adapter has no third-party package dependencies. Use a context timeout
// and bound the size of untrusted records before calling Evaluate.
//
// A quoted substring can be present without supporting the statement. A saved
// log can contradict a pass claim but cannot prove that a patch was tested.
// Synthetic booking checks compare successful reservations for the same slot
// ID, not overlapping times. Do not submit patient data.
package evidence

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"os/exec"
)

//go:embed core.mjs
var core string

// Check identifies a rule and its outcome.
type Check struct{ Code, Status, Message string }

// Report represents one record or a batch with one-based row numbers.
// A non-pass status is a validation outcome, not a Go error.
type Report struct {
	Version, Status, Summary string
	Row                      int
	Checks                   []Check
	Limits                   []string
	Counts                   map[string]int
	Reports                  []Report
}

// Evaluate checks one JSON record or an array of 1 to 100 independent records.
// Malformed JSON and runtime failures return errors. Invalid record shapes
// produce rejected; missing proof produces needs_evidence. Gate on pass only.
//
// In the saved CI report below, the TAP summary says "# fail 1" despite
// exit code 0 and a claim that all tests passed. The result is fail
// (code.outcome_conflict). This checks the record, not the patch:
// no tests are rerun and the log is not authenticated.
//
// Run locally from the repository root with Go 1.22+ and Node.js 22+
// on PATH. The Go Playground lacks Node.js.
//
//	go test -v -run '^ExampleEvaluate$' .
func Evaluate(ctx context.Context, input []byte) (Report, error) {
	if !json.Valid(input) {
		return Report{}, fmt.Errorf("invalid evidence JSON")
	}
	cmd := exec.CommandContext(ctx, "node", "--input-type=module", "-e", core+`
import {readFileSync} from 'node:fs';
process.stdout.write(JSON.stringify(evaluate(JSON.parse(readFileSync(0,'utf8')))));`)
	cmd.Stdin = bytes.NewReader(input)
	data, err := cmd.Output()
	if err != nil {
		if ctx.Err() != nil {
			return Report{}, ctx.Err()
		}
		return Report{}, fmt.Errorf("run TaskEvidence Lab (requires Node.js 22+): %w", err)
	}
	var result Report
	if err := json.Unmarshal(data, &result); err != nil {
		return Report{}, err
	}
	return result, nil
}

// Quotation references one supplied excerpt. Repeated text is checked only
// against SourceID. Labeling semantic support remains a human task.
type Quotation struct{ SourceID, Text string }

// VerifyQuotes preserves the input order; Reports[i] corresponds to quotes[i].
// Exact matches still need human review. Unknown source IDs and misattributed
// quotes are failures. Supply 1–100 quotations and non-blank IDs and excerpts.
//
// Only an exact, contiguous match in the cited excerpt counts. Below,
// "Five" occurs in a (needs_evidence pending human review). Citing b
// fails even though a contains it. The unknown ID x also fails.
//
// Run locally from the repository root with Go 1.22+ and Node.js 22+
// on PATH. The Go Playground lacks Node.js.
//
//	go test -v -run '^ExampleVerifyQuotes$' .
func VerifyQuotes(ctx context.Context, sources map[string]string, quotes []Quotation) (Report, error) {
	if len(quotes) > 100 {
		return Report{}, fmt.Errorf("at most 100 quotes")
	}
	type obj = map[string]any
	rows := make([]obj, 0, len(quotes))
	for i, q := range quotes {
		excerpts := []obj{}
		if text, ok := sources[q.SourceID]; ok {
			excerpts = append(excerpts, obj{"id": q.SourceID, "text": text})
		}
		claim := obj{"id": fmt.Sprint(i + 1), "statement": q.Text, "quote": q.Text, "evidenceId": q.SourceID, "supportLabel": "uncertain"}
		rows = append(rows, obj{"schemaVersion": 1, "kind": "citation", "synthetic": false, "record": obj{"evidence": excerpts, "claims": []obj{claim}}})
	}
	data, err := json.Marshal(rows)
	if err != nil {
		return Report{}, err
	}
	return Evaluate(ctx, data)
}
