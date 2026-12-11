// Deliberately synthetic attributions exercise parallel, conflicting readings independently of editorial choices.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createQueryEngine,diskFetch} from './query-support.mjs';
import {filterUniverse,validateUniverseBuffers} from '../src/universe-filter.ts';
import {parseLens} from '../src/lens-validation.ts';

const seed='sbl:REV.1.7', ot='lxx:dan.7.13', second='lxx:ps.21.17';
const f={testament:'all',relations:'all',extras:true,limit:6};
const row=(kind,id,target=ot)=>({id,kind,target,sourceRef:'Rev.1.7',targetRef:target===ot?'Dan.7.13':'Ps.22.16',
  direction:'outgoing',attribution:'Synthetic test editor',citation:'Synthetic citation, p. 10.',
  url:'https://example.org/fixture',note:'Synthetic note.'});
const rows=[row('quotation','test-quote'),row('allusion','test-allude'),row('echo','test-echo',second)];
function fixture(data=rows){
  const paths=[];
  const e=createQueryEngine({fetch:async path=>{
    paths.push(path);
    if(path.endsWith('/manifest.json')) {const m=await (await diskFetch(path)).json();m.stats.literaryReferences=data.length;return Response.json(m);}
    if(path.includes('/literary-references/')) return Response.json({[seed]:data,[ot]:data.filter(r=>r.target===ot).map(r=>({...r,target:seed,direction:'incoming'}))});
    return diskFetch(path);
  }});
  return {run:e.run,paths};
}
test('literary classifications are independently filterable with source provenance, direction, and stable evidence IDs',async()=>{
  const {run,paths}=fixture();
  for(const [id,n] of [[seed,3],[ot,2]]) {
    const r=await run({type:'connections',id,filters:{...f,relations:'literary'}});
    assert.equal(r.total,n); assert.equal(r.items.length,n);
    for(const {edge,literary,node,reference} of r.items) {
      assert.equal(edge.id,literary.id); assert.equal(edge.kind,literary.kind); assert.equal(edge.source,seed);
      assert.ok([ot,second].includes(edge.target)); assert.equal(node.id,id===seed?edge.target:seed);
      assert.equal(edge.evidenceUrl,literary.url); assert.match(edge.evidence,/Synthetic test editor/);
      assert.match(edge.evidence,/Synthetic citation, p. 10/);assert.match(edge.evidence,/Synthetic note/);
      assert.equal(reference,undefined); assert.equal(edge.votes,undefined);
    }
  }
  for(const [i,{kind}] of rows.entries()) {
    const r=await run({type:'graph',seed,filters:{...f,relations:kind}});
    assert.equal(r.edges.length,1);assert.equal(r.edges[0].id,rows[i].id);
    assert.equal(r.nodes.length,2);assert.match(r.explanation,/classified by its cited source/);
  }
  assert.equal(paths.some(p=>p.includes('/references/')||p.includes('/lemmas/')),false);
  const all=await run({type:'connections',id:seed,filters:f,limit:120});
  assert.deepEqual(all.items.slice(0,3).map(c=>c.edge.id),rows.map(r=>r.id));
  assert.ok(all.items.some(c=>c.node.id===ot && c.reference && c.edge.kind==='cross_reference'),
    'OpenBible remains separate even for the same neighboring passage');
  assert.equal((await run({type:'connections',id:ot,filters:{...f,relations:'echo'}})).total,0);
  assert.equal((await run({type:'connections',id:seed,filters:{...f,testament:'NT',relations:'literary'}})).total,0);
  const lemma=await run({type:'graph',seed:'lemma:ο',filters:{...f,relations:'literary'}});
  assert.equal(lemma.edges.length,0);
  const overview=await run({type:'overview',filters:{...f,relations:'quotation'}});
  assert.equal(overview.edges.length,0);assert.match(overview.explanation,/OpenBible references only/);
  const words=await run({type:'word',lemma:'νεφέλη',filters:{...f,relations:'allusion'}});
  assert.ok(words.total>0);assert.equal(words.graph.edges.length,0);
});
test('only ordinary web citation links are exposed to the reader as URLs',async()=>{
  const {run}=fixture(rows.map((r,i)=>({...r,url:['javascript:alert(1)','https://name:password@example.org/a','https://example.org/a#L4'][i]})));
  const result=await run({type:'connections',id:seed,filters:{...f,relations:'literary'}});
  assert.deepEqual(result.items.map(e=>e.edge.evidenceUrl),[undefined,undefined,'https://example.org/a#L4']);
});
test('a legacy dataset without literary metadata never attempts to load nonexistent literary shards',async()=>{
  const {run}=createQueryEngine({fetch:async p=>{
    if(p.endsWith('/manifest.json')) {const m=await(await diskFetch(p)).json();delete m.stats.literaryReferences;return Response.json(m);}
    assert.equal(p.includes('/literary-references/'),false);return diskFetch(p);
  }});
  const r=await run({type:'connections',id:seed,filters:{...f,relations:'literary'}});
  assert.equal(r.total,0);
});
test('full universe pairs include each classified assertion independently, without changing generic or lexical counts',()=>{
  const u={version:1,dataset:'fixture',books:[{id:'nt',testament:'NT'},{id:'ot',testament:'OT'}],
    nodes:[{kind:'passage',book:'nt'},{kind:'passage',book:'ot'},{kind:'passage',book:'ot'},{kind:'lemma'}],
    stats:{nodes:4,passages:3,lemmas:1,edges:5,crossReferences:1,lexical:1,literaryReferences:3},
    literaryReferences:rows.map((r,i)=>({id:r.id,kind:r.kind,source:0,target:i===2?2:1}))};
  const cross=Uint32Array.from([0,1]),lex=Uint32Array.from([2,3]),pos=new Float32Array(12);
  validateUniverseBuffers(u,pos,cross,lex);
  const all=filterUniverse(u,cross,lex,f);
  assert.deepEqual([...all.cross],[0,1,0,1,0,1,0,2]);assert.equal(all.crossReferences,1);assert.equal(all.literaryReferences,3);assert.equal(all.lex,lex);
  const quotation=filterUniverse(u,cross,lex,{...f,relations:'quotation'});
  assert.deepEqual([...quotation.nodeIndices],[0,1]);assert.deepEqual([...quotation.cross],[0,1]);assert.equal(quotation.lex.length,0);
  const echo=filterUniverse(u,cross,lex,{...f,relations:'echo'});
  assert.deepEqual([...echo.nodeIndices],[0,2]);
  const generic=filterUniverse(u,cross,lex,{...f,relations:'cross_reference'});
  assert.equal(generic.cross,cross);assert.equal(generic.literaryReferences,0);
  const nt=filterUniverse(u,cross,lex,{...f,testament:'NT',relations:'literary'});assert.equal(nt.nodeIndices.length,0);assert.equal(nt.cross.length,0);
  for(const change of [refs=>refs[1].id=refs[0].id, refs=>refs[0].target=3, refs=>{refs[0].source=1;refs[0].target=0;}, refs=>refs[0].kind='unknown',refs=>refs.pop()]){
    const bad=structuredClone(u);change(bad.literaryReferences);assert.throws(()=>validateUniverseBuffers(bad,pos,cross,lex));
  }
});
test('curated literary filters round-trip in versioned lenses',()=>{
  for(const relations of ['literary','quotation','allusion','echo']){
    const lens={version:1,dataset:'fixture',name:'Study',question:'',assumptions:'',filters:{...f,relations},seed,expanded:[]};
    assert.deepEqual(parseLens(JSON.parse(JSON.stringify(lens)),'fixture'),lens);
  }
});

