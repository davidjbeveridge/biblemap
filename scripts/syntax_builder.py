"""Build NT sentence syntax trees, semantic frames, and coreference shards from MACULA SBLGNT (CC BY 4.0)."""
import csv
import json
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path

XML_ID = '{http://www.w3.org/XML/1998/namespace}id'
# Strict CC BY 4.0 allowlist — MARBLE (`ln`, `domain`) and `mandarin` are explicitly excluded.
MACULA_SYNTAX_FIELDS = (
    'xml:id', 'ref', 'role', 'class', 'type', 'text', 'lemma', 'morph',
    'person', 'number', 'gender', 'case', 'tense', 'voice', 'mood', 'degree',
    'frame', 'subjref', 'referent',
)

LOWFAT_BOOK_FILES = {
    'MAT': '01-matthew.xml', 'MRK': '02-mark.xml', 'LUK': '03-luke.xml', 'JHN': '04-john.xml',
    'ACT': '05-acts.xml', 'ROM': '06-romans.xml', '1CO': '07-1corinthians.xml', '2CO': '08-2corinthians.xml',
    'GAL': '09-galatians.xml', 'EPH': '10-ephesians.xml', 'PHP': '11-philippians.xml', 'COL': '12-colossians.xml',
    '1TH': '13-1thessalonians.xml', '2TH': '14-2thessalonians.xml', '1TI': '15-1timothy.xml', '2TI': '16-2timothy.xml',
    'TIT': '17-titus.xml', 'PHM': '18-philemon.xml', 'HEB': '19-hebrews.xml', 'JAS': '20-james.xml',
    '1PE': '21-1peter.xml', '2PE': '22-2peter.xml', '1JN': '23-1john.xml', '2JN': '24-2john.xml',
    '3JN': '25-3john.xml', 'JUD': '26-jude.xml', 'REV': '27-revelation.xml',
}

ROLE_EDGE_MAP = {
    's': 'subject',
    'o': 'object',
    'o2': 'object2',
    'io': 'indirect_object',
    'p': 'predicate',
    'vc': 'copula',
    'adv': 'adjunct',
    'aux': 'auxiliary',
}

CLAUSE_HEAD_ROLES = ('v', 'vc', 'p', 's', 'o')
NP_HEAD_CLASSES = ('noun', 'pron', 'adj', 'num', 'verb')


def clean_role(value):
    if not value or value.startswith('err'):
        return ''
    return value.strip()


def load_adjunct_types(path):
    """Map unique MACULA node_head token IDs to Clear's adjunct semantic classification."""
    rows = json.loads(path.read_text(encoding='utf-8'))
    out = {}
    for row in rows:
        head = row.get('node_head')
        ftype = row.get('field_type')
        if head and ftype:
            out[head] = ftype
    return out


def load_macula_tokens(tsv_path, nt_books):
    """Load allowlisted MACULA token attributes keyed by xml:id."""
    tokens = {}
    frame_links = defaultdict(list)
    coref_links = defaultdict(list)
    with tsv_path.open(encoding='utf-8', newline='') as f:
        reader = csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE)
        assert set(MACULA_SYNTAX_FIELDS) <= set(reader.fieldnames)
        for row in reader:
            tid = row['xml:id']
            book_code, coords = row['ref'].split()
            ch_str, rest = coords.split(':')
            verse, pos_str = rest.split('!')
            chapter = int(ch_str)
            _, book_name = nt_books[book_code]
            passage_id = f'sbl:{book_code}.{chapter}.{verse}'
            tok = {
                'id': tid,
                'passageId': passage_id,
                'passageLabel': f'{book_name} {chapter}:{verse}',
                'book': f'sbl:{book_code}',
                'chapter': chapter,
                'index': int(pos_str) - 1,
                'ref': row['ref'],
                'text': row['text'],
                'lemma': row['lemma'],
                'morph': row['morph'],
                'class': row['class'],
                'type': row['type'],
                'role': clean_role(row['role']),
                'person': row['person'],
                'number': row['number'],
                'gender': row['gender'],
                'case': row['case'],
                'tense': row['tense'],
                'voice': row['voice'],
                'mood': row['mood'],
                'degree': row['degree'],
            }
            tokens[tid] = tok
            if row['frame']:
                for part in row['frame'].split():
                    if ':' in part:
                        slot, targets = part.split(':', 1)
                        for target in targets.split(';'):
                            frame_links[tid].append((slot, target))
            if row['referent']:
                for target in row['referent'].split():
                    for sub in target.split(';'):
                        coref_links[tid].append(('referent', sub))
            if row['subjref']:
                for target in row['subjref'].split():
                    for sub in target.split(';'):
                        coref_links[tid].append(('implicit_subject', sub))
    return tokens, frame_links, coref_links


