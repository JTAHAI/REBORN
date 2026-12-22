#!/usr/bin/env python3
from __future__ import annotations
import json,re
from pathlib import Path
W=Path(__file__).resolve().parents[1]
SITE=W/'src/website'; PLAY=SITE/'play'
OLD_RUNTIME='0.56.0-ambience-content-offline-p059'; RUNTIME='0.57.0-lifecycle-privacy-p060'
OLD_CACHE='f50ambience59'; CACHE='f51lifecycle60'
PASS=51; BUILD=60
PREFIX='REBORN-PASS-51-LIFECYCLE-PRIVACY'; STANDALONE=f'{PREFIX}-Standalone.zip'
OLD_STANDALONE='REBORN-PASS-50-AMBIENCE-CONTENT-OFFLINE-Standalone.zip'
TITLE='Lifecycle, Replay & Privacy'
COMPLETED=['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05']
THIS=['F04','G05','I05']; ADVANCED=['A05','D04','C06','E03','E04']; NEXT=['A05','G06','A06']
BASELINE={
 'runtime':OLD_RUNTIME,'pass':50,'build':59,
 'fullWebsiteFilename':'REBORN-PASS-50-AMBIENCE-CONTENT-OFFLINE-FULL-WEBSITE.zip',
 'fullWebsiteSha256':'0503b4354e57090437054f5a3951b3c0ac59ce5739321bd2ab30e36a5956d677',
 'standaloneSha256':'7329ef15488507982c56c8bc6be1d7c29a6efbff053cdd113931e4a4ac6eb3a8',
 'evidenceSha256':'c1b32405af4ecff1e3a8939824b1604b55f55c608d2b121fcb0058ea6499aa65',
 'verificationSha256':'7b79534e4206d1d1e56705883941531f37c7ba8f439cd75105be62e47dba12d7',
 'playIndexSha256':'00af6554a1877f130355d7634a9950eae39b21e74b035dc4d0a81af47b9b8341',
 'sourceTreeSha256':'283f5431a75bc4620748b708c98605ab49268555fd07a4f9e484aafd9587f945',
 'note':'Hashes identify the exact Pass 50 package used as the Pass 51 source baseline.'
}
def write_json(path,obj):
 path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
def update_json_identity(value,path=()):
 if isinstance(value,dict):
  out={k:update_json_identity(v,path+(k,)) for k,v in value.items()}
  protected='sourceBaseline' in path or 'baseline' in path or path and str(path[-1]).lower().startswith('previous')
  if not protected and out.get('runtime')==OLD_RUNTIME:
   out['runtime']=RUNTIME
   if 'pass' in out:out['pass']=PASS
   if 'build' in out:out['build']=BUILD
  if not protected and out.get('version')==OLD_RUNTIME:out['version']=RUNTIME
  if not protected and out.get('cacheTag')==OLD_CACHE:out['cacheTag']=CACHE
  return out
 if isinstance(value,list):return [update_json_identity(v,path) for v in value]
 if isinstance(value,str):
  protected='sourceBaseline' in path or 'baseline' in path or (path and str(path[-1]).lower().startswith('previous'))
  return value if protected else value.replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE).replace(OLD_RUNTIME,RUNTIME)
 return value

# Update machine-readable current identities, while preserving nested baselines.
for p in SITE.rglob('*'):
 if not p.is_file() or p.name in {'release-source.json','shell-manifest.json'} or p.suffix.lower() not in {'.json','.webmanifest'}:continue
 try:d=json.loads(p.read_text(encoding='utf-8'))
 except Exception:continue
 write_json(p,update_json_identity(d))

# Update current runtime modules and page imports.
for p in list(PLAY.glob('*.js'))+[PLAY/'index.html']:
 text=p.read_text(encoding='utf-8').replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
 text=re.sub(r'\bPASS\s*=\s*50\b','PASS=51',text)
 text=re.sub(r'\bBUILD\s*=\s*59\b','BUILD=60',text)
 text=text.replace('pass:50,build:59','pass:51,build:60').replace('Build 059','Build 060').replace('BUILD 059','BUILD 060')
 p.write_text(text,encoding='utf-8')

