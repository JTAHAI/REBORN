#!/usr/bin/env python3
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

W = Path(__file__).resolve().parents[1]
SITE = W / 'src/website'
PLAY = SITE / 'play'
TESTS = W / 'tests'
OLD_RUNTIME = '0.61.0-north-berwick-coherence-p064'
RUNTIME = '0.62.0-north-berwick-world-p065'
OLD_CACHE = 'f55coherence64'
CACHE = 'f56world65'
OLD_PASS, PASS = 55, 56
OLD_BUILD, BUILD = 64, 65
OLD_PREFIX = 'REBORN-PASS-55-NORTH-BERWICK-COHERENCE'
PREFIX = 'REBORN-PASS-56-NORTH-BERWICK-WORLD'
OLD_STANDALONE = f'{OLD_PREFIX}-Standalone.zip'
STANDALONE = f'{PREFIX}-Standalone.zip'
TITLE = 'North Berwick World Expansion Candidate'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01']
THIS: list[str] = []
ADVANCED = ['D04','D05','C06','E03','E04','J02','J03']
NEXT = ['C06','D04','E03','E04','J02','J03','D05']
BASELINE = json.loads((W / 'baseline/pass55-package-manifest.json').read_text(encoding='utf-8'))
BASELINE_RELEASE = {
    'runtime': BASELINE['runtime'], 'pass': BASELINE['pass'], 'build': BASELINE['build'],
    'fullWebsiteFilename': BASELINE['inputFilename'], 'fullWebsiteSha256': BASELINE['inputSha256'],
    'standaloneSha256': BASELINE['externalStandalone']['sha256'], 'evidenceSha256': BASELINE['evidenceSha256'],
    'verificationSha256': BASELINE['verificationSha256'], 'readmeSha256': BASELINE['readmeSha256'],
    'playIndexSha256': BASELINE['playIndexSha256'], 'sourceTreeSha256': BASELINE['sourceTreeSha256'],
    'note': 'Hashes identify the exact Pass 55 package used as the Pass 56 source baseline.'
}


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def protected(path: tuple[object, ...]) -> bool:
    low = [str(item).lower() for item in path]
    return any(item in low for item in ('baseline', 'sourcebaseline', 'previousrelease', 'rollbackbaseline')) or 'history' in low


def update_json(value: object, path: tuple[object, ...] = ()) -> object:
    if isinstance(value, dict):
        out = {key: update_json(item, path + (key,)) for key, item in value.items()}
        if not protected(path):
            original_runtime = value.get('runtime')
            if original_runtime == OLD_RUNTIME:
                out['runtime'] = RUNTIME
                if value.get('pass') == OLD_PASS: out['pass'] = PASS
                if value.get('build') == OLD_BUILD: out['build'] = BUILD
            if value.get('version') == OLD_RUNTIME: out['version'] = RUNTIME
            if value.get('cacheTag') == OLD_CACHE: out['cacheTag'] = CACHE
            if value.get('pass') == OLD_PASS and value.get('build') == OLD_BUILD:
                out['pass'], out['build'] = PASS, BUILD
        return out
    if isinstance(value, list):
        return [update_json(item, path) for item in value]
    if isinstance(value, str) and not protected(path):
        return (value.replace(OLD_RUNTIME, RUNTIME)
                     .replace(OLD_CACHE, CACHE)
                     .replace(OLD_STANDALONE, STANDALONE)
                     .replace('shiproom-browser-preflight-v20-build064', 'shiproom-browser-preflight-v21-build065'))
    return value


# Current machine-readable identities. Build history and rollback records remain historical.
for path in SITE.rglob('*'):
    if not path.is_file() or path.name in {'release-source.json', 'shell-manifest.json'} or path.suffix.lower() not in {'.json', '.webmanifest'}:
        continue
    try:
        value = json.loads(path.read_text(encoding='utf-8'))
    except Exception:
        continue
    write_json(path, update_json(value))

