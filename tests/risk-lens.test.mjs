import assert from 'node:assert/strict';
import test from 'node:test';
import {parseLens, MAX_EXPANDED, MAX_LENS_BYTES} from '../src/lens-validation.ts';

const dataset = 'edition-fixture';
const lens = () => ({
  version: 1, dataset, name: 'Read the source', question: 'What does the writer say?',
  assumptions: 'Compare contexts.', filters: {testament:'all',relations:'all',extras:true,limit:9},
  seed: 'sbl:REV.1.7', expanded: ['lxx:exod.36.34,36b','lemma:βατοσ (ii)']
});

test('JSON lenses round-trip without retaining mutable references', () => {
  for (const seed of ['sbl:1CO.1.1', 'overview', 'lxx:esth.4.17aa', 'lemma:ουτω(σ)', 'lemma:λογοσ']) {
    const valid = {...lens(), seed};
    const saved = JSON.parse(JSON.stringify(valid));
    const parsed = parseLens(saved, dataset);
    assert.deepEqual(parsed, valid);
    saved.filters.extras = false;
    saved.expanded.length = 0;
    assert.deepEqual(parsed, valid);
  }
  assert.equal(MAX_LENS_BYTES, 65536);
});

test('reject incompatible datasets, extra keys, incorrect types and unsafe or excessive input', () => {
  const mutations = [
    o => o.version = '1', o => o.dataset = 'other-edition', o => o.name = '   ',
    o => o.filters.extras = 'false', o => o.filters = [], o => o.filters.relations = 'unsupported_relationship',
    o => o.filters.testament = '__proto__', o => o.filters.limit = -1, o => o.filters.limit = 81,
    o => o.filters.limit = 2.5, o => o.filters.limit = NaN, o => o.filters.limit = Infinity,
    o => o.filters.handler = 'unexpected', o => o.expanded = Array(MAX_EXPANDED + 1).fill('sbl:REV.1.7'),
    o => o.expanded.push(o.expanded[0]), o => o.expanded = [null], o => o.question = [],
    o => o.assumptions = 'a'.repeat(4097), o => o.name += '\u0000',
    o => o.seed = 'lxx:../private.1.1', o => o.seed = 'https://example.org', o => o.seed = 'lemma:α/../../',
    o => o.__extra = 1, o => delete o.assumptions,
    o => Object.defineProperty(o, '__proto__', {value: {}, enumerable: true}),
  ];
  for (const mutate of mutations) {
    const raw = lens();
    mutate(raw);
    assert.throws(() => parseLens(raw, dataset), Error, mutate.toString());
  }
  for (const raw of [null, '', [], false, Object.create(lens())]) assert.throws(() => parseLens(raw, dataset), Error);
});

test('free text stays literal in import, including Unicode and markup-like prose', () => {
  const raw = {...lens(), name: '<Example>', question: 'Ἀρχή\n<reader note>'};
  assert.deepEqual(parseLens(raw, dataset), raw);
});
