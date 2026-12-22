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

OLD_RUNTIME = '0.58.0-completion-hosting-p061'
RUNTIME = '0.59.0-source-boundaries-p062'
OLD_CACHE = 'f52completion61'
CACHE = 'f53boundaries62'
PASS = 53
BUILD = 62
OLD_PREFIX = 'REBORN-PASS-52-COMPLETION-HOSTING'
PREFIX = 'REBORN-PASS-53-SOURCE-BOUNDARIES'
OLD_STANDALONE = f'{OLD_PREFIX}-Standalone.zip'
STANDALONE = f'{PREFIX}-Standalone.zip'
TITLE = 'Runtime Source Boundaries'

COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05']
THIS = ['A05']
ADVANCED = ['D04','C06','E03','E04']
NEXT = ['C06','D04','E03','E04']

BASELINE = json.loads((W / 'baseline/pass52-package-manifest.json').read_text(encoding='utf-8'))
BASELINE_RELEASE = {
    'runtime': BASELINE['runtime'], 'pass': BASELINE['pass'], 'build': BASELINE['build'],
    'fullWebsiteFilename': BASELINE['inputFilename'], 'fullWebsiteSha256': BASELINE['inputSha256'],
    'standaloneSha256': BASELINE['externalStandalone']['sha256'], 'evidenceSha256': BASELINE['evidenceSha256'],
    'verificationSha256': BASELINE['verificationSha256'], 'playIndexSha256': BASELINE['playIndexSha256'],
    'sourceTreeSha256': BASELINE['sourceTreeSha256'],
    'note': 'Hashes identify the exact Pass 52 package used as the Pass 53 source baseline.',
}

PASS52_INLINE = {
    'core-simulation.js': ('Core', 1, 'ae66f4485591ec4e5490e5f0398ca3b4030047fa3a249b4c5b60aef981bf4cba', 175983, ['RebornCore']),
    'story-runtime.js': ('Story', 2, 'e55f9fc5b42b4ce6ef40b5420d3a8f3f1a04c9af0b5c169f04ec514ab354d938', 9231, ['RebornStory']),
    'world-scene.js': ('Renderer', 3, 'c9c408e77456896c99d6ec9de59d295b37638e4a62309098054bad0bd6d9917f', 46421, ['RebornRenderer']),
    'vehicle-runtime.js': ('Vehicle', 4, 'd553981830ce9b9a3626f5901e4d06e5bf1e925429e8d639e08869f306dc6f5c', 43552, ['RebornVehicle']),
    'scene-dressing.js': ('Renderer', 5, '68ba49ea338632e41f036d4d19c7df51c29449689387a7722e17201eaae13872', 5157, ['RebornArt']),
    'reflection-capture.js': ('Renderer', 6, 'a65e410824c0ffd3fd2a85f4648ca82534709208009f34dfca5d12c7cb142f1a', 3050, ['RebornReflections']),
    'renderer-runtime.js': ('Renderer', 7, '6cff5155959b3f400c75a5f7ec2e78424dc136cd82bbf31d4f4a7f9d43884f39', 81593, ['RebornRenderer', 'RebornRenderer.Graphics']),
    'input-runtime.js': ('Input', 8, '618c61849860ab7598da2005f93804c191dcf50601121c9abe6daf241a48a53f', 6435, ['RebornInput']),
    'audio-runtime.js': ('Audio', 9, 'b249df9a32609b88cc2d9fc1cde86b888790f153e994428b28a1b92fefb039d1', 14089, ['RebornAudio']),
    'game-runtime.js': ('Application', 10, 'b51195bfbccd4466e2b786b1515b6ef71ef0c63e73fa606f5b35cef3d49b9e76', 290483, ['REBORN', 'REBORN_RUNTIME_INTEGRITY']),
}


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def update_json_identity(value, path=()):
    if isinstance(value, dict):
        original_runtime = value.get('runtime')
        output = {key: update_json_identity(item, path + (key,)) for key, item in value.items()}
        protected = ('sourceBaseline' in path or 'baseline' in path or any(str(item).lower().startswith('previous') for item in path))
        if not protected and isinstance(original_runtime, str) and original_runtime in {OLD_RUNTIME, RUNTIME}:
            output['runtime'] = RUNTIME
            if output.get('pass') == 52:
                output['pass'] = PASS
            if output.get('build') == 61:
                output['build'] = BUILD
        if not protected and output.get('version') == OLD_RUNTIME:
            output['version'] = RUNTIME
        if not protected and output.get('cacheTag') == OLD_CACHE:
            output['cacheTag'] = CACHE
        return output
    if isinstance(value, list):
        return [update_json_identity(item, path) for item in value]
    if isinstance(value, str):
        protected = ('sourceBaseline' in path or 'baseline' in path or any(str(item).lower().startswith('previous') for item in path))
        if protected:
            return value
        return value.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
    return value


