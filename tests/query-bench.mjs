// Local file reads in Node. Cold means a fresh query cache, with OS cache unchanged.
import {createQueryEngine,diskFetch} from './query-support.mjs';
const f={testament:'all',extras:false,relations:'all',limit:18};
for(const [label,q] of [
  ['Revelation 1:7 graph',{type:'graph',seed:'sbl:REV.1.7',filters:f}],
  ['ἀρχή spelling lookup',{type:'search',query:'ἀρχή'}],
  ['ἀρχή occurrences',{type:'word',lemma:'ἀρχή',filters:f}],
  ['ὁ common-spelling graph',{type:'graph',seed:'lemma:ο',filters:f}]
]) {
  let reads=0,bytes=0;
  const engine=createQueryEngine({fetch:async path=>{
    const response=await diskFetch(path); const buffer=await response.arrayBuffer(); reads++; bytes+=buffer.byteLength;
    return new Response(buffer);
  }});
  const run=async()=>{const t=performance.now(),r=await engine.run(q);return {ms:performance.now()-t,r};};
  const {ms:cold,r}=await run(),coldReads=reads,coldBytes=bytes,warm=[];
  for(let i=0;i<7;i++) warm.push((await run()).ms);
  warm.sort((a,b)=>a-b);
  console.log(JSON.stringify({query:label,coldMs:+cold.toFixed(2),warmMedianMs:+warm[3].toFixed(2),
    coldReads,coldBytes,warmReads:reads-coldReads,cache:engine.stats(),result:r.nodes?{nodes:r.nodes.length,edges:r.edges.length,total:r.total,hidden:r.hidden}:r.occurrences?{page:r.occurrences.length,total:r.total}:r[0]}));
}
