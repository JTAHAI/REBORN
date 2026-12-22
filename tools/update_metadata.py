from pathlib import Path
import json

root=Path('/mnt/data/reborn_pass39_work/src/website')
version='0.45.0-cadence-controls-p048'
old_version='0.44.0-source-consolidation-p047'
cache='f39cadence48'
standalone='REBORN-PASS-39-CADENCE-CONTROLS-Standalone.zip'
old_standalone='REBORN-PASS-38-SOURCE-CONSOLIDATION-Standalone.zip'

# Global text references that must point at the generated current standalone.
for p in root.rglob('*'):
    if not p.is_file() or p.suffix.lower() not in {'.html','.js','.json','.md','.txt','.xml','.webmanifest',''}:
        continue
    try: s=p.read_text(encoding='utf-8')
    except (UnicodeDecodeError,OSError): continue
    n=s.replace(old_standalone,standalone)
    if n!=s: p.write_text(n,encoding='utf-8')

# JSON manifests that explicitly tracked the Pass 38 current runtime.
for p in root.rglob('*.json'):
    if p.name in {'release.json','release-source.json'}: continue
    try: data=json.loads(p.read_text(encoding='utf-8'))
    except Exception: continue
    changed=False
    if isinstance(data,dict):
        if data.get('version')==old_version:
            data['version']=version; changed=True
        if data.get('build')=='Build 047':
            data['build']='Build 048'; changed=True
        if data.get('pass')==38 and ('manifest' in p.name or p.parent.name in {'memory-governor'}):
            data['pass']=39; changed=True
    if changed:
        p.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

# Release metadata, duplicated at website root and playable root.
release=json.loads((root/'release.json').read_text(encoding='utf-8'))
release.update({
    'game':version,
    'runtime':version,
    'pass':39,
    'build':48,
    'cacheTag':cache,
    'standaloneZip':standalone,
    'previousRelease':old_version,
    'packageSource':'Pass 39 applies the B03 cadence and H01 input-safety corrections to the canonical Pass 38 website/play source tree and rebuilds deterministic website and standalone products locally; no Git commit is claimed for this artifact.',
    'launchCheck':'shiproom-browser-preflight-v4-build048',
    'framePacer':'phase-locked presented-frame scheduler v2',
    'framePacerStatus':'local phase-locked frame admission, true presented-FPS diagnostics and wall-clock-normalized governor timing; synthetic cadence evidence only, not physical-device FPS certification',
    'controlsPolish':'plain gameplay shortcuts, Ctrl+Alt diagnostic chords, analog touch steering and local input reports',
    'gaReadinessStatus':'pre-RC; source consolidation plus corrective work orders B03 and H01 are complete locally. Independent renderer oracle/image comparison and world-state/collision tickets remain open.',
    'cadenceIntegrity':'phase-locked-frame-admission-v1',
    'cadenceClockPolicy':'fixed-step simulation remains independent; rendering uses phase-locked deadlines; visual updates use accepted-frame wall time; governor decay/pressure clocks are normalized to elapsed time',
    'presentedFpsMetric':True,
    'rafFpsMetric':True,
    'inputShortcutPolicy':'plain-gameplay-ctrl-alt-diagnostics-v1',
    'completedWorkOrders':['A01','A02','A03','A04','B03','H01'],
    'nextReadyWorkOrders':['B01','B02','D01','D02','B04','B05','B06'],
})
release['sourceBaseline']={
    'runtime':old_version,
    'fullWebsiteSha256':None,
    'playIndexSha256':None,
    'note':'Pass 39 source was supplied as the Pass 38 full-website package; hashes are filled by the release builder.'
}
for key in ('sourceTreeSha256','sourceProvenance','reproducibleBuildStatus'):
    release.pop(key,None)
