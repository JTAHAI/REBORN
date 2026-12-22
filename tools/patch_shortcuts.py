from pathlib import Path

root=Path('/mnt/data/reborn_pass39_work/src/website')

def sub(path, old, new, expected=1):
    p=root/path
    s=p.read_text(encoding='utf-8')
    c=s.count(old)
    if c!=expected:
        raise SystemExit(f'{path}: expected {expected} of {old[:80]!r}, got {c}')
    p.write_text(s.replace(old,new,expected),encoding='utf-8')

sub(Path('play/input-lab.js'), "open.title='Open Input Lab (I)'", "open.title='Open Input Lab (Ctrl+Alt+I)'")
sub(Path('play/input-lab.js'), 'Press <b>I</b> to toggle.', 'Press <b>Ctrl+Alt+I</b> to toggle.')
sub(Path('play/input-lab.js'), "window.addEventListener('keydown',e=>{if(e.code==='KeyI'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();toggle();}});",
    "window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyI')){e.preventDefault();e.stopImmediatePropagation();toggle();}});")

sub(Path('play/audio-lab.js'), "btn.title='Open Audio Lab (O)'", "btn.title='Open Audio Lab (Ctrl+Alt+O)'")
sub(Path('play/audio-lab.js'), "window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='o'&&!e.ctrlKey&&!e.metaKey&&!/input|textarea|select/i.test(d.activeElement?.tagName||'')){e.preventDefault();toggle();}});",
    "window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyO')){e.preventDefault();e.stopImmediatePropagation();toggle();}});")

sub(Path('play/performance-lab.js'), 'Press P to show or hide.', 'Press Ctrl+Alt+P to show or hide.')
sub(Path('play/performance-lab.js'), "document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='p'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!/input|textarea|select/i.test(document.activeElement?.tagName||'')){setOpen(panel.hidden);}});",
    "document.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyP')){e.preventDefault();e.stopImmediatePropagation();setOpen(panel.hidden);}});")

sub(Path('play/visual-upgrade.js'), "d.addEventListener('keydown',e=>{if(e.code==='KeyU'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey){if(/INPUT|TEXTAREA|SELECT/.test(d.activeElement?.tagName||''))return;e.preventDefault();panel.hidden?open():close();}});",
    "d.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyU')){e.preventDefault();e.stopImmediatePropagation();panel.hidden?open():close();}});")

sub(Path('play/render-optimizer.js'), "window.addEventListener('keydown',e=>{if(e.target?.matches?.('input,textarea,select,[contenteditable=true],dialog *'))return;if(e.code==='KeyY'){e.preventDefault();open();}});",
    "window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyY')){e.preventDefault();e.stopImmediatePropagation();open();}});")

sub(Path('play/frame-pacer.js'), "window.addEventListener('keydown',e=>{if(e.target?.matches?.('input,textarea,select,[contenteditable=true],dialog *'))return;if(e.code==='KeyL'){e.preventDefault();open();}});",
    "window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyL')){e.preventDefault();e.stopImmediatePropagation();open();}});")

sub(Path('play/thermal-governor.js'), "addEventListener('keydown',e=>{if(e.key.toLowerCase()==='h'&&!e.altKey&&!e.metaKey&&!e.ctrlKey){const tag=(e.target&&e.target.tagName)||'';if(!/input|textarea|select/i.test(tag)){e.preventDefault();open();}}});",
    "addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyH')){e.preventDefault();e.stopImmediatePropagation();open();}});")

sub(Path('play/battery-governor.js'), "window.addEventListener('keydown',e=>{if(e.key&&e.key.toLowerCase()==='b'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();panel.hidden?open():close();}});",
    "window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyB')){e.preventDefault();e.stopImmediatePropagation();panel.hidden?open():close();}});")

sub(Path('play/memory-governor.js'), "window.addEventListener('keydown',e=>{if(e.key&&e.key.toLowerCase()==='m'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();panel.hidden?open():close();}});",
    "window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyM')){e.preventDefault();e.stopImmediatePropagation();panel.hidden?open():close();}});")

# Tuning-dock labels.
p=root/'play/gpu-governor.js'; s=p.read_text(encoding='utf-8')
repls={
"'input-lab-open':'Input Lab · I'":"'input-lab-open':'Input Lab · Ctrl+Alt+I'",
"'visual-upgrade-open':'Visual report · U'":"'visual-upgrade-open':'Visual report · Ctrl+Alt+U'",
"'audio-lab-button':'Audio Lab · O'":"'audio-lab-button':'Audio Lab · Ctrl+Alt+O'",
"'perf-lab-pill':'Performance Lab · P'":"'perf-lab-pill':'Performance Lab · Ctrl+Alt+P'",
"'thermal-governor-button':'Thermal Governor · H'":"'thermal-governor-button':'Thermal Governor · Ctrl+Alt+H'",
"'frame-pacer-button':'Frame Pacer · L'":"'frame-pacer-button':'Frame Pacer · Ctrl+Alt+L'",
"'render-opt-button':'Render Optimizer · Y'":"'render-opt-button':'Render Optimizer · Ctrl+Alt+Y'",
"'battery-governor-open':'Battery Governor · B'":"'battery-governor-open':'Battery Governor · Ctrl+Alt+B'",
"'memory-governor-open':'Memory Governor · button'":"'memory-governor-open':'Memory Governor · Ctrl+Alt+M'",
}
for old,new in repls.items():
    if s.count(old)!=1: raise SystemExit(f'gpu-governor missing {old}')
    s=s.replace(old,new,1)
p.write_text(s,encoding='utf-8')

# Public-facing tool pages and cache tags.
page_repls={
    Path('performance-lab/index.html'):[('Press <strong>P</strong> while the game is running','Press <strong>Ctrl+Alt+P</strong> while the game is running')],
    Path('audio-lab/index.html'):[('Press <strong>O</strong> while driving.','Press <strong>Ctrl+Alt+O</strong> while driving.')],
    Path('input-lab/index.html'):[('Press <strong>I</strong> while driving','Press <strong>Ctrl+Alt+I</strong> while driving')],
    Path('render-optimizer/index.html'):[('Press <strong>Y</strong> or tap <strong>RENDER</strong>','Press <strong>Ctrl+Alt+Y</strong> or tap <strong>RENDER</strong>')],
    Path('memory-governor/index.html'):[('with <strong>M</strong> or the MEMORY button','with <strong>Ctrl+Alt+M</strong> or the MEMORY button')],
}
for path,replacements in page_repls.items():
    p=root/path; s=p.read_text(encoding='utf-8')
    for old,new in replacements:
        if old not in s: raise SystemExit(f'{path}: missing {old}')
        s=s.replace(old,new,1)
    p.write_text(s,encoding='utf-8')

# Cache-bust every site reference inherited from Pass 38.
for p in root.rglob('*'):
    if not p.is_file() or p.suffix.lower() not in {'.html','.js','.json','.md','.txt','.xml','.webmanifest'}: continue
    try: s=p.read_text(encoding='utf-8')
    except UnicodeDecodeError: continue
    n=s.replace('f38source47','f39cadence48').replace('p38-source47','p39-cadence48')
    if n!=s: p.write_text(n,encoding='utf-8')

print('shortcut policy patched')
