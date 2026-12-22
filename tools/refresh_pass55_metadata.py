#!/usr/bin/env python3
from __future__ import annotations
import hashlib,json,re
from pathlib import Path
W=Path(__file__).resolve().parents[1];SITE=W/'src/website';PLAY=SITE/'play';TESTS=W/'tests'
OLD_RUNTIME='0.60.0-qualification-gate-p063';RUNTIME='0.61.0-north-berwick-coherence-p064'
OLD_CACHE='f54qualify63';CACHE='f55coherence64';OLD_PASS=54;PASS=55;OLD_BUILD=63;BUILD=64
OLD_PREFIX='REBORN-PASS-54-QUALIFICATION-GATE';PREFIX='REBORN-PASS-55-NORTH-BERWICK-COHERENCE'
OLD_STANDALONE=f'{OLD_PREFIX}-Standalone.zip';STANDALONE=f'{PREFIX}-Standalone.zip'
TITLE='North Berwick Coherence Candidate'
COMPLETED=['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01']
THIS=[];ADVANCED=['D04','D05','C06','E03','E04','J02','J03'];NEXT=['C06','D04','E03','E04','J02','J03','D05']
BASELINE=json.loads((W/'baseline/pass54-package-manifest.json').read_text())
BASELINE_RELEASE={'runtime':BASELINE['runtime'],'pass':BASELINE['pass'],'build':BASELINE['build'],'fullWebsiteFilename':BASELINE['inputFilename'],'fullWebsiteSha256':BASELINE['inputSha256'],'standaloneSha256':BASELINE['externalStandalone']['sha256'],'evidenceSha256':BASELINE['evidenceSha256'],'verificationSha256':BASELINE['verificationSha256'],'readmeSha256':BASELINE['readmeSha256'],'playIndexSha256':BASELINE['playIndexSha256'],'sourceTreeSha256':BASELINE['sourceTreeSha256'],'note':'Hashes identify the exact Pass 54 package used as the Pass 55 source baseline.'}
def sha(p:Path)->str:return hashlib.sha256(p.read_bytes()).hexdigest()
def write_json(p:Path,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
def protected(path):
    low=[str(x).lower() for x in path]
    return any(x in low for x in ('baseline','sourcebaseline')) or any(x.startswith('previous') or x.startswith('rollback') for x in low) or 'history' in low
def update_json(value,path=()):
    if isinstance(value,dict):
        out={k:update_json(v,path+(k,)) for k,v in value.items()}
        if not protected(path):
            if value.get('runtime')==OLD_RUNTIME:out['runtime']=RUNTIME
            if value.get('version')==OLD_RUNTIME:out['version']=RUNTIME
            if value.get('cacheTag')==OLD_CACHE:out['cacheTag']=CACHE
            if value.get('pass')==OLD_PASS and value.get('build')==OLD_BUILD:out['pass']=PASS;out['build']=BUILD
            elif value.get('runtime')==OLD_RUNTIME:
                if value.get('pass')==OLD_PASS:out['pass']=PASS
                if value.get('build')==OLD_BUILD:out['build']=BUILD
        return out
    if isinstance(value,list):return [update_json(x,path) for x in value]
    if isinstance(value,str) and not protected(path):return value.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    return value
# machine-readable site identities
for p in SITE.rglob('*'):
    if not p.is_file() or p.name in {'release-source.json','shell-manifest.json'} or p.suffix.lower() not in {'.json','.webmanifest'}:continue
    try:v=json.loads(p.read_text(encoding='utf-8'))
    except Exception:continue
    write_json(p,update_json(v))
# active production JS/entry
for p in [*PLAY.glob('*.js'),PLAY/'index.html']:
    s=p.read_text(encoding='utf-8').replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    s=re.sub(r'\bPASS\s*=\s*54\b','PASS=55',s);s=re.sub(r'\bBUILD\s*=\s*63\b','BUILD=64',s)
    for a,b in [('pass:54,build:63','pass:55,build:64'),('"pass":54,"build":63','"pass":55,"build":64'),('Build 063','Build 064'),('BUILD 063','BUILD 064')]:s=s.replace(a,b)
    if p.name in {'photo-mode.js','save-lifecycle.js'}:
        s=s.replace(r'/^0\.60\.0-qualification-gate-p063$/',r'/^0\.61\.0-north-berwick-coherence-p064$/').replace('c.pass!==54||c.build!==63','c.pass!==55||c.build!==64')
        if p.name=='photo-mode.js':s=s.replace('m.build||63','m.build||64')
    if p.name=='offline-shell.js':s=s.replace('/^pass54-qualification-gate-[a-f0-9]{20}$/','/^pass55-north-berwick-coherence-[a-f0-9]{20}$/')
    p.write_text(s,encoding='utf-8')
# tests execute against current exact candidate; names remain historical
for p in TESTS.rglob('*'):
    if not p.is_file() or p.suffix.lower() not in {'.py','.cjs','.js'}:continue
    s=p.read_text(encoding='utf-8').replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    reps={"'pass': 54, 'build': 63":"'pass': 55, 'build': 64",'"pass": 54, "build": 63':'"pass": 55, "build": 64','pass:54,build:63':'pass:55,build:64','pass: 54, build: 63':'pass: 55, build: 64',"get('pass') == 54":"get('pass') == 55","get('build') == 63":"get('build') == 64",'get("pass") == 54':'get("pass") == 55','get("build") == 63':'get("build") == 64','pass=54':'pass=55','build=63':'build=64','PASS=54':'PASS=55','BUILD=63':'BUILD=64','Build 063':'Build 064','BUILD 063':'BUILD 064','assert.equal(c.pass,54)':'assert.equal(c.pass,55)','assert.equal(c.build,63)':'assert.equal(c.build,64)','assert.equal(m.pass,54)':'assert.equal(m.pass,55)','assert.equal(m.build,63)':'assert.equal(m.build,64)','assert.equal(validated.pass,54)':'assert.equal(validated.pass,55)','assert.equal(validated.build,63)':'assert.equal(validated.build,64)',"'PASS-54' in x['download']":"'PASS-55' in x['download']","'pass': 54":"'pass': 55","'build': 63":"'build': 64"}
    for a,b in reps.items():s=s.replace(a,b)
    p.write_text(s,encoding='utf-8')
# active public text
for p in SITE.rglob('*'):
    if not p.is_file() or p.suffix.lower() not in {'.html','.txt','.md','.xml'}:continue
    if p.name.startswith('PASS-') and p.name!='PASS-55-NORTH-BERWICK-COHERENCE-README.txt':continue
    s=p.read_text(encoding='utf-8').replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE).replace('BUILD 063','BUILD 064').replace('Build 063','Build 064')
    p.write_text(s,encoding='utf-8')
