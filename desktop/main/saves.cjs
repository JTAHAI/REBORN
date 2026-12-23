'use strict';
// Desktop save vault.
//
// The game keeps its progress in localStorage under keys that start with "995.reborn." (main
// save, story, resume checkpoint, settings). Electron already keeps localStorage on disk, but
// in a Chromium database that a player cannot see, back up or move. The vault mirrors those
// keys to plain JSON files in %APPDATA%\REBORN\saves:
//
//   current.json             the latest snapshot
//   history/save-*.json      the last N distinct snapshots, newest last
//
// Every write is atomic (temp file, fsync, rename). The game's own save code is unchanged: the
// vault only copies what the game wrote. On launch, a key is restored from the vault only when
// localStorage does not have it at all, so the vault never overwrites bytes the game holds.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { writeFileAtomicSync } = require('./fsutil.cjs');

const VAULT_SCHEMA = 'reborn-desktop-save-v1';
const MAX_TOTAL_BYTES = 16 * 1024 * 1024;
const MAX_KEYS = 200;

function canonicalKeys(keys) {
  return Object.fromEntries(Object.keys(keys).sort().map(k => [k, keys[k]]));
}

function digest(keys) {
  return crypto.createHash('sha256').update(JSON.stringify(canonicalKeys(keys))).digest('hex');
}

class SaveVault {
  constructor({ dir, prefix = '995.reborn.', exclude = [], historyLimit = 20, runtime = null, now = () => new Date() }) {
    this.dir = dir;
    this.exclude = new Set(exclude);
    this.prefix = prefix;
    this.historyLimit = Math.max(1, historyLimit);
    this.runtime = runtime;
    this.now = now;
    this.lastDigest = null;
  }

  get currentFile() { return path.join(this.dir, 'current.json'); }
  get historyDir() { return path.join(this.dir, 'history'); }

  validateKeys(keys) {
    if (!keys || typeof keys !== 'object' || Array.isArray(keys)) throw new Error('Save snapshot must be an object of keys.');
    const entries = Object.entries(keys);
    if (entries.length > MAX_KEYS) throw new Error('Save snapshot has too many keys.');
    let total = 0;
    const clean = {};
    for (const [k, v] of entries) {
      if (typeof k !== 'string' || !k.startsWith(this.prefix) || k.length > 200) throw new Error('Save key outside the REBORN prefix: ' + k);
      if (typeof v !== 'string') throw new Error('Save value must be a string: ' + k);
      if (this.exclude.has(k)) continue;
      total += k.length + v.length;
      clean[k] = v;
    }
    if (total * 2 > MAX_TOTAL_BYTES) throw new Error('Save snapshot is larger than the vault allows.');
    return canonicalKeys(clean);
  }

  parseRecord(text) {
    const raw = JSON.parse(text);
    if (raw.schema !== VAULT_SCHEMA) throw new Error('Unsupported save vault schema.');
    const keys = this.validateKeys(raw.keys);
    if (raw.sha256 && raw.sha256 !== digest(keys)) throw new Error('Save vault integrity check failed.');
    return { savedAt: raw.savedAt || null, reason: raw.reason || null, runtime: raw.runtime || null, keys, sha256: digest(keys) };
  }

  // Newest valid snapshot: current.json, or the newest readable history file if current.json
  // is damaged.
  loadSync() {
    try { const rec = this.parseRecord(fs.readFileSync(this.currentFile, 'utf8')); this.lastDigest = rec.sha256; return { ...rec, from: 'current.json' }; } catch { /* fall back */ }
    for (const name of this.listSync().reverse()) {
      try { const rec = this.parseRecord(fs.readFileSync(path.join(this.historyDir, name), 'utf8')); return { ...rec, from: 'history/' + name }; } catch { /* next */ }
    }
    return null;
  }

  listSync() {
    try { return fs.readdirSync(this.historyDir).filter(n => /^save-[0-9TZ.-]+-[a-f0-9]{8}\.json$/.test(n)).sort(); } catch { return []; }
  }

  readHistorySync(name) {
    if (!this.listSync().includes(name)) throw new Error('No such save backup.');
    return this.parseRecord(fs.readFileSync(path.join(this.historyDir, name), 'utf8'));
  }

  // Write a snapshot if it differs from the last one written. Returns { written, sha256 }.
  writeSync(keys, reason = 'mirror') {
    const clean = this.validateKeys(keys);
    const sha256 = digest(clean);
    if (sha256 === this.lastDigest) return { written: false, sha256 };
    const savedAt = this.now().toISOString();
    const record = { schema: VAULT_SCHEMA, savedAt, reason: String(reason).slice(0, 40), runtime: this.runtime, sha256, keys: clean };
    const text = JSON.stringify(record, null, 2) + '\n';
    const historyName = 'save-' + savedAt.replace(/:/g, '-') + '-' + sha256.slice(0, 8) + '.json';
    writeFileAtomicSync(path.join(this.historyDir, historyName), text);
    writeFileAtomicSync(this.currentFile, text);
    this.lastDigest = sha256;
    this.pruneSync();
    return { written: true, sha256, file: this.currentFile };
  }

  pruneSync() {
    const names = this.listSync();
    for (const name of names.slice(0, Math.max(0, names.length - this.historyLimit))) {
      try { fs.rmSync(path.join(this.historyDir, name), { force: true }); } catch { /* ignore */ }
    }
  }
}

// Which vault keys to put back into localStorage at launch: only those it lacks entirely.
function planRestore(vaultKeys, getExisting) {
  const restore = {};
  for (const [k, v] of Object.entries(vaultKeys || {})) if (getExisting(k) === null) restore[k] = v;
  return restore;
}

module.exports = { SaveVault, planRestore, digest, VAULT_SCHEMA };
