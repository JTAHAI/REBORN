#!/usr/bin/env node
'use strict';
// Stage Game Core for the desktop shell: copies the browser game's static website into
// desktop/build/resources/game-core-packs/game-core/<version>/ as a pack, without the map data.
//
//   node scripts/stage-game-core.cjs                       # uses ../src/website from this repo
//   node scripts/stage-game-core.cjs --website <dir>       # e.g. REBORN_BUILD069\src\website
//   node scripts/stage-game-core.cjs --map <dir>           # also bundle map packs into the app
//   (or set REBORN_WEBSITE / REBORN_BUNDLE_MAP before npm start or npm run dist:win)
//
// --map takes a folder holding a North Berwick full-map (the extracted Build 069 folder works)
// and builds North Berwick Base and Village HD into build/resources/packs, so an installer built
// afterwards ships with the town included. Leave it out to ship the game alone and install the
// map on first launch instead.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { buildCorePack, buildMapPacks, locateFullMap, cleanVersion } = require('../main/pack-builder.cjs');
const edition = require('../config/edition.json');
const layout = require('../config/pack-layout.json');

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const desktopDir = path.resolve(__dirname, '..');
const repoDir = path.resolve(desktopDir, '..');
const websiteDir = path.resolve(opt('--website') || process.env.REBORN_WEBSITE || path.join(repoDir, 'src', 'website'));
const resources = path.join(desktopDir, 'build', 'resources');

function gitShort() {
  try { return execFileSync('git', ['-C', repoDir, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return 'local'; }
}

function runtimeOf(dir) {
  // Build 069 records its runtime in the source-boundaries contract; older builds in release.json.
  const candidates = [path.join(dir, 'play', 'contracts', 'source-boundaries-contract.json'), path.join(dir, 'play', 'release.json')];
  for (const file of candidates) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      const m = text.match(/0\.\d+\.\d+-[a-z0-9-]*p0\d\d/g);
      if (m) return m.sort().pop();
    } catch { /* next */ }
  }
  return 'unknown';
}

(async () => {
  if (!fs.existsSync(path.join(websiteDir, 'play', 'index.html'))) {
    console.error('No game found at ' + websiteDir + ' (expected play/index.html).');
    process.exit(1);
  }
  const runtime = runtimeOf(websiteDir);
  const version = cleanVersion(runtime + '-' + gitShort(), 'local');
  const coreRoot = path.join(resources, 'game-core-packs');
  fs.rmSync(coreRoot, { recursive: true, force: true });
  const manifest = await buildCorePack({ websiteDir, outDir: path.join(coreRoot, 'game-core', version), version, runtime, mapMount: edition.mapMount });
  console.log('Game Core ' + version + ': ' + manifest.files.length + ' files, ' + (manifest.totalBytes / 1048576).toFixed(1) + ' MB from ' + websiteDir);

  const packsRoot = path.join(resources, 'packs');
  fs.rmSync(packsRoot, { recursive: true, force: true });
  fs.mkdirSync(packsRoot, { recursive: true });
  const mapArg = opt('--map') || process.env.REBORN_BUNDLE_MAP || null;
  if (mapArg) {
    const sourceDir = await locateFullMap(path.resolve(mapArg), edition.mapMount);
    if (!sourceDir) { console.error('No North Berwick full-map found under ' + mapArg); process.exit(1); }
    let last = 0;
    const result = await buildMapPacks({
      sourceDir, outRoot: packsRoot, layout, runtime,
      onProgress: p => { const pct = Math.floor((100 * p.doneBytes) / p.totalBytes); if (pct >= last + 5) { last = pct; process.stdout.write('  map packs ' + pct + '%\r'); } },
    });
    for (const { manifest: m } of result.manifests) console.log(m.title + ' ' + m.version + ': ' + m.files.length + ' files, ' + (m.totalBytes / 1048576).toFixed(1) + ' MB (bundled into the app)');
    if (result.unindexed.length) console.log(result.unindexed.length + ' file(s) were not in file-index.json and were packed with freshly computed hashes (expected for Build 069 street detail).');
  }
  fs.writeFileSync(path.join(resources, 'STAGED.json'), JSON.stringify({ stagedAt: new Date().toISOString(), website: websiteDir, runtime, coreVersion: version, bundledMap: !!mapArg }, null, 2));
})().catch(error => { console.error(error.message || error); process.exit(1); });
