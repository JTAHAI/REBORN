#!/usr/bin/env python3
from __future__ import annotations
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'src/website'
OLD_RUNTIME='0.53.0-player-flow-p056'
RUNTIME='0.54.0-content-controls-p057'
OLD_CACHE='f47flow56'
CACHE='f48content57'
OLD_STANDALONE='REBORN-PASS-47-PLAYER-FLOW-Standalone.zip'
STANDALONE='REBORN-PASS-48-CONTENT-CONTROLS-Standalone.zip'
PREFIX='REBORN-PASS-48-CONTENT-CONTROLS'
TITLE='Content, Controls & Save Ownership'
BASELINE=json.loads((ROOT/'baseline/pass47-package-manifest.json').read_text(encoding='utf-8'))
BINARY={'.png','.webp','.jpg','.jpeg','.ico','.glb','.zip','.woff','.woff2'}

def dump(path:Path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def text_replace(path:Path,replacements):
    try:s=path.read_text(encoding='utf-8')
    except (UnicodeDecodeError,FileNotFoundError):return
    original=s
    for a,b in replacements:s=s.replace(a,b)
    if s!=original:path.write_text(s,encoding='utf-8')

def transform_json(value):
    if isinstance(value,str):
        return value.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE).replace('Build 056','Build 057').replace('Pass 47','Pass 48')
    if isinstance(value,list):return [transform_json(v) for v in value]
    if isinstance(value,dict):
        out={k:transform_json(v) for k,v in value.items()}
        if out.get('runtime')==RUNTIME or out.get('version')==RUNTIME or out.get('game')==RUNTIME:
            if out.get('pass')==47:out['pass']=48
            if out.get('build')==56:out['build']=57
        return out
    return value

# Current-facing package source. Historical PASS notes and generated provenance are retained.
for path in SITE.rglob('*'):
    if not path.is_file() or path.suffix.lower() in BINARY:continue
    rel=path.relative_to(SITE).as_posix()
    if path.name.startswith('PASS-') or rel in {'roadmap/build-history.json','release-source.json','play/release-source.json'}:continue
    if path.suffix.lower()=='.json':
        try:value=json.loads(path.read_text(encoding='utf-8'))
        except Exception:text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])
        else:dump(path,transform_json(value))
    else:
        text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])

# Strict current-runtime source constants.
current_source=[SITE/'play/index.html',SITE/'play/player-flow.js',SITE/'play/save-lifecycle.js',SITE/'play/photo-mode.js']
for path in current_source:
    text_replace(path,[
        ('PASS=47','PASS=48'),('BUILD=56','BUILD=57'),
        ('pass:47','pass:48'),('build:56','build:57'),
        ('pass!==47','pass!==48'),('build!==56','build!==57'),
        ('pass !== 47','pass !== 48'),('build !== 56','build !== 57'),
        ('Build 056','Build 057'),('Pass 47','Pass 48'),
    ])

# Test/current tooling version references. Old expected counts are updated later by test scripts.
for base in (ROOT/'tests',):
    for path in base.rglob('*'):
        if path.is_file() and path.suffix.lower() not in BINARY:
            text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE),('pass:47','pass:48'),('build:56','build:57'),('Build 056','Build 057'),('Pass 47','Pass 48')])
for path in [ROOT/'package.json',ROOT/'release-config.json',ROOT/'README.md',ROOT/'tools/finalize_source.py',ROOT/'tools/generate_route_goldens.py',ROOT/'tools/generate_visual_goldens.py']:
    text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])

config=json.loads((ROOT/'release-config.json').read_text())
config.update({'project':'99½ REBORN','runtime':RUNTIME,'pass':48,'build':57,'cacheTag':CACHE,'prefix':PREFIX})
dump(ROOT/'release-config.json',config)
package=json.loads((ROOT/'package.json').read_text())
package.update({'name':'reborn-pass-48-content-controls','version':'0.54.0','description':'99½ REBORN Pass 48 / Build 057 local release workspace'})
package['scripts']['test']='node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && node tests/acceptance-drive.test.cjs && node tests/photo-mode.test.cjs && node tests/player-flow.test.cjs && node tests/save-lifecycle.test.cjs && node tests/content-controls.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/acceptance-drive-browser.py && python tests/photo-mode-browser.py && python tests/player-flow-browser.py && python tests/content-controls-browser.py && python tests/graphics-recovery.py'
package['scripts']['test:content-controls']='node tests/content-controls.test.cjs && python tests/content-controls-browser.py'
package['scripts']['build']='python tools/build_release.py --output /mnt/data/REBORN-PASS-48-RELEASE'
package['scripts']['validate']='python tools/validate_release.py --release /mnt/data/REBORN-PASS-48-RELEASE'
dump(ROOT/'package.json',package)
(ROOT/'README.md').write_text(f'''# 99½ REBORN — Pass 48 / Build 057 workspace

Exact editable source and deterministic release workspace for `{RUNTIME}`. This pass completes F01, G02, H03 and I02: deterministic local audio provenance/inventory, persistent completion proof for the four chapters and retained activities, controller/touch customization, and a visible one-writer cross-tab save lease layered over the existing raw-pair guard.

```bash
npm test
python tools/build_release.py --output /mnt/data/REBORN-PASS-48-RELEASE
python tools/validate_release.py --release /mnt/data/REBORN-PASS-48-RELEASE
```

`baseline/pass47-package-manifest.json` pins the exact Pass 47 input package. F02/G03/H04/I03 are the next dependency-ready engineering work; C06/D04/E03/E04 remain owner/device gates.
''',encoding='utf-8')

