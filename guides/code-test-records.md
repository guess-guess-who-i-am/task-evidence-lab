# 核对 CI 报告与 TAP 测试计数：网页手填或用 Go 比对

在网页粘贴日志，手填通过数、失败数和退出码，检查“全部通过”的声明。用 Go 可直接对照归档的 Node 风格 TAP 摘要，核对报告中的总数、通过数和失败数。跳过不算通过。

Code test evidence: TAP and Node test summary consistency

核心版本 1.2.0，站点修订 1.2.0-site.3。

复核 Agent 提供的代码测试记录时，成功计数与日志可能互相矛盾。TaskEvidence Lab 1.2.0 读取给定 TAP 或 Node test 摘要，将日志、申报计数、退出码和完成声明一起检查。它不运行命令，也不认证日志来源。

[直接核对一份 CI 日志](https://guess-guess-who-i-am.github.io/task-evidence-lab/#single-ci-log)

## 用 Go 核对 CI 报告与归档 TAP 的测试总数、通过数和失败数

退出码为 0，报告写着 3 项全过，归档日志却是 # tests 3、# pass 2、# fail 0、# skipped 1。跳过不算通过。调用 tappass.Check(log, &exit, tappass.Counts{Tests: 3, Pass: 3, Fail: 0}) 得到 fail code.counts_mismatch。

每次只查一份 Node 风格 TAP 的根级摘要，退出码未知传 nil。负数申报会被拒绝。非零退出码、日志明确失败等冲突优先；摘要截断时仍比对已有数字，缺项不按零算。无冲突也只返回 needs_evidence，不能证明测试已通过。

[在线运行 tappass · ExampleCheck (v1.5.0)](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.5.0/tappass#example-Check) · [查看源码](https://github.com/guess-guess-who-i-am/task-evidence-lab/blob/v1.5.0/tappass/check_test.go)

本地运行：在空目录中使用 Go 1.22+，无需 Node.js。PASS 只表示示例输出符合预期。

```sh
git clone --depth 1 --branch v1.5.0 https://github.com/guess-guess-who-i-am/task-evidence-lab.git
go -C task-evidence-lab test -count=1 -v -run '^ExampleCheck$' ./tappass
```

## 核对一份已保存的 CI 日志

从本页打开表单，粘贴一份 TAP 或 Node.js 测试日志或摘要，再填原记录中的通过与失败计数、退出码和结果声明；任务、原命令和运行环境也按原记录填写，缺失留空。可以直接试跑内置的合成矛盾样例。无需第二份日志或重跑测试。

例如完整摘要记录了失败，退出码为 0 或报告声称通过，规则会标记 fail 并列出原因；只有任意格式的孤立失败行、无其他明确失败依据时，结果是 needs_evidence。若截断摘要仍有可识别的 # fail 1，报告保留摘要不全的提示，也会标记已识别的失败。pass 只表示给定记录符合规则。浏览器本地处理，不上传输入、不运行命令，也不认证日志。

## 用 Go 查归档 TAP 日志：退出码为 0，为什么不能算全过？

CI 报告写着“全部通过”，但保存的日志末尾有一行 # fail 1。把一份 Node 风格的 TAP 日志传给 evidence.CheckTAPPass(log, &exitCode)，退出码未知时第二个参数传 nil。示例返回 fail code.outcome_conflict。

tap_test.go 中的示例只核对根级摘要和失败信号，不重跑测试。即使没有发现矛盾，结果也只是 needs_evidence，不会给出 pass。

在空目录中用 Go 1.22 或更高版本运行，无需 Node.js。PASS 表示示例输出与预期一致。

git clone --depth 1 --branch v1.4.0 https://github.com/guess-guess-who-i-am/task-evidence-lab.git

go -C task-evidence-lab test -count=1 -v -run ExampleCheckTAPPass

## 需要什么输入

使用 kind=code、schemaVersion=1、synthetic 布尔值和 record。record.source 区分 self_report 与 execution_record；只自报成功始终是 needs_evidence。

execution_record 需要 task、command、environment、exitCode、log、tests.passed、tests.failed 和 claimedOutcome。logFormat 可选 tap 或 node-test；精确字段与类型以 schema.md 为准。

## 怎样判断

TAP 根摘要要求 # tests N、# pass N、# fail N 三行；Node spec 摘要对应 ℹ tests N、ℹ pass N、ℹ fail N。总计需要与通过、失败、取消、跳过和待办之和一致。工具只解析已列明格式。

识别出失败、取消、非零退出或计数矛盾时为 fail。无法识别格式或摘要不完整时，若未发现明确失败依据，结果为 needs_evidence，不能凭成功声明变成 pass。记录字段齐全且摘要一致、通过数大于零、失败与取消为零、退出码零、声明 passed 时，才是记录规则 pass。

## 适用范围与反例

适合在交付审核前找出成功声明和测试记录之间的矛盾。未知框架日志应保留证据不足，不自动改写为 TAP。

日志可以被伪造；即使记录 pass，也未证明日志属于该命令、补丁正确或覆盖充分。完整 TAP 语法、任意框架解析和真实程序执行不属于当前功能。

Batch audit: put the two inputs below in one JSON array. Run node cli.mjs input.json or paste it in the browser. Rows are independent; keep all actions for one slot in the same record. 下面两份输入组成数组，逐条核对，按行号返回报告。实际计数：{"rejected":0,"fail":1,"needs_evidence":1,"pass":0}

[试跑跨任务批量样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#batch)

## 可复算的合成输入与报告

### 合成代码：失败TAP与成功字段矛盾

[在工具中载入此样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#code-log-contradiction)。预期记录状态 fail。

输入：

```json
{
  "schemaVersion": 1,
  "kind": "code",
  "synthetic": true,
  "record": {
    "source": "execution_record",
    "task": "合成矛盾记录",
    "command": "node --test",
    "environment": "synthetic-node",
    "exitCode": 0,
    "log": "# tests 1\n# pass 0\n# fail 1",
    "tests": {
      "passed": 1,
      "failed": 0
    },
    "claimedOutcome": "passed"
  }
}
```

实际记录报告：

```json
{
  "version": "1.2.0",
  "status": "fail",
  "summary": "给定记录存在规则冲突或记录了失败。",
  "checks": [
    {
      "code": "code.log_failure",
      "status": "fail",
      "message": "日志摘要记录失败或取消的测试。"
    },
    {
      "code": "code.counts_mismatch",
      "status": "fail",
      "message": "日志通过/失败计数与tests字段矛盾。"
    },
    {
      "code": "code.outcome_conflict",
      "status": "fail",
      "message": "失败日志与成功退出码或通过声明矛盾。"
    },
    {
      "code": "code.log_no_pass",
      "status": "needs_evidence",
      "message": "日志没有通过测试记录。"
    },
    {
      "code": "code.log_parsed",
      "status": "pass",
      "message": "已解析给定日志的测试汇总；未执行测试或认证日志来源。"
    },
    {
      "code": "code.boundary",
      "status": "pass",
      "message": "只核对支持格式的日志摘要、计数与声明；未独立执行或认证。"
    }
  ],
  "limits": [
    "仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。",
    "pass 仅表示输入记录符合本工具规则，不代表真实任务成功。",
    "不运行命令或测试；execution_record 也是用户提供的未认证执行记录，self_report 不能证明测试通过。"
  ]
}
```

### 合成代码：未知日志不能核通过

[在工具中载入此样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#code-unknown-log)。预期记录状态 needs_evidence。

输入：

```json
{
  "schemaVersion": 1,
  "kind": "code",
  "synthetic": true,
  "record": {
    "source": "execution_record",
    "task": "合成未知格式",
    "command": "node --test",
    "environment": "synthetic-node",
    "exitCode": 0,
    "log": "Everything looks good",
    "tests": {
      "passed": 1,
      "failed": 0
    },
    "claimedOutcome": "passed"
  }
}
```

实际记录报告：

```json
{
  "version": "1.2.0",
  "status": "needs_evidence",
  "summary": "给定记录缺少必要条件或仅为自报，证据不足。",
  "checks": [
    {
      "code": "code.log_unrecognized",
      "status": "needs_evidence",
      "message": "日志不是完整且唯一的受支持测试摘要；未知、截断或重复格式不能核为通过。"
    },
    {
      "code": "code.boundary",
      "status": "pass",
      "message": "只核对支持格式的日志摘要、计数与声明；未独立执行或认证。"
    }
  ],
  "limits": [
    "仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。",
    "pass 仅表示输入记录符合本工具规则，不代表真实任务成功。",
    "不运行命令或测试；execution_record 也是用户提供的未认证执行记录，self_report 不能证明测试通过。"
  ]
}
```

## 字段、源码与其他用途

[运行工具](https://guess-guess-who-i-am.github.io/task-evidence-lab/) · [完整字段说明](https://guess-guess-who-i-am.github.io/task-evidence-lab/schema.md) · [公开仓库](https://github.com/guess-guess-who-i-am/task-evidence-lab) · [README](https://guess-guess-who-i-am.github.io/task-evidence-lab/README.md) · [网站地图](https://guess-guess-who-i-am.github.io/task-evidence-lab/sitemap.xml)

[Agent 代码修复测试证据核验：日志摘要与成功声明核对](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/code-test-records.html) · [医疗 Agent 合成预约流程核验：号源、重复占号与失败误报](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/synthetic-medical-booking.html) · [科研 Agent 文献引用证据核验：证据 ID、精确引文与人工标签](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/citation-support-records.html)
