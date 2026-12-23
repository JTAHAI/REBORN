'use strict';
// Installed data packs for the Windows edition.
//
// A pack is a directory  <root>/<id>/<version>/  holding pack.json and a files/ tree.
// pack.json lists every file with its size and SHA-256 and says where the files appear in the
// game's URL space ("mount"). Packs overlay each other by priority, so a North Berwick Survey
// Updates pack can replace individual terrain tiles without touching the base install.
//
// Roots: one or more read-only roots (packs shipped inside the app) and one writable root
// (%LOCALAPPDATA%\REBORN\packs). Only the writable root holds active.json, which records the
// chosen version of each pack and the previous one for rollback.
//
// Updates never modify an installed version in place: a new version is staged, every byte is
// verified, the directory is renamed into place, the combined map is checked for missing
// files, and only then does active.json switch over. A failure at any step leaves the
// previously active packs untouched.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const {
  HEX64, safeRelPath, joinInside, sha256File, copyFileHashed, writeJsonAtomic, readJson, exists,
  renameWithRetry, compareVersions,
} = require('./fsutil.cjs');

const PACK_SCHEMA = 'reborn-pack-v1';
const ACTIVE_SCHEMA = 'reborn-pack-active-v1';
const ID_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;
const VERSION_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const STAGING = '.staging';

function fail(message) { throw new Error(message); }

function validatePackManifest(raw) {
  const m = raw && typeof raw === 'object' ? raw : fail('pack.json is missing or not an object.');
  if (m.schema !== PACK_SCHEMA) fail('Unsupported pack schema: ' + m.schema);
  if (!ID_RE.test(m.id || '')) fail('Invalid pack id: ' + m.id);
  if (!VERSION_RE.test(m.version || '')) fail('Invalid pack version: ' + m.version);
  if (!Number.isInteger(m.priority) || m.priority < 0 || m.priority > 100000) fail('Invalid pack priority for ' + m.id);
  const mount = safeRelPath(m.mount ?? '', { allowEmpty: true });
  if (mount && !mount.endsWith('/')) fail('Pack mount must end with "/": ' + m.mount);
  if (!Array.isArray(m.files)) fail('Pack ' + m.id + ' has no file list.');
  const seen = new Set();
  let total = 0;
  const files = m.files.map(f => {
    const rel = safeRelPath(f && f.path);
    if (rel.endsWith('/')) fail('File entry is a directory: ' + rel);
    const key = rel.toLowerCase(); // Windows file names are case-insensitive.
    if (seen.has(key)) fail('Duplicate file in pack ' + m.id + ': ' + rel);
    seen.add(key);
    if (!Number.isSafeInteger(f.bytes) || f.bytes < 0) fail('Invalid size for ' + rel);
    if (!HEX64.test(f.sha256 || '')) fail('Invalid SHA-256 for ' + rel);
    total += f.bytes;
    return { path: rel, bytes: f.bytes, sha256: f.sha256 };
  });
  return {
    schema: PACK_SCHEMA, id: m.id, version: m.version, title: String(m.title || m.id).slice(0, 120),
    kind: String(m.kind || 'data').slice(0, 60), priority: m.priority, mount, files, totalBytes: total,
    runtime: m.runtime ? String(m.runtime).slice(0, 80) : null, source: m.source ? String(m.source).slice(0, 400) : null,
    createdAt: m.createdAt ? String(m.createdAt).slice(0, 40) : null,
  };
}

function manifestDigest(m) {
  const files = [...m.files].sort((a, b) => (a.path < b.path ? -1 : 1)).map(f => f.path + ':' + f.bytes + ':' + f.sha256).join('\n');
  return crypto.createHash('sha256').update([m.id, m.version, m.priority, m.mount, files].join('\n')).digest('hex');
}

async function readActive(writableRoot) {
  const file = path.join(writableRoot, 'active.json');
  if (!(await exists(file))) return { schema: ACTIVE_SCHEMA, active: {}, previous: {}, updatedAt: null };
  const raw = await readJson(file);
  if (raw.schema !== ACTIVE_SCHEMA) fail('Unsupported active.json schema.');
  const clean = obj => Object.fromEntries(Object.entries(obj || {}).filter(([k, v]) => ID_RE.test(k) && (v === null || VERSION_RE.test(v))));
  return { schema: ACTIVE_SCHEMA, active: clean(raw.active), previous: clean(raw.previous), updatedAt: raw.updatedAt || null };
}