config={'project':'99½ REBORN','runtime':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'prefix':PREFIX,'sourceWebsite':'src/website','standaloneSource':'src/website/play','determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'}}
write_json(W/'release-config.json',config)
pkg=json.loads((W/'package.json').read_text())
pkg.update({'name':'reborn-pass-51-lifecycle-privacy','version':'0.57.0','description':'99½ REBORN Pass 51 / Build 060 local release workspace'})
base=pkg['scripts']['test']
if 'pass51-systems' not in base:base=base.replace('node tests/pass50-systems.test.cjs','node tests/pass50-systems.test.cjs && node tests/pass51-systems.test.cjs').replace('python tests/pass50-browser.py','python tests/pass50-browser.py && python tests/pass51-browser.py')
pkg['scripts'].update({'test':base,'test:pass51':'node tests/pass51-systems.test.cjs && python tests/pass51-browser.py','build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-51-RELEASE','validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-51-RELEASE'})
write_json(W/'package.json',pkg)

# Current release records.
for rel in ('release.json','play/release.json'):
 p=SITE/rel;d=json.loads(p.read_text())
 d.update({
  'game':RUNTIME,'runtime':RUNTIME,'version':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'title':TITLE,'releaseDate':'2026-10-19','standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,
  'launchCheck':'shiproom-browser-preflight-v16-build060',
  'packageSource':'Pass 51 applies three bounded production lifecycle systems to the exact Pass 50 / Build 059 source: one-context audio page lifecycle, workshop/memory/ghost/replay transition accounting, and local-only data export/deletion plus explicit cached-generation activation and rollback. Three low-risk runtime boundaries are extracted as modules; the remaining monolith is intentionally not declared fully extracted.',
  'gaReadinessStatus':'pre-RC; F04, G05 and I05 are engineering-complete. A05 is advanced but remains open. G06/A06 are next engineering work. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence.',
  'sourceBaseline':BASELINE,'completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,
  'audioLifecycleContract':'reborn-audio-lifecycle-contract-v1','experienceLifecycleContract':'reborn-experience-lifecycle-contract-v1','dataLifecycleContract':'reborn-data-lifecycle-contract-v1',
  'audioLifecyclePolicy':'A user gesture creates at most one AudioContext per page. Visibility, pagehide, bfcache, mute and interruption states are coordinated without blocking gameplay or creating automatic network audio.',
  'experienceLifecyclePolicy':'Workshop, Free Drive memory drafts, ghosts and replays remain inside the existing primary save. Replay begins paused and must restore the exact entry world capsule before completion is accepted.',
  'localDataPolicy':'Only enumerated app-owned keys are exported or deleted. Exports are manual and SHA-256 bound. Cache repair, activation, rollback and cache clearing are explicit and never use localStorage.clear or mutate saves.',
  'sourceExtractionPolicy':'A05 is advanced only: audio lifecycle, experience lifecycle and data lifecycle are separate versioned modules; the main production page remains and no rewrite or full extraction is claimed.',
  'artifacts':{'fullWebsite':f'{PREFIX}-FULL-WEBSITE.zip','standalone':STANDALONE,'verification':f'{PREFIX}-VERIFICATION.json','evidence':f'{PREFIX}-TEST-EVIDENCE.zip','checksums':f'{PREFIX}-SHA256SUMS.txt','readme':f'{PREFIX}-README.txt'}
 })
 ws=d.setdefault('workOrderStatus',{});ws.update({'F04':'engineering-complete-one-context-user-gesture-audio-page-lifecycle','G05':'engineering-complete-workshop-memory-ghost-replay-lifecycle-and-exact-world-return','I05':'engineering-complete-local-data-export-exact-delete-safe-activation-and-cached-generation-rollback','A05':'advanced-three-low-risk-lifecycle-boundaries-extracted-main-runtime-remains'})
 rc=d.setdefault('runtimeContracts',{});rc.update({
  'audioLifecycle':{'contractSchema':'reborn-audio-lifecycle-contract-v1','oneContextPerPage':True,'userGestureRequired':True,'hiddenAction':'suspend','bfcacheRestore':'resume-if-unlocked-enabled-visible','failureNonFatal':True,'physicalAudioApproval':'pending'},
  'experienceLifecycle':{'contractSchema':'reborn-experience-lifecycle-contract-v1','primarySaveKey':'995.reborn.save.v1','newTopLevelKey':False,'workshopStages':3,'memoryMaximum':5,'ghostReplayMutuallyExclusive':True,'replayStartsPaused':True,'exactWorldRestoreRequired':True,'externalPlaytestApproval':'pending'},
  'dataLifecycle':{'contractSchema':'reborn-data-lifecycle-contract-v1','localOnly':True,'manualExports':True,'integrity':'SHA-256','unknownOriginKeysExcluded':True,'localStorageClearForbidden':True,'explicitActivation':True,'allTabsIdleRequired':True,'rollbackSaveMutation':False,'physicalCrossTabQualification':'pending'},
  'sourceExtraction':{'status':'advanced-not-complete','modules':['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js'],'mainProductionPageRetained':True,'rewriteClaim':False}
 })
 write_json(p,d)