# config
config=json.loads((W/'release-config.json').read_text());config.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'cacheTag':CACHE,'prefix':PREFIX});write_json(W/'release-config.json',config)
# registry add two fresh suites
rp=TESTS/'ga-gate-registry.json';registry=json.loads(rp.read_text());registry.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD});registry['workOrder']='J01'
for suite in [
 {'id':'pass55-systems','category':'presentation','command':['{node}','tests/pass55-systems.test.cjs'],'expectedPassed':32,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':300,'transcript':'evidence/pass55-systems.txt','machineEvidence':['evidence/pass55-systems.json'],'summaryEvidence':'evidence/pass55-systems.json','clearPaths':[]},
 {'id':'pass55-browser','category':'presentation-browser','command':['{python}','tests/pass55-browser.py'],'expectedPassed':18,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':900,'transcript':'evidence/pass55-browser.txt','machineEvidence':['evidence/pass55-browser.json'],'summaryEvidence':'evidence/pass55-browser.json','clearPaths':[]}
]:
    registry['suites']=[x for x in registry['suites'] if x['id']!=suite['id']]+[suite]
registry['expectedTotals']={'passed':855,'failed':0,'blocked':1,'suites':34};write_json(rp,registry)
# source-boundary current hashes retain extraction history
bp=PLAY/'contracts/source-boundaries-contract.json';boundary=json.loads(bp.read_text());boundary.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'engineering-complete'});idx=PLAY/'index.html';boundary['entry'].update({'currentBytes':idx.stat().st_size,'currentSha256':sha(idx),'build64Bytes':idx.stat().st_size,'build64Sha256':sha(idx),'nonEmptyInlineRuntimeScripts':0})
for row in boundary['modules']:
    f=PLAY/row['file'];row.update({'currentModuleSha256':sha(f),'currentModuleBytes':f.stat().st_size,'build64ModuleSha256':sha(f),'build64ModuleBytes':f.stat().st_size})