async function discover(root) {
  const found = [];
  if (!(await exists(root))) return found;
  for (const idEntry of await fsp.readdir(root, { withFileTypes: true })) {
    if (!idEntry.isDirectory() || !ID_RE.test(idEntry.name)) continue;
    for (const verEntry of await fsp.readdir(path.join(root, idEntry.name), { withFileTypes: true })) {
      if (!verEntry.isDirectory() || !VERSION_RE.test(verEntry.name)) continue;
      const dir = path.join(root, idEntry.name, verEntry.name);
      try {
        const manifest = validatePackManifest(await readJson(path.join(dir, 'pack.json')));
        if (manifest.id !== idEntry.name || manifest.version !== verEntry.name) fail('pack.json id/version do not match its folder.');
        found.push({ manifest, dir, root });
      } catch (error) {
        found.push({ manifest: null, dir, root, error: String(error.message || error) });
      }
    }
  }
  return found;
}

class PackStore {
  // roots: [{ dir, writable }]. Exactly one writable root is expected for installs.
  constructor({ roots, requiredPacks = [], mapMount = '' }) {
    this.roots = roots;
    this.requiredPacks = requiredPacks;
    this.mapMount = mapMount;
    this.writableRoot = (roots.find(r => r.writable) || {}).dir || null;
    this.installed = [];
    this.active = [];
    this.index = new Map();
    this.broken = [];
    this.activeRecord = { active: {}, previous: {} };
  }

  async load({ override = {} } = {}) {
    this.installed = [];
    this.broken = [];
    for (const root of this.roots) {
      for (const item of await discover(root.dir)) {
        if (item.manifest) this.installed.push({ ...item, writable: !!root.writable });
        else this.broken.push(item);
      }
    }
    this.activeRecord = this.writableRoot ? await readActive(this.writableRoot) : { active: {}, previous: {} };
    const choice = { ...this.activeRecord.active, ...override };
    const byId = new Map();
    for (const pack of this.installed) {
      const list = byId.get(pack.manifest.id) || [];
      list.push(pack);
      byId.set(pack.manifest.id, list);
    }
    this.active = [];
    for (const [id, list] of byId) {
      if (choice[id] === null) continue; // explicitly disabled
      // A version named in active.json wins. Otherwise only packs shipped inside the app are
      // active by default: a pack installed into the writable folder stays off until activate()
      // has checked it, so a refused update can never switch itself on at the next launch.
      let pick = choice[id] ? list.find(p => p.manifest.version === choice[id]) : null;
      if (!pick) pick = [...list].filter(p => !p.writable).sort((a, b) => compareVersions(b.manifest.version, a.manifest.version))[0];
      if (pick) this.active.push(pick);
    }
    // Lower priority first, so later packs override earlier ones in the index.
    this.active.sort((a, b) => a.manifest.priority - b.manifest.priority || (a.manifest.id < b.manifest.id ? -1 : 1));
    this.index = new Map();
    for (const pack of this.active) {
      for (const f of pack.manifest.files) {
        const key = pack.manifest.mount + f.path;
        this.index.set(key, { file: path.join(pack.dir, 'files', ...f.path.split('/')), bytes: f.bytes, sha256: f.sha256, pack: pack.manifest.id });
      }
    }
    return this;
  }

  resolve(rel) { return this.index.get(rel) || null; }

  missingRequired() {
    const ids = new Set(this.active.map(p => p.manifest.id));
    return this.requiredPacks.filter(id => !ids.has(id));
  }

  status() {
    const activeDirs = new Set(this.active.map(p => p.dir));
    return {
      writableRoot: this.writableRoot,
      required: this.requiredPacks,
      missingRequired: this.missingRequired(),
      packs: this.installed.map(p => ({
        id: p.manifest.id, version: p.manifest.version, title: p.manifest.title, kind: p.manifest.kind,
        priority: p.manifest.priority, files: p.manifest.files.length, totalBytes: p.manifest.totalBytes,
        active: activeDirs.has(p.dir), bundled: !p.writable, runtime: p.manifest.runtime,
        previous: this.activeRecord.previous[p.manifest.id] || null,
      })).sort((a, b) => a.priority - b.priority || compareVersions(b.version, a.version)),
      broken: this.broken.map(b => ({ dir: b.dir, error: b.error })),
      indexedFiles: this.index.size,
    };
  }