release_path=SITE/'play/release.json';r=json.loads(release_path.read_text())
r.update({
 'game':RUNTIME,'runtime':RUNTIME,'version':RUNTIME,'pass':48,'build':57,'title':TITLE,'cacheTag':CACHE,'standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,
 'packageSource':'Pass 48 applies four bounded production layers to the exact Pass 47 / Build 056 source: a deterministic local Web Audio inventory/provenance contract, a retained-content completion ledger bound to live story/activity results, saved controller/touch customization, and a visible one-writer save lease layered over the existing raw-pair/Web Locks guard. No Git commit is claimed for this local artifact.',
 'launchCheck':'shiproom-browser-preflight-v13-build057',
 'audioProvenanceContract':'reborn-audio-provenance-contract-v1',
 'retainedContentContract':'reborn-retained-content-contract-v1',
 'inputCustomizationContract':'reborn-input-customization-contract-v1',
 'saveOwnershipContract':'reborn-save-ownership-contract-v1',
 'audioPolicy':'Original local procedural Web Audio only; zero third-party audio files and no claim of an exact Buttercup engine recording.',
 'saveOwnershipPolicy':'One writer per origin. Web Locks remain preferred; a bounded local lease and BroadcastChannel coordination are additional gates. Unknown raw save bytes are never silently overwritten.',
 'primarySaveKeys':['995.reborn.save.v1','995.reborn.story.v1'],
 'gaReadinessStatus':'pre-RC; F01, G02, H03 and I02 are engineering-complete. F02/G03/H04/I03 remain next engineering work. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence; automated tests do not infer those approvals.',
 'sourceBaseline':{
   'runtime':BASELINE['runtime'],'pass':BASELINE['pass'],'build':BASELINE['build'],'fullWebsiteFilename':BASELINE['inputFilename'],'fullWebsiteSha256':BASELINE['inputSha256'],'standaloneSha256':BASELINE['embeddedStandalone']['sha256'],'evidenceSha256':BASELINE['evidenceSha256'],'verificationSha256':BASELINE['verificationSha256'],'playIndexSha256':BASELINE['playIndexSha256'],'sourceTreeSha256':BASELINE['sourceTreeSha256'],'note':BASELINE['note']
 },
 'completedThisPass':['F01','G02','H03','I02'],
 'advancedWorkOrders':['D04','C06','E03','E04'],
 'nextReadyWorkOrders':['F02','G03','H04','I03'],
})
completed=list(r.get('completedWorkOrders') or [])
for item in ['F01','G02','H03','I02']:
    if item not in completed:completed.append(item)
r['completedWorkOrders']=completed
status=r.get('workOrderStatus') or {}
status.update({
 'F01':'engineering-complete-local-audio-inventory-deterministic-noise-and-source-provenance',
 'G02':'engineering-complete-four-chapter-and-retained-activity-completion-ledger-bound-to-live-results',
 'H03':'engineering-complete-saved-controller-and-touch-customization-with-safe-sanitization',
 'I02':'engineering-complete-visible-single-writer-lease-layered-over-web-locks-and-raw-pair-conflict-guard',
 'D04':'acceptance-recorder-ready-owner-human-device-evidence-pending',
 'C06':'acceptance-recorder-ready-owner-hero-approval-pending',
 'E03':'acceptance-recorder-ready-owner-driving-feel-approval-pending',
 'E04':'acceptance-recorder-ready-physical-keyboard-controller-touch-device-evidence-pending',
})
r['workOrderStatus']=status
verification=r.setdefault('verification',{})
verification['audioProvenance']={'contractSchema':'reborn-audio-provenance-contract-v1','architecture':'local-procedural-web-audio','continuousLayers':11,'eventCues':9,'externalAudioFiles':0,'noiseGenerator':'mulberry32-filtered-noise-v1','deterministic':True,'exactCarRecordingClaim':False}
verification['retainedContent']={'contractSchema':'reborn-retained-content-contract-v1','storyChapters':4,'standaloneActivities':3,'townCatalogCount':31,'invalidResultCannotAdvance':True,'townOutcomeDeduplicated':True,'externalPlaytestApproval':'pending'}
verification['inputCustomization']={'contractSchema':'reborn-input-customization-contract-v1','gamepadPresets':['standard','precision','southpaw'],'buttonRemapping':True,'touchHandedness':['left-stick','right-stick'],'keyboardBindingsChanged':False,'physicalControllerEvidence':'pending','physicalTouchEvidence':'pending'}
verification['saveOwnership']={'contractSchema':'reborn-save-ownership-contract-v1','writersPerOrigin':1,'webLocksPreferred':True,'leaseFallback':True,'heartbeatMs':2000,'leaseDurationMs':8000,'rawPairConflictCheckRetained':True,'primaryKeysChanged':False}
dump(release_path,r);dump(SITE/'release.json',r)

