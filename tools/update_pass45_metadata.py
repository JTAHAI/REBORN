#!/usr/bin/env python3
"""Finalize the exact Pass 44 source tree as Pass 45 / Build 054."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src/website'
OLD_RUNTIME = '0.50.0-buttercup-finish-p053'
RUNTIME = '0.51.0-acceptance-drive-p054'
OLD_CACHE = 'f44finish53'
CACHE = 'f45accept54'
OLD_PREFIX = 'REBORN-PASS-44-BUTTERCUP-FINISH'
PREFIX = 'REBORN-PASS-45-ACCEPTANCE-DRIVE'
OLD_STANDALONE = OLD_PREFIX + '-Standalone.zip'
STANDALONE = PREFIX + '-Standalone.zip'
DATE = '2026-10-15'
TITLE = 'Acceptance Drive & Device Evidence'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05']
COMPLETED_THIS_PASS: list[str] = []
ADVANCED = ['D04','C06','E03','E04']
NEXT = ['D04','C06','E03','E04']
BASELINE = {
    'runtime': OLD_RUNTIME,
    'pass': 44,
    'build': 53,
    'fullWebsiteFilename': OLD_PREFIX + '-FULL-WEBSITE.zip',
    'fullWebsiteSha256': 'd7a87b79fd1711c4b7df71bb2b8b541fd262859d618039edfc499c8b8cde9004',
    'standaloneSha256': '19189795eda0f1f34986398c039a9594f2fdf33584cea9c8abde3fa9690cd073',
    'evidenceSha256': '89bb1870f3ec26b51319d144650aff93ec9f6cd6e7e1324ac4db53ae966b1d71',
    'verificationSha256': '3bb6866b8f1505791907c61276b238abf2b33c4953d349c4482041332e53ab53',
    'playIndexSha256': '7adda3de5cf5f544e621c25150345cd1bcff4f99d50aa035a5c166d418a26f50',
    'sourceTreeSha256': '0f2b42b6d5544864758c77d928268592fb34ef6ec9ee35850f869bbf80896c1d',
    'note': 'Hashes identify the exact Pass 44 package used as the Pass 45 source baseline.',
}
TEXT_EXTENSIONS = {'.html','.js','.json','.txt','.md','.xml','.webmanifest',''}


def dump(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def replace_active_site_text() -> None:
    excluded = {
        *(SITE.glob('PASS-*-README.txt')),
        SITE/'release.json', SITE/'play/release.json', SITE/'release-source.json', SITE/'play/release-source.json',
        SITE/'roadmap/build-history.json', SITE/'roadmap/roadmap-manifest.json',
        SITE/'PROVENANCE.txt', SITE/'release-notes.txt', SITE/'DEPLOY-README.txt', SITE/'play/START-HERE.txt',
    }
    replacements = (
        (OLD_RUNTIME, RUNTIME),
        (OLD_CACHE, CACHE),
        ('pass44-buttercup-finish-f44finish53', 'pass45-acceptance-drive-f45accept54'),
        (OLD_STANDALONE, STANDALONE),
        (OLD_PREFIX, PREFIX),
        ('Build 053', 'Build 054'),
        ('BUILD 053', 'BUILD 054'),
        ('REBORN 053', 'REBORN 054'),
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
        if value == 'Build 053': return 'Build 054'
        return value
    for path in [*SITE.rglob('*.json'), *SITE.rglob('*.webmanifest')]:
        if path in excluded:
            continue
        dump(path, walk(json.loads(path.read_text(encoding='utf-8'))))


def update_release_json() -> None:
    release = json.loads((SITE/'release.json').read_text(encoding='utf-8'))
    release.update({
        'game': RUNTIME, 'runtime': RUNTIME, 'version': RUNTIME, 'pass': 45, 'build': 54,
        'title': TITLE, 'releaseDate': DATE, 'cacheTag': CACHE, 'standaloneZip': STANDALONE,
        'previousRelease': OLD_RUNTIME,
        'packageSource': 'Pass 45 applies a local-only owner/device acceptance recorder to the exact Pass 44 / Build 053 package. It records actual admitted presentation intervals, route interactions, explicit owner decisions and physical keyboard/controller/touch evidence; imports are exact-runtime only. D04/C06/E03/E04 remain open until real owner and device records satisfy their contracts; no Git commit is claimed for this artifact.',
        'launchCheck': 'shiproom-browser-preflight-v10-build054',
        'gaReadinessStatus': 'pre-RC; the acceptance path is now executable and evidence-bound, but C06/D04/E03/E04 remain pending an actual human ten-minute route session, explicit owner decisions and physical desktop/mobile/controller/touch records. Automated tests explicitly refuse to infer those approvals.',
        'sourceBaseline': BASELINE,
        'completedWorkOrders': COMPLETED,
        'completedThisPass': COMPLETED_THIS_PASS,
        'advancedWorkOrders': ADVANCED,
        'nextReadyWorkOrders': NEXT,
        'acceptanceDriveContract': 'reborn-owner-acceptance-contract-v1',
        'acceptanceDriveRecorder': 'reborn-owner-acceptance-session-v1 local-only resumable recorder with raw admitted presentation intervals',
        'acceptanceEvidenceBundle': 'reborn-owner-acceptance-bundle-v1 exact-runtime JSON export/import; explicit export only; no upload endpoint',
        'acceptanceAggregate': 'C06/D04/E03/E04 close independently only from explicit matching evidence; no inferred approval',
        'acceptanceStorageKeys': ['995.reborn.acceptance.v1','995.reborn.acceptance.imports.v1'],
        'acceptancePerformancePolicy': 'desktop 60 and Android touch 30 presented-FPS profiles use fixed average/p95/p99 envelopes from the GA plan; thresholds are not moved to make a run pass',
        'verticalSliceStatus': 'D04 route, owner and physical-device acceptance executable through the local recorder but still pending real evidence',
    })
    release['artifacts'] = {
        'fullWebsite': PREFIX+'-FULL-WEBSITE.zip', 'standalone': STANDALONE,
        'verification': PREFIX+'-VERIFICATION.json', 'evidence': PREFIX+'-TEST-EVIDENCE.zip',
        'checksums': PREFIX+'-SHA256SUMS.txt', 'readme': PREFIX+'-README.txt',
    }
    work = release.setdefault('workOrderStatus', {})
    work.update({
        'C03':'engineering-complete','C04':'engineering-complete','C05':'engineering-complete',
        'D04':'acceptance-recorder-ready-owner-human-device-evidence-pending',
        'C06':'acceptance-recorder-ready-owner-hero-approval-pending',
        'E03':'acceptance-recorder-ready-owner-driving-feel-approval-pending',
        'E04':'acceptance-recorder-ready-physical-keyboard-controller-touch-device-evidence-pending',
    })
    testing = release.setdefault('testing', {})
    testing.update({
        'acceptanceDriveContract': '37 deterministic Node assertions exercise contract validation, frame metrics, route proof, explicit reviews, exact-runtime evidence aggregation and destructive negative cases.',
        'acceptanceDriveBrowser': '11 Chromium checks execute the production page, capture live admitted frames, open the responsive dialog, import exact-runtime evidence, verify offline SHA-256 and preserve all human/device gates as open.',
        'acceptanceStorageBoundary': 'The production origin uses localStorage and explicit JSON export. The isolated set_content browser harness denies persistent storage by policy, so that harness validates in-memory operation and the unavailable-storage warning rather than falsely claiming a persistent write.',
        'acceptancePrivacy': 'No upload API, account, telemetry, analytics or backend is introduced. Browser-reported device and performance information leaves the browser only when the user explicitly exports a JSON file.',
    })
    verification = release.setdefault('verification', {})
    verification['acceptanceDrive'] = {
        'contractSchema':'reborn-owner-acceptance-contract-v1',
        'sessionSchema':'reborn-owner-acceptance-session-v1',
        'bundleSchema':'reborn-owner-acceptance-bundle-v1',
        'runtime':RUNTIME,
        'localOnly':True,
        'networkUpload':False,
        'explicitExportOnly':True,
        'routeContractId':'buttercup-drive-north-berwick-v1',
        'heroCaptureHashes':4,
        'profileTargets':{'desktopChromium':60,'androidChromeTouch':30},
        'actualInputEvidenceRequired':['keyboard','controller','touch'],
        'automatedOwnerApprovalInferred':False,
        'c06Complete':False,'d04Complete':False,'e03Complete':False,'e04Complete':False,
    }
    for target in (SITE/'release.json', SITE/'play/release.json'):
        dump(target, release)


def update_capture_manifests() -> None:
    for relative in ('play/audit/fixed-captures/canvas-compatibility/manifest.json','play/audit/route-captures/canvas-compatibility/manifest.json'):
        path = SITE/relative
        data = json.loads(path.read_text(encoding='utf-8'))
        data.setdefault('baselineRuntime', OLD_RUNTIME)
        data['runtime'] = RUNTIME
        data['approvedOn'] = DATE
        approval = data.setdefault('approval', {})
        if isinstance(approval, dict):
            approval.update({'engineeringBaseline':'active','ownerVisualApproval':'pending','physicalDesktopEvidence':'pending','physicalMobileEvidence':'pending'})
        dump(path, data)


def update_roadmap() -> None:
    path = SITE/'roadmap/build-history.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    data['build'] = '054'
    previous = [item for item in data.get('builds', []) if str(item.get('build')) != '054']
    data['builds'] = [{
        'build':'054','pass':45,'version':RUNTIME,'name':TITLE,
        'status':'local verified acceptance-enablement package; D04/C06/E03/E04 remain pending real owner and device evidence',
        'summary':'Adds a local-only acceptance center that records the actual route, presented-frame intervals, exact Buttercup image review, owner driving decisions and real keyboard/controller/touch activity with exact-runtime evidence exchange.',
        'claims':['acceptance tooling engineering complete','no owner approval inferred','no physical-device certification claimed','C06/D04/E03/E04 remain open'],
    }, *previous]
    dump(path, data)

    path = SITE/'roadmap/roadmap-manifest.json'
    manifest = json.loads(path.read_text(encoding='utf-8'))
    manifest['version'] = RUNTIME
    manifest['currentRelease'] = {
        'label':'Build 054 — Acceptance Drive & Device Evidence',
        'summary':'The real owner/device acceptance route is now executable and exportable. Human and physical-device approvals remain open until matching evidence is recorded.',
    }
    completed = list(dict.fromkeys(manifest.get('completed', [])))
    item = 'Local-only exact-runtime Acceptance Drive recorder with explicit owner decisions and real input/device evidence'
    if item not in completed: completed.append(item)
    manifest['completed'] = completed
    manifest['nextCandidates'] = [
        {'id':'D04','name':'Complete representative route acceptance','purpose':'Run the real roughly ten-minute route on desktop and Android touch, export both records, and explicitly approve or reject the route.'},
        {'id':'C06','name':'Owner hero approval','purpose':'Review all four exact Buttercup images against permitted owner references and record an explicit decision.'},
        {'id':'E03','name':'Driving-feel acceptance','purpose':'Rate steering, braking, camera and overall feel from a route-ready record, then explicitly approve or request changes.'},
        {'id':'E04','name':'Physical input/device acceptance','purpose':'Record actual keyboard, controller and touch activity across the required desktop and Android profiles.'},
    ]
    dump(path, manifest)


def update_active_copy() -> None:
    text = f'''99½ REBORN — Pass 45 / Build 054
Runtime: {RUNTIME}
Release: {TITLE}

Pass 45 turns the remaining Buttercup vertical-slice acceptance gates into an executable, local-only workflow. It does not pretend that an automated browser run is Justin's approval or a physical-device test.

What changed
- Adds an OWNER / DEVICE ACCEPTANCE center to the production game.
- Records raw admitted presentation intervals from the live render loop, excluding menu, paused and hidden-tab time.
- Binds every record to the exact runtime, 3.87-mile Buttercup Drive contract, reviewed model SHA-256 and four frozen hero-image SHA-256 values.
- Requires real route completion plus map, weather, pause/resume, Photo Mode and local-save-resume proof.
- Requires explicit reviewer decisions for Buttercup, the route and driving feel; nothing is preselected or inferred.
- Requires active keyboard, controller and touch use. A connected controller alone does not qualify.
- Applies fixed desktop 60 FPS and Android touch 30 FPS proposed performance envelopes without moving thresholds to pass a weak run.
- Persists active evidence locally where browser storage is available, warns when it is unavailable, and exports/imports exact-runtime JSON evidence with SHA-256 integrity.
- Provides one aggregate view of C06, D04, E03 and E04 while keeping each gate independent.

How to close the remaining vertical-slice gates
1. Launch the game and open OWNER / DEVICE ACCEPTANCE.
2. Select the physical profile being tested and start the Buttercup Drive.
3. Drive the complete route for roughly ten minutes, exercising the required map, weather, pause, photo and save/resume actions.
4. Inspect all four exact Buttercup views, rate driving feel, write notes and make explicit decisions.
5. Export the desktop record. Repeat on actual Android Chrome touch and with an actual controller, then import those exact-runtime records into one evidence locker.

Open acceptance boundary
- C06, D04, E03 and E04 are still pending because this package contains no owner-approved record and no claimed physical-device session.
- The isolated browser harness blocks persistent localStorage by policy; it validates the production fallback and warning, not a persistent harness write.
- Canvas image evidence and SwiftShader recovery evidence remain engineering evidence, not physical-GPU certification.
- No RC, GA, deployment, storefront approval or owner approval is claimed.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
'''
    for target in (SITE/'PASS-45-ACCEPTANCE-DRIVE-README.txt', SITE/'release-notes.txt', SITE/'play/START-HERE.txt'):
        target.write_text(text, encoding='utf-8')
    (SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 45 / Build 054 static website package

Deploy this ZIP as static files with paths and MIME types intact. No server code or cloud service is required.

Current standalone download: downloads/{STANDALONE}
Runtime: {RUNTIME}

The Acceptance Drive stores evidence locally and exports files only at the player's command. Do not add an upload endpoint. Do not describe empty acceptance gates, software-WebGL recovery or automated browser checks as owner or physical-device certification.
''', encoding='utf-8')
    (SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 45 / Build 054 provenance
Runtime: {RUNTIME}
Release date: {DATE}

AUTHORITATIVE INPUT BASELINE
- Exact Pass 44 / Build 053 full website, standalone and evidence artifacts.
- Full website SHA-256: {BASELINE['fullWebsiteSha256']}
- Standalone SHA-256: {BASELINE['standaloneSha256']}
- Evidence SHA-256: {BASELINE['evidenceSha256']}
- Verification SHA-256: {BASELINE['verificationSha256']}
- Play index SHA-256: {BASELINE['playIndexSha256']}
- Canonical source tree SHA-256 reported by Pass 44: {BASELINE['sourceTreeSha256']}

THIS PASS
- Adds the reborn-owner-acceptance-contract-v1 and production Acceptance Drive center.
- Records actual admitted presentation intervals, route state, required interactions and active input evidence.
- Requires explicit owner/reviewer decisions; no approvals are inferred.
- Exports/imports local exact-runtime JSON evidence with SHA-256 integrity and a pure-JavaScript offline fallback when Web Crypto is unavailable.
- Advances D04/C06/E03/E04 to an executable acceptance state without claiming those human/device gates are complete.

No external runtime service, backend, account, telemetry, advertising, payment, microtransaction or mandatory cloud-save dependency was added.
''', encoding='utf-8')


def update_pages_scripts_privacy() -> None:
    game = SITE/'play/index.html'
    text = game.read_text(encoding='utf-8')
    text = text.replace("const VERSION = '0.50.0-buttercup-finish-p053';", f"const VERSION = '{RUNTIME}';")
    text = text.replace('return {build:53,', 'return {build:54,')
    text = text.replace('Playable Build 053 / owner-contract Buttercup materials, identity-safe detail tiers, deterministic wheel and suspension motion, tuned keyboard/controller/touch response, frozen North Berwick route captures,', 'Playable Build 054 / owner-contract Buttercup materials, identity-safe detail tiers, deterministic wheel and suspension motion, tuned inputs, local owner/device acceptance evidence, frozen North Berwick route captures,')
    game.write_text(text, encoding='utf-8')

    home = SITE/'index.html'
    text = home.read_text(encoding='utf-8')
    text = text.replace('<span>BUILD 054</span><b>BUTTERCUP FINISH</b>', '<span>BUILD 054</span><b>ACCEPTANCE DRIVE</b>')
    text = text.replace('<strong>BUILD 054 · BUTTERCUP FINISH &amp; ROUTE ORACLE</strong><span>The exact MkIV shell now has semantic materials, deterministic wheel/body motion, identity-safe detail tiers and ten frozen route comparisons. Owner and physical-device acceptance remain open.</span>', '<strong>BUILD 054 · ACCEPTANCE DRIVE &amp; DEVICE EVIDENCE</strong><span>Run the real Buttercup route, review the exact hero views, record actual keyboard/controller/touch evidence and export an exact-runtime acceptance record. Human and device gates remain open until you approve them.</span>')
    text = text.replace('Pass 44 · Build 054 · Buttercup Finish &amp; Route Oracle', 'Pass 45 · Build 054 · Acceptance Drive &amp; Device Evidence')
    text = text.replace('Pass 45 · Build 054 · Buttercup Finish &amp; Route Oracle', 'Pass 45 · Build 054 · Acceptance Drive &amp; Device Evidence')
    text = text.replace('Exact 30-component MkIV shell · paint/glass/lamp/metal/rubber material roles · deterministic wheel, suspension and body response · identity-safe desktop/mobile tiers · ten route pixel comparisons across five North Berwick locations · retained local resume, recovery, collision, Photo Mode and memorial framing. D04/C06/E03/E04 owner and device acceptance remain pending.', 'Exact 30-component MkIV shell · local-only Acceptance Drive recorder · raw presented-frame evidence · explicit hero/route/driving decisions · active keyboard/controller/touch proof · exact-runtime evidence exchange · retained route captures, local resume, recovery and memorial framing. D04/C06/E03/E04 remain pending real owner and device records.')
    text = text.replace('<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P44 / B053</b><small>STATIC · FRONTEND ONLY</small></div>', '<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P45 / B054</b><small>STATIC · FRONTEND ONLY</small></div>')
    text = text.replace('CURRENT · BUILD 054 · BUTTERCUP FINISH & ROUTE ORACLE', 'CURRENT · BUILD 054 · ACCEPTANCE DRIVE & DEVICE EVIDENCE')
    home.write_text(text, encoding='utf-8')

    sw = SITE/'play/sw.js'
    text = sw.read_text(encoding='utf-8')
    text = text.replace("const CACHE=PREFIX+'pass44-buttercup-finish-f45accept54';", "const CACHE=PREFIX+'pass45-acceptance-drive-f45accept54';")
    text = text.replace("const CACHE=PREFIX+'pass45-acceptance-drive-f45accept54';", "const CACHE=PREFIX+'pass45-acceptance-drive-f45accept54';")
    for asset in ('./acceptance-drive.js','./contracts/acceptance-drive-contract.json'):
        token = f"'{asset}'"
        if token not in text:
            text = text.replace("'./buttercup-finish.js',", f"'./buttercup-finish.js',\n{token},")
    sw.write_text(text, encoding='utf-8')

    manifest = SITE/'play/manifest.webmanifest'
    data = json.loads(manifest.read_text(encoding='utf-8'))
    data.update({'name':'99½ REBORN — Build 054 Acceptance Drive','short_name':'REBORN 054','description':'A local-first Buttercup MkIV tribute game with exact-runtime owner, route, performance and physical-input acceptance evidence.'})
    dump(manifest, data)

    keyboard = SITE/'accessibility/keyboard-map.json'
    data = json.loads(keyboard.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    data['notes'] = 'Build 054 tester reference. The Acceptance Drive records actual active keyboard/controller/touch evidence locally; connection alone never counts as use.'
    dump(keyboard, data)

    inventory = SITE/'privacy/data-inventory.json'
    data = json.loads(inventory.read_text(encoding='utf-8'))
    data['version'] = RUNTIME
    local = next((item for item in data['storageLocations'] if item.get('area') == 'localStorage'), None)
    if local:
        local['purpose'] = 'player save, story progress, route memories, settings, recovery copy and local Acceptance Drive records under 995.reborn.acceptance.v1 / 995.reborn.acceptance.imports.v1'
        local['deletePath'] = 'Acceptance Drive DELETE LOCAL ACCEPTANCE DATA control, browser site-data controls or deliberate manual reset'
    notes = data.setdefault('testerNotes', [])
    for note in [
        'Acceptance Drive evidence includes browser-reported device details, raw presented-frame intervals, route state, input activity and explicit review decisions.',
        'Acceptance evidence is never uploaded by the game; it leaves the browser only through an explicit JSON export chosen by the tester.',
    ]:
        if note not in notes: notes.append(note)
    dump(inventory, data)

    redirects = SITE/'_redirects'
    redirects.write_text(redirects.read_text(encoding='utf-8').replace(OLD_STANDALONE, STANDALONE), encoding='utf-8')


def update_workspace_and_tests() -> None:
    dump(ROOT/'release-config.json', {
        'project':'99½ REBORN','runtime':RUNTIME,'pass':45,'build':54,'cacheTag':CACHE,'prefix':PREFIX,
        'sourceWebsite':'src/website','standaloneSource':'src/website/play',
        'determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'},
    })
    dump(ROOT/'package.json', {
        'name':'reborn-pass-45-acceptance-drive','version':'0.51.0','private':True,
        'description':'99½ REBORN Pass 45 / Build 054 local release workspace',
        'scripts':{
            'test':'node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && node tests/buttercup-finish.test.cjs && node tests/acceptance-drive.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/route-visual-regression.py && python tests/browser-helper-smoke.py && python tests/acceptance-drive-browser.py && python tests/graphics-recovery.py',
            'test:acceptance':'node tests/acceptance-drive.test.cjs && python tests/acceptance-drive-browser.py',
            'test:world-collision':'node tests/world-state-collision.test.cjs','test:governor-accounting':'node tests/governor-render-accounting.test.cjs',
            'test:vertical-slice':'node tests/vertical-slice-contract.test.cjs','test:buttercup-finish':'node tests/buttercup-finish.test.cjs',
            'test:component-oracle':'python tests/component-oracle.py','test:visual':'python tests/visual-regression.py','test:route-visual':'python tests/route-visual-regression.py',
            'test:browser-helper':'python tests/browser-helper-smoke.py','test:graphics-recovery':'python tests/graphics-recovery.py',
            'build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-45-RELEASE',
            'validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-45-RELEASE',
        },
        'engines':{'node':'>=22'},
    })
    (ROOT/'README.md').write_text(f'''# 99½ REBORN — Pass 45 / Build 054 workspace

Exact editable source and deterministic release workspace for `{RUNTIME}`. The production game now contains a local-only Acceptance Drive for explicit Buttercup, route, driving, performance and physical-input evidence. C06/D04/E03/E04 remain open until real matching records exist.

```bash
npm test
python tools/build_release.py --output /mnt/data/REBORN-PASS-45-RELEASE
python tools/validate_release.py --release /mnt/data/REBORN-PASS-45-RELEASE
```

`baseline/pass44-package-manifest.json` pins the exact Pass 44 input package.
''', encoding='utf-8')

    for path in list((ROOT/'tests').glob('*')) + list((ROOT/'tools').glob('generate_*goldens.py')):
        if not path.is_file() or path.suffix not in {'.py','.cjs','.js'}: continue
        text = path.read_text(encoding='utf-8')
        text = text.replace(OLD_RUNTIME, RUNTIME).replace(OLD_CACHE, CACHE).replace(OLD_STANDALONE, STANDALONE)
        path.write_text(text, encoding='utf-8')


def update_source_contract_test() -> None:
    path = ROOT/'tests/source-contract.test.cjs'
    text = path.read_text(encoding='utf-8')
    text = text.replace("const version = '0.51.0-acceptance-drive-p054';", f"const version = '{RUNTIME}';")
    text = text.replace("const cache = 'f45accept54';", f"const cache = '{CACHE}';")
    text = text.replace("const standalone = 'REBORN-PASS-45-ACCEPTANCE-DRIVE-Standalone.zip';", f"const standalone = '{STANDALONE}';")
    text = text.replace('assert.equal(release.pass, 44);', 'assert.equal(release.pass, 45);')
    text = text.replace('assert.equal(release.build, 53);', 'assert.equal(release.build, 54);')
    text = text.replace("assert.match(release.verticalSliceStatus, /D04 owner, human-route and physical-device acceptance pending/);", "assert.match(release.verticalSliceStatus, /acceptance executable.*pending real evidence/);")
    text = text.replace("test('exact Pass 43 baseline hashes are recorded'", "test('exact Pass 44 baseline hashes are recorded'")
    text = text.replace("assert.equal(baseline.runtime, '0.49.0-vertical-slice-p052');", "assert.equal(baseline.runtime, '0.50.0-buttercup-finish-p053');\n  assert.equal(baseline.pass, 44);\n  assert.equal(baseline.build, 53);")
    old_hashes = {
        '445b7431a1a0bf869edaeaf1bfa4a2a617b5a5006ff14d814f8320a586e72a0e': BASELINE['fullWebsiteSha256'],
        'bf61be1bb0845946f4992603f163e0ebb5dce06c1b3cbccd94b9fb66804f6258': BASELINE['standaloneSha256'],
        '8f5bcbf1003acf35828164125f0fbc8d3bf923be8cd86409808245a15b2a0899': BASELINE['evidenceSha256'],
        '4e706ea41737e1181f903f3786ed7b496d5ae7cfe7b4a0be44693547c098f67b': BASELINE['verificationSha256'],
        '6b83749d39cdb1075facdecad60a9acf10e45678a7f00a27ee7e6db878ea3e9a': BASELINE['playIndexSha256'],
        '7535c067c08d92dab5570d83826764847d573cdd59a00f248c9f8279cf66ae7a': BASELINE['sourceTreeSha256'],
    }
    for old,new in old_hashes.items(): text = text.replace(old,new)
    text = text.replace("test('current website links to Build 053 standalone and current release card'", "test('current website links to Build 054 standalone and current release card'")
    text = text.replace("test('tester-facing keyboard map retains H01 policy under Build 053'", "test('tester-facing keyboard map retains H01 policy under Build 054'")
    text = text.replace("test('workspace pins Pass 43 baseline and refuses silent hero or route golden refresh'", "test('workspace pins Pass 44 baseline and refuses silent hero or route golden refresh'")
    text = text.replace("baseline/pass43-package-manifest.json", "baseline/pass44-package-manifest.json")
    marker = "  assert.match(release.verticalSliceStatus, /acceptance executable.*pending real evidence/);\n"
    addition = """  assert.equal(release.acceptanceDriveContract, 'reborn-owner-acceptance-contract-v1');
  assert.match(release.acceptanceDriveRecorder, /local-only resumable recorder/);
  assert.match(release.acceptanceEvidenceBundle, /exact-runtime JSON/);
  assert.deepEqual(release.advancedWorkOrders, ['D04','C06','E03','E04']);
