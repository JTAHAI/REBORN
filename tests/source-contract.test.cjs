'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const workspace = path.resolve(__dirname, '..');
const root = path.join(workspace, 'src/website');
const play = path.join(root, 'play');
const version = '0.64.0-world-atmosphere-p067';
const cache = 'f58atmosphere67';
const standalone = 'REBORN-PASS-58-WORLD-ATMOSPHERE-Standalone.zip';
const completed = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01','D07'];
const {html: gameHtml, productionSource, runtimeSource, order: productionOrder, source: productionFile} = require('./production-source.cjs').load(play);
const results = [];

function read(relative) { return fs.readFileSync(path.join(root, relative), 'utf8'); }
function json(relative) { return JSON.parse(read(relative)); }
function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function test(name, fn) {
  try { fn(); results.push({ name, status: 'passed' }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, status: 'failed', error: error.stack || String(error) }); console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1; }
}
function walk(directory) {
  const output = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) output.push(...walk(full)); else output.push(full);
  }
  return output;
}

// 1
test('release metadata is current, duplicated exactly and remains pre-RC', () => {
  const release = json('release.json');
  assert.deepEqual(json('play/release.json'), release);
  assert.equal(release.runtime, version);
  assert.equal(release.pass, 58);
  assert.equal(release.build, 67);
  assert.equal(release.cacheTag, cache);
  assert.equal(release.title, 'Unified Lighting, Weather & Visibility Candidate');
  assert.equal(release.standaloneZip, standalone);
  assert.equal(release.architecture, 'static-front-end-only');
  assert.equal(release.status, 'playable-pre-alpha');
  assert.equal(release.remainingPasses, null);
  assert.deepEqual(release.completedWorkOrders, completed);
  assert.deepEqual(release.completedThisPass, ['D07']);
  assert.deepEqual(release.nextReadyWorkOrders, ['C06','D04','E03','E04','J02','J03','J04','J05']);
  assert.deepEqual(release.advancedWorkOrders, ['D04','D05','D06','C06','E03','E04','J02','J03']);
});

// 2
test('exact Pass 57 rollback baseline hashes are recorded', () => {
  const baseline = json('release.json').sourceBaseline;
  assert.equal(baseline.runtime, '0.63.0-blackwater-coherence-p066');
  assert.equal(baseline.pass, 57);
  assert.equal(baseline.build, 66);
  assert.equal(baseline.fullWebsiteSha256, '74ee98f378bf1b88f43721e5dad31a99c0e9bf9ba79d90434648ee65fc8ee8ff');
  assert.equal(baseline.standaloneSha256, '64ec447fd76b789ecb51844b56ba8bbaf6039a2201e36283aababbe94e22fd48');
  assert.equal(baseline.evidenceSha256, 'da6875d3e56ef4a6f379784c33bdcc8fbb7a96610fe21e4b03db34e20b3e6d57');
  assert.equal(baseline.verificationSha256, '5f3a294fbc3b3a40d971b48bcf92f6cfa88a8767579e5e06bf5869c768b65918');
  assert.equal(baseline.playIndexSha256, '366ab3c836644530b1ffc0ce01c3a95b735edfa47d6cd5a72820c96b9a4357b9');
  assert.equal(baseline.sourceTreeSha256, '4d78d5d3127230ea4cb90e4d84fde2080f065d167b08ec90995afbe9f2df8c30');
});

