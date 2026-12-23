# Build 069 street detail and browser fast-load push

Base source: Build 068 commit `e167af69ba74bf3756ff9e34a0bea71bc5986566`.

This branch carries the source implementation for the R2 street-level upgrade and the drive-first browser loader. Production is not changed by this branch.

## Browser loading change

The earlier browser path treated about 61 MiB of town geometry, height data and full-resolution aerial imagery as startup-critical. Build 069 now declares the map ready after a compact driving foundation and streams visual detail behind the car-ready boundary.

Local Chromium request-boundary validation recorded:

- 23 full-map requests before ready.
- 7,795,443 raw full-map bytes before ready.
- 4,493,052 critical GLB bytes.
- 20 critical assets.
- No buildings, detailed landmarks, street-detail packages or full-resolution aerials blocking ready.
- A bounded 48-item warm queue.

The measured local-disk ready time is evidence of request ordering only; it is not an internet throughput or physical GPU benchmark.

## Desktop path

The same map pipeline is intentionally reusable for a future packaged Windows release. A desktop build can install large immutable terrain and landmark packs locally while retaining the browser edition as a progressive-streaming version. See `docs/BROWSER_AND_DESKTOP_DELIVERY.md` after the source overlay is materialized.

## Binary scope

Generated GLBs, lidar-derived terrain, NAIP imagery and the full staged website are not committed into ordinary Git history. The complete Build 069 project remains in the two verified project ZIPs. The Git branch stores the runtime, generators, manifests, tests and reproducible application overlay.