"""
    if addition not in text: text = text.replace(marker, marker+addition)
    service_marker = "test('service worker installs oracle, GLB and every fixed capture as one shell', () => {"
    # Existing service-worker test is expanded without changing assertion-suite count.
    start = text.find(service_marker)
    if start >= 0:
        end = text.find("\n});", start)
        block = text[start:end]
        if "acceptance-drive.js" not in block:
            text = text[:end] + "\n  assert.ok(sw.includes(\"'./acceptance-drive.js'\"));\n  assert.ok(sw.includes(\"'./contracts/acceptance-drive-contract.json'\"));" + text[end:]
    local_marker = "test('current release remains local-first and does not add telemetry or a backend', () => {"
    start = text.find(local_marker)
    if start >= 0:
        end = text.find("\n});", start)
        block = text[start:end]
        if "acceptance-drive-contract.json" not in block:
            insertion = "\n  const acceptance = json('play/contracts/acceptance-drive-contract.json');\n  assert.equal(acceptance.storage.localOnly, true);\n  assert.equal(acceptance.storage.networkUpload, false);\n  assert.equal(acceptance.approval.inferenceAllowed, false);\n  assert.ok(read('play/acceptance-drive.js').includes('networkUpload:false'));"
            text = text[:end] + insertion + text[end:]
    path.write_text(text, encoding='utf-8')


def main() -> None:
    replace_active_site_text()
    update_json_manifests()
    update_release_json()
    update_capture_manifests()
    update_roadmap()
    update_active_copy()
    update_pages_scripts_privacy()
    update_workspace_and_tests()
    update_source_contract_test()
    print('Pass 45 metadata updated.')


if __name__ == '__main__':
    main()
