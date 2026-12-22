#!/usr/bin/env python3
from __future__ import annotations
import json,re
from pathlib import Path
W=Path(__file__).resolve().parents[1]
SITE=W/'src/website';PLAY=SITE/'play';TESTS=W/'tests'
OLD_RUNTIME='0.57.0-lifecycle-privacy-p060';RUNTIME='0.58.0-completion-hosting-p061'
OLD_CACHE='f51lifecycle60';CACHE='f52completion61'
PASS=52;BUILD=61
OLD_PREFIX='REBORN-PASS-51-LIFECYCLE-PRIVACY';PREFIX='REBORN-PASS-52-COMPLETION-HOSTING'
OLD_STANDALONE=f'{OLD_PREFIX}-Standalone.zip';STANDALONE=f'{PREFIX}-Standalone.zip'
TITLE='Completion, Hosting & Source Boundaries'
COMPLETED=['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06']
THIS=['G06','A06'];ADVANCED=['A05','D04','C06','E03','E04'];NEXT=['A05','C06','D04','E03','E04']
BASELINE=json.loads((W/'baseline/pass51-package-manifest.json').read_text())
BASELINE_RELEASE={
 'runtime':BASELINE['runtime'],'pass':BASELINE['pass'],'build':BASELINE['build'],
 'fullWebsiteFilename':BASELINE['inputFilename'],'fullWebsiteSha256':BASELINE['inputSha256'],
 'standaloneSha256':BASELINE['externalStandalone']['sha256'],'evidenceSha256':BASELINE['evidenceSha256'],
 'verificationSha256':BASELINE['verificationSha256'],'playIndexSha256':BASELINE['playIndexSha256'],
 'sourceTreeSha256':BASELINE['sourceTreeSha256'],
 'note':'Hashes identify the exact Pass 51 package used as the Pass 52 source baseline.'}

def write_json(path,obj):
 path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(obj,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def update_json_identity(value,path=()):
 if isinstance(value,dict):
  original_runtime=value.get('runtime')
  out={k:update_json_identity(v,path+(k,)) for k,v in value.items()}
  protected=('sourceBaseline' in path or 'baseline' in path or any(str(x).lower().startswith('previous') for x in path))
  if not protected and isinstance(original_runtime,str) and original_runtime in {OLD_RUNTIME,RUNTIME}:
   out['runtime']=RUNTIME
   if 'pass' in out and out.get('pass')==51:out['pass']=PASS
   if 'build' in out and out.get('build')==60:out['build']=BUILD
  if not protected and out.get('version')==OLD_RUNTIME:out['version']=RUNTIME
  if not protected and out.get('cacheTag')==OLD_CACHE:out['cacheTag']=CACHE
  return out
 if isinstance(value,list):return [update_json_identity(v,path) for v in value]
 if isinstance(value,str):
  protected=('sourceBaseline' in path or 'baseline' in path or any(str(x).lower().startswith('previous') for x in path))
  if protected:return value
  return value.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
 return value

# Update current machine-readable identities, retaining nested rollback history.
for p in SITE.rglob('*'):
 if not p.is_file() or p.name in {'release-source.json','shell-manifest.json'} or p.suffix.lower() not in {'.json','.webmanifest'}:continue
 try:d=json.loads(p.read_text(encoding='utf-8'))
 except Exception:continue
 write_json(p,update_json_identity(d))

# Update current production modules and imports.
for p in list(PLAY.glob('*.js'))+[PLAY/'index.html']:
 t=p.read_text(encoding='utf-8')
 t=t.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
 t=re.sub(r'\bPASS\s*=\s*51\b','PASS=52',t);t=re.sub(r'\bBUILD\s*=\s*60\b','BUILD=61',t)
 t=t.replace('pass:51,build:60','pass:52,build:61').replace('"pass":51,"build":60','"pass":52,"build":61').replace('Build 060','Build 061').replace('BUILD 060','BUILD 061')
 p.write_text(t,encoding='utf-8')

# Retained tests execute against the current exact package.
for p in TESTS.rglob('*'):
 if not p.is_file() or p.suffix.lower() not in {'.py','.cjs','.js'}:continue
 t=p.read_text(encoding='utf-8')
 t=t.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
 t=t.replace('pass:51,build:60','pass:52,build:61').replace("'pass': 51, 'build': 60","'pass': 52, 'build': 61")
 t=t.replace('Build 060','Build 061').replace('BUILD 060','BUILD 061')
 p.write_text(t,encoding='utf-8')

# Workspace and package identity.
write_json(W/'release-config.json',{'project':'99½ REBORN','runtime':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'prefix':PREFIX,'sourceWebsite':'src/website','standaloneSource':'src/website/play','determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'}})
pkg=json.loads((W/'package.json').read_text())
pkg.update({'name':'reborn-pass-52-completion-hosting','version':'0.58.0','description':'99½ REBORN Pass 52 / Build 061 local release workspace'})
base=pkg['scripts']['test']
if 'pass52-systems' not in base:base=base.replace('node tests/pass51-systems.test.cjs','node tests/pass51-systems.test.cjs && node tests/pass52-systems.test.cjs').replace('python tests/pass51-browser.py','python tests/pass51-browser.py && python tests/pass52-browser.py')
pkg['scripts'].update({'test':base,'test:pass52':'node tests/pass52-systems.test.cjs && python tests/pass52-browser.py','build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-52-RELEASE','validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-52-RELEASE'})
write_json(W/'package.json',pkg)

