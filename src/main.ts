import './style.css';
import type { Filters, GraphResult, Lens, Manifest, Passage, PassageSyntaxResult, Query, Result, WordFamilyResult, WordResult, Chapter, ConnectionPage } from './types';
import {parseLens,MAX_LENS_BYTES,MAX_EXPANDED} from './lens-validation';
import {atlasGraph} from './ui-graph';
import {savedLenses,saveLens} from './ui-store';
import {icon,rose,seal,type Icon} from './ui-art';
import {renderGrammarCard,renderPassageSyntax,renderSyntaxNeighborhood,renderTokenSentenceSection,renderWordFamilySection} from './ui-syntax';

const app=document.querySelector<HTMLElement>('#app')!;
const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!;
const esc=(x:unknown)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const fnum=(n:number)=>n.toLocaleString();
const btn=(act:string,label:string,ico?:Icon,extra='')=>`<button type="button" data-act="${act}" ${extra}>${ico?icon(ico):''}${esc(label)}</button>`;
const tool=(act:string,label:string,ico:Icon)=>`<button type="button" class="iconbtn" data-act="${act}" aria-label="${esc(label)}" title="${esc(label)}">${icon(ico)}</button>`;
const tag=(s:string)=>`<span class="tag">${esc(s)}</span>`;
const defaultFilters:Filters={testament:'all',relations:'all',extras:true,limit:48};
const working:Lens={version:1,dataset:'',name:'Untitled lens',question:'',assumptions:'',filters:{...defaultFilters},seed:'sbl:REV.1.7',expanded:[]};
let manifest:Manifest, lens=working, graph:GraphResult|null=null, history:Lens[]=[],at=-1,prev:Lens|null=null;
type WordCtx={lemma:string;strong?:string;source?:string;sense?:string;passage?:Passage;index?:number};
let space:'universe'|'neighborhood'='universe', universeReady=false, listPage=0;
let mode:'map'|'list'='map', tab:'inspect'|'lens'='inspect', selected='', inspector='', detailTitle='Passage', currentPassage:Passage|null=null, currentSyntax:PassageSyntaxResult|null=null, wordCtx:WordCtx|null=null;
let graphVer=0,detailVer=0,searchVer=0,navVer=0,dialogVersion=0;let timer:ReturnType<typeof setTimeout>|undefined,searchItems:{id:string;label:string;kind:'passage'|'lemma'}[]=[];
let noticeTimer:ReturnType<typeof setTimeout>|undefined;
const bookmarks=new Map<string,Lens>();
const clone=(l:Lens):Lens=>structuredClone(l);
const worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});
const pending=new Map<number,{ok:(r:Result)=>void;no:(e:Error)=>void;slot?:string}>(),slots=new Map<string,number>();let seq=0,workerFailure='';
worker.onerror=()=>{workerFailure='The query worker stopped. Reload this page to reconnect.';for(const p of pending.values())p.no(new Error(workerFailure));pending.clear();slots.clear();showNotice(workerFailure,true)};
worker.onmessage=(e:MessageEvent<{id:number;result?:Result;error?:string}>)=>{let m=e.data,p=pending.get(m.id);if(!p)return;pending.delete(m.id);if(p.slot&&slots.get(p.slot)===m.id)slots.delete(p.slot);m.error?p.no(new Error(m.error)):p.ok(m.result!)};
function ask<T>(query:Query,slot?:string):Promise<T>{
 if(workerFailure)return Promise.reject(new Error(workerFailure));
 if(slot&&slots.has(slot)){const old=slots.get(slot)!;worker.postMessage({cancel:old});pending.get(old)?.no(new DOMException('Superseded','AbortError'));pending.delete(old)}
 const id=++seq;if(slot)slots.set(slot,id);
 return new Promise((ok,no)=>{pending.set(id,{ok:r=>ok(r as T),no,slot});worker.postMessage({id,query})});
}
const errText=(e:unknown)=>e instanceof Error?e.message:String(e);
const aborted=(e:unknown)=>e instanceof DOMException&&e.name==='AbortError';
const srcName=(s:string|undefined)=>s==='openlxx'?'Open LXX · Swete':s==='macula'?'SBLGNT · Macula':s||'';
const typeName=(k:string)=>({cross_reference:'Unclassified cross-reference',quotation:'Quotation parallel',allusion:'Allusion',echo:'Echo',lexical:'Shared lemma',passage:'Passage',lemma:'Greek lemma',book:'Book'}[k]||k);
const relName=(v:string)=>({all:'All connections',cross_reference:'Unclassified cross-references',literary:'Attributed literary links',quotation:'Quotation parallels',allusion:'Allusions',echo:'Echoes',lexical:'Shared lemmas'}[v]||v);
const evidenceLink=(url:string|undefined,label='View source record')=>url&&/^https?:\/\//.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:'';
const scopeName=(v:string)=>v==='all'?'Both testaments':v==='OT'?'Old Testament':'New Testament';
app.innerHTML=`
<header class="mast"><a href="#workspace" class="brand" aria-label="BibleMap explorer">${seal}<span>BibleMap<span class="brand-sub">SCRIPTURE, CONNECTED</span></span></a><nav aria-label="Main navigation">${btn('explorer','Explore','compass','class="nav-current"')}${btn('library','My lenses','library')}${btn('sources','Sources','sources')}</nav><div class="header-end"><span class="live-dot"></span> GREEK SCRIPTURE ATLAS ${tool('contrast','Toggle high contrast','contrast')}</div></header>
<main id="workspace"><aside class="navigation"><div class="nav-section"><div class="eyebrow">YOUR STARTING POINT</div><div class="find-wrap"><form id="search-form" autocomplete="off">${icon('search')}<input id="find" type="search" placeholder="Passage or word…" aria-controls="results" aria-expanded="false" aria-label="Search a passage or Greek lemma"><button type="submit" class="search-go" aria-label="Run search">${icon('arrow')}</button></form><div id="results" hidden></div></div><p class="micro">Try John 1:1 or λόγος <kbd>/</kbd></p></div>
<div class="nav-section"><div class="eyebrow">EXPLORATION SCALE</div><div class="scale-switch">${btn('universe','Entire graph','atlas','aria-pressed="true"')}${btn('neighborhood','Connections','map','aria-pressed="false"')}</div><p id="scope-description" class="micro">Every available passage and indexed word.</p>${btn('filters','Filters & relationships','filter','class="btn full"')}<div id="active-filters" class="active-filters"></div></div>
<div class="nav-section book-section"><div class="eyebrow">BROWSE THE CORPUS <span id="book-count"></span></div><div id="book-browser"><p class="muted">Loading books…</p></div></div><div class="nav-foot"><span class="key gold"></span> Old Testament <span class="key teal"></span> New Testament<br><span class="key violet"></span> Greek words <button data-act="map-info">About this map ↗</button></div></aside>
<section class="map-card" aria-label="Scripture connection explorer"><div class="map-heading"><div><div id="map-kicker" class="eyebrow">THE COMPLETE CORPUS</div><h1 id="map-title">Scripture, connected.</h1><p id="map-subtitle">Follow a connection. Discover a context.</p></div><div class="view-chooser" aria-label="Display mode">${btn('map','3D','map','aria-pressed="true"')}${btn('list','List','list','aria-pressed="false"')}</div></div>
<div class="atlas-canvas"><div id="cy" role="group" aria-label="Interactive 3D connection graph. Drag to orbit, scroll to zoom. Use List for keyboard navigation."></div><div id="graph-list" hidden></div><div id="map-note" class="canvas-note"></div></div>
<div class="map-bottom"><div><div id="map-summary" aria-live="polite">Loading the complete graph…</div><div class="gesture-help">DRAG TO ORBIT <span>·</span> SCROLL TO ZOOM <span>·</span> CLICK TO READ</div></div><div class="zoom-tools">${tool('back','Back in exploration history','back')}${tool('forward','Forward in exploration history','forward')}${tool('zoomout','Zoom out','minus')}${tool('zoomin','Zoom in','plus')}${tool('fit','Fit entire graph','fit')}</div></div></section>
<aside id="panel" class="panel"><div class="panel-tabs">${btn('inspect-tab','Read','book','aria-pressed="true"')}${btn('lens-tab','Study lens','pen','aria-pressed="false"')}${tool('panel-close','Collapse reader','down')}</div><div id="panel-body"></div></aside></main>
<footer><span><i class="live-dot"></i> <span id="corpus-status">Loading indexed corpus</span></span><span>Positions express layout, not interpretive certainty.</span><button data-act="sources">Source notes & coverage ↗</button></footer>
<dialog id="dialog"><div class="dialog-head"><span class="eyebrow">BIBLEMAP</span>${tool('dismiss','Close dialog','close')}</div><div id="dialog-body"></div><p id="dialog-feedback" role="status" hidden></p></dialog><input type="file" id="import-file" accept="application/json,.json" hidden><div id="notice" role="status" hidden></div>`;
const viz=atlasGraph($('#cy'),id=>void pickNode(id),id=>pickEdge(id));
function showNotice(msg:string,bad=false){if($<HTMLDialogElement>('#dialog')?.open){const fb=$('#dialog-feedback');fb.textContent=msg;fb.hidden=false;return}const el=$('#notice');clearTimeout(noticeTimer);el.textContent=msg;el.classList.toggle('bad',bad);el.hidden=false;noticeTimer=setTimeout(()=>{el.hidden=true},bad?10000:4200)}
function modal(title:string,body:string){++dialogVersion;const d=$<HTMLDialogElement>('#dialog');$('#dialog-feedback').hidden=true;d.classList.remove('chapter-dialog');$('#dialog-body').innerHTML=`<h2 id="dialog-title">${esc(title)}</h2>${body}`;d.setAttribute('aria-labelledby','dialog-title');if(!d.open)d.showModal()}
const closeDialog=()=>{++dialogVersion;const d=$<HTMLDialogElement>('#dialog');if(d.open)d.close();d.classList.remove('chapter-dialog')};
const onMobile=()=>window.matchMedia('(max-width: 800px)').matches;
function openPanel(){if(onMobile())$('#panel').classList.add('sheet-open')}
function drawPanel(){for(const t of ['inspect','lens'])$(`[data-act="${t}-tab"]`).setAttribute('aria-pressed',String(tab===t));
 $('#panel-body').innerHTML=tab==='lens'?lensMarkup():inspector||'<p class="muted">Select a passage, word, or connection on the map.</p>';
}
function section(title:string,body:string){return `<section class="inset"><h4>${esc(title)}</h4>${body}</section>`}
const labelOf=(id:string)=>graph?.nodes.find(n=>n.id===id)?.label||id;
function setInspect(markup:string,heading:string){inspector=markup;detailTitle=heading;drawPanel()}
function detailHead(kicker:string,title:string,sub=''){return `<div class="detail-head"><div class="eyebrow"><span class="ruby"></span> ${esc(kicker)}</div><h3>${esc(title)}</h3>${sub?`<div class="subhead">${esc(sub)}</div>`:''}</div>`}
function remember(){
 if(at>=0)history[at]=clone(lens);
}
function setHistory(next:Lens){
 remember();prev=clone(lens);lens=clone(next);history=history.slice(0,at+1);history.push(clone(lens));if(history.length>80)history.shift();at=history.length-1;
}
function updateHistoryButtons(){ $<HTMLButtonElement>('[data-act="back"]').disabled=at<1;$<HTMLButtonElement>('[data-act="forward"]').disabled=at>=history.length-1}
function graphRequest(l:Lens){return l.seed==='overview'?ask<GraphResult>({type:'overview',filters:l.filters},'graph'):ask<GraphResult>({type:'graph',seed:l.seed,filters:l.filters,expanded:l.expanded},'graph')}
async function applyLens(next:Lens,opts:{history?:number;keep?:boolean;validate?:boolean;initial?:boolean}={}){
 const ticket=++graphVer;++navVer;
 $('#map-summary').textContent='Loading neighborhood…';$('#cy').setAttribute('aria-busy','true');
 try{
   if(opts.validate){for(const id of [...new Set([next.seed,...next.expanded])]){if(id==='overview')continue;
      if(id.startsWith('lemma:')){const results=await ask<{id:string}[]>({type:'search',query:id.slice(6)});if(!results.some(x=>x.id===id))throw new Error('Unknown Greek lemma in lens: '+id)}
      else await ask<Passage>({type:'passage',id}); if(ticket!==graphVer)return;}}
   const result=await graphRequest(next);if(ticket!==graphVer)return;
   if(opts.initial){lens=clone(next);at=0;history=[clone(next)]}
   else if(opts.history!==undefined){remember();prev=clone(lens);lens=clone(next);at=opts.history}
   else setHistory(next);
   graph=result;
   const seedNode=result.nodes.find(n=>n.id===lens.seed||n.center);
   renderSpace(result,seedNode?.label||lens.seed);updateHistoryButtons();
   if(!opts.keep||(space==='neighborhood'&&!result.nodes.some(n=>n.id===selected)&&!result.edges.some(e=>e.id===selected))){
    selected='';currentPassage=null;wordCtx=null;++detailVer;
    if(seedNode&&lens.seed!=='overview')await pickNode(seedNode.id,false);
    else setInspect(detailHead('Corpus overview','Book connections','Greek Old and New Testaments')+section('Reading this map','<p>'+esc(result.explanation)+'</p><p>Select a book to inspect its coverage and enter its first available passage.</p>'),'Overview');
   }else {const keepTab=tab;viz.highlight(selected);if(wordCtx)await showWord(wordCtx);else if(currentPassage){setInspect(passageMarkup(currentPassage),'Passage');void loadConnections(currentPassage.id);void loadSyntax(currentPassage.id)}else if(result.edges.some(e=>e.id===selected))pickEdge(selected,false);if(keepTab==='lens'){tab='lens';drawPanel()}}
 }catch(e){if(ticket===graphVer&&!aborted(e)){showNotice(errText(e),true);$('#map-summary').textContent=graph?`${graph.nodes.length} nodes · ${graph.edges.length} links`:'Data unavailable';if(!graph)$('#map-note').innerHTML=btn('retry','Retry loading','forward')}}
 finally{if(ticket===graphVer)$('#cy').removeAttribute('aria-busy')}
}
function renderList(){if(!graph)return;const nodes=space==='universe'&&universeReady?viz.getVisibleNodes():graph.nodes;const page=nodes.slice(listPage*60,listPage*60+60);$('#graph-list').innerHTML=`<div class="list-head"><h3>${space==='universe'?'Entire graph':'Connections'}</h3><p>${fnum(nodes.length)} nodes · page ${listPage+1} of ${Math.max(1,Math.ceil(nodes.length/60))}</p></div><div class="item-list">${page.map(n=>btn('node',n.label,undefined,`data-id="${esc(n.id)}" class="item" aria-label="Read ${esc(n.label)}"`).replace('</button>',`<small>${esc(typeName(n.kind))}</small></button>`)).join('')}</div><div class="pager">${btn('list-page','Previous','back',`data-page="${listPage-1}" ${listPage===0?'disabled':''}`)}${btn('list-page','Next','forward',`data-page="${listPage+1}" ${(listPage+1)*60>=nodes.length?'disabled':''}`)}</div>${space==='neighborhood'?'<h4>Relationship evidence</h4>'+graph.edges.map(e=>btn('edge',labelOf(e.source)+' → '+labelOf(e.target),undefined,`data-id="${esc(e.id)}" class="item"`)).join(''):''}`}
function pickEdge(id:string,open=true){const e=graph?.edges.find(e=>e.id===id);if(!e)return;++detailVer;selected=id;viz.highlight(id);if(open){tab='inspect';openPanel()}currentPassage=null;wordCtx=null;
 const ends=[e.source,e.target].map(n=>btn('node',labelOf(n),'arrow',`data-id="${esc(n)}" class="item"`)).join('');
 setInspect(detailHead('Connection evidence','Why connected?',typeName(e.kind))+section('Source record',`<p>${esc(e.evidence)}</p>${evidenceLink(e.evidenceUrl)}${e.votes!==undefined?`<p class="muted">${esc(e.votes)} source votes. Votes measure popularity.</p>`:''}`)+section('Inspect endpoints',ends)+promptMarkup(e.kind==='lexical'?'Does the repeated word carry the same meaning here?':'Does the surrounding passage support this connection?'),'Connection evidence')}
