# Verify quotations against their cited sources in two CSV files with Python

TaskEvidence Lab checks whether each quote appears verbatim in **the source ID it cites**. It runs locally, using the same Go command as the file checker. No pandas or Python packages required. It cannot retrieve sources, validate their authenticity or tell whether the quote supports a claim.

From the repository root with Python 3.9+ and Go 1.22+, install the command once into your Go bin directory (put it on `PATH`), then run the example:

```sh
go install ./cmd/task-evidence-files
python3 task_evidence_csv.py examples/sources.csv examples/quotes.csv
```

[Sources](../examples/sources.csv) require `id,text` with unique IDs. [Quotations](../examples/quotes.csv) require `source_id,quote`. Use UTF-8 without a BOM and keep the header order. The checker preserves case and spaces, ignores blank lines and reads CRLF as LF, including inside quoted fields. `Line` is the starting physical line in the quotations file, counting the header as 1.

| Line | ID | Quote | Check.Code | Why |
|---|---|---|---|---|
| 2 | a | Five | citation.exact_match | “Five tasks.” contains the quote. Review context. |
| 3 | b | Five | citation.quote_mismatch | “Two tasks.” does not contain the quote, even though a does. |
| 4 | x | Five | citation.unknown_evidence | No excerpt has ID x. |

To use the [Python module](../task_evidence_csv.py) in a script or notebook from the repository root:

```python
from task_evidence_csv import check_csv

for row in check_csv("examples/sources.csv", "examples/quotes.csv"):
    check = row["Check"]
    print(row["Line"], row["SourceID"], check["Status"], check["Message"])
```

The example deliberately exits **3** (failure) with JSON. Exact matches alone exit **2** (`needs_evidence`). A rejected row such as a blank quote exits **4** with JSON. Invalid CSV, duplicate source IDs or no quotation rows exit **4** with no report (`ValueError` in Python). Missing files or command exit **1** (`OSError`).

中文：按引文表的来源 ID 逐字核引，输出起始行号和原因。示例中第 2 行命中仍需人工复核，第 3 行错引其他来源，第 4 行来源不存在。全程离线核对，不判断论断是否成立。
