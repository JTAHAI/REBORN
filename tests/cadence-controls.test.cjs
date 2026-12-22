'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const runtime = require(path.resolve(__dirname, '../src/website/play/runtime-integrity.js'));

const results = [];
function test(name, fn) {
  try {
    fn();
    results.push({ name, status: 'passed' });
    console.log(`PASS ${name}`);
  } catch (error) {
    results.push({ name, status: 'failed', error: error.stack || String(error) });
    console.error(`FAIL ${name}\n${error.stack || error}`);
    process.exitCode = 1;
  }
}

function simulate(sourceHz, targetHz, seconds, options = {}) {
  const gate = new runtime.PhaseLockedFrameGate(options);
  const sourceStep = 1000 / sourceHz;
  let accepted = 0;
  let skipped = 0;
  let presentedSum = 0;
  let previousAccepted = null;
  let timestamp = 0;
  const totalCallbacks = Math.floor(sourceHz * seconds);
  for (let i = 0; i < totalCallbacks; i++) {
    const jitter = typeof options.jitter === 'function' ? options.jitter(i, sourceStep) : 0;
    timestamp = Math.max(i === 0 ? 0 : timestamp + 0.001, i * sourceStep + jitter);
    const admission = gate.admit(timestamp, 1000 / targetHz);
    if (admission.due) {
      accepted++;
      if (previousAccepted !== null) presentedSum += timestamp - previousAccepted;
      previousAccepted = timestamp;
    } else {
      skipped++;
    }
  }
  return {
    sourceHz,
    targetHz,
    seconds,
    accepted,
    skipped,
    rate: accepted / seconds,
    meanPresentedMs: accepted > 1 ? presentedSum / (accepted - 1) : 0,
    snapshot: gate.snapshot(),
  };
}

const sourceRates = [60, 75, 90, 100, 120, 144, 165, 240];
const targetRates = [60, 54, 48, 44, 36, 30, 26, 24, 20];

test('phase-locked cadence matrix has no high-refresh drift', () => {
  for (const sourceHz of sourceRates) {
    for (const targetHz of targetRates) {
      if (targetHz > sourceHz) continue;
      const sample = simulate(sourceHz, targetHz, 30);
      assert.ok(
        Math.abs(sample.rate - targetHz) <= 0.05,
        `${sourceHz} Hz source -> ${targetHz} FPS target produced ${sample.rate.toFixed(4)} FPS`,
      );
      assert.equal(sample.accepted + sample.skipped, sourceHz * 30);
    }
  }
});

test('144 Hz and 165 Hz displays hold a 60 FPS target for ten minutes of synthetic time', () => {
  for (const sourceHz of [144, 165]) {
    const sample = simulate(sourceHz, 60, 600);
    assert.equal(sample.accepted, 36000, `${sourceHz} Hz accepted-frame count`);
    assert.ok(Math.abs(sample.meanPresentedMs - 1000 / 60) < 0.08, `${sourceHz} Hz mean interval ${sample.meanPresentedMs}`);
  }
});

test('moderate callback jitter does not reintroduce cumulative frame loss', () => {
  const jitterPattern = [0, 0.35, -0.2, 0.12, -0.31, 0.18, -0.08, 0.27];
  for (const sourceHz of [120, 144, 165, 240]) {
    const sample = simulate(sourceHz, 60, 120, {
      jitter: (i) => jitterPattern[i % jitterPattern.length],
    });
    assert.ok(Math.abs(sample.rate - 60) <= 0.05, `${sourceHz} Hz jittered source produced ${sample.rate}`);
  }
});

test('dynamic cap changes settle without a callback-rate-dependent deficit', () => {
  const gate = new runtime.PhaseLockedFrameGate();
  const sourceHz = 144;
  const sourceStep = 1000 / sourceHz;
  const segments = [
    { seconds: 10, target: 60, expected: 600 },
    { seconds: 10, target: 30, expected: 300 },
    { seconds: 10, target: 60, expected: 600 },
  ];
  let timestamp = 0;
  let callback = 0;
  for (const segment of segments) {
    let accepted = 0;
    const callbacks = segment.seconds * sourceHz;
    for (let i = 0; i < callbacks; i++, callback++) {
      timestamp = callback * sourceStep;
      if (gate.admit(timestamp, 1000 / segment.target).due) accepted++;
    }
    assert.ok(Math.abs(accepted - segment.expected) <= 1, `${segment.target} FPS segment accepted ${accepted}`);
  }
});