# Production scripts and entry page.
for path in [*PLAY.glob('*.js'), PLAY / 'index.html']:
    text = path.read_text(encoding='utf-8')
    text = (text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
                .replace('shiproom-browser-preflight-v20-build064', 'shiproom-browser-preflight-v21-build065'))
    text = re.sub(r'\bPASS\s*=\s*55\b', 'PASS=56', text)
    text = re.sub(r'\bBUILD\s*=\s*64\b', 'BUILD=65', text)
    for old, new in [
        ('pass:55,build:64', 'pass:56,build:65'), ('pass: 55, build: 64', 'pass: 56, build: 65'),
        ('"pass":55,"build":64', '"pass":56,"build":65'), ('Build 064', 'Build 065'), ('BUILD 064', 'BUILD 065')
    ]:
        text = text.replace(old, new)
    if path.name in {'photo-mode.js', 'save-lifecycle.js'}:
        text = text.replace(r'/^0\.61\.0-north-berwick-coherence-p064$/', r'/^0\.62\.0-north-berwick-world-p065$/')
        text = text.replace('c.pass!==55||c.build!==64', 'c.pass!==56||c.build!==65')
        if path.name == 'photo-mode.js': text = text.replace('m.build||64', 'm.build||65')
    if path.name == 'offline-shell.js':
        text = text.replace('/^pass55-north-berwick-coherence-[a-f0-9]{20}$/', '/^pass56-north-berwick-world-[a-f0-9]{20}$/')
    path.write_text(text, encoding='utf-8')

# Retained tests execute against the current exact candidate while retaining historical suite names.
for path in TESTS.rglob('*'):
    if not path.is_file() or path.suffix.lower() not in {'.py', '.cjs', '.js'}:
        continue
    text = path.read_text(encoding='utf-8')
    text = text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
    replacements = {
        "'pass': 55, 'build': 64": "'pass': 56, 'build': 65",
        '"pass": 55, "build": 64': '"pass": 56, "build": 65',
        'pass:55,build:64': 'pass:56,build:65', 'pass: 55, build: 64': 'pass: 56, build: 65',
        "get('pass') == 55": "get('pass') == 56", "get('build') == 64": "get('build') == 65",
        'get("pass") == 55': 'get("pass") == 56', 'get("build") == 64': 'get("build") == 65',
        'pass=55': 'pass=56', 'build=64': 'build=65', 'PASS=55': 'PASS=56', 'BUILD=64': 'BUILD=65',
        'Build 064': 'Build 065', 'BUILD 064': 'BUILD 065',
        'assert.equal(c.pass,55)': 'assert.equal(c.pass,56)', 'assert.equal(c.build,64)': 'assert.equal(c.build,65)',
        'assert.equal(m.pass,55)': 'assert.equal(m.pass,56)', 'assert.equal(m.build,64)': 'assert.equal(m.build,65)',
        'assert.equal(validated.pass,55)': 'assert.equal(validated.pass,56)', 'assert.equal(validated.build,64)': 'assert.equal(validated.build,65)',
        "'PASS-55' in x['download']": "'PASS-56' in x['download']",
        "'pass': 55": "'pass': 56", "'build': 64": "'build': 65",
    }
    for old, new in replacements.items(): text = text.replace(old, new)
    path.write_text(text, encoding='utf-8')

# Public current-build text. Historical PASS readmes remain untouched.
for path in SITE.rglob('*'):
    if not path.is_file() or path.suffix.lower() not in {'.html', '.txt', '.md', '.xml'}:
        continue
    if path.name.startswith('PASS-'):
        continue
    text = path.read_text(encoding='utf-8')
    text = (text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
                .replace('BUILD 064', 'BUILD 065').replace('Build 064', 'Build 065')
                .replace('NORTH BERWICK COHERENCE', 'NORTH BERWICK WORLD')
                .replace('North Berwick Coherence', 'North Berwick World Expansion')
                .replace('/north-berwick-coherence/', '/north-berwick-world/'))
    path.write_text(text, encoding='utf-8')

# Release config.
config = json.loads((W / 'release-config.json').read_text(encoding='utf-8'))
config.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'cacheTag': CACHE, 'prefix': PREFIX})
write_json(W / 'release-config.json', config)

