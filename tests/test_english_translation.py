"""Test the BSB chapter text and its edition-specific companions against both raw inputs."""
import csv
import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from build_data import NT
from english_translation import BereanNT


class EnglishNTTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.path = ROOT/'data/raw/bsb.txt'
        cls.names = {c:name for c,(_,name) in NT.items()}
        cls.english = BereanNT.load(cls.path,cls.names)
        cls.greek = {}
        with (ROOT/'data/raw/macula.tsv').open(encoding='utf-8') as f:
            for r in csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE):
                code,reference = r['ref'].split('!')[0].split()
                ch,v = reference.split(':')
                cls.greek.setdefault(f'sbl:{code}.{ch}.{v}',[]).append(r['text'])

    def test_every_published_nt_verse_survives_in_its_chapter_once(self):
        self.assertEqual(hashlib.sha256(self.path.read_bytes()).hexdigest(),
                         '2ac3af1de52d4e68261cba91d85c320b7eadc6560e830d99e591767b8ff5ca96')
        expected = []
        with self.path.open(encoding='utf-8-sig',newline='') as f:
            next(f); next(f)
            for r in csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE):
                if r['Verse'].rsplit(' ',1)[0] in self.names.values() and r['Berean Standard Bible']:
                    expected.append((r['Verse'],r['Berean Standard Bible']))
        actual = []
        for code,name in self.names.items():
            for ch in sorted(n for c,n in self.english.chapters if c==code):
                chapter = self.english.chapter(code,ch)
                self.assertEqual(chapter['source'],'bsb')
                actual.extend((f'{name} {ch}:{v["verse"]}',v['text']) for v in chapter['verses'])
        self.assertEqual(len(expected),7941)
        self.assertEqual(actual,expected)

    def test_exported_chapters_preserve_every_published_english_verse(self):
        total = 0
        for code,ch in self.english.chapters:
            output = json.loads((ROOT/f'public/data/chapters/sbl-{code}/{ch}.json').read_text())
            self.assertEqual(output['englishTranslation'], self.english.chapter(code,ch))
            total += len(output['englishTranslation']['verses'])
            for p in output['passages']:
                expected = self.english.companion(code,ch,p['verse'])
                self.assertEqual(p['englishSource'],'bsb')
                for key,value in expected.items():
                    self.assertEqual(p[key],value)
        self.assertEqual(total,7941)

    def test_boundary_mappings_have_greek_witnesses_and_original_english_labels(self):
        for pid,words,refs,last in (
            ('ACT.19.40','ἀπέλυσεν τὴν ἐκκλησίαν',['Acts 19:40','Acts 19:41'],'After he had said this, he dismissed the assembly.'),
            ('2CO.13.12','ἀσπάζονται ὑμᾶς οἱ ἅγιοι πάντες',['2 Corinthians 13:12','2 Corinthians 13:13'],'All the saints send you greetings.'),
            ('2CO.13.13','ἡ χάρις τοῦ κυρίου Ἰησοῦ Χριστοῦ',['2 Corinthians 13:14'],'be with all of you.'),
            ('3JN.1.14','στόμα πρὸς στόμα λαλήσομεν',['3 John 1:14'],'speak with you face to face.'),
            ('3JN.1.15','Εἰρήνη σοι',['3 John 1:14'],'Greet each of our friends there by name.'),
            ('REV.12.17','μαρτυρίαν Ἰησοῦ',['Revelation 12:17'],'hold to the testimony of Jesus.'),
            ('REV.12.18','ἐπὶ τὴν ἄμμον τῆς θαλάσσης',['Revelation 12:17'],'And the dragon stood on the shore of the sea.'),
        ):
            with self.subTest(pid=pid):
                p = self.english.companion(*pid.split('.'))
                self.assertIn(words,' '.join(self.greek['sbl:'+pid]))
                self.assertEqual(p['englishTranslationRefs'],refs)
                self.assertTrue(p['english'].endswith(last))
                self.assertTrue(p['englishTranslationNote'])
        for code,ch,v in [('REV',12,17),('3JN',1,14)]:
            a,b = (self.english.companion(code,ch,str(n))['english'] for n in (v,v+1))
            self.assertEqual(a+' '+b,self.english.rows[code,ch,str(v)])

    def test_unmatched_text_kept_in_original_edition(self):
        report = self.english.report(self.greek)
        self.assertEqual((report['books'],report['chapters'],report['publisherVerseRows'],report['nonemptyVerses']),
                         (27,260,7957,7941))
        self.assertEqual((report['greekPassages'],report['greekWithEnglish']), (7939,7938))
        self.assertEqual(len(report['adjustedBoundaries']),7)
        self.assertEqual(report['greekWithoutEnglish'],['sbl:ROM.16.24'])
        self.assertEqual(report['englishWithoutGreekCompanion'],['Romans 16:25','Romans 16:26','Romans 16:27'])
        self.assertIn('Romans 16:24',report['emptyPublisherRows'])
        self.assertEqual(self.english.companion('ROM',16,'24')['english'],'')
        self.assertEqual(self.english.chapter('ROM',16)['verses'][-1],
                         {'verse':'27','text':'to the only wise God be glory forever through Jesus Christ! Amen.'})
        self.assertEqual(self.english.companion('JHN',11,35),
                         {'english':'Jesus wept.','englishTranslationRefs':['John 11:35']})

    def test_pinned_boundary_rules_fail_closed_on_changed_marker(self):
        with tempfile.TemporaryDirectory() as d:
            changed = Path(d)/'bsb.txt'
            source = self.path.read_bytes()
            changed.write_bytes(source.replace(b'And the dragon stood on the shore of the sea.',b'Changed.',1))
            with self.assertRaisesRegex(ValueError,'sentence boundary changed'):
                BereanNT.load(changed,self.names)
