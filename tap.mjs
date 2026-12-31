import { evaluate } from './core.mjs';

// An archived summary can contradict a pass claim, never authenticate a run.
export function compareTap(log, claimed, say = en => en) {
  const record = {source:'execution_record', logFormat:'tap', claimedOutcome:'passed'};
  if (log.trim()) record.log = log;
  if ('exit' in claimed) record.exitCode = claimed.exit;
  const {checks} = evaluate({schemaVersion:1,kind:'code',synthetic:false,record});
  const has = code => checks.some(c => c.code === code);
  // Show only root counters. Compare even a partial claim, without filling missing fields with zero.
  const counts = {};
  for (const line of log.replace(/\u001b\[[0-9;]*m/g, '').split(/\r?\n/)) {
    const match = line.match(/^# (tests|pass|fail|skipped|todo|cancelled)\s+(\d+)\s*$/);
    if (match && Number.isSafeInteger(Number(match[2]))) counts[match[1]] = Number(match[2]);
  }
  const mismatch = ['tests','pass','fail'].filter(k => k in claimed && k in counts && claimed[k] !== counts[k]);
  const [status,code,detail] = has('code.claim_conflict') ? ['fail','claim_conflict',say('Nonzero exit code.', '退出码非零。')] :
    has('code.log_conflict') ? ['fail','log_conflict',say('Conflicting root counts.', '重复的根级计数相互矛盾。')] :
    has('code.outcome_conflict') ? ['fail','outcome_conflict',say('Failure, cancellation or root not ok.', '存在失败、取消或根级 not ok。')] :
    has('code.log_total_mismatch') ? ['fail','log_total_mismatch',say('TAP counts do not add up.', 'TAP 分类之和与总数不符。')] :
    mismatch.length ? ['fail','counts_mismatch',say('Reported vs TAP: ', '报告与 TAP 不符：') + mismatch.map(k => `${k} ${claimed[k]} ≠ ${counts[k]}`).join(', ')] :
    claimed.fail > 0 ? ['fail','claim_conflict',say('The report lists failures.', '报告含失败测试。')] :
    !has('code.log_parsed') ? ['needs_evidence','log_unrecognized',say('Expected one complete TAP summary.', '需要一份完整且唯一的 TAP 摘要。')] :
    has('code.log_no_pass') ? ['needs_evidence','log_no_pass',say('No passing tests.', '没有通过的测试。')] :
    ['needs_evidence','boundary',say('Counts agree. A summary cannot prove execution.', '计数相符。摘要不能证明测试已执行。')];
  return {status, code, detail, counts: has('code.log_conflict') ? {} : counts};
}
