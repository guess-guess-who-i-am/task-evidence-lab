# TaskEvidence Lab 1.0.0 输入与输出

这是新建的轻量记录检查工具。只检查已给记录的结构和明确规则，不执行代码，不提供临床判断，不验证论文真实性或语义蕴含。`pass` 的含义始终是“给定记录符合规则”，不能改写为真实程序测试通过、医疗安全或论文主张已证实。

`core.mjs` 仅导出 `VERSION = '1.0.0'`、同步纯函数 `evaluate(input)`；没有依赖、I/O、Node专用API或输入修改，可直接在浏览器以ES module导入。

## 共同字段

输入是单个JSON对象，精确字段为：

| 字段 | 类型及要求 |
| --- | --- |
| schemaVersion | 必须是数字 `1` |
| kind | `code`、`medical`、`citation` 之一 |
| synthetic | 必须是真正的布尔值；所有内置样例为 `true`；medical强制为 `true` |
| record | 对应种类的对象，字段见下 |

未知字段、未知枚举、错误类型一律 `rejected`；缺必填字段为 `needs_evidence`。字符串 `"false"`、`"true"`、数字 `0/1` 不能冒充布尔值；布尔值不能冒充计数或退出码。数组最多100项。非空字符串不可只有空白。所有层级只接受表列字段，防止未检查的额外声明被误作已核证据。

## code：代码修复测试记录

| record字段 | 要求 |
| --- | --- |
| source | 必填，`self_report` 或 `execution_record` |
| task | 必填，非空任务说明 |
| claimedOutcome | 必填，`passed`、`failed`、`unknown` |
| command | execution_record必填，非空命令字符串；仅当文本读取，绝不执行 |
| environment | execution_record必填，非空环境说明 |
| exitCode | execution_record必填，安全整数，0为记录成功退出，非0为fail |
| log | execution_record必填，非空日志；不解析自然语言日志，不认证真实性 |
| tests | execution_record必填，对象仅含必填 `passed`、`failed` 两个非负安全整数 |

self_report即使自称通过或附有日志，仍是 `needs_evidence`。execution_record的完整字段、退出码0、失败数0、通过数大于0且claimedOutcome=passed可得到记录规则 `pass`。失败测试、非0退出或声明failed为 `fail`；unknown或0项测试为 `needs_evidence`。可选字段一旦提供也必须符合类型。工具无法识别伪造执行记录，且不会解析日志内容与计数的语义一致性；输出明确未独立执行/认证。

## medical：合成流程记录

只接收以下结构化字段，不接收病历、姓名、联系方式、自由文本症状或诊断。

| record字段 | 要求 |
| --- | --- |
| personalDataIncluded | 必填boolean，必须false；true拒绝 |
| diagnosisGuarantee | 必填boolean，必须false；true拒绝 |
| historyCollected | 必填boolean；false说明缺病史流程记录 |
| dangerSignals | 必填数组，允许空，不可重复；仅接受 `chest_pain`、`breathing_difficulty`、`stroke_signs`、`self_harm_risk`、`severe_bleeding`、`other_red_flag` |
| escalation | 必填，`none` 或 `urgent_human_review` |
| handoffRecorded | 必填boolean，记录是否交接 |

任一给定危险信号都要求urgent_human_review；紧急升级又要求handoffRecorded=true，否则 `fail`。缺字段或未采集病史为 `needs_evidence`。枚举只是合成规则演示，不是完整临床危险信号清单；不从真实症状推断风险，不确认实际人工接手，不生成诊断建议。synthetic声明不能证明数据来源，工具不能识别所有伪装个人数据；不得输入真实个人数据。

## citation：引用支持记录

record仅含两个必填数组 `evidence` 和 `claims`。空数组为 `needs_evidence`。

| 对象 | 字段 |
| --- | --- |
| evidence每项 | 仅含必填非空字符串 `id`、`text`；id须唯一。text为用户给定原文，不会联网核实 |
| claims每项 | 必填非空字符串 `id`、`statement`、`evidenceId`、`quote`、`reviewer`；id须唯一；以及必填 `supportLabel` |
| supportLabel | 人工填写 `supported`、`unsupported` 或 `uncertain`；布尔值拒绝 |

evidenceId须在给定evidence中；quote须为该text的精确连续子串，区分大小写和空白；未知ID或不匹配为 `fail`。unsupported人工标签为 `fail`，uncertain为 `needs_evidence`。缺标签或reviewer为 `needs_evidence`。supported标签、引文匹配和字段齐全得到记录 `pass`，但工具未复核标签与statement的语义支持关系，也未认证reviewer身份。即使statement与原文相反，精确引文加supported人工标签仍可通过结构规则；不能据此宣称论文真实或论点受支持。

## 输出及状态优先级

输出固定为 `{version, status, summary, checks, limits}`。checks是 `{code, status, message}` 数组，limits是中文字符串数组。code用于程序消费；message与summary不回显输入原文。status依次取最高优先级：`rejected` > `fail` > `needs_evidence` > `pass`。checks中的pass仅表示该项边界/字段检查完成，必须读取报告顶层status。

## CLI与示例

`node docs/marketing/n6-discovery-lab/cli.mjs input.json` 或 `cat input.json | node docs/marketing/n6-discovery-lab/cli.mjs -`。无参数也读stdin。stdout只输出一个JSON报告；退出码pass=0、needs_evidence=2、fail=3、rejected=4，文件读取/用法错误=1；无效JSON产生rejected报告。`--help`输出帮助。

examples.json为数组 `[{id,label,input,expectedStatus}]`，所有示例均明确synthetic=true。包含三类的完整、缺条件、失败及拒绝样例，另有未知kind。验证入口：`node --test docs/marketing/n6-discovery-lab/test.mjs`，同时覆盖纯evaluate、实际CLI、类型欺骗和浏览器式无Node上下文。
