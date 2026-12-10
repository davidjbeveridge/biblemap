import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';

// In-memory compilation lets the test run on the same Node versions as Vite.
const source = await readFile(new URL('../src/query-cache.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ESNext}});
const {JsonCache} = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputText).toString('base64'));
const turn = () => new Promise(resolve => setImmediate(resolve));

function deferredFetch() {
  const calls = [];
  const fetch = (url, {signal}) => new Promise((resolve, reject) => {
    function clean() {signal.removeEventListener('abort', abort);}
    function abort() {clean(); reject(signal.reason);}
    signal.throwIfAborted();
    signal.addEventListener('abort', abort, {once:true});
    calls.push({url, signal, finish(value) {clean(); resolve(Response.json(value));}});
  });
  return {calls,fetch};
}

test('a canceled navigation cannot cancel a shard still needed by the current view', async () => {
  const {calls,fetch} = deferredFetch();
  const cache = new JsonCache('/data/', fetch, 1024, 4);
  const stale = new AbortController(), live = new AbortController();
  const first = cache.read('shared', stale.signal), second = cache.read('shared', live.signal);
  await turn(); assert.equal(calls.length, 1);
  const canceled = assert.rejects(first, {name:'AbortError'});
  stale.abort(); await canceled;
  assert.equal(calls[0].signal.aborted, false);
  calls[0].finish({edition:1});
  assert.deepEqual(await second, {edition:1});
  assert.deepEqual(cache.stats(), {bytes:13,files:1,pending:0,active:0});
});

test('rapidly abandoning a full queue drains canceled work and permits immediate retry', async () => {
  const {calls,fetch} = deferredFetch();
  const cache = new JsonCache('/data/', fetch, 1024, 4);
  const stale = new AbortController(), live = new AbortController();
  const outcomes = Array.from({length:12}, (_,i) =>
    assert.rejects(cache.read('shard-' + i, stale.signal), {name:'AbortError'}));
  await turn();
  assert.equal(calls.length, 4, 'pending shards must wait for a read slot');
  stale.abort();
  const retry = cache.read('shard-0', live.signal);
  await Promise.all(outcomes); await turn();
  assert.equal(calls.length, 5, 'canceled queued callers must never issue their read');
  assert.equal(calls[4].signal.aborted, false, 'an obsolete request must not remove the replacement');
  calls[4].finish('latest');
  assert.equal(await retry, 'latest');
  assert.deepEqual(cache.stats(), {bytes:8,files:1,pending:0,active:0});
});
