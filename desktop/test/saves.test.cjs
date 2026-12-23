'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('./helpers.cjs');
const { SaveVault, planRestore } = require('../main/saves.cjs');

let tick = 0;
const clock = () => new Date(Date.UTC(2026, 11, 23, 6, 0, tick++));

test('vault writes only on change and keeps a bounded history', () => {
  const dir = tmpdir('saves');
  const vault = new SaveVault({ dir, historyLimit: 3, now: clock });
  assert.strictEqual(vault.writeSync({ '995.reborn.save.v1': '{"a":1}' }).written, true);
  assert.strictEqual(vault.writeSync({ '995.reborn.save.v1': '{"a":1}' }).written, false);
  for (let i = 2; i < 7; i++) vault.writeSync({ '995.reborn.save.v1': '{"a":' + i + '}' });
  assert.strictEqual(vault.listSync().length, 3);
  const fresh = new SaveVault({ dir });
  assert.strictEqual(fresh.loadSync().keys['995.reborn.save.v1'], '{"a":6}');
  assert.ok(!fs.readdirSync(dir).some(n => n.endsWith('.tmp')));
});

test('vault refuses keys outside the REBORN prefix', () => {
  const vault = new SaveVault({ dir: tmpdir('saves') });
  assert.throws(() => vault.writeSync({ 'other.app': 'x' }), /prefix/);
  assert.throws(() => vault.writeSync({ '995.reborn.save.v1': 5 }), /string/);
});

test('a damaged current.json falls back to the newest good backup', () => {
  const dir = tmpdir('saves');
  const vault = new SaveVault({ dir, now: clock });
  vault.writeSync({ '995.reborn.save.v1': 'one' });
  vault.writeSync({ '995.reborn.save.v1': 'two' });
  fs.writeFileSync(path.join(dir, 'current.json'), '{ half written');
  const loaded = new SaveVault({ dir }).loadSync();
  assert.strictEqual(loaded.keys['995.reborn.save.v1'], 'two');
  assert.match(loaded.from, /^history\//);
});

test('an edited save file fails its integrity check', () => {
  const dir = tmpdir('saves');
  const vault = new SaveVault({ dir, now: clock });
  vault.writeSync({ '995.reborn.save.v1': 'honest' });
  const file = path.join(dir, 'current.json');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('honest', 'edited'));
  // current.json is rejected, so the untouched history copy is used instead
  assert.strictEqual(new SaveVault({ dir }).loadSync().keys['995.reborn.save.v1'], 'honest');
});

test('restore only fills keys localStorage does not have', () => {
  const existing = { '995.reborn.save.v1': 'browser bytes' };
  const plan = planRestore({ '995.reborn.save.v1': 'vault bytes', '995.reborn.story.v1': 'story' }, k => (k in existing ? existing[k] : null));
  assert.deepStrictEqual(plan, { '995.reborn.story.v1': 'story' });
});

test('the per-session save-owner lease is never mirrored', () => {
  const dir = tmpdir('saves');
  const vault = new SaveVault({ dir, exclude: ['995.reborn.save-owner.v1'], now: clock });
  vault.writeSync({ '995.reborn.save.v1': 'progress', '995.reborn.save-owner.v1': '{"owner":"tab"}' });
  assert.deepStrictEqual(Object.keys(new SaveVault({ dir }).loadSync().keys), ['995.reborn.save.v1']);
});