# Exact static host controls.
(SITE/'_redirects').write_text(f'''/play /play/ 301
/game /play/ 302
/tribute /#tribute 302
/source https://github.com/JTAHAI/reborn 302
/downloads/99-5-REBORN-Memorial-PLAY.html /downloads/{STANDALONE} 302
''',encoding='utf-8')
(SITE/'_headers').write_text('''/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob:; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'self'
  Cache-Control: public, max-age=0, must-revalidate
/assets/*
  Cache-Control: public, max-age=0, must-revalidate
/play/sw.js
  Content-Type: text/javascript; charset=utf-8
  Cache-Control: no-store
  Service-Worker-Allowed: /play/
/play/manifest.webmanifest
  Content-Type: application/manifest+json; charset=utf-8
  Cache-Control: no-cache
/play/contracts/*
  Content-Type: application/json; charset=utf-8
  Cache-Control: no-cache
/play/assets/vehicles/*.glb
  Content-Type: model/gltf-binary
  Cache-Control: public, max-age=0, must-revalidate
/play/*.js
  Content-Type: text/javascript; charset=utf-8
  Cache-Control: no-cache
/play/*.json
  Content-Type: application/json; charset=utf-8
  Cache-Control: no-cache
/play/*
  Cache-Control: no-cache
/downloads/*
  Content-Type: application/zip
  Content-Disposition: attachment
  X-Robots-Tag: noindex
''',encoding='utf-8')
manifest=json.loads((PLAY/'manifest.webmanifest').read_text())
manifest.update({'name':'99½ REBORN — Build 061 Completion, Hosting & Source Boundaries','short_name':'REBORN 061','description':'A local-first Buttercup MkIV tribute game with complete fresh/upgraded-save progression proof, exact static-host behavior and a verified offline shell.','start_url':'./?build='+CACHE})
write_json(PLAY/'manifest.webmanifest',manifest)

