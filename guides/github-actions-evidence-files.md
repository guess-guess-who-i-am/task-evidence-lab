# Check archived TAP counts and quotation CSVs in GitHub Actions

Copy [the example workflow](../.github/workflows/example-evidence-files.yml) to `.github/workflows/` on your repository’s default branch. Keep either job or both. Keep the sample inputs at the paths below, or replace the `with:` values with your own workspace-relative paths. In **Actions → Check archived TAP and quotation CSVs**, choose **Run workflow**. Each job runs a case with a discrepancy and a matching case. The Action exits 1 in both; open the step logs for the original decisions. The demo tolerates these exits and checks the expected `status` and `rows`. With your own inputs, remove the sample-only steps and assertions and omit `continue-on-error` if the Action should stop the job. The workflow pins the same TaskEvidence Lab Action, `action-v1.1.0`, in both jobs.

## Opt in to file consistency checks

With `action-v1.2.0`, paste either step under `steps:` after checkout. Use workspace-relative paths. The downloaded two-job workflow still pins `action-v1.1.0` and demonstrates the default strict audit.

Use the sample `examples/ci/archived.tap` with a reported pass count of 1. The check reads the top-level Node TAP summary (such as `# tests`, `# pass`, `# fail` and category totals). It excludes skips from passes, does not require a TAP header or plan, and does not authenticate the full log.

```yaml
- uses: guess-guess-who-i-am/task-evidence-lab@action-v1.2.0
  with:
    tap-file: examples/ci/archived.tap
    reported-pass: '1'
    consistency-only: 'true'
```

The sample `examples/quotes.csv` contains deliberate failures. To try a matching case, keep just its header and first quotation: `head -n 2 examples/quotes.csv > examples/quotes-matching.csv`.

```yaml
- uses: guess-guess-who-i-am/task-evidence-lab@action-v1.2.0
  with:
    sources-csv: examples/sources.csv
    quotes-csv: examples/quotes-matching.csv
    consistency-only: 'true'
```

The step exits 0 only when a complete TAP summary has at least one pass, no failures or cancellations, and matches the reported pass count, or when every quotation appears verbatim in the text for its own source ID. Every CSV source row needs a nonblank ID and text, even if it is not cited. A successful consistency check still outputs `status: needs_evidence`; matching files do not prove the tests ran or that a quotation supports a claim in context.

Use the exact string `'true'` to opt in. Omitting `consistency-only` or setting it to `'false'` keeps the strict audit, where `needs_evidence` exits 1. Other values are rejected. The legacy JSON `file:` input cannot use this mode.

## Results in the downloaded strict audit workflow

| Job | Inputs | Result with the sample files |
| --- | --- | --- |
| `tap` | [Archived Node TAP](../examples/ci/archived.tap) and `reported-pass: '2'` | `fail`, `code.counts_mismatch`: one test passed and one was skipped. The second step supplies `'1'` for `needs_evidence`, `code.boundary`: counts agree, but the archive does not prove the tests ran. |
| `quotes` | [Sources](../examples/sources.csv) (`id,text`) and [quotations](../examples/quotes.csv) (`source_id,quote`) | `fail`: line 2 contains a verbatim match (`citation.exact_match`), line 3 cites the wrong source (`citation.quote_mismatch`), and line 4 names an unknown ID (`citation.unknown_evidence`). The second step keeps the header and line 2 for `needs_evidence`: matching words alone do not verify context or support for a claim. |

Use one complete Node TAP summary and the pass count reported for that run. For CSV, supply UTF-8 files with the headers shown above, unique source IDs, and 1–100 data rows in each file. The Action checks the files without rerunning the archived job or fetching sources. For evaluated inputs, it writes `status` and `rows` (the number of TAP logs or quotation rows checked); in the default strict audit, both `fail` and `needs_evidence` exit 1. Missing or invalid input files can exit 1 without either output. A later step can inspect `steps.<step_id>.outputs.status` if configured to run after the checker fails.