def _choose_group_head(wg_el, child_groups, direct_tokens, tok_map):
    cls = wg_el.attrib.get('class', '')
    rule = wg_el.attrib.get('rule', '')

    if cls == 'pp':
        for t in direct_tokens:
            if t['class'] == 'prep':
                return t['id']
    if cls == 'cl':
        for role in CLAUSE_HEAD_ROLES:
            for child in wg_el:
                if child.tag == 'w':
                    tid = child.attrib[XML_ID]
                    if clean_role(child.attrib.get('role', '')) == role:
                        return tid
                elif child.tag == 'wg':
                    cg = child_groups[id(child)]
                    if cg['role'] == role and cg['headTokenId']:
                        return cg['headTokenId']
    if rule in ('DetNP', 'AdjpNp', 'AdvpNp', 'All-NP', 'NumNp', 'ofNPNP'):
        for child in reversed(list(wg_el)):
            if child.tag == 'w' and child.attrib.get('class') != 'conj':
                return child.attrib[XML_ID]
            if child.tag == 'wg' and child_groups[id(child)]['headTokenId']:
                return child_groups[id(child)]['headTokenId']
    if rule in ('NPofNP', 'NpAdjp', 'NpPp', 'Np-Appos'):
        for child in wg_el:
            if child.tag == 'w' and child.attrib.get('class') != 'conj':
                return child.attrib[XML_ID]
            if child.tag == 'wg' and child_groups[id(child)]['headTokenId']:
                return child_groups[id(child)]['headTokenId']

    # General fallback: content-word direct child, then non-conj child group head, then any token.
    for t in direct_tokens:
        if t['class'] in NP_HEAD_CLASSES:
            return t['id']
    for child in wg_el:
        if child.tag == 'wg':
            hid = child_groups[id(child)]['headTokenId']
            if hid:
                return hid
    return direct_tokens[0]['id'] if direct_tokens else None


def _collect_conjuncts(wg_el, child_groups):
    """Return ordered (headTokenId, conj_lemma_if_preceding) across MACULA coordination nesting."""
    items = []
    pending_conj = ''
    for child in wg_el:
        if child.tag == 'w':
            if child.attrib.get('class') == 'conj':
                pending_conj = child.attrib.get('lemma', '')
            else:
                items.append((child.attrib[XML_ID], pending_conj))
                pending_conj = ''
        elif child.tag == 'wg':
            if child.attrib.get('type') == 'group' and not child.attrib.get('class'):
                sub_items = _collect_conjuncts(child, child_groups)
                for idx, (hid, sub_conj) in enumerate(sub_items):
                    items.append((hid, sub_conj or (pending_conj if idx == 0 else '')))
                pending_conj = ''
            else:
                hid = child_groups[id(child)]['headTokenId']
                if hid:
                    items.append((hid, pending_conj))
                pending_conj = ''
    return items


def _add_edge(edge_set, edges, source, target, kind, sentence_id, subkind='', group_id=''):
    if not source or not target or source == target:
        return
    key = (source, target, kind, subkind)
    if key in edge_set:
        return
    edge_set.add(key)
    edge = {'source': source, 'target': target, 'kind': kind, 'sentenceId': sentence_id}
    if subkind:
        edge['subkind'] = subkind
    if group_id:
        edge['groupId'] = group_id
    edges.append(edge)


