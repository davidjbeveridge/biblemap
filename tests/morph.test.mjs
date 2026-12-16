import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import ts from 'typescript';

const src = await readFile(new URL('../src/morph.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(src, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { decodeMorph } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('decodes verb, nominal, pronoun, and indeclinable Robinson codes into plain language', () => {
  const imp = decodeMorph('V-PAM-2P');
  assert.equal(imp.pos, 'V');
  assert.equal(imp.tense, 'Present');
  assert.equal(imp.aspect, 'imperfective');
  assert.equal(imp.voice, 'Active');
  assert.match(imp.mood, /Imperative/);
  assert.match(imp.person, /2nd person/);
  assert.equal(imp.number, 'Plural');
  assert.ok(imp.insights.some(s => s.includes('Plural "you"')));

  const aorPart = decodeMorph('V-2AAP-NSM');
  assert.equal(aorPart.tense, 'Aorist');
  assert.equal(aorPart.aspect, 'perfective');
  assert.match(aorPart.mood, /Participle/);
  assert.equal(aorPart.case, 'Nominative');
  assert.equal(aorPart.number, 'Singular');
  assert.equal(aorPart.gender, 'Masculine');

  const poss = decodeMorph('S-2SGSF');
  assert.equal(poss.pos, 'S');
  assert.match(poss.person, /2nd person/);
  assert.equal(poss.case, 'Genitive');
  assert.equal(poss.gender, 'Feminine');

  const prep = decodeMorph('PREP');
  assert.equal(prep.indeclinable, true);
  assert.ok(prep.insights.some(s => s.includes('case of their object')));
});

test('decodes every distinct morph tag across OT and NT chapters without throwing', async () => {
  const chaptersRoot = new URL('../public/data/chapters/', import.meta.url);
  const seen = new Set();
  for (const dir of await readdir(chaptersRoot)) {
    const dirUrl = new URL(dir + '/', chaptersRoot);
    for (const f of await readdir(dirUrl)) {
      const chap = JSON.parse(await readFile(new URL(f, dirUrl), 'utf8'));
      for (const p of chap.passages) {
        for (const tok of p.tokens) {
          if (tok[2]) seen.add(tok[2]);
        }
      }
    }
  }
  assert.ok(seen.size > 1200, `Expected >1200 distinct tags, got ${seen.size}`);
  for (const tag of seen) {
    const d = decodeMorph(tag);
    assert.ok(d.posLabel && d.plainSummary, `Failed to decode ${tag}`);
  }
});