// 3
test('runtime helpers and extracted modules load synchronously in their pinned order', () => {
  const early = ['runtime-integrity.js','audio-system.js','accessibility-system.js','load-recovery.js','source-boundaries.js'];
  for (let index=1; index<early.length; index++) assert.ok(productionOrder(early[index]) > productionOrder(early[index-1]), early[index]);
  const extracted = ['core-simulation.js','story-runtime.js','world-scene.js','vehicle-runtime.js','scene-dressing.js','reflection-capture.js','renderer-runtime.js','input-runtime.js','audio-runtime.js','game-runtime.js'];
  for (let index=0; index<extracted.length; index++) {
    assert.equal(productionOrder(extracted[index]), productionOrder('core-simulation.js') + index, extracted[index]);
    const tag = new RegExp(`<script src=["']\\./${extracted[index].replace('.', '\\.')}\\?v=${cache}["']><\\/script>`);
    assert.match(gameHtml, tag);
  }
  assert.ok(productionOrder('source-boundaries.js') < productionOrder('core-simulation.js'));
  assert.ok(productionFile('core-simulation.js').includes(`const VERSION = '${version}';`));
  assert.match(productionFile('core-simulation.js'), /const DT = 1 \/ 120;/);
});

// 4
test('phase-locked cadence and protected gameplay shortcuts remain intact', () => {
  for (const marker of ['new RebornRuntimeIntegrity.PhaseLockedFrameGate()','releaseFrameGate.admit(timestamp,releaseFrameInterval)','presentedFps:fps,rafFps','RebornRuntimeIntegrity.isPlainGameplayShortcut(e,e.code)']) assert.ok(productionSource.includes(marker), marker);
  assert.ok(!productionSource.includes('timestamp-releaseRenderStamp<releaseFrameInterval'));
});

// 5
test('D01 world transition capsules preserve simulation and route state', () => {
  for (const marker of ["schema:'reborn-simulation-state-v1'",'randomState:this.random.getState?.()??null','pickups:this.world.pickups.map',"schema:'reborn-world-transition-v1'",'function captureWorldTransition(label)','function restoreWorldTransition(value)','verticalSlice:verticalSliceSnapshot()']) assert.ok(productionSource.includes(marker), marker);
  assert.ok(productionSource.includes("throw new Error('Simulation state belongs to a different world.')"));
});

// 6
test('D02 collision uses renderer-matched oriented footprints', () => {
  for (const marker of ['function footprintAabb(o,padding=0)','function circleFootprintContact(o,x,z,radius=0)','function segmentIntersectsFootprint(o,a,b,padding=0)','const contact=circleFootprintContact(building,c.x,c.z,radius)','if(segmentIntersectsFootprint(o,a,b))return true']) assert.ok(productionSource.includes(marker), marker);
  assert.ok(!productionSource.includes('Math.abs(c.x-building.x)<building.w/2+radius'));
});

