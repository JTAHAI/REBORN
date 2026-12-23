'use strict';
// Small filesystem helpers shared by the pack store, the save vault and the scripts.
// Everything here is plain Node so it can be unit-tested without Electron.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');

const HEX64 = /^[a-f0-9]{64}$/;

// Normalise a relative path from a manifest, URL or archive. Returns a posix path or throws.
// Rejects absolute paths, drive letters, backslashes, NUL, empty and dot segments so that
// nothing from a pack or a request can escape the directory it is resolved against.
function safeRelPath(input, { allowEmpty = false } = {}) {
  if (typeof input !== 'string') throw new Error('Path must be a string.');
  if (input.includes('\0')) throw new Error('Path contains NUL.');
  if (input.includes('\\')) throw new Error('Path contains a backslash: ' + input);
  if (/^[a-zA-Z]:/.test(input) || input.startsWith('/')) throw new Error('Path is absolute: ' + input);
  if (input === '') {
    if (allowEmpty) return '';
    throw new Error('Path is empty.');
  }
  const trailing = input.endsWith('/');
  const parts = input.split('/');
  if (trailing) parts.pop();
  for (const part of parts) {
    if (part === '' || part === '.' || part === '..') throw new Error('Path has an empty or dot segment: ' + input);
    if (/[<>:"|?*\u0000-\u001f]/.test(part)) throw new Error('Path has a character Windows cannot store: ' + input);
    if (/[. ]$/.test(part)) throw new Error('Path segment ends with a dot or space: ' + input);
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(part)) throw new Error('Path uses a reserved Windows name: ' + input);
  }
  return parts.join('/') + (trailing ? '/' : '');
}

// Join a validated posix relative path onto a base directory and confirm it stays inside.
function joinInside(base, rel) {
  const clean = safeRelPath(rel);
  const target = path.resolve(base, ...clean.split('/'));
  const root = path.resolve(base);
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Path escapes its root: ' + rel);
  return target;
}

async function sha256File(file, onBytes) {
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  await new Promise((resolve, reject) => {
    const stream = fs.createReadStream(file, { highWaterMark: 1 << 20 });
    stream.on('data', chunk => { hash.update(chunk); bytes += chunk.length; if (onBytes) onBytes(chunk.length); });
    stream.on('error', reject);
    stream.on('end', resolve);
  });
  return { sha256: hash.digest('hex'), bytes };
}

// Copy a file while hashing it, then fsync the copy. Returns the hash and size of what was written.
async function copyFileHashed(src, dest, onBytes) {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  const out = await fsp.open(dest, 'w');
  try {
    await new Promise((resolve, reject) => {
      const stream = fs.createReadStream(src, { highWaterMark: 1 << 20 });
      let chain = Promise.resolve();
      stream.on('data', chunk => {
        stream.pause();
        hash.update(chunk);
        bytes += chunk.length;
        chain = chain.then(() => out.write(chunk)).then(() => { if (onBytes) onBytes(chunk.length); stream.resume(); }, reject);
      });
      stream.on('error', reject);
      stream.on('end', () => chain.then(resolve, reject));
    });
    await out.sync();
  } finally {
    await out.close();
  }
  return { sha256: hash.digest('hex'), bytes };
}

function fsyncDirSync(dir) {
  // Windows cannot open a directory for fsync; that is fine because NTFS rename is already durable enough.
  if (process.platform === 'win32') return;
  try { const fd = fs.openSync(dir, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch { /* best effort */ }
}

function tempName(file) {
  return file + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
}

// Write text so a crash leaves either the old file or the new one, never half of either.
async function writeFileAtomic(file, text) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = tempName(file);
  const handle = await fsp.open(tmp, 'w');
  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  await renameWithRetry(tmp, file);
  fsyncDirSync(path.dirname(file));
}

function writeFileAtomicSync(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = tempName(file);
  const fd = fs.openSync(tmp, 'w');
  try { fs.writeFileSync(fd, text, 'utf8'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  let lastError;
  for (let attempt = 0; attempt < 8; attempt++) {
    try { fs.renameSync(tmp, file); fsyncDirSync(path.dirname(file)); return; } catch (error) {
      lastError = error;
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) break;
      const until = Date.now() + 25 * (attempt + 1); while (Date.now() < until) { /* brief spin: antivirus can hold new files on Windows */ }
    }
  }
  try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  throw lastError;
}

// Windows antivirus and indexers briefly lock freshly written files, so a rename can fail with EPERM.
async function renameWithRetry(from, to) {
  let lastError;
  for (let attempt = 0; attempt < 8; attempt++) {
    try { await fsp.rename(from, to); return; } catch (error) {
      lastError = error;
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) break;
      await new Promise(resolve => setTimeout(resolve, 50 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function writeJsonAtomic(file, value) {
  await writeFileAtomic(file, JSON.stringify(value, null, 2) + '\n');
}

async function readJson(file) {
  return JSON.parse(await fsp.readFile(file, 'utf8'));
}

async function exists(file) {
  try { await fsp.access(file); return true; } catch { return false; }
}

// Walk a directory and return posix relative paths of regular files. Symlinks are refused.
async function listFiles(root, { exclude = [] } = {}) {
  const out = [];
  async function walk(dir, prefix) {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (exclude.includes(entry.name)) continue;
      const rel = prefix ? prefix + '/' + entry.name : entry.name;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Symbolic links are not allowed in packs: ' + rel);
      if (entry.isDirectory()) await walk(full, rel);
      else if (entry.isFile()) out.push(rel);
    }
  }
  await walk(root, '');
  return out;
}

function compareVersions(a, b) {
  return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
}

module.exports = {
  HEX64, safeRelPath, joinInside, sha256File, copyFileHashed, writeFileAtomic, writeFileAtomicSync,
  writeJsonAtomic, readJson, exists, listFiles, renameWithRetry, compareVersions, fsyncDirSync,
};
