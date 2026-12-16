"""Verify Neo4j bulk export CSVs, headers, counts, and 100% referential integrity."""
import csv
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NEO4J = ROOT / 'exports/neo4j'


class Neo4jExportTest(unittest.TestCase):
    def test_headers_counts_and_referential_integrity(self):
        self.assertTrue(NEO4J.is_dir(), 'Run `npm run export:neo4j` before running tests.')
        node_files = [
            ('nodes_books.csv', 67),
            ('nodes_passages.csv', 31910),
            ('nodes_sentences.csv', 8010),
            ('nodes_word_groups.csv', 101170),
            ('nodes_tokens.csv', 625667),
            ('nodes_lemmas.csv', 13146),
        ]
        node_ids = set()
        for fname, expected_rows in node_files:
            path = NEO4J / fname
            self.assertTrue(path.is_file(), fname)
            with path.open(encoding='utf-8', newline='') as f:
                r = csv.reader(f)
                header = next(r)
                self.assertTrue(header[0].endswith(':ID'), f'{fname}: {header[0]}')
                self.assertEqual(header[-1], ':LABEL', f'{fname}: {header[-1]}')
                count = 0
                for row in r:
                    self.assertEqual(len(row), len(header), fname)
                    nid = row[0]
                    self.assertNotIn(nid, node_ids, f'Duplicate global ID {nid} in {fname}')
                    node_ids.add(nid)
                    count += 1
                self.assertEqual(count, expected_rows, fname)

        rel_files = [
            'rels_in_book.csv', 'rels_next_passage.csv', 'rels_in_passage.csv', 'rels_next_token.csv',
            'rels_instance_of.csv', 'rels_in_sentence.csv', 'rels_syntax_parent.csv', 'rels_syntax_dep.csv',
            'rels_semantic_frame.csv', 'rels_coreference.csv', 'rels_word_family.csv', 'rels_cross_ref.csv',
            'rels_literary.csv',
        ]
        for fname in rel_files:
            path = NEO4J / fname
            self.assertTrue(path.is_file(), fname)
            with path.open(encoding='utf-8', newline='') as f:
                r = csv.reader(f)
                header = next(r)
                self.assertEqual(header[0], ':START_ID', fname)
                self.assertEqual(header[1], ':END_ID', fname)
                self.assertEqual(header[-1], ':TYPE', fname)
                count = 0
                for row in r:
                    self.assertEqual(len(row), len(header), fname)
                    self.assertIn(row[0], node_ids, f'{fname} missing START_ID {row[0]}')
                    self.assertIn(row[1], node_ids, f'{fname} missing END_ID {row[1]}')
                    count += 1
                self.assertGreater(count, 0, fname)

        for support in ('import.sh', 'schema.cypher', 'README.md'):
            self.assertTrue((NEO4J / support).is_file(), support)


if __name__ == '__main__':
    unittest.main()
