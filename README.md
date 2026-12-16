# BibleMap

**Live app (GitHub Pages):** https://davidjbeveridge.github.io/biblemap/  
*(Alternate static host on Cloudflare Workers: https://biblemap-demo.davidjbeveridge.workers.dev/)*

An interactive 3D workspace and graph dataset for exploring Greek Scripture (`Open LXX · Swete` Old Testament and `MACULA · SBLGNT` New Testament), inspecting Koine Greek grammar and sentence syntax trees, tracing derivational word families, reading continuous English alongside Greek, and recording reproducible interpretive lenses.

BibleMap runs entirely from static JSON/binary assets in the browser—no application server, account system, or inference API—and includes a 1-to-1 **Neo4j bulk CSV exporter** (`exports/neo4j/`) for deep graph traversal by external tools and MCP agents.

---

## Corpus & Graph Overview

| Metric | Verified Count | Source / Notes |
| --- | ---: | --- |
| **Passages** | 31,910 | 40 Open LXX (Swete) OT books (incl. Wisdom & Psalms of Solomon) + 27 SBLGNT NT books |
| **Greek tokens** | 625,667 | Full lemma & Robinson morphology across core OT (476,092) + NT (137,741) |
| **Normalized lemmas** | 13,146 | Accent-insensitive Greek lemma postings index |
| **Whole-corpus 3D graph** | 45,056 nodes · 800,897 edges | Passages + lemmas linked by cross-references, lexical occurrences, and UBS quotations |
| **OpenBible cross-references** | 338,856 | Directed passage links retaining range & vote metadata (unclassified) |
| **UBS quotation parallels** | 182 | One-to-one attributed cross-testament quotation assertions (`CC BY-SA 4.0`) |
| **NT sentence syntax trees** | 8,010 sentences · 185,715 edges | MACULA SBLGNT Lowfat trees (`1,196` cross-verse sentences, `101,170` word groups) |
| **Word-family records** | 6,591 entries | Roots, prefixes, suffixes, cognates & Abbott-Smith etymologies (`5,703` corpus lemmas) |
| **Continuous English NT** | 7,941 verses | Berean Standard Bible (Public domain), aligned cleanly alongside SBLGNT |

---

## Key Capabilities

- **Dual-View Graph Architecture**
  - **Entire Graph (3D WebGL 2):** Renders all 45,056 passage/lemma nodes and 800,897 relationships with instant filtering, search (`/`), camera focus, and an accessible paginated List view fallback when WebGL is unavailable.
  - **Connections (Focused Neighborhood):** Bounded, expandable neighborhood around any passage or lemma without losing exploration history.
  - **Dense Neo4j Export (Agents / MCP):** Exports the complete 779,970-node / 2,240,229-relationship graph (Books, Passages, Sentences, WordGroups, Tokens, Lemmas, syntax dependencies, PropBank frames, coreference, and word families) with matching IDs for deep Cypher traversal. See [docs/NEO4J.md](docs/NEO4J.md).
- **Koine Greek Grammar & Sentence Analysis**
  - **Plain-Language Grammar Cards:** Decodes Robinson morphology tags across both OT and NT into readable summaries (tense/aspect, voice, mood, case, number, gender) plus non-jargon exegetical insights (e.g., plural vs. singular imperatives, Greek aspect vs. time, prepositional case nuances).
  - **NT Sentence & Clause Trees:** Unwraps cross-verse Greek sentences (e.g., Philemon 1:1–2; Ephesians 1:3–6), renders nested clause/phrase roles with Clear adjunct types, highlights syntactic/frame neighborhoods on click, and traces `referent` / `implicit_subject` antecedents across verses and chapters.
  - **Word Family & Prefix Explorer:** Surfaces roots, preverbs/prefixes, suffix patterns, compound splits, citation forms, derived words, shared-root cognates, and Abbott-Smith etymologies—paired with an explicit guardrail separating morphological kinship from contextual meaning.
- **Edition-Qualified Reading & Provenance**
  - Preserves Swete vs. English versification mappings (`SIL machine.py` + Open LXX maps) and BSB vs. SBLGNT division differences without silent rewriting.
  - Keeps source text, contextual glosses (`Berean` / `Cherith` / `Open LXX draft`), STEPBible `TBESG` definitions, UBS quotations, and unclassified OpenBible references strictly separate.
- **Reproducible Study Lenses**
  - Stores questions, assumptions, seeds, expanded nodes, and filters in IndexedDB with JSON import/export and side-by-side lens comparison (`Lens v1`; see [docs/issues/goal-2-exegetical-lens-ontology.md](docs/issues/goal-2-exegetical-lens-ontology.md) for the planned `Lens v2` strict exegetical ontology).

---

## Quick Start

Requires **Node.js 22+** and **Python 3.9+** (standard library only—no Python packages to install).

```sh
npm ci
python3 scripts/fetch_data.py   # Downloads & verifies pinned snapshots into data/raw/
npm run data                    # Builds static JSON/binary shards in public/data/
npm run dev                     # Starts Vite dev server on http://127.0.0.1:5173
```

### Build, Check & Test

```sh
npm test                        # 23 Python unittest checks + 35 Node tests
npm run build                   # Type-checks (tsc --noEmit) and builds dist/
python3 scripts/check_build.py  # Validates static asset budgets & binary buffers
npm run preview                 # Serves dist/ on http://127.0.0.1:4173
BIBLEMAP_URL=http://127.0.0.1:4173 npm run test:ui   # Playwright Chrome verification
```

### Neo4j Dense Graph Export (Optional)

```sh
npm run export:neo4j            # Writes bulk import CSVs + import.sh + schema.cypher to exports/neo4j/
```

See [docs/NEO4J.md](docs/NEO4J.md) for Docker import instructions and sample Cypher queries, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the build pipeline and shard specification.

### Static Hosting (GitHub Pages & Cloudflare Workers)

```sh
npm run build:pages             # Builds static bundle with base=/biblemap/ for GitHub Pages (add .nojekyll on gh-pages)
npm run deploy                  # Builds root / bundle, runs check_build.py, deploys via wrangler.jsonc
```

---

## Documentation & Licenses

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Static data pipeline, shard layout, IDs, and rights guardrails
- [docs/NEO4J.md](docs/NEO4J.md) — Dense Neo4j bulk export schema, Docker load, and Cypher examples
- [docs/issues/goal-2-exegetical-lens-ontology.md](docs/issues/goal-2-exegetical-lens-ontology.md) — Goal 2 specification (`Lens v2` strict exegetical ontology)
- [PLAN.md](PLAN.md) — Initial research decisions, risk ledger, and engineering invariants
- [ATTRIBUTION.md](ATTRIBUTION.md) & [data/source-lock.json](data/source-lock.json) — Upstream revisions, SHA-256 locks, and component licenses

Original application code is licensed under the [MIT License](LICENSE). Adapted literary-reference data and the combined database selection/arrangement are offered under **CC BY-SA 4.0**. Third-party datasets (Open LXX CC0, SBLGNT CC BY 4.0, MACULA CC BY 4.0, STEPBible CC BY 4.0, OpenBible CC BY 4.0, BSB Public Domain, UBS Parallels CC BY-SA 4.0, SIL MIT, MorphGNT CC BY-SA 3.0, Abbott-Smith Public Domain) retain their own terms. MARBLE `ln`/`domain` and `mandarin` columns are intentionally excluded.