helper=PLAY/boundary['diagnostic']['file'];boundary['diagnostic'].update({'sha256':sha(helper),'currentSha256':sha(helper)});write_json(bp,boundary)
# release identity
release_path=SITE/'release.json';release=json.loads(release_path.read_text());release.update({'game':RUNTIME,'runtime':RUNTIME,'pass':PASS,'build':BUILD,'title':TITLE,'cacheTag':CACHE,'standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,'status':'playable-pre-alpha','launchCheck':'shiproom-browser-preflight-v20-build064','packageSource':'Pass 55 adds deterministic production presentation across the five Buttercup Drive locations and connected North Berwick route corridors. It is an engineering candidate only; D04, D05, owner approval and physical-device evidence remain open.','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'sourceBaseline':BASELINE_RELEASE})
release.setdefault('runtimeContracts',{})['northBerwickPresentation']={'schema':'reborn-north-berwick-presentation-v1','contractId':'north-berwick-route-coherence-v1','clusters':5,'richDesktopMinimumProps':1000,'lowerMobileMinimumProps':200,'routeCriticalPreserved':True,'ownerVisualApproval':'pending','d04OwnerAcceptance':'pending','d05WorldExpansion':'pending'}
release['runtimeContracts']['qualification'].update({'aggregateSuites':34,'expectedPassed':855,'expectedFailed':0,'expectedBlocked':1})
release.setdefault('workOrderStatus',{}).update({'D04':'engineering-capture-candidate-expanded-pending-human-route-and-physical-evidence','D05':'provisional-route-coherence-candidate-pending-approved-vertical-slice-target','C06':'pending-owner-buttercup-visual-approval','E03':'pending-owner-driving-feel-approval','E04':'pending-physical-input-and-device-evidence'})
release['gaReadiness']={'status':'pre-RC','aggregateGate':'engineering-complete','representativeRoute':'engineering-candidate-pending-owner-and-device-acceptance','northBerwickExpansion':'provisional-candidate-not-closed','supportMatrix':'pending-owner-approval','physicalQualification':'pending','ownerAcceptance':'pending','rc':False,'ga':False}
write_json(release_path,release);write_json(PLAY/'release.json',release)
# current home section
home_path=SITE/'index.html';home=home_path.read_text(encoding='utf-8');start=home.find('<section aria-labelledby="current-build-title" class="current-build" id="current-build">');end=home.find('<section aria-labelledby="legacy-title"',start)
if start>=0 and end>start:
    section=f'''<section aria-labelledby="current-build-title" class="current-build" id="current-build"><div class="page-width"><header class="build-heading" data-reveal><div><p class="eyebrow">03 / CURRENT ROAD</p><h2 id="current-build-title">North Berwick has a stronger sense of place.</h2><p>Build 064 layers deterministic storefronts, mill frontage, parking detail, rural farm dressing, crosswalks, lighting, and route furniture onto the real production world. This is a visual-coherence candidate—not owner approval or a claim of survey-perfect reconstruction.</p></div><div class="build-badge">PASS 55<br><strong>BUILD 064</strong></div></header><div class="build-grid"><article data-reveal><span>01</span><h3>Five authored route districts</h3><p>Olde Woolen Mill, Allard's Market, Hannaford, Riverside Farm Stand, and downtown now receive distinct production dressing rather than generic blocks alone.</p></article><article data-reveal><span>02</span><h3>Rich desktop and lower mobile</h3><p>The mobile tier removes optional detail while preserving Buttercup, route-critical objects, landmark identity, road readability, and every required capture location.</p></article><article data-reveal><span>03</span><h3>Exact image regression</h3><p>Ten freshly frozen production captures compare the same five locations at both tiers with zero tolerated pixel drift and repeat-byte checks.</p></article><article data-reveal><span>04</span><h3>Approval remains honest</h3><p>D04, D05, C06, E03, E04, J02, and J03 remain open until the representative drive, owner decisions, and physical-device evidence exist.</p></article></div><div class="build-actions build-actions-primary" data-reveal><a class="button" href="/play/?build={CACHE}">Drive the current candidate <span aria-hidden="true">↗</span></a><a class="secondary-button" href="/north-berwick-coherence/">Review route-coherence evidence ↗</a><a class="secondary-button" download href="/downloads/{STANDALONE}">Download standalone ZIP ↓</a><a class="secondary-button" href="/qualification/">Qualification policy ↗</a></div><details class="engineering-index" data-reveal><summary>Engineering evidence and QA tools</summary><div class="engineering-link-grid"><a href="/north-berwick-coherence/">North Berwick candidate</a><a href="/qualification/">Qualification gate</a><a href="/performance-lab/">Performance lab</a><a href="/input-lab/">Input lab</a><a href="/photo-mode/">Photo mode</a><a href="/content-completion/">Completion proof</a><a href="/hosting/">Hosting contract</a><a href="/source-boundaries/">Source boundaries</a><a href="/release-source.json">Packaged source provenance</a><a href="/roadmap/">Build history</a></div></details></div></section>'''
    home=home[:start]+section+home[end:]
