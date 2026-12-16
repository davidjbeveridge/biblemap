# BibleMap Architecture

BibleMap separates **immutable, edition-qualified source data** from **lazy-loaded browser views** and **deep-traversal exports** so the web UI stays fast on static hosting while external agents can query the full linguistic graph.

---

## 1. Dual-View Graph Strategy

```mermaid
flowchart LR
  LOCK["data/source-lock.json + data/raw/"] --> BUILD["scripts/build_data.py + build_universe.py"]
  BUILD --> SHARDS["public/data/ (Static Web Shards, 2,403 files)"]
  SHARDS --> WORKER["Web Worker (src/worker.ts + src/query.ts)"]
  WORKER --> UI["3D WebGL Atlas & Inspector (src/main.ts)"]
  SHARDS --> NEO["scripts/export_neo4j.py"]
  NEO --> CSV["exports/neo4j/ (779,970 nodes · 2,240,229 rels)"]
  CSV --> AGENT["Local Neo4j + External MCP / Agents"]
```

1. **Web Workspace (`public/data/`):**
   - Loads `universe.json` + typed binary buffers (`positions`, `crossReferences`, `lexical`) once (`~11.5 MB`) for the 45,056-node / 800,897-edge 3D canvas.
   - Hydrates chapter text, NT sentence syntax trees, word-family records, cross-references, and lexicon entries **lazily on demand** via a bounded LRU `JsonCache` (`src/query-cache.ts`) inside a Web Worker (`src/worker.ts`).
   - Keeps total assets well within Cloudflare Workers Static Assets bounds (`2,409` files in `dist/`, largest single asset `4.55 MB`).
2. **Dense Agent / MCP Export (`exports/neo4j/`):**
   - Materializes every token (`625,667`), word group (`101,170`), sentence (`8,010`), passage (`31,910`), book (`67`), and lemma (`13,146`) plus all syntactic, semantic-frame, coreference, and derivational edges into bulk CSVs with 1-to-1 matching node IDs. See [NEO4J.md](NEO4J.md).

---

## 2. Static Data Pipeline (`scripts/`)

All build scripts use **Python 3.9+ standard library only** and verify exact SHA-256 checksums and byte counts against `data/source-lock.json` before reading any file.

| Script | Responsibility | Output |
| --- | --- | --- |
| `scripts/fetch_data.py` | Downloads & verifies all pinned upstream files | `data/raw/*` |
| `scripts/build_data.py` | Orchestrates OT/NT corpus, BSB companion, cross-refs, UBS quotations, lexicon, syntax, and word families | `public/data/chapters/`, `references/`, `literary-references/`, `lemmas/`, `senses/`, `lexicon/`, `resolve/`, `manifest.json`, `coverage.json` |
| `scripts/english_translation.py` | Aligns continuous BSB English NT chapters with explicit boundary exceptions | Embedded in `chapters/sbl-*/*.json` |
| `scripts/literary_sources.py` | Converts UBS Paratext parallel passages via SIL versification tables | `public/data/literary-references/` |
| `scripts/syntax_builder.py` | Parses MACULA `SBLGNT/lowfat/*.xml`, allowlisted `macula.tsv` columns, and Clear `adjunct_type.json` | `public/data/syntax/sbl-{BOOK}/{ch}.json` (260 files) |
| `scripts/word_family_builder.py` | Parses MorphGNT `derivation.yaml` & `lexemes.yaml` + Abbott-Smith TEI XML (`<etym>`, `<re>`) | `public/data/word-families/{bucket}.json` (128 files) |
| `scripts/build_universe.py` | Computes 3D positions & flat binary adjacency buffers | `public/data/universe.json` + `universe/*.bin` |
| `scripts/export_neo4j.py` | Emits Neo4j `neo4j-admin database import full` CSVs & schema | `exports/neo4j/*` (gitignored) |
| `scripts/check_build.py` | Enforces static asset count/size limits, CSP constraints, and buffer sizes | `test-results/build.json` |

---

## 3. Stable Edition-Qualified Identifiers

All web shards, worker queries, saved lenses, and Neo4j nodes share the same deterministic identifiers:

- **Books:** `lxx:<book_id>` (e.g., `lxx:gen`, `lxx:2esd`), `sbl:<BOOK>` (e.g., `sbl:JHN`, `sbl:PHM`)
- **Passages:** `<book_id>.<chapter>.<verse>` (e.g., `lxx:ps.21.2`, `sbl:REV.1.7`)
- **Lemmas:** `lemma:<normalized_greek>` where normalization is Unicode NFD, combining marks stripped, lowercased, and final sigma `ς` mapped to `σ` (e.g., `lemma:λογοσ`)
- **Sharding bucket:** FNV-1a 32-bit unsigned hash over UTF-8 key bytes modulo `128` (`0.json` – `127.json`)
- **NT Sentences & Word Groups:** `sent:<BOOK>.<n>`, `wg:<BOOK>.<sent_n>.<group_n>`
- **Tokens:** MACULA `xml:id` for NT (`n43001001005`), `<passageId>!<1-based-index>` for OT (`lxx:gen.1.1!2`)

---

## 4. Rights, Allowlists & Coverage Boundaries

- **Strict MACULA field allowlist:** Neither `public/data/` nor `exports/neo4j/` distributes MARBLE `ln`/`domain` columns or `mandarin` glosses. Enforced automatically by `tests/risk-field-rights.test.mjs` and `tests/risk-syntax-rights.test.mjs`.
- **Honest OT/NT syntax boundary:** MACULA provides full SBLGNT clause/phrase syntax trees, PropBank frames, and participant coreference for all 27 NT books. Open LXX provides full Robinson morphology for transcribed Swete OT books without syntax trees; `syntax` queries for `lxx:*` passages return `{ available: false }` with an explicit explanation rather than fabricating trees or mixing editions.
- **Root-fallacy separation:** Derivational data (`roots`, `prefixes`, `suffixes`, `cognates`, `etymology`) always ships with an explicit guardrail clarifying that shared roots show word-formation kinship, not identical contextual meaning.