# Current release records.
for rel in ('release.json','play/release.json'):
 p=SITE/rel;d=json.loads(p.read_text())
 d.update({'game':RUNTIME,'runtime':RUNTIME,'version':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'title':TITLE,'releaseDate':'2026-10-20','standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,
 'launchCheck':'shiproom-browser-preflight-v17-build061',
 'packageSource':'Pass 52 applies a read-only complete-content oracle and exact static-host policy to the exact Pass 51 / Build 060 source. Fresh and upgraded saves are progressed through the production retained-content and experience-lifecycle APIs; public metadata, redirects, MIME requirements, service-worker scope and current release identity are pinned. Two additional bounded modules are extracted while the main runtime remains authoritative.',
 'gaReadinessStatus':'pre-RC; G06 and A06 are engineering-complete. A05 is advanced through five bounded modules but remains open. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence.',
 'sourceBaseline':BASELINE_RELEASE,'completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,
 'contentCompletionContract':'reborn-content-completion-contract-v1','hostingContract':'reborn-hosting-contract-v1',
 'contentCompletionPolicy':'A read-only evaluator requires all four chapters, three graded standalone activities, every exact town-event type, all three passenger stories, all six two-era Echo anchors with choices, completed Workshop, a valid Drive Memory, ghost playback/stop and replay with exact world return. Fresh-save and upgraded-save scenarios are tested separately.',
 'hostingPolicy':'The release remains static front-end-only. Canonical origin, redirects, MIME types, missing-asset behavior, service-worker scope, cache rules and standalone filename are versioned. Local preview is allowed; production deployment is not claimed.',
 'sourceExtractionPolicy':'A05 is advanced only: audio lifecycle, experience lifecycle, data lifecycle, completion audit and hosting policy are separate versioned modules; the main production page remains and no rewrite or full extraction is claimed.',
 'artifacts':{'fullWebsite':f'{PREFIX}-FULL-WEBSITE.zip','standalone':STANDALONE,'verification':f'{PREFIX}-VERIFICATION.json','evidence':f'{PREFIX}-TEST-EVIDENCE.zip','checksums':f'{PREFIX}-SHA256SUMS.txt','readme':f'{PREFIX}-README.txt'}})
 ws=d.setdefault('workOrderStatus',{});ws.update({'G06':'engineering-complete-fresh-and-upgraded-save-full-advertised-content-proof','A06':'engineering-complete-current-metadata-static-host-contract-redirects-mime-and-release-identity','A05':'advanced-five-bounded-modules-extracted-main-runtime-remains'})
 rc=d.setdefault('runtimeContracts',{});rc.update({
  'contentCompletion':{'contractSchema':'reborn-content-completion-contract-v1','sections':9,'freshSaveScenario':True,'upgradedSaveScenario':True,'readOnlyEvaluator':True,'productionMethodsOnly':True,'ownerApprovalInferred':False,'physicalDeviceApprovalInferred':False},
  'hosting':{'contractSchema':'reborn-hosting-contract-v1','canonicalOrigin':'https://reborn.tahai.net','staticFrontEndOnly':True,'backendRequired':False,'serviceWorkerPath':'/play/sw.js','serviceWorkerScope':'/play/','missingAssetStatus':404,'missingAssetMustNotReturnHtml':True,'deploymentClaimed':False},
  'sourceExtraction':{'status':'advanced-not-complete','modules':['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js','completion-audit.js','hosting-policy.js'],'mainProductionPageRetained':True,'rewriteClaim':False}})
 write_json(p,d)

# Visitor-facing home identity and current-build content.
p=SITE/'index.html';h=p.read_text(encoding='utf-8')
h=h.replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
h=h.replace('aria-label="Open Build 059 source and release notes"','aria-label="Open Build 061 source and release notes"')
h=h.replace('BUILD 060','BUILD 061').replace('Build 059</h2>','Build 061</h2>').replace('Build 059 statistics','Build 061 statistics')
h=h.replace('LIFECYCLE, REPLAY &amp; PRIVACY','COMPLETION, HOSTING &amp; SOURCE BOUNDARIES')
h=h.replace('One-context audio lifecycle, exact memory/replay return, and player-controlled local data plus cached-build rollback. Saves remain local.','Complete fresh/upgraded-save progression proof, exact static-host behavior, and five bounded source modules. Saves remain local.')
h=h.replace('The drive remembers safely.<br/><em>You control every local byte.</em>','Every advertised road now has a proof.<br/><em>The release tells the truth about where it runs.</em>')
h=h.replace('<b>P50 / B059</b>','<b>P51 / B060</b>')
metrics=re.compile(r'<div aria-label="Build 061 statistics" class="build-metrics" data-reveal="">.*?</div>\s*<div class="feature-grid">',re.S)
metric_html='''<div aria-label="Build 061 statistics" class="build-metrics" data-reveal="">
<div><strong>9</strong><span>completion sections proved</span></div>
<div><strong>31</strong><span>exact town-event types</span></div>
<div><strong>2</strong><span>fresh and upgraded save paths</span></div>
<div><strong>5</strong><span>bounded source modules</span></div>
</div>
<div class="feature-grid">'''
h,n=metrics.subn(metric_html,h,1);assert n==1
start=h.index('<div class="feature-grid">',h.index('id="current-build"'))+len('<div class="feature-grid">')
end=h.index('</div>\n<div class="build-actions build-actions-primary"',start)
cards='''
<article class="feature-card" data-reveal=""><span class="feature-index">01</span><h3>Fresh-save completion proof</h3><p>The production chapter, activity, town, passenger, Echo, Workshop, Drive Memory, ghost and replay APIs progress a clean save through all nine required completion sections.</p><small>No progress is injected by the read-only oracle.</small></article>
<article class="feature-card" data-reveal=""><span class="feature-index">02</span><h3>Upgraded saves keep their history</h3><p>Partial existing progress is sanitized through the version-1 save contract, preserved, and completed without erasing unrelated future fields or resetting local data.</p><small>Exact town IDs and replay world return are required.</small></article>
<article class="feature-card" data-reveal=""><span class="feature-index">03</span><h3>Static hosting has a contract</h3><p>Canonical origin, redirects, MIME types, service-worker scope, cache rules, missing-asset behavior and the current standalone filename are machine-readable and testable.</p><small>Local preview allowed · production deployment not claimed.</small></article>
<article class="feature-card" data-reveal=""><span class="feature-index">04</span><h3>Five bounded source modules</h3><p>Completion audit and hosting policy join the three lifecycle modules. The large production page remains authoritative; no rewrite or complete extraction is claimed.</p><small>A05 advanced, not closed.</small></article>'''
h=h[:start]+cards+h[end:]
h=h.replace('CURRENT · BUILD 061 · LIFECYCLE, REPLAY &amp; PRIVACY','CURRENT · BUILD 061 · COMPLETION, HOSTING &amp; SOURCE BOUNDARIES')
h=h.replace('P50 / B059','P51 / B060')
# Add current engineering links without duplicating.
needle='<a href="/release-source.json">Packaged source provenance</a>'
if '/hosting/' not in h:h=h.replace(needle,'<a href="/content-completion/">Completion proof</a><a href="/hosting/">Hosting contract</a>'+needle)
p.write_text(h,encoding='utf-8')

