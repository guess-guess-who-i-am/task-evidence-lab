import {appendFile, readFile, realpath, stat} from 'node:fs/promises';
import {resolve, relative, isAbsolute, sep} from 'node:path';
import {evaluate, VERSION} from './core.mjs';

// Only print known status values and rule identifiers. Never echo input, commands or paths.
async function check() {
  const file = process.env.INPUT_FILE;
  if (!file || isAbsolute(file)) throw Error();
  const root = await realpath(process.env.GITHUB_WORKSPACE);
  const path = await realpath(resolve(root, file));
  const rel = relative(root, path);
  if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) throw Error();
  const info = await stat(path);
  if (!info.isFile() || info.size > 8388608) throw Error();
  const input = JSON.parse(await readFile(path, 'utf8'));
  const result = evaluate(input);
  const rows = Array.isArray(input) ? input.length : 1;
  console.log(`TaskEvidence Lab ${VERSION}: ${result.status} (${rows} records)`);
  for (const row of result.reports ?? [result]) {
    if (row.status === 'pass') continue;
    const issues = new Set(row.checks.filter(c => c.status !== 'pass').map(c => c.code));
    console.log(`Row ${row.row ?? 1}: ${row.status} ${[...issues].slice(0, 12).join(', ')}`);
  }
  await appendFile(process.env.GITHUB_OUTPUT, `status=${result.status}\nrows=${rows}\n`);
  if (result.status !== 'pass') process.exitCode = 1;
}
check().catch(() => {
  console.error('Cannot check the file. Use valid JSON up to 8 MiB inside the checkout and a writable Actions output file.');
  process.exitCode = 1;
});
