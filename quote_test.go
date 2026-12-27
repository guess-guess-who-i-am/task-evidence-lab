package evidence_test

import (
	"fmt"
	"testing"

	evidence "github.com/guess-guess-who-i-am/task-evidence-lab"
)

func ExampleCheckQuotes() {
	sources := map[string]string{"a": "Five tasks.", "b": "Two tasks."}
	quotes := []evidence.Quotation{
		{SourceID: "a", Text: "Five"},
		{SourceID: "b", Text: "Five"},
		{SourceID: "x", Text: "Five"},
	}
	for i, c := range evidence.CheckQuotes(sources, quotes) {
		fmt.Println(i+1, quotes[i].SourceID, c.Status, c.Code)
	}
	// Output:
	// 1 a needs_evidence citation.exact_match
	// 2 b fail citation.quote_mismatch
	// 3 x fail citation.unknown_evidence
}

func TestCheckQuotes(t *testing.T) {
	sources := map[string]string{"a": "甲\n乙 Café", "empty": "\t ", "": "甲"}
	quotes := []evidence.Quotation{
		{SourceID: "a", Text: ""},
		{SourceID: "a", Text: "\ufeff\n\u3000"},
		{SourceID: "", Text: "甲"},
		{SourceID: "empty", Text: "甲"},
		{SourceID: "a", Text: "甲 乙"},
		{SourceID: "a", Text: " 甲"},
		{SourceID: "a", Text: "Cafe\u0301"},
		{SourceID: "a", Text: "甲\n乙"},
	}
	want := []string{"rejected", "rejected", "rejected", "rejected", "fail", "fail", "fail", "needs_evidence"}
	got := evidence.CheckQuotes(sources, quotes)
	if len(got) != len(want) {
		t.Fatalf("got %d rows, want %d", len(got), len(want))
	}
	for i, status := range want {
		if got[i].Status != status {
			t.Errorf("row %d: got %+v, want %s", i+1, got[i], status)
		}
	}
}