# Exact current completion and hosting proof pages.
def proof_page(slug,eyebrow,title,lead,cards,manifest_name):
 folder=SITE/slug;folder.mkdir(parents=True,exist_ok=True)
 body=''.join(f'<article class="feature-card"><span class="feature-index">{i:02d}</span><h2>{head}</h2><p>{text}</p></article>' for i,(head,text) in enumerate(cards,1))
 html=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>99½ REBORN — {title}</title><meta name="description" content="{lead}"><link rel="canonical" href="https://reborn.tahai.net/{slug}/"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/styles.css?v={CACHE}"></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>BUILD 061</small></span></a><nav aria-label="Primary"><a href="/play/?build={CACHE}">Play</a><a href="/content-completion/">Completion</a><a href="/hosting/">Hosting</a><a href="/roadmap/">Roadmap</a></nav></header><main class="page-width" id="main"><section class="current-build"><div class="current-build-head"><div><p class="eyebrow">{eyebrow}</p><h1>{title}</h1><p class="lead">{lead}</p></div></div><div class="feature-grid">{body}</div><div class="build-actions"><a class="button" href="/play/?build={CACHE}">Open Build 061 ↗</a><a class="secondary-button" href="./{manifest_name}">Machine-readable proof ↗</a><a class="secondary-button" href="/play/contracts/{'content-completion-contract.json' if slug=='content-completion' else 'hosting-contract.json'}">Runtime contract ↗</a></div></section></main><footer class="site-footer"><div class="footer-bottom"><p>In loving memory — Buttercup, Justin Tahai's 99.5 mkIV</p></div></footer><script src="/site.js?v={CACHE}"></script></body></html>'''
 (folder/'index.html').write_text(html,encoding='utf-8')

proof_page('content-completion','PASS 52 · BUILD 061 · G06','Every advertised system, proved from both ends.','Build 061 proves full retained-content progression from a clean save and an upgraded partial save through the real production directors, without awarding progress from the audit itself.',[
 ('Nine exact completion sections','Four chapters, three graded standalone activities, all 31 town-event types, all passenger stories, all six Echo anchors, Workshop, Drive Memory, ghost and exact-return replay.'),
 ('Fresh save','A clean version-1 save reaches completion only through the production retained-content and experience-lifecycle APIs.'),
 ('Upgraded save','Partial valid progress is preserved, completed and audited without deleting unknown top-level fields.'),
 ('Negative proof','Wrong town IDs, missing Echo choices, weak recordings, missing ghost stop, or failed replay restoration all keep the gate open.')], 'content-completion-manifest.json')
