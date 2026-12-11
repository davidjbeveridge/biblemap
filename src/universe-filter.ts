import type {Filters} from './types';
import type {Universe} from './universe-types';

const NO_EDGES = new Uint32Array(0);

/** Validate downloaded resources together once, before giving their arrays to WebGL. */
export function validateUniverseBuffers(u:Universe, positions:Float32Array, cross:Uint32Array, lex:Uint32Array, dataset?:string):void {
  const s = u.stats;
  if (u.version !== 1 || (dataset !== undefined && u.dataset !== dataset)
    || !s || Object.values(s).some(n => !Number.isSafeInteger(n) || n < 0)
    || s.nodes !== u.nodes.length || s.nodes !== s.passages+s.lemmas || s.edges !== s.crossReferences+s.lexical+(s.literaryReferences??0)
    || (u.literaryReferences?.length??0) !== (s.literaryReferences??0)
    || positions.length !== 3*s.nodes || cross.length !== 2*s.crossReferences || lex.length !== 2*s.lexical)
    throw new Error('Full graph metadata and binary lengths disagree. Reload the dataset.');
  const books = new Map(u.books.map(b => [b.id,b]));
  for (let i=0; i<u.nodes.length; i++) {
    const node = u.nodes[i];
    if (!node || node.kind !== (i < s.passages ? 'passage' : 'lemma') || (i < s.passages && !books.has(node.book!)))
      throw new Error('Full graph node metadata disagrees with its index.');
  }
  for (const c of positions) if (!Number.isFinite(c)) throw new Error('Full graph contains invalid positions.');
  for (const ix of cross) if (ix >= s.passages) throw new Error('Full graph cross-reference endpoint is invalid.');
  const assertions = new Set<string>();
  for (const r of u.literaryReferences ?? []) {
    if (!Number.isSafeInteger(r.source) || !Number.isSafeInteger(r.target) || r.source<0 || r.target<0
      || r.source>=s.passages || r.target>=s.passages || typeof r.id!=='string' || !r.id || assertions.has(r.id)
      || !['quotation','allusion','echo'].includes(r.kind)
      || books.get(u.nodes[r.source].book!)?.testament!=='NT' || books.get(u.nodes[r.target].book!)?.testament!=='OT')
      throw new Error('Full graph literary assertion is invalid.');
    assertions.add(r.id);
  }
  for (let i=0; i<lex.length; i+=2) {
    if (lex[i] >= s.passages || lex[i+1] < s.passages || lex[i+1] >= s.nodes)
      throw new Error('Full graph lexical endpoint is invalid.');
  }
}

/**
 * Project the corpus's index arrays into the selected scope. Node IDs in all
 * returned buffers still index u.nodes and the original position attribute.
 * Filters.limit controls only local inspection, never this full graph.
 */
export function filterUniverse(u:Universe, cross:Uint32Array, lex:Uint32Array, f:Filters) {
  const visible = new Uint8Array(u.nodes.length);
  let passages = 0, lemmas = 0;
  const books = new Map(u.books.map(b=>[b.id,b]));
  for (let i=0; i<u.stats.passages; i++) {
    const book = books.get(u.nodes[i].book!);
    if (book && (f.extras || !book.extra) && (f.testament === 'all' || f.testament === book.testament)) {
      visible[i] = 1; passages++;
    }
  }
  // First count exact lengths, then allocate only the admitted subset. With no literary overlay
  // the full view reuses both downloaded endpoint buffers. Parallel records retain order.
  let crossOut:Uint32Array = NO_EDGES, lexOut:Uint32Array = NO_EDGES;
  if (f.relations === 'all' || f.relations === 'cross_reference') {
    if (passages === u.stats.passages) crossOut = cross;
    else {
      let size=0;
      for(let i=0;i<cross.length;i+=2) if(visible[cross[i]] && visible[cross[i+1]]) size+=2;
      if(size === cross.length) crossOut = cross;
      else if(size) {
        crossOut = new Uint32Array(size);
        for(let i=0,j=0;i<cross.length;i+=2) if(visible[cross[i]] && visible[cross[i+1]]) {
          crossOut[j++]=cross[i]; crossOut[j++]=cross[i+1];
        }
      }
    }
  }
  const crossReferences = crossOut.length/2;
  const classifiedOnly = !['all','cross_reference','lexical'].includes(f.relations);
  const admitted = f.relations==='all' || classifiedOnly ? (u.literaryReferences ?? []).filter(r=>
    visible[r.source] && visible[r.target] && (f.relations==='all' || f.relations==='literary' || f.relations===r.kind)) : [];
  if (classifiedOnly) {
    visible.fill(0); passages=0;
    for (const r of admitted) for (const i of [r.source,r.target]) if (!visible[i]) {visible[i]=1; passages++;}
  }
  if (admitted.length) {
    const combined = new Uint32Array(crossOut.length+admitted.length*2);
    combined.set(crossOut);
    let i = crossOut.length;
    for (const r of admitted) {combined[i++]=r.source; combined[i++]=r.target;}
    crossOut=combined;
  }
  if (f.relations === 'all' || f.relations === 'lexical') {
    let size=0;
    for(let i=0;i<lex.length;i+=2) {
      if (!visible[lex[i]]) continue;
      size+=2;
      const lemma=lex[i+1];
      if(!visible[lemma]) {visible[lemma]=1;lemmas++;}
    }
    if(size === lex.length) lexOut=lex;
    else if(size) {
      lexOut=new Uint32Array(size);
      for(let i=0,j=0;i<lex.length;i+=2) if(visible[lex[i]]) {lexOut[j++]=lex[i];lexOut[j++]=lex[i+1];}
    }
  }
  const nodeIndices = new Uint32Array(passages+lemmas);
  for(let i=0,j=0;i<visible.length;i++) if(visible[i]) nodeIndices[j++]=i;
  return {nodeIndices, cross:crossOut, lex:lexOut, crossReferences, literaryReferences:admitted.length, visible, passages, lemmas};
}
