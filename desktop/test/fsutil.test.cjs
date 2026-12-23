'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { safeRelPath, joinInside } = require('../main/fsutil.cjs');

test('safeRelPath accepts ordinary pack paths', () => {
  assert.strictEqual(safeRelPath('tiles/roads/roads_r01_c02.glb'), 'tiles/roads/roads_r01_c02.glb');
  assert.strictEqual(safeRelPath('play/assets/'), 'play/assets/');
  assert.strictEqual(safeRelPath('', { allowEmpty: true }), '');
});

test('safeRelPath refuses anything that could escape or that Windows cannot store', () => {
  for (const bad of ['../x', 'a/../b', '/etc/passwd', 'C:/Windows', 'a\\b', 'a//b', './a', 'a/con.txt', 'a/b.', 'a/b?', 'x\0y', '']) {
    assert.throws(() => safeRelPath(bad), undefined, bad);
  }
});

test('joinInside stays under its base', () => {
  const base = path.resolve('/tmp/base');
  assert.strictEqual(joinInside(base, 'a/b.glb'), path.join(base, 'a', 'b.glb'));
  assert.throws(() => joinInside(base, '../outside'));
});
