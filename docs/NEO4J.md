# Neo4j Dense Graph Export (for Agents & MCP)

While BibleMap's browser UI streams compact, lazy-loaded JSON shards (`public/data/`), external analytical tools and MCP agents often need multi-hop graph traversals across tokens, syntax trees, semantic frames, coreference chains, word families, and cross-references.

`scripts/export_neo4j.py` generates a complete, referentially verified **Neo4j 5 bulk import** bundle in `exports/neo4j/` (excluded from Git and `dist/`).

---

## 1. Generate & Import into Neo4j 5

From the repository root (after `npm run data`):

```sh
npm run export:neo4j
```

Then bulk-load into a fresh Neo4j 5 database (`biblemap`) via Docker:

```sh
cd exports/neo4j
docker run --rm \
  -v "$(pwd)":/import \
  -v "$HOME/neo4j-biblemap/data":/data \
  neo4j:5 \
  neo4j-admin database import full biblemap \
    --overwrite-destination=true \
    --multiline-fields=true \
    --nodes=/import/nodes_books.csv \
    --nodes=/import/nodes_passages.csv \
    --nodes=/import/nodes_sentences.csv \
    --nodes=/import/nodes_word_groups.csv \
    --nodes=/import/nodes_tokens.csv \
    --nodes=/import/nodes_lemmas.csv \
    --relationships=/import/rels_in_book.csv \
    --relationships=/import/rels_next_passage.csv \
    --relationships=/import/rels_in_passage.csv \
    --relationships=/import/rels_next_token.csv \
    --relationships=/import/rels_instance_of.csv \
    --relationships=/import/rels_in_sentence.csv \
    --relationships=/import/rels_syntax_parent.csv \
    --relationships=/import/rels_syntax_dep.csv \
    --relationships=/import/rels_semantic_frame.csv \
    --relationships=/import/rels_coreference.csv \
    --relationships=/import/rels_word_family.csv \
    --relationships=/import/rels_cross_ref.csv \
    --relationships=/import/rels_literary.csv
```

Start Neo4j pointing at `$HOME/neo4j-biblemap/data` and apply `exports/neo4j/schema.cypher` for uniqueness constraints and lookup indexes.

---

## 2. Graph Schema Summary

### Node Labels (779,970 total)

| File | `:LABEL` | Count | Primary ID & Key Properties |
| --- | --- | ---: | --- |
| `nodes_books.csv` | `Book` | 67 | `bookId` (`lxx:*` / `sbl:*`), `name`, `testament`, `source`, `extra` |
| `nodes_passages.csv` | `Passage` | 31,910 | `passageId`, `book`, `chapter`, `verse`, `label`, `greek`, `english`, `englishRef`, `sweteRef` |
| `nodes_sentences.csv` | `Sentence` | 8,010 | `sentenceId` (`sent:*`), `book`, `startPassageId`, `endPassageId`, `greek` (NT) |
| `nodes_word_groups.csv` | `WordGroup` | 101,170 | `groupId` (`wg:*`), `sentenceId`, `class`, `role`, `rule`, `clauseType`, `adjunctType`, `articular`, `junction` (NT) |
| `nodes_tokens.csv` | `Token` | 625,667 | `tokenId` (`xml:id` / `{pid}!{n}`), `surface`, `lemma`, `normalizedLemma`, `strong`, `morph`, `pos`, `person`, `number`, `gender`, `case`, `tense`, `aspect`, `voice`, `mood`, `degree`, `role`, `gloss`, `altGloss` |
| `nodes_lemmas.csv` | `Lemma` | 13,146 | `lemmaId` (`lemma:*`), `display`, `count`, `roots`, `prefixes`, `suffixes`, `citationForm`, `morphcat`, `etymology` |

### Relationship Types (2,240,229 total)