function promptMarkup(q:string){return `<div class="prompt"><span class="eyebrow">CONSIDER</span><p>${esc(q)}</p>${btn('use-prompt','Add to study lens','pen',`data-prompt="${esc(q)}"`)}</div>`}
function passageMarkup(p:Passage){
 const lxx=p.source==='openlxx';
 const tokens=p.tokens.map((t,i)=>`<button class="token" type="button" data-act="token" data-index="${i}" lang="grc" title="Study ${esc(t[0])}"><span>${esc(t[0])}</span><small>${esc(t[3]||'—')}</small></button>`).join('');
 const gloss=p.tokens.map(t=>t[3]).filter(Boolean).join(' ');
 return detailHead('COMPLETE VERSE',p.label,srcName(p.source))+
 `<div class="detail-tools">${btn('chapter','Read chapter','book','class="btn primary"')}${btn('focus','Explore connections','map',`class="btn" data-id="${esc(p.id)}"`)}</div>`+
 `<div class="reader-note">This node contains the complete source verse. A sentence may continue into surrounding verses.</div>`+
 section('Greek source text',`<p class="source-greek" lang="grc">${esc(p.greek)}</p>`)+
 section(p.english&&p.englishSource==='bsb'?'Berean Standard Bible':p.english?'Draft English rendering':'English word glosses',`<p class="english">${esc(p.english||gloss||'No English aid supplied.')}</p><p class="micro">${lxx?'Open LXX · draft literal rendering.':p.english&&p.englishSource==='bsb'?'BSB · public domain. An independent English edition, not a translation of this SBLGNT text.':'Berean token glosses, in Greek word order. This is a reading aid, not a continuous English translation.'}${p.englishTranslationRefs?'<br>'+esc(p.englishTranslationRefs.join('; ')):''}${p.englishTranslationNote?'<br>'+esc(p.englishTranslationNote):''}</p>`)+
 `<details class="word-analysis"><summary>Study the words <span>${p.tokens.length} tokens</span></summary><p class="micro">Select any word for meaning, morphology and uses elsewhere.${lxx?' Analyzed forms can differ from the printed text.':''}</p><div class="word-grid">${tokens}</div></details>`+
 `<details class="syntax-analysis"><summary>Sentence &amp; clause structure</summary><div id="syntax-view"><p class="micro">Loading sentence structure…</p></div></details>`+
 `<section class="inset"><h4>Connected passages & words</h4><div id="connections"><p class="micro">Loading all direct connections…</p></div></section>`+
 (lxx?`<details class="provenance"><summary>Edition & reference mapping</summary><p>Swete · ${esc(p.sweteRef||'unmapped')}<br>English coordinate · ${esc(p.englishRef||'unmapped')}</p></details>`:'')+promptMarkup('Which connections change how you read this passage?');
}
let connectionsVersion=0,syntaxVersion=0;
async function loadSyntax(id:string){
 const v=++syntaxVersion;currentSyntax=null;
 try{
  const r=await ask<PassageSyntaxResult>({type:'syntax',id},'syntax');
  if(v!==syntaxVersion||currentPassage?.id!==id||!$('#syntax-view'))return;
  currentSyntax=r;
  $('#syntax-view').innerHTML=renderPassageSyntax(r,id);
 }catch(e){if(v===syntaxVersion&&currentPassage?.id===id&&!aborted(e)&&$('#syntax-view'))$('#syntax-view').textContent=errText(e)}
}
async function loadConnections(id:string,offset=0){
 const v=++connectionsVersion;
 try{
  const r=await ask<ConnectionPage>({type:'connections',id,filters:lens.filters,offset,limit:12},'connections');
  if(v!==connectionsVersion||currentPassage?.id!==id||!$('#connections'))return;
  $('#connections').innerHTML=`<p class="micro">${fnum(r.neighbors)} connected nodes · ${fnum(r.total)} relationships</p>`+r.items.map(x=>
   `<div class="connection-record"><button class="item" data-act="connection-node" data-id="${esc(x.node.id)}"><b>${esc(x.node.label)}</b><small>${esc(typeName(x.edge.kind))}</small></button><details class="connection-evidence"><summary>Why connected?</summary><p>${esc(x.edge.evidence)}</p>${evidenceLink(x.edge.evidenceUrl)}</details></div>`
  ).join('')+`<div class="pager">${btn('connection-page','Previous','back',`data-offset="${Math.max(0,offset-12)}" ${offset===0?'disabled':''}`)}<span>${r.total?offset+1:0}–${Math.min(offset+12,r.total)}</span>${btn('connection-page','Next','forward',`data-offset="${offset+12}" ${offset+12>=r.total?'disabled':''}`)}</div>`;
 }catch(e){if(v===connectionsVersion&&currentPassage?.id===id&&!aborted(e)&&$('#connections'))$('#connections').textContent=errText(e)}
}
async function readChapter(){
 if(!currentPassage)return;
 const p=currentPassage;modal('Loading chapter…','<p>Reading source text…</p>');const dialogTicket=dialogVersion;
 try{
  const c=await ask<Chapter>({type:'chapter',id:p.id},'chapter');
  if(dialogTicket!==dialogVersion||!$<HTMLDialogElement>('#dialog').open)return;
  const b=manifest.books.find(b=>b.id===p.book), translated=c.englishTranslation;
  const greek=c.passages.map(v=>`<article class="chapter-verse ${v.id===p.id?'current':''}"><button class="verse-number" data-act="chapter-verse" data-id="${esc(v.id)}" aria-label="Read ${esc(v.label)}">${esc(v.verse)}</button><div><p lang="grc">${esc(v.greek)}</p>${!translated&&v.english?`<p class="verse-english">${esc(v.english)}</p>`:''}</div></article>`).join('');
  const english=translated?`<section class="english-chapter" aria-label="Berean Standard Bible chapter"><h3>Berean Standard Bible</h3><p class="micro">Public domain · Independent English edition. Verse divisions can differ from SBLGNT. Publisher wording and verse numbers are preserved.</p>${translated.verses.map(v=>`<p class="bsb-verse" data-verse="${esc(v.verse)}"><sup>${esc(v.verse)}</sup> ${esc(v.text)}</p>`).join('')}</section>`:'';
  modal(`${b?.name||p.book} ${p.chapter}`,`<p class="lead">Complete chapter · ${c.passages.length} Greek source verses · ${esc(srcName(p.source))}</p><p class="micro">Verse boundaries are source coordinates, not sentence boundaries. Select a Greek verse to study it.</p><div class="chapter-columns ${translated?'has-english':''}">${english}<section class="chapter-text" aria-label="Greek source chapter"><h3>${esc(srcName(p.source))}</h3>${greek}</section></div>`);
  $('#dialog').classList.add('chapter-dialog');
  if(!translated)document.querySelector('.chapter-verse.current')?.scrollIntoView({block:'center'});
 }catch(e){if(dialogTicket===dialogVersion&&$<HTMLDialogElement>('#dialog').open&&!aborted(e))modal('Chapter unavailable',`<p>${esc(errText(e))}</p>`)}
}
async function pickNode(id:string,open=true){const node=graph?.nodes.find(n=>n.id===id)||viz.getUniverseNode(id);if(!node)return;
 const v=++detailVer;selected=id;viz.highlight(id);if(open)openPanel();tab='inspect';currentPassage=null;wordCtx=null;
 if(node.kind==='book'){const b=manifest.books.find(b=>b.id===id);setInspect(detailHead('Book in overview',node.label,srcName(b?.source))+section('Coverage',`<p>${fnum(b?.passages||0)} available passages · ${fnum(b?.tokens||0)} tokens</p>`)+btn('open-book','Enter first available passage','arrow',`class="btn primary" data-id="${esc(id)}"`),'Book');return}
 if(node.kind==='lemma'){await showWord({lemma:node.id.slice(6)},0,false);return}
 try{setInspect(detailHead('Loading passage',node.label),'Passage');const p=await ask<Passage>({type:'passage',id},'passage');if(v!==detailVer)return;currentPassage=p;setInspect(passageMarkup(p),'Passage');void loadConnections(p.id);void loadSyntax(p.id)}
 catch(e){if(v===detailVer&&!aborted(e))setInspect(detailHead('Passage unavailable',node.label)+`<p>${esc(errText(e))}</p>`,'Passage')}
}

