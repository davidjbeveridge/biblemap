"""Export the complete dense BibleMap corpus, syntax, and word-family graph for Neo4j bulk import."""
import csv
import json
import stat
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public/data'
OUT = ROOT / 'exports/neo4j'

DEP_TYPE_MAP = {
    'subject': 'SUBJECT_OF',
    'object': 'OBJECT_OF',
    'object2': 'OBJECT2_OF',
    'indirect_object': 'INDIRECT_OBJECT_OF',
    'predicate': 'PREDICATE_OF',
    'copula': 'COPULA_OF',
    'adjunct': 'ADJUNCT_OF',
    'auxiliary': 'AUXILIARY_OF',
    'modifier': 'MODIFIES',
    'prep_object': 'PREP_OBJECT_OF',
    'coordinated_sibling': 'COORDINATED_WITH',
    'apposition': 'APPOSITION_TO',
}
FRAME_TYPE_MAP = {
    'frame_a0': 'FRAME_A0',
    'frame_a1': 'FRAME_A1',
    'frame_a2': 'FRAME_A2',
    'frame_arg': 'FRAME_ARG',
}
COREF_TYPE_MAP = {
    'referent': 'REFERS_TO',
    'implicit_subject': 'IMPLICIT_SUBJECT',
}
LITERARY_TYPE_MAP = {
    'quotation': 'QUOTES',
    'allusion': 'ALLUDES_TO',
    'echo': 'ECHOES',
}

POS_MAP = {
    'N': 'noun', 'V': 'verb', 'A': 'adj', 'T': 'det', 'P': 'pron', 'R': 'pron',
    'D': 'pron', 'K': 'pron', 'I': 'pron', 'X': 'pron', 'Q': 'pron', 'F': 'pron',
    'S': 'pron', 'C': 'pron', 'ADV': 'adv', 'PREP': 'prep', 'CONJ': 'conj',
    'COND': 'conj', 'PRT': 'ptcl', 'INJ': 'intj', 'HEB': 'noun', 'ARAM': 'noun',
}
CASE_MAP = {'N': 'nominative', 'G': 'genitive', 'D': 'dative', 'A': 'accusative', 'V': 'vocative'}
NUM_MAP = {'S': 'singular', 'P': 'plural'}
GEN_MAP = {'M': 'masculine', 'F': 'feminine', 'N': 'neuter'}
PER_MAP = {'1': 'first', '2': 'second', '3': 'third'}
TENSE_MAP = {'P': 'present', 'I': 'imperfect', 'F': 'future', 'A': 'aorist', 'R': 'perfect', 'L': 'pluperfect', 'X': 'no_tense'}
ASPECT_MAP = {'present': 'imperfective', 'imperfect': 'imperfective', 'aorist': 'perfective', 'perfect': 'stative', 'pluperfect': 'stative', 'future': 'prospective'}
VOICE_MAP = {'A': 'active', 'M': 'middle', 'P': 'passive', 'E': 'middle_or_passive', 'D': 'middle_deponent', 'O': 'passive_deponent', 'N': 'middle_or_passive_deponent', 'Q': 'impersonal_active'}
MOOD_MAP = {'I': 'indicative', 'S': 'subjunctive', 'O': 'optative', 'M': 'imperative', 'N': 'infinitive', 'P': 'participle', 'R': 'imperative_or_indicative'}
DEG_MAP = {'C': 'comparative', 'S': 'superlative'}


def normalize_greek(word):
    return ''.join(
        c for c in unicodedata.normalize('NFD', word)
        if not unicodedata.category(c).startswith('M')
    ).lower().replace('ς', 'σ')


