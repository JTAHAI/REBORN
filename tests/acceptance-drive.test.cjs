'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workspace = path.resolve(__dirname, '..');
const play = path.join(workspace, 'src/website/play');
const A = require(path.join(play, 'acceptance-drive.js'));
const contract = JSON.parse(fs.readFileSync(path.join(play, 'contracts/acceptance-drive-contract.json'), 'utf8'));
const evidencePath = path.join(workspace, 'evidence/acceptance-drive.json');
const results = [];
const metrics = {};
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function test(name, fn) {
  try { fn(); results.push({ name, status: 'passed' }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, status: 'failed', error: error.stack || String(error) }); console.error(`FAIL ${name}\n${error.stack || error}`); process.exitCode = 1; }
}
function routeComplete(session) {
  session.activeDriveMs = 500_000;
  session.route = {
    ready: true, contractId: contract.routeContractId, started: true, complete: true, accepted: true, checkpointIndex: 5, checkpointEvents: [],
    interactions: Object.fromEntries(contract.routeReview.requiredInteractions.map((id) => [id, true])), missingInteractions: [],
    lastState: { ready: true, accepted: true, contractId: contract.routeContractId, state: { active: false, complete: true, checkpointIndex: 5, interactions: Object.fromEntries(contract.routeReview.requiredInteractions.map((id) => [id, true])) } },
  };
}
function populateFrames(session, fps, seconds = 10, source = 'keyboard') {
  let timestamp = 1000;
  const interval = 1000 / fps;
  A.recordFrameInto(session, { timestamp, appState: 'play', frameCap: fps, resolutionScale: 1, inputSource: source, inputActivity: true }, contract, false);
  for (let index = 0; index < Math.round(fps * seconds); index++) {
    timestamp += interval;
    A.recordFrameInto(session, { timestamp, appState: 'play', frameCap: fps, frameMode: `test-${fps}`, resolutionScale: 1, latenessMs: 0, speedMps: 12, inputSource: source, inputActivity: true, governor: 'none' }, contract, false);
  }
}
function approveHero(session) {
  session.review.reviewer = 'Justin Tahai';
  session.review.hero.reviewer = 'Justin Tahai';
  session.review.hero.reviewedCaptures = contract.heroReview.captures.map((item) => item.id);
  session.review.hero.decision = 'approved';
  session.review.hero.decidedAt = '2026-10-15T00:00:00.000Z';
}
function approveRouteDriving(session) {
  session.review.reviewer = 'Justin Tahai';
  session.review.route = { decision: 'approved', reviewer: 'Justin Tahai', notes: '', decidedAt: '2026-10-15T00:00:00.000Z' };
  session.review.driving = { decision: 'approved', reviewer: 'Justin Tahai', notes: '', decidedAt: '2026-10-15T00:00:00.000Z', ratings: { steering: 5, braking: 4, camera: 5, overall: 5 } };
}

