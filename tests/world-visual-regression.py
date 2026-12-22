from __future__ import annotations

import hashlib
import io
import json
import os
import sys
from pathlib import Path

from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright

from browser_harness import WORKSPACE, capture_world_png, new_page, wait_for_world_audit

PLAY = WORKSPACE / 'src/website/play'
CONTRACT_PATH = PLAY / 'contracts/north-berwick-world-captures.json'
WORLD_CONTRACT_PATH = PLAY / 'contracts/north-berwick-world-contract.json'
GOLDEN = PLAY / 'audit/world-captures/canvas-compatibility'
MANIFEST = GOLDEN / 'manifest.json'
EVIDENCE = WORKSPACE / 'evidence/world-visual-regression'
REPORT = WORKSPACE / 'evidence/world-visual-regression.json'
RUNTIME = '0.64.0-world-atmosphere-p067'


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compare(expected_bytes: bytes, actual_bytes: bytes, diff_path: Path) -> dict[str, object]:
    expected = Image.open(io.BytesIO(expected_bytes)).convert('RGBA')
    actual = Image.open(io.BytesIO(actual_bytes)).convert('RGBA')
    if expected.size != actual.size:
        return {'dimensionsMatch': False, 'expected': list(expected.size), 'actual': list(actual.size), 'passed': False}
    expected_array = np.asarray(expected, dtype=np.int16)
    actual_array = np.asarray(actual, dtype=np.int16)
    delta = np.abs(expected_array - actual_array)
    changed = int(np.count_nonzero(np.any(delta != 0, axis=2)))
    max_delta = int(delta.max(initial=0))
    absolute_sum = int(delta.sum(dtype=np.int64))
    squared_sum = int(np.square(delta, dtype=np.int64).sum(dtype=np.int64))
    pixel_count = expected.width * expected.height
    samples = pixel_count * 4
    diff_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(delta.astype(np.uint8), mode='RGBA').save(diff_path)
    return {
        'dimensionsMatch': True,
        'dimensions': [expected.width, expected.height],
        'changedPixels': changed,
        'changedPixelRatio': changed / pixel_count,
        'maxChannelDelta': max_delta,
        'meanAbsoluteChannelDelta': absolute_sum / samples,
        'rootMeanSquareChannelDelta': (squared_sum / samples) ** 0.5,
        'expectedSha256': sha256(expected_bytes),
        'actualSha256': sha256(actual_bytes),
        'passed': changed == 0 and max_delta == 0,
    }


def capture_set(browser, contract: dict):
    images: dict[tuple[str, str], bytes] = {}
    metadata: dict[tuple[str, str], dict] = {}
    ready_by_tier: dict[str, dict] = {}
    errors_by_tier: dict[str, list[str]] = {}
    for tier, tier_contract in contract['tiers'].items():
        width, height = tier_contract['dimensions']
        page, errors = new_page(browser, world_audit=True, viewport={'width': width, 'height': height})
        ready_by_tier[tier] = wait_for_world_audit(page)
        for scene in contract['scenes']:
            key = (scene['id'], tier)
            images[key], metadata[key] = capture_world_png(page, scene['id'], tier)
        errors_by_tier[tier] = [error for error in errors if 'localStorage' not in error and 'storage' not in error.lower()]
        page.close()
    return images, metadata, ready_by_tier, errors_by_tier


contract_bytes = CONTRACT_PATH.read_bytes()
world_contract_bytes = WORLD_CONTRACT_PATH.read_bytes()
contract = json.loads(contract_bytes)
world_contract = json.loads(world_contract_bytes)
manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
expected_records = {(item['id'], item['tier']): item for item in manifest['captures']}
EVIDENCE.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    first, first_meta, first_ready, first_errors = capture_set(browser, contract)
    second, second_meta, second_ready, second_errors = capture_set(browser, contract)
    browser.close()