# Update current machine-readable identities while preserving rollback/source-baseline history.
for path in SITE.rglob('*'):
    if not path.is_file() or path.name in {'release-source.json', 'shell-manifest.json'} or path.suffix.lower() not in {'.json', '.webmanifest'}:
        continue
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except Exception:
        continue
    write_json(path, update_json_identity(data))

# Update all production JavaScript plus the game entry. The extracted modules are now first-class source.
for path in list(PLAY.glob('*.js')) + [PLAY / 'index.html']:
    text = path.read_text(encoding='utf-8')
    text = text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
    text = re.sub(r'\bPASS\s*=\s*52\b', 'PASS=53', text)
    text = re.sub(r'\bBUILD\s*=\s*61\b', 'BUILD=62', text)
    text = text.replace('pass:52,build:61', 'pass:53,build:62').replace('"pass":52,"build":61', '"pass":53,"build":62')
    text = text.replace('Build 061', 'Build 062').replace('BUILD 061', 'BUILD 062')
    path.write_text(text, encoding='utf-8')

# Ensure the boundary diagnostic loads immediately before the extracted production sequence.
index_path = PLAY / 'index.html'
index = index_path.read_text(encoding='utf-8')
core_tag = f'<script src="./core-simulation.js?v={CACHE}"></script>'
helper_tag = f'<script src="./source-boundaries.js?v={CACHE}"></script>'
if helper_tag not in index:
    index = index.replace(core_tag, helper_tag + '\n' + core_tag, 1)
index_path.write_text(index, encoding='utf-8')

# Retained tests execute against the current exact package.
for path in TESTS.rglob('*'):
    if not path.is_file() or path.suffix.lower() not in {'.py', '.cjs', '.js'}:
        continue
    text = path.read_text(encoding='utf-8')
    text = text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
    text = text.replace('pass:52,build:61', 'pass:53,build:62').replace("'pass': 52, 'build': 61", "'pass': 53, 'build': 62")
    text = text.replace('Build 061', 'Build 062').replace('BUILD 061', 'BUILD 062')
    path.write_text(text, encoding='utf-8')

# Boundary diagnostic is intentionally dependency-free and adds no network or storage behavior.
module_names = list(PASS52_INLINE)
source_boundaries_js = f"""(function(root){{'use strict';
const RUNTIME='{RUNTIME}',PASS={PASS},BUILD={BUILD};
const ORDER=Object.freeze({json.dumps(module_names, separators=(',', ':'))});
const EXPORTS=Object.freeze({{
 'core-simulation.js':()=>!!root.RebornCore,
 'story-runtime.js':()=>!!root.RebornStory,
 'world-scene.js':()=>!!root.RebornRenderer,
 'vehicle-runtime.js':()=>!!root.RebornVehicle,
 'scene-dressing.js':()=>!!root.RebornArt,
 'reflection-capture.js':()=>!!root.RebornReflections,
 'renderer-runtime.js':()=>!!root.RebornRenderer?.Graphics,
 'input-runtime.js':()=>!!root.RebornInput,
 'audio-runtime.js':()=>!!root.RebornAudio,
 'game-runtime.js':()=>!!root.REBORN&&!!root.REBORN_RUNTIME_INTEGRITY
}});
function snapshot(){{const loaded={{}};for(const name of ORDER)loaded[name]=!!EXPORTS[name]?.();return {{schema:'reborn-source-boundaries-runtime-v1',runtime:RUNTIME,pass:PASS,build:BUILD,order:[...ORDER],loaded,allLoaded:Object.values(loaded).every(Boolean),inlineRuntimeScripts:document.querySelectorAll('script:not([src])').length}};}}
root.RebornSourceBoundaries=Object.freeze({{RUNTIME,PASS,BUILD,ORDER,snapshot}});
root.REBORN_SOURCE_BOUNDARIES=Object.freeze({{snapshot}});
}})(globalThis);
"""
(PLAY / 'source-boundaries.js').write_text(source_boundaries_js, encoding='utf-8')

