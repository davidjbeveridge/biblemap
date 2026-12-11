import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {filterUniverse,validateUniverseBuffers} from '../src/universe-filter.ts';

const ids = ['a','b','c','d','a+','b+','c+','both'];
const books = [
  {id:'ot',testament:'OT',extra:false},
  {id:'nt',testament:'NT',extra:false},
  {id:'extra',testament:'OT',extra:true}
];
const cross = Uint32Array.from([0,1, 0,1, 1,0, 2,1, 1,1]);
const lex = Uint32Array.from([0,4, 0,7, 1,5, 1,7, 2,6]);
const u = {
  version:1, dataset:'fixture', books,
  nodes:ids.map((id,i)=>i<4 ? {id,kind:'passage',book:['ot','nt','extra','nt'][i]} : {id,kind:'lemma'}),
  stats:{nodes:8,passages:4,lemmas:4,crossReferences:5,lexical:5,edges:10}
};
const positions = new Float32Array(u.stats.nodes*3);
const defaults = {testament:'all', relations:'all', extras:true, limit:1};

test('full graph keeps every typed index, parallel edge, direction and isolated passage even with a local limit of one', () => {
  validateUniverseBuffers(u,positions,cross,lex,'fixture');
  const r=filterUniverse(u,cross,lex,defaults);
  assert.deepEqual([...r.nodeIndices],[0,1,2,3,4,5,6,7]);
  assert.equal(r.passages,4); assert.equal(r.lemmas,4);
  assert.equal(r.cross,cross); assert.equal(r.lex,lex);
});

test('scope retains original pick IDs and hides lemma points with no visible supporting passage', () => {
  const r=filterUniverse(u,cross,lex,{...defaults,testament:'NT'});
  // Picking visible attribute index 2 refers to the original #5 lemma, never #2.
  assert.deepEqual([...r.nodeIndices],[1,3,5,7]); assert.equal(u.nodes[r.nodeIndices[2]].id,'b+');
  assert.deepEqual([...r.visible],[0,1,0,1,0,1,0,1]); assert.equal(r.passages,2);assert.equal(r.lemmas,2);
  assert.deepEqual([...r.cross],[1,1]); assert.deepEqual([...r.lex],[1,5,1,7]);
  const noExtra=filterUniverse(u,cross,lex,{...defaults,extras:false});
  assert.deepEqual([...noExtra.cross],[0,1,0,1,1,0,1,1]);
  assert.deepEqual([...noExtra.nodeIndices],[0,1,3,4,5,7]);
  const onlyCross=filterUniverse(u,cross,lex,{...defaults,relations:'cross_reference'});
  assert.deepEqual([...onlyCross.nodeIndices],[0,1,2,3]); assert.equal(onlyCross.lex.length,0);
  const onlyWords=filterUniverse(u,cross,lex,{...defaults,relations:'lexical'});
  assert.equal(onlyWords.cross.length,0);assert.equal(onlyWords.lex,lex);
});

test('invalid endpoints, nonfinite positions, lengths and mixed editions fail before GPU upload', () => {
  assert.throws(()=>validateUniverseBuffers(u,positions,cross,lex,'other'),/disagree/);
  assert.throws(()=>validateUniverseBuffers(u,positions,cross.subarray(1),lex),/length/);
  const badPositions=positions.slice();badPositions[3]=NaN;
  assert.throws(()=>validateUniverseBuffers(u,badPositions,cross,lex),/position/);
  const badCross=cross.slice();badCross[0]=4;
  assert.throws(()=>validateUniverseBuffers(u,positions,badCross,lex),/cross-reference/);
  const badLex=lex.slice();badLex[1]=2;
  assert.throws(()=>validateUniverseBuffers(u,positions,cross,badLex),/lexical/);
});

test('real full view admits every generated passage, lemma and indexed relation', async () => {
  const dir = new URL('../public/data/', import.meta.url);
  const meta=JSON.parse(await readFile(new URL('universe.json',dir)));
  const read=async (name,Type) => {
    const b=await readFile(new URL(name,dir));
    return new Type(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));
  };
  const [pos,cr,l,manifest]=await Promise.all([read(meta.positionsFile,Float32Array),read(meta.crossReferencesFile,Uint32Array),
    read(meta.lexicalFile,Uint32Array),readFile(new URL('manifest.json',dir)).then(JSON.parse)]);
  validateUniverseBuffers(meta,pos,cr,l,manifest.dataset);
  const full=filterUniverse(meta,cr,l,defaults);
  assert.equal(full.nodeIndices.length,meta.stats.nodes);
  assert.equal(full.passages,manifest.stats.passages);assert.equal(full.lemmas,manifest.stats.lemmas);
  assert.equal(full.cross.length+full.lex.length,meta.stats.edges*2);
  assert.equal(full.crossReferences,cr.length/2);assert.deepEqual(full.cross.subarray(0,cr.length),cr);assert.equal(full.lex,l);
  const nt=filterUniverse(meta,cr,l,{...defaults,testament:'NT',extras:false});
  assert.equal(nt.passages,manifest.books.filter(b=>b.testament==='NT').reduce((n,b)=>n+b.passages,0));
  for (const arr of [nt.cross,nt.lex]) for(const ix of arr) if(!nt.visible[ix]) assert.fail('Hidden endpoint survived');
  assert.ok(nt.lemmas<full.lemmas && nt.lemmas>0 && nt.cross.length>0 && nt.lex.length>0);
});
