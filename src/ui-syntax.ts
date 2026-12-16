import { decodeMorph } from './morph';
import type {
  Passage,
  PassageSyntaxResult,
  SyntaxEdge,
  SyntaxGroup,
  SyntaxToken,
  WordFamilyResult,
} from './types';

const esc = (x: unknown) =>
  String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const ROLE_LABELS: Record<string, string> = {
  s: 'Subject',
  v: 'Verb',
  o: 'Object',
  o2: 'Secondary object',
  io: 'Indirect object',
  p: 'Predicate',
  vc: 'Copula',
  adv: 'Adjunct',
  aux: 'Auxiliary',
};

const GROUP_CLASS_LABELS: Record<string, string> = {
  cl: 'Clause',
  np: 'Noun phrase',
  pp: 'Prep phrase',
  vp: 'Verb phrase',
  adjp: 'Adj phrase',
  advp: 'Adv phrase',
  nump: 'Num phrase',
};

const OUT_EDGE_LABELS: Record<string, string> = {
  subject: 'Subject of',
  object: 'Direct object of',
  object2: 'Secondary object of',
  indirect_object: 'Indirect object of',
  predicate: 'Predicate of',
  copula: 'Copula of',
  adjunct: 'Modifies (adjunct)',
  auxiliary: 'Auxiliary of',
  modifier: 'Modifies',
  prep_object: 'Object of preposition',
  coordinated_sibling: 'Coordinated with',
  apposition: 'In apposition to',
  frame_a0: 'Agent / experiencer (A0) of',
  frame_a1: 'Patient / theme (A1) of',
  frame_a2: 'Recipient / goal (A2) of',
  frame_arg: 'Argument of',
  referent: 'Refers back to',
  implicit_subject: 'Implicit subject',
};

const IN_EDGE_LABELS: Record<string, string> = {
  subject: 'Subject',
  object: 'Direct object',
  object2: 'Secondary object',
  indirect_object: 'Indirect object',
  predicate: 'Predicate',
  copula: 'Copula',
  adjunct: 'Adjunct',
  auxiliary: 'Auxiliary',
  modifier: 'Modified by',
  prep_object: 'Prepositional object',
  coordinated_sibling: 'Coordinated sibling',
  apposition: 'Appositive',
  frame_a0: 'Agent (A0)',
  frame_a1: 'Patient (A1)',
  frame_a2: 'Recipient (A2)',
  frame_arg: 'Frame argument',
  referent: 'Referred to by',
  implicit_subject: 'Implicit subject of',
};

export function groupLabel(g: SyntaxGroup): string {
  const base = (g.class && GROUP_CLASS_LABELS[g.class]) || g.clauseType || g.class || 'Group';
  const role = g.role ? ROLE_LABELS[g.role] || g.role : '';
  const adj = g.adjunctType ? ` · ${g.adjunctType}` : '';
  const ctype = g.clauseType ? ` (${g.clauseType})` : '';
  return `${base}${ctype}${role ? ` · ${role}` : ''}${adj}`;
}

function tokenEndpointButton(
  tid: string,
  syntax: Extract<PassageSyntaxResult, { available: true }>,
  currentPassageId: string,
): string {
  const tok = syntax.tokens[tid];
  if (tok) {
    const sameVerse = tok.passageId === currentPassageId;
    const refTag = sameVerse ? '' : ` <small>${esc(tok.ref.split('!')[0])}</small>`;
    return `<button type="button" class="syn-link" data-act="occurrence" data-id="${esc(tok.passageId)}" data-index="${tok.index}" lang="grc">${esc(tok.text)}${refTag}</button>`;
  }
  const ext = syntax.externalTargets[tid];
  if (ext) {
    return `<button type="button" class="syn-link" data-act="occurrence" data-id="${esc(ext.passageId)}" data-index="${ext.index}"><span lang="grc">${esc(ext.text)}</span> <small>${esc(ext.passageLabel)}</small></button>`;
  }
  return '';
}

