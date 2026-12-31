"""Run from the repo root with task-evidence-files on PATH: python3 -m unittest."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from task_evidence_csv import check_csv


class QuoteTest(unittest.TestCase):
    def compare(self, sources, quotes, exit_code):
        go = subprocess.run(["task-evidence-files", "csv", sources, quotes], capture_output=True)
        py = subprocess.run([sys.executable, "task_evidence_csv.py", sources, quotes], capture_output=True)
        self.assertEqual((py.returncode, py.stdout, py.stderr), (go.returncode, go.stdout, go.stderr))
        self.assertEqual(py.returncode, exit_code)
        if py.stdout:
            rows = check_csv(sources, quotes)
            self.assertEqual(rows, json.loads(go.stdout))
            return [(r["Line"], r["SourceID"], r["Check"]["Status"], r["Check"]["Code"]) for r in rows]
        self.assertTrue(py.stderr)
        with self.assertRaises(ValueError if exit_code == 4 else OSError):
            check_csv(sources, quotes)

    def test_examples(self):
        self.assertEqual(self.compare("examples/sources.csv", "examples/quotes.csv", 3), [
            (2, "a", "needs_evidence", "citation.exact_match"),
            (3, "b", "fail", "citation.quote_mismatch"),
            (4, "x", "fail", "citation.unknown_evidence"),
        ])

    def test_lines_and_rejection(self):
        with tempfile.TemporaryDirectory() as folder:
            s, q = Path(folder, "来源 1.csv"), Path(folder, "引文 2.csv")
            s.write_text('id,text\na,"甲,乙\n丙"\n', encoding="utf-8")
            data = 'source_id,quote\r\na,"甲,乙\r\n丙"\r\n\r\na,丙\r\n'
            q.write_bytes(data.encode())
            rows = self.compare(s, q, 2)
            self.assertEqual([r[0] for r in rows], [2, 5])
            q.write_bytes((data + "a,\n").encode())
            self.assertEqual(self.compare(s, q, 4), rows + [
                (6, "a", "rejected", "record.claims[0].quote.invalid")])
            q.write_bytes((data + 'a,"open').encode())
            self.assertIsNone(self.compare(s, q, 4))
            q.write_bytes(data.encode())
            s.write_bytes(b"id,text\na,first\na,second\n")
            self.assertIsNone(self.compare(s, q, 4))
            s.unlink()
            self.assertIsNone(self.compare(s, q, 1))
