99½ REBORN — Pass 46 / Build 055
Runtime: 0.52.0-photo-mode-p055
Release: Photo Mode Integrity

B07 is engineering-complete in Pass 46 with a production-renderer Photo Mode that does not depend on preserveDrawingBuffer.

What changed
- Freezes simulation while Photo Mode is open while keeping presentation available for framing.
- Reports appState `photo`, so acceptance evidence excludes the frozen interval from active driving performance.
- Forces a fresh renderer frame and reads WebGL pixels explicitly with vertical correction.
- Uses the live compatibility canvas when WebGL is unavailable.
- Composites the current weather canvas without an external DOM-rasterization library.
- Produces clean and captioned PNGs with current world, activity, road, weather, speed, camera and build metadata.
- Correctly identifies North Berwick or Blackwater instead of hard-coding Free Drive.
- Computes SHA-256 over the exact generated PNG bytes and binds that hash into the exported local JSON report.
- Dispatches the route Photo Mode interaction only after a non-empty PNG blob succeeds.
- Keeps all capture, preview, caption and evidence handling local to the browser.

Open acceptance boundary
- C06, D04, E03 and E04 remain pending owner and physical-device records.
- Automated browser evidence is functional engineering proof, not owner approval or physical-device certification.
- No RC, GA, deployment or storefront approval is claimed.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