write_json(SITE/'content-completion/content-completion-manifest.json',{'schema':'reborn-content-completion-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/content-completion-contract.json','sections':9,'storyChapters':4,'standaloneActivities':3,'townEventTypes':31,'passengerStories':3,'echoAnchors':6,'freshSaveProof':True,'upgradedSaveProof':True,'readOnlyEvaluator':True,'ownerApproval':False,'physicalDeviceApproval':False})
# Retain old filename as explicit compatibility alias, current identity only.
write_json(SITE/'content-completion/retained-content-manifest.json',{'schema':'reborn-retained-content-page-v4','runtime':RUNTIME,'pass':PASS,'build':BUILD,'currentManifest':'content-completion-manifest.json','contract':'/play/contracts/content-completion-contract.json','externalApproval':'pending'})
proof_page('hosting','PASS 52 · BUILD 061 · A06','Static hosting, with no invisible assumptions.','Build 061 pins the canonical origin, redirects, MIME types, missing-asset behavior, service-worker scope, cache rules and current download identity while clearly separating local proof from production deployment.',[
 ('Static front end only','No backend, account, telemetry, payment, advertisement, runtime map API or mandatory cloud save.'),
 ('Exact routing','/play redirects to /play/; game, tribute, source and legacy download routes are explicitly listed.'),
 ('MIME and failure safety','JavaScript, JSON, WebManifest, GLB and ZIP types are pinned; missing assets must return 404 rather than the HTML application shell.'),
 ('Truthful deployment status','Local preview and deterministic package evidence are supported. This package does not claim that reborn.tahai.net was deployed or externally certified.')], 'hosting-manifest.json')
