'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const I = require('../src/website/play/runtime-integrity.js');
const play = path.join(__dirname, '../src/website/play');
const index = require('./production-source.cjs').load(play).productionSource;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`PASS ${name}`); }
  catch (error) { console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1; }
}

function decision(overrides = {}) {
  return I.resolveGovernorDecision({
    active: true,
    mobile: false,
    baseCap: 60,
    baseMode: 'desktop-60',
    webgl: true,
    thermalMode: 'cool',
    memoryMode: 'normal',
    idleMode: 'active',
    gpuTarget: 'quality',
    gpuFxDivider: 1,
    graphicsRecovery: false,
    ...overrides,
  });
}

test('baseline decision preserves the requested desktop cap', () => {
  const d = decision();
  assert.equal(d.schema, 'reborn-governor-decision-v1');
  assert.deepEqual({ cap: d.frame.cap, mode: d.frame.mode, primary: d.frame.primary }, { cap: 60, mode: 'desktop-60', primary: 'base' });
  assert.equal(d.gpu.requested, 'quality');
});

test('desktop memory protection deterministically requests 44 FPS and protect tier', () => {
  const d = decision({ memoryMode: 'protect' });
  assert.equal(d.frame.cap, 44);
  assert.equal(d.frame.mode, 'desktop-memory-protect-44');
  assert.equal(d.gpu.requested, 'protect');
  assert.equal(d.fxDivider, 2);
});

test('mobile memory protection applies the stronger mobile envelope', () => {
  const d = decision({ mobile: true, baseCap: 44, baseMode: 'mobile-base-44', memoryMode: 'protect' });
  assert.equal(d.frame.cap, 22);
  assert.equal(d.frame.mode, 'mobile-memory-protect-22');
  assert.equal(d.fxDivider, 4);
});

test('the lowest cap wins while the strongest GPU floor is retained', () => {
  const d = decision({ thermalMode: 'protect', idleMode: 'parked' });
  assert.equal(d.frame.cap, 24);
  assert.equal(d.frame.mode, 'desktop-idle-24');
  assert.equal(d.frame.primary, 'battery');
  assert.equal(d.gpu.requested, 'protect');
});

test('graphics recovery wins a same-cap tie by explicit priority', () => {
  const d = decision({ mobile: true, baseCap: 44, baseMode: 'mobile-base-44', idleMode: 'parked', graphicsRecovery: true });
  assert.equal(d.frame.cap, 20);
  assert.equal(d.frame.mode, 'graphics-recovery-20');
  assert.equal(d.frame.primary, 'graphics');
  assert.equal(d.gpu.requested, 'protect');
});

test('renderer lean signal receives an honest desktop cap', () => {
  const d = decision({ gpuTarget: 'lean' });
  assert.equal(d.frame.cap, 52);
  assert.equal(d.frame.mode, 'desktop-gpu-lean-52');
  assert.equal(d.gpu.requested, 'lean');
});

test('combined constraints select the maximum effect divider', () => {
  const d = decision({ memoryMode: 'trim', idleMode: 'parked', gpuTarget: 'protect', gpuFxDivider: 2 });
  assert.equal(d.fxDivider, 3);
  assert.equal(d.frame.cap, 24);
  assert.deepEqual(new Set(d.sources), new Set(['memory', 'gpu', 'battery']));
});

test('compatibility mode remains explicit when WebGL is unavailable', () => {
  const d = decision({ webgl: false, gpuTarget: 'compatibility' });
  assert.equal(d.gpu.requested, 'compatibility');
  assert.equal(d.frame.cap, 60);
});

test('protected renderer roles are data contracts rather than material-name guesses', () => {
  assert.deepEqual(I.PROTECTED_RENDER_ROLES, ['hero', 'mission']);
  assert.deepEqual(decision().protectedRenderRoles, ['hero', 'mission']);
});

test('mipmapped texture estimate includes the complete 4/3 chain', () => {
  assert.equal(I.mipmappedTextureBytes(1024, 512, 4), Math.ceil(1024 * 512 * 4 * 4 / 3));
});

