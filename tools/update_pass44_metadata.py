#!/usr/bin/env python3
"""Finalize the exact Pass 43 source tree as Pass 44 / Build 053."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src/website'
OLD_RUNTIME = '0.49.0-vertical-slice-p052'
RUNTIME = '0.50.0-buttercup-finish-p053'
OLD_CACHE = 'f43slice52'
CACHE = 'f44finish53'
OLD_PREFIX = 'REBORN-PASS-43-VERTICAL-SLICE'
PREFIX = 'REBORN-PASS-44-BUTTERCUP-FINISH'
OLD_STANDALONE = OLD_PREFIX + '-Standalone.zip'
STANDALONE = PREFIX + '-Standalone.zip'
DATE = '2026-10-14'
TITLE = 'Buttercup Finish & Route Oracle'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05']
THIS_PASS = ['C03','C04','C05']
NEXT = ['D04','C06','E03','E04']
BASELINE = {
    'runtime': OLD_RUNTIME,
    'fullWebsiteFilename': OLD_PREFIX + '-FULL-WEBSITE.zip',
    'fullWebsiteSha256': '445b7431a1a0bf869edaeaf1bfa4a2a617b5a5006ff14d814f8320a586e72a0e',
    'standaloneSha256': 'bf61be1bb0845946f4992603f163e0ebb5dce06c1b3cbccd94b9fb66804f6258',
    'evidenceSha256': '8f5bcbf1003acf35828164125f0fbc8d3bf923be8cd86409808245a15b2a0899',
    'verificationSha256': '4e706ea41737e1181f903f3786ed7b496d5ae7cfe7b4a0be44693547c098f67b',
    'playIndexSha256': '6b83749d39cdb1075facdecad60a9acf10e45678a7f00a27ee7e6db878ea3e9a',
    'sourceTreeSha256': '7535c067c08d92dab5570d83826764847d573cdd59a00f248c9f8279cf66ae7a',
    'note': 'Hashes identify the exact Pass 43 package used as the Pass 44 source baseline.',
}
TEXT_EXTENSIONS = {'.html','.js','.json','.txt','.md','.xml','.webmanifest',''}


def dump(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def replace_active_text() -> None:
    excluded = {
        *(SITE.glob('PASS-*-README.txt')),
        SITE/'release.json', SITE/'play/release.json', SITE/'release-source.json', SITE/'play/release-source.json',
        SITE/'roadmap/build-history.json', SITE/'roadmap/roadmap-manifest.json',
        SITE/'PROVENANCE.txt', SITE/'release-notes.txt', SITE/'DEPLOY-README.txt', SITE/'play/START-HERE.txt',
    }
    replacements = (
        (OLD_RUNTIME, RUNTIME),
        (OLD_CACHE, CACHE),
        ('pass43-vertical-slice-f43slice52', 'pass44-buttercup-finish-f44finish53'),
        (OLD_STANDALONE, STANDALONE),
        (OLD_PREFIX, PREFIX),
        ('Build 052', 'Build 053'),
        ('BUILD 052', 'BUILD 053'),
        ('REBORN 052', 'REBORN 053'),
    )
    for path in SITE.rglob('*'):
        if not path.is_file() or path in excluded or path.suffix.lower() not in TEXT_EXTENSIONS:
            continue
        try:
            text = path.read_text(encoding='utf-8')
        except UnicodeDecodeError:
            continue
        updated = text
        for old, new in replacements:
            updated = updated.replace(old, new)
        if updated != text:
            path.write_text(updated, encoding='utf-8')


def update_json_manifests() -> None:
    excluded = {
        SITE/'release.json', SITE/'play/release.json', SITE/'release-source.json', SITE/'play/release-source.json',
        SITE/'roadmap/build-history.json', SITE/'roadmap/roadmap-manifest.json',
    }
    def walk(value: object) -> object:
        if isinstance(value, dict): return {key: walk(item) for key, item in value.items()}
        if isinstance(value, list): return [walk(item) for item in value]
        if value == OLD_RUNTIME: return RUNTIME
        if value == OLD_CACHE: return CACHE
        if value == OLD_STANDALONE: return STANDALONE
        if value == 'Build 052': return 'Build 053'
        return value
    for path in [*SITE.rglob('*.json'), *SITE.rglob('*.webmanifest')]:
        if path in excluded:
            continue
        dump(path, walk(json.loads(path.read_text(encoding='utf-8'))))


def update_release_json() -> None:
    release = json.loads((SITE/'release.json').read_text(encoding='utf-8'))
    release.update({
        'game': RUNTIME, 'runtime': RUNTIME, 'version': RUNTIME, 'pass': 44, 'build': 53,
        'title': TITLE, 'releaseDate': DATE, 'cacheTag': CACHE, 'standaloneZip': STANDALONE,
        'previousRelease': OLD_RUNTIME,
        'packageSource': 'Pass 44 applies C03/C04/C05 engineering work to the exact Pass 43 / Build 052 package: the reviewed 30-component MkIV shell gains semantic six-role materials, deterministic wheel/body motion and identity-safe quality tiers. E03/E04 input and steering work plus D04 two-tier route captures advance their tickets without claiming owner or physical-device acceptance; no Git commit is claimed for this artifact.',
        'launchCheck': 'shiproom-browser-preflight-v9-build053',
        'gaReadinessStatus': 'pre-RC; C03/C04/C05 engineering acceptance is implemented and independently checked. D04 now has ten frozen route pixel baselines and route dressing, while E03/E04 have deterministic steering/input engineering, but owner visual/driving approval, a human ten-minute route session and physical desktop/mobile/controller/touch evidence remain incomplete.',
        'sourceBaseline': BASELINE,
        'completedWorkOrders': COMPLETED,
        'nextReadyWorkOrders': NEXT,
        'buttercupFinishContract': 'reborn-buttercup-finish-contract-v1',
        'buttercupMaterialRoles': ['paint','glass','headlamp','taillamp','metal','rubber'],
        'buttercupMotion': 'reborn-buttercup-motion-v1 deterministic per-wheel suspension, body heave/pitch/roll and speed-aware Ackermann steering',
        'buttercupQualityPlan': 'reborn-buttercup-quality-plan-v1 identity-safe richDesktop/balanced/lowerMobile tiers',
        'drivingInputTune': 'reborn-driving-input-tune-v1 deterministic keyboard/controller/touch conditioning; physical input-device acceptance pending',
        'routeCaptureContract': 'reborn-route-capture-contract-v1 / five scenes × richDesktop and lowerMobile',
        'routeCaptureOracle': 'reborn-route-capture-manifest-v1 exact pixel comparison with repeat and destructive negative test',
        'verticalSliceStatus': 'guided route plus ten frozen rich-desktop/lower-mobile production-world captures implemented; D04 owner, human-route and physical-device acceptance pending',
    })
    corrections = release.setdefault('runtimeCorrections', {})
    corrections.update({
        'C03': {'status':'implemented-engineering','change':'retains the exact reviewed model and binds a new finish contract to its SHA-256, 30 components, 107 primitives and six merged material batches; no invented sedan replacement is permitted','evidence':'tests/buttercup-finish.test.cjs, production browser execution and both image oracles'},
        'C04': {'status':'implemented-engineering-owner-visual-approval-pending','change':'classifies the production shell into paint, glass, headlamp, taillamp, metal and rubber roles; black paint remains dielectric clearcoat rather than chrome and route lighting/weather captures are frozen','evidence':'semantic role contract tests, four hero image comparisons and ten route image comparisons'},
        'C05': {'status':'implemented-engineering','change':'adds deterministic independent wheel travel, wheel spin, subtle body heave/pitch/roll, speed-aware Ackermann steering and identity-safe rich/balanced/mobile detail tiers that preserve all 30 protected components','evidence':'deterministic motion, bound, tier and production-capture tests'},
        'D04': {'status':'in-progress-engineering-baseline-frozen','change':'adds route-critical/secondary dressing and ten exact production-world capture baselines covering all five route sections at 1280×720 rich desktop and 844×390 lower mobile','remaining':'human ten-minute route playthrough, owner visual/driving review and physical desktop/mobile evidence; then approve or revise the target before D05 scaling'},
        'E03': {'status':'in-progress-engineering-tune-owner-review-pending','change':'adds speed-aware Ackermann steering and preserves the fixed 120 Hz handling characterization while keeping real-car powertrain claims explicitly false','remaining':'ordinary road-feel review and explicit owner driving approval'},
        'E04': {'status':'in-progress-engineering-tune-physical-device-review-pending','change':'adds deterministic source-specific keyboard ramping, controller deadzone/curve and touch conditioning with speed-based steering authority','remaining':'actual target controller, touch and representative device sessions'},
        'C06': {'status':'pending-human-gate','remaining':'explicit owner review and approval of Buttercup against permitted owner references'},
    })
    testing = release.setdefault('testing', {})
    testing.update({
        'buttercupFinishContracts': 'required and executed by tests/buttercup-finish.test.cjs against the exact model hash, semantic materials, deterministic motion, quality tiers, source-specific input conditioning and frozen route capture contract',
        'routeVisualRegression': 'ten exact production-renderer PNG comparisons across five route scenes and two quality tiers, repeat-byte checks and a destructive one-pixel negative comparator',
        'routeVisualBoundary': 'Canvas engineering captures prove deterministic presentation in this environment; they do not establish WebGL performance, a human ten-minute drive, physical-device behavior or owner approval',
    })
    release['artifacts'] = {
        'fullWebsite': PREFIX+'-FULL-WEBSITE.zip', 'standalone': STANDALONE,
        'verification': PREFIX+'-VERIFICATION.json', 'evidence': PREFIX+'-TEST-EVIDENCE.zip',
        'checksums': PREFIX+'-SHA256SUMS.txt', 'readme': PREFIX+'-README.txt',
    }
    verification = release.setdefault('verification', {})
    verification.update({
        'buttercupFinish': {'schema':'reborn-buttercup-finish-contract-v1','sourceGlbSha256':'ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f','componentCount':30,'materialBatches':6,'materialRoles':['paint','glass','headlamp','taillamp','metal','rubber'],'ownerVisualApproval':'pending'},
        'buttercupMotion': {'schema':'reborn-buttercup-motion-v1','deterministic':True,'independentWheelTravel':True,'bodyMotion':True,'ackermannSteering':True},
        'qualityTiers': {'schema':'reborn-buttercup-quality-plan-v1','tiers':['richDesktop','balanced','lowerMobile'],'protectedComponentsEveryTier':30,'mayDropFactoryPanels':False},
        'inputTune': {'schema':'reborn-driving-input-tune-v1','sources':['keyboard','controller','touch'],'deterministic':True,'physicalDeviceEvidence':'pending'},
        'routeCaptures': {'schema':'reborn-route-capture-manifest-v1','scenes':5,'tiers':2,'captures':10,'richDesktop':[1280,720],'lowerMobile':[844,390],'ownerVisualApproval':'pending','physicalDesktopEvidence':'pending','physicalMobileEvidence':'pending'},
    })
    for target in (SITE/'release.json', SITE/'play/release.json'):
        dump(target, release)


def update_capture_manifests() -> None:
    fixed_path = SITE/'play/audit/fixed-captures/canvas-compatibility/manifest.json'
    fixed = json.loads(fixed_path.read_text(encoding='utf-8'))
    fixed.setdefault('baselineRuntime', '0.46.0-visual-oracle-p049')
    fixed['runtime'] = RUNTIME
    fixed['approvedOn'] = DATE
    fixed['purpose'] = 'Four fixed production-renderer views of the exact imported MkIV shell after semantic material, deterministic motion and identity-safe LOD integration. These engineering pixels do not establish owner approval.'
    dump(fixed_path, fixed)
    route_path = SITE/'play/audit/route-captures/canvas-compatibility/manifest.json'
    route = json.loads(route_path.read_text(encoding='utf-8'))
    route['runtime'] = RUNTIME
    route['approvedOn'] = DATE
    route['approval'] = {'engineeringBaseline':'active','ownerVisualApproval':'pending','physicalDesktopEvidence':'pending','physicalMobileEvidence':'pending'}
    dump(route_path, route)


def update_roadmap() -> None:
    path = SITE/'roadmap/build-history.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    data['build'] = '053'
    previous = [item for item in data.get('builds', []) if str(item.get('build')) != '053']
    data['builds'] = [
        {'build':'053','pass':44,'version':RUNTIME,'name':TITLE,'status':'local verified engineering package; D04/C06/E03/E04 human and device acceptance remains incomplete','summary':'Exact MkIV shell gains six-role materials, deterministic wheel/body motion, identity-safe LOD and ten frozen rich-desktop/lower-mobile North Berwick route comparisons.','claims':['C03/C04/C05 engineering complete','D04/E03/E04 advanced but acceptance open','C06 owner hero approval pending','no physical-device certification claimed']},
        *previous,
    ]
    dump(path, data)

    path = SITE/'roadmap/roadmap-manifest.json'
    manifest = json.loads(path.read_text(encoding='utf-8'))
    manifest['version'] = RUNTIME
    manifest['currentRelease'] = {
        'label':'Build 053 — Buttercup Finish & Route Oracle',
        'summary':'Completes C03/C04/C05 engineering and freezes ten route comparisons; D04/C06/E03/E04 remain open for human and physical-device acceptance.',
    }
    completed = []
    for item in manifest.get('completed', []):
        if item not in completed:
            completed.append(item)
    for item in [
        'Exact reviewed MkIV shell retained under a fail-closed finish contract',
        'Six semantic Buttercup material roles with dielectric black clearcoat',
        'Deterministic independent wheel/body motion and identity-safe detail tiers',
        'Ten fixed North Berwick route image comparisons across rich desktop and lower mobile',
    ]:
        if item not in completed:
            completed.append(item)
    manifest['completed'] = completed
    manifest['nextCandidates'] = [
        {'id':'D04','name':'Representative route acceptance','purpose':'Drive the actual route for roughly ten minutes, review the rich/mobile target and close owner plus physical-device evidence.'},
        {'id':'C06','name':'Owner hero approval','purpose':'Compare Buttercup against permitted owner references and record explicit approval or defects.'},
        {'id':'E03','name':'Driving-feel acceptance','purpose':'Review ordinary road behavior from the deterministic tune and record owner-approved changes.'},
        {'id':'E04','name':'Physical input/device acceptance','purpose':'Test keyboard, controller and touch conditioning on actual target devices.'},
    ]
    dump(path, manifest)


def update_active_copy() -> None:
    text = f'''99½ REBORN — Pass 44 / Build 053
Runtime: {RUNTIME}
Release: {TITLE}

This pass completes the engineering portions of C03, C04 and C05. It substantially advances D04, E03 and E04 without claiming the human or physical-device acceptance those tickets still require.

Production changes
- Retains the exact reviewed 30-component / 107-primitive MkIV shell and validates a new finish contract against its SHA-256 and independent oracle.
- Replaces material-name guesswork with six semantic roles: paint, glass, headlamp, taillamp, metal and rubber. Buttercup's black paint uses dielectric clearcoat rather than chrome-like metalness.
- Adds deterministic independent wheel travel, wheel spin, subtle body heave/pitch/roll and speed-aware Ackermann steering.
- Adds identity-safe richDesktop, balanced and lowerMobile detail plans. Every tier keeps all 30 protected model components, six material batches, wheels, front treatment and registration plate.
- Adds deterministic keyboard, controller and touch input conditioning while leaving physical input-device acceptance pending.
- Adds route-critical North Berwick dressing and freezes ten actual production-renderer captures: five route locations at 1280×720 rich desktop and 844×390 lower mobile.
- Adds exact pixel comparisons, repeat-byte checks and a destructive one-pixel comparator test for those route captures.

Open acceptance boundary
- D04 still requires a human ten-minute route drive, explicit owner review and physical desktop/mobile evidence.
- C06 owner hero approval remains pending.
- E03 owner driving-feel approval and E04 physical controller/touch/device evidence remain pending.
- Canvas image evidence and SwiftShader recovery evidence are not physical-GPU performance or device certification.
- No RC, GA, storefront, production deployment or owner approval is claimed.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
'''
    (SITE/'PASS-44-BUTTERCUP-FINISH-README.txt').write_text(text, encoding='utf-8')
    for target in (SITE/'release-notes.txt', SITE/'play/START-HERE.txt'):
        target.write_text(text, encoding='utf-8')
    (SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 44 / Build 053 static website package

Deploy this ZIP as static files with paths and MIME types intact. No server code or cloud service is required.

Current standalone download: downloads/{STANDALONE}
Runtime: {RUNTIME}

Do not describe Canvas route pixels, synthetic handling/input tests or software-WebGL recovery evidence as physical-device, owner, RC or GA certification.
''', encoding='utf-8')
    (SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 44 / Build 053 provenance
Runtime: {RUNTIME}
Release date: {DATE}

AUTHORITATIVE INPUT BASELINE
- Exact Pass 43 / Build 052 full website, standalone and evidence artifacts.
- Full website SHA-256: {BASELINE['fullWebsiteSha256']}
- Standalone SHA-256: {BASELINE['standaloneSha256']}
- Evidence SHA-256: {BASELINE['evidenceSha256']}
- Verification SHA-256: {BASELINE['verificationSha256']}
- Play index SHA-256: {BASELINE['playIndexSha256']}
- Canonical source tree SHA-256 reported by Pass 43: {BASELINE['sourceTreeSha256']}

THIS PASS
- C03 exact-model finish contract and semantic classification.
- C04 six-role material presentation and frozen weather/lighting comparisons.
- C05 deterministic wheel/body motion and identity-safe quality tiers.
- D04 ten fixed route captures and route dressing; human/owner/device acceptance remains open.
- E03 speed-aware Ackermann engineering and E04 source-specific input conditioning; owner/device acceptance remains open.

No external runtime service, backend, account, telemetry, advertising, payment, microtransaction or mandatory cloud-save dependency was added.
''', encoding='utf-8')


def update_pages_and_scripts() -> None:
    game = SITE/'play/index.html'
    text = game.read_text(encoding='utf-8')
    text = text.replace("const VERSION = '0.49.0-vertical-slice-p052';", f"const VERSION = '{RUNTIME}';")
    text = text.replace('return {build:52,', 'return {build:53,')
    game.write_text(text, encoding='utf-8')

    home = SITE/'index.html'
    text = home.read_text(encoding='utf-8')
    text = text.replace('<span>BUILD 052</span><b>BUTTERCUP DRIVE</b>', '<span>BUILD 053</span><b>BUTTERCUP FINISH</b>')
    text = text.replace('<span>BUILD 053</span><b>BUTTERCUP DRIVE</b>', '<span>BUILD 053</span><b>BUTTERCUP FINISH</b>')
    text = text.replace('<strong>BUILD 052 · BUTTERCUP DRIVE FOUNDATION</strong><span>Buttercup now has owner-truth and production model contracts, a characterized driving/camera baseline, and one guided 3.87-mile North Berwick route. Visual and owner acceptance remain open.</span>', '<strong>BUILD 053 · BUTTERCUP FINISH &amp; ROUTE ORACLE</strong><span>The exact MkIV shell now has semantic materials, deterministic wheel/body motion, identity-safe detail tiers and ten frozen route comparisons. Owner and physical-device acceptance remain open.</span>')
    text = text.replace('<strong>BUILD 053 · BUTTERCUP DRIVE FOUNDATION</strong><span>Buttercup now has owner-truth and production model contracts, a characterized driving/camera baseline, and one guided 3.87-mile North Berwick route. Visual and owner acceptance remain open.</span>', '<strong>BUILD 053 · BUTTERCUP FINISH &amp; ROUTE ORACLE</strong><span>The exact MkIV shell now has semantic materials, deterministic wheel/body motion, identity-safe detail tiers and ten frozen route comparisons. Owner and physical-device acceptance remain open.</span>')
    text = text.replace('Pass 43 · Build 052 · Buttercup Drive Foundation', 'Pass 44 · Build 053 · Buttercup Finish &amp; Route Oracle')
    text = text.replace('Pass 43 · Build 053 · Buttercup Drive Foundation', 'Pass 44 · Build 053 · Buttercup Finish &amp; Route Oracle')
    text = text.replace('Owner-truth Buttercup brief · fail-closed production vehicle contract · frozen 120 Hz handling characterization · deterministic chase, wide and driver camera rigs · guided 3.87-mile North Berwick route with local resume · retained governor recovery, world restoration, rotated collision, independent MkIV oracle, pixel comparison, Photo Mode, passengers and memorial framing. D04 visual finish and owner/device acceptance remain pending.', 'Exact 30-component MkIV shell · paint/glass/lamp/metal/rubber material roles · deterministic wheel, suspension and body response · identity-safe desktop/mobile tiers · ten route pixel comparisons across five North Berwick locations · retained local resume, recovery, collision, Photo Mode and memorial framing. D04/C06/E03/E04 owner and device acceptance remain pending.')
    text = text.replace('CURRENT · BUILD 052 · BUTTERCUP DRIVE FOUNDATION', 'CURRENT · BUILD 053 · BUTTERCUP FINISH & ROUTE ORACLE')
    text = text.replace('CURRENT · BUILD 053 · BUTTERCUP DRIVE FOUNDATION', 'CURRENT · BUILD 053 · BUTTERCUP FINISH & ROUTE ORACLE')
    text = text.replace('<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P43 / B052</b><small>STATIC · FRONTEND ONLY</small></div>', '<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P44 / B053</b><small>STATIC · FRONTEND ONLY</small></div>')
    home.write_text(text, encoding='utf-8')

    sw = SITE/'play/sw.js'
    text = sw.read_text(encoding='utf-8')
    text = text.replace("const CACHE=PREFIX+'pass43-vertical-slice-f43slice52';", "const CACHE=PREFIX+'pass44-buttercup-finish-f44finish53';")
    text = text.replace("const CACHE=PREFIX+'pass43-vertical-slice-f44finish53';", "const CACHE=PREFIX+'pass44-buttercup-finish-f44finish53';")
    assets = [
        './buttercup-finish.js',
        './contracts/buttercup-finish-contract.json',
        './contracts/driving-input-tune.json',
        './contracts/north-berwick-route-captures.json',
        './audit/route-captures/canvas-compatibility/manifest.json',
        './audit/route-captures/canvas-compatibility/slice-town-mill--richDesktop.png',
        './audit/route-captures/canvas-compatibility/slice-neighborhood-market--richDesktop.png',
        './audit/route-captures/canvas-compatibility/slice-commercial-hannaford--richDesktop.png',
        './audit/route-captures/canvas-compatibility/slice-rural-riverside--richDesktop.png',
        './audit/route-captures/canvas-compatibility/slice-return-downtown--richDesktop.png',
        './audit/route-captures/canvas-compatibility/slice-town-mill--lowerMobile.png',
        './audit/route-captures/canvas-compatibility/slice-neighborhood-market--lowerMobile.png',
        './audit/route-captures/canvas-compatibility/slice-commercial-hannaford--lowerMobile.png',
        './audit/route-captures/canvas-compatibility/slice-rural-riverside--lowerMobile.png',
        './audit/route-captures/canvas-compatibility/slice-return-downtown--lowerMobile.png',
    ]
    for asset in assets:
        token = f"'{asset}'"
        if token not in text:
            text = text.replace("'./vertical-slice.js',", f"'./vertical-slice.js',\n{token},")
    sw.write_text(text, encoding='utf-8')

    manifest = SITE/'play/manifest.webmanifest'
    data = json.loads(manifest.read_text(encoding='utf-8'))
    data.update({'name':'99½ REBORN — Build 053 Buttercup Finish','short_name':'REBORN 053','description':'A local-first Buttercup MkIV tribute game with semantic materials, deterministic wheel/body motion, identity-safe quality tiers and frozen two-tier North Berwick route comparisons.'})
    dump(manifest, data)
    keyboard = SITE/'accessibility/keyboard-map.json'
    data = json.loads(keyboard.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    data['notes'] = 'Build 053 tester reference. H01 remains intact; source-specific keyboard/controller/touch conditioning is deterministic engineering evidence, not physical input-device certification.'
    dump(keyboard, data)
    redirects = SITE/'_redirects'
    redirects.write_text(redirects.read_text(encoding='utf-8').replace(OLD_STANDALONE, STANDALONE), encoding='utf-8')


def update_workspace() -> None:
    dump(ROOT/'release-config.json', {
        'project':'99½ REBORN','runtime':RUNTIME,'pass':44,'build':53,'cacheTag':CACHE,'prefix':PREFIX,
        'sourceWebsite':'src/website','standaloneSource':'src/website/play',
        'determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'},
    })
    dump(ROOT/'package.json', {
        'name':'reborn-pass-44-buttercup-finish','version':'0.50.0','private':True,
        'description':'99½ REBORN Pass 44 / Build 053 local release workspace',
        'scripts':{
            'test':'node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/graphics-recovery.py',
            'test:world-collision':'node tests/world-state-collision.test.cjs',
            'test:governor-accounting':'node tests/governor-render-accounting.test.cjs',
            'test:vertical-slice':'node tests/vertical-slice-contract.test.cjs',
            'test:buttercup-finish':'node tests/buttercup-finish.test.cjs',
            'test:component-oracle':'python tests/component-oracle.py',
            'test:visual':'python tests/visual-regression.py',
            'test:route-visual':'python tests/route-visual-regression.py',
            'test:browser-helper':'python tests/browser-helper-smoke.py',
            'test:graphics-recovery':'python tests/graphics-recovery.py',
            'build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-44-RELEASE',
            'validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-44-RELEASE',
        },
        'engines':{'node':'>=22'},
    })
    (ROOT/'README.md').write_text(f'''# 99½ REBORN — Pass 44 / Build 053 workspace

Exact editable source and deterministic release workspace for `{RUNTIME}`. C03/C04/C05 engineering is implemented. D04/C06/E03/E04 remain open for the human and physical-device acceptance explicitly described in the release records.

```bash
npm test
python tools/build_release.py --output /mnt/data/REBORN-PASS-44-RELEASE
python tools/validate_release.py --release /mnt/data/REBORN-PASS-44-RELEASE
```

`baseline/pass43-package-manifest.json` pins the exact Pass 43 input package.
''', encoding='utf-8')


def main() -> None:
    replace_active_text()
    update_json_manifests()
    update_release_json()
    update_capture_manifests()
    update_roadmap()
    update_active_copy()
    update_pages_and_scripts()
    update_workspace()
    print('Pass 44 metadata updated.')


if __name__ == '__main__':
    main()
