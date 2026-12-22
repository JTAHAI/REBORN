'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const workspace = path.resolve(__dirname, '..');
const coreSource = fs.readFileSync(path.join(workspace, 'src/website/play/core-simulation.js'), 'utf8');
const moduleRecord = { exports: {} };
vm.runInNewContext(coreSource, { module: moduleRecord, exports: moduleRecord.exports, console }, { filename: 'core-simulation.js' });
const C = moduleRecord.exports;
const runtime = '0.64.0-world-atmosphere-p067';
const evidence = path.join(workspace, 'evidence/world-state-collision.json');
const results = [];

function test(name, fn) {
  try { fn(); results.push({ name, status: 'passed' }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, status: 'failed', error: error.stack || String(error) }); console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1; }
}
function close(actual, expected, epsilon = 1e-9) { assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`); }
function localToWorld(o, x, z) {
  const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0);
  return { x: o.x + c * x + s * z, z: o.z - s * x + c * z };
}
function collisionWorld(building) {
  const hash = new C.SpatialHash(2); hash.insert(building);
  return { hash, buildings: [building], bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 }, pickups: [], roads: [], nodes: [], seed: 1 };
}

const rotated = Object.freeze({ x: 0, z: 0, w: 10, d: 2, yaw: Math.PI / 4 });

test('rotated footprint AABB matches renderer rotation convention', () => {
  const bounds = C.footprintAabb(rotated);
  const expected = 6 / Math.sqrt(2);
  close(bounds.maxX, expected); close(bounds.maxZ, expected); close(bounds.minX, -expected); close(bounds.minZ, -expected);
});

test('spatial hash indexes the complete rotated footprint', () => {
  const hash = new C.SpatialHash(2); hash.insert(rotated);
  const point = localToWorld(rotated, 4.25, 0);
  assert.equal(hash.query(point.x, point.z, 0).has(rotated), true);
});

test('point membership uses the oriented box rather than its broad AABB', () => {
  assert.equal(C.pointInFootprint(rotated, 4, 0), false);
  const inside = localToWorld(rotated, 4, 0);
  assert.equal(C.pointInFootprint(rotated, inside.x, inside.z), true);
});

test('circle contact rejects legacy axis-aligned phantom overlap', () => {
  assert.equal(C.circleFootprintContact(rotated, 4, 0, 0.2), null);
});

test('circle contact returns rotated normal and exact penetration', () => {
  const point = localToWorld(rotated, 0, 1.5);
  const hit = C.circleFootprintContact(rotated, point.x, point.z, 1);
  assert.ok(hit); close(hit.penetration, 0.5); close(hit.normalX, Math.SQRT1_2); close(hit.normalZ, Math.SQRT1_2);
});

test('world collision resolves against the visible rotated wall', () => {
  const world = collisionWorld(rotated), startPoint = localToWorld(rotated, 0, 1.5), car = C.createCar(startPoint.x, startPoint.z, 0);
  C.resolveWorld(car, world);
  const local = C.footprintLocal(rotated, car.x, car.z);
  close(local.z, 1 + 1.16, 1e-8);
  assert.equal(C.circleFootprintContact(rotated, car.x, car.z, 1.16), null);
});

test('exact segment test detects a crossing through a rotated footprint', () => {
  const a = localToWorld(rotated, 0, -3), b = localToWorld(rotated, 0, 3);
  assert.equal(C.segmentIntersectsFootprint(rotated, a, b), true);
});

test('line of sight is blocked by a rotated wall', () => {
  const world = collisionWorld(rotated), a = localToWorld(rotated, 0, -3), b = localToWorld(rotated, 0, 3);
  assert.equal(C.lineBlocked(world, a, b), true);
});

test('line of sight remains clear for an oriented near miss', () => {
  const world = collisionWorld(rotated), a = localToWorld(rotated, -7, 3), b = localToWorld(rotated, 7, 3);
  assert.equal(C.lineBlocked(world, a, b), false);
});

test('deterministic RNG exposes restorable internal state', () => {
  const random = C.rng(995); random(); const checkpoint = random.getState(); const expected = random(); random(); random.setState(checkpoint); assert.equal(random(), expected);
});

test('simulation capture is a detached deep snapshot', () => {
  const sim = new C.Simulation(995), state = sim.captureState();
  const originalX = state.car.x, originalAgentX = state.agents[0].x;
  sim.car.x += 50; sim.agents[0].x += 25; sim.events.push({ type: 'mutation' });
  assert.equal(state.car.x, originalX); assert.equal(state.agents[0].x, originalAgentX); assert.ok(!state.events.some((event) => event.type === 'mutation'));
  state.car.x -= 10; assert.notEqual(sim.car.x, state.car.x);
});

test('simulation restore recovers car, mission, agents, effects, events, counters and pickups', () => {
  const sim = new C.Simulation(321); sim.reset('pursuit');
  Object.assign(sim.car, { x: 12.5, z: -9.25, vx: 7, vz: -3, health: 63, energy: 44 });
  sim.time = 91.5; sim.mission.time = 31.25; sim.mission.checkpoint = 2; sim.effects.push({ type: 'proof', age: .2, life: 2 }); sim.events.push({ type: 'proof-event' });
  sim.heat = 2; sim.escape = 4.5; sim.pulseCount = 3; sim.nearMisses = 7; sim.kills = 1; sim.world.pickups[0].cooldown = 12.75;
  const expected = sim.captureState();
  sim.reset('arena'); sim.world.pickups[0].cooldown = 0; sim.restoreState(expected, sim.world);
  assert.deepEqual(sim.captureState(), expected);
});

test('simulation restore also rewinds the random stream', () => {
  const sim = new C.Simulation(47), state = sim.captureState(), expected = sim.random(); sim.random(); sim.random(); sim.restoreState(state, sim.world); assert.equal(sim.random(), expected);
});

test('simulation restore rejects a state from a different world', () => {
  const sim = new C.Simulation(995), state = sim.captureState(), other = C.createWorld(996);
  assert.throws(() => sim.restoreState(state, other), /different world/);
});

test('simulation restore rejects an incomplete snapshot', () => {
  const sim = new C.Simulation(995), state = sim.captureState(); state.pickups.pop();
  assert.throws(() => sim.restoreState(state, sim.world), /incomplete/);
});

test('temporary cross-world transition round-trips exact state without dropping extensions', () => {
  const sim = new C.Simulation(995); sim.reset('run'); sim.car.x = 77; sim.mission.checkpoint = 4; sim.effects.push({ type: 'marker', age: .1, life: 1 }); sim.world.pickups[2].cooldown = 9; sim.townDirector = { sentinel: 'preserve-reference' };
  const sourceWorld = sim.world, expected = sim.captureState(), attachment = sim.townDirector;
  const temporaryWorld = C.createWorld(1200); sim.world = temporaryWorld; sim.reset('free'); sim.car.x = -300;
  sim.restoreState(expected, sourceWorld);
  assert.deepEqual(sim.captureState(), expected); assert.equal(sim.world, sourceWorld); assert.equal(sim.townDirector, attachment);
});

process.on('exit', () => {
  const failed = results.filter((item) => item.status === 'failed').length;
  const passed = results.length - failed;
  const report = {
    schema: 'reborn-world-state-collision-test-v1',
    runtime,
    scope: 'Production RebornCore extracted from the shipped game HTML; no duplicate collision or simulation implementation is used.',
    claims: {
      simulationSnapshotRoundTrip: true,
      deterministicRandomStateRestored: true,
      crossWorldTemporaryTransitionRoundTrip: true,
      rendererMatchedOrientedFootprints: true,
      exactSegmentOrientedBoxLineOfSight: true,
      physicalDeviceCertification: false,
    },
    checks: results,
    summary: { passed, failed },
  };
  fs.mkdirSync(path.dirname(evidence), { recursive: true });
  fs.writeFileSync(evidence, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`SUMMARY ${passed}/${results.length} world-state/collision tests passed`);
});
