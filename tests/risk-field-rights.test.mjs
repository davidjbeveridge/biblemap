// Compare every distributed Macula occurrence with the fields cleared for this edition.
// In particular, the upstream ln/domain columns are populated but are not distributable here.
import assert from 'node:assert/strict';
import test from 'node:test';
import {open,readFile} from 'node:fs/promises';

test('all shipped Macula tokens equal just their allowed source fields, including compound Strong IDs', async () => {
  const raw = await open(new URL('../data/raw/macula.tsv', import.meta.url));
  const data = new URL('../public/data/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.json',data)));
  const expected = manifest.books.filter(b => b.source === 'macula').reduce((n,b) => n+b.tokens,0);
  let headers, last = '', passages, count = 0, excluded = 0;
  const allowedKeys = ['book','chapter','english','englishRef','englishSource','englishTranslationRefs','greek','id','label','source','tokens','verse'].sort();
  try {
    for await (const line of raw.readLines()) {
      const values = line.split('\t');
      if (!headers) {headers = Object.fromEntries(values.map((k,i)=>[k,i]));continue;}
      const v = key => values[headers[key]];
      const [,book,ch,verse,position] = /^(\w+) (\d+):(\d+)!(\d+)$/.exec(v('ref'));
      const key = book + '/' + ch;
      if (key !== last) {
        last = key;
        const chapter = JSON.parse(await readFile(new URL('chapters/sbl-' + key + '.json',data)));
        assert.deepEqual(Object.keys(chapter), ['passages','englishTranslation']);
        assert.equal(chapter.englishTranslation.source,'bsb');
        passages = new Map(chapter.passages.map(p => {
          assert.deepEqual(Object.keys(p).filter(k=>k!=='englishTranslationNote').sort(), allowedKeys, p.id);
          assert.equal(p.englishSource,'bsb');
          if ('englishTranslationNote' in p) assert.equal(typeof p.englishTranslationNote,'string');
          return [p.verse, p];
        }));
      }
      const normalizedStrong = v('strong').split('+').map(n => 'G' + Number(n)).join('+');
      assert.deepEqual(passages.get(verse).tokens[Number(position)-1],
        [v('text'),v('lemma'),v('morph'),v('gloss'),v('english'),normalizedStrong,'',v('after')], v('ref'));
      if (v('ln') || v('domain')) excluded++;
      count++;
    }
  } finally {await raw.close();}
  assert.equal(count, expected);
  assert.ok(excluded > 100000, 'the input must exercise populated excluded fields');
});
