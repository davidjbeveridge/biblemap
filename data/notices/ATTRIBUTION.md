# BibleMap data attribution

The application combines the sources listed below. Each source retains its own terms. Bibliographic information, exact versions, acquisition URLs and SHA-256 hashes are in [the source lock](source-lock.json) in the published notices. In the checkout, see `data/source-lock.json`.

## Greek Old Testament

The [Greek Source Bible / Open LXX](https://openlxx.org/data/) supplies its own transcription of H. B. Swete’s *The Old Testament in Greek*, along with token analysis, English numbering, aligned literal English renderings and sense names. The source dedicates these materials under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The December 4, 2026 SQLite snapshot is pinned independently of the project repository. The exported notices include the original transcription provenance and CC0 text.

BibleMap includes available OT passages only from this source. Open LXX’s stable verse coordinate, Swete’s printed reference, and the source’s English coordinate can differ. Daniel is Old Greek. Passage Greek preserves the printed form when the database supplies one. Token surfaces retain the source analysis forms, which can normalize spelling, capitalization, punctuation or brackets. The source’s draft literal renderings can align an English phrase to multiple Greek tokens. Source-assigned senses can reflect a default analysis. Lemmas follow the source's aligned word analysis where available. BibleMap omits a word-level Strong identifier if that analysis changes the lemma. Morphology is the source word’s tag. Source uncertainty and editorial flags are available in the pinned database. This presentation has not independently validated each transcription, alignment or analysis.

## Greek New Testament

*The Greek New Testament: SBL Edition*, edited by Michael W. Holmes, © 2010 Society of Biblical Literature and Logos Bible Software, is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [publisher](https://github.com/Faithlife/SBLGNT). This build uses MACULA’s representation of the July 10, 2023 SBLGNT edition revision. Whitespace is reconstructed for passage display from token order and following punctuation.

MACULA Greek Linguistic Datasets, available at [github.com/Clear-Bible/macula-greek](https://github.com/Clear-Bible/macula-greek/), © 2022–2024 Biblica, Inc., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The imported token columns are reference, XML token ID, syntactic role/class/type, grammatical inflection fields, text, following punctuation, lemma, morphology, Strong number, semantic frame, subject/pronoun coreference, Berean gloss, and Cherith English gloss. BibleMap also imports MACULA's SBLGNT Lowfat syntax trees (`SBLGNT/lowfat/*.xml`) and Clear's `adjunct_type.json` annotations. The [Berean Interlinear Bible](https://interlinearbible.com/) glosses are public domain. *Cherith Glosses for the Greek New Testament*, by Andi Wu, © 2023 Cherith Analytics, are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Neither MARBLE fields (`ln`, `domain`) nor Mandarin glosses nor a separate NT word-sense classification are distributed. Empty source glosses remain empty. The source’s full component notice is included.

## Continuous English New Testament

The [Berean Standard Bible](https://berean.bible/downloads.htm) supplies continuous English from the publisher's plain-text download. The publisher [dedicated this text to the public domain](https://berean.bible/terms.htm) effective April 30, 2023. See the retained `bsb.md` notice for the publisher credit. English chapters preserve all 7,941 nonempty NT verse rows in their original order, wording and punctuation; 16 empty publisher rows are not rendered as text. The BSB is an independent edition, not a translation of the displayed SBLGNT text. Its continuous English and the Berean token glosses are separate resources.

Seven source passages require explicit division adjustments: Acts 19:40 contains BSB 19:40–41; 2 Corinthians 13:12 contains BSB 13:12–13 and SBLGNT 13:13 corresponds to BSB 13:14; BSB 3 John 1:14 and Revelation 12:17 each span two SBLGNT passages. The passage reader shows verbatim excerpts or adjacent verses with original BSB references and an explanatory note. Full English chapters retain original BSB divisions, without duplicated excerpts. The BSB has no verse text at Romans 16:24; its Romans 16:25–27 are present in the English reader although absent from the pinned MACULA Greek inventory. No missing Greek is synthesized.

## Greek lexicon

The [Translators Brief lexicon of Extended Strongs for Greek](https://stepbible.github.io/STEPBible-Data/) is provided by Tyndale House, Cambridge and STEPBible.org under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Based principally on Abbott-Smith with additions documented by STEP. BibleMap removes HTML markup, normalizes Strong-number padding and groups STEP rows under their original eStrong number. Every row survives ambiguous joins. Definitions and examples describe lexical possibilities. A matching identifier alone cannot determine the sense of an occurrence.

## Derivational morphology and word families

The [Morphological Lexicon of the Greek New Testament](https://github.com/morphgnt/morphological-lexicon) (`morphgnt/morphological-lexicon`), maintained by James Tauber and contributors, supplies derivational breakdowns (`derivation.yaml`) and citation/inflectional summaries (`lexemes.yaml`) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

G. Abbott-Smith’s *A Manual Greek Lexicon of the New Testament* (1922) in [TEI XML](https://github.com/translatable-exegetical-tools/Abbott-Smith) (`abbott-smith.tei.xml`) is in the public domain and supplies etymological notes, compound splits, and synonym cross-references. Derivational kinship and etymology are surfaced strictly as word-formation context and do not determine contextual meaning.

## Cross-references

[OpenBible.info Bible Cross References](https://www.openbible.info/labs/cross-references/) are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Most references derive from the Treasury of Scripture Knowledge. The December 7, 2026 download contains directed references and signed vote totals. No quoted ESV text is included.

BibleMap maps the original English coordinates to the available Greek passages using the source’s correspondence for OT and the MACULA SBLGNT coordinates for NT. An explicit combined coordinate can represent several English verses. Records with missing or ambiguous endpoints are omitted and counted in `coverage.json`. A range retains its original start and end. Both endpoints must resolve uniquely. A range opens at its start and is indexed there for incoming navigation. No assertion is added for individual interior verses. Votes measure user feedback. The dataset supplies no classification as quotation, allusion or echo.

## Attributed quotation parallels

[UBS Paratext Parallel Passages Database](https://github.com/ubsicap/ubs-open-license/tree/b5ec693622d2a116eb3b0442e37b7e078275e16d/parallel%20passages), © 2023 United Bible Societies, is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). BibleMap adapts 182 one-to-one cross-testament groups as passage-level **quotation parallels**, preserving original group identity, original BHS/UBS GNT references, direction from NT to OT, source ranges, and links to the exact source XML lines. It excludes 67 multi-member cross-testament groups: their word masks can match any member, so group membership alone does not identify each pair. It imports no allusion or echo classification and does not transfer word masks onto another edition. This is a bounded scholarly source, not a claim of exhaustive quotation coverage or dependence on Swete's text.

The [SIL Global machine.py versification tables](https://github.com/sillsdev/machine.py/tree/5c4477001551027fc59ac46326e562ef2f8c0d82/machine/scripture), MIT licensed, explicitly relate English numbering and original BHS/UBS GNT numbering. BibleMap converts uniquely corresponding addresses, then uses Open LXX's declared English map for OT passage identity. Each verse in a range must resolve; ambiguous, missing and known incompatible NT divisions are excluded. The NT match additionally requires an identical native source coordinate. The graph navigates and indexes each retained range at its start. No interior-verse links or token matches are invented. The [adaptation notice](UBS-adaptation.md) and original CC BY-SA and SIL MIT license texts are retained in notices.

BibleMap's adapted literary-reference data, including the literary portion of the full-graph metadata, are distributed under **CC BY-SA 4.0**. To the extent BibleMap holds copyright or database rights in the combined generated database's selection or arrangement, that selection and arrangement are also offered under **CC BY-SA 4.0**. Individual components retain their stated licenses; this does not relicense third-party text. Original application code remains MIT licensed. No source endorsement is implied.

## Derived indexes

BibleMap generates chapter shards, spelling indexes, exact-lemma Open LXX sense indexes and directed book-pair counts. The book overview counts each mapped source record once. A normalized spelling can represent different original lexical analyses. Open LXX sense comparisons use the source lemma and its local sense label together. No source endorsement is implied.

## Rebuild

With Python 3.9 or newer, run `python3 scripts/fetch_data.py` from the checkout to acquire or verify `data/raw/`. Then run `npm run data` (or `python3 scripts/build_data.py`). The build runs offline and verifies every pinned input before reading it. The MACULA and STEP URLs address specific Git revisions. Open LXX, OpenBible and BSB publish at moving URLs. If a provider replaces its snapshot, restore the exact archived bytes identified by SHA-256 in the lock, or explicitly qualify a new edition and update the lock. The fetcher refuses replacements with different hashes.

The static output includes `data/coverage.json` with per-book annotation counts, missing books, unresolved English endpoints, unmatched Strong identifiers and counts for excluded cross-reference rows. It also includes `data/notices/` with source notices, the source lock and the original Swete transcription provenance.
