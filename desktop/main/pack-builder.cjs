'use strict';
// Turns folders into packs.
//
// buildMapPacks: splits a North Berwick full-map folder (from Justin's extracted Build 069 ZIP
// parts, or from `npm run restore:map`) into North Berwick Base and North Berwick Village HD
// according to config/pack-layout.json. Files that file-index.json lists are checked against
// its size and SHA-256 first, so a damaged extraction is caught before anything is installed.
//
// buildCorePack: packs the game's own static website (src/website) as Game Core, leaving the
// map folder out so the map can only come from map packs.
const fsp = require('node:fs').promises;
const path = require('node:path');
const { safeRelPath, joinInside, listFiles, copyFileHashed, sha256File, writeJsonAtomic, exists } = require('./fsutil.cjs');
const { PACK_SCHEMA, VERSION_RE, validatePackManifest } = require('./packs.cjs');

function loadLayout(layout) {
  if (!layout || layout.schema !== 'reborn-pack-layout-v1') throw new Error('Unsupported pack layout.');
  return layout;
}

function classify(rel, layout) {
  for (const rule of layout.rules) if (rel.startsWith(rule.prefix)) return rule.pack;
  return layout.fallback;
}

// Find the full-map folder inside whatever the player picked: the REBORN_BUILD069 folder, its
// parent, the repository root, src/website, or the full-map folder itself.
async function locateFullMap(selected, mapMount) {
  const tail = mapMount.replace(/\/$/, '').split('/');
  const candidates = [
    selected,
    path.join(selected, ...tail),
    path.join(selected, 'src', 'website', ...tail),
    path.join(selected, 'website', ...tail),
    path.join(selected, 'REBORN_BUILD069', 'src', 'website', ...tail),
  ];
  try {
    for (const entry of await fsp.readdir(selected, { withFileTypes: true })) {
      if (entry.isDirectory() && /^REBORN/i.test(entry.name)) candidates.push(path.join(selected, entry.name, 'src', 'website', ...tail));
    }
  } catch { /* unreadable folder: the candidates above still get checked */ }
  for (const dir of candidates) {
    if (await exists(path.join(dir, 'manifest.json')) && await exists(path.join(dir, 'heightfield_metadata.json'))) return dir;
  }
  return null;
}

function cleanVersion(raw, fallback) {
  const v = String(raw || '').replace(/[^A-Za-z0-9._-]/g, '-').replace(/^[^A-Za-z0-9]+/, '').slice(0, 64);
  return VERSION_RE.test(v) ? v : fallback;
}

async function readMapVersion(fullMapDir) {
  try {
    const manifest = JSON.parse(await fsp.readFile(path.join(fullMapDir, 'manifest.json'), 'utf8'));
    return cleanVersion(manifest.version, null);
  } catch { return null; }
}

