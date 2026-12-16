"""Build derivational morphology & word-family shards from MorphGNT (CC BY-SA 3.0) and Abbott-Smith (PD)."""
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

AS_NS = '{http://www.crosswire.org/2013/TEIOSIS/namespace}'

PREVERB_KEYS = {
    'ανα', 'αντι', 'απο', 'δια', 'εισ', 'εκ', 'εξ', 'εν', 'επι', 'κατα',
    'μετα', 'παρα', 'περι', 'προ', 'προσ', 'συν', 'υπερ', 'υπο', 'δυσ', 'ευ',
}
GREEK_WORD_RE = re.compile(r'[\u0370-\u03ff\u1f00-\u1fff]+')

KNOWN_SUFFIXES = (
    ('-συνη', '-σύνη (quality / state)'),
    ('-ωδησ', '-ώδης (resembling / full of)'),
    ('-ισμοσ', '-ισμός (practice / state)'),
    ('-τηριοσ', '-τήριος / -τήριον (place / instrument)'),
    ('-τησ', '-της (agent)'),
    ('-τηρ', '-τήρ (agent)'),
    ('-σις', '-σις (action / process)'),
    ('-σισ', '-σις (action / process)'),
    ('-μα', '-μα (result of action)'),
    ('-μοσ', '-μός (action / state)'),
    ('-ικοσ', '-ικός (pertaining to)'),
    ('-ιζω', '-ίζω (causative / frequentative verb)'),
    ('-οω', '-όω (factitive verb)'),
    ('-ευω', '-εύω (status / activity verb)'),
    ('-αινω', '-αίνω (factitive / inchoative verb)'),
    ('-ια', '-ία (abstract quality / state)'),
    ('-τοσ', '-τός (verbal adjective)'),
    ('-αω', '-άω (denominative verb)'),
    ('-εω', '-έω (denominative / stative verb)'),
)


def _norm(word):
    return ''.join(
        c for c in unicodedata.normalize('NFD', word)
        if not unicodedata.category(c).startswith('M')
    ).lower().replace('ς', 'σ')


def _unquote(s):
    s = s.strip()
    if len(s) >= 2 and ((s[0] == "'" and s[-1] == "'") or (s[0] == '"' and s[-1] == '"')):
        return s[1:-1]
    return s.replace('\\*', '*')


def _parse_morphgnt_yaml(path):
    """Parse MorphGNT's strict 0/4/8-space YAML files using Python stdlib only."""
    data = {}
    current_lemma = None
    current_field = None
    for raw_line in path.read_text(encoding='utf-8').splitlines():
        if not raw_line.strip() or raw_line.lstrip().startswith('#'):
            continue
        indent = len(raw_line) - len(raw_line.lstrip(' '))
        text = raw_line.strip()
        if indent == 0:
            assert text.endswith(':'), f'Unexpected top-level YAML line in {path.name}: {raw_line!r}'
            current_lemma = _unquote(text[:-1])
            data.setdefault(current_lemma, {})
            current_field = None
        elif indent == 4:
            assert current_lemma is not None and ':' in text, f'Unexpected indent-4 YAML line in {path.name}: {raw_line!r}'
            k, v = text.split(':', 1)
            key = _unquote(k)
            val = _unquote(v)
            if val == '':
                data[current_lemma][key] = []
                current_field = key
            else:
                data[current_lemma][key] = val
                current_field = None
        elif indent == 8:
            assert current_lemma is not None and current_field is not None and text.startswith('- '), (
                f'Unexpected indent-8 YAML line in {path.name}: {raw_line!r}'
            )
            data[current_lemma][current_field].append(_unquote(text[2:]))
        else:
            raise ValueError(f'Unsupported indentation {indent} in {path.name}: {raw_line!r}')
    return data