def decode_robinson(code):
    """Decode Robinson morph string into normalized attribute dict (used for OT tokens)."""
    out = dict(pos='', person='', number='', gender='', case='', tense='', voice='', mood='', degree='')
    if not code:
        return out
    parts = code.split('-')
    head = parts[0]
    out['pos'] = POS_MAP.get(head, '')
    if head in ('ADV', 'PRT', 'CONJ', 'COND', 'PREP', 'INJ', 'HEB', 'ARAM'):
        if len(parts) > 1 and parts[-1] in DEG_MAP:
            out['degree'] = DEG_MAP[parts[-1]]
        return out
    if head == 'V' and len(parts) >= 2:
        tvm = parts[1].lstrip('2')
        if len(tvm) >= 3:
            out['tense'] = TENSE_MAP.get(tvm[0], '')
            out['voice'] = VOICE_MAP.get(tvm[1], '')
            out['mood'] = MOOD_MAP.get(tvm[2], '')
        if len(parts) >= 3 and parts[2] not in ('ATT', 'C', 'N', 'K', 'P'):
            slot = parts[2]
            if len(slot) == 2 and slot[0] in PER_MAP:
                out['person'] = PER_MAP[slot[0]]
                out['number'] = NUM_MAP.get(slot[1], '')
            elif len(slot) >= 3 and slot[0] in CASE_MAP:
                out['case'] = CASE_MAP.get(slot[0], '')
                out['number'] = NUM_MAP.get(slot[1], '')
                out['gender'] = GEN_MAP.get(slot[2], '')
        return out
    if len(parts) >= 2:
        slot = parts[1]
        if slot in ('PRI', 'NUI', 'LI'):
            return out
        if head in ('P', 'F') and len(slot) >= 2 and slot[0] in PER_MAP:
            out['person'] = PER_MAP[slot[0]]
            if len(slot) >= 3 and slot[1] in CASE_MAP:
                out['case'] = CASE_MAP.get(slot[1], '')
                out['number'] = NUM_MAP.get(slot[2], '')
                if len(slot) >= 4:
                    out['gender'] = GEN_MAP.get(slot[3], '')
        elif head == 'S' and len(slot) >= 5 and slot[0] in PER_MAP:
            out['person'] = PER_MAP[slot[0]]
            out['case'] = CASE_MAP.get(slot[2], '')
            out['number'] = NUM_MAP.get(slot[3], '')
            out['gender'] = GEN_MAP.get(slot[4], '')
        elif len(slot) >= 3 and slot[0] in CASE_MAP:
            out['case'] = CASE_MAP.get(slot[0], '')
            out['number'] = NUM_MAP.get(slot[1], '')
            out['gender'] = GEN_MAP.get(slot[2], '')
        if len(parts) >= 3 and parts[-1] in DEG_MAP:
            out['degree'] = DEG_MAP[parts[-1]]
    return out


class CsvTable:
    def __init__(self, path, headers):
        self.path = path
        self.f = path.open('w', encoding='utf-8', newline='')
        self.w = csv.writer(self.f)
        self.w.writerow(headers)
        self.count = 0

    def row(self, values):
        self.w.writerow(values)
        self.count += 1

    def close(self):
        self.f.close()


