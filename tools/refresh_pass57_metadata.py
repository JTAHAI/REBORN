#!/usr/bin/env python3
from __future__ import annotations

import json
import re
from pathlib import Path

W = Path(__file__).resolve().parents[1]
SITE = W / 'src/website'
PLAY = SITE / 'play'
TESTS = W / 'tests'
TOOLS = W / 'tools'

OLD_RUNTIME = '0.62.0-north-berwick-world-p065'
RUNTIME = '0.63.0-blackwater-coherence-p066'
OLD_CACHE = 'f56world65'
CACHE = 'f57blackwater66'
OLD_PASS, PASS = 56, 57
OLD_BUILD, BUILD = 65, 66
OLD_PREFIX = 'REBORN-PASS-56-NORTH-BERWICK-WORLD'
PREFIX = 'REBORN-PASS-57-BLACKWATER-COHERENCE'
OLD_STANDALONE = f'{OLD_PREFIX}-Standalone.zip'
STANDALONE = f'{PREFIX}-Standalone.zip'
TITLE = 'Blackwater Chapter & Activity Coherence Candidate'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01']
THIS: list[str] = []
ADVANCED = ['D04','D05','D06','C06','E03','E04','J02','J03']
NEXT = ['C06','D04','E03','E04','J02','J03','D05','D06']
BASELINE = json.loads((W / 'baseline/pass56-package-manifest.json').read_text(encoding='utf-8'))
BASELINE_RELEASE = {
    'runtime': BASELINE['runtime'], 'pass': BASELINE['pass'], 'build': BASELINE['build'],
    'fullWebsiteFilename': BASELINE['inputFilename'], 'fullWebsiteSha256': BASELINE['inputSha256'],
    'standaloneSha256': BASELINE['externalStandalone']['sha256'], 'evidenceSha256': BASELINE['evidenceSha256'],
    'verificationSha256': BASELINE['verificationSha256'], 'readmeSha256': BASELINE['readmeSha256'],
    'playIndexSha256': BASELINE['playIndexSha256'], 'sourceTreeSha256': BASELINE['sourceTreeSha256'],
    'note': 'Hashes identify the exact Pass 56 package used as the Pass 57 source baseline.'
}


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
            if value.get('runtime') == OLD_RUNTIME:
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
                     .replace('shiproom-browser-preflight-v21-build065', 'shiproom-browser-preflight-v22-build066'))
    return value


# Current JSON/webmanifest identities. Historical baseline/rollback fields are protected.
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
                .replace('shiproom-browser-preflight-v21-build065', 'shiproom-browser-preflight-v22-build066'))
    text = re.sub(r'\bPASS\s*=\s*56\b', 'PASS=57', text)
    text = re.sub(r'\bBUILD\s*=\s*65\b', 'BUILD=66', text)
    for old, new in [
        ('pass:56,build:65', 'pass:57,build:66'), ('pass: 56, build: 65', 'pass: 57, build: 66'),
        ('"pass":56,"build":65', '"pass":57,"build":66'), ('Build 065', 'Build 066'), ('BUILD 065', 'BUILD 066')
    ]:
        text = text.replace(old, new)
    if path.name in {'photo-mode.js', 'save-lifecycle.js'}:
        text = text.replace(r'/^0\.62\.0-north-berwick-world-p065$/', r'/^0\.63\.0-blackwater-coherence-p066$/')
        text = text.replace('c.pass!==56||c.build!==65', 'c.pass!==57||c.build!==66')
        if path.name == 'photo-mode.js': text = text.replace('m.build||65', 'm.build||66')
    if path.name == 'offline-shell.js':
        text = text.replace('/^pass56-north-berwick-world-[a-f0-9]{20}$/', '/^pass57-blackwater-coherence-[a-f0-9]{20}$/')
    path.write_text(text, encoding='utf-8')

