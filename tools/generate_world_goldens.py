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
from browser_harness import capture_world_png, new_page, wait_for_world_audit  # noqa: E402

PLAY = WORKSPACE / 'src/website/play'
CONTRACT_PATH = PLAY / 'contracts/north-berwick-world-captures.json'
WORLD_CONTRACT_PATH = PLAY / 'contracts/north-berwick-world-contract.json'
OUTPUT = PLAY / 'audit/world-captures/canvas-compatibility'
RUNTIME = '0.64.0-world-atmosphere-p067'
APPROVED_ON = '2026-11-23'


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def filename(scene: str, tier: str) -> str:
    return f'{scene}--{tier}.png'


def main() -> int:
    parser = argparse.ArgumentParser(description='Generate explicitly approved North Berwick world-capture pixel baselines.')
    parser.add_argument('--approve', action='store_true', help='required; expected world pixels never refresh during tests')
    args = parser.parse_args()
    if not args.approve:
        raise SystemExit('Refusing to refresh world capture baselines without --approve')

    contract_bytes = CONTRACT_PATH.read_bytes()
    world_contract_bytes = WORLD_CONTRACT_PATH.read_bytes()
    contract = json.loads(contract_bytes)
    world_contract = json.loads(world_contract_bytes)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    records: list[dict[str, object]] = []
    errors_by_tier: dict[str, list[str]] = {}
    model_contract: dict[str, object] | None = None
    presentation_contract: dict[str, object] | None = None

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path='/usr/bin/chromium',
            headless=True,
            args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
        )
        for tier, tier_contract in contract['tiers'].items():
            width, height = tier_contract['dimensions']
            page, errors = new_page(browser, world_audit=True, viewport={'width': width, 'height': height})
            ready = wait_for_world_audit(page)
            if ready['renderer'] != 'Canvas 3D compatibility':
                raise SystemExit(f"Expected compatibility renderer for {tier}, got {ready['renderer']}")
            if ready['version'] != RUNTIME:
                raise SystemExit(f"Expected runtime {RUNTIME}, got {ready['version']}")
            if model_contract is None:
                model_contract = ready['model']
                presentation_contract = ready['worldPresentation']
            for scene in contract['scenes']:
                data, metadata = capture_world_png(page, scene['id'], tier)
                target = OUTPUT / filename(scene['id'], tier)
                target.write_bytes(data)
                with Image.open(target) as image:
                    dimensions = [image.width, image.height]
                if dimensions != [width, height]:
                    raise SystemExit(f"{scene['id']} / {tier} dimensions {dimensions} do not match {[width, height]}")
                records.append({
                    'id': scene['id'],
                    'tier': tier,
                    'cluster': scene['cluster'],
                    'label': scene['label'],
                    'weather': scene['weather'],
                    'file': target.name,
                    'sha256': sha256(data),
                    'bytes': len(data),
                    'dimensions': dimensions,
                    'metadata': metadata,
                })
            errors_by_tier[tier] = [error for error in errors if 'localStorage' not in error and 'storage' not in error.lower()]
            page.close()
        browser.close()

    records.sort(key=lambda item: (str(item['tier']), str(item['id'])))
    manifest = {
        'schema': 'reborn-world-capture-manifest-v1',
        'project': '99½ REBORN',
        'runtime': RUNTIME,
        'approvedOn': APPROVED_ON,
        'purpose': 'Expected pixels for seven expanded North Berwick production-world districts at rich-desktop and lower-mobile tiers. This is an engineering comparison baseline, not owner approval or physical-device evidence.',
        'worldContract': {
            'schema': world_contract['schema'],
            'id': world_contract['id'],
            'sha256': sha256(world_contract_bytes),
            'districtCount': len(world_contract['districtCoverage']),
            'expansionClusterCount': len(world_contract['expansionClusters']),
        },
        'captureContract': {
            'schema': contract['schema'],
            'worldContractId': contract['worldContractId'],
            'sha256': sha256(contract_bytes),
            'world': contract['world'],
            'sceneCount': len(contract['scenes']),
            'tiers': list(contract['tiers']),
        },
        'browser': {
            'engine': 'Chromium',
            'executable': '/usr/bin/chromium',
            'launchFlags': ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
            'deviceScaleFactor': 1,
            'renderer': 'Canvas 3D compatibility',
        },
        'comparisonPolicy': {
            'requiredCaptures': len(contract['scenes']) * len(contract['tiers']),
            'maxChangedPixelRatio': 0.0,
            'maxChannelDelta': 0,
            'candidateRepeatMustBeByteIdentical': True,
            'protectedFactoryComponents': 30,
            'protectedMaterialBatches': 6,
            'protectedWorldCriticalObjects': world_contract['tiers']['lowerMobile']['mayDropWorldCriticalObjects'] is False,
            'note': 'Environment-local deterministic gate. It does not certify WebGL performance, a physical desktop/mobile device, driving feel, survey accuracy, or owner visual approval.',
        },
        'modelContract': model_contract,
        'presentationContract': presentation_contract,
        'captures': records,
        'recordedPageErrors': errors_by_tier,
        'approval': {
            'engineeringBaseline': 'active',
            'ownerVisualApproval': 'pending',
            'd05WorldExpansion': 'pending',
            'physicalDesktopEvidence': 'pending',
            'physicalMobileEvidence': 'pending',
        },
    }
    (OUTPUT / 'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(json.dumps({'status': 'written', 'captures': len(records), 'output': str(OUTPUT)}, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
