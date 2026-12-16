// Execute the actual worker query engine against the built local edition shards.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createQueryEngine,normalizeGreek,PAGE_SIZE,JsonCache,diskFetch} from './query-support.mjs';
const defaults = {testament:'all',extras:false,relations:'all',limit:18};

test('resolves native IDs, English numbering and reference abbreviations without a positional fallback', async () => {
  const e=createQueryEngine({fetch:diskFetch});
  for (const [input,id] of [
    ['Rev 1:7','sbl:REV.1.7'],['Ps.22.1','lxx:ps.21.2'],['lxx:ps.22.1','lxx:ps.22.1'],
    ['Daniel 3:24','lxx:dan.3.91'],['lxx:exod.37.4-5','lxx:exod.37.4-5'],
    ['sbl:REV','sbl:REV.1.1'],['Psalms of Solomon 1:1','lxx:pssol.1.1'],['1 Kingdoms 1:1','lxx:1kgdms.1.1'],['John 3:16-18','sbl:JHN.3.16']
  ]) assert.equal((await e.run({type:'resolve',query:input}))[0]?.id,id,input);
  for(const input of ['Ps.151.1','sbl:UNKNOWN.1.1','John 3:16 trailing junk','John 100:1','John 3:16b','John.3.16b','']) {
    assert.deepEqual(await e.run({type:'resolve',query:input}),[],input);
  }
  assert.deepEqual((await e.run({type:'search',query:'νεφελη'}))[0],{id:'lemma:νεφελη',label:'νεφέλη',kind:'lemma'});
  await assert.rejects(e.run({type:'passage',id:'sbl:REV.1.999'}),/not found/);
});

test('scoped expansion keeps directed citations, parallel evidence, visible caps and reachability', async () => {
  const e=createQueryEngine({fetch:diskFetch}), seed='sbl:REV.1.7';
  const filters={...defaults,testament:'OT',relations:'cross_reference',limit:7};
  const first=await e.run({type:'graph',seed,filters});
  assert.equal(first.nodes.length,7);
  assert.equal(first.total-first.nodes.length,first.hidden);
  assert.ok(first.hidden>0);
  assert.ok(first.nodes.slice(1).every(n=>n.testament==='OT'));
  assert.match(first.explanation,/outside/);
  assert.ok(first.edges.every(e=>e.kind==='cross_reference' && typeof e.votes==='number'));
  const wanted='lxx:ps.21.17';
  const grown=await e.run({type:'graph',seed,filters,expanded:[wanted,'sbl:MAT.1.1']});
  assert.ok(grown.total>first.total);
  assert.ok(grown.nodes.some(n=>n.id===wanted));
  assert.ok(!grown.nodes.some(n=>n.id==='sbl:MAT.1.1'));
  assert.ok(grown.edges.some(e=>e.source===seed && e.target===wanted && e.evidence.includes('Rev.1.7 → Ps.22.16')));
  const seen=new Set([seed]);
  for(let j=0;j<grown.nodes.length;j++) for(const x of grown.edges) {
    if(seen.has(x.source)||seen.has(x.target)){seen.add(x.source);seen.add(x.target);}
  }
  assert.deepEqual([...seen].sort(),grown.nodes.map(n=>n.id).sort());
  const incoming=await e.run({type:'graph',seed:wanted,filters:{...filters,testament:'NT',limit:80},expanded:[seed]});
  assert.ok(incoming.edges.some(e=>e.source===seed && e.target===wanted && e.evidence.includes('Rev.1.7 → Ps.22.16')));
});

test('word concordance hydrates only a page, preserves token positions and scopes a source sense to its exact lemma', async () => {
  const paths=[],e=createQueryEngine({fetch:path=>{paths.push(path);return diskFetch(path);}});
  const f={...defaults,testament:'NT',limit:4};
  const q={type:'word',lemma:'νεφέλη',strong:'G3507',filters:f};
  const a=await e.run(q),b=await e.run({...q,offset:PAGE_SIZE});
  assert.equal(a.occurrences.length,PAGE_SIZE); assert.ok(a.total>PAGE_SIZE);
  assert.equal(b.offset,PAGE_SIZE); assert.equal(a.total,b.total);
  assert.equal((await e.run({...q,offset:a.total})).occurrences.length,0);
  const id=({passage,index})=>passage.id+'!'+index;
  assert.equal(b.occurrences.some(x=>new Set(a.occurrences.map(id)).has(id(x))),false);
  for (const x of [...a.occurrences,...b.occurrences]) {
    assert.equal(normalizeGreek(x.passage.tokens[x.index][1]),'νεφελη'); assert.equal(x.passage.source,'macula');
  }
  assert.ok(a.entries.some(x=>x.gloss && x.definition));
  assert.equal((await e.run({...q,strong:''})).entries.length,0,'a token with no lexical ID cannot borrow one from the page');
  assert.ok(a.graph.nodes.length<=4); assert.equal(a.graph.hidden,a.graph.total-a.graph.nodes.length);
  assert.ok(paths.filter(p=>p.includes('/chapters/')).length<=PAGE_SIZE*2);
  const sense={type:'word',lemma:'ὁ',sense:'unrendered',source:'openlxx',filters:defaults};
  const scoped=await e.run(sense); assert.ok(scoped.total>PAGE_SIZE);
  for(const {passage,index} of scoped.occurrences){
    assert.equal(passage.source,'openlxx'); assert.equal(passage.tokens[index][1],'ὁ');
    assert.equal(passage.tokens[index][6],'unrendered');
  }
  await assert.rejects(e.run({...sense,source:'macula'}),/source/);
  assert.equal((await e.run({...sense,lemma:'lemma-does-not-exist'})).total,0);
});

