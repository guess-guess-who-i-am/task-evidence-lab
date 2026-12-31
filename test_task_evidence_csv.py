"""Run from the repo root with python3 -m unittest. Go parity is optional."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

from task_evidence_csv import check_csv


class QuoteTest(unittest.TestCase):
    def compare(self, sources, quotes, exit_code):
        py = subprocess.run([sys.executable, "task_evidence_csv.py", sources, quotes], capture_output=True)
        if shutil.which("task-evidence-files"):
            go = subprocess.run(["task-evidence-files", "csv", sources, quotes], capture_output=True)
            self.assertEqual((py.returncode, py.stdout, py.stderr), (go.returncode, go.stdout, go.stderr))
        self.assertEqual(py.returncode, exit_code)
        if py.stdout:
            rows = check_csv(sources, quotes)
            self.assertEqual(rows, json.loads(py.stdout))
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

    def test_blank_fields_and_literal_comparison(self):
        with tempfile.TemporaryDirectory() as folder:
            s, q = Path(folder, 's'), Path(folder, 'q')
            s.write_bytes('id,text\na,Café\nb, \n'.encode())
            q.write_bytes('source_id,quote\n,\nx,\ufeff\nb,x\na,café\na,Cafe\u0301\na, Caf\na,Caf\n'.encode())
            self.assertEqual([row[-1] for row in self.compare(s, q, 4)], [
                'record.claims[0].evidenceId.invalid', 'record.claims[0].quote.invalid',
                'record.evidence[0].text.invalid', 'citation.quote_mismatch',
                'citation.quote_mismatch', 'citation.quote_mismatch', 'citation.exact_match'])

    def test_invalid_tables_discard_previous_rows(self):
        with tempfile.TemporaryDirectory() as folder:
            s, q = Path(folder, 's'), Path(folder, 'q')
            s.write_bytes(b'id,text\na,ok\n')
            for data, message in [('', 'missing header'), ('quote,source_id', 'expected header'),
                                  ('source_id,quote\n\n', 'no quotation rows'),
                                  ('source_id,quote\na,ok\na', 'line 3: wrong number'),
                                  ('source_id,quote\na,ok\na,b"c', 'line 3, column 4: bare'),
                                  ('source_id,quote\na,"ok\nx', 'line 3, column 2: extraneous')]:
                with self.subTest(data=data):
                    q.write_bytes(data.encode())
                    self.assertIsNone(self.compare(s, q, 4))
                    with self.assertRaisesRegex(ValueError, message):
                        check_csv(s, q)
            s.write_bytes(b'\nid,text\na,"x\ny"\n\na,z\n')
            with self.assertRaisesRegex(ValueError, 'sources: line 6: duplicate source ID "a"'):
                check_csv(s, q)
