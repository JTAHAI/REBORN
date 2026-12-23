# REBORN — Windows edition

The Windows edition is the flagship, local-first release of 99½ REBORN. It runs **the same game code as the browser edition** (`src/website`), unchanged, inside a desktop shell. North Berwick is installed on the player's computer as data packs, so driving never waits on a download and the game runs with no internet connection.

What to run on a Windows machine is in [LOCAL-FINISH.md](LOCAL-FINISH.md).

## Why Electron

The shell is Electron 45.8.2, which bundles Chromium 156. It was chosen over Tauri/WebView2 for this first build because:

- Electron ships its own Chromium, so WebGL2 behaves exactly as it does in Chrome for the browser edition, on every Windows machine, whatever WebView2 version is installed.
- It can be built and smoke-tested from Linux. A Tauri Windows build needs the Rust MSVC toolchain, which cannot be set up here without accepting Microsoft's SDK licence.
- The desktop-specific parts (pack format, save vault, setup page) are plain files and JSON. A later move to Tauri/WebView2 would reuse them and keep the game code untouched.

The cost is install size: the shell adds about 150 MB (zipped) on top of the map.

## Ultra graphics (default)

The Windows edition starts on **Ultra**, a profile the browser never turns on. It lives in the shared game code (`renderer-runtime.js`, `full-map-runtime.js`) behind one flag that only the desktop shell sets, so the browser keeps its existing numbers exactly. With the GPU governor in its top mode, Ultra changes:

| Setting | Browser (High) | Windows Ultra |
|---|---|---|
| North Berwick streaming radius | 1,250 m | 2,600 m |
| Finest LOD reach (0.5 m village terrain, near building/landmark variants) | as authored | about 2.2x farther |
| Village 0.5 m / 2 m terrain | 130 m / 550 m | 380 m / 1,100 m |
| Regional 4 m terrain | 1,400 m | 3,200 m |
| Sun shadows | 1024 map over 80 m | 4096 map over 240 m, from 3x more casters |
| Anti-aliasing | 4x MSAA | 8x MSAA (where the GPU supports it) plus 1.5x supersampling |
| Texture size limit | 2,048 (renderer), 4,096 (map) | 8,192 |
| Texture filtering | map only | 16x anisotropic on all mipmapped textures |
| View distance | 1,800 m far plane | 4,200 m far plane; clear-weather haze pushed out up to 2.6x (fog, rain and snow keep their own visibility) |
| Wet-road reflections | within 260 m | within 520 m |
| Memory budgets | 224 MB map GPU, 240 MB map CPU | 1.5 GB map GPU, 2 GB map CPU, 3 GB total GPU estimate |
| Parallel map loads | 6 (network) | 12 (local disk) |

The game's own governors still step quality down if frames drop or GPU memory runs short, and the player's in-game Low setting still wins. **High** in the setup page switches back to the browser numbers. Ultra is meant for a strong gaming GPU; it has not been measured on real hardware yet.

## How it works

```
reborn://app/                      fixed private origin, so localStorage saves persist
  ├─ Game Core pack                src/website, shipped inside the app (priority 0)
  ├─ North Berwick Base            full-map files except village HD (priority 100)
  ├─ North Berwick Village HD      0.5 m and 2 m village terrain, street detail (priority 200)
  └─ North Berwick Survey Updates  replacement files from newer LiDAR (priority 300)
```

- **Packs overlay by priority.** A request for `play/assets/worlds/north-berwick/full-map/terrain/...` is answered by the highest-priority active pack that has the file. A survey update can replace single tiles without reinstalling the town.
- **Game Core never carries the map.** The stage script leaves the full-map folder out (except credits and licences), so the map always comes from installed packs.
- **Safe updates.** A new pack version is extracted to a staging folder, every file's size and SHA-256 is checked, the folder is renamed into place, and the combined map is checked so that every file named in `manifest.json` and `file-index.json` exists in some active pack. Only then does `active.json` switch, atomically. If any step fails, the old packs stay active. The previous version is kept for one-click rollback.
- **Launch check.** Every launch confirms each active file exists at its recorded size; a full re-hash is one button on the setup page.
- **Saves.** The game still saves to localStorage exactly as in the browser. The shell copies every `995.reborn.*` key (except the per-session save-owner lease) to `%APPDATA%\REBORN\saves\current.json` every 5 seconds and when the window hides or closes, with the last 20 distinct copies in `history\`. Writes are atomic and checksummed. On launch, a key is restored from the vault only if localStorage does not have it, so the vault never overwrites what the game holds.
- **Offline and private.** All `http`, `https` and `ws` requests from the game are blocked, and Chromium's background updates and pings are switched off. Links to the web open in the player's own browser.
- **One copy at a time.** A second launch focuses the running window, which keeps the game's single-writer save rule.

## Files

| Path | Purpose |
|---|---|
| `main/main.cjs` | Electron entry: protocol, guards, window, menu, IPC, `--install-map`, `--smoke-test` |
| `main/packs.cjs` | Pack store, activation, rollback, pruning, launch and coherence checks |
| `main/pack-builder.cjs` | Splits a full-map folder into Base and Village HD; builds Game Core |
| `main/pack-archive.cjs` | `.rebornpack` writer and verifying installer (uncompressed ustar) |
| `main/protocol.cjs` | `reborn://app/` request handler: MIME types, ranges, plain 404s |
| `main/saves.cjs` | Save vault |
| `preload/preload.cjs` | Save restore and mirror; `window.rebornDesktop` |
| `ui/setup.*` | First-run and Packs and Saves page |
| `config/edition.json` | Required packs, save prefix, start page |
| `config/pack-layout.json` | Which full-map paths go in which pack |
| `scripts/stage-game-core.cjs` | Stages Game Core (and optionally bundled map packs) for running and packaging |
| `scripts/build-packs.cjs` | Builds pack folders and `.rebornpack` files from a full-map folder |
| `scripts/verify-pack.cjs` | Verifies a pack folder or `.rebornpack` |
| `electron-builder.yml` | Windows installer (NSIS), portable zip, and Store (appx) settings |

## Command line

```
REBORN.exe --install-map "D:\REBORN_BUILD069"     install North Berwick from an extracted build, then exit
REBORN.exe --install-pack update.rebornpack        install and switch on one pack, then exit
REBORN.exe --packs-dir <dir> --saves-dir <dir>     use other folders (testing)
REBORN.exe --software-gl                           force software WebGL (machines without a working GPU driver)
REBORN.exe --smoke-test [--smoke-report f.json]    automated launch check, then exit 0 or 1
```

## Tests

`npm test` runs 26 unit tests: path safety, layout coverage of the real 1,181-file R1 index, Game Core contents, import from a Build 069-shaped folder, damaged-extraction refusal, launch-check detection, survey override and rollback, refusal of an update that leaves holes in the map, tampered-archive rejection, pruning, request handling, and the save vault.

`npm run smoke` launches the real app and checks: setup page, game boot from `reborn://app`, desktop bridge, save mirroring, network blocking and plain-text 404s. Add `--expect-restore` with a fresh `--profile-dir` to check that saves come back into an empty profile, and `--expect-ultra` to check that the Ultra profile reached the renderer. `--graphics high|ultra` overrides the saved choice for one launch.
