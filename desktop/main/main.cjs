'use strict';
// REBORN Windows edition: Electron main process.
//
// What this file does, and nothing more:
//  * serves the unchanged browser game from installed packs at reborn://app/
//  * blocks all network traffic, so the game runs offline and sends nothing anywhere
//  * mirrors the game's localStorage saves to %APPDATA%\REBORN\saves
//  * shows a setup page when North Berwick is not installed yet, and installs packs
//
// Gameplay, rendering and save formats all stay in src/website, shared with the browser edition.
const { app, BrowserWindow, protocol, session, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const edition = require('../config/edition.json');
const layout = require('../config/pack-layout.json');
const { PackStore, activate, rollback, prune } = require('./packs.cjs');
const { installPackArchive, readArchiveManifest } = require('./pack-archive.cjs');
const { buildMapPacks, locateFullMap } = require('./pack-builder.cjs');
const { createHandler } = require('./protocol.cjs');
const { SaveVault } = require('./saves.cjs');

const SCHEME = edition.scheme;
const HOST = edition.host;
const ORIGIN = SCHEME + '://' + HOST;
const argv = process.argv.slice(1);
const argValue = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : (argv.find(a => a.startsWith(name + '=')) || '').split('=').slice(1).join('=') || null; };
const SMOKE = argv.includes('--smoke-test');

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

// Laptops with two GPUs: ask Windows for the discrete one.
app.commandLine.appendSwitch('force_high_performance_gpu');
// Offline and private: no Chromium component downloads or background pings.
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('no-pings');
app.commandLine.appendSwitch('disable-background-networking');
if (argv.includes('--software-gl')) {
  app.commandLine.appendSwitch('use-angle', 'swiftshader');
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
}

// ---- Locations -------------------------------------------------------------------------------
function resourcesRoot() {
  return app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'build', 'resources');
}
function packsDir() {
  const override = argValue('--packs-dir') || process.env.REBORN_PACKS_DIR;
  if (override) return path.resolve(override);
  // Map packs are large, so they go in Local AppData, not the roaming profile.
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) return path.join(process.env.LOCALAPPDATA, 'REBORN', 'packs');
  return path.join(app.getPath('userData'), 'packs');
}
function savesDir() {
  const override = argValue('--saves-dir') || process.env.REBORN_SAVES_DIR;
  return override ? path.resolve(override) : path.join(app.getPath('userData'), 'saves');
}

if (argValue('--profile-dir')) app.setPath('userData', path.resolve(argValue('--profile-dir')));
if (SMOKE && !argValue('--packs-dir')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reborn-smoke-'));
  process.env.REBORN_PACKS_DIR = path.join(tmp, 'packs');
  process.env.REBORN_SAVES_DIR = path.join(tmp, 'saves');
  app.setPath('userData', path.join(tmp, 'profile'));
}

let store;
let vault;

// Desktop-only settings (graphics profile). Kept beside the saves, not in the game's save keys.
function settingsFile() { return path.join(app.getPath('userData'), 'desktop-settings.json'); }
function readSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    return { graphics: edition.graphicsOptions.includes(raw.graphics) ? raw.graphics : edition.graphicsDefault };
  } catch { return { graphics: argValue('--graphics') && edition.graphicsOptions.includes(argValue('--graphics')) ? argValue('--graphics') : edition.graphicsDefault }; }
}
function writeSettings(next) {
  const { writeFileAtomicSync } = require('./fsutil.cjs');
  writeFileAtomicSync(settingsFile(), JSON.stringify({ ...readSettings(), ...next }, null, 2) + '\n');
}
let mainWindow = null;
const networkLog = { blocked: 0, urls: [] };
const serveLog = { served: 0, missing: [] };

function makeStore() {
  return new PackStore({
    roots: [
      { dir: path.join(resourcesRoot(), 'game-core-packs'), writable: false },
      { dir: path.join(resourcesRoot(), 'packs'), writable: false },
      { dir: packsDir(), writable: true },
    ],
    requiredPacks: edition.requiredPacks,
    mapMount: edition.mapMount,
  });
}

function coreRuntime() {
  const core = store && store.active.find(p => p.manifest.id === 'game-core');
  return core ? core.manifest.runtime : null;
}

// ---- Single instance: the game's save code expects one writer --------------------------------
if (!SMOKE && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
  });
}

