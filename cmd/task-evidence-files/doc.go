// Task-evidence-files checks an archived TAP file or two CSV files locally.
// It uses TaskEvidence Lab's tappass and quotecheck packages. It needs Go 1.22
// or later to install; the executable needs neither Node.js nor a network connection.
//
// # Install
//
//	go install github.com/guess-guess-who-i-am/task-evidence-lab/cmd/task-evidence-files@v1.6.0
//
// Run the installed task-evidence-files from GOBIN (by default, GOPATH/bin).
//
// # Reconcile an archived CI pass claim
//
//	task-evidence-files tap -tests 7 -pass 8 -fail 0 report.tap
//
// Use one Node-style TAP root summary and explicitly provide the three reported
// counts, including zeros. Add -exit N if the recorded job exit code is known.
// For a report with # tests 7, # pass 7 and # fail 0, the example returns
// code.counts_mismatch. When the report agrees with the claim, the result still
// needs evidence: the command neither runs tests nor authenticates the archive.
//
// # Check quotations against the cited source
//
//	task-evidence-files csv sources.csv quotes.csv
//
// Use the headers id,text and source_id,quote in that order. For example, put
// a,Five tasks. and b,Two tasks. in sources.csv below its header. In quotes.csv,
// a,Five yields citation.exact_match, b,Five yields citation.quote_mismatch,
// and x,Five yields citation.unknown_evidence. The command checks the given
// wording only in the cited source; it does not fetch sources or judge whether
// the quotation supports a claim in context.
//
// # Output and exit codes
//
// Standard output is a JSON check for tap or a JSON array of checks with starting
// line and source ID for csv. Exit 2 means needs_evidence; 3 means fail; 4 means
// rejected. With mixed CSV verdicts, rejected takes priority over fail, which
// takes priority over needs_evidence. Malformed or empty quotation imports exit
// 4 with a diagnostic on stderr instead of a JSON report. Usage and I/O errors
// exit 1. Help exits 0; these evidence checks never certify a pass.
package main