# Current visitor-facing home.
p=SITE/'index.html';h=p.read_text()
repls={
 'BUILD 059':'BUILD 060','AMBIENCE, STORIES &amp; OFFLINE':'LIFECYCLE, REPLAY &amp; PRIVACY','AMBIENCE, STORIES & OFFLINE':'LIFECYCLE, REPLAY & PRIVACY',
 'Pass 50 · Build 059 · Ambience, Stories &amp; Offline':'Pass 51 · Build 060 · Lifecycle, Replay &amp; Privacy',
 '/downloads/'+OLD_STANDALONE:'/downloads/'+STANDALONE,'?build='+OLD_CACHE:'?build='+CACHE,
 'World-aware ambience, complete passenger and Echo progression, a visitor-first memorial site, and a generated hash-verified offline shell. Saves remain local.':'One-context audio lifecycle, exact memory/replay return, and player-controlled local data plus cached-build rollback. Saves remain local.',
 'The town has a voice.<br/><em>The whole drive works offline.</em>':'The drive remembers safely.<br/><em>You control every local byte.</em>',
 'CURRENT · BUILD 059 · AMBIENCE, STORIES &amp; OFFLINE':'CURRENT · BUILD 060 · LIFECYCLE, REPLAY &amp; PRIVACY'
}
for a,b in repls.items():h=h.replace(a,b)
# Replace four current feature cards with Pass 51 summary, preserving structure.
start=h.find('<div class="feature-grid">',h.find('id="current-build"'));end=h.find('</div>\n<div class="build-actions',start)
if start!=-1 and end!=-1:
 cards='''<div class="feature-grid">
<article class="feature-card" data-reveal=""><span class="feature-index">01</span><h3>Audio that owns its lifecycle</h3><p>One user-gesture-created context responds to visibility, page suspension, bfcache restore, mute and interruption without duplicating the audio graph.</p><small>Failure is nonfatal; no downloaded audio or microphone access.</small></article>
<article class="feature-card" data-reveal=""><span class="feature-index">02</span><h3>Memories return you exactly</h3><p>Workshop sessions, Free Drive drafts, ghosts and cinematic replays now have explicit states. Replay begins paused and verifies the exact world-transition capsule on exit.</p><small>Existing primary save preserved; no new top-level save key.</small></article>
<article class="feature-card" data-reveal=""><span class="feature-index">03</span><h3>Player-controlled local data</h3><p>Export only app-owned records, delete one local group with an exact phrase, clear offline files separately, or select a cached previous build without touching saves.</p><small>Manual SHA-256-bound exports · no telemetry, account or cloud save.</small></article>
<article class="feature-card" data-reveal=""><span class="feature-index">04</span><h3>Bounded source extraction</h3><p>Audio, experience and data lifecycle ownership now live in separate versioned modules. The remaining production page is retained; no full rewrite is claimed.</p><small>A05 advanced, not closed.</small></article>'''
 h=h[:start]+cards+h[end:]
