// Ensure excluded MARBLE fields (ln, domain) and mandarin never leak into syntax, word-family, or Neo4j outputs.
import assert from 'node:assert/strict';
import test from 'node:test';
import { open, readdir, readFile } from 'node:fs/promises';

const EXCLUDED_KEYS = new Set(['ln', 'domain', 'mandarin']);

test('syntax shards omit excluded MARBLE and mandarin attributes', async () => {
  const syntaxRoot = new URL('../public/data/syntax/', import.meta.url);
  const dirs = await readdir(syntaxRoot);
  assert.equal(dirs.length, 27);
  for (const dir of dirs) {
    const dirUrl = new URL(dir + '/', syntaxRoot);
    const files = await readdir(dirUrl);
    for (const file of files) {
      const data = JSON.parse(await readFile(new URL(file, dirUrl), 'utf8'));
      for (const tok of Object.values(data.tokens)) {
        for (const k of Object.keys(tok)) {
          assert.ok(!EXCLUDED_KEYS.has(k), `Excluded key ${k} in ${dir}/${file}`);
        }
      }
      for (const grp of Object.values(data.groups)) {
        for (const k of Object.keys(grp)) {
          assert.ok(!EXCLUDED_KEYS.has(k), `Excluded key ${k} in ${dir}/${file}`);
        }
      }
    }
  }
});

test('word-family shards and Neo4j CSV headers omit excluded MARBLE and mandarin attributes', async () => {
  const wfRoot = new URL('../public/data/word-families/', import.meta.url);
  const files = await readdir(wfRoot);
  assert.equal(files.length, 128);
  for (const file of files) {
    const data = JSON.parse(await readFile(new URL(file, wfRoot), 'utf8'));
    for (const entry of Object.values(data)) {
      for (const k of Object.keys(entry)) {
        assert.ok(!EXCLUDED_KEYS.has(k), `Excluded key ${k} in word-families/${file}`);
      }
    }
  }

  const neoRoot = new URL('../exports/neo4j/', import.meta.url);
  const csvFiles = (await readdir(neoRoot)).filter(f => f.endsWith('.csv'));
  assert.equal(csvFiles.length, 19);
  for (const file of csvFiles) {
    const fh = await open(new URL(file, neoRoot));
    try {
      const { value } = await fh.readLines()[Symbol.asyncIterator]().next();
      const cols = value.split(',');
      for (const col of cols) {
        assert.ok(!EXCLUDED_KEYS.has(col.split(':')[0]), `Excluded Neo4j column ${col} in ${file}`);
      }
    } finally {
      await fh.close();
    }
  }
});
