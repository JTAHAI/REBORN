#!/usr/bin/env python3
from __future__ import annotations
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'src/website'
OLD_RUNTIME='0.52.0-photo-mode-p055'
RUNTIME='0.53.0-player-flow-p056'
OLD_CACHE='f46photo55'
CACHE='f47flow56'
OLD_STANDALONE='REBORN-PASS-46-PHOTO-MODE-Standalone.zip'
STANDALONE='REBORN-PASS-47-PLAYER-FLOW-Standalone.zip'
PREFIX='REBORN-PASS-47-PLAYER-FLOW'
TITLE='Player Flow & Resume Integrity'
BASELINE=json.loads((ROOT/'baseline/pass46-package-manifest.json').read_text(encoding='utf-8'))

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
        return value.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    if isinstance(value,list):return [transform_json(v) for v in value]
    if isinstance(value,dict):
        out={k:transform_json(v) for k,v in value.items()}
        if out.get('runtime')==RUNTIME or out.get('version')==RUNTIME:
            if out.get('pass')==46:out['pass']=47
            if out.get('build')==55:out['build']=56
        return out
    return value

# Current-facing source. Historical pass notes, build history and generated provenance
# retain the exact bytes/labels of the releases they document.
for path in SITE.rglob('*'):
    if not path.is_file() or path.suffix.lower() in BINARY:continue
    rel=path.relative_to(SITE).as_posix()
    if path.name.startswith('PASS-') or rel in {'roadmap/build-history.json','release-source.json','play/release-source.json'}:continue
    if path.suffix.lower()=='.json':
        try:value=json.loads(path.read_text(encoding='utf-8'))
        except Exception:
            text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])
        else:dump(path,transform_json(value))
    else:text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])

for base in (ROOT/'tests',):
    for path in base.rglob('*'):
        if path.is_file() and path.suffix.lower() not in BINARY:text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])
for path in [ROOT/'package.json',ROOT/'release-config.json',ROOT/'README.md',ROOT/'tools/finalize_source.py',ROOT/'tools/generate_route_goldens.py',ROOT/'tools/generate_visual_goldens.py']:
    text_replace(path,[(OLD_RUNTIME,RUNTIME),(OLD_CACHE,CACHE),(OLD_STANDALONE,STANDALONE)])

# Exact workspace identity.
config=json.loads((ROOT/'release-config.json').read_text())
config.update({'project':'99½ REBORN','runtime':RUNTIME,'pass':47,'build':56,'cacheTag':CACHE,'prefix':PREFIX})
dump(ROOT/'release-config.json',config)
package=json.loads((ROOT/'package.json').read_text())
package.update({'name':'reborn-pass-47-player-flow','version':'0.53.0','description':'99½ REBORN Pass 47 / Build 056 local release workspace'})
package['scripts']['test']='node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && node tests/acceptance-drive.test.cjs && node tests/photo-mode.test.cjs && node tests/player-flow.test.cjs && node tests/save-lifecycle.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/acceptance-drive-browser.py && python tests/photo-mode-browser.py && python tests/player-flow-browser.py && python tests/graphics-recovery.py'
package['scripts']['test:player-flow']='node tests/player-flow.test.cjs && node tests/save-lifecycle.test.cjs && python tests/player-flow-browser.py'
package['scripts']['build']='python tools/build_release.py --output /mnt/data/REBORN-PASS-47-RELEASE'
package['scripts']['validate']='python tools/validate_release.py --release /mnt/data/REBORN-PASS-47-RELEASE'
dump(ROOT/'package.json',package)
(ROOT/'README.md').write_text(f'''# 99½ REBORN — Pass 47 / Build 056 workspace

Exact editable source and deterministic release workspace for `{RUNTIME}`. This pass completes G01, H02 and I01 with a checked-in player-state inventory, a normal-player menu and optional first-drive setup, and a local SHA-256 resume checkpoint that opens paused and never changes the existing primary save keys.

```bash
npm test
python tools/build_release.py --output /mnt/data/REBORN-PASS-47-RELEASE
python tools/validate_release.py --release /mnt/data/REBORN-PASS-47-RELEASE
```

`baseline/pass46-package-manifest.json` pins the exact Pass 46 input package. F01/G02/H03/I02 are the next dependency-ready engineering work; C06/D04/E03/E04 remain owner/device gates.
''',encoding='utf-8')