home=home.replace('QUALIFICATION GATE','NORTH BERWICK COHERENCE').replace('P54 / B063','P55 / B064');home_path.write_text(home,encoding='utf-8')
# proof page
proof=SITE/'north-berwick-coherence';proof.mkdir(exist_ok=True)
(proof/'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>North Berwick Coherence Candidate · 99½ REBORN</title><link rel="stylesheet" href="/assets/site.css?v={CACHE}"></head><body><main class="page-width proof-page"><p class="eyebrow">PASS 55 · BUILD 064 · ENGINEERING CANDIDATE</p><h1>North Berwick route coherence</h1><p>Five Buttercup Drive locations now use deterministic production presentation layered over the existing hometown geometry. The work improves the actual playable world; it does not claim survey dimensions, owner visual approval, physical-device qualification, D04 completion, or D05 completion.</p><section><h2>Five authored locations</h2><ul><li>Olde Woolen Mill / Canal Street</li><li>Allard's Market / Sunset Avenue</li><li>Hannaford / Somersworth Road</li><li>Riverside Farm Stand / Elm Street</li><li>Downtown return / Market Street</li></ul></section><section><h2>Tier contract</h2><p>Rich desktop keeps all optional dressing. Lower mobile removes secondary detail but must retain every route-critical object, Buttercup panel, readable road, and mission-critical element.</p></section><section><h2>Still pending</h2><p>C06, D04, E03, E04, J02, J03, and D05 remain open. The exact representative drive and physical hardware sessions still require Justin's review.</p></section><p><a href="/play/?build={CACHE}">Open Build 064</a> · <a href="/play/contracts/north-berwick-presentation-contract.json">Presentation contract</a> · <a href="/qualification/">Qualification policy</a></p></main></body></html>''',encoding='utf-8')
# manifest + text records
manifest_path=PLAY/'manifest.webmanifest';manifest=json.loads(manifest_path.read_text());manifest.update({'name':'99½ REBORN — Build 064 North Berwick Coherence','short_name':'REBORN 064','start_url':f'./?build={CACHE}'});write_json(manifest_path,manifest)
(SITE/'PASS-55-NORTH-BERWICK-COHERENCE-README.txt').write_text(f'''99½ REBORN — PASS 55 / BUILD 064\n{TITLE}\nRuntime: {RUNTIME}\n\nThis engineering pass improves the actual North Berwick production world at the five Buttercup Drive locations and along their connected route corridors. Rich desktop and lower-mobile tiers are compared independently.\n\nD04, D05, C06, E03, E04, J02 and J03 remain open. No owner approval, physical-device qualification, RC or GA status is inferred.\n''',encoding='utf-8')
(SITE/'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 55 / Build 064 — {TITLE}\n\n- Added deterministic production dressing across five North Berwick route districts.\n- Added rich-desktop and lower-mobile route-critical preservation.\n- Added fresh production-browser and exact-pixel regression evidence.\n- Kept owner, representative-drive, wider-world, support-matrix and physical-device gates open.\n''',encoding='utf-8')
(PLAY/'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 064\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full service-worker and offline behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 55: a deterministic North Berwick visual-coherence candidate across all five Buttercup Drive locations. No owner approval, physical-device qualification, deployment, RC or GA is claimed.\n''',encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 064 static deployment contract\n\nCanonical origin: https://reborn.tahai.net\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nDeploy the full website ZIP as static files. Apply _redirects and _headers. Preserve JavaScript, JSON, WebManifest, GLB and ZIP MIME types. Missing assets must return HTTP 404 rather than index.html. Serve /play/sw.js with Service-Worker-Allowed: /play/ and no-store. No backend, account, telemetry, runtime third-party API or cloud save is required.\n''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 55 / Build 064\nRuntime: {RUNTIME}\nSource baseline: exact Pass 54 full website SHA-256 {BASELINE['inputSha256']}\n\nPass 55 adds north-berwick-presentation.js, its versioned contract, production world integration, route-audit evidence and exact image baselines. It makes no survey, owner-approval, physical-device, RC or GA claim.\n''',encoding='utf-8')
# status / continuation / workspace
write_json(W/'GA_STATUS.json',{'schema':'reborn-ga-status-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'pre-RC','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'humanAndDeviceGates':{'C06':'pending','D04':'pending','E03':'pending','E04':'pending','J02':'pending-owner-support-matrix-approval','J03':'pending-physical-device-evidence','D05':'provisional-candidate-pending-approved-target'},'rollbackBaseline':BASELINE_RELEASE,'releaseClaimsNotMade':['D04 complete','D05 complete','RC','GA','owner approval','physical-device certification','production deployment','storefront approval']})
(W/'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 55 / Build 064 — `{RUNTIME}`.\n\nPass 55 advances D04 and D05 through a deterministic production-world coherence candidate for all five Buttercup Drive locations. It does not close them. Owner model/driving approval, the human route, physical-device sessions, support-matrix approval and wider-world acceptance remain pending.\n\nRollback input: exact Pass 54 six-artifact package described in `baseline/pass54-package-manifest.json`.\n''',encoding='utf-8')
(W/'README.md').write_text(f'''# 99½ REBORN Pass 55 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 55 / Build 064. It retains the exact Pass 54 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` refreshes exact source hashes and the offline shell.\n- `python tools/run_ga_gate.py` runs the fail-closed aggregate gate.\n- `npm run build` builds the six deterministic artifacts.\n- `npm run validate` validates the exact release bytes.\n''',encoding='utf-8')
# history / roadmap
hp=SITE/'roadmap/build-history.json';hist=json.loads(hp.read_text());hist['version']=RUNTIME;hist['build']='064';entry={'build':'064','pass':55,'name':TITLE,'notes':'A deterministic North Berwick production-world coherence candidate now covers the five Buttercup Drive locations at rich-desktop and lower-mobile tiers. Owner and physical-device acceptance remain pending.'};hist['history']=[entry]+[x for x in hist.get('history',[]) if str(x.get('build')) not in {'064','Build 064'}];write_json(hp,hist)
rp2=SITE/'roadmap/roadmap-manifest.json';road=json.loads(rp2.read_text());road.update({'version':RUNTIME,'build':BUILD,'pass':PASS,'currentRelease':{'label':'Build 064 — North Berwick Coherence Candidate','summary':'Five production route districts are visually differentiated; D04/D05 and owner/device acceptance remain open.'},'nextCandidates':['C06/D04/E03/E04 — owner vertical-slice acceptance','J02/J03 — owner support matrix and physical-device sessions','D05 — expand only after the representative target is approved'],'currentBuild':{'build':BUILD,'pass':PASS,'label':'Build 064 — North Berwick Coherence Candidate'},'current':{'label':'Build 064 — North Berwick Coherence Candidate','summary':'The route presentation target is stronger and independently testable, but not owner-approved.'}});write_json(rp2,road)
# qualification page manifest current identity
qmp=SITE/'qualification/qualification-manifest.json';qm=json.loads(qmp.read_text());qm.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD});write_json(qmp,qm)
# package
pkg=json.loads((W/'package.json').read_text());pkg.update({'name':'reborn-pass-55-north-berwick-coherence','version':'0.61.0','description':'99½ REBORN Pass 55 / Build 064 North Berwick coherence candidate workspace'});pkg['scripts']['build']='python tools/build_release.py --output /mnt/data/REBORN-PASS-55-RELEASE';pkg['scripts']['validate']='python tools/validate_release.py --release /mnt/data/REBORN-PASS-55-RELEASE';pkg['scripts']['test:pass55']='node tests/pass55-systems.test.cjs && python tests/pass55-browser.py';write_json(W/'package.json',pkg)
# pass54 suite now expects expanded current registry
p54=TESTS/'pass54-systems.test.cjs';s=p54.read_text();s=s.replace("registry owns exactly 32 suites and 805 assertions","registry owns exactly 34 suites and 855 assertions").replace("{passed:805,failed:0,blocked:1,suites:32}","{passed:855,failed:0,blocked:1,suites:34}");p54.write_text(s)
print(json.dumps({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'prefix':PREFIX,'registry':registry['expectedTotals'],'baseline':BASELINE_RELEASE['fullWebsiteSha256']},indent=2))
