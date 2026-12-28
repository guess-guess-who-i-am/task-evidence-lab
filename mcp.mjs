#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { evaluate, VERSION } from './core.mjs';

const serverInfo = { name: 'task-evidence-lab', version: VERSION };
const capabilities = { tools: {} };
const modern = '2026-07-28';
const handshake = ['2025-11-25', '2025-06-18'];
const cache = { ttlMs: 300000, cacheScope: 'public' };
const text = { type: 'string', pattern: '\\S' };
const object = (properties, required = Object.keys(properties)) =>
  ({ type: 'object', properties, required, additionalProperties: false });
const list = items => ({ type: 'array', minItems: 1, maxItems: 100, items });
const record = object({
  source: { enum: ['execution_record', 'self_report'] }, task: text,
  command: text, environment: text, exitCode: { type: 'integer' }, log: text,
  logFormat: { enum: ['tap', 'node-test'] },
  tests: object({ passed: { type: 'integer', minimum: 0 }, failed: { type: 'integer', minimum: 0 } }),
  claimedOutcome: { enum: ['passed', 'failed', 'unknown'] }
}, []);
record.anyOf = [
  { required: ['source', 'task', 'claimedOutcome'] },
  { required: ['log', 'tests'] }
];
const evidence = object({ schemaVersion: { const: 1 }, kind: { enum: ['code', 'medical', 'citation'] },
  synthetic: { type: 'boolean' }, record: { type: 'object' } });
const tools = [
  {
    name: 'verify_quotes',
    description: 'Batch check exact, contiguous quotes against supplied text by unique source ID. One result per quote, in order. No fetching, normalization or semantic assessment.',
    inputSchema: object({ sources: list(object({ id: text, text })), quotes: list(object({ sourceId: text, quote: text })) })
  },
  {
    name: 'check_test_report',
    description: 'Compare an archived TAP or Node test summary (record.log) with reported pass and fail counts (record.tests). Those two fields suffice to flag a count mismatch; matching counts alone do not establish execution or a pass. For a full evidence check, supply the recorded source, task, command, environment, exitCode and claimedOutcome if known. Never runs commands or authenticates logs.',
    inputSchema: object({ record, synthetic: { type: 'boolean', default: false } }, ['record'])
  },
  {
    name: 'check_evidence',
    description: 'Check a TaskEvidence Lab v1 record or batch: code tests, synthetic medical workflows only, or citations with human annotations. Checks consistency, not real-world truth.',
    inputSchema: object({ input: { oneOf: [evidence, list(evidence)] } })
  }
].map(tool => ({ ...tool, annotations: { readOnlyHint: true, openWorldHint: false } }));

const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const batch = x => Array.isArray(x) && x.length > 0 && x.length <= 100;
const pair = (x, a, b) => isObject(x) && Object.keys(x).length === 2 &&
  [x[a], x[b]].every(s => typeof s === 'string' && s.trim());
const invalid = text => ({ isError: true, content: [{ type: 'text', text }] });
function result(report) {
  return { isError: report.status === 'rejected', structuredContent: report,
    content: [{ type: 'text', text: JSON.stringify(report) }] };
}

function verifyQuotes({ sources, quotes }) {
  if (!batch(sources) || !sources.every(x => pair(x, 'id', 'text')) || new Set(sources.map(x => x.id)).size !== sources.length)
    return invalid('Supply 1–100 nonblank {id, text} sources with unique IDs.');
  if (!batch(quotes) || !quotes.every(x => pair(x, 'sourceId', 'quote')))
    return invalid('Supply 1–100 nonblank {sourceId, quote} entries.');

  // One claim per record keeps core diagnostics attributable to a specific quote.
  // Do not supply fictitious human labels or treat a text match as support.
  const checks = evaluate(quotes.map(({ sourceId, quote }, i) => ({
    schemaVersion: 1, kind: 'citation', synthetic: false,
    record: { evidence: sources, claims: [{ id: String(i + 1), evidenceId: sourceId, quote }] }
  })));
  const counts = { pass: 0, fail: 0 };
  const reports = checks.reports.map(({ row, checks }) => {
    const issue = checks.find(c => c.status === 'fail' || c.status === 'rejected');
    const status = issue ? 'fail' : 'pass';
    counts[status]++;
    return { row, sourceId: quotes[row - 1].sourceId, matched: !issue, status, code: issue?.code ?? 'citation.exact_match' };
  });
  return result({ version: VERSION, status: counts.fail ? 'fail' : 'pass', counts, reports,
    limits: ['Exact text only. Source authenticity and semantic support were not checked.'] });
}