write_json(SITE/'hosting/hosting-manifest.json',{'schema':'reborn-hosting-page-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'contract':'/play/contracts/hosting-contract.json','canonicalOrigin':'https://reborn.tahai.net','staticFrontEndOnly':True,'backendRequired':False,'serviceWorkerPath':'/play/sw.js','scope':'/play/','deploymentClaimed':False})

# Historical kit pages stay available but are explicitly identified as archived origins.
for p in SITE.rglob('index.html'):
 if p==SITE/'index.html' or p==PLAY/'index.html':continue
 t=p.read_text(encoding='utf-8')
 if ('BUILD 041' in t or 'BUILD 042' in t) and 'ARCHIVED · ORIGIN BUILD 041' not in t and 'ARCHIVED · ORIGIN BUILD 042' not in t:
  t=t.replace('BUILD 041','ARCHIVED · ORIGIN BUILD 041').replace('BUILD 042','ARCHIVED · ORIGIN BUILD 042')
  t=t.replace('CURRENT RELEASE','ARCHIVED RELEASE KIT')
  p.write_text(t,encoding='utf-8')

# Roadmap and history.
history=json.loads((SITE/'roadmap/build-history.json').read_text());history['version']=RUNTIME;history['build']='061';entry={'build':'061','pass':52,'name':TITLE,'notes':'G06/A06 engineering completion: fresh and upgraded saves prove all advertised content through production APIs; exact static-host metadata, redirects, MIME, service-worker scope and failure behavior are versioned. A05 advances to five bounded modules and remains open.'};history['history']=[entry]+[x for x in history.get('history',[]) if str(x.get('build')) not in {'061','Build 061'}];write_json(SITE/'roadmap/build-history.json',history)
road=json.loads((SITE/'roadmap/roadmap-manifest.json').read_text());road.update({'version':RUNTIME,'build':BUILD,'pass':PASS,'currentRelease':{'label':'Build 061 — Completion, Hosting & Source Boundaries','summary':'G06/A06 are engineering-complete; A05 advances to five modules and remains open.'},'nextCandidates':['A05 — continue incremental source extraction','C06/D04/E03/E04 — owner and physical-device vertical-slice acceptance'],'currentBuild':{'build':BUILD,'pass':PASS,'label':'Build 061 — Completion, Hosting & Source Boundaries'},'current':{'label':'Build 061 — Completion, Hosting & Source Boundaries','summary':'Complete fresh/upgraded-save proof and exact static-host policy; owner and physical-device gates remain open.'}});write_json(SITE/'roadmap/roadmap-manifest.json',road)

# Current text records.
(SITE/'PASS-52-COMPLETION-HOSTING-README.txt').write_text(f'''99½ REBORN — PASS 52 / BUILD 061\n{TITLE}\nRuntime: {RUNTIME}\n\nG06: complete advertised-content proof from fresh and upgraded version-1 saves through production retained-content and experience-lifecycle methods. The audit is read-only and requires nine exact sections.\nA06: canonical origin, redirects, MIME types, missing-asset behavior, service-worker path/scope, cache rules and current release/download identity are exact and machine-readable. Deployment is not claimed.\nA05: advanced only. Five bounded modules are extracted; the main production runtime remains and no complete rewrite/extraction is claimed.\n\nNo account, backend, telemetry, ads, payments, microtransactions or mandatory cloud save is introduced. Owner and physical-device acceptance remain pending.\n''',encoding='utf-8')
(SITE/'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 52 / Build 061 — {TITLE}\n\n- Fresh-save and upgraded-save full advertised-content proof.\n- Exact 31-type town catalog, narrative, Workshop, Drive Memory, ghost and replay-return requirements.\n- Read-only completion audit; no automatic progress mutation.\n- Exact canonical host, redirects, MIME, 404, service-worker scope and cache policy.\n- Completion and hosting are separate modules; A05 remains open.\n\nHuman/device gates C06, D04, E03 and E04 remain pending. Production deployment is not claimed.\n''',encoding='utf-8')
(PLAY/'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 061\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full service-worker and offline behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 52: full fresh/upgraded-save completion proof, exact static-host behavior, and separate completion/hosting modules.\n\nNo owner approval, physical-device qualification, deployment, RC or GA status is claimed.\n''',encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 061 static deployment contract\n\nCanonical origin: https://reborn.tahai.net\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nDeploy the full website ZIP contents as static files. Apply _redirects and _headers. Preserve JavaScript, JSON, WebManifest, GLB and ZIP MIME types. Missing assets must return HTTP 404 and must not return index.html. Serve /play/sw.js with Service-Worker-Allowed: /play/ and no-store. The worker scope is /play/.\n\nNo backend, account, telemetry, runtime third-party API or cloud save is required. This local artifact does not claim production deployment.\n''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 52 / Build 061\nRuntime: {RUNTIME}\nSource baseline: exact Pass 51 full website SHA-256 {BASELINE['inputSha256']}\n\nNew bounded source modules:\n- play/completion-audit.js\n- play/hosting-policy.js\n\nExisting extracted modules retained:\n- play/audio-lifecycle.js\n- play/experience-lifecycle.js\n- play/data-lifecycle.js\n\nCorresponding JSON contracts, fresh/upgraded proof tests, static-host tests and deterministic packaging tools ship in the evidence ZIP. No Git commit or production deployment is claimed for this local artifact.\n''',encoding='utf-8')
write_json(W/'GA_STATUS.json',{'schema':'reborn-ga-status-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'pre-RC','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'humanAndDeviceGates':{'C06':'pending','D04':'pending','E03':'pending','E04':'pending'},'rollbackBaseline':BASELINE_RELEASE,'releaseClaimsNotMade':['RC','GA','owner approval','physical-device certification','production deployment','storefront approval','complete A05 extraction']})
(W/'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 52 / Build 061 — `{RUNTIME}`.\n\nCompleted this pass: G06, A06.\n\nA05 is advanced through five extracted modules but remains open.\n\nNext dependency-ready work: A05 and owner/device gates C06, D04, E03, E04. D05–D07 remain blocked on the approved representative vertical-slice target.\n\nRollback input: exact Pass 51 six-artifact package described in `baseline/pass51-package-manifest.json`.\n''',encoding='utf-8')
(W/'README.md').write_text(f'''# 99½ REBORN Pass 52 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 52 / Build 061. It retains the exact Pass 51 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` — regenerate exact release identity and offline-shell inventory.\n- `npm test` — run the complete gate.\n- `npm run build` — build the six deterministic artifacts.\n- `npm run validate` — validate the exact release bytes.\n''',encoding='utf-8')

# Sitemap current proof pages.
sitemap=(SITE/'sitemap.xml').read_text(encoding='utf-8')
for slug in ['content-completion','hosting']:
 url=f'https://reborn.tahai.net/{slug}/'
 if url not in sitemap:sitemap=sitemap.replace('</urlset>',f'<url><loc>{url}</loc></url></urlset>')
(SITE/'sitemap.xml').write_text(sitemap,encoding='utf-8')
print('Pass 52 metadata refreshed.')
