import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {VERSION} from './core.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const names=['core.mjs','cli.mjs','examples.json','schema.md','test.mjs','build.mjs','page.html','README.md','LICENSE'];
const source=Object.fromEntries(await Promise.all(names.map(async name=>[name,await readFile(path.join(root,name),'utf8')])));
const encode=value=>JSON.stringify(value).replaceAll('<','\\u003c');
const core=source['core.mjs'].replace(/\bexport\s+(?=(?:const|function)\b)/g,'');
const replacements={VERSION,CORE:core,EXAMPLES:encode(JSON.parse(source['examples.json'])),BUNDLE:encode(source),SCHEMA:encode(source['schema.md'])};
// A single pass prevents matching placeholders inside the embedded source bundle.
const html=source['page.html'].replaceAll('{{VERSION}}',VERSION).replace(/\/\*(CORE|EXAMPLES|BUNDLE|SCHEMA)\*\//g,(_,key)=>replacements[key]);
new vm.Script(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]);
await mkdir(path.join(root,'dist'),{recursive:true});
await writeFile(path.join(root,'dist/index.html'),html);
console.log(JSON.stringify({built:'dist/index.html',bytes:Buffer.byteLength(html),files:names}));
