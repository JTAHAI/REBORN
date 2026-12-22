#!/usr/bin/env python3
from __future__ import annotations
import hashlib,json,re
from pathlib import Path

W=Path(__file__).resolve().parents[1]
SITE=W/'src/website';PLAY=SITE/'play';TESTS=W/'tests'
OLD_RUNTIME='0.59.0-source-boundaries-p062';RUNTIME='0.60.0-qualification-gate-p063'
OLD_CACHE='f53boundaries62';CACHE='f54qualify63'
OLD_PASS=53;PASS=54;OLD_BUILD=62;BUILD=63
OLD_PREFIX='REBORN-PASS-53-SOURCE-BOUNDARIES';PREFIX='REBORN-PASS-54-QUALIFICATION-GATE'
OLD_STANDALONE=f'{OLD_PREFIX}-Standalone.zip';STANDALONE=f'{PREFIX}-Standalone.zip'
TITLE='Qualification Gate & Support Policy'
COMPLETED=['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01']
THIS=['J01'];ADVANCED=['J02','J03','D04','C06','E03','E04'];NEXT=['C06','D04','E03','E04','J02','J03']
BASELINE=json.loads((W/'baseline/pass53-package-manifest.json').read_text())
BASELINE_RELEASE={'runtime':BASELINE['runtime'],'pass':BASELINE['pass'],'build':BASELINE['build'],'fullWebsiteFilename':BASELINE['inputFilename'],'fullWebsiteSha256':BASELINE['inputSha256'],'standaloneSha256':BASELINE['externalStandalone']['sha256'],'evidenceSha256':BASELINE['evidenceSha256'],'verificationSha256':BASELINE['verificationSha256'],'readmeSha256':BASELINE['readmeSha256'],'playIndexSha256':BASELINE['playIndexSha256'],'sourceTreeSha256':BASELINE['sourceTreeSha256'],'note':'Hashes identify the exact Pass 53 package used as the Pass 54 source baseline.'}

