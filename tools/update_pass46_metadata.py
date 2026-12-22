#!/usr/bin/env python3
from __future__ import annotations
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'src/website'
OLD_RUNTIME='0.51.0-acceptance-drive-p054'
RUNTIME='0.52.0-photo-mode-p055'
OLD_CACHE='f45accept54'
CACHE='f46photo55'
OLD_STANDALONE='REBORN-PASS-45-ACCEPTANCE-DRIVE-Standalone.zip'
STANDALONE='REBORN-PASS-46-PHOTO-MODE-Standalone.zip'
PREFIX='REBORN-PASS-46-PHOTO-MODE'
TITLE='Photo Mode Integrity'
BASELINE=json.loads((ROOT/'baseline/pass45-package-manifest.json').read_text(encoding='utf-8'))

def dump(path:Path,value): path.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
def text_replace(path:Path,replacements):
    try:s=path.read_text(encoding='utf-8')
    except UnicodeDecodeError:return
    original=s
    for a,b in replacements:s=s.replace(a,b)
    if s!=original:path.write_text(s,encoding='utf-8')

# Current-facing source and tests move to the exact new runtime. Preserve archived
# pass README files and build-history entries as historical records.
replacements=[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)]
for base in (SITE,ROOT/'tests'):
    for path in base.rglob('*'):
        if not path.is_file() or path.suffix.lower() in {'.png','.webp','.jpg','.jpeg','.ico','.glb','.zip'}:continue
        rel=path.relative_to(SITE).as_posix() if base==SITE else ''
        if base==SITE and (path.name.startswith('PASS-') or rel=='roadmap/build-history.json' or path.name=='release-source.json'):continue
        text_replace(path,replacements)
for path in [ROOT/'package.json',ROOT/'release-config.json',ROOT/'README.md',ROOT/'tools/finalize_source.py',ROOT/'tools/generate_route_goldens.py',ROOT/'tools/generate_visual_goldens.py']:
    text_replace(path,replacements)
# Preserve the authoritative Pass 45 baseline runtime assertion; it is intentionally
# different from the current Pass 46 runtime.
text_replace(ROOT/'tests/source-contract.test.cjs', [("assert.equal(baseline.runtime, '0.52.0-photo-mode-p055');", "assert.equal(baseline.runtime, '0.51.0-acceptance-drive-p054');")])
text_replace(ROOT/'tools/validate_release.py', [("'runtime': '0.52.0-photo-mode-p055',\n    'fullWebsiteSha256'", "'runtime': '0.51.0-acceptance-drive-p054',\n    'fullWebsiteSha256'")])

# Build metadata.
config=json.loads((ROOT/'release-config.json').read_text())
config.update({'project':'99½ REBORN','runtime':RUNTIME,'pass':46,'build':55,'cacheTag':CACHE,'prefix':PREFIX})
dump(ROOT/'release-config.json',config)
package=json.loads((ROOT/'package.json').read_text())
package.update({'name':'reborn-pass-46-photo-mode','version':'0.52.0','description':'99½ REBORN Pass 46 / Build 055 local release workspace'})
package['scripts']['test']='node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && node tests/acceptance-drive.test.cjs && node tests/photo-mode.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/acceptance-drive-browser.py && python tests/photo-mode-browser.py && python tests/graphics-recovery.py'
package['scripts']['test:photo']='node tests/photo-mode.test.cjs && python tests/photo-mode-browser.py'
package['scripts']['build']='python tools/build_release.py --output /mnt/data/REBORN-PASS-46-RELEASE'
package['scripts']['validate']='python tools/validate_release.py --release /mnt/data/REBORN-PASS-46-RELEASE'
dump(ROOT/'package.json',package)
(ROOT/'README.md').write_text(f'''# 99½ REBORN — Pass 46 / Build 055 workspace

Exact editable source and deterministic release workspace for `{RUNTIME}`. This pass closes B07 by replacing the unreliable generic canvas screenshot path with explicit production-renderer readback, a frozen local Photo Mode session, dynamic world/activity metadata, captioned and clean PNG output, and SHA-256-bound JSON reports.

```bash
npm test
python tools/build_release.py --output /mnt/data/REBORN-PASS-46-RELEASE
python tools/validate_release.py --release /mnt/data/REBORN-PASS-46-RELEASE
```

`baseline/pass45-package-manifest.json` pins the exact Pass 45 input package. C06/D04/E03/E04 remain open until real owner and physical-device evidence exists.
''',encoding='utf-8')