# Release metadata.
release_path=SITE/'play/release.json';r=json.loads(release_path.read_text())
r.update({
 'game':RUNTIME,'runtime':RUNTIME,'version':RUNTIME,'pass':47,'build':56,'title':TITLE,'cacheTag':CACHE,'standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,
 'packageSource':'Pass 47 applies a bounded player-flow and resume-lifecycle layer to the exact Pass 46 / Build 055 package. It inventories top-level states and entry points, reorganizes the ordinary menu without removing content, adds optional local first-drive setup, and creates an integrity-checked North Berwick Free Drive resume checkpoint that requires confirmation and restores paused. No Git commit is claimed for this artifact.',
 'launchCheck':'shiproom-browser-preflight-v12-build056',
 'playerFlowContract':'reborn-player-flow-contract-v1',
 'playerFlowRuntime':'reborn-player-flow-runtime-v1',
 'firstDriveSetup':'optional local control/guidance/start selection; existing players and audit harnesses are not forced through it',
 'saveLifecycleContract':'reborn-save-lifecycle-contract-v1',
 'resumeCheckpointSchema':'reborn-resume-checkpoint-v1',
 'resumeCheckpointIntegrity':'SHA-256 over canonical local checkpoint bytes; exact-runtime, age, size, world, mode and source-state validation; explicit confirmation; restore paused',
 'primarySaveKeys':['995.reborn.save.v1','995.reborn.story.v1'],
 'gaReadinessStatus':'pre-RC; G01, H02 and I01 are engineering-complete. F01/G02/H03/I02 remain engineering work. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence; automated tests do not infer those approvals.',
 'sourceBaseline':{
   'runtime':BASELINE['runtime'],'pass':BASELINE['pass'],'build':BASELINE['build'],'fullWebsiteFilename':BASELINE['inputFilename'],'fullWebsiteSha256':BASELINE['inputSha256'],'standaloneSha256':BASELINE['embeddedStandalone']['sha256'],'evidenceSha256':BASELINE['evidenceSha256'],'verificationSha256':BASELINE['verificationSha256'],'playIndexSha256':BASELINE['playIndexSha256'],'sourceTreeSha256':BASELINE['sourceTreeSha256'],'note':BASELINE['note']
 },
 'completedThisPass':['G01','H02','I01'],
 'advancedWorkOrders':['D04','C06','E03','E04'],
 'nextReadyWorkOrders':['F01','G02','H03','I02'],
})
completed=list(r.get('completedWorkOrders') or [])
for item in ['G01','H02','I01']:
    if item not in completed:completed.append(item)
r['completedWorkOrders']=completed
status=r.get('workOrderStatus') or {}
status.update({
 'G01':'engineering-complete-entry-and-transition-inventory-enforced',
 'H02':'engineering-complete-normal-player-menu-and-optional-first-drive-setup',
 'I01':'engineering-complete-primary-save-keys-preserved-and-confirmed-integrity-checked-paused-resume',
 'D04':'acceptance-recorder-ready-owner-human-device-evidence-pending',
 'C06':'acceptance-recorder-ready-owner-hero-approval-pending',
 'E03':'acceptance-recorder-ready-owner-driving-feel-approval-pending',
 'E04':'acceptance-recorder-ready-physical-keyboard-controller-touch-device-evidence-pending',
})
r['workOrderStatus']=status
verification=r.setdefault('verification',{})
verification['playerFlow']={'contractSchema':'reborn-player-flow-contract-v1','runtimeSchema':'reborn-player-flow-runtime-v1','states':13,'overlays':5,'entryPoints':11,'unknownTransitionsFail':True,'firstRunOptional':True,'existingPlayersForced':False,'auditHarnessForced':False,'contentRemoved':False}
verification['saveLifecycle']={'contractSchema':'reborn-save-lifecycle-contract-v1','checkpointSchema':'reborn-resume-checkpoint-v1','payloadSchema':'reborn-drive-resume-payload-v1','primaryKeysPreserved':True,'integrity':'SHA-256','automaticResume':False,'requiresConfirmation':True,'restoreState':'pause','scope':'North Berwick Free Drive only','networkUpload':False}
dump(release_path,r);dump(SITE/'release.json',r)

