# BibleMap data attribution

The application combines four sources. Each source retains its own terms. Bibliographic information, exact versions, acquisition URLs and SHA-256 hashes are in [the source lock](source-lock.json) in the published notices. In the checkout, see `data/source-lock.json`.

## Greek Old Testament

The [Greek Source Bible / Open LXX](https://openlxx.org/data/) supplies its own transcription of H. B. Swete’s *The Old Testament in Greek*, along with token analysis, English numbering, aligned literal English renderings and sense names. The source dedicates these materials under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The December 4, 2026 SQLite snapshot is pinned independently of the project repository. The exported notices include the original transcription provenance and CC0 text.

BibleMap includes available OT passages only from this source. Open LXX’s stable verse coordinate, Swete’s printed reference, and the source’s English coordinate can differ. Daniel is Old Greek. Passage Greek preserves the printed form when the database supplies one. Token surfaces retain the source analysis forms, which can normalize spelling, capitalization, punctuation or brackets. The source’s draft literal renderings can align an English phrase to multiple Greek tokens. Source-assigned senses can reflect a default analysis. Lemmas follow the source's aligned word analysis where available. BibleMap omits a word-level Strong identifier if that analysis changes the lemma. Morphology is the source word’s tag. Source uncertainty and editorial flags are available in the pinned database. This presentation has not independently validated each transcription, alignment or analysis.

## Greek New Testament

*The Greek New Testament: SBL Edition*, edited by Michael W. Holmes, © 2010 Society of Biblical Literature and Logos Bible Software, is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [publisher](https://github.com/Faithlife/SBLGNT). This build uses MACULA’s representation of the July 10, 2023 SBLGNT edition revision. Whitespace is reconstructed for passage display from token order and following punctuation.

MACULA Greek Linguistic Datasets, available at [github.com/Clear-Bible/macula-greek](https://github.com/Clear-Bible/macula-greek/), © 2022–2024 Biblica, Inc., under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The imported columns are reference, text, following punctuation, lemma, morphology, Strong number, Berean gloss and Cherith English gloss. The [Berean Interlinear Bible](https://interlinearbible.com/) glosses are public domain. *Cherith Glosses for the Greek New Testament*, by Andi Wu, © 2023 Cherith Analytics, are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Neither MARBLE fields nor a separate NT word-sense classification are distributed. Empty source glosses remain empty. The source’s full component notice is included.

## Greek lexicon

The [Translators Brief lexicon of Extended Strongs for Greek](https://stepbible.github.io/STEPBible-Data/) is provided by Tyndale House, Cambridge and STEPBible.org under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Based principally on Abbott-Smith with additions documented by STEP. BibleMap removes HTML markup, normalizes Strong-number padding and groups STEP rows under their original eStrong number. Every row survives ambiguous joins. Definitions and examples describe lexical possibilities. A matching identifier alone cannot determine the sense of an occurrence.

## Cross-references

[OpenBible.info Bible Cross References](https://www.openbible.info/labs/cross-references/) are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Most references derive from the Treasury of Scripture Knowledge. The December 7, 2026 download contains directed references and signed vote totals. No quoted ESV text is included.

BibleMap maps the original English coordinates to the available Greek passages using the source’s correspondence for OT and the MACULA SBLGNT coordinates for NT. An explicit combined coordinate can represent several English verses. Records with missing or ambiguous endpoints are omitted and counted in `coverage.json`. A range retains its original start and end. Both endpoints must resolve uniquely. A range opens at its start and is indexed there for incoming navigation. No assertion is added for individual interior verses. Votes measure user feedback. The dataset supplies no classification as quotation, allusion or echo.

## Derived indexes

BibleMap generates chapter shards, spelling indexes, exact-lemma Open LXX sense indexes and directed book-pair counts. The book overview counts each mapped source record once. A normalized spelling can represent different original lexical analyses. Open LXX sense comparisons use the source lemma and its local sense label together. No source endorsement is implied.

## Rebuild

With Python 3.9 or newer, run `python3 scripts/fetch_data.py` from the checkout to acquire or verify `data/raw/`. Then run `npm run data` (or `python3 scripts/build_data.py`). The build runs offline and verifies every pinned input before reading it. The MACULA and STEP URLs address specific Git revisions. Open LXX and OpenBible publish at moving URLs. If either provider replaces its snapshot, restore the exact archived bytes identified by SHA-256 in the lock, or explicitly qualify a new edition and update the lock. The fetcher refuses replacements with different hashes.

The static output includes `data/coverage.json` with per-book annotation counts, missing books, unresolved English endpoints, unmatched Strong identifiers and counts for excluded cross-reference rows. It also includes `data/notices/` with source notices, the source lock and the original Swete transcription provenance.
