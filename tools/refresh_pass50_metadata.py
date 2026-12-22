#!/usr/bin/env python3
from __future__ import annotations
import json,re
from pathlib import Path

W=Path(__file__).resolve().parents[1]
SITE=W/'src/website'; PLAY=SITE/'play'
OLD_RUNTIME='0.55.0-audio-access-recovery-p058'; RUNTIME='0.56.0-ambience-content-offline-p059'
OLD_CACHE='f49access58'; CACHE='f50ambience59'
PASS=50; BUILD=59
PREFIX='REBORN-PASS-50-AMBIENCE-CONTENT-OFFLINE'; STANDALONE=f'{PREFIX}-Standalone.zip'
TITLE='Ambience, Stories & Offline'
COMPLETED=['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04']
THIS=['F03','G04','H05','I04']; ADVANCED=['D04','C06','E03','E04']; NEXT=['F04','G05','I05','A05']
BASELINE={
 'runtime':OLD_RUNTIME,'pass':49,'build':58,
 'fullWebsiteFilename':'REBORN-PASS-49-AUDIO-ACCESS-RECOVERY-FULL-WEBSITE.zip',
 'fullWebsiteSha256':'5afc5fea08225129fc1b392f297460e5739221eaae7af819399f1c9ba6876cb6',
 'standaloneSha256':'05c0090d682f060db8130c743f64632a8ec31c8d3630d7bdcf2b7adc94ae5ccb',
 'evidenceSha256':'0585a8a659bcd47af54140af04572b9ec75c6de2c03ca5a628e440f0eb5cfd75',
 'verificationSha256':'4ee2ed90ddaadd4542e059d24bd23583afdd96e6ef4a9f7d4163ba363da00040',
 'playIndexSha256':'653599cfc54941979f4ac65c5084c3f992f05fb3e52a79821bf79bfdddeba789',
 'sourceTreeSha256':'5d83b3dacf96d140f3d2ea0714b2e7c1d5bd2de71cedec4f47696d3732c37359',
 'note':'Hashes identify the exact Pass 49 package used as the Pass 50 source baseline.'
}

def write_json(path,obj):
 path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def update_json_identity(value,path=()):
 if isinstance(value,dict):
  out={k:update_json_identity(v,path+(k,)) for k,v in value.items()}
  if 'sourceBaseline' not in path and 'baseline' not in path and out.get('runtime')==OLD_RUNTIME:
   out['runtime']=RUNTIME
   if 'pass' in out: out['pass']=PASS
   if 'build' in out: out['build']=BUILD
  if out.get('version')==OLD_RUNTIME: out['version']=RUNTIME
  return out
 if isinstance(value,list): return [update_json_identity(v,path) for v in value]
 if isinstance(value,str):
  return value.replace(OLD_CACHE,CACHE).replace('REBORN-PASS-49-AUDIO-ACCESS-RECOVERY-Standalone.zip',STANDALONE)
 return value

# Current identity across machine-readable site files. Historical baseline objects remain untouched.
for p in SITE.rglob('*'):
 if not p.is_file() or p.name in {'release-source.json','shell-manifest.json'} or p.suffix.lower() not in {'.json','.webmanifest'}: continue
 try:d=json.loads(p.read_text(encoding='utf-8'))
 except Exception:continue
 write_json(p,update_json_identity(d))

# Runtime identifiers in live modules and current-facing pages.
for p in list(PLAY.glob('*.js'))+[PLAY/'index.html']:
 text=p.read_text(encoding='utf-8').replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE)
 text=re.sub(r'\bPASS\s*=\s*49\b','PASS=50',text)
 text=re.sub(r'\bBUILD\s*=\s*58\b','BUILD=59',text)
 text=text.replace('pass:49,build:58','pass:50,build:59').replace('build:58,','build:59,')
 p.write_text(text,encoding='utf-8')

