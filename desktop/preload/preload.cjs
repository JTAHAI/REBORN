'use strict';
// Runs in each REBORN page before the game's own scripts.
//
// 1. Restores save keys from the desktop vault, but only keys localStorage does not have.
// 2. Mirrors every "995.reborn." key to the vault every few seconds and when the page hides.
// 3. Exposes a small window.rebornDesktop API used by the setup page (and readable by the game).
//
// It never edits, renames or deletes a save key, so the game's own save safety rules
// (single writer, never overwriting corrupt data, resume checkpoints) stay exactly as written.
const { contextBridge, ipcRenderer } = require('electron');

const config = ipcRenderer.sendSync('desktop:config') || {};
const prefix = config.prefix || '995.reborn.';
const exclude = new Set(config.exclude || []);
const trusted = (() => { try { return location.origin === config.origin; } catch { return false; } })();

function snapshot() {
  const keys = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix) && !exclude.has(key)) keys[key] = localStorage.getItem(key);
    }
  } catch { /* storage unavailable */ }
  return keys;
}

function stable(keys) { return JSON.stringify(Object.keys(keys).sort().map(k => [k, keys[k]])); }

let restored = [];
let lastSent = '';
if (trusted) {
  try {
    const loaded = ipcRenderer.sendSync('saves:load');
    if (loaded && loaded.keys) {
      for (const [key, value] of Object.entries(loaded.keys)) {
        if (key.startsWith(prefix) && !exclude.has(key) && typeof value === 'string' && localStorage.getItem(key) === null) {
          localStorage.setItem(key, value);
          restored.push(key);
        }
      }
    }
  } catch { /* a missing or unreadable vault never blocks the game */ }
  lastSent = stable(snapshot());
}

async function flush(reason) {
  if (!trusted) return { written: false };
  const keys = snapshot();
  const text = stable(keys);
  if (text === lastSent && reason !== 'manual') return { written: false };
  const result = await ipcRenderer.invoke('saves:write', { keys, reason });
  if (result && !result.error) lastSent = text;
  return result;
}

function flushSync(reason) {
  if (!trusted) return;
  const keys = snapshot();
  const text = stable(keys);
  if (text === lastSent) return;
  const result = ipcRenderer.sendSync('saves:write-sync', { keys, reason });
  if (result && !result.error) lastSent = text;
}

if (trusted) {
  setInterval(() => { flush('interval').catch(() => {}); }, Math.max(1000, config.intervalMs || 5000));
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSync('hidden'); });
  addEventListener('pagehide', () => flushSync('pagehide'));
  addEventListener('beforeunload', () => flushSync('unload'));
}

const api = {
  edition: 'windows',
  graphics: config.graphics === 'ultra' ? 'ultra' : 'high',
  restoredKeys: () => restored.slice(),
  saves: {
    flushNow: () => flush('manual'),
    info: () => ipcRenderer.invoke('saves:info'),
    openFolder: () => ipcRenderer.invoke('saves:open-folder'),
  },
  packs: {
    status: () => ipcRenderer.invoke('packs:status'),
    importBuildFolder: () => ipcRenderer.invoke('packs:import-folder'),
    installPackFile: () => ipcRenderer.invoke('packs:install-file'),
    verify: () => ipcRenderer.invoke('packs:verify'),
    rollback: id => ipcRenderer.invoke('packs:rollback', String(id)),
    prune: () => ipcRenderer.invoke('packs:prune'),
    onProgress: callback => {
      const handler = (_event, payload) => { try { callback(payload); } catch { /* ignore */ } };
      ipcRenderer.on('packs:progress', handler);
      return () => ipcRenderer.removeListener('packs:progress', handler);
    },
  },
  settings: {
    setGraphics: value => ipcRenderer.invoke('settings:set-graphics', String(value)),
  },
  app: {
    launchGame: () => ipcRenderer.invoke('app:launch-game'),
    info: () => ipcRenderer.invoke('app:info'),
  },
};

if (trusted) contextBridge.exposeInMainWorld('rebornDesktop', api);
