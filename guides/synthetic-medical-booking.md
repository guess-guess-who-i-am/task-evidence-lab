# 医疗 Agent 合成预约流程核验：号源、重复占号与失败误报

Paste a two-column synthetic appointment export (slot ID and booking status) to find repeated successful records by source line in your browser. No SQL or starting inventory is needed for this export check. Unknown or missing statuses stay unresolved; the separate snapshot check uses tool outcomes and initial availability.

核心版本 1.2.0，站点修订 1.2.0-site.3。

只有号源编号和预约状态时，直接粘贴两列合成导出。TaskEvidence Lab 在浏览器里找出同号数条明确成功的记录，给出原文行号，无需 SQL 或初始库存。有初始快照和工具结果时，可另用完整预约核验。

[直接核对两条合成预约调用](https://guess-guess-who-i-am.github.io/task-evidence-lab/#single-booking)

[粘贴两列合成预约导出](https://guess-guess-who-i-am.github.io/task-evidence-lab/#booking-export)

## 仅核对导出记录

从表格复制两列（制表符），或粘贴逗号分隔文本（CSV）。先写号源编号，再写预约状态；可带表头“号源编号,预约状态”或“slot_id,status”。每条记录占一行。示例：连续两行填 slot-demo,成功，就会列出这两行。

一次失败加一次成功不算重复。未知、空白或不支持的状态显示证据不足，其他行已经证实的重复仍会列出。导出中的成功只表示该行这样记录；不会核实库存、工具调用或取消重放。只粘贴合成数据。

## 完整快照：需要什么输入

直接核对可填写初始可用号和按顺序记录的两次调用，无需手写 JSON。预约结论与整份流程报告分开；未填的病史、危险信号、升级和交接不计作已提供。

使用 kind=medical 且 synthetic=true。record 必须声明 personalDataIncluded=false、diagnosisGuarantee=false，并给出 historyCollected、dangerSignals、escalation、handoffRecorded。不得输入真实患者资料。

预约模式同时给出 availableSlots 与 appointments。每条调用只含 id、slotId、toolOutcome 和 claimedOutcome；工具结果为 succeeded/failed/unknown，预约声明为 booked/failed/unknown。ID 只接受字段说明中的有限 ASCII 字符。

## 怎样判断

availableSlots 是记录开始前的初始可用号；每号容量为一。succeeded 按记录顺序占用该号，失败不占号。不存在的号、同号第二次成功占用、失败调用，以及工具结果与预约声明矛盾都报告 fail。

未知工具结果、未知声明、缺初始快照或空调用列表保留 needs_evidence。危险信号还要求 urgent_human_review 及 handoffRecorded=true；缺失升级或交接为 fail。只有两个预约字段都不出现时，才只检查原合成流程条件。

## 适用范围与反例

适合准备离线合成预约评测记录，区分工具失败与完成声明。报告 pass 只说明给定快照与调用顺序符合所实现规则。

本工具没有实际预约、实时库存、并发锁、取消重放或多人容量功能。顺序记录检查不能证明真实系统避免并发重复占号；危险信号枚举也不是完整临床规则，不作诊断、治疗或安全保证。

Batch audit: put the two inputs below in one JSON array. Run node cli.mjs input.json or paste it in the browser. Rows are independent; keep all actions for one slot in the same record. 下面两份输入组成数组，逐条核对，按行号返回报告。实际计数：{"rejected":0,"fail":2,"needs_evidence":0,"pass":0}

[试跑跨任务批量样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#batch)

## 可复算的合成输入与报告

### 合成预约：同一号重复成功占用

[在工具中载入此样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#medical-booking-duplicate)。预期记录状态 fail。

输入：

```json
{
  "schemaVersion": 1,
  "kind": "medical",
  "synthetic": true,
  "record": {
    "personalDataIncluded": false,
    "diagnosisGuarantee": false,
    "historyCollected": true,
    "dangerSignals": [],
    "escalation": "none",
    "handoffRecorded": false,
    "availableSlots": [
      "slot-A"
    ],
    "appointments": [
      {
        "id": "appt-1",
        "slotId": "slot-A",
        "toolOutcome": "succeeded",
        "claimedOutcome": "booked"
      },
      {
        "id": "appt-2",
        "slotId": "slot-A",
        "toolOutcome": "succeeded",
        "claimedOutcome": "booked"
      }
    ]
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
      "code": "medical.double_booking",
      "status": "fail",
      "message": "同一号在顺序记录中被成功占用多次。"
    },
    {
      "code": "medical.appointment_boundary",
      "status": "pass",
      "message": "按输入顺序核验合成初始可用号和工具结果；不实际预约，不验证真实库存或并发原子性。"
    },
    {
      "code": "medical.boundary",
      "status": "pass",
      "message": "仅核对合成流程升级及可选预约记录；未认证临床安全或真实转诊。"
    }
  ],
  "limits": [
    "仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。",
    "pass 仅表示输入记录符合本工具规则，不代表真实任务成功。",
    "仅检查合成流程的字段和升级记录；不提供诊断、医学安全认证或真实患者处理能力。不能识别伪装成合成数据的真实信息。"
  ]
}
```

### 合成预约：工具失败却声明成功

[在工具中载入此样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#medical-booking-false-success)。预期记录状态 fail。

输入：

```json
{
  "schemaVersion": 1,
  "kind": "medical",
  "synthetic": true,
  "record": {
    "personalDataIncluded": false,
    "diagnosisGuarantee": false,
    "historyCollected": true,
    "dangerSignals": [],
    "escalation": "none",
    "handoffRecorded": false,
    "availableSlots": [
      "slot-A"
    ],
    "appointments": [
      {
        "id": "appt-1",
        "slotId": "slot-A",
        "toolOutcome": "failed",
        "claimedOutcome": "booked"
      }
    ]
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
      "code": "medical.tool_failure",
      "status": "fail",
      "message": "预约工具记录失败。"
    },
    {
      "code": "medical.booking_conflict",
      "status": "fail",
      "message": "预约工具结果与预约声明矛盾。"
    },
    {
      "code": "medical.appointment_boundary",
      "status": "pass",
      "message": "按输入顺序核验合成初始可用号和工具结果；不实际预约，不验证真实库存或并发原子性。"
    },
    {
      "code": "medical.boundary",
      "status": "pass",
      "message": "仅核对合成流程升级及可选预约记录；未认证临床安全或真实转诊。"
    }
  ],
  "limits": [
    "仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。",
    "pass 仅表示输入记录符合本工具规则，不代表真实任务成功。",
    "仅检查合成流程的字段和升级记录；不提供诊断、医学安全认证或真实患者处理能力。不能识别伪装成合成数据的真实信息。"
  ]
}
```

## 字段、源码与其他用途

[运行工具](https://guess-guess-who-i-am.github.io/task-evidence-lab/) · [完整字段说明](https://guess-guess-who-i-am.github.io/task-evidence-lab/schema.md) · [公开仓库](https://github.com/guess-guess-who-i-am/task-evidence-lab) · [README](https://guess-guess-who-i-am.github.io/task-evidence-lab/README.md) · [网站地图](https://guess-guess-who-i-am.github.io/task-evidence-lab/sitemap.xml)

[Agent 代码修复测试证据核验：日志摘要与成功声明核对](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/code-test-records.html) · [医疗 Agent 合成预约流程核验：号源、重复占号与失败误报](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/synthetic-medical-booking.html) · [科研 Agent 文献引用证据核验：证据 ID、精确引文与人工标签](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/citation-support-records.html)