p.write_text(h,encoding='utf-8')

# Accurate privacy page and inventory.
privacy='''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>99½ REBORN — Local Data & Privacy</title><meta name="description" content="Local-only storage, export, deletion, offline-cache and rollback controls for 99½ REBORN Build 060."><meta name="theme-color" content="#0c1114"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/styles.css?v=f51lifecycle60"><style>.privacy-hero{padding:clamp(2.4rem,7vw,6rem) 0 2rem}.privacy-grid{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(280px,.95fr);gap:clamp(1rem,4vw,2.2rem);align-items:start}.privacy-card{border:1px solid rgba(255,255,255,.14);background:linear-gradient(160deg,rgba(255,255,255,.08),rgba(255,255,255,.025));border-radius:1.25rem;padding:clamp(1rem,3vw,1.4rem);margin-bottom:1rem;overflow-wrap:anywhere}.privacy-card h1{font-size:clamp(2.4rem,8vw,6.3rem);line-height:.92}.privacy-list{display:grid;gap:.7rem;margin:1rem 0;padding:0;list-style:none}.privacy-list li{padding:.78rem .9rem;border-radius:.85rem;border:1px solid rgba(255,255,255,.11);background:rgba(0,0,0,.16)}.inventory{width:100%;border-collapse:collapse}.inventory th,.inventory td{border:1px solid rgba(255,255,255,.13);padding:.7rem;text-align:left;vertical-align:top}.inventory th{color:#8bdec9}@media(max-width:760px){.privacy-grid{grid-template-columns:1fr}.inventory{font-size:.86rem;display:block;overflow:auto}}</style></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>LOCAL DATA</small></span></a><nav aria-label="Primary"><a href="/play/?build=f51lifecycle60">Play</a><a href="/local-data/">Data controls</a><a href="/offline-shell/">Offline shell</a><a href="/roadmap/">Roadmap</a></nav></header><main class="page-width" id="main"><section class="privacy-hero"><div class="privacy-grid"><div class="privacy-card"><p class="eyebrow">PASS 51 · BUILD 060</p><h1>Local first.<br><em>Player controlled.</em></h1><p class="lead">99½ REBORN has no account, telemetry, analytics SDK, ad SDK, payment system, hosted feedback database or mandatory cloud save. Game progress and acceptance records stay in browser storage until you deliberately export or delete them.</p><div class="hero-actions"><a class="button" href="/play/?build=f51lifecycle60">Open the game ↗</a><a class="secondary-button" href="/privacy/data-inventory.json">Data inventory JSON ↗</a></div></div><aside class="privacy-card"><h2>Build 060 controls</h2><ul class="privacy-list"><li>Export only enumerated REBORN-owned keys in a SHA-256-bound JSON file.</li><li>Delete progress, acceptance, or temporary records separately using an exact confirmation phrase.</li><li>Clear offline Cache Storage without deleting saves.</li><li>Select a cached previous build only after every open game tab reports an idle state.</li><li>Return to the current cached build explicitly.</li></ul></aside></div></section><section class="privacy-card"><h2>Storage inventory</h2><table class="inventory"><tr><th>Group</th><th>Purpose</th><th>Automatic upload?</th></tr><tr><td>Progress</td><td>Primary save, story, confirmed resume checkpoint, vertical drive and pre-restore recovery copy.</td><td>No.</td></tr><tr><td>Acceptance</td><td>Local owner/device evidence and imported exact-runtime acceptance records.</td><td>No.</td></tr><tr><td>Temporary</td><td>One-writer lease and explicit session-export records.</td><td>No.</td></tr><tr><td>Cache Storage</td><td>Current and one previous verified static game generation plus a small active-generation control record.</td><td>No. Cache fetches only the static files needed to run the game.</td></tr></table></section><section class="privacy-card"><h2>Deletion and rollback boundaries</h2><p>The game never calls <code>localStorage.clear()</code>. It removes only selected, documented REBORN keys. Cache deletion is a separate explicit operation. Activation and rollback never write or delete save records, and no active driving tab is reloaded automatically.</p><p><strong>Physical cross-tab/browser qualification remains pending.</strong> The policies and destructive unit/browser cases are tested, but Build 060 does not claim that every browser and device has completed real multi-tab activation testing.</p></section></main><footer class="site-footer"><div class="footer-bottom"><div><p>In loving memory — Buttercup, Justin Tahai's 99.5 mkIV</p><small>Build 060 · Pass 51 · Lifecycle, Replay & Privacy</small></div><nav aria-label="Footer"><a href="/credits/">Credits</a><a href="/accessibility/">Accessibility</a><a href="/compatibility/">Compatibility</a></nav></div></footer><script src="/site.js?v=f51lifecycle60"></script></body></html>'''
(SITE/'privacy/index.html').write_text(privacy,encoding='utf-8')
write_json(SITE/'privacy/data-inventory.json',{'version':RUNTIME,'schema':'reborn-public-data-inventory-v2','localOnly':True,'automaticUpload':False,'ownedStorage':json.loads((PLAY/'contracts/data-lifecycle-contract.json').read_text())['ownedStorage'],'cacheStorage':{'purpose':'verified static game generations and active-generation pointer','maximumRetainedGenerations':2,'saveMutation':False,'clearSeparateFromSaveDeletion':True},'manualExports':{'schema':'reborn-local-data-export-v1','integrity':'SHA-256','maximumBytes':4194304},'notes':['No account, telemetry, analytics, ads, payment, hosted feedback or mandatory cloud save.','Unknown origin keys are excluded from REBORN export and deletion operations.','Physical cross-tab activation and rollback qualification remains pending.']})
write_json(SITE/'privacy/privacy-manifest.json',{'version':RUNTIME,'build':60,'pass':51,'kit':'privacy-and-local-data','routes':['/privacy/','/local-data/','/privacy/privacy-manifest.json','/privacy/data-inventory.json'],'claims':{'noAccountRequired':True,'noTelemetry':True,'noAnalyticsSdk':True,'noCloudSave':True,'noAds':True,'noMicrotransactions':True,'manualExportsOnly':True,'exactOwnedKeysOnly':True,'localStorageClearForbidden':True,'cacheAndSaveDeletionSeparated':True,'notLegalAdvice':True},'contract':'reborn-data-lifecycle-contract-v1'})

