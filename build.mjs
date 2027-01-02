import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {VERSION} from './core.mjs';
import {evaluate} from './core.mjs';
import {SITE_REVISION, BASE_URL, REPOSITORY, SITE_SCOPE, GUIDES, QUOTE_GUIDE_EN, CI_GUIDE_EN, BOOKING_GUIDE_EN} from './site-content.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const names=['core.mjs','tap.mjs','cli.mjs','examples.json','schema.md','test.mjs','build.mjs','page.html','README.md','LICENSE','site-content.mjs'];
const csvAssets=['vendor/csv-parse-6.1.0.mjs','vendor/csv-parse-6.1.0.LICENSE'];
names.push('batch.json','package.json',...csvAssets);
const source=Object.fromEntries(await Promise.all(names.map(async name=>[name,await readFile(path.join(root,name),'utf8')])));
const encode=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const core=(source['core.mjs']+'\n'+source['tap.mjs'].replace(/^import .* from '\.\/core\.mjs';$/m,'')).replace(/\bexport\s+(?=(?:const|function)\b)/g,'');
const replacements={VERSION,CORE:core,EXAMPLES:encode(JSON.parse(source['examples.json'])),BUNDLE:encode(source),SCHEMA:encode(source['schema.md'])};
// A single pass prevents matching placeholders inside the embedded source bundle.
const html=source['page.html'].replaceAll('{{VERSION}}',VERSION).replaceAll('{{SITE_REVISION}}',SITE_REVISION).replace(/\/\*(CORE|EXAMPLES|BUNDLE|SCHEMA)\*\//g,(_,key)=>replacements[key]);
new vm.Script(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]);
await mkdir(path.join(root,'dist'),{recursive:true});
await writeFile(path.join(root,'dist/index.html'),html);
await mkdir(path.join(root,'dist/vendor'),{recursive:true});
await Promise.all(csvAssets.map(name=>writeFile(path.join(root,'dist',name),source[name])));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const link=(url,label)=>`<a href="${esc(url)}">${esc(label)}</a>`;
const navigation=`<nav>${link(BASE_URL,'运行工具')} · ${link(BASE_URL+'readme.html','使用说明')} · ${GUIDES.map(g=>link(BASE_URL+'guides/'+g.slug+'.html',g.title)).join(' · ')} · ${link(REPOSITORY,'公开仓库')} · ${link(BASE_URL+'sitemap.xml','网站地图')}</nav>`;
const documentPage=(title,relative,body,{lang='zh-CN',description,alternates='',nav=navigation,about}={})=>`<!doctype html>\n<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}${lang==='en'?'':' | Agent 任务证据核验工具'} | TaskEvidence Lab</title><meta name="description" content="${esc(description??`${title}：TaskEvidence Lab 开源 Agent 任务证据核验工具的可复算说明、输入边界与实际报告。`)}"><meta name="application-version" content="${esc(VERSION)}"><link rel="canonical" href="${BASE_URL+relative}">${alternates}<meta name="robots" content="index,follow"><meta property="og:title" content="${esc(title)} | TaskEvidence Lab"><meta property="og:type" content="article"><script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'TechArticle','headline':title,'about':about??(lang==='en'?'Verbatim quotation checks':'Agent 任务证据核验'),'version':VERSION,'url':BASE_URL+relative,'isPartOf':{'@type':'SoftwareApplication','name':'TaskEvidence Lab','version':VERSION,'url':BASE_URL,'codeRepository':REPOSITORY}})}</script><style>body{max-width:900px;margin:auto;padding:24px;font:16px/1.7 system-ui,sans-serif;color:#18252e}nav{line-height:2}a{color:#126342}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f4f6f5;padding:16px}h1{line-height:1.3}</style></head><body>${nav}<main><h1>${esc(title)}</h1>${body}</main><footer>${lang==='en'?`TaskEvidence Lab · Version ${VERSION}`:`Agent 任务证据核验工具 · 核心版本 ${VERSION} · 站点修订 ${SITE_REVISION}<br>${esc(SITE_SCOPE)}`}</footer></body></html>\n`;
await mkdir(path.join(root,'dist/guides'),{recursive:true});
const examples=JSON.parse(source['examples.json']);
const enCiPath=`guides/${CI_GUIDE_EN.slug}.html`;
const actionGuidePath='guides/github-actions-evidence-files.html';
const actionGuideTitle='Check archived TAP counts and quotation CSVs in GitHub Actions';
const actionGuideLink=link(path.basename(actionGuidePath),'Copy the complete workflow and sample inputs');
const comparisonPath='guides/compare-tap-counts-and-csv-quotes.html';
const comparisonTitle='Check archived TAP counts and CSV quotations by source ID';
const comparisonLink=link(path.basename(comparisonPath),'Compare tools and run both examples');
const ciGuide=GUIDES.find(g=>g.slug==='code-test-records');
const ciAlternates=[['en',enCiPath],['zh-CN',`guides/${ciGuide.slug}.html`]].map(([lang,relative])=>`<link rel="alternate" hreflang="${lang}" href="${BASE_URL+relative}">`).join('');
const quoteGuide=GUIDES.find(guide=>guide.slug==='citation-support-records');
const enQuotePath=`guides/${QUOTE_GUIDE_EN.slug}.html`;
const zhQuotePath=`guides/${quoteGuide.slug}.html`;
const quoteAlternates=[['en',enQuotePath],['zh-CN',zhQuotePath]].map(([lang,relative])=>
  `<link rel="alternate" hreflang="${lang}" href="${BASE_URL+relative}">`).join('');
