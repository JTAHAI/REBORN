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

from browser_harness import WORKSPACE, capture_scene_png, new_page, wait_for_visual_audit

GOLDEN = WORKSPACE / 'src/website/play/audit/fixed-captures/canvas-compatibility'
MANIFEST = GOLDEN / 'manifest.json'
EVIDENCE = WORKSPACE / 'evidence/visual-regression'
REPORT = WORKSPACE / 'evidence/visual-regression.json'


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def capture_set(browser, label: str) -> tuple[dict[str, bytes], dict, list[str]]:
    page, errors = new_page(browser, visual_audit=True)
    ready = wait_for_visual_audit(page)
    images: dict[str, bytes] = {}
    metadata: dict[str, object] = {}
    for scene in ready['scenes']:
        images[scene], metadata[scene] = capture_scene_png(page, scene)
    page.close()
    return images, {'ready': ready, 'captures': metadata, 'label': label}, errors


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
    channels = 4
    diff_path.parent.mkdir(parents=True, exist_ok=True)
    diff.save(diff_path)
    samples = pixel_count * channels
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


manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
expected_by_scene = {item['id']: item for item in manifest['captures']}
EVIDENCE.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    first, first_meta, first_errors = capture_set(browser, 'candidate-a')
    second, second_meta, second_errors = capture_set(browser, 'candidate-b')
    browser.close()

checks: list[dict[str, object]] = []
for scene, expected_record in expected_by_scene.items():
    expected_bytes = (GOLDEN / expected_record['file']).read_bytes()
    candidate_path = EVIDENCE / f'{scene}-candidate.png'
    candidate_path.write_bytes(first[scene])
    comparison = compare(expected_bytes, first[scene], EVIDENCE / f'{scene}-diff.png')
    repeated = first[scene] == second[scene]
    checks.append({
        'id': scene,
        'goldenManifestSha256': expected_record['sha256'],
        'goldenFileHashMatchesManifest': sha256(expected_bytes) == expected_record['sha256'],
        'candidateRepeatByteIdentical': repeated,
        'comparison': comparison,
        'passed': bool(comparison['passed'] and repeated and sha256(expected_bytes) == expected_record['sha256']),
    })

# Prove the comparator is not a ceremonial screenshot recorder.
probe = bytearray((GOLDEN / expected_by_scene['front-three-quarter']['file']).read_bytes())
probe_image = Image.open(io.BytesIO(probe)).convert('RGBA')
probe_image.putpixel((0, 0), ((probe_image.getpixel((0, 0))[0] + 1) % 256, *probe_image.getpixel((0, 0))[1:]))
mutated_buffer = io.BytesIO()
probe_image.save(mutated_buffer, format='PNG')
negative = compare((GOLDEN / expected_by_scene['front-three-quarter']['file']).read_bytes(), mutated_buffer.getvalue(), EVIDENCE / 'comparator-negative-diff.png')
negative_passed = not negative['passed'] and negative['changedPixels'] == 1

passed = sum(1 for item in checks if item['passed']) + int(negative_passed)
failed = len(checks) + 1 - passed
report = {
    'schema': 'reborn-fixed-capture-regression-v1',
    'runtime': '0.64.0-world-atmosphere-p067',
    'backend': first_meta['ready']['renderer'],
    'execution': 'Full production page executed in real Chromium with all production files locally fulfilled; canvas pixels read from the production renderer.',
    'claims': {
        'actualPixelComparison': True,
        'candidateRepeatChecked': True,
        'webglEvidence': False,
        'physicalDeviceCertification': False,
        'ownerVisualApproval': False,
    },
    'model': first_meta['ready']['model'],
    'checks': checks,
    'negativeComparatorTest': {'passed': negative_passed, 'metrics': negative},
    'browserErrors': {
        'candidateA': [error for error in first_errors if 'localStorage' not in error],
        'candidateB': [error for error in second_errors if 'localStorage' not in error],
        'localStoragePolicyErrorsIgnored': sum('localStorage' in error for error in first_errors + second_errors),
    },
    'summary': {'passed': passed, 'failed': failed, 'scenesCompared': len(checks)},
}
REPORT.parent.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
sys.stdout.flush(); sys.stderr.flush()
os._exit(1 if failed else 0)