async function showWord(ctx:WordCtx,offset=0,senseOnly=false){
 const version=++detailVer;wordCtx=ctx;const t=ctx.index!==undefined?ctx.passage?.tokens[ctx.index]:undefined;
 try{
 const [result,familyResult,syntaxResult]=await Promise.all([
   ask<WordResult>({type:'word',lemma:ctx.lemma,strong:ctx.strong,filters:lens.filters,offset,...(senseOnly?{sense:ctx.sense,source:ctx.source}:{})},'word'),
   ask<WordFamilyResult>({type:'wordFamily',lemma:ctx.lemma},'wordFamily'),
   ctx.passage&&ctx.index!==undefined?ask<PassageSyntaxResult>({type:'syntax',id:ctx.passage.id},'syntax'):Promise.resolve(null),
 ]);
 if(version!==detailVer)return;
 const lxx=ctx.source==='openlxx',lemmaID='lemma:'+ctx.lemma.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ς/g,'σ');
 const matches=result.occurrences.map(o=>`<button class="occurrence" data-act="occurrence" data-id="${esc(o.passage.id)}" data-index="${o.index}"><b>${esc(o.passage.label)}</b><span lang="grc">${esc(o.passage.tokens.slice(Math.max(0,o.index-2),o.index).map(t=>t[0]).join(' '))} <mark>${esc(o.passage.tokens[o.index]?.[0])}</mark> ${esc(o.passage.tokens.slice(o.index+1,o.index+3).map(t=>t[0]).join(' '))}</span></button>`).join('');
 const pad=ctx.passage?`<div class="back-line">${btn('return-passage',ctx.passage.label,'back')}</div>`:'';
 const info=t?section('In this passage',`<p lang="grc" class="sample">${esc(ctx.passage?.tokens.slice(Math.max(0,ctx.index!-3),ctx.index!+4).map(x=>x[0]).join(' '))}</p><dl><dt>${lxx?'Linked English segment · Open LXX draft':'Contextual gloss · Berean'}</dt><dd>${esc(t[3]||'No contextual gloss supplied.')}</dd>${lxx?'':'<dt>Alternate rendering · Cherith</dt><dd>'+esc(t[4]||'Not supplied.')+'</dd>'}<dt>Grammar &amp; morphology · ${esc(srcName(ctx.source))}</dt><dd>${renderGrammarCard(t[2],srcName(ctx.source))}</dd>${t[6]?`<dt>Attributed sense · Open LXX draft</dt><dd>${esc(t[6])}</dd>`:''}</dl>${lxx?'<p class="micro">An aligned segment may cover several Greek words.</p>':''}`):'';
 const sentenceSection=ctx.passage&&ctx.index!==undefined&&syntaxResult?renderTokenSentenceSection(ctx.passage,ctx.index,syntaxResult):'';
 const familySection=renderWordFamilySection(familyResult);
 const entries=result.entries.length?result.entries.map(e=>`<p><b>${esc(e.lemma)} · ${esc(e.id)}</b><br>${esc(e.gloss)} ${esc(e.definition)}</p>`).join(''):'<p class="muted">No matched lexical entry for this selection.</p>';
 setInspect(pad+detailHead('Word study',t?.[0]||result.lemma,'Lemma · '+result.lemma)+`<div class="detail-tools">${btn('focus','Map this lemma','map',`class="btn small" data-id="${esc(lemmaID)}"`)}${btn('expand','Expand in map','plus',`class="btn small" data-id="${esc(lemmaID)}" ${lens.seed===lemmaID||lens.expanded.includes(lemmaID)?'disabled':''}`)}</div>`+info+sentenceSection+familySection+section('Lexical range',entries+'<p class="micro">STEPBible · brief Greek lexicon (TBESG). '+(t?'Matched by the token’s lexical identifier.':'Entries use lexical identifiers found on this occurrence page.')+'</p>')+
 section('Other uses',`<p class="micro">${fnum(result.total)} matching occurrences · ${esc(senseOnly?'same draft source sense':'matching lemma spelling')} · ${esc(scopeName(lens.filters.testament))}</p><details class="usage-details"><summary>Occurrence counts and scope</summary><p>${esc(result.graph.explanation)}</p></details>${ctx.sense&&lxx?btn('word-sense',senseOnly?'Show all lemma uses':'Match this source sense',undefined,`data-same="${senseOnly?'false':'true'}" class="btn small"`):''}${matches||'<p>No occurrences in this scope.</p>'}<div class="pager">${btn('page-word','Previous','back',`data-offset="${Math.max(0,offset-12)}" data-same="${senseOnly}" ${offset===0?'disabled':''}`)}${btn('page-word','Next','forward',`data-offset="${offset+12}" data-same="${senseOnly}" ${offset+result.occurrences.length>=result.total?'disabled':''}`)}</div>`), 'Word study');
 }catch(e){if(version===detailVer&&!aborted(e))setInspect(detailHead('Word study unavailable',ctx.lemma)+`<p>${esc(errText(e))}</p>`,'Word study')}
}
function lensMarkup(){return detailHead('Interpretive workspace','Study lens','Keep your question and assumptions with the map.')+`
<form id="lens-form"><label for="lens-name">Lens name</label><input id="lens-name" maxlength="120" required value="${esc(lens.name)}"><label for="lens-question">Question</label><textarea id="lens-question" maxlength="4096" placeholder="What do you want to investigate?">${esc(lens.question)}</textarea><label for="lens-assumptions">Assumptions</label><textarea id="lens-assumptions" maxlength="4096" placeholder="What are you taking as a starting point?">${esc(lens.assumptions)}</textarea></form>
<div class="scope-note"><span class="eyebrow">ACTIVE SCOPE</span><p>${esc(scopeName(lens.filters.testament))} · ${esc(relName(lens.filters.relations))} · ${lens.filters.limit} nodes</p>${btn('filters','Edit filters','filter')}</div>
<div class="actions">${btn('save','Save lens','save','class="btn primary"')}${btn('compare','Compare','compare','class="btn"')}${btn('export','Export JSON','download','class="btn"')}${btn('import','Import JSON','upload','class="btn"')}</div><p class="micro">Saved lenses stay in this browser. Export a copy for backup or sharing.</p>`}
function filterDialog(){modal('Map filters',`<p class="lead">Choose the evidence visible around your starting point.</p><form id="filters-form">
<label for="testament">Testament</label><select id="testament">${(['all','OT','NT'] as const).map(v=>`<option value="${v}" ${lens.filters.testament===v?'selected':''}>${scopeName(v)}</option>`).join('')}</select>
<label for="relations">Connections</label><select id="relations">${(['all','literary','quotation','allusion','echo','cross_reference','lexical'] as const).map(v=>`<option value="${v}" ${lens.filters.relations===v?'selected':''}>${relName(v)}</option>`).join('')}</select>
<p class="micro">Quotation parallels are attributed source judgments. Allusion and echo filters remain empty until a source supplies those categories. Unclassified references imply no literary category. Keep both testaments selected to see cross-testament links in the entire graph.</p><label for="limit">Nodes in focused view (entire graph has no cap)</label><input type="number" id="limit" min="1" max="80" step="1" required value="${lens.filters.limit}">
<label class="check"><input id="extra" type="checkbox" ${lens.filters.extras?'checked':''}> Include available additional books</label><div class="form-end">${btn('reset-filters','Reset filters',undefined,'class="btn"')}<button type="submit" class="btn primary">Apply filters ${icon('arrow')}</button></div></form>`)}
async function libraryDialog(){modal('Lens library','<p>Loading saved lenses…</p>');let unavailable=false;
 try{for(const l of await savedLenses()){try{const valid=parseLens(l,manifest.dataset);bookmarks.set(valid.name,valid)}catch{/* Different dataset or damaged local record. */}}}catch{unavailable=true}
 if(!$<HTMLDialogElement>('#dialog').open||$('#dialog-title').textContent!=='Lens library')return;
 modal('Lens library',`<p class="lead">Return to a saved question and its map.</p>${unavailable?'<p class="warning">Browser storage is unavailable. Lenses saved in this session remain available until you leave. Export JSON to keep a copy.</p>':''}${bookmarks.size?'<div class="item-list">'+Array.from(bookmarks.values()).map(l=>btn('load-saved',l.name,'book',`data-name="${esc(l.name)}" class="item"`).replace('</button>','<small>Open</small></button>')).join('')+'</div>':'<div class="empty"><b>No saved lenses yet.</b><p>Open Study lens, name your investigation, and save it here.</p></div>'}<div class="actions">${btn('lens-tab','Edit current lens','pen','class="btn primary"')}${btn('import','Import JSON','upload','class="btn"')}</div><p class="micro">This library is local to this browser and dataset.</p>`)}