test('every distributed literary assertion links the same passages and citation through both worker lookups and the full map',async()=>{
  const e=createQueryEngine({fetch:diskFetch}),m=await e.run({type:'manifest'});
  const u=await (await diskFetch('/data/universe.json')).json();
  assert.equal(u.dataset,m.dataset);
  assert.equal(u.literaryReferences.length,m.stats.literaryReferences);
  assert.ok(u.literaryReferences.length>0);
  const results=new Map(),ids=new Set();
  async function published(id){
    if(!results.has(id)){
      const rows=[];
      do {
        const r=await e.run({type:'connections',id,filters:{...f,relations:'literary'},offset:rows.length,limit:120});
        rows.push(...r.items);
        if(rows.length===r.total) break;
        assert.ok(r.items.length,'pagination must advance');
      }while(true);
      results.set(id,new Map(rows.map(c=>[c.edge.id,c])));
    }
    return results.get(id);
  }
  for(const r of u.literaryReferences){
    assert.ok(!ids.has(r.id));ids.add(r.id);
    const a=u.nodes[r.source],b=u.nodes[r.target];
    assert.equal(a.testament,'NT');assert.equal(b.testament,'OT');
    for(const [endpoint,direction] of [[a,'outgoing'],[b,'incoming']]){
      const c=(await published(endpoint.id)).get(r.id);
      assert.ok(c,r.id);assert.equal(c.edge.source,a.id);assert.equal(c.edge.target,b.id);
      assert.equal(c.edge.kind,r.kind);assert.equal(c.literary.direction,direction);
      assert.ok(c.edge.evidence.includes(c.literary.attribution) && c.edge.evidence.includes(c.literary.citation));
      assert.ok(c.edge.evidenceUrl.startsWith('https://'));
    }
  }
});
