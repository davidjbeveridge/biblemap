// Fixed witnesses from the pinned SQLite, Macula TSV and OpenBible snapshots.
// These tests read only the shipped shards, so they catch ETL field mixups.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../public/data/', import.meta.url);
const json = async path => JSON.parse(await readFile(new URL(path + '.json', root), 'utf8'));
function bucket(value) {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(value)) hash = Math.imul(hash ^ byte, 16777619);
  return (hash >>> 0) % 128;
}
const shardLookup = async (folder, key) => (await json(folder + '/' + bucket(key)))[key] ?? [];
async function passage(id) {
  const [book, ch] = id.split('.');
  const chapter = await json('chapters/' + book.replace(':','-') + '/' + ch);
  const row = chapter.passages.find(p => p.id === id);
  assert.ok(row, id);
  return row;
}

test('English numbering follows explicit alignment across Psalm, Daniel and Ezra-Nehemiah', async () => {
  for (const [key, id] of [['Ps.22.1','lxx:ps.21.2'], ['Ps.23.1','lxx:ps.22.1'],
    ['Dan.3.24','lxx:dan.3.91'], ['Neh.1.1','lxx:2esd.11.1']]) {
    assert.deepEqual(await shardLookup('resolve', key), [id], key);
  }
  for (const id of ['lxx:ps.21.1', 'lxx:ps.151.1', 'lxx:dan.3.24']) {
    assert.equal((await passage(id)).englishRef, null, id);
  }
  assert.equal((await passage('lxx:exod.37.4-5')).sweteRef, '38:4');
  // Jeremiah's source IDs already use the common order; the separately published
  // Swete reference records the reordered Greek edition's printed chapter.
  for (const [osis, stable, printed, en] of [
    ['Jer.26.1','lxx:jer.26.1','33:1','jeremiah.26.1'],
    ['Jer.31.31','lxx:jer.31.31','38:31','jeremiah.31.31']
  ]) {
    assert.deepEqual(await shardLookup('resolve',osis), [stable]);
    const p = await passage(stable);
    assert.equal(p.sweteRef,printed);
    assert.equal(p.englishRef,en);
  }
  assert.deepEqual(await shardLookup('resolve', 'Ps.151.1'), []);
});

test('OpenBible range, direction and English Psalm numbering survive the graph join', async () => {
  const seed = 'sbl:REV.1.7';
  const outgoing = await shardLookup('references', seed);
  for (const [ref, target, votes] of [['Rev.14.14-Rev.14.16','sbl:REV.14.14',9], ['Ps.22.16','lxx:ps.21.17',16]]) {
    const edge = outgoing.find(e => e.targetRef === ref && e.sourceRef === 'Rev.1.7' && e.direction === 'outgoing');
    assert.ok(edge, ref);
    assert.equal(edge.target, target);
    assert.equal(edge.votes, votes);
    const incoming = await shardLookup('references', target);
    assert.ok(incoming.some(e => e.target === seed && e.sourceRef === 'Rev.1.7' && e.targetRef === ref && e.direction === 'incoming'), ref);
  }
});

test('contextual gloss, linked segment, sense and Strong ID retain separate provenance', async () => {
  const printed = await passage('lxx:gen.1.12');
  assert.ok(printed.greek.includes('καθ᾽'), 'retain the printed elision U+1FBD');
  assert.ok(printed.tokens.some(t => t[0] === 'καθ’'), 'retain the analysis elision U+2019');
  const genesis = await passage('lxx:gen.1.1');
  const article = genesis.tokens[3];
  assert.equal(article[1], 'ὁ');
  assert.equal(article[6], 'unrendered');
  assert.notEqual(article[6], article[3]);
  const saul = (await passage('lxx:1kgdms.14.11')).tokens[19];
  assert.equal(saul[1], 'οὗ');
  assert.equal(saul[6], 'where');
  assert.equal(saul[5], '', 'G3739 belongs to the source analysis for ὅς');
  const nt = (await passage('sbl:REV.1.7')).tokens[0];
  assert.equal(nt[1], 'ἰδού');
  assert.ok(new Set([nt[3], nt[4]]).has('Behold'));
  assert.equal(nt[6], '', 'Macula English is not an Open LXX sense');
});