# Current-facing site text and links. Preserve historical per-pass README files.
for p in SITE.rglob('*'):
 if not p.is_file() or p.name.startswith('PASS-') or p.suffix.lower() not in {'.html','.txt','.md','.xml','.js'}: continue
 try:text=p.read_text(encoding='utf-8')
 except UnicodeDecodeError:continue
 text=text.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace('REBORN-PASS-49-AUDIO-ACCESS-RECOVERY-Standalone.zip',STANDALONE)
 text=text.replace('Pass 49 · Build 058 · Audio, Accessibility & Recovery','Pass 50 · Build 059 · Ambience, Stories & Offline')
 text=text.replace('CURRENT · BUILD 058 · AUDIO, ACCESSIBILITY & RECOVERY','CURRENT · BUILD 059 · AMBIENCE, STORIES & OFFLINE')
 p.write_text(text,encoding='utf-8')

config={'project':'99½ REBORN','runtime':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'prefix':PREFIX,'sourceWebsite':'src/website','standaloneSource':'src/website/play','determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'}}
write_json(W/'release-config.json',config)
pkg=json.loads((W/'package.json').read_text())
pkg.update({'name':'reborn-pass-50-ambience-content-offline','version':'0.56.0','description':'99½ REBORN Pass 50 / Build 059 local release workspace'})
base='node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && node tests/acceptance-drive.test.cjs && node tests/photo-mode.test.cjs && node tests/player-flow.test.cjs && node tests/save-lifecycle.test.cjs && node tests/content-controls.test.cjs && node tests/pass49-systems.test.cjs && node tests/pass50-systems.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/acceptance-drive-browser.py && python tests/photo-mode-browser.py && python tests/player-flow-browser.py && python tests/content-controls-browser.py && python tests/pass49-browser.py && python tests/pass50-browser.py && python tests/graphics-recovery.py'
pkg['scripts'].update({'test':base,'test:pass50':'node tests/pass50-systems.test.cjs && python tests/pass50-browser.py','build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-50-RELEASE','validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-50-RELEASE'})
write_json(W/'package.json',pkg)

