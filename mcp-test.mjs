import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluate } from './core.mjs';

const rpc = (id, method, params) => ({ jsonrpc: '2.0', id, method, params });
const call = (id, name, args) => rpc(id, 'tools/call', { name, arguments: args });
const init = rpc(0, 'initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
const ready = rpc(undefined, 'notifications/initialized');
function exchange(...messages) {
  const input = messages.map(m => typeof m === 'string' ? m : JSON.stringify(m)).join('\r\n') + '\r\n';
  const child = spawnSync(process.execPath, [fileURLToPath(new URL('./mcp.mjs', import.meta.url))],
    { input, encoding: 'utf8', timeout: 10000 });
  assert.equal(child.status, 0, child.error?.message || child.stderr);
  const replies = child.stdout.trimEnd().split('\n').map(line => JSON.parse(line));
  for (const reply of replies) {
    assert.equal(reply.jsonrpc, '2.0');
    if (reply.result?.structuredContent)
      assert.deepEqual(JSON.parse(reply.result.content[0].text), reply.result.structuredContent);
  }
  return replies;
}
const run = (...calls) => exchange(init, ready, ...calls).slice(1).map(r => r.result);
const names = ['check_evidence', 'check_test_report', 'verify_quotes'];

test('handshake, no notification replies, malformed messages and recovery', () => {
  const replies = exchange('{', [], rpc(1, 'tools/list'), init, ready, rpc(2, 'tools/list'),
    rpc(3, 'bogus'), call(4, 'toString', {}), rpc('last', 'ping'));
  assert.deepEqual(replies.map(r => r.id), [null, null, 1, 0, 2, 3, 4, 'last']);
  assert.deepEqual(replies.filter(r => r.error).map(r => r.error.code), [-32700, -32600, -32600, -32601, -32602]);
  assert.equal(replies[3].result.protocolVersion, '2025-11-25');
  assert.deepEqual(replies[4].result.tools.map(t => t.name).sort(), names);
  assert.deepEqual(replies.at(-1).result, {});
});

test('stateless discovery, version rejection and inline tool call', () => {
  const meta = version => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': version } });
  const v = meta('2026-07-28');
  const [bad, info, list, result] = exchange(rpc(0, 'tools/list', meta('1900-01-01')),
    rpc(1, 'server/discover', v), rpc(2, 'tools/list', v), rpc(3, 'tools/call', { ...v, name: 'check_test_report',
      arguments: { record: { task: 'demo', source: 'self_report', claimedOutcome: 'passed' } } }));
  assert.equal(bad.error.code, -32022);
  assert.ok(info.result.supportedVersions.includes('2026-07-28'));
  assert.deepEqual(list.result.tools.map(t => t.name).sort(), names);
  assert.equal(result.result.resultType, 'complete');
  assert.equal(result.result.structuredContent.status, 'needs_evidence');
});

test('exact quotes are source-specific; preserve order and whitespace without echoing sources', () => {
  const sources = [{ id: 'A', text: 'private 甲\n乙' }, { id: 'B', text: '甲 乙' }];
  const quotes = [['A', '甲\n乙'], ['A', '甲 乙'], ['missing', '甲'], ['B', '甲 乙']].map(([sourceId, quote]) => ({ sourceId, quote }));
  const [out] = run(call(1, 'verify_quotes', { sources, quotes }));
  assert.equal(out.isError, false);
  assert.deepEqual(out.structuredContent.reports.map(r => [r.row, r.matched, r.code]), [
    [1, true, 'citation.exact_match'], [2, false, 'citation.quote_mismatch'],
    [3, false, 'citation.unknown_evidence'], [4, true, 'citation.exact_match']]);
  assert.doesNotMatch(JSON.stringify(out), /private/);
});

test('invalid quote batches cannot pass or poison the next valid batch', () => {
  const sources = [{ id: 'S', text: 'ok' }];
  const quotes = Array(100).fill({ sourceId: 'S', quote: 'ok' });
  const invalid = [{ sources: [...sources, ...sources], quotes }, { sources, quotes: [] },
    { sources, quotes: [...quotes, quotes[0]] }, { sources, quotes: [{ sourceId: 'S', quote: '  ' }] }];
  const results = run(...[...invalid, { sources, quotes }].map((args, i) => call(i + 1, 'verify_quotes', args)));
  assert.deepEqual(results.map(r => r.isError), [true, true, true, true, false]);
  assert.equal(results.at(-1).structuredContent.counts.pass, 100);
});

const record = { source: 'execution_record', task: 'demo', command: 'never-run-this', environment: 'fixture',
  exitCode: 0, log: '# tests 1\n# pass 1\n# fail 0', tests: { passed: 1, failed: 0 }, claimedOutcome: 'passed' };

test('test summary vs claimed success, conflicting TAP and incomplete logs', () => {
  const results = run(...[record.log, 'not ok 1\n' + record.log, 'truncated'].map((log, i) =>
    call(i + 1, 'check_test_report', { record: { ...record, log } })));
  assert.deepEqual(results.map(r => r.structuredContent.status), ['pass', 'fail', 'needs_evidence']);
  assert.ok(results[1].structuredContent.checks.some(c => c.code === 'code.outcome_conflict'));
  assert.doesNotMatch(JSON.stringify(results), /never-run-this/);
});

test('the advertised archive-only call distinguishes disagreement, alignment and missing summary', () => {
  const tests = { passed: 2, failed: 0 };
  const logs = ['# tests 1\n# pass 1\n# fail 0', '# tests 2\n# pass 2\n# fail 0', 'TAP version 13\nok 1\n1..1'];
  const [list, ...results] = run(rpc(1, 'tools/list'), ...logs.map((log, i) =>
    call(i + 2, 'check_test_report', { record: { log, tests } })));
  const { required, anyOf } = list.tools.find(t => t.name === 'check_test_report').inputSchema.properties.record;
  assert.deepEqual(required, []);
  assert.deepEqual(anyOf.map(branch => branch.required), [['source', 'task', 'claimedOutcome'], ['log', 'tests']]);
  const reports = results.map(({ structuredContent }) => structuredContent);
  assert.deepEqual(reports.map(r => r.status), ['fail', 'needs_evidence', 'needs_evidence']);
  assert.ok(reports[0].checks.some(c => c.code === 'code.counts_mismatch'));
  assert.ok(reports[1].checks.some(c => c.code === 'code.log_parsed'));
  assert.ok(reports[1].checks.some(c => c.code === 'record.source.missing'));
  assert.ok(reports[2].checks.some(c => c.code === 'code.log_unrecognized'));
  assert.ok(reports.slice(1).every(r => !r.checks.some(c => c.code === 'code.counts_mismatch')));
  assert.ok(reports.every(r => !r.checks.some(c => c.code === 'code.outcome_conflict')));
});

test('v1 batches preserve core judgments across all three kinds; no real medical data', () => {
  const base = { schemaVersion: 1, synthetic: true };
  const input = [{ ...base, kind: 'code', record }, { ...base, kind: 'medical', synthetic: false, record: {} },
    { ...base, kind: 'citation', record: { evidence: [{ id: 'A', text: 'exact' }], claims: [
      { id: 'C', statement: 'exact', quote: 'exact', evidenceId: 'A', reviewer: 'R', supportLabel: 'uncertain' }] } }];
  const [one, batch] = run(call(1, 'check_evidence', { input: input[0] }), call(2, 'check_evidence', { input }));
  assert.deepEqual(one.structuredContent, evaluate(input[0]));
  assert.deepEqual(batch.structuredContent, evaluate(input));
  assert.deepEqual(batch.structuredContent.reports.map(r => r.status), ['pass', 'rejected', 'needs_evidence']);
});
