'use strict';
// .rebornpack files: a plain, uncompressed ustar archive whose first entry is pack.json and
// whose remaining entries are files/<path>. Map data (GLB, JPEG, u16) barely compresses, so
// skipping compression keeps installs fast and lets the installer verify while it extracts.
//
// The reader only accepts regular files, refuses links and devices, refuses any path that is
// not listed in pack.json, and checks every file's size and SHA-256 before the pack is moved
// into place. Nothing is executed from an archive.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { safeRelPath, joinInside } = require('./fsutil.cjs');
const { validatePackManifest, stagingDir, finalizeStaged } = require('./packs.cjs');

const BLOCK = 512;

function octal(value, width) {
  const s = value.toString(8);
  if (s.length > width - 1) throw new Error('Value too large for tar header.');
  return s.padStart(width - 1, '0') + '\0';
}

function splitName(name) {
  const buf = Buffer.from(name, 'utf8');
  if (buf.length <= 100) return { name, prefix: '' };
  for (let i = name.lastIndexOf('/'); i > 0; i = name.lastIndexOf('/', i - 1)) {
    const prefix = name.slice(0, i), rest = name.slice(i + 1);
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(rest) <= 100) return { name: rest, prefix };
  }
  throw new Error('Path too long for a pack archive: ' + name);
}

function header(name, size, mtime) {
  const h = Buffer.alloc(BLOCK, 0);
  const parts = splitName(name);
  h.write(parts.name, 0, 100, 'utf8');
  h.write(octal(0o644, 8), 100, 8, 'ascii');
  h.write(octal(0, 8), 108, 8, 'ascii');
  h.write(octal(0, 8), 116, 8, 'ascii');
  h.write(octal(size, 12), 124, 12, 'ascii');
  h.write(octal(mtime, 12), 136, 12, 'ascii');
  h.fill(0x20, 148, 156);
  h.write('0', 156, 1, 'ascii');
  h.write('ustar\0', 257, 6, 'ascii');
  h.write('00', 263, 2, 'ascii');
  h.write(parts.prefix, 345, 155, 'utf8');
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += h[i];
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  return h;
}

function cstr(buf, start, len) {
  const slice = buf.subarray(start, start + len);
  const end = slice.indexOf(0);
  return slice.subarray(0, end < 0 ? len : end).toString('utf8');
}

function parseHeader(h) {
  if (h.every(b => b === 0)) return null;
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += i >= 148 && i < 156 ? 0x20 : h[i];
  const recorded = parseInt(cstr(h, 148, 8).trim(), 8);
  if (recorded !== sum) throw new Error('Pack archive header checksum is wrong.');
  const name = cstr(h, 0, 100), prefix = cstr(h, 345, 155);
  const size = parseInt(cstr(h, 124, 12).trim() || '0', 8);
  if (!Number.isSafeInteger(size) || size < 0) throw new Error('Pack archive entry has an invalid size.');
  return { name: prefix ? prefix + '/' + name : name, size, type: String.fromCharCode(h[156] || 48) };
}

// Write a pack directory (pack.json + files/) into a .rebornpack archive.
async function writePackArchive(packDir, outFile, { onProgress } = {}) {
  const manifest = validatePackManifest(JSON.parse(await fsp.readFile(path.join(packDir, 'pack.json'), 'utf8')));
  await fsp.mkdir(path.dirname(outFile), { recursive: true });
  const tmp = outFile + '.partial';
  const out = await fsp.open(tmp, 'w');
  const mtime = Math.floor(Date.now() / 1000);
  let done = 0;
  try {
    const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    await out.write(header('pack.json', manifestBuf.length, mtime));
    await out.write(manifestBuf);
    await out.write(Buffer.alloc((BLOCK - (manifestBuf.length % BLOCK)) % BLOCK));
    for (const f of manifest.files) {
      const src = joinInside(path.join(packDir, 'files'), f.path);
      const st = await fsp.stat(src);
      if (st.size !== f.bytes) throw new Error('Size of ' + f.path + ' does not match pack.json.');
      await out.write(header('files/' + f.path, f.bytes, mtime));
      const hash = crypto.createHash('sha256');
      for await (const chunk of fs.createReadStream(src, { highWaterMark: 1 << 20 })) {
        hash.update(chunk);
        await out.write(chunk);
        done += chunk.length;
        if (onProgress) onProgress({ doneBytes: done, totalBytes: manifest.totalBytes });
      }
      if (hash.digest('hex') !== f.sha256) throw new Error('Hash of ' + f.path + ' does not match pack.json.');
      await out.write(Buffer.alloc((BLOCK - (f.bytes % BLOCK)) % BLOCK));
    }
    await out.write(Buffer.alloc(BLOCK * 2));
    await out.sync();
  } finally {
    await out.close();
  }
  await fsp.rename(tmp, outFile);
  return manifest;
}

