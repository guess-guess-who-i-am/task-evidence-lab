export const SITE_REVISION = '1.2.0-site.3';
export const BOOKING_GUIDE_EN = {
  slug: 'synthetic-medical-booking-en',
  title: 'Find duplicate confirmed appointments in a synthetic booking export',
  description: 'Paste slot IDs and booking statuses from a synthetic CSV or spreadsheet into a local browser checker. Find repeated confirmations for the same slot ID.',
};
export const CI_GUIDE_EN = {
  slug: 'code-test-records-en',
  title: 'Check CI test counts against TAP in a browser or Go',
  description: 'Paste a saved log and enter the reported counts in the browser, or use Go to check totals, passes and failures against an archived Node-style TAP summary.',
};
export const BASE_URL = 'https://guess-guess-who-i-am.github.io/task-evidence-lab/';
export const REPOSITORY = 'https://github.com/guess-guess-who-i-am/task-evidence-lab';
export const SITE_SCOPE = '公开页面提供可复算的记录检查入口；公开可达、引用或通知接收不等于搜索收录或自然推荐。';
// These are three different implemented record checks, not generated keyword pages.
export const GUIDES = [
  {
    slug: 'code-test-records', title: 'Agent 代码修复测试证据核验：日志摘要与成功声明核对',
    articleTitle: '核对 CI 报告与 TAP 测试计数：网页手填或用 Go 比对',
    description: '在网页粘贴日志，手填通过数、失败数和退出码，检查“全部通过”的声明。用 Go 可直接对照归档的 Node 风格 TAP 摘要，核对报告中的总数、通过数和失败数。跳过不算通过。',
    english: 'Code test evidence: TAP and Node test summary consistency',
    action: {anchor: 'code-log-contradiction', target: 'single-ci-log', label: '直接核对一份 CI 日志'},
    intro: '复核 Agent 提供的代码测试记录时，成功计数与日志可能互相矛盾。TaskEvidence Lab 1.2.0 读取给定 TAP 或 Node test 摘要，将日志、申报计数、退出码和完成声明一起检查。它不运行命令，也不认证日志来源。',
    sections: [
      ['核对一份已保存的 CI 日志', ['从本页打开表单，粘贴一份 TAP 或 Node.js 测试日志或摘要，再填原记录中的通过与失败计数、退出码和结果声明；任务、原命令和运行环境也按原记录填写，缺失留空。可以直接试跑内置的合成矛盾样例。无需第二份日志或重跑测试。', '例如完整摘要记录了失败，退出码为 0 或报告声称通过，规则会标记 fail 并列出原因；只有任意格式的孤立失败行、无其他明确失败依据时，结果是 needs_evidence。若截断摘要仍有可识别的 # fail 1，报告保留摘要不全的提示，也会标记已识别的失败。pass 只表示给定记录符合规则。浏览器本地处理，不上传输入、不运行命令，也不认证日志。']],
      ['用 Go 查归档 TAP 日志：退出码为 0，为什么不能算全过？', [
        'CI 报告写着“全部通过”，但保存的日志末尾有一行 # fail 1。把一份 Node 风格的 TAP 日志传给 evidence.CheckTAPPass(log, &exitCode)，退出码未知时第二个参数传 nil。示例返回 fail code.outcome_conflict。',
        'tap_test.go 中的示例只核对根级摘要和失败信号，不重跑测试。即使没有发现矛盾，结果也只是 needs_evidence，不会给出 pass。',
        '在空目录中用 Go 1.22 或更高版本运行，无需 Node.js。PASS 表示示例输出与预期一致。',
        'git clone --depth 1 --branch v1.4.0 https://github.com/guess-guess-who-i-am/task-evidence-lab.git',
        'go -C task-evidence-lab test -count=1 -v -run ExampleCheckTAPPass'
      ]],
      ['需要什么输入', ['使用 kind=code、schemaVersion=1、synthetic 布尔值和 record。record.source 区分 self_report 与 execution_record；只自报成功始终是 needs_evidence。', 'execution_record 需要 task、command、environment、exitCode、log、tests.passed、tests.failed 和 claimedOutcome。logFormat 可选 tap 或 node-test；精确字段与类型以 schema.md 为准。']],
      ['怎样判断', ['TAP 根摘要要求 # tests N、# pass N、# fail N 三行；Node spec 摘要对应 ℹ tests N、ℹ pass N、ℹ fail N。总计需要与通过、失败、取消、跳过和待办之和一致。工具只解析已列明格式。', '识别出失败、取消、非零退出或计数矛盾时为 fail。无法识别格式或摘要不完整时，若未发现明确失败依据，结果为 needs_evidence，不能凭成功声明变成 pass。记录字段齐全且摘要一致、通过数大于零、失败与取消为零、退出码零、声明 passed 时，才是记录规则 pass。']],
      ['适用范围与反例', ['适合在交付审核前找出成功声明和测试记录之间的矛盾。未知框架日志应保留证据不足，不自动改写为 TAP。', '日志可以被伪造；即使记录 pass，也未证明日志属于该命令、补丁正确或覆盖充分。完整 TAP 语法、任意框架解析和真实程序执行不属于当前功能。']]
    ],
    examples: ['code-log-contradiction', 'code-unknown-log']
  },
  {
    slug: 'synthetic-medical-booking', title: '医疗 Agent 合成预约流程核验：号源、重复占号与失败误报',
    exportAction: {anchor: 'slot-export-check', target: 'booking-export', label: '粘贴两列合成预约导出'},
    action: {anchor: 'slot-id-check', target: 'single-booking', label: '直接核对两条合成预约调用'},
    english: 'Paste a two-column synthetic appointment export (slot ID and booking status) to find repeated successful records by source line in your browser. No SQL or starting inventory is needed for this export check. Unknown or missing statuses stay unresolved; the separate snapshot check uses tool outcomes and initial availability.',
    intro: '只有号源编号和预约状态时，直接粘贴两列合成导出。TaskEvidence Lab 在浏览器里找出同号数条明确成功的记录，给出原文行号，无需 SQL 或初始库存。有初始快照和工具结果时，可另用完整预约核验。',
    sections: [
      ['仅核对导出记录', ['从表格复制两列（制表符），或粘贴逗号分隔文本（CSV）。先写号源编号，再写预约状态；可带表头“号源编号,预约状态”或“slot_id,status”。每条记录占一行。示例：连续两行填 slot-demo,成功，就会列出这两行。', '一次失败加一次成功不算重复。未知、空白或不支持的状态显示证据不足，其他行已经证实的重复仍会列出。导出中的成功只表示该行这样记录；不会核实库存、工具调用或取消重放。只粘贴合成数据。']],
      ['完整快照：需要什么输入', ['直接核对可填写初始可用号和按顺序记录的两次调用，无需手写 JSON。预约结论与整份流程报告分开；未填的病史、危险信号、升级和交接不计作已提供。', '使用 kind=medical 且 synthetic=true。record 必须声明 personalDataIncluded=false、diagnosisGuarantee=false，并给出 historyCollected、dangerSignals、escalation、handoffRecorded。不得输入真实患者资料。', '预约模式同时给出 availableSlots 与 appointments。每条调用只含 id、slotId、toolOutcome 和 claimedOutcome；工具结果为 succeeded/failed/unknown，预约声明为 booked/failed/unknown。ID 只接受字段说明中的有限 ASCII 字符。']],
      ['怎样判断', ['availableSlots 是记录开始前的初始可用号；每号容量为一。succeeded 按记录顺序占用该号，失败不占号。不存在的号、同号第二次成功占用、失败调用，以及工具结果与预约声明矛盾都报告 fail。', '未知工具结果、未知声明、缺初始快照或空调用列表保留 needs_evidence。危险信号还要求 urgent_human_review 及 handoffRecorded=true；缺失升级或交接为 fail。只有两个预约字段都不出现时，才只检查原合成流程条件。']],
      ['适用范围与反例', ['适合准备离线合成预约评测记录，区分工具失败与完成声明。报告 pass 只说明给定快照与调用顺序符合所实现规则。', '本工具没有实际预约、实时库存、并发锁、取消重放或多人容量功能。顺序记录检查不能证明真实系统避免并发重复占号；危险信号枚举也不是完整临床规则，不作诊断、治疗或安全保证。']]
    ],
    examples: ['medical-booking-duplicate', 'medical-booking-false-success']
  },
  {
    slug: 'citation-support-records', title: '科研 Agent 文献引用证据核验：证据 ID、精确引文与人工标签',
    articleTitle: '按来源 ID 查错引：网页手填或用 Go 比对两份 CSV',
    description: '在网页填来源 ID，粘贴原文和引文，逐字核对。已有来源表和引文表？用 Go 直接读取两份 CSV，按行定位来源不存在或引文与所引原文不符的记录。逐字匹配不代表原文支持论点。',
    batchAction: {anchor: 'quote-batch-check', target: 'batch-quote', label: '按来源 ID 批量核对引文'},
    action: {anchor: 'exact-quote-check', target: 'single-quote', label: '直接核对一段引文'},
    english: 'Batch-check quotes against the supplied source passages by ID in a ready-to-use browser form, without JSON or uploading the text. The tool flags missing source IDs, unknown IDs and quotes that do not appear verbatim in the cited passage, even if the quote appears in another passage. Matching is case- and whitespace-sensitive and does not establish semantic support. A single-quote form is also available.',
    intro: '整理文献引用材料时，可以先检查证据 ID 是否存在、引文是否确实来自给定片段、人工支持标签与审核者是否齐全。TaskEvidence Lab 1.2.0 对给定记录做结构和精确字符串检查，不替代论文真实性或语义支持判断。',
    sections: [
      ['按来源 ID 批量核对', ['在页面表单中按 ID 提供原文；每条引文填引用所标注的来源 ID 并粘贴引文。一次提交后按引文行号标出缺少 ID、ID 不存在、引文不在所指原文或逐字匹配。来源 ID 重复时须先修正。', '文本留在浏览器。不需要 JSON；逐字匹配不代表论点得到支持。表单不会生成论点、人工支持标签或审核者。']],
      ['核对一段引文', ['点开本页的表单，粘贴这条引文实际指向的原文和待核对的引文。文本在浏览器本地处理，无需手写 JSON。结果区分逐字匹配、不匹配和缺少原文或引文。', '逐字匹配只表示给定原文包含这段引文；不会生成支持标签或审核者。仅用这两个字段时，逐字匹配的完整记录仍为 needs_evidence。已有人工审核信息时，可以继续用下方说明中的 JSON 记录。']],
      ['用 Go 批量查错引：原文里有这句话，却标错了来源', [
        '把按 ID 保存的原文和每条引文的 SourceID、Text 传给 evidence.CheckQuotes(sources, quotes)。函数按输入顺序返回结果，只在指定来源中逐字查找。',
        'quote_test.go 中，a 是“Five tasks.”，b 是“Two tasks.”。同一个“Five”标为 a 得 needs_evidence（逐字匹配，语义待审），标为 b 得 fail（citation.quote_mismatch），标为不存在的 x 得 fail（citation.unknown_evidence）。',
        '在空目录中用 Go 1.22 或更高版本运行，无需 Node.js。PASS 表示示例输出与预期一致。',
        'git clone --depth 1 --branch v1.4.0 https://github.com/guess-guess-who-i-am/task-evidence-lab.git',
        'go -C task-evidence-lab test -count=1 -v -run ExampleCheckQuotes'
      ]],
      ['需要什么输入', ['使用 kind=citation、schemaVersion=1、synthetic 布尔值和 record。record.evidence 是含唯一 id 与 text 的数组。record.claims 每项含 id、statement、evidenceId、quote、supportLabel、reviewer。', 'supportLabel 由人填写 supported、unsupported 或 uncertain。text 是用户给定证据，reviewer 是用户给定记录；工具不联网核实原文或审核者身份。']],
      ['怎样判断', ['evidenceId 必须指向给定 evidence；quote 必须是对应 text 的精确连续子串，区分大小写与空白。不存在的证据 ID、错引片段或 unsupported 标签为 fail。 同一引文即使出现在另一份原文，也不能替代所引用的来源。点开下方样例：E1 写 20，E2 写 100；把“100 tasks”引为 E1 会得到 citation.quote_mismatch。只把 evidenceId 改为 E2，再点检查记录，样例通过记录规则；预置的人工标签不随之得到验证。', '缺标签、缺审核者或 uncertain 标签为 needs_evidence。字段齐全、引文匹配且人工填写 supported 时得到记录规则 pass；未知字段、错误类型等按 schema 拒绝。']],
      ['适用范围与反例', ['适合在人工审稿前发现缺失来源、错粘引文和未审核的记录。它提供逐项检查报告，保留 limits，方便继续人工核对。', '即使 statement 与原文相反，只要精确引文存在并被人标为 supported，仍可能通过结构规则。工具未判断语义蕴含、研究结论、论文真伪或因果关系，不能称为自动事实核查。']]
    ],
    examples: ['citation-wrong-quote', 'citation-missing-label']
  }
];