# Canonical aggregate registry.
registry_path = TESTS / 'ga-gate-registry.json'
registry = json.loads(registry_path.read_text(encoding='utf-8'))
registry.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'workOrder': 'J01'})
new_suites = [
    {'id':'pass56-systems','category':'world-presentation','command':['{node}','tests/pass56-systems.test.cjs'],'expectedPassed':45,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':300,'transcript':'evidence/pass56-systems.txt','machineEvidence':['evidence/pass56-systems.json'],'summaryEvidence':'evidence/pass56-systems.json','clearPaths':[]},
    {'id':'world-visual-regression','category':'visual-regression','command':['{python}','tests/world-visual-regression.py'],'expectedPassed':16,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':1800,'transcript':'evidence/world-visual-regression.txt','machineEvidence':['evidence/world-visual-regression.json'],'summaryEvidence':'evidence/world-visual-regression.json','clearPaths':['evidence/world-visual-regression']},
    {'id':'pass56-browser','category':'world-presentation-browser','command':['{python}','tests/pass56-browser.py'],'expectedPassed':24,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':1200,'transcript':'evidence/pass56-browser.txt','machineEvidence':['evidence/pass56-browser.json'],'summaryEvidence':'evidence/pass56-browser.json','clearPaths':[]},
]
ids = {suite['id'] for suite in new_suites}
registry['suites'] = [suite for suite in registry['suites'] if suite['id'] not in ids] + new_suites
registry['expectedTotals'] = {'passed': 940, 'failed': 0, 'blocked': 1, 'suites': 37}
write_json(registry_path, registry)

# Source-boundary identity (hashes are refreshed again by finalize_source.py after shell generation).
boundary_path = PLAY / 'contracts/source-boundaries-contract.json'
boundary = json.loads(boundary_path.read_text(encoding='utf-8'))
boundary.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'status': 'engineering-complete'})
write_json(boundary_path, boundary)

# Release identity and current contracts.
release_path = SITE / 'release.json'
release = json.loads(release_path.read_text(encoding='utf-8'))
release.update({
    'game': RUNTIME, 'runtime': RUNTIME, 'version': RUNTIME, 'pass': PASS, 'build': BUILD, 'title': TITLE,
    'cacheTag': CACHE, 'standaloneZip': STANDALONE, 'previousRelease': OLD_RUNTIME, 'status': 'playable-pre-alpha',
    'launchCheck': 'shiproom-browser-preflight-v21-build065',
    'packageSource': 'Pass 56 expands deterministic production presentation into seven additional North Berwick districts and connects the wider hometown to the established Buttercup Drive route. It remains an engineering candidate; D04, D05, owner approval and physical-device evidence remain open.',
    'completedWorkOrders': COMPLETED, 'completedThisPass': THIS, 'advancedWorkOrders': ADVANCED,
    'nextReadyWorkOrders': NEXT, 'sourceBaseline': BASELINE_RELEASE,
})
release.setdefault('runtimeContracts', {})['northBerwickWorld'] = {
    'schema': 'reborn-north-berwick-world-v1', 'contractId': 'north-berwick-world-coherence-v1',
    'districtsRepresented': 11, 'expansionClusters': 7, 'richDesktopMinimumProps': 3000,
    'balancedMinimumProps': 1400, 'lowerMobileMinimumProps': 300,
    'worldCriticalPreserved': True, 'ownerVisualApproval': 'pending', 'd05WorldExpansion': 'pending'
}
release['runtimeContracts']['loadRecovery'].update({'resources': 6, 'bundleId': 'north-berwick-driving-bundle-v2'})
release['runtimeContracts']['qualification'].update({'aggregateSuites': 37, 'expectedPassed': 940, 'expectedFailed': 0, 'expectedBlocked': 1})
release.setdefault('workOrderStatus', {}).update({
    'D04': 'engineering-capture-candidate-expanded-pending-human-route-and-physical-evidence',
    'D05': 'wider-north-berwick-engineering-candidate-pending-approved-vertical-slice-target-and-owner-review',
    'C06': 'pending-owner-buttercup-visual-approval', 'E03': 'pending-owner-driving-feel-approval',
    'E04': 'pending-physical-input-and-device-evidence',
})
release['gaReadiness'] = {
    'status': 'pre-RC', 'aggregateGate': 'engineering-complete',
    'representativeRoute': 'engineering-candidate-pending-owner-and-device-acceptance',
    'northBerwickExpansion': 'wider-world-engineering-candidate-not-closed',
    'supportMatrix': 'pending-owner-approval', 'physicalQualification': 'pending',
    'ownerAcceptance': 'pending', 'rc': False, 'ga': False,
}
release['loadRecoveryContract'] = 'reborn-load-recovery-contract-v1 / six-resource North Berwick bundle'
release['loadRecoveryPolicy'] = {'resources': 6, 'atomicCommit': True, 'automaticRetry': False, 'saveResetOnFailure': False}
write_json(release_path, release)
write_json(PLAY / 'release.json', release)

# Homepage current-build section.
home_path = SITE / 'index.html'
home = home_path.read_text(encoding='utf-8')
start = home.index('<section aria-labelledby="current-build-title"')
end = home.index('<section aria-labelledby="legacy-title"', start)
section = f'''<section aria-labelledby="current-build-title" class="current-build" id="current-build"><div class="page-width"><header class="build-heading" data-reveal><div><p class="eyebrow">03 / CURRENT ROAD</p><h2 id="current-build-title">North Berwick now extends beyond the showcase route.</h2><p>Build 065 adds deterministic production-world identity to seven additional hometown districts while preserving the five Buttercup Drive landmarks. This is a wider-world engineering candidate—not owner approval, physical-device qualification, or a survey-perfect reconstruction claim.</p></div><div class="build-badge">PASS 56<br><strong>BUILD 065</strong></div></header><div class="build-grid"><article data-reveal><span>01</span><h3>Eleven mapped district identities</h3><p>The established route landmarks now connect to Town Office / Police, Cumberland Farms, William Hill Fire Station, Hurd Manor, Mary Hurd Academy, Pratt &amp; Whitney, and Noble High School.</p></article><article data-reveal><span>02</span><h3>Three deterministic quality tiers</h3><p>Rich desktop, balanced, and lower mobile preserve all world-critical objects while reducing only optional secondary dressing.</p></article><article data-reveal><span>03</span><h3>Fourteen fixed world comparisons</h3><p>Seven expanded districts are frozen at rich-desktop and lower-mobile sizes with exact pixel and repeat-byte regression checks.</p></article><article data-reveal><span>04</span><h3>Approval remains honest</h3><p>D04, D05, C06, E03, E04, J02, and J03 remain open until owner review and physical-device evidence exist.</p></article></div><div class="build-actions build-actions-primary" data-reveal><a class="button" href="/play/?build={CACHE}">Drive the wider candidate <span aria-hidden="true">↗</span></a><a class="secondary-button" href="/north-berwick-world/">Review wider-world evidence ↗</a><a class="secondary-button" download href="/downloads/{STANDALONE}">Download standalone ZIP ↓</a><a class="secondary-button" href="/qualification/">Qualification policy ↗</a></div><details class="engineering-index" data-reveal><summary>Engineering evidence and QA tools</summary><div class="engineering-link-grid"><a href="/north-berwick-world/">North Berwick world candidate</a><a href="/north-berwick-coherence/">Route candidate</a><a href="/qualification/">Qualification gate</a><a href="/performance-lab/">Performance lab</a><a href="/input-lab/">Input lab</a><a href="/photo-mode/">Photo mode</a><a href="/content-completion/">Completion proof</a><a href="/hosting/">Hosting contract</a><a href="/source-boundaries/">Source boundaries</a><a href="/release-source.json">Packaged source provenance</a><a href="/roadmap/">Build history</a></div></details></div></section>'''
home = home[:start] + section + home[end:]
home = home.replace('BUILD 065 · NORTH BERWICK COHERENCE', 'BUILD 065 · NORTH BERWICK WORLD')
home = home.replace('NORTH BERWICK COHERENCE', 'NORTH BERWICK WORLD')
home_path.write_text(home, encoding='utf-8')

# Wider-world evidence page.
proof = SITE / 'north-berwick-world'
proof.mkdir(exist_ok=True)
(proof / 'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>North Berwick World Expansion Candidate · 99½ REBORN</title><link rel="stylesheet" href="/styles.css?v={CACHE}"></head><body><main class="page-width proof-page"><p class="eyebrow">PASS 56 · BUILD 065 · ENGINEERING CANDIDATE</p><h1>North Berwick beyond the showcase route</h1><p>Seven additional districts now receive deterministic production presentation layered over the existing attributed hometown geometry. Together with the established route landmarks, the candidate represents eleven mapped district identities.</p><section><h2>Seven expanded districts</h2><ul><li>Town Office / Police Department</li><li>Cumberland Farms</li><li>William Hill Fire Station</li><li>Hurd Manor / The Lady Mary Inn</li><li>Mary Hurd Academy</li><li>Pratt &amp; Whitney campus</li><li>Noble High School</li></ul></section><section><h2>Tier contract</h2><p>Rich desktop retains all authored dressing, balanced keeps a deterministic subset, and lower mobile keeps every world-critical object while removing optional secondary detail.</p></section><section><h2>Still pending</h2><p>D05 is not closed. Owner review, the human representative drive, physical desktop/mobile sessions, handling approval, and support-matrix approval remain explicit gates.</p></section><p><a href="/play/?build={CACHE}">Open Build 065</a> · <a href="/play/contracts/north-berwick-world-contract.json">World contract</a> · <a href="/play/contracts/north-berwick-world-captures.json">Capture contract</a></p></main></body></html>''', encoding='utf-8')
write_json(proof / 'world-manifest.json', {
    'schema': 'reborn-north-berwick-world-page-v1', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD,
    'contract': '/play/contracts/north-berwick-world-contract.json',
    'captures': '/play/contracts/north-berwick-world-captures.json',
    'districtsRepresented': 11, 'expansionClusters': 7,
    'ownerVisualApproval': 'pending', 'd05WorldExpansion': 'pending'
})

# PWA, readmes, provenance and status.
manifest_path = PLAY / 'manifest.webmanifest'
manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
manifest.update({'name': '99½ REBORN — Build 065 North Berwick World Expansion', 'short_name': 'REBORN 065', 'start_url': f'./?build={CACHE}'})
write_json(manifest_path, manifest)
(SITE / 'PASS-56-NORTH-BERWICK-WORLD-README.txt').write_text(f'''99½ REBORN — PASS 56 / BUILD 065\n{TITLE}\nRuntime: {RUNTIME}\n\nThis engineering pass expands the actual North Berwick production world into seven additional districts, for eleven mapped district identities when combined with the Buttercup Drive landmarks. Rich-desktop, balanced and lower-mobile tiers preserve every world-critical object.\n\nD04, D05, C06, E03, E04, J02 and J03 remain open. No owner approval, physical-device qualification, RC or GA status is inferred.\n''', encoding='utf-8')
(SITE / 'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 56 / Build 065 — {TITLE}\n\n- Added deterministic production presentation to seven additional North Berwick districts.\n- Added a balanced quality tier and preserved all world-critical objects at every tier.\n- Added fourteen fixed world captures with exact pixel, repeat-byte and destructive comparator checks.\n- Expanded the North Berwick atomic load bundle from four to six validated resources.\n- Kept owner, route, D05, support-matrix and physical-device gates open.\n''', encoding='utf-8')
(PLAY / 'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 065\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full service-worker and offline behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 56: a wider North Berwick production-world candidate spanning eleven mapped district identities. No owner approval, physical-device qualification, deployment, RC or GA is claimed.\n''', encoding='utf-8')
(SITE / 'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 065 static deployment contract\n\nCanonical origin: https://reborn.tahai.net\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nDeploy the full website ZIP as static files. Apply _redirects and _headers. Preserve JavaScript, JSON, WebManifest, GLB and ZIP MIME types. Missing assets must return HTTP 404 rather than index.html. Serve /play/sw.js with Service-Worker-Allowed: /play/ and no-store. No backend, account, telemetry, runtime third-party API or cloud save is required.\n''', encoding='utf-8')
(SITE / 'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 56 / Build 065\nRuntime: {RUNTIME}\nSource baseline: exact Pass 55 full website SHA-256 {BASELINE['inputSha256']}\n\nPass 56 adds north-berwick-world-expansion.js, two versioned world contracts, production integration, fourteen image baselines and a six-resource atomic North Berwick load bundle. It makes no survey, owner-approval, physical-device, RC or GA claim.\n''', encoding='utf-8')
write_json(W / 'GA_STATUS.json', {
    'schema': 'reborn-ga-status-v1', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'status': 'pre-RC',
    'completedWorkOrders': COMPLETED, 'completedThisPass': THIS, 'advancedWorkOrders': ADVANCED,
    'nextReadyWorkOrders': NEXT,
    'humanAndDeviceGates': {'C06':'pending','D04':'pending','E03':'pending','E04':'pending','J02':'pending-owner-support-matrix-approval','J03':'pending-physical-device-evidence','D05':'wider-world-candidate-pending-approved-target-and-owner-review'},
    'rollbackBaseline': BASELINE_RELEASE,
    'releaseClaimsNotMade': ['D04 complete','D05 complete','RC','GA','owner approval','physical-device certification','production deployment','storefront approval']
})
(W / 'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 56 / Build 065 — `{RUNTIME}`.\n\nPass 56 expands the North Berwick engineering candidate into seven additional districts and fourteen fixed world comparisons. D05 remains open pending owner approval of the representative target and wider-world review.\n\nRollback input: exact Pass 55 six-artifact package described in `baseline/pass55-package-manifest.json`.\n''', encoding='utf-8')
(W / 'README.md').write_text(f'''# 99½ REBORN Pass 56 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 56 / Build 065. It retains the exact Pass 55 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` refreshes exact source hashes and the offline shell.\n- `python tools/run_ga_gate.py` runs the fail-closed aggregate gate.\n- `npm run build` builds the six deterministic artifacts.\n- `npm run validate` validates the exact release bytes.\n''', encoding='utf-8')

# Build history and roadmap.
history_path = SITE / 'roadmap/build-history.json'
history = json.loads(history_path.read_text(encoding='utf-8'))
history['version'] = RUNTIME
history['build'] = '065'
entry = {'build':'065','pass':56,'name':TITLE,'notes':'Seven additional North Berwick districts now use deterministic production presentation at rich-desktop, balanced and lower-mobile tiers. Owner and physical-device acceptance remain pending.'}
history['history'] = [entry] + [item for item in history.get('history', []) if str(item.get('build')) not in {'065','Build 065'}]
write_json(history_path, history)
roadmap_path = SITE / 'roadmap/roadmap-manifest.json'
roadmap = json.loads(roadmap_path.read_text(encoding='utf-8'))
roadmap.update({
    'version': RUNTIME, 'build': BUILD, 'pass': PASS,
    'currentRelease': {'label':'Build 065 — North Berwick World Expansion Candidate','summary':'Seven additional districts expand the production hometown; D04/D05 and owner/device acceptance remain open.'},
    'nextCandidates': ['C06/D04/E03/E04 — owner vertical-slice acceptance','J02/J03 — owner support matrix and physical-device sessions','D05 — review and refine the wider North Berwick candidate'],
    'currentBuild': {'build':BUILD,'pass':PASS,'label':'Build 065 — North Berwick World Expansion Candidate'},
    'current': {'label':'Build 065 — North Berwick World Expansion Candidate','summary':'The wider hometown is deterministic and independently testable, but not owner-approved.'}
})
write_json(roadmap_path, roadmap)

# Package scripts.
package_path = W / 'package.json'
package = json.loads(package_path.read_text(encoding='utf-8'))
package.update({'name':'reborn-pass-56-north-berwick-world','version':'0.62.0','description':'99½ REBORN Pass 56 / Build 065 North Berwick world expansion candidate workspace'})
package['scripts']['build'] = 'python tools/build_release.py --output /mnt/data/REBORN-PASS-56-RELEASE'
package['scripts']['validate'] = 'python tools/validate_release.py --release /mnt/data/REBORN-PASS-56-RELEASE'
package['scripts']['test:world-visual'] = 'python tests/world-visual-regression.py'
package['scripts']['test:pass56'] = 'node tests/pass56-systems.test.cjs && python tests/pass56-browser.py'
write_json(package_path, package)

# Existing aggregate ownership test follows the current exact registry.
p54 = TESTS / 'pass54-systems.test.cjs'
text = p54.read_text(encoding='utf-8')
text = re.sub(r"registry owns exactly \d+ suites and \d+ assertions", 'registry owns exactly 37 suites and 940 assertions', text)
text = re.sub(r"\{passed:\d+,failed:0,blocked:1,suites:\d+\}", '{passed:940,failed:0,blocked:1,suites:37}', text)
p54.write_text(text, encoding='utf-8')

print(json.dumps({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'prefix':PREFIX,'registry':registry['expectedTotals'],'baseline':BASELINE_RELEASE['fullWebsiteSha256']}, indent=2))
