'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

function tmpdir(label) { return fs.mkdtempSync(path.join(os.tmpdir(), 'reborn-' + label + '-')); }
function write(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); }
function sha(data) { return crypto.createHash('sha256').update(data).digest('hex'); }

// A small stand-in for the North Berwick full-map folder with the same shape as the real one.
function makeFullMap(dir, { version = 'R2-test-1', extra = {} } = {}) {
  const files = {
    'CREDITS.md': 'credits',
    'RUNTIME.md': 'runtime',
    'heightfield_metadata.json': '{}',
    'heights/region_16m.u16': Buffer.alloc(64, 1),
    'heights/downtown/lod1_2m/downtown_r00_c00_lod1_2m.u16': Buffer.alloc(32, 2),
    'terrain/region/lod1_4m/region_r00_c00_4m.glb': Buffer.alloc(300, 3),
    'terrain/downtown/lod2_8m/downtown_r00_c00_lod2_8m.glb': Buffer.alloc(100, 4),
    'terrain/downtown/lod1_2m/downtown_r00_c00_lod1_2m.glb': Buffer.alloc(200, 5),
    'terrain/downtown/lod0_0_5m/downtown_r00_c00_lod0_05m.glb': Buffer.alloc(900, 6),
    'tiles/buildings/buildings_r00_c00.glb': Buffer.alloc(150, 7),
    'textures/region_2025.jpg': Buffer.alloc(80, 8),
    'licenses/ODbL.txt': 'odbl',
    ...extra,
  };
  const tiles = Object.keys(files).filter(p => p.endsWith('.glb')).map(p => ({ id: p, path: p }));
  files['manifest.json'] = JSON.stringify({ schema: 'north-berwick-runtime/1', version, tiles, textures: [{ path: 'textures/region_2025.jpg' }] });
  for (const [rel, data] of Object.entries(files)) write(path.join(dir, ...rel.split('/')), data);
  const index = Object.entries(files).filter(([rel]) => rel !== 'manifest.json').map(([rel, data]) => ({ path: rel, bytes: Buffer.byteLength(data), sha256: sha(data) }));
  write(path.join(dir, 'file-index.json'), JSON.stringify({ schema: 'north-berwick-runtime-files-v1', version, files: index }));
  return dir;
}

module.exports = { tmpdir, write, sha, makeFullMap };