# Retained test/tool files execute against the current candidate while retaining historical suite names.
for root in (TESTS, TOOLS):
    for path in root.rglob('*'):
        if not path.is_file() or path.suffix.lower() not in {'.py', '.cjs', '.js'}:
            continue
        if path.name.startswith('refresh_pass'):
            continue
        text = path.read_text(encoding='utf-8')
        text = text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
        replacements = {
            "'pass': 56, 'build': 65": "'pass': 57, 'build': 66",
            '"pass": 56, "build": 65': '"pass": 57, "build": 66',
            'pass:56,build:65': 'pass:57,build:66', 'pass: 56, build: 65': 'pass: 57, build: 66',
            "get('pass') == 56": "get('pass') == 57", "get('build') == 65": "get('build') == 66",
            'get("pass") == 56': 'get("pass") == 57', 'get("build") == 65': 'get("build") == 66',
            'pass=56': 'pass=57', 'build=65': 'build=66', 'PASS=56': 'PASS=57', 'BUILD=65': 'BUILD=66',
            'Build 065': 'Build 066', 'BUILD 065': 'BUILD 066',
            'assert.equal(c.pass,56)': 'assert.equal(c.pass,57)', 'assert.equal(c.build,65)': 'assert.equal(c.build,66)',
            'assert.equal(m.pass,56)': 'assert.equal(m.pass,57)', 'assert.equal(m.build,65)': 'assert.equal(m.build,66)',
            'assert.equal(validated.pass,56)': 'assert.equal(validated.pass,57)', 'assert.equal(validated.build,65)': 'assert.equal(validated.build,66)',
            "'PASS-56' in x['download']": "'PASS-57' in x['download']",
            "'pass': 56": "'pass': 57", "'build': 65": "'build': 66",
        }
        for old, new in replacements.items(): text = text.replace(old, new)
        path.write_text(text, encoding='utf-8')

# Current public identities. Historical PASS readmes remain untouched.
for path in SITE.rglob('*'):
    if not path.is_file() or path.suffix.lower() not in {'.html', '.txt', '.md', '.xml'}:
        continue
    if path.name.startswith('PASS-'):
        continue
    text = path.read_text(encoding='utf-8')
    text = (text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
                .replace('BUILD 065', 'BUILD 066').replace('Build 065', 'Build 066'))
    path.write_text(text, encoding='utf-8')

# Release config.
config_path = W / 'release-config.json'
config = json.loads(config_path.read_text(encoding='utf-8'))
config.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'cacheTag': CACHE, 'prefix': PREFIX})
write_json(config_path, config)

# Canonical aggregate registry.
registry_path = TESTS / 'ga-gate-registry.json'
registry = json.loads(registry_path.read_text(encoding='utf-8'))
registry.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'workOrder': 'J01'})
new_suites = [
    {'id':'pass57-systems','category':'world-presentation','command':['{node}','tests/pass57-systems.test.cjs'],'expectedPassed':50,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':300,'transcript':'evidence/pass57-systems.txt','machineEvidence':['evidence/pass57-systems.json'],'summaryEvidence':'evidence/pass57-systems.json','clearPaths':[]},
    {'id':'blackwater-visual-regression','category':'visual-regression','command':['{python}','tests/blackwater-visual-regression.py'],'expectedPassed':16,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':1800,'transcript':'evidence/blackwater-visual-regression.txt','machineEvidence':['evidence/blackwater-visual-regression.json'],'summaryEvidence':'evidence/blackwater-visual-regression.json','clearPaths':['evidence/blackwater-visual-regression']},
    {'id':'pass57-browser','category':'world-presentation-browser','command':['{python}','tests/pass57-browser.py'],'expectedPassed':23,'expectedFailed':0,'expectedBlocked':0,'timeoutSeconds':1200,'transcript':'evidence/pass57-browser.txt','machineEvidence':['evidence/pass57-browser.json'],'summaryEvidence':'evidence/pass57-browser.json','clearPaths':[]},
]
ids = {suite['id'] for suite in new_suites}
registry['suites'] = [suite for suite in registry['suites'] if suite['id'] not in ids] + new_suites
registry['expectedTotals'] = {'passed': 1029, 'failed': 0, 'blocked': 1, 'suites': 40}
write_json(registry_path, registry)

# Source-boundary identity; exact hashes are refreshed by finalize_source.py.
boundary_path = PLAY / 'contracts/source-boundaries-contract.json'
boundary = json.loads(boundary_path.read_text(encoding='utf-8'))
boundary.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'status': 'engineering-complete'})
write_json(boundary_path, boundary)

