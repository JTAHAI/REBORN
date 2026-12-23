#!/usr/bin/env node
'use strict';
// Build North Berwick map packs from a folder, and optionally write .rebornpack files.
//
//   node scripts/build-packs.cjs --source "D:\REBORN_BUILD069" --out "D:\reborn-packs" [--archive] [--version R2-street-20261222]
//
// --source may be the extracted Build 069 folder, its src/website folder, or the full-map folder.
// Output: <out>/<pack-id>/<version>/ (pack.json + files/), plus <out>/<pack-id>-<version>.rebornpack
// with --archive. A survey update is built the same way from a folder that holds only the
// replacement files plus a complete manifest.json: pass --pack nb-survey-updates --loose.
const path = require('node:path');
const fs = require('node:fs');
const { buildMapPacks, locateFullMap } = require('../main/pack-builder.cjs');
const { writePackArchive } = require('../main/pack-archive.cjs');
const edition = require('../config/edition.json');
const baseLayout = require('../config/pack-layout.json');

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const flag = name => args.includes(name);

(async () => {
  const source = opt('--source'), out = opt('--out');
  if (!source || !out) { console.error('Usage: build-packs.cjs --source <folder> --out <folder> [--archive] [--version V] [--pack nb-survey-updates --loose]'); process.exit(2); }
  const loose = flag('--loose');
  const sourceDir = loose ? path.resolve(source) : await locateFullMap(path.resolve(source), edition.mapMount);
  if (!sourceDir) { console.error('No North Berwick full-map found under ' + source); process.exit(1); }
  const layout = opt('--pack') ? { ...baseLayout, rules: [], fallback: opt('--pack') } : baseLayout;
  let last = -1;
  const result = await buildMapPacks({
    sourceDir, outRoot: path.resolve(out), layout, version: opt('--version'), strict: !loose,
    onProgress: p => { const pct = Math.floor((100 * p.doneBytes) / p.totalBytes); if (pct !== last) { last = pct; process.stdout.write('  ' + pct + '%   \r'); } },
  });
  console.log('');
  for (const { manifest, dir } of result.manifests) {
    console.log(manifest.title + ' ' + manifest.version + ': ' + manifest.files.length + ' files, ' + (manifest.totalBytes / 1048576).toFixed(1) + ' MB -> ' + dir);
    if (flag('--archive')) {
      const file = path.join(path.resolve(out), manifest.id + '-' + manifest.version + '.rebornpack');
      await writePackArchive(dir, file);
      console.log('  wrote ' + file + ' (' + (fs.statSync(file).size / 1048576).toFixed(1) + ' MB)');
    }
  }
  if (result.unindexed.length) console.log(result.unindexed.length + ' file(s) not listed in file-index.json were packed with freshly computed hashes.');
})().catch(error => { console.error(error.message || error); process.exit(1); });
