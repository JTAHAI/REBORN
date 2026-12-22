from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

WORKSPACE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WORKSPACE / 'tests'))
from browser_harness import capture_scene_png, new_page, wait_for_visual_audit  # noqa: E402

OUTPUT = WORKSPACE / 'src/website/play/audit/fixed-captures/canvas-compatibility'
RUNTIME = '0.64.0-world-atmosphere-p067'


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser(description='Generate explicitly approved fixed-capture baselines.')
    parser.add_argument('--approve', action='store_true', help='required; prevents tests from silently refreshing expected images')
    args = parser.parse_args()
    if not args.approve:
        raise SystemExit('Refusing to refresh expected images without --approve')

    OUTPUT.mkdir(parents=True, exist_ok=True)
    records = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path='/usr/bin/chromium',
            headless=True,
            args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
        )
        page, errors = new_page(browser, visual_audit=True)
        ready = wait_for_visual_audit(page)
        if ready['renderer'] != 'Canvas 3D compatibility':
            raise SystemExit(f"Expected compatibility renderer, got {ready['renderer']}")
        for scene in ready['scenes']:
            data, metadata = capture_scene_png(page, scene)
            path = OUTPUT / f'{scene}.png'
            path.write_bytes(data)
            with Image.open(path) as image:
                dimensions = [image.width, image.height]
            records.append({
                'id': scene,
                'file': path.name,
                'sha256': sha256(data),
                'bytes': len(data),
                'dimensions': dimensions,
                'metadata': metadata,
            })
        browser.close()

    manifest = {
        'schema': 'reborn-fixed-capture-manifest-v1',
        'project': '99½ REBORN',
        'runtime': RUNTIME,
        'approvedOn': '2026-11-25',
        'purpose': 'Expected pixels for fixed production-renderer views of the exact imported MkIV shell under the deterministic Pass 58 neutral studio atmosphere after semantic material, motion and identity-safe LOD integration.',
        'browser': {
            'engine': 'Chromium',
            'executable': '/usr/bin/chromium',
            'launchFlags': ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
            'viewport': {'width': 960, 'height': 540, 'deviceScaleFactor': 1},
            'renderer': 'Canvas 3D compatibility',
        },
        'comparisonPolicy': {
            'requiredDimensions': [960, 540],
            'maxChangedPixelRatio': 0.0,
            'maxChannelDelta': 0,
            'candidateRepeatMustBeByteIdentical': True,
            'note': 'Environment-local deterministic gate. It is not WebGL or physical-device visual certification.',
        },
        'modelContract': ready['model'],
        'captures': records,
        'recordedPageErrors': [error for error in errors if 'localStorage' not in error],
    }
    (OUTPUT / 'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(json.dumps({'status': 'written', 'captures': len(records), 'output': str(OUTPUT)}, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
