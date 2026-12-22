#!/usr/bin/env python3
from __future__ import annotations
import json, re
from pathlib import Path

W=Path(__file__).resolve().parents[1]
SITE=W/'src/website'
PLAY=SITE/'play'
RUNTIME='0.55.0-audio-access-recovery-p058'
PASS=49
BUILD=58
CACHE='f49access58'
PREFIX='REBORN-PASS-49-AUDIO-ACCESS-RECOVERY'
STANDALONE=f'{PREFIX}-Standalone.zip'
COMPLETED=['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03']
THIS=['F02','G03','H04','I03']
ADVANCED=['D04','C06','E03','E04']
NEXT=['F03','G04','H05','I04']
BASELINE={
 'runtime':'0.54.0-content-controls-p057','pass':48,'build':57,
 'fullWebsiteFilename':'REBORN-PASS-48-CONTENT-CONTROLS-FULL-WEBSITE.zip',
 'fullWebsiteSha256':'5b6e016f2e6668a74251c3d0cba836fe5dc4e79c5ffe007fd72efbe218e55965',
 'standaloneSha256':'98be900110326188621a5e312a1d26f475c480eb406a108b3d817c38bddc22b2',
 'evidenceSha256':'45ebd4dd45c7c8c669bf0cd2b8f097ff6dd7a73ca57b50ac73f6934df2158f9d',
 'verificationSha256':'05ed1639188394a5e01d86fd53723a1a272ab080901bf998523858504353fd15',
 'playIndexSha256':'787cd8f6283d2c668a853c61ba28b32908af123888a95ee85f6deb13c23d72ee',
 'sourceTreeSha256':'1101109d7b4954d33696bfeefa0554282ee56321b249842a83815eaff4441f09',
 'note':'Hashes identify the exact Pass 48 package used as the Pass 49 source baseline.'
}

