// Package quotecheck reads two CSV files and checks each quote for an exact
// substring match in the text selected by its source ID.
//
// The quote can be shorter than the source text. A match in another source
// does not count. Checks run offline and cannot establish whether the quoted
// words support a claim in context.
package quotecheck

import (
	"encoding/csv"
	"fmt"
	"io"

	evidence "github.com/guess-guess-who-i-am/task-evidence-lab"
)

// Result locates one quotation and reports the outcome from evidence.CheckQuotes.
type Result struct {
	Line     int // First physical line in the quotes CSV, counting the header as line 1.
	SourceID string
	Check    evidence.Check
}

// CheckCSV reads two comma-separated tables with headers id,text and
// source_id,quote, respectively. It returns one result per quotation in order.
// As in encoding/csv, blank lines are ignored and CRLF becomes LF even inside
// quoted fields. Empty fields are retained. Only the cited source is searched;
// even a one-word match needs human review.
//
// Duplicate source IDs, invalid CSV, incorrect headers and read errors return
// an error and no results. A missing source or mismatched quote is a row result.
func CheckCSV(sources, quotes io.Reader) ([]Result, error) {
	texts := make(map[string]string)
	err := readTable(sources, "id", "text", func(line int, id, text string) error {
		if _, exists := texts[id]; exists {
			return fmt.Errorf("line %d: duplicate source ID %q", line, id)
		}
		texts[id] = text
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("sources: %w", err)
	}

	var results []Result
	err = readTable(quotes, "source_id", "quote", func(line int, id, text string) error {
		q := evidence.Quotation{SourceID: id, Text: text}
		check := evidence.CheckQuotes(texts, []evidence.Quotation{q})[0]
		results = append(results, Result{Line: line, SourceID: id, Check: check})
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("quotes: %w", err)
	}
	return results, nil
}

func readTable(input io.Reader, first, second string, visit func(int, string, string) error) error {
	if input == nil {
		return fmt.Errorf("nil reader")
	}
	r := csv.NewReader(input)
	r.FieldsPerRecord = 2
	header, err := r.Read()
	if err == io.EOF {
		return fmt.Errorf("missing header %s,%s", first, second)
	}
	if err != nil {
		return fmt.Errorf("header: %w", err)
	}
	if header[0] != first || header[1] != second {
		line, _ := r.FieldPos(0)
		return fmt.Errorf("line %d: expected header %s,%s", line, first, second)
	}
	for {
		row, err := r.Read()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		line, _ := r.FieldPos(0)
		if err := visit(line, row[0], row[1]); err != nil {
			return err
		}
	}
}
