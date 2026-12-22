'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workspace = path.resolve(__dirname, '..');
const play = path.join(workspace, 'src/website/play');
const B = require(path.join(play, 'buttercup-finish.js'));
const finish = JSON.parse(fs.readFileSync(path.join(play, 'contracts/buttercup-finish-contract.json'), 'utf8'));
const input = JSON.parse(fs.readFileSync(path.join(play, 'contracts/driving-input-tune.json'), 'utf8'));
const captures = JSON.parse(fs.readFileSync(path.join(play, 'contracts/north-berwick-route-captures.json'), 'utf8'));
const production = JSON.parse(fs.readFileSync(path.join(play, 'contracts/buttercup-production-contract.json'), 'utf8'));
const oracle = JSON.parse(fs.readFileSync(path.join(play, 'assets/vehicles/jetta-mkiv/component-oracle.json'), 'utf8'));
const route = JSON.parse(fs.readFileSync(path.join(play, 'contracts/north-berwick-vertical-slice.json'), 'utf8'));
const worldSource = JSON.parse(fs.readFileSync(path.join(play, 'assets/worlds/north-berwick/world.json'), 'utf8'));
const runtime = '0.64.0-world-atmosphere-p067';
const evidencePath = path.join(workspace, 'evidence/buttercup-finish.json');
const results = [];
const metrics = {};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function test(name, fn) {
  try { fn(); results.push({ name, status: 'passed' }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, status: 'failed', error: error.stack || String(error) }); console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1; }
}
function close(actual, expected, epsilon = 1e-9) { assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`); }

let validatedFinish;
test('C03 finish contract binds the exact reviewed production shell and oracle', () => {
  validatedFinish = B.validateFinishContract(finish, production, oracle);
  assert.deepEqual({ components: validatedFinish.components, batches: validatedFinish.materialBatches }, { components: 30, batches: 6 });
  assert.equal(validatedFinish.modelSha256, oracle.source.sha256);
});
test('C03 finish contract rejects a substituted source model hash', () => {
  const bad = clone(finish); bad.sourceModelSha256 = '0'.repeat(64);
  assert.throws(() => B.validateFinishContract(bad, production, oracle), /SHA-256/);
});
test('C03 material contract contains exactly six semantic roles', () => {
  assert.deepEqual(B.MATERIAL_ROLES, ['paint', 'glass', 'headlamp', 'taillamp', 'metal', 'rubber']);
  assert.deepEqual(validatedFinish.roles, B.MATERIAL_ROLES);
});
test('C03 semantic classifier distinguishes body glass lamps metal and rubber', () => {
  assert.equal(B.roleForPath('body/door', 'BoraVR6_body'), 'paint');
  assert.equal(B.roleForPath('rear_taillight', 'lamp'), 'taillamp');
  assert.equal(B.roleForPath('left_headlight_signal', 'lamp'), 'headlamp');
  assert.equal(B.roleForPath('windshield_glass', 'glass'), 'glass');
  assert.equal(B.roleForPath('chrome_mirror', 'trim'), 'metal');
  assert.equal(B.roleForPath('black_frame', 'interior'), 'rubber');
});
test('C03 black paint remains dielectric clearcoat rather than chrome', () => {
  assert.equal(B.MATERIALS.paint.clearcoat, true);
  assert.ok(B.MATERIALS.paint.metalness < .05);
  assert.ok(B.MATERIALS.paint.roughness > .08 && B.MATERIALS.paint.roughness < .2);
});
for (const tier of ['richDesktop', 'balanced', 'lowerMobile']) test(`C05 ${tier} preserves all protected components and material batches`, () => {
  const plan = B.qualityPlan(tier, 0);
  assert.equal(plan.factoryComponents, 30);
  assert.equal(plan.materialBatches, 6);
  assert.equal(plan.protectedGeometry.mayDropFactoryPanels, false);
  assert.equal(plan.protectedGeometry.mayDropFrontTreatment, false);
});
test('C05 lower mobile removes only optional close-range and secondary detail', () => {
  const plan = B.qualityPlan('lowerMobile', 0);
  assert.equal(plan.raisedBadge, false);
  assert.equal(plan.intakeHardware, false);
  assert.equal(plan.lugBolts, false);
  assert.equal(plan.secondaryDressing, false);
  assert.equal(plan.protectedGeometry.wheels, true);
  assert.equal(plan.protectedGeometry.registrationPlate, true);
});
test('C05 distance LOD preserves identity while dropping microscopic detail', () => {
  const plan = B.qualityPlan('richDesktop', 120);
  assert.equal(plan.factoryComponents, 30);
  assert.equal(plan.materialBatches, 6);
  assert.equal(plan.raisedBadge, false);
  assert.equal(plan.intakeHardware, false);
  assert.equal(plan.lugBolts, false);
});
test('C04 Ackermann steering is deterministic', () => {
  assert.deepEqual(B.ackermann(.8, 14), B.ackermann(.8, 14));
});
test('C04 Ackermann inner wheel steers farther than outer wheel', () => {
  const right = B.ackermann(.8, 4), left = B.ackermann(-.8, 4);
  assert.ok(Math.abs(right.frontRight) > Math.abs(right.frontLeft));
  assert.ok(Math.abs(left.frontLeft) > Math.abs(left.frontRight));
});
test('C04 steering angle calms progressively at speed', () => {
  assert.ok(Math.abs(B.ackermann(1, 28).base) < Math.abs(B.ackermann(1, 0).base));
});
test('C04 deterministic vehicle motion repeats exactly', () => {
  const car = { forwardSpeed: 15, distance: 92.5, surface: 'gravel', roll: .04, pitch: -.03, steer: .65, wheelSpin: 12.4 };
  assert.deepEqual(B.vehicleMotion(car, 2.5), B.vehicleMotion(clone(car), 2.5));
});
test('C04 suspension travel is independently bounded per wheel', () => {
  const motion = B.vehicleMotion({ forwardSpeed: 23, distance: 712, surface: 'grass', roll: .12, pitch: .09, steer: 1 }, 4);
  for (const value of Object.values(motion.suspension)) assert.ok(value >= -.031 && value <= .031);
  assert.ok(new Set(Object.values(motion.suspension).map((value) => value.toFixed(8))).size > 1);
  metrics.motion = motion;
});
test('C04 body pitch roll and heave remain subtle and bounded', () => {
  const motion = B.vehicleMotion({ forwardSpeed: 30, distance: 504, surface: 'grass', roll: -.2, pitch: .2, steer: -.9 }, 6);
  assert.ok(Math.abs(motion.bodyHeave) <= .012);
  assert.ok(Math.abs(motion.bodyPitch) <= .009);
  assert.ok(Math.abs(motion.bodyRoll) <= .009);
});
test('C04 wheel spin remains sourced directly from simulation state', () => {
  close(B.vehicleMotion({ wheelSpin: 123.456 }, 99).wheelSpin, 123.456);
});
test('E04 source-specific input tune validates at the fixed 120 Hz step', () => {
  const result = B.validateInputContract(input);
  assert.equal(result.schema, 'reborn-driving-input-tune-v1');
  assert.deepEqual(result.sources, ['keyboard', 'controller', 'touch']);
});
test('E04 input contract cannot infer physical controller or touch approval', () => {
  const bad = clone(input); bad.approval.physicalControllerEvidence = 'passed';
  assert.throws(() => B.validateInputContract(bad), /approval|evidence/i);
});
test('E04 keyboard steering ramps instead of snapping to full lock', () => {
  const state = B.createInputState();
  const first = B.shapeInput(state, { steer: 1, throttle: 1, brake: 0 }, 1 / 120, 'keyboard', 0, input);
  assert.ok(first.steer > 0 && first.steer < 1);
  assert.ok(first.throttle > 0 && first.throttle < 1);
});
test('E04 controller deadzone suppresses stick noise', () => {
  const state = B.createInputState();
  const shaped = B.shapeInput(state, { steer: .05 }, 1 / 120, 'controller', 0, input);
  assert.equal(shaped.steer, 0);
});
test('E04 high-speed steering authority is lower than parking-lot authority', () => {
  const low = B.shapeInput(B.createInputState(), { steer: 1 }, 1, 'controller', 0, input);
  const high = B.shapeInput(B.createInputState(), { steer: 1 }, 1, 'controller', 34, input);
  assert.ok(high.steeringAuthority < low.steeringAuthority);
  assert.ok(Math.abs(high.steer) < Math.abs(low.steer));
});
test('E04 conditioned input is deterministic for identical state and samples', () => {
  const a = B.createInputState(), b = B.createInputState();
  const samples = Array.from({ length: 90 }, (_, i) => ({ steer: Math.sin(i / 13), throttle: i < 50 ? 1 : .2, brake: i > 70 ? .5 : 0 }));
  let outA, outB;
  for (const raw of samples) { outA = B.shapeInput(a, raw, 1 / 120, 'touch', 12, input); outB = B.shapeInput(b, clone(raw), 1 / 120, 'touch', 12, input); }
  assert.deepEqual(outA, outB);
  assert.deepEqual(a, b);
});
test('D04 capture contract binds all five route checkpoints and both tiers', () => {
  const world = { mapName: captures.world.mapName, seed: captures.world.seed, version: captures.world.version };
  const result = B.validateCaptureContract(captures, route, world);
  assert.equal(result.sceneCount, 5);
  assert.deepEqual(result.tiers, ['richDesktop', 'lowerMobile']);
});
test('D04 every route scene has a finite frozen production camera', () => {
  for (const scene of captures.scenes) {
    assert.equal(scene.camera.eye.length, 3);
    assert.equal(scene.camera.target.length, 3);
    assert.ok(scene.camera.eye.concat(scene.camera.target).every(Number.isFinite));
    assert.match(scene.camera.rig, /^route-cinematic/);
  }
});
test('D04 capture contract rejects a missing frozen camera', () => {
  const bad = clone(captures); delete bad.scenes[0].camera;
  const world = { mapName: captures.world.mapName, seed: captures.world.seed, version: captures.world.version };
  assert.throws(() => B.validateCaptureContract(bad, route, world), /frozen camera/);
});
test('D04 rich desktop capture plan preserves the exact camera and protected shell', () => {
  const plan = B.capturePlan(captures, 'slice-town-mill', 'richDesktop');
  assert.deepEqual(plan.dimensions, [1280, 720]);
  assert.deepEqual(plan.camera.eye, captures.scenes[0].camera.eye);
  assert.equal(plan.quality.factoryComponents, 30);
});
test('D04 lower mobile capture plan preserves Buttercup and route-critical objects', () => {
  const plan = B.capturePlan(captures, 'slice-return-downtown', 'lowerMobile');
  assert.deepEqual(plan.dimensions, [844, 390]);
  assert.equal(plan.quality.factoryComponents, 30);
  assert.equal(captures.tiers.lowerMobile.mayDropRouteCriticalObjects, false);
});
test('D04 lower mobile removes secondary dressing but keeps route-critical dressing', () => {
  const rich = B.routeDressing('richDesktop'), mobile = B.routeDressing('lowerMobile');
  assert.ok(rich.length > mobile.length);
  assert.ok(mobile.every((item) => !item.secondaryDetail));
  assert.ok(mobile.some((item) => item.routeCritical));
});
test('C06 and physical-device approvals remain explicitly pending', () => {
  assert.equal(finish.approval.ownerVisualApproval, 'pending');
  assert.equal(finish.approval.ownerDrivingApproval, 'pending');
  assert.equal(captures.approval.ownerVisualApproval, 'pending');
  assert.equal(captures.approval.physicalDesktopEvidence, 'pending');
  assert.equal(captures.approval.physicalMobileEvidence, 'pending');
});

const passed = results.filter((result) => result.status === 'passed').length;
const failed = results.length - passed;
const report = {
  schema: 'reborn-buttercup-finish-evidence-v1',
  runtime,
  suites: ['C03 materials', 'C04 animation', 'C05 identity-safe LOD', 'E04 input conditioning', 'D04 frozen route captures'],
  summary: { passed, failed },
  claims: {
    exactReviewedShellRetained: true,
    semanticMaterialRoles: 6,
    protectedComponentsEveryTier: 30,
    deterministicMotion: true,
    deterministicInputConditioning: true,
    frozenRouteScenes: 5,
    frozenRouteTiers: 2,
    ownerVisualApproval: 'pending',
    ownerDrivingApproval: 'pending',
    physicalDeviceCertification: false,
  },
  metrics,
  results,
};
fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
fs.writeFileSync(evidencePath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report.summary));
if (failed) process.exitCode = 1;