// ---- Network and permission guards -----------------------------------------------------------
function installGuards(ses) {
  // Chromium fetches spell-check dictionaries from Google in the browser process, which the
  // request filter below cannot see. The game has no text editing that needs it.
  ses.setSpellCheckerEnabled(false);
  ses.setSpellCheckerLanguages([]);
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] }, (details, callback) => {
    networkLog.blocked++;
    if (networkLog.urls.length < 50) networkLog.urls.push(details.url.slice(0, 200));
    callback({ cancel: true });
  });
  const allowed = new Set(['fullscreen', 'pointerLock', 'keyboardLock']);
  ses.setPermissionRequestHandler((wc, permission, callback) => callback(allowed.has(permission)));
  ses.setPermissionCheckHandler((wc, permission) => allowed.has(permission));
}

function guardContents(contents) {
  contents.setWindowOpenHandler(({ url }) => {
    // Links to the web (credits, source) open in the player's own browser, never inside the game.
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith(ORIGIN + '/')) {
      event.preventDefault();
      if (/^https:\/\//i.test(url)) shell.openExternal(url);
    }
  });
  contents.on('will-attach-webview', event => event.preventDefault());
}

// ---- Window ----------------------------------------------------------------------------------
function gameUrl() { return ORIGIN + '/' + edition.startPath; }
function setupUrl() { return ORIGIN + '/__desktop/setup.html'; }

function createWindow(startUrl) {
  mainWindow = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540, show: false, backgroundColor: '#000000',
    title: edition.productName, autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false,
      backgroundThrottling: false, spellcheck: false,
    },
  });
  guardContents(mainWindow.webContents);
  mainWindow.once('ready-to-show', () => { if (!SMOKE) { mainWindow.maximize(); mainWindow.show(); } });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadURL(startUrl);
  return mainWindow;
}

