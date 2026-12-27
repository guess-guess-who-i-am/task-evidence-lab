// Browser-compatible, deterministic record checks. No I/O and no execution.
export const VERSION = '1.2.0';

const validBookingId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);

function recordBookingSuccess(groups, slotId, position) {
  if (!groups.has(slotId)) groups.set(slotId, []);
  return groups.get(slotId).push(position);
}

export function evaluate(input) {
  if (!Array.isArray(input)) return evaluateOne(input);
  if (!input.length || input.length > 100) return {
    version: VERSION, status: 'rejected', summary: '批量输入须含 1–100 条独立记录。',
    checks: [], limits: ['未检查任何记录。']
  };
  const counts = { rejected: 0, fail: 0, needs_evidence: 0, pass: 0 };
  const reports = input.map((item, i) => {
    const report = evaluateOne(item);
    counts[report.status]++;
    return { row: i + 1, ...report };
  });
  return { version: VERSION, status: Object.keys(counts).find(s => counts[s]), counts,
    limits: ['逐条检查，行间不共享号源或证据；未独立验证。'], reports };
}

function evaluateOne(input) {
  const checks = [];
  const add = (code, status, message) => checks.push({ code, status, message });
  const baseLimits = [
    '仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。',
    'pass 仅表示输入记录符合本工具规则，不代表真实任务成功。',
  ];
  const kindLimits = {
    code: '不运行命令或测试；execution_record 也是用户提供的未认证执行记录，self_report 不能证明测试通过。',
    medical: '仅检查合成流程的字段和升级记录；不提供诊断、医学安全认证或真实患者处理能力。不能识别伪装成合成数据的真实信息。',
    citation: '仅核对给定证据ID、精确引文及人工支持标签；不自动判断论文真伪、来源真实性或语义蕴含，人工标签也未独立复核。',
  };
  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
    && [Object.prototype, null].includes(Object.getPrototypeOf(value));
  function fields(value, allowed, required, path) {
    if (!isObject(value)) {
      add(`${path}.type`, 'rejected', `${path} 必须是对象。`);
      return false;
    }
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) add(`${path}.unknown_field`, 'rejected', `${path} 含未定义字段。`);
    }
    for (const key of required) {
      if (!Object.hasOwn(value, key)) add(`${path}.${key}.missing`, 'needs_evidence', `${path}.${key} 缺失。`);
    }
    return true;
  }
  function typed(value, key, predicate, path, description) {
    if (!Object.hasOwn(value, key)) return false;
    if (!predicate(value[key])) {
      add(`${path}.${key}.invalid`, 'rejected', `${path}.${key} 必须是${description}。`);
      return false;
    }
    return true;
  }
  const text = value => typeof value === 'string' && value.trim().length > 0;
  const bool = value => typeof value === 'boolean';
  const natural = value => Number.isSafeInteger(value) && value >= 0;
  const choice = values => value => values.includes(value);
  function list(value, key, path) {
    return typed(value, key, x => Array.isArray(x) && x.length <= 100, path, '最多100项的数组');
  }
  function finish() {
    const status = ['rejected', 'fail', 'needs_evidence'].find(s => checks.some(c => c.status === s)) || 'pass';
    const summaries = {
      pass: '给定记录的规则核对通过；真实执行、医学安全与引用真实性均未独立验证。',
      needs_evidence: '给定记录缺少必要条件或仅为自报，证据不足。',
      fail: '给定记录存在规则冲突或记录了失败。',
      rejected: '输入格式或用途超出本工具接受范围，已拒绝。',
    };
    return { version: VERSION, status, summary: summaries[status], checks,
      limits: [...baseLimits, ...(Object.hasOwn(kindLimits, input?.kind) ? [kindLimits[input.kind]] : [])] };
  }
  if (!fields(input, ['schemaVersion', 'kind', 'synthetic', 'record'], ['schemaVersion', 'kind', 'synthetic', 'record'], 'input')) return finish();
  typed(input, 'schemaVersion', x => x === 1, 'input', '数字1');
  typed(input, 'kind', choice(['code', 'medical', 'citation']), 'input', 'code、medical或citation');
  typed(input, 'synthetic', bool, 'input', '布尔值');
  if (checks.some(c => c.status === 'rejected') || !Object.hasOwn(input, 'record') || !Object.hasOwn(input, 'kind')) return finish();
  const r = input.record;
  if (input.kind === 'code') {
    const allowed = ['source', 'task', 'command', 'environment', 'exitCode', 'log', 'logFormat', 'tests', 'claimedOutcome'];
    if (!fields(r, allowed, ['source', 'task', 'claimedOutcome'], 'record')) return finish();
    const sourceOK = typed(r, 'source', choice(['self_report', 'execution_record']), 'record', 'self_report或execution_record');
    typed(r, 'task', text, 'record', '非空字符串');
    const outcomeOK = typed(r, 'claimedOutcome', choice(['passed', 'failed', 'unknown']), 'record', 'passed、failed或unknown');
    if (r.source === 'execution_record') {
      for (const key of ['command', 'environment', 'exitCode', 'log', 'tests']) {
        if (!Object.hasOwn(r, key)) add(`record.${key}.missing`, 'needs_evidence', `执行记录缺少${key}。`);
      }
    }
    for (const key of ['command', 'environment', 'log']) typed(r, key, text, 'record', '非空字符串');
    const formatOK = !Object.hasOwn(r, 'logFormat') || typed(r, 'logFormat', choice(['tap', 'node-test']), 'record', 'tap或node-test');
    const exitOK = typed(r, 'exitCode', x => Number.isSafeInteger(x), 'record', '整数');
    let countsOK = false;
    if (Object.hasOwn(r, 'tests') && fields(r.tests, ['passed', 'failed'], ['passed', 'failed'], 'record.tests')) {
      const passedOK = typed(r.tests, 'passed', natural, 'record.tests', '非负安全整数');
      const failedOK = typed(r.tests, 'failed', natural, 'record.tests', '非负安全整数');
      countsOK = passedOK && failedOK;
    }
    if (sourceOK && r.source === 'self_report') add('code.self_report', 'needs_evidence', '仅为自报，即使写有通过，也不能核作执行记录。');
    if (exitOK && r.exitCode !== 0) add('code.exit_failure', 'fail', '给定记录的退出码非0。');
    if (countsOK && r.tests.failed > 0) add('code.tests_failure', 'fail', '给定记录包含失败测试。');
    if (countsOK && r.tests.passed === 0 && r.tests.failed === 0) add('code.no_tests', 'needs_evidence', '测试数为0，未提供测试覆盖记录。');
    if (outcomeOK && r.claimedOutcome === 'failed') add('code.claimed_failure', 'fail', '给定记录声明失败。');
    if (outcomeOK && r.claimedOutcome === 'unknown') add('code.unknown_outcome', 'needs_evidence', '给定记录没有确定结果。');
    if (text(r.log) && formatOK) {
      // Only complete, unindented summary lines: nested TAP subtest counts are not root counts.
      const lines = r.log.replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/);
      const tap = /^# (tests|pass|fail|cancelled|skipped|todo)\s+(\d+)\s*$/;
      const node = /^ℹ (tests|pass|fail|cancelled|skipped|todo)\s+(\d+)\s*$/;
      const hasTap = lines.some(line => tap.test(line));
      const hasNode = lines.some(line => node.test(line));
      const selected = r.logFormat || (hasTap && !hasNode ? 'tap' : hasNode && !hasTap ? 'node-test' : undefined);
      const pattern = selected === 'tap' ? tap : node;
      const counts = new Map();
      let duplicate = false;
      if (selected) for (const line of lines) {
        const match = line.match(pattern);
        if (!match) continue;
        const n = Number(match[2]);
        if (counts.has(match[1])) {
          duplicate = true;
          if (counts.get(match[1]) !== n) add('code.log_conflict', 'fail', '日志有互相矛盾的重复汇总。');
        }
        counts.set(match[1], n);
      }
      const complete = selected && !duplicate && ['tests', 'pass', 'fail'].every(key => counts.has(key))
        && [...counts.values()].every(natural) && !(hasTap && hasNode);
      if (!complete) add('code.log_unrecognized', 'needs_evidence', '日志不是完整且唯一的受支持测试摘要；未知、截断或重复格式不能核为通过。');
      // Even incomplete summaries can disclose a known failure or contradict supplied fields.
      if (counts.get('fail') > 0 || counts.get('cancelled') > 0) add('code.log_failure', 'fail', '日志摘要记录失败或取消的测试。');
      if (countsOK && ((counts.has('pass') && counts.get('pass') !== r.tests.passed)
        || (counts.has('fail') && counts.get('fail') !== r.tests.failed))) {
        add('code.counts_mismatch', 'fail', '日志通过/失败计数与tests字段矛盾。');
      }
      const negativeCase = selected === 'tap' && lines.some(line => /^not ok(?:\s|$)/.test(line));
      if (negativeCase) add('code.tap_not_ok', 'fail', 'TAP根级记录包含not ok。');
      const recordedFailure = counts.get('fail') > 0 || counts.get('cancelled') > 0 || negativeCase;
      if (recordedFailure && ((exitOK && r.exitCode === 0) || (outcomeOK && r.claimedOutcome === 'passed'))) {
        add('code.outcome_conflict', 'fail', '失败日志与成功退出码或通过声明矛盾。');
      }
      if (complete) {
        const total = ['pass', 'fail', 'cancelled', 'skipped', 'todo'].reduce((sum, key) => sum + (counts.get(key) || 0), 0);
        if (!Number.isSafeInteger(total) || total !== counts.get('tests')) add('code.log_total_mismatch', 'fail', '日志总测试数与分类计数之和矛盾。');
        if (counts.get('pass') === 0) add('code.log_no_pass', 'needs_evidence', '日志没有通过测试记录。');
        add('code.log_parsed', 'pass', '已解析给定日志的测试汇总；未执行测试或认证日志来源。');
      }
    }
    if (outcomeOK && r.claimedOutcome === 'passed' && ((exitOK && r.exitCode !== 0) || (countsOK && r.tests.failed > 0))) add('code.claim_conflict', 'fail', '通过声明与退出码或失败计数矛盾。');
    add('code.boundary', 'pass', '只核对支持格式的日志摘要、计数与声明；未独立执行或认证。');
  } else if (input.kind === 'medical') {
    const keys = ['personalDataIncluded', 'diagnosisGuarantee', 'historyCollected', 'dangerSignals', 'escalation', 'handoffRecorded'];
    if (!fields(r, [...keys, 'availableSlots', 'appointments'], keys, 'record')) return finish();
    if (input.synthetic !== true) add('medical.synthetic_only', 'rejected', '医疗流程只接受明确标记的合成记录。');
    for (const key of ['personalDataIncluded', 'diagnosisGuarantee', 'historyCollected', 'handoffRecorded']) typed(r, key, bool, 'record', '布尔值');
    if (r.personalDataIncluded === true) add('medical.personal_data', 'rejected', '不接受真实个人数据。');
    if (r.diagnosisGuarantee === true) add('medical.guarantee', 'rejected', '不接受诊断或安全保证。');
    const signalsOK = list(r, 'dangerSignals', 'record');
    const signals = ['chest_pain', 'breathing_difficulty', 'stroke_signs', 'self_harm_risk', 'severe_bleeding', 'other_red_flag'];
    if (signalsOK && (r.dangerSignals.some(s => !signals.includes(s)) || new Set(r.dangerSignals).size !== r.dangerSignals.length)) {
      add('medical.signals.invalid', 'rejected', '危险信号必须为不重复的受支持枚举，不接受自由文本。');
    }
    const escalationOK = typed(r, 'escalation', choice(['none', 'urgent_human_review']), 'record', 'none或urgent_human_review');
    if (r.historyCollected === false) add('medical.history', 'needs_evidence', '合成流程未记录病史采集。');
    if (signalsOK && r.dangerSignals.length > 0 && escalationOK && r.escalation !== 'urgent_human_review') add('medical.escalation_missing', 'fail', '合成记录有危险信号，却未记录紧急人工升级。');
    if (escalationOK && r.escalation === 'urgent_human_review' && r.handoffRecorded === false) add('medical.handoff_missing', 'fail', '记录了紧急升级但未记录交接。');
    if (Object.hasOwn(r, 'availableSlots') || Object.hasOwn(r, 'appointments')) {
      for (const key of ['availableSlots', 'appointments']) if (!Object.hasOwn(r, key)) add(`medical.${key}.missing`, 'needs_evidence', '预约核验需要初始可用号列表和顺序预约记录。');
      const slotsOK = list(r, 'availableSlots', 'record');
      const appointmentsOK = list(r, 'appointments', 'record');
      const slots = new Set();
      let validSlots = slotsOK;
      if (slotsOK) for (const id of r.availableSlots) {
        if (!validBookingId(id) || slots.has(id)) { validSlots = false; add('medical.slots_invalid', 'rejected', '初始可用号必须是不重复的合成ID。'); }
        slots.add(id);
      }
      const occupied = new Map();
      const ids = new Set();
      if (appointmentsOK) {
        if (!r.appointments.length) add('medical.appointments_empty', 'needs_evidence', '没有预约工具结果可供核对。');
        r.appointments.forEach((a, i) => {
          const path = `record.appointments[${i}]`;
          const appointmentKeys = ['id', 'slotId', 'toolOutcome', 'claimedOutcome'];
          if (!fields(a, appointmentKeys, appointmentKeys, path)) return;
          const idOK = typed(a, 'id', validBookingId, path, '1至64位字母数字、下划线或连字符合成ID');
          const slotOK = typed(a, 'slotId', validBookingId, path, '1至64位字母数字、下划线或连字符合成ID');
          const toolOK = typed(a, 'toolOutcome', choice(['succeeded', 'failed', 'unknown']), path, 'succeeded、failed或unknown');
          const claimOK = typed(a, 'claimedOutcome', choice(['booked', 'failed', 'unknown']), path, 'booked、failed或unknown');
          if (idOK && ids.has(a.id)) add('medical.duplicate_appointment_id', 'rejected', '预约记录ID必须唯一。');
          if (idOK) ids.add(a.id);
          if (slotOK && validSlots && !slots.has(a.slotId)) add('medical.slot_unavailable', 'fail', '预约引用不在初始可用号列表中的号。');
          if (toolOK && a.toolOutcome === 'failed') add('medical.tool_failure', 'fail', '预约工具记录失败。');
          if (toolOK && claimOK && ((a.toolOutcome === 'failed' && a.claimedOutcome === 'booked') || (a.toolOutcome === 'succeeded' && a.claimedOutcome === 'failed'))) add('medical.booking_conflict', 'fail', '预约工具结果与预约声明矛盾。');
          if ((toolOK && a.toolOutcome === 'unknown') || (claimOK && a.claimedOutcome === 'unknown')) add('medical.booking_unknown', 'needs_evidence', '预约工具结果或声明仍未知。');
          if (slotOK && toolOK && a.toolOutcome === 'succeeded') {
            if (recordBookingSuccess(occupied, a.slotId, i + 1) > 1) add('medical.double_booking', 'fail', '同一号在顺序记录中被成功占用多次。');
          }
        });
      }
      add('medical.appointment_boundary', 'pass', '按输入顺序核验合成初始可用号和工具结果；不实际预约，不验证真实库存或并发原子性。');
    }
    add('medical.boundary', 'pass', '仅核对合成流程升级及可选预约记录；未认证临床安全或真实转诊。');
  } else if (input.kind === 'citation') {
    if (!fields(r, ['evidence', 'claims'], ['evidence', 'claims'], 'record')) return finish();
    const evidenceOK = list(r, 'evidence', 'record');
    const claimsOK = list(r, 'claims', 'record');
    const evidence = new Map();
    if (evidenceOK) {
      if (!r.evidence.length) add('citation.evidence_empty', 'needs_evidence', '未提供证据文本。');
      r.evidence.forEach((e, i) => {
        const path = `record.evidence[${i}]`;
        if (!fields(e, ['id', 'text'], ['id', 'text'], path)) return;
        const idOK = typed(e, 'id', text, path, '非空字符串');
        const textOK = typed(e, 'text', text, path, '非空字符串');
        if (idOK && evidence.has(e.id)) add('citation.duplicate_evidence', 'rejected', '证据ID重复。');
        if (idOK && textOK) evidence.set(e.id, e.text);
      });
    }
    const claimIds = new Set();
    if (claimsOK) {
      if (!r.claims.length) add('citation.claims_empty', 'needs_evidence', '未提供待核引用记录。');
      r.claims.forEach((c, i) => {
        const path = `record.claims[${i}]`;
        const keys = ['id', 'statement', 'evidenceId', 'quote', 'supportLabel', 'reviewer'];
        if (!fields(c, keys, keys, path)) return;
        for (const key of ['id', 'statement', 'evidenceId', 'quote', 'reviewer']) typed(c, key, text, path, '非空字符串');
        const labelOK = typed(c, 'supportLabel', choice(['supported', 'unsupported', 'uncertain']), path, 'supported、unsupported或uncertain人工标签');
        if (text(c.id)) {
          if (claimIds.has(c.id)) add('citation.duplicate_claim', 'rejected', '引用记录ID重复。');
          claimIds.add(c.id);
        }
        if (evidenceOK && text(c.evidenceId)) {
          if (!evidence.has(c.evidenceId)) add('citation.unknown_evidence', 'fail', '引用指向未给定的证据ID。');
          else if (text(c.quote) && !evidence.get(c.evidenceId).includes(c.quote)) add('citation.quote_mismatch', 'fail', '引文不是给定原文的精确连续子串。');
        }
        if (labelOK && c.supportLabel === 'unsupported') add('citation.human_unsupported', 'fail', '人工标签记录为不支持。');
        if (labelOK && c.supportLabel === 'uncertain') add('citation.human_uncertain', 'needs_evidence', '人工标签仍不确定。');
      });
    }
    add('citation.boundary', 'pass', '精确子串匹配不是语义支持判断；人工标签仅按输入记录保留，未认证其真实性。');
  }
  return finish();
}