# Exact release metadata.
for rel in ('release.json','play/release.json'):
 p=SITE/rel;d=json.loads(p.read_text())
 d.update({
  'game':RUNTIME,'runtime':RUNTIME,'version':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'title':TITLE,'releaseDate':'2026-10-18','standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,
  'launchCheck':'shiproom-browser-preflight-v15-build059',
  'packageSource':'Pass 50 applies four bounded production systems to the exact Pass 49 / Build 058 source: world-aware final ambience, complete passenger/Echo narrative projection, a visitor-first responsive memorial site, and a generated hash-verified complete offline shell with explicit repair and previous-generation fallback. No Git commit is claimed for this local artifact.',
  'gaReadinessStatus':'pre-RC; F03, G04, H05 and I04 are engineering-complete. F04/G05/I05/A05 remain next engineering work. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence; automated tests do not infer those approvals.',
  'sourceBaseline':BASELINE,'completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,
  'audioProvenanceContract':'reborn-audio-provenance-contract-v2','ambienceMixContract':'reborn-ambience-mix-contract-v1','retainedContentContract':'reborn-retained-content-contract-v3','offlineShellContract':'reborn-offline-shell-manifest-v1',
  'audioPolicy':'Original local procedural Web Audio only; 27 continuous vehicle and world layers, 13 event cues, deterministic voice/event ducking, zero third-party audio files, and no claim of an exact Buttercup engine recording.',
  'offlineShellPolicy':'A generated complete-shell manifest pins every packaged game file by SHA-256, byte count and type. Installation is staged and atomic, explicit repair never mutates saves, all-tabs-idle activation is required, and one previous generation is retained as fallback.',
  'tributeSitePolicy':'The memorial, play path, plain-language project explanation, accessibility, privacy and download lead the site. Engineering tools remain available in a bounded disclosure; desktop width and mobile containment are both preserved.',
  'artifacts':{'fullWebsite':f'{PREFIX}-FULL-WEBSITE.zip','standalone':STANDALONE,'verification':f'{PREFIX}-VERIFICATION.json','evidence':f'{PREFIX}-TEST-EVIDENCE.zip','checksums':f'{PREFIX}-SHA256SUMS.txt','readme':f'{PREFIX}-README.txt'}
 })
 ws=d.setdefault('workOrderStatus',{})
 ws.update({'F03':'engineering-complete-world-aware-ambience-final-mix','G04':'engineering-complete-three-passenger-stories-and-six-two-era-echo-anchors','H05':'engineering-complete-visitor-first-responsive-tribute-site','I04':'engineering-complete-generated-complete-shell-atomic-install-explicit-repair-and-rollback'})
 rc=d.setdefault('runtimeContracts',{})
 rc['audioProvenance']={'contractSchema':'reborn-audio-provenance-contract-v2','architecture':'local-procedural-web-audio','continuousLayers':27,'eventCues':13,'externalAudioFiles':0,'noiseGenerator':'mulberry32-filtered-noise-v1','deterministic':True,'exactCarRecordingClaim':False,'productionMix':'reborn-vehicle-mix-v1'}
 rc['ambience']={'contractSchema':'reborn-ambience-mix-contract-v1','layers':8,'buses':4,'worlds':['north-berwick','blackwater'],'weather':['clear','overcast','rain','snow'],'voicePriorityDucking':True,'eventPriorityDucking':True,'physicalAudioApproval':'pending'}
 rc['retainedContent']={'contractSchema':'reborn-retained-content-contract-v3','passengerStories':3,'echoAnchors':6,'echoEras':['present','memory'],'echoChoices':['place','feeling','quiet'],'freshAndUpgradedSaveProjection':True,'externalPlaytestApproval':'pending'}
 rc['offlineShell']={'manifestSchema':'reborn-offline-shell-manifest-v1','assetHashes':'SHA-256','atomicInstallation':True,'explicitRepair':True,'previousGenerationFallback':True,'allTabsIdleActivation':True,'saveMutation':False,'physicalOfflineRepairQualification':'pending'}
 rc['tributeSite']={'visitorFirst':True,'desktopWidth':'92vw bounded','mobileNavigation':'aria-hidden + inert + focus trap','textZoomTest':'200%','reducedMotionTest':True}
 d.setdefault('testing',{}).update({'pass50Systems':'78 deterministic Node assertions cover ambience, narrative projection, complete-shell integrity and tribute-site source contracts.','pass50Browser':'19 Chromium checks execute the exact production game and visitor site, including live ambience, upgraded narrative projection, asset hash verification, four responsive viewports, 200% text, reduced motion and focus-managed navigation.','offlineBoundary':'The isolated packaged-file harness cannot claim persistent service-worker installation or a physical offline reboot. It validates the exact manifest, verifier, repair plan and production client while leaving physical offline/update/repair qualification pending.'})
 write_json(p,d)