# New current-facing lifecycle pages.
def lifecycle_page(slug,eyebrow,title,lead,items,manifest):
 folder=SITE/slug;folder.mkdir(parents=True,exist_ok=True)
 body=''.join(f'<article class="feature-card"><h3>{h}</h3><p>{p}</p></article>' for h,p in items)
 html=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>99½ REBORN — {title}</title><meta name="description" content="{lead}"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/styles.css?v={CACHE}"></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>BUILD 060</small></span></a><nav aria-label="Primary"><a href="/play/?build={CACHE}">Play</a><a href="/privacy/">Privacy</a><a href="/roadmap/">Roadmap</a></nav></header><main class="page-width" id="main"><section class="current-build"><div class="current-build-head"><div><p class="eyebrow">{eyebrow}</p><h1>{title}</h1><p class="lead">{lead}</p></div></div><div class="feature-grid">{body}</div><div class="build-actions"><a class="button" href="/play/?build={CACHE}">Open Build 060 ↗</a><a class="secondary-button" href="./{slug}-manifest.json">Machine-readable contract ↗</a></div></section></main><footer class="site-footer"><div class="footer-bottom"><p>In loving memory — Buttercup, Justin Tahai's 99.5 mkIV</p></div></footer><script src="/site.js?v={CACHE}"></script></body></html>'''
 (folder/'index.html').write_text(html,encoding='utf-8');write_json(folder/f'{slug}-manifest.json',manifest)
