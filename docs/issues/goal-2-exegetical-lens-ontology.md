# Goal 2: Strict Exegetical Interpretive Lens Ontology (`Lens v2`), Constraint Graph & Neutral Baseline Pack

**Suggested labels:** `enhancement`, `ontology`, `hermeneutics`, `goal-2`

---

## Summary

Design and ship a structured, declarative **exegetical interpretive lens ontology** (`schema/lens-v2.schema.json` + `src/lens-ontology.ts`), a **standalone static bidirectional constraint graph** (`constraints.json` + deterministic propagator `src/constraint-engine.ts`), and a **neutral baseline context & pilot hinge pack** (`public/data/context-profiles.json` + Revelation ↔ Matthew 24 ↔ 1 Thessalonians cross-book pilot).

This architecture supports guided, "choose-your-own-adventure" exegetical walkthroughs and external agent/MCP workflows **without** hardcoding theological camp labels up front, **without** blowing up into $3^{20}$ pre-authored branches, and **without** requiring runtime LLM inference for core evaluation, pruning, tension detection, or passage-by-passage interpretation projection.

---

## Core Scope Constraint: Strict Exegetical Lenses Only

BibleMap's interpretive ontology explicitly supports **strict exegetical interpretive lenses** only:
- Every interpretive lens is formed and tested through its relationship to the **biblical text itself** (grammatical-historical, literary, syntactic, and canonical exegesis).
- External worldview, philosophical, or ideological overlays that override textual grammar, context, or canonical coherence are **out of scope** (`exegeticalMethod` is constrained strictly to text-grounded methods).
- Lenses remain **declarative JSON documents** (never executable code) and **never mutate or rewrite the corpus**; flipping any assumption exposes how the available options, cross-book tensions, and visible graph evidence change.
- **First-principles inputs, emergent labels:** Users answer specific textual/hermeneutical questions rather than picking a pre-packaged camp ("amillennial", "pretribulational", etc.). Named traditions are computed solely as **read-only emergent alignment profiles** after decisions are made.

---

## Theoretical & Knowledge-Representation Foundations

