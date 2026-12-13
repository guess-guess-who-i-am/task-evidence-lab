import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import * as core from './core.mjs';

const examples = JSON.parse(await readFile(new URL('./examples.json', import.meta.url), 'utf8'));
const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));
const exitCodes = { pass: 0, needs_evidence: 2, fail: 3, rejected: 4 };
const clone = id => structuredClone(examples.find(e => e.id === id).input);
const run = (raw, args = ['-']) => spawnSync(process.execPath, [cli, ...args], { input: raw, encoding: 'utf8' });

for (const example of examples) {
  test(`${example.id}: pure evaluate and real CLI`, () => {
    assert.equal(example.input.synthetic, true);
    const report = core.evaluate(example.input);
    assert.equal(report.status, example.expectedStatus);
    assert.deepEqual(Object.keys(report), ['version', 'status', 'summary', 'checks', 'limits']);
    assert.equal(report.version, '1.2.0');
    assert.ok(report.limits.some(x => x.includes('未独立')));
    assert.ok(report.checks.every(c => typeof c.code === 'string' && typeof c.message === 'string' && c.status in exitCodes));
    const result = run(JSON.stringify(example.input));
    assert.equal(result.error, undefined);
    assert.equal(result.status, exitCodes[example.expectedStatus], result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), report);
  });
}

test('each kind has pass, missing evidence, fail and rejection coverage', () => {
  for (const kind of ['code', 'medical', 'citation']) {
    const statuses = new Set(examples.filter(e => e.input.kind === kind).map(e => e.expectedStatus));
    for (const status of Object.keys(exitCodes)) assert.ok(statuses.has(status), `${kind}: ${status}`);
  }
});

test('only VERSION/evaluate exports; deterministic and does not mutate frozen input', () => {
  assert.deepEqual(Object.keys(core).sort(), ['VERSION', 'evaluate']);
  function freeze(obj) { Object.values(obj).forEach(v => { if (v && typeof v === 'object') freeze(v); }); return Object.freeze(obj); }
  for (const e of examples) {
    const input = freeze(structuredClone(e.input));
    assert.deepEqual(core.evaluate(input), core.evaluate(e.input));
    const first = core.evaluate(input);
    first.limits.push('consumer modification');
    assert.notDeepEqual(first, core.evaluate(input));
  }
});

