from __future__ import annotations

import hashlib
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_harness import new_page

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'acceptance-drive-browser.json'
RUNTIME = '0.64.0-world-atmosphere-p067'

checks: list[dict[str, object]] = []
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    page, page_errors = new_page(browser, viewport={'width': 1280, 'height': 720})
    page.wait_for_function('window.RebornAcceptanceDrive && window.RebornAcceptanceDrive.ready().ready', timeout=90_000)
    page.wait_for_function('window.REBORN_VERTICAL_SLICE && window.REBORN_VERTICAL_SLICE.snapshot().ready', timeout=90_000)

    ready = page.evaluate('window.RebornAcceptanceDrive.ready()')
    checks.append({
        'id': 'acceptance-recorder-loads-on-production-page',
        'passed': ready.get('ready') is True and ready.get('runtime') == RUNTIME and ready.get('ui') is True,
        'actual': ready,
    })

    ui = page.evaluate(
        """
        () => ({
          button: !!document.querySelector('#acceptance-open'),
          dialog: !!document.querySelector('#reborn-acceptance-dialog'),
          gallery: document.querySelectorAll('#acc-gallery img').length,
          rootScrollWidth: document.documentElement.scrollWidth,
          viewportWidth: innerWidth,
        })
        """
    )
    checks.append({
        'id': 'acceptance-center-is-contained-and-shows-four-exact-hero-views',
        'passed': bool(ui['button'] and ui['dialog'] and ui['gallery'] == 4 and ui['rootScrollWidth'] <= ui['viewportWidth']),
        'actual': ui,
    })

    opened = page.evaluate('window.RebornAcceptanceDrive.open()')
    dialog_open = page.locator('#reborn-acceptance-dialog').evaluate('(node) => node.open')
    checks.append({'id': 'acceptance-center-opens-as-a-real-dialog', 'passed': opened is True and dialog_open is True})
    page.evaluate('window.RebornAcceptanceDrive.close()')

    page.evaluate("window.RebornAcceptanceDrive.begin('desktopChromium')")
    page.evaluate('window.REBORN_VERTICAL_SLICE.start()')
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'", timeout=30_000)
    page.wait_for_timeout(2500)
    live = page.evaluate('window.RebornAcceptanceDrive.snapshot()')
    checks.append({
        'id': 'live-production-drive-feeds-admitted-presented-frames-to-recorder',
        'passed': bool(
            live.get('session')
            and live['session']['status'] == 'active'
            and live['session']['performance']['capturedIntervals'] > 20
            and live['session']['performance']['totalPresentedFrames'] >= live['session']['performance']['capturedIntervals']
        ),
        'actual': {
            'status': (live.get('session') or {}).get('status'),
            'performance': (live.get('session') or {}).get('performance'),
        },
    })

    route = (live.get('session') or {}).get('route') or {}
    checks.append({
        'id': 'acceptance-session-is-bound-to-the-live-buttercup-route',
        'passed': bool(route.get('contractId') == 'buttercup-drive-north-berwick-v1' and route.get('started') is True),
        'actual': route,
    })

    local = page.evaluate(
        """
        () => ({
          sessionInMemory: !!window.RebornAcceptanceDrive.snapshot().session,
          networkUpload: window.RebornAcceptanceDrive.bundle().networkUpload,
          localOnly: window.RebornAcceptanceDrive.bundle().localOnly,
        })
        """
    )
    checks.append({
        'id': 'acceptance-evidence-remains-local-with-no-upload-path',
        'passed': bool(local['sessionInMemory'] and local['networkUpload'] is False and local['localOnly'] is True),
        'actual': local,
    })

    final_summary = page.evaluate('window.RebornAcceptanceDrive.finalize()')
    checks.append({
        'id': 'finalizing-an-incomplete-drive-does-not-infer-owner-approval',
        'passed': bool(
            final_summary.get('status') == 'finalized'
            and final_summary['reviews']['hero']['approved'] is False
            and final_summary['reviews']['driving']['approved'] is False
            and final_summary['route']['evidenceReady'] is False
        ),
        'actual': final_summary,
    })

    imported = page.evaluate(
        """
        async () => {
          const text = JSON.stringify(window.RebornAcceptanceDrive.bundle());
          const result = await window.RebornAcceptanceDrive.importEvidenceText(text);
          return { text, result };
        }
        """
    )
    import_result = imported['result']
    expected_import_hash = hashlib.sha256(imported['text'].encode('utf-8')).hexdigest()
    after_import = page.evaluate('window.RebornAcceptanceDrive.snapshot()')
    checks.append({
        'id': 'same-runtime-evidence-imports-with-correct-offline-sha256',
        'passed': bool(
            import_result.get('imported', 0) >= 1
            and len(after_import.get('locker') or []) >= 1
            and import_result.get('sha256') == expected_import_hash
        ),
        'actual': {
            'import': import_result,
            'expectedSha256': expected_import_hash,
            'lockerRecords': len(after_import.get('locker') or []),
        },
    })

    cross_runtime_rejected = page.evaluate(
        """
        async () => {
          const bundle = window.RebornAcceptanceDrive.bundle();
          bundle.runtime = '0.50.0-old-runtime';
          try { await window.RebornAcceptanceDrive.importEvidenceText(JSON.stringify(bundle)); return false; }
          catch (error) { return /runtime/.test(String(error.message || error)); }
        }
        """
    )
    checks.append({'id': 'cross-runtime-evidence-is-rejected', 'passed': cross_runtime_rejected is True})

    aggregate = after_import.get('aggregate') or {}
    checks.append({
        'id': 'automated-browser-run-leaves-human-and-device-gates-open',
        'passed': all(value is False for value in (aggregate.get('gates') or {}).values()),
        'actual': aggregate,
    })

    production_errors = [error for error in page_errors if 'localStorage' not in error]
    checks.append({
        'id': 'acceptance-integration-adds-no-production-page-errors',
        'passed': len(production_errors) == 0,
        'actual': production_errors,
    })
    page.close()
    browser.close()

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
report = {
    'schema': 'reborn-acceptance-drive-browser-evidence-v1',
    'runtime': RUNTIME,
    'tool': 'Playwright Chromium / production page with exact local files',
    'claims': {
        'productionPageIntegration': True,
        'livePresentedFrameRecording': True,
        'localPersistenceCodePath': True,
        'storageWriteInOpaqueHarness': False,
        'exactRuntimeImport': True,
        'ownerApprovalInferred': False,
        'physicalDeviceCertification': False,
    },
    'summary': {'passed': passed, 'failed': failed},
    'checks': checks,
}
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
if failed:
    raise SystemExit(1)