# PWA and offline shell.
manifest=SITE/'play/manifest.webmanifest';m=json.loads(manifest.read_text())
m.update({'name':'99½ REBORN — Build 056 Player Flow','short_name':'REBORN 056','description':'A local-first Buttercup MkIV tribute game with a bounded player menu, optional first-drive setup and confirmed SHA-256 drive-resume checkpoints.'})
dump(manifest,m)
sw=SITE/'play/sw.js';text=sw.read_text(encoding='utf-8')
text=text.replace("const CACHE=PREFIX+'pass46-photo-mode-f47flow56';", "const CACHE=PREFIX+'pass47-player-flow-f47flow56';")
text=text.replace("const CACHE=PREFIX+'pass46-photo-mode-f46photo55';", "const CACHE=PREFIX+'pass47-player-flow-f47flow56';")
for asset,after in [
 ("'./player-flow.js',","'./photo-mode.js',"),
 ("'./save-lifecycle.js',","'./runtime-integrity.js',"),
 ("'./contracts/player-flow-contract.json',","'./contracts/photo-mode-contract.json',"),
 ("'./contracts/save-lifecycle-contract.json',","'./contracts/player-flow-contract.json',"),
]:
    if asset not in text:text=text.replace(after,after+'\n'+asset)
sw.write_text(text,encoding='utf-8')