def export_all(data_dir=DATA, out_dir=OUT):
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((data_dir / 'manifest.json').read_text(encoding='utf-8'))

    t_books = CsvTable(out_dir / 'nodes_books.csv', ['bookId:ID', 'name', 'testament', 'source', 'extra:boolean', ':LABEL'])
    t_passages = CsvTable(out_dir / 'nodes_passages.csv', ['passageId:ID', 'book', 'chapter:int', 'verse', 'label', 'greek', 'english', 'englishRef', 'sweteRef', 'source', ':LABEL'])
    t_sentences = CsvTable(out_dir / 'nodes_sentences.csv', ['sentenceId:ID', 'book', 'startPassageId', 'endPassageId', 'greek', 'source', ':LABEL'])
    t_groups = CsvTable(out_dir / 'nodes_word_groups.csv', ['groupId:ID', 'sentenceId', 'class', 'role', 'rule', 'clauseType', 'adjunctType', 'predication', 'articular:boolean', 'junction', ':LABEL'])
    t_tokens = CsvTable(out_dir / 'nodes_tokens.csv', [
        'tokenId:ID', 'passageId', 'index:int', 'surface', 'lemma', 'normalizedLemma', 'strong', 'morph',
        'pos', 'person', 'number', 'gender', 'case', 'tense', 'aspect', 'voice', 'mood', 'degree', 'role',
        'gloss', 'altGloss', 'source', ':LABEL',
    ])
    t_lemmas = CsvTable(out_dir / 'nodes_lemmas.csv', ['lemmaId:ID', 'display', 'count:int', 'roots', 'prefixes', 'suffixes', 'citationForm', 'morphcat', 'etymology', ':LABEL'])

    r_in_book = CsvTable(out_dir / 'rels_in_book.csv', [':START_ID', ':END_ID', ':TYPE'])
    r_next_passage = CsvTable(out_dir / 'rels_next_passage.csv', [':START_ID', ':END_ID', ':TYPE'])
    r_in_passage = CsvTable(out_dir / 'rels_in_passage.csv', [':START_ID', ':END_ID', 'index:int', ':TYPE'])
    r_next_token = CsvTable(out_dir / 'rels_next_token.csv', [':START_ID', ':END_ID', ':TYPE'])
    r_instance_of = CsvTable(out_dir / 'rels_instance_of.csv', [':START_ID', ':END_ID', ':TYPE'])
    r_in_sentence = CsvTable(out_dir / 'rels_in_sentence.csv', [':START_ID', ':END_ID', ':TYPE'])
    r_syntax_parent = CsvTable(out_dir / 'rels_syntax_parent.csv', [':START_ID', ':END_ID', 'position:int', ':TYPE'])
    r_syntax_dep = CsvTable(out_dir / 'rels_syntax_dep.csv', [':START_ID', ':END_ID', 'subkind', 'groupId', ':TYPE'])
    r_semantic_frame = CsvTable(out_dir / 'rels_semantic_frame.csv', [':START_ID', ':END_ID', 'slot', ':TYPE'])
    r_coreference = CsvTable(out_dir / 'rels_coreference.csv', [':START_ID', ':END_ID', ':TYPE'])
    r_word_family = CsvTable(out_dir / 'rels_word_family.csv', [':START_ID', ':END_ID', 'source', ':TYPE'])
    r_cross_ref = CsvTable(out_dir / 'rels_cross_ref.csv', [':START_ID', ':END_ID', 'votes:int', 'sourceRef', 'targetRef', ':TYPE'])
    r_literary = CsvTable(out_dir / 'rels_literary.csv', [':START_ID', ':END_ID', 'attribution', 'citation', 'url', ':TYPE'])

    node_ids = set()

    # 1. Load word families + lemma directory -> nodes_lemmas.csv
    wf_map = {}
    for p in sorted((data_dir / 'word-families').glob('*.json')):
        wf_map.update(json.loads(p.read_text(encoding='utf-8')))

    lemma_dir = json.loads((data_dir / 'lemma-directory.json').read_text(encoding='utf-8'))
    lemma_id_by_norm = {}
    for nk, display, count in lemma_dir:
        lid = 'lemma:' + nk
        lemma_id_by_norm[nk] = lid
        wf = wf_map.get(nk, {})
        node_ids.add(lid)
        t_lemmas.row([
            lid, display, count,
            '|'.join(wf.get('roots', ())),
            '|'.join(wf.get('prefixes', ())),
            '|'.join(wf.get('suffixes', ())),
            wf.get('citationForm', ''),
            wf.get('morphcat', ''),
            wf.get('etymology', ''),
            'Lemma',
        ])

    # Word-family relationships among corpus lemmas.
    wf_seen = set()
    for nk, lid in lemma_id_by_norm.items():
        wf = wf_map.get(nk)
        if not wf:
            continue
        src = '|'.join(wf.get('sources', ()))
        for p_lemma in wf.get('parents', ()):
            plid = lemma_id_by_norm.get(normalize_greek(p_lemma))
            if plid and plid != lid and (lid, plid, 'DERIVED_FROM') not in wf_seen:
                wf_seen.add((lid, plid, 'DERIVED_FROM'))
                r_word_family.row([lid, plid, src, 'DERIVED_FROM'])
        for c_lemma in wf.get('cognates', ()):
            clid = lemma_id_by_norm.get(normalize_greek(c_lemma))
            if clid and clid != lid and lid < clid and (lid, clid, 'COGNATE_OF') not in wf_seen:
                wf_seen.add((lid, clid, 'COGNATE_OF'))
                r_word_family.row([lid, clid, src, 'COGNATE_OF'])
        for s_lemma in wf.get('synonyms', ()):
            slid = lemma_id_by_norm.get(normalize_greek(s_lemma))
            if slid and slid != lid and (lid, slid, 'LEXICON_SYNONYM') not in wf_seen:
                wf_seen.add((lid, slid, 'LEXICON_SYNONYM'))
                r_word_family.row([lid, slid, 'abbott-smith', 'LEXICON_SYNONYM'])

    # 2. Load books, passages, tokens, and NT syntax shards.
    prev_passage_id = None
    prev_token_id = None
    for book in manifest['books']:
        bid = book['id']
        node_ids.add(bid)
        t_books.row([bid, book['name'], book['testament'], book['source'], 'true' if book['extra'] else 'false', 'Book'])
        prev_passage_id = None
        prev_token_id = None
        slug = bid.replace(':', '-')

        for ch in book['chapters']:
            chap = json.loads((data_dir / 'chapters' / slug / f'{ch}.json').read_text(encoding='utf-8'))
            syn_path = data_dir / 'syntax' / slug / f'{ch}.json'
            syn = json.loads(syn_path.read_text(encoding='utf-8')) if syn_path.is_file() else None

            # Index NT syntax tokens by (passageId, index) -> syntax token dict.
            syn_tok_by_loc = {}
            if syn:
                for stok in syn['tokens'].values():
                    syn_tok_by_loc[(stok['passageId'], stok['index'])] = stok
                for s in syn['sentences']:
                    sid = s['id']
                    node_ids.add(sid)
                    t_sentences.row([sid, s['book'], s['passageIds'][0], s['passageIds'][-1], s['greek'], syn['source'], 'Sentence'])
                for gid, g in syn['groups'].items():
                    node_ids.add(gid)
                    t_groups.row([
                        gid, g['sentenceId'], g.get('class', ''), g.get('role', ''), g.get('rule', ''),
                        g.get('clauseType', ''), g.get('adjunctType', ''), g.get('predication', ''),
                        'true' if g.get('articular') else 'false', g.get('junction', ''), 'WordGroup',
                    ])
                    r_in_sentence.row([gid, g['sentenceId'], 'IN_SENTENCE'])

            for psg in chap['passages']:
                pid = psg['id']
                node_ids.add(pid)
                t_passages.row([
                    pid, psg['book'], psg['chapter'], psg['verse'], psg['label'],
                    psg['greek'], psg['english'], psg.get('englishRef') or '', psg.get('sweteRef') or '',
                    psg['source'], 'Passage',
                ])
                r_in_book.row([pid, bid, 'IN_BOOK'])
                if prev_passage_id is not None:
                    r_next_passage.row([prev_passage_id, pid, 'NEXT_PASSAGE'])
                prev_passage_id = pid

                if syn:
                    for sid in syn['passageSentences'].get(pid, ()):
                        r_in_sentence.row([pid, sid, 'IN_SENTENCE'])

                for idx, tok in enumerate(psg['tokens']):
                    stok = syn_tok_by_loc.get((pid, idx))
                    tid = stok['id'] if stok else f'{pid}!{idx + 1}'
                    node_ids.add(tid)
                    n_lemma = normalize_greek(tok[1]) if tok[1] else ''
                    if stok:
                        dec = {
                            'pos': stok.get('class', ''),
                            'person': stok.get('person', ''),
                            'number': stok.get('number', ''),
                            'gender': stok.get('gender', ''),
                            'case': stok.get('case', ''),
                            'tense': stok.get('tense', ''),
                            'voice': stok.get('voice', ''),
                            'mood': stok.get('mood', ''),
                            'degree': stok.get('degree', ''),
                        }
                        role = stok.get('role', '')
                    else:
                        dec = decode_robinson(tok[2])
                        role = ''
                    t_tokens.row([
                        tid, pid, idx, tok[0], tok[1], n_lemma, tok[5], tok[2],
                        dec['pos'], dec['person'], dec['number'], dec['gender'], dec['case'],
                        dec['tense'], ASPECT_MAP.get(dec['tense'], ''), dec['voice'], dec['mood'], dec['degree'], role,
                        tok[3], tok[4], psg['source'], 'Token',
                    ])
                    r_in_passage.row([tid, pid, idx, 'IN_PASSAGE'])
                    if prev_token_id is not None:
                        r_next_token.row([prev_token_id, tid, 'NEXT_TOKEN'])
                    prev_token_id = tid
                    if n_lemma and n_lemma in lemma_id_by_norm:
                        r_instance_of.row([tid, lemma_id_by_norm[n_lemma], 'INSTANCE_OF'])

            if syn:
                # Constituent hierarchy (CHILD_OF) ordered inside each sentence/group.
                for s in syn['sentences']:
                    if s.get('rootGroupId'):
                        r_syntax_parent.row([s['rootGroupId'], s['id'], 0, 'CHILD_OF'])
                for gid, g in syn['groups'].items():
                    for pos, cgid in enumerate(g.get('childGroupIds', ())):
                        r_syntax_parent.row([cgid, gid, pos, 'CHILD_OF'])
                    for pos, ctid in enumerate(g.get('tokenIds', ())):
                        r_syntax_parent.row([ctid, gid, pos, 'CHILD_OF'])

                for e in syn['edges']:
                    kind = e['kind']
                    if kind in DEP_TYPE_MAP:
                        r_syntax_dep.row([e['source'], e['target'], e.get('subkind', ''), e.get('groupId', ''), DEP_TYPE_MAP[kind]])
                    elif kind in FRAME_TYPE_MAP:
                        r_semantic_frame.row([e['source'], e['target'], e.get('subkind', ''), FRAME_TYPE_MAP[kind]])
                    elif kind in COREF_TYPE_MAP:
                        r_coreference.row([e['source'], e['target'], COREF_TYPE_MAP[kind]])

    # 3. Cross-references & literary parallels (outgoing only to avoid duplicate edges).
    for p in sorted((data_dir / 'references').glob('*.json')):
        shard = json.loads(p.read_text(encoding='utf-8'))
        for src_id, items in sorted(shard.items()):
            for item in items:
                if item['direction'] == 'outgoing':
                    r_cross_ref.row([src_id, item['target'], item['votes'], item['sourceRef'], item['targetRef'], 'CROSS_REFERENCES'])

    for p in sorted((data_dir / 'literary-references').glob('*.json')):
        shard = json.loads(p.read_text(encoding='utf-8'))
        for src_id, items in sorted(shard.items()):
            for item in items:
                if item['direction'] == 'outgoing':
                    r_literary.row([src_id, item['target'], item['attribution'], item['citation'], item['url'], LITERARY_TYPE_MAP[item['kind']]])

    tables = [
        t_books, t_passages, t_sentences, t_groups, t_tokens, t_lemmas,
        r_in_book, r_next_passage, r_in_passage, r_next_token, r_instance_of,
        r_in_sentence, r_syntax_parent, r_syntax_dep, r_semantic_frame,
        r_coreference, r_word_family, r_cross_ref, r_literary,
    ]
    for t in tables:
        t.close()

    # Write Neo4j import script, schema constraints/indexes, and README.
    node_files = ['nodes_books.csv', 'nodes_passages.csv', 'nodes_sentences.csv', 'nodes_word_groups.csv', 'nodes_tokens.csv', 'nodes_lemmas.csv']
    rel_files = [
        'rels_in_book.csv', 'rels_next_passage.csv', 'rels_in_passage.csv', 'rels_next_token.csv',
        'rels_instance_of.csv', 'rels_in_sentence.csv', 'rels_syntax_parent.csv', 'rels_syntax_dep.csv',
        'rels_semantic_frame.csv', 'rels_coreference.csv', 'rels_word_family.csv', 'rels_cross_ref.csv', 'rels_literary.csv',
    ]
    node_flags = ' \\\n  '.join(f'--nodes="/import/{f}"' for f in node_files)
    rel_flags = ' \\\n  '.join(f'--relationships="/import/{f}"' for f in rel_files)
    import_sh = out_dir / 'import.sh'
    import_sh.write_text(f"""#!/usr/bin/env bash
set -euo pipefail
# Bulk-load the exported BibleMap CSVs into a Neo4j 5 database named 'biblemap'.
# Usage (local Neo4j): NEO4J_IMPORT_DIR="$(pwd)" ./import.sh
# Usage (Docker):      docker run --rm -v "$(pwd)":/import -v "$HOME/neo4j-biblemap/data":/data neo4j:5 \\
#                        neo4j-admin database import full biblemap --overwrite-destination=true ...
IMPORT_DIR="${{NEO4J_IMPORT_DIR:-$(cd "$(dirname "$0")" && pwd)}}"
neo4j-admin database import full biblemap \\
  --overwrite-destination=true \\
  --multiline-fields=true \\
  {node_flags.replace('/import', '${IMPORT_DIR}')} \\
  {rel_flags.replace('/import', '${IMPORT_DIR}')}
""", encoding='utf-8')
    import_sh.chmod(import_sh.stat().st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)

    (out_dir / 'schema.cypher').write_text("""CREATE CONSTRAINT book_id IF NOT EXISTS FOR (n:Book) REQUIRE n.bookId IS UNIQUE;
CREATE CONSTRAINT passage_id IF NOT EXISTS FOR (n:Passage) REQUIRE n.passageId IS UNIQUE;
CREATE CONSTRAINT sentence_id IF NOT EXISTS FOR (n:Sentence) REQUIRE n.sentenceId IS UNIQUE;
CREATE CONSTRAINT group_id IF NOT EXISTS FOR (n:WordGroup) REQUIRE n.groupId IS UNIQUE;
CREATE CONSTRAINT token_id IF NOT EXISTS FOR (n:Token) REQUIRE n.tokenId IS UNIQUE;
CREATE CONSTRAINT lemma_id IF NOT EXISTS FOR (n:Lemma) REQUIRE n.lemmaId IS UNIQUE;
CREATE INDEX token_lemma IF NOT EXISTS FOR (n:Token) ON (n.normalizedLemma);
CREATE INDEX token_pos_mood IF NOT EXISTS FOR (n:Token) ON (n.pos, n.mood);
CREATE INDEX passage_ref IF NOT EXISTS FOR (n:Passage) ON (n.englishRef);
""", encoding='utf-8')

    summary = {t.path.name: t.count for t in tables}
    (out_dir / 'README.md').write_text(f"""# BibleMap Neo4j Dense Graph Export

Generated from dataset `{manifest['dataset']}` (`{len(node_ids):,}` total nodes).

This directory is the **deep-traversal companion** to BibleMap's sparse web workspace, intended for local Neo4j instances and external MCP/agent graph queries. Node IDs match BibleMap web IDs 1-to-1 (`lxx:*`, `sbl:*`, `lemma:*`, `sent:*`, `wg:*`, and MACULA `xml:id`).

## Quick start (Docker)

```bash
docker run --rm -v "$(pwd)":/import -v "$HOME/neo4j-biblemap/data":/data neo4j:5 \\
  neo4j-admin database import full biblemap --overwrite-destination=true --multiline-fields=true \\
  {' '.join(f'--nodes=/import/{f}' for f in node_files)} \\
  {' '.join(f'--relationships=/import/{f}' for f in rel_files)}
```

Then start Neo4j against `$HOME/neo4j-biblemap/data` and apply `schema.cypher`.

## Example agent Cypher queries

1. **Trace all imperatives and their semantic Agent (`FRAME_A0`) in Ephesians:**
   ```cypher
   MATCH (b:Book {{bookId: 'sbl:EPH'}})<-[:IN_BOOK]-(p:Passage)<-[:IN_PASSAGE]-(v:Token {{mood: 'imperative'}})
   OPTIONAL MATCH (agent:Token)-[:FRAME_A0]->(v)
   RETURN p.label, v.surface, v.lemma, v.tense, v.person, v.number, agent.surface
   ORDER BY p.chapter, toInteger(p.verse), v.index;
   ```
2. **Explore word family & cross-testament occurrences for `παρακαλέω`:**
   ```cypher
   MATCH (l:Lemma {{lemmaId: 'lemma:παρακαλεω'}})-[:DERIVED_FROM|COGNATE_OF*1..2]-(rel:Lemma)
   MATCH (t:Token)-[:INSTANCE_OF]->(rel)
   RETURN rel.display, rel.prefixes, count(t) AS uses ORDER BY uses DESC;
   ```

## License & excluded fields

Individual dataset licenses in `public/data/notices/ATTRIBUTION.md` apply. MARBLE fields (`ln`, `domain`) and Mandarin glosses are excluded.
""", encoding='utf-8')
    return summary


if __name__ == '__main__':
    print(json.dumps(export_all(), indent=2))
