99½ REBORN — Pass 39 / Build 048
Runtime: 0.46.0-visual-oracle-p049

CADENCE & CONTROL INTEGRITY
- Replaces timestamp-reset frame capping with a phase-locked admission gate that preserves target cadence on 90/120/144/165/240 Hz displays.
- Separates requestAnimationFrame callback rate from actual presented FPS; auto quality and reports now use presented frames.
- Advances camera, renderer and weather effects by accepted-frame wall time instead of the final high-refresh callback slice.
- Normalizes thermal, memory, battery-idle and GPU governor clocks to elapsed time so behavior does not depend on monitor refresh rate.
- Keeps plain M and P exclusively assigned to map and pause. Diagnostic overlays now use Ctrl+Alt chords or the TUNING dock.
- Adds a shared runtime-integrity module and deterministic cadence/shortcut tests.

PRESERVED PRODUCT CONTRACT
Buttercup, North Berwick free drive/passengers/Echo Roads, Blackwater chapters/activities, fixed-step simulation, local saves, offline safeguards, full-width website layout and the static front-end-only architecture are preserved.

LOCAL-FIRST PROMISE
No account. No ads. No microtransactions. No telemetry. No cloud-save dependency.

STATUS
Playable pre-alpha. Synthetic timing and static/runtime tests are included; the current execution environment blocked Chromium navigation by administrator policy, so this pass does not claim fresh browser or physical-device certification.
