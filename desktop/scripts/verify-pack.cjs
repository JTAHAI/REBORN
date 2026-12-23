#!/usr/bin/env node
'use strict';
// Verify a pack folder or a .rebornpack file without installing it.
//   node scripts/verify-pack.cjs <pack folder | file.rebornpack>
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { PackStore } = require('../main/packs.cjs');
const { installPackArchive } = require('../main/pack-archive.cjs');

(async () => {
  const target = process.argv[2];
  if (!target) { console.error('Usage: verify-pack.cjs <pack folder | file.rebornpack>'); process.exit(2); }
  let root, cleanup = null;
  if (/\.rebornpack$/i.test(target)) {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'reborn-verify-'));
    cleanup = root;
    const r = await installPackArchive(path.resolve(target), root);
    console.log('Archive OK: ' + r.manifest.id + ' ' + r.manifest.version + ', ' + r.manifest.files.length + ' files verified while extracting.');
  } else {
    // A single pack folder <root>/<id>/<version>
    const dir = path.resolve(target);
    root = path.dirname(path.dirname(dir));
  }
  const store = new PackStore({ roots: [{ dir: root, writable: false }] });
  await store.load();
  const problems = await store.fullVerify();
  for (const p of problems.slice(0, 20)) console.log('  ' + p.pack + ' ' + p.path + ': ' + p.problem);
  console.log(problems.length ? problems.length + ' problem(s).' : 'All files match their recorded size and SHA-256.');
  if (cleanup) fs.rmSync(cleanup, { recursive: true, force: true });
  process.exit(problems.length ? 1 : 0);
})().catch(error => { console.error(error.message || error); process.exit(1); });
