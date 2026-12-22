#!/usr/bin/env python3
"""Update active release metadata for Pass 42 / Build 051."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src/website'
OLD_RUNTIME = '0.47.0-world-collision-p050'
RUNTIME = '0.48.0-governor-recovery-p051'
OLD_CACHE = 'f41world50'
CACHE = 'f42govern51'
OLD_PREFIX = 'REBORN-PASS-41-WORLD-COLLISION'
PREFIX = 'REBORN-PASS-42-GOVERNOR-RECOVERY'
OLD_STANDALONE = f'{OLD_PREFIX}-Standalone.zip'
STANDALONE = f'{PREFIX}-Standalone.zip'
DATE = '2026-10-13'
TITLE = 'Governor & Graphics Recovery'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06']
NEXT = ['C01','C02','E01','E02','D03','D04']
TEXT_EXTENSIONS = {'.html', '.js', '.json', '.txt', '.md', '.xml', '.webmanifest', ''}

BASELINE = {
    'runtime': OLD_RUNTIME,
    'fullWebsiteFilename': f'{OLD_PREFIX}-FULL-WEBSITE.zip',
    'fullWebsiteSha256': 'fde3e743fde3410d98eb7aaa2425f17d04248ebe4a03a5bfe60759c896e168cb',
    'standaloneSha256': '547fbf72e41b2d91ce3509217f203cb19dc5424f7c2ed0d9a84544e61e9bda1d',
    'evidenceSha256': '6d49eca32c6811c31cbecb132d9fcafb97bbcac32a01796a586021c9f0dffd8b',
    'playIndexSha256': '55f43ed992e9418150da8c7514d017a668478e7f4834d47aa8c9b761d9fc3512',
    'sourceTreeSha256': '1e3ec35faf3ab6477c49ba732d636155ca4f4e2c322c14fca5430483c569ade0',
    'note': 'Hashes identify the exact Pass 41 package used as the Pass 42 source baseline.',
}


def dump(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def replace_active_text() -> None:
    excluded = {
        *(SITE.glob('PASS-*-README.txt')),
        SITE / 'release.json', SITE / 'play/release.json',
        SITE / 'release-source.json', SITE / 'play/release-source.json',
        SITE / 'play/audit/fixed-captures/canvas-compatibility/manifest.json',
        SITE / 'roadmap/build-history.json', SITE / 'roadmap/roadmap-manifest.json',
        SITE / 'PROVENANCE.txt', SITE / 'release-notes.txt', SITE / 'DEPLOY-README.txt',
        SITE / 'play/START-HERE.txt',
    }
    for path in SITE.rglob('*'):
        if not path.is_file() or path in excluded or path.suffix.lower() not in TEXT_EXTENSIONS:
            continue
        text = path.read_text(encoding='utf-8')
        updated = (text.replace(OLD_RUNTIME, RUNTIME)
                       .replace(OLD_CACHE, CACHE)
                       .replace('pass41-world-collision-f41world50', 'pass42-governor-recovery-f42govern51')
                       .replace(OLD_STANDALONE, STANDALONE)
                       .replace(OLD_PREFIX, PREFIX)
                       .replace('Build 050 photo mode', 'Build 051 photo mode')
                       .replace('retained through Pass 41 / Build 050', 'retained through Pass 42 / Build 051'))
        if updated != text:
            path.write_text(updated, encoding='utf-8')


def update_json_manifests() -> None:
    excluded = {
        SITE / 'release.json', SITE / 'play/release.json', SITE / 'release-source.json', SITE / 'play/release-source.json',
        SITE / 'play/audit/fixed-captures/canvas-compatibility/manifest.json',
        SITE / 'roadmap/build-history.json', SITE / 'roadmap/roadmap-manifest.json',
    }

    def walk(value: object) -> object:
        if isinstance(value, dict):
            return {key: walk(item) for key, item in value.items()}
        if isinstance(value, list):
            return [walk(item) for item in value]
        if value == OLD_RUNTIME:
            return RUNTIME
        if value == OLD_CACHE:
            return CACHE
        if value == OLD_STANDALONE:
            return STANDALONE
        if value == 'Build 050':
            return 'Build 051'
        return value

    for path in SITE.rglob('*.json'):
        if path in excluded:
            continue
        dump(path, walk(json.loads(path.read_text(encoding='utf-8'))))
    for path in SITE.rglob('*.webmanifest'):
        dump(path, walk(json.loads(path.read_text(encoding='utf-8'))))


def update_release_json() -> None:
    release = json.loads((SITE / 'release.json').read_text(encoding='utf-8'))
    release.update({
        'game': RUNTIME,
        'runtime': RUNTIME,
        'version': RUNTIME,
        'pass': 42,
        'build': 51,
        'title': TITLE,
        'packageSource': 'Pass 42 applies B04/B05/B06 to the exact Pass 41 / Build 050 package, consolidates all existing governor signals through one protected-visibility arbiter, records actual renderer work separately from explicit estimates, proves two destructive native WebGL2 loss/restore cycles, and rebuilds deterministic website and standalone products locally; no Git commit is claimed for this artifact.',
        'launchCheck': 'shiproom-browser-preflight-v7-build051',
        'cacheTag': CACHE,
        'standaloneZip': STANDALONE,
        'previousRelease': OLD_RUNTIME,
        'gaReadinessStatus': 'pre-RC; the corrective campaign through B04/B05/B06 is complete locally. The next dependency-ready work establishes the owner/reference, vehicle, driving/camera and representative-route vertical-slice target before broad world expansion.',
        'sourceBaseline': BASELINE,
        'graphicsOptimization': 'one unified governor arbiter combines thermal, memory, idle, GPU and graphics-recovery signals while protecting Buttercup and mission-critical visibility; render pass decisions are made once per admitted frame',
        'governorDecision': 'reborn-governor-decision-v1',
        'governorPolicy': 'unified-governor-arbiter-v1',
        'protectedRenderRoles': ['hero', 'mission'],
        'rendererAccounting': 'reborn-render-accounting-v1 actual pass/draw/triangle/instance/operation ledger',
        'rendererAccountingPolicy': 'actual submitted work is recorded independently from the pre-frame prediction; mismatches fail the graphics budget signal rather than being hidden',
        'resourceEstimate': 'reborn-resource-estimate-v1 explicit-allocation-ledger-v1',
        'resourceEstimateStatus': 'estimated-not-driver-measured; excludes driver overhead, shader binaries, browser compositor surfaces and temporary driver copies',
        'graphicsRecovery': 'reborn-graphics-recovery-v1',
        'graphicsRecoveryProof': 'two consecutive native WEBGL_lose_context cycles, resource rebuild, deferred governor resize, exact accounting resumption, simulation preservation and protected hero/mission visibility',
        'completedWorkOrders': COMPLETED,
        'nextReadyWorkOrders': NEXT,
    })
    corrections = release.setdefault('runtimeCorrections', {})
    corrections['B04'] = {
        'status': 'implemented',
        'change': 'thermal, memory, idle, GPU and context-recovery signals now resolve once through reborn-governor-decision-v1; hero and mission roles remain protected even when the protected draw floor exceeds the nominal target',
        'evidence': 'pure arbiter matrix, static single-writer source contracts and production-browser protected-visibility assertions in the evidence archive',
    }
    corrections['B05'] = {
        'status': 'implemented',
        'change': 'per-pass actual draw, instancing, submitted-triangle, submitted-instance, blit and mipmap accounting plus a separately labeled explicit WebGL allocation estimate ledger',
        'evidence': 'prediction/actual agreement, budget/floor behavior, estimate-method labels and production WebGL2 frame evidence in the evidence archive',
    }
    corrections['B06'] = {
        'status': 'implemented',
        'change': 'retryable native WebGL context restoration, safe deferred governor resize, sized RGBA8 framebuffer fallback and a gated destructive recovery API',
        'evidence': 'two consecutive native WEBGL_lose_context cycles under Chromium SwiftShader with rebuilt resources, resumed exact accounting, unchanged simulation digest and protected hero/mission visibility',
    }
    testing = release.setdefault('testing', {})
    testing.update({
        'governorRenderAccounting': 'required and executed by tests/governor-render-accounting.test.cjs against runtime-integrity helpers and shipped production source',
        'graphicsRecovery': 'required and executed by tests/graphics-recovery.py through the full production page with native WEBGL_lose_context under software WebGL2',
        'softwareWebglBoundary': 'fresh recovery evidence is Chromium SwiftShader functional WebGL2 evidence; it is not physical-GPU performance, thermal, battery or device certification',
    })
    release['artifacts'] = {
        'fullWebsite': f'{PREFIX}-FULL-WEBSITE.zip',
        'standalone': STANDALONE,
        'verification': f'{PREFIX}-VERIFICATION.json',
        'evidence': f'{PREFIX}-TEST-EVIDENCE.zip',
        'checksums': f'{PREFIX}-SHA256SUMS.txt',
        'readme': f'{PREFIX}-README.txt',
    }
    verification = release.setdefault('verification', {})
    verification['unifiedGovernor'] = {
        'schema': 'reborn-governor-decision-v1',
        'singleDecisionPerAdmittedFrame': True,
        'signals': ['thermal', 'memory', 'idle', 'gpu', 'graphicsRecovery'],
        'protectedRoles': ['hero', 'mission'],
    }
    verification['rendererAccounting'] = {
        'schema': 'reborn-render-accounting-v1',
        'actualVsPredicted': True,
        'sceneTrianglesSeparateFromSubmittedTriangles': True,
        'resourceEstimateSchema': 'reborn-resource-estimate-v1',
        'estimateStatus': 'estimated-not-driver-measured',
    }
    verification['graphicsRecovery'] = {
        'schema': 'reborn-graphics-recovery-v1',
        'nativeContextLossCycles': 2,
        'resourcesRebuilt': True,
        'deferredGovernorResizeCompleted': True,
        'accountingResumed': True,
        'simulationPreserved': True,
        'protectedVisibilityPreserved': True,
    }
    for target in (SITE / 'release.json', SITE / 'play/release.json'):
        dump(target, release)


def update_capture_manifest() -> None:
    path = SITE / 'play/audit/fixed-captures/canvas-compatibility/manifest.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data.setdefault('baselineRuntime', '0.46.0-visual-oracle-p049')
    data['runtime'] = RUNTIME
    data['purpose'] = 'Expected pixels retained from Pass 40 and rerun against the Pass 42 production renderer after unified-governor, accounting and graphics-recovery corrections.'
    dump(path, data)


def update_roadmap() -> None:
    path = SITE / 'roadmap/build-history.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    data['build'] = '051'
    older = [item for item in data.get('builds', []) if str(item.get('build')) not in {'048','049','050','051'}]
    data['builds'] = [
        {
            'build':'051','pass':42,'version':RUNTIME,'name':TITLE,
            'status':'local verified package; direct browser URL navigation blocked in current execution environment',
            'summary':'One protected-visibility governor arbiter, actual per-pass renderer accounting, explicitly labeled allocation estimates and destructive two-cycle native WebGL2 recovery proof.',
            'claims':['fixed-step simulation preserved','hero and mission visibility protected','SwiftShader functional WebGL2 evidence only','no physical-device certification claimed'],
        },
        {
            'build':'050','pass':41,'version':OLD_RUNTIME,'name':'World & Collision Integrity',
            'status':'local verified package; direct browser navigation blocked in current execution environment',
            'summary':'Versioned live-world state capsules preserve temporary map/replay transitions; collision, clearance and line-of-sight use renderer-matched rotated footprints.',
            'claims':['fixed-step simulation preserved','North Berwick/Blackwater world contract preserved','no physical-device certification claimed'],
        },
        {
            'build':'049','pass':40,'version':'0.46.0-visual-oracle-p049','name':'Component & Image Oracle',
            'status':'local verified package; direct browser navigation blocked in current execution environment',
            'summary':'Independent 30-component MkIV oracle and four fixed production-renderer views with actual pixel comparison.',
            'claims':['imported shell fails closed on oracle mismatch','Canvas compatibility evidence only','no owner visual approval claimed'],
        },
        {
            'build':'048','pass':39,'version':'0.45.0-cadence-controls-p048','name':'Cadence & Control Integrity',
            'status':'local verified package; browser navigation blocked in current execution environment',
            'summary':'Phase-locked frame admission, true presented-FPS reporting, elapsed-time governor clocks and collision-safe gameplay/diagnostic shortcuts.',
            'claims':['fixed-step simulation preserved','plain M/P remain map/pause','diagnostics use Ctrl+Alt chords or TUNING','no browser/device certification claimed'],
        },
        *older,
    ]
    dump(path, data)

    path = SITE / 'roadmap/roadmap-manifest.json'
    manifest = json.loads(path.read_text(encoding='utf-8'))
    manifest['version'] = RUNTIME
    manifest['currentRelease'] = {
        'label': 'Build 051 — Governor & Graphics Recovery',
        'summary': 'Completes B04/B05/B06: one protected-visibility governor decision, actual renderer/pass accounting, explicit allocation estimates and destructive native WebGL2 recovery proof.',
    }
    completed = [item for item in manifest.get('completed', []) if not any(term in item.lower() for term in ('governor consolidation','renderer accounting','graphics recovery'))]
    completed.extend([
        'Unified governor arbiter with protected Buttercup and mission-critical visibility',
        'Actual per-pass renderer accounting separated from explicitly labeled resource estimates',
        'Two-cycle destructive native WebGL2 context-loss and restoration proof',
    ])
    manifest['completed'] = completed
    manifest['nextCandidates'] = [
        {'id':'C01','name':'Owner reference brief','purpose':'Freeze the owner-correct Buttercup visual target and resolve known/unknown source details without invention.'},
        {'id':'C02','name':'Vehicle import contract','purpose':'Turn the approved reference brief into a stable production model/material/LOD/animation contract.'},
        {'id':'E01','name':'Driving characterization','purpose':'Measure the current ordinary-driving baseline before tuning handling.'},
        {'id':'E02','name':'Camera and control target','purpose':'Approve ordinary driving, camera and control behavior for the representative vertical slice.'},
        {'id':'D03','name':'Vertical-slice route definition','purpose':'Freeze one ten-minute North Berwick drive and its capture points.'},
        {'id':'D04','name':'Representative route finish','purpose':'Finish the approved rich-desktop and lower-mobile vertical slice before scaling world art.'},
    ]
    dump(path, manifest)


def update_active_copy() -> None:
    readme = f'''99½ REBORN — Pass 42 / Build 051
Runtime: {RUNTIME}
Release: {TITLE}

This pass closes B04, B05 and B06 from the GA roadmap.

Production changes
- Replaces sequential thermal, memory, idle and GPU cap mutation with one versioned governor decision per admitted frame.
- Treats Buttercup and mission-critical geometry as protected render roles. Optional effects and distant decoration degrade first; the protected floor remains visible even when it exceeds a nominal draw target.
- Records actual work by render pass: draw calls, instanced/fullscreen draws, submitted triangles and instances, blits and mipmap generations.
- Separates scene geometry counts from multipass submitted work and compares actual draws with the independent pre-frame prediction.
- Replaces ambiguous GPU-memory claims with an explicit allocation ledger for source textures, render targets, static geometry and instance buffers. It is labeled estimated—not driver measured—and names its exclusions.
- Hardens framebuffer creation with a sized RGBA8 fallback and defers governor-triggered resize while context recovery is incomplete.
- Adds a gated destructive recovery proof that loses and restores native WebGL2 twice, rebuilds resources, resumes exact accounting, preserves simulation state and retains hero/mission visibility.

Evidence boundary
- The destructive recovery suite uses Chromium SwiftShader software WebGL2. It proves functional loss/restoration behavior, not physical-GPU performance, thermal, battery or device compatibility.
- Fresh fixed-image evidence still uses Canvas 3D compatibility; direct URL navigation remains blocked by environment policy and is recorded as blocked.
- No owner visual approval, physical-device, touch, gamepad, soak, storefront, RC or GA certification is claimed.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
'''
    for target in (SITE / 'PASS-42-GOVERNOR-RECOVERY-README.txt', SITE / 'release-notes.txt', SITE / 'play/START-HERE.txt'):
        target.write_text(readme, encoding='utf-8')
    (SITE / 'DEPLOY-README.txt').write_text(
        f'''99½ REBORN — Pass 42 / Build 051 static website package\n\nDeploy the contents of this ZIP as static files. Keep paths and MIME types intact.\nThe game remains front-end-only; no server code or cloud service is required.\n\nCurrent standalone download: downloads/{STANDALONE}\nRuntime: {RUNTIME}\n\nDo not present the bundled SwiftShader recovery proof or Canvas fixed-capture evidence as physical-device or GPU-performance certification.\n''', encoding='utf-8')
    (SITE / 'PROVENANCE.txt').write_text(
        f'''99½ REBORN — Pass 42 / Build 051 provenance\nRuntime: {RUNTIME}\nRelease date: {DATE}\n\nAUTHORITATIVE INPUT BASELINE\n- Exact Pass 41 / Build 050 full website, standalone and evidence artifacts.\n- Full website SHA-256: {BASELINE['fullWebsiteSha256']}\n- Standalone SHA-256: {BASELINE['standaloneSha256']}\n- Evidence SHA-256: {BASELINE['evidenceSha256']}\n- Play index SHA-256: {BASELINE['playIndexSha256']}\n- Canonical source tree SHA-256 reported by Pass 41: {BASELINE['sourceTreeSha256']}\n\nTHIS PASS — B04 / B05 / B06\n- Consolidated thermal, memory, idle, GPU and graphics-recovery signals into one protected-visibility governor decision.\n- Added hero and mission protected roles and an explicit protected draw floor.\n- Added actual pass/draw/triangle/instance/blit/mipmap accounting and prediction agreement checks.\n- Added an explicit resource allocation estimate ledger with truthful status and exclusions.\n- Hardened framebuffer recovery and deferred resize during context restoration.\n- Proved two consecutive native WebGL2 loss/restore cycles using Chromium SwiftShader.\n- Retained and reran world-state, rotated collision, component-oracle, fixed-pixel, cadence and shortcut gates.\n\nBOUNDARIES\n- SwiftShader is functional software-WebGL evidence, not physical-GPU performance or device certification.\n- Fresh image evidence remains Canvas 3D compatibility.\n- No physical-device, touch, gamepad, thermal, battery, soak, storefront, RC, GA or owner visual-approval claim is made.\n- No external asset, backend, account, telemetry, advertising, payment, microtransaction or mandatory cloud-save dependency was added.\n\nSee release-source.json and the test/evidence archive for exact source hashes, commands, reports and known limitations.\n''', encoding='utf-8')


def update_pages_and_scripts() -> None:
    home_path = SITE / 'index.html'
    home = home_path.read_text(encoding='utf-8')
    replacements = {
        'Open Build 050 source and release notes': 'Open Build 051 source and release notes',
        '<span>BUILD 050</span><b>WORLD + COLLISION</b>': '<span>BUILD 051</span><b>GOVERNOR + RECOVERY</b>',
        '<strong>BUILD 050 · WORLD &amp; COLLISION INTEGRITY</strong><span>Temporary map and replay world switches now restore the exact live drive. Rotated walls, buildings, clearance and line-of-sight now match what the renderer shows.</span>': '<strong>BUILD 051 · GOVERNOR &amp; GRAPHICS RECOVERY</strong><span>One protected-visibility governor now controls pressure responses. Actual pass work is accounted honestly, and two native WebGL loss/restore cycles recover without losing the drive.</span>',
        'Pass 41 · Build 050 · World &amp; Collision Integrity': 'Pass 42 · Build 051 · Governor &amp; Graphics Recovery',
        'Exact live-world transition capsules · deterministic RNG and pickup restoration · renderer-matched rotated collision footprints · exact wall line-of-sight · retained independent MkIV oracle, pixel comparison, cadence, controls, source provenance, Hero Integrity, Photo Mode, routes, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.': 'One protected-visibility governor decision · actual per-pass draw and submitted-geometry accounting · explicitly labeled allocation estimates · two-cycle native WebGL recovery proof · retained exact world restoration, rotated collision, independent MkIV oracle, pixel comparison, cadence, controls, source provenance, Hero Integrity, Photo Mode, routes, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.',
        'CURRENT · BUILD 050 · WORLD & COLLISION INTEGRITY': 'CURRENT · BUILD 051 · GOVERNOR & GRAPHICS RECOVERY',
        '<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P41 / B050</b><small>STATIC · FRONTEND ONLY</small></div>': '<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P42 / B051</b><small>STATIC · FRONTEND ONLY</small></div>',
    }
    for old, new in replacements.items():
        if old not in home:
            raise RuntimeError(f'homepage marker missing: {old[:80]}')
        home = home.replace(old, new)
    home_path.write_text(home, encoding='utf-8')

    game_path = SITE / 'play/index.html'
    game = game_path.read_text(encoding='utf-8')
    game = game.replace('Playable Build 050 / world-state continuity and renderer-matched rotated collision footprints,', 'Playable Build 051 / unified governor, honest renderer accounting and destructive graphics recovery,')
    game_path.write_text(game, encoding='utf-8')

    launch_path = SITE / 'launch-check/app.js'
    launch = launch_path.read_text(encoding='utf-8')
    launch = launch.replace("const EXPECTED_VERSION='0.47.0-world-collision-p050';", f"const EXPECTED_VERSION='{RUNTIME}';")
    launch = launch.replace("const EXPECTED_BUILD='f41world50';", f"const EXPECTED_BUILD='{CACHE}';")
    launch = launch.replace("const EXPECTED_ZIP='REBORN-PASS-41-WORLD-COLLISION-Standalone.zip';", f"const EXPECTED_ZIP='{STANDALONE}';")
    launch = launch.replace("text.includes('f41world50')", "text.includes('f42govern51')")
    launch = launch.replace('Build 050 cache', 'Build 051 cache')
    launch_path.write_text(launch, encoding='utf-8')

    launch_page = SITE / 'launch-check/index.html'
    text = launch_page.read_text(encoding='utf-8')
    text = text.replace('Build 050 launch check', 'Build 051 launch check')
    text = text.replace('Build 050 retains hero-safe material batching and cadence/control integrity, then adds exact temporary-world restoration and renderer-matched rotated collision footprints.', 'Build 051 retains all prior correctness gates, then consolidates governors, reports actual render work separately from estimates, and proves destructive native WebGL recovery.')
    launch_page.write_text(text, encoding='utf-8')

    sw_path = SITE / 'play/sw.js'
    sw = sw_path.read_text(encoding='utf-8')
    sw = sw.replace("const CACHE=PREFIX+'pass41-world-collision-f41world50';", "const CACHE=PREFIX+'pass42-governor-recovery-f42govern51';")
    sw = sw.replace("const CACHE=PREFIX+'pass41-world-collision-f42govern51';", "const CACHE=PREFIX+'pass42-governor-recovery-f42govern51';")
    if 'PASS-42-GOVERNOR-RECOVERY-README.txt' not in sw:
        sw = sw.replace("'./START-HERE.txt',", "'./START-HERE.txt',")
    sw_path.write_text(sw, encoding='utf-8')

    manifest_path = SITE / 'play/manifest.webmanifest'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    manifest['name'] = '99½ REBORN — Build 051 Governor Recovery'
    manifest['short_name'] = 'REBORN 051'
    manifest['description'] = 'A local-first Buttercup MkIV Jetta tribute driving game with a unified protected-visibility governor, honest renderer accounting and destructive graphics-recovery proof.'
    dump(manifest_path, manifest)

    keyboard_path = SITE / 'accessibility/keyboard-map.json'
    keyboard = json.loads(keyboard_path.read_text(encoding='utf-8'))
    keyboard['version'] = RUNTIME
    keyboard['notes'] = 'Build 051 tester reference. Pass 42 retains H01: plain gameplay shortcuts are reserved for play; local diagnostics use Ctrl+Alt chords or the TUNING dock. This is not formal input certification.'
    dump(keyboard_path, keyboard)

    redirects_path = SITE / '_redirects'
    redirects_path.write_text(redirects_path.read_text(encoding='utf-8').replace(OLD_STANDALONE, STANDALONE), encoding='utf-8')


def update_workspace() -> None:
    dump(ROOT / 'release-config.json', {
        'project':'99½ REBORN','runtime':RUNTIME,'pass':42,'build':51,'cacheTag':CACHE,'prefix':PREFIX,
        'sourceWebsite':'src/website','standaloneSource':'src/website/play',
        'determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'},
    })
    dump(ROOT / 'package.json', {
        'name':'reborn-pass-42-governor-recovery','version':'0.48.0','private':True,
        'description':'99½ REBORN Pass 42 / Build 051 local release workspace',
        'scripts':{
            'test':'node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/browser-helper-smoke.py && python tests/graphics-recovery.py',
            'test:world-collision':'node tests/world-state-collision.test.cjs',
            'test:governor-accounting':'node tests/governor-render-accounting.test.cjs',
            'test:component-oracle':'python tests/component-oracle.py',
            'test:visual':'python tests/visual-regression.py',
            'test:browser-helper':'python tests/browser-helper-smoke.py',
            'test:graphics-recovery':'python tests/graphics-recovery.py',
            'build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-42-RELEASE',
            'validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-42-RELEASE',
        },
        'engines':{'node':'>=22'},
    })
    (ROOT / 'README.md').write_text(
        f'''# 99½ REBORN — Pass 42 / Build 051 workspace\n\nThis is the exact editable source and deterministic release workspace for `{RUNTIME}`.\nIt advances the GA campaign through B04, B05 and B06: one protected-visibility governor arbiter, honest renderer/resource accounting and destructive graphics-recovery proof.\n\n## Verify\n\n```bash\nnpm test\n```\n\n## Build and validate\n\n```bash\npython tools/build_release.py --output /mnt/data/REBORN-PASS-42-RELEASE\npython tools/validate_release.py --release /mnt/data/REBORN-PASS-42-RELEASE\n```\n\n`baseline/pass41-package-manifest.json` pins the exact Pass 41 input package. Direct browser URL navigation may be policy-blocked in this environment; tests execute the production page using locally fulfilled files and record that distinction. The native context-loss proof runs with Chromium SwiftShader and is functional software-WebGL evidence, not physical-device certification.\n''', encoding='utf-8')


def main() -> None:
    replace_active_text()
    update_json_manifests()
    update_release_json()
    update_capture_manifest()
    update_roadmap()
    update_active_copy()
    update_pages_and_scripts()
    update_workspace()
    print('Pass 42 metadata updated.')


if __name__ == '__main__':
    main()
