#!/usr/bin/env python3
from __future__ import annotations

import json
import mimetypes
import time
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright
from browser_harness import BASE_URL, production_html

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'src' / 'website'
REPORT = ROOT / 'evidence' / 'full-map-fast-start-browser.json'
MAP_PREFIX = 'play/assets/worlds/north-berwick/full-map/'

requests: list[dict[str, object]] = []
errors: list[str] = []
ready_mark = 0.0

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader'],
    )
    page = browser.new_page(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
    page.on('pageerror', lambda error: errors.append(f'pageerror: {error}'))
    page.on('console', lambda message: errors.append(f'console {message.type}: {message.text}') if message.type == 'error' else None)

    site_root = SITE.resolve()
    def handler(route):
        parsed = urlparse(route.request.url)
        if parsed.hostname != 'reborn.local':
            route.abort()
            return
        relative = unquote(parsed.path).lstrip('/')
        if relative.endswith('/'):
            relative += 'index.html'
        candidate = (SITE / relative).resolve()
        try:
            candidate.relative_to(site_root)
        except ValueError:
            route.fulfill(status=403, body='forbidden', content_type='text/plain')
            return
        if not candidate.is_file():
            route.fulfill(status=404, body='not found', content_type='text/plain')
            return
        requests.append({'at': time.perf_counter(), 'path': relative, 'bytes': candidate.stat().st_size})
        route.fulfill(status=200, path=str(candidate), content_type=mimetypes.guess_type(candidate.name)[0] or 'application/octet-stream')

    page.route('https://reborn.local/**', handler)
    print('stage:set-content',flush=True);page.set_content(production_html(), wait_until='domcontentloaded', timeout=30_000);print('stage:dom',flush=True)
    page.wait_for_function('window.REBORN_PLAYER_FLOW && window.REBORN_PLAYER_FLOW.snapshot().ready === true', timeout=60_000);print('stage:flow-ready',flush=True)
    page.wait_for_function('window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady', timeout=60_000);print('stage:world-ready',flush=True)

    started = time.perf_counter()
    print('action-result',page.evaluate("window.REBORN_PLAYER_FLOW.action('free-drive')"),flush=True);print('stage:free-action',flush=True)
    page.wait_for_function("window.RebornFullMap && window.RebornFullMap.snapshot().status === 'ready'", timeout=60_000);print('stage:map-ready',flush=True)
    ready_mark = time.perf_counter()
    snapshot = page.evaluate('window.RebornFullMap.snapshot()')
    game = page.evaluate('window.REBORN.snapshot()')

    critical = [r for r in requests if r['at'] <= ready_mark and str(r['path']).startswith(MAP_PREFIX)]
    unique_critical = {str(r['path']): int(r['bytes']) for r in critical}
    critical_bytes = sum(unique_critical.values())
    critical_paths = sorted(unique_critical)
    forbidden = [p for p in critical_paths if '/street-detail/' in p or '/buildings/' in p or p.endswith(('downtown_2025.jpg','region_2025.jpg'))]

    after = snapshot
    proxy_paths: list[str] = []

    relevant_errors = [e for e in errors if 'localStorage' not in e and 'storage' not in e.lower()]
    checks = {
        'mapReady': snapshot['status'] == 'ready',
        'enteredNorthBerwick': game.get('appState') == 'play' and str(game.get('world','')).startswith('north-berwick:'),
        'criticalAssetCap': snapshot['startup']['assets'] <= 20,
        'criticalGlbBytesUnder6MiB': snapshot['startup']['bytes'] < 6 * 1024 * 1024,
        'rawMapRequestsUnder9MiBBeforeReady': critical_bytes < 9 * 1024 * 1024,
        'requestCountUnder30BeforeReady': len(unique_critical) < 30,
        'noBuildingsLandmarksOrFullAerialsBlockReady': not forbidden,
        'warmQueueIsBounded': snapshot['startup']['warmAssets'] <= 48,
        'driveFirstVersionActive': snapshot['version'] == 'north-berwick-survey-r2-street-fast1',
        'noRelevantBrowserErrors': not relevant_errors,
    }
    report = {
        'schema': 'reborn-full-map-fast-start-browser-v1',
        'status': 'passed' if all(checks.values()) else 'failed',
        'runtimeVersion': snapshot['version'],
        'dataVersion': snapshot['dataVersion'],
        'elapsedToReadyMs': round((ready_mark - started) * 1000, 2),
        'snapshotAtReady': snapshot,
        'snapshotAfterWarmup': after,
        'criticalRequestCount': len(unique_critical),
        'criticalRawBytes': critical_bytes,
        'criticalPaths': critical_paths,
        'forbiddenCriticalPaths': forbidden,
        'proxyPaths': proxy_paths,
        'checks': checks,
        'browserErrors': relevant_errors,
        'note': 'Local disk fulfillment verifies request ordering, payload boundaries and browser integration. It is not an internet-throughput or physical-GPU benchmark.',
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))
    browser.close()

if report['status'] != 'passed':
    raise SystemExit(1)