def sha(p:Path)->str:return hashlib.sha256(p.read_bytes()).hexdigest()
def write_json(p:Path,v):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(v,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def protected(path):
    lowered=[str(x).lower() for x in path]
    return any(x in lowered for x in ('baseline','sourcebaseline')) or any(x.startswith('previous') or x.startswith('rollback') for x in lowered) or 'history' in lowered

def update_json(value,path=()):
    if isinstance(value,dict):
        out={k:update_json(v,path+(k,)) for k,v in value.items()}
        if not protected(path):
            if value.get('runtime')==OLD_RUNTIME:out['runtime']=RUNTIME
            if value.get('version')==OLD_RUNTIME:out['version']=RUNTIME
            if value.get('cacheTag')==OLD_CACHE:out['cacheTag']=CACHE
            if value.get('pass')==OLD_PASS and value.get('build')==OLD_BUILD:
                out['pass']=PASS;out['build']=BUILD
            elif value.get('runtime')==OLD_RUNTIME:
                if value.get('pass')==OLD_PASS:out['pass']=PASS
                if value.get('build')==OLD_BUILD:out['build']=BUILD
        return out
    if isinstance(value,list):return [update_json(x,path) for x in value]
    if isinstance(value,str) and not protected(path):
        return value.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    return value

# Current machine-readable site identities. Generated source/shell files are refreshed later.
for p in SITE.rglob('*'):
    if not p.is_file() or p.name in {'release-source.json','shell-manifest.json'} or p.suffix.lower() not in {'.json','.webmanifest'}:continue
    try:v=json.loads(p.read_text(encoding='utf-8'))
    except Exception:continue
    write_json(p,update_json(v))

# Production JavaScript and game entry use one exact candidate identity.
for p in [*PLAY.glob('*.js'),PLAY/'index.html']:
    s=p.read_text(encoding='utf-8')
    s=s.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    s=re.sub(r'\bPASS\s*=\s*53\b','PASS=54',s);s=re.sub(r'\bBUILD\s*=\s*62\b','BUILD=63',s)
    s=s.replace('pass:53,build:62','pass:54,build:63').replace('"pass":53,"build":62','"pass":54,"build":63')
    s=s.replace('Build 062','Build 063').replace('BUILD 062','BUILD 063')
    if p.name in {'photo-mode.js','save-lifecycle.js'}:
        s=s.replace(r'/^0\.59\.0-source-boundaries-p062$/',r'/^0\.60\.0-qualification-gate-p063$/')
        s=s.replace('c.pass!==53||c.build!==62','c.pass!==54||c.build!==63')
        if p.name=='photo-mode.js': s=s.replace('m.build||62','m.build||63')
    if p.name=='offline-shell.js': s=s.replace('/^pass53-source-boundaries-[a-f0-9]{20}$/','/^pass54-qualification-gate-[a-f0-9]{20}$/')
    p.write_text(s,encoding='utf-8')

# Active tests execute against the new exact candidate while retaining historic field names/hashes.
for p in TESTS.rglob('*'):
    if not p.is_file() or p.suffix.lower() not in {'.py','.cjs','.js'}:continue
    s=p.read_text(encoding='utf-8')
    s=s.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    replacements={
      "'pass': 53, 'build': 62":"'pass': 54, 'build': 63",'"pass": 53, "build": 62':'"pass": 54, "build": 63',
      'pass:53,build:62':'pass:54,build:63','pass: 53, build: 62':'pass: 54, build: 63',
      "get('pass') == 53":"get('pass') == 54","get('build') == 62":"get('build') == 63",
      'get("pass") == 53':'get("pass") == 54','get("build") == 62':'get("build") == 63',
      'pass=53':'pass=54','build=62':'build=63','PASS=53':'PASS=54','BUILD=62':'BUILD=63',
      'Build 062':'Build 063','BUILD 062':'BUILD 063',
      'assert.equal(c.pass,53)':'assert.equal(c.pass,54)','assert.equal(c.build,62)':'assert.equal(c.build,63)',
      'assert.equal(m.pass,53)':'assert.equal(m.pass,54)','assert.equal(m.build,62)':'assert.equal(m.build,63)',
      'assert.equal(validated.pass,53)':'assert.equal(validated.pass,54)','assert.equal(validated.build,62)':'assert.equal(validated.build,63)',
      "'PASS-53' in x['download']":"'PASS-54' in x['download']",
      "'pass': 53":"'pass': 54", "'build': 62":"'build': 63",
    }
    for a,b in replacements.items():s=s.replace(a,b)
    p.write_text(s,encoding='utf-8')

# Update active static HTML/TXT current-release links and cache tags; historic pass README files remain untouched.
for p in SITE.rglob('*'):
    if not p.is_file() or p.suffix.lower() not in {'.html','.txt','.md','.xml'}:continue
    if p.name.startswith('PASS-') and p.name!='PASS-54-QUALIFICATION-GATE-README.txt':continue
    s=p.read_text(encoding='utf-8')
    s=s.replace(OLD_RUNTIME,RUNTIME).replace(OLD_CACHE,CACHE).replace(OLD_STANDALONE,STANDALONE)
    s=s.replace('BUILD 062','BUILD 063').replace('Build 062','Build 063')
    p.write_text(s,encoding='utf-8')

# Source-boundary contract retains Build 062 hashes as historical anchors and adds current exact hashes.
boundary_path=PLAY/'contracts/source-boundaries-contract.json';boundary=json.loads(boundary_path.read_text())
boundary.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'engineering-complete'})
idx=PLAY/'index.html';boundary['entry'].update({'currentBytes':idx.stat().st_size,'currentSha256':sha(idx),'build63Bytes':idx.stat().st_size,'build63Sha256':sha(idx),'nonEmptyInlineRuntimeScripts':0})
for row in boundary['modules']:
    f=PLAY/row['file'];row.update({'currentModuleSha256':sha(f),'currentModuleBytes':f.stat().st_size,'build63ModuleSha256':sha(f),'build63ModuleBytes':f.stat().st_size})
helper=PLAY/boundary['diagnostic']['file'];boundary['diagnostic'].update({'sha256':sha(helper),'currentSha256':sha(helper)})
write_json(boundary_path,boundary)

