99½ REBORN — Pass 41 / Build 050
Runtime: 0.47.0-world-collision-p050
Release: World & Collision Integrity

This pass closes D01 and D02 from the GA roadmap.

Production changes
- Adds a versioned, detached simulation snapshot that preserves the active world identity, deterministic random stream, mode, time, Buttercup state, mission, agents, effects, events, counters and every pickup cooldown.
- Adds a versioned application transition capsule for temporary map and memory-replay world switches. It restores the exact simulation plus vehicle condition, renderer skids/particles/goal, camera, last input/health, memory props and map/route state.
- Wrong-world, incomplete and schema/version-mismatched snapshots fail closed instead of partially restoring.
- Replaces axis-aligned collision assumptions with renderer-matched oriented footprints.
- Spatial hashing covers each rotated footprint's full AABB; vehicle contact uses circle-vs-oriented-box resolution; Echo clearance uses the same contact test; line-of-sight uses exact segment-vs-oriented-box intersection.
- Retains the independent MkIV component oracle and four fixed production-renderer pixel comparisons from Pass 40 and reruns them against the new exact bytes.

Evidence boundary
- The destructive world-state/collision suite executes the production RebornCore extracted from the shipped game HTML.
- Fresh browser/image evidence uses Chromium's Canvas 3D compatibility backend because WebGL2 is unavailable here.
- Direct Chromium URL navigation remains blocked by environment policy; full production-page execution with locally fulfilled exact files passes separately.
- This is not physical-device, WebGL performance, owner visual-approval, touch, controller, thermal, battery or soak certification.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
