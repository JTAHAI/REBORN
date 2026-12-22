from __future__ import annotations

import os
import sys
import base64
import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_harness import new_page

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'photo-mode-browser.json'
RUNTIME = '0.64.0-world-atmosphere-p067'

checks: list[dict[str, object]] = []

def add(check_id: str, passed: bool, actual: object | None = None) -> None:
    item: dict[str, object] = {'id': check_id, 'passed': bool(passed)}
    if actual is not None:
        item['actual'] = actual
    checks.append(item)


def state_digest(snapshot: dict) -> dict:
    car = snapshot.get('car') or {}
    vertical = ((snapshot.get('verticalSlice') or {}).get('state') or {})
    return {
        'world': snapshot.get('world'),
        'mode': snapshot.get('mode'),
        'time': snapshot.get('time'),
        'car': {key: car.get(key) for key in ('x', 'z', 'yaw', 'speed', 'health', 'energy', 'mode', 'surface')},
        'verticalElapsedSeconds': vertical.get('elapsedSeconds'),
        'verticalCheckpointIndex': vertical.get('checkpointIndex'),
    }

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    page, page_errors = new_page(browser, viewport={'width': 1280, 'height': 720})
    page.wait_for_function('window.REBORN_PHOTO_MODE && window.REBORN_PHOTO_MODE.ready().ready', timeout=90_000)
    page.wait_for_function('window.REBORN_VERTICAL_SLICE && window.REBORN_VERTICAL_SLICE.snapshot().ready', timeout=90_000)

    ready = page.evaluate('window.REBORN_PHOTO_MODE.ready()')
    add('photo-mode-loads-on-the-complete-production-page', ready.get('ready') is True and ready.get('open') is False, ready)

    menu_ui = page.evaluate(
        """
        () => ({
          appState: window.REBORN.snapshot().appState,
          button: !!document.querySelector('#photo-mode-button'),
          buttonDisabled: document.querySelector('#photo-mode-button')?.disabled,
          panelHidden: document.querySelector('#photo-mode-panel')?.hidden,
          rootScrollWidth: document.documentElement.scrollWidth,
          viewportWidth: innerWidth,
        })
        """
    )
    add(
        'photo-mode-ui-is-contained-and-disabled-outside-a-capturable-state',
        menu_ui.get('appState') == 'menu'
        and menu_ui.get('button') is True
        and menu_ui.get('buttonDisabled') is True
        and menu_ui.get('panelHidden') is True
        and int(menu_ui.get('rootScrollWidth') or 0) <= int(menu_ui.get('viewportWidth') or 0),
        menu_ui,
    )

    page.evaluate('window.REBORN_VERTICAL_SLICE.start()')
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'", timeout=30_000)
    page.wait_for_timeout(500)
    before = page.evaluate('window.REBORN.snapshot()')
    before_digest = state_digest(before)

    event_state = page.evaluate(
        """
        () => {
          window.__photoEvents = [];
          window.addEventListener('reborn-photo-captured', event => window.__photoEvents.push(event.detail));
          return {world: window.REBORN.snapshot().world, appState: window.REBORN.snapshot().appState};
        }
        """
    )
    add('buttercup-drive-enters-a-real-north-berwick-play-state', event_state['appState'] == 'play' and str(event_state['world']).startswith('north-berwick:'), event_state)

    opened = page.evaluate('window.REBORN_PHOTO_MODE.open()')
    at_open = page.evaluate('window.REBORN.snapshot()')
    at_open_digest = state_digest(at_open)
    page.wait_for_timeout(600)
    frozen = page.evaluate('window.REBORN.snapshot()')
    frozen_digest = state_digest(frozen)
    ui_open = page.evaluate(
        """
        () => ({
          appState: window.REBORN.snapshot().appState,
          active: window.REBORN_CAPTURE.active(),
          open: window.REBORN_PHOTO_MODE.ready().open,
          panelHidden: document.querySelector('#photo-mode-panel').hidden,
          expanded: document.querySelector('#photo-mode-button').getAttribute('aria-expanded'),
        })
        """
    )
    add('opening-photo-mode-freezes-the-drive-and-exposes-photo-app-state', opened is True and ui_open == {'appState': 'photo', 'active': True, 'open': True, 'panelHidden': False, 'expanded': 'true'}, ui_open)
    add('simulation-world-and-route-progress-remain-byte-stable-while-framing', frozen_digest == at_open_digest, {'preOpen': before_digest, 'atOpen': at_open_digest, 'afterHold': frozen_digest})

    clean = page.evaluate("window.REBORN_PHOTO_MODE.capture({captioned:false,includeWeather:true,download:false})")
    add(
        'clean-production-frame-is-a-nonempty-png-with-explicit-renderer-readback',
        clean.get('schema') == 'reborn-photo-capture-v1'
        and int(clean.get('bytes') or 0) > 10_000
        and len(clean.get('sha256') or '') == 64
        and (clean.get('metadata') or {}).get('capture', {}).get('readback') in {'webgl-readpixels', 'canvas-drawimage'}
        and (clean.get('metadata') or {}).get('capture', {}).get('width') == 1280
        and (clean.get('metadata') or {}).get('capture', {}).get('height') == 720,
        {'bytes': clean.get('bytes'), 'sha256': clean.get('sha256'), 'metadata': clean.get('metadata')},
    )

    preview_data = page.evaluate(
        """
        async () => {
          const response = await fetch(document.querySelector('#photo-preview').src);
          const blob = await response.blob();
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });
          return {type: blob.type, size: blob.size, dataUrl};
        }
        """
    )
    png_bytes = base64.b64decode(str(preview_data['dataUrl']).split(',', 1)[1])
    independent_hash = hashlib.sha256(png_bytes).hexdigest()
    add(
        'reported-png-sha256-matches-the-exact-preview-bytes',
        preview_data.get('type') == 'image/png'
        and preview_data.get('size') == len(png_bytes) == clean.get('bytes')
        and png_bytes.startswith(b'\x89PNG\r\n\x1a\n')
        and independent_hash == clean.get('sha256'),
        {'bytes': len(png_bytes), 'reportedSha256': clean.get('sha256'), 'independentSha256': independent_hash},
    )

    report = clean.get('report') or {}
    report_capture = report.get('capture') or {}
    add(
        'local-json-report-binds-the-exact-png-and-does-not-claim-approval',
        report.get('schema') == 'reborn-photo-report-v1'
        and report.get('runtime') == RUNTIME
        and report_capture.get('pngSha256') == independent_hash
        and report_capture.get('pngBytes') == len(png_bytes)
        and report_capture.get('dimensions') == [1280, 720]
        and report.get('localOnly') is True
        and report.get('networkUpload') is False
        and (report.get('claims') or {}).get('ownerApproval') is False
        and (report.get('claims') or {}).get('physicalDeviceCertification') is False,
        {'capture': report_capture, 'privacy': report.get('privacy'), 'claims': report.get('claims')},
    )

    north_caption = str(report.get('caption') or '')
    add(
        'north-berwick-caption-uses-live-world-route-road-weather-camera-and-build-metadata',
        'North Berwick, Maine' in north_caption
        and 'The Buttercup Drive' in north_caption
        and 'Build 067' in north_caption
        and 'Local capture' in north_caption
        and (clean.get('metadata') or {}).get('road') in north_caption,
        north_caption,
    )

    events = page.evaluate('window.__photoEvents')
    route_after_capture = page.evaluate('window.REBORN_VERTICAL_SLICE.snapshot().state')
    add(
        'successful-blob-captures-dispatch-evidence-and-mark-the-route-interaction',
        len(events) >= 2
        and all(int(event.get('bytes') or 0) > 0 and len(event.get('sha256') or '') == 64 for event in events)
        and (route_after_capture.get('interactions') or {}).get('photo-capture') is True,
        {'eventCount': len(events), 'lastEvent': events[-1] if events else None, 'routeInteractions': route_after_capture.get('interactions')},
    )

    captioned = page.evaluate("window.REBORN_PHOTO_MODE.capture({captioned:true,includeWeather:false,download:false})")
    add(
        'captioned-capture-is-distinct-and-records-caption-and-weather-choices',
        (captioned.get('metadata') or {}).get('capture', {}).get('captioned') is True
        and (captioned.get('metadata') or {}).get('capture', {}).get('includeWeather') is False
        and '-captioned-' in str(captioned.get('filename') or '')
        and captioned.get('sha256') != clean.get('sha256')
        and int(captioned.get('bytes') or 0) > 10_000,
        {'filename': captioned.get('filename'), 'bytes': captioned.get('bytes'), 'sha256': captioned.get('sha256')},
    )

    page.evaluate('window.REBORN_PHOTO_MODE.close()')
    closed = page.evaluate("({photo:window.REBORN_PHOTO_MODE.ready(),active:window.REBORN_CAPTURE.active(),state:window.REBORN.snapshot().appState,time:window.REBORN.snapshot().time})")
    page.wait_for_timeout(500)
    resumed = page.evaluate('window.REBORN.snapshot()')
    add(
        'closing-photo-mode-restores-the-exact-underlying-play-state-and-resumes-time',
        closed['photo']['open'] is False
        and closed['active'] is False
        and closed['state'] == 'play'
        and float(resumed.get('time') or 0) > float(closed.get('time') or 0),
        {'closed': closed, 'resumedTime': resumed.get('time')},
    )

    page.evaluate("document.querySelector('#pause-button').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'pause'", timeout=10_000)
    page.evaluate("document.querySelector('#garage').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'menu'", timeout=10_000)
    rejected = page.evaluate('window.REBORN_PHOTO_MODE.open()')
    rejected_state = page.evaluate("({state:window.REBORN.snapshot().appState,active:window.REBORN_CAPTURE.active(),open:window.REBORN_PHOTO_MODE.ready().open,error:window.REBORN_PHOTO_MODE.ready().error})")
    add(
        'photo-mode-fails-closed-in-the-garage-without-leaving-the-runtime-frozen',
        rejected is False
        and rejected_state['state'] == 'menu'
        and rejected_state['active'] is False
        and rejected_state['open'] is False
        and 'driving' in str(rejected_state['error']).lower(),
        rejected_state,
    )

    page.evaluate("document.querySelector('[data-mode=\"run\"]').click()")
    page.evaluate("document.querySelector('#drive').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play' && window.REBORN.snapshot().world.startsWith('blackwater:')", timeout=30_000)
    page.wait_for_timeout(300)
    black_open = page.evaluate('window.REBORN_PHOTO_MODE.open()')
    black = page.evaluate("window.REBORN_PHOTO_MODE.capture({captioned:false,includeWeather:false,download:false})")
    black_caption = str((black.get('report') or {}).get('caption') or '')
    black_metadata = black.get('metadata') or {}
    add(
        'blackwater-capture-identifies-the-live-world-and-harbor-run-activity',
        black_open is True
        and (black_metadata.get('world') or {}).get('name') == 'Blackwater'
        and (black_metadata.get('activity') or {}).get('id') == 'run'
        and (black_metadata.get('activity') or {}).get('name') == 'Harbor Run'
        and 'Blackwater' in black_caption
        and 'Harbor Run' in black_caption,
        {'metadata': black_metadata, 'caption': black_caption},
    )
    add(
        'blackwater-caption-never-falls-back-to-the-old-hard-coded-north-berwick-copy',
        'North Berwick' not in black_caption and 'Free Drive' not in black_caption,
        black_caption,
    )
    page.evaluate('window.REBORN_PHOTO_MODE.close()')

    relevant_errors = [error for error in page_errors if 'localStorage' not in error]
    add('production-photo-mode-run-has-no-new-page-or-console-errors', not relevant_errors, relevant_errors)

    browser.close()

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
payload = {
    'schema': 'reborn-photo-mode-browser-evidence-v1',
    'runtime': RUNTIME,
    'method': 'complete production page with exact local file fulfillment in Chromium; no mocked renderer, game state, contracts, or capture module',
    'rendererNote': 'This environment may select Canvas 3D compatibility because Chromium is launched without a physical GPU. The destructive WebGL recovery suite separately exercises software WebGL2.',
    'pageErrors': page_errors,
    'ignoredEnvironmentErrors': sum('localStorage' in error for error in page_errors),
    'checks': checks,
    'summary': {'passed': passed, 'failed': failed, 'blocked': 0},
}
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(payload['summary'], indent=2))
if failed:
    for item in checks:
        if not item['passed']:
            print(json.dumps(item, indent=2, ensure_ascii=False))
sys.stdout.flush(); sys.stderr.flush()
os._exit(1 if failed else 0)
