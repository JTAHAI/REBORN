# North Berwick delivery architecture

Build 069 cache revision 1 keeps the browser version useful while preserving a path to a high-fidelity Windows package.

## Browser: drive first, refine continuously

The browser no longer treats the detailed town as one startup bundle. Its critical path is deliberately bounded:

- one 16-metre whole-town heightfield;
- at most twelve nearby 8-metre downtown terrain sectors;
- at most six nearby 16-metre regional terrain sectors;
- at most two nearby road sectors;
- no building, landmark, tree, facade-detail, 4-metre, 2-metre or 0.5-metre asset blocks `ready`;
- no aerial image blocks `ready`.

The runtime marks the town ready after that driveable foundation is parsed. Visible roads, landmarks, buildings, facade trim, trees and finer terrain then stream by camera position. Current camera requests outrank speculative warm-up requests. Warm-up is delayed, capped at 48 assets and limited to two simultaneous transfers so it cannot monopolize parsing or networking.

The browser inspects `navigator.connection` where available. Save-Data and 2G use two concurrent transfers, 3G uses three, and ordinary broadband uses six. Terrain height grids are independently capped at two concurrent transfers, or one with Save-Data.

Coarse terrain substitutes two small WebP display proxies:

- `textures/downtown_start.webp` — 1,280 x 1,280, 317,128 bytes;
- `textures/region_start.webp` — 1,024 x 1,365, 278,410 bytes.

The original 2025 NAIP JPEGs remain unchanged. Two-metre, 0.5-metre and regional 4-metre terrain continue to use the original imagery when those detail sectors arrive. The proxy substitution therefore changes perceived startup cost, not source fidelity or the highest available detail.

## Measured local browser boundary

`tests/full-map-fast-start-browser.py` runs the real production page in Chromium and records the files requested before `RebornFullMap` reaches `ready`.

The current local-disk run recorded:

- 20 critical GLBs;
- 4,493,052 critical GLB bytes;
- 23 full-map requests before ready;
- 7,795,443 raw full-map bytes before ready, including the manifest, bridge data and 16-metre heightfield;
- about 0.5 seconds according to the map runtime's browser clock;
- no blocking buildings, landmarks, street-detail GLBs or full-size aerial JPEGs;
- no relevant browser errors.

This verifies browser integration, ordering and payload boundaries. It is not an internet-throughput result, physical-device frame-rate result, or Microsoft Store certification.

The previous Build 069 startup rule selected 67 GLBs, loaded both full-size aerial JPEGs and loaded approximately 61 MiB before declaring the town ready. Those files are still available; they are no longer on the blocking path.

## Windows desktop recommendation

Keep the browser release as the immediately playable, progressively refined edition. Build a Windows package as the high-fidelity edition when the map quality justifies it.

A desktop package should:

1. ship the town assets locally rather than depend on first-drive network transfers;
2. retain the same manifest and sector boundaries so browser and desktop content remain one map pipeline;
3. precompile or cache GPU-ready forms during installation or first launch;
4. permit a larger texture, terrain and vegetation budget selected from detected hardware;
5. keep the 16-metre/8-metre fallback tiers for low-end machines;
6. make 4-metre regional and 2-metre/0.5-metre village terrain optional high-quality tiers;
7. support versioned map content packs so newer LiDAR or corrected landmarks can update independently from the game executable;
8. preserve local-first saves and avoid requiring an account or always-on backend.

Do not fork the map into unrelated browser and desktop copies. The browser's GLB/heightfield/manifest structure should remain the portable source of truth, with platform-specific packaging around it.

## Remaining performance work

The next meaningful optimizations are:

- combine tiny adjacent road and facade sectors where draw-call reduction outweighs streaming granularity;
- transcode optional textures to GPU-compressed formats while retaining WebP/JPEG fallback;
- add a persistent installed-map cache with explicit size controls;
- precompute a small route-ahead set from road direction rather than radial distance alone;
- profile parsing, GPU upload and frame pacing on Justin's actual Windows hardware;
- record separate timings for cold browser cache, warm browser cache and installed desktop assets.

Source accuracy and visual fidelity should remain separable. Better LiDAR, municipal records and facade references can improve the same sectors without forcing a new loader architecture.