// 7
test('B04 uses one unified governor decision and protected roles', () => {
  const source = productionFile('game-runtime.js');
  const block = source.slice(source.indexOf('function releaseRenderDue(timestamp)'), source.indexOf('function releaseSnapshot()'));
  assert.equal((block.match(/resolveGovernorDecision\(/g) || []).length, 1);
  assert.ok(productionSource.includes("this.governorPolicy='unified-governor-arbiter-v1'"));
  assert.ok(productionSource.includes('o.hero||o.missionCritical||o.studio'));
  assert.deepEqual(json('release.json').protectedRenderRoles, ['hero','mission']);
});

// 8
test('B05 separates actual pass work from explicit estimates', () => {
  for (const marker of ["renderAccountingSchema='reborn-render-accounting-v1'","schema:'reborn-resource-estimate-v1'",'trianglesSubmitted','instancesSubmitted','mipmapGenerations','matchesPlan',"'driver allocation overhead'"]) assert.ok(productionSource.includes(marker), marker);
});

// 9
test('B06 graphics recovery remains retryable and destructive', () => {
  for (const marker of ["schema:'reborn-graphics-recovery-v1'",'handleContextLost(event)','handleContextRestored()',"WEBGL_lose_context",'REBORN_GRAPHICS_RECOVERY','deferredGovernorResizeCompleted']) assert.ok(productionSource.includes(marker), marker);
  assert.ok(fs.readFileSync(path.join(workspace, 'tests/graphics-recovery.py'), 'utf8').includes('window.REBORN_GRAPHICS_RECOVERY.run()'));
});

// 10
test('checked-in MkIV oracle is independent and complete', () => {
  const oracle = json('play/assets/vehicles/jetta-mkiv/component-oracle.json');
  assert.equal(oracle.schema, 'reborn-mkiv-component-oracle-v1');
  assert.equal(oracle.source.sha256, 'ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f');
  assert.equal(oracle.totals.componentCount, 30);
  assert.equal(oracle.totals.sourcePrimitiveCount, 107);
  assert.equal(oracle.totals.vertexCount, 120933);
  assert.equal(oracle.totals.triangleCount, 147954);
});

// 11
test('production model loader consumes the oracle and fails closed', () => {
  for (const marker of ["const FACTORY_ORACLE='assets/vehicles/jetta-mkiv/component-oracle.json';",'RebornButtercupFinish.validateFinishContract','RebornVerticalSlice.validateVehicleContract',"throw new Error('Component oracle mismatch: ","throw new Error('Merged material batch count differs from oracle')",'factoryModel.oracleOk=true;factoryModel.ready=true']) assert.ok(productionSource.includes(marker), marker);
});

// 12
test('imported geometry retains audit-only Canvas faces', () => {
  assert.ok(productionSource.includes('const factoryVisualAuditRequested=globalThis.__REBORN_ENABLE_VISUAL_AUDIT__===true'));
  assert.ok(productionSource.includes('if(factoryVisualAuditRequested)faces.push({pts:points,normal:[0,1,0]})'));
  assert.ok(productionSource.includes('group.faces.push(...geometry.faces)'));
});

// 13
test('fixed production-renderer capture API has four viewpoints', () => {
  for (const scene of ['front-three-quarter','rear-three-quarter','driver-side','roof-front']) assert.ok(productionSource.includes(`'${scene}'`));
  assert.ok(productionSource.includes('window.REBORN_VISUAL_AUDIT=Object.freeze'));
});

// 14
test('fixed-capture manifest pins real PNG hashes and dimensions', () => {
  const manifest = json('play/audit/fixed-captures/canvas-compatibility/manifest.json');
  assert.equal(manifest.runtime, version);
  assert.equal(manifest.captures.length, 4);
  for (const capture of manifest.captures) {
    const file = path.join(play, 'audit/fixed-captures/canvas-compatibility', capture.file);
    assert.equal(sha256(file), capture.sha256, capture.id);
    assert.deepEqual(capture.dimensions, [960,540]);
  }
});

// 15
test('pixel regression is a comparator with destructive proof', () => {
  const source = fs.readFileSync(path.join(workspace, 'tests/visual-regression.py'), 'utf8');
  assert.ok(source.includes('ImageChops.difference'));
  assert.ok(source.includes('candidateRepeatByteIdentical'));
  assert.ok(source.includes('negativeComparatorTest'));
});

// 16
test('service worker installs the generated complete Pass 58 shell', () => {
  const sw = read('play/sw.js');
  const manifest = json('play/shell-manifest.json');
  assert.ok(sw.includes("importScripts('./offline-shell.js')"));
  assert.ok(sw.includes("const MANIFEST_URL=new URL('./shell-manifest.json',SCOPE).href"));
  assert.ok(!/const SHELL\s*=/.test(sw));
  assert.ok(!sw.includes('cache.addAll'));
  assert.equal(manifest.schema, 'reborn-offline-shell-manifest-v1');
  assert.equal(manifest.runtime, version);
  assert.equal(manifest.pass, 58);
  assert.equal(manifest.build, 67);
  assert.ok(manifest.assetCount >= 148);
  assert.equal(manifest.policy.preserveSaveData, true);
  assert.equal(manifest.policy.previousGenerationFallback, true);
  assert.equal(manifest.policy.explicitRepair, true);
  const assets = new Set(manifest.assets.map((asset) => asset.path));
  for (const asset of ['core-simulation.js','story-runtime.js','world-scene.js','vehicle-runtime.js','scene-dressing.js','reflection-capture.js','renderer-runtime.js','input-runtime.js','audio-runtime.js','game-runtime.js','source-boundaries.js','contracts/source-boundaries-contract.json','north-berwick-world-expansion.js','contracts/north-berwick-world-contract.json','contracts/north-berwick-world-captures.json']) assert.ok(assets.has(asset), asset);
});

// 17
test('current website links to Build 067 standalone and current release card', () => {
  const redirects = read('_redirects');
  const home = read('index.html');
  assert.ok(redirects.includes(`/downloads/${standalone}`));
  assert.ok(home.includes(`/downloads/${standalone}`));
  assert.ok(home.includes('PASS 58'));
  assert.ok(home.includes('BUILD 067'));
  assert.ok(home.includes('CURRENT · BUILD 067 · UNIFIED ATMOSPHERE'));
});

// 18
test('keyboard map retains protected M and P policy', () => {
  const map = json('accessibility/keyboard-map.json');
  assert.equal(map.version, version);
  assert.ok(map.gameplay.some((entry) => entry.key === 'M'));
  assert.ok(map.gameplay.some((entry) => entry.key === 'P'));
  assert.ok(map.diagnostics.some((entry) => entry.key === 'Ctrl+Alt+M'));
  assert.ok(!map.diagnostics.some((entry) => entry.key === 'M' || entry.key === 'P'));
});

// 19
test('C01 owner brief preserves only owner-supported Buttercup truths', () => {
  const owner = json('play/contracts/buttercup-owner-reference.json');
  assert.equal(owner.identity.name, 'Buttercup');
  assert.equal(owner.identity.modelYearDesignation, '1999.5');
  assert.match(owner.exterior.frontShape, /rounded MkIV/i);
  assert.match(owner.exterior.bodyKit.scope, /front-only/i);
  assert.equal(owner.referenceMedia.ownerPhotographsIncludedInPackage, false);
  assert.equal(owner.approval.ownerVisualApproval, 'pending');
});

// 20
test('C02 production vehicle contract pins exact source and identity', () => {
  const vehicle = json('play/contracts/buttercup-production-contract.json');
  assert.equal(vehicle.sourceModel.sha256, 'ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f');
  assert.equal(vehicle.componentOracle.componentCount, 30);
  assert.equal(vehicle.componentOracle.triangleCount, 147954);
  assert.equal(vehicle.identityProtection.genericSedanSubstitutionAllowed, false);
  assert.equal(vehicle.qualityTiers.lowerMobile.mayDropButtercupPanels, false);
});

// 21
test('E01 and E02 freeze deterministic handling and three camera rigs', () => {
  const driving = json('play/contracts/driving-camera-target.json');
  const characterization = json('play/contracts/driving-characterization.json');
  assert.equal(driving.simulation.fixedStepHz, 120);
  assert.equal(driving.simulation.exactRealCarPowertrainClaim, false);
  assert.deepEqual(driving.camera.rigs, ['chase','wide','driver']);
  assert.equal(characterization.runtime, version);
  assert.equal(characterization.acceptance.ownerDrivingFeelApproval, 'pending');
});

// 22
test('D03 route contract defines one continuous five-section drive', () => {
  const route = json('play/contracts/north-berwick-vertical-slice.json');
  assert.equal(route.id, 'buttercup-drive-north-berwick-v1');
  assert.equal(route.checkpoints.length, 5);
  assert.deepEqual(route.checkpoints.map((item) => item.section), ['town','neighborhood','commercial','rural','return']);
  assert.deepEqual(route.requiredInteractions, ['map','weather-change','pause-resume','photo-capture','local-save-resume']);
});

// 23
test('production runtime loads the vertical slice through atomic recovery', () => {
  for (const marker of ['async function loadNorthBerwick()','loadRecovery.load(',"values['vertical-slice']",'new RebornVerticalSlice.DriveController','window.REBORN_VERTICAL_SLICE=Object.freeze','window.REBORN_LOAD_RECOVERY=Object.freeze']) assert.ok(productionSource.includes(marker), marker);
});

// 24
test('C03 C04 and C05 finish contract pins materials motion and identity-safe tiers', () => {
  const finish = json('play/contracts/buttercup-finish-contract.json');
  assert.deepEqual(finish.materials.roles, ['paint','glass','headlamp','taillamp','metal','rubber']);
  assert.equal(finish.geometry.protectedComponentCount, 30);
  assert.equal(finish.qualityTiers.lowerMobile.mayDropFactoryPanels, false);
  assert.match(finish.animation.steering, /Ackermann/);
});

// 25
test('E03 E04 production runtime consumes source-specific input conditioning', () => {
  const input = json('play/contracts/driving-input-tune.json');
  assert.equal(input.simulation.fixedStepHz, 120);
  assert.deepEqual(Object.keys(input.sources), ['keyboard','controller','touch']);
  assert.equal(input.approval.physicalControllerEvidence, 'pending');
  assert.ok(productionSource.includes('RebornButtercupFinish.shapeInput'));
});

// 26
test('route capture manifest pins ten production PNGs across both tiers', () => {
  const manifest = json('play/audit/route-captures/canvas-compatibility/manifest.json');
  assert.equal(manifest.runtime, version);
  assert.equal(manifest.captures.length, 10);
  for (const capture of manifest.captures) assert.equal(sha256(path.join(play, 'audit/route-captures/canvas-compatibility', capture.file)), capture.sha256);
});

// 27
test('route visual regression retains exact comparison and negative proof', () => {
  const source = fs.readFileSync(path.join(workspace, 'tests/route-visual-regression.py'), 'utf8');
  assert.ok(source.includes('ImageChops.difference'));
  assert.ok(source.includes('candidateRepeatByteIdentical'));
  assert.ok(source.includes('negativeComparatorTest'));
});

// 28
test('owner and physical-device acceptance gates remain open', () => {
  const release = json('release.json');
  for (const id of ['C06','D04','E03','E04']) assert.ok(!release.completedWorkOrders.includes(id), id);
  assert.equal(release.workOrderStatus.D04, 'engineering-capture-candidate-expanded-pending-human-route-and-physical-evidence');
  assert.match(release.gaReadinessStatus, /owner and physical-device evidence/i);
});

// 29
test('G01 player-flow inventory remains current', () => {
  const flow = json('play/contracts/player-flow-contract.json');
  assert.equal(flow.runtime, version);
  assert.equal(flow.pass, 58);
  assert.equal(flow.build, 67);
  assert.equal(flow.entryPoints.length, 11);
  assert.equal(flow.ordinaryMenu.diagnosticsHiddenByDefault, true);
});

// 30
test('H02 first-drive setup remains optional and local', () => {
  const flow = json('play/contracts/player-flow-contract.json');
  assert.deepEqual(flow.firstRun.controlChoices, ['keyboard','controller','touch']);
  assert.equal(flow.firstRun.neverRequiresAccount, true);
  assert.equal(flow.firstRun.neverRequiresNetwork, true);
  assert.equal(flow.firstRun.canBeReopened, true);
});

// 31
test('I01 resume contract preserves primary keys and restores paused', () => {
  const lifecycle = json('play/contracts/save-lifecycle-contract.json');
  assert.equal(lifecycle.runtime, version);
  assert.equal(lifecycle.primaryStorage.saveKey, '995.reborn.save.v1');
  assert.equal(lifecycle.primaryStorage.storyKey, '995.reborn.story.v1');
  assert.equal(lifecycle.resumeCheckpoint.integrity, 'SHA-256');
  assert.equal(lifecycle.resumeCheckpoint.automaticResume, false);
  assert.equal(lifecycle.resumeCheckpoint.restoreState, 'pause');
});

// 32
test('retained player-flow and save pages link the current standalone', () => {
  for (const relative of ['player-flow/index.html','save-lifecycle/index.html']) assert.ok(read(relative).includes(`/downloads/${standalone}`), relative);
});

// 33
test('F02 and F03 audio contracts are deterministic, surface-aware and world-aware', () => {
  const audio = json('play/contracts/audio-provenance-contract.json');
  const ambience = json('play/contracts/ambience-mix-contract.json');
  assert.equal(audio.schema, 'reborn-audio-provenance-contract-v2');
  assert.equal(audio.runtime, version);
  assert.equal(audio.noise.seed, 995059);
  assert.equal(audio.continuousLayers.length, 27);
  assert.equal(audio.eventCues.length, 13);
  assert.equal(audio.buses.length, 5);
  assert.deepEqual(audio.productionMix.surfaces, ['asphalt','concrete','gravel','grass']);
  assert.equal(audio.productionMix.wetLayerSeparate, true);
  assert.equal(audio.sourcePolicy.claimExactButtercupEngineRecording, false);
  assert.equal(ambience.schema, 'reborn-ambience-mix-contract-v1');
  assert.equal(ambience.layers.length, 8);
  assert.equal(ambience.mix.deterministicForSameInput, true);
  assert.equal(ambience.acceptance.physicalAudioApproval, 'pending');
});

// 34
test('G03 and G04 retained content records grades, town coverage and every narrative anchor', () => {
  const content = json('play/contracts/retained-content-contract.json');
  assert.equal(content.schema, 'reborn-retained-content-contract-v3');
  assert.deepEqual(content.activityCompletion.grades, ['S','A','B','C']);
  assert.deepEqual(content.activityCompletion.scoreRange, [0,1000]);
  assert.equal(content.activityCompletion.cleanCompletionRequiresHealthAtLeast, 70);
  assert.equal(content.townEvents.catalogCount, 31);
  assert.equal(content.townEvents.catalogCoverageByType, true);
  assert.equal(content.passengerStories.ids.length, 3);
  assert.equal(content.echoRoads.anchors.length, 6);
  assert.ok(productionSource.includes('completion.activityDetails'));
  assert.ok(productionSource.includes('contentDirector.syncPassenger(save.journeys)'));
  assert.ok(productionSource.includes('contentDirector.syncEcho(save.echoes)'));
});

// 35
test('H04 accessibility preferences drive production behavior', () => {
  const access = json('play/contracts/accessibility-contract.json');
  assert.equal(access.schema, 'reborn-accessibility-contract-v1');
  assert.deepEqual(access.preferences.captionModes, ['all','critical','off']);
  assert.deepEqual(access.preferences.screenShakeModes, ['full','reduced','off']);
  assert.deepEqual(access.preferences.textScales, [1,1.25,1.5,2]);
  assert.equal(access.visual.colorIsNeverOnlyStatusCue, true);
  for (const marker of ['syncAccessibilitySettings()','ux-caption-mode','ux-reduce-flashes','ux-screen-shake','ux-color-aid','ux-large-targets','ux-text-scale','window.REBORN_ACCESSIBILITY=Object.freeze']) assert.ok(productionSource.includes(marker), marker);
});

// 36
test('I03 load recovery is atomic, retryable and save-safe', () => {
  const recovery = json('play/contracts/load-recovery-contract.json');
  assert.equal(recovery.schema, 'reborn-load-recovery-contract-v1');
  assert.equal(recovery.bundle.resources.length, 8);
  assert.equal(recovery.policy.timeoutMs, 12000);
  assert.equal(recovery.policy.automaticRetry, false);
  assert.equal(recovery.policy.staleCompletionIgnored, true);
  assert.equal(recovery.policy.userSaveResetOnFailure, false);
  assert.equal(recovery.acceptance.partialBundleNeverCommits, true);
});

// 37
test('H03 and I02 controller customization and one-writer ownership remain active', () => {
  const input = json('play/contracts/input-customization-contract.json');
  const ownership = json('play/contracts/save-ownership-contract.json');
  assert.deepEqual(input.gamepad.presets, ['standard','precision','southpaw']);
  assert.equal(input.keyboard.bindingsChanged, false);
  assert.equal(ownership.policy.writersPerOrigin, 1);
  assert.equal(ownership.policy.rawPairConflictCheckRetained, true);
  assert.ok(productionSource.includes('RebornInputCustomization.sampleGamepad'));
  assert.ok(productionSource.includes('guard.canWrite&&ownership.canWrite'));
});

// 38
test('complete shell manifest includes current retained and source-boundary systems', () => {
  const manifest = json('play/shell-manifest.json');
  const assets = new Set(manifest.assets.map((asset) => asset.path));
  for (const item of ['audio-system.js','ambience-system.js','retained-content.js','accessibility-system.js','load-recovery.js','input-customization.js','save-ownership.js','offline-shell.js','offline-shell-client.js','completion-audit.js','hosting-policy.js','source-boundaries.js','contracts/source-boundaries-contract.json','core-simulation.js','game-runtime.js']) assert.ok(assets.has(item), item);
});

// 39
test('A05 source-boundary contract pins the exact extracted production ownership', () => {
  const contract = json('play/contracts/source-boundaries-contract.json');
  assert.equal(contract.runtime, version);
  assert.equal(contract.pass, 58);
  assert.equal(contract.build, 67);
  assert.equal(contract.workOrder, 'A05');
  assert.equal(contract.status, 'engineering-complete');
  assert.equal(contract.moduleCount, 10);
  assert.equal(contract.entry.nonEmptyInlineRuntimeScripts, 0);
  assert.deepEqual(contract.modules.map((item) => item.file), ['core-simulation.js','story-runtime.js','world-scene.js','vehicle-runtime.js','scene-dressing.js','reflection-capture.js','renderer-runtime.js','input-runtime.js','audio-runtime.js','game-runtime.js']);
  assert.equal(contract.policy.behaviorPreservingExtraction, true);
  assert.equal(contract.policy.engineRewrite, false);
  assert.equal(json('release.json').runtimeContracts.sourceExtraction.status, 'engineering-complete');
});

// 40
test('all JSON and JavaScript documents parse', () => {
  for (const file of walk(root)) {
    if (file.endsWith('.json') || file.endsWith('.webmanifest')) JSON.parse(fs.readFileSync(file, 'utf8'));
    if (file.endsWith('.js')) childProcess.execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  }
});

// 41
test('entry has zero non-empty inline scripts and the release remains local-first', () => {
  const pattern = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let match; let nonEmptyInline = 0;
  while ((match = pattern.exec(gameHtml))) {
    const attributes = match[1] || ''; const source = match[2] || '';
    if (!/\bsrc\s*=/.test(attributes) && !/type\s*=\s*["']application\/ld\+json/.test(attributes) && source.trim()) nonEmptyInline++;
  }
  assert.equal(nonEmptyInline, 0);
  assert.ok(gameHtml.length < 200000);
  assert.ok(runtimeSource.length > 650000);
  const release = json('release.json');
  assert.equal(release.architecture, 'static-front-end-only');
  assert.match(release.freeToPlay, /no-account-no-ads-no-microtransactions/);
  for (const helper of ['audio-system.js','accessibility-system.js','load-recovery.js','source-boundaries.js']) assert.ok(!/WebSocket|sendBeacon/.test(read(`play/${helper}`)), helper);
});

const passed = results.filter((item) => item.status === 'passed').length;
const failed = results.length - passed;
const evidence = { schema: 'reborn-source-contract-evidence-v13', runtime: version, pass: 58, build: 67, passed, failed, results };
fs.mkdirSync(path.join(workspace, 'evidence'), { recursive: true });
fs.writeFileSync(path.join(workspace, 'evidence/source-contract.json'), JSON.stringify(evidence, null, 2) + '\n');
fs.writeFileSync(path.join(workspace, 'evidence/source-contract.txt'), results.map((item) => `${item.status.toUpperCase()} ${item.name}${item.error ? '\n' + item.error : ''}`).join('\n') + '\n');
console.log(`SUMMARY ${passed}/${results.length} source-contract tests passed`);
if (failed) process.exitCode = 1;
