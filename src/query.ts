import { bcv_parser } from 'bible-passage-reference-parser/esm/bcv_parser.js';
import * as en from 'bible-passage-reference-parser/esm/lang/en.js';
import { JsonCache } from './query-cache.js';
import type {Book, Chapter, ChapterSyntax, ConnectionPage, CrossReference, DirectConnection, ExternalSyntaxTarget, Filters, GraphResult, LexicalEntry, LiteraryReference, Manifest, MapEdge, MapNode, Passage, PassageSyntaxResult, Query, Result, SyntaxGroup, SyntaxToken, WordFamily, WordFamilyLink, WordFamilyResult, WordResult} from './types';

export const PAGE_SIZE = 12;
export const normalizeGreek = (s:string) => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('ς','σ');
export function bucket(key:string) {
  let h = 2166136261;
  for (const b of new TextEncoder().encode(key)) h = Math.imul(h ^ b,16777619);
  return (h >>> 0) % 128;
}
type Posting = [string,number];
type Directory = [string,string,number][];
type Candidate = DirectConnection;
type Neighbors = () => Iterable<Candidate>;
type Options = {base?:string; fetch?:typeof fetch; maxBytes?:number; maxFiles?:number};
const dictGet = <T>(obj:Record<string,T>,k:string) => Object.hasOwn(obj,k) ? obj[k] : undefined;
const unwrap = (s:string) => s.startsWith('lemma:') ? s.slice(6) : s;
const scope = (b:Book|undefined,f:Filters) => !!b && (f.extras || !b.extra) && (f.testament === 'all' || b.testament === f.testament);
const clamp = (x:number,min:number,max:number) => Math.min(max,Math.max(min,Number.isFinite(x) ? Math.trunc(x) : min));
const cap = (f:Filters) => clamp(f.limit,1,80);
const idBook = (id:string) => id.split('.',1)[0];
const edgeId = (...parts:string[]) => JSON.stringify(parts);
const spellingNote = 'A lexical edge matches lemma spelling after removing accents and normalizing sigma. It does not establish shared meaning or literary dependence.';
const refNote = 'OpenBible cross-references retain citation direction. Votes measure popularity. Ranges open at their mapped start.';
const nativeParts = (id:string) => /^((?:sbl|lxx):[\w-]{1,48})\.(\d{1,3})\.(.{1,64})$/u.exec(id);
const includesLexical = (r:Filters['relations']) => r==='all' || r==='lexical';
const includesGeneric = (r:Filters['relations']) => r==='all' || r==='cross_reference';
const includesLiterary = (r:Filters['relations']) => r!=='cross_reference' && r!=='lexical';
const literaryNote = 'Each literary connection is classified by its cited source. Direction runs from the New Testament use to the cited Old Testament text.';
function evidenceUrl(value:string) {
  try {const u=new URL(value); return /^(https?:)$/.test(u.protocol) && !u.username && !u.password ? u.href : undefined;}
  catch {return undefined;}
}
const defaults = new AbortController().signal;