manifest=SITE/'play/manifest.webmanifest';m=json.loads(manifest.read_text())
m.update({'name':'99½ REBORN — Build 057 Content & Controls','short_name':'REBORN 057','description':'A local-first Buttercup MkIV tribute game with deterministic procedural-audio provenance, retained-content completion proof, controller/touch customization and one-writer save ownership.'})
dump(manifest,m)

sw=SITE/'play/sw.js';text=sw.read_text(encoding='utf-8')
text=text.replace("const CACHE=PREFIX+'pass47-player-flow-f48content57';", "const CACHE=PREFIX+'pass48-content-controls-f48content57';")
text=text.replace("const CACHE=PREFIX+'pass47-player-flow-f47flow56';", "const CACHE=PREFIX+'pass48-content-controls-f48content57';")
assets=[
 "'./audio-system.js',","'./input-customization.js',","'./save-ownership.js',","'./retained-content.js',",
 "'./contracts/audio-provenance-contract.json',","'./contracts/input-customization-contract.json',","'./contracts/save-ownership-contract.json',","'./contracts/retained-content-contract.json',",
]
anchor="'./save-lifecycle.js',"
for asset in assets:
    if asset not in text:
        text=text.replace(anchor,anchor+'\n'+asset,1)
sw.write_text(text,encoding='utf-8')