export const QUOTE_GUIDE_EN = {
  slug: 'citation-support-records-en',
  title: 'Check quotes by source ID: browser form or CSV in Go',
  description: 'Paste excerpts and quotes into the browser form, or use Go to compare two CSV files and find lines with unknown source IDs or quotes missing from the cited text.',
  intro: 'Enter source IDs and paste excerpts and quotations in the browser form. For two CSV files, use Go to read the sources and quotations directly. It reports the line of each unknown ID or quotation that does not appear verbatim in the cited source.',
  steps: [
    'Under Source excerpts, enter a unique Source ID and the full Source text for each excerpt. Click Add source for each additional excerpt.',
    'Under Quotations to check, fill Cited source ID and Quotation text for each quotation. Use the ID printed in the report. Paste the text exactly, without adding quotation marks unless they are part of the excerpt. Click Add quotation for each additional row.',
    'Click Check all quotations. Read the numbered results under Full record. The row numbers correspond to the quotation rows you entered.'
  ],
  sources: [
    ['S1', 'The pilot processed 20 records.'],
    ['S2', 'The second run processed 100 records.']
  ],
  cases: [
    ['S2', 'processed 100 records', 'Verbatim match; human review still required.'],
    ['S9', 'processed 100 records', 'Unknown source ID: no excerpt was supplied as S9.'],
    ['S1', 'processed 100 records', 'The quotation is absent from the cited excerpt. It appears in S2, which does not make it a match for S1.']
  ]
};