# Release identity and candidate contracts.
release_path = SITE / 'release.json'
release = json.loads(release_path.read_text(encoding='utf-8'))
release.update({
    'game': RUNTIME, 'runtime': RUNTIME, 'version': RUNTIME, 'pass': PASS, 'build': BUILD, 'title': TITLE,
    'cacheTag': CACHE, 'standaloneZip': STANDALONE, 'previousRelease': OLD_RUNTIME, 'status': 'playable-pre-alpha',
    'launchCheck': 'shiproom-browser-preflight-v22-build066',
    'packageSource': 'Pass 57 adds deterministic production presentation and fixed image-regression coverage across all retained Blackwater chapters and standalone activities. It remains an engineering candidate; D06, owner approval and physical-device evidence remain open.',
    'completedWorkOrders': COMPLETED, 'completedThisPass': THIS, 'advancedWorkOrders': ADVANCED,
    'nextReadyWorkOrders': NEXT, 'sourceBaseline': BASELINE_RELEASE,
})
release.setdefault('runtimeContracts', {})['blackwaterPresentation'] = {
    'schema': 'reborn-blackwater-presentation-v1', 'contractId': 'blackwater-chapter-activity-coherence-v1',
    'clusters': 7, 'activities': 7, 'richDesktopMinimumProps': 1500,
    'balancedMinimumProps': 650, 'lowerMobileMinimumProps': 200,
    'activityCriticalPreserved': True, 'ownerWorldApproval': 'pending', 'd06BlackwaterCoherence': 'pending',
}
release['runtimeContracts']['qualification'].update({'aggregateSuites': 40, 'expectedPassed': 1029, 'expectedFailed': 0, 'expectedBlocked': 1})
release.setdefault('workOrderStatus', {}).update({
    'D04': 'engineering-capture-candidate-expanded-pending-human-route-and-physical-evidence',
    'D05': 'wider-north-berwick-engineering-candidate-pending-approved-vertical-slice-target-and-owner-review',
    'D06': 'blackwater-chapter-and-activity-engineering-candidate-pending-approved-standard-owner-review-and-physical-evidence',
    'C06': 'pending-owner-buttercup-visual-approval', 'E03': 'pending-owner-driving-feel-approval',
    'E04': 'pending-physical-input-and-device-evidence',
})
release['gaReadiness'] = {
    'status': 'pre-RC', 'aggregateGate': 'engineering-complete',
    'representativeRoute': 'engineering-candidate-pending-owner-and-device-acceptance',
    'northBerwickExpansion': 'wider-world-engineering-candidate-not-closed',
    'blackwaterCoherence': 'chapter-and-activity-engineering-candidate-not-closed',
    'supportMatrix': 'pending-owner-approval', 'physicalQualification': 'pending',
    'ownerAcceptance': 'pending', 'rc': False, 'ga': False,
}
write_json(release_path, release)
write_json(PLAY / 'release.json', release)