export function createQueryEngine(o:Options={}) {
  const cache = new JsonCache((o.base ?? '/data/').replace(/\/?$/,'/'),o.fetch ?? globalThis.fetch.bind(globalThis),o.maxBytes ?? 24*1024*1024,o.maxFiles ?? 128);
  const parser = new bcv_parser(en);
  parser.set_options({testaments:'ona',osis_compaction_strategy:'bcv',book_alone_strategy:'full'});
  const bookMaps = new WeakMap<Manifest,Map<string,Book>>();
  const manifest = (s:AbortSignal) => cache.read<Manifest>('manifest.json',s);
  const books = (m:Manifest) => {
    let b = bookMaps.get(m);
    if (!b) {b = new Map(m.books.map(book=>[book.id,book])); bookMaps.set(m,b);}
    return b;
  };
  const chapter = (b:Book,n:number,s:AbortSignal) => cache.read<Chapter>(`chapters/${b.id.replace(':','-')}/${n}.json`,s);
  async function locatePassage(id:string,m:Manifest,s:AbortSignal) {
    const parts = nativeParts(id);
    if (!parts) return undefined;
    const book = books(m).get(parts[1]), n = Number(parts[2]);
    if (!book || !book.chapters.includes(n)) return undefined;
    const data = await chapter(book,n,s);
    const p = data.passages.find(p=>p.id===id && p.book===book.id && p.chapter===n);
    return p ? {passage:p, chapter:data} : undefined;
  }
  async function requireLocation(id:string,m:Manifest,s:AbortSignal) {
    const loc = await locatePassage(id,m,s);
    if (!loc) throw new Error(`Passage not found in this dataset: ${id.slice(0,128)}`);
    return loc;
  }
  async function requirePassage(id:string,m:Manifest,s:AbortSignal) {
    return (await requireLocation(id,m,s)).passage;
  }
  async function lookup<T>(dir:string,key:string,s:AbortSignal) {
    const index = await cache.read<Record<string,T>>(`${dir}/${bucket(key)}.json`,s);
    return dictGet(index,key);
  }
  async function resolve(q:string,m:Manifest,s:AbortSignal):Promise<Passage[]> {
    const text = q.trim();
    if (!text || text.length>180) return [];
    if (/^(lxx|sbl):/.test(text)) {
      const book = books(m).get(text);
      const first = book?.chapters.length ? (await chapter(book,book.chapters[0],s)).passages[0] : (await locatePassage(text,m,s))?.passage;
      return first ? [first] : [];
    }
    // The English parser does not recognize every edition title (e.g. Psalms
    // of Solomon). Resolve a known alias only through its verified OSIS mapping.
    const named = /^(.+?)\s+(\d{1,3}):(\d{1,3}[a-z]{0,3})$/iu.exec(text);
    if (named) {
      const name = named[1].toLowerCase();
      const matching = m.books.filter(b=>b.osis.length===1 && b.aliases.some(a=>a.toLowerCase()===name));
      if (matching.length===1) {
        const key = matching[0].osis[0]+'.'+named[2]+'.'+named[3].toLowerCase();
        return Promise.all((await lookup<string[]>('resolve',key,s) ?? []).map(id=>requirePassage(id,m,s)));
      }
    }
    // Parser canonicalization drops verse suffixes. Preserve an explicit subverse
    // or combined coordinate and require an actual source mapping for it.
    const literal = /^([1-4]?[a-z]+)\.(\d{1,3})\.(\d{1,3}[a-z]{0,3}(?:[-,]\d{1,3}[a-z]{0,3})*)$/iu.exec(text);
    if (literal) {
      const osis = m.books.flatMap(b=>b.osis).find(code=>code.toLowerCase()===literal[1].toLowerCase());
      if (osis) {
        const mapped = await lookup<string[]>('resolve',osis+'.'+literal[2]+'.'+literal[3].toLowerCase(),s);
        if (mapped?.length) return Promise.all(mapped.map(id=>requirePassage(id,m,s)));
      }
    }
    const subverse = /^(.+[.:]\d+)([a-z]{1,3})$/iu.exec(text);
    if (!subverse && /[.:]\d+[a-z]|\btitle\b/iu.test(text)) return [];
    const parsed = subverse ? subverse[1] : text;
    parser.parse(parsed);
    const refs = parser.osis_and_indices();
    if (refs.length !== 1 || refs[0].indices[0] !== 0 || refs[0].indices[1] !== parsed.length) return [];
    const keys = [...new Set(refs[0].osis.split(',').slice(0,12).map(r => r.split('-')[0]+(subverse?.[2].toLowerCase() ?? '')))];
    const groups = await Promise.all(keys.map(key => lookup<string[]>('resolve',key,s)));
    const ids = [...new Set(groups.flatMap(g=>g ?? []))].slice(0,24);
    return Promise.all(ids.map(id => requirePassage(id,m,s)));
  }
  function passageNode(id:string,m:Manifest):MapNode {
    const b = books(m).get(idBook(id))!;
    const parts = nativeParts(id);
    if (!b || !parts) throw new Error('Dataset contains an invalid passage link.');
    return {id,label:`${b.name} ${parts[2]}:${parts[3]}`,kind:'passage',source:b.source,testament:b.testament};
  }
  const lemmaNode = (lemma:string):MapNode => ({id:`lemma:${normalizeGreek(lemma)}`,label:lemma,kind:'lemma'});
  const directory = (s:AbortSignal) => cache.read<Directory>('lemma-directory.json',s);
  function lexicalEdge(pid:string,lid:string,source:string):MapEdge {
    return {id:edgeId('lexical',pid,lid),source:pid,target:lid,kind:'lexical',label:'Matching lemma spelling',evidence:`${source === 'macula' ? 'Macula SBLGNT' : 'Open LXX'} token analysis. ${spellingNote}`};
  }

  async function neighbors(id:string,f:Filters,m:Manifest,s:AbortSignal):Promise<Neighbors> {
    if (id.startsWith('lemma:')) {
      if (!includesLexical(f.relations)) return function*(){};
      const postings = await lookup<Posting[]>('lemmas',unwrap(id),s) ?? [];
      return function*() {
        let last = '';
        for (const [pid] of postings) {
          if (last === pid) continue;
          last = pid;
          const b = books(m).get(idBook(pid));
          if (scope(b,f)) yield {node:passageNode(pid,m),edge:lexicalEdge(pid,id,b!.source)};
        }
      };
    }
    const [p,refs,literary] = await Promise.all([
      requirePassage(id,m,s),
      includesGeneric(f.relations) ? lookup<CrossReference[]>('references',id,s) : [],
      includesLiterary(f.relations) && m.stats.literaryReferences ? lookup<LiteraryReference[]>('literary-references',id,s) : []
    ]);
    const lexical = new Map<string,Candidate>();
    if (includesLexical(f.relations)) for (const t of p.tokens) {
      if (!t[1]) continue;
      const node = lemmaNode(t[1]);
      if (!lexical.has(node.id)) lexical.set(node.id,{node,edge:lexicalEdge(id,node.id,p.source)});
    }
    const sorted = [...(refs ?? [])].sort((a,b)=>b.votes-a.votes);
    return function*() {
      for (const r of literary ?? []) {
        if ((f.relations!=='all' && f.relations!=='literary' && f.relations!==r.kind) || !scope(books(m).get(idBook(r.target)),f)) continue;
        const [from,to] = r.direction==='outgoing' ? [id,r.target] : [r.target,id];
        const label = r.kind[0].toUpperCase()+r.kind.slice(1);
        const edge:MapEdge = {id:r.id,source:from,target:to,kind:r.kind,label,
          evidence:`${r.attribution} identifies ${r.sourceRef} → ${r.targetRef} as ${r.kind==='quotation'?'a':'an'} ${r.kind}. ${r.citation}${r.note?' '+r.note:''}`,
          evidenceUrl:evidenceUrl(r.url)};
        yield {node:passageNode(r.target,m),edge,literary:r};
      }
      const words = lexical.values();
      let seen = 0;
      for (const r of sorted) {
        if (!scope(books(m).get(idBook(r.target)),f)) continue;
        const [from,to] = r.direction === 'outgoing' ? [id,r.target] : [r.target,id];
        const edge:MapEdge = {
          id:edgeId('cross_reference',from,to,r.sourceRef,r.targetRef),source:from,target:to,kind:'cross_reference',
          label:'OpenBible cross-reference', evidence:`OpenBible.info: ${r.sourceRef} → ${r.targetRef}. ${r.votes} votes. ${refNote}`,votes:r.votes
        };
        yield {node:passageNode(r.target,m),edge,reference:r};
        if (++seen % 2 === 0) {const w = words.next(); if (!w.done) yield w.value;}
      }
      yield* words;
    };
  }

  async function connections(q:Extract<Query,{type:'connections'}>,m:Manifest,s:AbortSignal):Promise<ConnectionPage> {
    const id = q.id.startsWith('lemma:') ? 'lemma:'+normalizeGreek(unwrap(q.id)) : q.id;
    if (id.startsWith('lemma:') && !(await directory(s)).some(r=>r[0]===unwrap(id)))
      throw new Error('Lemma spelling not found in this dataset.');
    const offset = clamp(q.offset ?? 0,0,Number.MAX_SAFE_INTEGER);
    const limit = clamp(q.limit ?? 24,1,120);
    const iterate = await neighbors(id,q.filters,m,s);
    const items:DirectConnection[] = [];
    const adjacent = new Set<string>();
    let total = 0;
    for (const c of iterate()) {
      // A mapped cross-reference to its own passage appears in both directions in the
      // inverse lookup. It represents one source record. Preserve all parallel records.
      if (c.reference?.direction==='incoming' && c.node.id===id) continue;
      adjacent.add(c.node.id);
      if (total>=offset && items.length<limit) items.push(c);
      if (++total%2048===0) {await new Promise<void>(ok=>setTimeout(ok,0)); s.throwIfAborted();}
    }
    return {id,items,total,neighbors:adjacent.size,offset:Math.min(offset,total),limit};
  }
  async function graph(seed:string,f:Filters,expanded:string[],m:Manifest,s:AbortSignal):Promise<GraphResult> {
    const limit = cap(f);
    const requests = new Set(expanded.slice(0,24));
    let center:MapNode;
    if (seed.startsWith('lemma:')) {
      const key = normalizeGreek(unwrap(seed));
      const hit = (await directory(s)).find(r=>r[0]===key);
      if (!hit) throw new Error('Lemma spelling not found in this dataset.');
      center = {...lemmaNode(hit[1]),count:hit[2],center:true};
    } else {
      const p = await requirePassage(seed,m,s);
      center = {...passageNode(p.id,m),label:p.label,center:true};
    }
    const visible = new Map<string,MapNode>([[center.id,center]]);
    const all = new Set<string>([center.id]);
    const edges = new Map<string,MapEdge>();
    const groups:{first:Candidate[]; iterate:Neighbors}[] = [];
    const frontier = [center.id];
    let steps = 0;
    const pause = async () => {await new Promise<void>(ok=>setTimeout(ok,0)); s.throwIfAborted();};
    // Only expand nodes reachable through enabled edges. Remember one witness edge per
    // displayed node so later edge truncation can never strand a node.
    for (let i=0;i<frontier.length;i++) {
      const id = frontier[i];
      const iterate = await neighbors(id,f,m,s);
      const first = new Map<string,Candidate>();
      for (const c of iterate()) {
        if (++steps%2048===0) await pause();
        all.add(c.node.id);
        if (first.size < limit && !first.has(c.node.id) && c.node.id!==id) first.set(c.node.id,c);
        if (requests.has(c.node.id) && !visible.has(c.node.id) && visible.size < limit) {
          visible.set(c.node.id,c.node); edges.set(c.edge.id,c.edge); frontier.push(c.node.id);
        }
      }
      groups.push({first:[...first.values()],iterate});
    }
    for (let i=0;i<limit && visible.size<limit;i++) {
      for (const group of groups) {
        const c = group.first[i];
        if (!c || visible.has(c.node.id)) continue;
        visible.set(c.node.id,c.node); edges.set(c.edge.id,c.edge);
        if (visible.size===limit) break;
      }
    }
    // Always include connecting edges first. Cap additional parallel/cross edges.
    const maxEdges = 3*limit;
    let edgeOverflow = false;
    for (const group of groups) {
      for (const c of group.iterate()) {
        if (++steps%2048===0) await pause();
        const e = c.edge;
        if (!visible.has(e.source) || !visible.has(e.target) || edges.has(e.id)) continue;
        if (edges.size >= maxEdges) {edgeOverflow=true; break;}
        edges.set(e.id,e);
      }
      if (edgeOverflow) break;
    }
    const outside = center.kind === 'passage' && !scope(books(m).get(idBook(seed)),f);
    const notes = [
      `${all.size} distinct nodes in the selected neighborhoods after scope and relation filters, including the starting node.`,
      outside ? 'The starting passage remains visible outside the selected scope. Testament and book filters apply to neighboring passages.' : '',
      includesLiterary(f.relations) && m.stats.literaryReferences ? literaryNote : '',
      includesGeneric(f.relations) ? refNote : '', includesLexical(f.relations) ? spellingNote : '',
      edgeOverflow ? `Visible links capped at ${maxEdges}.` : '',
      'An empty neighborhood means no matching indexed evidence was found.'
    ];
    return {nodes:[...visible.values()],edges:[...edges.values()],total:all.size,hidden:all.size-visible.size,explanation:notes.filter(Boolean).join(' ')};
  }
  async function word(q:Extract<Query,{type:'word'}>,m:Manifest,s:AbortSignal):Promise<WordResult> {
    const exact = unwrap(q.lemma);
    const key = normalizeGreek(exact);
    if (!key || key.length>180) throw new Error('Enter a valid lemma spelling.');
    if (q.sense && (q.source !== 'openlxx' || q.lemma.startsWith('lemma:'))) throw new Error('A sense search needs the exact Open LXX lemma and its source.');
    const records = q.sense
      ? dictGet(await lookup<Record<string,Posting[]>>('senses',exact,s) ?? {},q.sense) ?? []
      : await lookup<Posting[]>('lemmas',key,s) ?? [];
    const matches = records.filter(([id])=>{
      const b = books(m).get(idBook(id));
      return scope(b,q.filters) && (!q.sense || b?.source===q.source);
    });
    const offset = clamp(q.offset ?? 0,0,matches.length);
    const page = matches.slice(offset,offset+PAGE_SIZE);
    const pageIds = [...new Set(page.map(([id])=>id))];
    const passages = new Map((await Promise.all(pageIds.map(id=>requirePassage(id,m,s)))).map(p=>[p.id,p]));
    const occurrences = page.map(([id,index])=>{
      const passage = passages.get(id)!;
      const token = passage.tokens[index];
      if (!token || normalizeGreek(token[1])!==key ||
        (q.sense && (passage.source!==q.source || token[1]!==exact || token[6]!==q.sense))) throw new Error('Word index and chapter disagree. Reload the dataset.');
      return {passage,index};
    });
    // A clicked token can supply its lexical ID. A spelling search without a
    // selected token reports dictionary entries found on this occurrence page.
    const strongs = new Set((q.strong !== undefined ? [q.strong] : occurrences.map(x=>x.passage.tokens[x.index][5])).filter(Boolean));
    const entries = (await Promise.all([...strongs].map(async str => {
      const match = /^G?0*(\d+)([a-z]?)$/iu.exec(str);
      return match ? await lookup<LexicalEntry[]>('lexicon','G'+Number(match[1])+match[2].toLowerCase(),s) ?? [] : [];
    }))).flat();
    const lemma = q.sense || q.strong !== undefined || exact !== key ? exact : occurrences[0]?.passage.tokens[occurrences[0].index][1] ?? exact;
    const root = {...lemmaNode(lemma),center:true,count:matches.length};
    const nodes:MapNode[] = [root];
    const edges:MapEdge[] = [];
    const linked = includesLexical(q.filters.relations);
    const distinct = new Set(matches.map(([id])=>id)).size;
    for (const id of (linked ? pageIds.slice(0,cap(q.filters)-1) : [])) {
      const p = passages.get(id)!;
      nodes.push({...passageNode(id,m),label:p.label});
      const edge = lexicalEdge(id,root.id,p.source);
      if (q.sense) {
        edge.label = 'Matching Open LXX sense';
        edge.evidence = `Open LXX assigns sense “${q.sense}” to an occurrence of the exact lemma ${exact} in this passage.`;
      }
      edges.push(edge);
    }
    const total = 1 + (linked ? distinct : 0);
    const explanation = `${matches.length} matching tokens in ${distinct} distinct passages. The graph shows distinct passages on this occurrence page. ` +
      (q.sense ? `Open LXX source sense “${q.sense}” for ${exact} only. ` : spellingNote+' ') +
      (linked ? '' : 'Lexical links are hidden by the relation filter. ') +
      (q.strong !== undefined ? 'Lexicon entries use the selected token’s lexical ID.' : 'Lexicon entries use lexical IDs on this page.');
    return {lemma,entries,occurrences,total:matches.length,offset,graph:{nodes,edges,total,hidden:total-nodes.length,explanation}};
  }
  async function overview(f:Filters,m:Manifest,s:AbortSignal):Promise<GraphResult> {
    const selected = m.books.filter(b=>scope(b,f));
    const visible = selected.slice(0,cap(f));
    const nodes:MapNode[] = visible.map(b=>({id:b.id,label:b.name,kind:'book',testament:b.testament,source:b.source,count:b.passages}));
    const shown = new Set(nodes.map(n=>n.id));
    const pairs = !includesGeneric(f.relations) ? [] : await cache.read<{source:string;target:string;count:number}[]>('overview.json',s);
    const links = pairs.filter(e=>shown.has(e.source)&&shown.has(e.target)).sort((a,b)=>b.count-a.count);
    const edges:MapEdge[] = links.slice(0,3*cap(f)).map(e=>({
      id:edgeId('books',e.source,e.target),source:e.source,target:e.target,kind:'cross_reference',label:`${e.count} cross-references`,
      evidence:`${e.count} indexed OpenBible references from ${books(m).get(e.source)!.name} to ${books(m).get(e.target)!.name}. ${refNote}`
    }));
    return {nodes,edges,total:selected.length,hidden:selected.length-nodes.length,
      explanation:`${selected.length} source books match the scope. Books follow edition order. ` +
      (f.relations==='lexical' ? 'The book overview aggregates OpenBible references only. Lexical links are available in the passage and corpus maps.' : !includesGeneric(f.relations) ? 'The book overview aggregates OpenBible references only. Use the corpus map or passage neighborhoods to inspect literary classifications.' : `This book overview counts OpenBible references only. Showing ${edges.length} of ${links.length} directed book pairs among the visible books, ranked by reference count.`)};
  }
  async function search(q:string,m:Manifest,s:AbortSignal) {
    const text=q.trim();
    if (!text || text.length>180) return [];
    const refs = await resolve(text,m,s);
    const hits:{id:string;label:string;kind:'passage'|'lemma'}[] = refs.map(p=>({id:p.id,label:p.label,kind:'passage'}));
    const key = normalizeGreek(unwrap(text));
    if (/\p{Script=Greek}/u.test(key)) {
      const rows = (await directory(s)).filter(([k])=>k.startsWith(key));
      rows.sort((a,b)=>Number(b[0]===key)-Number(a[0]===key)||b[2]-a[2]);
      hits.push(...rows.slice(0,24).map(([k,l])=>({id:'lemma:'+k,label:l,kind:'lemma' as const})));
    }
    return hits.slice(0,24);
  }
  async function syntax(id:string,m:Manifest,s:AbortSignal):Promise<PassageSyntaxResult> {
    const loc = await requireLocation(id,m,s);
    if (loc.passage.source !== 'macula') {
      return {
        available: false,
        passageId: id,
        reason: 'Sentence syntax trees are currently available for SBLGNT New Testament passages. Open LXX (Swete) supplies token-level morphology without clause trees.',
      };
    }
    const slug = loc.passage.book.replace(':','-');
    const chap = await cache.read<ChapterSyntax>(`syntax/${slug}/${loc.passage.chapter}.json`,s);
    const sentIds = new Set(dictGet(chap.passageSentences,id) ?? []);
    const sentences = chap.sentences.filter(st => sentIds.has(st.id));
    const groups:Record<string,SyntaxGroup> = {};
    const tokens:Record<string,SyntaxToken> = {};
    for (const [gid,g] of Object.entries(chap.groups)) {
      if (!sentIds.has(g.sentenceId)) continue;
      groups[gid] = g;
      for (const tid of g.tokenIds) {
        const tok = dictGet(chap.tokens,tid);
        if (tok) tokens[tid] = tok;
      }
    }
    const edges = chap.edges.filter(e => sentIds.has(e.sentenceId));
    const externalTargets:Record<string,ExternalSyntaxTarget> = {};
    for (const e of edges) {
      for (const endId of [e.source,e.target]) {
        if (!dictGet(tokens,endId)) {
          const sameChap = dictGet(chap.tokens,endId);
          if (sameChap) tokens[endId] = sameChap;
          else {
            const ext = dictGet(chap.externalTargets,endId);
            if (ext) externalTargets[endId] = ext;
          }
        }
      }
    }
    return {available: true, passageId: id, source: chap.source, sentences, groups, tokens, edges, externalTargets};
  }
  async function wordFamily(rawLemma:string,s:AbortSignal):Promise<WordFamilyResult> {
    const lemma = unwrap(rawLemma).trim();
    const key = normalizeGreek(lemma);
    if (!key || key.length > 180) throw new Error('Enter a valid lemma spelling.');
    const [family, dir] = await Promise.all([
      lookup<WordFamily>('word-families',key,s),
      directory(s),
    ]);
    const dirMap = new Map(dir.map(([k,display,count]) => [k,{lemma:display,key:k,count}]));
    const linkedCounts:Record<string,WordFamilyLink> = {};
    if (family) {
      for (const list of [family.roots,family.parents,family.children,family.cognates,family.synonyms]) {
        for (const item of list ?? []) {
          const nk = normalizeGreek(item);
          const hit = dirMap.get(nk);
          if (hit) linkedCounts[nk] = hit;
        }
      }
    }
    return {
      available: !!family,
      lemma: family?.lemma ?? lemma,
      key,
      ...(family ? {family} : {}),
      linkedCounts,
      caution: 'Shared roots and affixes show word-formation kinship, not identical contextual meaning.',
    };
  }
  async function run(q:Query,s:AbortSignal=defaults):Promise<Result> {
    const m = await manifest(s);
    s.throwIfAborted();
    switch(q.type) {
      case 'manifest':return m;
      case 'passage':return requirePassage(q.id,m,s);
      case 'chapter':return (await requireLocation(q.id,m,s)).chapter;
      case 'connections':return connections(q,m,s);
      case 'resolve':return resolve(q.query,m,s);
      case 'search':return search(q.query,m,s);
      case 'graph':return graph(q.seed,q.filters,q.expanded ?? [],m,s);
      case 'word':return word(q,m,s);
      case 'syntax':return syntax(q.id,m,s);
      case 'wordFamily':return wordFamily(q.lemma,s);
      case 'overview':return overview(q.filters,m,s);
      default:throw new Error('Unsupported query.');
    }
  }
  return {run,stats:()=>cache.stats()};
}
