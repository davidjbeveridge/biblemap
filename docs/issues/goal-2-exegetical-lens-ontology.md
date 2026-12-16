# Goal 2: Strict Exegetical Interpretive Lens Ontology (`Lens v2`) & Neutral Baseline Pack

**Suggested labels:** `enhancement`, `ontology`, `hermeneutics`, `goal-2`

---

## Summary

Design and ship a structured, declarative **exegetical interpretive lens ontology** (`schema/lens-v2.schema.json` + `src/lens-ontology.ts`) alongside BibleMap's static corpus and Neo4j graph export, plus a **small neutral baseline context & example pack** (`public/data/context-profiles.json`).

The ontology formalizes the exegetical questions an interpreter (or a guided "choose-your-own-adventure" study app or external MCP agent) must resolve to interpret a biblical text—grounding every claim directly in BibleMap's linguistic, syntactic, and intertextual graph while keeping interpretations inspectable, reversible, and strictly separate from the source corpus.

---

## Core Scope Constraint: Strict Exegetical Lenses Only

BibleMap's interpretive ontology explicitly supports **strict exegetical interpretive lenses** only:
- Every interpretive lens is constructed and evaluated through its relationship to the **biblical text itself** (grammatical-historical, literary, syntactic, and canonical exegesis).
- External worldview, philosophical, or ideological overlays that override textual grammar, context, or canonical coherence are **out of scope** for this schema (`exegeticalMethod` is constrained to text-grounded methods).
- Lenses remain **declarative JSON documents** (never executable code) and **never mutate or rewrite the corpus**; switching or comparing lenses exposes how changed textual assumptions alter visible graph evidence and conclusions.

---

## Theoretical & Knowledge-Representation Foundations