# Homepage current-build section.
home_path = SITE / 'index.html'
home = home_path.read_text(encoding='utf-8')
start = home.index('<section aria-labelledby="current-build-title"')
end = home.index('<section aria-labelledby="legacy-title"', start)
section = f'''<section aria-labelledby="current-build-title" class="current-build" id="current-build"><div class="page-width"><header class="build-heading" data-reveal><div><p class="eyebrow">03 / CURRENT ROAD</p><h2 id="current-build-title">Blackwater now carries distinct chapter and activity identity.</h2><p>Build 066 adds deterministic production presentation to Motorworks, First Light, the mill district, harbor waterfront, Coast Road, pursuit alleys, and Breaker Yard. This is an engineering candidate—not owner approval, physical-device qualification, RC, or GA.</p></div><div class="build-badge">PASS 57<br><strong>BUILD 066</strong></div></header><div class="build-grid"><article data-reveal><span>01</span><h3>Seven coherent Blackwater districts</h3><p>Every retained chapter and standalone activity now drives through identifiable authored presentation rather than one generic industrial grid.</p></article><article data-reveal><span>02</span><h3>Activity-critical detail survives</h3><p>Rich desktop, balanced, and lower mobile preserve all mission-critical authored objects while scaling optional secondary detail.</p></article><article data-reveal><span>03</span><h3>Fourteen fixed comparisons</h3><p>Seven activity views are frozen at rich-desktop and lower-mobile sizes with exact pixels, repeat-byte checks, and a destructive comparator test.</p></article><article data-reveal><span>04</span><h3>Approval remains explicit</h3><p>D04, D05, D06, C06, E03, E04, J02, and J03 remain open until owner review and physical-device evidence exist.</p></article></div><div class="build-actions build-actions-primary" data-reveal><a class="button" href="/play/?build={CACHE}">Drive the Blackwater candidate <span aria-hidden="true">↗</span></a><a class="secondary-button" href="/blackwater-coherence/">Review Blackwater evidence ↗</a><a class="secondary-button" download href="/downloads/{STANDALONE}">Download standalone ZIP ↓</a><a class="secondary-button" href="/qualification/">Qualification policy ↗</a></div><details class="engineering-index" data-reveal><summary>Engineering evidence and QA tools</summary><div class="engineering-link-grid"><a href="/blackwater-coherence/">Blackwater candidate</a><a href="/north-berwick-world/">North Berwick world candidate</a><a href="/north-berwick-coherence/">Buttercup route candidate</a><a href="/qualification/">Qualification gate</a><a href="/performance-lab/">Performance lab</a><a href="/input-lab/">Input lab</a><a href="/photo-mode/">Photo mode</a><a href="/content-completion/">Completion proof</a><a href="/hosting/">Hosting contract</a><a href="/source-boundaries/">Source boundaries</a><a href="/release-source.json">Packaged source provenance</a><a href="/roadmap/">Build history</a></div></details></div></section>'''
home = home[:start] + section + home[end:]
home_path.write_text(home, encoding='utf-8')

# Blackwater evidence page.
proof = SITE / 'blackwater-coherence'
proof.mkdir(exist_ok=True)
(proof / 'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blackwater Coherence Candidate · 99½ REBORN</title><link rel="stylesheet" href="/styles.css?v={CACHE}"></head><body><main class="page-width proof-page"><p class="eyebrow">PASS 57 · BUILD 066 · ENGINEERING CANDIDATE</p><h1>Blackwater chapters and activities now have distinct production identity.</h1><p>Seven authored districts cover the four retained chapters and Harbor Run, Lose the Tail, and Breaker Yard without changing gameplay geometry or pretending owner/device acceptance has occurred.</p><section><h2>Seven activity districts</h2><ul><li>Motorworks / starting garage</li><li>First Light / Mill Street gateway</li><li>Blackwater mill district</li><li>Harbor waterfront</li><li>Coast Road</li><li>Pursuit alleys</li><li>Breaker Yard arena</li></ul></section><section><h2>Tier contract</h2><p>Rich desktop retains all authored dressing, balanced keeps a deterministic subset, and lower mobile keeps every activity-critical object while removing optional secondary detail.</p></section><section><h2>Still pending</h2><p>D06 is not closed. Owner review of the approved presentation standard, physical desktop/mobile evidence, and the earlier Buttercup/route/driving gates remain explicit.</p></section><p><a href="/play/?build={CACHE}&audit=blackwater-audit">Open the Blackwater audit</a> · <a href="/play/contracts/blackwater-presentation-contract.json">Presentation contract</a> · <a href="/play/contracts/blackwater-captures.json">Capture contract</a></p></main></body></html>''', encoding='utf-8')
write_json(proof / 'blackwater-manifest.json', {
    'schema': 'reborn-blackwater-page-v1', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD,
    'contract': '/play/contracts/blackwater-presentation-contract.json',
    'captures': '/play/contracts/blackwater-captures.json',
    'clusters': 7, 'activities': 7,
    'ownerWorldApproval': 'pending', 'd06BlackwaterCoherence': 'pending',
})

