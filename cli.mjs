#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { stdin, stdout, stderr } from 'node:process';
import { evaluate, VERSION } from './core.mjs';
import { compareTap } from './tap.mjs';

const tapUsage = 'task-evidence-lab --tap FILE --pass N';
async function tapReport(file, value) {
  const rejected = (code, summary) => ({ version: VERSION, status: 'rejected', summary,
    checks: [{ code, status: 'rejected', message: summary }] });
  if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    return rejected('code.counts_invalid', 'Reported passes must be a nonnegative safe integer.');
  }
  let bytes;
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error();
    if (info.size > 4 * 1024 * 1024) return rejected('input.size', 'File exceeds 4 MiB.');
    bytes = await readFile(file);
  } catch {
    stderr.write('Cannot read TAP file.\n');
    process.exitCode = 1;
    return;
  }
  let log;
  try { log = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return rejected('input.encoding', 'Cannot read this file as UTF-8.'); }
  const claimed = { pass: Number(value) };
  const { status, code, detail, counts } = compareTap(log, claimed);
  return { version: VERSION, status, summary: detail, claimed, counts,
    checks: [{ code: 'code.' + code, status, message: detail }],
    limits: ['Only root Node-style TAP summary counts are compared. No execution or authentication.'] };
}

function print(report) {
  stdout.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = { pass: 0, needs_evidence: 2, fail: 3, rejected: 4 }[report.status];
}

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  stdout.write('TaskEvidence Lab ' + VERSION + '\nUsage: node cli.mjs [input.json|-]\n       ' + tapUsage + '\nCompare reported passes with an archived Node-style TAP file (UTF-8, up to 4 MiB). Agreement still needs evidence.\nJSON object or array (1-100 independent records) from file or stdin; JSON report to stdout. Exit: pass=0, needs_evidence=2, fail=3, rejected=4, I/O=1. Supports TAP/Node test summaries and synthetic appointment records. No commands executed; no records authenticated.\n');
} else if (args.length === 4 && args[0] === '--tap' && args[2] === '--pass') {
  const report = await tapReport(args[1], args[3]);
  if (report) print(report);
} else if (args.length > 1 || (args[0]?.startsWith('--'))) {
  stderr.write('Usage: node cli.mjs [input.json|-]\n       ' + tapUsage + '\n');
  process.exitCode = 1;
} else {
  try {
    let raw;
    if (args.length && args[0] !== '-') raw = await readFile(args[0], 'utf8');
    else { stdin.setEncoding('utf8'); raw = ''; for await (const chunk of stdin) raw += chunk; }
    let input;
    try { input = JSON.parse(raw); }
    catch {
      const report = { version: VERSION, status: 'rejected', summary: '输入不是有效JSON。',
        checks: [{ code: 'input.json', status: 'rejected', message: '请提供JSON对象或数组。' }],
        limits: ['未执行输入命令，未独立验证任何记录。'] };
      print(report);
    }
    if (process.exitCode !== 4) {
      print(evaluate(input));
    }
  } catch {
    stderr.write('无法读取输入文件或标准输入。\n');
    process.exitCode = 1;
  }
}
