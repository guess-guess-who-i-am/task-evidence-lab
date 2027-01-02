import {evaluate} from './core.mjs';
import {parse} from './vendor/csv-parse-6.1.0.mjs';

function readTable(csv, first, second) {
  const [header, ...rows] = parse(csv.replaceAll('\r\n', '\n'), {
    info: true, raw: true, skip_empty_lines: true, record_delimiter: '\n', to: 102,
  });
  if (header?.record.length !== 2 || header.record[0] !== first || header.record[1] !== second ||
      !rows.length || rows.length > 100) throw Error();
  return rows;
}

export function compareQuoteFiles(sources, quotes, {requireNonemptySources = false} = {}) {
  const texts = new Map();
  for (const {record: [id, text]} of readTable(sources, 'id', 'text')) {
    if (texts.has(id) || (requireNonemptySources && (!id.trim() || !text.trim()))) throw Error();
    texts.set(id, text);
  }
  const reports = readTable(quotes, 'source_id', 'quote').map(({record: [id, quote], info, raw}) => {
    const row = info.lines - (raw.replace(/^\n+|\n$/g, '').match(/\n/g)?.length ?? 0);
    const evidence = texts.has(id) ? [{id, text: texts.get(id)}] : [];
    // Use the same exact wording and named-source checks as JSON. No human review is inferred.
    const checked = evaluate({schemaVersion: 1, kind: 'citation', synthetic: false,
      record: {evidence, claims: [{id: 'quote', evidenceId: id, quote}]} });
    const code = !id.trim() ? 'record.claims[0].evidenceId.invalid' :
      !quote.trim() ? 'record.claims[0].quote.invalid' :
      !texts.has(id) ? 'citation.unknown_evidence' :
      checked.checks.find(c => c.status === 'rejected' || c.status === 'fail')?.code ?? 'citation.exact_match';
    const status = code.endsWith('.invalid') ? 'rejected' :
      code === 'citation.exact_match' ? 'needs_evidence' : 'fail';
    return {row, status, checks: [{code, status}]};
  });
  const status = ['rejected', 'fail', 'needs_evidence'].find(s => reports.some(r => r.status === s));
  return {status, reports};
}
