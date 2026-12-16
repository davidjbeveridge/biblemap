"""Build static, source-qualified BibleMap data. Run with Python 3.9+ (stdlib only)."""
import csv
import io
import json
import re
import shutil
import sqlite3
import unicodedata
import zipfile
from collections import Counter, defaultdict
from functools import lru_cache
from html.parser import HTMLParser
from itertools import groupby
from pathlib import Path

from fetch_data import LOCK, RAW, ROOT, sha, verify
from english_translation import BereanNT
from literary_sources import build_literary_references
from syntax_builder import build_syntax
from word_family_builder import build_word_families

OUT = ROOT / 'public/data'
MACULA_FIELDS = ('ref', 'text', 'after', 'lemma', 'morph', 'gloss', 'english', 'strong')
# Book-name translation only. All OT verse coordinates come from verses.english_ref.
OT_OSIS = dict(zip(
    'genesis exodus leviticus numbers deuteronomy joshua judges ruth 1-samuel 2-samuel 1-kings 2-kings 1-chronicles 2-chronicles ezra nehemiah esther job psalm proverbs ecclesiastes song-of-solomon isaiah jeremiah lamentations ezekiel daniel hosea joel amos obadiah jonah micah nahum habakkuk zephaniah haggai zechariah malachi wis pssol'.split(),
    'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Wis PssSol'.split()))
NT = {a: (b, c.replace('_', ' ')) for a, b, c in (s.split() for s in """
MAT Matt Matthew
MRK Mark Mark
LUK Luke Luke
JHN John John
ACT Acts Acts
ROM Rom Romans
1CO 1Cor 1_Corinthians
2CO 2Cor 2_Corinthians
GAL Gal Galatians
EPH Eph Ephesians
PHP Phil Philippians
COL Col Colossians
1TH 1Thess 1_Thessalonians
2TH 2Thess 2_Thessalonians
1TI 1Tim 1_Timothy
2TI 2Tim 2_Timothy
TIT Titus Titus
PHM Phlm Philemon
HEB Heb Hebrews
JAS Jas James
1PE 1Pet 1_Peter
2PE 2Pet 2_Peter
1JN 1John 1_John
2JN 2John 2_John
3JN 3John 3_John
JUD Jude Jude
REV Rev Revelation
""".strip().splitlines())}


@lru_cache(maxsize=32768)
def normalize(word):
    return ''.join(c for c in unicodedata.normalize('NFD', word) if not unicodedata.category(c).startswith('M')).lower().replace('ς', 'σ')


@lru_cache(maxsize=65536)
def bucket(key):
    h = 2166136261
    for b in key.encode():
        h = ((h ^ b) * 16777619) & 0xffffffff
    return h % 128


def strong_id(value):
    if not value:
        return ''
    parts = value.split('+')
    if not all(re.fullmatch(r'G?[0-9]+', p) for p in parts):
        raise ValueError(f'Unexpected Strong identifier {value!r}')
    return '+'.join('G' + str(int(p.lstrip('G'))) for p in parts)


def write(path, data):
    path = OUT / path
    path.parent.mkdir(parents=True, exist_ok=True)
    # Each shard is published as a complete file even when the app is running during a rebuild.
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    temp.replace(path)


def shards(folder, entries):
    bins = [{} for _ in range(128)]
    for key in sorted(entries):
        bins[bucket(key)][key] = entries[key]
    for i, data in enumerate(bins):
        write(f'{folder}/{i}.json', data)