# Release JSON.
release_path=SITE/'play/release.json';r=json.loads(release_path.read_text())
r.update({
 'game':RUNTIME,'runtime':RUNTIME,'version':RUNTIME,'pass':46,'build':55,'title':TITLE,'cacheTag':CACHE,'standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,
 'packageSource':'Pass 46 applies a reliable local Photo Mode to the exact Pass 45 / Build 054 package. It freezes simulation while open, forces a fresh production-renderer frame, uses explicit WebGL readPixels or compatibility-canvas readback, composites the weather layer, creates current-world captions and binds JSON evidence to the exact PNG SHA-256. No Git commit is claimed for this artifact.',
 'launchCheck':'shiproom-browser-preflight-v11-build055',
 'photoModeStatus':'local-only production-renderer Photo Mode with fresh WebGL readback, compatibility-canvas fallback, dynamic world/activity/road/weather captions, clean or captioned PNG output and PNG-bound SHA-256 JSON evidence; no upload endpoint or physical-device certification',
 'photoModePolish':'K or PHOTO opens a simulation-frozen capture session; fresh clean/captioned PNG, weather-layer composition, camera cycling, exact current-world caption, preview and verified report',
 'gaReadinessStatus':'pre-RC; B07 Photo Mode is engineering-complete and evidence-bound. C06/D04/E03/E04 remain pending an actual human route session, explicit owner decisions and physical desktop/mobile/controller/touch records. Automated tests do not infer those approvals.',
 'sourceBaseline':{
   'runtime':BASELINE['runtime'],'pass':BASELINE['pass'],'build':BASELINE['build'],'fullWebsiteFilename':BASELINE['inputFilename'],'fullWebsiteSha256':BASELINE['inputSha256'],'standaloneSha256':BASELINE['embeddedStandalone']['sha256'],'evidenceSha256':BASELINE['evidenceSha256'],'verificationSha256':BASELINE['verificationSha256'],'playIndexSha256':BASELINE['playIndexSha256'],'sourceTreeSha256':BASELINE['sourceTreeSha256'],'note':BASELINE['note']
 },
 'photoModeContract':'reborn-photo-mode-contract-v1',
 'photoModeCapture':'reborn-photo-capture-v1',
 'photoModeReport':'reborn-photo-report-v1',
 'photoModeIntegrity':'exact generated PNG bytes are SHA-256 hashed and bound into the exported local report',
 'photoModeReadback':'WebGL gl.readPixels with explicit vertical correction; Canvas compatibility drawImage fallback',
 'completedThisPass':['B07'],
 'advancedWorkOrders':['D04','C06','E03','E04'],
 'nextReadyWorkOrders':['G01','F01','H02','I01'],
})
completed=list(r.get('completedWorkOrders') or [])
if 'B07' not in completed:completed.append('B07')
r['completedWorkOrders']=completed
status=r.get('workOrderStatus') or {}
status.update({
 'B07':'engineering-complete',
 'C03':'engineering-complete',
 'C04':'engineering-complete',
 'C05':'engineering-complete',
 'D04':'acceptance-recorder-ready-owner-human-device-evidence-pending',
 'C06':'acceptance-recorder-ready-owner-hero-approval-pending',
 'E03':'acceptance-recorder-ready-owner-driving-feel-approval-pending',
 'E04':'acceptance-recorder-ready-physical-keyboard-controller-touch-device-evidence-pending',
})
r['workOrderStatus']=status
photo_verification=r.setdefault('verification',{}).setdefault('photoMode',{})
photo_verification.update({'b07EngineeringComplete':True,'localOnly':True,'exactPngSha256Verified':True,'crossWorldActivityLeakRejected':True})
dump(release_path,r);dump(SITE/'release.json',r)