test('graph counts every distinct spelling hit without loading chapters for a common lemma',async()=>{
  const paths=[],e=createQueryEngine({fetch:path=>{paths.push(path);return diskFetch(path);}});
  const g=await e.run({type:'graph',seed:'lemma:ο',filters:{...defaults,relations:'lexical',testament:'NT',limit:5}});
  assert.ok(g.total>1000);assert.equal(g.nodes.length,5);
  assert.equal(g.edges.length,4);assert.equal(g.hidden,g.total-5);
  assert.equal(paths.some(p=>p.includes('/chapters/')),false);
  assert.ok(g.nodes.slice(1).every(n=>n.source==='macula'));
  const no=await e.run({type:'graph',seed:'lemma:ο',filters:{...defaults,relations:'cross_reference'}});
  assert.equal(no.total,1);assert.equal(no.edges.length,0);
});

test('overview respects book scope, available extras, edge rank and relation selection',async()=>{
  const e=createQueryEngine({fetch:diskFetch});
  const all=await e.run({type:'overview',filters:{...defaults,extras:true,limit:80}});
  const core=await e.run({type:'overview',filters:{...defaults,limit:80}});
  assert.equal(all.total-core.total,2);
  assert.ok(all.edges.length<=240);
  const nt=await e.run({type:'overview',filters:{...defaults,testament:'NT',relations:'lexical',limit:5}});
  assert.equal(nt.total,27);assert.equal(nt.nodes.length,5);assert.equal(nt.edges.length,0);
});

test('read errors remain retryable and the LRU excludes oversized JSON files',async()=>{
  let failure=true;
  const e=createQueryEngine({fetch:async path => failure ? new Response('missing',{status:404}) : diskFetch(path)});
  await assert.rejects(e.run({type:'manifest'}),/HTTP 404/);
  failure=false;assert.equal((await e.run({type:'manifest'})).version,1);
  const reads=[],signal=new AbortController().signal;
  const c=new JsonCache('', async path=>{reads.push(path);return Response.json(path);},7,2);
  for(const k of ['a','b','a','c','b','far-too-large','far-too-large'])await c.read(k,signal);
  assert.deepEqual(reads,['a','b','c','b','far-too-large','far-too-large']);
  assert.equal(c.stats().files,2);assert.equal(c.stats().bytes,6);
});

test('default loader calls browser fetch with its global receiver',async()=>{
  const saved=globalThis.fetch;
  try {
    globalThis.fetch=function(path) {
      assert.equal(this,globalThis,'native WorkerGlobalScope.fetch requires the global receiver');
      return diskFetch(path);
    };
    const engine=createQueryEngine();
    assert.equal((await engine.run({type:'manifest'})).version,1);
  } finally {globalThis.fetch=saved;}
});

test('chapter queries return every source verse and token unchanged in native order; missing IDs cannot select a nearby chapter',async()=>{
  const reads=[];
  const e=createQueryEngine({fetch:p=>{reads.push(p);return diskFetch(p);}});
  for (const [id,path] of [
    ['sbl:REV.1.7','/data/chapters/sbl-REV/1.json'],
    ['lxx:exod.37.4-5','/data/chapters/lxx-exod/37.json'],
    ['lxx:jer.25.1','/data/chapters/lxx-jer/25.json']
  ]) {
    const expected=await (await diskFetch(path)).json();
    const chapter=await e.run({type:'chapter',id});
    assert.deepEqual(chapter,expected);
    assert.ok(chapter.passages.some(p=>p.id===id));
    assert.ok(chapter.passages.every(p=>p.greek && p.tokens.length));
    assert.equal(reads.filter(p=>p===path).length,1);
  }
  const readsBefore=reads.length;
  for(const id of ['sbl:REV.1.999','sbl:REV.999.1','sbl:UNKNOWN.1.1','Rev.1.7','lemma:νεφελη']) {
    await assert.rejects(e.run({type:'chapter',id}),/Passage not found/);
  }
  assert.equal(reads.length,readsBefore);
  assert.deepEqual(reads,['/data/manifest.json','/data/chapters/sbl-REV/1.json','/data/chapters/lxx-exod/37.json','/data/chapters/lxx-jer/25.json']);
});

