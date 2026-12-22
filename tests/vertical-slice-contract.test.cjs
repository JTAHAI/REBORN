'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const workspace = path.resolve(__dirname, '..');
const play = path.join(workspace, 'src/website/play');
const coreSource = fs.readFileSync(path.join(play, 'core-simulation.js'), 'utf8');
const moduleRecord = { exports: {} };
vm.runInNewContext(coreSource, { module: moduleRecord, exports: moduleRecord.exports, console }, { filename: 'core-simulation.js' });
const C = moduleRecord.exports;
const V = require(path.join(play, 'vertical-slice.js'));
const owner = JSON.parse(fs.readFileSync(path.join(play, 'contracts/buttercup-owner-reference.json'), 'utf8'));
const vehicle = JSON.parse(fs.readFileSync(path.join(play, 'contracts/buttercup-production-contract.json'), 'utf8'));
const driving = JSON.parse(fs.readFileSync(path.join(play, 'contracts/driving-camera-target.json'), 'utf8'));
const characterization = JSON.parse(fs.readFileSync(path.join(play, 'contracts/driving-characterization.json'), 'utf8'));
const routeContract = JSON.parse(fs.readFileSync(path.join(play, 'contracts/north-berwick-vertical-slice.json'), 'utf8'));
const oracle = JSON.parse(fs.readFileSync(path.join(play, 'assets/vehicles/jetta-mkiv/component-oracle.json'), 'utf8'));
const worldSource = JSON.parse(fs.readFileSync(path.join(play, 'assets/worlds/north-berwick/world.json'), 'utf8'));
const world = C.createNorthBerwickWorld(worldSource, 995);
const runtime = '0.65.0-full-map-p068';
const evidence = path.join(workspace, 'evidence/vertical-slice-contract.json');
const results = [];
const metrics = {};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function close(actual, expected, epsilon = 1e-9) { assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`); }
function test(name, fn) {
  try { fn(); results.push({ name, status: 'passed' }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, status: 'failed', error: error.stack || String(error) }); console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1; }
}
function flatWorld() {
  return {
    arena: { x: 99999, z: 99999, w: 0, d: 0 },
    roads: [{ x1: -2000, z1: 0, x2: 2000, z2: 0, width: 100, surface: 'asphalt', name: 'Characterization Road' }],
    buildings: [], hash: new C.SpatialHash(50), bounds: { minX: -5000, maxX: 5000, minZ: -5000, maxZ: 5000 },
    pickups: [], nodes: [{ id: 0, x: 0, z: 0, neighbors: [] }], seed: 1, spawn: { x: 0, z: 0, yaw: Math.PI / 2 },
  };
}
function accelerateToThirty() {
  const car = C.createCar(0, 0, Math.PI / 2), testWorld = flatWorld();
  let seconds = 0;
  while (Math.abs(car.forwardSpeed) < 13.4112 && seconds < 60) { C.stepCar(car, { throttle: 1, brake: 0, steer: 0 }, testWorld, C.DT, false); seconds += C.DT; }
  return { car, testWorld, seconds, distanceM: car.distance };
}
function brakeFromThirty(roadBrake = 1, wet = false) {
  const accelerated = accelerateToThirty(), car = accelerated.car, startDistance = car.distance;
  car.roadBrake = roadBrake;
  let seconds = 0;
  while (Math.abs(car.forwardSpeed) > .05 && seconds < 20) { C.stepCar(car, { throttle: 0, brake: 1, steer: 0 }, accelerated.testWorld, C.DT, wet); seconds += C.DT; }
  return { seconds, distanceM: car.distance - startDistance, finalSpeedMps: car.forwardSpeed };
}
function steeringCharacterization() {
  const car = C.createCar(0, 0, Math.PI / 2), testWorld = flatWorld(), startYaw = car.yaw;
  car.vx = 13.4112; car.forwardSpeed = 13.4112;
  for (let index = 0; index < 240; index++) C.stepCar(car, { throttle: .3, brake: 0, steer: 1 }, testWorld, C.DT, false);
  return { yawDeltaRad: C.angle(car.yaw - startYaw), yawRateRadPerSecond: car.yawRate, x: car.x, z: car.z, forwardSpeedMps: car.forwardSpeed, lateralSpeedMps: car.lateralSpeed };
}

let plan;
test('C01 owner reference validates only confirmed Buttercup identity', () => {
  const result = V.validateOwnerReference(owner);
  assert.equal(result.identity, '1999.5 Volkswagen Jetta MkIV / Buttercup');
  assert.equal(result.approval, 'pending');
  assert.ok(result.unknowns.includes('exact engine'));
});
test('C01 owner reference rejects body-kit scope expansion', () => {
  const bad = clone(owner); bad.exterior.bodyKit.scope = 'full body kit';
  assert.throws(() => V.validateOwnerReference(bad), /front-only/);
});
test('C01 source priorities keep owner evidence above generated concepts', () => {
  assert.deepEqual(owner.sourcePriority.slice(0, 2), ['owner photographs', 'owner-confirmed statements']);
  assert.equal(owner.referenceMedia.distribution, 'reference-only-until-separately-approved');
  assert.ok(owner.sourcePriority.indexOf('generated concept artwork') > owner.sourcePriority.indexOf('reviewed current production model'));
});
test('C02 production vehicle contract matches the independent GLB oracle', () => {
  const result = V.validateVehicleContract(vehicle, owner, oracle);
  assert.deepEqual({ components: result.components, primitives: result.sourcePrimitives, triangles: result.triangles, batches: result.materialBatches }, { components: 30, primitives: 107, triangles: 147954, batches: 6 });
});
test('C02 production vehicle contract rejects a mutated model hash', () => {
  const bad = clone(vehicle); bad.sourceModel.sha256 = '0'.repeat(64);
  assert.throws(() => V.validateVehicleContract(bad, owner, oracle), /SHA-256/);
});
test('C02 all critical components have protected identity roles', () => {
  const required = new Set(vehicle.identityProtection.requiredComponents);
  for (const id of oracle.contract.criticalComponents) assert.equal(required.has(id), true, id);
  assert.equal(vehicle.identityProtection.genericSedanSubstitutionAllowed, false);
});
test('C02 lower mobile tier cannot drop Buttercup panels or mission objects', () => {
  assert.equal(vehicle.qualityTiers.lowerMobile.mayDropButtercupPanels, false);
  assert.equal(vehicle.qualityTiers.lowerMobile.mayDropMissionCriticalObjects, false);
});
test('D03 route contract binds to the exact North Berwick production world', () => {
  const result = V.validateRouteContract(routeContract, world);
  assert.equal(result.checkpointCount, 5);
  assert.deepEqual(new Set(result.sections), new Set(['town', 'neighborhood', 'commercial', 'rural', 'return']));
});
test('D03 route contract rejects a missing rural section', () => {
  const bad = clone(routeContract); bad.checkpoints = bad.checkpoints.filter((item) => item.section !== 'rural');
  assert.throws(() => V.validateRouteContract(bad, world), /at least five|missing section/);
});
test('D03 route contract rejects the wrong world identity', () => {
  const other = { ...world, mapName: 'NOT NORTH BERWICK' };
  assert.throws(() => V.validateRouteContract(routeContract, other), /world name/);
});
test('D03 production router builds all five continuous route legs', () => {
  plan = V.buildRoutePlan(world, routeContract, C.ReleaseUX.Router, {});
  assert.equal(plan.legs.length, 5);
  assert.equal(plan.contractId, routeContract.id);
  assert.ok(plan.legs.every((leg) => leg.route.ok && leg.route.segments.length > 0));
});
test('D03 mapped route remains inside its retained acceptance envelope', () => {
  assert.ok(plan);
  // R1 replaces the simplified legacy centreline database with preserved OSM
  // nodes. Its length changes; the existing 6.10–6.35 km route envelope does not.
  if(!worldSource.fullMap){
    close(plan.totalDistanceM, 6227.406064490637, 1e-6);
    close(plan.totalMiles, 3.8695307308385507, 1e-9);
  }
  close(plan.totalDistanceM, plan.legs.reduce((total,leg)=>total+leg.route.distanceM,0), 1e-6);
  assert.ok(plan.totalDistanceM >= 6100 && plan.totalDistanceM <= 6350);
});
test('D03 every destination has a mapped road approach under 100 meters', () => {
  assert.ok(plan.legs.every((leg) => leg.route.approachM < 100), JSON.stringify(plan.legs.map((leg) => leg.route.approachM)));
});
test('D03 route traverses named town, commercial and rural corridors', () => {
  const roads = new Set(plan.legs.flatMap((leg) => leg.route.segments.map((segment) => segment.road)));
  for (const name of ['Market Street', 'Canal Street', 'Wells Street', 'Elm Street', 'Somersworth Road', 'Madison Street']) assert.equal(roads.has(name), true, name);
});
test('E02 camera plans are finite and preserve chase-wide-driver ordering', () => {
  const car = { x: 50, z: -20, yaw: .75, yawRate: .4, forwardSpeed: 18, vx: 12, vz: -13, boosting: false };
  const chase = V.cameraPlan(car, 0), wide = V.cameraPlan(car, 1), driver = V.cameraPlan(car, 2);
  assert.ok(chase.eye.concat(chase.target, wide.eye, wide.target, driver.eye, driver.target).every(Number.isFinite));
  const d = (planValue) => Math.hypot(planValue.eye[0] - car.x, planValue.eye[2] - car.z);
  assert.ok(d(wide) > d(chase));
  assert.ok(d(driver) < d(chase));
});
test('E02 portrait camera adds exterior distance and height without changing the rig', () => {
  const car = { x: 0, z: 0, yaw: 0, yawRate: 0, forwardSpeed: 12 };
  const landscape = V.cameraPlan(car, 0), portrait = V.cameraPlan(car, 0, { portrait: true });
  assert.equal(portrait.rig, landscape.rig);
  assert.ok(portrait.eye[1] > landscape.eye[1]);
  assert.ok(Math.hypot(portrait.eye[0], portrait.eye[2]) > Math.hypot(landscape.eye[0], landscape.eye[2]));
});
test('E02 reduced-motion camera uses the reviewed faster settling rate', () => {
  const car = { x: 0, z: 0, yaw: 0, yawRate: .3, forwardSpeed: 16 };
  const ordinary = V.cameraPlan(car, 0), reduced = V.cameraPlan(car, 0, { reducedMotion: true });
  assert.equal(ordinary.followRate, 11);
  assert.equal(reduced.followRate, 18);
  assert.equal(reduced.reducedMotion, true);
});
test('E02 camera output is deterministic for identical input', () => {
  const car = { x: 1, z: 2, yaw: -.5, yawRate: -.8, forwardSpeed: 24, boosting: true };
  assert.deepEqual(V.cameraPlan(car, 1, { portrait: true }), V.cameraPlan(clone(car), 1, { portrait: true }));
});
test('D03 drive controller advances, captures and restores exact route state', () => {
  const controller = new V.DriveController(routeContract, plan); controller.start(100);
  controller.markInteraction('map'); controller.markInteraction('weather-change');
  for (let index = 0; index < 2; index++) controller.tick(plan.legs[index].target, 30);
  const snapshot = controller.capture(), restored = new V.DriveController(routeContract, plan);
  assert.deepEqual(restored.restore(snapshot), snapshot);
  assert.equal(snapshot.checkpointIndex, 2);
  assert.deepEqual(snapshot.visited.map((entry) => entry.id), ['woolen-mill', 'allards-market']);
});
test('D03 drive controller completes only after every mapped checkpoint', () => {
  const controller = new V.DriveController(routeContract, plan); controller.start(0);
  for (const interaction of routeContract.requiredInteractions) controller.markInteraction(interaction);
  let final;
  for (const leg of plan.legs) final = controller.tick(leg.target, 60);
  assert.equal(final.complete, true);
  assert.equal(final.state.active, false);
  assert.equal(final.state.visited.length, 5);
  assert.equal(Object.values(final.state.interactions).every(Boolean), true);
});
test('D03 drive controller rejects state from a different route contract', () => {
  const controller = new V.DriveController(routeContract, plan), state = controller.start(0); state.contractId = 'other-route';
  assert.throws(() => controller.restore(state), /does not match/);
});
test('E01 production 0-to-30 and dry braking remain inside the frozen characterization', () => {
  const acceleration = accelerateToThirty(), braking = brakeFromThirty(1, false);
  metrics.acceleration = { seconds: acceleration.seconds, distanceM: acceleration.distanceM };
  metrics.brakingDry = braking;
  const a = characterization.metrics.zeroToThirtyMph, b = characterization.metrics.thirtyToZeroDry;
  close(acceleration.seconds, a.seconds, a.toleranceSeconds); close(acceleration.distanceM, a.distanceM, a.toleranceDistanceM);
  close(braking.seconds, b.seconds, b.toleranceSeconds); close(braking.distanceM, b.distanceM, b.toleranceDistanceM);
});
test('E01 weather-aware road braking produces the frozen longer wet stop', () => {
  const wet = brakeFromThirty(characterization.metrics.thirtyToZeroWet.roadBrakeMultiplier, true);
  metrics.brakingWet = wet;
  const expected = characterization.metrics.thirtyToZeroWet;
  close(wet.seconds, expected.seconds, expected.toleranceSeconds); close(wet.distanceM, expected.distanceM, expected.toleranceDistanceM);
  assert.ok(wet.distanceM > metrics.brakingDry.distanceM);
});
test('E01 steering response remains deterministic and inside the frozen envelope', () => {
  const first = steeringCharacterization(), second = steeringCharacterization(), expected = characterization.metrics.twoSecondFullSteerAtThirtyMph;
  metrics.steering = first;
  assert.deepEqual(first, second);
  close(first.yawDeltaRad, expected.yawDeltaRad, expected.tolerance); close(first.yawRateRadPerSecond, expected.yawRateRadPerSecond, expected.tolerance);
});
test('E01 contract labels synthetic handling evidence and leaves owner approval pending', () => {
  assert.equal(driving.schema, V.DRIVING_SCHEMA);
  assert.equal(driving.simulation.fixedStepHz, 120);
  assert.equal(driving.simulation.exactRealCarPowertrainClaim, false);
  assert.equal(characterization.claim, 'synthetic-production-runtime-characterization-not-physical-Buttercup-evidence');
  assert.equal(driving.approval.ownerDrivingFeel, 'pending');
});

process.on('exit', () => {
  const failed = results.filter((item) => item.status === 'failed').length;
  const passed = results.length - failed;
  const route = plan ? {
    contractId: plan.contractId,
    totalDistanceM: plan.totalDistanceM,
    totalMiles: plan.totalMiles,
    targetMinutes: plan.targetMinutes,
    legs: plan.legs.map((leg) => ({ id: leg.id, section: leg.section, distanceM: leg.route.distanceM, approachM: leg.route.approachM, segments: leg.route.segments.length, roads: [...new Set(leg.route.segments.map((segment) => segment.road))] })),
  } : null;
  const report = {
    schema: 'reborn-vertical-slice-contract-test-v1', runtime,
    scope: 'Owner-reference, production-vehicle, production-router, guided-drive, production-stepCar characterization and camera-plan contracts.',
    claims: {
      ownerReferenceContract: true, productionVehicleOracleBinding: true, productionRouterRoute: true,
      mappedRouteDistanceM: route?.totalDistanceM || null, mappedRouteMiles: route?.totalMiles || null,
      syntheticDrivingCharacterization: true, physicalVehicleEvidence: false, ownerVisualApproval: false,
      ownerDrivingApproval: false, physicalDeviceCertification: false, d04VisualFinishComplete: false,
    },
    route, metrics, checks: results, summary: { passed, failed },
  };
  fs.mkdirSync(path.dirname(evidence), { recursive: true });
  fs.writeFileSync(evidence, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`SUMMARY ${passed}/${results.length} vertical-slice contract tests passed`);
});
