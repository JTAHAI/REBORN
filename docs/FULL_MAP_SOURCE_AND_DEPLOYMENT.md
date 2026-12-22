# North Berwick full-map source and deployment

This source branch adds the supplied Pass 58 workspace and the Pass 59 / Build 068 North Berwick integration. The current runtime is `0.65.0-full-map-p068`. The canonical website is `src/website`; its game entry is `src/website/play/index.html`.

The root `index.html`, root `assets/`, `dist/`, historical tests/tools, and immutable `legacy/99-5-REBORN-Build-004-PLAY.html` remain historical reconstruction material. They are not the current deployment directory. The preceding root README is retained at [history/BUILD-011-README.md](history/BUILD-011-README.md).

## Restore the static assets

Use Python 3.10 or later and Node.js 22 or later. The game has no npm runtime dependencies. No GIS service is contacted during play: detailed map files stream from the same website origin.

```sh
npm run restore:map
npm run verify:map
npm run restore:historical
```

`restore:map` uses the published [file index](https://reborn.tahai.net/play/assets/worlds/north-berwick/full-map/file-index.json), and requires that index to match the copy committed in this checkout. It restores the declared 1,181 files, approximately 1.10 GB, under `src/website/play/assets/worlds/north-berwick/full-map`. Already verified files are reused; interrupted downloads can be resumed by rerunning the command. Every file is checked for its declared size and SHA-256 before an atomic replacement. An inventory mismatch means this checkout and the deployed map are different revisions; use the matching source revision instead of silently replacing the pinned inventory.

`restore:historical` restores the 59 historical public archives and audit screenshots, approximately 27 MB, using the committed [omitted-site inventory](../baseline/omitted-site-files.json). These original artifacts keep their Pass 58 and earlier labels. They are required to reproduce the complete public website, including its historical links; they are not new visual acceptance evidence.

Both commands use ordinary HTTPS certificate and hostname verification. Redirects must remain inside the selected package URL. The tool rejects path traversal, encoded paths, symlink escapes, duplicate/case-colliding entries, files at or above 25 MiB, invalid hashes, excessive totals, and incomplete responses. Its default concurrency is four files. Use `--workers 1` on a constrained connection.

To inspect an incomplete checkout without using the network:

```sh
python tools/download_full_map.py --plan
python tools/download_full_map.py --verify-only
```

The first command reports missing or invalid files and exits successfully. Verification exits with a nonzero status until the full declared package is present. A different HTTPS host can be selected explicitly with `--base-url`; its index must still match the pinned inventory. The downloader does not retrieve accounts, credentials, or third-party map API tokens.

The map's [manifest](../src/website/play/assets/worlds/north-berwick/full-map/manifest.json), [file index](../src/website/play/assets/worlds/north-berwick/full-map/file-index.json), [credits](../src/website/play/assets/worlds/north-berwick/full-map/CREDITS.md), licenses, and 4 MB OSM source-offer ZIP remain in Git. Bulk meshes, textures, heightfields, generated screenshots, and release downloads are ignored. See [RUNTIME.md](../src/website/play/assets/worlds/north-berwick/full-map/RUNTIME.md) for the reusable asset contract and coordinate definitions.

## Run and build

```sh
npm start
```

Open `http://127.0.0.1:4173/` for the full website or `/play/` for the game. A bare checkout can serve the code, but the detailed map requires the restored assets. The native surveyed geometry uses WebGL2. The retained Canvas compatibility renderer does not display the full surveyed mesh scene.

```sh
npm test
npm run validate
npm run build
```

`npm run build` verifies both asset inventories, checks JavaScript syntax, refreshes the source-module receipts and bounded offline shell, and stages the **entire website** at `build/full-site`. It checks the project limits of fewer than 20,000 files and individual files below 25 MiB. It refuses to synchronize an unrelated nonempty output directory. A generated sibling build receipt allows subsequent builds to update the same output. These build checks do not constitute a GA or device-performance gate.

An alternate empty output directory can be supplied with:

```sh
python tools/stage_full_map_release.py --output build/review-site
```

`npm test` runs the nine current focused Node suites (177 checks at this revision), the downloader's ten offline tests, three shell-generation tests, JavaScript syntax checks, source receipts, and map-inventory consistency checks. `npm run validate` additionally verifies all restored map and historical-asset bytes. Neither command invokes the earlier aggregate-GA registry.

The earlier aggregate gate remains available as `test:historical`. The older six-artifact packaging tools remain available as `build:historical-release` and `validate:historical-release`. They require their corresponding historical evidence and gates. They are not the full-map staging path.

## Deploy the complete website

Use `build/full-site` as the static-asset directory of the existing Cloudflare deployment serving `reborn.tahai.net`. Preserve the existing Worker/domain configuration and upload the full output, including the website homepage, `/play/`, `/full-map/`, `_headers`, `_redirects`, and all restored map files. Do not upload the Git repository root or only the `/play/` subdirectory: both would omit part of the intended website.

The output contains no deployment credentials or account configuration. Use the authenticated Cloudflare account and deployment method already associated with this site. A preview deployment should be inspected before updating the production version.

Verify the published homepage and game, the full-map manifest and file index, a terrain GLB, the shared aerial textures, a heightfield, and the public OSM source-offer ZIP. Missing asset URLs must return 404 instead of the homepage. Start North Berwick and confirm that map diagnostics report ready resources with no missing tile/texture errors. Check a second area after driving or relocating to exercise streaming, then verify that the existing game activities and local saves remain available.

The service worker caches the bounded game shell separately. The approximately 1.10 GB detailed map must not be added to its install-time cache. Uncached map areas need an initial network connection.

The shell generator stamps `sw.js` with the manifest's deterministic generation. An asset change therefore changes the worker script even when the release number remains the same. Unchanged assets produce identical manifest and worker bytes. The worker is excluded from its own inventory, avoiding a hash cycle; `generate_shell_manifest.py --check` validates both the inventory and its worker stamp. Cache revision 1 (`f59fullmap68a`) adds the current runtime to the nine mutable bootstrap JSON request URLs and uses HTTP-cache revalidation. This prevents an uncontrolled page from combining an old cached world or player-flow contract with new JavaScript. Existing query values and fragments are preserved; the service worker still serves its complete activated generation atomically. The world-data loader allows up to 120 seconds for the complete 4.2 MB bootstrap response and 60 seconds for each small town JSON file; body reads remain inside these bounded timeouts and the existing atomic initialization boundary. Retries remain explicit and preserve save data.

The update button sends one explicit activation request after the existing safe-save handshake. Worker idle checks cannot trigger additional activation requests; busy or failed attempts require a fresh click, and an active drive is never automatically reloaded. Installation failures report a bounded error to game clients in the worker's scope. Offline checks wait at most five seconds for worker readiness by default, then show an actionable unavailable state; a later check can succeed after a slow installation finishes. This does not trigger repair, clear caches, or change save data.

## Evidence and limits

The final public preview verified the online native map, keyboard driving, Photo Mode, local save ownership and road-memory persistence. Offline installation failed with the primary browser error `Quota exceeded`. The bounded readiness and installation-error handling returned control and retained existing progress; caches, saves and browser storage configuration were not cleared or changed. Successful offline installation and a live worker upgrade are not claimed from that cloud-browser run. Mocked behavioral tests separately exercise explicit consent, idle gating, readiness deadlines and failure reporting. The current [public verification record](../src/website/full-map/verification.json) records the scope and observed limitations.

The current focused collision suite checks retained road widths and junctions, all 2,748 building footprints, indexed road lookups, an independent polygon oracle, municipal boundary behavior, and the retained landmark/Echo routes. Test reports are regenerated under ignored `evidence/` when the tests run. The downloader tests use local fixtures and mocked responses; they never contact the published site.

The map uses 2022 terrain/lidar-derived geometry, 2025 NAIP imagery, Microsoft building outlines, and OSM layers. Downtown 0.5 m and regional 4 m grid spacing describe output sampling, not positional accuracy. Inferred facades, roof fills, road widths, canopy appearance, and bridge modeling remain labeled in the map credits and per-feature source records. Vehicle presentation follows terrain and road decks while the established horizontal fixed-step simulation is retained.

`GA_STATUS.json`, the historical aggregate-gate registry, archived captures, and earlier build provenance retain their original release scope. Passing the focused full-map checks does not make those earlier results a new full aggregate-gate run. Owner visual acceptance, physical-device performance certification, RC status, and GA status are not claimed by this source branch.
