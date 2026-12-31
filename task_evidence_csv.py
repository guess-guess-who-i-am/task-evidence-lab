"""TaskEvidence Lab: verify verbatim quotations by source ID in two local CSVs.

Uses only the Python standard library. A match still needs context review.
"""

import json
import re
import sys
from pathlib import Path

# Same blank check as quote.go and JavaScript trim(); never trim for matching.
_BLANK = ("\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006"
          "\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff")
_EXIT = {"needs_evidence": 2, "fail": 3, "rejected": 4}


def _check(texts, source_id, quote):
    if not source_id.strip(_BLANK):
        return "record.claims[0].evidenceId.invalid", "rejected", "Source ID must not be blank."
    if not quote.strip(_BLANK):
        return "record.claims[0].quote.invalid", "rejected", "Quotation must not be blank."
    if source_id not in texts:
        return "citation.unknown_evidence", "fail", "Unknown source ID."
    text = texts[source_id]
    if not text.strip(_BLANK):
        return "record.evidence[0].text.invalid", "rejected", "Cited excerpt must not be blank."
    if quote not in text:
        return "citation.quote_mismatch", "fail", "Quotation is not an exact substring of the cited excerpt."
    return "citation.exact_match", "needs_evidence", "Exact wording found; review support in context."


# csv.reader(strict=True) accepts bare quotes and splits on lone CR, unlike
# encoding/csv. Read one field at a time, preserving embedded LF and spaces.
_FIELD = re.compile(r'"([^"]*(?:""[^"]*)*)|([^,"\n]*)')


def _table(raw, name, header):
    data = raw.decode('utf-8').replace('\r\n', '\n').removesuffix('\r')
    pos, line, first = 0, 1, True
    while pos < len(data):
        if data[pos] == '\n':
            pos += 1
            line += 1
            continue
        prefix = name + (": header: " if first else ": ")
        start, row = line, []
        while True:
            field = _FIELD.match(data, pos)
            quoted, plain = field.groups()
            pos = field.end()
            if quoted is not None:
                if not data.startswith('"', pos) or data[pos + 1:pos + 2] not in ('', ',', '\n'):
                    raise _quote_error(prefix, start, data, pos, 'extraneous or missing " in quoted-field')
                row.append(quoted.replace('""', '"'))
                line += quoted.count('\n')
                pos += 1
            else:
                if data.startswith('"', pos):
                    raise _quote_error(prefix, start, data, pos, 'bare " in non-quoted-field')
                row.append(plain)
            if not data.startswith(',', pos):
                break
            pos += 1
        if len(row) != 2:
            raise ValueError(f"{prefix}record on line {start}: wrong number of fields")
        if first:
            if row != header.split(','):
                raise ValueError(f"{name}: line {start}: expected header {header}")
            first = False
        else:
            yield start, row[0], row[1]
    if first:
        raise ValueError(f"{name}: missing header {header}")


def _quote_error(prefix, start, data, pos, reason):
    # Go reports a one-based byte column; EOF belongs to the last physical line.
    offset = data.rfind('\n', 0, min(pos, len(data) - 1)) + 1
    line = 1 + data.count('\n', 0, offset)
    column = 1 + len(data[offset:pos].encode())
    if line != start:
        prefix += f"record on line {start}; "
    return ValueError(f"{prefix}parse error on line {line}, column {column}: {reason}")


def check_csv(sources, quotes):
    """Return ordered Line, SourceID and Check records from two file paths.

    Raise ValueError for invalid tables, OSError for unreadable files.
    Rejected individual rows remain in the report.
    """
    try:
        source_data, quote_data = Path(sources).read_bytes(), Path(quotes).read_bytes()
    except OSError as exc:
        raise OSError(f"open {exc.filename}: {exc.strerror.lower()}") from exc
    texts = {}
    for line, source_id, text in _table(source_data, 'sources', 'id,text'):
        if source_id in texts:
            label = json.dumps(source_id, ensure_ascii=False)
            raise ValueError(f"sources: line {line}: duplicate source ID {label}")
        texts[source_id] = text
    rows = []
    for line, source_id, quote in _table(quote_data, 'quotes', 'source_id,quote'):
        code, status, message = _check(texts, source_id, quote)
        rows.append({"Line": line, "SourceID": source_id,
                     "Check": {"Code": code, "Status": status, "Message": message}})
    if not rows:
        raise ValueError("quotes: no quotation rows")
    return rows


if __name__ == "__main__":
    usage = "Usage: python -m task_evidence_csv sources.csv quotes.csv"
    if sys.argv[1:] in (["-h"], ["--help"]):
        print(__doc__, usage, sep='\n')
        sys.exit(0)
    if len(sys.argv) != 3:
        sys.exit(usage)
    try:
        rows = check_csv(*sys.argv[1:])
    except ValueError as exc:
        print(exc, file=sys.stderr)
        sys.exit(4)
    except OSError as exc:
        sys.exit(str(exc))
    # Match the JSON encoder used by the file command for IDs embedded in HTML.
    report = json.dumps(rows, ensure_ascii=False, indent=2)
    for char in "<>&\u2028\u2029":
        report = report.replace(char, f"\\u{ord(char):04x}")
    sys.stdout.buffer.write((report + "\n").encode())
    sys.exit(max(_EXIT[row['Check']['Status']] for row in rows))
