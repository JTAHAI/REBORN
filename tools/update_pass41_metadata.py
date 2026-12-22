#!/usr/bin/env python3
"""Update active release metadata for Pass 41 / Build 050 after the runtime patch."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src/website'
OLD_RUNTIME = '0.46.0-visual-oracle-p049'
RUNTIME = '0.47.0-world-collision-p050'
OLD_CACHE = 'f40oracle49'
CACHE = 'f41world50'
OLD_PREFIX = 'REBORN-PASS-40-VISUAL-ORACLE'
PREFIX = 'REBORN-PASS-41-WORLD-COLLISION'
OLD_STANDALONE = f'{OLD_PREFIX}-Standalone.zip'
STANDALONE = f'{PREFIX}-Standalone.zip'
TEXT_EXTENSIONS = {'.html', '.js', '.json', '.txt', '.md', '.xml', '.webmanifest', ''}


def dump(path: Path, value: object) -> None:
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def replace_active_text() -> None:
    excluded = {
        SITE / 'PASS-39-CADENCE-CONTROLS-README.txt',
        SITE / 'PASS-40-VISUAL-ORACLE-README.txt',
        SITE / 'release.json',
        SITE / 'play/release.json',
        SITE / 'release-source.json',
        SITE / 'play/release-source.json',
        SITE / 'play/audit/fixed-captures/canvas-compatibility/manifest.json',
        SITE / 'roadmap/build-history.json',
        SITE / 'roadmap/roadmap-manifest.json',
    }
    for path in SITE.rglob('*'):
        if not path.is_file() or path in excluded or path.suffix.lower() not in TEXT_EXTENSIONS:
            continue
        text = path.read_text(encoding='utf-8')
        updated = (text.replace(OLD_RUNTIME, RUNTIME)
                       .replace(OLD_CACHE, CACHE)
                       .replace('pass40-visual-oracle-f40oracle49', 'pass41-world-collision-f41world50')
                       .replace(OLD_STANDALONE, STANDALONE)
                       .replace(OLD_PREFIX, PREFIX)
                       .replace('p39-cadence48', CACHE))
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
        if value == 'Build 049':
            return 'Build 050'
        return value

    for path in SITE.rglob('*.json'):
        if path in excluded:
            continue
        value = json.loads(path.read_text(encoding='utf-8'))
        dump(path, walk(value))
    for path in SITE.rglob('*.webmanifest'):
        value = json.loads(path.read_text(encoding='utf-8'))
        dump(path, walk(value))


def update_release_json() -> None:
    path = SITE / 'release.json'
    release = json.loads(path.read_text(encoding='utf-8'))
    release.update({
        'game': RUNTIME,
        'runtime': RUNTIME,
        'version': RUNTIME,
        'pass': 41,
        'build': 50,
        'title': 'World & Collision Integrity',
        'packageSource': 'Pass 41 applies D01/D02 to the exact Pass 40 / Build 049 package, adds complete temporary-world state capsules and renderer-matched oriented collision footprints, and rebuilds deterministic website and standalone products locally; no Git commit is claimed for this artifact.',
        'launchCheck': 'shiproom-browser-preflight-v6-build050',
        'cacheTag': CACHE,
        'standaloneZip': STANDALONE,
        'previousRelease': OLD_RUNTIME,
        'gaReadinessStatus': 'pre-RC; source consolidation, cadence/controls, independent hero oracle/image comparison, world-state preservation and rotated collision correctness are complete locally. B04-B06 remain the next corrective package.',
        'sourceBaseline': {
            'runtime': OLD_RUNTIME,
            'fullWebsiteFilename': f'{OLD_PREFIX}-FULL-WEBSITE.zip',
            'fullWebsiteSha256': 'a7cd877c31361f51416bfa4c05644d051dc5b9f56d45ff01fde3f0fa824fef11',
            'standaloneSha256': 'cce2365a9b8660fe9f9c40bd150f09580c5187531740d20ef78ce52a98410453',
            'playIndexSha256': '2ea87889a1d8c181c06cf5f84522442352bf8200fbd48d8b0727ecaf6d071117',
            'note': 'Hashes identify the exact Pass 40 package used as the Pass 41 source baseline.',
        },
        'worldStatePreservation': 'reborn-simulation-state-v1 plus reborn-world-transition-v1',
        'worldStatePolicy': 'temporary map and memory-replay world switches restore the exact live simulation, RNG, mission, agents, effects, pickup cooldowns, camera, renderer transients, vehicle and route state',
        'collisionFootprints': 'renderer-matched-oriented-box-v1',
        'collisionLineOfSight': 'exact-segment-oriented-box-v1',
        'completedWorkOrders': ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02'],
        'nextReadyWorkOrders': ['B04','B05','B06'],
    })
    release['runtimeCorrections']['D01'] = {
        'status': 'implemented',
        'change': 'versioned deep simulation snapshots plus application transition capsules for temporary map and memory-replay world switches',
        'evidence': 'destructive round-trip, wrong-world, malformed-state and RNG-rewind tests plus a production-browser contract check in the evidence archive',
    }
    release['runtimeCorrections']['D02'] = {
        'status': 'implemented',
        'change': 'renderer-matched oriented footprints, rotated broad-phase bounds, circle-vs-OBB resolution and exact segment-vs-OBB line-of-sight',
        'evidence': 'production-core rotated footprint, phantom-overlap, contact, resolution and line-of-sight tests in the evidence archive',
    }
    release['testing'].update({
        'worldStateCollision': 'required and executed by tests/world-state-collision.test.cjs against RebornCore extracted from the production game HTML',
        'browserWorldIntegrity': 'production page exposes and executes the read-only REBORN_WORLD_INTEGRITY contract',
    })
    release['artifacts'] = {
        'fullWebsite': f'{PREFIX}-FULL-WEBSITE.zip',
        'standalone': STANDALONE,
        'verification': f'{PREFIX}-VERIFICATION.json',
        'evidence': f'{PREFIX}-TEST-EVIDENCE.zip',
        'checksums': f'{PREFIX}-SHA256SUMS.txt',
        'readme': f'{PREFIX}-README.txt',
    }
    release['verification']['worldStatePreservation'] = {
        'simulationSchema': 'reborn-simulation-state-v1',
        'transitionSchema': 'reborn-world-transition-v1',
        'wrongWorldRejected': True,
        'incompleteStateRejected': True,
        'randomStreamRestored': True,
    }
    release['verification']['orientedCollision'] = {
        'footprint': 'oriented box matching renderer yaw convention',
        'broadPhase': 'rotated AABB spatial hash coverage',
        'vehicleContact': 'circle-vs-oriented-box',
        'lineOfSight': 'segment-vs-oriented-box',
    }
    for target in (SITE / 'release.json', SITE / 'play/release.json'):
        dump(target, release)


def update_capture_manifest() -> None:
    path = SITE / 'play/audit/fixed-captures/canvas-compatibility/manifest.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['baselineRuntime'] = data.get('runtime', OLD_RUNTIME)
    data['runtime'] = RUNTIME
    data['purpose'] = 'Expected pixels retained from Pass 40 and rerun against the Pass 41 production renderer after world-state and collision corrections.'
    dump(path, data)


def update_roadmap() -> None:
    history_path = SITE / 'roadmap/build-history.json'
    data = json.loads(history_path.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    data['build'] = '050'
    older = [item for item in data.get('builds', []) if str(item.get('build')) not in {'048', '049', '050'}]
    data['builds'] = [
        {
            'build': '050', 'pass': 41, 'version': RUNTIME, 'name': 'World & Collision Integrity',
            'status': 'local verified package; direct browser navigation blocked in current execution environment',
            'summary': 'Versioned live-world state capsules preserve temporary map/replay transitions; collision, clearance and line-of-sight now use renderer-matched rotated footprints.',
            'claims': ['fixed-step simulation preserved', 'North Berwick/Blackwater world contract preserved', 'no physical-device certification claimed'],
        },
        {
            'build': '049', 'pass': 40, 'version': OLD_RUNTIME, 'name': 'Component & Image Oracle',
            'status': 'local verified package; direct browser navigation blocked in current execution environment',
            'summary': 'Independent 30-component MkIV oracle and four fixed production-renderer views with actual pixel comparison.',
            'claims': ['imported shell fails closed on oracle mismatch', 'Canvas compatibility evidence only', 'no owner visual approval claimed'],
        },
        {
            'build': '048', 'pass': 39, 'version': '0.45.0-cadence-controls-p048', 'name': 'Cadence & Control Integrity',
            'status': 'local verified package; browser navigation blocked in current execution environment',
            'summary': 'Phase-locked frame admission, true presented-FPS reporting, elapsed-time governor clocks and collision-safe gameplay/diagnostic shortcuts.',
            'claims': ['fixed-step simulation preserved', 'plain M/P remain map/pause', 'diagnostics use Ctrl+Alt chords or TUNING', 'no browser/device certification claimed'],
        },
        *older,
    ]
    dump(history_path, data)

    manifest_path = SITE / 'roadmap/roadmap-manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    manifest['version'] = RUNTIME
    manifest['currentRelease'] = {
        'label': 'Build 050 — World & Collision Integrity',
        'summary': 'Completes D01 and D02: complete temporary-world state capsules plus renderer-matched rotated collision, clearance and line-of-sight footprints.',
    }
    completed = [item for item in manifest['completed'] if 'Independent Buttercup' not in item and 'world-state' not in item.lower()]
    completed.extend([
        'Independent Buttercup component oracle and fixed-capture pixel regression gate',
        'Versioned world-state preservation across temporary map and memory-replay transitions',
        'Renderer-matched rotated collision footprints and exact collision line-of-sight',
    ])
    manifest['completed'] = completed
    manifest['nextCandidates'] = [
        {'id':'B04','name':'Governor consolidation','purpose':'Consolidate existing quality/governor decisions without weakening Buttercup or mission-critical visibility.'},
        {'id':'B05','name':'Honest renderer accounting','purpose':'Report actual pass and draw accounting plus explicitly labeled resource estimates.'},
        {'id':'B06','name':'Graphics recovery proof','purpose':'Prove context-loss and graphics-recovery behavior with destructive browser tests.'},
    ]
    dump(manifest_path, manifest)


def update_active_copy() -> None:
    readme = f'''99½ REBORN — Pass 41 / Build 050
Runtime: {RUNTIME}
Release: World & Collision Integrity

This pass closes D01 and D02 from the GA roadmap.

Production changes
- Adds a versioned, detached simulation snapshot that preserves the active world identity, deterministic random stream, mode, time, Buttercup state, mission, agents, effects, events, counters and every pickup cooldown.
- Adds a versioned application transition capsule for temporary map and memory-replay world switches. It restores the exact simulation plus vehicle condition, renderer skids/particles/goal, camera, last input/health, memory props and map/route state.
- Wrong-world, incomplete and schema/version-mismatched snapshots fail closed instead of partially restoring.
- Replaces axis-aligned collision assumptions with renderer-matched oriented footprints.
- Spatial hashing covers each rotated footprint's full AABB; vehicle contact uses circle-vs-oriented-box resolution; Echo clearance uses the same contact test; line-of-sight uses exact segment-vs-oriented-box intersection.
- Retains the independent MkIV component oracle and four fixed production-renderer pixel comparisons from Pass 40 and reruns them against the new exact bytes.

Evidence boundary
- The destructive world-state/collision suite executes the production RebornCore extracted from the shipped game HTML.
- Fresh browser/image evidence uses Chromium's Canvas 3D compatibility backend because WebGL2 is unavailable here.
- Direct Chromium URL navigation remains blocked by environment policy; full production-page execution with locally fulfilled exact files passes separately.
- This is not physical-device, WebGL performance, owner visual-approval, touch, controller, thermal, battery or soak certification.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
'''
    for target in (SITE / 'PASS-41-WORLD-COLLISION-README.txt', SITE / 'release-notes.txt', SITE / 'play/START-HERE.txt'):
        target.write_text(readme, encoding='utf-8')
    (SITE / 'DEPLOY-README.txt').write_text(
        f'''99½ REBORN — Pass 41 / Build 050 static website package\n\nDeploy the contents of this ZIP as static files. Keep paths and MIME types intact.\nThe game remains front-end-only; no server code or cloud service is required.\n\nCurrent standalone download: downloads/{STANDALONE}\nRuntime: {RUNTIME}\n\nDo not claim WebGL/device certification from the bundled Canvas fixed-capture evidence.\n''', encoding='utf-8')
    (SITE / 'PROVENANCE.txt').write_text(
        f'''99½ REBORN — Pass 41 / Build 050 provenance\nRuntime: {RUNTIME}\nRelease date: 2026-10-12\n\nAUTHORITATIVE INPUT BASELINE\n- Exact Pass 40 / Build 049 full website and standalone artifacts.\n- Full website SHA-256: a7cd877c31361f51416bfa4c05644d051dc5b9f56d45ff01fde3f0fa824fef11\n- Standalone SHA-256: cce2365a9b8660fe9f9c40bd150f09580c5187531740d20ef78ce52a98410453\n- Play index SHA-256: 2ea87889a1d8c181c06cf5f84522442352bf8200fbd48d8b0727ecaf6d071117\n\nTHIS PASS — D01 / D02\n- Added versioned, detached live simulation capture/restore including deterministic RNG state and pickup cooldowns.\n- Added complete temporary-world transition capsules used by expanded-map and memory-replay paths.\n- Added wrong-world, incomplete-state and deterministic rewind rejection/round-trip coverage.\n- Replaced axis-aligned building collision with renderer-matched oriented boxes.\n- Added rotated broad-phase indexing, circle-vs-OBB resolution, exact segment-vs-OBB line-of-sight and oriented Echo clearance.\n- Retained and reran the component oracle, fixed pixel comparisons, cadence and shortcut gates.\n- Updated active metadata, roadmap, redirects, launch references and current standalone download naming for Build 050.\n\nBOUNDARIES\n- Fresh image evidence in this environment is Canvas 3D compatibility only; no fresh WebGL2 claim is made.\n- No physical-device, touch, gamepad, thermal, battery, soak, storefront or owner visual-approval claim is made.\n- No external asset, backend, account, telemetry, advertising, payment, microtransaction or mandatory cloud-save dependency was added.\n\nSee release-source.json and the test/evidence archive for exact source hashes, commands, reports, candidates, differences and known limitations.\n''', encoding='utf-8')


def update_pages_and_scripts() -> None:
    home = (SITE / 'index.html').read_text(encoding='utf-8')
    replacements = {
        'Open Build 049 source and release notes': 'Open Build 050 source and release notes',
        '<span>BUILD 047</span><b>SOURCE READY</b>': '<span>BUILD 050</span><b>WORLD + COLLISION</b>',
        '<strong>BUILD 047 · SOURCE CONSOLIDATION</strong><span>The current game, website, standalone download, source provenance and deterministic packaging now come from one canonical tree. Hero Integrity and every existing playable system remain intact.</span>': '<strong>BUILD 050 · WORLD &amp; COLLISION INTEGRITY</strong><span>Temporary map and replay world switches now restore the exact live drive. Rotated walls, buildings, clearance and line-of-sight now match what the renderer shows.</span>',
        'Pass 40 · Build 049 · Component &amp; Image Oracle': 'Pass 41 · Build 050 · World &amp; Collision Integrity',
        'Independent 30-component MkIV oracle · fail-closed imported-shell validation · four fixed production-renderer viewpoints · measured pixel diffs · retained cadence, control integrity, source provenance, Hero Integrity, Photo Mode, routes, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.': 'Exact live-world transition capsules · deterministic RNG and pickup restoration · renderer-matched rotated collision footprints · exact wall line-of-sight · retained independent MkIV oracle, pixel comparison, cadence, controls, source provenance, Hero Integrity, Photo Mode, routes, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.',
        'CURRENT · BUILD 049 · COMPONENT & IMAGE ORACLE': 'CURRENT · BUILD 050 · WORLD & COLLISION INTEGRITY',
        '<div class="build-stamp"><span>PACKAGE SOURCE</span><b>201a628</b><small>STATIC · FRONTEND ONLY</small></div>': '<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P41 / B050</b><small>STATIC · FRONTEND ONLY</small></div>',
    }
    for old, new in replacements.items():
        if old not in home:
            raise RuntimeError(f'homepage marker missing: {old[:60]}')
        home = home.replace(old, new)
    (SITE / 'index.html').write_text(home, encoding='utf-8')

    launch = (SITE / 'launch-check/app.js').read_text(encoding='utf-8')
    launch = launch.replace("const EXPECTED_VERSION='0.46.0-visual-oracle-p049';", f"const EXPECTED_VERSION='{RUNTIME}';")
    launch = launch.replace("const EXPECTED_BUILD='f40oracle49';", f"const EXPECTED_BUILD='{CACHE}';")
    launch = launch.replace("const EXPECTED_ZIP='REBORN-PASS-40-VISUAL-ORACLE-Standalone.zip';", f"const EXPECTED_ZIP='{STANDALONE}';")
    launch = launch.replace("text.includes('f40oracle49')", "text.includes('f41world50')")
    launch = launch.replace('Build 049 cache', 'Build 050 cache')
    (SITE / 'launch-check/app.js').write_text(launch, encoding='utf-8')

    launch_page = (SITE / 'launch-check/index.html').read_text(encoding='utf-8')
    launch_page = launch_page.replace('Build 049 launch check', 'Build 050 launch check')
    launch_page = launch_page.replace('Build 049 retains hero-safe material batching, fixes high-refresh frame admission, reports true presented FPS, and separates gameplay keys from diagnostic chords.', 'Build 050 retains hero-safe material batching and cadence/control integrity, then adds exact temporary-world restoration and renderer-matched rotated collision footprints.')
    (SITE / 'launch-check/index.html').write_text(launch_page, encoding='utf-8')

    sw = (SITE / 'play/sw.js').read_text(encoding='utf-8')
    sw = sw.replace("const CACHE=PREFIX+'pass40-visual-oracle-f40oracle49';", "const CACHE=PREFIX+'pass41-world-collision-f41world50';")
    (SITE / 'play/sw.js').write_text(sw, encoding='utf-8')

    manifest_path = SITE / 'play/manifest.webmanifest'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    manifest['name'] = '99½ REBORN — Build 050 World Collision Integrity'
    manifest['short_name'] = 'REBORN 050'
    manifest['description'] = 'A local-first Buttercup MkIV Jetta tribute driving game with exact temporary-world restoration and renderer-matched rotated collision footprints.'
    dump(manifest_path, manifest)

    keyboard_path = SITE / 'accessibility/keyboard-map.json'
    keyboard = json.loads(keyboard_path.read_text(encoding='utf-8'))
    keyboard['version'] = RUNTIME
    keyboard['notes'] = 'Build 050 tester reference. Pass 41 retains the H01 policy: plain gameplay shortcuts are reserved for play; local diagnostics use Ctrl+Alt chords or the TUNING dock. This is not formal input certification.'
    dump(keyboard_path, keyboard)

    for relative in ('play/runtime-integrity.js', 'play/gpu-governor.js'):
        path = SITE / relative
        text = path.read_text(encoding='utf-8').replace('retained through Pass 40 / Build 049', 'retained through Pass 41 / Build 050')
        path.write_text(text, encoding='utf-8')
    photo = SITE / 'play/photo-mode.js'
    photo.write_text(photo.read_text(encoding='utf-8').replace('Build 049 photo mode', 'Build 050 photo mode'), encoding='utf-8')

    redirects = (SITE / '_redirects').read_text(encoding='utf-8').replace(OLD_STANDALONE, STANDALONE)
    (SITE / '_redirects').write_text(redirects, encoding='utf-8')


def update_workspace() -> None:
    dump(ROOT / 'release-config.json', {
        'project': '99½ REBORN', 'runtime': RUNTIME, 'pass': 41, 'build': 50, 'cacheTag': CACHE, 'prefix': PREFIX,
        'sourceWebsite': 'src/website', 'standaloneSource': 'src/website/play',
        'determinism': {'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'},
    })
    dump(ROOT / 'package.json', {
        'name': 'reborn-pass-41-world-collision', 'version': '0.47.0', 'private': True,
        'description': '99½ REBORN Pass 41 / Build 050 local release workspace',
        'scripts': {
            'test': 'node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/browser-helper-smoke.py',
            'test:world-collision': 'node tests/world-state-collision.test.cjs',
            'test:component-oracle': 'python tests/component-oracle.py', 'test:visual': 'python tests/visual-regression.py', 'test:browser-helper': 'python tests/browser-helper-smoke.py',
            'build': 'python tools/build_release.py --output /mnt/data/REBORN-PASS-41-RELEASE',
            'validate': 'python tools/validate_release.py --release /mnt/data/REBORN-PASS-41-RELEASE',
        },
        'engines': {'node': '>=22'},
    })
    (ROOT / 'README.md').write_text(
        f'''# 99½ REBORN — Pass 41 / Build 050 workspace\n\nThis is the exact editable source and deterministic release workspace for `{RUNTIME}`.\nIt advances the GA campaign through D01 and D02: complete temporary-world state preservation and renderer-matched rotated collision footprints.\n\n## Verify\n\n```bash\nnpm test\n```\n\n## Build and validate\n\n```bash\npython tools/build_release.py --output /mnt/data/REBORN-PASS-41-RELEASE\npython tools/validate_release.py --release /mnt/data/REBORN-PASS-41-RELEASE\n```\n\n`baseline/pass40-package-manifest.json` pins the exact Pass 40 input package. Direct browser URL navigation may be policy-blocked in this environment; tests execute the production page using locally fulfilled files and record that distinction.\n''', encoding='utf-8')


def main() -> None:
    backup = SITE / 'play/index.html.pass40-backup'
    if backup.exists():
        backup.unlink()
    replace_active_text()
    update_json_manifests()
    update_release_json()
    update_capture_manifest()
    update_roadmap()
    update_active_copy()
    update_pages_and_scripts()
    update_workspace()
    print('Pass 41 metadata updated.')


if __name__ == '__main__':
    main()
