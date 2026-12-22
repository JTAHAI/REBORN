#!/usr/bin/env python3
"""Build deterministic six-artifact 99½ REBORN Pass 58 release packages."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Iterable

W = Path(__file__).resolve().parents[1]
C = json.loads((W / 'release-config.json').read_text(encoding='utf-8'))
SITE = W / C['sourceWebsite']
PLAY = W / C['standaloneSource']
EVIDENCE = W / 'evidence'
BASELINE = W / 'baseline/pass57-package-manifest.json'
REGISTRY = W / 'tests/ga-gate-registry.json'
GATE_REPORT = EVIDENCE / 'ga-gate-run.json'
RUNTIME = C['runtime']
PASS = C['pass']
BUILD = C['build']
CACHE = C['cacheTag']
PREFIX = C['prefix']
TITLE = 'Unified Lighting, Weather & Visibility Candidate'
ZIP_DATE = (1980, 1, 1, 0, 0, 0)
MODE = 0o100644
NAMES = {key: f'{PREFIX}-{suffix}' for key, suffix in {
    'fullWebsite': 'FULL-WEBSITE.zip',
    'standalone': 'Standalone.zip',
    'verification': 'VERIFICATION.json',
    'evidence': 'TEST-EVIDENCE.zip',
    'checksums': 'SHA256SUMS.txt',
    'readme': 'README.txt',
}.items()}
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01','D07']
THIS = ['D07']
ADVANCED = ['D04','D05','D06','C06','E03','E04','J02','J03']
NEXT = ['C06','D04','E03','E04','J02','J03','J04','J05']
REGISTRY_DATA = json.loads(REGISTRY.read_text(encoding='utf-8'))
EXPECTED_ASSERTIONS = int(REGISTRY_DATA['expectedTotals']['passed'])
EXPECTED_BLOCKED = int(REGISTRY_DATA['expectedTotals']['blocked'])
EXPECTED_SUITES = int(REGISTRY_DATA['expectedTotals']['suites'])


def sha_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()


def canonical(value) -> bytes:
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8')


def write_json(path: Path, value) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def safe_files(root: Path, excludes: Iterable[str] = ()) -> list[Path]:
    output: list[Path] = []
    excluded = tuple(item.rstrip('/') for item in excludes)
    if not root.exists():
        return output
    for path in root.rglob('*'):
        if not path.is_file() or path.is_symlink():
            continue
        relative = path.relative_to(root).as_posix()
        if any(relative == item or relative.startswith(item + '/') for item in excluded):
            continue
        if '__pycache__' in path.parts or path.suffix in {'.pyc', '.pyo'}:
            continue
        output.append(path)
    return sorted(output, key=lambda path: path.relative_to(root).as_posix().encode('utf-8'))


def manifest(root: Path, excludes: Iterable[str] = ()) -> list[dict]:
    return [
        {'path': path.relative_to(root).as_posix(), 'bytes': path.stat().st_size, 'sha256': sha_file(path)}
        for path in safe_files(root, excludes)
    ]


def source_paths() -> list[Path]:
    output: list[Path] = []
    for filename in ['README.md', 'package.json', 'release-config.json', 'GA_STATUS.json', 'CONTINUATION-STATE.md']:
        path = W / filename
        if path.is_file():
            output.append(path)
    for directory in ['baseline', 'planning', 'tests', 'tools']:
        output += safe_files(W / directory)
    output += safe_files(SITE, ['downloads', 'release-source.json', 'play/release-source.json'])
    return sorted({path.resolve(): path for path in output}.values(), key=lambda path: path.relative_to(W).as_posix().encode('utf-8'))


def make_provenance() -> dict:
    rows = [
        {'path': path.relative_to(W).as_posix(), 'bytes': path.stat().st_size, 'sha256': sha_file(path)}
        for path in source_paths()
    ]
    baseline = json.loads(BASELINE.read_text(encoding='utf-8'))
    contracts = PLAY / 'contracts'
    completion = json.loads((contracts / 'content-completion-contract.json').read_text(encoding='utf-8'))
    hosting = json.loads((contracts / 'hosting-contract.json').read_text(encoding='utf-8'))
    source_boundaries = json.loads((contracts / 'source-boundaries-contract.json').read_text(encoding='utf-8'))
    qualification = json.loads((contracts / 'qualification-contract.json').read_text(encoding='utf-8'))
    presentation = json.loads((contracts / 'north-berwick-presentation-contract.json').read_text(encoding='utf-8'))
    world_contract = json.loads((contracts / 'north-berwick-world-contract.json').read_text(encoding='utf-8'))
    world_captures = json.loads((contracts / 'north-berwick-world-captures.json').read_text(encoding='utf-8'))
    blackwater = json.loads((contracts / 'blackwater-presentation-contract.json').read_text(encoding='utf-8'))
    blackwater_captures = json.loads((contracts / 'blackwater-captures.json').read_text(encoding='utf-8'))
    blackwater_manifest = json.loads((PLAY / 'audit/blackwater-captures/canvas-compatibility/manifest.json').read_text(encoding='utf-8'))
    atmosphere = json.loads((contracts / 'world-atmosphere-contract.json').read_text(encoding='utf-8'))
    atmosphere_captures = json.loads((contracts / 'world-atmosphere-captures.json').read_text(encoding='utf-8'))
    atmosphere_manifest = json.loads((PLAY / 'audit/atmosphere-captures/canvas-compatibility/manifest.json').read_text(encoding='utf-8'))
    registry = json.loads(REGISTRY.read_text(encoding='utf-8'))
    gate = json.loads(GATE_REPORT.read_text(encoding='utf-8'))

    def contract(filename: str) -> dict:
        path = contracts / filename
        data = json.loads(path.read_text(encoding='utf-8'))
        return {
            'schema': data['schema'],
            'sha256': sha_file(path),
            'runtime': data.get('runtime'),
            'pass': data.get('pass'),
            'build': data.get('build'),
        }

    provenance = {
        'schema': 'reborn-source-provenance-v19',
        'project': '99½ REBORN',
        'runtime': RUNTIME,
        'pass': PASS,
        'build': BUILD,
        'cacheTag': CACHE,
        'date': '2026-11-25',
        'sourceTree': {
            'algorithm': 'sha256(canonical-json-manifest-v1)',
            'sha256': sha_bytes(canonical(rows)),
            'files': len(rows),
            'bytes': sum(item['bytes'] for item in rows),
            'manifest': rows,
            'exclusions': ['generated downloads', 'generated release-source copies', 'evidence outputs', 'Python caches'],
        },
        'baseline': {
            'pass': baseline['pass'],
            'build': baseline['build'],
            'runtime': baseline['runtime'],
            'fullWebsiteFilename': baseline['inputFilename'],
            'fullWebsiteSha256': baseline['inputSha256'],
            'standaloneSha256': baseline['embeddedStandalone']['sha256'],
            'evidenceSha256': baseline['evidenceSha256'],
            'verificationSha256': baseline['verificationSha256'],
            'playIndexSha256': baseline['playIndexSha256'],
            'sourceTreeSha256': baseline['sourceTreeSha256'],
        },
        'architecture': {
            'staticFrontEndOnly': True,
            'account': False,
            'ads': False,
            'microtransactions': False,
            'telemetry': False,
            'mandatoryCloudSave': False,
            'backendDependency': False,
        },
        'contracts': {key: contract(filename) for key, filename in {
            'audio': 'audio-provenance-contract.json',
            'ambience': 'ambience-mix-contract.json',
            'retainedContent': 'retained-content-contract.json',
            'accessibility': 'accessibility-contract.json',
            'loadRecovery': 'load-recovery-contract.json',
            'audioLifecycle': 'audio-lifecycle-contract.json',
            'experienceLifecycle': 'experience-lifecycle-contract.json',
            'dataLifecycle': 'data-lifecycle-contract.json',
            'contentCompletion': 'content-completion-contract.json',
            'hosting': 'hosting-contract.json',
            'sourceBoundaries': 'source-boundaries-contract.json',
            'qualification': 'qualification-contract.json',
            'northBerwickPresentation': 'north-berwick-presentation-contract.json',
            'northBerwickWorld': 'north-berwick-world-contract.json',
            'northBerwickWorldCaptures': 'north-berwick-world-captures.json',
            'blackwaterPresentation': 'blackwater-presentation-contract.json',
            'blackwaterCaptures': 'blackwater-captures.json',
            'worldAtmosphere': 'world-atmosphere-contract.json',
            'worldAtmosphereCaptures': 'world-atmosphere-captures.json',
            'ownerReference': 'buttercup-owner-reference.json',
            'vehicle': 'buttercup-production-contract.json',
            'route': 'north-berwick-vertical-slice.json',
            'acceptance': 'acceptance-drive-contract.json',
            'photoMode': 'photo-mode-contract.json',
            'playerFlow': 'player-flow-contract.json',
            'saveLifecycle': 'save-lifecycle-contract.json',
            'inputCustomization': 'input-customization-contract.json',
            'saveOwnership': 'save-ownership-contract.json',
        }.items()},
        'workOrders': {
            'completed': COMPLETED,
            'completedThisPass': THIS,
            'advanced': ADVANCED,
            'nextReady': NEXT,
        },
        'contentCompletionContract': {
            'schema': completion['schema'],
            'g06EngineeringComplete': True,
            'sections': 9,
            'storyChapters': len(completion['catalog']['storyChapters']),
            'standaloneActivities': len(completion['catalog']['standaloneActivities']),
            'townEventTypes': len(completion['catalog']['townEventTypes']),
            'passengerStories': len(completion['catalog']['passengerStories']),
            'echoAnchors': len(completion['catalog']['echoAnchors']),
            'freshSaveScenario': completion['proof']['freshSaveScenarioRequired'],
            'upgradedSaveScenario': completion['proof']['upgradedSaveScenarioRequired'],
            'productionMethodsOnly': completion['proof']['productionMethodsOnly'],
            'readOnlyEvaluator': completion['proof']['readOnlyEvaluator'],
            'automaticProgressMutation': completion['proof']['automaticProgressMutation'],
            'ownerApprovalInferred': completion['proof']['ownerApprovalInferred'],
            'physicalDeviceApprovalInferred': completion['proof']['physicalDeviceApprovalInferred'],
        },
        'hostingContract': {
            'schema': hosting['schema'],
            'a06EngineeringComplete': True,
            'canonicalOrigin': hosting['canonicalOrigin'],
            'staticFrontEndOnly': hosting['architecture']['staticFrontEndOnly'],
            'backendRequired': hosting['architecture']['backendRequired'],
            'accountRequired': hosting['architecture']['accountRequired'],
            'telemetry': hosting['architecture']['telemetry'],
            'runtimeThirdPartyApi': hosting['architecture']['runtimeThirdPartyApi'],
            'gamePath': hosting['paths']['game'],
            'serviceWorkerPath': hosting['paths']['serviceWorker'],
            'serviceWorkerScope': hosting['paths']['serviceWorkerScope'],
            'standalonePath': hosting['paths']['standalone'],
            'redirects': len(hosting['redirects']),
            'missingAssetStatus': hosting['policy']['missingAssetStatus'],
            'missingAssetMustNotReturnHtml': hosting['policy']['missingAssetMustNotReturnHtml'],
            'deploymentClaimed': hosting['policy']['deploymentClaimed'],
        },
        'sourceBoundaryContract': {
            'schema': source_boundaries['schema'],
            'a05EngineeringComplete': source_boundaries['status'] == 'engineering-complete',
            'moduleCount': source_boundaries['moduleCount'],
            'moduleOrder': [row['file'] for row in source_boundaries['modules']],
            'entryBytes': source_boundaries['entry']['currentBytes'],
            'entrySha256': source_boundaries['entry']['currentSha256'],
            'inlineRuntimeScripts': source_boundaries['entry']['nonEmptyInlineRuntimeScripts'],
            'behaviorPreservingExtraction': source_boundaries['policy']['behaviorPreservingExtraction'],
            'engineRewrite': source_boundaries['policy']['engineRewrite'],
            'classicSynchronousExecutionOrderPreserved': source_boundaries['policy']['classicScriptExecutionOrderPreserved'],
            'ownerApprovalInferred': source_boundaries['acceptance']['ownerApprovalInferred'],
            'physicalDeviceApprovalInferred': source_boundaries['acceptance']['physicalDeviceApprovalInferred'],
        },
        'sourceExtraction': {
            'workOrder': 'A05',
            'status': 'engineering-complete',
            'modules': ['core-simulation.js', 'story-runtime.js', 'world-scene.js', 'vehicle-runtime.js', 'scene-dressing.js', 'reflection-capture.js', 'renderer-runtime.js', 'input-runtime.js', 'audio-runtime.js', 'game-runtime.js', 'audio-lifecycle.js', 'experience-lifecycle.js', 'data-lifecycle.js', 'completion-audit.js', 'hosting-policy.js', 'world-atmosphere.js'],
            'moduleCount': 16,
            'externalizedRuntimeModuleCount': 10,
            'mainProductionPageRetained': True,
            'nonEmptyInlineRuntimeScripts': 0,
            'classicSynchronousExecutionOrderPreserved': True,
            'rewriteClaim': False,
        },
        'aggregateGate': {
            'schema': gate['schema'],
            'workOrder': gate['workOrder'],
            'status': gate['status'],
            'registrySchema': registry['schema'],
            'registrySha256': sha_file(REGISTRY),
            'reportSha256': sha_file(GATE_REPORT),
            'suiteCount': len(gate['suites']),
            'totals': gate['testSummary']['totals'],
            'j01EngineeringComplete': gate['claims']['J01EngineeringComplete'],
            'freshEvidenceRequired': qualification['aggregateGate']['freshEvidenceRequired'],
            'unregisteredExecutableTestsAllowed': qualification['aggregateGate']['unregisteredExecutableTestsAllowed'],
        },
        'qualificationContract': {
            'schema': qualification['schema'],
            'j01EngineeringComplete': qualification['workOrders']['J01']['status'] == 'engineering-complete',
            'j02OwnerApproved': qualification['claims']['J02OwnerApproved'],
            'j03PhysicalEvidenceComplete': qualification['claims']['J03PhysicalEvidenceComplete'],
            'requiredProfiles': qualification['supportPolicy']['requiredProfiles'],
            'bestEffortProfiles': qualification['supportPolicy']['bestEffortProfiles'],
            'supportPolicyStatus': qualification['supportPolicy']['status'],
            'physicalEvidenceLocalOnly': qualification['physicalEvidence']['localOnly'],
            'networkUpload': qualification['physicalEvidence']['networkUpload'],
            'syntheticEvidenceMayClosePhysicalGate': qualification['physicalEvidence']['syntheticEvidenceMayClosePhysicalGate'],
        },
        'northBerwickPresentationContract': {
            'schema': presentation['schema'],
            'contractId': presentation['id'],
            'routeContractId': presentation['routeContractId'],
            'clusters': len(presentation['clusters']),
            'richDesktopMinimumProps': presentation['tiers']['richDesktop']['minimumProps'],
            'lowerMobileMinimumProps': presentation['tiers']['lowerMobile']['minimumProps'],
            'routeCriticalPreserved': not presentation['tiers']['lowerMobile']['mayDropRouteCriticalObjects'],
            'surveyClaim': presentation['truthfulness']['surveyClaim'],
            'ownerVisualApproval': presentation['approval']['ownerVisualApproval'],
            'd04OwnerAcceptance': presentation['approval']['d04OwnerAcceptance'],
            'd05WorldExpansion': presentation['approval']['d05WorldExpansion'],
        },
        'northBerwickWorldContract': {
            'schema': world_contract['schema'],
            'contractId': world_contract['id'],
            'districtCoverage': world_contract['districtCoverage'],
            'districtCount': len(world_contract['districtCoverage']),
            'expansionClusters': [row['id'] for row in world_contract['expansionClusters']],
            'richDesktopMinimumProps': world_contract['tiers']['richDesktop']['minimumProps'],
            'balancedMinimumProps': world_contract['tiers']['balanced']['minimumProps'],
            'lowerMobileMinimumProps': world_contract['tiers']['lowerMobile']['minimumProps'],
            'worldCriticalPreserved': not world_contract['tiers']['lowerMobile']['mayDropWorldCriticalObjects'],
            'surveyClaim': world_contract['truthfulness']['surveyClaim'],
            'ownerReferenceReplacement': world_contract['truthfulness']['ownerReferenceReplacement'],
            'captureScenes': len(world_captures['scenes']),
            'captureComparisons': len(world_captures['scenes']) * len(world_captures['tiers']),
            'ownerVisualApproval': world_contract['approval']['ownerVisualApproval'],
            'd05WorldExpansion': world_contract['approval']['d05WorldExpansion'],
            'physicalDesktopEvidence': world_contract['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': world_contract['approval']['physicalMobileEvidence'],
        },
        'blackwaterPresentationContract': {
            'schema': blackwater['schema'],
            'contractId': blackwater['id'],
            'clusters': [row['id'] for row in blackwater['clusters']],
            'activityCoverage': blackwater['activityCoverage'],
            'captureSceneIds': [row['id'] for row in blackwater_captures['scenes']],
            'captureComparisons': len(blackwater_captures['scenes']) * len(blackwater_captures['tiers']),
            'richDesktopMinimumProps': blackwater['tiers']['richDesktop']['minimumProps'],
            'balancedMinimumProps': blackwater['tiers']['balanced']['minimumProps'],
            'lowerMobileMinimumProps': blackwater['tiers']['lowerMobile']['minimumProps'],
            'richDesktopObservedProps': blackwater_manifest['presentationSummary']['richDesktop']['props'],
            'balancedObservedProps': blackwater_manifest['presentationSummary']['balanced']['props'],
            'lowerMobileObservedProps': blackwater_manifest['presentationSummary']['lowerMobile']['props'],
            'activityCriticalObserved': blackwater_manifest['presentationSummary']['lowerMobile']['activityCritical'],
            'activityCriticalPreserved': not blackwater['tiers']['lowerMobile']['mayDropActivityCritical'],
            'fictionalWorld': blackwater['truthfulness']['fictionalWorld'],
            'surveyClaim': blackwater['truthfulness']['surveyClaim'],
            'ownerReferenceReplacement': blackwater['truthfulness']['ownerReferenceReplacement'],
            'ownerWorldApproval': blackwater['approval']['ownerWorldApproval'],
            'd06BlackwaterCoherence': blackwater['approval']['d06BlackwaterCoherence'],
            'physicalDesktopEvidence': blackwater['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': blackwater['approval']['physicalMobileEvidence'],
        },
        'worldAtmosphereContract': {
            'schema': atmosphere['schema'],
            'contractId': atmosphere['id'],
            'worlds': atmosphere['worlds'],
            'weatherKinds': atmosphere['weatherKinds'],
            'qualityTiers': atmosphere['qualityTiers'],
            'captureSceneIds': [row['id'] for row in atmosphere_captures['scenes']],
            'captureScenarios': sorted(set(row['scenario'] for row in atmosphere_captures['scenes'])),
            'captureComparisons': len(atmosphere_captures['scenes']) * len(atmosphere_captures['tiers']),
            'minimumVisibilityM': atmosphere['readability']['minimumVisibilityM'],
            'criticalObjectsMayBeRemoved': atmosphere['readability']['criticalObjectsMayBeRemoved'],
            'manifestRequiredCaptures': atmosphere_manifest['comparisonPolicy']['requiredCaptures'],
            'd07UnifiedLightingWeather': 'engineering-complete',
            'ownerWorldApproval': atmosphere['approval']['ownerWorldApproval'],
            'physicalDesktopEvidence': atmosphere['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': atmosphere['approval']['physicalMobileEvidence'],
        },
        'gitSourceCommit': None,
        'gitClaim': 'No Git commit is claimed for this local artifact; exact source, tests and deterministic build tooling are included in the evidence package.',
        'determinism': C['determinism'],
    }
    for target in [SITE / 'release-source.json', PLAY / 'release-source.json']:
        write_json(target, provenance)
    return provenance


def run_command(name: str, command: list[str], output: Path) -> dict:
    completed = subprocess.run(
        command,
        cwd=W,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        timeout=420,
        env={**os.environ, 'PYTHONHASHSEED': '0'},
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(completed.stdout, encoding='utf-8')
    if completed.returncode:
        raise RuntimeError(f'{name} failed ({completed.returncode}); see {output}')
    return {
        'name': name,
        'command': command,
        'exitCode': 0,
        'output': output.relative_to(W).as_posix(),
        'outputSha256': sha_file(output),
        'execution': 'fresh',
    }


def test_summary(reuse: bool = False) -> dict:
    EVIDENCE.mkdir(exist_ok=True)
    command = [sys.executable, 'tools/run_ga_gate.py', '--reuse'] if reuse else [sys.executable, 'tools/run_ga_gate.py']
    completed = subprocess.run(command, cwd=W, text=True, capture_output=True, timeout=3600)
    if completed.returncode != 0:
        raise RuntimeError(f'aggregate GA gate failed ({completed.returncode})\n{completed.stdout}\n{completed.stderr}')
    report = json.loads(GATE_REPORT.read_text(encoding='utf-8'))
    registry = json.loads(REGISTRY.read_text(encoding='utf-8'))
    expected = {key: registry['expectedTotals'][key] for key in ('passed','failed','blocked')}
    if report.get('schema') != 'reborn-ga-gate-run-v1' or report.get('status') != 'passed':
        raise RuntimeError('aggregate GA gate report is missing or not passed')
    if (report.get('runtime'), report.get('pass'), report.get('build')) != (RUNTIME, PASS, BUILD):
        raise RuntimeError('aggregate GA gate report belongs to another candidate')
    if report.get('registry', {}).get('sha256') != sha_file(REGISTRY):
        raise RuntimeError('aggregate GA gate registry hash differs')
    summary = report.get('testSummary') or {}
    if summary.get('schema') != 'reborn-test-summary-v14' or summary.get('totals') != expected:
        raise RuntimeError('aggregate GA gate totals differ from the canonical registry')
    if len(summary.get('suites', [])) != registry['expectedTotals']['suites']:
        raise RuntimeError('aggregate GA gate suite count differs from the canonical registry')
    return summary


def zip_info(name: str) -> zipfile.ZipInfo:
    info = zipfile.ZipInfo(name, ZIP_DATE)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = MODE << 16
    info.create_system = 3
    return info


def zip_dir(source: Path, target: Path, excludes: Iterable[str] = ()) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in safe_files(source, excludes):
            archive.writestr(
                zip_info(path.relative_to(source).as_posix()),
                path.read_bytes(),
                compress_type=zipfile.ZIP_DEFLATED,
                compresslevel=9,
            )


def archive_manifest(path: Path) -> dict:
    with zipfile.ZipFile(path) as archive:
        rows = []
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
    return {
        'filename': path.name,
        'bytes': path.stat().st_size,
        'sha256': sha_file(path),
        'entries': len(rows),
        'manifestSha256': sha_bytes(canonical(rows)),
        'manifest': rows,
    }


def copy_source(destination: Path) -> None:
    for path in source_paths():
        target = destination / 'workspace' / path.relative_to(W)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)
    for relative in ['src/website/release-source.json', 'src/website/play/release-source.json']:
        path = W / relative
        target = destination / 'workspace' / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)
    for path in safe_files(EVIDENCE):
        target = destination / 'workspace/evidence' / path.relative_to(EVIDENCE)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, target)


def build_payload(output: Path, provenance: dict, tests: dict) -> None:
    if output.exists():
        shutil.rmtree(output)
    output.mkdir(parents=True)

    standalone = output / NAMES['standalone']
    zip_dir(PLAY, standalone)

    with tempfile.TemporaryDirectory(prefix='reborn-site-stage-') as directory:
        stage = Path(directory) / 'site'
        shutil.copytree(SITE, stage, ignore=shutil.ignore_patterns('downloads'))
        (stage / 'downloads').mkdir()
        shutil.copy2(standalone, stage / 'downloads' / standalone.name)
        full_website = output / NAMES['fullWebsite']
        zip_dir(stage, full_website)
        with zipfile.ZipFile(standalone) as standalone_archive, zipfile.ZipFile(full_website) as full_archive:
            standalone_map = {
                name: sha_bytes(standalone_archive.read(name))
                for name in standalone_archive.namelist() if not name.endswith('/')
            }
            website_map = {
                name[len('play/'):]: sha_bytes(full_archive.read(name))
                for name in full_archive.namelist() if name.startswith('play/') and not name.endswith('/')
            }
            assert standalone_map == website_map
            assert sha_bytes(full_archive.read('downloads/' + standalone.name)) == sha_file(standalone)

    with tempfile.TemporaryDirectory(prefix='reborn-evidence-stage-') as directory:
        stage = Path(directory) / 'evidence'
        copy_source(stage)
        write_json(stage / 'test-summary.json', tests)
        write_json(stage / 'source-provenance.json', provenance)
        write_json(stage / 'artifact-manifests/standalone.json', archive_manifest(standalone))
        write_json(stage / 'artifact-manifests/full-website.json', archive_manifest(full_website))
        (stage / 'README.txt').write_text(
            '99½ REBORN Pass 58 reproducible source and test evidence. Run workspace/tools/finalize_source.py and the commands in test-summary.json.\n',
            encoding='utf-8',
        )
        evidence = output / NAMES['evidence']
        zip_dir(stage, evidence)

    readme_base = (SITE / 'PASS-58-WORLD-ATMOSPHERE-README.txt').read_text(encoding='utf-8').rstrip()
    readme = output / NAMES['readme']
    readme.write_text(
        readme_base + f'''\n\nArtifact hashes\n- Full website: {sha_file(full_website)}\n- Standalone: {sha_file(standalone)}\n- Evidence: {sha_file(evidence)}\n- Canonical source tree: {provenance['sourceTree']['sha256']}\n''',
        encoding='utf-8',
    )

    audio = json.loads((PLAY / 'contracts/audio-provenance-contract.json').read_text(encoding='utf-8'))
    ambience = json.loads((PLAY / 'contracts/ambience-mix-contract.json').read_text(encoding='utf-8'))
    content = json.loads((PLAY / 'contracts/retained-content-contract.json').read_text(encoding='utf-8'))
    access = json.loads((PLAY / 'contracts/accessibility-contract.json').read_text(encoding='utf-8'))
    recovery = json.loads((PLAY / 'contracts/load-recovery-contract.json').read_text(encoding='utf-8'))
    audio_lifecycle = json.loads((PLAY / 'contracts/audio-lifecycle-contract.json').read_text(encoding='utf-8'))
    experience = json.loads((PLAY / 'contracts/experience-lifecycle-contract.json').read_text(encoding='utf-8'))
    data_lifecycle = json.loads((PLAY / 'contracts/data-lifecycle-contract.json').read_text(encoding='utf-8'))
    completion = json.loads((PLAY / 'contracts/content-completion-contract.json').read_text(encoding='utf-8'))
    hosting = json.loads((PLAY / 'contracts/hosting-contract.json').read_text(encoding='utf-8'))
    source_boundaries = json.loads((PLAY / 'contracts/source-boundaries-contract.json').read_text(encoding='utf-8'))
    qualification = json.loads((PLAY / 'contracts/qualification-contract.json').read_text(encoding='utf-8'))
    presentation = json.loads((PLAY / 'contracts/north-berwick-presentation-contract.json').read_text(encoding='utf-8'))
    world_contract = json.loads((PLAY / 'contracts/north-berwick-world-contract.json').read_text(encoding='utf-8'))
    world_captures = json.loads((PLAY / 'contracts/north-berwick-world-captures.json').read_text(encoding='utf-8'))
    blackwater = json.loads((PLAY / 'contracts/blackwater-presentation-contract.json').read_text(encoding='utf-8'))
    blackwater_captures = json.loads((PLAY / 'contracts/blackwater-captures.json').read_text(encoding='utf-8'))
    blackwater_manifest = json.loads((PLAY / 'audit/blackwater-captures/canvas-compatibility/manifest.json').read_text(encoding='utf-8'))
    atmosphere = json.loads((PLAY / 'contracts/world-atmosphere-contract.json').read_text(encoding='utf-8'))
    atmosphere_captures = json.loads((PLAY / 'contracts/world-atmosphere-captures.json').read_text(encoding='utf-8'))
    atmosphere_manifest = json.loads((PLAY / 'audit/atmosphere-captures/canvas-compatibility/manifest.json').read_text(encoding='utf-8'))
    registry = json.loads(REGISTRY.read_text(encoding='utf-8'))
    gate = json.loads(GATE_REPORT.read_text(encoding='utf-8'))
    shell = json.loads((PLAY / 'shell-manifest.json').read_text(encoding='utf-8'))

    verification = {
        'schema': 'reborn-release-verification-v19',
        'project': '99½ REBORN',
        'runtime': RUNTIME,
        'pass': PASS,
        'build': BUILD,
        'cacheTag': CACHE,
        'date': '2026-11-25',
        'title': TITLE,
        'status': 'playable-pre-alpha',
        'architecture': 'static-front-end-only',
        'completedWorkOrders': COMPLETED,
        'completedThisPass': THIS,
        'advancedThisPass': ADVANCED,
        'nextReadyWorkOrders': NEXT,
        'baseline': provenance['baseline'],
        'sourceProvenance': {'schema': provenance['schema'], 'sourceTree': provenance['sourceTree'], 'gitSourceCommit': None},
        'tests': tests,
        'audioProvenanceContract': {
            'schema': audio['schema'],
            'f02EngineeringComplete': True,
            'f03EngineeringComplete': True,
            'continuousLayers': len(audio['continuousLayers']),
            'vehicleLayers': len([item for item in audio['continuousLayers'] if not str(item['id']).startswith('amb-')]),
            'ambienceLayers': len([item for item in audio['continuousLayers'] if str(item['id']).startswith('amb-')]),
            'eventCues': len(audio['eventCues']),
            'buses': len(audio['buses']),
            'surfaces': audio['productionMix']['surfaces'],
            'wetLayerSeparate': audio['productionMix']['wetLayerSeparate'],
            'deterministicNoiseSeed': audio['noise']['seed'],
            'externalAudioFiles': 0,
            'exactButtercupRecordingClaimed': False,
            'physicalDeviceAudioApproval': False,
        },
        'ambienceMixContract': {
            'schema': ambience['schema'],
            'f03EngineeringComplete': True,
            'layers': len(ambience['layers']),
            'worlds': sorted(ambience['worlds']),
            'weather': ambience['weather'],
            'timeBands': ambience['timeBands'],
            'deterministic': ambience['mix']['deterministicForSameInput'],
            'bounded': ambience['mix']['boundedOutputs'],
            'runtimeRequests': ambience['policy']['runtimeRequests'],
            'physicalAudioApproval': False,
        },
        'audioLifecycleContract': {
            'schema': audio_lifecycle['schema'],
            'f04EngineeringComplete': True,
            'states': audio_lifecycle['states'],
            'oneContextPerPage': audio_lifecycle['policy']['oneContextPerPage'],
            'contextCreationRequiresUserGesture': audio_lifecycle['policy']['contextCreationRequiresUserGesture'],
            'hiddenAction': audio_lifecycle['policy']['hiddenAction'],
            'pageHideAction': audio_lifecycle['policy']['pageHideAction'],
            'bfcacheRestore': audio_lifecycle['policy']['bfcacheRestore'],
            'failureNonFatal': audio_lifecycle['policy']['failureIsNonFatal'],
            'physicalSpeakerHeadphoneApproval': False,
        },
        'retainedContentContract': {
            'schema': content['schema'],
            'g03EngineeringComplete': True,
            'g04EngineeringComplete': True,
            'chapters': len(content['story']['chapters']),
            'standaloneActivities': len(content['standaloneActivities']),
            'grades': content['activityCompletion']['grades'],
            'scoreRange': content['activityCompletion']['scoreRange'],
            'townCatalogCount': content['townEvents']['catalogCount'],
            'catalogCoverageByType': True,
            'passengerStories': len(content['passengerStories']['ids']),
            'echoAnchors': len(content['echoRoads']['anchors']),
            'externalPlaytestApproval': False,
        },
        'experienceLifecycleContract': {
            'schema': experience['schema'],
            'g05EngineeringComplete': True,
            'primarySaveKey': experience['storage']['primaryKey'],
            'newTopLevelKey': experience['storage']['newTopLevelKey'],
            'workshopStages': experience['workshop']['stages'],
            'maximumRecordings': experience['memory']['maxRecordings'],
            'ghostReplayMutuallyExclusive': experience['memory']['ghostAndReplayMutuallyExclusive'],
            'replayStartsPaused': experience['memory']['replayStartsPaused'],
            'exactWorldRestoreRequired': experience['memory']['replayExitRequiresExactWorldRestore'],
            'externalPlaytestApproval': False,
        },
        'dataLifecycleContract': {
            'schema': data_lifecycle['schema'],
            'i05EngineeringComplete': True,
            'localOnly': data_lifecycle['privacy']['localOnly'],
            'networkUpload': data_lifecycle['privacy']['networkUpload'],
            'manualExportsOnly': data_lifecycle['privacy']['manualExportsOnly'],
            'integrity': data_lifecycle['bundle']['integrity'],
            'maximumExportBytes': data_lifecycle['bundle']['maximumBytes'],
            'localStorageClearForbidden': data_lifecycle['privacy']['localStorageClearForbidden'],
            'exactOwnedKeysOnly': data_lifecycle['deletion']['exactOwnedKeysOnly'],
            'cacheAndSaveDeletionSeparated': data_lifecycle['deletion']['saveAndCacheDeletionSeparated'],
            'allTabsIdleRequired': data_lifecycle['activation']['allTabsIdleRequired'],
            'rollbackSaveMutation': False,
            'physicalCrossTabActivationQualification': False,
        },
        'contentCompletionContract': {
            'schema': completion['schema'],
            'g06EngineeringComplete': True,
            'sections': 9,
            'storyChapters': len(completion['catalog']['storyChapters']),
            'standaloneActivities': len(completion['catalog']['standaloneActivities']),
            'townEventTypes': len(completion['catalog']['townEventTypes']),
            'passengerStories': len(completion['catalog']['passengerStories']),
            'echoAnchors': len(completion['catalog']['echoAnchors']),
            'freshSaveScenario': completion['proof']['freshSaveScenarioRequired'],
            'upgradedSaveScenario': completion['proof']['upgradedSaveScenarioRequired'],
            'productionMethodsOnly': completion['proof']['productionMethodsOnly'],
            'readOnlyEvaluator': completion['proof']['readOnlyEvaluator'],
            'automaticProgressMutation': completion['proof']['automaticProgressMutation'],
            'ownerApprovalInferred': completion['proof']['ownerApprovalInferred'],
            'physicalDeviceApprovalInferred': completion['proof']['physicalDeviceApprovalInferred'],
        },
        'hostingContract': {
            'schema': hosting['schema'],
            'a06EngineeringComplete': True,
            'canonicalOrigin': hosting['canonicalOrigin'],
            'staticFrontEndOnly': hosting['architecture']['staticFrontEndOnly'],
            'backendRequired': hosting['architecture']['backendRequired'],
            'accountRequired': hosting['architecture']['accountRequired'],
            'telemetry': hosting['architecture']['telemetry'],
            'runtimeThirdPartyApi': hosting['architecture']['runtimeThirdPartyApi'],
            'gamePath': hosting['paths']['game'],
            'serviceWorkerPath': hosting['paths']['serviceWorker'],
            'serviceWorkerScope': hosting['paths']['serviceWorkerScope'],
            'standalonePath': hosting['paths']['standalone'],
            'redirects': len(hosting['redirects']),
            'missingAssetStatus': hosting['policy']['missingAssetStatus'],
            'missingAssetMustNotReturnHtml': hosting['policy']['missingAssetMustNotReturnHtml'],
            'deploymentClaimed': hosting['policy']['deploymentClaimed'],
        },
        'sourceBoundaryContract': {
            'schema': source_boundaries['schema'],
            'a05EngineeringComplete': source_boundaries['status'] == 'engineering-complete',
            'moduleCount': source_boundaries['moduleCount'],
            'moduleOrder': [row['file'] for row in source_boundaries['modules']],
            'entryBytes': source_boundaries['entry']['currentBytes'],
            'entrySha256': source_boundaries['entry']['currentSha256'],
            'inlineRuntimeScripts': source_boundaries['entry']['nonEmptyInlineRuntimeScripts'],
            'behaviorPreservingExtraction': source_boundaries['policy']['behaviorPreservingExtraction'],
            'engineRewrite': source_boundaries['policy']['engineRewrite'],
            'classicSynchronousExecutionOrderPreserved': source_boundaries['policy']['classicScriptExecutionOrderPreserved'],
            'ownerApprovalInferred': source_boundaries['acceptance']['ownerApprovalInferred'],
            'physicalDeviceApprovalInferred': source_boundaries['acceptance']['physicalDeviceApprovalInferred'],
        },
        'sourceExtraction': {
            'workOrder': 'A05',
            'status': 'engineering-complete',
            'modules': ['core-simulation.js', 'story-runtime.js', 'world-scene.js', 'vehicle-runtime.js', 'scene-dressing.js', 'reflection-capture.js', 'renderer-runtime.js', 'input-runtime.js', 'audio-runtime.js', 'game-runtime.js', 'audio-lifecycle.js', 'experience-lifecycle.js', 'data-lifecycle.js', 'completion-audit.js', 'hosting-policy.js', 'world-atmosphere.js'],
            'moduleCount': 16,
            'externalizedRuntimeModuleCount': 10,
            'mainProductionPageRetained': True,
            'nonEmptyInlineRuntimeScripts': 0,
            'classicSynchronousExecutionOrderPreserved': True,
            'rewriteClaim': False,
        },
        'aggregateGate': {
            'schema': gate['schema'],
            'workOrder': gate['workOrder'],
            'status': gate['status'],
            'j01EngineeringComplete': gate['claims']['J01EngineeringComplete'],
            'registry': {
                'schema': registry['schema'],
                'sha256': sha_file(REGISTRY),
                'canonicalSha256': sha_bytes(canonical(registry)),
                'suiteCount': registry['expectedTotals']['suites'],
                'expectedTotals': {key: registry['expectedTotals'][key] for key in ('passed','failed','blocked')},
            },
            'reportSha256': sha_file(GATE_REPORT),
            'transcriptSha256': sha_file(EVIDENCE / 'ga-gate-run.txt'),
            'unregisteredExecutableTestsAllowed': qualification['aggregateGate']['unregisteredExecutableTestsAllowed'],
            'inheritedEvidenceMayCountAsFresh': qualification['aggregateGate']['inheritedEvidenceMayCountAsFresh'],
        },
        'qualificationContract': {
            'schema': qualification['schema'],
            'j01EngineeringComplete': qualification['workOrders']['J01']['status'] == 'engineering-complete',
            'j02Status': qualification['workOrders']['J02']['status'],
            'j02OwnerApproved': qualification['claims']['J02OwnerApproved'],
            'j03Status': qualification['workOrders']['J03']['status'],
            'j03PhysicalEvidenceComplete': qualification['claims']['J03PhysicalEvidenceComplete'],
            'requiredProfiles': qualification['supportPolicy']['requiredProfiles'],
            'bestEffortProfiles': qualification['supportPolicy']['bestEffortProfiles'],
            'desktopTargetPresentedFps': qualification['profiles']['desktopChromiumIntegrated']['targetPresentedFps'],
            'mobileTargetPresentedFps': qualification['profiles']['androidChromeMidrangeTouch']['targetPresentedFps'],
            'minimumAverageRatio': qualification['profiles']['desktopChromiumIntegrated']['minimumAverageRatio'],
            'maximumP95PeriodMultiplier': qualification['profiles']['desktopChromiumIntegrated']['maximumP95PeriodMultiplier'],
            'maximumP99PeriodMultiplier': qualification['profiles']['desktopChromiumIntegrated']['maximumP99PeriodMultiplier'],
            'minimumMixedWeatherSeconds': qualification['profiles']['desktopChromiumIntegrated']['minimumMixedWeatherSeconds'],
            'minimumDesktopSoakSeconds': qualification['profiles']['desktopChromiumIntegrated']['minimumSoakSeconds'],
            'physicalEvidenceLocalOnly': qualification['physicalEvidence']['localOnly'],
            'networkUpload': qualification['physicalEvidence']['networkUpload'],
            'explicitExportOnly': qualification['physicalEvidence']['explicitExportOnly'],
            'syntheticEvidenceMayClosePhysicalGate': qualification['physicalEvidence']['syntheticEvidenceMayClosePhysicalGate'],
        },
        'northBerwickPresentationContract': {
            'schema': presentation['schema'],
            'contractId': presentation['id'],
            'routeContractId': presentation['routeContractId'],
            'clusters': [row['id'] for row in presentation['clusters']],
            'captureIds': [row['captureId'] for row in presentation['clusters']],
            'richDesktopMinimumProps': presentation['tiers']['richDesktop']['minimumProps'],
            'lowerMobileMinimumProps': presentation['tiers']['lowerMobile']['minimumProps'],
            'routeCriticalPreserved': not presentation['tiers']['lowerMobile']['mayDropRouteCriticalObjects'],
            'surveyClaim': presentation['truthfulness']['surveyClaim'],
            'ownerReferenceReplacement': presentation['truthfulness']['ownerReferenceReplacement'],
            'independentPixelComparisonRequired': presentation['acceptance']['independentPixelComparisonRequired'],
            'ownerVisualApproval': presentation['approval']['ownerVisualApproval'],
            'd04OwnerAcceptance': presentation['approval']['d04OwnerAcceptance'],
            'd05WorldExpansion': presentation['approval']['d05WorldExpansion'],
            'physicalDesktopEvidence': presentation['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': presentation['approval']['physicalMobileEvidence'],
        },
        'northBerwickWorldContract': {
            'schema': world_contract['schema'],
            'contractId': world_contract['id'],
            'districtCoverage': world_contract['districtCoverage'],
            'districtCount': len(world_contract['districtCoverage']),
            'expansionClusters': [row['id'] for row in world_contract['expansionClusters']],
            'captureSceneIds': [row['id'] for row in world_captures['scenes']],
            'captureComparisons': len(world_captures['scenes']) * len(world_captures['tiers']),
            'richDesktopMinimumProps': world_contract['tiers']['richDesktop']['minimumProps'],
            'balancedMinimumProps': world_contract['tiers']['balanced']['minimumProps'],
            'lowerMobileMinimumProps': world_contract['tiers']['lowerMobile']['minimumProps'],
            'worldCriticalPreserved': not world_contract['tiers']['lowerMobile']['mayDropWorldCriticalObjects'],
            'surveyClaim': world_contract['truthfulness']['surveyClaim'],
            'ownerReferenceReplacement': world_contract['truthfulness']['ownerReferenceReplacement'],
            'independentPixelComparisonRequired': world_contract['acceptance']['independentPixelComparisonRequired'],
            'ownerVisualApproval': world_contract['approval']['ownerVisualApproval'],
            'd04OwnerAcceptance': world_contract['approval']['d04OwnerAcceptance'],
            'd05WorldExpansion': world_contract['approval']['d05WorldExpansion'],
            'physicalDesktopEvidence': world_contract['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': world_contract['approval']['physicalMobileEvidence'],
        },
        'blackwaterPresentationContract': {
            'schema': blackwater['schema'],
            'contractId': blackwater['id'],
            'clusters': [row['id'] for row in blackwater['clusters']],
            'activityCoverage': blackwater['activityCoverage'],
            'captureSceneIds': [row['id'] for row in blackwater_captures['scenes']],
            'captureComparisons': len(blackwater_captures['scenes']) * len(blackwater_captures['tiers']),
            'richDesktopMinimumProps': blackwater['tiers']['richDesktop']['minimumProps'],
            'balancedMinimumProps': blackwater['tiers']['balanced']['minimumProps'],
            'lowerMobileMinimumProps': blackwater['tiers']['lowerMobile']['minimumProps'],
            'richDesktopObservedProps': blackwater_manifest['presentationSummary']['richDesktop']['props'],
            'balancedObservedProps': blackwater_manifest['presentationSummary']['balanced']['props'],
            'lowerMobileObservedProps': blackwater_manifest['presentationSummary']['lowerMobile']['props'],
            'activityCriticalObserved': blackwater_manifest['presentationSummary']['lowerMobile']['activityCritical'],
            'activityCriticalPreserved': not blackwater['tiers']['lowerMobile']['mayDropActivityCritical'],
            'fictionalWorld': blackwater['truthfulness']['fictionalWorld'],
            'surveyClaim': blackwater['truthfulness']['surveyClaim'],
            'ownerReferenceReplacement': blackwater['truthfulness']['ownerReferenceReplacement'],
            'independentPixelComparisonRequired': blackwater_manifest['comparisonPolicy']['requiredCaptures'] == 14,
            'ownerWorldApproval': blackwater['approval']['ownerWorldApproval'],
            'd06BlackwaterCoherence': blackwater['approval']['d06BlackwaterCoherence'],
            'physicalDesktopEvidence': blackwater['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': blackwater['approval']['physicalMobileEvidence'],
        },
        'worldAtmosphereContract': {
            'schema': atmosphere['schema'],
            'contractId': atmosphere['id'],
            'worlds': atmosphere['worlds'],
            'weatherKinds': atmosphere['weatherKinds'],
            'qualityTiers': atmosphere['qualityTiers'],
            'captureSceneIds': [row['id'] for row in atmosphere_captures['scenes']],
            'captureScenarios': sorted(set(row['scenario'] for row in atmosphere_captures['scenes'])),
            'captureComparisons': len(atmosphere_captures['scenes']) * len(atmosphere_captures['tiers']),
            'minimumVisibilityM': atmosphere['readability']['minimumVisibilityM'],
            'criticalObjectsMayBeRemoved': atmosphere['readability']['criticalObjectsMayBeRemoved'],
            'manifestRequiredCaptures': atmosphere_manifest['comparisonPolicy']['requiredCaptures'],
            'd07UnifiedLightingWeather': 'engineering-complete',
            'ownerWorldApproval': atmosphere['approval']['ownerWorldApproval'],
            'physicalDesktopEvidence': atmosphere['approval']['physicalDesktopEvidence'],
            'physicalMobileEvidence': atmosphere['approval']['physicalMobileEvidence'],
        },
        'tributeSite': {
            'h05EngineeringComplete': True,
            'visitorFirst': True,
            'desktopAndMobileContainment': True,
            'engineeringToolsBehindDisclosure': True,
            'reducedMotion': True,
            'twoHundredPercentTextChecked': True,
        },
        'offlineShellContract': {
            'schema': shell['schema'],
            'i04EngineeringComplete': True,
            'i05RollbackControlsIntegrated': True,
            'generation': shell['generation'],
            'inventorySha256': shell['inventorySha256'],
            'assetCount': shell['assetCount'],
            'totalBytes': shell['totalBytes'],
            'atomicInstall': True,
            'explicitRepair': shell['policy']['explicitRepair'],
            'previousGenerationFallback': shell['policy']['previousGenerationFallback'],
            'explicitRollback': shell['policy']['explicitRollback'],
            'returnToCurrent': shell['policy']['returnToCurrent'],
            'controlPointerSeparateFromGenerations': shell['policy']['controlPointerSeparateFromGenerations'],
            'cacheClearSeparatedFromSaveDelete': shell['policy']['cacheClearSeparatedFromSaveDelete'],
            'saveMutation': False,
            'physicalOfflineQualification': False,
        },
        'accessibilityContract': {
            'schema': access['schema'],
            'h04EngineeringComplete': True,
            'captionModes': access['preferences']['captionModes'],
            'screenShakeModes': access['preferences']['screenShakeModes'],
            'textScales': access['preferences']['textScales'],
            'colorIsNeverOnlyStatusCue': True,
            'physicalAssistiveTechnologyReview': False,
            'ownerApproval': False,
        },
        'loadRecoveryContract': {
            'schema': recovery['schema'],
            'i03EngineeringComplete': True,
            'resources': len(recovery['bundle']['resources']),
            'timeoutMs': recovery['policy']['timeoutMs'],
            'automaticRetry': False,
            'atomicCommit': True,
            'staleCompletionIgnored': True,
            'saveResetOnFailure': False,
            'physicalOfflineRepairTest': False,
        },
        'retainedContracts': {
            'componentOracle': {
                'components': 30,
                'sourcePrimitives': 107,
                'vertices': 120933,
                'triangles': 147954,
                'sourceGlbSha256': 'ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f',
            },
            'photoMode': 'reborn-photo-mode-contract-v1',
            'playerFlow': 'reborn-player-flow-contract-v1',
            'saveLifecycle': 'reborn-save-lifecycle-contract-v1',
            'saveOwnership': 'reborn-save-ownership-contract-v1',
            'inputCustomization': 'reborn-input-customization-contract-v1',
            'graphicsRecovery': 'reborn-graphics-recovery-v1',
        },
        'workOrderStatus': json.loads((SITE / 'release.json').read_text(encoding='utf-8'))['workOrderStatus'],
        'humanAndDeviceGates': {
            'D07': 'engineering-complete-owner-and-device-acceptance-pending',
            'D05': 'pending-approved-vertical-slice-target-and-owner-review',
            'D06': 'pending-approved-standard-owner-review-and-physical-evidence',
            'C06': 'pending-owner-visual-approval',
            'D04': 'pending-human-route-and-physical-desktop-mobile-evidence',
            'E03': 'pending-owner-driving-feel-approval',
            'E04': 'pending-physical-keyboard-controller-touch-evidence',
            'J02': 'pending-owner-support-matrix-and-hardware-floor-approval',
            'J03': 'pending-reviewed-physical-device-and-soak-evidence',
        },
        'packages': {
            'standalone': archive_manifest(standalone),
            'fullWebsite': archive_manifest(full_website),
            'evidence': archive_manifest(evidence),
            'websitePlayMatchesStandalone': True,
            'embeddedStandaloneMatchesExternal': True,
        },
        'artifactSha256': {
            NAMES['fullWebsite']: sha_file(full_website),
            NAMES['standalone']: sha_file(standalone),
            NAMES['evidence']: sha_file(evidence),
            NAMES['readme']: sha_file(readme),
        },
        'knownLimitations': tests['limits'],
        'releaseClaimsNotMade': [
            'GA', 'RC', 'owner visual approval', 'owner driving-feel approval',
            'physical controller/touch approval', 'physical speaker/headphone approval',
            'physical assistive-technology approval', 'physical cross-tab activation qualification',
            'physical-device performance certification', 'owner support-matrix approval', 'physical soak completion', 'exact Buttercup engine-recording authenticity',
            'D05 closure', 'D06 closure', 'production deployment', 'storefront approval',
        ],
    }
    write_json(output / NAMES['verification'], verification)
    checksum_order = [NAMES['fullWebsite'], NAMES['standalone'], NAMES['verification'], NAMES['evidence'], NAMES['readme']]
    (output / NAMES['checksums']).write_text(
        ''.join(f'{sha_file(output / name)}  {name}\n' for name in checksum_order),
        encoding='utf-8',
    )


def compare(first: Path, second: Path) -> dict:
    first_names = sorted(path.name for path in first.iterdir() if path.is_file())
    second_names = sorted(path.name for path in second.iterdir() if path.is_file())
    assert first_names == second_names
    hashes = {}
    for name in first_names:
        left = sha_file(first / name)
        right = sha_file(second / name)
        assert left == right, name
        hashes[name] = left
    return hashes


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--reuse-evidence', action='store_true')
    args = parser.parse_args()
    subprocess.run([sys.executable, 'tools/finalize_source.py'], cwd=W, check=True)
    provenance = make_provenance()
    tests = test_summary(args.reuse_evidence)
    output = args.output.resolve()
    with tempfile.TemporaryDirectory(prefix='reborn-pass58-determinism-') as directory:
        duplicate = Path(directory) / 'duplicate'
        build_payload(output, provenance, tests)
        build_payload(duplicate, provenance, tests)
        hashes = compare(output, duplicate)
    print(json.dumps({
        'release': str(output),
        'runtime': RUNTIME,
        'pass': PASS,
        'build': BUILD,
        'assertions': EXPECTED_ASSERTIONS,
        'blocked': EXPECTED_BLOCKED,
        'deterministic': True,
        'python': platform.python_version(),
        'hashes': hashes,
    }, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