let validated;
test('acceptance contract validates exact runtime and local-only policy', () => {
  validated = A.validateContract(contract);
  assert.equal(validated.runtime, '0.64.0-world-atmosphere-p067');
  assert.equal(contract.storage.localOnly, true);
  assert.equal(contract.storage.networkUpload, false);
});
test('acceptance contract rejects inferred approval', () => {
  const bad = clone(contract); bad.approval.inferenceAllowed = true;
  assert.throws(() => A.validateContract(bad), /inferred/);
});
test('acceptance contract retains four exact hero hashes', () => {
  assert.equal(validated.captures, 4);
  assert.ok(contract.heroReview.captures.every((item) => /^[a-f0-9]{64}$/.test(item.sha256)));
});
test('percentile interpolates deterministically', () => {
  assert.equal(A.percentile([10, 20, 30, 40], .5), 25);
  assert.equal(A.percentile([10, 20, 30, 40], 1), 40);
});
test('new session starts with no owner or device approval', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium', device: { profile: 'desktopChromium' } });
  const summary = A.evaluateSession(session, contract);
  assert.equal(summary.reviews.hero.approved, false);
  assert.equal(summary.reviews.driving.approved, false);
  assert.equal(summary.route.evidenceReady, false);
  assert.equal(summary.profileEvidenceReady, false);
});
test('new session binds exact model and capture hashes', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium', device: { profile: 'desktopChromium' } });
  assert.equal(session.review.hero.modelSha256, contract.heroReview.sourceModelSha256);
  assert.deepEqual(session.review.hero.captureHashes, Object.fromEntries(contract.heroReview.captures.map((item) => [item.id, item.sha256])));
});
test('frame recorder excludes menu and hidden intervals', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' });
  A.recordFrameInto(session, { timestamp: 100, appState: 'menu' }, contract, false);
  A.recordFrameInto(session, { timestamp: 200, appState: 'play' }, contract, true);
  assert.equal(session.frames.rows.length, 0);
  assert.equal(session.frames.excludedFrames, 2);
  assert.deepEqual(session.frames.excludedByState, { menu: 1, hidden: 1 });
});
test('frame recorder measures raw presented timestamps', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' });
  A.recordFrameInto(session, { timestamp: 1000, appState: 'play', frameCap: 60, resolutionScale: 1 }, contract, false);
  A.recordFrameInto(session, { timestamp: 1016.67, appState: 'play', frameCap: 60, resolutionScale: 1 }, contract, false);
  assert.equal(session.frames.rows[0][0], 16.67);
  assert.equal(session.activeDriveMs, 16.66999999999996);
});
test('long-frame evidence preserves an actual 140 ms interval', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' });
  A.recordFrameInto(session, { timestamp: 1000, appState: 'play', frameCap: 60, resolutionScale: 1 }, contract, false);
  A.recordFrameInto(session, { timestamp: 1140, appState: 'play', frameCap: 60, resolutionScale: 1, frameMode: 'desktop-60' }, contract, false);
  assert.equal(session.frames.longFrameCount, 1);
  assert.equal(session.frames.longFrames[0].intervalMs, 140);
});
test('60 FPS synthetic desktop sample meets proposed frame envelope', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' });
  populateFrames(session, 60, 12, 'keyboard'); session.activeDriveMs = 500_000;
  const performance = A.summarizeFrames(session, contract);
  assert.ok(performance.averagePresentedFps >= 59.9);
  assert.ok(performance.p95IntervalMs < 17);
  assert.equal(performance.passes, true);
  metrics.desktop = performance;
});
test('30 FPS synthetic Android sample meets proposed frame envelope', () => {
  const session = A.createSession(contract, { profile: 'androidChromeTouch' });
  populateFrames(session, 30, 12, 'touch'); session.activeDriveMs = 500_000;
  const performance = A.summarizeFrames(session, contract);
  assert.ok(performance.averagePresentedFps >= 29.9);
  assert.ok(performance.p99IntervalMs < 34);
  assert.equal(performance.passes, true);
  metrics.mobile = performance;
});
test('slow desktop average fails without moving thresholds', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' });
  populateFrames(session, 45, 12, 'keyboard'); session.activeDriveMs = 500_000;
  const performance = A.summarizeFrames(session, contract);
  assert.equal(performance.checks.averagePass, false);
  assert.equal(performance.passes, false);
});
test('route evidence requires every interaction and minimum drive time', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); routeComplete(session);
  let route = A.routeSummary(session, contract); assert.equal(route.evidenceReady, true);
  session.route.lastState.state.interactions['local-save-resume'] = false;
  route = A.routeSummary(session, contract); assert.equal(route.evidenceReady, false); assert.deepEqual(route.missingInteractions, ['local-save-resume']);
});
test('route completion under eight minutes does not qualify', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); routeComplete(session); session.activeDriveMs = 479_999;
  assert.equal(A.routeSummary(session, contract).durationPass, false);
});
test('keyboard evidence requires events and active control frames', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' });
  session.inputs.keyboardEvents = 10; session.inputs.keyboardActiveFrames = 60;
  assert.equal(A.inputSummary(session, contract).keyboard.ready, true);
  session.inputs.keyboardEvents = 9;
  assert.equal(A.inputSummary(session, contract).keyboard.ready, false);
});
test('controller connection alone never qualifies', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); session.inputs.controllerConnected = true;
  assert.equal(A.inputSummary(session, contract).controller.ready, false);
  session.inputs.controllerActiveFrames = 60;
  assert.equal(A.inputSummary(session, contract).controller.ready, true);
});
test('touch evidence requires control events and active frames', () => {
  const session = A.createSession(contract, { profile: 'androidChromeTouch' }); session.inputs.touchEvents = 10; session.inputs.touchActiveFrames = 60;
  assert.equal(A.inputSummary(session, contract).touch.ready, true);
  session.inputs.touchActiveFrames = 59;
  assert.equal(A.inputSummary(session, contract).touch.ready, false);
});
test('hero approval requires every exact frozen view', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); session.review.reviewer = 'Justin'; session.review.hero.reviewer = 'Justin'; session.review.hero.decision = 'approved';
  let review = A.reviewSummary(session, contract, A.routeSummary(session, contract)); assert.equal(review.hero.approved, false);
  session.review.hero.reviewedCaptures = contract.heroReview.captures.map((item) => item.id);
  review = A.reviewSummary(session, contract, A.routeSummary(session, contract)); assert.equal(review.hero.approved, true);
});
test('hero approval fails when one capture hash is mutated', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); approveHero(session); session.review.hero.captureHashes['driver-side'] = '0'.repeat(64);
  assert.equal(A.reviewSummary(session, contract, A.routeSummary(session, contract)).hero.approved, false);
});
test('driving approval requires complete ratings and route evidence', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); routeComplete(session); approveRouteDriving(session);
  let review = A.reviewSummary(session, contract, A.routeSummary(session, contract)); assert.equal(review.driving.approved, true);
  session.review.driving.ratings.camera = 0;
  review = A.reviewSummary(session, contract, A.routeSummary(session, contract)); assert.equal(review.driving.approved, false);
});
test('route decision never substitutes for route evidence', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); approveRouteDriving(session);
  assert.equal(A.reviewSummary(session, contract, A.routeSummary(session, contract)).route.approved, false);
});
test('desktop profile accepts keyboard evidence with passing route and frames', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(session, 60, 12, 'keyboard'); routeComplete(session); session.inputs.keyboardEvents = 12;
  const summary = A.evaluateSession(session, contract);
  assert.equal(summary.inputs.keyboard.ready, true);
  assert.equal(summary.profileEvidenceReady, true);
});
test('desktop profile also accepts actual controller activity', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(session, 60, 12, 'controller'); routeComplete(session); session.inputs.controllerConnected = true;
  const summary = A.evaluateSession(session, contract);
  assert.equal(summary.inputs.controller.ready, true);
  assert.equal(summary.profileEvidenceReady, true);
});
test('Android profile requires touch evidence', () => {
  const session = A.createSession(contract, { profile: 'androidChromeTouch' }); populateFrames(session, 30, 12, 'keyboard'); routeComplete(session); session.inputs.keyboardEvents = 12;
  assert.equal(A.evaluateSession(session, contract).profileEvidenceReady, false);
  session.inputs.touchEvents = 12; session.inputs.touchActiveFrames = 60;
  assert.equal(A.evaluateSession(session, contract).profileEvidenceReady, true);
});
test('exploratory profile cannot close required device evidence', () => {
  const session = A.createSession(contract, { profile: 'other' }); populateFrames(session, 30, 12, 'keyboard'); routeComplete(session); session.inputs.keyboardEvents = 12;
  assert.equal(A.evaluateSession(session, contract).profileEvidenceReady, false);
});
test('session restore resets monotonic timestamps and preserves raw evidence', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(session, 60, 2, 'keyboard');
  const restored = A.normalizeSession(clone(session), contract);
  assert.equal(restored.frames.lastActiveTimestamp, null);
  assert.deepEqual(restored.frames.rows, session.frames.rows);
});
test('session restore rejects a different runtime', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); session.runtime = '0.50.0-old';
  assert.throws(() => A.normalizeSession(session, contract), /runtime/);
});
test('summary normalization rejects malformed evidence', () => {
  assert.throws(() => A.normalizeSummary({ schema: 'wrong', runtime: contract.runtime }, contract), /supported/);
});
test('C06 can close only with explicit exact-runtime hero approval', () => {
  const hero = A.createSession(contract, { profile: 'other' }); approveHero(hero);
  const aggregate = A.aggregateReadiness([A.evaluateSession(hero, contract)], contract);
  assert.equal(aggregate.gates.C06, true);
  assert.equal(aggregate.gates.D04, false);
});
test('D04 remains open with desktop evidence but no mobile evidence', () => {
  const desktop = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(desktop, 60, 12, 'keyboard'); routeComplete(desktop); desktop.inputs.keyboardEvents = 12; approveRouteDriving(desktop);
  const aggregate = A.aggregateReadiness([A.evaluateSession(desktop, contract)], contract);
  assert.equal(aggregate.evidence.desktop, true);
  assert.equal(aggregate.evidence.mobile, false);
  assert.equal(aggregate.gates.D04, false);
});
test('D04 closes only after explicit route approval plus desktop and mobile proof', () => {
  const desktop = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(desktop, 60, 12, 'keyboard'); routeComplete(desktop); desktop.inputs.keyboardEvents = 12; approveRouteDriving(desktop);
  const mobile = A.createSession(contract, { profile: 'androidChromeTouch' }); populateFrames(mobile, 30, 12, 'touch'); routeComplete(mobile); mobile.inputs.touchEvents = 12;
  const aggregate = A.aggregateReadiness([A.evaluateSession(desktop, contract), A.evaluateSession(mobile, contract)], contract);
  assert.equal(aggregate.evidence.desktop, true);
  assert.equal(aggregate.evidence.mobile, true);
  assert.equal(aggregate.gates.D04, true);
});
test('E03 closes only with explicit driving approval on route-ready evidence', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); routeComplete(session); approveRouteDriving(session);
  const aggregate = A.aggregateReadiness([A.evaluateSession(session, contract)], contract);
  assert.equal(aggregate.gates.E03, true);
});
test('E04 remains open without actual controller evidence', () => {
  const desktop = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(desktop, 60, 12, 'keyboard'); routeComplete(desktop); desktop.inputs.keyboardEvents = 12;
  const mobile = A.createSession(contract, { profile: 'androidChromeTouch' }); populateFrames(mobile, 30, 12, 'touch'); routeComplete(mobile); mobile.inputs.touchEvents = 12;
  const aggregate = A.aggregateReadiness([A.evaluateSession(desktop, contract), A.evaluateSession(mobile, contract)], contract);
  assert.equal(aggregate.evidence.keyboard, true);
  assert.equal(aggregate.evidence.touch, true);
  assert.equal(aggregate.evidence.controller, false);
  assert.equal(aggregate.gates.E04, false);
});
test('E04 closes only after keyboard controller touch desktop and mobile evidence coexist', () => {
  const keyboard = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(keyboard, 60, 12, 'keyboard'); routeComplete(keyboard); keyboard.inputs.keyboardEvents = 12;
  const controller = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(controller, 60, 12, 'controller'); routeComplete(controller); controller.inputs.controllerConnected = true;
  const touch = A.createSession(contract, { profile: 'androidChromeTouch' }); populateFrames(touch, 30, 12, 'touch'); routeComplete(touch); touch.inputs.touchEvents = 12;
  const aggregate = A.aggregateReadiness([keyboard, controller, touch], contract);
  assert.equal(aggregate.gates.E04, true);
  metrics.aggregate = aggregate;
});
test('raw frame sample cap is enforced without losing total frame count', () => {
  const tiny = clone(contract); tiny.storage.maxFrameSamples = 1000; A.validateContract(tiny);
  const session = A.createSession(tiny, { profile: 'desktopChromium' }); populateFrames(session, 60, 20, 'keyboard');
  assert.equal(session.frames.rows.length, 1000);
  assert.equal(session.frames.sampleLimitReached, true);
  assert.ok(session.frames.activePresentedFrames > session.frames.rows.length);
});
test('final compact summary contains no raw frame rows', () => {
  const session = A.createSession(contract, { profile: 'desktopChromium' }); populateFrames(session, 60, 2, 'keyboard'); routeComplete(session);
  const summary = A.summaryRecord(session, contract);
  assert.equal(Object.hasOwn(summary, 'frames'), false);
  assert.ok(summary.performance.capturedIntervals > 0);
});
test('aggregate ignores unsupported summary records instead of granting gates', () => {
  const aggregate = A.aggregateReadiness([{ schema: 'wrong', runtime: contract.runtime, reviews: { hero: { approved: true } } }], contract);
  assert.equal(aggregate.sessions, 0);
  assert.deepEqual(aggregate.pending, ['C06', 'D04', 'E03', 'E04']);
});

const passed = results.filter((result) => result.status === 'passed').length;
const failed = results.length - passed;
const report = {
  schema: 'reborn-acceptance-drive-evidence-v1',
  runtime: contract.runtime,
  summary: { passed, failed },
  claims: {
    localOnlyRecorder: true,
    rawPresentedFrameIntervals: true,
    resumableAcrossReloads: true,
    exactRuntimeImportValidation: true,
    explicitOwnerDecisionsRequired: true,
    connectionAloneDoesNotQualifyInput: true,
    approvalsInferred: false,
    humanAndPhysicalGatesClosedByThisAutomatedSuite: false,
  },
  metrics,
  results,
};
fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
fs.writeFileSync(evidencePath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report.summary));
if (failed) process.exitCode = 1;