# Exact release record.
release_path=SITE/'release.json';release=json.loads(release_path.read_text())
release.update({'game':RUNTIME,'runtime':RUNTIME,'pass':PASS,'build':BUILD,'title':TITLE,'cacheTag':CACHE,'standaloneZip':STANDALONE,'previousRelease':OLD_RUNTIME,'status':'playable-pre-alpha','launchCheck':'shiproom-browser-preflight-v19-build063','packageSource':'Pass 54 adds one canonical fail-closed aggregate test registry and runner, a pinned proposed support/performance contract, and a local-only physical-device qualification recorder. J01 is engineering-complete; J02 and J03 remain pending owner matrix approval and real reviewed physical-device evidence.','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'sourceBaseline':BASELINE_RELEASE})
release.setdefault('runtimeContracts',{})['qualification']={'contractSchema':'reborn-qualification-contract-v1','aggregateRegistrySchema':'reborn-ga-gate-registry-v1','aggregateSuites':32,'expectedPassed':805,'expectedFailed':0,'expectedBlocked':1,'j01EngineeringComplete':True,'j02OwnerApproved':False,'j03PhysicalEvidenceComplete':False,'requiredProfiles':['desktopChromiumIntegrated','desktopChromiumDiscrete','androidChromeMidrangeTouch'],'localOnly':True,'networkUpload':False}
release['runtimeContracts']['sourceBoundaries'].update({'status':'engineering-complete','currentRuntime':RUNTIME})
release.setdefault('workOrderStatus',{}).update({'J01':'engineering-complete-canonical-fail-closed-aggregate-gate','J02':'policy-locked-pending-owner-support-matrix-and-hardware-floor-approval','J03':'local-evidence-workflow-ready-pending-reviewed-physical-device-sessions'})
release['gaReadiness']={'status':'pre-RC','aggregateGate':'engineering-complete','supportMatrix':'pending-owner-approval','physicalQualification':'pending','ownerAcceptance':'pending','rc':False,'ga':False}
write_json(release_path,release);write_json(PLAY/'release.json',release)

# Current homepage release section and badges.
home_path=SITE/'index.html';home=home_path.read_text(encoding='utf-8')
home=home.replace('RUNTIME SOURCE BOUNDARIES','QUALIFICATION GATE').replace('P51 / B060','P54 / B063')
start=home.find('<section aria-labelledby="current-build-title" class="current-build" id="current-build">')
end=home.find('<section aria-labelledby="legacy-title"',start)
if start>=0 and end>start:
    section=f'''<section aria-labelledby="current-build-title" class="current-build" id="current-build"><div class="page-width"><header class="build-heading" data-reveal=""><div><p class="eyebrow">03 / CURRENT ROAD</p><h2 id="current-build-title">Every required automated test now has one gate.<br/><em>Hardware claims still need real hardware.</em></h2></div><div class="build-stamp"><span>PACKAGE SOURCE</span><b>P54 / B063</b><small>STATIC · FRONTEND ONLY</small></div></header><div aria-label="Build 063 statistics" class="build-metrics" data-reveal=""><div><strong>32</strong><span>registered test suites</span></div><div><strong>805</strong><span>required assertions</span></div><div><strong>0</strong><span>accepted failed assertions</span></div><div><strong>1</strong><span>separate environment blocker</span></div></div><div class="feature-grid"><article class="feature-card" data-reveal=""><span class="feature-index">01</span><h3>Fail-closed aggregate gate</h3><p>New executable test files cannot hide outside the registry. Missing, stale, duplicate, failed or skipped required evidence blocks the package.</p><small>J01 engineering-complete.</small></article><article class="feature-card" data-reveal=""><span class="feature-index">02</span><h3>Pinned support proposal</h3><p>Desktop Chromium integrated/discrete and Android Chrome touch profiles now have fixed targets, durations and long-frame review rules.</p><small>J02 still requires Justin's approval.</small></article><article class="feature-card" data-reveal=""><span class="feature-index">03</span><h3>Local device evidence</h3><p>The production scheduler can record active presented frames while separating loading, menus, pauses, hidden tabs and shader work.</p><small>No upload endpoint. No manufactured result.</small></article><article class="feature-card" data-reveal=""><span class="feature-index">04</span><h3>Physical qualification stays honest</h3><p>Exact-candidate identity, explicit device attestation, required checks and reviewed long frames are mandatory before any record can qualify.</p><small>J03 remains pending real devices.</small></article></div><div class="build-actions build-actions-primary" data-reveal=""><a class="button" href="/play/?build={CACHE}">Take the current build for a drive <span aria-hidden="true">↗</span></a><a class="secondary-button" href="/qualification/">Open qualification policy ↗</a><a class="secondary-button" download href="/downloads/{STANDALONE}">Download standalone ZIP ↓</a><a class="secondary-button" href="/compatibility/">Compatibility matrix ↗</a></div><details class="engineering-index" data-reveal=""><summary>Engineering evidence and QA tools</summary><p>These local tools support reproducible testing; they are not required to enjoy the game.</p><div class="engineering-link-grid"><a href="/qualification/">Qualification gate</a><a href="/performance-lab/">Performance lab</a><a href="/input-lab/">Input lab</a><a href="/audio-lab/">Audio lab</a><a href="/photo-mode/">Photo mode</a><a href="/launch-check/">Launch check</a><a href="/content-completion/">Completion proof</a><a href="/hosting/">Hosting contract</a><a href="/source-boundaries/">Source boundaries</a><a href="/release-source.json">Packaged source provenance</a><a href="/roadmap/">Build history</a></div></details></div></section>'''
    home=home[:start]+section+home[end:]
home=home.replace('CURRENT · BUILD 063 · RUNTIME SOURCE BOUNDARIES','CURRENT · BUILD 063 · QUALIFICATION GATE')
home_path.write_text(home,encoding='utf-8')

# Compatibility page is now explicit about proposed versus measured support.
cp=SITE/'compatibility/index.html';c=cp.read_text(encoding='utf-8')
c=c.replace('BUILD 28 · PASS 22 · COMPATIBILITY KIT','PASS 54 · BUILD 063 · SUPPORT POLICY')
c=c.replace('This pass adds a public compatibility and performance-readiness hub for playtesters. It documents browser/GPU expectations, storage checks, recommended launch settings, and manual device-report fields without adding telemetry or pretending to certify every phone, GPU, browser, or driver.','The required support proposal is now machine-readable and fixed for this candidate. J02 remains pending owner approval, and J03 remains pending real desktop, Android, keyboard, controller, touch and soak evidence.')
c=c.replace('<strong>Manual evidence only.</strong> No analytics, telemetry, FPS collector, hardware fingerprinting, or hosted reporting service was added. Testers copy/export their own notes.','<strong>Proposed—not certified.</strong> The game now has a local recorder, but no analytics, telemetry, hosted benchmark, automatic upload, owner matrix approval or physical-device certification is claimed.')
c=c.replace('Build 28 · Pass 33 · Compatibility Kit','Pass 54 · Build 063 · Support Policy')
cp.write_text(c,encoding='utf-8')

# PWA and current static release records.
manifest_path=PLAY/'manifest.webmanifest';manifest=json.loads(manifest_path.read_text());manifest.update({'name':'99½ REBORN — Build 063 Qualification Gate','short_name':'REBORN 063','start_url':f'./?build={CACHE}'});write_json(manifest_path,manifest)
(SITE/'PASS-54-QUALIFICATION-GATE-README.txt').write_text(f'''99½ REBORN — PASS 54 / BUILD 063\n{TITLE}\nRuntime: {RUNTIME}\n\nJ01 is engineering-complete: one canonical registry owns every executable automated suite, rejects unregistered tests, requires fresh transcripts and machine evidence, and fails closed on missing, stale, duplicate, timed-out, failed or skipped required work.\n\nJ02 and J03 are advanced but remain open. The proposed support matrix and performance thresholds are code-locked pending owner approval. A local-only recorder can collect exact-candidate physical-device evidence, but no hardware, owner, RC or GA approval is inferred.\n\nNo backend, account, telemetry, upload endpoint, ads, payments, microtransactions or mandatory cloud save was added.\n''',encoding='utf-8')
(SITE/'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 54 / Build 063 — {TITLE}\n\n- J01 engineering-complete with one fail-closed aggregate registry and runner.\n- 32 required suites and 805 expected assertions are declared in one source of truth.\n- Unregistered executable tests and stale or missing evidence fail the gate.\n- Proposed desktop and Android targets are pinned pending owner approval.\n- Local-only physical-device recording is available; no physical result is claimed.\n\nHuman/device gates C06, D04, E03, E04, J02 and J03 remain pending. Production deployment is not claimed.\n''',encoding='utf-8')
(PLAY/'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 063\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full service-worker and offline behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 54: a canonical fail-closed aggregate gate and a local-only device qualification recorder. Press Ctrl+Alt+Q to open the recorder, or launch with ?qualification=1.\n\nNo owner approval, physical-device qualification, deployment, RC or GA status is claimed.\n''',encoding='utf-8')
(SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 063 static deployment contract\n\nCanonical origin: https://reborn.tahai.net\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nDeploy the full website ZIP contents as static files. Apply _redirects and _headers. Preserve JavaScript, JSON, WebManifest, GLB and ZIP MIME types. Missing assets must return HTTP 404 and must not return index.html. Serve /play/sw.js with Service-Worker-Allowed: /play/ and no-store. The worker scope is /play/.\n\nThe qualification recorder is local-only and exports JSON only after explicit user action. No backend, account, telemetry, runtime third-party API or cloud save is required.\n''',encoding='utf-8')
(SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 54 / Build 063\nRuntime: {RUNTIME}\nSource baseline: exact Pass 53 full website SHA-256 {BASELINE['inputSha256']}\n\nPass 54 adds qualification-contract.json, qualification-recorder.js, qualification-lab.js, ga-gate-registry.json, run_ga_gate.py and direct Node/Chromium tests. J01 is engineering-complete only when the exact aggregate report passes. J02 and J03 remain open pending owner matrix approval and real reviewed device evidence.\n\nNo Git commit, production deployment, physical-device certification, RC or GA is claimed for this local artifact.\n''',encoding='utf-8')

# Current records and continuation.
write_json(W/'GA_STATUS.json',{'schema':'reborn-ga-status-v1','runtime':RUNTIME,'pass':PASS,'build':BUILD,'status':'pre-RC','completedWorkOrders':COMPLETED,'completedThisPass':THIS,'advancedWorkOrders':ADVANCED,'nextReadyWorkOrders':NEXT,'humanAndDeviceGates':{'C06':'pending','D04':'pending','E03':'pending','E04':'pending','J02':'pending-owner-support-matrix-approval','J03':'pending-physical-device-evidence'},'rollbackBaseline':BASELINE_RELEASE,'releaseClaimsNotMade':['RC','GA','owner approval','physical-device certification','production deployment','storefront approval']})
(W/'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 54 / Build 063 — `{RUNTIME}`.\n\nCompleted this pass: J01. Advanced without false closure: J02 and J03.\n\nThe canonical aggregate gate owns all executable suites. The proposed support policy and local physical-device recorder are ready, but owner matrix approval and reviewed physical-device sessions remain pending. C06, D04, E03 and E04 are also still open, so D05–D07 remain blocked on the approved representative target.\n\nRollback input: exact Pass 53 six-artifact package described in `baseline/pass53-package-manifest.json`.\n''',encoding='utf-8')
(W/'README.md').write_text(f'''# 99½ REBORN Pass 54 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 54 / Build 063. It retains the exact Pass 53 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` — refresh exact identities, source hashes and offline shell.\n- `python tools/run_ga_gate.py` — run the fail-closed aggregate gate.\n- `npm run build` — build the six deterministic artifacts.\n- `npm run validate` — validate the exact release bytes.\n''',encoding='utf-8')

# Build history and roadmap.
hp=SITE/'roadmap/build-history.json';hist=json.loads(hp.read_text());hist['version']=RUNTIME;hist['build']='063';entry={'build':'063','pass':54,'name':TITLE,'notes':'J01 engineering-complete: one fail-closed aggregate registry owns every executable suite. J02/J03 policy and local recording workflow are ready, but owner and physical-device evidence remain pending.'};hist['history']=[entry]+[x for x in hist.get('history',[]) if str(x.get('build')) not in {'063','Build 063'}];write_json(hp,hist)
rp=SITE/'roadmap/roadmap-manifest.json';road=json.loads(rp.read_text());road.update({'version':RUNTIME,'build':BUILD,'pass':PASS,'currentRelease':{'label':'Build 063 — Qualification Gate','summary':'J01 is complete; support-matrix approval and physical qualification remain open.'},'nextCandidates':['C06/D04/E03/E04 — owner vertical-slice acceptance','J02/J03 — owner support matrix and physical-device sessions'],'currentBuild':{'build':BUILD,'pass':PASS,'label':'Build 063 — Qualification Gate'},'current':{'label':'Build 063 — Qualification Gate','summary':'Automated test completeness is fail-closed; hardware and owner claims remain pending.'}});write_json(rp,road)

# Qualification page machine manifest remains exact.
qmp=SITE/'qualification/qualification-manifest.json';qm=json.loads(qmp.read_text());qm.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD});write_json(qmp,qm)
print(json.dumps({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'completedThisPass':THIS,'baseline':BASELINE_RELEASE['fullWebsiteSha256']},indent=2))