(root/'release.json').write_text(json.dumps(release,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
(root/'play/release.json').write_text(json.dumps(release,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

# Web manifest.
manifest=json.loads((root/'play/manifest.webmanifest').read_text(encoding='utf-8'))
manifest['name']='99½ REBORN — Build 048 Cadence & Controls'
manifest['description']='A local-first Buttercup MkIV Jetta tribute driving game with phase-locked rendering, protected gameplay shortcuts and hero-safe WebGL budgeting.'
(root/'play/manifest.webmanifest').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

# Service worker cache identity and complete shell.
sw=root/'play/sw.js'; s=sw.read_text(encoding='utf-8')
s=s.replace("const CACHE=PREFIX+'pass38-source-consolidation-f39cadence48';", "const CACHE=PREFIX+'pass39-cadence-controls-f39cadence48';")
needle='"./release-client.js","./visual-upgrade.js"'
if needle not in s: raise SystemExit('service worker shell anchor missing')
s=s.replace(needle,'"./release-client.js","./runtime-integrity.js","./visual-upgrade.js"',1)
sw.write_text(s,encoding='utf-8')

# Launch check assertions and current copy.
p=root/'launch-check/app.js'; s=p.read_text(encoding='utf-8')
s=s.replace("const EXPECTED_VERSION='0.44.0-source-consolidation-p047';",f"const EXPECTED_VERSION='{version}';")
s=s.replace("const EXPECTED_ZIP='REBORN-PASS-39-CADENCE-CONTROLS-Standalone.zip';",f"const EXPECTED_ZIP='{standalone}';")
s=s.replace('Build 047 cache','Build 048 cache').replace("text.includes('gpu-governor.js')","text.includes('gpu-governor.js')&&text.includes('runtime-integrity.js')")
p.write_text(s,encoding='utf-8')
p=root/'launch-check/index.html'; s=p.read_text(encoding='utf-8').replace('Build 047 launch check','Build 048 launch check').replace('Build 047 retains hero-safe material batching and adds canonical source provenance plus deterministic full-site and standalone packaging.','Build 048 retains hero-safe material batching, fixes high-refresh frame admission, reports true presented FPS, and separates gameplay keys from diagnostic chords.')
p.write_text(s,encoding='utf-8')

# Current package docs.
(root/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 39 / Build 048 static website package

Upload the CONTENTS of this folder to a static host only when explicitly approved. The game remains under /play/ and the standalone ZIP under /downloads/. No backend, Worker, account, payment, telemetry or cloud-save service is required.

This package has not been deployed by this build process and has not been submitted to a storefront.

Current corrective scope: B03 cadence integrity + H01 input shortcut safety
Runtime cache tag: {cache}
''',encoding='utf-8')

notes=f'''99½ REBORN — Pass 39 / Build 048
Runtime: {version}

CADENCE & CONTROL INTEGRITY
- Replaces timestamp-reset frame capping with a phase-locked admission gate that preserves target cadence on 90/120/144/165/240 Hz displays.
- Separates requestAnimationFrame callback rate from actual presented FPS; auto quality and reports now use presented frames.
- Advances camera, renderer and weather effects by accepted-frame wall time instead of the final high-refresh callback slice.
- Normalizes thermal, memory, battery-idle and GPU governor clocks to elapsed time so behavior does not depend on monitor refresh rate.
- Keeps plain M and P exclusively assigned to map and pause. Diagnostic overlays now use Ctrl+Alt chords or the TUNING dock.
- Adds a shared runtime-integrity module and deterministic cadence/shortcut tests.

PRESERVED PRODUCT CONTRACT
Buttercup, North Berwick free drive/passengers/Echo Roads, Blackwater chapters/activities, fixed-step simulation, local saves, offline safeguards, full-width website layout and the static front-end-only architecture are preserved.

LOCAL-FIRST PROMISE
No account. No ads. No microtransactions. No telemetry. No cloud-save dependency.

STATUS
Playable pre-alpha. Synthetic timing and static/runtime tests are included; the current execution environment blocked Chromium navigation by administrator policy, so this pass does not claim fresh browser or physical-device certification.
'''
(root/'release-notes.txt').write_text(notes,encoding='utf-8')
(root/'PASS-39-CADENCE-CONTROLS-README.txt').write_text(notes,encoding='utf-8')
(root/'play/START-HERE.txt').write_text(f'''99½ REBORN — Pass 39 / Build 048
Runtime: {version}

RECOMMENDED LOCAL LAUNCH
Serve this folder over local HTTP, then open the shown address in a modern browser:

  python -m http.server 8000
  http://localhost:8000/

WHAT BUILD 048 CHANGES
- Phase-locked frame admission holds the selected presentation target across common high-refresh displays.
- Presented FPS and requestAnimationFrame callback FPS are reported separately.
- Camera, renderer, weather and adaptive governors use honest elapsed-time semantics.
- Plain gameplay keys remain exclusive; diagnostics use Ctrl+Alt chords or TUNING.

GAMEPLAY / DIAGNOSTIC KEYS
- M = map; P or Esc = pause; C = camera; J = Jetta hub.
- Ctrl+Alt+M = Memory Governor; Ctrl+Alt+P = Performance Lab.
- Other diagnostic chords are listed in TUNING. Photo Mode remains K; GPU remains F8.

LOCAL-FIRST PROMISE
No account. No ads. No microtransactions. No telemetry. No cloud-save dependency.
Reports remain local unless you explicitly copy or download them.

STATUS
Playable pre-alpha. Browser/device qualification remains a separate gate.
''',encoding='utf-8')

# Provenance summary.
(root/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 39 / Build 048 provenance
Runtime: {version}

INPUT BASELINE
- User-supplied REBORN-PASS-38-SOURCE-CONSOLIDATION-FULL-WEBSITE.zip.
- Pass 38 established the canonical website/play payload and deterministic packaging contract.

THIS PASS
- Production changes: play/index.html and play/runtime-integrity.js.
- Diagnostic shortcut consumers updated to the shared Ctrl+Alt policy.
- Metadata, launch checks, service-worker shell and current download references updated for Build 048.
- No external asset, backend, telemetry, account, payment or cloud-save dependency added.

See release-source.json and the test/evidence archive for exact file hashes and executed checks.
''',encoding='utf-8')

# Photo/report stale current-build captions.
p=root/'play/photo-mode.js'; s=p.read_text(encoding='utf-8').replace("version:'0.39.0-thermal-governor-p042'",f"version:'{version}'").replace('Build 042 photo mode','Build 048 photo mode')
p.write_text(s,encoding='utf-8')
p=root/'play/gpu-governor.js'; s=p.read_text(encoding='utf-8').replace("version:'0.44.0-source-consolidation-p047'",f"version:'{version}'")
p.write_text(s,encoding='utf-8')

# Frame report exposes the corrected metrics.
p=root/'play/frame-pacer.js'; s=p.read_text(encoding='utf-8')
s=s.replace("renderer:s.renderer,fps:s.fps,resolutionScale:","renderer:s.renderer,fps:s.fps,rafFps:s.rafFps,resolutionScale:")
s=s.replace("skippedFrames:r.skippedRenderFrames}","skippedFrames:r.skippedRenderFrames,presentedDeltaMs:r.presentedDeltaMs,latenessMs:r.admissionLatenessMs,missedIntervals:r.admissionMissedIntervals}")
p.write_text(s,encoding='utf-8')

# Performance report exposes callback rate separately.
p=root/'play/performance-lab.js'; s=p.read_text(encoding='utf-8').replace("appState:s.appState,fps:s.fps,resolutionScale:","appState:s.appState,fps:s.fps,rafFps:s.rafFps,resolutionScale:")
p.write_text(s,encoding='utf-8')

print('metadata updated')