  // Fast launch check: every active file exists with the recorded size.
  async quickCheck() {
    const problems = [];
    await Promise.all([...this.index.entries()].map(async ([rel, entry]) => {
      try {
        const st = await fsp.stat(entry.file);
        if (!st.isFile() || st.size !== entry.bytes) problems.push({ path: rel, pack: entry.pack, problem: 'size ' + st.size + ' expected ' + entry.bytes });
      } catch { problems.push({ path: rel, pack: entry.pack, problem: 'missing' }); }
    }));
    return problems.sort((a, b) => (a.path < b.path ? -1 : 1));
  }

  // Full check: re-hash every file of every active pack (or one pack).
  async fullVerify({ packId = null, onProgress } = {}) {
    const problems = [];
    const packs = this.active.filter(p => !packId || p.manifest.id === packId);
    const totalBytes = packs.reduce((n, p) => n + p.manifest.totalBytes, 0);
    let doneBytes = 0;
    for (const pack of packs) {
      for (const f of pack.manifest.files) {
        const file = path.join(pack.dir, 'files', ...f.path.split('/'));
        try {
          const got = await sha256File(file, n => { doneBytes += n; if (onProgress) onProgress({ doneBytes, totalBytes, pack: pack.manifest.id }); });
          if (got.bytes !== f.bytes || got.sha256 !== f.sha256) problems.push({ pack: pack.manifest.id, path: f.path, problem: 'hash mismatch' });
        } catch { problems.push({ pack: pack.manifest.id, path: f.path, problem: 'missing' }); }
      }
    }
    return problems;
  }

  // Check the combined map: manifest.json and file-index.json must exist and every path they
  // reference must resolve to some active pack. This is what stops a partial survey update
  // from leaving the game with holes in the town.
  async checkMapCoherence() {
    const problems = [];
    if (!this.mapMount) return problems;
    const manifestEntry = this.resolve(this.mapMount + 'manifest.json');
    if (!manifestEntry) return [{ path: this.mapMount + 'manifest.json', problem: 'map manifest missing' }];
    let manifest;
    try { manifest = JSON.parse(await fsp.readFile(manifestEntry.file, 'utf8')); } catch (error) {
      return [{ path: 'manifest.json', problem: 'unreadable: ' + error.message }];
    }
    const referenced = new Set();
    (function collect(node, key) {
      if (Array.isArray(node)) { for (const item of node) collect(item, key); return; }
      if (node && typeof node === 'object') { for (const [k, v] of Object.entries(node)) collect(v, k); return; }
      if (key === 'path' && typeof node === 'string' && /\.(glb|gltf|u16|bin|jpg|jpeg|png|webp|ktx2|json)$/i.test(node)) referenced.add(node);
    })(manifest, null);
    const indexEntry = this.resolve(this.mapMount + 'file-index.json');
    if (indexEntry) {
      try {
        const idx = JSON.parse(await fsp.readFile(indexEntry.file, 'utf8'));
        for (const f of idx.files || []) if (f && typeof f.path === 'string') referenced.add(f.path);
      } catch (error) { problems.push({ path: 'file-index.json', problem: 'unreadable: ' + error.message }); }
    }
    for (const rel of referenced) {
      let clean;
      try { clean = safeRelPath(rel); } catch { problems.push({ path: rel, problem: 'unsafe path in manifest' }); continue; }
      if (!this.resolve(this.mapMount + clean)) problems.push({ path: clean, problem: 'referenced but not in any active pack' });
    }
    return problems;
  }
}

// ---- Installing ---------------------------------------------------------------------------

function stagingDir(writableRoot, id, version) {
  return path.join(writableRoot, STAGING, id + '-' + version + '-' + crypto.randomBytes(4).toString('hex'));
}

// Move a fully verified staging directory into <root>/<id>/<version>.
async function finalizeStaged(writableRoot, staged, manifest) {
  const target = path.join(writableRoot, manifest.id, manifest.version);
  if (await exists(target)) {
    let existing = null;
    try { existing = validatePackManifest(await readJson(path.join(target, 'pack.json'))); } catch { /* broken */ }
    if (existing && manifestDigest(existing) === manifestDigest(manifest)) {
      await fsp.rm(staged, { recursive: true, force: true });
      return { target, alreadyInstalled: true };
    }
    fail('A different ' + manifest.id + ' ' + manifest.version + ' is already installed. Give the new pack a new version.');
  }
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await renameWithRetry(staged, target);
  return { target, alreadyInstalled: false };
}