active=f'''99½ REBORN — Pass 48 / Build 057
Runtime: {RUNTIME}
Release: {TITLE}

Completed in this pass
- F01: checked-in procedural-audio inventory and provenance. Road noise is seeded and deterministic; runtime layer/event counts are observable; zero third-party audio files are included.
- F01: current synthesis is explicitly not claimed as an exact Buttercup engine/transmission recording while those details remain unconfirmed.
- G02: the real four story chapters, Harbor Run, Lose the Tail, Breaker Yard and North Berwick town outcomes now write a bounded local completion ledger. Invalid or mismatched results cannot advance it.
- H03: saved gamepad presets, steering/trigger deadzones, steering curves, safe button remapping, touch handedness, size, opacity, deadzone, labels and haptics. Keyboard bindings are unchanged.
- I02: Web Locks/raw-pair checks remain. A visible eight-second lease with a two-second heartbeat and BroadcastChannel coordination adds one-writer ownership; secondary tabs remain playable and exportable but session-only.

Retained
- Existing version-1 primary save/story keys, resume checkpoints, Photo Mode and all earlier renderer/world/vehicle evidence.
- Static front-end-only, local-first architecture. No account, ads, telemetry, payments, microtransactions, backend or mandatory cloud save.

Still open
- F02/G03/H04/I03 and later engineering work.
- C06/D04/E03/E04 owner and physical-device acceptance.
'''
(SITE/'release-notes.txt').write_text(active,encoding='utf-8')
(SITE/'play/START-HERE.txt').write_text(active,encoding='utf-8')
(SITE/'PASS-48-CONTENT-CONTROLS-README.txt').write_text(active,encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 48 / Build 057 static website package

Upload the contents of this ZIP to the static host root. Keep `/play/`, `/downloads/`, `_headers`, `_redirects`, all same-origin assets and JSON MIME types intact.

Runtime: {RUNTIME}
Architecture: static front-end-only and local-first.

The service worker includes the four new Pass 48 modules and contracts. Existing local save keys are not reset. Audio remains local procedural synthesis. Multi-tab save ownership uses same-origin Web Locks/local storage/BroadcastChannel only and never uploads data.

Do not add a backend, account, telemetry, upload endpoint or mandatory cloud save. Do not describe browser automation as owner or physical-device certification.
''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 48 / Build 057 provenance
Runtime: {RUNTIME}

Authoritative input: {BASELINE['inputFilename']}
Input SHA-256: {BASELINE['inputSha256']}
Input source-tree SHA-256: {BASELINE['sourceTreeSha256']}

This release changes production runtime/source, not only metadata. New source includes four contracts and four production modules for audio provenance, retained-content completion, controller/touch customization and save ownership. The full evidence package contains exact source, tests, commands, findings and deterministic build tooling. No Git commit is claimed.
''',encoding='utf-8')

# Public current card.
index=SITE/'index.html';text=index.read_text(encoding='utf-8')
text=text.replace('Open Build 056 source and release notes','Open Build 057 source and release notes')
text=text.replace('Pass 47 · Build 056 · Player Flow & Resume Integrity','Pass 48 · Build 057 · Content, Controls & Save Ownership')
text=text.replace('CURRENT · BUILD 056 · PLAYER FLOW & RESUME','CURRENT · BUILD 057 · CONTENT, CONTROLS & SAVE OWNERSHIP')
text=text.replace('Bounded normal-player menu · optional first-drive setup · checked state/entry inventory · SHA-256 road checkpoint · explicit confirmation · paused restoration · unchanged primary save keys · retained Photo Mode, 30-component MkIV shell, route captures and graphics recovery. Owner and physical-device gates remain open.','Deterministic local audio provenance · live four-chapter/activity completion ledger · saved controller/touch presets and remapping · visible one-writer cross-tab lease layered over raw-pair protection · unchanged primary save keys · retained Photo Mode, MkIV oracle, route captures and graphics recovery. Owner and physical-device gates remain open.')
index.write_text(text,encoding='utf-8')

roadmap=SITE/'roadmap/roadmap-manifest.json';rm=json.loads(roadmap.read_text())
rm['version']=RUNTIME;rm['pass']=48;rm['build']=57
rm['current']={'label':'Build 057 — Content, Controls & Save Ownership','summary':'Procedural-audio provenance, live completion proof, saved controller/touch customization and one-writer cross-tab ownership now close F01, G02, H03 and I02 without changing the existing primary save keys.'}
if isinstance(rm.get('highlights'),list):rm['highlights']=['Deterministic local audio inventory and provenance','Four-chapter and retained-activity completion ledger bound to live results','Saved controller/touch customization and visible one-writer save ownership']+rm['highlights'][:5]
rm['status']='pre-RC';dump(roadmap,rm)

# Human-readable evidence pages.
pages=[
 ('audio-provenance','Audio Provenance','All current sound is original, local procedural Web Audio. The package includes no downloaded audio files and makes no exact-car recording claim.','audio-provenance-manifest.json',{'schema':'reborn-audio-provenance-page-v1','runtime':RUNTIME,'pass':48,'build':57,'contract':'/play/contracts/audio-provenance-contract.json','continuousLayers':11,'eventCues':9,'externalAudioFiles':0,'networkRequired':False}),
 ('content-completion','Retained Content Completion','The four story chapters, three standalone activities and North Berwick town outcomes now write a bounded local ledger only when the production result meets its contract.','retained-content-manifest.json',{'schema':'reborn-retained-content-page-v1','runtime':RUNTIME,'pass':48,'build':57,'contract':'/play/contracts/retained-content-contract.json','storyChapters':4,'standaloneActivities':3,'townCatalogCount':31,'externalApproval':'pending'}),
 ('input-customization','Controller & Touch Customization','Gamepad presets, response/deadzone settings, safe button remapping and touch handedness/size/opacity/deadzone/labels/haptics are stored inside the existing local save.','input-customization-manifest.json',{'schema':'reborn-input-customization-page-v1','runtime':RUNTIME,'pass':48,'build':57,'contract':'/play/contracts/input-customization-contract.json','keyboardBindingsChanged':False,'physicalControllerEvidence':'pending','physicalTouchEvidence':'pending'}),
 ('save-ownership','Multi-tab Save Ownership','One tab owns local saving. Web Locks and raw-pair comparisons remain, while a local lease and BroadcastChannel make ownership visible and keep secondary tabs session-only.','save-ownership-manifest.json',{'schema':'reborn-save-ownership-page-v1','runtime':RUNTIME,'pass':48,'build':57,'contract':'/play/contracts/save-ownership-contract.json','writersPerOrigin':1,'primaryKeysChanged':False,'networkUpload':False}),
]
for folder,title,body,manifest_name,manifest_value in pages:
    root=SITE/folder;root.mkdir(exist_ok=True)
    (root/'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · 99½ REBORN</title><link rel="stylesheet" href="/styles.css"></head><body><main class="legal page-width"><p class="eyebrow">PASS 48 · BUILD 057</p><h1>{title}</h1><p>{body}</p><h2>Evidence boundary</h2><p>This is local engineering evidence for the exact packaged runtime. It does not infer owner approval or physical-device certification.</p><p><a class="button" href="/play/?build={CACHE}">Open the game ↗</a> <a class="text-link" href="/{folder}/{manifest_name}">Open manifest</a></p></main></body></html>''',encoding='utf-8')
    dump(root/manifest_name,manifest_value)

print('updated Pass 48 metadata')