function call(tool, args) {
  if (!isObject(args) || Object.keys(args).some(k => !Object.hasOwn(tool.inputSchema.properties, k)))
    return invalid('Use only the named arguments in the tool schema.');
  if (tool.name === 'verify_quotes') return verifyQuotes(args);
  if (tool.name === 'check_test_report') {
    const { record, synthetic = false } = args;
    if (!isObject(record)) return invalid('Supply the saved test record as record.');
    return result(evaluate({ schemaVersion: 1, kind: 'code', synthetic, record }));
  }
  if (!isObject(args.input) && !batch(args.input)) return invalid('Supply input as a v1 record or 1–100 records.');
  return result(evaluate(args.input));
}

let phase = 'new';
function dispatch(line) {
  let message;
  const error = (code, reason, data) => ({ id: message?.id ?? null, error: { code, message: reason, data } });
  try { message = JSON.parse(line); } catch { return error(-32700, 'Parse error'); }
  const { id, method, params = {} } = message ?? {};
  if (message?.jsonrpc !== '2.0' || typeof method !== 'string' ||
      (id !== undefined && typeof id !== 'string' && !Number.isSafeInteger(id)))
    return { id: null, error: { code: -32600, message: 'Invalid request' } };
  if (id === undefined) {
    if (method === 'notifications/initialized' && phase === 'initializing') phase = 'ready';
    return;
  }
  if (!isObject(params)) return error(-32602, 'Expected object parameters');
  const requested = params._meta?.['io.modelcontextprotocol/protocolVersion'];
  const stateless = requested === modern;
  if (requested !== undefined && !stateless)
    return error(-32022, 'Unsupported protocol version', { supported: [modern], requested });
  const ok = result => ({ id, result: stateless ? { resultType: 'complete',
    _meta: { 'io.modelcontextprotocol/serverInfo': serverInfo }, ...result } : result });
  if (method === 'ping') return ok({});
  if (method === 'server/discover' && stateless)
    return ok({ supportedVersions: [modern], capabilities, ...cache });
  if (method === 'initialize' && !stateless && phase === 'new') {
    if (typeof params.protocolVersion !== 'string' || !isObject(params.capabilities) ||
        typeof params.clientInfo?.name !== 'string' || typeof params.clientInfo.version !== 'string')
      return error(-32602, 'Expected protocolVersion, capabilities and clientInfo');
    phase = 'initializing';
    const protocolVersion = handshake.includes(params.protocolVersion) ? params.protocolVersion : handshake[0];
    return ok({ protocolVersion, capabilities, serverInfo });
  }
  if (!stateless && phase !== 'ready') return error(-32600, 'Initialize or send protocol version metadata');
  if (method === 'tools/list') return ok(stateless ? { tools, ...cache } : { tools });
  if (method !== 'tools/call') return error(-32601, 'Method not found');
  const tool = tools.find(t => t.name === params.name);
  if (!tool) return error(-32602, 'Unknown tool');
  try { return ok(call(tool, params.arguments)); }
  catch { return error(-32603, 'Could not process record'); }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  const reply = dispatch(line);
  if (reply && !process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...reply }) + '\n'))
    await once(process.stdout, 'drain');
}