| File | Pattern | `:TYPE` Values | Count |
| --- | --- | --- | ---: |
| `rels_in_book.csv` | `(Passage)->(Book)` | `IN_BOOK` | 31,910 |
| `rels_next_passage.csv` | `(Passage)->(Passage)` | `NEXT_PASSAGE` | 31,843 |
| `rels_in_passage.csv` | `(Token)->(Passage)` | `IN_PASSAGE` (`index`) | 625,667 |
| `rels_next_token.csv` | `(Token)->(Token)` | `NEXT_TOKEN` | 625,600 |
| `rels_instance_of.csv` | `(Token)->(Lemma)` | `INSTANCE_OF` | 624,514 |
| `rels_in_sentence.csv` | `(Passage\|WordGroup)->(Sentence)` | `IN_SENTENCE` | 110,774 |
| `rels_syntax_parent.csv` | `(Token\|WordGroup)->(WordGroup\|Sentence)` | `CHILD_OF` (`position`) | 238,910 |
| `rels_syntax_dep.csv` | `(Token)->(Token)` | `SUBJECT_OF`, `OBJECT_OF`, `OBJECT2_OF`, `INDIRECT_OBJECT_OF`, `PREDICATE_OF`, `COPULA_OF`, `ADJUNCT_OF`, `AUXILIARY_OF`, `MODIFIES`, `PREP_OBJECT_OF`, `COORDINATED_WITH`, `APPOSITION_TO` (`subkind`, `groupId`) | 105,391 |
| `rels_semantic_frame.csv` | `(Token)->(Token)` | `FRAME_A0`, `FRAME_A1`, `FRAME_A2`, `FRAME_ARG` (`slot`) | 41,750 |
| `rels_coreference.csv` | `(Token)->(Token)` | `REFERS_TO`, `IMPLICIT_SUBJECT` | 38,574 |
| `rels_word_family.csv` | `(Lemma)->(Lemma)` | `DERIVED_FROM`, `COGNATE_OF`, `LEXICON_SYNONYM` (`source`) | 26,052 |
| `rels_cross_ref.csv` | `(Passage)->(Passage)` | `CROSS_REFERENCES` (`votes`, `sourceRef`, `targetRef`) | 338,856 |
| `rels_literary.csv` | `(Passage)->(Passage)` | `QUOTES`, `ALLUDES_TO`, `ECHOES` (`attribution`, `citation`, `url`) | 182 |

---

## 3. Worked Agent Cypher Queries

**Find all imperative verbs in Ephesians with their semantic Agent (`FRAME_A0`) and Patient (`FRAME_A1`):**

```cypher
MATCH (b:Book {bookId: 'sbl:EPH'})<-[:IN_BOOK]-(p:Passage)<-[:IN_PASSAGE]-(v:Token {mood: 'imperative'})
OPTIONAL MATCH (agent:Token)-[:FRAME_A0]->(v)
OPTIONAL MATCH (patient:Token)-[:FRAME_A1]->(v)
RETURN p.passageId, p.label, v.surface, v.lemma, v.tense, v.aspect, v.person, v.number,
       collect(DISTINCT agent.surface) AS agents,
       collect(DISTINCT patient.surface) AS patients
ORDER BY p.chapter, toInteger(p.verse), v.index;
```

**Trace pronoun antecedents across verses (e.g., Ephesians 1):**

```cypher
MATCH (b:Book {bookId: 'sbl:EPH'})<-[:IN_BOOK]-(p:Passage {chapter: 1})<-[:IN_PASSAGE]-(pron:Token)-[:REFERS_TO]->(ant:Token)-[:IN_PASSAGE]->(ap:Passage)
RETURN p.label AS fromVerse, pron.surface AS pronoun, ant.surface AS antecedent, ap.label AS antecedentVerse
ORDER BY toInteger(p.verse), pron.index;
```

**Bridge OT Septuagint and NT passages sharing a word family (e.g., `καλέω` / `παρακαλέω`):**

```cypher
MATCH (root:Lemma {lemmaId: 'lemma:καλεω'})<-[:DERIVED_FROM*0..2]-(fam:Lemma)
MATCH (t:Token)-[:INSTANCE_OF]->(fam)
MATCH (t)-[:IN_PASSAGE]->(p:Passage)-[:IN_BOOK]->(b:Book)
RETURN b.testament, fam.display, fam.prefixes, count(t) AS occurrences
ORDER BY b.testament, occurrences DESC;
```
