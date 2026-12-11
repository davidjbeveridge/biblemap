"""Read the publisher's BSB text without rewriting its verse wording or punctuation.

The chapter reader preserves BSB's own NT inventory. Passage companions refer back
to it and handle evidenced boundary differences in the pinned MACULA SBLGNT file.
The common-coordinate default is a reference lookup, not a token-level alignment.
"""
import re
from collections import defaultdict
from pathlib import Path


# These are reference relationships between the two pinned editions. The full
# English chapter never consults this table. Greek examples appear in the tests.
REFERENCE_CHANGES = {
    ('ACT',19,'40'): (('40','41'), 'The SBLGNT passage includes the assembly’s dismissal, which the BSB numbers as verse 41.'),
    ('2CO',13,'12'): (('12','13'), 'The BSB numbers the greeting from all the saints as verse 13.'),
    ('2CO',13,'13'): (('14',), 'The closing benediction is verse 13 in SBLGNT and verse 14 in the BSB.'),
}
# One intact source verse contains two Greek passages. Each boundary is an
# exact sentence in the locked BSB resource. Unexpected wording fails closed.
SPLIT_VERSES = (
    ('3JN',1,'14','15','Peace to you.'),
    ('REV',12,'17','18','And the dragon stood on the shore of the sea.'),
)


class BereanNT:
    def __init__(self, names, rows):
        self.names = dict(names)
        self.rows = rows
        self.chapters = defaultdict(list)
        for (code,ch,v), text in rows.items():
            if text:
                self.chapters[code,ch].append({'verse':v,'text':text})
        self.splits = {}
        for code,ch,first,second,marker in SPLIT_VERSES:
            text = rows[code,ch,first]
            seam = ' '+marker
            if text.count(seam) != 1:
                raise ValueError(f'Pinned BSB sentence boundary changed at {self.label((code,ch,first))}')
            left,_,rest = text.partition(seam)
            self.splits[code,ch,first] = (first,left)
            self.splits[code,ch,second] = (first,marker+rest)
            if left+' '+marker+rest != text:
                raise ValueError('BSB excerpt reconstruction failed')

    @classmethod
    def load(cls, path, names):
        """names is {Macula book code: full printed English book name} for the 27 NT books."""
        by_name = {name:code for code,name in names.items()}
        if len(by_name)!=27 or len(names)!=27 or by_name.get('Matthew')!='MAT':
            raise ValueError('Expected 27 distinct NT book names')
        rows = {}
        started = False
        found_books = set()
        with Path(path).open(encoding='utf-8-sig', newline='') as f:
            for line in f:
                if line.rstrip('\r\n')=='Verse\tBerean Standard Bible':
                    break
            else:
                raise ValueError('Missing BSB verse header')
            for line in f:
                coordinate,text = line.rstrip('\r\n').split('\t')
                match = re.fullmatch(r'(.+) ([1-9][0-9]*):([1-9][0-9]*)',coordinate)
                if not match:
                    raise ValueError(f'Unexpected BSB reference {coordinate!r}')
                name,ch,v = match.groups()
                if name not in by_name:
                    if started:
                        raise ValueError(f'Unknown book within BSB NT: {name}')
                    continue
                started = True
                code = by_name[name]
                found_books.add(code)
                key = code,int(ch),v
                if key in rows:
                    raise ValueError(f'Repeated BSB verse {coordinate}')
                rows[key] = text
        if found_books!=set(names):
            raise ValueError('Incomplete BSB NT book inventory')
        return cls(names, rows)

    def label(self, key):
        code,ch,v = key
        return f'{self.names[code]} {ch}:{v}'

    def chapter(self, code, chapter):
        """Full BSB chapter, using only nonempty publisher rows and original order."""
        key = code,int(chapter)
        if key not in self.chapters:
            raise KeyError(f'Unknown BSB chapter {key}')
        return {'source':'bsb','verses':self.chapters[key]}

    def companion(self, code, chapter, verse):
        """Fields for the Greek passage record; original English labels for display."""
        key = code,int(chapter),str(verse)
        if key in self.splits:
            source_verse,text = self.splits[key]
            source_ref = self.label((code,key[1],source_verse))
            return {'english':text,'englishTranslationRefs':[source_ref],
                    'englishTranslationNote':f'Excerpt from {source_ref}. The BSB combines two SBLGNT passages in this verse.'}
        if key in REFERENCE_CHANGES:
            refs,note = REFERENCE_CHANGES[key]
            source_keys = [(code,key[1],v) for v in refs]
            return {'english':' '.join(self.rows[k] for k in source_keys),
                    'englishTranslationRefs':[self.label(k) for k in source_keys],
                    'englishTranslationNote':note}
        text = self.rows.get(key,'')
        if text:
            return {'english':text,'englishTranslationRefs':[self.label(key)]}
        return {'english':'','englishTranslationRefs':[],
                'englishTranslationNote':f'The BSB has no verse text at {self.label(key)}.'}

    def report(self, native_ids):
        """Report English availability separately from Greek text/analysis coverage."""
        native = set()
        for pid in native_ids:
            if not pid.startswith('sbl:'):
                continue
            code,ch,v = pid[4:].split('.')
            native.add((code,int(ch),v))
        assigned,unmatched,adjusted = set(),[],[]
        for key in sorted(native):
            record = self.companion(*key)
            assigned.update(record['englishTranslationRefs'])
            if not record['english']:
                unmatched.append('sbl:%s.%d.%s'%key)
            elif 'englishTranslationNote' in record:
                adjusted.append({'passage':'sbl:%s.%d.%s'%key,'bsbRefs':record['englishTranslationRefs']})
        available = {self.label(k) for k,v in self.rows.items() if v}
        return {'source':'bsb','books':len(self.names),'chapters':len(self.chapters),
                'publisherVerseRows':len(self.rows),'nonemptyVerses':len(available),
                'emptyPublisherRows':[self.label(k) for k,v in self.rows.items() if not v],
                'greekPassages':len(native),'greekWithEnglish':len(native)-len(unmatched),
                'greekWithoutEnglish':unmatched,'adjustedBoundaries':adjusted,
                'englishWithoutGreekCompanion':sorted(available-assigned)}