# Current release prose.
active=f'''99½ REBORN — Pass 47 / Build 056
Runtime: {RUNTIME}
Release: {TITLE}

Completed in this pass
- G01: checked-in inventory of 13 top-level states, five overlays, 11 player entry points and every admitted state pair.
- H02: ordinary menu centered on Continue, The Buttercup Drive and Story; secondary garage actions remain visible; additional activities are retained under a bounded disclosure; diagnostics stay outside the default player path.
- H02: optional local first-drive setup for keyboard/controller/touch, Classic/Comfort/Minimal guidance and the desired starting activity. Existing saves and audit harnesses are never forced through it.
- I01: existing primary save keys and version remain unchanged. A separate North Berwick Free Drive checkpoint is written only after successful primary persistence while this tab owns the save.
- I01: resume checkpoints are SHA-256 bound, exact-runtime, age, size, world, activity and state validated. Resume is never automatic and always opens paused before motion.
- Invalid checkpoints can be exported before deliberate discard. Garage/new-drive actions clear only the separate checkpoint, not car/story progress.

Retained
- B07 production Photo Mode and all earlier component/image/world/collision/governor/graphics-recovery evidence.
- Static front-end-only, local-first architecture. No account, ads, telemetry, payments, microtransactions, backend or mandatory cloud save.

Still open
- F01/G02/H03/I02 and later engineering work.
- C06/D04/E03/E04 owner and physical-device acceptance.
'''
(SITE/'release-notes.txt').write_text(active,encoding='utf-8')
(SITE/'play/START-HERE.txt').write_text(active,encoding='utf-8')
(SITE/'PASS-47-PLAYER-FLOW-README.txt').write_text(active,encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 47 / Build 056 static website package

Upload the contents of this ZIP to the static host root. Keep `/play/`, `/downloads/`, `_headers`, `_redirects`, all same-origin assets and JSON MIME types intact.

Runtime: {RUNTIME}
Architecture: static front-end-only and local-first.

The service worker cache is scope-bound and includes the player-flow and save-lifecycle contracts/modules. Existing local save keys are not reset during activation. The separate resume checkpoint is local-only, exact-runtime validated and requires player confirmation before restoring paused.

Do not add a backend, account, telemetry, upload endpoint or mandatory cloud save. Do not describe browser automation as owner or physical-device certification.
''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 47 / Build 056 provenance
Runtime: {RUNTIME}

Authoritative input: {BASELINE['inputFilename']}
Input SHA-256: {BASELINE['inputSha256']}
Input source-tree SHA-256: {BASELINE['sourceTreeSha256']}

This release changes production runtime/source, not only metadata. New source includes player-flow.js, save-lifecycle.js and two checked-in contracts. The full evidence package contains exact source, tests, commands, findings and deterministic build tooling. No Git commit is claimed.
''',encoding='utf-8')

# Public homepage/current route.
index=SITE/'index.html';text=index.read_text(encoding='utf-8')
text=text.replace('Open Build 055 source and release notes','Open Build 056 source and release notes')
text=text.replace('Pass 46 · Build 055 · Photo Mode Integrity','Pass 47 · Build 056 · Player Flow & Resume Integrity')
text=text.replace('Fresh production-renderer readback · simulation-frozen framing · clean and captioned PNG output · exact current-world metadata · optional weather composition · PNG SHA-256-bound local report · retained 30-component MkIV shell, acceptance recorder, route captures, local resume and graphics recovery. Owner and physical-device gates remain open.','Bounded normal-player menu · optional first-drive setup · checked state/entry inventory · SHA-256 road checkpoint · explicit confirmation · paused restoration · unchanged primary save keys · retained Photo Mode, 30-component MkIV shell, route captures and graphics recovery. Owner and physical-device gates remain open.')
text=text.replace('CURRENT · BUILD 055 · PHOTO MODE INTEGRITY','CURRENT · BUILD 056 · PLAYER FLOW & RESUME')
index.write_text(text,encoding='utf-8')

# Current roadmap card without rewriting historical build records.
roadmap=SITE/'roadmap/roadmap-manifest.json';rm=json.loads(roadmap.read_text())
rm['version']=RUNTIME;rm['pass']=47;rm['build']=56
rm['current']={'label':'Build 056 — Player Flow & Resume Integrity','summary':'A bounded normal-player menu, optional local first-drive setup, checked state/entry inventory and a confirmed SHA-256 drive checkpoint now preserve the exact existing save keys and restore paused.'}
if isinstance(rm.get('highlights'),list):rm['highlights']=['Normal-player menu and optional first-drive setup','Checked top-level state, overlay and entry-point inventory','Exact-runtime SHA-256 North Berwick Free Drive checkpoint that requires confirmation and restores paused']+rm['highlights'][:5]
rm['status']='pre-RC'
dump(roadmap,rm)

# Dedicated human-readable evidence pages.
for folder,title,body,manifest_name,manifest_value in [
 ('player-flow','Player Flow & First Drive','The main path now prioritizes Continue, The Buttercup Drive and Story. All existing activities remain available, diagnostics are kept off the default player path, and first-drive setup is optional and local.', 'player-flow-manifest.json', {'schema':'reborn-player-flow-page-v1','runtime':RUNTIME,'pass':47,'build':56,'contract':'/play/contracts/player-flow-contract.json','states':13,'overlays':5,'entryPoints':11,'contentRemoved':False,'networkRequired':False}),
 ('save-lifecycle','Save & Resume Integrity','The original car and story keys remain unchanged. A separate North Berwick Free Drive checkpoint is exact-runtime and SHA-256 validated, never resumes automatically, requires confirmation and opens paused.', 'save-lifecycle-manifest.json', {'schema':'reborn-save-lifecycle-page-v1','runtime':RUNTIME,'pass':47,'build':56,'contract':'/play/contracts/save-lifecycle-contract.json','primaryKeys':['995.reborn.save.v1','995.reborn.story.v1'],'resumeKey':'995.reborn.resume.v1','automaticResume':False,'restoreState':'pause','networkUpload':False}),
]:
    root=SITE/folder;root.mkdir(exist_ok=True)
    (root/'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · 99½ REBORN</title><link rel="stylesheet" href="/styles.css"></head><body><main class="legal page-width"><p class="eyebrow">PASS 47 · BUILD 056</p><h1>{title}</h1><p>{body}</p><h2>Evidence boundary</h2><p>This is local engineering evidence for the exact packaged runtime. It does not infer owner approval or physical-device certification.</p><p><a class="button" href="/play/?build={CACHE}">Open the game ↗</a> <a class="text-link" href="/{folder}/{manifest_name}">Open manifest</a></p></main></body></html>''',encoding='utf-8')
    dump(root/manifest_name,manifest_value)

print('updated Pass 47 metadata')