contract_integrity = (
    manifest.get('schema') == 'reborn-world-capture-manifest-v1'
    and manifest.get('runtime') == RUNTIME
    and manifest.get('worldContract', {}).get('sha256') == sha256(world_contract_bytes)
    and manifest.get('captureContract', {}).get('sha256') == sha256(contract_bytes)
    and len(expected_records) == len(contract['scenes']) * len(contract['tiers']) == 14
    and all(ready['version'] == RUNTIME and ready['renderer'] == 'Canvas 3D compatibility' for ready in first_ready.values())
    and all(ready.get('worldPresentationOk') is True for ready in first_ready.values())
)
checks: list[dict[str, object]] = []
for tier, tier_contract in contract['tiers'].items():
    for scene in contract['scenes']:
        key = (scene['id'], tier)
        expected_record = expected_records[key]
        expected_bytes = (GOLDEN / expected_record['file']).read_bytes()
        candidate_name = f"{scene['id']}--{tier}-candidate.png"
        diff_name = f"{scene['id']}--{tier}-diff.png"
        (EVIDENCE / candidate_name).write_bytes(first[key])
        comparison = compare(expected_bytes, first[key], EVIDENCE / diff_name)
        repeated = first[key] == second[key]
        metadata = first_meta[key]
        world_expansion = metadata.get('worldExpansion', {})
        protected = (
            metadata.get('version') == RUNTIME
            and metadata.get('id') == scene['id']
            and metadata.get('tier') == tier
            and metadata.get('cluster') == scene['cluster']
            and metadata.get('canvas', {}).get('width') == tier_contract['dimensions'][0]
            and metadata.get('canvas', {}).get('height') == tier_contract['dimensions'][1]
            and metadata.get('model', {}).get('oracleComponents') == 30
            and metadata.get('model', {}).get('materialBatches') == 6
            and metadata.get('model', {}).get('finishContractOk') is True
            and metadata.get('camera', {}).get('eye') == scene['camera']['eye']
            and metadata.get('camera', {}).get('target') == scene['camera']['target']
            and world_expansion.get('schema') == world_contract['schema']
            and world_expansion.get('contractId') == world_contract['id']
            and world_expansion.get('worldCriticalVisible') == world_expansion.get('summary', {}).get('worldCritical')
            and world_expansion.get('ownerVisualApproval') == 'pending'
            and world_expansion.get('d05WorldExpansion') == 'pending'
        )
        golden_hash_ok = sha256(expected_bytes) == expected_record['sha256']
        checks.append({
            'id': scene['id'],
            'tier': tier,
            'goldenManifestSha256': expected_record['sha256'],
            'goldenFileHashMatchesManifest': golden_hash_ok,
            'candidateRepeatByteIdentical': repeated,
            'protectedIdentityCameraAndWorldContract': protected,
            'comparison': comparison,
            'passed': bool(comparison['passed'] and repeated and golden_hash_ok and protected),
        })

probe_key = ('world-town-office-police', 'richDesktop')
probe_record = expected_records[probe_key]
probe_bytes = (GOLDEN / probe_record['file']).read_bytes()
probe_image = Image.open(io.BytesIO(probe_bytes)).convert('RGBA')
original = probe_image.getpixel((0, 0))
probe_image.putpixel((0, 0), ((original[0] + 1) % 256, original[1], original[2], original[3]))
mutated = io.BytesIO()
probe_image.save(mutated, format='PNG')
negative = compare(probe_bytes, mutated.getvalue(), EVIDENCE / 'comparator-negative-diff.png')
negative_passed = not negative['passed'] and negative['changedPixels'] == 1

scene_passed = sum(1 for item in checks if item['passed'])
passed = scene_passed + int(contract_integrity) + int(negative_passed)
failed = len(checks) + 2 - passed
report = {
    'schema': 'reborn-world-capture-regression-v1',
    'runtime': RUNTIME,
    'backend': 'Canvas 3D compatibility',
    'execution': 'Full production page executed in Chromium at exact rich-desktop and lower-mobile viewport contracts; pixels came from the production renderer, imported MkIV shell and wider North Berwick world-expansion layer.',
    'claims': {
        'actualPixelComparison': True,
        'candidateRepeatChecked': True,
        'sevenExpandedDistrictScenes': True,
        'richDesktopAndLowerMobile': True,
        'protectedComponentsEveryTier': 30,
        'webglPerformanceEvidence': False,
        'physicalDesktopEvidence': False,
        'physicalMobileEvidence': False,
        'ownerVisualApproval': False,
        'd05WorldExpansionComplete': False,
    },
    'contractIntegrity': {
        'passed': contract_integrity,
        'worldContractSha256': sha256(world_contract_bytes),
        'captureContractSha256': sha256(contract_bytes),
    },
    'checks': checks,
    'negativeComparatorTest': {'passed': negative_passed, 'metrics': negative},
    'browserErrors': {'candidateA': first_errors, 'candidateB': second_errors},
    'summary': {'passed': passed, 'failed': failed, 'capturesCompared': len(checks), 'assertions': len(checks) + 2},
}
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
sys.stdout.flush(); sys.stderr.flush()
os._exit(1 if failed else 0)