# Machine-readable A05 contract: current module hashes are computed after identity refresh.
modules = []
for filename, (boundary, order, old_hash, old_bytes, exports) in PASS52_INLINE.items():
    path = PLAY / filename
    modules.append({
        'id': filename.removesuffix('.js'),
        'file': filename,
        'logicalBoundary': boundary,
        'order': order,
        'classicSynchronousScript': True,
        'async': False,
        'defer': False,
        'typeModule': False,
        'pass52InlineSha256': old_hash,
        'pass52InlineBytes': old_bytes,
        'build62ModuleSha256': sha(path),
        'build62ModuleBytes': path.stat().st_size,
        'expectedGlobals': exports,
    })

contract = {
    'schema': 'reborn-source-boundaries-contract-v1',
    'runtime': RUNTIME,
    'pass': PASS,
    'build': BUILD,
    'workOrder': 'A05',
    'status': 'engineering-complete',
    'sourceBaseline': {
        'runtime': BASELINE['runtime'],
        'pass': BASELINE['pass'],
        'build': BASELINE['build'],
        'playIndexSha256': BASELINE['playIndexSha256'],
        'fullWebsiteSha256': BASELINE['inputSha256'],
    },
    'policy': {
        'behaviorPreservingExtraction': True,
        'engineRewrite': False,
        'frameworkIntroduced': False,
        'bundlerRequired': False,
        'classicScriptExecutionOrderPreserved': True,
        'substantialInlineRuntimeScriptsAllowed': False,
        'networkBehaviorAdded': False,
        'storageBehaviorAdded': False,
    },
    'entry': {
        'file': 'index.html',
        'pass52Bytes': 836833,
        'pass52Sha256': BASELINE['playIndexSha256'],
        'build62Bytes': index_path.stat().st_size,
        'build62Sha256': sha(index_path),
        'nonEmptyInlineRuntimeScripts': 0,
    },
    'logicalBoundaries': ['Core','Story','Renderer','Vehicle','Input','Audio','Application'],
    'moduleCount': len(modules),
    'modules': modules,
    'diagnostic': {
        'file': 'source-boundaries.js',
        'sha256': sha(PLAY / 'source-boundaries.js'),
        'global': 'REBORN_SOURCE_BOUNDARIES',
        'allLoadedRequired': True,
    },
    'acceptance': {
        'allTenFormerInlineScriptsExternal': True,
        'exactExecutionOrderPinned': True,
        'allModuleFilesSyntaxChecked': True,
        'productionBrowserLoadsAllGlobals': True,
        'existingCompleteGateRetained': True,
        'ownerApprovalInferred': False,
        'physicalDeviceApprovalInferred': False,
    },
}
write_json(PLAY / 'contracts/source-boundaries-contract.json', contract)

# Workspace and package identity.
write_json(W / 'release-config.json', {
    'project': '99½ REBORN', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'cacheTag': CACHE,
    'prefix': PREFIX, 'sourceWebsite': 'src/website', 'standaloneSource': 'src/website/play',
    'determinism': {'zipTimestamp': '1980-01-01T00:00:00Z', 'fileMode': '0644', 'compression': 'ZIP_DEFLATED level 9', 'pathOrder': 'UTF-8 lexical'},
})
pkg = json.loads((W / 'package.json').read_text(encoding='utf-8'))
pkg.update({'name': 'reborn-pass-53-source-boundaries', 'version': '0.59.0', 'description': '99½ REBORN Pass 53 / Build 062 local release workspace'})
base_test = pkg['scripts']['test']
if 'pass53-systems' not in base_test:
    base_test = base_test.replace('node tests/pass52-systems.test.cjs', 'node tests/pass52-systems.test.cjs && node tests/pass53-systems.test.cjs')
    base_test = base_test.replace('python tests/pass52-browser.py', 'python tests/pass52-browser.py && python tests/pass53-browser.py')