# PWA/readmes/status.
manifest_path = PLAY / 'manifest.webmanifest'
manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
manifest.update({'name': '99½ REBORN — Build 066 Blackwater Coherence', 'short_name': 'REBORN 066', 'start_url': f'./?build={CACHE}'})
write_json(manifest_path, manifest)
(SITE / 'PASS-57-BLACKWATER-COHERENCE-README.txt').write_text(f'''99½ REBORN — PASS 57 / BUILD 066\n{TITLE}\nRuntime: {RUNTIME}\n\nThis engineering pass adds deterministic production presentation to seven Blackwater chapter/activity districts and fourteen fixed rich-desktop/lower-mobile comparisons. All activity-critical authored objects remain present at every quality tier.\n\nD04, D05, D06, C06, E03, E04, J02 and J03 remain open. No owner approval, physical-device qualification, RC or GA status is inferred.\n''', encoding='utf-8')
(SITE / 'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 57 / Build 066 — {TITLE}\n\n- Added seven deterministic Blackwater presentation districts spanning every retained chapter and activity.\n- Preserved all activity-critical authored objects across rich-desktop, balanced and lower-mobile tiers.\n- Added fourteen fixed Blackwater comparisons and a destructive image-comparator proof.\n- Added a production Blackwater audit path with real pursuit and arena agents.\n- Kept D06, owner, support-matrix and physical-device gates open.\n''', encoding='utf-8')
(PLAY / 'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 066\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full service-worker and offline behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 57: coherent Blackwater production presentation across all four chapters and three standalone activities. No owner approval, physical-device qualification, deployment, RC or GA is claimed.\n''', encoding='utf-8')
(SITE / 'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 066 static deployment contract\n\nCanonical origin: https://reborn.tahai.net\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nDeploy the full website ZIP as static files. Apply _redirects and _headers. Preserve JavaScript, JSON, WebManifest, GLB and ZIP MIME types. Missing assets must return HTTP 404 rather than index.html. Serve /play/sw.js with Service-Worker-Allowed: /play/ and no-store. No backend, account, telemetry, runtime third-party API or cloud save is required.\n''', encoding='utf-8')
(SITE / 'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 57 / Build 066\nRuntime: {RUNTIME}\nSource baseline: exact Pass 56 full website SHA-256 {BASELINE['inputSha256']}\n\nPass 57 adds blackwater-presentation.js, two versioned Blackwater contracts, production integration, fourteen image baselines and complete activity-mode audit coverage. It makes no owner-approval, physical-device, D06-complete, RC or GA claim.\n''', encoding='utf-8')
write_json(W / 'GA_STATUS.json', {
    'schema': 'reborn-ga-status-v1', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'status': 'pre-RC',
    'completedWorkOrders': COMPLETED, 'completedThisPass': THIS, 'advancedWorkOrders': ADVANCED,
    'nextReadyWorkOrders': NEXT,
    'humanAndDeviceGates': {
        'C06':'pending','D04':'pending','E03':'pending','E04':'pending',
        'J02':'pending-owner-support-matrix-approval','J03':'pending-physical-device-evidence',
        'D05':'wider-world-candidate-pending-approved-target-and-owner-review',
        'D06':'blackwater-engineering-candidate-pending-approved-standard-owner-review-and-physical-evidence',
    },
    'rollbackBaseline': BASELINE_RELEASE,
    'releaseClaimsNotMade': ['D04 complete','D05 complete','D06 complete','RC','GA','owner approval','physical-device certification','production deployment','storefront approval'],
})
(W / 'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 57 / Build 066 — `{RUNTIME}`.\n\nPass 57 adds a Blackwater chapter/activity coherence candidate with seven authored presentation districts and fourteen fixed visual comparisons. D06 remains open pending owner approval of the presentation standard and physical-device evidence.\n\nRollback input: exact Pass 56 six-artifact package described in `baseline/pass56-package-manifest.json`.\n''', encoding='utf-8')
(W / 'README.md').write_text(f'''# 99½ REBORN Pass 57 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 57 / Build 066. It retains the exact Pass 56 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` refreshes exact source hashes and the offline shell.\n- `python tools/run_ga_gate.py` runs the fail-closed aggregate gate.\n- `npm run build` builds the six deterministic artifacts.\n- `npm run validate` validates the exact release bytes.\n''', encoding='utf-8')