class Plain(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ('br', 'p', 'li'):
            self.parts.append(' ')

    def handle_data(self, text):
        self.parts.append(text)


def plain(value):
    parser = Plain()
    parser.feed(value)
    parser.close()
    return ' '.join(''.join(parser.parts).split())


def lexicon():
    entries = defaultdict(list)
    with (RAW / 'lexicon.tsv').open(encoding='utf-8-sig') as f:
        for row in csv.reader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            if not row or not re.fullmatch(r'G\d+', row[0]):
                continue
            estrong, dstrong, _, lemma, _, _, gloss, definition = row
            # A single eStrong can denote several STEP dStrong entries. Retain each row.
            entries[strong_id(estrong)].append(dict(id='step:' + dstrong.split()[0], lemma=plain(lemma),
                                                     gloss=plain(gloss), definition=plain(definition)))
    return entries


def mapping_keys(osis, chapter, verse):
    """Whole declared coordinate plus the explicit components of a combined coordinate.
    A lettered addition is never inferred to represent its entire parent verse.
    """
    prefix = f'{osis}.{chapter}.'
    yield prefix + verse
    if '-' not in verse and ',' not in verse:
        return
    for part in verse.split(','):
        m = re.fullmatch(r'(\d+)-(\d+)', part)
        if m:
            for n in range(int(m[1]), int(m[2]) + 1):
                yield prefix + str(n)
        elif re.fullmatch(r'\d+[a-z]*', part):
            yield prefix + part
        elif m := re.fullmatch(r'(\d+[a-z]+)-(\d+)', part):
            yield prefix + m[1]
            for n in range(int(re.match(r'\d+', m[1])[0]) + 1, int(m[2]) + 1):
                yield prefix + str(n)
        else:
            raise ValueError('Unrecognized combined verse ' + verse)


class Corpus:
    def __init__(self):
        self.bsb = BereanNT.load(RAW / 'bsb.txt', {code: name for code, (_, name) in NT.items()})
        self.books = []
        self.missing = []
        self.coverage = {}
        self.lemmas = defaultdict(list)
        self.displays = {}
        self.senses = defaultdict(lambda: defaultdict(list))
        self.resolve = defaultdict(list)
        self.strong_counts = Counter()
        self.revised_lemmas = 0

    def map(self, key, pid):
        if pid not in self.resolve[key]:
            self.resolve[key].append(pid)

    def add_book(self, bid, name, source, extra, aliases, osis, passages):
        # Several books have chapters interleaved in printed order. Preserve order
        # inside each chapter, even when verse numbers are non-monotonic.
        chapters = defaultdict(list)
        stats = Counter(dict(tokens=0, lemma=0, morphology=0, contextualGloss=0, alternativeGloss=0, sense=0, strong=0,
                             passages=0, englishReference=0, passageEnglish=0))
        for p in passages:
            stats['passages'] += 1
            stats['englishReference'] += bool(p['englishRef'])
            stats['passageEnglish'] += bool(p['english'])
            chapters[p['chapter']].append(p)
            for i, t in enumerate(p['tokens']):
                stats['tokens'] += 1
                for field, idx in [('lemma',1),('morphology',2),('contextualGloss',3),('alternativeGloss',4),('strong',5),('sense',6)]:
                    stats[field] += bool(t[idx])
                if t[1]:
                    key = normalize(t[1])
                    loc = [p['id'], i]
                    self.lemmas[key].append(loc)
                    self.displays.setdefault(key, t[1])
                    if t[6]:
                        self.senses[t[1]][t[6]].append(loc)
                if t[5]:
                    self.strong_counts[t[5]] += 1
        if not chapters:
            self.missing.append(name)
            return
        for chapter, ps in chapters.items():
            content = dict(passages=ps)
            if source == 'macula':
                content['englishTranslation'] = self.bsb.chapter(bid.removeprefix('sbl:'), chapter)
            write(Path('chapters') / bid.replace(':','-') / f'{chapter}.json', content)
        self.books.append(dict(id=bid,name=name,testament='OT' if source=='openlxx' else 'NT',source=source,
                               chapters=sorted(chapters),passages=stats['passages'],tokens=stats['tokens'],extra=extra,
                               osis=sorted(osis),aliases=sorted(set(aliases))))
        self.coverage[bid] = dict(stats)

    def openlxx(self, db):
        db.row_factory = sqlite3.Row
        for book in db.execute("SELECT * FROM books WHERE testament='OT' ORDER BY ord"):
            native, name = book['id'], book['english']
            bid = 'lxx:' + native
            osis, aliases, ps = set(), {native,book['slug'],book['greek'],name}, []
            words = defaultdict(list)
            # word_english resolves an explicit translation lemma override and joins
            # every aligned English segment, including continuations and multiword spans.
            for row in db.execute("""SELECT w.ref,w.n,w.pre,w.word,e.lemma,w.lemma base,w.morph,e.english,w.strong,e.sense,w.post
                   FROM words w JOIN word_english e USING(ref,n) WHERE w.book=? ORDER BY w.ref,w.n""",(native,)):
                assert row['n'] == len(words[row['ref']]) + 1
                revised = row['base'] != row['lemma']
                self.revised_lemmas += revised
                words[row['ref']].append([(row['pre'] or '')+row['word'],row['lemma'] or '',row['morph'] or '',
                                          row['english'] or '', '', '' if revised else strong_id(row['strong']),
                                          row['sense'] or '', row['post'] or ''])
            for v in db.execute("""SELECT v.*,t.text english FROM verses v LEFT JOIN translation t ON t.ref=v.ref
                                    AND t.layer='literal' WHERE v.book=? ORDER BY v.id""", (native,)):
                pid = 'lxx:' + v['ref']
                en = v['english_ref']
                if en:
                    slug, ch, verse = en.split('.')
                    osis.add(OT_OSIS[slug])
                    aliases.add(slug.replace('-', ' '))
                    for key in mapping_keys(OT_OSIS[slug], ch, verse):
                        self.map(key,pid)
                ps.append(dict(id=pid,book=bid,chapter=v['chapter'],verse=v['verse'],label=f"{name} {v['chapter']}:{v['verse']}",
                               greek=v['printed'] or v['greek'],english=v['english'] or '',englishRef=en,sweteRef=v['swete_ref'],
                               tokens=words.pop(v['ref']),source='openlxx'))
            assert not words
            self.add_book(bid,name,'openlxx',bool(book['deuterocanonical']),aliases,osis,ps)

    def macula(self):
        with (RAW / 'macula.tsv').open(encoding='utf-8', newline='') as f:
            reader = csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE)
            assert set(MACULA_FIELDS) <= set(reader.fieldnames)
            rows = ({k:r[k] for k in MACULA_FIELDS} for r in reader)
            for code, book_rows in groupby(rows,key=lambda r:r['ref'].split()[0]):
                osis, name = NT[code]
                bid = 'sbl:' + code
                ps = []
                for ref, token_rows in groupby(book_rows,key=lambda r:r['ref'].split('!')[0]):
                    _, coordinates = ref.split()
                    ch, verse = coordinates.split(':')
                    pid = f'{bid}.{ch}.{verse}'
                    ext = f'{osis}.{ch}.{verse}'
                    self.map(ext,pid)
                    tokens = []
                    for i,r in enumerate(token_rows,1):
                        assert r['ref'] == ref+'!'+str(i)
                        tokens.append([r['text'],r['lemma'],r['morph'],r['gloss'],r['english'],strong_id(r['strong']),'',r['after']])
                    ps.append(dict(id=pid,book=bid,chapter=int(ch),verse=verse,label=f'{name} {coordinates}',source='macula',
                                   greek=' '.join(t[0]+t[7].rstrip() for t in tokens),englishSource='bsb',
                                   **self.bsb.companion(code,int(ch),verse),englishRef=ext,tokens=tokens))
                self.add_book(bid,name,'macula',False,[code,name,osis],[osis],ps)

    def crosses(self):
        refs, overview, skipped, counts = defaultdict(list), Counter(), Counter(), Counter()
        with zipfile.ZipFile(RAW / 'crossrefs.zip') as z, z.open('cross_references.txt') as raw:
            reader = csv.reader(io.TextIOWrapper(raw, encoding='utf-8'),delimiter='\t')
            header = next(reader)
            assert header[:3] == ['From Verse','To Verse','Votes']
            for s,t,v in reader:
                counts['inputRows'] += 1
                source, *sends = s.split('-')
                target, *tends = t.split('-')
                assert len(sends)<=1 and len(tends)<=1
                if tends or sends: counts['rangeRows'] += 1
                missing = [key for key in (source,*sends,target,*tends) if len(self.resolve.get(key,[])) != 1]
                if missing:
                    counts['unresolvedRows'] += 1
                    skipped.update(set(missing))
                    continue
                a,b = self.resolve[source][0],self.resolve[target][0]
                row = dict(sourceRef=s,targetRef=t,votes=int(v))
                refs[a].append(dict(target=b,**row,direction='outgoing'))
                refs[b].append(dict(target=a,**row,direction='incoming'))
                overview[(a.split('.')[0], b.split('.')[0])] += 1
                counts['mappedRows'] += 1
                if sends or tends: counts['mappedRangeRows'] += 1
        shards('references',refs)
        write('overview.json',[dict(source=a,target=b,count=n) for (a,b),n in sorted(overview.items())])
        counts['unresolvedEndpoints'] = len(skipped)
        return dict(counts),dict(sorted(skipped.items()))