function formatEdgeRow(
  edge: SyntaxEdge,
  selfId: string,
  syntax: Extract<PassageSyntaxResult, { available: true }>,
  currentPassageId: string,
): string {
  const outgoing = edge.source === selfId;
  const otherId = outgoing ? edge.target : edge.source;
  const btn = tokenEndpointButton(otherId, syntax, currentPassageId);
  if (!btn) return '';
  const label = outgoing ? (OUT_EDGE_LABELS[edge.kind] || edge.kind) : (IN_EDGE_LABELS[edge.kind] || edge.kind);
  const sub = edge.subkind && !edge.kind.startsWith('frame_') ? ` (${edge.subkind})` : '';
  return `<li><span class="syn-rel">${esc(label + sub)}</span> ${btn}</li>`;
}

function collectSentenceOrder(
  gid: string,
  groups: Record<string, SyntaxGroup>,
  tokens: Record<string, SyntaxToken>,
): { directTokens: SyntaxToken[]; childGroups: SyntaxGroup[] } {
  const g = groups[gid];
  if (!g) return { directTokens: [], childGroups: [] };
  const directTokens = g.tokenIds.map(id => tokens[id]).filter(Boolean);
  const childGroups = g.childGroupIds.map(id => groups[id]).filter(Boolean);
  return { directTokens, childGroups };
}

function renderGroupNode(
  gid: string,
  syntax: Extract<PassageSyntaxResult, { available: true }>,
  currentPassageId: string,
  depth = 0,
): string {
  const g = syntax.groups[gid];
  if (!g) return '';
  const { directTokens, childGroups } = collectSentenceOrder(gid, syntax.groups, syntax.tokens);
  const showHeader = Boolean(g.class || g.role || g.clauseType || g.adjunctType || g.junction === 'apposition');
  const label = g.junction === 'apposition' && !g.role ? `${GROUP_CLASS_LABELS[g.class || ''] || 'Group'} · Apposition` : groupLabel(g);

  // Preserve surface token order across interleaved direct tokens and child groups.
  const minIndex = (group: SyntaxGroup): number => {
    const tids: number[] = [];
    const stack = [group.id];
    while (stack.length) {
      const cur = syntax.groups[stack.pop()!];
      if (!cur) continue;
      for (const tid of cur.tokenIds) {
        const t = syntax.tokens[tid];
        if (t) tids.push(t.index + (t.passageId === currentPassageId ? 0 : 1000));
      }
      stack.push(...cur.childGroupIds);
    }
    return tids.length ? Math.min(...tids) : 9999;
  };
  const basePassOffset = (pid: string) => {
    const sent = syntax.sentences.find(s => s.id === g.sentenceId);
    const idx = sent ? sent.passageIds.indexOf(pid) : -1;
    return (idx >= 0 ? idx : 0) * 1000;
  };
  const items: { order: number; html: string }[] = [];
  for (const t of directTokens) {
    const inVerse = t.passageId === currentPassageId;
    items.push({
      order: basePassOffset(t.passageId) + t.index,
      html: `<button type="button" class="syn-tok${inVerse ? '' : ' is-adjacent'}" data-act="syntax-token" data-tid="${esc(t.id)}" data-sid="${esc(g.sentenceId)}" lang="grc" title="${esc(t.lemma)} · ${esc(t.morph)}">${esc(t.text)}</button>`,
    });
  }
  for (const cg of childGroups) {
    const firstTok = (() => {
      const stack = [cg.id];
      let best = Number.MAX_SAFE_INTEGER;
      while (stack.length) {
        const cur = syntax.groups[stack.pop()!];
        if (!cur) continue;
        for (const tid of cur.tokenIds) {
          const t = syntax.tokens[tid];
          if (t) best = Math.min(best, basePassOffset(t.passageId) + t.index);
        }
        stack.push(...cur.childGroupIds);
      }
      return best === Number.MAX_SAFE_INTEGER ? minIndex(cg) : best;
    })();
    items.push({
      order: firstTok,
      html: renderGroupNode(cg.id, syntax, currentPassageId, depth + 1),
    });
  }
  items.sort((a, b) => a.order - b.order);
  const body = items.map(x => x.html).join(' ');
  if (!showHeader && depth > 0) return body;
  return `<div class="syn-group depth-${Math.min(depth, 5)}"><span class="syn-badge">${esc(label)}</span><div class="syn-children">${body}</div></div>`;
}