# Build history and roadmap.
history_path = SITE / 'roadmap/build-history.json'
history = json.loads(history_path.read_text(encoding='utf-8'))
history['version'] = RUNTIME
history['build'] = '066'
entry = {'build':'066','pass':57,'name':TITLE,'notes':'Seven Blackwater districts now provide deterministic chapter/activity identity across rich-desktop, balanced and lower-mobile tiers. D06 and owner/device acceptance remain pending.'}
history['history'] = [entry] + [item for item in history.get('history', []) if str(item.get('build')) not in {'066','Build 066'}]
write_json(history_path, history)
roadmap_path = SITE / 'roadmap/roadmap-manifest.json'
roadmap = json.loads(roadmap_path.read_text(encoding='utf-8'))
roadmap.update({
    'version': RUNTIME, 'build': BUILD, 'pass': PASS,
    'currentRelease': {'label':'Build 066 — Blackwater Chapter & Activity Coherence Candidate','summary':'Seven activity districts now give every retained Blackwater mode distinct production identity; D06 and owner/device acceptance remain open.'},
    'nextCandidates': ['C06/D04/E03/E04 — owner vertical-slice acceptance','J02/J03 — owner support matrix and physical-device sessions','D05/D06 — review and refine both world candidates'],
    'currentBuild': {'build':BUILD,'pass':PASS,'label':'Build 066 — Blackwater Chapter & Activity Coherence Candidate'},
    'current': {'label':'Build 066 — Blackwater Chapter & Activity Coherence Candidate','summary':'Blackwater is deterministic and independently testable, but not owner-approved or physically qualified.'},
})
write_json(roadmap_path, roadmap)

# Package scripts.
package_path = W / 'package.json'
package = json.loads(package_path.read_text(encoding='utf-8'))
package.update({'name':'reborn-pass-57-blackwater-coherence','version':'0.63.0','description':'99½ REBORN Pass 57 / Build 066 Blackwater chapter and activity coherence candidate workspace'})
package['scripts']['build'] = 'python tools/build_release.py --output /mnt/data/REBORN-PASS-57-RELEASE'
package['scripts']['validate'] = 'python tools/validate_release.py --release /mnt/data/REBORN-PASS-57-RELEASE'
package['scripts']['test:blackwater-visual'] = 'python tests/blackwater-visual-regression.py'
package['scripts']['test:pass57'] = 'node tests/pass57-systems.test.cjs && python tests/pass57-browser.py'
write_json(package_path, package)

# Existing aggregate ownership test follows the exact registry.
p54 = TESTS / 'pass54-systems.test.cjs'
text = p54.read_text(encoding='utf-8')
text = re.sub(r'registry owns exactly \d+ suites and \d+ assertions', 'registry owns exactly 40 suites and 1029 assertions', text)
text = re.sub(r'\{passed:\d+,failed:0,blocked:1,suites:\d+\}', '{passed:1029,failed:0,blocked:1,suites:40}', text)
p54.write_text(text, encoding='utf-8')

print(json.dumps({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'prefix':PREFIX,'registry':registry['expectedTotals'],'baseline':BASELINE_RELEASE['fullWebsiteSha256']}, indent=2))
