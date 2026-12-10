import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const compile = async name => ts.transpileModule(await readFile(new URL('../src/'+name+'.ts',import.meta.url),'utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}
}).outputText;
const url = js => 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
const [cache, source] = await Promise.all([compile('query-cache'),compile('query')]);
const code = source.replace("'./query-cache.js'","'"+url(cache)+"'")
  .replace(/'(bible-passage-reference-parser[^']+)'/g,(_,s)=>"'"+import.meta.resolve(s)+"'");
export const {createQueryEngine,normalizeGreek,PAGE_SIZE} = await import(url(code));
export const {JsonCache} = await import(url(cache));
export const diskFetch = async path => new Response(await readFile(new URL('../public'+path,import.meta.url)));
