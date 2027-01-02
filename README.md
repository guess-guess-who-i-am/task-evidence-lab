# TaskEvidence Lab · 任务证据实验室

核心版本 1.2.0；站点 1.2.0-site.3；Go 文件命令 v1.6.0。

[打开工具](https://guess-guess-who-i-am.github.io/task-evidence-lab/) · [公开源码仓库](https://github.com/guess-guess-who-i-am/task-evidence-lab) · [HTML 使用说明](https://guess-guess-who-i-am.github.io/task-evidence-lab/readme.html) · [字段说明](https://guess-guess-who-i-am.github.io/task-evidence-lab/schema.md) · [网站地图](https://guess-guess-who-i-am.github.io/task-evidence-lab/sitemap.xml)

## Check saved files locally

[Download the standalone HTML checker](https://github.com/guess-guess-who-i-am/task-evidence-lab/releases/download/offline-328ecea/TaskEvidence-Lab.html). Open the saved file in your browser to check TAP and CSV files without a network connection or installation.

- [Check a CI pass count against a Node.js TAP file](https://guess-guess-who-i-am.github.io/task-evidence-lab/?lang=en#single-ci-log). Select the archived log and enter the reported pass count. Two passes and one skip contradict a claim of three passes. Or use Node.js 22+ from this checkout: `node cli.mjs --tap report.tap --pass 3`. No rerun required; agreement does not prove execution.
- [Verify CSV quotations by source ID](https://guess-guess-who-i-am.github.io/task-evidence-lab/?lang=en#batch-quote). Select [sources.csv](examples/sources.csv) and [quotes.csv](examples/quotes.csv). The example flags a wrong source on line 3 and an unknown ID on line 4. A verbatim match still needs context review. [Run the same files with Python alone](guides/python-csv-quote-check.md).

For local MCP clients, see the independent Glama tool reference for [archived test report input](https://glama.ai/mcp/servers/guess-guess-who-i-am/task-evidence-lab/tools/check_test_report) and [quotation input](https://glama.ai/mcp/servers/guess-guess-who-i-am/task-evidence-lab/tools/verify_quotes).

### Python: verify quotations in two CSV files by source ID

Check exact quotations against their cited excerpts offline with the Python 3.9+ standard library. No Go installation or third-party packages needed. Run from this checkout or [install with pip and use `check_csv` in a script](guides/python-csv-quote-check.md):

```sh
python3 -m task_evidence_csv examples/sources.csv examples/quotes.csv
```

The first file pairs unique IDs with excerpts (`id,text`); the second gives each quote and its claimed source (`source_id,quote`). Line 2 matches literally, line 3 quotes the wrong source (`citation.quote_mismatch`), and line 4 names a missing source (`citation.unknown_evidence`). This example exits 3. Matching text still needs editorial review.

### Node.js CLI: compare a reported CI pass count with archived TAP

With Node.js 22+, npm and Git, start in an empty directory. Install TaskEvidence Lab from the Git tag and create a sample Node.js TAP summary:

```sh
npm install --ignore-scripts --no-audit --no-fund 'git+https://github.com/guess-guess-who-i-am/task-evidence-lab.git#v1.6.1'
printf '%s\n' '# tests 8' '# pass 7' '# fail 0' '# cancelled 0' '# skipped 1' '# todo 0' > report.tap
```

Run each check separately. Both return JSON and a nonzero exit code:

```sh
./node_modules/.bin/task-evidence-lab --tap report.tap --pass 8
./node_modules/.bin/task-evidence-lab --tap report.tap --pass 7
```

- **8 claimed:** `fail` (`code.counts_mismatch`, exit 3). One test was skipped, so only seven passed.
- **7 claimed:** `needs_evidence` (`code.boundary`, exit 2). The counts agree, but the summary cannot prove the tests ran.

For your own archive, skip `printf` and supply the file path and reported pass count. The CLI reads root counters (UTF-8, up to 4 MiB) without rerunning tests or authenticating the log.

归档 TAP 对账：`--pass` 填申报通过数。8 项中跳过 1 项，报 8 项通过与日志冲突；报 7 项只说明计数相符，不能证明测试实际执行。

## Local MCP server: check quotes against sources and verify saved test reports

**Desktop installation.** [Download TaskEvidence Lab (MCPB 1.0.1)](https://github.com/guess-guess-who-i-am/task-evidence-lab/releases/download/mcp-v1.0.1/task-evidence-lab.mcpb) and open it in a client that supports MCP bundles. In [Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop), go to Settings → Desktop app → Manage (next to Extensions) → Advanced settings → Install Extension and select the `.mcpb` file. One installation provides both checks below.

**Manual stdio setup.** Alternatively, clone this repository, install Node.js 22+ and replace the example path with the absolute path to `mcp.mjs` in your client's configuration:

```json
{"mcpServers":{"task-evidence-lab":{"command":"node","args":["/absolute/path/to/task-evidence-lab/mcp.mjs"]}}}
```

**Claude Code alternative.** With Node.js 22+, install the local MCP server and skill together from your shell:

```sh
claude plugin install task-evidence-lab --marketplace guess-guess-who-i-am/task-evidence-lab
```

**[Check quotations by source ID](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/citation-support-records-en.html#mcp).** Call `verify_quotes` with 1–100 sources with unique IDs and 1–100 quotes. Only A contains “Five”. B exists but lacks the text (`citation.quote_mismatch`); Z is missing (`citation.unknown_evidence`). A match means an exact, contiguous occurrence in the cited excerpt. For review labels use `check_evidence` instead.

```json
{"sources":[{"id":"A","text":"Five tasks."},{"id":"B","text":"Two tasks."}],"quotes":[{"sourceId":"A","quote":"Five"},{"sourceId":"B","quote":"Five"},{"sourceId":"Z","quote":"Five"}]}
```

**[Compare archived TAP counts](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/code-test-records-en.html#mcp).** Call `check_test_report` with the saved Test Anything Protocol (TAP) summary text and the reported pass and fail counts. It checks this record, not the current test session. No rerun, exit code or outcome claim is needed:

```json
{"record":{"log":"# tests 1\n# pass 1\n# fail 0","tests":{"passed":2,"failed":0}}}
```

The log shows one pass, not two (`fail`, `code.counts_mismatch`). Change `passed` to `1`: the counts agree, but the record still returns `needs_evidence`. A TAP plan and test lines alone lack a supported summary (`code.log_unrecognized`); neither case proves a pass.

**CI false pass check.** Call `check_test_report` with a saved TAP or Node.js summary, counts, exit code and claim. This input returns `fail` with `code.outcome_conflict` despite exit code 0:

```json
{"record":{"source":"execution_record","task":"Build","command":"node --test","environment":"Node 22","claimedOutcome":"passed","exitCode":0,"tests":{"passed":1,"failed":0},"log":"# tests 1\n# pass 0\n# fail 1"},"synthetic":true}
```

`check_evidence` takes `input` containing one [schema v1](schema.md) record or a batch of 1–100. Use only synthetic data for appointment records. Run `node --test mcp-test.mjs` to check the stdio interface. The server uses the same local core as the browser. It does not fetch papers, infer semantic support, execute recorded commands or verify log origin. A connected chat client may still send your inputs to its provider.

本地 MCP 工具：批量比对引文和所指原文，按行区分错引与未知编号；核对存档 CI 日志、报告计数与通过声明。逐字匹配不能代替人工判断。合成预约只核同一号源重复成功，不接入真实系统。

## Tools

- `verify_quotes` - Check each quotation for an exact match in the supplied text with its source ID. Flag wrong quotes and unknown IDs separately.
- `check_test_report` - Compare reported pass and fail counts with a saved TAP or Node.js test summary without rerunning tests.
- `check_evidence` - Check one record or a batch for inconsistencies in test results, synthetic bookings or annotated citations.

## Go: verify quotations by source ID and check saved TAP reports

Install with `go get github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0` (Go 1.22+). Once installed, these checks work offline without Node.js or a JSON envelope.

| If you have… | Call | Result and limits |
|---|---|---|
| Only a reported pass count and an archived Node.js TAP log | [tappass.CheckPassCount](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0/tappass#CheckPassCount) ([Run example](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0/tappass#example-CheckPassCount)) | `tappass.CheckPassCount(log, nil, 3)` checks the root `# pass` count without requiring totals or failures. With 2 passes and 1 skip, claiming 3 returns `code.counts_mismatch`; claiming 2 still returns `needs_evidence`. Use `nil` for an unknown exit code. |
| An archived Node.js TAP log and all three reported counts: tests, passes and failures | [tappass.Check](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0/tappass#Check) ([Run example](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0/tappass#example-Check)) | Compares all three counts, including explicit zeros. A mismatch can fail the check even at exit zero. It never certifies a pass. |
| Paragraph text already loaded in Go, with each exact quote assigned a source ID | [evidence.CheckQuotes](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0#CheckQuotes) ([Run example](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0#example-CheckQuotes)) | Pass a `map[string]string` and `[]evidence.Quotation`; no CSV, Node.js or network needed. Returns the verdicts in input order and distinguishes wrong text from an unknown source ID. A literal match still needs human review. |
| Two CSV exports of source texts and quotations | [quotecheck.CheckCSV](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0/quotecheck#CheckCSV) ([Run example](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0/quotecheck#example-CheckCSV)) | Reports each quotation’s starting line, source ID and exact-match verdict. On line 3, `b,Five` fails with `citation.quote_mismatch`: only source `a` contains `Five`. This is not a semantic check. |

### Run the checks on your own TAP or CSV files

Install the [TaskEvidence Lab file command (Go v1.6.0)](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.6.0/cmd/task-evidence-files) with Go 1.22+. Put `GOBIN` (default `$(go env GOPATH)/bin`) on your `PATH`. The installed command runs offline.

```sh
go install github.com/guess-guess-who-i-am/task-evidence-lab/cmd/task-evidence-files@v1.6.0
```

For one archived Node-style TAP file with root summary counts, enter the reported tests, passes and failures, including zeros. Omit `-exit` if the recorded job exit code is unknown. If `report.tap` records 7 passes, this prints JSON with `code.counts_mismatch` and exits 3. Matching counts do not prove the tests ran or authenticate the report.

```sh
task-evidence-files tap -tests 7 -pass 8 -fail 0 -exit 0 report.tap
```

For two CSV files with headers `id,text` and `source_id,quote`, use unique source IDs. The JSON identifies each quotation by starting line and source ID. Wrong text (`citation.quote_mismatch`) or an unknown ID (`citation.unknown_evidence`) fails with exit 3. A literal match alone still needs review (exit 2); the command cannot retrieve sources or judge whether a quote supports a claim.

```sh
task-evidence-files csv sources.csv quotes.csv
```

### Go library examples

Use `id,text` and `source_id,quote` headers in that order, one CSV per table. Quoted newlines are allowed. Duplicate source IDs or malformed CSV stop the import. For CI pass claims, supply one log per call; missing counters aren't zeros. Run all three examples from your module:

```sh
go test -v -run '^Example' github.com/guess-guess-who-i-am/task-evidence-lab/tappass github.com/guess-guess-who-i-am/task-evidence-lab/quotecheck
```

Go 的 PASS 只表示示例输出符合预期。`tappass` 对照开发者申报和日志中的计数，`quotecheck` 标记引文表中错引和未知来源的起始行。下面两个函数适合已经读入内存的材料。

* [CheckTAPPass](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.5.0#CheckTAPPass) compares a saved Node-style TAP summary with a claim that the run passed. Pass the log string and a pointer to the recorded exit code (`nil` if unknown). `# fail 1` contradicts the claim even when the exit code is zero. A clean summary by itself is insufficient evidence. Not a full TAP parser: a root `not ok` is treated as negative evidence even with a directive.
* [CheckQuotes](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.5.0#CheckQuotes) checks exact quotations against a map of source IDs to excerpts. It distinguishes missing source IDs from text not found in the indicated excerpt. A literal match still needs human review.

Try both [TAP](tap_test.go) and [quotation](quote_test.go) examples from a fresh Go module after the install above:

```sh
go test -v -run '^ExampleCheck(TAPPass|Quotes)$' github.com/guess-guess-who-i-am/task-evidence-lab
```

For full evidence records use `Evaluate` or `VerifyQuotes` with Node.js 22+ on PATH. [Full record examples](evidence_test.go) · [Go API](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab). These two functions use the embedded checker locally, without a network call.

- `evidence.VerifyQuotes(ctx, excerpts, quotes)` returns a numbered report per quote. A literal match needs human review; a missing ID or a quote found only in a different passage fails. No fuzzy or semantic matching.
- `evidence.Evaluate(ctx, data)` checks JSON. A saved TAP summary with one failed test and a zero exit code can contradict a claimed pass. Only accept `err == nil && report.Status == "pass"`. No test reruns or authentication of logs.

在 Go 服务里可本地批量比对引文与原文，做引文校对和 CI 测试日志与报告核对。引文逐条返回行号，保留原始空格和标点；测试只检查给定材料是否自洽。克隆后运行 `go test -v .` 可看到两种示例的验证结果。

## GitHub Action: check test reports and quoted sources before merging

Use **TaskEvidence Lab** to fail a CI step when a JSON record disagrees with the evidence it cites. The same checker runs [in a browser](https://guess-guess-who-i-am.github.io/task-evidence-lab/) or locally with `node cli.mjs evidence.json`. No package install, API key, or model call is needed.

```yaml
permissions:
  contents: read
jobs:
  audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803
        with:
          persist-credentials: false
      - uses: guess-guess-who-i-am/task-evidence-lab@action-v1.0.0
        with:
          file: evidence.json
```

Add the job to a workflow and provide a [record](schema.md) in the checkout. Use a workspace-relative JSON file (up to 8 MiB; one record or an array of 1–100). Only `pass` succeeds. The step exposes `status` and `rows` for evaluated records. `needs_evidence`, `fail` and `rejected` stop the job by default, as do unreadable files or invalid JSON. The action logs status and rule identifiers, not the submitted text. Only use synthetic appointments.

| What to check | Reproducible example | Result |
|---|---|---|
| A coding agent claims all tests passed, but a single TAP summary shows one failure and the exit code is zero | [CI input](skills/task-evidence-lab/assets/ci-log-contradiction.json) | `code.outcome_conflict` without re-running a patch |
| A quotation exists in the supplied excerpts but is attributed to the wrong source ID | [wrong ID](fixtures/wrong-source.json) → [correct ID](fixtures/correct-source.json) | `citation.quote_mismatch` → `pass` changing only the reference |
| Two successful calls reserve one synthetic slot | [booking input](guides/synthetic-booking-slot-id/inputs/confirmed-duplicate.json) | `medical.double_booking` without comparing time ranges |

### GitHub Actions: check an archived TAP pass count or two quotation CSVs

[Run the complete two-job example](guides/github-actions-evidence-files.md) with a copyable workflow, an archived TAP file and both quotation CSVs.

Use `guess-guess-who-i-am/task-evidence-lab@action-v1.1.0` in the checked-out workspace. Select one input group. These examples read previously produced files and never rerun the archived job.

```yaml
- uses: guess-guess-who-i-am/task-evidence-lab@action-v1.1.0
  with:
    tap-file: artifacts/report.tap
    reported-pass: '2'
```

```yaml
- uses: guess-guess-who-i-am/task-evidence-lab@action-v1.1.0
  with:
    sources-csv: examples/sources.csv
    quotes-csv: examples/quotes.csv
```

The archived TAP log uses the same pass-count comparison as `node cli.mjs --tap`. Skipped tests do not count as passes; disagreement fails and agreement alone returns `needs_evidence`. The CSV pair uses `id,text` and `source_id,quote`, with 1–100 records per UTF-8 file and unique source IDs. Matching text must occur verbatim in the cited source; a match returns `needs_evidence`, and a wrong or unknown source fails. `rows` counts quotation rows (one for TAP); the log identifies the physical line where each quotation starts. Each file may be up to 4 MiB and must resolve to a regular file inside the checkout. In the default strict audit, only `pass` exits 0. To inspect `status` in a later CI step, use `continue-on-error: true` on the checker and enforce your policy using its outputs. Invalid file groups or unreadable/malformed raw files produce no outputs and fail the step.

#### Opt in to file consistency checks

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

[Maintainer checks](.github/workflows/verify.yml) · [Public execution history](https://github.com/guess-guess-who-i-am/task-evidence-lab/actions/workflows/verify.yml). The checker does not validate log authenticity, infer semantic entailment, or contact a scheduling service.

在合并前检查 JSON 记录：单份测试摘要与成功声明冲突、逐字引文归错来源、同一模拟号源重复确认都会使步骤失败。直接下载上表中的一份输入，在本地执行 `node cli.mjs 文件名.json` 可查看详细报告。只有记录符合规则才通过，这不代表任务在现实中已完成。

## Offline checks for AI agent records

**Batch audit**: [Run five records in your browser](https://guess-guess-who-i-am.github.io/task-evidence-lab/#batch) or run `node cli.mjs batch.json` with [this JSON array](batch.json). The first three rows flag a failed TAP summary reported as passing, a synthetic double booking and an altered quotation. Row 4 lacks a human label; row 5 is consistent. Expect `fail` (exit 3), counts and numbered reports. Each of 1–100 records is checked independently. Group actions sharing the same slot inventory in one record.

TaskEvidence Lab checks exported JSON locally. Run `node cli.mjs input.json` with Node.js 22+, using one `input` object from [the sample records](examples.json).

- [Code repair](guides/code-test-records.md): TaskEvidence Lab flags test log failures that contradict a success claim. It compares TAP or Node.js summaries with reported counts and exit codes. It does not run patches or authenticate logs.
- [Synthetic outpatient appointments](guides/synthetic-medical-booking.md): TaskEvidence Lab checks two successful synthetic bookings for the same slot ID against an initial slot snapshot and ordered tool results. A failed attempt does not consume the slot. No start or end times are needed, and matching IDs alone do not establish success. See [five runnable examples](guides/synthetic-booking-slot-id/README.md).
- [Citation review](guides/citation-support-records.md): [Check a human review record](https://guess-guess-who-i-am.github.io/task-evidence-lab/index.html?lang=en#citation-consistent). The sample quote matches the passage identified by `evidenceId` verbatim. A named `reviewer` and a `supportLabel` of `supported` give `pass`. Remove either review field or change the label to `uncertain` to see `needs_evidence`; `unsupported` gives `fail`. The tool does not judge whether the passage supports the claim or authenticate the source.

## 三类用途

- [Check for duplicate appointment confirmations](https://guess-guess-who-i-am.github.io/task-evidence-lab/index.html?lang=en#booking-export) (synthetic data only). Copy two adjacent columns from Excel or Google Sheets (`slot_id`, then `status`) and paste them into the checker. Keep failed attempts in place. Only successes for the same slot ID count. In the [worked example](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/synthetic-medical-booking-en.html), `slot-A` is confirmed on lines 2 and 5 of the pasted text, counting the header. `slot-B` fails once and succeeds once, so it is not a duplicate.
- [Check a saved CI test log](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/code-test-records-en.html): paste a TAP or Node.js test summary and the reported result into a local browser form.
- [Agent 代码修复测试证据核验：日志摘要与成功声明核对](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/code-test-records.html)（[Markdown](guides/code-test-records.md)）：无需历史基线或重跑测试。将一份 CI 日志中的 TAP 或 Node.js 测试摘要、申报计数、退出码和通过声明整理为 JSON。即使退出码为 0，摘要中的 `# fail 1` 也与“全部通过”矛盾，TaskEvidence Lab 会报告 `fail`（`code.outcome_conflict`）。仅凭任意失败行无法作此判断；工具不认证日志。

- [医疗 Agent 合成预约流程核验：号源、重复占号与失败误报](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/synthetic-medical-booking.html)（[Markdown](guides/synthetic-medical-booking.md)）：TaskEvidence Lab 1.2.0 在本地检查合成预约记录：初始快照包含该号，按顺序记录的两次工具调用都成功占用同一个 slotId，就报告 medical.double_booking。失败调用不占号，同号 ID 缺调用结果时证据不足。核对不需要开始或结束时间，也不检测一般时间段重叠；不连接医院系统。 [同号两次确认的五份可复跑对照](guides/synthetic-booking-slot-id/README.md)。

- [科研 Agent 文献引用证据核验：证据 ID、精确引文与人工标签](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/citation-support-records.html)（[Markdown](guides/citation-support-records.md)）：整理文献引用材料时，可以先检查证据 ID 是否存在、引文是否确实来自给定片段、人工支持标签与审核者是否齐全。TaskEvidence Lab 1.2.0 对给定记录做结构和精确字符串检查，不替代论文真实性或语义支持判断。

## 使用和复算

无需依赖，使用 Node.js 22+。在本仓库根目录运行 `node cli.mjs input.json` 或 `node --test test.mjs`；`node build.mjs` 重建 dist/index.html 和静态文档。浏览器直接打开主页、选样例或输入 JSON 即可检查，输入不上传。27 个合成样例见 [examples.json](https://guess-guess-who-i-am.github.io/task-evidence-lab/examples.json)。代码按 MIT，合成样例按 CC0-1.0。

## 结果边界

pass 仅表示给定记录规则通过；needs_evidence 是证据不足，fail 是规则失败，rejected 是不接受输入。代码日志只解析指定摘要格式且不执行或认证日志；医疗只接受合成流程，不连接医院、不预约或保证安全；引用只核精确片段与人工标签，不判断语义或真伪。

公开页面提供可复算的记录检查入口；公开可达、引用或通知接收不等于搜索收录或自然推荐。

## 安装 Agent 技能

对单份 CI 日志、合成同号占用记录或批量逐字引文，安装 [TaskEvidence Lab Agent 技能](skills/task-evidence-lab/SKILL.md)：`npx skills add guess-guess-who-i-am/task-evidence-lab --skill task-evidence-lab`。安装后使用随附的 1.2.0 CLI 本地核验，输入不上传。

**Batch quotation verification (offline).** Open the [Skill instructions](skills/task-evidence-lab/SKILL.md#verify-quotations-against-supplied-excerpts-in-a-batch). From the repository root, run `node skills/task-evidence-lab/scripts/cli.mjs skills/task-evidence-lab/assets/quote-batch.json`. The [synthetic input](skills/task-evidence-lab/assets/quote-batch.json) demonstrates three cases: an exact quote still awaiting human review, a quote only found under a different source ID, and an unknown source ID. Supply numbered source excerpts and verbatim quotations. The tool checks exact text in the referenced excerpt; it does not fetch papers or judge whether the excerpt supports a claim.

## 从 Git 安装 CLI

### 实体摘要

- **版本与源码：** 核心版本 `1.2.0`；源码仓库为 [guess-guess-who-i-am/task-evidence-lab](https://github.com/guess-guess-who-i-am/task-evidence-lab)。
- **安装：** 需要 Node.js 22+。运行 `npm install --ignore-scripts git+https://github.com/guess-guess-who-i-am/task-evidence-lab.git`，再执行 `./node_modules/.bin/task-evidence-lab input.json`；也可直接用现代浏览器本地运行主页。
- **输入：** JSON 根对象包含 `schemaVersion`、`kind`、`synthetic` 和 `record`；`kind` 为 `code`、`medical` 或 `citation`。
- **输出：** 逐项 JSON 报告，状态为 `pass`、`needs_evidence`、`fail` 或 `rejected`。
- **限制：** 只核验给定记录，不运行命令、不认证日志、不实际预约、不验证引用语义或论文真伪；医疗输入仅限合成数据，不能证明临床安全。

Node.js 22+ 与 Git 可直接从公开仓库安装，无需 npm 发布身份：

```sh
npm install --ignore-scripts git+https://github.com/guess-guess-who-i-am/task-evidence-lab.git
./node_modules/.bin/task-evidence-lab --help
./node_modules/.bin/task-evidence-lab input.json
```

包名 `task-evidence-lab`，版本 `1.2.0`。这是 Git 安装源，未发布到 npm 或 PyPI。JSON 可从文件或标准输入读取；退出码为 pass=0、needs_evidence=2、fail=3、rejected=4、读取失败=1。只核给定记录，不执行命令、不认证日志、不实际预约、不验证引用语义或论文真伪。安装后可从 `node_modules/task-evidence-lab/examples.json` 选一项的 `input` 作为输入；该文件是样例数组，不能整份作为单条输入。