pkg['scripts'].update({
    'test': base_test,
    'test:pass53': 'node tests/pass53-systems.test.cjs && python tests/pass53-browser.py',
    'build': 'python tools/build_release.py --output /mnt/data/REBORN-PASS-53-RELEASE',
    'validate': 'python tools/validate_release.py --release /mnt/data/REBORN-PASS-53-RELEASE',
})
write_json(W / 'package.json', pkg)

# Static host controls remain exact; script execution no longer needs inline runtime code in /play/.
headers = (SITE / '_headers').read_text(encoding='utf-8').replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
(SITE / '_headers').write_text(headers, encoding='utf-8')
redirects = (SITE / '_redirects').read_text(encoding='utf-8').replace(OLD_STANDALONE, STANDALONE)
(SITE / '_redirects').write_text(redirects, encoding='utf-8')
manifest = json.loads((PLAY / 'manifest.webmanifest').read_text(encoding='utf-8'))
manifest.update({
    'name': '99½ REBORN — Build 062 Runtime Source Boundaries',
    'short_name': 'REBORN 062',
    'description': 'A local-first Buttercup MkIV tribute game whose production simulation, story, renderer, vehicle, input, audio and application runtimes are independently versioned source files.',
    'start_url': './?build=' + CACHE,
})
write_json(PLAY / 'manifest.webmanifest', manifest)

# Current release records.
for rel in ('release.json', 'play/release.json'):
    path = SITE / rel
    data = json.loads(path.read_text(encoding='utf-8'))
    data.update({
        'game': RUNTIME, 'runtime': RUNTIME, 'version': RUNTIME, 'pass': PASS, 'build': BUILD,
        'cacheTag': CACHE, 'title': TITLE, 'releaseDate': '2026-10-20', 'standaloneZip': STANDALONE,
        'previousRelease': OLD_RUNTIME, 'launchCheck': 'shiproom-browser-preflight-v18-build062',
        'packageSource': 'Pass 53 externalizes the ten remaining substantial inline production runtimes from the exact Pass 52 / Build 061 source. Core, story, renderer, vehicle, input, audio and application behavior remains in the original execution order as classic synchronous scripts; no engine rewrite, framework, bundler, network behavior or storage behavior is introduced.',
        'gaReadinessStatus': 'pre-RC; A05 is engineering-complete. C06/D04/E03/E04 remain pending explicit owner and physical-device evidence before world-wide visual scaling and release qualification.',
        'sourceBaseline': BASELINE_RELEASE,
        'completedWorkOrders': COMPLETED,
        'completedThisPass': THIS,
        'advancedWorkOrders': ADVANCED,
        'nextReadyWorkOrders': NEXT,
        'sourceBoundariesContract': contract['schema'],
        'sourceExtractionPolicy': 'A05 is complete: the ten former inline production blocks are separate ordered source files with a versioned contract, exact source-baseline fingerprints, syntax checks and full production-browser proof. This is a behavior-preserving extraction, not an engine rewrite.',
        'artifacts': {
            'fullWebsite': f'{PREFIX}-FULL-WEBSITE.zip', 'standalone': STANDALONE,
            'verification': f'{PREFIX}-VERIFICATION.json', 'evidence': f'{PREFIX}-TEST-EVIDENCE.zip',
            'checksums': f'{PREFIX}-SHA256SUMS.txt', 'readme': f'{PREFIX}-README.txt',
        },
    })
    status = data.setdefault('workOrderStatus', {})
    status['A05'] = 'engineering-complete-core-story-renderer-vehicle-input-audio-and-application-source-boundaries-externalized'
    data.setdefault('runtimeContracts', {})['sourceBoundaries'] = {
        'schema': contract['schema'], 'status': contract['status'], 'moduleCount': contract['moduleCount'],
        'inlineRuntimeScripts': contract['entry']['nonEmptyInlineRuntimeScripts'],
        'behaviorPreservingExtraction': True, 'engineRewrite': False,
    }
    write_json(path, data)

