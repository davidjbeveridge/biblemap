# BibleMap — research and implementation plan

Status: implementation active; Septuagint source resolved and four Astra assignments underway. Updated 2026-12-10.

Build an interactive visual graph of scripture that people can explore, filter, and interpret through explicit, reproducible lenses. The graph is the primary workspace; passages and their context are accessible on demand. Assume Bible-literate readers, without assuming original-language training or well-developed interpretive questions. Help people form those questions through exploration, while giving experienced interpreters precise controls and inspectable evidence. The working name is BibleMap.

This plan interprets the supplied brief as product context. The reference image supplies aesthetic direction, not a belief requirement. The user subsequently explicitly authorized implementation, Astra delegation, a risk engineer and a completion goal. That implementation is now active; public deployment is outside the current goal.

## 1. Product decisions

- Start in the graph, from a passage, word, available theme/symbol, saved lens, or corpus overview. A passage can define the starting neighborhood without making continuous reading the main activity.
- Make exploration the core loop: notice a connection → inspect its basis → expand or compare → change a filter or assumption → see what changes → refine the question. Passage context remains one action away throughout.
- Keep edition text, linguistic annotations, computational matches, and interpretive claims distinct. Lemmatization itself is an editorial analysis, not an infallible fact.
- Make contextual word meaning a core graph layer: lexical range, occurrence-level glosses, attributed senses and usage examples. Reuse existing analyses before synthesizing missing data.
- Use a graph as both the conceptual model and primary interface, indexed tables as the build format, and small static files as the initial delivery format. A hosted graph database is not required for this first query set.
- Make every interpretation an inspectable layer. Switching a lens changes the selected evidence and assumptions; it never rewrites the corpus.
- Provide local lens creation and JSON import/export without accounts. Explain local persistence and offer export before users accumulate substantial work.
- Preserve edition identity from day one, even when only one edition per corpus is shipped.
- Aim for a full Greek OT/NT exploration corpus eventually. A Greek OT translation plus Greek NT is not an exhaustive Hebrew/Aramaic/Greek original-language corpus. The Septuagint is a Greek translation tradition; name the exact edition used. [Septuagint project](https://septuagint.bible/)

## 2. Sources and distribution

Observed sources below were checked on 2026-12-10. These are selection findings, not an audit of downloaded, pinned datasets. Before importing, record upstream revision, file checksums, edition, coverage, attribution, and the terms for each layer.

| Layer | Evidence | Decision |
| --- | --- | --- |
| Greek NT text | The current publisher repository identifies SBLGNT as CC BY 4.0. [Publisher](https://github.com/Faithlife/SBLGNT), [license](https://github.com/Faithlife/SBLGNT/blob/master/LICENSE) | Preferred edition, ingested through Macula’s SBLGNT representation to reduce joins; retain publisher attribution and verify against its declared revision. |
| NT tokens, linguistic analysis and contextual glosses | Macula combines SBLGNT tokens, lemmas, morphology, syntax, referents, Berean interlinear glosses and Cherith glosses. Component licenses are documented separately. [Repository](https://github.com/Clear-Bible/macula-greek), [component terms](https://github.com/Clear-Bible/macula-greek/blob/main/LICENSE.md) | Primary NT import. Use an explicit field allowlist for supported CC BY/public-domain layers. Exclude MARBLE-derived `ln` and `domain` initially: the notice says “used with permission,” without independently establishing our redistribution terms. |
| Alternative NT analysis | MorphGNT supplies token-level analysis under CC BY-SA 3.0. [MorphGNT](https://github.com/morphgnt/sblgnt) | Optional comparison/fallback; no second morphology import in the initial build unless a demonstrated gap requires it. |
| Lexical range | STEP’s TBESG supplies brief definitions; TFLSJ supplies fuller entries and usage references. Inspected TBESG header specifies CC BY 4.0. [Lexicons](https://github.com/STEPBible/STEPBible-Data/tree/master/Lexicons) | Reuse TBESG immediately and lazy-load TFLSJ detail. Join using verified lexical identifiers; surface ambiguous/unmapped entries. |
| Additional contextual translations | STEP TAGNT describes context-sensitive translations and marks edition membership/variants. Its inspected file header identifies English as adapted from Berean. [Data](https://github.com/STEPBible/STEPBible-Data/tree/master/Translators%20Amalgamated%20OT%2BNT) | Secondary enrichment if Macula has gaps. Do not ingest an amalgamated text as a single edition or treat Berean-derived agreement as independent corroboration. |
| Translation-based sense clusters | Macula’s separate Clear word-sense data groups occurrences by similar translations and notes sparse Greek coverage. [Method](https://github.com/Clear-Bible/macula-greek/blob/main/sources/Clear/wordsense/README.md) | Reuse as optional, attributed usage clusters after validating token mapping. These are not an exhaustive or independently established sense inventory. |
| Initial cross-reference graph | OpenBible distributes about 340,000 references, mainly derived from the Treasury of Scripture Knowledge, under its linked attribution license. [Source and download](https://www.openbible.info/labs/cross-references/) | Import reference data as generic `cross_reference` edges. Do not infer quotation/allusion types from them; votes are not confidence probabilities. Do not copy the site's ESV quotations. |
| Reference numbering | STEP publishes TVTMS versification tables. [Mappings](https://github.com/STEPBible/STEPBible-Data/tree/master/Versification) | Reuse applicable mappings rather than authoring a complete correspondence dataset; validate edition-specific applicability. |
| CATSS/CCAT tagged LXX | The source declaration restricts commercial use and imposes access/recipient conditions. CrossWire describes its LXX module as free non-commercial distribution. [Declaration](https://ccat.sas.upenn.edu/gopher/text/religion/biblical/lxxmorph/0-user-declaration.txt), [CrossWire](https://www.crosswire.org/sword/copyright/ModInfoCopyright.jsp?modName=LXX) | Do not bundle as an unrestricted open dataset. Download availability does not resolve this. |
| Eliran Wong’s Rahlfs dataset | Repository specifies CC BY-NC-SA 4.0 and identifies CCAT-derived material and additional conditions. [Repository](https://github.com/eliranwong/LXX-Rahlfs-1935) | Not the default unrestricted distribution source. |
| Open LXX / Swete | The published SQLite snapshot explicitly specifies CC0, independently transcribed Swete source material, complete core-book chapter coverage, and 476,092 core OT tokens with populated lemma/morphology fields. [Data](https://openlxx.org/data/) | Selected for the initial Greek OT. Use the full database rather than translation-limited exports. Preserve source/edition, missing extra books, native reference mappings and draft-analysis status. Field coverage does not certify scholarly accuracy. |
| English companion | WEB is public domain, with naming conditions for altered text. Its textual basis differs from SBLGNT and an LXX edition. [Publisher](https://worldenglish.bible/), [terms](https://ebible.org/bible/details.php?id=eng-web) | Use as a separately labeled reading aid, never an assumed word-aligned translation of the selected Greek. |

Propose MIT for original application code. Keep dataset licensing in per-source manifests and attribution files. Do not pick a blanket dataset license until component compatibility is checked. A user's ability to import another source must not imply that BibleMap redistributes it.

The LXX source decision is resolved: use the CC0 Open LXX snapshot with its documented coverage and draft annotations. Retain notices and provenance in the repository and app; no registration or licensing flow is needed. CATSS is not included. The first implementation includes both Greek testaments, with incomplete additional books explicitly listed.

### Contextual meaning: evidence and behavior

Keep four separate concepts: a lexicon describes possible meanings; an occurrence gloss renders a word in its local context; a sense assignment classifies that occurrence; a translation alignment links source words/phrases to a translation. None alone exhausts meaning. Preserve alternative analyses and phrase-level idioms rather than forcing every interpretation onto one token.

The word inspector should show “In this passage,” “Other uses,” and “Lexical range.” Display the source for each gloss/definition and examples with surrounding text. Allow the graph to distinguish **same lemma**, **same attributed sense**, **same translation wording**, and **similar context**. Identical English glosses must not automatically merge senses, and different glosses need not imply different senses. If no occurrence-level analysis exists, say so and show lexical possibilities as a fallback, not a contextual verdict.

Observed live inspection on 2026-12-10: Macula reported main revision `8423afe47b9e8f24b7772e808af45c7159a6fe7e`. Streaming its SBLGNT TSV yielded 137,741 token records, all with lemma and morphology fields; 136,911 had nonempty `gloss` and 133,104 had nonempty `english`. These are field-presence counts from this inspection, not a quality evaluation or a pinned build. The SBLGNT README explicitly records gaps after mapping from Nestle1904. [Coverage notes](https://github.com/Clear-Bible/macula-greek/blob/main/SBLGNT/README.md)

The separate Clear sense file maps word IDs to sense numbers. Its documented translation-clustering method substantially overlaps the proposed synthesis idea. Scope sense IDs to their source and lexical entry; do not treat the same sense number across different words as a shared meaning. Verify which edition the IDs address before attaching them to SBLGNT. Do not import MARBLE fields by mistaking them for this separate Clear dataset.

If imported resources leave useful gaps, derive candidate usage groups from occurrence contexts, morphology, collocations and available syntax. Show supporting and contrary examples. Keep generated annotations separate, versioned and marked as proposals; avoid using a lens's preferred conclusion to generate the evidence it later cites. Validate on held-out examples and check source dependence before promoting an inference. An AI translation service or new word-sense model is not required for the first build.

This provides more than one translation's single gloss through lexical definitions, multiple attributed renderings where available, and direct comparison of Greek usage. It does not promise a completely translation-independent or exhaustive contextual semantic analysis.

## 3. Existing tools and the opportunity

This was a documentation research pass, not hands-on testing or user interviews.

| Question | Observed evidence | Product implication | Still unknown |
| --- | --- | --- | --- |
| Can a reader without Greek training inspect original-language evidence? | STEP documents word popups, lexical information, and a sidebar. [Guide](https://www.stepbible.org/html/json/J_AppsJson/J_UserGuide/pages/dictionaries.html) | Introduce terminology when a node or connection is inspected; keep its passage context readily accessible. | Which labels our intended readers understand. |
| Are all scriptural connections equivalent? | Logos documents separate citation, quotation, allusion, and echo searches. [Guide](https://support.logos.com/hc/en-us/articles/360030747891-How-do-I-use-Search-Templates-to-Build-a-Search) | Typed relationships are a baseline, not a differentiator. Expose attribution and disagreement. | How much annotation can be sourced under distributable terms. |
| Is a word-to-verse map enough? | Accordance demonstrates searches with lemma agreement, grammatical constraints, and clause boundaries. [Worked example](https://www.accordancebible.com/is-there-an-echo/) | Preserve order, morphology and spans now; add advanced query controls later. | Which advanced operators deserve first-release UI. |
| What should distinguish BibleMap? | The brief and subsequent clarification make visual graph exploration and adjustable lenses the central experience. | Build a workspace for discovering connections, forming questions and testing interpretations against shared evidence. | This is owner direction, not validated user demand. |

Recruit a Bible-literate reader without formal interpretive training and an experienced interpreter for the same task after a demonstrator exists: explore a neighborhood, formulate a question, change a filter or lens, explain a connection using passage context, and export the investigation. Observe whether each can distinguish evidence from interpretation and explain why the displayed graph changed.

## 4. Data model and query semantics

| Record | Required information |
| --- | --- |
| Work | Stable identity, language, titles; canonical status belongs to named canon profiles. |
| Edition | Work, editor, edition date, textual basis, source revision, rights and coverage manifest. |
| Passage | Edition-specific reference including suffixes; order; optional mappings to another numbering system. |
| Token | Edition and passage IDs, position, exact surface form, punctuation/spacing needed for reconstruction. |
| Token analysis | Token ID, source-qualified lemma ID, raw morphology, normalized fields, analysis source/version, alternatives. |
| Lexical entry | Source-qualified lexical ID, lemma, definitions/sense descriptions, usage citations and source/version. |
| Occurrence meaning | Token or phrase span, attributed gloss/rendering, optional sense ID, source/version, mapping status and alternatives. |
| Span | Ordered token ranges, including cross-verse and discontinuous selections. |
| Assertion | Source span(s), target span(s), relationship type, direction, rationale, evidence, provenance, status, competing assertions. |
| Context claim | Authorship, dates, audience, geography or genre, with source and uncertainty. |
| Lens | Corpus versions, scope, structured query, included assertion sets, assumptions, questions, answers, exclusions and display preferences. |
| Exploration state | Starting points, expanded neighborhoods, selection, pinned nodes, grouping, camera position, active filters and back/forward history; stored separately from interpretive claims. |

References cannot be just `book:chapter:verse`: numbering and alternate textual forms can differ. Support many-to-many passage mappings with uncertain/unmapped states. Preserve distinct Greek forms of books such as Daniel when the selected source contains them; do not merge by reference alone.

Store raw Unicode; generate a separate documented search key. NFC normalization, accent-insensitive matching and sigma handling are search policies, not modifications to displayed text. Do not merge homographs or cross-source lemma IDs solely because their spelling matches. Strong’s numbers can be external identifiers, not primary identities or word senses.

Create two complementary indexes: passage → ordered tokens, and lemma → ordered token occurrences. Report both token count and distinct passage count. Compute shared-lemma passage candidates through postings intersections; avoid materializing every passage pair. Preserve frequent words in the concordance even if a similarity ranking downweights them.

Phrase matching operates on ordered tokens with explicit boundary and distance rules. Matching a lemma or phrase establishes similarity, not literary dependence. Candidate scores describe algorithmic similarity, never a probability that an interpretation is true.

Represent quotation, explicit reference, allusion, symbolic reuse, thematic similarity, typology, and structural parallel as attributed assertions. A single passage may combine multiple sources, so assertions need multiple endpoints and evidence items. Keep contradictory classifications. “No annotation found” must not render as “no connection exists.”

For material such as 1 Enoch, canon membership must be relative to a selected tradition/profile. Do not assign one universal `extrabiblical=true` flag. Retain references to unavailable works without inventing their text.

## 5. Lenses

Filters select what is visible: books, node/relationship types, annotation sources, and computed versus attributed connections. Lenses express a method or interpretation: the question, assumptions, evidence rules, and answers being explored. Keep these controls distinguishable and composable. A filter change should not silently become a theological assumption.

Keep the active scope, filters and lens visible around the canvas. Applying a lens should explain which connections appeared, disappeared or changed status and why. Preserve selected/pinned nodes and spatial orientation where possible; mark out-of-scope pinned nodes explicitly. Offer undo and a comparison against the prior state. Distinguish filtered-out connections from unloaded data and absent annotations.

Separate methodological controls from named interpretive positions.

| Method | User question | Required distinction |
| --- | --- | --- |
| Lexical, semantic and grammatical | Where does this word occur, how is it used here, and where is a comparable sense proposed? | Same lemma, same gloss, attributed sense and similar context are distinct relationships. |
| Literary and intertextual | Which earlier passages, images or structures might be reused? | Computed match versus attributed allusion. |
| Historical and audience | What might the initial audience have understood? | Supported context versus assumed dating, knowledge or access. |
| Canonical and thematic | How does a theme develop within this selected canon? | Profile membership versus universal canonical status. |
| Textual | Does a connection depend on an edition or variant? | Text witness versus editorial reconstruction; later phase. |
| Reception | How have communities read this passage? | An interpreter’s position versus the base text. |

These are proposed product categories, not a claim of exhaustive scholarly consensus. Literary genre and historical context can affect every method.

For Revelation, store separate axes for millennium views, chronology/fulfillment approaches, and other assumptions. Historic and dispensational premillennialism, amillennialism, and postmillennialism are not interchangeable with futurist, historicist, idealist, or preterist approaches. Combinations and mixed readings need to be expressible. Postmillennialism does not inherently say Christ has already returned or that the final state is complete. Treat the brief’s condemnation as an interpretive position, not a taxonomy rule. [Ligonier’s account](https://learn.ligonier.org/podcasts/simply-put/postmillennialism)

A lens is a versioned declarative document, not executable JavaScript. For example: selected editions; Revelation 1 as the starting scope; lemma-overlap query with explicit thresholds; a named set of attributed allusions; an assumed date range; and the open question “Does this reuse imply the same referent?” Save answers separately from query results. Export the assumptions and excluded evidence alongside the included evidence.

Reject unknown query operators and constrain traversal depth, result count, and execution time. Preserve reproducibility by recording corpus and algorithm versions. Comparing lenses should expose changed assumptions and evidence selection, not merely recolor a graph.

## 6. Architecture

First stack: Python standard-library adapters and validators; TypeScript/Vite client; Cytoscape.js for graph rendering, gestures, selection, filtering and existing layouts; a Web Worker for data queries. Pin dependency versions at implementation. Use upstream TSV/XML as inputs and ordinary static JSON as the first delivery format. SQLite can remain an optional inspection/export artifact rather than an obligatory intermediate database.

### Reuse audit: what to build and what to replace

| Planned responsibility | Reuse decision | Remaining BibleMap work |
| --- | --- | --- |
| Greek tokenization, lemmatization, morphology | Import Macula's already segmented data. | Parse, validate and preserve exact text/source IDs; no new linguistic analyzer. |
| Contextual glosses and usage clustering | Import Macula; use STEP enrichment only where it adds coverage. | Source-aware joins, gap reporting and interactive comparison. |
| Dictionary and usage entries | Import STEP TBESG/TFLSJ. | Compact display, lookup and provenance; no new lexicon. |
| Syntax, participant references and semantic roles | Reuse Macula when these views are added. | Map existing annotations; no parser/coreference model. |
| Broad initial passage relationships | Import OpenBible references. | Index/filter them and distinguish generic references from typed assertions. |
| Passage input parsing | Use the MIT [Bible Passage Reference Parser](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser), loading only needed language support. | Resolve parsed references against the actual edition and handle absent passages. |
| Versification correspondences | Use STEP TVTMS. | Apply the correct profile and test many-to-many cases. |
| Canvas, touch gestures, selection, layouts and graph traversal | Use MIT [Cytoscape.js](https://js.cytoscape.org/). | Bible-specific styling, evidence panels, query-to-graph projection and accessibility. |
| Advanced graph rendering | Sigma.js is an MIT alternative, inspected as a candidate. | Do not install two renderers. Reconsider only if measured workloads defeat the chosen renderer. |
| Lens query language | Start with a small versioned JSON shape for supported filters, questions and assumptions. | Explicit operations and comparison; no general-purpose query language/compiler. |
| Compression, caching and sharding | Start with book JSON, a compact lemma directory and existing HTTP caching. Partition oversized indexes only when measured. | Bounded cache and needed indexes; no bespoke binary storage engine. |
| Multi-edition plugin ecosystem | Keep edition IDs and small import functions. | No provider registry, plugin SDK or universal adapter framework before a second real source requires it. |

No inspected resource replaces the complete graph-and-lens workspace. Build that interaction and its provenance-aware data integration. Reuse the source content and infrastructure above. The initial concordance indexes are generated views of imported tokens, not a newly authored concordance dataset.

```mermaid
flowchart LR
  A[Pinned source files] --> B[Import and validate]
  B --> C[Edition-aware tables]
  C --> D[Versioned static shards and indexes]
  D --> E[Browser query worker]
  E --> F[Interactive graph workspace]
  F <--> I[Passage and evidence inspector]
  G[Local lens documents] --> E
  G <--> H[JSON import and export]
```

Serve a compact manifest and only the book/index files needed for the current exploration. Fetch full passage text when inspected. Start the overview with simple book-level aggregates, not a new clustering algorithm. Partition large postings lists when measurements justify it and paginate results. Bound caches by bytes, cancel superseded work, and prevent stale worker results from replacing the current view. Start with existing layouts on bounded neighborhoods and reuse positions across filter changes. If layout becomes expensive, use supported headless layout computation in a worker rather than writing a layout algorithm; do not assume every extension is worker-compatible.

Use progressive expansion and semantic zoom: a corpus overview shows labeled aggregates; drilling in reveals passages, words and individual relationships. Label each aggregation rule and distinguish aggregate connection counts from individual assertions. Initial detail-view budgets of 80 nodes and 150 edges are provisional rendering budgets, not a cap on the explorable corpus. Show the number and reason for hidden items and let users expand, regroup or narrow the scope. Large neighborhoods must remain reachable through the graph, with a synchronized accessible list as another way to operate it.

Cloudflare Pages currently limits an individual asset to 25 MiB and free sites to 20,000 files. Target files below 8 MiB with a much smaller initial route; count assets during the build. These are engineering budgets, not measured corpus sizes. [Cloudflare limits](https://developers.cloudflare.com/pages/platform/limits/)

Keep SQLite WASM as a later option for ad hoc analytical queries or downloadable data packs. It is viable technology, but OPFS availability, persistence, concurrency and browser-specific behavior add work we do not need for the initial fixed query set. [SQLite documentation](https://sqlite.org/wasm/doc/trunk/persistence.md)

Use IndexedDB for local lenses with an in-memory fallback and visible save failure. Export is essential because browser storage is not a backup. No authentication, synchronized cloud notebooks, graph server, or inference API is required. A downloadable data export can include SQLite even when the website uses shards.

Static delivery removes per-user server query execution; it does not establish unlimited capacity, zero cost, or leak-free clients. Measure the actual artifact and browser behavior before making performance claims.

## 7. Interface direction

Observed reference: the attached Blesswrong screenshot has warm parchment, dark serif text, red headings, gold/blue ornament, and an open-book composition. The live URL could not be retrieved through the research tool; its interactions and mobile layout were not inspected. Authorship and asset reuse rights were not established. [Reference only](https://blesswrong.com/#liber)

Translate that into a manuscript-inspired exploration canvas: subtle warm paper, excellent Greek typography, red selection accents, restrained gold details. Create original ornaments if needed. Keep node labels and evidence panels clear and provide a plain, high-contrast display mode. No belief gate, copied artwork, mandatory page-turn animation, or decorative obstruction of research controls.

Desktop: a large central graph canvas, compact start/search control, persistent filter/lens controls, and an on-demand passage/evidence inspector. Mobile: retain the graph as the main surface; use collapsible controls and a bottom sheet for context. Opening a passage must preserve the current graph and exploration state. Every graph relationship also has an accessible list entry; support keyboard navigation and expansion, visible focus, reduced motion, text resizing and screen-reader labels. Pan, zoom and selection need usable touch controls.

Give users multiple entrances: locate a passage, search a word or available theme, open a saved investigation, or browse a labeled corpus overview. Node types and edge types must be distinguishable beyond color. Expanding a node should reveal a chosen relationship category; selecting an edge opens “Why connected?” with exact spans, provenance and competing explanations. Graph distance, position and visual prominence must not imply historical chronology or interpretive certainty unless that specific encoding is explicitly selected and explained.

Selecting a Greek word opens its contextual rendering and surrounding phrase, then offers graph expansions for its other occurrences, available sense/usage groups and lexical entries. Let users compare these expansions without losing the starting passage. Label translation-derived groups as such; a cluster's visual prominence is not evidence of the correct interpretation.

Offer optional prompts tied to the selected evidence: “Is this the same word or the same idea?”, “Does the surrounding passage support this connection?”, “What changes if we restrict the corpus?”, and “Which assumption makes these readings differ?” These prompts help users develop questions without prescribing answers or forcing a tutorial. Experienced users can work directly with the controls.

Example journey: start a neighborhood from Revelation 1 → expand a lexical connection → inspect both passages in place → ask whether repeated language signals shared imagery → include available attributed allusions → compare the resulting graph → record the question and assumption in a lens → export the investigation. This is a proposed workflow, not a claim that any particular connection has already been verified. If an English companion is present, label edition differences and do not fake word alignment.

## 8. Design challenges and resolutions

This is a written tradeoff analysis by the active root, not a simulated discussion or an independent agent review.

| Challenge | Proposed resolution | Remaining risk |
| --- | --- | --- |
| A Greek-only corpus distorts the original-language ambition. | Label the Greek phase precisely; reserve Hebrew/Aramaic adapters and cross-language alignment for later. | Some connections remain inaccessible in phase one. |
| Shared words generate compelling but false links. | Separate lexical candidates from attributed assertions; show context and negative/counterevidence. | Human annotation quality remains consequential. |
| Translation-based clusters inherit a translator's decisions. | Identify the translation lineage and expose Greek context plus alternatives; reuse clusters as hypotheses. | Two datasets may reproduce the same underlying translation rather than supply independent evidence. |
| “Every connection” cannot be exhaustively computed. | Guarantee coverage only for defined token indexes; report annotation coverage separately. | Literary relationships remain contestable and incomplete. |
| A whole-corpus graph becomes unreadable. | Keep the graph primary with labeled aggregates, progressive expansion, semantic zoom and stable layouts. | Aggregation can conceal relationships; reveal its rules and hidden counts. |
| Users can browse without developing interpretive questions. | Offer contextual question prompts and easy comparisons of filters and assumptions. | Prompts must encourage inquiry without implying an answer. |
| Browser-only queries can exhaust memory. | Shard, paginate, cancel, cap caches and test repeated navigation. | Complex arbitrary queries may require a later engine. |
| Editable lenses can hide inconvenient evidence. | Export exclusions and assumptions; include an unfiltered comparison. | Interface cannot prevent motivated reasoning. |
| An hour conflicts with scholarly reliability. | Treat one hour as a demonstrator budget; retain explicit data and release gates. | Full scope requires additional work and validation. |

## 9. Technical implementation plan — completed

### Resolved source decision

Use the downloaded Open LXX SQLite snapshot, dated 2026-12-04, as the Greek OT source. It explicitly dedicates its data to CC0 and documents an independent transcription of Swete from public-domain scans. The snapshot passed SQLite integrity checking. Its 476,092 tokens in books marked as the core OT all have lemma/morphology fields populated. All declared chapters of those books are present. Ezra-Nehemiah is one source book. This is coverage evidence, not a scholarly accuracy certification. Daniel is the Old Greek form, with its additions retained; it must not be silently represented as Theodotion. The published snapshot supersedes the older, lower-coverage report for build purposes.

The snapshot includes Wisdom and Psalms of Solomon with differing annotation coverage; fifteen other source book/alternate entries have no text. Publish exact per-book coverage and missing entries. English renderings are draft literal analyses, not approved translations. Use clear source labels and never substitute these for Macula NT data. No CATSS material, registration workflow, or license gate is included. Retain source notices, provenance documents and hashes. No additional permission is needed under the stated CC0 terms.

### Open risks and concrete mitigations

| Risk | Mitigation and executable evidence | Owner |
| --- | --- | --- |
| Incorrect cross-edition reference joins, especially Psalms, Daniel and combined verses | Use source-provided English mappings; preserve native references; leave unmatched links unresolved and report counts. Test representative mapped and unmatched cases. | Data + risk engineer |
| Mistaking automatic contextual glosses for established meaning | Display source, draft status, alternatives and missingness. Gloss similarity is never labeled shared sense. | UI + risk engineer |
| Corpus/index mismatch | Deterministic import, per-source hashes, field allowlists, token/posting round trips and source-scan comparisons. | Data |
| Graph density or memory growth | Bounded visible neighborhoods, cached immutable files with byte limits, paginated occurrences, cancellation/stale-response protection, reused layout positions. Test repeated changes. | Runtime + root |
| False evidence from generic cross-references | Import as generic attributed references only; preserve original range and direction. Votes are popularity data, not certainty. | Data + runtime |
| User lens import executes content or breaks state | Versioned data-only JSON, allowlist validation, limits, text-only rendering, graceful storage failure and export. | UI + risk engineer |
| Work divergence among agents | One shared contract in src/types.ts, isolated file ownership, direct consultation with risk engineer, parent integrates. No worktrees or parallel dependency installs. | Root |
| Low disk headroom | Existing checkout only, one dependency installation, shared raw cache; do not clone source repos or duplicate builds. Guarded sweep removed nothing; about 88 GiB available, above the emergency floor. Keep outputs bounded and release lease at completion. | Root |
| Overbuilding before a usable interaction exists | Reuse Cytoscape, source data and reference parser; deliver core graph/meaning/lens loop before secondary features. | All |

### Delegation and ownership

All new agents use Astra as requested, with fresh bounded context. The API does not expose a separate fast-mode control. The active root remains the selected model and coordinates end to end.

- **Risk engineer:** ongoing engineering collaborator, not a sign-off authority. Reads integration boundaries, identifies imminent failure modes, implements fixes/tests in owned files, and gives other agents concrete resolutions. Must resolve risks through implementation, containment with visible limits, or a simpler supported approach. Owns tests/risk* and the compact risk ledger below; coordinates before touching another owner's files.
- **Data engineer:** scripts/build_data.py, source acquisition/rebuild support, data/source-lock.json, source notices and tests/test_data.py. Owns import and generated static dataset; keeps src/types.ts contract.
- **UI engineer:** src/main.ts, src/style.css and UI-local modules. Builds graph-first workspace, context/meaning panels, lens editing/persistence/export, responsive and accessible interaction. Uses the runtime contract.
- **Runtime engineer:** src/query.ts, src/worker.ts and runtime-specific tests. Owns loading, indexes, query/graph projection, cancellation and caching. Consults data/UI owners on the shared contract.
- **Root:** shared contract, integration, packaging, browser acceptance, targeted corrections, final evidence and canonical plan. Agents may consult the risk engineer directly. No agent verdict or reviewer receipt gates completion.

### Ordered delivery and bounded review

1. **Source qualification and contract — complete:** source selected, raw snapshots acquired, packages installed once, contract written. Risk engineer checks the contract specifically for reference, semantic and import mistakes; resolve those immediately rather than waiting for a final review.
2. **Parallel implementation:** data engineer builds full available corpus/indexes; runtime engineer implements query worker against contract; UI engineer implements the actual graph workspace. Risk engineer fixes demonstrated boundary problems and adds focused regression cases. Root maintains progress and integration.
3. **First integrated path:** Revelation 1:7 → a cross-testament connection → exact Greek/context → a word and its contextual meanings → other occurrences → filter/lens change → save/export/import. Also support a passage search and corpus overview. Every displayed relation explains its source.
4. **Targeted acceptance:** import integrity/coverage, index equivalence, reference mappings, bounded graph queries, lens validation/roundtrip, static build, direct browser exercise at desktop/mobile widths, keyboard access, and a short repeated-navigation memory/stale-result check. Browser engines available locally are used; missing coverage is stated rather than fabricated.
5. **Bounded review before finalization:** one inspection of demonstrated high-risk integration seams, not a broad stylistic review. Fix reproducible defects; rerun only affected checks plus final build. Do not repeat unchanged reviews.
6. **Completion:** retain source and a reproducible lockfile, document exact run commands and observed limitations, leave local preview available, release the disk lease. Public deployment is not part of this local implementation goal; no external publication was requested in this turn.

### Definition of done for this implementation

A real, locally runnable static BibleMap application with the available Greek OT and NT, explorable visual graph, source-backed word meaning and occurrence comparison, live filters, editable/exportable/importable lenses, passage context, source/coverage display, deterministic data build, and executable targeted checks. No login, backend query server, or licensing flow. Required gaps are made visible. This is the first working release, not a claim of exhaustive literary annotation, complete deuterocanonical coverage, or validated scholarly accuracy.

## 10. Current state and risk ledger

Current: the static application and full available dataset are implemented. Dataset `biblemap-v1-a70202c405-152e90e182` contains 67 source books, 31,910 passages, 625,667 tokens and 338,856 mapped cross-reference rows. Graph navigation, word studies, scoped filters, source notices, local lenses and JSON exchange work in Chrome. The production build and 22 executable data/runtime/risk tests pass. The final mobile readability correction passed production-browser acceptance; no public deployment has occurred.

Risk ledger: The nine checks in `tests/risk*.test.mjs` pass against the generated corpus. They cover shifted and missing OT references, Swete’s printed Jeremiah numbers, generic OpenBible ranges and inverse links, distinct rendering and sense fields, and all 137,741 distributed Macula token tuples against the permitted fields. They exercise strict versioned lens validation and cancellation of shared and queued shard reads. OpenBible ranges open at the mapped start. The source annotations remain draft where marked. The Open LXX download uses a moving URL with a pinned SHA-256. If that URL changes, rebuilding this exact edition requires the retained raw snapshot or an independently recovered copy with the same hash. Browser interaction and heap behavior are separately checked at integration.

### Final verification — 2026-12-10

- `npm test`: 6 Python data tests and 16 Node runtime/risk tests pass. Full Macula field comparison, reference mappings, index consistency, sense provenance, strict lens imports and cancellation are covered.
- `npm run build` and `python3 scripts/check_build.py`: pass. Static output has 1,883 files, 163,472,750 logical bytes; largest file 1,893,004 bytes. JS/CSS totals 197,237 gzip bytes. These are observed artifact sizes, not hosting-cost estimates.
- `BIBLEMAP_URL=http://127.0.0.1:4173 npm run test:ui`: 13 production Chrome acceptance groups pass with the intended CSP applied. They exercise real canvas selection across testaments, accessible keyboard list evidence, passage inspection, contextual word meanings and occurrence pagination, printed/analyzed OT distinction, live scope filters, lens editing/comparison/save/export/import, malformed import recovery, coverage, corpus overview, Greek search, repeated navigation, mobile inspector and failed-data retry. No uncaught page errors or external service requests were observed.
- Desktop 1440px and mobile 390px screenshots inspected. Mobile default graph labels now render at least 11px; no horizontal page overflow. Zoom and the list provide alternate access to dense maps. Screenshots and machine-readable results are in ignored `test-results/`.
- Short repeated-navigation sample: main-thread retained heap after forced GC changed from 5,887,592 to 5,650,456 bytes across twelve navigations. This is a short main-thread sample, not a whole-process/worker leak proof. Worker cache has a 24 MiB serialized-byte budget, 128-file cap and four concurrent fetches; parsed object overhead is additional.
- Two offline data builds with different Python hash seeds produced identical output tree digest `49de3f84f3764ba283fd165a5e0e25f8a0d2ec28457e586488fb27ddfa51af33`. The acquisition check verified retained raw inputs against the lock.
- Browser acceptance discovered and resolved an unbound native worker fetch; a receiver-sensitive regression now protects it. Screenshot inspection discovered and resolved unreadable mobile graph labels. No independent reviewer sign-off was used as a completion gate.

### Retained limits and handoff

This implements the first-release definition above. Later research ideas in sections 1–8 are not claims of implemented functionality. No Hebrew/Aramaic corpus, theme taxonomy, independently classified quotations/allusions, or independent scholarly validation is included. Open LXX English and source senses remain draft; the NT has contextual and alternate glosses but no imported sense classification or continuous English translation. Fifteen OT source entries have no text. 5,943 cross-reference rows cannot be mapped uniquely and are excluded; 86,417 mapped range records preserve their extent but navigate/index at the start. Neither spelling matches nor generic references establish interpretation.

A clean clone needs the pinned source downloads or matching retained cache before building. Moving upstream download URLs can stop reproducing the pinned edition; the fetcher refuses a hash mismatch. Raw snapshots remain in `data/raw/` outside Git, and the built output remains in `dist/`. Lenses are local browser data; export for backup. Browser evidence covers the installed desktop Google Chrome at desktop/mobile viewport sizes, not physical phones or other engines.

Source is preserved in the existing checkout on local `main`; no remote push, merge or deployment is part of this release. The root disk lease is released at handoff. The production preview remains at `http://127.0.0.1:4173/`; development server remains at port 5173. See README for rebuild and test commands. No required implementation work remains for this local release.

## 11. Full-corpus 3D redesign — implemented

The user rejected the first release: its graph was too limited, node clicks did not provide a discoverable reading experience, and verse completeness was unclear. Earlier passing checks establish their narrow observations, not acceptance of that release. This section supersedes its interaction design and graph limits.

Xenia runs in Autopilot, broad redesign, showcase ambition, evolving identity. The protected baseline is `.visual-proof/before/`; `preservation-plan.json` locks the name, source semantics, search and lens paths. A 24-candidate seeded pool informed three rendered composition studies: midnight atlas, armillary archive and folded concordance. The midnight atlas was selected: direct spatial data rather than decorative astronomy, a dark full-height instrument, warm paper reading pane, gold OT, teal NT and violet words. The other studies are retained. Existing name, source rights and truth are fixed; incidental palette and 2D geometry were explicitly reopened by the whole-application redesign request. No paid image/video service or stock imagery is required; Three.js renders actual source data.

The substantive upgrade is from a limited neighborhood to a complete graph with optional focused views. Entire graph projects every available passage and normalized lemma, all mapped cross-references and all distinct passage–lemma links. It renders 45,056 nodes and 800,715 edges from four compact static files (11.49 MB). The legacy 80-node limit applies only to the explicitly labeled focused view. Layout coordinates organize books and word usage; they do not encode certainty, chronology or semantic distance.

The reader always names a **complete source verse**, preserves its exact `greek` field, labels English token glosses as a reading aid, and opens the full chapter. Verse boundaries are not described as sentence boundaries. Contextual word study and paginated direct connections are independent of renderer limits. A selected point resolves through the full universe registry, fixing the earlier local-graph-only selection boundary. Search, books and accessible list offer direct navigation. Mobile uses an explicit Read tab and an expandable reader.

Ownership: data engineer exports and independently verifies complete binary indices; runtime engineer adds exact chapter and complete connection pagination; UI engineer implements Three.js GPU rendering and hit testing; risk engineer implements shared filtering/buffer validation and resolves integration hazards; root owns application redesign, reading workflow and visual/browser acceptance. Existing Astra agents continue with bounded tasks; no independent reviewer verdict gates completion under the user's instructions.

Resolved risks: typed indices retain source IDs after filtering; out-of-scope edge endpoints cannot render; exact repeated/parallel source records survive; no per-node DOM or mesh allocations; WebGL failure retains the accessible list and reader. Root guards stale connection errors and dismissed chapter responses. GPU rendering uses seven draw calls in the first observed full-corpus frame. Further visual and interactive proof is recorded after the final source revision.

### Verification and final handoff

The redesigned local build passes **34 data/runtime tests** (11 Python, 23 Node) and **16 production Chrome interaction groups**. The browser tests use real rendered-pointer coordinates before and after filtering, verify exact source verse text, complete chapters, camera orbit, full-corpus counts, lens comparison against the entire corpus, persistence, malformed-import recovery, keyboard list access, mobile reading, WebGL fallback and failed-download retry. Normal-motion camera transitions were recorded with timed camera samples and frame captures; reduced motion is tested separately. No external service requests or uncaught page errors were observed under the intended CSP.

The observed default is 45,056 nodes / 800,715 relationships in seven draw calls. A fresh local browser run loaded its initial frame in 410 ms; this is a local measurement, not a production/network promise. Five repeated view/navigation cycles grew retained main-thread heap by 280,444 bytes after forced GC. This does not measure total GPU/worker memory or prove absence of long-term leaks. The static output has 1,887 files, 175,080,573 logical bytes, and 196,042 gzip bytes of JS/CSS. The renderer's 605 kB minified chunk triggers Vite's advisory size warning; it is intentionally shared by the whole interactive workspace. No public deployment occurred.

Xenia preservation verification passes all five protected items. Actual desktop, tablet and mobile screenshots were inspected. Source and reader metadata contrast were corrected; the final diagnostic reports no low-contrast text, unnamed controls or horizontal page overflow. Its map-container clipping signal comes from a nine-pixel decorative gradient overflow deliberately clipped by the canvas frame, not clipped source text or controls. Small metadata/footer type remains secondary to reading content; this is not a claim of complete accessibility compliance.

The Xenia generic numeric-critic workflow certificate is **not claimed**. It requires scored dimensions and a numeric critic score, and warns without independent review; the user's explicit harness instruction instead requires executable checks and observed evidence, without an agent verdict/sign-off prerequisite. No score or independent reviewer was fabricated. The generated gate output retains that policy mismatch; concrete preservation, source, function and rendering checks are recorded separately and passed. The nine-technique ledger and scoped visual decisions are in `visual-design-run.json`; source-bound baseline/candidate captures remain locally in ignored `.visual-proof/`.

The app retains the source limitations listed above: incomplete additional-book coverage, draft Open LXX analyses, generic cross-references and no continuous NT English translation. Whole graph means the entire **available indexed corpus**, not every possible interpretive connection. Book positions and word centroids are navigational layout. Browser verification used installed Google Chrome at 1512×982, 1440×900, 1024×768 and 390×844; physical mobile GPUs and other browser engines were not tested.

This redesign is preserved in the existing checkout, on local `main`, with raw source snapshots and generated assets retained. Production preview: `http://127.0.0.1:4173/`. Development server: port 5173. No remote push or deployment. Root lease released at handoff.

## 12. Continuous English NT and attributed literary links — implemented

User approved adding continuous English NT reading and explicitly sourced quotation/allusion/echo distinctions. Preserve the static architecture and complete corpus graph. Reuse published data; do not infer literary categories from OpenBible votes, spelling matches or generic cross-references.

Open questions and mitigations:
- English edition and redistribution: qualify the official Berean Standard Bible public-domain text, pin bytes and retain its notice. Label it independently of SBLGNT Greek and Berean word glosses.
- Verse inventory differences: join only explicit edition coordinates, preserve translation-only verses in chapter context, and publish mismatch counts. Never manufacture Greek text or token alignment.
- Literary classifications: select a documented reusable source with explicit categories and record provenance per assertion. Partial coverage remains partial; unsupported categories stay empty. Keep generic OpenBible references unclassified.
- Mapping: retain original source ranges and attribution. Use the existing source-qualified reference map, reject ambiguous/missing endpoints and report them; do not guess LXX numbering or textual dependence.
- Filters: classified links must work in complete graph, focused graph, paginated reading, saved lenses and comparisons. Keep classified source records separate from generic reference records.

Bounded ownership: data engineer qualifies/imports continuous English; risk engineer qualifies classified-link sources and resolves rights/mapping hazards; runtime engineer implements classification queries, complete-graph projection and lens validation; root integrates data builds, reader/evidence UI and executable acceptance. Existing processes and checkout are reused. No reviewer sign-off, deployment, graph database or network service is introduced.

Acceptance: source/rights notices, faithful English import and edition exceptions, every classified record traceable to its source, deterministic imports, quotation/allusion filters and evidence through the actual browser, chapter English continuity, lens roundtrip, existing required release checks. Record exact coverage and any limits below at completion.


### Delivered scope and verification

The reader now includes the official public-domain Berean Standard Bible NT: 7,941 nonempty English verses in 27 books and 260 chapters. Full chapters preserve publisher order, wording and numbering. 7,938 of 7,939 Greek passages have English companions. Seven explicit division corrections preserve original BSB reference labels and explain excerpts or combined verses. BSB Romans 16:24 is empty; English Romans 16:25–27 remain readable despite being absent from the pinned MACULA Greek inventory. A missing English translation falls back to explicitly labeled word glosses, never prose labeled as BSB.

The graph adds 182 UBS quotation parallels across 350 distinct passage endpoints. Each assertion retains an independent ID, original BHS/UBS GNT references, exact source XML citation and direction. Pinned SIL tables resolve OT numbering before the Open LXX mapping. Known incompatible NT boundaries are excluded by the literary adapter; none affect the 182 admitted records. Sixty-seven multi-member groups remain excluded rather than being expanded into unsupported pairs. No allusion or echo assertions were supplied by the qualified source; those filters correctly show an empty result. OpenBible's 338,856 existing generic references remain separate and unclassified. Their existing same-number NT lookup is not certified as a universal edition alignment by this addition; the new literary adapter does not rely on it at known boundary exceptions.

Whole and focused graphs, complete connection pagination, evidence panels, saved/imported/exported lenses and comparisons support the new categories. Whole-graph classification filters show only participating endpoints. The full graph now has 45,056 nodes and 800,897 source relationships. No backend, graph database or additional application service is introduced. Attribution and the required CC BY-SA/MIT notices ship with the data. Adapted UBS records and the generated database's selection/arrangement are CC BY-SA 4.0; individual texts retain their component terms and original application code remains MIT.

Verification: 20 Python data/import tests and 29 Node runtime/contract tests pass. Checks include every published BSB verse, all exported English chapters, the seven division witnesses, every literary graph edge and both endpoint lookups of all 182 assertions, source citations, boundary rejection, empty unsupported categories, exact MACULA field preservation and strict lens parsing. The production build, static artifact checks and 19 Chrome acceptance groups pass. Browser evidence covers English-only chapter verses, missing-English labeling, quotation evidence links, 182-edge full-graph filtering, focused mode, category lens exchange, existing graph picking, source notices, keyboard/mobile reading, WebGL fallback and failed-data recovery. Desktop chapter and quotation-filter screenshots were inspected. No external app requests or uncaught page errors were observed. A test started during an in-place data rebuild correctly caught mismatched manifest/universe identities; verification was rerun after the completed build. A browser assertion was corrected to await the asynchronous focused-view transition.

Final production artifact: 2,019 files, 177,900,645 logical bytes; largest asset 4,555,991 bytes; application JavaScript/CSS 197,798 gzip bytes. Four complete-graph assets total 11,502,383 bytes. The renderer retains the existing Vite chunk-size advisory. Coverage remains source-bounded; classification absence is not evidence that a quotation/allusion does not exist. Old exported lenses remain dataset-qualified and are not silently migrated across the source update. Physical mobile hardware and non-Chrome browsers remain untested.

The work is retained in the existing checkout on local main. Production preview remains http://127.0.0.1:4173/ and development remains on port 5173. No remote push or deployment. Root lease is released after source preservation.

A second offline data build reproduced the complete output tree byte-for-byte: SHA-256 `e6b2f69605d7df029254e311037d75e59450815bbf7e252c952d168cde2f547b`. Dataset: `biblemap-v1-6c77d95e6f-05f79509e6-caf48942-6c769d41`.


## 13. Cloudflare demo — deployed 2026-12-10

The user's explicit hosting request authorizes this publication and supersedes the earlier local-only release boundary. Deployed the tested `ca7253c` application artifact to the personal Cloudflare account as `biblemap-demo`, using existing Wrangler OAuth authentication. New tracked `wrangler.jsonc` contains only static-asset hosting configuration; no database, application API, custom domain or paid-plan change was added. The `npm run deploy` command rebuilds, runs the static artifact gate and deploys with pinned Wrangler 4.171.0.

Public URL: https://biblemap-demo.davidjbeveridge.workers.dev/
Cloudflare version: `f7c4bc2c-5bd0-496d-b11e-83626476ed8c`.

Wrangler dry-run passed; Cloudflare reported upload and deployment success. Public HTTPS returns 200 with the intended CSP, nosniff, referrer and revalidation headers. A missing data asset returns 404. Public asset checks compare the entry point, all JavaScript/CSS bundles, full graph metadata and all three binary buffers, representative Greek/English chapters, a literary shard and source/license notices with the tested local build. Public checks use HTTP; the 19 Chrome interaction groups passed on this same artifact locally before deployment. Verification evidence is retained in ignored `test-results/cloudflare-deployment.json`.

The existing checkout and cached CLI were reused. Guarded cleanup found no eligible candidates; disk headroom remains below the advisory target, so no new tool installation, source clone or extra artifact copy was made. No protected data was deleted. Root lease released after source preservation.
