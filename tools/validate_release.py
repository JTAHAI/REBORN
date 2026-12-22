#!/usr/bin/env python3
"""Validate the exact six-artifact 99½ REBORN Pass 58 release."""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import zipfile
from pathlib import Path

RUNTIME = '0.64.0-world-atmosphere-p067'
PASS = 58
BUILD = 67
PREFIX = 'REBORN-PASS-58-WORLD-ATMOSPHERE'
TITLE = 'Unified Lighting, Weather & Visibility Candidate'
EXPECTED = {'passed': 1123, 'failed': 0, 'blocked': 1}
EXPECTED_SUITES = 43
BASELINE_FULL = '74ee98f378bf1b88f43721e5dad31a99c0e9bf9ba79d90434648ee65fc8ee8ff'
MODULE_ORDER = [
    'core-simulation.js', 'story-runtime.js', 'world-scene.js', 'vehicle-runtime.js',
    'scene-dressing.js', 'reflection-capture.js', 'renderer-runtime.js',
    'input-runtime.js', 'audio-runtime.js', 'game-runtime.js',
]
DISTRICTS = [
    'town-office-police', 'cumberland-farms', 'fire-department', 'hurd-manor',
    'olde-woolen-mill', 'allards-market', 'mary-hurd-academy', 'hannaford',
    'pratt-whitney', 'noble-high-school', 'riverside-farm-stand',
]
EXPANSION_CLUSTERS = [
    'town-office-police', 'cumberland-farms', 'fire-department', 'hurd-manor',
    'mary-hurd-academy', 'pratt-whitney', 'noble-high-school',
]
CAPTURE_IDS = [
    'world-town-office-police', 'world-cumberland-farms', 'world-fire-department',
    'world-hurd-manor', 'world-mary-hurd-academy', 'world-pratt-whitney',
    'world-noble-high-school',
]
BLACKWATER_CLUSTERS = [
    'motorworks', 'first-light', 'mill-district', 'harbor-waterfront',
    'coast-road', 'pursuit-alleys', 'breaker-yard',
]
BLACKWATER_ACTIVITIES = [
    'chapter-01-ignition', 'chapter-02-road', 'chapter-03-ghost',
    'chapter-04-evolve', 'harbor-run', 'lose-the-tail', 'breaker-yard',
]
BLACKWATER_CAPTURE_IDS = [
    'blackwater-motorworks-intro', 'blackwater-first-light', 'blackwater-mill-run',
    'blackwater-harbor-run', 'blackwater-coast-road', 'blackwater-pursuit-alleys',
    'blackwater-breaker-yard',
]
ATMOSPHERE_SCENES = [
    'atmosphere-north-clear-day', 'atmosphere-blackwater-clear-day',
    'atmosphere-north-overcast-dusk', 'atmosphere-blackwater-overcast-dusk',
    'atmosphere-north-rain-night', 'atmosphere-blackwater-rain-night',
    'atmosphere-north-snow-dawn', 'atmosphere-blackwater-snow-dawn',
]
ATMOSPHERE_SCENARIOS = ['clear-day', 'overcast-dusk', 'rain-night', 'snow-dawn']
NAMES = {
    'full': f'{PREFIX}-FULL-WEBSITE.zip',
    'standalone': f'{PREFIX}-Standalone.zip',
    'verification': f'{PREFIX}-VERIFICATION.json',
    'evidence': f'{PREFIX}-TEST-EVIDENCE.zip',
    'checksums': f'{PREFIX}-SHA256SUMS.txt',
    'readme': f'{PREFIX}-README.txt',
}


def sha_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def canonical(value: object) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8')


def zip_rows(path: Path) -> list[dict]:
    rows: list[dict] = []
    with zipfile.ZipFile(path) as archive:
        for info in archive.infolist():
            if info.is_dir():
                continue
            data = archive.read(info.filename)
            rows.append({
                'path': info.filename,
                'bytes': len(data),
                'sha256': sha_bytes(data),
                'dateTime': list(info.date_time),
                'mode': (info.external_attr >> 16) & 0xFFFF,
            })
    return rows


def parse_scripts(html: str) -> tuple[list[str], int]:
    order: list[str] = []
    inline = 0
    for match in re.finditer(r'<script\b(?P<attrs>[^>]*)>(?P<body>.*?)</script\s*>', html, flags=re.I | re.S):
        attrs = match.group('attrs')
        body = match.group('body')
        src = re.search(r'\bsrc\s*=\s*["\']([^"\']+)["\']', attrs, flags=re.I)
        if src:
            name = src.group(1).split('?', 1)[0].rsplit('/', 1)[-1]
            if name in MODULE_ORDER:
                order.append(name)
        elif body.strip():
            inline += 1
    return order, inline


