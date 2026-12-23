# REBORN — Windows edition

The Windows edition is the flagship, local-first release of 99½ REBORN. It runs **the same game code as the browser edition** (`src/website`), unchanged, inside a desktop shell. North Berwick is installed on the player's computer as data packs, so driving never waits on a download and the game runs with no internet connection.

What to run on a Windows machine is in [LOCAL-FINISH.md](LOCAL-FINISH.md).

## Why Electron

The shell is Electron 45.8.2, which bundles Chromium 156. It was chosen over Tauri/WebView2 for this first build because:

- Electron ships its own Chromium, so WebGL2 behaves exactly as it does in Chrome for the browser edition, on every Windows machine, whatever WebView2 version is installed.
- It can be built and smoke-tested from Linux. A Tauri Windows build needs the Rust MSVC toolchain, which cannot be set up here without accepting Microsoft's SDK licence.
- The desktop-specific parts (pack format, save vault, setup page) are plain files and JSON. A later move to Tauri/WebView2 would reuse them and keep the game code untouched.

The cost is install size: the shell adds about 150 MB (zipped) on top of the map.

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

`npm run smoke` launches the real app and checks: setup page, game boot from `reborn://app`, desktop bridge, save mirroring, network blocking and plain-text 404s. Add `--expect-restore` with a fresh `--profile-dir` to check that saves come back into an empty profile.
