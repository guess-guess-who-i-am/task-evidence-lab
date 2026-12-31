# Verify quotations against their cited sources in two CSV files with Python

TaskEvidence Lab checks whether each quote appears verbatim in **the source ID it cites**. It runs locally, using the same Go command as the file checker. No third-party Python runtime dependencies. It cannot retrieve sources, validate their authenticity or tell whether the quote supports a claim.

Install from GitHub in a fresh environment (Python 3.9+, Git and Go 1.22+; macOS/Linux). The Python module calls `task-evidence-files` on `PATH`. Install both into the same environment:

```sh
python3 -m venv .venv
. .venv/bin/activate
GOBIN="$VIRTUAL_ENV/bin" go install github.com/guess-guess-who-i-am/task-evidence-lab/cmd/task-evidence-files@v1.6.0
python -m pip install git+https://github.com/guess-guess-who-i-am/task-evidence-lab.git
```

Run from any directory in the activated environment. To reproduce the example, save the following files as `sources.csv` and `quotes.csv`:

```csv
id,text
a,Five tasks.
b,Two tasks.
```

```csv
source_id,quote
a,Five
b,Five
x,Five
```

```sh
python -m task_evidence_csv sources.csv quotes.csv
```

[Sources](../examples/sources.csv) require `id,text` with unique IDs. [Quotations](../examples/quotes.csv) require `source_id,quote`. Use UTF-8 without a BOM and keep the header order. The checker preserves case and spaces, ignores blank lines and reads CRLF as LF, including inside quoted fields. `Line` is the starting physical line in the quotations file, counting the header as 1.

| Line | ID | Quote | Check.Code | Why |
|---|---|---|---|---|
| 2 | a | Five | citation.exact_match | “Five tasks.” contains the quote. Review context. |
| 3 | b | Five | citation.quote_mismatch | “Two tasks.” does not contain the quote, even though a does. |
| 4 | x | Five | citation.unknown_evidence | No excerpt has ID x. |

To use the [Python module](../task_evidence_csv.py) in a script or notebook in the same environment:

```python
from task_evidence_csv import check_csv

for row in check_csv("sources.csv", "quotes.csv"):
    check = row["Check"]
    print(row["Line"], row["SourceID"], check["Status"], check["Message"])
```

The example deliberately exits **3** (failure) with JSON. Exact matches alone exit **2** (`needs_evidence`). A rejected row such as a blank quote exits **4** with JSON. Invalid CSV, duplicate source IDs or no quotation rows exit **4** with no report (`ValueError` in Python). Missing files or command exit **1** (`OSError`).

中文：按引文表的来源 ID 逐字核引，输出起始行号和原因。示例中第 2 行命中仍需人工复核，第 3 行错引其他来源，第 4 行来源不存在。全程离线核对，不判断论断是否成立。
