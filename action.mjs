import {appendFile, readFile, realpath, stat} from 'node:fs/promises';
import {resolve, relative, isAbsolute, sep} from 'node:path';
import {evaluate, VERSION} from './core.mjs';
import {compareTap} from './tap.mjs';
import {compareQuoteFiles} from './action-quotes.mjs';

async function readInput(root, file, limit) {
  if (!file || isAbsolute(file)) throw Error();
  const path = await realpath(resolve(root, file));
  const rel = relative(root, path);
  if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) throw Error();
  const info = await stat(path);
  if (!info.isFile() || info.size > limit) throw Error();
  const bytes = await readFile(path);
  if (bytes.length > limit) throw Error();
  return bytes;
}

// Only print known status values and rule identifiers. Never echo input, commands or paths.
async function check() {
  const {INPUT_FILE: file, 'INPUT_TAP-FILE': tap, 'INPUT_REPORTED-PASS': reported,
    'INPUT_SOURCES-CSV': sources, 'INPUT_QUOTES-CSV': quotes,
    'INPUT_CONSISTENCY-ONLY': consistency = 'false'} = process.env;
  const consistencyOnly = consistency === 'true';
  if ((!consistencyOnly && consistency !== 'false') || (consistencyOnly && file)) {
    console.error("consistency-only accepts only 'true' or 'false'; 'true' requires TAP or CSV inputs.");
    process.exitCode = 1;
    return;
  }
  if (Number(Boolean(file)) + Number(Boolean(tap || reported)) + Number(Boolean(sources || quotes)) !== 1) throw Error();
  const root = await realpath(process.env.GITHUB_WORKSPACE);
  const read = file => readInput(root, file, 4 * 1024 * 1024);
  let result, rows;
  let consistent = false;
  if (file) {
    const input = JSON.parse((await readInput(root, file, 8 * 1024 * 1024)).toString('utf8'));
    result = evaluate(input);
    rows = Array.isArray(input) ? input.length : 1;
  } else if (tap || reported) {
    if (!tap || !/^[0-9]+$/.test(reported ?? '') || !Number.isSafeInteger(Number(reported))) throw Error();
    const log = new TextDecoder('utf-8', {fatal: true}).decode(await read(tap));
    const {status, code} = compareTap(log, {pass: Number(reported)});
    result = {status, checks: [{status, code: `code.${code}`}]};
    rows = 1;
    consistent = code === 'boundary';
  } else {
    if (!sources || !quotes) throw Error();
    const decoder = new TextDecoder('utf-8', {fatal: true});
    const [a, b] = await Promise.all([read(sources), read(quotes)]);
    result = compareQuoteFiles(decoder.decode(a), decoder.decode(b), {requireNonemptySources: consistencyOnly});
    rows = result.reports.length;
    consistent = rows > 0 && result.reports.every(({checks}) =>
      checks.length === 1 && checks[0].code === 'citation.exact_match');
  }
  console.log(`TaskEvidence Lab ${VERSION}: ${result.status} (${rows} records)`);
  for (const row of result.reports ?? [result]) {
    if (row.status === 'pass') continue;
    const issues = new Set(row.checks.filter(c => c.status !== 'pass').map(c => c.code));
    console.log(`Row ${row.row ?? 1}: ${row.status} ${[...issues].slice(0, 12).join(', ')}`);
  }
  await appendFile(process.env.GITHUB_OUTPUT, `status=${result.status}\nrows=${rows}\n`);
  if (!(consistencyOnly ? consistent : result.status === 'pass')) process.exitCode = 1;
}
check().catch(() => {
  console.error(process.env.INPUT_FILE && !['TAP-FILE', 'REPORTED-PASS', 'SOURCES-CSV', 'QUOTES-CSV'].some(key => process.env['INPUT_' + key])
    ? 'Cannot check the file. Use valid JSON up to 8 MiB inside the checkout and a writable Actions output file.'
    : 'Cannot check the input. Supply one complete input mode with valid files inside the checkout and a writable Actions output file.');
  process.exitCode = 1;
});
