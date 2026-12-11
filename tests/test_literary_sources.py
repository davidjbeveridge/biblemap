"""Source witnesses for UBS quotation parallels and the SIL versification bridge."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from literary_sources import build_bridge, build_literary_references

RAW = ROOT/'data/raw'


class LiteraryReferences(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.resolver = {k:v for f in (ROOT/'public/data/resolve').glob('*.json') for k,v in json.loads(f.read_bytes()).items()}
        cls.refs, cls.coverage = build_literary_references(RAW,cls.resolver)

    def test_binary_source_assertions_and_native_anchors(self):
        self.assertEqual((2193,249,67,182,0),tuple(self.coverage[k] for k in
            ('sourceGroups','mixedGroups','multiMemberGroupsExcluded','mappedRows','unmappedRows')))
        self.assertEqual(sum(map(len,self.refs.values())),364)
        self.assertEqual(self.coverage['ntVersificationExcluded'],0)
        for pid, target, original, en in [
            ('sbl:JHN.19.24', 'lxx:ps.21.19','PSA 22:19','Ps.22.18'),
            ('sbl:ACT.2.17', 'lxx:joel.2.28','JOL 3:1','Joel.2.28')]:
            row = next(r for r in self.refs[pid] if r['target']==target)
            self.assertEqual((row['direction'],row['targetRef'],row['kind']),('outgoing',original,'quotation'))
            self.assertIn(en,row['note'])
            self.assertRegex(row['url'],r'ParallelPassages\.xml#L\d+$')
            inverse=next(r for r in self.refs[target] if r['id']==row['id'])
            self.assertEqual((inverse['direction'],inverse['target']),('incoming',pid))
        # MAT 19:4 is in a four-member comparative group. Never attach four binary claims.
        self.assertFalse(any(r['id']=='ubs-parallels:2' for rows in self.refs.values() for r in rows))

    def test_sil_shift_ambiguity_and_missing_interior(self):
        bridge = build_bridge(RAW)
        for o,e in [(('PSA',22,19),'Ps.22.18'),(('JOL',3,1),'Joel.2.28'),(('ISA',9,1),'Isa.9.2'),
                    (('HOS',2,1),'Hos.1.10'),(('GEN',2,2),'Gen.2.2'),(('ACT',19,40),None)]:
            self.assertEqual(bridge(o),e)
        # HEB 10:5–7 / PSA 40:7–9. Omitting the second verse kills the assertion
        # even though both ends still have valid coordinates.
        filtered={**self.resolver,'Ps.40.7':[]}
        output,report=build_literary_references(RAW,filtered)
        self.assertTrue(any(x['targetRef']=='PSA 40:7-9' for x in report['unresolved']))
        self.assertFalse(any(x['targetRef']=='PSA 40:7-9' for x in output.get('sbl:HEB.10.5',[])))

    def test_known_nt_coordinate_exceptions_never_resolve_by_verse_number(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            for name in ('sil-english.vrs.txt','sil-original.vrs.txt'):
                (root/name).symlink_to(RAW/name)
            examples=['ACT 19:40','2CO 13:13','3JN 1:14','REV 12:17','ROM 16:24']
            xml='\n'.join(f'<Passage>\n<Verse HEB="2">GEN 1:1</Verse>\n<Verse GRK="2">{nt}</Verse>\n</Passage>' for nt in examples)
            (root/'ubs-parallel-passages.xml').write_text('<Passages>\n'+xml+'\n</Passages>')
            result,coverage=build_literary_references(root,self.resolver)
            self.assertEqual(result,{})
            self.assertEqual(coverage['ntVersificationExcluded'],len(examples))