def build_syntax(raw_dir, out_dir, nt_books):
    """Parse MACULA Lowfat XML + TSV + adjunct_type.json and emit per-chapter syntax shards."""
    syntax_dir = out_dir / 'syntax'
    adjunct_by_head = load_adjunct_types(raw_dir / 'macula-adjunct-types.json')
    tok_map, frame_links, coref_links = load_macula_tokens(raw_dir / 'macula.tsv', nt_books)

    chapter_buckets = defaultdict(lambda: {
        'sentences': [],
        'groups': {},
        'tokens': {},
        'edges': [],
        'passageSentences': defaultdict(list),
        'externalTargets': {},
    })

    stats = Counter()
    unresolved_frames = Counter()
    null_sentinels = 0

    for code, filename in LOWFAT_BOOK_FILES.items():
        tree = ET.parse(raw_dir / 'macula-lowfat' / filename)
        book_root = tree.getroot()
        book_id = f'sbl:{code}'

        for s_idx, sent_el in enumerate(book_root.iter('sentence'), 1):
            sent_id = f'sent:{code}.{s_idx}'
            sent_tokens = []
            passage_ids = []
            seen_passages = set()
            chapters = set()
            greek_parts = []

            for w_el in sent_el.iter('w'):
                tid = w_el.attrib[XML_ID]
                tok = tok_map[tid]
                after = w_el.attrib.get('after', '')
                tok_entry = {k: v for k, v in tok.items() if k not in ('passageLabel', 'book', 'chapter') and v != ''}
                tok_entry['index'] = tok['index']
                tok_entry['after'] = after
                sent_tokens.append((tid, tok_entry))
                greek_parts.append(tok['text'] + after)
                pid = tok['passageId']
                if pid not in seen_passages:
                    seen_passages.add(pid)
                    passage_ids.append(pid)
                chapters.add(tok['chapter'])

            assert len(chapters) == 1, f'Unexpected cross-chapter sentence {sent_id}: {chapters}'
            chapter = next(iter(chapters))
            bucket = chapter_buckets[(book_id, chapter)]
            for tid, tok_entry in sent_tokens:
                bucket['tokens'][tid] = tok_entry
            for pid in passage_ids:
                bucket['passageSentences'][pid].append(sent_id)

            # Walk <wg> bottom-up to assign deterministic IDs and resolve heads.
            group_counter = 0
            group_meta = {}
            sent_groups = {}

            def visit_wg(wg_el, parent_id):
                nonlocal group_counter
                group_counter += 1
                gid = f'wg:{code}.{s_idx}.{group_counter}'
                direct_tokens = []
                child_ids = []
                for child in wg_el:
                    if child.tag == 'w':
                        direct_tokens.append(tok_map[child.attrib[XML_ID]])
                    elif child.tag == 'wg':
                        child_ids.append(visit_wg(child, gid))

                head_id = _choose_group_head(wg_el, group_meta, direct_tokens, tok_map)
                role = clean_role(wg_el.attrib.get('role', ''))
                cls = wg_el.attrib.get('class', '')
                rule = wg_el.attrib.get('rule', '')
                clause_type = wg_el.attrib.get('clauseType', '') or (wg_el.attrib.get('type', '') if cls == 'cl' else '')
                adjunct_type = adjunct_by_head.get(head_id, '') if role == 'adv' or cls in ('pp', 'advp') else ''
                if adjunct_type:
                    stats['adjunctTypesMatched'] += 1

                meta = {
                    'id': gid,
                    'sentenceId': sent_id,
                    'parentId': parent_id,
                    'class': cls,
                    'role': role,
                    'rule': rule,
                    'clauseType': clause_type,
                    'predication': wg_el.attrib.get('predication', ''),
                    'articular': wg_el.attrib.get('articular') == 'true',
                    'junction': wg_el.attrib.get('junction', ''),
                    'adjunctType': adjunct_type,
                    'headTokenId': head_id or '',
                    'tokenIds': [t['id'] for t in direct_tokens],
                    'childGroupIds': child_ids,
                }
                group_meta[id(wg_el)] = meta
                sent_groups[gid] = {k: v for k, v in meta.items() if v not in ('', False, []) or k in ('id', 'sentenceId', 'parentId', 'tokenIds', 'childGroupIds')}
                return gid

            top_wgs = [c for c in sent_el if c.tag == 'wg']
            root_group_id = visit_wg(top_wgs[0], sent_id) if top_wgs else ''
            bucket['groups'].update(sent_groups)

            # Extract directed syntactic, frame, and coreference edges.
            edge_set = set()
            sent_edges = []

            for wg_el in sent_el.iter('wg'):
                meta = group_meta[id(wg_el)]
                gid = meta['id']
                cls = meta['class']
                rule = meta['rule']
                head_id = meta['headTokenId']

                # 1. Clause constituent roles -> clause head (verb/copula/predicate).
                if cls == 'cl' and head_id:
                    for child in wg_el:
                        if child.tag == 'w':
                            c_role = clean_role(child.attrib.get('role', ''))
                            if c_role in ROLE_EDGE_MAP:
                                _add_edge(edge_set, sent_edges, child.attrib[XML_ID], head_id, ROLE_EDGE_MAP[c_role], sent_id, group_id=gid)
                        elif child.tag == 'wg':
                            cg = group_meta[id(child)]
                            if cg['role'] in ROLE_EDGE_MAP and cg['headTokenId']:
                                sub = cg['adjunctType'] if cg['role'] == 'adv' else ''
                                _add_edge(edge_set, sent_edges, cg['headTokenId'], head_id, ROLE_EDGE_MAP[cg['role']], sent_id, subkind=sub, group_id=gid)

                # 2. Prepositional phrase -> preposition head.
                elif cls == 'pp' and head_id:
                    for child in wg_el:
                        if child.tag == 'w' and child.attrib[XML_ID] != head_id and child.attrib.get('class') != 'conj':
                            _add_edge(edge_set, sent_edges, child.attrib[XML_ID], head_id, 'prep_object', sent_id, group_id=gid)
                        elif child.tag == 'wg':
                            cg = group_meta[id(child)]
                            if cg['headTokenId'] and cg['headTokenId'] != head_id:
                                _add_edge(edge_set, sent_edges, cg['headTokenId'], head_id, 'prep_object', sent_id, group_id=gid)

                # 3. Apposition.
                if wg_el.attrib.get('type') == 'apposition' or rule == 'Np-Appos':
                    parts = []
                    for child in wg_el:
                        if child.tag == 'w':
                            parts.append(child.attrib[XML_ID])
                        elif child.tag == 'wg' and group_meta[id(child)]['headTokenId']:
                            parts.append(group_meta[id(child)]['headTokenId'])
                    if len(parts) >= 2:
                        anchor = parts[0]
                        for app in parts[1:]:
                            _add_edge(edge_set, sent_edges, app, anchor, 'apposition', sent_id, group_id=gid)

                # 4. Coordination siblings.
                is_coord = (
                    'Conj' in rule
                    or ('a' in rule and any(c.tag == 'wg' and c.attrib.get('type') == 'group' for c in wg_el))
                    or rule in ('NpaNp', 'AdjpaAdjp', 'CLaCL')
                )
                if is_coord:
                    conjuncts = _collect_conjuncts(wg_el, group_meta)
                    if len(conjuncts) >= 2:
                        for idx in range(1, len(conjuncts)):
                            prev_hid, _ = conjuncts[idx - 1]
                            curr_hid, conj_lemma = conjuncts[idx]
                            _add_edge(edge_set, sent_edges, curr_hid, prev_hid, 'coordinated_sibling', sent_id, subkind=conj_lemma, group_id=gid)

                # 5. Phrase-internal modifiers (det, adj, genitive, adv) -> phrase head.
                if not is_coord and cls in ('np', 'adjp', 'advp', 'vp', 'nump') and head_id:
                    for child in wg_el:
                        if child.tag == 'w':
                            cid = child.attrib[XML_ID]
                            if cid != head_id and child.attrib.get('class') != 'conj':
                                _add_edge(edge_set, sent_edges, cid, head_id, 'modifier', sent_id, subkind=rule, group_id=gid)
                        elif child.tag == 'wg':
                            cg = group_meta[id(child)]
                            if cg['headTokenId'] and cg['headTokenId'] != head_id and cg['junction'] != 'apposition':
                                _add_edge(edge_set, sent_edges, cg['headTokenId'], head_id, 'modifier', sent_id, subkind=rule, group_id=gid)

            # 6. PropBank semantic frames & discourse coreference from TSV.
            for tid, _ in sent_tokens:
                for slot, target in frame_links.get(tid, ()):
                    if target == 'n00000000000' or not target:
                        null_sentinels += 1
                        continue
                    if target not in tok_map:
                        unresolved_frames[target] += 1
                        continue
                    slot_kind = {'A0': 'frame_a0', 'A1': 'frame_a1', 'A2': 'frame_a2'}.get(slot, 'frame_arg')
                    _add_edge(edge_set, sent_edges, target, tid, slot_kind, sent_id, subkind=slot)
                    if tok_map[target]['book'] != book_id or tok_map[target]['chapter'] != chapter:
                        t_info = tok_map[target]
                        bucket['externalTargets'][target] = {
                            'id': target, 'passageId': t_info['passageId'], 'passageLabel': t_info['passageLabel'],
                            'index': t_info['index'], 'text': t_info['text'], 'lemma': t_info['lemma'],
                        }

                for kind, target in coref_links.get(tid, ()):
                    if target == 'n00000000000' or not target:
                        null_sentinels += 1
                        continue
                    if target not in tok_map:
                        unresolved_frames[target] += 1
                        continue
                    _add_edge(edge_set, sent_edges, tid, target, kind, sent_id)
                    if tok_map[target]['book'] != book_id or tok_map[target]['chapter'] != chapter:
                        t_info = tok_map[target]
                        bucket['externalTargets'][target] = {
                            'id': target, 'passageId': t_info['passageId'], 'passageLabel': t_info['passageLabel'],
                            'index': t_info['index'], 'text': t_info['text'], 'lemma': t_info['lemma'],
                        }

            greek_text = ' '.join(''.join(greek_parts).split())
            bucket['sentences'].append({
                'id': sent_id,
                'book': book_id,
                'chapter': chapter,
                'passageIds': passage_ids,
                'greek': greek_text,
                'rootGroupId': root_group_id,
                'tokenCount': len(sent_tokens),
            })
            bucket['edges'].extend(sent_edges)
            stats['sentences'] += 1
            if len(passage_ids) > 1:
                stats['crossVerseSentences'] += 1
            stats['groups'] += len(sent_groups)
            stats['tokens'] += len(sent_tokens)
            stats['edges'] += len(sent_edges)
            for e in sent_edges:
                stats['kind_' + e['kind']] += 1

    # Write deterministic chapter shards.
    for (book_id, chapter), bucket in sorted(chapter_buckets.items()):
        path = syntax_dir / book_id.replace(':', '-') / f'{chapter}.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            'book': book_id,
            'chapter': chapter,
            'source': 'macula-sblgnt',
            'passageSentences': dict(bucket['passageSentences']),
            'sentences': bucket['sentences'],
            'groups': bucket['groups'],
            'tokens': bucket['tokens'],
            'edges': bucket['edges'],
            'externalTargets': bucket['externalTargets'],
        }
        temp = path.with_suffix('.tmp')
        temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
        temp.replace(path)
        stats['chapterFiles'] += 1

    return {
        'chapters': stats['chapterFiles'],
        'sentences': stats['sentences'],
        'crossVerseSentences': stats['crossVerseSentences'],
        'groups': stats['groups'],
        'tokens': stats['tokens'],
        'edges': stats['edges'],
        'adjunctTypesMatched': stats['adjunctTypesMatched'],
        'nullSentinelRefs': null_sentinels,
        'unresolvedTargets': dict(unresolved_frames),
        'edgeKinds': {k.removeprefix('kind_'): v for k, v in sorted(stats.items()) if k.startswith('kind_')},
    }