lifecycle_page('audio-lifecycle','F04 / AUDIO LIFECYCLE','One context. Deliberate sound.','Build 060 coordinates Web Audio through user gesture, app state, page visibility, bfcache and interruption recovery without making audio a gameplay dependency.',[('Gesture-owned startup','No AudioContext is created before a user gesture, and concurrent starts share one pending graph.'),('Page lifecycle','Hidden and pagehide states suspend; visible bfcache restore resumes only when previously unlocked and enabled.'),('Failure is nonfatal','Unavailable or interrupted audio is reported and bounded recovery remains explicit.')],{'schema':'reborn-audio-lifecycle-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/audio-lifecycle-contract.json','physicalAudioApproval':'pending'})
lifecycle_page('experience-lifecycle','G05 / EXPERIENCE LIFECYCLE','Every memory returns home.','Workshop, Drive Memory, ghost and replay paths now have explicit versioned lifecycle accounting bound to the existing primary save.',[('Workshop continuity','Reentry and close never erase completion; no mechanical state is invented.'),('Drive Memory continuity','Draft interruption, pause, resume, finish and deletion are explicit.'),('Exact replay return','Replay starts paused and must return to the exact entry world-transition digest.')],{'schema':'reborn-experience-lifecycle-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/experience-lifecycle-contract.json','externalPlaytestApproval':'pending'})
lifecycle_page('local-data','I05 / LOCAL DATA','Export, delete, repair and roll back—separately.','Build 060 exposes exact app-owned data inventory, manual integrity-bound export, group-scoped deletion and explicit cached-generation controls.',[('Owned keys only','Unknown origin keys are never exported or deleted.'),('Separate cache controls','Offline files can be cleared without touching progress or acceptance evidence.'),('Idle-only generation switch','Activation and rollback require explicit action and every client to report safe.')],{'schema':'reborn-local-data-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/data-lifecycle-contract.json','physicalCrossTabQualification':'pending'})

# Roadmap and history.
history=json.loads((SITE/'roadmap/build-history.json').read_text());history['version']=RUNTIME;history['build']='060';entry={'build':'060','pass':51,'name':TITLE,'notes':'F04/G05/I05 engineering completion: one-context gesture-owned audio lifecycle, explicit workshop/memory/ghost/replay state with exact replay world return, and local-only owned-key export/deletion plus idle-only cached-generation activation/rollback. A05 advances through three extracted lifecycle modules but remains open.'};history['history']=[entry]+[x for x in history.get('history',[]) if str(x.get('build')) not in {'060','Build 060'}];write_json(SITE/'roadmap/build-history.json',history)
road=json.loads((SITE/'roadmap/roadmap-manifest.json').read_text());road.update({'version':RUNTIME,'build':BUILD,'pass':PASS,'currentRelease':{'label':'Build 060 — Lifecycle, Replay & Privacy','summary':'F04/G05/I05 are engineering-complete; A05 advances through three extracted lifecycle modules and remains open.'},'nextCandidates':['A05 — continue incremental source extraction','G06 — prove full retained-content completion from fresh and upgraded saves','A06 — make release metadata and hosting behavior accurate'],'currentBuild':{'build':BUILD,'pass':PASS,'label':'Build 060 — Lifecycle, Replay & Privacy'},'current':{'label':'Build 060 — Lifecycle, Replay & Privacy','summary':'F04/G05/I05 are engineering-complete; owner and physical-device gates remain open.'}});write_json(SITE/'roadmap/roadmap-manifest.json',road)