### Biblical Hermeneutics (The Exegetical Questions)
- **Duvall & Hays (*Grasping God's Word*) & Grant Osborne (*The Hermeneutical Spiral*):** Historical-cultural horizon → literary/genre context → grammatical-syntactic exegesis → principlizing / transcultural bridge → canonical check (*analogia scripturae*) → application. Crucially, Osborne's *Hermeneutical Spiral* recognizes that cross-referencing across books creates **cyclic, bidirectional dependencies**, not a one-way tree.
- **Gordon Fee & Douglas Stuart:** Genre-governed reading rules (narrative vs. law vs. poetry/proverb vs. prophecy/apocalyptic vs. epistle).
- **Kevin Vanhoozer & Richard Briggs (Speech-Act Theory):** Distinguishing locution (text), illocution (commanding, asserting, promising, warning, lamenting, praising), and perlocution—connecting directly to Goal 1's Greek mood/clause syntax.
- **Cultural vs. Transcultural Mediation (Webb's criteria + creation-order & covenant-continuity tests):** Neutral diagnostic criteria (creation-order grounding, cross-covenant repetition, explicit textual rationale via `γάρ`/`ὅτι`, ancient cultural institutions) without prescribing one camp's verdict.
- **G. K. Beale, Leland Ryken & Vern Poythress (Symbol & Metaphor Precedence):** Explicit hierarchy for resolving biblical imagery and symbols.

### Formal Reasoning & Provenance (The Graph Schema)
- **Bidirectional Constraint / Factor Graph (ATMS-style Fixed Point):** Because cross-book interpretation is cyclic (e.g., `Matthew 24` ↔ `Revelation` ↔ `1 Thessalonians`), an interpretation is modeled as a **consistent fixed-point assignment** over a static constraint network rather than a leaf in a DAG.
- **IBIS (Kunz & Rittel):** Models each interpretive variable as **Issues** (questions) → **Positions** (candidate choices) → **Arguments** (supporting/challenging textual evidence).
- **CIDOC-CRM / CRMinf (ISO 21127 Argumentation Model):** Strictly separates **Primary Evidence** (BibleMap token/syntax/cross-ref IDs), **Proposition Sets** (claims), **Inference Making** (rules/warrants), and **Beliefs** (which lens holds what commitment).
- **Toulmin Argumentation:** Grounds (graph nodes/edges) + Warrant (lens axiom) + Backing + Rebuttal/Tension → Claim.

---

## Architecture: Two-Layer Question Model + Standalone Constraint Graph

### 1. 3-Scope Cascading `Lens v2` State
Lower scopes inherit from higher scopes unless explicitly overridden, with full **backward-compatible upgrade from `Lens v1`** (`src/lens-validation.ts`).

#### Scope 1: Global / Corpus Exegetical Axioms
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

#### Scope 2: Book / Pericope Historical-Literary Context Claims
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
  - `ad70Relation`: `'pre_ad70' | 'post_ad70' | 'disputed_pre_or_post_ad70' | 'not_applicable'` (crucial exegetical hinge for the Olivet Discourse, Hebrews, Revelation, and Gospels; flipping pre- vs. post-AD 70 propagates immediately across the constraint graph).
- `audience` (`audienceGroup`, `culturalMilieu`)
- `genreProfile` (`primaryGenre`, `subGenre`, `embeddedGenres[]` — e.g., *Apocalyptic vision inside an Epistle* for Revelation, *Hymn inside Epistle* for Phil 2:6–11).

#### Scope 3: Seven Orthogonal Passage-Level Interpretive Axes
Each resolved entry is an IBIS `Issue` node with `status: 'unanswered' | 'resolved' | 'held_in_tension'`, selected `position`, linked graph `evidenceIds[]`, and `competingPositions[]`:

1. **Axis 1 — Genre & Discourse Role**
   - `narrative_historical | law_casuistic | law_apodictic | poetry_lyric | wisdom_proverb | prophecy_oracle | apocalyptic_vision | gospel_parable | epistle_argument | doxology_liturgy | genealogy | speech_dialogue` (captures speaker turns—e.g., narrator vs. God vs. Job's friends).
2. **Axis 2 — Speech-Act & Normative Force**
   - `indicative_assertion | imperative_command | prohibition | exhortation | wisdom_maxim | conditional_promise | unconditional_promise | warning_judgment | narrative_description | prayer_lament_praise`
   - Supports explicit `groundedByIndicativeIds[]` linking commands to their grammatical ground (e.g., Goal 1's `οὖν` / `διό` clause edges).
3. **Axis 3 — Audience Scope & Cultural Mediation**
   - `audienceScope`: `specific_individual | specific_office_or_role | specific_local_community | national_covenant_israel | all_hebrew_believers | new_covenant_church | all_humanity`
   - `culturalMediation`: `direct_universal_transfer | principle_transfer_new_form | covenant_fulfilled_transformed | historical_particular_non_normative`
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
   - `reconciliationStrategy`: `lexical_sense_distinction | audience_or_covenant_scope | genre_or_speech_act_distinction | perspective_complementarity | logical_qualification | typological_fulfillment | textual_edition_difference | held_in_antinomy`
   - `evidenceLinks[]`: Goal 1 syntax edges, lemma/word-family IDs, UBS quotation links, or OpenBible cross-references supporting the reconciliation.
7. **Axis 7 — Macro-Structure, Internal Chronology & Fulfillment Horizon**
   - `structuralProgression`:
     - `strict_linear_chronological` (Section B follows Section A sequentially in historical time)
     - `recapitulatory_parallel_cycles` (Parallel cycles revisit the same span from escalating angles, converging on the same climax—e.g., seals, trumpets, bowls)
     - `telescopic_interlocking` (Final element of cycle A opens cycle B, with interludes pausing the sequence)
     - `thematic_topical_arrangement` (Units arranged by theological/pastoral theme rather than chronological order—e.g., Matthew's discourses vs. Luke, or thematic visions)
   - `fulfillmentHorizon`:
     - `near_historical_fulfilled` (1st-century / AD 70 horizon)
     - `inter_advent_recurring_pattern` (Ongoing realities across the entire church age)
     - `progressive_historical_epochs` (Sequential epochs of church history)
     - `final_eschatological_consummation` (Final climactic crisis and return of Christ)
     - `inaugurated_layered_fulfillment` ("Already / not yet" telescopic fulfillment—initial realization + recurring pattern + final consummation)

---

### 2. Generic Archetypes → Passage-Sharpened Hinge Packs

To keep the framework general while sharpening questions against exact passages:
- **Layer A — Generic Question Archetypes (`archetypes.json`):** ~20–25 reusable first-principles question templates across the 7 axes, parameterized by BibleMap IDs (e.g., `T_TIME_MARKER`, `T_SEQUENCE_MARKER`, `T_LEXICAL_SYNTAX_CONSTRUCT`, `T_SYMBOL_PRIOR_ART`, `T_CROSS_PASSAGE_TENSION`).
- **Layer B — Book / Passage Hinge Packs (`hinges/*.json`):** Instantiate those generic archetypes onto concrete BibleMap nodes (`sbl:*`, `lxx:*`, `xml:id`, `lemma:*`).
  - *Pilot example (Revelation ↔ Matthew 24 ↔ 1 Thessalonians):*
    - `sbl:REV.1.1` (`ἐσήμανεν` / `ἐν τάχει`) + `sbl:REV.1.3` (`ὁ καιρὸς ἐγγύς`) ↔ `sbl:MAT.24.34` (`γενεὰ αὕτη`) & `ad70Relation`
    - `sbl:REV.6–19` vision transitions (`καὶ εἶδον`) & parallel cosmic-climax endings (`Rev 6:12–17`, `11:15–19`, `14:14–20`, `16:17–21`)
    - `sbl:REV.15.1` (`θυμός` bowls) & `sbl:REV.6.16` (`ὀργή`) ↔ `sbl:1TH.1.10` (`ῥυόμενον ἐκ τῆς ὀργῆς`) & `sbl:1TH.5.9` ↔ `sbl:REV.3.10` (`τηρήσω ἐκ`) sharing exact `τηρέω + ἐκ` grammar with `sbl:JHN.17.15` + Exodus Goshen prior art (`sbl:REV.15.3` Song of Moses)
    - `sbl:REV.20.2` (`ἔδησεν` / `χίλια ἔτη`) ↔ `sbl:MAT.12.29` (`δήσῃ` the strong man)

---

### 3. Standalone Static Bidirectional Constraint Graph (`constraints.json`)

Cross-book dependencies are isolated into a standalone static relationship graph (independent of both the underlying BibleMap text and any prose UI), exportable alongside `:Passage`, `:Token`, and `:Lemma` in Neo4j via `[:GROUNDED_BY]`.

Five static meta-edge kinds connect variables and options across books:

1. **`PRUNES` / `ENABLES`** *(Hard domain-shaping)*: `Position → Variable | Option`
   - E.g., setting `rev_date = post_ad70` prunes `rev11_temple = literal_herod_temple_pre_ad70` and enables post-70 options.
2. **`SUPPORTS` / `PRESSURES`** *(Bidirectional soft coupling)*: `Position ↔ Position`
   - Tracks coherence reinforcement or exegetical friction in *both* directions without outlawing hybrid positions (e.g., `mat24_this_generation = 1st_century` ↔ `rev_en_tachei = near_1st_century` ↔ `rev_seals = olivet_parallel`).
3. **`ACTIVATES_RECONCILIATION`** *(Conditional conflict surfacing)*: `(PosA, PosB) → TensionNode`
   - Activates reconciliation questions (e.g., `REV.15.1 ↔ 1TH.5.9`) only when the user's current choices create surface tension.
4. **`GROUNDED_BY`** *(Corpus evidence anchor)*: `Variable | Option | Edge → BibleMap ID`
   - Links every hinge and constraint edge directly to verified `sbl:*`, `lxx:*`, `xml:id`, `wg:*`, `lemma:*`, syntax, or cross-reference IDs.
5. **`IMPLIES_PROFILE`** *(Read-only emergent alignment)*: `Assignment → NamedProfile`
   - Computes alignment percentages and exact divergence hinges against classic historical exegetical profiles strictly *after* user choices.

---

## Deterministic Dynamic Evaluation vs. Optional Inference

Separating the static constraint graph from runtime evaluation keeps the core engine **100% deterministic with zero runtime LLM inference required**:

1. **Static Data Layer (Build-time JSON / Neo4j):**
   - 7-Axis Archetypes, Book Hinge Packs, Standalone Constraint Graph, Context Profiles, and BibleMap corpus shards.
2. **Deterministic Dynamic Evaluation Engine (`src/constraint-engine.ts`, < 1 ms in-browser, zero inference):**
   - **Bidirectional Constraint Propagation (Arc Consistency):** Flipping *any* variable in *any* order (e.g., `ad70Relation`) instantly recomputes available/pruned options, surfaces invalidated prior picks, recalculates `PRESSURES` tension counts, activates/deactivates conditional reconciliations, and produces an exact diff of what changed.
   - **Next-Question Ranking:** Deterministically orders unanswered questions by highest constraint leverage (graph degree / pruning power) or narrative flow.
   - **Markov-Blanket Compositional Interpretation Projection:** Instead of pre-authoring $3^{20}$ global endings, each passage/section of a book depends only on **2–4 local variables** (its Markov blanket in the constraint graph—roughly 4–12 local combinations per section). A deterministic assembler composes the section-by-section **"Implied Interpretation"** directly from local variable states + cited BibleMap evidence with zero hallucination risk.
3. **Optional Inference Layer (Additive Only — Never Required for Core Operation):**
   - **Offline Pack Authoring Copilot:** Drafts candidate Hinge Packs and Constraint Edges from BibleMap/Neo4j for human review before locking as static JSON.
   - **Optional Conversational Socratic / Narrative Layer:** Answers freeform user *"why?"* follow-ups against live Neo4j/MCP evidence or smooths the deterministic section-by-section projection into cohesive prose (strictly constrained to cite only recorded `Lens v2` decisions and verified BibleMap IDs).
   - **Optional Cold-Start Instantiation:** Dynamically instantiates Layer A Archetypes for books that do not yet have a curated static Hinge Pack.

---

## Neutral Curated Baseline Pack (`public/data/context-profiles.json`)

Ship a small, attributed, non-sectarian starter pack inside BibleMap:
1. **Book-level historical/literary profiles** for the corpus, preserving scholarly alternatives where authorship or **pre- vs. post-AD 70** dating is debated (e.g., Revelation, Hebrews, Synoptics, Pastorals).
2. **Cross-book Pilot Pack (`Revelation ↔ Matthew 24 ↔ 1 Thessalonians`)**: ~15–20 sharpened hinge variables + standalone bidirectional constraints + deterministic section-projection blocks.
3. **Worked Symbol Arcs** (e.g., *Bread / Manna* `lxx:exod.16.4` → `sbl:JHN.6.32-35` → `sbl:1CO.11.23-24`; *Seven Lampstands* explicit in-text gloss `sbl:REV.1.12` ↔ `sbl:REV.1.20`).
4. **Worked Tension Reconciliations** (e.g., `sbl:ROM.3.28` ↔ `sbl:JAS.2.24` via `lexical_sense_distinction` + Goal 1 MACULA syntax; `sbl:REV.15.1` ↔ `sbl:1TH.5.9` via `REV.3.10`/`JHN.17.15` `τηρέω ἐκ`; `lxx:prov.26.4` ↔ `lxx:prov.26.5` via `genre_or_speech_act_distinction`).

---

## Acceptance Criteria

- [ ] `schema/lens-v2.schema.json` published and validated with strict allowlists (strict exegetical scope, zero executable payloads, all 7 axes + Scope 1/2/3).
- [ ] `src/lens-ontology.ts` + updated `src/lens-validation.ts` supporting `v1 -> v2` migration and IndexedDB/JSON roundtrip.
- [ ] Explicit `ad70Relation` and `covenantEpoch` fields integrated into Scope 2 context claims and constraint propagation.
- [ ] Standalone static constraint graph format (`constraints.json`) + pure TypeScript deterministic propagator (`src/constraint-engine.ts`) with cycle-safe fixed-point propagation, diffing on variable flips, tension surfacing, and Markov-blanket compositional interpretation assembly.
- [ ] `public/data/context-profiles.json` + Revelation ↔ Matthew 24 ↔ 1 Thessalonians pilot hinge/constraint pack verified against real BibleMap IDs (`sbl:*`, `lxx:*`, `xml:id`, `lemma:*`).
- [ ] Unit tests proving deterministic AD 70 flip propagation, `PRUNES`/`PRESSURES`/`ACTIVATES_RECONCILIATION` behavior, emergent profile alignment, `v1` migration, and corpus ID integrity.
