99½ REBORN — Pass 42 / Build 051
Runtime: 0.48.0-governor-recovery-p051
Release: Governor & Graphics Recovery

This pass closes B04, B05 and B06 from the GA roadmap.

Production changes
- Replaces sequential thermal, memory, idle and GPU cap mutation with one versioned governor decision per admitted frame.
- Treats Buttercup and mission-critical geometry as protected render roles. Optional effects and distant decoration degrade first; the protected floor remains visible even when it exceeds a nominal draw target.
- Records actual work by render pass: draw calls, instanced/fullscreen draws, submitted triangles and instances, blits and mipmap generations.
- Separates scene geometry counts from multipass submitted work and compares actual draws with the independent pre-frame prediction.
- Replaces ambiguous GPU-memory claims with an explicit allocation ledger for source textures, render targets, static geometry and instance buffers. It is labeled estimated—not driver measured—and names its exclusions.
- Hardens framebuffer creation with a sized RGBA8 fallback and defers governor-triggered resize while context recovery is incomplete.
- Adds a gated destructive recovery proof that loses and restores native WebGL2 twice, rebuilds resources, resumes exact accounting, preserves simulation state and retains hero/mission visibility.

Evidence boundary
- The destructive recovery suite uses Chromium SwiftShader software WebGL2. It proves functional loss/restoration behavior, not physical-GPU performance, thermal, battery or device compatibility.
- Fresh fixed-image evidence still uses Canvas 3D compatibility; direct URL navigation remains blocked by environment policy and is recorded as blocked.
- No owner visual approval, physical-device, touch, gamepad, soak, storefront, RC or GA certification is claimed.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
