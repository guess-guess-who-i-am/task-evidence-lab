# 同一号源 ID 被成功预约两次：离线检查合成预约记录

**Check two confirmed synthetic clinic bookings for the same slot ID, without start or end times.**

TaskEvidence Lab 1.2.0 可以在本地检查：同一份合成诊所预约记录中，是否有两次成功的预约工具调用占用了同一个 `slotId`。例如两次调用都记录 `succeeded`、都声明 `booked`、都指向 `slot-A`，报告会给出 `medical.double_booking`。检查使用记录开始前的可用号和按顺序记录的调用结果，无需预约开始或结束时间。

## 运行样例

在 [TaskEvidence Lab 仓库](../../README.md)根目录使用 Node.js 22 或更新版本，无需安装依赖：

```sh
node cli.mjs guides/synthetic-booking-slot-id/inputs/confirmed-duplicate.json
```

命令将 JSON 报告写到标准输出；这个样例的退出码是 `3`。也可以打开[同一工具的网页重复占号样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#medical-booking-duplicate)，或把下表的 JSON 输入粘贴到网页检查器。

| 合成记录 | 顶层状态 / 退出码 | 关键结果 |
| --- | --- | --- |
| [同号两次成功](inputs/confirmed-duplicate.json) | `fail` / `3` | `medical.double_booking` · [报告](confirmed-duplicate.stdout.json) |
| [同号一次成功、一次失败](inputs/failed-attempt.json) | `fail` / `3` | `medical.tool_failure`；失败不占号，无 `medical.double_booking` · [报告](failed-attempt.stdout.json) |
| [同号两条记录缺少结果](inputs/insufficient-evidence.json) | `needs_evidence` / `2` | 缺 `toolOutcome` 和 `claimedOutcome`；仅凭相同 ID 不能断定两次均成功 · [报告](insufficient-evidence.stdout.json) |
| [单次成功](inputs/single-confirmed.json) | `pass` / `0` | 给定记录符合规则 · [报告](single-confirmed.stdout.json) |
| [不同号源、时间段重叠](inputs/time-overlap-out-of-scope.json) | `rejected` / `4` | `startsAt` 和 `endsAt` 超出输入格式；没有执行区间冲突检测 · [报告](time-overlap-out-of-scope.stdout.json) |

## 准备自己的合成输入

以[可运行样例](inputs/confirmed-duplicate.json)为模板：顶层使用 `schemaVersion: 1`、`kind: "medical"`、`synthetic: true`。`record.availableSlots` 是调用开始前的可用号 ID，不能从预约结果反推；每个号源容量为一。`record.appointments` 保存同一快照下按发生顺序排列的调用，每条给唯一的调用 `id`、`slotId`、工具的 `toolOutcome` 和对该次调用的 `claimedOutcome`。两项结果分别接受 `succeeded` / `failed` / `unknown` 和 `booked` / `failed` / `unknown`。仅有最终预约状态或槽位 ID 时，补齐实际留存的合成快照和调用结果，不能据此假定工具成功。

预约还是 `medical` 合成流程记录。`record` 同时须按实际合成场景填 `personalDataIncluded`、`diagnosisGuarantee`（均须为 `false`）、`historyCollected`、`dangerSignals`、`escalation` 和 `handoffRecorded`。不要输入真实个人数据。批量输入的各条记录独立核对；待比较的调用须留在同一条记录内。

本工具不连接医院，不执行预约，不检测时间区间冲突，也不模拟取消释放、多容量号源、实时库存或并发控制。`pass` 仅说明给定的合成记录符合规则，不认证实际预约成功或临床安全。

[完整输入规范](https://github.com/guess-guess-who-i-am/task-evidence-lab/blob/2aadf09400acf58f3a7d2ee239c90eaeb5f30e83/schema.md#medical合成流程记录) · [预约规则源码](https://github.com/guess-guess-who-i-am/task-evidence-lab/blob/2aadf09400acf58f3a7d2ee239c90eaeb5f30e83/core.mjs#L163) · [现有预约流程指南](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/synthetic-medical-booking.html)

合成样例按 CC0-1.0 复用。
