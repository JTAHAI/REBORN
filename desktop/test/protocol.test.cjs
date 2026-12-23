'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { tmpdir, write } = require('./helpers.cjs');
const { createHandler, requestPath, parseRange, mimeFor } = require('../main/protocol.cjs');

function setup() {
  const dir = tmpdir('proto');
  const files = {
    'play/index.html': '<!doctype html><p>game</p>',
    'play/game-runtime.js': 'console.log(1)',
    'play/assets/worlds/north-berwick/full-map/tiles/a.glb': Buffer.from('0123456789'),
  };
  const index = new Map();
  for (const [rel, data] of Object.entries(files)) { const f = path.join(dir, 'core', rel); write(f, data); index.set(rel, { file: f, bytes: Buffer.byteLength(data) }); }
  write(path.join(dir, 'ui', 'setup.html'), '<p>setup</p>');
  return createHandler({ resolve: rel => index.get(rel) || null, desktopUiDir: path.join(dir, 'ui') });
}
const req = (url, headers = {}, method = 'GET') => ({ url, method, headers: new Headers(headers) });

test('serves the game with the right types and strips cache-busting queries', async () => {
  const handle = setup();
  const page = await handle(req('reborn://app/play/'));
  assert.strictEqual(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const js = await handle(req('reborn://app/play/game-runtime.js?v=f59fullmap68a'));
  assert.strictEqual(await js.text(), 'console.log(1)');
  assert.match(js.headers.get('content-type'), /javascript/);
  const glb = await handle(req('reborn://app/play/assets/worlds/north-berwick/full-map/tiles/a.glb'));
  assert.strictEqual(glb.headers.get('content-type'), 'model/gltf-binary');
});

test('redirects a folder without its slash so relative URLs keep working', async () => {
  const r = await setup()(req('reborn://app/play'));
  assert.strictEqual(r.status, 301);
  assert.strictEqual(r.headers.get('location'), '/play/');
});

test('missing assets are a plain-text 404, never HTML', async () => {
  const r = await setup()(req('reborn://app/play/assets/worlds/north-berwick/full-map/tiles/missing.glb'));
  assert.strictEqual(r.status, 404);
  assert.ok(!(await r.text()).includes('<'));
});

test('refuses traversal, other hosts and writes', async () => {
  const handle = setup();
  assert.strictEqual((await handle(req('reborn://app/play/%2e%2e/%2e%2e/secret'))).status, 404); // the URL parser folds the dots away; it cannot climb above the root
  assert.strictEqual((await handle(req('reborn://app/play/..%5c..%5cwin.ini'))).status, 400);
  assert.strictEqual((await handle(req('reborn://evil/play/index.html'))).status, 404);
  assert.strictEqual((await handle(req('reborn://app/play/index.html', {}, 'POST'))).status, 405);
  assert.strictEqual((await handle(req('reborn://app/__desktop/../play/index.html'))).status, 200); // URL parser normalises this to /play/index.html
});

test('serves the desktop setup page and byte ranges', async () => {
  const handle = setup();
  assert.strictEqual(await (await handle(req('reborn://app/__desktop/setup.html'))).text(), '<p>setup</p>');
  const part = await handle(req('reborn://app/play/assets/worlds/north-berwick/full-map/tiles/a.glb', { range: 'bytes=2-4' }));
  assert.strictEqual(part.status, 206);
  assert.strictEqual(await part.text(), '234');
  assert.strictEqual(part.headers.get('content-range'), 'bytes 2-4/10');
  const bad = await handle(req('reborn://app/play/assets/worlds/north-berwick/full-map/tiles/a.glb', { range: 'bytes=50-60' }));
  assert.strictEqual(bad.status, 416);
});

test('helpers', () => {
  assert.deepStrictEqual(parseRange('bytes=-3', 10), { start: 7, end: 9 });
  assert.strictEqual(mimeFor('a/manifest.webmanifest'), 'application/manifest+json');
  assert.strictEqual(requestPath('reborn://app/', { scheme: 'reborn', host: 'app' }).rel, 'index.html');
});