test('a long suspension rebases instead of issuing a render burst', () => {
  const gate = new runtime.PhaseLockedFrameGate({ maxRebaseGapMs: 1000 });
  for (let i = 0; i < 120; i++) gate.admit(i * (1000 / 120), 1000 / 60);
  const resumed = gate.admit(5000, 1000 / 60);
  assert.equal(resumed.due, true);
  assert.equal(resumed.missedIntervals, 0);
  const immediatelyAfter = gate.admit(5001, 1000 / 60);
  assert.equal(immediatelyAfter.due, false);
});

test('invalid timing input fails closed', () => {
  const gate = new runtime.PhaseLockedFrameGate();
  assert.deepEqual(gate.admit(Number.NaN, 1000 / 60).reason, 'invalid-timestamp');
  assert.equal(gate.snapshot().accepted, 0);
  assert.equal(gate.snapshot().skipped, 1);
});

test('governor-equivalent 60 Hz clocks depend on elapsed time, not callback rate', () => {
  for (const sourceHz of sourceRates) {
    const delta = 1000 / sourceHz;
    let equivalentFrames = 0;
    for (let i = 0; i < sourceHz * 60; i++) equivalentFrames += runtime.equivalent60HzFrames(delta);
    assert.ok(Math.abs(equivalentFrames - 3600) < 1e-7, `${sourceHz} Hz accumulated ${equivalentFrames}`);
  }
  assert.equal(runtime.equivalent60HzFrames(10000), 15, 'single-gap clamp');
});

function event(code, modifiers = {}, editable = false) {
  return {
    code,
    repeat: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    target: { matches: () => editable },
    ...modifiers,
  };
}

test('plain M and P remain gameplay-only', () => {
  for (const code of ['KeyM', 'KeyP']) {
    const plain = event(code);
    assert.equal(runtime.isPlainGameplayShortcut(plain, code), true, code);
    assert.equal(runtime.isDiagnosticShortcut(plain, code), false, code);
    assert.ok(runtime.GAMEPLAY_SHORTCUTS[code]);
  }
});

test('Ctrl+Alt+M and Ctrl+Alt+P are diagnostic-only', () => {
  for (const code of ['KeyM', 'KeyP']) {
    const chord = event(code, { ctrlKey: true, altKey: true });
    assert.equal(runtime.isPlainGameplayShortcut(chord, code), false, code);
    assert.equal(runtime.isDiagnosticShortcut(chord, code), true, code);
    assert.ok(runtime.DIAGNOSTIC_SHORTCUTS[code]);
  }
});

test('every diagnostic chord requires exact Ctrl+Alt and rejects repeats/editable targets', () => {
  for (const code of Object.keys(runtime.DIAGNOSTIC_SHORTCUTS)) {
    assert.equal(runtime.isDiagnosticShortcut(event(code, { ctrlKey: true, altKey: true }), code), true, code);
    assert.equal(runtime.isDiagnosticShortcut(event(code, { ctrlKey: true }), code), false, `${code} missing Alt`);
    assert.equal(runtime.isDiagnosticShortcut(event(code, { ctrlKey: true, altKey: true, shiftKey: true }), code), false, `${code} Shift`);
    assert.equal(runtime.isDiagnosticShortcut(event(code, { ctrlKey: true, altKey: true, repeat: true }), code), false, `${code} repeat`);
    assert.equal(runtime.isDiagnosticShortcut(event(code, { ctrlKey: true, altKey: true }, true), code), false, `${code} editable`);
  }
});

test('modified drive/gameplay keys cannot leak into plain gameplay actions', () => {
  for (const code of Object.keys(runtime.GAMEPLAY_SHORTCUTS)) {
    assert.equal(runtime.isPlainGameplayShortcut(event(code), code), true, code);
    assert.equal(runtime.isPlainGameplayShortcut(event(code, { ctrlKey: true }), code), false, `${code} Ctrl`);
    assert.equal(runtime.isPlainGameplayShortcut(event(code, { altKey: true }), code), false, `${code} Alt`);
    assert.equal(runtime.isPlainGameplayShortcut(event(code, { shiftKey: true }), code), false, `${code} Shift`);
    assert.equal(runtime.isPlainGameplayShortcut(event(code, {}, true), code), false, `${code} editable`);
  }
});

test('declared shortcut audit reports zero semantic chord collisions', () => {
  const audit = runtime.shortcutAudit();
  assert.equal(audit.ok, true);
  assert.deepEqual(audit.collisions, []);
  assert.ok(audit.diagnostics.some((entry) => entry.chord === 'Ctrl+Alt+M'));
  assert.ok(audit.diagnostics.some((entry) => entry.chord === 'Ctrl+Alt+P'));
});

process.on('exit', () => {
  const failed = results.filter((item) => item.status === 'failed').length;
  console.log(`SUMMARY ${results.length - failed}/${results.length} cadence/control tests passed`);
});