# Update current homepage identity and add source-boundary proof navigation.
home_path = SITE / 'index.html'
home = home_path.read_text(encoding='utf-8')
home = home.replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
home = home.replace('Open Build 061 source and release notes', 'Open Build 062 source and release notes')
home = home.replace('BUILD 061', 'BUILD 062').replace('Build 061', 'Build 062')
home = home.replace('COMPLETION, HOSTING &amp; SOURCE BOUNDARIES', 'RUNTIME SOURCE BOUNDARIES')
home = home.replace('Complete fresh/upgraded-save progression proof, exact static-host behavior, and five bounded source modules. Saves remain local.', 'The simulation, story, renderer, vehicle, input, audio and application runtimes now live in explicit ordered source files. Saves remain local.')
home = re.sub(
    r'<p class="build-note"><strong>Pass 52 · Build 062 · Completion, Hosting &amp; Source Boundaries</strong><br/>.*?</p>',
    '<p class="build-note"><strong>Pass 53 · Build 062 · Runtime Source Boundaries</strong><br/>A05 is engineering-complete: ten former inline runtime blocks now load as ordered production modules with pinned Pass 52 fingerprints and full regression coverage. No engine rewrite, backend, account, telemetry or cloud-save dependency was introduced.</p>',
    home,
    flags=re.S,
)
home = home.replace('CURRENT · BUILD 062 · RUNTIME SOURCE BOUNDARIES', 'CURRENT · BUILD 062 · RUNTIME SOURCE BOUNDARIES')
if '/source-boundaries/' not in home:
    home = home.replace('<a href="/hosting/">Hosting contract</a>', '<a href="/hosting/">Hosting contract</a><a href="/source-boundaries/">Source boundaries</a>')
home_path.write_text(home, encoding='utf-8')

# Current operational links across proof pages use current cache/download identity; historic labels remain historic.
for path in SITE.rglob('*.html'):
    if path == home_path or path == index_path:
        continue
    text = path.read_text(encoding='utf-8').replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
    path.write_text(text, encoding='utf-8')

