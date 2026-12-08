import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile,writeFile} from 'node:fs/promises';
const html=await readFile(new URL('./dist/index.html',import.meta.url),'utf8');
const examples=JSON.parse(await readFile(new URL('./examples.json',import.meta.url),'utf8'));
const nodes=new Map();
const get=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',append(child){if(!this.value)this.value=child.value;}});return nodes.get(id);};
let downloaded;
const context=vm.createContext({document:{getElementById:get,createElement:tag=>tag==='a'?{click(){downloaded=this.download;}}:{}},location:{hash:''},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},Blob,setTimeout:fn=>fn()});
vm.runInContext(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1],context);
const results=[];
for(const example of examples){get('example').value=example.id;get('load').onclick();get('run').onclick();const report=JSON.parse(get('output').textContent);assert.equal(report.status,example.expectedStatus);assert.equal(JSON.parse(get('input').value).kind,example.input.kind);assert.ok(report.limits.length);results.push({id:example.id,kind:example.input.kind,status:report.status});}
get('input').value='{';get('run').onclick();assert.equal(JSON.parse(get('output').textContent).status,'rejected');
get('download').onclick();assert.equal(downloaded,'task-evidence-report.json');
const evidence={at:new Date().toISOString(),mode:'complete built script in DOM stub; actual browser renders separately',samples:results,invalidJson:'rejected',downloadHandler:'invoked'};
await writeFile(new URL('./deployment-evidence/page-integration.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(evidence));