def assert_archive_hygiene(rows: list[dict]) -> None:
    names = [row['path'] for row in rows]
    assert names == sorted(names, key=lambda value: value.encode('utf-8'))
    assert len(names) == len(set(names))
    for row in rows:
        assert row['dateTime'] == [1980, 1, 1, 0, 0, 0], row['path']
        assert row['mode'] == 0o100644, (row['path'], row['mode'])
        lowered = row['path'].lower()
        assert '__pycache__' not in lowered and not lowered.endswith(('.pyc', '.pyo'))
        assert '/.git/' not in '/' + lowered and '/node_modules/' not in '/' + lowered
        assert not lowered.endswith(('~', '.tmp', '.bak'))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--release', type=Path, required=True)
    args = parser.parse_args()
    release_dir = args.release.resolve()
    assert release_dir.is_dir(), release_dir

    actual = sorted(path.name for path in release_dir.iterdir() if path.is_file())
    assert actual == sorted(NAMES.values()), actual

    checksum_lines = (release_dir / NAMES['checksums']).read_text(encoding='utf-8').splitlines()
    parsed: dict[str, str] = {}
    for line in checksum_lines:
        digest, filename = line.split('  ', 1)
        assert re.fullmatch(r'[a-f0-9]{64}', digest)
        parsed[filename] = digest
    assert set(parsed) == {NAMES['full'], NAMES['standalone'], NAMES['verification'], NAMES['evidence'], NAMES['readme']}
    for filename, digest in parsed.items():
        assert sha_file(release_dir / filename) == digest, filename

    verification = json.loads((release_dir / NAMES['verification']).read_text(encoding='utf-8'))
    assert verification['schema'] == 'reborn-release-verification-v19'
    assert (verification['runtime'], verification['pass'], verification['build']) == (RUNTIME, PASS, BUILD)
    assert verification['title'] == TITLE and verification['status'] == 'playable-pre-alpha'
    assert verification['architecture'] == 'static-front-end-only'
    assert verification['tests']['schema'] == 'reborn-test-summary-v14'
    assert verification['tests']['totals'] == EXPECTED
    assert len(verification['tests']['suites']) == EXPECTED_SUITES
    assert verification['completedThisPass'] == ['D07']
    assert 'J01' in verification['completedWorkOrders']
    assert verification['advancedThisPass'] == ['D04','D05','D06','C06','E03','E04','J02','J03']
    assert verification['nextReadyWorkOrders'] == ['C06','D04','E03','E04','J02','J03','J04','J05']
    assert verification['baseline']['fullWebsiteSha256'] == BASELINE_FULL

    gate = verification['aggregateGate']
    assert gate['schema'] == 'reborn-ga-gate-run-v1' and gate['workOrder'] == 'J01'
    assert gate['status'] == 'passed' and gate['j01EngineeringComplete'] is True
    assert gate['registry']['schema'] == 'reborn-ga-gate-registry-v1'
    assert gate['registry']['suiteCount'] == EXPECTED_SUITES
    assert gate['registry']['expectedTotals'] == EXPECTED
    assert re.fullmatch(r'[a-f0-9]{64}', gate['registry']['sha256'])
    assert re.fullmatch(r'[a-f0-9]{64}', gate['reportSha256'])
    assert re.fullmatch(r'[a-f0-9]{64}', gate['transcriptSha256'])
    assert gate['unregisteredExecutableTestsAllowed'] is False
    assert gate['inheritedEvidenceMayCountAsFresh'] is False

    qualification = verification['qualificationContract']
    assert qualification['schema'] == 'reborn-qualification-contract-v1'
    assert qualification['j01EngineeringComplete'] is True
    assert qualification['j02OwnerApproved'] is False
    assert qualification['j03PhysicalEvidenceComplete'] is False
    assert qualification['requiredProfiles'] == ['desktopChromiumIntegrated','desktopChromiumDiscrete','androidChromeMidrangeTouch']
    assert qualification['desktopTargetPresentedFps'] == 60 and qualification['mobileTargetPresentedFps'] == 30
    assert qualification['minimumAverageRatio'] == 0.95
    assert qualification['maximumP95PeriodMultiplier'] == 1.25
    assert qualification['maximumP99PeriodMultiplier'] == 2.0
    assert qualification['minimumMixedWeatherSeconds'] == 1800
    assert qualification['minimumDesktopSoakSeconds'] == 7200
    assert qualification['physicalEvidenceLocalOnly'] is True
    assert qualification['networkUpload'] is False
    assert qualification['explicitExportOnly'] is True
    assert qualification['syntheticEvidenceMayClosePhysicalGate'] is False

    presentation = verification['northBerwickPresentationContract']
    assert presentation['schema'] == 'reborn-north-berwick-presentation-v1'
    assert presentation['contractId'] == 'north-berwick-route-coherence-v1'
    assert presentation['clusters'] == ['mill','market','commercial','rural','downtown']
    assert presentation['captureIds'] == ['slice-town-mill','slice-neighborhood-market','slice-commercial-hannaford','slice-rural-riverside','slice-return-downtown']
    assert presentation['richDesktopMinimumProps'] >= 1000 and presentation['lowerMobileMinimumProps'] >= 200
    assert presentation['routeCriticalPreserved'] is True and presentation['independentPixelComparisonRequired'] is True
    assert presentation['surveyClaim'] is False and presentation['ownerReferenceReplacement'] is False
    assert presentation['ownerVisualApproval'] == 'pending' and presentation['d04OwnerAcceptance'] == 'pending' and presentation['d05WorldExpansion'] == 'pending'

    world = verification['northBerwickWorldContract']
    assert world['schema'] == 'reborn-north-berwick-world-v1'
    assert world['contractId'] == 'north-berwick-world-coherence-v1'
    assert world['districtCoverage'] == DISTRICTS and world['districtCount'] == 11
    assert world['expansionClusters'] == EXPANSION_CLUSTERS
    assert world['captureSceneIds'] == CAPTURE_IDS and world['captureComparisons'] == 14
    assert world['richDesktopMinimumProps'] >= 3000
    assert world['balancedMinimumProps'] >= 1400
    assert world['lowerMobileMinimumProps'] >= 300
    assert world['worldCriticalPreserved'] is True
    assert world['surveyClaim'] is False and world['ownerReferenceReplacement'] is False
    assert world['independentPixelComparisonRequired'] is True
    assert world['ownerVisualApproval'] == 'pending' and world['d04OwnerAcceptance'] == 'pending' and world['d05WorldExpansion'] == 'pending'
    assert world['physicalDesktopEvidence'] == 'pending' and world['physicalMobileEvidence'] == 'pending'

    blackwater = verification['blackwaterPresentationContract']
    assert blackwater['schema'] == 'reborn-blackwater-presentation-v1'
    assert blackwater['contractId'] == 'blackwater-chapter-activity-coherence-v1'
    assert blackwater['clusters'] == BLACKWATER_CLUSTERS
    assert blackwater['activityCoverage'] == BLACKWATER_ACTIVITIES
    assert blackwater['captureSceneIds'] == BLACKWATER_CAPTURE_IDS
    assert blackwater['captureComparisons'] == 14
    assert blackwater['richDesktopMinimumProps'] >= 1500
    assert blackwater['balancedMinimumProps'] >= 650
    assert blackwater['lowerMobileMinimumProps'] >= 200
    assert blackwater['richDesktopObservedProps'] == 2831
    assert blackwater['balancedObservedProps'] == 1557
    assert blackwater['lowerMobileObservedProps'] == 583
    assert blackwater['activityCriticalObserved'] == 583
    assert blackwater['activityCriticalPreserved'] is True
    assert blackwater['fictionalWorld'] is True and blackwater['surveyClaim'] is False
    assert blackwater['ownerReferenceReplacement'] is False
    assert blackwater['independentPixelComparisonRequired'] is True
    assert blackwater['ownerWorldApproval'] == 'pending'
    assert blackwater['d06BlackwaterCoherence'] == 'pending'
    assert blackwater['physicalDesktopEvidence'] == 'pending' and blackwater['physicalMobileEvidence'] == 'pending'

    atmosphere = verification['worldAtmosphereContract']
    assert atmosphere['schema'] == 'reborn-world-atmosphere-contract-v1'
    assert atmosphere['contractId'] == 'reborn-unified-lighting-weather-v1'
    assert atmosphere['worlds'] == ['north-berwick','blackwater']
    assert len(atmosphere['weatherKinds']) == 10 and atmosphere['qualityTiers'] == ['richDesktop','balanced','lowerMobile']
    assert atmosphere['captureSceneIds'] == ATMOSPHERE_SCENES
    assert atmosphere['captureScenarios'] == ATMOSPHERE_SCENARIOS
    assert atmosphere['captureComparisons'] == 16 and atmosphere['manifestRequiredCaptures'] == 16
    assert atmosphere['minimumVisibilityM'] >= 85 and atmosphere['criticalObjectsMayBeRemoved'] is False
    assert atmosphere['d07UnifiedLightingWeather'] == 'engineering-complete'
    assert atmosphere['ownerWorldApproval'] == 'pending'
    assert atmosphere['physicalDesktopEvidence'] == 'pending' and atmosphere['physicalMobileEvidence'] == 'pending'

    load_recovery = verification['loadRecoveryContract']
    assert load_recovery['schema'] == 'reborn-load-recovery-contract-v1'
    assert load_recovery['resources'] == 8 and load_recovery['atomicCommit'] is True
    assert load_recovery['automaticRetry'] is False and load_recovery['saveResetOnFailure'] is False

    boundary = verification['sourceBoundaryContract']
    assert boundary['schema'] == 'reborn-source-boundaries-contract-v1'
    assert boundary['a05EngineeringComplete'] is True
    assert boundary['moduleCount'] == 10 and boundary['moduleOrder'] == MODULE_ORDER
    assert boundary['entryBytes'] < 200_000 and re.fullmatch(r'[a-f0-9]{64}', boundary['entrySha256'])
    assert boundary['inlineRuntimeScripts'] == 0
    assert boundary['behaviorPreservingExtraction'] is True and boundary['engineRewrite'] is False
    assert boundary['classicSynchronousExecutionOrderPreserved'] is True
    assert boundary['ownerApprovalInferred'] is False and boundary['physicalDeviceApprovalInferred'] is False

    extraction = verification['sourceExtraction']
    assert extraction['workOrder'] == 'A05' and extraction['status'] == 'engineering-complete'
    assert extraction['externalizedRuntimeModuleCount'] == 10 and extraction['moduleCount'] == 16
    assert extraction['nonEmptyInlineRuntimeScripts'] == 0
    assert extraction['classicSynchronousExecutionOrderPreserved'] is True
    assert extraction['mainProductionPageRetained'] is True and extraction['rewriteClaim'] is False

    assert set(verification['humanAndDeviceGates']) == {'D07','D05','D06','C06','D04','E03','E04','J02','J03'}
    for claim in ['GA','RC','owner visual approval','owner driving-feel approval','physical controller/touch approval','physical-device performance certification','owner support-matrix approval','physical soak completion','production deployment','storefront approval']:
        assert claim in verification['releaseClaimsNotMade'], claim

    full_path = release_dir / NAMES['full']
    standalone_path = release_dir / NAMES['standalone']
    evidence_path = release_dir / NAMES['evidence']
    full_rows = zip_rows(full_path)
    standalone_rows = zip_rows(standalone_path)
    evidence_rows = zip_rows(evidence_path)
    assert_archive_hygiene(full_rows)
    assert_archive_hygiene(standalone_rows)
    assert_archive_hygiene(evidence_rows)
    assert len(full_rows) > 340 and len(standalone_rows) >= 170 and len(evidence_rows) > 620

    def archive_check(key: str, path: Path, rows: list[dict]) -> None:
        record = verification['packages'][key]
        assert record['sha256'] == sha_file(path)
        assert record['bytes'] == path.stat().st_size
        assert record['entries'] == len(rows)
        assert record['manifestSha256'] == sha_bytes(canonical(rows))

    archive_check('fullWebsite', full_path, full_rows)
    archive_check('standalone', standalone_path, standalone_rows)
    archive_check('evidence', evidence_path, evidence_rows)
    assert verification['packages']['websitePlayMatchesStandalone'] is True
    assert verification['packages']['embeddedStandaloneMatchesExternal'] is True
    for filename in [NAMES['full'], NAMES['standalone'], NAMES['evidence'], NAMES['readme']]:
        assert verification['artifactSha256'][filename] == sha_file(release_dir / filename), filename

    with zipfile.ZipFile(standalone_path) as standalone, zipfile.ZipFile(full_path) as full:
        standalone_map = {name: sha_bytes(standalone.read(name)) for name in standalone.namelist() if not name.endswith('/')}
        play_map = {name[5:]: sha_bytes(full.read(name)) for name in full.namelist() if name.startswith('play/') and not name.endswith('/')}
        assert standalone_map == play_map
        assert sha_bytes(full.read('downloads/' + NAMES['standalone'])) == sha_file(standalone_path)

        release = json.loads(full.read('release.json'))
        play_release = json.loads(full.read('play/release.json'))
        assert release == play_release
        assert (release['runtime'], release['pass'], release['build']) == (RUNTIME, PASS, BUILD)
        assert release['title'] == TITLE and release['standaloneZip'] == NAMES['standalone']
        assert release['completedThisPass'] == ['D07'] and 'D07' in release['completedWorkOrders'] and 'J01' in release['completedWorkOrders']
        assert release['advancedWorkOrders'] == ['D04','D05','D06','C06','E03','E04','J02','J03']
        assert release['workOrderStatus']['J01'].startswith('engineering-complete')
        assert 'pending' in release['workOrderStatus']['D04']
        assert release['workOrderStatus']['D05'].startswith('wider-north-berwick-engineering-candidate')
        assert release['workOrderStatus']['D06'].startswith('blackwater-chapter-and-activity-engineering-candidate')
        assert 'pending-owner' in release['workOrderStatus']['J02']
        assert 'pending' in release['workOrderStatus']['J03']
        assert release['workOrderStatus']['D07'].startswith('unified-lighting-weather-visibility-engineering-complete')
        assert release['sourceBaseline']['fullWebsiteSha256'] == BASELINE_FULL

        pcontract = json.loads(full.read('play/contracts/north-berwick-presentation-contract.json'))
        assert (pcontract['runtime'], pcontract['pass'], pcontract['build']) == (RUNTIME, PASS, BUILD)
        assert pcontract['schema'] == 'reborn-north-berwick-presentation-v1' and len(pcontract['clusters']) == 5
        assert all(pcontract['approval'][key] == 'pending' for key in ['ownerVisualApproval','d04OwnerAcceptance','d05WorldExpansion'])

        wcontract = json.loads(full.read('play/contracts/north-berwick-world-contract.json'))
        wcaptures = json.loads(full.read('play/contracts/north-berwick-world-captures.json'))
        assert (wcontract['runtime'], wcontract['pass'], wcontract['build']) == (RUNTIME, PASS, BUILD)
        assert wcontract['schema'] == 'reborn-north-berwick-world-v1' and wcontract['id'] == 'north-berwick-world-coherence-v1'
        assert wcontract['districtCoverage'] == DISTRICTS
        assert [row['id'] for row in wcontract['expansionClusters']] == EXPANSION_CLUSTERS
        assert len(wcaptures['scenes']) == 7 and [row['id'] for row in wcaptures['scenes']] == CAPTURE_IDS
        assert list(wcaptures['tiers']) == ['richDesktop','lowerMobile']
        assert wcontract['approval']['d05WorldExpansion'] == 'pending'

        bwcontract = json.loads(full.read('play/contracts/blackwater-presentation-contract.json'))
        bwcaptures = json.loads(full.read('play/contracts/blackwater-captures.json'))
        assert (bwcontract['runtime'], bwcontract['pass'], bwcontract['build']) == (RUNTIME, PASS, BUILD)
        assert bwcontract['schema'] == 'reborn-blackwater-presentation-v1'
        assert bwcontract['id'] == 'blackwater-chapter-activity-coherence-v1'
        assert [row['id'] for row in bwcontract['clusters']] == BLACKWATER_CLUSTERS
        assert bwcontract['activityCoverage'] == BLACKWATER_ACTIVITIES
        assert bwcontract['approval']['d06BlackwaterCoherence'] == 'pending'
        assert (bwcaptures['runtime'], bwcaptures['pass'], bwcaptures['build']) == (RUNTIME, PASS, BUILD)
        assert [row['id'] for row in bwcaptures['scenes']] == BLACKWATER_CAPTURE_IDS
        assert list(bwcaptures['tiers']) == ['richDesktop','lowerMobile']

        acontract = json.loads(full.read('play/contracts/world-atmosphere-contract.json'))
        acaptures = json.loads(full.read('play/contracts/world-atmosphere-captures.json'))
        assert (acontract['runtime'], acontract['pass'], acontract['build']) == (RUNTIME, PASS, BUILD)
        assert acontract['schema'] == 'reborn-world-atmosphere-contract-v1' and acontract['id'] == 'reborn-unified-lighting-weather-v1'
        assert acontract['worlds'] == ['north-berwick','blackwater'] and len(acontract['weatherKinds']) == 10
        assert acontract['qualityTiers'] == ['richDesktop','balanced','lowerMobile']
        assert acontract['readability']['minimumVisibilityM'] >= 85 and acontract['readability']['criticalObjectsMayBeRemoved'] is False
        assert acontract['approval']['d07UnifiedLightingWeather'] == 'engineering-candidate'
        assert acontract['approval']['ownerWorldApproval'] == 'pending'
        assert (acaptures['runtime'], acaptures['pass'], acaptures['build']) == (RUNTIME, PASS, BUILD)
        assert [row['id'] for row in acaptures['scenes']] == ATMOSPHERE_SCENES
        assert sorted(set(row['scenario'] for row in acaptures['scenes'])) == ATMOSPHERE_SCENARIOS
        assert list(acaptures['tiers']) == ['richDesktop','lowerMobile']

        recovery = json.loads(full.read('play/contracts/load-recovery-contract.json'))
        assert recovery['bundle']['id'] == 'north-berwick-driving-bundle-v3'
        assert [row['id'] for row in recovery['bundle']['resources']] == ['world','vertical-slice','route-captures','driving-input','world-expansion','world-captures','world-atmosphere','atmosphere-captures']

        qcontract = json.loads(full.read('play/contracts/qualification-contract.json'))
        assert (qcontract['runtime'], qcontract['pass'], qcontract['build']) == (RUNTIME, PASS, BUILD)
        assert qcontract['workOrders']['J01']['status'] == 'engineering-complete'
        assert qcontract['claims']['J02OwnerApproved'] is False
        assert qcontract['claims']['J03PhysicalEvidenceComplete'] is False
        assert qcontract['physicalEvidence']['localOnly'] is True and qcontract['physicalEvidence']['networkUpload'] is False

        source_contract = json.loads(full.read('play/contracts/source-boundaries-contract.json'))
        assert (source_contract['runtime'], source_contract['pass'], source_contract['build']) == (RUNTIME, PASS, BUILD)
        assert source_contract['status'] == 'engineering-complete'
        assert source_contract['moduleCount'] == 10
        assert [row['file'] for row in source_contract['modules']] == MODULE_ORDER
        entry = full.read('play/index.html')
        assert len(entry) == source_contract['entry']['currentBytes'] == boundary['entryBytes']
        assert sha_bytes(entry) == source_contract['entry']['currentSha256'] == boundary['entrySha256']
        order, inline = parse_scripts(entry.decode('utf-8'))
        assert order == MODULE_ORDER and inline == 0
        for row in source_contract['modules']:
            data = full.read('play/' + row['file'])
            assert len(data) == row['currentModuleBytes']
            assert sha_bytes(data) == row['currentModuleSha256']
            assert row['classicSynchronousScript'] is True and row['async'] is False and row['defer'] is False and row['typeModule'] is False
        helper = full.read('play/' + source_contract['diagnostic']['file'])
        assert sha_bytes(helper) == source_contract['diagnostic']['currentSha256']

        shell = json.loads(full.read('play/shell-manifest.json'))
        offline = verification['offlineShellContract']
        assert (shell['runtime'], shell['pass'], shell['build']) == (RUNTIME, PASS, BUILD)
        assert re.fullmatch(r'pass58-world-atmosphere-[a-f0-9]{20}', shell['cacheName'])
        assert shell['generation'] == offline['generation'] and shell['inventorySha256'] == offline['inventorySha256']
        assert shell['assetCount'] == offline['assetCount'] and shell['totalBytes'] == offline['totalBytes']
        for asset in shell['assets']:
            name = 'play/' + asset['path']
            assert name in full.namelist(), name
            data = full.read(name)
            assert len(data) == asset['bytes'] and sha_bytes(data) == asset['sha256'], name

        page_manifest = json.loads(full.read('offline-shell/offline-shell-manifest.json'))
        assert (page_manifest['runtime'], page_manifest['pass'], page_manifest['build']) == (RUNTIME, PASS, BUILD)
        assert page_manifest['generation'] == shell['generation'] and page_manifest['inventorySha256'] == shell['inventorySha256']
        manifest = json.loads(full.read('play/manifest.webmanifest'))
        assert manifest['short_name'] == 'REBORN 067'
        assert manifest['start_url'].startswith('./?build=f58atmosphere67')

        world_manifest = json.loads(full.read('play/audit/world-captures/canvas-compatibility/manifest.json'))
        assert world_manifest['schema'] == 'reborn-world-capture-manifest-v1'
        assert world_manifest['runtime'] == RUNTIME
        assert world_manifest['comparisonPolicy']['requiredCaptures'] == 14
        assert len(world_manifest['captures']) == 14
        assert world_manifest['presentationContract']['richDesktop']['props'] == 3260
        assert world_manifest['presentationContract']['balanced']['props'] == 1513
        assert world_manifest['presentationContract']['lowerMobile']['props'] == 328
        assert world_manifest['presentationContract']['richDesktop']['worldCritical'] == 210
        assert world_manifest['presentationContract']['lowerMobile']['worldCritical'] == 210
        for row in world_manifest['captures']:
            name = 'play/audit/world-captures/canvas-compatibility/' + row['file']
            assert name in full.namelist(), name
            data = full.read(name)
            assert len(data) == row['bytes'] and sha_bytes(data) == row['sha256']

        blackwater_manifest = json.loads(full.read('play/audit/blackwater-captures/canvas-compatibility/manifest.json'))
        assert blackwater_manifest['schema'] == 'reborn-blackwater-capture-manifest-v1'
        assert blackwater_manifest['runtime'] == RUNTIME
        assert blackwater_manifest['comparisonPolicy']['requiredCaptures'] == 14
        assert len(blackwater_manifest['captures']) == 14
        assert blackwater_manifest['presentationSummary']['richDesktop']['props'] == 2831
        assert blackwater_manifest['presentationSummary']['balanced']['props'] == 1557
        assert blackwater_manifest['presentationSummary']['lowerMobile']['props'] == 583
        assert blackwater_manifest['presentationSummary']['richDesktop']['activityCritical'] == 583
        assert blackwater_manifest['presentationSummary']['lowerMobile']['activityCritical'] == 583
        for row in blackwater_manifest['captures']:
            name = 'play/audit/blackwater-captures/canvas-compatibility/' + row['file']
            assert name in full.namelist(), name
            data = full.read(name)
            assert len(data) == row['bytes'] and sha_bytes(data) == row['sha256']

        atmosphere_manifest = json.loads(full.read('play/audit/atmosphere-captures/canvas-compatibility/manifest.json'))
        assert atmosphere_manifest['schema'] == 'reborn-world-atmosphere-capture-manifest-v1'
        assert atmosphere_manifest['runtime'] == RUNTIME
        assert atmosphere_manifest['comparisonPolicy']['requiredCaptures'] == 16
        assert atmosphere_manifest['comparisonPolicy']['criticalObjectsMayBeRemoved'] is False
        assert len(atmosphere_manifest['captures']) == 16
        assert {row['id'] for row in atmosphere_manifest['captures']} == set(ATMOSPHERE_SCENES)
        assert {row['tier'] for row in atmosphere_manifest['captures']} == {'richDesktop','lowerMobile'}
        for row in atmosphere_manifest['captures']:
            name = 'play/audit/atmosphere-captures/canvas-compatibility/' + row['file']
            assert name in full.namelist(), name
            data = full.read(name)
            assert len(data) == row['bytes'] and sha_bytes(data) == row['sha256']
            assert row['metadata']['atmosphere']['readability']['criticalObjectsMayBeRemoved'] is False
            assert row['metadata']['atmosphere']['visibilityM'] >= 85

        home = full.read('index.html').decode('utf-8')
        assert 'BUILD 067' in home and 'PASS 58' in home and NAMES['standalone'] in home and '/world-atmosphere/' in home
        proof = full.read('world-atmosphere/index.html').decode('utf-8')
        assert 'PASS 58' in proof and 'BUILD 067' in proof and 'D07' in proof and 'owner' in proof.lower()
        for required in [
            'PASS-58-WORLD-ATMOSPHERE-README.txt',
            'world-atmosphere/index.html', 'world-atmosphere/atmosphere-manifest.json',
            'play/world-atmosphere.js',
            'play/contracts/world-atmosphere-contract.json',
            'play/contracts/world-atmosphere-captures.json',
            'blackwater-coherence/index.html', 'blackwater-coherence/blackwater-manifest.json',
            'play/blackwater-presentation.js',
            'play/contracts/blackwater-presentation-contract.json',
            'play/contracts/blackwater-captures.json',
            'north-berwick-world/index.html', 'north-berwick-world/world-manifest.json',
            'play/north-berwick-world-expansion.js',
            'play/contracts/north-berwick-world-contract.json',
            'play/contracts/north-berwick-world-captures.json',
            'play/north-berwick-presentation.js',
            'play/contracts/north-berwick-presentation-contract.json',
            'qualification/qualification-manifest.json',
            'compatibility/device-matrix.json',
            'source-boundaries/index.html', 'content-completion/index.html', 'hosting/index.html',
            'audio-lifecycle/index.html', 'experience-lifecycle/index.html', 'local-data/index.html',
        ]:
            assert required in full.namelist(), required

    with zipfile.ZipFile(evidence_path) as evidence:
        required = [
            'workspace/tools/build_release.py', 'workspace/tools/validate_release.py', 'workspace/tools/finalize_source.py',
            'workspace/tools/run_ga_gate.py', 'workspace/tools/generate_shell_manifest.py',
            'workspace/tools/generate_world_goldens.py', 'workspace/tools/generate_blackwater_goldens.py',
            'workspace/tools/generate_atmosphere_goldens.py', 'workspace/tools/generate_visual_goldens.py',
            'workspace/tests/ga-gate-registry.json',
            'workspace/tests/pass54-systems.test.cjs', 'workspace/tests/pass54-browser.py',
            'workspace/tests/pass55-systems.test.cjs', 'workspace/tests/pass55-browser.py',
            'workspace/tests/pass56-systems.test.cjs', 'workspace/tests/pass56-browser.py',
            'workspace/tests/pass57-systems.test.cjs', 'workspace/tests/pass57-browser.py',
            'workspace/tests/pass58-systems.test.cjs', 'workspace/tests/pass58-browser.py',
            'workspace/tests/atmosphere-visual-regression.py',
            'workspace/tests/blackwater-visual-regression.py',
            'workspace/tests/world-visual-regression.py', 'workspace/tests/production-source.cjs',
            'workspace/src/website/play/contracts/qualification-contract.json',
            'workspace/src/website/play/north-berwick-world-expansion.js',
            'workspace/src/website/play/contracts/north-berwick-world-contract.json',
            'workspace/src/website/play/contracts/north-berwick-world-captures.json',
            'workspace/src/website/play/blackwater-presentation.js',
            'workspace/src/website/play/contracts/blackwater-presentation-contract.json',
            'workspace/src/website/play/contracts/blackwater-captures.json',
            'workspace/src/website/play/world-atmosphere.js',
            'workspace/src/website/play/contracts/world-atmosphere-contract.json',
            'workspace/src/website/play/contracts/world-atmosphere-captures.json',
            'workspace/src/website/play/contracts/source-boundaries-contract.json',
            *[f'workspace/src/website/play/{name}' for name in MODULE_ORDER],
            'workspace/evidence/pass54-systems.json', 'workspace/evidence/pass54-browser.json',
            'workspace/evidence/pass55-systems.json', 'workspace/evidence/pass55-browser.json',
            'workspace/evidence/pass56-systems.json', 'workspace/evidence/pass56-browser.json',
            'workspace/evidence/world-visual-regression.json',
            'workspace/evidence/pass57-systems.json', 'workspace/evidence/pass57-browser.json',
            'workspace/evidence/pass58-systems.json', 'workspace/evidence/pass58-browser.json',
            'workspace/evidence/atmosphere-visual-regression.json',
            'workspace/evidence/blackwater-visual-regression.json',
            'workspace/evidence/ga-gate-run.json', 'workspace/evidence/ga-gate-run.txt',
            'workspace/evidence/graphics-recovery.json', 'workspace/evidence/finalize-source.json',
            'test-summary.json', 'source-provenance.json',
            'artifact-manifests/standalone.json', 'artifact-manifests/full-website.json',
        ]
        names = set(evidence.namelist())
        for name in required:
            assert name in names, name
        summary = json.loads(evidence.read('test-summary.json'))
        assert summary['schema'] == 'reborn-test-summary-v14' and summary['totals'] == EXPECTED
        assert len(summary['suites']) == EXPECTED_SUITES
        assert all(row['failed'] == 0 and row['status'] == 'passed' for row in summary['suites'])
        assert {row['name'] for row in summary['suites']} >= {
            'pass54-systems','pass54-browser','pass55-systems','pass55-browser',
            'pass56-systems','pass56-browser','world-visual-regression','graphics-recovery',
            'pass57-systems','pass57-browser','blackwater-visual-regression',
            'pass58-systems','pass58-browser','atmosphere-visual-regression',
        }
        gate_report = json.loads(evidence.read('workspace/evidence/ga-gate-run.json'))
        assert gate_report['schema'] == 'reborn-ga-gate-run-v1' and gate_report['status'] == 'passed'
        assert gate_report['workOrder'] == 'J01'
        assert gate_report['testSummary']['totals'] == EXPECTED
        assert gate_report['claims']['J01EngineeringComplete'] is True
        assert gate_report['claims']['J02OwnerApproved'] is False and gate_report['claims']['J03PhysicalEvidenceComplete'] is False
        provenance = json.loads(evidence.read('source-provenance.json'))
        assert provenance['schema'] == 'reborn-source-provenance-v19'
        assert (provenance['runtime'], provenance['pass'], provenance['build']) == (RUNTIME, PASS, BUILD)
        assert provenance['baseline']['fullWebsiteSha256'] == BASELINE_FULL
        assert provenance['workOrders']['completedThisPass'] == ['D07']
        assert provenance['aggregateGate']['status'] == 'passed' and provenance['aggregateGate']['workOrder'] == 'J01'
        assert provenance['aggregateGate']['totals'] == EXPECTED
        assert provenance['qualificationContract']['j02OwnerApproved'] is False
        assert provenance['qualificationContract']['j03PhysicalEvidenceComplete'] is False
        assert provenance['northBerwickPresentationContract']['ownerVisualApproval'] == 'pending'
        assert provenance['northBerwickWorldContract']['schema'] == 'reborn-north-berwick-world-v1'
        assert provenance['northBerwickWorldContract']['districtCount'] == 11
        assert provenance['northBerwickWorldContract']['captureComparisons'] == 14
        assert provenance['northBerwickWorldContract']['d05WorldExpansion'] == 'pending'
        assert provenance['blackwaterPresentationContract']['schema'] == 'reborn-blackwater-presentation-v1'
        assert provenance['blackwaterPresentationContract']['clusters'] == BLACKWATER_CLUSTERS
        assert provenance['blackwaterPresentationContract']['activityCoverage'] == BLACKWATER_ACTIVITIES
        assert provenance['blackwaterPresentationContract']['captureComparisons'] == 14
        assert provenance['blackwaterPresentationContract']['d06BlackwaterCoherence'] == 'pending'
        assert provenance['worldAtmosphereContract']['schema'] == 'reborn-world-atmosphere-contract-v1'
        assert provenance['worldAtmosphereContract']['captureComparisons'] == 16
        assert provenance['worldAtmosphereContract']['minimumVisibilityM'] >= 85
        assert provenance['worldAtmosphereContract']['criticalObjectsMayBeRemoved'] is False
        assert provenance['worldAtmosphereContract']['d07UnifiedLightingWeather'] == 'engineering-complete'
        assert provenance['worldAtmosphereContract']['ownerWorldApproval'] == 'pending'
        source_rows = provenance['sourceTree']['manifest']
        assert provenance['sourceTree']['sha256'] == sha_bytes(canonical(source_rows))
        assert provenance['sourceTree']['files'] == len(source_rows)
        assert provenance['sourceTree']['bytes'] == sum(row['bytes'] for row in source_rows)

    readme = (release_dir / NAMES['readme']).read_text(encoding='utf-8').lower()
    for token in ['atmosphere', 'lighting', 'weather', 'visibility', 'd07', 'd04', 'd05', 'd06', 'owner', 'physical-device', 'rc', 'ga']:
        assert token in readme, token

    result = {
        'valid': True,
        'release': str(release_dir),
        'runtime': RUNTIME,
        'pass': PASS,
        'build': BUILD,
        'assertions': EXPECTED['passed'],
        'blocked': EXPECTED['blocked'],
        'suites': EXPECTED_SUITES,
        'entries': {'fullWebsite': len(full_rows), 'standalone': len(standalone_rows), 'evidence': len(evidence_rows)},
        'hashes': {name: sha_file(release_dir / name) for name in actual},
    }
    print(json.dumps(result, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