def _parse_abbott_smith(path):
    """Extract etymology, hyphenated compound splits, and synonyms from Abbott-Smith TEI XML."""
    root = ET.parse(path).getroot()
    out = {}
    for entry in root.iter(AS_NS + 'entry'):
        orth_el = entry.find(f'.//{AS_NS}orth')
        if orth_el is None:
            continue
        raw_orth = ' '.join(''.join(orth_el.itertext()).split()).lstrip('* ').strip()
        if not raw_orth:
            continue
        clean_lemma = raw_orth.replace('-', '')
        key = _norm(clean_lemma)
        if not key:
            continue

        etym_el = entry.find(AS_NS + 'etym')
        etym = ' '.join(''.join(etym_el.itertext()).split()) if etym_el is not None else ''

        synonyms = []
        seen_syn = set()
        for re_el in entry.findall(f'.//{AS_NS}re'):
            re_text = ' '.join(''.join(re_el.itertext()).split())
            if 'SYN' not in re_text and not re_el.findall(f'.//{AS_NS}ref'):
                continue
            for ref in re_el.findall(f'.//{AS_NS}ref'):
                target = (ref.attrib.get('target') or '').lstrip('#').strip()
                word = target if GREEK_WORD_RE.fullmatch(target) else ''.join(ref.itertext()).strip()
                if word and GREEK_WORD_RE.search(word):
                    w_clean = GREEK_WORD_RE.search(word).group(0)
                    nk = _norm(w_clean)
                    if nk and nk != key and nk not in seen_syn:
                        seen_syn.add(nk)
                        synonyms.append(w_clean)
            if not synonyms:
                for m in GREEK_WORD_RE.findall(re_text):
                    nk = _norm(m)
                    if nk and nk != key and len(nk) > 1 and nk not in seen_syn:
                        seen_syn.add(nk)
                        synonyms.append(m)

        rec = out.setdefault(key, {'lemma': clean_lemma, 'morphSplit': '', 'etymology': '', 'synonyms': []})
        if '-' in raw_orth and not rec['morphSplit']:
            rec['morphSplit'] = raw_orth
        if etym and not rec['etymology']:
            rec['etymology'] = etym
        for s in synonyms:
            if s not in rec['synonyms']:
                rec['synonyms'].append(s)
    return out


def _classify_deriv_item(item, own_norm, known_norm_keys):
    """Classify a MorphGNT derivation.yaml list item into prefix, suffix, root, or parent lemma."""
    s = item.strip()
    if s.startswith('-'):
        return ('suffix', s)
    if s.startswith('*'):
        return ('root', s)
    if 'priv' in s:
        return ('prefix', s)
    if 'copul' in s:
        return ('prefix', s)
    if 'intensive' in s:
        return ('prefix', s)
    if s.endswith('-'):
        return ('prefix', s)

    # Handle parenthetical explanations such as 'θέσις (τίθημι)' or 'ὄπωπα (2nd perfect of ὁράω)'.
    base = s
    extra_parent = ''
    if '(' in s and s.endswith(')'):
        before, paren = s.split('(', 1)
        base = before.strip()
        paren_words = GREEK_WORD_RE.findall(paren)
        if paren_words:
            cand = paren_words[-1]
            if _norm(cand) in known_norm_keys:
                extra_parent = cand

    m = GREEK_WORD_RE.fullmatch(base)
    if m:
        nb = _norm(base)
        if nb in PREVERB_KEYS and nb != own_norm:
            return ('prefix', base + '-')
        return ('parent', extra_parent or base)

    # Fallback: if there is a known Greek lemma inside (e.g. 'ὁ ἅλς', 'genitive of γυνή').
    words = GREEK_WORD_RE.findall(s)
    for w in reversed(words):
        if _norm(w) in known_norm_keys and _norm(w) != own_norm:
            return ('parent', w)
    return ('note', s)


def _infer_suffixes(norm_key, parent_norms):
    if not parent_norms:
        return []
    out = []
    for suf_norm, label in KNOWN_SUFFIXES:
        raw_suf = suf_norm[1:]
        if norm_key.endswith(raw_suf) and not any(p.endswith(raw_suf) for p in parent_norms):
            out.append(label)
            break
    return out


def _as_list(value):
    if not value:
        return []
    return value if isinstance(value, list) else [value]