export function renderPassageSyntax(result: PassageSyntaxResult, currentPassageId: string): string {
  if (!result.available) {
    return `<p class="micro">${esc(result.reason)}</p>`;
  }
  if (!result.sentences.length) {
    return '<p class="micro">No sentence syntax tree recorded for this passage.</p>';
  }
  return result.sentences
    .map(sent => {
      const spanBadge =
        sent.passageIds.length > 1
          ? `<p class="micro"><b>Cross-verse sentence</b> · spans ${sent.passageIds.length} verses (${esc(sent.passageIds[0].split('.').slice(1).join(':'))}–${esc(sent.passageIds[sent.passageIds.length - 1].split('.').slice(1).join(':'))})</p>`
          : '';
      const tree = sent.rootGroupId ? renderGroupNode(sent.rootGroupId, result, currentPassageId) : '';
      return `<article class="syn-sentence" data-sid="${esc(sent.id)}">${spanBadge}<p class="syn-greek" lang="grc">${esc(sent.greek)}</p><p class="micro">Click any word in the clause tree to highlight its syntactic links.</p><div class="syn-tree">${tree}</div><div class="syn-neighborhood" id="syn-hood-${esc(sent.id)}" hidden></div></article>`;
    })
    .join('');
}

export function renderSyntaxNeighborhood(
  tid: string,
  syntax: Extract<PassageSyntaxResult, { available: true }>,
  currentPassageId: string,
): { html: string; neighborIds: string[] } {
  const tok = syntax.tokens[tid];
  if (!tok) return { html: '', neighborIds: [] };
  const morph = decodeMorph(tok.morph);
  const related = syntax.edges.filter(e => e.source === tid || e.target === tid);
  const neighborIds = [...new Set(related.map(e => (e.source === tid ? e.target : e.source)))];
  const rows = related.map(e => formatEdgeRow(e, tid, syntax, currentPassageId)).filter(Boolean).join('');
  const html =
    `<div class="syn-hood-head"><div><b lang="grc">${esc(tok.text)}</b> <span class="micro">(${esc(tok.lemma)}) · ${esc(morph.plainSummary)}</span></div>` +
    `<button type="button" class="btn small" data-act="occurrence" data-id="${esc(tok.passageId)}" data-index="${tok.index}">Word study</button></div>` +
    (rows ? `<ul class="syn-edges">${rows}</ul>` : '<p class="micro">No direct syntactic or frame links recorded for this token.</p>');
  return { html, neighborIds };
}

export function renderGrammarCard(morphRaw: string, sourceLabel: string): string {
  const d = decodeMorph(morphRaw);
  const pills = d.tags.map(([k, v]) => `<span class="morph-pill"><small>${esc(k)}</small> ${esc(v)}</span>`).join('');
  const insights = d.insights.length
    ? `<details class="morph-insights"><summary>What this grammar means</summary><ul>${d.insights.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>`
    : '';
  return `<div class="grammar-card"><p class="grammar-summary">${esc(d.plainSummary)}</p><div class="morph-pills">${pills}</div>${insights}<p class="micro">Raw tag · ${esc(sourceLabel)}: <code>${esc(d.raw || '—')}</code></p></div>`;
}

