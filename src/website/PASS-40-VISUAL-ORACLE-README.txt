99½ REBORN — Pass 40 / Build 049
Runtime: 0.46.0-visual-oracle-p049
Release: Component & Image Oracle

This pass closes B01 and B02 from the GA roadmap.

Production changes
- The licensed MkIV GLB is checked against a separately generated, checked-in component oracle before the imported shell may become ready.
- The oracle requires 30 canonical components, 107 source primitives, 120,933 vertices, 147,954 triangles, the reviewed GLB byte length/hash, the explicit Bora trunk-badge exclusion and six merged material batches.
- A mismatch fails closed to the established procedural fallback and is exposed in local diagnostics.
- Audit-only Canvas face retention makes the actual imported shell renderable in the compatibility backend for fixed-image regression; ordinary Canvas gameplay keeps the memory-light fallback.
- Four fixed production-renderer capture viewpoints are exposed only through the local visual-audit flag.
- Pixel comparisons generate candidates, diffs and machine-readable measurements. A screenshot by itself is not counted as a comparison.

Evidence boundary
- Fresh image evidence in this environment uses Chromium's Canvas 3D compatibility backend because WebGL2 is unavailable here.
- This is not physical-device, WebGL performance, owner visual-approval, touch, controller, thermal, battery or soak certification.
- Direct Chromium URL navigation remains blocked by the environment; the full game is executed using locally fulfilled production files in an isolated browser page.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