async function readExact(handle, length, position) {
  const buf = Buffer.alloc(length);
  let got = 0;
  while (got < length) {
    const { bytesRead } = await handle.read(buf, got, length - got, position + got);
    if (!bytesRead) throw new Error('Pack archive ends early.');
    got += bytesRead;
  }
  return buf;
}

// Read only pack.json from an archive (for showing what a file contains before installing).
async function readArchiveManifest(file) {
  const handle = await fsp.open(file, 'r');
  try {
    const h = parseHeader(await readExact(handle, BLOCK, 0));
    if (!h || h.name !== 'pack.json' || h.size > 64 * 1024 * 1024) throw new Error('The first entry of a .rebornpack must be pack.json.');
    return validatePackManifest(JSON.parse((await readExact(handle, h.size, BLOCK)).toString('utf8')));
  } finally {
    await handle.close();
  }
}

// Extract and verify an archive into staging, then move it into the writable pack root.
async function installPackArchive(file, writableRoot, { onProgress } = {}) {
  const handle = await fsp.open(file, 'r');
  let staged = null;
  try {
    const first = parseHeader(await readExact(handle, BLOCK, 0));
    if (!first || first.name !== 'pack.json' || first.size > 64 * 1024 * 1024) throw new Error('The first entry of a .rebornpack must be pack.json.');
    const manifest = validatePackManifest(JSON.parse((await readExact(handle, first.size, BLOCK)).toString('utf8')));
    const expected = new Map(manifest.files.map(f => [f.path, f]));
    const seen = new Set();
    staged = stagingDir(writableRoot, manifest.id, manifest.version);
    let pos = BLOCK + Math.ceil(first.size / BLOCK) * BLOCK;
    let done = 0;
    for (;;) {
      const h = parseHeader(await readExact(handle, BLOCK, pos));
      pos += BLOCK;
      if (!h) break;
      if (h.type === '5') continue; // directory entries carry no data
      if (h.type !== '0') throw new Error('Pack archive contains an entry that is not a regular file: ' + h.name);
      if (!h.name.startsWith('files/')) throw new Error('Unexpected entry in pack archive: ' + h.name);
      const rel = safeRelPath(h.name.slice('files/'.length));
      const want = expected.get(rel);
      if (!want) throw new Error('Pack archive contains a file that pack.json does not list: ' + rel);
      if (seen.has(rel)) throw new Error('Pack archive lists a file twice: ' + rel);
      if (h.size !== want.bytes) throw new Error('Size of ' + rel + ' does not match pack.json.');
      seen.add(rel);
      const dest = joinInside(path.join(staged, 'files'), rel);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      const out = await fsp.open(dest, 'w');
      const hash = crypto.createHash('sha256');
      try {
        let remaining = h.size, p = pos;
        const buf = Buffer.alloc(1 << 20);
        while (remaining > 0) {
          const { bytesRead } = await handle.read(buf, 0, Math.min(buf.length, remaining), p);
          if (!bytesRead) throw new Error('Pack archive ends early.');
          const chunk = buf.subarray(0, bytesRead);
          hash.update(chunk);
          await out.write(chunk);
          remaining -= bytesRead; p += bytesRead; done += bytesRead;
          if (onProgress) onProgress({ pack: manifest.id, doneBytes: done, totalBytes: manifest.totalBytes });
        }
        await out.sync();
      } finally {
        await out.close();
      }
      if (hash.digest('hex') !== want.sha256) throw new Error('Verification failed for ' + rel + ' in ' + manifest.id + '.');
      pos += Math.ceil(h.size / BLOCK) * BLOCK;
    }
    const missing = manifest.files.filter(f => !seen.has(f.path));
    if (missing.length) throw new Error('Pack archive is missing ' + missing.length + ' file(s), first: ' + missing[0].path);
    await fsp.writeFile(path.join(staged, 'pack.json'), JSON.stringify(manifest, null, 2) + '\n');
    const result = await finalizeStaged(writableRoot, staged, manifest);
    staged = null;
    return { manifest, ...result };
  } finally {
    await handle.close();
    if (staged) await fsp.rm(staged, { recursive: true, force: true });
  }
}

module.exports = { writePackArchive, readArchiveManifest, installPackArchive, parseHeader, header };