### Biblical Hermeneutics (The Exegetical Questions)
- **Duvall & Hays (*Grasping God's Word*) & Grant Osborne (*The Hermeneutical Spiral*):** Historical-cultural horizon → literary/genre context → grammatical-syntactic exegesis → principlizing / transcultural bridge → canonical check (*analogia scripturae*) → application.
- **Gordon Fee & Douglas Stuart:** Genre-governed reading rules (narrative vs. law vs. poetry/proverb vs. prophecy/apocalyptic vs. epistle).
- **Kevin Vanhoozer & Richard Briggs (Speech-Act Theory):** Distinguishing locution (text), illocution (commanding, asserting, promising, warning, lamenting, praising), and perlocution—connecting directly to Goal 1's Greek mood/clause syntax.
- **Cultural vs. Transcultural Mediation (Webb's criteria + creation-order & covenant-continuity tests):** Neutral diagnostic criteria (creation-order grounding, cross-covenant repetition, explicit textual rationale via `γάρ`/`ὅτι`, ancient cultural institutions) without prescribing one camp's verdict.
- **G. K. Beale, Leland Ryken & Vern Poythress (Symbol & Metaphor Precedence):** Explicit hierarchy for resolving biblical imagery and symbols.

### Formal Reasoning & Provenance (The Graph Schema)
- **IBIS (Kunz & Rittel):** Models each interpretive decision as a graph of **Issues** (questions) → **Positions** (candidate resolutions) → **Arguments** (supporting/challenging textual evidence).
- **CIDOC-CRM / CRMinf (ISO 21127 Argumentation Model):** Strictly separates **Primary Evidence** (BibleMap token/syntax/cross-ref IDs), **Proposition Sets** (claims), **Inference Making** (hermeneutical rules/warrants), and **Beliefs** (which lens holds what commitment).
- **Toulmin Argumentation:** Grounds (graph nodes/edges) + Warrant (lens axiom) + Backing + Rebuttal/Tension → Claim.

---

## Architecture: 3-Scope Cascading Ontology (`Lens v2`)

Lower scopes inherit from higher scopes unless explicitly overridden, with full **backward-compatible upgrade from `Lens v1`** (`src/lens-validation.ts`).

### Scope 1: Global / Corpus Exegetical Axioms
- `canonProfile`: e.g., `protestant_66`, `lxx_swete_plus_nt`, `catholic_73`, `custom` (relative canon membership; never a universal `extrabiblical` flag).
- `coherenceAxiom`: e.g., `analogia_scripturae` (Scripture is non-contradictory; clearer texts interpret obscure texts), `progressive_revelation`, `open_unspecified`.
- `covenantContinuityModel`: `reformed_covenantal | dispensational | progressive_covenantal | new_covenant_theology | undecided`.
- `symbolResolutionPrecedence`: ordered rule stack, defaulting to:
  1. `in_text_explicit_gloss` (e.g., angel in Dan 7–8, Rev 1:20, Rev 17:7–18; Jesus explaining parables)
  2. `canonical_prior_art` (earlier Scripture defining/establishing the symbol)
  3. `typological_trajectory` (OT shadow → NT fulfillment, e.g., manna/bread & Passover wine → Bread of Life in John 6 → Lord's Supper in 1 Cor 11)
  4. `historical_cultural_referent`
  5. `contextual_inference`
- `exegeticalMethod`: constrained strictly to text-grounded methods (`grammatical_historical`, `redemptive_historical`, `canonical_theological`, `literary_discourse`).

### Scope 2: Book / Pericope Historical-Literary Context Claims
Stored as **attributed claims with scholarly alternatives and certainty levels** (never hardcoded dogma where date or authorship is debated):
- `author` (`attributed`, `alternatives[]`, `certainty`)
- `dateRange` & `historicalSituation`
- `covenantEpoch`:
  - `creation_patriarchal`
  - `mosaic_sinai`
  - `monarchy_divided_kingdom`
  - `exilic`
  - `post_exilic_persian`
  - `intertestamental_second_temple`
  - `gospel_ministry_second_temple`
  - `second_temple_apostolic_pre_ad70`
  - `post_ad70_apostolic`
- **Explicit AD 70 Destruction of Jerusalem Dividing Line:**
  - `ad70Relation`: `'pre_ad70' | 'post_ad70' | 'disputed_pre_or_post_ad70' | 'not_applicable'` (crucial hermeneutical hinge for interpreting the Olivet Discourse, Hebrews, Revelation, and Gospels; users/apps can toggle pre- vs. post-AD 70 assumptions inside a lens and compare downstream interpretive claims).
- `audience` (`audienceGroup`, `culturalMilieu`)
- `genreProfile` (`primaryGenre`, `subGenre`, `embeddedGenres[]` — e.g., *Apocalyptic vision inside an Epistle* for Revelation, *Hymn inside Epistle* for Phil 2:6–11).

### Scope 3: Six Orthogonal Passage-Level Interpretive Question Axes
Each resolved entry is an IBIS `Issue` node with `status: 'unanswered' | 'resolved' | 'held_in_tension'`, selected `position`, linked graph `evidenceIds[]`, and optional `competingPositions[]`:

1. **Axis 1 — Genre & Discourse Role**
   - `narrative_historical | law_casuistic | law_apodictic | poetry_lyric | wisdom_proverb | prophecy_oracle | apocalyptic_vision | gospel_parable | epistle_argument | doxology_liturgy | genealogy | speech_dialogue` (captures speaker turns—e.g., narrator vs. God vs. Job's friends).
2. **Axis 2 — Speech-Act & Normative Force**
   - `indicative_assertion | imperative_command | prohibition | exhortation | wisdom_maxim | conditional_promise | unconditional_promise | warning_judgment | narrative_description | prayer_lament_praise`
   - Supports explicit `groundedByIndicativeIds[]` linking commands to their grammatical ground (e.g., Goal 1's `οὖν` / `διό` clause edges).
3. **Axis 3 — Audience Scope & Cultural Mediation**
   - `audienceScope`:
     `specific_individual` → `specific_office_or_role` → `specific_local_community` → `national_covenant_israel` → `all_hebrew_believers` → `new_covenant_church` → `all_humanity`
   - `culturalMediation`:
     `direct_universal_transfer | principle_transfer_new_form | covenant_fulfilled_transformed | historical_particular_non_normative`
   - Optional diagnostic booleans/notes: `creationOrderRationale`, `repeatedAcrossCovenants`, `explicitTextualRationale`, `tiedToAncientInstitution`.
4. **Axis 4 — Referential Mode (Literal ↔ Figurative Spectrum, scoped per clause/phrase)**
   - `plain_literal | literal_with_figures | poetic_phenomenological | typological | parabolic_analogical | symbolic_visionary | allegorical`
   - Scoped to token/clause spans (`sent:*` / `wg:*` / token `xml:id`) so literal prose can mark embedded metaphors and symbolic visions can distinguish explicit referents.
5. **Axis 5 — Symbol & Intertextual Prior-Art Resolution**
   - `symbolSpan` (passage + token indices / lemma ID)
   - `resolutionBasis`: `in_text_explicit_gloss | canonical_prior_art | typological_trajectory | historical_cultural_referent | open_unresolved`
   - `explainingPassageId?` / `priorArtPassageIds[]` / `proposedReferent` / `competingReadings[]`
6. **Axis 6 — Cross-Passage Tension & Reconciliation Graph**
   - `passages`: `[spanA, spanB, ...]`
   - `tensionSummary` & `triage`: `no_real_conflict_different_topic | complementary_emphasis | genuine_surface_tension | unresolved_mystery`
   - `reconciliationStrategy`:
     `lexical_sense_distinction | audience_or_covenant_scope | genre_or_speech_act_distinction | perspective_complementarity | logical_qualification | typological_fulfillment | textual_edition_difference | held_in_antinomy`
   - `evidenceLinks[]`: Goal 1 syntax edges, lemma/word-family IDs, UBS quotation links, or OpenBible cross-references supporting the reconciliation.

---

## Neutral Curated Baseline Pack (`public/data/context-profiles.json`)

Ship a small, attributed, non-sectarian starter pack inside BibleMap:
1. **Book-level historical/literary profiles** for the corpus, marking consensus ranges and explicitly preserving scholarly alternatives where authorship or **pre- vs. post-AD 70** dating is debated (e.g., Hebrews, Revelation, Synoptics, Pastorals).
2. **Worked Symbol Arcs** (e.g., *Bread / Manna* `lxx:exod.16.4` → `sbl:JHN.6.32-35` → `sbl:1CO.11.23-24`; *Seven Lampstands* explicit in-text gloss `sbl:REV.1.12` ↔ `sbl:REV.1.20`).
3. **Worked Tension Reconciliations** (e.g., `sbl:ROM.3.28` ↔ `sbl:JAS.2.24` via `lexical_sense_distinction` + Goal 1 MACULA syntax showing `ἔργων νόμου` vs. `πίστις νεκρά`; `lxx:prov.26.4` ↔ `lxx:prov.26.5` via `genre_or_speech_act_distinction`).

---

## Integration Points

- **BibleMap Web Workspace:**
  - Ship `schema/lens-v2.schema.json` and `src/lens-ontology.ts`; validate via `src/lens-validation.ts` (auto-upgrading `v1` lenses).
  - Surface grammar-triggered interpretive prompts in the Study Lens panel (e.g., Greek `Imperative` mood triggers Axis 2/3 questions; shared OT/NT symbol lemmas suggest Axis 5 prior-art candidates).
- **Neo4j & MCP Agents (`exports/neo4j/`):**
  - Agents can traverse `Token`/`WordGroup`/`Sentence`/`Passage`/`Lemma` nodes in Neo4j using the exact same `sbl:*`, `lxx:*`, `lemma:*`, `sent:*`, `wg:*`, and `xml:id` identifiers referenced by `Lens v2` evidence pointers, and serialize or test `Lens v2` documents without maintaining a duplicate Bible corpus.
- **Downstream Guided Study App ("Choose Your Own Adventure"):**
  - Consumes BibleMap's static shards + `schema/lens-v2.schema.json` + `public/data/context-profiles.json` directly, guides a learner through the 6 axes on any passage, and exports a standard `Lens v2` JSON file that opens in BibleMap to inspect what changed in the graph.

---

## Acceptance Criteria

- [ ] `schema/lens-v2.schema.json` published and validated with strict allowlists (no executable payloads, strict exegetical scope).
- [ ] `src/lens-ontology.ts` + updated `src/lens-validation.ts` supporting `v1 -> v2` migration and IndexedDB/JSON roundtrip.
- [ ] Explicit `ad70Relation` and `covenantEpoch` fields tested across pre-AD 70, post-AD 70, and disputed NT books.
- [ ] `public/data/context-profiles.json` generated/verified with neutral attribution and worked symbol + reconciliation examples referencing real Goal 1 syntax/lemma/passage IDs.
- [ ] Unit tests for schema validation, `v1` migration, AD 70 toggle comparisons, and evidence-ID integrity against the built corpus.