def main():
    lock = json.loads(LOCK.read_text())
    for name, spec in lock['files'].items():
        verify(RAW / name, spec)
    corpus = Corpus()
    with sqlite3.connect(f'file:{RAW / "openlxx.sqlite"}?mode=ro',uri=True) as db:
        corpus.openlxx(db)
        source = db.execute("SELECT readme FROM sources WHERE name='swete'").fetchone()[0]
        (OUT / 'notices').mkdir(exist_ok=True)
        (OUT / 'notices/swete-transcription.md').write_text(source,encoding='utf-8')
    corpus.macula()
    print('Writing corpus indexes',flush=True)
    entries = lexicon()
    shards('lexicon',entries)
    shards('resolve',corpus.resolve)
    shards('lemmas',corpus.lemmas)
    shards('senses',corpus.senses)
    write('lemma-directory.json',[[k,corpus.displays[k],len(v)] for k,v in sorted(corpus.lemmas.items())])
    counts, skipped = corpus.crosses()
    literary, literary_coverage = build_literary_references(RAW, corpus.resolve)
    shards('literary-references', literary)
    print('Building NT syntax and word-family shards',flush=True)
    syntax_coverage = build_syntax(RAW, OUT, NT)
    word_family_coverage = build_word_families(RAW, OUT, corpus.lemmas, corpus.displays, bucket)
    english_coverage = corpus.bsb.report(pid for ids in corpus.resolve.values() for pid in ids)
    unmatched = {k:v for k,v in sorted(corpus.strong_counts.items()) if k not in entries}
    report = dict(englishTranslation=english_coverage,literaryReferences=literary_coverage,syntax=syntax_coverage,
                  wordFamilies=word_family_coverage,books=corpus.coverage,missingBooks=corpus.missing,crossReferences=counts,
                  unresolvedReferenceCounts=skipped,lexicon=dict(entries=sum(map(len,entries.values())),
                  keys=len(entries),ambiguousKeys=sum(len(v)>1 for v in entries.values()),unmatchedTokenCounts=unmatched,
                  revisedAnalysisLemmas=corpus.revised_lemmas))
    write('coverage.json',report)
    stats = dict(passages=sum(b['passages'] for b in corpus.books),tokens=sum(b['tokens'] for b in corpus.books),
                 lemmas=len(corpus.lemmas),crossReferences=counts['mappedRows'],literaryReferences=literary_coverage['mappedRows'],
                 sentences=syntax_coverage['sentences'],syntaxEdges=syntax_coverage['edges'],
                 wordFamilies=word_family_coverage['entries'])
    notes = [
        'The Greek Old Testament uses Open LXX’s transcription of Swete. Daniel is Old Greek with additions. Ezra and Nehemiah share one source book.',
        'The 476,092 tokens in the core OT books have a source lemma and morphology. Wisdom’s annotations are partial. Open LXX’s draft English can align one phrase to several words.',
        'Open LXX’s English reference map is the authority for OT joins, including shifted Psalm numbers. Some coordinates, including Psalm titles, have no English counterpart. Verse correspondences are source claims and have not been independently verified.',
        'The NT Greek is the SBL Greek New Testament through MACULA. Continuous English is the independent Berean Standard Bible (public domain); token glosses remain Berean and Cherith. No NT sense classification is included.',
        f"NT sentence syntax trees cover {syntax_coverage['sentences']:,} sentences ({syntax_coverage['crossVerseSentences']:,} spanning multiple verses) and {syntax_coverage['edges']:,} syntactic, frame, and coreference links from MACULA SBLGNT (CC BY 4.0). Open LXX provides token morphology without sentence syntax trees.",
        f"Word-family and derivational records cover {word_family_coverage['corpusLemmasCovered']:,} of {word_family_coverage['corpusLemmasTotal']:,} corpus lemmas using MorphGNT (CC BY-SA 3.0) and Abbott-Smith (public domain). Shared roots and affixes show word-formation kinship, not identical contextual meaning.",
        f"The BSB English reader preserves {english_coverage['nonemptyVerses']:,} nonempty verses across 27 books and 260 chapters. {english_coverage['greekWithEnglish']:,} of {english_coverage['greekPassages']:,} Greek passages have English companions. Seven boundary adjustments retain original BSB references. The BSB leaves Romans 16:24 blank; Romans 16:25–27 are present in the English chapter but absent from the pinned MACULA Greek inventory.",
        f"{literary_coverage['mappedRows']:,} attributed UBS quotation parallels are included from one-to-one cross-testament groups. {literary_coverage['multiMemberGroupsExcluded']} multi-member groups are excluded because membership does not establish each possible pair. No allusion or echo classifications are supplied. OpenBible links remain unclassified. UBS BHS/Greek coordinates are converted using pinned SIL versification tables; full source ranges are retained, with navigation at the start only.",
        'Lexical search groups occurrences by accent-insensitive spelling across sources. A spelling match does not establish a shared lexical identity or sense. Open LXX sense names belong to their exact source lemma.',
        f"{counts['mappedRows']:,} of {counts['inputRows']:,} OpenBible rows have uniquely mapped endpoints. {counts['unresolvedRows']:,} rows are omitted. Ranges retain both original endpoints. Navigation and incoming lookup use the range start only.",
        f"STEP’s brief lexicon includes {report['lexicon']['entries']:,} rows. {report['lexicon']['ambiguousKeys']:,} Strong’s identifiers return multiple entries. Missing and compound identifiers are left unmatched.",
    ]
    for key in ('lxx:wis','lxx:pssol'):
        row = corpus.coverage[key]
        notes.append(f"{next(b['name'] for b in corpus.books if b['id']==key)} has {row['passages']:,} passages, {row['tokens']:,} tokens, {row['lemma']:,} lemma annotations and {row['morphology']:,} morphology annotations.")
    for name in ('macula.md','openlxx-CC0.txt','sblgnt.txt','bsb.md','UBS-CC-BY-SA-4.0.md','UBS-adaptation.md','SIL-MIT.txt','morphgnt-CC-BY-SA-3.0.md','abbott-smith-PD.md'):
        shutil.copyfile(ROOT / 'data/licenses' / name,OUT / 'notices' / name)
    shutil.copyfile(ROOT/'ATTRIBUTION.md',OUT/'notices/ATTRIBUTION.md')
    shutil.copyfile(LOCK,OUT/'notices/source-lock.json')
    dataset = 'biblemap-v1-' + sha(LOCK)[:10] + '-' + sha(Path(__file__))[:10] + '-' + sha(ROOT/'scripts/english_translation.py')[:8] + '-' + sha(ROOT/'scripts/literary_sources.py')[:8] + '-' + sha(ROOT/'scripts/syntax_builder.py')[:8] + '-' + sha(ROOT/'scripts/word_family_builder.py')[:8]
    write('manifest.json',dict(version=1,dataset=dataset,books=corpus.books,sources=lock['sources'],
                               stats=stats,missingBooks=corpus.missing,coverage=notes))
    files = list(OUT.rglob('*.*'))
    assert len(files)<20000 and max(p.stat().st_size for p in files)<8<<20
    print(json.dumps(dict(**stats,**counts,files=len(files),bytes=sum(p.stat().st_size for p in files),dataset=dataset)))


if __name__ == '__main__':
    main()