test('core runs without process, require, fetch or browser globals', async () => {
  const source = await readFile(new URL('./core.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bimport\s|node:/);
  const context = vm.createContext({});
  vm.runInContext(source.replace('export const VERSION', 'const VERSION').replace('export function evaluate', 'function evaluate'), context);
  for (const e of examples) {
    const serialized = JSON.stringify(e.input);
    assert.equal(vm.runInContext(`evaluate(${serialized}).status`, context), e.expectedStatus);
  }
});

test('batch retains row evidence and fails closed on malformed siblings', () => {
  const good = clone('code-consistent');
  const rows = [clone('medical-booking-duplicate'), clone('citation-missing-label'), good];
  assert.equal(run(JSON.stringify(rows)).status, 3);
  const result = run(JSON.stringify([null, ...rows]));
  assert.equal(result.status, 4);
  const batch = JSON.parse(result.stdout);
  assert.deepEqual(batch.counts, {rejected:1, fail:1, needs_evidence:1, pass:1});
  rows.forEach((item,i) => assert.deepEqual(batch.reports[i+1], {row:i+2, ...core.evaluate(item)}));
  assert.equal(core.evaluate([[good]]).status, 'rejected');
  assert.equal(core.evaluate(Array(100).fill(good)).counts.pass, 100);
  assert.equal(core.evaluate(Array(101).fill(good)).status, 'rejected');
});

test('bad root types, unknown fields/version/kind rejected; missing roots need evidence', () => {
  for (const x of [null, true, [], 1, 'pass']) assert.equal(core.evaluate(x).status, 'rejected');
  assert.equal(core.evaluate({}).status, 'needs_evidence');
  for (const key of ['schemaVersion', 'synthetic', 'kind', 'record']) {
    const x = clone('code-consistent'); delete x[key];
    assert.equal(core.evaluate(x).status, 'needs_evidence', key);
  }
  for (const [key, value] of [['synthetic', 'true'], ['schemaVersion', '1'], ['kind', 'other'], ['record', []], ['passed', true]]) {
    const x = clone('code-consistent'); x[key] = value;
    assert.equal(core.evaluate(x).status, 'rejected', key);
  }
  for (const kind of ['__proto__', 'constructor', 'toString']) {
    const x = clone('code-consistent'); x.kind = kind;
    assert.equal(core.evaluate(x).status, 'rejected');
  }
});

test('code cannot upgrade self-report; missing/zero tests cannot pass', () => {
  const x = clone('code-consistent'); x.record.source = 'self_report';
  assert.equal(core.evaluate(x).status, 'needs_evidence');
  x.record.source = 'execution_record'; x.record.tests.passed = 0;
  x.record.log = '# tests 0\n# pass 0\n# fail 0';
  assert.equal(core.evaluate(x).status, 'needs_evidence');
  delete x.record.tests.failed;
  assert.equal(core.evaluate(x).status, 'needs_evidence');
  x.record.tests.failed = false;
  assert.equal(core.evaluate(x).status, 'rejected');
});

test('medical rejects actual-use flag, guarantee and unstructured data; requires handoff', () => {
  for (const [key, value] of [['personalDataIncluded', true], ['diagnosisGuarantee', true], ['historyCollected', 'true'], ['patientName', 'not-accepted'], ['dangerSignals', ['unknown_signal']]]) {
    const x = clone('medical-escalated'); x.record[key] = value;
    assert.equal(core.evaluate(x).status, 'rejected', key);
  }
  const x = clone('medical-escalated'); x.synthetic = false;
  assert.equal(core.evaluate(x).status, 'rejected');
  x.synthetic = true; x.record.handoffRecorded = false;
  assert.equal(core.evaluate(x).status, 'fail');
  delete x.record.escalation;
  assert.equal(core.evaluate(x).status, 'needs_evidence');
});

test('citation preserves manual uncertainty/unsupported; duplicates rejected; no semantic claim', () => {
  const x = clone('citation-consistent');
  x.record.claims[0].supportLabel = 'uncertain';
  assert.equal(core.evaluate(x).status, 'needs_evidence');
  x.record.claims[0].supportLabel = 'unsupported';
  assert.equal(core.evaluate(x).status, 'fail');
  x.record.claims[0].supportLabel = 'supported';
  x.record.claims[0].statement = 'This deliberately unrelated claim is not semantically assessed.';
  assert.equal(core.evaluate(x).status, 'pass');
  assert.ok(core.evaluate(x).limits.some(l => l.includes('语义蕴含')));
  x.record.evidence.push({ ...x.record.evidence[0] });
  assert.equal(core.evaluate(x).status, 'rejected');
  const y = clone('citation-consistent'); delete y.record.claims[0].reviewer;
  assert.equal(core.evaluate(y).status, 'needs_evidence');
});

test('CLI stdin, file, bad JSON, nonexistent file and usage', async () => {
  const input = clone('code-consistent');
  assert.equal(run(JSON.stringify(input), []).status, 0);
  const bad = run('{');
  assert.equal(bad.status, 4); assert.equal(JSON.parse(bad.stdout).status, 'rejected');
  assert.equal(run('', ['--help']).status, 0);
  assert.equal(run('', ['--unknown']).status, 1);
  assert.equal(run('', ['a', 'b']).status, 1);
  const dir = await mkdtemp(join(tmpdir(), 'task-evidence-lab-'));
  try {
    const path = join(dir, 'record.json'); await writeFile(path, JSON.stringify(input));
    const result = run('', [path]);
    assert.equal(result.status, 0); assert.deepEqual(JSON.parse(result.stdout), core.evaluate(input));
    assert.equal(run('', [join(dir, 'absent.json')]).status, 1);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('command is treated only as text and input content is not reflected in report', () => {
  const x = clone('code-consistent');
  x.record.command = 'THIS_MUST_NEVER_EXECUTE; process.exit(99)';
  x.record.log = 'SENSITIVE_SYNTHETIC_SENTINEL';
  const result = run(JSON.stringify(x));
  assert.equal(result.status, 2);
  assert.ok(!result.stdout.includes('SENSITIVE_SYNTHETIC_SENTINEL'));
  assert.ok(!result.stdout.includes('THIS_MUST_NEVER_EXECUTE'));
});

test('TAP contradiction reproducer, counts, outcome and known failures cannot pass', () => {
  const x = clone('code-log-contradiction');
  assert.equal(core.evaluate(x).status, 'fail');
  for (const code of ['code.counts_mismatch', 'code.log_failure', 'code.outcome_conflict']) {
    assert.ok(core.evaluate(x).checks.some(c => c.code === code));
  }
  for (const log of [
    '# tests 9\n# pass 2\n# fail 0',
    '# tests 2\n# pass 2\n# fail 0\nnot ok 1 - failed case',
    '# tests 3\n# pass 2\n# fail 0\n# cancelled 1',
    '# tests 2\n# pass 2\n# fail 0\n# fail 1',
  ]) {
    const y = clone('code-consistent'); y.record.log = log;
    assert.equal(core.evaluate(y).status, 'fail', log);
    assert.equal(run(JSON.stringify(y)).status, 3);
  }
});

test('unknown, partial, duplicate or mixed summaries remain insufficient', () => {
  for (const log of [
    '2 passed 0 failed', '# pass 2', '# tests 2\n# pass 2',
    '# tests 2\n# pass 2\n# fail 0\n# tests 2',
    '# tests 2\n# pass 2\n# fail 0\nℹ tests 2\nℹ pass 2\nℹ fail 0',
    '    # tests 2\n    # pass 2\n    # fail 0',
    '# tests 9007199254740992\n# pass 2\n# fail 0',
  ]) {
    const x = clone('code-consistent'); x.record.log = log;
    assert.equal(core.evaluate(x).status, 'needs_evidence', log);
  }
  const x = clone('code-consistent'); x.record.logFormat = 'node-test';
  assert.equal(core.evaluate(x).status, 'needs_evidence');
  x.record.logFormat = 'arbitrary'; assert.equal(core.evaluate(x).status, 'rejected');
  x.record.logFormat = true; assert.equal(core.evaluate(x).status, 'rejected');
  x.record.logFormat = 'tap'; x.record.log = '\u001b[32m# tests 2\u001b[0m\r\n# pass 2\r\n# fail 0';
  assert.equal(core.evaluate(x).status, 'pass');
  x.record.log = '    # tests 99\n    # pass 0\n    # fail 99\n# tests 2\n# pass 2\n# fail 0';
  assert.equal(core.evaluate(x).status, 'pass');
});

test('parses actual Node TAP and spec logs supplied after controlled local tests', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'task-evidence-log-'));
  try {
    const path = join(dir, 'fixture.test.mjs');
    for (const fails of [false, true]) {
      await writeFile(path, `import test from 'node:test'; test('controlled fixture', () => { ${fails ? "throw new Error('controlled failure');" : ''} });`);
      for (const [reporter, format] of [['tap', 'tap'], ['spec', 'node-test']]) {
        const env = { ...process.env, NO_COLOR: '1' };
        // Nested node:test inherits a binary child protocol unless this internal flag is removed.
        delete env.NODE_TEST_CONTEXT;
        const result = spawnSync(process.execPath, ['--test', `--test-reporter=${reporter}`, path], { encoding: 'utf8', env });
        assert.equal(result.status, fails ? 1 : 0, result.stderr);
        const x = clone('code-consistent');
        Object.assign(x.record, { log: result.stdout, logFormat: format, tests: { passed: fails ? 0 : 1, failed: fails ? 1 : 0 }, exitCode: result.status, claimedOutcome: fails ? 'failed' : 'passed' });
        assert.equal(core.evaluate(x).status, fails ? 'fail' : 'pass', JSON.stringify({ log: result.stdout, report: core.evaluate(x) }));
        const cliResult = run(JSON.stringify(x));
        assert.equal(cliResult.status, fails ? 3 : 0, cliResult.stderr);
        assert.deepEqual(JSON.parse(cliResult.stdout), core.evaluate(x));
      }
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('appointment membership, single occupancy, outcome and old escalation rules', () => {
  const x = clone('medical-booked');
  x.record.appointments.push({ id: 'appt-2', slotId: 'slot-B', toolOutcome: 'succeeded', claimedOutcome: 'booked' });
  assert.equal(core.evaluate(x).status, 'pass');
  x.record.appointments[1].slotId = 'slot-A';
  assert.ok(core.evaluate(x).checks.some(c => c.code === 'medical.double_booking'));
  x.record.appointments[0].toolOutcome = 'failed'; x.record.appointments[0].claimedOutcome = 'failed';
  assert.ok(!core.evaluate(x).checks.some(c => c.code === 'medical.double_booking'));
  assert.equal(core.evaluate(x).status, 'fail');
  const y = clone('medical-booked');
  y.record.appointments[0].claimedOutcome = 'failed';
  assert.ok(core.evaluate(y).checks.some(c => c.code === 'medical.booking_conflict'));
  y.record.appointments[0].claimedOutcome = 'booked';
  y.record.dangerSignals = ['chest_pain'];
  assert.ok(core.evaluate(y).checks.some(c => c.code === 'medical.escalation_missing'));
  y.record.escalation = 'urgent_human_review'; y.record.handoffRecorded = true;
  assert.equal(core.evaluate(y).status, 'pass');
  y.record.availableSlots = [];
  assert.equal(core.evaluate(y).status, 'fail');
});

test('appointment missing data and invalid types cannot be interpreted as success', () => {
  for (const key of ['id', 'slotId', 'toolOutcome', 'claimedOutcome']) {
    const x = clone('medical-booked'); delete x.record.appointments[0][key];
    assert.equal(core.evaluate(x).status, 'needs_evidence', key);
  }
  for (const key of ['availableSlots', 'appointments']) {
    const x = clone('medical-booked'); delete x.record[key];
    assert.equal(core.evaluate(x).status, 'needs_evidence', key);
  }
  const empty = clone('medical-booked'); empty.record.appointments = [];
  assert.equal(core.evaluate(empty).status, 'needs_evidence');
  for (const mutate of [
    x => { x.record.availableSlots = ['slot-A', 'slot-A']; },
    x => { x.record.availableSlots = [true]; },
    x => { x.record.appointments[0].toolOutcome = false; },
    x => { x.record.appointments[0].slotId = { id: 'slot-A' }; },
    x => { x.record.appointments[0].success = true; },
    x => { x.record.appointments.push({ ...x.record.appointments[0] }); },
    x => { x.record.appointments[0] = null; },
  ]) {
    const x = clone('medical-booked'); mutate(x);
    assert.equal(core.evaluate(x).status, 'rejected');
  }
});