# Current text records.
(SITE/'PASS-51-LIFECYCLE-PRIVACY-README.txt').write_text(f'''99½ REBORN — PASS 51 / BUILD 060\n{TITLE}\nRuntime: {RUNTIME}\n\nF04: one user-gesture-owned AudioContext, page visibility/bfcache/interruption handling and nonfatal bounded recovery.\nG05: explicit Workshop, Drive Memory draft, ghost and replay lifecycle with exact world-transition restoration.\nI05: app-owned local-data inventory, manual SHA-256 export, exact group deletion, idle-only cached generation activation/rollback and separate offline cache clearing.\nA05: advanced only. Three lifecycle boundaries are separate modules; the main runtime remains and no complete extraction or rewrite is claimed.\n\nNo account, backend, telemetry, ads, payments, microtransactions or mandatory cloud save is introduced. Owner and physical-device acceptance remain pending.\n''',encoding='utf-8')
(SITE/'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 51 / Build 060 — {TITLE}\n\n- Gesture-owned, one-context audio page lifecycle.\n- Explicit workshop, memory, ghost and replay lifecycle with exact world return.\n- Manual integrity-bound export of only app-owned local data.\n- Exact group deletion; no localStorage.clear().\n- Explicit idle-only cached-build activation, rollback, current return and cache-only clearing.\n- Three bounded lifecycle modules extracted; A05 remains open.\n\nHuman/device gates C06, D04, E03 and E04 remain pending.\n''',encoding='utf-8')
(PLAY/'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 060\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full offline/service-worker behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 51: audio page lifecycle, explicit workshop/memory/ghost/replay lifecycle, manual app-owned data export/deletion, and explicit cached-generation rollback controls.\n\nNo owner approval, physical-device qualification, deployment or GA status is claimed.\n''',encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 060 static deployment\n\nDeploy the contents of this full website package as static files. Preserve JavaScript, JSON, WebManifest, GLB and service-worker MIME types. Do not route missing asset requests to HTML. Keep /play/sw.js scoped to /play/.\n\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nActivation and rollback are explicit and idle-only. Cache repair and cache clearing never reset saves.\n''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 51 / Build 060\nRuntime: {RUNTIME}\nSource baseline: exact Pass 50 full website SHA-256 {BASELINE['fullWebsiteSha256']}\n\nNew source modules:\n- play/audio-lifecycle.js\n- play/experience-lifecycle.js\n- play/data-lifecycle.js\n\nCorresponding JSON contracts are packaged under play/contracts/. Exact source, tests and deterministic build tooling ship in the evidence ZIP. No Git commit is claimed for this local artifact.\n''',encoding='utf-8')
write_json(W/'GA_STATUS.json',{'schema':'reborn-ga-status-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'pre-RC','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'humanAndDeviceGates':{'C06':'pending','D04':'pending','E03':'pending','E04':'pending'},'rollbackBaseline':BASELINE,'releaseClaimsNotMade':['RC','GA','owner approval','physical-device certification','deployment','storefront approval','complete A05 extraction']})
(W/'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 51 / Build 060 — `{RUNTIME}`.\n\nCompleted this pass: F04, G05, I05.\n\nA05 is advanced through three extracted lifecycle modules but remains open.\n\nNext dependency-ready work: A05, G06, A06.\n\nHuman/device gates still open: C06, D04, E03, E04.\n\nRollback input: exact Pass 50 six-artifact package described in `baseline/pass50-package-manifest.json`.\n''',encoding='utf-8')
(W/'README.md').write_text(f'''# 99½ REBORN Pass 51 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 51 / Build 060. It retains the exact Pass 50 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` — regenerate identity and complete offline-shell manifest.\n- `npm test` — run the complete gate.\n- `npm run build` — build the six deterministic artifacts.\n- `npm run validate` — validate the exact release bytes.\n''',encoding='utf-8')

# Sitemap current pages.
sitemap=(SITE/'sitemap.xml').read_text()
for slug in ['audio-lifecycle','experience-lifecycle','local-data']:
 url=f'https://reborn.tahai.net/{slug}/'
 if url not in sitemap:sitemap=sitemap.replace('</urlset>',f'<url><loc>{url}</loc></url></urlset>')
(SITE/'sitemap.xml').write_text(sitemap,encoding='utf-8')
print('Pass 51 metadata refreshed.')
