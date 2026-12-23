'use strict';
// Setup page for the Windows edition: shows which packs are installed, installs North Berwick
// from the extracted Build 069 folder or from .rebornpack files, and launches the game.
(function () {
  const $ = id => document.getElementById(id);
  const desk = window.rebornDesktop;
  const NAMES = { 'game-core': 'REBORN Game Core', 'nb-base': 'North Berwick Base', 'nb-village-hd': 'North Berwick Village HD', 'nb-survey-updates': 'North Berwick Survey Updates' };
  const mb = n => (n / 1048576).toFixed(n > 1e9 ? 0 : 1) + ' MB';
  let running = false;

  function say(text, bad) { $('message').textContent = text || ''; $('message').className = bad ? 'bad' : ''; }
  function setBusy(on) {
    running = on;
    for (const id of ['import', 'install', 'verify', 'prune']) $(id).disabled = on;
    $('progress').hidden = !on;
    if (!on) { $('bar-fill').style.width = '0'; $('progress-text').textContent = ''; }
  }

  function render(status) {
    const missing = status.missingRequired || [];
    const broken = status.problemCount || 0;
    const ready = !missing.length && !broken;
    $('play').disabled = !ready || running;
    if (ready) {
      $('headline').textContent = 'North Berwick is installed.';
      $('explain').textContent = 'Everything the game needs is on this computer, so REBORN runs without an internet connection.';
    } else if (missing.length) {
      $('headline').textContent = 'North Berwick is not installed yet.';
      $('explain').textContent = 'Missing: ' + missing.map(id => NAMES[id] || id).join(', ') + '. Pick the folder where you extracted both Build 069 ZIP parts, or install .rebornpack files.';
    } else {
      $('headline').textContent = 'Some installed files are missing or changed.';
      $('explain').textContent = broken + ' file(s) failed the launch check, first: ' + (status.problems[0] ? status.problems[0].path : '') + '. Reinstall the pack that holds them.';
    }
    const rows = (status.packs || []).map(p => {
      const tr = document.createElement('tr');
      const cells = [p.title || NAMES[p.id] || p.id, p.version, mb(p.totalBytes), p.active ? 'Active' + (p.bundled ? ' (built in)' : '') : 'Installed'];
      for (const text of cells) { const td = document.createElement('td'); td.textContent = text; tr.appendChild(td); }
      tr.children[3].className = p.active ? 'ok' : 'muted';
      const td = document.createElement('td');
      if (p.active && p.previous) {
        const b = document.createElement('button');
        b.textContent = 'Go back to ' + p.previous;
        b.addEventListener('click', () => run(() => desk.packs.rollback(p.id), 'Switched back.'));
        td.appendChild(b);
      }
      tr.appendChild(td);
      return tr;
    });
    $('packs').replaceChildren(...rows);
    $('packs-dir').textContent = 'Pack folder: ' + (status.packsDir || '');
    document.body.dataset.ready = '1';
  }

  async function refresh() {
    const [status, saves, info] = await Promise.all([desk.packs.status(), desk.saves.info(), desk.app.info()]);
    render(status);
    $('saves').textContent = saves && saves.latestSavedAt
      ? 'Last copied ' + new Date(saves.latestSavedAt).toLocaleString() + '. ' + saves.backups + ' earlier copies kept in ' + saves.dir + '.'
      : 'No save yet. Your progress is copied to ' + (saves ? saves.dir : 'the saves folder') + ' as you play.';
    for (const input of document.querySelectorAll('input[name="graphics"]')) input.checked = input.value === info.graphics;
    $('about').textContent = 'Game runtime ' + (info.runtime || 'not installed') + ' · Electron ' + info.electron + ' · Chromium ' + info.chrome;
  }

  async function run(action, done) {
    if (running) return;
    setBusy(true); say('');
    try {
      const result = await action();
      if (result && result.canceled) say('');
      else if (result && result.problemCount !== undefined) say(result.problemCount ? result.problemCount + ' problem(s) found, first: ' + result.problems[0].path + ' (' + result.problems[0].problem + ').' : 'Every file matches.', !!result.problemCount);
      else say(typeof done === 'function' ? done(result) : done);
    } catch (error) {
      say(String(error && error.message || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true);
    } finally {
      setBusy(false);
      refresh().catch(() => {});
    }
  }

  desk.packs.onProgress(p => {
    if (p.totalBytes) $('bar-fill').style.width = Math.min(100, (100 * p.doneBytes) / p.totalBytes).toFixed(1) + '%';
    const label = { start: 'Starting', copy: 'Copying and checking', install: 'Installing', verify: 'Checking', activate: 'Switching on the new packs' }[p.phase] || p.phase;
    $('progress-text').textContent = label + (p.pack ? ' ' + (NAMES[p.pack] || p.pack) : '') + (p.totalBytes ? ' · ' + mb(p.doneBytes) + ' of ' + mb(p.totalBytes) : '');
  });

  $('play').addEventListener('click', async () => { const r = await desk.app.launchGame(); if (!r.ok) say('Install the missing packs first.', true); });
  $('import').addEventListener('click', () => run(() => desk.packs.importBuildFolder(), r => 'Installed North Berwick ' + r.version + '.'));
  $('install').addEventListener('click', () => run(() => desk.packs.installPackFile(), 'Pack installed and switched on.'));
  $('verify').addEventListener('click', () => run(() => desk.packs.verify()));
  $('prune').addEventListener('click', () => run(() => desk.packs.prune(), r => r.removed.length ? 'Removed ' + r.removed.join(', ') + '.' : 'Nothing to remove.'));
  $('open-saves').addEventListener('click', () => desk.saves.openFolder());
  for (const input of document.querySelectorAll('input[name="graphics"]')) {
    input.addEventListener('change', async () => {
      const r = await desk.settings.setGraphics(input.value);
      $('graphics-note').textContent = r && r.ok ? (r.graphics === 'ultra' ? 'Ultra' : 'High') + ' is set. It applies the next time the game starts.' : 'That setting could not be saved.';
    });
  }
  refresh().catch(error => say(String(error.message || error), true));
})();
