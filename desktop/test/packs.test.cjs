'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir, write, makeFullMap } = require('./helpers.cjs');
const layout = require('../config/pack-layout.json');
const edition = require('../config/edition.json');
const { PackStore, activate, rollback, prune, validatePackManifest, readActive } = require('../main/packs.cjs');
const { buildMapPacks, buildCorePack, locateFullMap, classify } = require('../main/pack-builder.cjs');
const { writePackArchive, installPackArchive, readArchiveManifest } = require('../main/pack-archive.cjs');

const MOUNT = edition.mapMount;

async function setup() {
  const work = tmpdir('packs');
  const website = path.join(work, 'website');
  write(path.join(website, 'play', 'index.html'), '<!doctype html><title>REBORN</title>');
  write(path.join(website, 'play', 'game-runtime.js'), 'window.REBORN={version:"t"};');
  write(path.join(website, 'downloads', 'big.zip'), 'zip');
  // a stale map inside the website must not leak into Game Core
  write(path.join(website, ...MOUNT.split('/').filter(Boolean), 'manifest.json'), '{"old":true}');
  write(path.join(website, ...MOUNT.split('/').filter(Boolean), 'CREDITS.md'), 'credits');
  const bundled = path.join(work, 'bundled');
  await buildCorePack({ websiteDir: website, outDir: path.join(bundled, 'game-core', '1.0.0'), version: '1.0.0', runtime: 'test', mapMount: MOUNT });
  const userRoot = path.join(work, 'user');
  const store = new PackStore({ roots: [{ dir: bundled, writable: false }, { dir: userRoot, writable: true }], requiredPacks: edition.requiredPacks, mapMount: MOUNT });
  return { work, website, bundled, userRoot, store };
}

async function importMap(env, version = 'R2-test-1', extra) {
  const extracted = path.join(env.work, 'REBORN_BUILD069-' + version);
  const fullMap = path.join(extracted, 'src', 'website', ...MOUNT.split('/').filter(Boolean));
  makeFullMap(fullMap, { version, extra });
  const found = await locateFullMap(extracted, MOUNT);
  assert.strictEqual(found, fullMap);
  const staging = path.join(env.userRoot, '.staging', 'import-' + version);
  const result = await buildMapPacks({ sourceDir: found, outRoot: staging, layout });
  const { finalizeStaged } = require('../main/packs.cjs');
  const changes = {};
  for (const { manifest, dir } of result.manifests) { await finalizeStaged(env.userRoot, dir, manifest); changes[manifest.id] = manifest.version; }
  await env.store.load();
  await activate(env.store, changes);
  return { result, extracted, fullMap };
}

test('layout sends village detail to Village HD and the rest to Base', () => {
  assert.strictEqual(classify('terrain/downtown/lod0_0_5m/x.glb', layout), 'nb-village-hd');
  assert.strictEqual(classify('terrain/downtown/lod2_8m/x.glb', layout), 'nb-base');
  assert.strictEqual(classify('street-detail/landmarks/landmark-manifest.json', layout), 'nb-village-hd');
  assert.strictEqual(classify('manifest.json', layout), 'nb-base');
});

test('every file of the real R1 file index lands in exactly one pack', () => {
  const index = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'website', ...MOUNT.split('/').filter(Boolean), 'file-index.json'), 'utf8'));
  const counts = {};
  for (const f of index.files) { const id = classify(f.path, layout); counts[id] = (counts[id] || 0) + f.bytes; }
  assert.deepStrictEqual(Object.keys(counts).sort(), ['nb-base', 'nb-village-hd']);
  assert.ok(counts['nb-village-hd'] > 500e6, 'village HD carries the 0.5 m and 2 m village terrain');
});

test('Game Core excludes the map and download binaries but keeps map credits', async () => {
  const env = await setup();
  await env.store.load();
  assert.ok(env.store.resolve('play/index.html'));
  assert.ok(env.store.resolve(MOUNT + 'CREDITS.md'));
  assert.strictEqual(env.store.resolve(MOUNT + 'manifest.json'), null);
  assert.strictEqual(env.store.resolve('downloads/big.zip'), null);
  assert.deepStrictEqual(env.store.missingRequired(), ['nb-base', 'nb-village-hd']);
});