# PWA and service worker.
manifest_path=SITE/'play/manifest.webmanifest';m=json.loads(manifest_path.read_text())
m.update({'name':'99½ REBORN — Build 055 Photo Mode','short_name':'REBORN 055','description':'A local-first Buttercup MkIV tribute game with explicit production-renderer Photo Mode, dynamic current-world captions and SHA-256-bound local capture reports.'})
dump(manifest_path,m)
sw=SITE/'play/sw.js';s=sw.read_text();s=s.replace("const CACHE=PREFIX+'pass45-acceptance-drive-f46photo55';", "const CACHE=PREFIX+'pass46-photo-mode-f46photo55';").replace("const CACHE=PREFIX+'pass45-acceptance-drive-f45accept54';", "const CACHE=PREFIX+'pass46-photo-mode-f46photo55';")
asset="'./contracts/photo-mode-contract.json'"
if asset not in s:s=s.replace("'./contracts/acceptance-drive-contract.json',", "'./contracts/acceptance-drive-contract.json',\n'./contracts/photo-mode-contract.json',")
sw.write_text(s,encoding='utf-8')

# Current README, deployment and provenance.
active=f'''99½ REBORN — Pass 46 / Build 055
Runtime: {RUNTIME}
Release: {TITLE}

B07 is engineering-complete in Pass 46 with a production-renderer Photo Mode that does not depend on preserveDrawingBuffer.

What changed
- Freezes simulation while Photo Mode is open while keeping presentation available for framing.
- Reports appState `photo`, so acceptance evidence excludes the frozen interval from active driving performance.
- Forces a fresh renderer frame and reads WebGL pixels explicitly with vertical correction.
- Uses the live compatibility canvas when WebGL is unavailable.
- Composites the current weather canvas without an external DOM-rasterization library.
- Produces clean and captioned PNGs with current world, activity, road, weather, speed, camera and build metadata.
- Correctly identifies North Berwick or Blackwater instead of hard-coding Free Drive.
- Computes SHA-256 over the exact generated PNG bytes and binds that hash into the exported local JSON report.
- Dispatches the route Photo Mode interaction only after a non-empty PNG blob succeeds.
- Keeps all capture, preview, caption and evidence handling local to the browser.

Open acceptance boundary
- C06, D04, E03 and E04 remain pending owner and physical-device records.
- Automated browser evidence is functional engineering proof, not owner approval or physical-device certification.
- No RC, GA, deployment or storefront approval is claimed.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
'''
for target in (SITE/'PASS-46-PHOTO-MODE-README.txt',SITE/'release-notes.txt',SITE/'play/START-HERE.txt'):target.write_text(active,encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 46 / Build 055 static website package

Deploy this ZIP as static files with paths and MIME types intact. No server code or cloud service is required.

Current standalone download: downloads/{STANDALONE}
Runtime: {RUNTIME}

Photo Mode is local-only. Preserve the photo-mode contract, scripts and same-origin game assets. Do not add an upload endpoint or describe software-browser checks as owner or physical-device certification.
''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 46 / Build 055 provenance
Runtime: {RUNTIME}
Release date: 2026-10-15

AUTHORITATIVE INPUT BASELINE
- Exact Pass 45 / Build 054 full website, standalone and evidence artifacts.
- Full website SHA-256: {BASELINE['inputSha256']}
- Standalone SHA-256: {BASELINE['embeddedStandalone']['sha256']}
- Evidence SHA-256: {BASELINE['evidenceSha256']}
- Verification SHA-256: {BASELINE['verificationSha256']}
- Play index SHA-256: {BASELINE['playIndexSha256']}
- Canonical source tree SHA-256 reported by Pass 45: {BASELINE['sourceTreeSha256']}

THIS PASS
- Adds reborn-photo-mode-contract-v1 and closes B07 engineering acceptance.
- Replaces unreliable preserveDrawingBuffer-dependent screenshots with explicit WebGL readPixels or compatibility-canvas readback.
- Freezes the simulation during framing and separates that interval from active-drive evidence.
- Adds current-world metadata, clean/captioned PNG output and PNG-bound SHA-256 JSON evidence.

No external runtime library, service, backend, account, telemetry, advertising, payment, microtransaction or mandatory cloud-save dependency was added.
''',encoding='utf-8')

# Photo Mode public page and machine-readable docs.
photo_manifest={
 'schema':'reborn-photo-mode-public-manifest-v2','version':RUNTIME,'pass':46,'build':55,'route':'/photo-mode/','contract':'/play/contracts/photo-mode-contract.json','hotkey':'K',
 'features':['simulation-frozen framing session','fresh production-renderer capture','WebGL readPixels with vertical correction','Canvas compatibility readback','optional weather-canvas composition','clean and captioned PNG output','dynamic North Berwick or Blackwater caption','exact PNG SHA-256 bound to local JSON report','no telemetry or upload endpoint'],
 'privacy':{'localOnly':True,'networkUpload':False,'telemetry':False,'externalRuntimeLibrary':False},
 'claims':{'physicalDeviceCertification':False,'ownerApproval':False,'storefrontCertification':False}
}
dump(SITE/'photo-mode/photo-mode-manifest.json',photo_manifest)
(SITE/'photo-mode/photo-checklist.md').write_text(f'''# 99½ REBORN — Photo Mode checklist

Runtime: `{RUNTIME}` · Pass 46 / Build 055

1. Enter Free Drive, a Blackwater activity, a memory replay or Buttercup inspection.
2. Press `K` or select **PHOTO**. Confirm the car stops advancing and the current preview remains live.
3. Capture a clean PNG and verify it opens, is non-empty and matches the current camera.
4. Capture a captioned PNG. Confirm world, activity, road, weather, speed, camera and Build 055 are correct.
5. In Blackwater, confirm neither the caption nor report claims North Berwick.
6. Export JSON and verify it contains the same PNG filename, byte count and SHA-256 shown by Photo Mode.
7. Close Photo Mode and confirm driving/replay resumes from the exact state.
8. Confirm no request uploads the image or report.

This checklist is not owner approval or physical-device certification.
''',encoding='utf-8')
photo_html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>99½ REBORN — Photo Mode Integrity</title><meta name="description" content="Local production-renderer Photo Mode for 99½ REBORN Build 055."><meta name="theme-color" content="#0c1114"><link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/styles.css?v={CACHE}"><style>.photo-hero{{padding:clamp(2.4rem,7vw,6rem) 0 2rem}}.photo-hero h1{{font-size:clamp(2.5rem,8vw,6.5rem);line-height:.9;margin:.25rem 0}}.photo-hero h1 em{{font-style:normal;color:#f0c36a}}.photo-grid{{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(280px,.95fr);gap:clamp(1rem,4vw,2.2rem);align-items:start}}.photo-card{{border:1px solid rgba(255,255,255,.14);background:linear-gradient(160deg,rgba(255,255,255,.08),rgba(255,255,255,.025));border-radius:1.25rem;padding:clamp(1rem,3vw,1.4rem);box-shadow:0 1.5rem 4rem rgba(0,0,0,.28);margin-bottom:1rem}}.photo-list{{display:grid;gap:.7rem;margin:1rem 0 0;padding:0;list-style:none}}.photo-list li{{padding:.78rem .9rem;border-radius:.85rem;border:1px solid rgba(255,255,255,.11);background:rgba(0,0,0,.16)}}kbd{{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);border-radius:.35rem;padding:.08rem .32rem}}@media(max-width:760px){{.photo-grid{{grid-template-columns:1fr}}}}</style></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>PHOTO MODE</small></span></a><nav aria-label="Primary"><a href="/play/?build={CACHE}">Play</a><a href="/performance-lab/">Performance</a><a href="/input-lab/">Input</a><a href="/audio-lab/">Audio</a><a href="/launch-check/">Launch Check</a></nav></header><main class="page-width" id="main"><section class="photo-hero"><div class="photo-grid"><div><p class="eyebrow">PASS 46 · BUILD 055 · B07 COMPLETE</p><h1>Frame the road.<br><em>Capture the truth.</em></h1><p class="lead">Press <kbd>K</kbd> while driving, replaying a memory or inspecting Buttercup. The simulation freezes, the renderer produces a fresh frame, and Photo Mode creates a clean or captioned local PNG. Captions identify the actual world and activity—North Berwick or Blackwater—and the JSON report binds the exact PNG bytes with SHA-256.</p><div class="hero-actions"><a class="button" href="/play/?build={CACHE}">Open the game ↗</a><a class="secondary-button" href="/play/contracts/photo-mode-contract.json">Capture contract ↗</a><a class="secondary-button" href="/photo-mode/photo-mode-manifest.json">Manifest JSON ↗</a><a class="secondary-button" href="/photo-mode/photo-checklist.md">Checklist ↗</a></div></div><aside class="photo-card"><h2>What is now reliable</h2><ul class="photo-list"><li>Explicit WebGL pixel readback instead of hoping a discarded drawing buffer remains readable.</li><li>Fresh compatibility-canvas capture when WebGL is unavailable.</li><li>Optional rain, snow and atmospheric overlay composition.</li><li>Current world, activity, road, weather, speed, camera and build metadata.</li><li>Exact PNG SHA-256 stored in a local JSON report.</li><li>No upload endpoint, analytics SDK, account or external screenshot library.</li></ul></aside></div></section><section class="photo-card"><h2>Acceptance boundary</h2><p>This closes the engineering work for B07. It does not claim that a physical phone, GPU or browser profile has been certified, and it does not infer Justin's visual approval. Those records remain separate.</p></section><section class="photo-card"><h2>Downloads</h2><div class="hero-actions"><a class="secondary-button" href="/photo-mode/photo-mode-manifest.json">Photo manifest JSON</a><a class="secondary-button" href="/photo-mode/photo-checklist.md">Photo checklist</a><a class="secondary-button" download href="/downloads/{STANDALONE}">Download standalone ZIP ↓</a></div></section></main><footer class="site-footer"><div class="footer-bottom"><div><p>In loving memory — Buttercup, Justin Tahai's 99.5 mkIV</p><small>Pass 46 · Build 055 · Photo Mode Integrity</small></div><nav aria-label="Footer"><a href="/graphics-polish/">Graphics polish</a><a href="/performance-lab/">Performance</a><a href="/feedback/">Feedback</a></nav></div></footer><script src="/site.js?v={CACHE}"></script></body></html>'''
(SITE/'photo-mode/index.html').write_text(photo_html,encoding='utf-8')

# Homepage current build card.
home=SITE/'index.html';s=home.read_text()
s=s.replace('<span>BUILD 054</span><b>ACCEPTANCE DRIVE</b>','<span>BUILD 055</span><b>PHOTO MODE INTEGRITY</b>')
s=s.replace('<strong>BUILD 054 · ACCEPTANCE DRIVE &amp; DEVICE EVIDENCE</strong><span>Run the real Buttercup route, review the exact hero views, record actual keyboard/controller/touch evidence and export an exact-runtime acceptance record. Human and device gates remain open until you approve them.</span>','<strong>BUILD 055 · PHOTO MODE INTEGRITY</strong><span>Freeze the drive, capture a fresh renderer frame, use truthful North Berwick or Blackwater captions, and export a SHA-256-bound local report. Nothing uploads.</span>')
s=s.replace('Pass 45 · Build 054 · Acceptance Drive &amp; Device Evidence','Pass 46 · Build 055 · Photo Mode Integrity')
s=s.replace('Exact 30-component MkIV shell · local-only Acceptance Drive recorder · raw presented-frame evidence · explicit hero/route/driving decisions · active keyboard/controller/touch proof · exact-runtime evidence exchange · retained route captures, local resume, recovery and memorial framing. D04/C06/E03/E04 remain pending real owner and device records.','Fresh production-renderer readback · simulation-frozen framing · clean and captioned PNG output · exact current-world metadata · optional weather composition · PNG SHA-256-bound local report · retained 30-component MkIV shell, acceptance recorder, route captures, local resume and graphics recovery. Owner and physical-device gates remain open.')
s=s.replace('<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P45 / B054</b><small>STATIC · FRONTEND ONLY</small></div>','<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P46 / B055</b><small>STATIC · FRONTEND ONLY</small></div>')
s=s.replace('CURRENT · BUILD 054 · ACCEPTANCE DRIVE & DEVICE EVIDENCE','CURRENT · BUILD 055 · PHOTO MODE INTEGRITY')
home.write_text(s,encoding='utf-8')

# Roadmap current pointer and history.
history_path=SITE/'roadmap/build-history.json';history=json.loads(history_path.read_text())
entry={'build':'055','pass':46,'version':RUNTIME,'name':TITLE,'status':'local verified package','summary':'Reliable production-renderer Photo Mode with simulation freeze, explicit WebGL/Canvas readback, current-world captions and SHA-256-bound local PNG reports.','claims':['B07 engineering complete','no upload endpoint or telemetry','no owner or physical-device certification claimed']}
items=history.get('history') or []
items=[x for x in items if not (str(x.get('build')) in {'055','55'} or x.get('version')==RUNTIME)]
history.update({'version':RUNTIME,'build':'055'})
history['history']=[{'build':'055','pass':46,'name':TITLE,'notes':'Reliable production-renderer Photo Mode with simulation freeze, explicit WebGL/Canvas readback, current-world captions and PNG-bound SHA-256 local reports. B07 engineering complete; owner/device gates remain open.'}]+items
dump(history_path,history)
roadmap_manifest=SITE/'roadmap/roadmap-manifest.json';rm=json.loads(roadmap_manifest.read_text());rm.update({'version':RUNTIME,'build':'055','pass':46,'currentBuild':{'build':55,'pass':46,'label':'Build 055 — Photo Mode Integrity'},'currentRelease':{'label':'Build 055 — Photo Mode Integrity','summary':'Reliable local Photo Mode now freezes simulation, captures a fresh production-renderer frame, uses current-world captions and binds the exact PNG to a SHA-256 report. Owner and physical-device approvals remain open.'},'nextCandidates':['G01 — inventory real entry points and state transitions','F01 — audio asset/provenance inventory','H02 — ordinary menu and first-run completion','I01 — save/restore lifecycle hardening']})
rm.setdefault('completed',[]);item='Reliable production-renderer Photo Mode with current-world captions and PNG-bound SHA-256 reports'
if item not in rm['completed']:rm['completed'].insert(0,item)
dump(roadmap_manifest,rm)

# Accessibility and privacy notes.
keyboard=SITE/'accessibility/keyboard-map.json';k=json.loads(keyboard.read_text());k['version']=RUNTIME;k['notes']='Build 055 tester reference. K opens a simulation-frozen local Photo Mode while driving, replaying a memory or inspecting Buttercup. M/P remain gameplay controls; diagnostics require Ctrl+Alt chords.';dump(keyboard,k)
privacy=SITE/'privacy/data-inventory.json';pd=json.loads(privacy.read_text());pd['version']=RUNTIME;notes=pd.setdefault('testerNotes',[]);note='Photo Mode holds the latest preview and report only in page memory, then downloads files solely at the player’s command. No image or report upload endpoint exists.';
if note not in notes:notes.append(note)
dump(privacy,pd)

print('updated Pass 46 metadata')