function buildMenu() {
  const template = [
    { label: 'Game', submenu: [
      { label: 'Play REBORN', click: () => mainWindow && mainWindow.loadURL(gameUrl()) },
      { label: 'Packs and Saves…', click: () => mainWindow && mainWindow.loadURL(setupUrl()) },
      { type: 'separator' },
      { label: 'Open Saves Folder', click: () => shell.openPath(savesDir()) },
      { label: 'Open Packs Folder', click: () => { fs.mkdirSync(packsDir(), { recursive: true }); shell.openPath(packsDir()); } },
      { type: 'separator' },
      { role: 'quit' },
    ] },
    { label: 'View', submenu: [
      { label: 'Toggle Full Screen', accelerator: 'F11', click: () => mainWindow && mainWindow.setFullScreen(!mainWindow.isFullScreen()) },
      { role: 'reload' },
      { role: 'toggleDevTools', accelerator: 'Ctrl+Shift+I' },
      { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
    ] },
    { label: 'Help', submenu: [
      { label: 'About REBORN', click: () => dialog.showMessageBox(mainWindow, { type: 'info', title: 'About REBORN', message: 'REBORN — Windows edition', detail: aboutText() }) },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function aboutText() {
  const s = store ? store.status() : { packs: [] };
  return [
    'Game runtime: ' + (coreRuntime() || 'not installed'),
    ...s.packs.filter(p => p.active).map(p => p.title + ': ' + p.version),
    '',
    'Electron ' + process.versions.electron + ', Chromium ' + process.versions.chrome,
    'Saves: ' + savesDir(),
    'Packs: ' + packsDir(),
  ].join('\n');
}

// ---- IPC -------------------------------------------------------------------------------------
let progressSink = null;
function sendProgress(payload) {
  if (progressSink) progressSink(payload);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('packs:progress', payload);
}

// Only our own pages may use the desktop bridge. (WHATWG URL reports origin "null" for custom
// schemes, so compare scheme and host directly.)
function fromTrustedPage(event) {
  try { const u = new URL(event.senderFrame.url); return u.protocol === SCHEME + ':' && u.host === HOST; } catch { return false; }
}

let busy = false;
async function exclusive(fn) {
  if (busy) throw new Error('Another pack operation is still running.');
  busy = true;
  try { return await fn(); } finally { busy = false; }
}

function registerIpc() {
  ipcMain.on('desktop:config', event => {
    const graphics = argValue('--graphics') && edition.graphicsOptions.includes(argValue('--graphics')) ? argValue('--graphics') : readSettings().graphics;
    event.returnValue = { prefix: edition.savePrefix, exclude: edition.saveExcludeKeys, intervalMs: edition.saveMirrorIntervalMs, origin: ORIGIN, edition: edition.edition, graphics };
  });

  ipcMain.on('saves:load', event => {
    try { event.returnValue = fromTrustedPage(event) ? vault.loadSync() : null; } catch { event.returnValue = null; }
  });
  ipcMain.on('saves:write-sync', (event, payload) => {
    try { event.returnValue = fromTrustedPage(event) ? vault.writeSync(payload && payload.keys, payload && payload.reason) : { written: false }; } catch (e) { event.returnValue = { written: false, error: String(e.message || e) }; }
  });
  ipcMain.handle('saves:write', (event, payload) => {
    if (!fromTrustedPage(event)) return { written: false };
    return vault.writeSync(payload && payload.keys, payload && payload.reason);
  });
  ipcMain.handle('saves:info', event => {
    if (!fromTrustedPage(event)) return null;
    const latest = vault.loadSync();
    return { dir: savesDir(), backups: vault.listSync().length, latestSavedAt: latest ? latest.savedAt : null, keys: latest ? Object.keys(latest.keys) : [] };
  });
  ipcMain.handle('saves:open-folder', event => { if (fromTrustedPage(event)) { fs.mkdirSync(savesDir(), { recursive: true }); shell.openPath(savesDir()); } });

  ipcMain.handle('packs:status', async event => {
    if (!fromTrustedPage(event)) return null;
    const status = store.status();
    const problems = await store.quickCheck();
    return { ...status, problems: problems.slice(0, 50), problemCount: problems.length, packsDir: packsDir(), runtime: coreRuntime() };
  });

  ipcMain.handle('packs:import-folder', async event => {
    if (!fromTrustedPage(event)) return null;
    const pick = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose your extracted REBORN_BUILD069 folder', properties: ['openDirectory'],
      message: 'Pick the folder where you extracted both Build 069 ZIP parts.',
    });
    if (pick.canceled || !pick.filePaths[0]) return { canceled: true };
    return exclusive(() => importFullMapFolder(pick.filePaths[0]));
  });

  ipcMain.handle('packs:install-file', async event => {
    if (!fromTrustedPage(event)) return null;
    const pick = await dialog.showOpenDialog(mainWindow, {
      title: 'Install a REBORN pack', properties: ['openFile', 'multiSelections'], filters: [{ name: 'REBORN pack', extensions: ['rebornpack'] }],
    });
    if (pick.canceled || !pick.filePaths.length) return { canceled: true };
    return exclusive(() => installArchives(pick.filePaths));
  });

  ipcMain.handle('packs:verify', async event => {
    if (!fromTrustedPage(event)) return null;
    return exclusive(async () => {
      const problems = await store.fullVerify({ onProgress: p => sendProgress({ phase: 'verify', ...p }) });
      const coherence = await store.checkMapCoherence();
      return { problems: [...problems, ...coherence].slice(0, 100), problemCount: problems.length + coherence.length };
    });
  });

  ipcMain.handle('packs:rollback', async (event, id) => {
    if (!fromTrustedPage(event)) return null;
    return exclusive(async () => { await rollback(store, String(id)); return store.status(); });
  });

  ipcMain.handle('packs:prune', async event => {
    if (!fromTrustedPage(event)) return null;
    return exclusive(async () => ({ removed: await prune(store) }));
  });

  ipcMain.handle('app:launch-game', event => {
    if (!fromTrustedPage(event)) return { ok: false };
    if (store.missingRequired().length) return { ok: false, missing: store.missingRequired() };
    mainWindow.loadURL(gameUrl());
    return { ok: true };
  });

  ipcMain.handle('settings:set-graphics', (event, value) => {
    if (!fromTrustedPage(event) || !edition.graphicsOptions.includes(value)) return { ok: false };
    writeSettings({ graphics: value });
    return { ok: true, graphics: value };
  });

  ipcMain.handle('app:info', event => (fromTrustedPage(event) ? {
    graphics: readSettings().graphics,
    electron: process.versions.electron, chrome: process.versions.chrome, platform: process.platform,
    packsDir: packsDir(), savesDir: savesDir(), runtime: coreRuntime(), packaged: app.isPackaged,
  } : null));
}

async function importFullMapFolder(selected) {
  const sourceDir = await locateFullMap(selected, edition.mapMount);
  if (!sourceDir) throw new Error('No North Berwick map was found in that folder. Pick the REBORN_BUILD069 folder that holds both extracted ZIP parts.');
  const root = packsDir();
  fs.mkdirSync(root, { recursive: true });
  sendProgress({ phase: 'start', source: sourceDir });
  const staging = path.join(root, '.staging', 'import-' + Date.now());
  const result = await buildMapPacks({
    sourceDir, outRoot: staging, layout, runtime: coreRuntime(), strict: true,
    onProgress: p => sendProgress(p),
  });
  // Move each verified pack into place, then switch them on together.
  const { finalizeStaged } = require('./packs.cjs');
  const changes = {};
  for (const { manifest, dir } of result.manifests) {
    await finalizeStaged(root, dir, manifest);
    changes[manifest.id] = manifest.version;
  }
  fs.rmSync(staging, { recursive: true, force: true });
  await store.load();
  sendProgress({ phase: 'activate' });
  await activate(store, changes);
  return { ok: true, version: result.version, packs: Object.keys(changes), unindexed: result.unindexed.length, status: store.status() };
}

async function installArchives(files) {
  const root = packsDir();
  fs.mkdirSync(root, { recursive: true });
  const changes = {};
  for (const file of files) {
    const manifest = await readArchiveManifest(file);
    sendProgress({ phase: 'start', pack: manifest.id, source: path.basename(file) });
    await installPackArchive(file, root, { onProgress: p => sendProgress({ phase: 'install', ...p }) });
    changes[manifest.id] = manifest.version;
  }
  await store.load();
  sendProgress({ phase: 'activate' });
  await activate(store, changes);
  return { ok: true, packs: changes, status: store.status() };
}

// ---- Smoke test (used in CI and by LOCAL-FINISH step 3) ---------------------------------------
async function shot(win, name) {
  const dir = argValue('--smoke-shots');
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name + '.png'), (await win.webContents.capturePage()).toPNG());
}
async function runSmoke() {
  const report = { ok: false, steps: [], network: networkLog, served: serveLog, errors: [] };
  const step = (name, ok, detail) => { report.steps.push({ name, ok, detail }); };
  const out = argValue('--smoke-report') || path.join(process.cwd(), 'smoke-report.json');
  const win = createWindow(store.missingRequired().length ? setupUrl() : gameUrl());
  win.setSize(1280, 800);
  win.webContents.on('console-message', (...args) => {
    const e = args[0] && typeof args[0] === 'object' && 'message' in args[0] ? args[0] : { level: args[1], message: args[2] };
    if (e.level === 'error' || e.level === 3) report.errors.push(String(e.message).slice(0, 300));
  });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const loaded = () => new Promise(resolve => { if (!win.webContents.isLoading()) resolve(); else win.webContents.once('did-finish-load', resolve); });
  try {
    await loaded();
    step('first page loaded', true, win.webContents.getURL());
    if (store.missingRequired().length) {
      const setupOk = await win.webContents.executeJavaScript('document.body && document.body.dataset.ready === "1"').catch(() => false);
      await wait(1500);
      const ready = setupOk || await win.webContents.executeJavaScript('document.body && document.body.dataset.ready === "1"').catch(() => false);
      step('setup page shows missing packs', !!ready, store.missingRequired());
      await shot(win, 'setup');
      // Load the game page anyway to prove Game Core boots from reborn://app with no network.
      await win.loadURL(gameUrl());
    }
    let booted = false;
    for (let i = 0; i < 60 && !booted; i++) {
      booted = await win.webContents.executeJavaScript('typeof window.REBORN === "object" && !!window.REBORN.version').catch(() => false);
      if (!booted) await wait(500);
    }
    const version = booted ? await win.webContents.executeJavaScript('String(window.REBORN.version)') : null;
    step('game runtime booted from reborn://app', booted, version);
    if (booted) { await wait(2500); await shot(win, 'game'); }
    const desktop = await win.webContents.executeJavaScript('typeof window.rebornDesktop === "object" ? window.rebornDesktop.edition : null');
    step('desktop bridge present', desktop === 'windows', desktop);
    const restored = await win.webContents.executeJavaScript('window.rebornDesktop.restoredKeys()');
    if (argv.includes('--expect-restore')) step('saves restored from vault into a fresh profile', restored.includes('995.reborn.desktop-smoke.v1'), restored);
    else report.restoredKeys = restored;
    await win.webContents.executeJavaScript('localStorage.setItem("995.reborn.desktop-smoke.v1", JSON.stringify({at: Date.now()})); window.rebornDesktop.saves.flushNow()');
    await wait(300);
    const latest = vault.loadSync();
    step('save mirrored to vault', !!(latest && latest.keys['995.reborn.desktop-smoke.v1']), latest ? latest.from : null);
    const fetchBlocked = await win.webContents.executeJavaScript('fetch("https://example.com/").then(() => false, () => true)');
    step('network blocked', fetchBlocked && networkLog.blocked > 0, networkLog.blocked);
    const notHtml404 = await win.webContents.executeJavaScript('fetch("/play/assets/worlds/north-berwick/full-map/no-such-tile.glb").then(async r => r.status === 404 && !(await r.text()).includes("<html"))');
    step('missing asset returns plain 404', notHtml404, null);
    report.webgl = await win.webContents.executeJavaScript('(() => { try { const c = document.createElement("canvas"); const g = c.getContext("webgl2"); if (!g) return null; const d = g.getExtension("WEBGL_debug_renderer_info"); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : "webgl2"; } catch (e) { return null; } })()');
    report.graphics = await win.webContents.executeJavaScript('({ requested: window.rebornDesktop.graphics, renderer: window.RebornRenderer && window.RebornRenderer.ultraProfile ? Object.assign({}, window.RebornRenderer.ultraProfile) : null })');
    if (argv.includes('--expect-ultra')) step('ultra profile active in the renderer', !!(report.graphics.renderer && report.graphics.renderer.active), report.graphics);
    report.snapshot = booted ? await win.webContents.executeJavaScript('(() => { try { const s = window.REBORN.snapshot(); return { appState: s.appState, renderer: s.renderer }; } catch (e) { return String(e); } })()') : null;
    report.ok = report.steps.every(s => s.ok);
  } catch (error) {
    report.errors.push('smoke: ' + String(error && error.stack || error));
  }
  report.packs = store.status();
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log('REBORN smoke test ' + (report.ok ? 'PASSED' : 'FAILED') + ' -> ' + out);
  app.exit(report.ok ? 0 : 1);
}

// ---- Start -----------------------------------------------------------------------------------
app.whenReady().then(async () => {
  store = makeStore();
  await store.load();
  vault = new SaveVault({ dir: savesDir(), prefix: edition.savePrefix, exclude: edition.saveExcludeKeys, historyLimit: edition.saveHistoryLimit, runtime: coreRuntime() });
  installGuards(session.defaultSession);
  protocol.handle(SCHEME, createHandler({
    resolve: rel => store.resolve(rel),
    desktopUiDir: path.join(__dirname, '..', 'ui'),
    scheme: SCHEME, host: HOST,
    onServe: ({ rel, status }) => { serveLog.served++; if (status === 404 && serveLog.missing.length < 100) serveLog.missing.push(rel); },
  }));
  registerIpc();
  // Command-line installs, for scripting and for LOCAL-FINISH.md:
  //   REBORN.exe --install-map "D:\REBORN_BUILD069"      REBORN.exe --install-pack update.rebornpack
  const installMap = argValue('--install-map'), installPack = argValue('--install-pack');
  if (installMap || installPack) {
    let last = -1;
    const onProgress = p => { if (!p.totalBytes) return; const pct = Math.floor((100 * p.doneBytes) / p.totalBytes); if (pct !== last) { last = pct; process.stdout.write('  ' + pct + '%\r'); } };
    progressSink = onProgress;
    try {
      const result = installMap ? await importFullMapFolder(path.resolve(installMap)) : await installArchives([path.resolve(installPack)]);
      console.log('\nInstalled: ' + JSON.stringify(installMap ? { version: result.version, packs: result.packs } : result.packs));
      console.log('Packs folder: ' + packsDir());
      if (!SMOKE) { app.exit(0); return; }
    } catch (error) {
      console.error('\nInstall failed: ' + (error.message || error));
      app.exit(1);
      return;
    }
  }
  if (SMOKE) { await runSmoke(); return; }
  buildMenu();
  const problems = store.missingRequired().length ? [] : await store.quickCheck();
  createWindow(store.missingRequired().length || problems.length ? setupUrl() : gameUrl());
});

app.on('window-all-closed', () => app.quit());
app.on('web-contents-created', (event, contents) => guardContents(contents));
