package evidence

import "strings"

// CheckQuotes checks each verbatim quotation against its cited source in pure Go.
// The result at index i describes quotes[i]. Blank IDs, quotes and cited excerpts
// are rejected. An unknown ID or a missing contiguous substring fails. Exact
// matches still need human review: the wording alone cannot establish support.
// No text is normalized, no sources are fetched and Node.js is not required.
func CheckQuotes(sources map[string]string, quotes []Quotation) []Check {
	// Match the embedded core's JavaScript trim() for blank checks only.
	blank := func(s string) bool {
		return strings.Trim(s, "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff") == ""
	}
	checks := make([]Check, len(quotes))
	for i, q := range quotes {
		text, ok := sources[q.SourceID]
		switch {
		case blank(q.SourceID):
			checks[i] = Check{"record.claims[0].evidenceId.invalid", "rejected", "Source ID must not be blank."}
		case blank(q.Text):
			checks[i] = Check{"record.claims[0].quote.invalid", "rejected", "Quotation must not be blank."}
		case !ok:
			checks[i] = Check{"citation.unknown_evidence", "fail", "Unknown source ID."}
		case blank(text):
			checks[i] = Check{"record.evidence[0].text.invalid", "rejected", "Cited excerpt must not be blank."}
		case !strings.Contains(text, q.Text):
			checks[i] = Check{"citation.quote_mismatch", "fail", "Quotation is not an exact substring of the cited excerpt."}
		default:
			checks[i] = Check{"citation.exact_match", "needs_evidence", "Exact wording found; review support in context."}
		}
	}
	return checks
}
