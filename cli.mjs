#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { stdin, stdout, stderr } from 'node:process';
import { evaluate, VERSION } from './core.mjs';

// A JSON reader only. Input commands/logs are never executed.
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  stdout.write('TaskEvidence Lab ' + VERSION + '\nUsage: node cli.mjs [input.json|-]\nJSON object or array (1-100 independent records) from file or stdin; JSON report to stdout. Exit: pass=0, needs_evidence=2, fail=3, rejected=4, I/O=1. Supports TAP/Node test summaries and synthetic appointment records. No commands executed; no records authenticated.\n');
} else if (args.length > 1 || (args[0]?.startsWith('--'))) {
  stderr.write('Usage: node cli.mjs [input.json|-]\n');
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
      stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exitCode = 4;
    }
    if (process.exitCode !== 4) {
      const report = evaluate(input);
      stdout.write(JSON.stringify(report, null, 2) + '\n');
      process.exitCode = { pass: 0, needs_evidence: 2, fail: 3, rejected: 4 }[report.status];
    }
  } catch {
    stderr.write('无法读取输入文件或标准输入。\n');
    process.exitCode = 1;
  }
}
