'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(__dirname, '../src/website/play');
const L = require(path.join(base, 'load-recovery.js'));
const source = JSON.parse(fs.readFileSync(path.join(base, 'contracts/load-recovery-contract.json')));
const clone = value => JSON.parse(JSON.stringify(value));
const immediate = value => ({ ok: true, status: 200, headers: new Headers({'content-type':'application/json'}), text: async () => JSON.stringify(value) });
const waitingBody = (signal, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve('{"town":"complete"}'); }, ms);
  const abort = () => { clearTimeout(timer); reject(new Error('aborted')); };
  signal.addEventListener('abort', abort, {once:true});
});
test('the live town resource permits a bounded cold transfer without relaxing the other contracts', () => {
  assert.deepEqual(L.DEFAULT_CONTRACT, source);
  const world = source.bundle.resources.find(r => r.id === 'world');
  assert.equal(world.timeoutMs, 120000);
  assert.equal(source.policy.timeoutMs, 12000);
  assert.equal(source.bundle.resources.filter(r => r.timeoutMs !== undefined).length, 1);
  assert.equal(source.policy.automaticRetry, false);
  assert.equal(source.policy.storedProgressOverwrittenOnFailure, false);
});
test('a slow town body can outlast the short contract budget and still commit atomically', async () => {
  const contract = clone(source); contract.policy.timeoutMs = 5;
  contract.bundle.resources[0].timeoutMs = 200;
  const c = L.createCoordinator(contract);
  let validated = false;
  const result = await c.load({fetchImpl: async (url, {signal}) => {
    const response = immediate({ok:true});
    if (url.endsWith('world.json')) response.text = () => waitingBody(signal, 35);
    return response;
  }, validate: values => {assert.equal(values.world.town, 'complete'); validated = true;}});
  assert.equal(validated, true); assert.equal(c.snapshot().status, 'ready');
  assert.equal(result.records.find(r => r.resource === 'world').timeoutMs, 200);
});
test('the extended town budget still aborts a stalled response body and keeps the bundle uncommitted', async () => {
  const contract = clone(source); contract.bundle.resources[0].timeoutMs = 15;
  const c = L.createCoordinator(contract);
  await assert.rejects(c.load({fetchImpl: async (url, {signal}) => {
    const response = immediate({ok:true});
    if (url.endsWith('world.json')) response.text = () => waitingBody(signal, 200);
    return response;
  }}), error => error.kind === 'timeout' && error.record.resource === 'world');
  assert.equal(c.snapshot().status, 'failed'); assert.equal(c.snapshot().lastSuccess, null);
  assert.equal(c.report().policy.saveReset, false);
});