test('all direct connections remain pageable beyond the graph cap without fetching neighboring chapters',async()=>{
  const id='sbl:REV.1.7', reads=[];
  const e=createQueryEngine({fetch:p=>{reads.push(p);return diskFetch(p);}});
  const filters={...defaults,extras:true,limit:1};
  const q={type:'connections',id,filters,limit:9};
  const first=await e.run(q), rows=[...first.items];
  assert.ok(first.total>80 && first.neighbors>80);
  assert.ok(first.neighbors<first.total,'distinct nodes and source records differ');
  for(let offset=rows.length;offset<first.total;offset+=9) {
    const page=await e.run({...q,offset});
    assert.equal(page.offset,offset);assert.equal(page.total,first.total);
    rows.push(...page.items);
  }
  const refsPath=reads.find(p=>p.includes('/references/'));
  const indexed=(await (await diskFetch(refsPath)).json())[id];
  const referenceKey=r=>JSON.stringify([r.target,r.sourceRef,r.targetRef,r.votes,r.direction]);
  const refs=rows.filter(r=>r.reference);
  assert.deepEqual(refs.map(c=>referenceKey(c.reference)).sort(),indexed.map(referenceKey).sort());
  assert.equal(rows.length,first.total); assert.equal(new Set(rows.map(c=>c.node.id)).size,first.neighbors);
  assert.ok(refs.some(c=>c.reference.targetRef.includes('-')));
  for(const {node,edge,reference:r} of refs){
    assert.equal(node.id,r.target);
    assert.deepEqual([edge.source,edge.target],r.direction==='outgoing'?[id,r.target]:[r.target,id]);
  }
  const ot=await e.run({...q,filters:{...filters,testament:'OT',relations:'cross_reference'},limit:120});
  assert.equal(ot.total,refs.filter(c=>c.node.testament==='OT').length);
  assert.ok(ot.items.every(c=>c.reference && c.node.testament==='OT'));
  assert.deepEqual((await e.run({...q,offset:first.total})).items,[]);
  assert.deepEqual(reads.filter(p=>p.includes('/chapters/')),['/data/chapters/sbl-REV/1.json']);
  await assert.rejects(e.run({...q,id:'sbl:REV.1.999'}),/not found/);
});

test('direct connections for a spelling map to distinct passages within testament scope',async()=>{
  const e=createQueryEngine({fetch:diskFetch}),id='lemma:νεφέλη';
  const filters={...defaults,testament:'NT',relations:'lexical',limit:1};
  const q={type:'connections',id,filters,limit:120};
  const links=await e.run(q);
  assert.equal(links.id,'lemma:νεφελη'); assert.equal(links.total,links.neighbors);
  assert.ok(links.total>1);
  assert.ok(links.items.every(c=>c.node.testament==='NT' && c.edge.kind==='lexical' && c.edge.target===links.id && !c.reference));
  const word=await e.run({type:'word',lemma:'νεφέλη',filters});
  assert.equal(word.graph.total-1,links.neighbors);
  const none=await e.run({...q,filters:{...filters,relations:'cross_reference'}});
  assert.equal(none.total,0);
  assert.equal((await e.run({...q,limit:1000})).limit,120);
});

test('syntax queries return NT clause trees, frames, and cross-verse sentences, and report OT unavailability honestly',async()=>{
  const e=createQueryEngine({fetch:diskFetch});
  const phm=await e.run({type:'syntax',id:'sbl:PHM.1.1'});
  assert.equal(phm.available,true);
  assert.equal(phm.sentences.length,1);
  assert.deepEqual(phm.sentences[0].passageIds,['sbl:PHM.1.1','sbl:PHM.1.2']);
  assert.ok(Object.keys(phm.tokens).length===29);
  assert.ok(phm.edges.some(edge=>edge.kind==='coordinated_sibling'));

  const jhn=await e.run({type:'syntax',id:'sbl:JHN.1.1'});
  assert.equal(jhn.available,true);
  assert.ok(jhn.edges.some(edge=>edge.kind==='subject' || edge.kind==='predicate'));

  const ot=await e.run({type:'syntax',id:'lxx:gen.1.1'});
  assert.equal(ot.available,false);
  assert.match(ot.reason,/Open LXX/);
});

test('wordFamily queries return derivational structure, linked counts, and root-fallacy caution',async()=>{
  const e=createQueryEngine({fetch:diskFetch});
  const res=await e.run({type:'wordFamily',lemma:'παρακαλέω'});
  assert.equal(res.available,true);
  assert.deepEqual(res.family.roots,['καλέω']);
  assert.ok(res.family.prefixes.includes('παρά-'));
  assert.ok(res.linkedCounts['καλεω']?.count > 100);
  assert.match(res.caution,/not identical contextual meaning/);

  const missing=await e.run({type:'wordFamily',lemma:'λεμμαανυπαρκτο'});
  assert.equal(missing.available,false);
});