async function persistLens(){const l=parseLens(lens,manifest.dataset);bookmarks.set(l.name,clone(l));
 try{await saveLens(l);showNotice('Saved “'+l.name+'” to this browser.')}catch{showNotice('Saved for this session only. Browser storage failed. Export JSON before leaving.',true)}}
function exportLens(){const l=parseLens(lens,manifest.dataset),url=URL.createObjectURL(new Blob([JSON.stringify(l,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=(l.name.replace(/[^a-z\d-]+/gi,'-').slice(0,100)||'biblemap-lens')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function sourcesDialog(){
 const m=manifest,stats=m.stats;const sourceLink=(url:string,label:string)=>/^https:\/\//.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ${icon('upRight')}</a>`:esc(label);
 modal('Sources & coverage',`<p class="lead">Edition text, linguistic annotations, and editorial cross-references each carry their own provenance.</p><div class="stats"><div><b>${fnum(m.books.length)}</b>books</div><div><b>${fnum(stats.passages)}</b>passages</div><div><b>${fnum(stats.tokens)}</b>tokens</div></div>${section('Corpus coverage',m.coverage.map(c=>'<p>'+esc(c)+'</p>').join(''))}${section('Missing source entries','<p>'+esc(m.missingBooks.join(' · ')||'None reported.')+'</p>')}<p><a href="${esc(import.meta.env.BASE_URL+'data/notices/ATTRIBUTION.md')}" target="_blank" rel="noopener noreferrer">Full attribution and license notices ${icon('upRight')}</a></p>${section('Source register',m.sources.map(s=>`<article class="source"><h4>${sourceLink(s.url,s.name)}</h4><div class="micro">${esc(s.license)} · ${esc(s.revision)}</div><p>${esc(s.note)}</p></article>`).join(''))}<details><summary>Per-book coverage</summary><div class="item-list">${m.books.map(b=>`<div class="item">${esc(b.name)}<small>${fnum(b.passages)} passages · ${fnum(b.tokens)} tokens</small></div>`).join('')}</div></details><p class="micro">Dataset <code>${esc(m.dataset)}</code></p>`)}
async function compareDialog(kind:'previous'|'all'='previous'){
 const base=kind==='previous'&&prev?clone(prev):{...clone(lens),filters:{...defaultFilters,limit:lens.filters.limit}},current=clone(lens),snapshot=space==='universe'?(()=>{const p=viz.getUniverseProjection(lens.filters);return {nodes:p.nodes,edges:{length:p.edges}}})():graph;
 if(!snapshot)return;const label=kind==='previous'&&prev?'previous lens':'all evidence';
 modal('Compare lenses','<p>Comparing available evidence…</p>');const dialog=$<HTMLDialogElement>('#dialog');
 try{const other=space==='universe'?(()=>{const p=viz.getUniverseProjection(base.filters);return {nodes:p.nodes,edges:{length:p.edges}}})():await ask<GraphResult>(base.seed==='overview'?{type:'overview',filters:base.filters}:{type:'graph',seed:base.seed,filters:base.filters,expanded:base.expanded},'compare');
 if(!dialog.open||$('#dialog-title')?.textContent!=='Compare lenses')return;
 const before=new Set(other.nodes.map(n=>n.id)),after=new Set(snapshot.nodes.map(n=>n.id)),added=snapshot.nodes.filter(n=>!before.has(n.id)),removed=other.nodes.filter(n=>!after.has(n.id));
 const changes:[string,string,string][]=[
 ['Starting point',base.seed,current.seed],['Testament',scopeName(base.filters.testament),scopeName(current.filters.testament)],['Connections',relName(base.filters.relations),relName(current.filters.relations)],['Additional books',base.filters.extras?'Included':'Excluded',current.filters.extras?'Included':'Excluded'],['Node limit',String(base.filters.limit),String(current.filters.limit)],['Expanded nodes',base.expanded.join(', '),current.expanded.join(', ')],['Question',base.question,current.question],['Assumptions',base.assumptions,current.assumptions]];
 const rows=changes.filter(r=>r[1]!==r[2]);
 modal('Compare lenses',`<p class="lead">Current map against ${label}.</p><div class="actions">${btn('compare','Previous lens',undefined,`class="btn" ${prev?'':'disabled'}`)}${btn('compare-all','All evidence',undefined,'class="btn"')}</div>${section('What changed',rows.length?rows.map(([k,b,a])=>`<p><b>${esc(k)}</b><br>${esc(b||'Empty')} → ${esc(a||'Empty')}</p>`).join(''):'<p>Both views use the same filters, question, assumptions, and starting point.</p>')}${section('Visible evidence',`<p>${fnum(other.nodes.length)} → ${fnum(snapshot.nodes.length)} nodes · ${fnum(other.edges.length)} → ${fnum(snapshot.edges.length)} connections</p><p>Added · ${fnum(added.length)} · ${esc(added.slice(0,6).map(n=>n.label).join(', ')||'None')}${added.length>6?' …':''}</p><p>Removed · ${fnum(removed.length)} · ${esc(removed.slice(0,6).map(n=>n.label).join(', ')||'None')}${removed.length>6?' …':''}</p>`)}<p class="micro">Questions and assumptions are reader notes. ${space==='universe'?'Counts compare the entire matching corpus. The focused-view node limit does not apply.':'Scope, relationship type, expansion and the focused-view limit determine this neighborhood.'}</p>`);
 }catch(e){if(!aborted(e))showNotice(errText(e),true)}
}
function closeSearch(){++searchVer;clearTimeout(timer);$('#results').hidden=true;$('#find').setAttribute('aria-expanded','false');searchItems=[]}
async function search(q:string,ver:number){try{const found=await ask<typeof searchItems>({type:'search',query:q},'search');if(ver!==searchVer)return;searchItems=found;$('#results').innerHTML=found.length?found.map(n=>btn('search-hit',n.label,n.kind==='lemma'?'pen':'book',`class="item" data-id="${esc(n.id)}"`).replace('</button>',`<small>${esc(typeName(n.kind))}</small></button>`)).join(''):'<p>No matches. Try a passage such as John 1:1 or a Greek lemma such as λόγος.</p>';$('#results').hidden=false;$('#find').setAttribute('aria-expanded','true')}
 catch(e){if(ver===searchVer&&!aborted(e))showNotice(errText(e),true)}}
async function center(id:string){closeSearch();tab='inspect';await applyLens({...clone(lens),seed:id,expanded:[]});if(space==='universe')viz.focus(id);openPanel()}
async function init(){try{manifest=await ask<Manifest>({type:'manifest'});working.dataset=manifest.dataset;renderBooks();$('#corpus-status').textContent=`${fnum(manifest.stats.passages)} passages · ${fnum(manifest.stats.tokens)} Greek tokens`;await viz.loadUniverse(import.meta.env.BASE_URL+'data/',message=>{$('#map-summary').textContent=message},manifest.dataset);universeReady=true;await applyLens(working,{initial:true})}catch(e){$('#map-summary').textContent='Graph unavailable';$('#map-note').innerHTML=btn('retry','Retry loading','forward');showNotice(errText(e),true)}}
function renderBooks(){ $('#book-count').textContent=String(manifest.books.length);$('#book-browser').innerHTML=(['OT','NT'] as const).map(t=>`<details ${t==='NT'?'open':''}><summary><span class="key ${t==='OT'?'gold':'teal'}"></span>${t==='OT'?'Old Testament':'New Testament'}<small>${manifest.books.filter(b=>b.testament===t).length}</small></summary>${manifest.books.filter(b=>b.testament===t).map(b=>btn('open-book',b.name,undefined,`data-id="${esc(b.id)}" class="book-entry"`)).join('')}</details>`).join('')}
function renderSpace(result:GraphResult,label:string){
 for(const v of ['universe','neighborhood'])$(`[data-act="${v}"]`).setAttribute('aria-pressed',String(space===v));
 $('#active-filters').textContent=`${scopeName(lens.filters.testament)} · ${relName(lens.filters.relations)}`;
 if(space==='universe'&&universeReady){const counts=viz.setUniverse(lens.filters);$('#map-title').textContent='Scripture, connected.';$('#map-kicker').textContent='THE COMPLETE CORPUS';$('#map-summary').textContent=`${fnum(counts.nodes)} nodes · ${fnum(counts.edges)} connections`;$('#scope-description').textContent='Every matching passage and indexed word. No display cap.';$('#map-subtitle').textContent=counts.nodes?'One corpus. Countless paths to explore.':'No source-classified connections match this filter.';}
 else {viz.render(result,lens.seed);$('#map-title').textContent=label;$('#map-kicker').textContent='FOCUSED CONNECTIONS';$('#map-summary').textContent=`${fnum(result.nodes.length)} nodes · ${fnum(result.edges.length)} links · ${fnum(result.hidden)} outside this view`;$('#scope-description').textContent='A focused neighborhood. Return to Entire graph at any time.';$('#map-subtitle').textContent='Read a node. Follow its language and connections.';}
 $('#map-note').innerHTML='';listPage=0;renderList();if(selected)viz.highlight(selected);
}
function setMode(m:'map'|'list'){mode=m;$('.atlas-canvas').classList.toggle('list-mode',m==='list');$('#graph-list').hidden=m!=='list';for(const v of ['map','list'])$(`[data-act="${v}"]`).setAttribute('aria-pressed',String(m===v));}
function tokenContext(p:Passage,i:number){const t=p.tokens[i];if(!t?.[1]){showNotice('No lemma annotation for this token.',true);return}
 void showWord({lemma:t[1],strong:t[5],sense:t[6]||undefined,source:p.source,passage:p,index:i})}
async function action(a:string,el:HTMLElement){const id=el.dataset.id||'';
 if(a==='dismiss'){closeDialog();return}
 if(a==='contrast'){document.documentElement.classList.toggle('contrast');return}
 if(a==='retry'){void init();return}
 if(a==='panel-close'){$('#panel').classList.remove('sheet-open');return}
 if(!manifest)return;
 switch(a){
 case 'explorer':closeDialog();document.getElementById('workspace')?.scrollIntoView();break;
 case 'map':case 'list':setMode(a);break;
 case 'zoomin':viz.zoom(1.25);break;case 'zoomout':viz.zoom(.8);break;case 'fit':viz.fit();break;
 case 'map-info':modal('Reading the graph',`<p class="lead">Entire graph displays every matching passage and indexed Greek word in the available corpus. Connections include attributed quotation parallels, unclassified cross-references and shared lemma spellings. Open an endpoint’s connection evidence to see its source; a quotation parallel does not establish which Greek edition was used.</p><p>Drag to orbit. Scroll to zoom. Click a point to read. Book labels identify clusters. Use List for keyboard access. Search flies to a passage or word.</p><p>Gold: Old Testament. Teal: New Testament. Violet: Greek words. Position and distance are layout choices, not historical or interpretive evidence. Filters change visible nodes and relationships, not source text.</p><p>Connections mode shows a bounded local neighborhood; the reader lists all direct connections in pages.</p>`);break;
 case 'node':await pickNode(id);break;case 'edge':pickEdge(id);break;
 case 'inspect-tab':case 'lens-tab':closeDialog();openPanel();tab=a==='lens-tab'?'lens':'inspect';drawPanel();break;
 case 'use-prompt':{const q=el.dataset.prompt||'';if(!lens.question.includes(q)){prev=clone(lens);lens.question=(lens.question?lens.question+'\n':'')+q;lens.question=lens.question.slice(0,4096);remember()}tab='lens';drawPanel();break}
 case 'universe':case 'overview':space='universe';if(graph)renderSpace(graph,lens.seed);viz.fit();break;
 case 'neighborhood':space='neighborhood';if(graph)renderSpace(graph,graph.nodes.find(n=>n.center)?.label||lens.seed);break;
 case 'focus':space='neighborhood';closeDialog();await center(id);break;
 case 'search-hit':closeDialog();await center(id);openPanel();break;
 case 'chapter':await readChapter();break;
 case 'chapter-verse':closeDialog();await pickNode(id);break;
 case 'connection-node':await pickNode(id);break;
 case 'connection-page':if(currentPassage)void loadConnections(currentPassage.id,Number(el.dataset.offset));break;
 case 'list-page':listPage=Number(el.dataset.page);renderList();$('#graph-list').scrollTop=0;break;
 case 'open-book':{const v=++navVer;const ps=await ask<Passage[]>({type:'resolve',query:id},'resolve');if(v!==navVer)return;if(!ps[0])throw new Error('No mapped passage for this book.');await center(ps[0].id);break}
 case 'expand':{if(lens.expanded.length>=MAX_EXPANDED)throw new Error('Expansion limit reached. Center a node to continue.');if(!lens.expanded.includes(id)&&lens.seed!==id){const fresh=clone(lens);fresh.expanded.push(id);await applyLens(fresh,{keep:true})}break}
 case 'token':if(currentPassage)tokenContext(currentPassage,Number(el.dataset.index));break;
 case 'syntax-token':{
  if(!currentPassage||!currentSyntax?.available)break;
  const tid=el.dataset.tid||'',sid=el.dataset.sid||'';
  const hood=document.getElementById('syn-hood-'+sid);
  if(!hood)break;
  const {html,neighborIds}=renderSyntaxNeighborhood(tid,currentSyntax,currentPassage.id);
  const neighbors=new Set(neighborIds);
  for(const b of Array.from(document.querySelectorAll<HTMLElement>(`.syn-sentence[data-sid="${CSS.escape(sid)}"] .syn-tok`))){
    const bId=b.dataset.tid||'';
    b.classList.toggle('is-selected',bId===tid);
    b.classList.toggle('is-neighbor',neighbors.has(bId));
  }
  hood.innerHTML=html;hood.hidden=false;
  break;
 }
 case 'return-passage':if(wordCtx?.passage){++detailVer;currentPassage=wordCtx.passage;setInspect(passageMarkup(currentPassage),'Passage');void loadConnections(currentPassage.id);void loadSyntax(currentPassage.id)}break;
 case 'occurrence':{const v=++detailVer;const p=await ask<Passage>({type:'passage',id},'passage');if(v!==detailVer)return;currentPassage=p;tokenContext(p,Number(el.dataset.index));break}
 case 'word-sense':case 'page-word':if(wordCtx)await showWord(wordCtx,Number(el.dataset.offset||0),el.dataset.same==='true');break;
 case 'filters':filterDialog();break;case 'reset-filters':$<HTMLSelectElement>('#testament').value='all';$<HTMLSelectElement>('#relations').value='all';$<HTMLInputElement>('#limit').value=String(defaultFilters.limit);$<HTMLInputElement>('#extra').checked=true;break;
 case 'back':case 'forward':{const i=at+(a==='back'?-1:1);if(history[i])await applyLens(history[i],{history:i});break}
 case 'sources':sourcesDialog();break;case 'library':await libraryDialog();break;
 case 'save':await persistLens();break;case 'export':exportLens();break;
 case 'import':$<HTMLInputElement>('#import-file').click();break;
 case 'load-saved':{const saved=bookmarks.get(el.dataset.name||'');if(saved){closeDialog();await applyLens(parseLens(saved,manifest.dataset),{validate:true})}break}
 case 'compare':case 'compare-all':await compareDialog(a==='compare-all'?'all':'previous');break;
 }
}
document.addEventListener('click',e=>{const target=e.target as HTMLElement,el=target.closest<HTMLElement>('[data-act]');if(!target.closest('.find-wrap'))closeSearch();if(el)void action(el.dataset.act!,el).catch(e=>{if(!aborted(e))showNotice(errText(e),true)})});
document.addEventListener('input',e=>{const t=e.target as HTMLInputElement;
 if(t.id==='find'){const q=t.value.trim();closeSearch();const v=searchVer;if(q)timer=setTimeout(()=>void search(q,v),140)}
 const k=({'lens-name':'name','lens-question':'question','lens-assumptions':'assumptions'} as const)[t.id as 'lens-name'];if(k){lens[k]=t.value;remember()}
});
document.addEventListener('focusin',e=>{if((e.target as HTMLElement).closest('#lens-form')){const f=e.target as HTMLInputElement;f.dataset.before=JSON.stringify(lens)}});
document.addEventListener('focusout',e=>{const f=e.target as HTMLInputElement;if(f.dataset?.before){const old=JSON.parse(f.dataset.before) as Lens;if(JSON.stringify(old)!==JSON.stringify(lens))prev=old;delete f.dataset.before}});
document.addEventListener('submit',e=>{const f=e.target as HTMLFormElement;e.preventDefault();if(f.id==='filters-form'){const changed=clone(lens);changed.filters={testament:$<HTMLSelectElement>('#testament').value as Filters['testament'],relations:$<HTMLSelectElement>('#relations').value as Filters['relations'],limit:$<HTMLInputElement>('#limit').valueAsNumber,extras:$<HTMLInputElement>('#extra').checked};closeDialog();void applyLens(changed,{keep:true})}
 if(f.id==='search-form'){const q=$<HTMLInputElement>('#find').value.trim();if(!q)return;clearTimeout(timer);const v=++searchVer;void search(q,v).then(()=>{if(v===searchVer&&searchItems.length===1)void center(searchItems[0].id);else if(v===searchVer)$('#results button')?.focus()})}
});
document.addEventListener('keydown',e=>{const t=e.target as HTMLElement;
 if(e.key==='/'&&!t.closest('input,textarea,select,dialog')){e.preventDefault();$('#find').focus()}
 if(e.key==='Escape'){++dialogVersion;closeSearch();if(!$<HTMLDialogElement>('#dialog').open)$('#panel').classList.remove('sheet-open')}
 if(e.key==='ArrowDown'&&t.id==='find'&&!$('#results').hidden){e.preventDefault();$('#results button')?.focus()}
 if(t.closest('#results')&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();((e.key==='ArrowDown'?t.nextElementSibling:t.previousElementSibling) as HTMLElement|null)?.focus()}
});
$('#import-file').addEventListener('change',async e=>{const f=e.target as HTMLInputElement,file=f.files?.[0];if(!file)return;f.value='';try{if(file.size>MAX_LENS_BYTES)throw new Error('Lens files must be 64 KiB or smaller.');const draft=parseLens(JSON.parse(await file.text()),manifest.dataset);closeDialog();await applyLens(draft,{validate:true});if(lens.seed===draft.seed&&lens.name===draft.name&&JSON.stringify(lens)===JSON.stringify(draft)){tab='lens';drawPanel();openPanel();showNotice('Imported “'+lens.name+'”. Save it to keep it in this browser.')}}catch(e){showNotice('Import failed. '+errText(e),true)}});
$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog')){const r=$('#dialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog()}});
drawPanel();updateHistoryButtons();void init();
