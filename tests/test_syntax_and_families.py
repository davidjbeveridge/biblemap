"""Verify NT syntax shards and word-family shards against pinned sources."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_data import OUT, bucket, normalize


class SyntaxAndWordFamiliesTest(unittest.TestCase):
    def test_nt_syntax_coverage_and_cross_verse_sentences(self):
        syntax_files = list((OUT / 'syntax').glob('*/*.json'))
        self.assertEqual(len(syntax_files), 260)
        total_tokens = 0
        for p in syntax_files:
            self.assertLess(p.stat().st_size, 8 << 20)
            data = json.loads(p.read_text(encoding='utf-8'))
            self.assertEqual(data['source'], 'macula-sblgnt')
            total_tokens += len(data['tokens'])
            for e in data['edges']:
                self.assertTrue(e['source'] in data['tokens'] or e['source'] in data['externalTargets'])
                self.assertTrue(e['target'] in data['tokens'] or e['target'] in data['externalTargets'])
        self.assertEqual(total_tokens, 137741)

        phm = json.loads((OUT / 'syntax/sbl-PHM/1.json').read_text(encoding='utf-8'))
        first_sent = phm['sentences'][0]
        self.assertEqual(first_sent['passageIds'], ['sbl:PHM.1.1', 'sbl:PHM.1.2'])

        eph = json.loads((OUT / 'syntax/sbl-EPH/1.json').read_text(encoding='utf-8'))
        eph_3 = next(s for s in eph['sentences'] if 'sbl:EPH.1.3' in s['passageIds'])
        self.assertEqual(eph_3['passageIds'], ['sbl:EPH.1.3', 'sbl:EPH.1.4', 'sbl:EPH.1.5', 'sbl:EPH.1.6'])
        eph_15 = next(s for s in eph['sentences'] if 'sbl:EPH.1.15' in s['passageIds'])
        self.assertEqual(eph_15['passageIds'], ['sbl:EPH.1.15', 'sbl:EPH.1.16', 'sbl:EPH.1.17', 'sbl:EPH.1.18', 'sbl:EPH.1.19'])

    def test_word_families_and_guardrails(self):
        wf_files = list((OUT / 'word-families').glob('*.json'))
        self.assertEqual(len(wf_files), 128)

        def get_wf(lemma):
            nk = normalize(lemma)
            return json.loads((OUT / f'word-families/{bucket(nk)}.json').read_text(encoding='utf-8')).get(nk)

        parakaleo = get_wf('παρακαλέω')
        self.assertIsNotNone(parakaleo)
        self.assertEqual(parakaleo['roots'], ['καλέω'])
        self.assertIn('παρά-', parakaleo['prefixes'])
        self.assertIn('ἐκκλησία', parakaleo['cognates'])

        abares = get_wf('ἀβαρής')
        self.assertIsNotNone(abares)
        self.assertIn('ἀ- priv.', abares['prefixes'])
        self.assertEqual(abares['parents'], ['βάρος'])

        agathopoios = get_wf('ἀγαθοποιός')
        self.assertIsNotNone(agathopoios)
        self.assertEqual(agathopoios['roots'], ['ἀγαθός', 'ποιέω'])


if __name__ == '__main__':
    unittest.main()
