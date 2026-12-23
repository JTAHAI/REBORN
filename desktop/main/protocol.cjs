'use strict';
// The reborn://app/ URL space.
//
// The game is a static website that loads everything with relative URLs, so the desktop shell
// serves it from a fixed private origin instead of a local web server. A fixed origin matters:
// localStorage (the game's save) is keyed by origin, and a localhost server on a random port
// would lose the save on every launch.
//
// Paths resolve through the active pack index (Game Core underneath, map packs on top). The
// desktop's own setup pages live under /__desktop/. Missing files return a plain-text 404,
// never HTML, which is what the game's hosting contract expects for missing assets.
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { joinInside } = require('./fsutil.cjs');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.cjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.avif': 'image/avif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.gif': 'image/gif', '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.m4a': 'audio/mp4', '.opus': 'audio/ogg',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.xml': 'application/xml', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.zip': 'application/zip', '.pdf': 'application/pdf',
  '.u16': 'application/octet-stream', '.bin': 'application/octet-stream',
};

function mimeFor(rel) {
  const name = rel.slice(rel.lastIndexOf('/') + 1).toLowerCase();
  if (name === 'manifest.webmanifest') return MIME['.webmanifest'];
  const dot = name.lastIndexOf('.');
  return (dot >= 0 && MIME[name.slice(dot)]) || 'application/octet-stream';
}

// Turn a request URL into a website-relative path, or a reason it is refused.
function requestPath(urlString, { scheme, host }) {
  let url;
  try { url = new URL(urlString); } catch { return { status: 400 }; }
  if (url.protocol !== scheme + ':' || url.hostname !== host) return { status: 404 };
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return { status: 400 }; }
  if (pathname.includes('\0') || pathname.includes('\\')) return { status: 400 };
  const parts = pathname.split('/').filter(Boolean);
  if (parts.some(p => p === '.' || p === '..')) return { status: 400 };
  let rel = parts.join('/');
  const isDir = pathname.endsWith('/') || rel === '';
  if (isDir) rel = rel ? rel + '/index.html' : 'index.html';
  return { status: 200, rel, isDir, search: url.search };
}

function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start, end;
  if (m[1] === '') { const n = Number(m[2]); start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= size) return { invalid: true };
  return { start, end };
}

function textResponse(status, text, extra = {}) {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
}

// resolve(rel) -> { file, bytes } | null  (the active pack index)
// desktopUiDir: folder with the shell's own pages, served under /__desktop/
function createHandler({ resolve, desktopUiDir, scheme = 'reborn', host = 'app', onServe }) {
  function locate(rel) {
    if (rel.startsWith('__desktop/')) {
      if (!desktopUiDir) return null;
      try {
        const file = joinInside(desktopUiDir, rel.slice('__desktop/'.length));
        const st = fs.statSync(file);
        return st.isFile() ? { file, bytes: st.size } : null;
      } catch { return null; }
    }
    return resolve(rel);
  }

  return async function handle(request) {
    const method = request.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') return textResponse(405, 'Method not allowed', { Allow: 'GET, HEAD' });
    const parsed = requestPath(request.url, { scheme, host });
    if (parsed.status !== 200) return textResponse(parsed.status, parsed.status === 400 ? 'Bad request' : 'Not found');
    let entry = locate(parsed.rel);
    if (!entry && !parsed.isDir && !/\.[A-Za-z0-9]+$/.test(parsed.rel) && locate(parsed.rel + '/index.html')) {
      // "/play" -> "/play/" so the page's relative URLs resolve correctly.
      return new Response(null, { status: 301, headers: { Location: '/' + parsed.rel + '/' + (parsed.search || '') } });
    }
    if (!entry) { if (onServe) onServe({ rel: parsed.rel, status: 404 }); return textResponse(404, 'Not found'); }
    let size = entry.bytes;
    try { size = fs.statSync(entry.file).size; } catch { if (onServe) onServe({ rel: parsed.rel, status: 404 }); return textResponse(404, 'Not found'); }
    const headers = {
      'Content-Type': mimeFor(parsed.rel), 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
    };
    const rangeHeader = request.headers && typeof request.headers.get === 'function' ? request.headers.get('range') : null;
    let start = 0, end = size - 1, status = 200;
    if (rangeHeader) {
      const range = parseRange(rangeHeader, size);
      if (range && range.invalid) return textResponse(416, 'Range not satisfiable', { 'Content-Range': 'bytes */' + size });
      if (range) { start = range.start; end = range.end; status = 206; headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size; }
    }
    headers['Content-Length'] = String(size === 0 ? 0 : end - start + 1);
    if (onServe) onServe({ rel: parsed.rel, status });
    if (method === 'HEAD' || size === 0) return new Response(null, { status, headers });
    const body = Readable.toWeb(fs.createReadStream(entry.file, { start, end }));
    return new Response(body, { status, headers });
  };
}

module.exports = { createHandler, requestPath, parseRange, mimeFor, MIME };