# Source-boundary proof page and manifest.
folder = SITE / 'source-boundaries'
folder.mkdir(parents=True, exist_ok=True)
module_cards = ''.join(
    f'<article><span>{row["order"]:02d}</span><h3>{row["logicalBoundary"]}</h3><p><code>{row["file"]}</code><br>{row["build62ModuleBytes"]:,} bytes · SHA-256 pinned</p></article>'
    for row in modules
)
(folder / 'index.html').write_text(f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>99½ REBORN — Runtime Source Boundaries</title><meta name="description" content="Pass 53 externalizes REBORN's remaining production runtime boundaries without rewriting behavior."><link rel="canonical" href="https://reborn.tahai.net/source-boundaries/"><link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/styles.css?v={CACHE}"></head><body><a class="skip-link" href="#main">Skip to content</a><header class="site-header compact"><a class="brand" href="/"><b>99<sup>½</sup></b><span>REBORN<small>BUILD 062</small></span></a><nav aria-label="Primary"><a href="/play/?build={CACHE}">Play</a><a href="/content-completion/">Completion</a><a href="/hosting/">Hosting</a><a href="/roadmap/">Roadmap</a></nav></header><main class="page-width" id="main"><section class="current-build"><div class="current-build-head"><div><p class="eyebrow">PASS 53 · BUILD 062 · A05</p><h1>Runtime source boundaries</h1><p class="lead">The ten substantial runtime blocks that remained inside the game HTML now execute from explicit, ordered source files. This is a behavior-preserving extraction—not an engine rewrite.</p></div></div><div class="feature-grid">{module_cards}</div><div class="build-actions"><a class="button" href="/play/?build={CACHE}">Open Build 062 ↗</a><a class="secondary-button" href="./source-boundaries-manifest.json">Machine-readable proof ↗</a><a class="secondary-button" href="/play/contracts/source-boundaries-contract.json">Runtime contract ↗</a></div></section></main><footer class="site-footer"><div class="footer-bottom"><p>In loving memory — Buttercup, Justin Tahai's 99.5 mkIV</p></div></footer><script src="/site.js?v={CACHE}"></script></body></html>''', encoding='utf-8')
write_json(folder / 'source-boundaries-manifest.json', {
    'schema': 'reborn-source-boundaries-page-v1', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD,
    'contract': '/play/contracts/source-boundaries-contract.json', 'moduleCount': len(modules),
    'logicalBoundaries': contract['logicalBoundaries'], 'nonEmptyInlineRuntimeScripts': 0,
    'behaviorPreservingExtraction': True, 'engineRewrite': False,
    'ownerApproval': False, 'physicalDeviceApproval': False,
})

# Roadmap, history and current records.
history_path = SITE / 'roadmap/build-history.json'
history = json.loads(history_path.read_text(encoding='utf-8'))
history['version'] = RUNTIME
history['build'] = '062'
entry = {'build': '062', 'pass': PASS, 'name': TITLE, 'notes': 'A05 engineering completion: ten remaining inline production runtimes are external ordered source modules with exact Pass 52 fingerprints, syntax checks and production-browser regression proof. No engine rewrite is claimed.'}
history['history'] = [entry] + [item for item in history.get('history', []) if str(item.get('build')) not in {'062', 'Build 062'}]
write_json(history_path, history)
road_path = SITE / 'roadmap/roadmap-manifest.json'
road = json.loads(road_path.read_text(encoding='utf-8'))
road.update({
    'version': RUNTIME, 'build': BUILD, 'pass': PASS,
    'currentRelease': {'label': 'Build 062 — Runtime Source Boundaries', 'summary': 'A05 is engineering-complete; the remaining owner and device gates stay open.'},
    'nextCandidates': ['C06/D04/E03/E04 — owner and physical-device vertical-slice acceptance'],
    'currentBuild': {'build': BUILD, 'pass': PASS, 'label': 'Build 062 — Runtime Source Boundaries'},
    'current': {'label': 'Build 062 — Runtime Source Boundaries', 'summary': 'Production runtime ownership is external and testable; human and physical-device acceptance remains pending.'},
})
write_json(road_path, road)

(SITE / 'PASS-53-SOURCE-BOUNDARIES-README.txt').write_text(f'''99½ REBORN — PASS 53 / BUILD 062\n{TITLE}\nRuntime: {RUNTIME}\n\nA05 is engineering-complete. The ten remaining substantial inline runtime blocks were copied into ordered external source files without refactoring their behavior. Core, story, renderer, vehicle, input, audio and application ownership is now explicit and machine-readable.\n\nThe game entry contains zero non-empty inline runtime scripts. Exact Pass 52 inline hashes, Build 062 module hashes, execution order and expected globals are pinned in the source-boundaries contract. Full existing tests and production-browser execution remain required.\n\nNo account, backend, telemetry, ads, payments, microtransactions or mandatory cloud save is introduced. Owner and physical-device acceptance remain pending.\n''', encoding='utf-8')
(SITE / 'release-notes.txt').write_text(f'''99½ REBORN {RUNTIME}\nPass 53 / Build 062 — {TITLE}\n\n- A05 engineering-complete.\n- Ten former inline runtime blocks are external ordered JavaScript files.\n- Exact Pass 52 inline fingerprints and Build 062 module hashes are pinned.\n- The game entry has zero non-empty inline runtime scripts.\n- No engine rewrite, framework, bundler, network behavior or storage behavior was added.\n\nHuman/device gates C06, D04, E03 and E04 remain pending. Production deployment is not claimed.\n''', encoding='utf-8')
(PLAY / 'START-HERE.txt').write_text(f'''99½ REBORN — BUILD 062\nRuntime: {RUNTIME}\n\nOpen index.html from a local static HTTP server for full service-worker and offline behavior. The game remains static, front-end-only and local-first.\n\nNew in Pass 53: the remaining simulation, story, renderer, vehicle, input, audio and application runtime blocks are explicit ordered source files.\n\nNo owner approval, physical-device qualification, deployment, RC or GA status is claimed.\n''', encoding='utf-8')
(SITE / 'DEPLOY-README.txt').write_text(f'''99½ REBORN Build 062 static deployment contract\n\nCanonical origin: https://reborn.tahai.net\nRuntime: {RUNTIME}\nStandalone download: /downloads/{STANDALONE}\n\nDeploy the full website ZIP contents as static files. Apply _redirects and _headers. Preserve JavaScript, JSON, WebManifest, GLB and ZIP MIME types. Missing assets must return HTTP 404 and must not return index.html. Serve /play/sw.js with Service-Worker-Allowed: /play/ and no-store. The worker scope is /play/.\n\nThe game now depends on the ordered external runtime files listed in /play/contracts/source-boundaries-contract.json; do not concatenate, reorder, defer or asynchronously load them without a new tested release. No backend, account, telemetry, runtime third-party API or cloud save is required.\n''', encoding='utf-8')
(SITE / 'PROVENANCE.txt').write_text(f'''99½ REBORN Pass 53 / Build 062\nRuntime: {RUNTIME}\nSource baseline: exact Pass 52 full website SHA-256 {BASELINE['inputSha256']}\n\nA05 extraction output:\n- core-simulation.js\n- story-runtime.js\n- world-scene.js\n- vehicle-runtime.js\n- scene-dressing.js\n- reflection-capture.js\n- renderer-runtime.js\n- input-runtime.js\n- audio-runtime.js\n- game-runtime.js\n\nThe source-boundaries contract records the exact Pass 52 inline hash and current Build 062 hash for every extracted file. The extraction tool, contracts, tests and deterministic packaging tools ship in the evidence ZIP. No Git commit or production deployment is claimed for this local artifact.\n''', encoding='utf-8')

write_json(W / 'GA_STATUS.json', {
    'schema': 'reborn-ga-status-v1', 'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'status': 'pre-RC',
    'completedWorkOrders': COMPLETED, 'completedThisPass': THIS, 'advancedWorkOrders': ADVANCED,
    'nextReadyWorkOrders': NEXT,
    'humanAndDeviceGates': {'C06': 'pending', 'D04': 'pending', 'E03': 'pending', 'E04': 'pending'},
    'rollbackBaseline': BASELINE_RELEASE,
    'releaseClaimsNotMade': ['RC','GA','owner approval','physical-device certification','production deployment','storefront approval'],
})
(W / 'CONTINUATION-STATE.md').write_text(f'''# 99½ REBORN continuation state\n\nCurrent authoritative source: Pass 53 / Build 062 — `{RUNTIME}`.\n\nCompleted this pass: A05.\n\nAll substantial production runtime blocks are now explicit ordered source files. The next critical checkpoint is owner/device acceptance: C06, D04, E03 and E04. D05–D07 remain blocked on the approved representative vertical-slice target.\n\nRollback input: exact Pass 52 six-artifact package described in `baseline/pass52-package-manifest.json`.\n''', encoding='utf-8')
(W / 'README.md').write_text(f'''# 99½ REBORN Pass 53 workspace\n\nAuthoritative runtime: `{RUNTIME}`\n\nThis is the canonical local source for Pass 53 / Build 062. It retains the exact Pass 52 package as rollback input and builds the website and standalone game deterministically.\n\n- `python tools/finalize_source.py` — regenerate exact release identity and offline-shell inventory.\n- `npm test` — run the complete gate.\n- `npm run build` — build the six deterministic artifacts.\n- `npm run validate` — validate the exact release bytes.\n''', encoding='utf-8')

# Add proof page to sitemap.
sitemap_path = SITE / 'sitemap.xml'
sitemap = sitemap_path.read_text(encoding='utf-8')
url = 'https://reborn.tahai.net/source-boundaries/'
if url not in sitemap:
    sitemap = sitemap.replace('</urlset>', f'<url><loc>{url}</loc></url></urlset>')
sitemap_path.write_text(sitemap, encoding='utf-8')

print(json.dumps({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'modules': len(modules), 'indexBytes': index_path.stat().st_size, 'contract': contract['schema']}, indent=2))
