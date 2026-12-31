import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./cli.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('compare a pass claim with one archived TAP file', t => {
  const dir = mkdtempSync(join(tmpdir(), 'tap-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'saved run.tap');
  const suite = join(dir, 'sample.mjs');
  writeFileSync(suite, `import test from 'node:test';test('one',()=>{});test('two',()=>{});test.skip('three',()=>{});`);
  const tap = execFileSync(process.execPath, ['--test', '--test-reporter=tap', suite], {
    encoding: 'utf8', env: {} // Do not inherit the outer Node test runner context.
  });
  assert.match(tap, /# pass 2\s+# fail 0\s+# cancelled 0\s+# skipped 1/);
  function check(log, pass, exit, code) {
    writeFileSync(file, log);
    const result = run('--tap', file, '--pass', String(pass));
    assert.equal(result.status, exit, result.stderr + result.stdout);
    const report = JSON.parse(result.stdout);
    assert.equal(report.checks[0].code, code);
    return report;
  }
  const conflict = check(tap, 3, 3, 'code.counts_mismatch');
  assert.deepEqual(conflict.claimed, { pass: 3 });
  assert.equal(conflict.counts.pass, 2);
  assert.equal(conflict.counts.skipped, 1);
  assert.equal(check(tap, 2, 2, 'code.boundary').status, 'needs_evidence');
  assert.deepEqual(check('# pass 2', 1, 3, 'code.counts_mismatch').counts, { pass: 2 });
  check('    # pass 2', 1, 2, 'code.log_unrecognized');
  check('# tests 2\n# pass 1\n# fail 1', 1, 3, 'code.outcome_conflict');
  check(tap + '\n# pass 1', 2, 3, 'code.log_conflict');
  check(tap + '\n# pass 2', 2, 2, 'code.log_unrecognized');
  check(tap, '9007199254740992', 4, 'code.counts_invalid');
  check(tap, '-1', 4, 'code.counts_invalid');
  check(Buffer.from([255]), 1, 4, 'input.encoding');
  check(Buffer.alloc(4194305), 1, 4, 'input.size');
  assert.equal(run('--tap', file).status, 1);
  assert.equal(run('--tap', file + '.absent', '--pass', '1').status, 1);
});