test('importing an extracted Build 069 folder installs and activates both map packs', async () => {
  const env = await setup();
  await importMap(env);
  assert.deepStrictEqual(env.store.missingRequired(), []);
  assert.strictEqual(env.store.resolve(MOUNT + 'terrain/downtown/lod0_0_5m/downtown_r00_c00_lod0_05m.glb').pack, 'nb-village-hd');
  assert.strictEqual(env.store.resolve(MOUNT + 'manifest.json').pack, 'nb-base');
  assert.deepStrictEqual(await env.store.quickCheck(), []);
  assert.deepStrictEqual(await env.store.checkMapCoherence(), []);
  assert.deepStrictEqual(await env.store.fullVerify(), []);
});

test('import refuses a damaged extraction before installing anything', async () => {
  const env = await setup();
  const fullMap = makeFullMap(path.join(env.work, 'damaged'));
  fs.writeFileSync(path.join(fullMap, 'tiles/buildings/buildings_r00_c00.glb'), Buffer.alloc(150, 9)); // same size, different bytes
  await assert.rejects(buildMapPacks({ sourceDir: fullMap, outRoot: path.join(env.work, 'out'), layout }), /does not match file-index/);
  const missing = makeFullMap(path.join(env.work, 'half'));
  fs.rmSync(path.join(missing, 'terrain/region/lod1_4m/region_r00_c00_4m.glb'));
  await assert.rejects(buildMapPacks({ sourceDir: missing, outRoot: path.join(env.work, 'out2'), layout }), /Extract both ZIP parts/);
});

test('launch check notices a missing or truncated installed file', async () => {
  const env = await setup();
  await importMap(env);
  const entry = env.store.resolve(MOUNT + 'tiles/buildings/buildings_r00_c00.glb');
  fs.truncateSync(entry.file, 10);
  const problems = await env.store.quickCheck();
  assert.strictEqual(problems.length, 1);
  assert.match(problems[0].problem, /size 10/);
});

test('a survey update overrides single files, and rollback restores the previous version', async () => {
  const env = await setup();
  await importMap(env);
  const src = path.join(env.work, 'survey');
  write(path.join(src, 'terrain/region/lod1_4m/region_r00_c00_4m.glb'), Buffer.alloc(300, 42));
  const out = path.join(env.work, 'survey-out');
  const surveyLayout = { ...layout, rules: [], fallback: 'nb-survey-updates' };
  const built = await buildMapPacks({ sourceDir: src, outRoot: out, layout: surveyLayout, version: 'S1', strict: false });
  const archive = path.join(env.work, 'nb-survey-updates-S1.rebornpack');
  await writePackArchive(built.manifests[0].dir, archive);
  assert.strictEqual((await readArchiveManifest(archive)).id, 'nb-survey-updates');
  await installPackArchive(archive, env.userRoot);
  await env.store.load();
  await activate(env.store, { 'nb-survey-updates': 'S1' });
  const tile = env.store.resolve(MOUNT + 'terrain/region/lod1_4m/region_r00_c00_4m.glb');
  assert.strictEqual(tile.pack, 'nb-survey-updates');
  assert.strictEqual(fs.readFileSync(tile.file)[0], 42);

  // A second survey version, then roll back to the first.
  const src2 = path.join(env.work, 'survey2');
  write(path.join(src2, 'terrain/region/lod1_4m/region_r00_c00_4m.glb'), Buffer.alloc(300, 43));
  const built2 = await buildMapPacks({ sourceDir: src2, outRoot: out, layout: surveyLayout, version: 'S2', strict: false });
  const archive2 = path.join(env.work, 'nb-survey-updates-S2.rebornpack');
  await writePackArchive(built2.manifests[0].dir, archive2);
  await installPackArchive(archive2, env.userRoot);
  await env.store.load();
  await activate(env.store, { 'nb-survey-updates': 'S2' });
  assert.strictEqual(fs.readFileSync(env.store.resolve(MOUNT + 'terrain/region/lod1_4m/region_r00_c00_4m.glb').file)[0], 43);
  await rollback(env.store, 'nb-survey-updates');
  assert.strictEqual(fs.readFileSync(env.store.resolve(MOUNT + 'terrain/region/lod1_4m/region_r00_c00_4m.glb').file)[0], 42);
  const record = await readActive(env.userRoot);
  assert.strictEqual(record.active['nb-survey-updates'], 'S1');
  assert.strictEqual(record.previous['nb-survey-updates'], 'S2');
});

