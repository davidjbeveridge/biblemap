"""Independent exhaustive checks of the full graph export. No sampled endpoints."""
import hashlib
import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import unittest
from collections import defaultdict
from pathlib import Path
from unicodedata import category, normalize

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT/'public/data'


def read(path):
    return json.loads(path.read_bytes())


def spelling(s):
    return ''.join(c for c in normalize('NFD',s) if not category(c).startswith('M')).lower().replace('ς','σ')


class UniverseTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.u = read(DATA/'universe.json')
        cls.m = read(DATA/'manifest.json')
        cls.nodes = cls.u['nodes']
        cls.index = {n['id']:i for i,n in enumerate(cls.nodes)}
        cls.pos = list(struct.iter_unpack('<3f',(DATA/cls.u['positionsFile']).read_bytes()))

    def test_complete_node_inventory_and_buffers(self):
        u,m,nodes,ix = self.u,self.m,self.nodes,self.index
        s = u['stats']
        self.assertEqual(u['dataset'],m['dataset'])
        self.assertEqual(s['nodes'],len(ix))
        self.assertEqual(len(nodes),len(ix))
        self.assertEqual((s['passages'],s['lemmas'],s['nodes']), (31910,13146,45056))
        self.assertEqual(s['edges'],s['lexical']+s['crossReferences']+s.get('literaryReferences',0))
        self.assertEqual(s['crossReferences'],m['stats']['crossReferences'])
        directory = read(DATA/'lemma-directory.json')
        expected = []
        for b in m['books']:
            for ch in b['chapters']:
                for p in read(DATA/'chapters'/b['id'].replace(':','-')/f'{ch}.json')['passages']:
                    expected.append(dict(id=p['id'],label=p['label'],kind='passage',book=b['id'],
                                         testament=b['testament'],extra=b['extra']))
        expected.extend(dict(id='lemma:'+key,label=l,kind='lemma') for key,l,_ in directory)
        self.assertEqual(nodes,expected)
        self.assertEqual(len(self.pos),s['nodes'])
        for field,count,stride in [('positionsFile',s['nodes'],12),('lexicalFile',s['lexical'],8),('crossReferencesFile',s['crossReferences'],8)]:
            blob = (DATA/u[field]).read_bytes()
            self.assertEqual(len(blob),count*stride)
            self.assertLess(len(blob),25*1024**2)
            self.assertIn(hashlib.sha256(blob).hexdigest()[:16],u[field])

    def test_every_classified_source_assertion_has_its_own_full_graph_edge(self):
        actual = self.u['literaryReferences']
        expected = []
        for f in (DATA/'literary-references').glob('*.json'):
            for pid,rows in read(f).items():
                expected.extend(dict(id=r['id'],source=self.index[pid],target=self.index[r['target']],kind=r['kind'])
                                for r in rows if r['direction']=='outgoing')
        self.assertEqual(actual,sorted(expected,key=lambda r:r['id']))
        self.assertEqual(len(actual),182)
        self.assertEqual({r['kind'] for r in actual},{'quotation'})

    def test_all_cross_reference_source_records_in_direction_and_order(self):
        u,ix = self.u,self.index
        expected = defaultdict(list)
        for f in (DATA/'references').glob('*.json'):
            for pid, records in read(f).items():
                expected[ix[pid]].extend(ix[r['target']] for r in records if r['direction']=='outgoing')
        pairs = struct.iter_unpack('<II',(DATA/u['crossReferencesFile']).read_bytes())
        loops,count = 0,0
        for p, targets in sorted(expected.items()):
            loops += targets.count(p)
            for q in targets:
                self.assertEqual(next(pairs),(p,q))
                count += 1
        self.assertGreater(loops,0)
        self.assertEqual(count,338856)
        self.assertIsNone(next(pairs,None))

    def test_all_distinct_lexical_pairs_against_passage_text_and_layout(self):
        u,ix,xyz = self.u,self.index,self.pos
        s = u['stats']
        # Independent scan of chapter tokens, without using the lemma posting shards.
        expected = defaultdict(set)
        for f in (DATA/'chapters').glob('*/*.json'):
            for p in read(f)['passages']:
                pid = ix[p['id']]
                for key in {spelling(t[1]) for t in p['tokens'] if t[1]}:
                    expected[ix['lemma:'+key]].add(pid)
        self.assertEqual(len(expected),s['lemmas'])
        pairs = struct.iter_unpack('<II',(DATA/u['lexicalFile']).read_bytes())
        count = 0
        for lid, passages in sorted(expected.items()):
            center = [sum(xyz[p][j] for p in passages)/len(passages) for j in range(3)]
            self.assertLess(math.dist(center,xyz[lid]),15.0001)
            for p in sorted(passages):
                self.assertEqual(next(pairs),(p,lid))
                count += 1
        self.assertEqual(count,461859)
        self.assertIsNone(next(pairs,None))

    def test_spatial_extent_and_book_metadata(self):
        u,xyz = self.u,self.pos
        self.assertEqual([b['id'] for b in self.m['books']],[b['id'] for b in u['books']])
        centers = {b['id']:b['position'] for b in u['books']}
        self.assertEqual(len(set(tuple(v) for v in centers.values())),67)
        self.assertEqual(len(set(xyz)),len(xyz))
        for n,p in zip(self.nodes,xyz):
            self.assertTrue(all(math.isfinite(c) and abs(c)<650 for c in p))
            if n['kind']=='passage':
                self.assertLess(math.dist(p,centers[n['book']]),85)
        for j in range(3):
            coordinates = [p[j] for p in xyz]
            self.assertLess(min(coordinates),-450)
            self.assertGreater(max(coordinates),450)

    def test_full_builder_reproduces_all_four_files(self):
        # Rebuild independently in a temporary directory, without changing/duplicating
        # the already verified source corpus. Includes ordering and all float bytes.
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)
            subprocess.run([sys.executable,str(ROOT/'scripts/build_universe.py'),'--output',str(dest)],
                           env={**os.environ,'PYTHONHASHSEED':'117'},check=True,capture_output=True)
            for key in ('positionsFile','crossReferencesFile','lexicalFile'):
                rel = self.u[key]
                self.assertEqual((dest/rel).read_bytes(),(DATA/rel).read_bytes())
            self.assertEqual((dest/'universe.json').read_bytes(),(DATA/'universe.json').read_bytes())
