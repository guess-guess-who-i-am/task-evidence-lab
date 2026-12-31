package quotecheck_test

import (
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"strings"
	"testing"
	"testing/iotest"

	"github.com/guess-guess-who-i-am/task-evidence-lab/quotecheck"
)

func ExampleCheckCSV() {
	// Only source a contains the phrase, even though neither row equals it.
	sources := strings.NewReader(`id,text
a,The library opens at noon on Sundays.
b,The library opens at nine on Mondays.
`)
	quotes := strings.NewReader(`source_id,quote
a,opens at noon
b,opens at noon
x,opens at noon
`)
	results, err := quotecheck.CheckCSV(sources, quotes)
	if err != nil {
		fmt.Println(err)
		return
	}
	for _, r := range results {
		fmt.Println(r.Line, r.SourceID, r.Check.Status, r.Check.Code)
	}
	// Output:
	// 2 a needs_evidence citation.exact_match
	// 3 b fail citation.quote_mismatch
	// 4 x fail citation.unknown_evidence
}

func TestPhysicalLinesAndEmptyFields(t *testing.T) {
	sources := strings.NewReader("id,text\na,\"甲,\"\"乙\"\"\n丙\"\nb,\n")
	quotes := strings.NewReader("source_id,quote\r\na,\"甲,\"\"乙\"\"\r\n丙\"\r\n\r\na,丙\na,\n,甲\nb,甲\na, 丙")
	got, err := quotecheck.CheckCSV(sources, quotes)
	want := []struct {
		line     int
		id, code string
	}{
		{2, "a", "citation.exact_match"},
		{5, "a", "citation.exact_match"},
		{6, "a", "record.claims[0].quote.invalid"},
		{7, "", "record.claims[0].evidenceId.invalid"},
		{8, "b", "record.evidence[0].text.invalid"},
		{9, "a", "citation.quote_mismatch"},
	}
	if err != nil || len(got) != len(want) {
		t.Fatalf("got %d results, want %d; error: %v", len(got), len(want), err)
	}
	for i, w := range want {
		r := got[i]
		if r.Line != w.line || r.SourceID != w.id || r.Check.Code != w.code {
			t.Errorf("result %d: got %+v, want %+v", i, r, w)
		}
	}
}

func TestInvalidTables(t *testing.T) {
	const sources = "id,text\na,Five\n"
	const quotes = "source_id,quote\na,Five\n"
	for _, tc := range []struct {
		sources, quotes, message string
		cause                    error
	}{
		{"", quotes, "sources: missing header", nil},
		{"text,id\n", quotes, "sources: line 1", nil},
		{sources, "source_id,text\n", "quotes: line 1", nil},
		{"id,text\na,\"x\ny\"\na,z", quotes, "sources: line 4: duplicate", nil},
		{sources + "b", quotes, "sources:", csv.ErrFieldCount},
		{sources, quotes + "a", "quotes:", csv.ErrFieldCount},
		{sources, quotes + "a,x,y", "quotes:", csv.ErrFieldCount},
		{sources, quotes + "a,\"open", "quotes:", csv.ErrQuote},
	} {
		got, err := quotecheck.CheckCSV(strings.NewReader(tc.sources), strings.NewReader(tc.quotes))
		if got != nil || err == nil || !strings.Contains(err.Error(), tc.message) ||
			(tc.cause != nil && !errors.Is(err, tc.cause)) {
			t.Errorf("%+v: got %+v, %v", tc, got, err)
		}
	}
}

func TestInterruptedRead(t *testing.T) {
	quotes := io.MultiReader(strings.NewReader("source_id,quote\na,Five\n"), iotest.ErrReader(io.ErrUnexpectedEOF))
	got, err := quotecheck.CheckCSV(strings.NewReader("id,text\na,Five\n"), quotes)
	if got != nil || !errors.Is(err, io.ErrUnexpectedEOF) {
		t.Fatalf("got %+v, %v; want no results and the read error", got, err)
	}
}
