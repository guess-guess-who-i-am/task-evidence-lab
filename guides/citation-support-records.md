# 按来源 ID 查错引：在浏览器或 Go 核对两份 CSV

选择来源和引文两份 CSV，在浏览器本地按来源 ID 逐字核对，按行定位未知来源和错引。也可粘贴文本或用 Go 读取 CSV。逐字匹配不代表原文支持论点。

Batch-check quotes against the supplied source passages by ID in a ready-to-use browser form, without JSON or uploading the text. The tool flags missing source IDs, unknown IDs and quotes that do not appear verbatim in the cited passage, even if the quote appears in another passage. Matching is case- and whitespace-sensitive and does not establish semantic support. A single-quote form is also available.

核心版本 1.2.0，站点修订 1.2.0-site.3。

整理文献引用材料时，可以先检查证据 ID 是否存在、引文是否确实来自给定片段、人工支持标签与审核者是否齐全。TaskEvidence Lab 1.2.0 对给定记录做结构和精确字符串检查，不替代论文真实性或语义支持判断。

[按来源 ID 批量核对引文](https://guess-guess-who-i-am.github.io/task-evidence-lab/#batch-quote)

[直接核对一段引文](https://guess-guess-who-i-am.github.io/task-evidence-lab/#single-quote)

[在浏览器选择两份 CSV](https://guess-guess-who-i-am.github.io/task-evidence-lab/index.html#batch-quote)。来源表用 `id,text`，引文表用 `source_id,quote`；各最多 100 行记录。文件不上传，逐字匹配仍须人工查看上下文。

## 用 Go 比对两份 CSV，定位错引行

把来源表（表头 id,text）和引文表（表头 source_id,quote）按顺序作为两个 io.Reader 传给 quotecheck.CheckCSV(sources, quotes)。Line 是引文记录的起始物理行号，表头算第 1 行，带引号的字段可以跨行。来源 ID 重复或 CSV 格式错误会中止导入。

原文 a 是“Five tasks.”，b 是“Two tasks.”。引文表的第 2 行 a,Five 逐字匹配，仍需人工判断语义（needs_evidence）；第 3 行 b,Five 标错来源（citation.quote_mismatch）；第 4 行 x,Five 的来源不存在（citation.unknown_evidence）。

[在线运行 quotecheck · ExampleCheckCSV (v1.5.0)](https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.5.0/quotecheck#example-CheckCSV) · [查看源码](https://github.com/guess-guess-who-i-am/task-evidence-lab/blob/v1.5.0/quotecheck/csv_test.go)

本地运行：在空目录中使用 Go 1.22+，无需 Node.js。PASS 只表示示例输出符合预期。

```sh
git clone --depth 1 --branch v1.5.0 https://github.com/guess-guess-who-i-am/task-evidence-lab.git
go -C task-evidence-lab test -count=1 -v -run '^ExampleCheckCSV$' ./quotecheck
```

## 按来源 ID 批量核对

在页面表单中按 ID 提供原文；每条引文填引用所标注的来源 ID 并粘贴引文。一次提交后按引文行号标出缺少 ID、ID 不存在、引文不在所指原文或逐字匹配。来源 ID 重复时须先修正。

文本留在浏览器。不需要 JSON；逐字匹配不代表论点得到支持。表单不会生成论点、人工支持标签或审核者。

## 核对一段引文

点开本页的表单，粘贴这条引文实际指向的原文和待核对的引文。文本在浏览器本地处理，无需手写 JSON。结果区分逐字匹配、不匹配和缺少原文或引文。

逐字匹配只表示给定原文包含这段引文；不会生成支持标签或审核者。仅用这两个字段时，逐字匹配的完整记录仍为 needs_evidence。已有人工审核信息时，可以继续用下方说明中的 JSON 记录。

## 用 Go 批量查错引：原文里有这句话，却标错了来源

把按 ID 保存的原文和每条引文的 SourceID、Text 传给 evidence.CheckQuotes(sources, quotes)。函数按输入顺序返回结果，只在指定来源中逐字查找。

quote_test.go 中，a 是“Five tasks.”，b 是“Two tasks.”。同一个“Five”标为 a 得 needs_evidence（逐字匹配，语义待审），标为 b 得 fail（citation.quote_mismatch），标为不存在的 x 得 fail（citation.unknown_evidence）。

在空目录中用 Go 1.22 或更高版本运行，无需 Node.js。PASS 表示示例输出与预期一致。

git clone --depth 1 --branch v1.4.0 https://github.com/guess-guess-who-i-am/task-evidence-lab.git

go -C task-evidence-lab test -count=1 -v -run ExampleCheckQuotes

## 需要什么输入

使用 kind=citation、schemaVersion=1、synthetic 布尔值和 record。record.evidence 是含唯一 id 与 text 的数组。record.claims 每项含 id、statement、evidenceId、quote、supportLabel、reviewer。

supportLabel 由人填写 supported、unsupported 或 uncertain。text 是用户给定证据，reviewer 是用户给定记录；工具不联网核实原文或审核者身份。

## 怎样判断

evidenceId 必须指向给定 evidence；quote 必须是对应 text 的精确连续子串，区分大小写与空白。不存在的证据 ID、错引片段或 unsupported 标签为 fail。 同一引文即使出现在另一份原文，也不能替代所引用的来源。点开下方样例：E1 写 20，E2 写 100；把“100 tasks”引为 E1 会得到 citation.quote_mismatch。只把 evidenceId 改为 E2，再点检查记录，样例通过记录规则；预置的人工标签不随之得到验证。

缺标签、缺审核者或 uncertain 标签为 needs_evidence。字段齐全、引文匹配且人工填写 supported 时得到记录规则 pass；未知字段、错误类型等按 schema 拒绝。

## 适用范围与反例

适合在人工审稿前发现缺失来源、错粘引文和未审核的记录。它提供逐项检查报告，保留 limits，方便继续人工核对。

即使 statement 与原文相反，只要精确引文存在并被人标为 supported，仍可能通过结构规则。工具未判断语义蕴含、研究结论、论文真伪或因果关系，不能称为自动事实核查。

Batch audit: put the two inputs below in one JSON array. Run node cli.mjs input.json or paste it in the browser. Rows are independent; keep all actions for one slot in the same record. 下面两份输入组成数组，逐条核对，按行号返回报告。实际计数：{"rejected":0,"fail":1,"needs_evidence":1,"pass":0}

[试跑跨任务批量样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#batch)

## 可复算的合成输入与报告

### 合成引用：引文出现在另一来源

[在工具中载入此样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#citation-wrong-quote)。预期记录状态 fail。

输入：

```json
{
  "schemaVersion": 1,
  "kind": "citation",
  "synthetic": true,
  "record": {
    "evidence": [
      {
        "id": "E1",
        "text": "Synthetic sample: 20 tasks."
      },
      {
        "id": "E2",
        "text": "Synthetic sample: 100 tasks."
      }
    ],
    "claims": [
      {
        "id": "C1",
        "statement": "合成样本100个任务。",
        "evidenceId": "E1",
        "quote": "100 tasks",
        "supportLabel": "supported",
        "reviewer": "synthetic-reviewer-A"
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
      "code": "citation.quote_mismatch",
      "status": "fail",
      "message": "引文不是给定原文的精确连续子串。"
    },
    {
      "code": "citation.boundary",
      "status": "pass",
      "message": "精确子串匹配不是语义支持判断；人工标签仅按输入记录保留，未认证其真实性。"
    }
  ],
  "limits": [
    "仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。",
    "pass 仅表示输入记录符合本工具规则，不代表真实任务成功。",
    "仅核对给定证据ID、精确引文及人工支持标签；不自动判断论文真伪、来源真实性或语义蕴含，人工标签也未独立复核。"
  ]
}
```

### 合成引用：缺人工支持标签

[在工具中载入此样例](https://guess-guess-who-i-am.github.io/task-evidence-lab/#citation-missing-label)。预期记录状态 needs_evidence。

输入：

```json
{
  "schemaVersion": 1,
  "kind": "citation",
  "synthetic": true,
  "record": {
    "evidence": [
      {
        "id": "E1",
        "text": "Synthetic sample: 20 tasks."
      }
    ],
    "claims": [
      {
        "id": "C1",
        "statement": "合成样本20个任务。",
        "evidenceId": "E1",
        "quote": "20 tasks",
        "reviewer": "synthetic-reviewer-A"
      }
    ]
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
      "code": "record.claims[0].supportLabel.missing",
      "status": "needs_evidence",
      "message": "record.claims[0].supportLabel 缺失。"
    },
    {
      "code": "citation.boundary",
      "status": "pass",
      "message": "精确子串匹配不是语义支持判断；人工标签仅按输入记录保留，未认证其真实性。"
    }
  ],
  "limits": [
    "仅核对用户给定记录；未独立执行程序、访问来源、认证记录或验证事实。",
    "pass 仅表示输入记录符合本工具规则，不代表真实任务成功。",
    "仅核对给定证据ID、精确引文及人工支持标签；不自动判断论文真伪、来源真实性或语义蕴含，人工标签也未独立复核。"
  ]
}
```

## 字段、源码与其他用途

[运行工具](https://guess-guess-who-i-am.github.io/task-evidence-lab/) · [完整字段说明](https://guess-guess-who-i-am.github.io/task-evidence-lab/schema.md) · [公开仓库](https://github.com/guess-guess-who-i-am/task-evidence-lab) · [README](https://guess-guess-who-i-am.github.io/task-evidence-lab/README.md) · [网站地图](https://guess-guess-who-i-am.github.io/task-evidence-lab/sitemap.xml)

[Agent 代码修复测试证据核验：日志摘要与成功声明核对](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/code-test-records.html) · [医疗 Agent 合成预约流程核验：号源、重复占号与失败误报](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/synthetic-medical-booking.html) · [科研 Agent 文献引用证据核验：证据 ID、精确引文与人工标签](https://guess-guess-who-i-am.github.io/task-evidence-lab/guides/citation-support-records.html)
