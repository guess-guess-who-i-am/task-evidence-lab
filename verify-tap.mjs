// Run with Node 22+, playwright-core and Chromium. CHROMIUM_PATH overrides its bundled browser.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const {chromium} = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
const dir = await mkdtemp(join(tmpdir(),'tap-check-'));
try {
  const suite = join(dir,'sample.mjs');
  await writeFile(suite,`import test from 'node:test';test('one',()=>{});test('two',()=>{});test.skip('three',()=>{});`);
  const tap = execFileSync(process.execPath,['--test','--test-reporter=tap',suite],{encoding:'utf8'});
  assert.match(tap,/# pass 2\s+# fail 0\s+# cancelled 0\s+# skipped 1/);
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const outcome = page.locator('#tap-result');
  async function check(name,log,passed,expected,fields={}) {
    const path = join(dir,name+'.tap');
    await writeFile(path,log);
    await page.setInputFiles('#tap-file',path);
    assert.equal(await outcome.textContent(),'');
    for(const key of ['pass','tests','fail','exit']) await page.fill('#tap-'+key,String(key==='pass'?passed:fields[key]??''));
    await page.click('#tap-run');
    await page.waitForFunction(()=>document.getElementById('tap-result').textContent.length>0);
    const text = await outcome.innerText();
    assert.match(text,expected);
    console.log(name,text.split('\n')[0]);
  }
  await page.goto(new URL('index.html?lang=en#single-ci-log',import.meta.url).href);
  await check('skip',tap,3,/Reported vs TAP: pass 3 ≠ 2 .*fail: code.counts_mismatch/);
  await check('same',tap,2,/needs_evidence: code.boundary/,{tests:3,fail:0,exit:0});
  await check('wrong-total',tap,2,/tests 2 ≠ 3/,{tests:2});
  await check('failed','# tests 2\n# pass 1\n# fail 1',1,/fail: code.outcome_conflict/,{exit:0});
  await check('partial','# pass 2',1,/fail: code.counts_mismatch/);
  await check('nested','    # pass 2',1,/needs_evidence: code.log_unrecognized/);
  await check('duplicate',tap+'\n# pass 2',2,/needs_evidence: code.log_unrecognized/);
  await check('conflict',tap+'\n# pass 1',2,/fail: code.log_conflict/);
  await check('unsafe',tap,'9007199254740992',/safe integer/);
  await check('encoding',Buffer.from([255]),1,/UTF-8/);
  await check('oversize',Buffer.alloc(4194305),1,/exceeds 4 MiB/);
  await page.goto(new URL('index.html#single-ci-log',import.meta.url).href);
  await check('中文',tap,3,/报告与 TAP 不符：pass 3 ≠ 2/,{exit:0});
} finally {
  await Promise.all([browser.close(),rm(dir,{recursive:true,force:true})]);
}
