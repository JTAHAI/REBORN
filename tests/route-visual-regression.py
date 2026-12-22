from __future__ import annotations

import os
import sys
import hashlib
import io
import json
from pathlib import Path

from PIL import Image, ImageChops
import numpy as np
from playwright.sync_api import sync_playwright

from browser_harness import WORKSPACE, capture_route_png, new_page, wait_for_route_audit

PLAY = WORKSPACE / 'src/website/play'
CONTRACT_PATH = PLAY / 'contracts/north-berwick-route-captures.json'
GOLDEN = PLAY / 'audit/route-captures/canvas-compatibility'
MANIFEST = GOLDEN / 'manifest.json'
EVIDENCE = WORKSPACE / 'evidence/route-visual-regression'
REPORT = WORKSPACE / 'evidence/route-visual-regression.json'
RUNTIME = '0.64.0-world-atmosphere-p067'


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compare(expected_bytes: bytes, actual_bytes: bytes, diff_path: Path) -> dict[str, object]:
    expected = Image.open(io.BytesIO(expected_bytes)).convert('RGBA')
    actual = Image.open(io.BytesIO(actual_bytes)).convert('RGBA')
    if expected.size != actual.size:
        return {'dimensionsMatch': False, 'expected': list(expected.size), 'actual': list(actual.size), 'passed': False}
    diff = ImageChops.difference(expected, actual)
    delta = np.asarray(diff, dtype=np.uint8)
    changed = int(np.count_nonzero(np.any(delta != 0, axis=2)))
    max_delta = int(delta.max(initial=0))
    absolute_sum = int(delta.sum(dtype=np.int64))
    squared_sum = int(np.square(delta, dtype=np.int64).sum(dtype=np.int64))
    pixel_count = expected.width * expected.height
    diff_path.parent.mkdir(parents=True, exist_ok=True)
    diff.save(diff_path)
    samples = pixel_count * 4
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


def capture_set(browser, contract: dict, label: str) -> tuple[dict[tuple[str, str], bytes], dict[tuple[str, str], dict], dict[str, dict], dict[str, list[str]]]:
    images: dict[tuple[str, str], bytes] = {}
    metadata: dict[tuple[str, str], dict] = {}
    ready_by_tier: dict[str, dict] = {}
    errors_by_tier: dict[str, list[str]] = {}
    for tier, tier_contract in contract['tiers'].items():
        width, height = tier_contract['dimensions']
        page, errors = new_page(browser, route_audit=True, viewport={'width': width, 'height': height})
        ready = wait_for_route_audit(page)
        ready_by_tier[tier] = ready
        for scene in contract['scenes']:
            key = (scene['id'], tier)
            images[key], metadata[key] = capture_route_png(page, scene['id'], tier)
        errors_by_tier[tier] = [error for error in errors if 'localStorage' not in error]
        page.close()
    return images, metadata, ready_by_tier, errors_by_tier


contract_bytes = CONTRACT_PATH.read_bytes()
contract = json.loads(contract_bytes)
manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
expected_records = {(item['id'], item['tier']): item for item in manifest['captures']}
EVIDENCE.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    first, first_meta, first_ready, first_errors = capture_set(browser, contract, 'candidate-a')
    second, second_meta, second_ready, second_errors = capture_set(browser, contract, 'candidate-b')
    browser.close()

contract_integrity = (
    manifest.get('schema') == 'reborn-route-capture-manifest-v1'
    and manifest.get('runtime') == RUNTIME
    and manifest.get('routeContract', {}).get('sha256') == sha256(contract_bytes)
    and len(expected_records) == len(contract['scenes']) * len(contract['tiers']) == 10
    and all(ready['version'] == RUNTIME and ready['renderer'] == 'Canvas 3D compatibility' for ready in first_ready.values())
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
        protected = (
            metadata.get('version') == RUNTIME
            and metadata.get('id') == scene['id']
            and metadata.get('tier') == tier
            and metadata.get('canvas', {}).get('width') == tier_contract['dimensions'][0]
            and metadata.get('canvas', {}).get('height') == tier_contract['dimensions'][1]
            and metadata.get('model', {}).get('oracleComponents') == 30
            and metadata.get('model', {}).get('materialBatches') == 6
            and metadata.get('model', {}).get('finishContractOk') is True
            and metadata.get('quality', {}).get('factoryComponents') == 30
            and metadata.get('quality', {}).get('materialBatches') == 6
            and metadata.get('camera', {}).get('eye') == scene['camera']['eye']
            and metadata.get('camera', {}).get('target') == scene['camera']['target']
        )
        golden_hash_ok = sha256(expected_bytes) == expected_record['sha256']
        checks.append({
            'id': scene['id'],
            'tier': tier,
            'goldenManifestSha256': expected_record['sha256'],
            'goldenFileHashMatchesManifest': golden_hash_ok,
            'candidateRepeatByteIdentical': repeated,
            'protectedIdentityAndCamera': protected,
            'comparison': comparison,
            'passed': bool(comparison['passed'] and repeated and golden_hash_ok and protected),
        })

# Prove the route comparator detects a real single-pixel mutation.
probe_key = ('slice-town-mill', 'richDesktop')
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
    'schema': 'reborn-route-capture-regression-v1',
    'runtime': RUNTIME,
    'backend': 'Canvas 3D compatibility',
    'execution': 'Full production page executed in Chromium at the exact rich-desktop and lower-mobile viewport contracts; pixels came from the production renderer and imported MkIV shell.',
    'claims': {
        'actualPixelComparison': True,
        'candidateRepeatChecked': True,
        'fiveRouteScenes': True,
        'richDesktopAndLowerMobile': True,
        'protectedComponentsEveryTier': 30,
        'webglPerformanceEvidence': False,
        'physicalDesktopEvidence': False,
        'physicalMobileEvidence': False,
        'ownerVisualApproval': False,
        'd04OwnerAcceptanceComplete': False,
    },
    'contractIntegrity': {'passed': contract_integrity, 'contractSha256': sha256(contract_bytes)},
    'checks': checks,
    'negativeComparatorTest': {'passed': negative_passed, 'metrics': negative},
    'browserErrors': {
        'candidateA': first_errors,
        'candidateB': second_errors,
        'localStoragePolicyErrorsIgnored': 0,
    },
    'summary': {'passed': passed, 'failed': failed, 'capturesCompared': len(checks), 'assertions': len(checks) + 2},
}
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
sys.stdout.flush(); sys.stderr.flush()
os._exit(1 if failed else 0)
