# Finishing the Windows edition on your PC

Everything below runs in **PowerShell** on your Windows machine. Steps 1–4 get the game running from source with North Berwick installed; steps 5–6 build the installer. Each step says what you should see.

## What was built and checked before this reached you

Built and tested on Linux (no Windows, no GPU):

- The desktop shell, pack system, save vault, setup page and Windows packaging config in `desktop/`.
- 26 unit tests pass (`npm test`).
- The real Electron app launches under a virtual display with software WebGL2, boots the game to its opening screen from `reborn://app/`, mirrors a save to the vault and restores it into a fresh profile, blocks a web request, and returns a plain-text 404 for a missing tile. The same check passed on the packaged app layout.
- Installing a North Berwick folder through the real app (`--install-map`) works, using a small stand-in map with the same folder structure.
- A Windows x64 portable zip was cross-built (`REBORN-0.66.0-win-x64.zip`).

Not done here, so these are yours to run:

| Not tested | Why | Where you test it |
|---|---|---|
| Running on Windows at all | No Windows machine here | Step 3 |
| The real North Berwick map in the desktop app | The map binaries are only in your two Build 069 ZIP parts, and the public map host can't be reached from here | Step 4 |
| Driving, frame rate, memory on a real GPU, and how Ultra looks and performs | Software WebGL only, no map | Step 4 |
| The NSIS installer (`.exe`) | Building it on Linux needs Wine | Step 5 |
| Icon and version info stamped into `REBORN.exe` | Same reason | Step 5 |
| Code signing, Microsoft Store package | Needs your certificate and Partner Center account | Step 6 |

## 0. Once: tools

You need Node.js 22 LTS and Git. Check with:

```powershell
node -v    # v22.x
git --version
```

## 1. Get the branch

```powershell
cd C:\path\to\reborn          # your clone of JTAHAI/reborn
git fetch origin
git checkout claude/reborn-windows-edition-20261223
cd desktop
npm ci
```

`npm ci` downloads Electron (about 110 MB) into `desktop\node_modules`. Nothing outside the repository folder is changed.

## 2. Run the tests

```powershell
npm test
```

Expect `# pass 26` and `# fail 0`.

## 3. Launch check (no map yet)

```powershell
npm run smoke
```

Expect `REBORN smoke test PASSED`. It writes `smoke-report.json`; its `webgl` line names your graphics card. If it names SwiftShader instead, your GPU driver is not being used: update the driver, then run again.

## 4. Install North Berwick and drive

1. Extract **both** Build 069 ZIP parts into the same folder, for example `D:\REBORN_BUILD069` (the parts merge into one `REBORN_BUILD069` folder).
2. Make sure you have about 2 GB free on drive C: (the map is copied into `%LOCALAPPDATA%\REBORN\packs`).
3. To run the exact Build 069 website from your ZIP instead of this branch's copy, set this first (optional; the branch already has the Build 069 runtime code):

   ```powershell
   $env:REBORN_WEBSITE = "D:\REBORN_BUILD069\src\website"
   ```

4. Start the game:

   ```powershell
   npm start
   ```

5. The **Packs and Saves** page opens and says North Berwick is not installed. Click **Install North Berwick from Build 069 folder…** and pick `D:\REBORN_BUILD069`. Every file is checked against `file-index.json` as it is copied; files the index doesn't list (the Build 069 street detail) are packed with fresh hashes. When it finishes, **Play REBORN** lights up.

   The same thing from the command line: `npx electron . --install-map "D:\REBORN_BUILD069"`

6. The game starts on **Ultra** graphics (set on the Packs and Saves page). Press F11 for full screen.
7. Drive the acceptance loop: Cumberland Farms → Town Hall → fire station → Mill Field gazebo → Kennebunk Savings → Hurd Mill.
8. Save, quit (close the window), launch again with `npm start`, and confirm progress is there.
9. Turn Wi-Fi off and launch again. It should start and drive exactly the same.
10. Look in `%APPDATA%\REBORN\saves`: `current.json` should have today's time, and `history\` should hold earlier copies.

11. Ultra has never run on a real GPU. If frames drop badly or the screen goes black and recovers, note your graphics card and how smooth it felt, then compare with **High** on the Packs and Saves page. Those numbers tell us how far Ultra can safely go.

If the install refuses with "missing from the folder", one ZIP part wasn't extracted into the same folder. If it says a file "does not match file-index.json", that file is damaged: extract again.

## 5. Build the installer

```powershell
npm run dist:win
```

Output in `desktop\dist\`:

- `REBORN-0.66.0-win-x64.exe` — the installer (asks where to install, adds Start menu and desktop shortcuts).
- `REBORN-0.66.0-win-x64.zip` — the portable version.

Install it, then start REBORN from the Start menu. Because the app isn't code-signed yet, Windows SmartScreen will warn the first time: **More info → Run anyway**. Your installed packs and saves from step 4 are reused, because they live in your user folders, not in the install folder. Uninstalling keeps them.

To ship an installer with North Berwick already inside (about 1.2 GB), set this before building:

```powershell
$env:REBORN_BUNDLE_MAP = "D:\REBORN_BUILD069"
npm run dist:win
```

To make the map packs into files you can hand out separately (for players who already have the game, or as an update):

```powershell
npm run pack:build -- --source "D:\REBORN_BUILD069" --out "D:\reborn-packs" --archive
npm run pack:verify -- "D:\reborn-packs\nb-base-<version>.rebornpack"
```

Players install a `.rebornpack` from **Packs and Saves → Install .rebornpack file…**.

## 6. Later: survey updates, signing and the Store

- **Survey Updates pack.** Put only the replacement files (plus a complete `manifest.json` if the tile list changes) in a folder that mirrors the full-map layout, then:
  `npm run pack:build -- --source D:\survey-2027 --out D:\reborn-packs --pack nb-survey-updates --loose --version S2027-01 --archive`
  The game refuses to switch it on if the new manifest names a file no installed pack has, and **Go back to …** on the Packs page rolls it back.
- **Code signing.** With a certificate installed, electron-builder signs during `npm run dist:win` (set `CSC_LINK`/`CSC_KEY_PASSWORD`, or use your signing service). That removes the SmartScreen warning.
- **Microsoft Store.** After you reserve the name in Partner Center, copy the identity name and publisher ID into the `appx:` section of `electron-builder.yml`, then run `npm run dist:win:store` on Windows. The Store size limit and your submission are yours to handle; nothing was registered or submitted.

There is also a manual GitHub Actions workflow, **Windows desktop build**, that runs the tests, smoke test and installer build on a Windows runner and keeps the results as downloads. It only runs when you start it from the Actions tab.

## Where things live

| What | Where |
|---|---|
| Installed map packs | `%LOCALAPPDATA%\REBORN\packs` (`active.json` records which versions are on) |
| Save copies | `%APPDATA%\REBORN\saves` |
| Browser profile (the game's own localStorage) | `%APPDATA%\REBORN` |
| Game Core | inside the install folder, `resources\game-core-packs` |

The **Game** menu (press Alt) has **Packs and Saves…**, **Open Saves Folder** and **Open Packs Folder**. F11 toggles full screen. Ctrl+Shift+I opens developer tools.