export function renderTokenSentenceSection(
  passage: Passage,
  index: number,
  syntax: PassageSyntaxResult,
): string {
  if (!syntax.available) {
    return `<section class="inset"><h4>In its sentence</h4><p class="micro">${esc(syntax.reason)}</p></section>`;
  }
  const tok = Object.values(syntax.tokens).find(t => t.passageId === passage.id && t.index === index);
  if (!tok) return '';
  const edges = syntax.edges.filter(e => e.source === tok.id || e.target === tok.id);
  const rows = edges.map(e => formatEdgeRow(e, tok.id, syntax, passage.id)).filter(Boolean).join('');
  const sent = syntax.sentences.find(s => s.passageIds.includes(passage.id));
  const roleNote = tok.role ? `Clause role: <b>${esc(ROLE_LABELS[tok.role] || tok.role)}</b>.` : '';
  const spanNote = sent && sent.passageIds.length > 1 ? ` Part of a ${sent.passageIds.length}-verse sentence.` : '';
  return `<section class="inset"><h4>In its sentence</h4>` +
    (roleNote || spanNote ? `<p class="micro">${roleNote}${spanNote}</p>` : '') +
    (rows ? `<ul class="syn-edges">${rows}</ul>` : '<p class="micro">No direct syntactic, semantic-frame, or coreference links on this token.</p>') +
    `<p class="micro">MACULA SBLGNT syntax tree (CC BY 4.0).</p></section>`;
}

export function renderWordFamilySection(res: WordFamilyResult): string {
  if (!res.available || !res.family) {
    return `<section class="inset"><h4>Word family &amp; structure</h4><p class="micro">No MorphGNT or Abbott-Smith derivational record found for <span lang="grc">${esc(res.lemma)}</span>.</p></section>`;
  }
  const f = res.family;
  const chip = (word: string) => {
    const norm = word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
    const hit = res.linkedCounts[norm];
    if (hit) {
      return `<button type="button" class="wf-chip" data-act="node" data-id="lemma:${esc(hit.key)}"><span lang="grc">${esc(word)}</span> <small>${hit.count}×</small></button>`;
    }
    return `<span class="wf-chip static" lang="grc">${esc(word)}</span>`;
  };
  const rows: string[] = [];
  if (f.roots?.length) rows.push(`<dt>Root(s)</dt><dd class="wf-list">${f.roots.map(chip).join('')}</dd>`);
  if (f.prefixes?.length) rows.push(`<dt>Prefix(es)</dt><dd>${esc(f.prefixes.join(', '))}</dd>`);
  if (f.suffixes?.length) rows.push(`<dt>Suffix pattern</dt><dd>${esc(f.suffixes.join(', '))}</dd>`);
  if (f.morphSplit) rows.push(`<dt>Compound split</dt><dd lang="grc">${esc(f.morphSplit)}</dd>`);
  if (f.citationForm) rows.push(`<dt>Citation form</dt><dd lang="grc">${esc(f.citationForm)}</dd>`);
  if (f.parents?.length) rows.push(`<dt>Derived from</dt><dd class="wf-list">${f.parents.map(chip).join('')}</dd>`);
  if (f.children?.length) rows.push(`<dt>Derives into</dt><dd class="wf-list">${f.children.map(chip).join('')}</dd>`);
  if (f.cognates?.length) rows.push(`<dt>Shared-root family</dt><dd class="wf-list">${f.cognates.slice(0, 14).map(chip).join('')}</dd>`);
  if (f.synonyms?.length) rows.push(`<dt>Lexicon synonyms</dt><dd class="wf-list">${f.synonyms.map(chip).join('')}</dd>`);
  if (f.etymology) rows.push(`<dt>Abbott-Smith etymology</dt><dd>${esc(f.etymology)}</dd>`);

  const srcList = f.sources.map(s => (s === 'morphgnt-lexicon' ? 'MorphGNT (CC BY-SA 3.0)' : 'Abbott-Smith (Public domain)')).join(' · ');
  return `<section class="inset"><h4>Word family &amp; structure</h4><dl>${rows.join('')}</dl><p class="micro">${esc(res.caution)} Sources: ${esc(srcList)}.</p></section>`;
}