def write_json(path,obj):
 path.parent.mkdir(parents=True,exist_ok=True)
 path.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def page(title,kicker,heading,lead,items,contract,manifest,notes):
 lis=''.join(f'<li>{x}</li>' for x in items)
 note_html=''.join(f'<p class="warn">{x}</p>' for x in notes)
 return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} — 99½ REBORN</title><link rel="stylesheet" href="/styles.css?v={CACHE}"><style>.p49{{padding:72px 0 40px}}.p49-grid{{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.65fr);gap:28px}}.card{{border:1px solid rgba(255,255,255,.14);background:rgba(7,15,20,.75);padding:22px;border-radius:14px}}.card li{{margin:.7rem 0;line-height:1.55}}.warn{{border-left:4px solid #e3b65f;padding:12px 14px;background:rgba(227,182,95,.09)}}@media(max-width:760px){{.p49-grid{{grid-template-columns:1fr}}}}</style></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>{title.upper()}</small></span></a><nav aria-label="Primary"><a href="/play/?build={CACHE}">Play</a><a href="/accessibility/">Accessibility</a><a href="/content-completion/">Content</a><a href="/repair/">Repair</a></nav></header><main class="page-width p49" id="main"><div class="p49-grid"><section><p class="eyebrow">{kicker}</p><h1>{heading}</h1><p class="lead">{lead}</p><div class="hero-actions"><a class="button" href="/play/?build={CACHE}">Open the game ↗</a><a class="secondary-button" href="{contract}">Contract JSON ↗</a><a class="secondary-button" href="{manifest}">Page manifest ↗</a><a class="secondary-button" download href="/downloads/{STANDALONE}">Standalone ZIP ↓</a></div>{note_html}</section><aside class="card"><h2>Build 058 proof</h2><ul>{lis}</ul></aside></div></main><footer class="site-footer"><div class="footer-bottom"><div><p>In loving memory — Buttercup, Justin Tahai's 1999.5 MkIV</p><small>Pass 49 · Build 058 · {title}</small></div><nav aria-label="Footer"><a href="/privacy/">Privacy</a><a href="/credits/">Credits</a><a href="/roadmap/">Roadmap</a></nav></div></footer><script src="/site.js?v={CACHE}"></script></body></html>'''

# release config/package
config={
 'project':'99½ REBORN','runtime':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'prefix':PREFIX,
 'sourceWebsite':'src/website','standaloneSource':'src/website/play',
 'determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'}
}
write_json(W/'release-config.json',config)
pkg=json.loads((W/'package.json').read_text())
pkg.update({'name':'reborn-pass-49-audio-access-recovery','version':'0.55.0','description':'99½ REBORN Pass 49 / Build 058 local release workspace'})
base_tests='node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && node tests/acceptance-drive.test.cjs && node tests/photo-mode.test.cjs && node tests/player-flow.test.cjs && node tests/save-lifecycle.test.cjs && node tests/content-controls.test.cjs && node tests/pass49-systems.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/acceptance-drive-browser.py && python tests/photo-mode-browser.py && python tests/player-flow-browser.py && python tests/content-controls-browser.py && python tests/pass49-browser.py && python tests/graphics-recovery.py'
pkg['scripts']['test']=base_tests
pkg['scripts']['test:pass49']='node tests/pass49-systems.test.cjs && python tests/pass49-browser.py'
pkg['scripts']['build']='python tools/build_release.py --output /mnt/data/REBORN-PASS-49-RELEASE'
pkg['scripts']['validate']='python tools/validate_release.py --release /mnt/data/REBORN-PASS-49-RELEASE'
write_json(W/'package.json',pkg)

# current release metadata
for rel in ('release.json','play/release.json'):
 p=SITE/rel; d=json.loads(p.read_text())
 d.update({
  'game':RUNTIME,'runtime':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'title':'Audio, Accessibility & Recovery',
  'standaloneZip':STANDALONE,'previousRelease':'0.54.0-content-controls-p057',
  'launchCheck':'shiproom-browser-preflight-v14-build058',
  'packageSource':'Pass 49 applies four bounded production layers to the exact Pass 48 / Build 057 source: a deterministic 19-layer vehicle/load/surface Web Audio mix, graded retained activities and full town-event type coverage, saved accessibility preferences, and generation-safe recoverable North Berwick bundle loading. No Git commit is claimed for this local artifact.',
  'gaReadinessStatus':'pre-RC; F02, G03, H04 and I03 are engineering-complete. F03/G04/H05/I04 remain next engineering work. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence; automated tests do not infer those approvals.',
  'sourceBaseline':BASELINE,'completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,
  'audioProvenanceContract':'reborn-audio-provenance-contract-v2','retainedContentContract':'reborn-retained-content-contract-v2',
  'accessibilityContract':'reborn-accessibility-contract-v1','loadRecoveryContract':'reborn-load-recovery-contract-v1',
  'audioPolicy':'Original local procedural Web Audio only; 19 deterministic vehicle/load/surface/world layers, 13 event cues, zero third-party audio files, and no claim of an exact Buttercup engine recording.',
  'accessibilityPolicy':'Saved local captions, flash, shake, color-cue, target-size, text-scale and pause-to-read preferences drive the production document; physical assistive-technology review remains pending.',
  'loadRecoveryPolicy':'North Berwick JSON resources load as one generation-safe atomic bundle; partial, stale, HTML, empty, oversize, timeout and invalid results fail without resetting saves or replacing a working world.'
 })
 for key,status in {
  'F02':'engineering-complete-deterministic-engine-load-surface-wet-and-slip-audio-layers',
  'G03':'engineering-complete-graded-retained-activities-and-full-town-event-type-choice-coverage',
  'H04':'engineering-complete-saved-captions-flash-shake-color-target-text-and-reading-preferences',
  'I03':'engineering-complete-generation-safe-atomic-retryable-json-bundle-load-recovery'
 }.items(): d.setdefault('workOrderStatus',{})[key]=status
 rc=d.setdefault('runtimeContracts',{})
 rc['audioProvenance']={
  'contractSchema':'reborn-audio-provenance-contract-v2','architecture':'local-procedural-web-audio','continuousLayers':19,'eventCues':13,'externalAudioFiles':0,'noiseGenerator':'mulberry32-filtered-noise-v1','deterministic':True,'exactCarRecordingClaim':False,'productionMix':'reborn-vehicle-mix-v1'
 }
 rc.setdefault('retainedContent',{}).update({'contractSchema':'reborn-retained-content-contract-v2','activityGrades':['S','A','B','C'],'townCatalogTypeCoverage':True,'choiceCoverageTracked':True})
 rc['accessibility']={'contractSchema':'reborn-accessibility-contract-v1','captionModes':['all','critical','off'],'screenShakeModes':['full','reduced','off'],'colorAidModes':['standard','labels','patterns'],'textScales':[1,1.25,1.5,2],'pauseToRead':True,'physicalAssistiveTechnologyReview':'pending'}
 rc['loadRecovery']={'contractSchema':'reborn-load-recovery-contract-v1','resources':4,'timeoutMs':12000,'automaticRetry':False,'atomicCommit':True,'staleCompletionIgnored':True,'saveResetOnFailure':False,'physicalOfflineRepairTest':'pending'}
 write_json(p,d)

# Baseline-facing user docs
start=f'''99½ REBORN — Pass 49 / Build 058\nRuntime: {RUNTIME}\nRelease: Audio, Accessibility & Recovery\n\nCompleted in this pass\n- F02: production procedural vehicle mix expanded to 19 continuous layers and 13 event cues, with deterministic engine load, drivetrain, four road surfaces, separate wet-road blend and tire-slip transitions.\n- G03: Harbor Run, Lose the Tail and Breaker Yard now record bounded S/A/B/C grades, score and clean-completion state; all 31 authored North Berwick town-event types and tracked choices are represented by the completion contract.\n- H04: saved local captions, reduced flashes, screen-shake level, color-cue aid, large targets, high contrast, reduced motion, 100–200% text scaling and pause-to-read options drive production UI behavior.\n- I03: the four-resource North Berwick driving bundle loads atomically with timeout, strict JSON/content checks, generation cancellation, explicit retry and exportable local failure reports. A failed retry cannot replace a working town or reset progress.\n\nRetained\n- All Pass 48 save ownership, controller/touch settings, content ledger, Photo Mode, fixed-step simulation, route captures, MkIV oracle and graphics recovery.\n- Static front-end-only, local-first architecture. No account, ads, telemetry, payments, microtransactions, backend or mandatory cloud save.\n\nStill open\n- F03/G04/H05/I04 and later engineering work.\n- C06/D04/E03/E04 owner and physical-device acceptance.\n'''
(PLAY/'START-HERE.txt').write_text(start,encoding='utf-8')
readme=start+'''\nEvidence boundaries\n- Browser automation proves production contracts and negative cases, not physical speaker fidelity, physical assistive-technology usability, phone thermals, battery behavior or owner approval.\n- Direct local-HTTP navigation may be blocked by the test environment; exact packaged-file execution is recorded separately.\n'''
(SITE/'PASS-49-AUDIO-ACCESS-RECOVERY-README.txt').write_text(readme,encoding='utf-8')
old=SITE/'PASS-48-CONTENT-CONTROLS-README.txt'
if old.exists(): old.unlink()

# manifests and pages
write_json(SITE/'audio-provenance/audio-provenance-manifest.json',{'schema':'reborn-audio-provenance-page-v2','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/audio-provenance-contract.json','continuousLayers':19,'eventCues':13,'surfaces':['asphalt','concrete','gravel','grass'],'wetLayerSeparate':True,'externalAudioFiles':0,'networkRequired':False})
write_json(SITE/'content-completion/retained-content-manifest.json',{'schema':'reborn-retained-content-page-v2','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/retained-content-contract.json','storyChapters':4,'standaloneActivities':3,'grades':['S','A','B','C'],'townCatalogCount':31,'catalogCoverageByType':True,'externalApproval':'pending'})
write_json(SITE/'accessibility/accessibility-manifest.json',{'schema':'reborn-accessibility-page-v1','name':'99½ REBORN Accessibility','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/accessibility-contract.json','captionModes':['all','critical','off'],'textScales':[1,1.25,1.5,2],'physicalAssistiveTechnologyReview':'pending','networkRequired':False})
(SITE/'audio-provenance/index.html').write_text(page('Production Audio','PASS 49 · BUILD 058 · F02','The road has a surface.<br><em>The car has a load.</em>','Buttercup’s production procedural mix now separates engine, intake, exhaust, drivetrain, asphalt, concrete, gravel, grass, wet-road and slip behavior without pretending to be an authenticated recording of the real car.',['19 continuous production layers','13 transient/event cues','Four mutually exclusive dry surfaces plus separate wet blend','Deterministic mix from identical 120 Hz inputs','Zero third-party audio recordings'],'/play/contracts/audio-provenance-contract.json','/audio-provenance/audio-provenance-manifest.json',['Physical speaker/headphone approval and exact-car authenticity remain pending.']),encoding='utf-8')
(SITE/'content-completion/index.html').write_text(page('Retained Content','PASS 49 · BUILD 058 · G03','Finish what is already here.<br><em>Prove every result.</em>','The four chapters and three standalone activities remain intact. Standalone results now retain bounded grades, score and clean-completion state, while the town ledger proves coverage across the full authored event catalog.',['S/A/B/C activity grades','0–1000 bounded scores','Clean completion requires at least 70 health','31 town-event catalog entries represented by type','Invalid results cannot set a grade or advance progress'],'/play/contracts/retained-content-contract.json','/content-completion/retained-content-manifest.json',['External fresh-player content approval remains pending.']),encoding='utf-8')
(SITE/'accessibility/index.html').write_text(page('Accessibility','PASS 49 · BUILD 058 · H04','More ways to read the road.<br><em>No account required.</em>','Saved local preferences now drive captions, flash reduction, screen shake, color-cue reinforcement, target sizing, contrast, motion, text scale and pause-to-read behavior in the production game.',['All / critical / off caption modes','Full / reduced / off screen shake','Color labels or pattern reinforcement','100%, 125%, 150% and 200% text','Large targets, high contrast and pause-to-read'],'/play/contracts/accessibility-contract.json','/accessibility/accessibility-manifest.json',['Automated checks are not a substitute for physical assistive-technology review.']),encoding='utf-8')
(SITE/'load-recovery').mkdir(exist_ok=True)
write_json(SITE/'load-recovery/load-recovery-manifest.json',{'schema':'reborn-load-recovery-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/load-recovery-contract.json','bundleResources':4,'timeoutMs':12000,'automaticRetry':False,'atomicCommit':True,'saveResetOnFailure':False,'physicalOfflineRepairTest':'pending'})
(SITE/'load-recovery/index.html').write_text(page('Load Recovery','PASS 49 · BUILD 058 · I03','A bad response is not a town.<br><em>A retry is not a reset.</em>','North Berwick’s four JSON resources now commit as one validated generation. Partial, stale, HTML, empty, oversize, timeout and malformed responses fail visibly without replacing the last working town or touching progress.',['Four-resource atomic driving bundle','12-second bounded timeout','No automatic retry','Older attempts cannot replace a newer success','Local failure report contains no save payload'],'/play/contracts/load-recovery-contract.json','/load-recovery/load-recovery-manifest.json',['Physical offline/update/repair qualification remains pending.']),encoding='utf-8')

# update all current standalone links, current-card phrases and stale user-facing current pass text
for p in SITE.rglob('*'):
 if not p.is_file() or p.suffix.lower() not in {'.html','.txt','.md','.json','.xml','.webmanifest','.js',''}: continue
 if 'downloads' in p.parts: continue
 try: text=p.read_text(encoding='utf-8')
 except UnicodeDecodeError: continue
 new=text.replace('REBORN-PASS-48-CONTENT-CONTROLS-Standalone.zip',STANDALONE)
 new=new.replace('Pass 48 · Build 057 · Content, Controls & Save Ownership','Pass 49 · Build 058 · Audio, Accessibility & Recovery')
 new=new.replace('CURRENT · BUILD 058 · CONTENT, CONTROLS & SAVE OWNERSHIP INTEGRITY','CURRENT · BUILD 058 · AUDIO, ACCESSIBILITY & RECOVERY')
 if p==SITE/'index.html':
  new=new.replace('Deterministic local audio provenance · live four-chapter/activity completion ledger · saved controller/touch presets and remapping · visible one-writer cross-tab lease layered over raw-pair protection · unchanged primary save keys · retained Photo Mode, MkIV oracle, route captures and graphics recovery. Owner and physical-device gates remain open.','19-layer deterministic vehicle/load/surface mix · graded retained activities and complete town-event type coverage · saved captions, flash, shake, color, target and text options · atomic retryable North Berwick bundle loading that never resets progress · retained Photo Mode, MkIV oracle, save ownership and graphics recovery. Owner and physical-device gates remain open.')
 if new!=text: p.write_text(new,encoding='utf-8')

# redirects
redirects=(SITE/'_redirects').read_text()
redirects=re.sub(r'/downloads/REBORN-PASS-[^\s]+-Standalone\.zip',f'/downloads/{STANDALONE}',redirects)
(SITE/'_redirects').write_text(redirects,encoding='utf-8')

# service worker exact shell additions
sw=(PLAY/'sw.js').read_text()
sw=re.sub(r"const CACHE=PREFIX\+'[^']+';", "const CACHE=PREFIX+'pass49-audio-access-recovery-f49access58';", sw)
needle="'./contracts/retained-content-contract.json'];"
replacement="'./contracts/retained-content-contract.json',\n'./accessibility-system.js',\n'./load-recovery.js',\n'./contracts/accessibility-contract.json',\n'./contracts/load-recovery-contract.json'];"
if needle in sw: sw=sw.replace(needle,replacement)
(PLAY/'sw.js').write_text(sw,encoding='utf-8')

# update keyboard map current version if shape supports it
kp=SITE/'accessibility/keyboard-map.json'; kd=json.loads(kp.read_text()); kd['version']=RUNTIME; write_json(kp,kd)

# launch/public notes
(SITE/'release-notes.txt').write_text(readme,encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN Pass 49 / Build 058 deployment\n\nUpload the complete contents of the full website ZIP to a static host.\nThe game remains front-end-only and local-first. No backend is required.\nCurrent standalone download: /downloads/{STANDALONE}\nCurrent runtime: {RUNTIME}\n\nDo not replace player storage to repair a deployment. The service worker owns only /play/.\n''',encoding='utf-8')
print('Pass 49 metadata refreshed.')
