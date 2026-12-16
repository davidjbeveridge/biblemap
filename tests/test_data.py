"""Full-corpus checks run against the installed, locked source files and generated data."""
import csv
import json
import sqlite3
import sys
import unittest
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_data import MACULA_FIELDS, OUT, RAW, bucket, mapping_keys, normalize
from fetch_data import LOCK, verify


def read(name):
    return json.loads((OUT / name).read_text())


def shard(folder, key):
    return read(f'{folder}/{bucket(key)}.json').get(key, [])


def passage(pid):
    book,ch,_ = pid.split('.')
    return next(p for p in read(f"chapters/{book.replace(':','-')}/{ch}.json")['passages'] if p['id']==pid)


class Data(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = read('manifest.json')
        cls.coverage = read('coverage.json')
        cls.db = sqlite3.connect(f"file:{RAW/'openlxx.sqlite'}?mode=ro",uri=True)

    @classmethod
    def tearDownClass(cls):
        cls.db.close()

    def test_locked_inputs_and_mapped_field_allowlist(self):
        for name, spec in json.loads(LOCK.read_text())['files'].items():
            verify(RAW/name, spec)
        self.assertEqual(set(MACULA_FIELDS),{'ref','text','after','lemma','morph','gloss','english','strong'})
        self.assertEqual(set(s['id'] for s in self.manifest['sources']),{'openlxx','macula','step','openbible','bsb','ubs-parallels','sil-versification','morphgnt-lexicon','abbott-smith'})
        self.assertEqual(bucket('sbl:REV.1.7'),57)
        self.assertEqual(bucket('λογοσ'),127)

    def test_source_coverage(self):
        books = self.manifest['books']
        self.assertEqual(Counter(b['testament'] for b in books),{'OT':40,'NT':27})
        self.assertEqual(sum(b['tokens'] for b in books if b['testament']=='OT' and not b['extra']),476092)
        self.assertEqual(len(self.manifest['missingBooks']),15)
        self.assertEqual(self.manifest['stats']['passages'],31910)
        self.assertEqual(self.manifest['stats']['tokens'],625667)
        expected = self.db.execute("""SELECT b.id,count(w.ref),count(w.morph) FROM books b
         JOIN words w ON w.book=b.id WHERE b.testament='OT' GROUP BY b.id""")
        for native,total,morph in expected:
            row = self.coverage['books']['lxx:'+native]
            self.assertEqual((row['tokens'],row['morphology']),(total,morph))
        self.assertEqual(self.coverage['books']['lxx:wis']['lemma'],5777)
        self.assertEqual(self.coverage['books']['lxx:wis']['contextualGloss'],0)
        actual = Counter()
        with (RAW/'macula.tsv').open() as f:
            for r in csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE):
                actual['tokens'] += 1
                actual['contextualGloss'] += bool(r['gloss'])
                actual['alternativeGloss'] += bool(r['english'])
        for k,n in actual.items():
            self.assertEqual(n,sum(v[k] for b,v in self.coverage['books'].items() if b.startswith('sbl:')))

    def test_independent_source_to_posting_counts(self):
        # Count every source token independent of the generated passages and shards.
        counts = Counter()
        for lemma,n in self.db.execute("""SELECT e.lemma,count(*) FROM word_english e JOIN words w USING(ref,n)
          JOIN books b ON b.id=w.book WHERE b.testament='OT' AND e.lemma IS NOT NULL GROUP BY e.lemma"""):
            counts[normalize(lemma)] += n
        with (RAW/'macula.tsv').open() as f:
            for r in csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE):
                if r['lemma']: counts[normalize(r['lemma'])] += 1
        self.assertEqual(counts,{k:n for k,_,n in read('lemma-directory.json')})
        # Passages partition uniquely by chapter, and every indexed token can be
        # recovered by its edition-qualified passage and zero-based token address.
        by_id = {}
        for f in (OUT/'chapters').glob('*/*.json'):
            for p in json.loads(f.read_text())['passages']:
                self.assertNotIn(p['id'],by_id)
                by_id[p['id']] = [normalize(t[1]) if t[1] else None for t in p['tokens']]
        checked = 0
        for f in (OUT/'lemmas').glob('*.json'):
            for key,postings in json.loads(f.read_text()).items():
                self.assertEqual(str(bucket(key)),f.stem)
                self.assertEqual(len(postings),counts[key])
                for pid,i in postings:
                    self.assertEqual(by_id[pid][i],key)
                    by_id[pid][i] = None  # duplicate postings cannot cancel a missing one
                checked += len(postings)
        self.assertEqual(checked,sum(counts.values()))
        self.assertTrue(all(not any(words) for words in by_id.values()))

    def test_native_and_external_numbering(self):
        for en,pid in [('Ps.22.1','lxx:ps.21.2'),('Neh.1.1','lxx:2esd.11.1'),('Dan.3.24','lxx:dan.3.91'),
                       ('Exod.37.5','lxx:exod.37.4-5'),('Exod.36.34','lxx:exod.36.34,36b'),
                       ('Jer.26.1','lxx:jer.26.1'),('Rev.1.7','sbl:REV.1.7')]:
            self.assertEqual(shard('resolve',en),[pid])
        self.assertEqual(passage('lxx:jer.26.1')['sweteRef'],'33:1')
        self.assertEqual(passage('lxx:exod.37.4-5')['sweteRef'],'38:4')
        self.assertEqual(passage('lxx:prov.24.23')['sweteRef'],'24:38')
        self.assertEqual(shard('resolve','Prov.24.23'),['lxx:prov.24.23'])
        printed, words = self.db.execute("SELECT printed,greek FROM verses WHERE ref='gen.1.11'").fetchone()
        self.assertNotEqual(printed,words)
        self.assertEqual(passage('lxx:gen.1.11')['greek'],printed)
        self.assertIsNone(passage('lxx:ps.21.1')['englishRef'])
        self.assertIsNone(passage('lxx:dan.3.24')['englishRef'])
        self.assertNotIn('Exod.36.35',list(mapping_keys('Exod','36','34,36b')))

    def test_source_sense_and_lexicon(self):
        pid = 'lxx:gen.1.1'
        t = passage(pid)['tokens'][1]
        self.assertEqual(t[1:7],['ἀρχή','N-DSF','beginning','','G746','beginning'])
        self.assertIn([pid,1],shard('senses','ἀρχή')['beginning'])
        self.assertEqual(passage(pid)['tokens'][3][3:7],['God','','G3588','unrendered'])
        revised = passage('lxx:1kgdms.14.11')['tokens'][19]
        self.assertEqual((revised[1],revised[5],revised[6]),('οὗ','','where'))
        self.assertEqual({x['id'] for x in shard('lexicon','G2264')},{'step:G2264G','step:G2264H','step:G2264I'})
        self.assertTrue(all('<ref' not in e['definition'] and '<br' not in e['definition'].lower()
                            for e in shard('lexicon','G3056')))
        p = passage('sbl:REV.1.7')
        self.assertTrue(all(t[6]=='' and len(t)==8 for t in p['tokens']))
        self.assertEqual(p['englishSource'],'bsb')
        self.assertTrue(p['english'].startswith('Behold, He is coming with the clouds'))
        self.assertTrue(any(t[3] and t[4] for t in p['tokens']))

    def test_cross_reference_directions_ranges_and_counts(self):
        with zipfile.ZipFile(RAW/'crossrefs.zip') as z, z.open('cross_references.txt') as f:
            next(f)
            rows = {tuple(line.decode().strip().split('\t')) for line in f}
        refs = self.coverage['crossReferences']
        self.assertEqual(len(rows),refs['inputRows'])
        self.assertEqual(refs['mappedRows']+refs['unresolvedRows'],len(rows))
        self.assertEqual(sum(r['count'] for r in read('overview.json')),refs['mappedRows'])
        directions = Counter()
        for file in (OUT/'references').glob('*.json'):
            for pid,edges in json.loads(file.read_text()).items():
                self.assertEqual(bucket(pid),int(file.stem))
                for e in edges:
                    directions[e['direction']] += 1
                    self.assertIn((e['sourceRef'],e['targetRef'],str(e['votes'])),rows)
        self.assertEqual(directions,{'outgoing':refs['mappedRows'],'incoming':refs['mappedRows']})
        evidence = next(e for e in shard('references','lxx:gen.1.1') if e['direction']=='outgoing' and e['targetRef']=='John.1.1-John.1.3')
        self.assertEqual(evidence['target'],'sbl:JHN.1.1')
        self.assertIn(dict(evidence,target='lxx:gen.1.1',direction='incoming'),shard('references','sbl:JHN.1.1'))
        self.assertNotIn(dict(evidence,target='lxx:gen.1.1',direction='incoming'),shard('references','sbl:JHN.1.2'))