const bookingGuide=GUIDES.find(g=>g.slug==='synthetic-medical-booking');
const csvCheck={
  pkg:'quotecheck', example:'ExampleCheckCSV', file:'csv_test.go',
  zh:['用 Go 比对两份 CSV，定位错引行',
    '把来源表（表头 id,text）和引文表（表头 source_id,quote）按顺序作为两个 io.Reader 传给 quotecheck.CheckCSV(sources, quotes)。Line 是引文记录的起始物理行号，表头算第 1 行，带引号的字段可以跨行。来源 ID 重复或 CSV 格式错误会中止导入。',
    '原文 a 是“Five tasks.”，b 是“Two tasks.”。引文表的第 2 行 a,Five 逐字匹配，仍需人工判断语义（needs_evidence）；第 3 行 b,Five 标错来源（citation.quote_mismatch）；第 4 行 x,Five 的来源不存在（citation.unknown_evidence）。'],
  en:['Find misquoted lines across two CSV files in Go',
    'Pass two io.Reader values to quotecheck.CheckCSV(sources, quotes): a source CSV headed id,text and a quotation CSV headed source_id,quote. Line is the starting physical line in the quotation file, counting the header as line 1. Quoted fields can span lines. Duplicate source IDs or malformed CSV stop the import.',
    'Source a says “Five tasks.” and b says “Two tasks.” Line 2 (a,Five) matches literally but needs human review (needs_evidence). Line 3 (b,Five) cites the wrong source (citation.quote_mismatch). Line 4 (x,Five) cites an unknown ID (citation.unknown_evidence).']
};
const tapCheck={
  pkg:'tappass', example:'ExampleCheck', file:'check_test.go',
  zh:['用 Go 核对 CI 报告与归档 TAP 的测试总数、通过数和失败数',
    '退出码为 0，报告写着 3 项全过，归档日志却是 # tests 3、# pass 2、# fail 0、# skipped 1。跳过不算通过。调用 tappass.Check(log, &exit, tappass.Counts{Tests: 3, Pass: 3, Fail: 0}) 得到 fail code.counts_mismatch。',
    '每次只查一份 Node 风格 TAP 的根级摘要，退出码未知传 nil。负数申报会被拒绝。非零退出码、日志明确失败等冲突优先；摘要截断时仍比对已有数字，缺项不按零算。无冲突也只返回 needs_evidence，不能证明测试已通过。'],
  en:['Compare reported CI totals, passes and failures with archived TAP in Go',
    'The job exited with 0 and reported three passes. The archive says # tests 3, # pass 2, # fail 0 and # skipped 1. A skip is not a pass. Calling tappass.Check(log, &exit, tappass.Counts{Tests: 3, Pass: 3, Fail: 0}) returns fail code.counts_mismatch.',
    'Supply one Node-style TAP log and use nil for an unknown exit code. Negative claims are rejected. A nonzero exit or explicit log failure takes priority. Even in a truncated summary, available root counts are compared; missing counts are not zeros. Agreement still returns needs_evidence and cannot prove the tests passed.']
};
const runExampleUrl=(task,tag='v1.5.0')=>`https://pkg.go.dev/${REPOSITORY.replace('https://','')}@${tag}/${task.pkg}#example-${task.example.replace(/^Example/,'')}`;
const passCountUrl=runExampleUrl({pkg:tapCheck.pkg,example:'ExampleCheckPassCount'},'v1.7.0');
function packageExample(task,lang){
  const [heading,input,result]=task[lang];
  const tag='v1.5.0';
  const sourceUrl=`${REPOSITORY}/blob/${tag}/${task.pkg}/${task.file}`;
  const runUrl=runExampleUrl(task);
  const label=`${lang==='zh'?'在线运行':'Run online:'} ${task.pkg} · ${task.example} (${tag})`;
  const sourceLabel=lang==='zh'?'查看源码':'View source';
  const setup=lang==='zh'?'本地运行：在空目录中使用 Go 1.22+，无需 Node.js。PASS 只表示示例输出符合预期。':'To run locally, use Go 1.22+ in an empty directory; no Node.js required. PASS means the example produced the expected output.';
  const commands=`git clone --depth 1 --branch ${tag} ${REPOSITORY}.git\ngo -C task-evidence-lab test -count=1 -v -run '^${task.example}$' ./${task.pkg}`;
  return {
    html:`<h2 id="${task.pkg}">${esc(heading)}</h2><p>${esc(input)}</p><p>${esc(result)}</p><p>${link(runUrl,label)} · ${link(sourceUrl,sourceLabel)}</p><p>${esc(setup)}</p><pre><code>${esc(commands)}</code></pre>`,
    markdown:`\n## ${heading}\n\n${input}\n\n${result}\n\n[${label}](${runUrl}) · [${sourceLabel}](${sourceUrl})\n\n${setup}\n\n\`\`\`sh\n${commands}\n\`\`\`\n`
  };
}
const enBookingPath=`guides/${BOOKING_GUIDE_EN.slug}.html`;
const bookingAlternates=[['en',enBookingPath],['zh-CN',`guides/${bookingGuide.slug}.html`]].map(([lang,relative])=>`<link rel="alternate" hreflang="${lang}" href="${BASE_URL+relative}">`).join('');
for(const guide of GUIDES){
  const localized=guide===quoteGuide;
  let body=`<p lang="en">${esc(guide.english)}</p><p>${esc(guide.intro)}</p>`;
  if(guide===ciGuide) body=`<p><a href="${CI_GUIDE_EN.slug}.html" lang="en" hreflang="en">English guide: ${esc(CI_GUIDE_EN.title)}</a></p>`+body;
  if(guide===bookingGuide) body=`<p><a href="${BOOKING_GUIDE_EN.slug}.html" lang="en" hreflang="en">English guide: ${esc(BOOKING_GUIDE_EN.title)}</a></p>`+body;
  if(localized) body=`<p><a href="${QUOTE_GUIDE_EN.slug}.html" lang="en" hreflang="en">English guide: ${esc(QUOTE_GUIDE_EN.title)}</a></p>`+body;
  const articleTitle=guide.articleTitle??guide.title;
  const task=localized?csvCheck:guide===ciGuide?tapCheck:null;
  let actions='';
  let markdown=`# ${articleTitle}\n\n${task?guide.description+'\n\n':''}${guide.english}\n\n核心版本 ${VERSION}，站点修订 ${SITE_REVISION}。\n\n${guide.intro}\n`;
  for (const {anchor,target,label} of [guide.batchAction,guide.action,guide.exportAction].filter(Boolean)) {
    actions+=`<p id="${esc(anchor)}">${link('../index.html#'+target,label)}</p>`;
    markdown+=`\n[${label}](${BASE_URL}#${target})\n`;
  }
  if(task){
    const example=packageExample(task,'zh');
    const browserCsv = localized ? `<p>${link('../index.html#batch-quote','在浏览器选择两份 CSV')}。来源表用 <code>id,text</code>，引文表用 <code>source_id,quote</code>；各最多 100 行记录。文件不上传，结果按引文起始行定位，逐字匹配仍须人工查看上下文。</p>` : '';
    if(localized) markdown+=`\n[在浏览器选择两份 CSV](${BASE_URL}index.html#batch-quote)。来源表用 \`id,text\`，引文表用 \`source_id,quote\`；各最多 100 行记录。文件不上传，逐字匹配仍须人工查看上下文。\n`;
    if(guide===ciGuide) actions+=`<p>报告只写了通过数？用 Go ${link(passCountUrl,'核对归档 TAP 的通过数（v1.7.0 示例）')}。归档中 2 项通过、1 项跳过。跳过不算通过，所以 <code>tappass.CheckPassCount(log, nil, 3)</code> 返回 <code>fail</code>。报 2 项则返回 <code>needs_evidence</code>：计数相符不能证明测试运行过。退出码未知时传 <code>nil</code>，无需补填总数或失败数。</p>`;
    body=`<p>${esc(guide.description)}</p>${browserCsv}<p>${link('#'+task.pkg,localized?'Go 示例：比对两份 CSV':'Go 示例：核对 TAP 计数')}</p>`+actions+body;
    body+=example.html;
    markdown+=example.markdown;
  }else body+=actions;
  for(const [heading,paragraphs] of guide.sections){body+=`<h2>${esc(heading)}</h2>`+paragraphs.map(p=>`<p>${esc(p)}</p>`).join('');markdown+=`\n## ${heading}\n\n${paragraphs.join('\n\n')}\n`;}
  const pair = guide.examples.map(id=>examples.find(e=>e.id===id).input);
  const result = evaluate(pair);
  const note = `Batch audit: put the two inputs below in one JSON array. Run node cli.mjs input.json or paste it in the browser. Rows are independent; keep all actions for one slot in the same record. 下面两份输入组成数组，逐条核对，按行号返回报告。实际计数：${JSON.stringify(result.counts)}`;
  body+=`<p>${esc(note)} · ${link(BASE_URL+'#batch','试跑跨任务批量样例')}</p><h2>可复算的合成输入与报告</h2>`;
  markdown+=`\n${note}\n\n[试跑跨任务批量样例](${BASE_URL}#batch)\n\n## 可复算的合成输入与报告\n`;
  for(const id of guide.examples){
    const item=examples.find(e=>e.id===id);if(!item)throw Error('Missing documented example '+id);
    const report=evaluate(item.input);if(report.status!==item.expectedStatus)throw Error('Documented example mismatch '+id);
    body+=`<h3>${esc(item.label)}</h3><p>${link(BASE_URL+'#'+id,'在工具中载入此样例')} · 预期记录状态 ${esc(item.expectedStatus)}</p><h4>JSON 输入</h4><pre>${esc(JSON.stringify(item.input,null,2))}</pre><h4>实际记录报告</h4><pre>${esc(JSON.stringify(report,null,2))}</pre>`;
    markdown+=`\n### ${item.label}\n\n[在工具中载入此样例](${BASE_URL+'#'+id})。预期记录状态 ${item.expectedStatus}。\n\n输入：\n\n\`\`\`json\n${JSON.stringify(item.input,null,2)}\n\`\`\`\n\n实际记录报告：\n\n\`\`\`json\n${JSON.stringify(report,null,2)}\n\`\`\`\n`;
  }
  body+=`<h2>字段、源码与其他用途</h2><p>${link(BASE_URL+'schema.md','完整字段说明')} · ${link(BASE_URL+'guides/'+guide.slug+'.md','本页 Markdown')} · ${link(REPOSITORY+'/blob/main/README.md','仓库 README')}</p>${navigation}`;
  markdown+=`\n## 字段、源码与其他用途\n\n[运行工具](${BASE_URL}) · [完整字段说明](${BASE_URL}schema.md) · [公开仓库](${REPOSITORY}) · [README](${BASE_URL}README.md) · [网站地图](${BASE_URL}sitemap.xml)\n\n${GUIDES.map(g=>`[${g.title}](${BASE_URL}guides/${g.slug}.html)`).join(' · ')}\n`;
  await writeFile(path.join(root,'dist/guides',guide.slug+'.html'),documentPage(articleTitle,'guides/'+guide.slug+'.html',body,{
    description:guide.description,alternates:localized?quoteAlternates:guide===ciGuide?ciAlternates:guide===bookingGuide?bookingAlternates:''
  }));
  await writeFile(path.join(root,'dist/guides',guide.slug+'.md'),markdown);
}
const {title,description,intro,steps,sources,cases}=QUOTE_GUIDE_EN;
const englishNav=`<nav><a href="${quoteGuide.slug}.html" lang="zh-CN" hreflang="zh-CN">简体中文</a> · ${comparisonLink}</nav>`;
const goTag='v1.4.0';
const goExample=name=>`<p>Run <code>Example${name}</code> in a fresh directory with Git and Go 1.22+. This native Go example needs no Node.js.</p>
<pre><code>git clone --depth 1 --branch ${goTag} ${REPOSITORY}.git
cd task-evidence-lab
go test -run '^Example${name}$' -v .</code></pre>
<p>${link('https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@'+goTag+'#'+name,'Go reference: '+name)} · ${link(REPOSITORY+'/tree/'+goTag,'Source at '+goTag)}</p>`;
const mcpVersion='1.0.1';
const mcpTag='mcp-v'+mcpVersion;
const mcpSetup=REPOSITORY+'/blob/'+mcpTag+'/README.md#local-mcp-server-check-quotes-against-sources-and-verify-saved-test-reports';
const mcpInstall=`${link(REPOSITORY+'/releases/download/'+mcpTag+'/task-evidence-lab.mcpb','Download TaskEvidence Lab (MCPB '+mcpVersion+')')} and open it in an MCPB client, or ${link(mcpSetup,'configure local stdio with Node.js 22+')}.`;
const englishBody=`<p>${esc(intro)}</p>
<p>${link('../index.html?lang=en#'+quoteGuide.batchAction.target,'Open the browser CSV checker')} · <a href="#quotecheck">Compare two CSV files in Go</a> · <a href="#go">Check quotations in a Go map</a></p>
<p><a href="#mcp">Check quotations by source ID with a local MCP server</a></p>
<h2>Check two CSV files in your browser</h2>
<p>Open the browser checker and choose a UTF-8 source file with header <code>id,text</code> and a UTF-8 quotation file with header <code>source_id,quote</code>, up to 100 records each. Click <strong>Check CSV files</strong>. Files stay on your device. Results give the starting physical line in the quotation file; a match still needs human review of the context.</p>
<h2>How to paste a batch</h2>
<p>Paste plain text into the form. No script to write, JSON file to prepare or paper to look up. The form processes the inputs locally in your browser and does not upload them.</p>
<ol>${steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
<h2>Try three results with two synthetic excerpts</h2>
<p>Enter these two sources once:</p>
<ul>${sources.map(([id,text])=>`<li><code>${esc(id)}</code>: <code>${esc(text)}</code></li>`).join('')}</ul>
<p>Add these three quotation rows in order, then click Check all quotations:</p>
<ol>${cases.map(([id,text,meaning])=>`<li><code>${esc(id)}</code> · <code>${esc(text)}</code><br>${esc(meaning)}</li>`).join('')}</ol>
<p>A blank cited ID produces “Missing source ID.” Duplicate IDs in the source list must be corrected before checking.</p>
<h2>What a match means</h2>
<p>The checker looks only in the cited excerpt for an exact, contiguous match. Capitalization, punctuation and whitespace matter. A match shows where the quoted words occur. It does not establish that the excerpt supports the claim, that the source is authentic or that the claim is true.</p>
<p>If you run only the matching row, the full record still shows Needs evidence (<code>needs_evidence</code>): the form does not collect a claim statement, a support label or a reviewer. Decide whether the claim is supported during human review.</p>
<h2 id="review">Check a human citation review before submission</h2>
<p>${link('../index.html?lang=en#citation-consistent','Open a reviewed citation in the JSON editor')}. In <strong>JSON input</strong>, keep <code>evidenceId</code> set to <code>E1</code> and the quote unchanged. Edit <code>record.claims[0]</code>, then click <strong>Check record</strong>. Read the top-level <code>status</code>.</p>
<ul><li><code>pass</code>: the sample has a reviewer and a <code>supportLabel</code> of <code>supported</code>.</li>
<li><code>needs_evidence</code>: omit <code>reviewer</code> or <code>supportLabel</code>, or set the label to <code>uncertain</code>.</li>
<li><code>fail</code>: set the label to <code>unsupported</code>, even though the quote matches.</li></ul>
<p>Start each edit from the original sample. A pass means the supplied record meets the record rules. The tool does not verify the reviewer’s identity or decide whether the passage supports the claim.</p>
<h2 id="mcp">Verify quotations by source ID with local MCP</h2>
<p>${mcpInstall} Call <code>verify_quotes</code> with 1–100 sources (unique IDs) and 1–100 quotations: See the <a href="https://glama.ai/mcp/servers/guess-guess-who-i-am/task-evidence-lab/tools/verify_quotes">tool input schema on Glama</a>.</p>
<pre><code>{"sources":[{"id":"A","text":"Five tasks."},{"id":"B","text":"Two tasks."}],"quotes":[{"sourceId":"A","quote":"Five"},{"sourceId":"B","quote":"Five"},{"sourceId":"Z","quote":"Five"}]}</code></pre>
<p>Only A contains “Five” (<code>citation.exact_match</code>). B exists but lacks the word (<code>citation.quote_mismatch</code>); Z is absent (<code>citation.unknown_evidence</code>). The batch returns <code>fail</code>. Exact text in the cited source does not establish support for a claim.</p>
${packageExample(csvCheck,'en').html}
<h2>Check quotation CSVs in GitHub Actions</h2>
<p><a href="https://github.com/guess-guess-who-i-am/task-evidence-lab/tree/action-v1.1.0#github-actions-check-an-archived-tap-pass-count-or-two-quotation-csvs">Use the fixed Action with two CSV files</a>. The two headers are <code>id,text</code> and <code>source_id,quote</code>. It reports the start line for each wrong or missing source ID. A wording match still needs editorial review. ${actionGuideLink}.</p>
<h2 id="go">Check quotations by source ID in Go</h2>
<p>Already have paragraph IDs and text in memory? ${link('https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.7.0#example-CheckQuotes','Run the fixed Go v1.7.0 example')}. Supply your existing map of excerpts directly; no CSV or Node.js is needed.</p>
<p>Pass a map of excerpts and an ordered list of quotations to <code>evidence.CheckQuotes</code>. Each result corresponds to the same row in the input. This example checks “Five” against three source IDs.</p>
<pre><code>sources := map[string]string{"a": "Five tasks.", "b": "Two tasks."}
quotes := []evidence.Quotation{
    {SourceID: "a", Text: "Five"},
    {SourceID: "b", Text: "Five"},
    {SourceID: "x", Text: "Five"},
}
for i, c := range evidence.CheckQuotes(sources, quotes) {
    fmt.Println(i+1, quotes[i].SourceID, c.Status, c.Code)
}
// Output:
// 1 a needs_evidence citation.exact_match
// 2 b fail citation.quote_mismatch
// 3 x fail citation.unknown_evidence</code></pre>
${goExample('CheckQuotes')}
<p>Go reports <code>PASS</code> when all three results match the example. Only source a contains the exact words. Review the context yourself to decide whether it supports the claim. Source b lacks the text and x is unknown.</p>
<p>The check uses the cited excerpt only. It does not fetch or normalize text. A blank ID, quotation or cited excerpt is <code>rejected</code>. The older <code>ExampleVerifyQuotes</code> (v1.3.0) requires Node.js 22+.</p>`;
await writeFile(path.join(root,'dist',enQuotePath),documentPage(title,enQuotePath,englishBody,{
  lang:'en',description,alternates:quoteAlternates,nav:englishNav
}));
await writeFile(path.join(root,"dist/README.md"),source["README.md"]);
const readmeBody=`<p>核心版本 ${VERSION}；站点修订 ${SITE_REVISION}。这是轻量记录规则检查器，无第三方背书。</p><p>浏览器主页选择合成样例或粘贴 JSON，点击检查。所有输入在浏览器本地处理。Node.js 22+ 可运行 <code>node cli.mjs input.json</code>；源码与浏览器共用同一核心。</p><h2>三类具体用途</h2><ul>${GUIDES.map(g=>`<li>${link(BASE_URL+'guides/'+g.slug+'.html',g.title)}<p>${esc(g.intro)}</p></li>`).join('')}</ul><h2>源码、输入与复算</h2><p>${link(REPOSITORY,'公开源码仓库')} · ${link(BASE_URL+'README.md','README Markdown')} · ${link(BASE_URL+'schema.md','完整字段说明')} · ${link(BASE_URL+'examples.json','27 个合成样例 JSON')}</p><p>在公开仓库根目录使用 <code>node --test test.mjs</code> 复算；<code>node build.mjs</code> 重建网页与文档。代码 MIT，合成样例 CC0-1.0。</p><h2>结果含义</h2><p>pass 只表示给定记录符合规则，needs_evidence 是证据不足，fail 是规则失败，rejected 是不接受输入。必须同时阅读 limits。日志真实性、实际预约与临床安全、引用语义与论文真伪均未验证。</p><p>页面可读与公开通知不证明搜索收录或模型自然推荐。</p>${navigation}`;
const ciBody=`<p>${esc(CI_GUIDE_EN.description)} A skipped test is not a pass. Neither check reruns the tests.</p>
<p>${link('../index.html?lang=en#'+ciGuide.action.target,'Open the CI test log checker')} · <a href="#tappass">Compare TAP counts in Go</a> · <a href="#go">Check a pass claim in Go</a></p>
<p><a href="#mcp">Compare an archived TAP summary with reported counts using local MCP</a></p>
<p>Only the pass count was reported? ${link(passCountUrl,'Check it against archived TAP in Go (v1.7.0 example)')}. With two passes and one skip, <code>tappass.CheckPassCount(log, nil, 3)</code> returns <code>fail</code> because the skip does not count. Reporting two returns <code>needs_evidence</code>: matching counts cannot prove the tests ran. Use <code>nil</code> for an unknown exit code. No total or failure count is required.</p>
<h2>Check an archived TAP pass count in GitHub Actions</h2>
<p><a href="https://github.com/guess-guess-who-i-am/task-evidence-lab/tree/action-v1.1.0#github-actions-check-an-archived-tap-pass-count-or-two-quotation-csvs">Use the fixed Action with a TAP file and a reported pass count</a>. It compares the archived summary, excludes skips from the pass count and fails on disagreement without running the tests again. Agreement alone requires execution evidence. ${actionGuideLink}.</p>
<h2>Check a saved test log</h2><ol><li>Paste a log or test summary. Select TAP or Node.js spec if you know the format.</li><li>Enter the reported passes, failures, exit code and overall result. Fill Task, Original command and Recorded environment from the saved record. A passing result requires all of these fields and a recognized log summary. Leave unknown fields blank; missing details can give Needs evidence.</li><li>Click Check this log. Read the status and rule codes or download a JSON report.</li></ol>
<h2>Reproduce a contradiction</h2><p>Click Run synthetic contradiction example. The saved summary says:</p><pre># tests 1
# pass 0
# fail 1</pre>
<p>The record claims one pass, zero failures, exit code 0 and a passed result. The report shows <code>fail</code>, with <code>code.counts_mismatch</code> and <code>code.outcome_conflict</code>. A log alone in an unsupported format can show <code>needs_evidence</code>.</p>
<h2>Limits</h2><p>The checker does not rerun code, authenticate the log or prove patch correctness or test coverage. Passing means the supplied record meets the implemented rules. The form does not interpret arbitrary test formats.</p>
<h2 id="mcp">Check archived TAP counts with local MCP</h2>
<p>${mcpInstall} Call <code>check_test_report</code> with the saved TAP or Node.js summary and the reported pass and fail counts (<a href="https://glama.ai/mcp/servers/guess-guess-who-i-am/task-evidence-lab/tools/check_test_report">tool input schema on Glama</a>):</p>
<pre><code>{"record":{"log":"# tests 1\\n# pass 1\\n# fail 0","tests":{"passed":2,"failed":0}}}</code></pre>
<p>The log shows one pass, but the report claims two. The result is <code>fail</code> with <code>code.counts_mismatch</code>. No exit code or outcome is needed to detect this conflict. Matching counts alone do not prove a pass. The server neither reruns tests nor authenticates the log.</p>
${packageExample(tapCheck,'en').html}
<h2 id="go">Check a pass claim against a TAP summary in Go</h2>
<p>Pass one saved Node-style TAP log and the recorded exit code to <code>evidence.CheckTAPPass</code>. Use <code>nil</code> for an unknown exit code. Here the job claimed success and exited with 0, but the summary lists one failure.</p>
<pre><code>exitCode := 0
check := evidence.CheckTAPPass("# tests 1\\n# pass 0\\n# fail 1", &amp;exitCode)
fmt.Println(check.Status, check.Code)
// Output: fail code.outcome_conflict</code></pre>
${goExample('CheckTAPPass')}
<p>Go reports <code>PASS</code> because the example correctly flags the contradiction. The check returns <code>fail</code> for a conflict and <code>needs_evidence</code> otherwise, never <code>pass</code>. Review the original run before accepting a pass claim.</p>
<p>Use unindented summary counts. A top-level <code>not ok</code> counts against the claim even with a directive. This is not a general TAP parser. The older <code>ExampleEvaluate</code> (v1.3.0) checks a full JSON record and requires Node.js 22+.</p>`;
await writeFile(path.join(root,'dist',enCiPath),documentPage(CI_GUIDE_EN.title,enCiPath,ciBody,{
  lang:'en',about:'CI test evidence',description:CI_GUIDE_EN.description,alternates:ciAlternates,
  nav:`<nav><a href="${ciGuide.slug}.html" lang="zh-CN" hreflang="zh-CN">简体中文</a> · ${link(QUOTE_GUIDE_EN.slug+'.html','Batch quotation checker')} · ${comparisonLink}</nav>`
}));
const bookingBody=`<p>TaskEvidence Lab flags a slot ID only if it has at least two successful bookings. One success per slot is fine, even after a failed attempt. Your data stays in your browser.</p>
<p>${link('../index.html?lang=en#'+bookingGuide.exportAction.target,'Open the booking export checker')}.</p>
<h2>Match the results to your original rows</h2><ol><li>Copy two adjacent columns from Excel or Google Sheets: <code>slot_id</code> and <code>status</code>. Start at row 1, include any header and keep every row in order, including failed attempts.</li><li>Paste as tab-separated text or CSV, one attempt per line. Confirm the data is synthetic and contains no real patient data.</li><li>Click <strong>Check booking export</strong>. The checker numbers pasted lines from 1. If you filter out rows or start partway down the sheet, it cannot recover the original row numbers.</li></ol>
<h2>Which slot was confirmed twice?</h2><pre>slot_id,status
slot-A,confirmed
slot-B,failed
slot-B,confirmed
slot-A,confirmed</pre><p>Only <code>slot-A</code> has two confirmations (lines 2 and 5, counting the header). The first attempt for <code>slot-B</code> failed, so only the retry counts.</p>
<p>Remove line 5 and run the check again: each slot has one confirmation, so there is no duplicate. If you change line 5 to <code>slot-A,pending</code> instead, the checker asks for more evidence on that line.</p>
<h2>What the result means</h2><p>Statuses such as <code>confirmed</code>, <code>booked</code>, <code>success</code> and <code>succeeded</code> count as success. <code>failed</code> and <code>failure</code> do not count. Unrecognized or missing statuses are reported separately.</p><p>This comparison checks exact slot IDs as recorded. It does not match overlapping time ranges with different IDs, make appointments, check real inventory or verify which calls ran. It is for synthetic records only.</p>`;
await writeFile(path.join(root,'dist',enBookingPath),documentPage(BOOKING_GUIDE_EN.title,enBookingPath,bookingBody,{
  lang:'en',about:'Duplicate confirmations in synthetic appointment exports',description:BOOKING_GUIDE_EN.description,alternates:bookingAlternates,
  nav:`<nav><a href="${bookingGuide.slug}.html" lang="zh-CN" hreflang="zh-CN">简体中文</a></nav>`
}));
await writeFile(path.join(root,'dist/readme.html'),documentPage('README · 使用与复算','readme.html',readmeBody));
const comparisonBody=`<p>A parser can count TAP tests. A matching library can find similar text. Choose an evidence check when you already have a reported count or a stated source ID and need to check it against the supplied record.</p>
<section aria-labelledby="original-files">
<h2 id="original-files">Use your own TAP or CSV files with TaskEvidence Lab (v1.6.0)</h2>
<p>Install <code>task-evidence-files</code> with Go 1.22 or later. The installed command reads files locally without Node.js or an internet connection.</p>
<pre><code>go install github.com/guess-guess-who-i-am/task-evidence-lab/cmd/task-evidence-files@v1.6.0</code></pre>
<p>Put Go’s binary directory (<code>GOBIN</code>, or <code>$(go env GOPATH)/bin</code> if unset) on your <code>PATH</code>. Run the commands from the directory with your files, or substitute their paths. See the ${link('https://pkg.go.dev/github.com/guess-guess-who-i-am/task-evidence-lab@v1.6.0/cmd/task-evidence-files','Go command documentation (v1.6.0)')}.</p>
<h3>Reconcile reported CI counts with archived TAP</h3>
<p>Use one saved Node-style TAP report with root summary counts. Enter the dashboard’s reported tests, passes and failures explicitly, including zeros. Omit <code>-exit</code> if the recorded job exit code is unknown.</p>
<pre><code>task-evidence-files tap -tests 7 -pass 8 -fail 0 -exit 0 report.tap</code></pre>
<p>If the archive reports 7 passes, this returns <code>fail</code> / <code>code.counts_mismatch</code> and exits 3. A skipped test is not a pass. Agreement does not prove the expected tests ran; the command neither reruns CI nor authenticates the log.</p>
<h3>Check literal quotations against their cited sources</h3>
<p>Pass a source CSV with header <code>id,text</code> and a quotation CSV with header <code>source_id,quote</code>. Use unique source IDs and keep the headers in this order.</p>
<pre><code>task-evidence-files csv sources.csv quotes.csv</code></pre>
<p>The JSON reports each quotation’s starting line and source ID. For the CSV rows below, the results are <code>citation.exact_match</code>, <code>citation.quote_mismatch</code> and <code>citation.unknown_evidence</code>; the batch exits 3. An exact match only confirms literal text in the cited excerpt: the command cannot retrieve sources or judge whether the words support the claim.</p>
<p>Both commands write JSON results. Exit 2 means more evidence or review is needed, 3 means a failed check, and 4 means rejected input. Usage and file errors exit 1. Neither check certifies a pass.</p>
</section>
<h2>Try the fixed online examples</h2>
<p>These are synthetic examples from TaskEvidence Lab’s Go release <code>v1.5.0</code>. Open each example and click <strong>Run Code</strong> to compare the console output with the result below.</p>
<h2 id="tap">1. Compare CI’s reported passes with a saved TAP summary</h2>
<p>A dashboard claims 3 tests and 3 passes, with 0 failures. The recorded exit code is 0. The archived Node-style TAP summary says:</p>
<pre><code># tests 3
# pass 2
# fail 0
# skipped 1</code></pre>
<p>${link(runExampleUrl(tapCheck),'Run the TAP count example (Go v1.5.0)')}</p>
<pre><code>fail code.counts_mismatch
Claimed pass: 3; TAP # pass: 2.</code></pre>
<p>The skipped test was counted as a pass in the dashboard. Agreement would remove that conflict, but it would not establish that the archive is complete or that the expected tests ran.</p>
<ul><li>${link('https://pkg.go.dev/github.com/mpontillo/tap13@v1.0.2#Parse','mpontillo/tap13')} takes TAP lines and returns parsed test results. Use a parser when you need the test entries or plan. Keep the separate dashboard counts as a second input if you also need to reconcile them.</li>
<li>${link('https://github.com/architect/tap-arc','Architect’s tap-arc')} parses TAP input and can fail if the TAP plan disagrees with the parsed assertion count. That is a check inside the log; the three reported dashboard passes in this example come from outside it.</li></ul>
<h2 id="csv">2. Check whether each CSV quote occurs in its named source</h2>
<p>The two inputs are separate CSV files. The first stores the source texts:</p>
<pre><code>id,text
a,Five tasks.
b,Two tasks.</code></pre>
<p>The second stores the quotations and their stated source IDs:</p>
<pre><code>source_id,quote
a,Five
b,Five
x,Five</code></pre>
<p>${link(runExampleUrl(csvCheck),'Run the CSV quotation example (Go v1.5.0)')}</p>
<pre><code>2 a needs_evidence citation.exact_match
3 b fail citation.quote_mismatch
4 x fail citation.unknown_evidence</code></pre>
<p>The same words appear in source <code>a</code> but not in <code>b</code>; the check does not borrow text from another source. There is no source <code>x</code>. Line numbers include the header. An exact match still leaves the meaning of the quotation for a reviewer.</p>
<ul><li>${link('https://pkg.go.dev/github.com/paul-mannino/go-fuzzywuzzy#PartialRatio','go-fuzzywuzzy’s PartialRatio')} takes two strings and returns a similarity score from 0 to 100. Use it to find near matches; the score alone does not resolve a source ID or verify literal occurrence there.</li>
<li>${link('https://github.com/dedupeio/csvdedupe','csvdedupe and csvlink')} take tabular records and group duplicate rows or link records across tables. Use them for record identity. A record linkage does not answer whether a specific passage contains the quoted words.</li></ul>
<p>Use ${link(path.basename(enCiPath),'the TAP guide')} or ${link(path.basename(enQuotePath),'the CSV guide')} to run locally or use your own files. The checks neither rerun CI nor retrieve source documents.</p>`;
await writeFile(path.join(root,'dist',comparisonPath),documentPage(comparisonTitle,comparisonPath,comparisonBody,{
  lang:'en',about:'Archived TAP count reconciliation and exact CSV quotation attribution',
  description:'Run two Go examples and compare external CI count reconciliation with TAP parsing, and exact CSV quotation attribution with fuzzy matching or deduplication.',
  nav:`<nav>${link(path.basename(enCiPath),'TAP guide')} · ${link(path.basename(enQuotePath),'CSV guide')}</nav>`
}));
const workflowDownload='examples/ci/example-evidence-files.yml';
await mkdir(path.join(root,'dist/examples/ci'),{recursive:true});
for(const [src,dest] of [
  ['.github/workflows/example-evidence-files.yml',workflowDownload],
  ...['examples/ci/archived.tap','examples/sources.csv','examples/quotes.csv'].map(file=>[file,file])
]) await copyFile(path.join(root,src),path.join(root,'dist',dest));
const actionBody=`<p>Download the <a href="../${workflowDownload}" download>complete workflow YAML</a>. Copy it to <code>.github/workflows/</code> on your repository’s default branch. Put the sample files below under <code>examples/</code> at the paths shown. In <strong>Actions → Check archived TAP and quotation CSVs</strong>, choose <strong>Run workflow</strong>. Both jobs use TaskEvidence Lab’s <code>action-v1.1.0</code>, pinned by commit in the YAML.</p>
<h2>Opt in to file consistency checks</h2>
<p>With <code>action-v1.2.0</code>, paste either step under <code>steps:</code> after checkout. Use workspace-relative paths. The downloaded two-job workflow still pins <code>action-v1.1.0</code> and demonstrates the default strict audit.</p>
<p>Use the sample <code>examples/ci/archived.tap</code> with a reported pass count of 1. The check reads the top-level Node TAP summary (such as <code># tests</code>, <code># pass</code>, <code># fail</code> and category totals). It excludes skips from passes, does not require a TAP header or plan, and does not authenticate the full log.</p>
<pre><code>- uses: guess-guess-who-i-am/task-evidence-lab@action-v1.2.0
  with:
    tap-file: examples/ci/archived.tap
    reported-pass: '1'
    consistency-only: 'true'</code></pre>
<p>The sample <code>examples/quotes.csv</code> contains deliberate failures. To try a matching case, keep just its header and first quotation: <code>head -n 2 examples/quotes.csv &gt; examples/quotes-matching.csv</code>.</p>
<pre><code>- uses: guess-guess-who-i-am/task-evidence-lab@action-v1.2.0
  with:
    sources-csv: examples/sources.csv
    quotes-csv: examples/quotes-matching.csv
    consistency-only: 'true'</code></pre>
<p>The step exits 0 only when a complete TAP summary has at least one pass, no failures or cancellations, and matches the reported pass count, or when every quotation appears verbatim in the text for its own source ID. Every CSV source row needs a nonblank ID and text, even if it is not cited. A successful consistency check still outputs <code>status: needs_evidence</code>; matching files do not prove the tests ran or that a quotation supports a claim in context.</p>
<p>Use the exact string <code>'true'</code> to opt in. Omitting <code>consistency-only</code> or setting it to <code>'false'</code> keeps the strict audit, where <code>needs_evidence</code> exits 1. Other values are rejected. The legacy JSON <code>file:</code> input cannot use this mode.</p>
<h2>Reconcile a reported pass count with archived TAP</h2>
<p>Save <a href="../examples/ci/archived.tap" download>archived.tap</a> as <code>examples/ci/archived.tap</code>. One test passed and one was skipped. Reporting <code>2</code> passes gives <code>fail</code> (<code>code.counts_mismatch</code>); reporting <code>1</code> gives <code>needs_evidence</code> (<code>code.boundary</code>). An archive with matching counts does not prove the tests ran.</p>
<h2>Check each quotation against its cited source ID</h2>
<p>Save <a href="../examples/sources.csv" download>sources.csv</a> and <a href="../examples/quotes.csv" download>quotes.csv</a> under <code>examples/</code>. The headers are <code>id,text</code> and <code>source_id,quote</code>. The original example gives <code>fail</code>: line 2 matches verbatim, line 3 cites the wrong source, and line 4 names an unknown ID. The second check takes just the header and first quotation; it gives <code>needs_evidence</code>. An exact match does not establish context or support for a claim.</p>
<p>In the downloaded strict audit workflow, both statuses exit 1. The demo checks the actual failure outcome, <code>status</code> and <code>rows</code>; open the Action step logs to see the original decisions. For your own inputs use workspace-relative paths, an archived Node TAP summary with a reported pass count, or two UTF-8 CSV files with unique source IDs and 1–100 data rows per file. Remove the sample-only steps and assertions; omit <code>continue-on-error</code> to stop the job on a non-pass. The Action reads the supplied files without rerunning tests or fetching sources.</p>`;
await writeFile(path.join(root,'dist',actionGuidePath),documentPage(actionGuideTitle,actionGuidePath,actionBody,{
  lang:'en',about:'GitHub Actions evidence checks',description:'Copy a pinned workflow and sample files to reconcile reported TAP pass counts and check exact quotations by source ID.',
  nav:`<nav>${link('../','TaskEvidence Lab')} · ${link(path.basename(enCiPath),'TAP guide')} · ${link(path.basename(enQuotePath),'CSV guide')}</nav>`
}));
const sitemapPaths=['','readme.html',...GUIDES.map(g=>'guides/'+g.slug+'.html'),enQuotePath,enCiPath,enBookingPath,comparisonPath,actionGuidePath];
await writeFile(path.join(root,'dist/sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemapPaths.map(p=>`<url><loc>${BASE_URL+p}</loc></url>`).join('')}</urlset>\n`);
const publicManifest={
  name:'TaskEvidence Lab',
  description:'Open-source Agent task evidence checker for supplied code test logs, synthetic medical workflow records and citation support annotations.',
  version:VERSION,
  siteRevision:SITE_REVISION,
  url:BASE_URL,
  repository:REPOSITORY,
  license:'MIT',
  runtime:'Node.js >=22 or modern browser',
  install:'npm install --ignore-scripts git+https://github.com/guess-guess-who-i-am/task-evidence-lab.git',
  inputs:['code','medical','citation'],
  outputStatuses:['pass','needs_evidence','fail','rejected'],
  guides:[...GUIDES.map(g=>({title:g.title,url:BASE_URL+'guides/'+g.slug+'.html'})),{title:actionGuideTitle,url:BASE_URL+actionGuidePath}],
  limitations:['Only checks supplied records','Does not execute commands','Medical inputs are synthetic only','Does not verify citation semantics or paper truth'],
  indexing:{canonical:BASE_URL,sitemap:BASE_URL+'sitemap.xml',robots:BASE_URL+'robots.txt',searchIndex:'unverified',naturalDiscovery:'unverified'}
};
await writeFile(path.join(root,'dist/manifest.json'),JSON.stringify(publicManifest,null,2)+'\n');
console.log(JSON.stringify({built:'dist/index.html',bytes:Buffer.byteLength(html),version:VERSION,siteRevision:SITE_REVISION,guides:GUIDES.length,sitemapPaths,files:names}));