test('draw prediction counts the mandatory main and post passes', () => {
  const p = I.predictRendererDrawCalls({ opaque: 4, transparent: 2, probe: 3 }, {});
  assert.equal(p.total, 8);
  assert.deepEqual(p.breakdown, { shadow: 0, probe: 0, mirror: 0, main: 7, bloom: 0, post: 1 });
});

test('draw prediction counts every enabled pass exactly once', () => {
  const p = I.predictRendererDrawCalls({ opaque: 4, transparent: 2, probe: 3 }, { shadow: true, probe: true, mirror: true, bloom: true });
  assert.equal(p.total, 26);
  assert.deepEqual(p.breakdown, { shadow: 4, probe: 4, mirror: 7, main: 7, bloom: 3, post: 1 });
});

test('production frame admission resolves one unified governor decision', () => {
  const block = index.slice(index.indexOf('function releaseRenderDue(timestamp)'), index.indexOf('function releaseSnapshot()'));
  assert.equal((block.match(/resolveGovernorDecision\(/g) || []).length, 1);
  assert(!/\bcap\s*=\s*Math\.min/.test(block), 'sequential cap mutation returned');
  assert(block.includes('releaseGovernorDecision.frame.cap'));
});

test('GPU signal collection no longer embeds thermal or memory decisions', () => {
  const block = index.slice(index.indexOf('function releaseUpdateGpuSignal'), index.indexOf('function releaseApplyGpuRequest'));
  assert(!block.includes('releaseThermalMode'));
  assert(!block.includes('releaseMemoryMode'));
  assert(!block.includes('graphicsInterruption'));
});

test('mission-critical objects bypass distance and mesh-budget culling', () => {
  const upload = index.slice(index.indexOf('upload(){const gl=this.gl'), index.indexOf('drawBatches(', index.indexOf('upload(){const gl=this.gl')));
  assert(upload.includes('o.hero||o.missionCritical||o.studio'));
  assert(upload.includes('o.hero||o.missionCritical||o.studio||o.fxParticle'));
});

test('frame accounting records actual draws, triangles, instances and operations', () => {
  for (const token of ['reborn-render-accounting-v1', 'trianglesSubmitted', 'instancesSubmitted', 'mipmapGenerations', 'matchesPlan']) assert(index.includes(token), token);
  assert(index.includes("this.recordDraw('post','fullscreen',1,1)"));
  assert(index.includes("this.recordOperation('main','blits')"));
});

test('resource reporting is explicitly an estimate and enumerates exclusions', () => {
  assert(index.includes("status:this.gl?'estimated-not-driver-measured':'not-applicable-canvas'"));
  assert(index.includes("'driver allocation overhead'"));
  assert(index.includes('gpuStaticBufferBytes'));
  assert(index.includes('gpuInstanceBufferBytes'));
});

test('scene complexity and submitted multipass triangle work are reported separately', () => {
  assert(index.includes('sceneTriangles:this.triangleCount||0'));
  assert(index.includes('actualTriangles=accounting?.totals?.trianglesSubmitted'));
});

test('framebuffer creation has a sized RGBA8 retry path', () => {
  assert(index.includes('useFloat?gl.RGBA16F:gl.RGBA8'));
  assert(index.includes('this.gpuFramebufferFallbacks++'));
  assert(index.includes("Scene framebuffer unavailable ('+result.status+')"));
});

test('native destructive graphics recovery API is gated and local-only', () => {
  assert(index.includes('REBORN_GRAPHICS_RECOVERY'));
  assert(index.includes("WEBGL_lose_context"));
  assert(index.includes('reborn-native-graphics-recovery-proof-v1'));
  assert(index.includes('deferredGovernorResizeCompleted'));
});

if (process.exitCode) process.exit(process.exitCode);
console.log(`SUMMARY ${passed}/${passed} governor/render-accounting tests passed`);