def build_word_families(raw_dir, out_dir, corpus_lemmas, corpus_displays, bucket_fn):
    """Generate 128 sharded word-family JSON files and summary stats."""
    derivation = _parse_morphgnt_yaml(raw_dir / 'morphgnt-derivation.yaml')
    lexemes = _parse_morphgnt_yaml(raw_dir / 'morphgnt-lexemes.yaml')
    abbott = _parse_abbott_smith(raw_dir / 'abbott-smith.tei.xml')

    # Sanity checks against verified MorphGNT entries.
    assert derivation.get('παρακαλέω', {}).get('derivation') == ['παρά', 'καλέω']
    assert derivation.get('ἀβαρής', {}).get('derivation') == ['ἀ- priv.', 'βάρος']
    assert derivation.get('ἀγαθοποιός', {}).get('derivation') == ['ἀγαθός', 'ποιέω']

    norm_to_morph = {}
    for lemma in list(lexemes) + list(derivation):
        nk = _norm(lemma)
        norm_to_morph.setdefault(nk, lemma)

    known_norm_keys = set(norm_to_morph) | set(corpus_lemmas) | set(abbott)
    parsed_deriv = {}
    for lemma, info in derivation.items():
        nk = _norm(lemma)
        prefixes, suffixes, parents, explicit_roots, notes = [], [], [], [], []
        for item in _as_list(info.get('derivation')):
            kind, val = _classify_deriv_item(item, nk, known_norm_keys)
            if kind == 'prefix':
                prefixes.append(val)
            elif kind == 'suffix':
                suffixes.append(val)
            elif kind == 'parent':
                parents.append(val)
            elif kind == 'root':
                explicit_roots.append(val)
            else:
                notes.append(val)
        for eq in _as_list(info.get('equal')):
            notes.append(eq)
        see_items = _as_list(info.get('see'))
        parsed_deriv[nk] = {
            'lemma': lemma,
            'prefixes': prefixes,
            'suffixes': suffixes,
            'parents': parents,
            'explicitRoots': explicit_roots,
            'notes': notes,
            'see': see_items,
        }

    # Resolve transitive lexical roots per normalized lemma key.
    root_cache = {}

    def resolve_roots(nk, seen=None):
        if nk in root_cache:
            return root_cache[nk]
        seen = seen or set()
        if nk in seen:
            return [norm_to_morph.get(nk, corpus_displays.get(nk, nk))]
        next_seen = seen | {nk}
        d = parsed_deriv.get(nk)
        if not d:
            res = [norm_to_morph.get(nk, corpus_displays.get(nk, nk))]
            root_cache[nk] = res
            return res
        if d['explicitRoots'] and not d['parents']:
            res = list(d['explicitRoots'])
            root_cache[nk] = res
            return res
        if not d['parents']:
            if d['see']:
                res = []
                for item in d['see']:
                    sn = _norm(item)
                    if sn in parsed_deriv and sn != nk:
                        for r in resolve_roots(sn, next_seen):
                            if r not in res:
                                res.append(r)
                    elif GREEK_WORD_RE.fullmatch(item.strip()):
                        if item.strip() not in res:
                            res.append(item.strip())
                if not res:
                    res = [d['lemma']]
            else:
                res = [d['lemma']]
            root_cache[nk] = res
            return res
        roots = []
        for p in d['parents']:
            pn = _norm(p)
            for r in resolve_roots(pn, next_seen):
                if r not in roots:
                    roots.append(r)
        for er in d['explicitRoots']:
            if er not in roots:
                roots.append(er)
        root_cache[nk] = roots
        return roots

    for nk in parsed_deriv:
        resolve_roots(nk)

    # Inverse maps for derived children and shared-root cognates (corpus lemmas only for cognates).
    children_map = defaultdict(list)
    root_members = defaultdict(list)
    for nk, d in parsed_deriv.items():
        disp = corpus_displays.get(nk, d['lemma'])
        for p in d['parents']:
            pn = _norm(p)
            if disp not in children_map[pn]:
                children_map[pn].append(disp)
        if nk in corpus_lemmas:
            for r in root_cache.get(nk, []):
                rn = _norm(r)
                if nk not in root_members[rn]:
                    root_members[rn].append(nk)

    # Also ensure root lemmas themselves appear in root_members when in corpus.
    for nk in corpus_lemmas:
        if nk not in parsed_deriv and nk in root_members:
            if nk not in root_members[nk]:
                root_members[nk].append(nk)

    all_keys = sorted(set(corpus_lemmas) | set(parsed_deriv) | set(abbott))
    records = {}
    for nk in all_keys:
        d = parsed_deriv.get(nk)
        lex = lexemes.get(norm_to_morph.get(nk, ''), {})
        as_rec = abbott.get(nk)
        if not d and not lex and not as_rec:
            continue

        display = corpus_displays.get(nk) or (d['lemma'] if d else None) or (as_rec['lemma'] if as_rec else nk)
        parents = d['parents'] if d else []
        prefixes = d['prefixes'] if d else []
        suffixes = list(d['suffixes']) if d else []
        for s in _infer_suffixes(nk, [_norm(p) for p in parents]):
            if s not in suffixes:
                suffixes.append(s)

        roots = root_cache.get(nk, [display] if nk in root_members else [])
        # Collect cognates sharing any root, ranked by corpus token count.
        cognate_keys = []
        seen_cog = {nk}
        for r in roots:
            for member in root_members.get(_norm(r), []):
                if member not in seen_cog:
                    seen_cog.add(member)
                    cognate_keys.append(member)
        cognate_keys.sort(key=lambda k: (-len(corpus_lemmas.get(k, ())), k))
        cognates = [corpus_displays.get(k, norm_to_morph.get(k, k)) for k in cognate_keys[:24]]

        children = sorted(
            children_map.get(nk, []),
            key=lambda lbl: (-len(corpus_lemmas.get(_norm(lbl), ())), lbl),
        )[:24]

        sources = []
        if d or lex:
            sources.append('morphgnt-lexicon')
        if as_rec:
            sources.append('abbott-smith')

        entry = {
            'lemma': display,
            'key': nk,
            'sources': sources,
        }
        if roots:
            entry['roots'] = roots
        if prefixes:
            entry['prefixes'] = prefixes
        if suffixes:
            entry['suffixes'] = suffixes
        if parents:
            entry['parents'] = parents
        if children:
            entry['children'] = children
        if cognates:
            entry['cognates'] = cognates
        if d and d['notes']:
            entry['notes'] = d['notes']
        if d and d['see']:
            entry['see'] = d['see']
        if lex.get('full-citation-form'):
            entry['citationForm'] = lex['full-citation-form']
        if lex.get('mounce-morphcat'):
            entry['morphcat'] = lex['mounce-morphcat']
        if lex.get('gloss'):
            entry['morphGloss'] = lex['gloss']
        if as_rec and as_rec['morphSplit']:
            entry['morphSplit'] = as_rec['morphSplit']
        if as_rec and as_rec['etymology']:
            entry['etymology'] = as_rec['etymology']
        if as_rec and as_rec['synonyms']:
            entry['synonyms'] = as_rec['synonyms'][:12]
        records[nk] = entry

    bins = [{} for _ in range(128)]
    for nk in sorted(records):
        bins[bucket_fn(nk)][nk] = records[nk]
    wf_dir = out_dir / 'word-families'
    wf_dir.mkdir(parents=True, exist_ok=True)
    for i, data in enumerate(bins):
        path = wf_dir / f'{i}.json'
        temp = path.with_suffix('.tmp')
        temp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        temp.replace(path)

    corpus_covered = sum(1 for nk in corpus_lemmas if nk in records)
    return {
        'entries': len(records),
        'corpusLemmasCovered': corpus_covered,
        'corpusLemmasTotal': len(corpus_lemmas),
        'withDerivations': sum(1 for r in records.values() if 'parents' in r or 'prefixes' in r),
        'withAbbottSmithEtymology': sum(1 for r in records.values() if 'etymology' in r),
    }