// Build map packs into outRoot/<id>/<version>/. Returns the manifests written.
// Options: version (defaults to manifest.json "version"), strict (fail if file-index lists a
// file that is missing; default true), onProgress({phase, doneBytes, totalBytes, file}).
async function buildMapPacks({ sourceDir, outRoot, layout, version, runtime = null, strict = true, onProgress, outDirFor }) {
  loadLayout(layout);
  const mapVersion = version || await readMapVersion(sourceDir);
  if (!mapVersion) throw new Error('Could not read the map version from manifest.json; pass a version.');
  const files = (await listFiles(sourceDir, { exclude: layout.exclude || [] })).map(rel => safeRelPath(rel));

  // Check against file-index.json where it covers a file.
  const indexed = new Map();
  if (await exists(path.join(sourceDir, 'file-index.json'))) {
    const idx = JSON.parse(await fsp.readFile(path.join(sourceDir, 'file-index.json'), 'utf8'));
    for (const f of idx.files || []) indexed.set(safeRelPath(f.path), f);
  }
  const present = new Set(files);
  const missing = [...indexed.keys()].filter(rel => !present.has(rel));
  if (missing.length && strict) {
    const error = new Error(missing.length + ' file(s) listed in file-index.json are missing from the folder, first: ' + missing[0] + '. Extract both ZIP parts into the same folder and try again.');
    error.missing = missing;
    throw error;
  }

  const groups = new Map();
  for (const rel of files) {
    const id = classify(rel, layout);
    if (!layout.packs[id]) throw new Error('Pack layout sends ' + rel + ' to unknown pack ' + id + '.');
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(rel);
  }
  let totalBytes = 0;
  const sizes = new Map();
  for (const rel of files) { const st = await fsp.stat(path.join(sourceDir, ...rel.split('/'))); sizes.set(rel, st.size); totalBytes += st.size; }

  let doneBytes = 0;
  const manifests = [];
  const unindexed = [];
  for (const [id, rels] of groups) {
    const def = layout.packs[id];
    const packDir = outDirFor ? outDirFor(id, mapVersion) : path.join(outRoot, id, mapVersion);
    if (await exists(packDir)) throw new Error('Output already exists: ' + packDir);
    const entries = [];
    for (const rel of rels) {
      const src = path.join(sourceDir, ...rel.split('/'));
      const dest = joinInside(path.join(packDir, 'files'), rel);
      const got = await copyFileHashed(src, dest, n => { doneBytes += n; if (onProgress) onProgress({ phase: 'copy', pack: id, doneBytes, totalBytes, file: rel }); });
      const want = indexed.get(rel);
      if (want && (want.bytes !== got.bytes || want.sha256 !== got.sha256)) {
        throw new Error('File ' + rel + ' does not match file-index.json (damaged or from a different build).');
      }
      if (!want) unindexed.push(rel);
      entries.push({ path: rel, bytes: got.bytes, sha256: got.sha256 });
    }
    const manifest = validatePackManifest({
      schema: PACK_SCHEMA, id, version: mapVersion, title: def.title, kind: def.kind, priority: def.priority,
      mount: def.mount !== undefined ? def.mount : layout.mount, files: entries, runtime,
      source: 'Built from ' + path.basename(sourceDir) + ' with the REBORN desktop pack builder', createdAt: new Date().toISOString(),
    });
    await writeJsonAtomic(path.join(packDir, 'pack.json'), manifest);
    manifests.push({ manifest, dir: packDir });
  }
  return { version: mapVersion, manifests, unindexed, missingFromIndex: missing };
}

// Game Core: the static website, minus the map folder (except its credits and licences, which
// must travel with the game) and minus the generated downloads folder.
const CORE_EXCLUDE_PREFIXES = ['downloads/'];
const CORE_MAP_KEEP = ['CREDITS.md', 'RUNTIME.md', 'licenses/'];

function coreIncludes(rel, mapMount) {
  if (CORE_EXCLUDE_PREFIXES.some(p => rel.startsWith(p))) return false;
  if (rel.startsWith(mapMount)) {
    const inner = rel.slice(mapMount.length);
    return CORE_MAP_KEEP.some(k => (k.endsWith('/') ? inner.startsWith(k) : inner === k));
  }
  return true;
}

async function buildCorePack({ websiteDir, outDir, version, runtime, mapMount, exclude = [] }) {
  const all = await listFiles(websiteDir, { exclude: ['.DS_Store', 'Thumbs.db', 'desktop.ini', ...exclude] });
  const rels = all.filter(rel => coreIncludes(rel, mapMount));
  await fsp.rm(outDir, { recursive: true, force: true });
  const entries = [];
  for (const rel of rels) {
    const got = await copyFileHashed(path.join(websiteDir, ...rel.split('/')), joinInside(path.join(outDir, 'files'), rel));
    entries.push({ path: safeRelPath(rel), bytes: got.bytes, sha256: got.sha256 });
  }
  const manifest = validatePackManifest({
    schema: PACK_SCHEMA, id: 'game-core', version, title: 'REBORN Game Core', kind: 'game-core', priority: 0, mount: '',
    files: entries, runtime, source: 'src/website', createdAt: new Date().toISOString(),
  });
  await writeJsonAtomic(path.join(outDir, 'pack.json'), manifest);
  return manifest;
}

async function hashTree(dir) {
  const out = [];
  for (const rel of await listFiles(dir)) out.push({ path: rel, ...(await sha256File(path.join(dir, ...rel.split('/')))) });
  return out;
}

module.exports = { classify, locateFullMap, readMapVersion, cleanVersion, buildMapPacks, buildCorePack, coreIncludes, hashTree, loadLayout };