// Install from an unpacked pack directory (pack.json + files/). Every file is copied and hashed.
async function installPackFromDir(srcDir, writableRoot, { onProgress } = {}) {
  const manifest = validatePackManifest(await readJson(path.join(srcDir, 'pack.json')));
  const staged = stagingDir(writableRoot, manifest.id, manifest.version);
  let done = 0;
  try {
    for (const f of manifest.files) {
      const src = joinInside(path.join(srcDir, 'files'), f.path);
      const dest = joinInside(path.join(staged, 'files'), f.path);
      const got = await copyFileHashed(src, dest, n => { done += n; if (onProgress) onProgress({ pack: manifest.id, doneBytes: done, totalBytes: manifest.totalBytes }); });
      if (got.bytes !== f.bytes || got.sha256 !== f.sha256) fail('Verification failed for ' + f.path + ' in ' + manifest.id + '.');
    }
    await writeJsonAtomic(path.join(staged, 'pack.json'), manifest);
    const result = await finalizeStaged(writableRoot, staged, manifest);
    return { manifest, ...result };
  } catch (error) {
    await fsp.rm(staged, { recursive: true, force: true });
    throw error;
  }
}

// Switch active versions together, but only if the combined result passes the coherence and
// size checks. `changes` maps pack id -> version (or null to disable).
async function activate(store, changes) {
  if (!store.writableRoot) fail('No writable pack folder.');
  const record = await readActive(store.writableRoot);
  const trial = new PackStore({ roots: store.roots, requiredPacks: store.requiredPacks, mapMount: store.mapMount });
  await trial.load({ override: changes });
  for (const [id, version] of Object.entries(changes)) {
    if (version !== null && !trial.active.some(p => p.manifest.id === id && p.manifest.version === version)) fail('Pack ' + id + ' ' + version + ' is not installed.');
  }
  const sizeProblems = await trial.quickCheck();
  const coherence = await trial.checkMapCoherence();
  const blocking = [...sizeProblems, ...coherence];
  if (blocking.length) {
    const error = new Error('The new pack set was not activated: ' + blocking.length + ' problem(s), first: ' + blocking[0].path + ' (' + blocking[0].problem + ').');
    error.problems = blocking;
    throw error;
  }
  const next = { schema: ACTIVE_SCHEMA, active: { ...record.active }, previous: { ...record.previous }, updatedAt: new Date().toISOString() };
  for (const [id, version] of Object.entries(changes)) {
    const current = store.active.find(p => p.manifest.id === id);
    const currentVersion = record.active[id] !== undefined ? record.active[id] : current ? current.manifest.version : undefined;
    if (currentVersion !== undefined && currentVersion !== version) next.previous[id] = currentVersion;
    next.active[id] = version;
  }
  await writeJsonAtomic(path.join(store.writableRoot, 'active.json'), next);
  await store.load();
  return next;
}

async function rollback(store, id) {
  const record = await readActive(store.writableRoot);
  const previous = record.previous[id];
  if (previous === undefined) fail('No earlier version of ' + id + ' to go back to.');
  return activate(store, { [id]: previous });
}

// Remove versions in the writable root that are neither active nor the rollback version.
async function prune(store) {
  const record = await readActive(store.writableRoot);
  const keep = new Set();
  for (const p of store.active) keep.add(p.manifest.id + '/' + p.manifest.version);
  for (const [id, v] of Object.entries(record.previous)) if (v) keep.add(id + '/' + v);
  const removed = [];
  for (const p of store.installed) {
    if (!p.writable) continue;
    const key = p.manifest.id + '/' + p.manifest.version;
    if (!keep.has(key)) { await fsp.rm(p.dir, { recursive: true, force: true }); removed.push(key); }
  }
  await fsp.rm(path.join(store.writableRoot, STAGING), { recursive: true, force: true });
  if (removed.length) await store.load();
  return removed;
}

module.exports = {
  PACK_SCHEMA, ACTIVE_SCHEMA, ID_RE, VERSION_RE, PackStore, validatePackManifest, manifestDigest,
  readActive, installPackFromDir, finalizeStaged, stagingDir, activate, rollback, prune,
};