# Current release documentation.
start=f'''99½ REBORN — Pass 50 / Build 059\nRuntime: {RUNTIME}\nRelease: {TITLE}\n\nCompleted in this pass\n- F03: eight world-aware ambience layers now respond to North Berwick/Blackwater region, road, weather, time, activity and Echo state; final vehicle/world/event/voice bus ducking is deterministic and bounded.\n- G04: all three passenger stories and all six Echo anchors project from the real production directors into the bounded local completion ledger, including upgraded-save sanitation, interruption handling and duplicate-event rejection.\n- H05: the memorial and play invitation lead a full-width but bounded responsive tribute site; plain-language project, privacy, accessibility and download paths are primary while engineering tools remain available in a disclosure.\n- I04: the complete static game shell is generated from the packaged source and pinned by SHA-256, size and type; installation is staged/atomic, repair is explicit, one previous generation is retained, and saves are never reset.\n\nRetained\n- Exact reviewed MkIV shell, fixed 120 Hz simulation, route captures, Photo Mode, save ownership, load recovery, graphics recovery and all prior content.\n- Static front-end-only, local-first architecture. No account, ads, telemetry, payments, microtransactions, backend or mandatory cloud save.\n\nStill open\n- F04/G05/I05/A05 and later engineering work.\n- C06/D04/E03/E04 owner and physical-device acceptance.\n'''
(PLAY/'START-HERE.txt').write_text(start,encoding='utf-8')
readme=start+'''\nEvidence boundaries\n- Browser automation proves deterministic production behavior and negative cases, not physical speaker/headphone fidelity, persistent service-worker installation after a real reboot, phone thermals, battery behavior or owner approval.\n- Direct local-HTTP navigation may be blocked by the test environment; exact packaged-file execution is recorded separately.\n'''
(SITE/'PASS-50-AMBIENCE-CONTENT-OFFLINE-README.txt').write_text(readme,encoding='utf-8')
(SITE/'release-notes.txt').write_text(readme,encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN Pass 50 / Build 059 deployment\n\nUpload the complete contents of the full website ZIP to a static host.\nThe game remains front-end-only and local-first. No backend is required.\nCurrent standalone download: /downloads/{STANDALONE}\nCurrent runtime: {RUNTIME}\n\nDo not replace player storage to repair a deployment. The /play/ worker stages and verifies a complete shell, activates only when tabs are idle, and retains one previous generation.\n''',encoding='utf-8')

# New work-order proof pages.
def page(title,kicker,heading,lead,items,links,notes=()):
 lis=''.join(f'<li>{x}</li>' for x in items);buttons=''.join(f'<a class="secondary-button" href="{href}">{label}</a>' for label,href in links);warnings=''.join(f'<p class="warn">{x}</p>' for x in notes)
 return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} — 99½ REBORN</title><link rel="stylesheet" href="/styles.css?v={CACHE}"><style>.proof{{padding:72px 0 48px}}.proof-grid{{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(280px,.75fr);gap:28px}}.proof-card{{border:1px solid rgba(255,255,255,.14);background:rgba(7,15,20,.76);padding:22px;border-radius:14px}}.proof-card li{{margin:.7rem 0;line-height:1.55}}.warn{{border-left:4px solid #e3b65f;padding:12px 14px;background:rgba(227,182,95,.09)}}@media(max-width:760px){{.proof-grid{{grid-template-columns:1fr}}}}</style></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>{title.upper()}</small></span></a><nav aria-label="Primary"><a href="/play/?build={CACHE}">Play</a><a href="/#tribute">Memorial</a><a href="/accessibility/">Accessibility</a><a href="/privacy/">Privacy</a></nav></header><main class="page-width proof" id="main"><div class="proof-grid"><section><p class="eyebrow">{kicker}</p><h1>{heading}</h1><p class="lead">{lead}</p><div class="hero-actions"><a class="button" href="/play/?build={CACHE}">Open the game ↗</a>{buttons}<a class="secondary-button" download href="/downloads/{STANDALONE}">Standalone ZIP ↓</a></div>{warnings}</section><aside class="proof-card"><h2>Build 059 proof</h2><ul>{lis}</ul></aside></div></main><footer class="site-footer"><div class="footer-bottom"><div><p>In loving memory — Buttercup, Justin Tahai's 1999.5 MkIV</p><small>Pass 50 · Build 059 · {title}</small></div><nav aria-label="Footer"><a href="/credits/">Credits</a><a href="/roadmap/">Roadmap</a></nav></div></footer><script src="/site.js?v={CACHE}"></script></body></html>'''

(SITE/'ambience').mkdir(exist_ok=True);write_json(SITE/'ambience/ambience-manifest.json',{'schema':'reborn-ambience-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/ambience-mix-contract.json','layers':8,'worlds':['north-berwick','blackwater'],'physicalAudioApproval':'pending','networkRequired':False})
(SITE/'ambience/index.html').write_text(page('World Ambience','PASS 50 · BUILD 059 · F03','The road sounds like a place.<br><em>The memory stays local.</em>','Town, rural, river, harbor, industrial, night, rain, snow and memory behavior now follows the actual production world state.',['Eight bounded world ambience layers','North Berwick and Blackwater region logic','Weather and time-of-day transitions','Voice and event priority ducking','No downloaded audio files'],[('Ambience contract ↗','/play/contracts/ambience-mix-contract.json'),('Audio provenance ↗','/audio-provenance/')],['Physical speaker/headphone review and exact-car audio authenticity remain pending.']),encoding='utf-8')
(SITE/'offline-shell').mkdir(exist_ok=True);write_json(SITE/'offline-shell/offline-shell-manifest.json',{'schema':'reborn-offline-shell-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'manifest':'/play/shell-manifest.json','hash':'SHA-256','atomicInstallation':True,'explicitRepair':True,'previousGenerationFallback':True,'saveMutation':False,'physicalOfflineQualification':'pending'})
(SITE/'offline-shell/index.html').write_text(page('Offline Shell','PASS 50 · BUILD 059 · I04','Repair the game.<br><em>Never reset the memory.</em>','The complete packaged game shell is generated from source, pinned by hash and installed as one verified generation.',['Complete generated shell inventory','SHA-256, byte-count and content-type checks','Staged atomic installation','Explicit repair only','One previous generation retained','No save mutation'],[('Shell manifest ↗','/play/shell-manifest.json'),('Recovery tools ↗','/repair/')],['Persistent offline reboot/update qualification on physical browsers remains pending.']),encoding='utf-8')

# Update existing content/audio proof pages to current scope.
write_json(SITE/'audio-provenance/audio-provenance-manifest.json',{'schema':'reborn-audio-provenance-page-v3','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contracts':['/play/contracts/audio-provenance-contract.json','/play/contracts/ambience-mix-contract.json'],'continuousLayers':27,'eventCues':13,'ambienceLayers':8,'externalAudioFiles':0,'networkRequired':False})
write_json(SITE/'content-completion/retained-content-manifest.json',{'schema':'reborn-retained-content-page-v3','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/retained-content-contract.json','storyChapters':4,'standaloneActivities':3,'passengerStories':3,'echoAnchors':6,'townCatalogCount':31,'externalApproval':'pending'})

# Manifest/web routing and public metadata.
manifest=json.loads((PLAY/'manifest.webmanifest').read_text());manifest.update({'name':'99½ REBORN — Build 059 Ambience, Stories & Offline','short_name':'REBORN 059','description':'A local-first Buttercup MkIV tribute game with world-aware ambience, complete passenger/Echo progression and a verified complete offline shell.','start_url':'./?build='+CACHE});write_json(PLAY/'manifest.webmanifest',manifest)
redirects=(SITE/'_redirects').read_text();redirects=re.sub(r'/downloads/REBORN-PASS-[^\s]+-Standalone\.zip',f'/downloads/{STANDALONE}',redirects);(SITE/'_redirects').write_text(redirects,encoding='utf-8')
kp=SITE/'accessibility/keyboard-map.json';kd=json.loads(kp.read_text());kd['version']=RUNTIME;write_json(kp,kd)

# Remove the stale Build 044 marketing card from the memorial's open-source section.
home=(SITE/'index.html').read_text();home=re.sub(r'<article class="feature-card"><span class="card-kicker">Build 044</span>.*?</article>','',home,flags=re.S);(SITE/'index.html').write_text(home,encoding='utf-8')

# Roadmap now reflects the actual current release.
history=json.loads((SITE/'roadmap/build-history.json').read_text());history['version']=RUNTIME;history['build']='059';history['history']=[x for x in history.get('history',[]) if x.get('build')!='059'];history['history'].insert(0,{'build':'059','pass':50,'name':TITLE,'notes':'F03/G04/H05/I04 engineering completion: world-aware final ambience, three passenger stories and six two-era Echo anchors in the retained ledger, visitor-first responsive tribute site, and generated hash-verified complete-shell offline installation/repair. Owner and physical-device gates remain open.'});write_json(SITE/'roadmap/build-history.json',history)
road=json.loads((SITE/'roadmap/roadmap-manifest.json').read_text());road.update({'version':RUNTIME,'build':BUILD,'pass':PASS,'status':'pre-RC','currentRelease':{'label':'Build 059 — '+TITLE,'summary':'World-aware ambience, complete passenger/Echo progression, visitor-first memorial navigation and a generated hash-verified complete offline shell close F03, G04, H05 and I04.'},'currentBuild':{'build':BUILD,'pass':PASS,'label':'Build 059 — '+TITLE},'current':{'label':'Build 059 — '+TITLE,'summary':'F03/G04/H05/I04 are engineering-complete; owner and physical-device gates remain open.'},'nextCandidates':['F04 — audio lifecycle hardening','G05 — workshop, memory, ghost and replay lifecycle','I05 — safe activation, rollback and privacy controls','A05 — incremental source extraction']});write_json(SITE/'roadmap/roadmap-manifest.json',road)
(SITE/'roadmap/roadmap.md').write_text(f'''# 99½ REBORN Roadmap — Build 059\n\nThis roadmap is a public planning aid, not a release promise or storefront certification claim.\n\n## Current release\n\nPass 50 / Build 059 closes F03, G04, H05 and I04: world-aware ambience, all three passenger stories and six Echo anchors in the retained completion ledger, a visitor-first responsive memorial site, and a generated complete-shell offline install/repair path that preserves saves.\n\n## Next dependency-ready work\n\n1. F04 — audio lifecycle hardening.\n2. G05 — workshop, memory, ghost and replay lifecycle.\n3. I05 — safe activation, rollback and privacy controls.\n4. A05 — incremental extraction of the remaining monolithic runtime without a rewrite.\n\n## Still requires Justin and physical devices\n\nC06, D04, E03 and E04 remain open for Buttercup visual approval, the real route drive, driving-feel approval, and physical keyboard/controller/touch evidence.\n\nNo account, ads, microtransactions, telemetry endpoint, backend or mandatory cloud save is introduced by this package.\n''',encoding='utf-8')

# Add current public pages to sitemap if absent.
sitemap=(SITE/'sitemap.xml').read_text();insert=''.join(f'<url><loc>https://reborn.tahai.net/{slug}/</loc></url>' for slug in ['ambience','offline-shell','content-completion','audio-provenance'])
if 'https://reborn.tahai.net/ambience/' not in sitemap:sitemap=sitemap.replace('</urlset>',insert+'</urlset>')
(SITE/'sitemap.xml').write_text(sitemap,encoding='utf-8')

# Continuation state required by the master plan.
write_json(W/'GA_STATUS.json',{'schema':'reborn-ga-status-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'pre-RC','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'humanAndDeviceGates':{'C06':'pending','D04':'pending','E03':'pending','E04':'pending'},'rollbackBaseline':BASELINE,'releaseClaimsNotMade':['RC','GA','owner approval','physical-device certification','deployment','storefront approval']})
(W/'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 50 / Build 059 — `{RUNTIME}`.\n\nCompleted this pass: F03, G04, H05, I04.\n\nNext dependency-ready work: F04, G05, I05, A05.\n\nHuman/device gates still open: C06, D04, E03, E04.\n\nRollback input: exact Pass 49 six-artifact package described in `baseline/pass49-package-manifest.json`.\n\nDo not replace this workspace with an older GitHub branch. Build website and standalone deterministically from `src/website` and `src/website/play`.\n''',encoding='utf-8')
(W/'README.md').write_text(f'''# 99½ REBORN Pass 50 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 50 / Build 059. It retains the exact Pass 49 package as rollback input, builds the website and standalone game deterministically, and ships tests/evidence with the exact release bytes.\n\n- `python tools/finalize_source.py` — regenerate source identity and the complete offline shell manifest.\n- `npm test` — run the complete gate.\n- `npm run build` — build the six deterministic release artifacts.\n- `npm run validate` — validate the exact release bytes.\n''',encoding='utf-8')
print('Pass 50 metadata refreshed.')
