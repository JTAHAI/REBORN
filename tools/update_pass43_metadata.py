#!/usr/bin/env python3
"""Update the exact Pass 42 source tree for Pass 43 / Build 052."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src/website'
OLD_RUNTIME = '0.48.0-governor-recovery-p051'
RUNTIME = '0.49.0-vertical-slice-p052'
OLD_CACHE = 'f42govern51'
CACHE = 'f43slice52'
OLD_PREFIX = 'REBORN-PASS-42-GOVERNOR-RECOVERY'
PREFIX = 'REBORN-PASS-43-VERTICAL-SLICE'
OLD_STANDALONE = OLD_PREFIX + '-Standalone.zip'
STANDALONE = PREFIX + '-Standalone.zip'
DATE = '2026-10-13'
TITLE = 'Buttercup Drive Foundation'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03']
THIS_PASS = ['C01','C02','E01','E02','D03']
NEXT = ['D04','C03','C04','C05','C06','E03','E04']
BASELINE = {
    'runtime': OLD_RUNTIME,
    'fullWebsiteFilename': OLD_PREFIX + '-FULL-WEBSITE.zip',
    'fullWebsiteSha256': 'cb82a1eb520578b4fb7d5d444597a3a7f9b22c2a6caf1eb600cbebc26f0d8474',
    'standaloneSha256': '038dea9fc4f3f57afad98fd339c1b388789c8beb90237f20ab691768829216f3',
    'evidenceSha256': '0681ba759b1074319f7c193c705e883983030b56ad6b54170e9ff8fabd6bd45e',
    'playIndexSha256': '1833311538fa8b928c33bb6a4c1029c7d642b5508c473b072c51facf71b085cf',
    'sourceTreeSha256': '2901c69394d3e3779468b83327b3854e9b0221a98d51d823f25d874c8cdc0994',
    'note': 'Hashes identify the exact Pass 42 package used as the Pass 43 source baseline.',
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
        ('pass42-governor-recovery-f42govern51', 'pass43-vertical-slice-f43slice52'),
        (OLD_STANDALONE, STANDALONE),
        (OLD_PREFIX, PREFIX),
        ('Build 051', 'Build 052'),
        ('BUILD 051', 'BUILD 052'),
        ('REBORN 051', 'REBORN 052'),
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
        if value == 'Build 051': return 'Build 052'
        return value
    for path in [*SITE.rglob('*.json'), *SITE.rglob('*.webmanifest')]:
        if path in excluded: continue
        dump(path, walk(json.loads(path.read_text(encoding='utf-8'))))


def update_release_json() -> None:
    release = json.loads((SITE/'release.json').read_text(encoding='utf-8'))
    release.update({
        'game': RUNTIME, 'runtime': RUNTIME, 'version': RUNTIME, 'pass': 43, 'build': 52,
        'title': TITLE, 'releaseDate': DATE, 'cacheTag': CACHE, 'standaloneZip': STANDALONE,
        'previousRelease': OLD_RUNTIME,
        'packageSource': 'Pass 43 applies C01/C02/E01/E02/D03 to the exact Pass 42 / Build 051 package: an owner-truth Buttercup reference brief, fail-closed production vehicle contract, deterministic driving/camera characterization and one mapped 3.87-mile North Berwick route with guided-drive save/resume state. D04 visual finish and owner/device approval remain explicitly incomplete; no Git commit is claimed for this artifact.',
        'launchCheck': 'shiproom-browser-preflight-v8-build052',
        'gaReadinessStatus': 'pre-RC; C01/C02/E01/E02/D03 are implemented and independently checked. D04 remains in progress: the representative route foundation is playable, but route-wide visual finish, rich-desktop/lower-mobile owner review and physical-device drive evidence are not complete.',
        'sourceBaseline': BASELINE,
        'completedWorkOrders': COMPLETED,
        'nextReadyWorkOrders': NEXT,
        'ownerReferenceContract': 'reborn-buttercup-owner-reference-v1',
        'vehicleProductionContract': 'reborn-buttercup-production-contract-v1',
        'drivingCameraTarget': 'reborn-driving-camera-target-v1',
        'drivingCharacterization': 'reborn-driving-characterization-v1 synthetic production-runtime baseline; not physical Buttercup evidence',
        'cameraContract': 'reborn-camera-plan-v1 deterministic chase/wide/driver rigs',
        'verticalSliceRoute': 'buttercup-drive-north-berwick-v1 / 6227.406 m / 3.8695 mi / five mapped checkpoints',
        'verticalSliceRuntime': 'reborn-vertical-slice-runtime-v1',
        'verticalSliceStatus': 'route, guidance, checkpoint, interaction and local resume foundation implemented; D04 visual finish and owner/device acceptance pending',
    })
    corrections = release.setdefault('runtimeCorrections', {})
    corrections.update({
        'C01': {'status':'implemented-engineering-contract-owner-approval-pending','change':'checked-in owner-reference brief freezes confirmed Buttercup identity, front-only lower kit, factory MkIV body lines, source priority and explicit unknowns without inventing mechanical details','evidence':'contract mutation tests and package source under play/contracts/buttercup-owner-reference.json'},
        'C02': {'status':'implemented','change':'production vehicle loader validates owner and model contracts against the independent 30-component GLB oracle and fails closed on mismatch','evidence':'exact hash/count/bounds/exclusion checks plus destructive mutation tests and production browser execution'},
        'E01': {'status':'implemented-characterization-owner-feel-approval-pending','change':'production stepCar is characterized at 120 Hz for 0-30 mph, dry/wet 30-0 stops, full-steer response and deterministic replay','evidence':'tests/vertical-slice-contract.test.cjs and driving-characterization.json; synthetic runtime evidence only'},
        'E02': {'status':'implemented-engineering-target-owner-feel-approval-pending','change':'three deterministic speed-aware camera rigs now share one contract with bounded turn lead, portrait framing and reduced-motion settling while retaining exterior collision fallback','evidence':'pure camera contract tests and production browser API execution'},
        'D03': {'status':'implemented','change':'one production-router North Berwick route binds downtown mill, neighborhood market, commercial stop, rural farm stand and downtown return with five capture IDs and required map/weather/pause/photo/save-resume interactions','evidence':'3.8695-mile exact mapped route, five road-connected legs, controller completion and exact state restore tests'},
        'D04': {'status':'in-progress','change':'guided route UI, checkpoints, navigation target, interaction ledger and local resume state are implemented','remaining':'finish route-wide world/art/readability polish, freeze actual route capture images, review rich desktop and lower mobile together, execute physical route sessions and obtain owner approval'},
    })
    testing = release.setdefault('testing', {})
    testing.update({
        'verticalSliceContracts': 'required and executed by tests/vertical-slice-contract.test.cjs against the production core, production router, checked-in owner/model/driving/route contracts and guided-drive state controller',
        'verticalSliceBrowser': 'full production page must load the owner/model contracts, exact 3.87-mile route and camera API before the browser suite passes',
        'verticalSliceBoundary': 'synthetic handling, software-browser and mapped-route evidence do not establish physical-device performance, real-car fidelity, owner driving feel or D04 visual completion',
    })
    release['artifacts'] = {
        'fullWebsite': PREFIX+'-FULL-WEBSITE.zip', 'standalone': STANDALONE,
        'verification': PREFIX+'-VERIFICATION.json', 'evidence': PREFIX+'-TEST-EVIDENCE.zip',
        'checksums': PREFIX+'-SHA256SUMS.txt', 'readme': PREFIX+'-README.txt',
    }
    verification = release.setdefault('verification', {})
    verification.update({
        'ownerReference': {'schema':'reborn-buttercup-owner-reference-v1','identity':'1999.5 Volkswagen Jetta MkIV / Buttercup','bodyKitScope':'front-only lower body kit','ownerVisualApproval':'pending'},
        'vehicleProduction': {'schema':'reborn-buttercup-production-contract-v1','sourceGlbSha256':'ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f','componentCount':30,'sourcePrimitiveCount':107,'triangleCount':147954,'failClosed':True},
        'drivingCharacterization': {'schema':'reborn-driving-characterization-v1','fixedStepHz':120,'physicalVehicleEvidence':False,'ownerDrivingApproval':'pending'},
        'cameraContract': {'schema':'reborn-camera-plan-v1','rigs':['chase','wide','driver'],'deterministic':True},
        'verticalSlice': {'schema':'reborn-north-berwick-vertical-slice-v1','contractId':'buttercup-drive-north-berwick-v1','mappedDistanceM':6227.406064490637,'mappedMiles':3.8695307308385507,'checkpoints':5,'d04Complete':False},
    })
    for target in (SITE/'release.json', SITE/'play/release.json'):
        dump(target, release)


def update_capture_manifest() -> None:
    path = SITE/'play/audit/fixed-captures/canvas-compatibility/manifest.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    data.setdefault('baselineRuntime', '0.46.0-visual-oracle-p049')
    data['runtime'] = RUNTIME
    data['purpose'] = 'Pass 40 expected pixels rerun against the Pass 43 production renderer after owner/model/route/camera contract integration. These garage views do not certify D04 route-wide visual completion or owner approval.'
    dump(path, data)


def update_roadmap() -> None:
    path = SITE/'roadmap/build-history.json'; data=json.loads(path.read_text(encoding='utf-8'))
    data['version']=RUNTIME; data['build']='052'
    older=[item for item in data.get('builds',[]) if str(item.get('build')) not in {'048','049','050','051','052'}]
    data['builds']=[
        {'build':'052','pass':43,'version':RUNTIME,'name':TITLE,'status':'local verified foundation; D04 visual/owner/device acceptance remains incomplete','summary':'Owner-truth Buttercup and fail-closed vehicle contracts, deterministic handling/camera characterization and a guided 3.87-mile North Berwick route with exact local resume state.','claims':['C01/C02/E01/E02/D03 complete','D04 in progress','synthetic handling evidence only','no owner or physical-device certification claimed']},
        {'build':'051','pass':42,'version':OLD_RUNTIME,'name':'Governor & Graphics Recovery','status':'local verified package','summary':'Unified protected-visibility governor, honest renderer accounting and destructive two-cycle WebGL recovery proof.','claims':['software WebGL functional evidence only','no physical-device certification claimed']},
        *[item for item in data.get('builds',[]) if str(item.get('build')) in {'050','049','048'}], *older]
    dump(path,data)
    path=SITE/'roadmap/roadmap-manifest.json'; manifest=json.loads(path.read_text(encoding='utf-8'))
    manifest['version']=RUNTIME
    manifest['currentRelease']={'label':'Build 052 — Buttercup Drive Foundation','summary':'Completes C01/C02/E01/E02/D03 and begins D04 with a guided 3.87-mile production route; visual finish and owner/device approval remain open.'}
    completed=[]
    for item in manifest.get('completed',[]):
        if item not in completed: completed.append(item)
    completed.extend([item for item in [
        'Owner-truth Buttercup reference brief with explicit unknowns and pending owner approval',
        'Fail-closed production vehicle contract bound to the independent GLB oracle',
        'Frozen synthetic production handling characterization and deterministic three-rig camera contract',
        'Five-checkpoint 3.87-mile North Berwick vertical-slice route with local guided-drive resume state',
    ] if item not in completed])
    manifest['completed']=completed
    manifest['nextCandidates']=[
        {'id':'D04','name':'Representative route finish','purpose':'Finish and compare the 3.87-mile route at rich desktop and lower mobile bars; obtain owner and physical-session evidence.'},
        {'id':'C03','name':'Buttercup model fidelity pass','purpose':'Improve the actual approved model/material presentation without substituting an invented sedan.'},
        {'id':'C04','name':'Materials and lighting','purpose':'Raise paint, glass, trim, wheel and lighting fidelity against the owner-reference brief.'},
        {'id':'C05','name':'Animation and LOD','purpose':'Finish wheel/body motion and reviewed quality tiers while protecting panels.'},
        {'id':'C06','name':'Owner hero approval','purpose':'Refresh capture comparisons and obtain explicit owner approval of Buttercup.'},
        {'id':'E03','name':'Driving tune','purpose':'Tune from the frozen baseline and review ordinary road feel.'},
        {'id':'E04','name':'Input/device tune','purpose':'Review keyboard, controller and touch behavior on actual target devices.'},
    ]
    dump(path,manifest)


def update_active_copy() -> None:
    text=f'''99½ REBORN — Pass 43 / Build 052\nRuntime: {RUNTIME}\nRelease: {TITLE}\n\nThis pass completes C01, C02, E01, E02 and D03, and begins D04 without claiming that D04 is finished.\n\nProduction changes\n- Adds a checked-in owner-reference brief for Buttercup: 1999.5 MkIV Jetta, rounded nose, front-only lower body kit and otherwise factory MkIV body lines. Unknown mechanical and trim details remain explicit unknowns.\n- Binds the production GLB loader to a fail-closed model contract and the independent 30-component / 107-primitive oracle.\n- Adds a deterministic 120 Hz production handling characterization and three speed-aware camera rigs. These are game-runtime measurements, not measurements of the real car.\n- Adds The Buttercup Drive: a production-router 6227.406 m / 3.8695 mi North Berwick route through town, neighborhood, commercial and rural sections, returning downtown.\n- Adds guided checkpoint navigation, map/weather/pause/photo/save-resume interaction tracking and exact local route-state restore.\n\nD04 boundary\n- Route guidance and state foundations are implemented.\n- Route-wide visual finish, actual fixed route captures, rich-desktop/lower-mobile review, physical-device sessions, owner visual approval and owner driving approval are still pending.\n- No RC, GA, storefront, production deployment or physical-device certification is claimed.\n\nStatic front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.\n'''
    for target in (SITE/'PASS-43-VERTICAL-SLICE-README.txt',SITE/'release-notes.txt',SITE/'play/START-HERE.txt'):
        target.write_text(text,encoding='utf-8')
    (SITE/'DEPLOY-README.txt').write_text(f'''99½ REBORN — Pass 43 / Build 052 static website package\n\nDeploy this ZIP as static files with paths and MIME types intact. No server code or cloud service is required.\n\nCurrent standalone download: downloads/{STANDALONE}\nRuntime: {RUNTIME}\n\nDo not describe the synthetic handling checks, Canvas fixed captures or software-WebGL evidence as physical-device, owner, RC or GA certification.\n''',encoding='utf-8')
    (SITE/'PROVENANCE.txt').write_text(f'''99½ REBORN — Pass 43 / Build 052 provenance\nRuntime: {RUNTIME}\nRelease date: {DATE}\n\nAUTHORITATIVE INPUT BASELINE\n- Exact Pass 42 / Build 051 full website, standalone and evidence artifacts.\n- Full website SHA-256: {BASELINE['fullWebsiteSha256']}\n- Standalone SHA-256: {BASELINE['standaloneSha256']}\n- Evidence SHA-256: {BASELINE['evidenceSha256']}\n- Play index SHA-256: {BASELINE['playIndexSha256']}\n- Canonical source tree SHA-256 reported by Pass 42: {BASELINE['sourceTreeSha256']}\n\nTHIS PASS\n- C01 owner-reference contract.\n- C02 fail-closed production vehicle contract.\n- E01 deterministic production handling characterization.\n- E02 deterministic camera target contract.\n- D03 five-checkpoint 3.87-mile production-router vertical-slice definition and guided state.\n- D04 remains in progress; route-wide art, owner and physical-device acceptance are not claimed.\n\nNo external runtime service, backend, account, telemetry, advertising, payment, microtransaction or mandatory cloud-save dependency was added.\n''',encoding='utf-8')


def update_pages_and_scripts() -> None:
    game=SITE/'play/index.html'; text=game.read_text(encoding='utf-8')
    text=text.replace("const VERSION = '0.48.0-governor-recovery-p051';", f"const VERSION = '{RUNTIME}';")
    text=text.replace('Playable Build 051 / unified governor, honest renderer accounting and destructive graphics recovery,','Playable Build 052 / Buttercup owner/model contracts, characterized driving and The Buttercup Drive route foundation,')
    text=text.replace('return {build:51,', 'return {build:52,')
    game.write_text(text,encoding='utf-8')

    home=SITE/'index.html'; text=home.read_text(encoding='utf-8')
    text=text.replace('<span>BUILD 052</span><b>GOVERNOR + RECOVERY</b>','<span>BUILD 052</span><b>BUTTERCUP DRIVE</b>')
    text=text.replace('<strong>BUILD 052 · GOVERNOR &amp; GRAPHICS RECOVERY</strong><span>One protected-visibility governor now controls pressure responses. Actual pass work is accounted honestly, and two native WebGL loss/restore cycles recover without losing the drive.</span>','<strong>BUILD 052 · BUTTERCUP DRIVE FOUNDATION</strong><span>Buttercup now has owner-truth and production model contracts, a characterized driving/camera baseline, and one guided 3.87-mile North Berwick route. Visual and owner acceptance remain open.</span>')
    text=text.replace('Pass 42 · Build 052 · Governor &amp; Graphics Recovery','Pass 43 · Build 052 · Buttercup Drive Foundation')
    text=text.replace('One protected-visibility governor decision · actual per-pass draw and submitted-geometry accounting · explicitly labeled allocation estimates · two-cycle native WebGL recovery proof · retained exact world restoration, rotated collision, independent MkIV oracle, pixel comparison, cadence, controls, source provenance, Hero Integrity, Photo Mode, routes, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.','Owner-truth Buttercup brief · fail-closed production vehicle contract · frozen 120 Hz handling characterization · deterministic chase, wide and driver camera rigs · guided 3.87-mile North Berwick route with local resume · retained governor recovery, world restoration, rotated collision, independent MkIV oracle, pixel comparison, Photo Mode, passengers and memorial framing. D04 visual finish and owner/device acceptance remain pending.')
    text=text.replace('CURRENT · BUILD 052 · GOVERNOR & GRAPHICS RECOVERY','CURRENT · BUILD 052 · BUTTERCUP DRIVE FOUNDATION')
    text=text.replace('<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P42 / B051</b><small>STATIC · FRONTEND ONLY</small></div>','<div class="build-stamp"><span>PACKAGE SOURCE</span><b>P43 / B052</b><small>STATIC · FRONTEND ONLY</small></div>')
    home.write_text(text,encoding='utf-8')

    sw=SITE/'play/sw.js'; text=sw.read_text(encoding='utf-8')
    text=text.replace("const CACHE=PREFIX+'pass42-governor-recovery-f42govern51';", "const CACHE=PREFIX+'pass43-vertical-slice-f43slice52';")
    for asset in [
        './vertical-slice.js','./contracts/buttercup-owner-reference.json','./contracts/buttercup-production-contract.json',
        './contracts/driving-camera-target.json','./contracts/driving-characterization.json','./contracts/north-berwick-vertical-slice.json',
    ]:
        token=f"'{asset}'"
        if token not in text:
            text=text.replace("'./assets/vehicles/jetta-mkiv/component-oracle.json',", f"'./assets/vehicles/jetta-mkiv/component-oracle.json',\n{token},")
    sw.write_text(text,encoding='utf-8')

    manifest=SITE/'play/manifest.webmanifest'; data=json.loads(manifest.read_text(encoding='utf-8'))
    data.update({'name':'99½ REBORN — Build 052 Buttercup Drive','short_name':'REBORN 052','description':'A local-first Buttercup MkIV Jetta tribute game with owner/model contracts, characterized driving and one guided 3.87-mile North Berwick route foundation.'})
    dump(manifest,data)
    keyboard=SITE/'accessibility/keyboard-map.json'; data=json.loads(keyboard.read_text(encoding='utf-8')); data['version']=RUNTIME; data['notes']='Build 052 tester reference. H01 remains intact; The Buttercup Drive reuses established map, pause, weather and Photo Mode inputs. This is not physical input-device certification.'; dump(keyboard,data)
    redirects=SITE/'_redirects'; redirects.write_text(redirects.read_text(encoding='utf-8').replace(OLD_STANDALONE,STANDALONE),encoding='utf-8')


def update_workspace() -> None:
    dump(ROOT/'release-config.json', {'project':'99½ REBORN','runtime':RUNTIME,'pass':43,'build':52,'cacheTag':CACHE,'prefix':PREFIX,'sourceWebsite':'src/website','standaloneSource':'src/website/play','determinism':{'zipTimestamp':'1980-01-01T00:00:00Z','fileMode':'0644','compression':'ZIP_DEFLATED level 9','pathOrder':'UTF-8 lexical'}})
    dump(ROOT/'package.json', {
        'name':'reborn-pass-43-vertical-slice','version':'0.49.0','private':True,'description':'99½ REBORN Pass 43 / Build 052 local release workspace',
        'scripts':{
            'test':'node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && node tests/world-state-collision.test.cjs && node tests/governor-render-accounting.test.cjs && node tests/vertical-slice-contract.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/browser-helper-smoke.py && python tests/graphics-recovery.py',
            'test:world-collision':'node tests/world-state-collision.test.cjs','test:governor-accounting':'node tests/governor-render-accounting.test.cjs','test:vertical-slice':'node tests/vertical-slice-contract.test.cjs','test:component-oracle':'python tests/component-oracle.py','test:visual':'python tests/visual-regression.py','test:browser-helper':'python tests/browser-helper-smoke.py','test:graphics-recovery':'python tests/graphics-recovery.py','build':'python tools/build_release.py --output /mnt/data/REBORN-PASS-43-RELEASE','validate':'python tools/validate_release.py --release /mnt/data/REBORN-PASS-43-RELEASE'},
        'engines':{'node':'>=22'},
    })
    (ROOT/'README.md').write_text(f'''# 99½ REBORN — Pass 43 / Build 052 workspace\n\nExact editable source and deterministic release workspace for `{RUNTIME}`. C01/C02/E01/E02/D03 are implemented. D04 remains in progress; no route-wide visual, owner or physical-device approval is claimed.\n\n```bash\nnpm test\npython tools/build_release.py --output /mnt/data/REBORN-PASS-43-RELEASE\npython tools/validate_release.py --release /mnt/data/REBORN-PASS-43-RELEASE\n```\n\n`baseline/pass42-package-manifest.json` pins the exact Pass 42 input package.\n''',encoding='utf-8')


def main() -> None:
    replace_active_text(); update_json_manifests(); update_release_json(); update_capture_manifest(); update_roadmap(); update_active_copy(); update_pages_and_scripts(); update_workspace()
    print('Pass 43 metadata updated.')

if __name__ == '__main__': main()
