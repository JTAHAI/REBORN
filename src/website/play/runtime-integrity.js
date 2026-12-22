/* 99½ REBORN — runtime integrity helpers retained through Pass 42 / Build 054.
 * Pure timing, shortcut, unified governor and renderer-accounting policy shared
 * by the browser runtime and tests. Static/local only; no telemetry endpoint.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RebornRuntimeIntegrity = Object.freeze(api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BASE_FRAME_MS = 1000 / 60;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  class PhaseLockedFrameGate {
    constructor(options = {}) {
      this.toleranceMs = Number.isFinite(options.toleranceMs) ? Math.max(0, options.toleranceMs) : 0.5;
      this.maxRebaseGapMs = Number.isFinite(options.maxRebaseGapMs) ? Math.max(250, options.maxRebaseGapMs) : 1000;
      this.reset();
    }

    reset(timestamp = 0, intervalMs = BASE_FRAME_MS) {
      const interval = this.#interval(intervalMs);
      this.intervalMs = interval;
      this.nextDeadline = Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
      this.lastTimestamp = Number.isFinite(timestamp) && timestamp > 0 ? timestamp : 0;
      this.lastAccepted = 0;
      this.accepted = 0;
      this.skipped = 0;
      this.missedIntervals = 0;
      this.lastLatenessMs = 0;
      this.lastPresentedIntervalMs = interval;
      return this.snapshot();
    }

    admit(timestamp, intervalMs) {
      if (!Number.isFinite(timestamp)) {
        this.skipped++;
        return this.#result(false, 0, 0, 'invalid-timestamp');
      }

      const interval = this.#interval(intervalMs);
      const clockWentBack = this.lastTimestamp && timestamp + this.toleranceMs < this.lastTimestamp;
      const longGap = this.lastTimestamp && timestamp - this.lastTimestamp > this.maxRebaseGapMs;
      const intervalChanged = Math.abs(interval - this.intervalMs) > 0.01;

      if (!this.nextDeadline || clockWentBack || longGap) {
        this.intervalMs = interval;
        this.nextDeadline = timestamp;
      } else if (intervalChanged) {
        this.intervalMs = interval;
        this.nextDeadline = this.lastAccepted ? this.lastAccepted + interval : timestamp;
        if (this.nextDeadline < timestamp - interval) this.nextDeadline = timestamp;
      }

      this.lastTimestamp = timestamp;
      if (timestamp + this.toleranceMs < this.nextDeadline) {
        this.skipped++;
        return this.#result(false, 0, 0, 'early');
      }

      const lateness = Math.max(0, timestamp - this.nextDeadline);
      const missed = Math.max(0, Math.floor(lateness / interval));
      this.nextDeadline += Math.max(1, missed + 1) * interval;
      while (this.nextDeadline <= timestamp - this.toleranceMs) this.nextDeadline += interval;

      const presentedInterval = this.lastAccepted ? Math.max(0, timestamp - this.lastAccepted) : interval;
      this.lastAccepted = timestamp;
      this.accepted++;
      this.missedIntervals += missed;
      this.lastLatenessMs = lateness;
      this.lastPresentedIntervalMs = presentedInterval;
      return this.#result(true, lateness, missed, 'due');
    }

    snapshot() {
      return {
        intervalMs: this.intervalMs,
        nextDeadline: this.nextDeadline,
        lastAccepted: this.lastAccepted,
        accepted: this.accepted,
        skipped: this.skipped,
        missedIntervals: this.missedIntervals,
        lastLatenessMs: this.lastLatenessMs,
        lastPresentedIntervalMs: this.lastPresentedIntervalMs
      };
    }

    #interval(value) {
      return clamp(Number.isFinite(value) && value > 0 ? value : BASE_FRAME_MS, 4, 250);
    }

    #result(due, latenessMs, missedIntervals, reason) {
      return {
        due,
        reason,
        latenessMs,
        missedIntervals,
        presentedIntervalMs: this.lastPresentedIntervalMs,
        nextDeadline: this.nextDeadline,
        intervalMs: this.intervalMs
      };
    }
  }

  const GAMEPLAY_SHORTCUTS = Object.freeze({
    KeyT: 'transform', KeyE: 'pulse', KeyF: 'town', KeyR: 'recover', KeyP: 'pause',
    Escape: 'pause', KeyC: 'camera', KeyM: 'map', KeyJ: 'journal'
  });

  const DIAGNOSTIC_SHORTCUTS = Object.freeze({
    KeyI: 'input-lab', KeyO: 'audio-lab', KeyP: 'performance-lab', KeyU: 'visual-report',
    KeyY: 'render-optimizer', KeyL: 'frame-pacer', KeyH: 'thermal-governor',
    KeyB: 'battery-governor', KeyM: 'memory-governor'
  });

  function isEditableTarget(target) {
    return !!target?.matches?.('input,textarea,select,[contenteditable=true],dialog *');
  }

  function hasAnyModifier(event) {
    return !!(event?.altKey || event?.ctrlKey || event?.metaKey || event?.shiftKey);
  }

  function isPlainGameplayShortcut(event, code = event?.code) {
    return !!event && !isEditableTarget(event.target) && !hasAnyModifier(event) && code === event.code;
  }

  function isDiagnosticShortcut(event, code) {
    return !!event && !event.repeat && !isEditableTarget(event.target) && event.code === code &&
      event.ctrlKey && event.altKey && !event.metaKey && !event.shiftKey;
  }

  function equivalent60HzFrames(deltaMs) {
    return clamp((Number.isFinite(deltaMs) ? deltaMs : BASE_FRAME_MS) / BASE_FRAME_MS, 0, 15);
  }

  const GPU_SEVERITY = Object.freeze({ compatibility: -1, quality: 0, balanced: 1, recovery: 2, lean: 2, protect: 3 });
  const PROTECTED_RENDER_ROLES = Object.freeze(['hero', 'mission']);

  function normalizedGpuMode(value, fallback = 'quality') {
    return Object.prototype.hasOwnProperty.call(GPU_SEVERITY, value) ? value : fallback;
  }

  function governorConstraint(source, mode, maxFps, gpuFloor, fxDivider, priority, detail) {
    return {
      source,
      mode,
      maxFps: Number.isFinite(maxFps) ? Math.max(5, Math.round(maxFps)) : null,
      gpuFloor: normalizedGpuMode(gpuFloor, 'quality'),
      fxDivider: Math.max(1, Math.round(Number(fxDivider) || 1)),
      priority: Math.round(Number(priority) || 0),
      detail: detail || source
    };
  }

  /**
   * Resolve all frame-cap, GPU-tier and effect-density requests exactly once.
   * Individual thermal/memory/battery/GPU detectors provide signals; none of
   * them mutates the final decision. This prevents order-dependent governors.
   */
  function resolveGovernorDecision(input = {}) {
    const active = !!input.active;
    const mobile = !!input.mobile;
    const baseCap = clamp(Math.round(Number(input.baseCap) || (active ? 60 : 20)), 5, 240);
    const baseMode = String(input.baseMode || (active ? 'desktop-60' : 'menu-20'));
    const constraints = [];
    const add = (condition, ...args) => { if (condition) constraints.push(governorConstraint(...args)); };
    const thermal = String(input.thermalMode || 'cool');
    const memory = String(input.memoryMode || 'normal');
    const idle = String(input.idleMode || 'active');
    const rawGpuTarget = normalizedGpuMode(input.gpuTarget, input.webgl === false ? 'compatibility' : 'quality');

    add(!!input.graphicsRecovery, 'graphics', 'graphics-recovery-20', 20, 'protect', 3, 1000, 'native graphics context recovery');
    add(memory === 'protect', 'memory', mobile ? 'mobile-memory-protect-22' : 'desktop-memory-protect-44', mobile ? 22 : 44, 'protect', mobile ? 4 : 2, 900, 'memory protection');
    add(memory === 'trim', 'memory', mobile ? 'mobile-memory-trim-28' : 'desktop-memory-trim-50', mobile ? 28 : 50, 'lean', mobile ? 3 : 1, 700, 'memory trimming');
    add(thermal === 'protect', 'thermal', mobile ? 'mobile-thermal-protect-26' : 'desktop-thermal-46', mobile ? 26 : 46, 'protect', 2, 850, 'sustained frame pressure');
    add(thermal === 'steady' && mobile, 'thermal', 'mobile-thermal-steady-30', 30, 'lean', 2, 650, 'mobile thermal steady state');
    add(thermal === 'steady' && !mobile, 'thermal', 'desktop-thermal-steady', null, 'lean', 1, 450, 'desktop thermal steady state');
    add(rawGpuTarget === 'protect', 'gpu', mobile ? 'mobile-gpu-protect-22' : 'desktop-gpu-protect-44', mobile ? 22 : 44, 'protect', 3, 800, 'renderer budget protection');
    add(rawGpuTarget === 'lean' || rawGpuTarget === 'recovery', 'gpu', mobile ? 'mobile-gpu-lean-30' : 'desktop-gpu-lean-52', mobile ? 30 : 52, rawGpuTarget, 2, 600, 'renderer budget reduction');
    add(idle === 'parked', 'battery', mobile ? 'mobile-idle-20' : 'desktop-idle-24', mobile ? 20 : 24, 'quality', mobile ? 3 : 2, 500, 'parked idle pacing');
    add(idle === 'coast', 'battery', mobile ? 'mobile-idle-watch-24' : 'desktop-idle-watch-30', mobile ? 24 : 30, 'quality', mobile ? 3 : 2, 400, 'coasting idle pacing');

    const capped = constraints.filter(item => item.maxFps !== null);
    const frameCap = Math.min(baseCap, ...capped.map(item => item.maxFps));
    const primary = capped
      .filter(item => item.maxFps === frameCap)
      .sort((a, b) => b.priority - a.priority || a.source.localeCompare(b.source))[0] || null;

    let gpuRequested = rawGpuTarget;
    for (const item of constraints) {
      if (GPU_SEVERITY[item.gpuFloor] > GPU_SEVERITY[gpuRequested]) gpuRequested = item.gpuFloor;
    }
    const fxDivider = Math.max(1, Math.round(Number(input.gpuFxDivider) || 1), ...constraints.map(item => item.fxDivider));
    const sources = [...new Set(constraints.map(item => item.source))];

    return {
      schema: 'reborn-governor-decision-v1',
      active,
      mobile,
      base: { cap: baseCap, mode: baseMode },
      frame: {
        cap: frameCap,
        mode: primary?.mode || baseMode,
        primary: primary ? primary.source : 'base',
        constraints: constraints.map(item => ({ ...item }))
      },
      gpu: {
        rawTarget: rawGpuTarget,
        requested: gpuRequested,
        severity: GPU_SEVERITY[gpuRequested],
        constraints: constraints.filter(item => GPU_SEVERITY[item.gpuFloor] > 0).map(item => item.source)
      },
      fxDivider,
      sources,
      protectedRenderRoles: [...PROTECTED_RENDER_ROLES]
    };
  }

  function mipmappedTextureBytes(width, height, bytesPerPixel = 4) {
    const w = Math.max(1, Math.round(Number(width) || 1));
    const h = Math.max(1, Math.round(Number(height) || 1));
    const bpp = Math.max(1, Number(bytesPerPixel) || 4);
    return Math.ceil(w * h * bpp * 4 / 3);
  }

  function predictRendererDrawCalls(counts = {}, plan = {}) {
    const opaque = Math.max(0, Math.round(Number(counts.opaque) || 0));
    const transparent = Math.max(0, Math.round(Number(counts.transparent) || 0));
    const probe = Math.max(0, Math.round(Number(counts.probe) || 0));
    const all = opaque + transparent;
    const main = all + 1; // sky + enabled geometry batches
    const post = 1;
    const breakdown = {
      shadow: plan.shadow ? opaque : 0,
      probe: plan.probe ? probe + 1 : 0,
      mirror: plan.mirror ? all + 1 : 0,
      main,
      bloom: plan.bloom ? 3 : 0,
      post
    };
    return {
      schema: 'reborn-render-draw-prediction-v1',
      breakdown,
      total: Object.values(breakdown).reduce((sum, value) => sum + value, 0)
    };
  }

  function shortcutAudit() {
    const gameplay = Object.entries(GAMEPLAY_SHORTCUTS).map(([code, action]) => ({ chord: code, code, action }));
    const diagnostics = Object.entries(DIAGNOSTIC_SHORTCUTS).map(([code, action]) => ({ chord: `Ctrl+Alt+${code.replace('Key', '')}`, code, action }));
    const gameplayChords = new Set(gameplay.map(item => item.chord));
    const collisions = diagnostics.filter(item => gameplayChords.has(item.chord));
    return { ok: collisions.length === 0, gameplay, diagnostics, collisions };
  }

  return {
    BASE_FRAME_MS,
    PhaseLockedFrameGate,
    GAMEPLAY_SHORTCUTS,
    DIAGNOSTIC_SHORTCUTS,
    isEditableTarget,
    isPlainGameplayShortcut,
    isDiagnosticShortcut,
    equivalent60HzFrames,
    GPU_SEVERITY,
    PROTECTED_RENDER_ROLES,
    resolveGovernorDecision,
    mipmappedTextureBytes,
    predictRendererDrawCalls,
    shortcutAudit
  };
});