test('an update that would leave holes in the town is refused and nothing changes', async () => {
  const env = await setup();
  await importMap(env);
  const before = JSON.stringify(await readActive(env.userRoot));
  // A survey pack that ships a new manifest pointing at a tile nobody provides.
  const src = path.join(env.work, 'bad-survey');
  write(path.join(src, 'manifest.json'), JSON.stringify({ version: 'X', tiles: [{ path: 'tiles/buildings/does_not_exist.glb' }] }));
  const built = await buildMapPacks({ sourceDir: src, outRoot: path.join(env.work, 'bad-out'), layout: { ...layout, rules: [], fallback: 'nb-survey-updates' }, version: 'BAD1', strict: false });
  const archive = path.join(env.work, 'bad.rebornpack');
  await writePackArchive(built.manifests[0].dir, archive);
  await installPackArchive(archive, env.userRoot);
  await env.store.load();
  await assert.rejects(activate(env.store, { 'nb-survey-updates': 'BAD1' }), /not activated/);
  assert.strictEqual(JSON.stringify(await readActive(env.userRoot)), before);
  await env.store.load();
  assert.strictEqual(env.store.resolve(MOUNT + 'manifest.json').pack, 'nb-base');
});

test('a tampered archive is rejected and leaves no staged files behind', async () => {
  const env = await setup();
  await importMap(env);
  const src = path.join(env.work, 'survey');
  write(path.join(src, 'terrain/region/lod1_4m/region_r00_c00_4m.glb'), Buffer.alloc(300, 42));
  const built = await buildMapPacks({ sourceDir: src, outRoot: path.join(env.work, 'o'), layout: { ...layout, rules: [], fallback: 'nb-survey-updates' }, version: 'T1', strict: false });
  const archive = path.join(env.work, 't.rebornpack');
  await writePackArchive(built.manifests[0].dir, archive);
  const bytes = fs.readFileSync(archive);
  bytes[bytes.length - 1024 - 512 + 10] ^= 0xff; // flip a byte inside the last file's data (300 bytes, padded to 512)
  fs.writeFileSync(archive, bytes);
  await assert.rejects(installPackArchive(archive, env.userRoot), /Verification failed/);
  const staging = path.join(env.userRoot, '.staging');
  assert.deepStrictEqual(fs.existsSync(staging) ? fs.readdirSync(staging).filter(n => n.startsWith('nb-survey')) : [], []);
  assert.ok(!fs.existsSync(path.join(env.userRoot, 'nb-survey-updates', 'T1')));
});

test('pack manifests with escaping paths are refused', () => {
  const base = { schema: 'reborn-pack-v1', id: 'nb-base', version: '1', priority: 1, mount: '', files: [] };
  assert.throws(() => validatePackManifest({ ...base, files: [{ path: '../evil.js', bytes: 1, sha256: 'a'.repeat(64) }] }));
  assert.throws(() => validatePackManifest({ ...base, mount: '../' }));
  assert.throws(() => validatePackManifest({ ...base, files: [{ path: 'A.glb', bytes: 1, sha256: 'a'.repeat(64) }, { path: 'a.glb', bytes: 1, sha256: 'b'.repeat(64) }] }), /Duplicate/);
});

test('prune keeps the active and rollback versions only', async () => {
  const env = await setup();
  await importMap(env, 'R2-test-1');
  await importMap(env, 'R2-test-2');
  await importMap(env, 'R2-test-3');
  const removed = await prune(env.store);
  assert.deepStrictEqual(removed.sort(), ['nb-base/R2-test-1', 'nb-village-hd/R2-test-1']);
  assert.ok(fs.existsSync(path.join(env.userRoot, 'nb-base', 'R2-test-2')));
  assert.ok(fs.existsSync(path.join(env.userRoot, 'nb-base', 'R2-test-3')));
});
