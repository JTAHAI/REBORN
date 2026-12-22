from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

if os.environ.get('REBORN_XVFB_CHILD') != '1':
    xvfb = shutil.which('xvfb-run')
    if not xvfb:
        raise SystemExit('xvfb-run is required for headed SwiftShader WebGL2 recovery evidence')
    env = os.environ.copy()
    env['REBORN_XVFB_CHILD'] = '1'
    os.execvpe(xvfb, [xvfb, '-a', sys.executable, __file__], env)

sys.path.insert(0, str(Path(__file__).resolve().parent))
from browser_harness import new_page  # noqa: E402

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'graphics-recovery.json'
CONFIG = json.loads((WORKSPACE / 'release-config.json').read_text(encoding='utf-8'))
RUNTIME = CONFIG['runtime']

checks: list[dict[str, object]] = []

def add(check_id: str, passed: bool, actual: object | None = None) -> None:
    checks.append({'id': check_id, 'passed': bool(passed), 'actual': actual})

report: dict[str, object] = {
    'schema': 'reborn-graphics-recovery-evidence-v1',
    'runtime': RUNTIME,
    'scope': 'two destructive native WebGL2 context loss/restore cycles plus deferred governor resize and renderer-accounting recovery',
    'claims': {
        'nativeWebGLContextRecoveryExercised': True,
        'softwareWebGL2FunctionalEvidence': True,
        'physicalGpuPerformanceEvidence': False,
        'physicalThermalOrBatteryEvidence': False,
        'deviceCertification': False,
    },
}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=False,
        args=[
            '--no-sandbox',
            '--disable-dev-shm-usage',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
        ],
    )
    page, page_errors = new_page(browser, recovery_audit=True)
    page.wait_for_function(
        "window.REBORN && window.REBORN_GRAPHICS_RECOVERY && window.REBORN.snapshot().renderer.startsWith('WebGL2')",
        timeout=120_000,
    )
    initial = page.evaluate(
        """
        () => ({
          version: window.REBORN.version,
          renderer: window.REBORN.snapshot().renderer,
          nativeSupported: window.REBORN_GRAPHICS_RECOVERY.nativeSupported(),
          graphics: window.REBORN.snapshot().graphics,
        })
        """
    )
    first = page.evaluate('() => window.REBORN_GRAPHICS_RECOVERY.run()')
    second = page.evaluate('() => window.REBORN_GRAPHICS_RECOVERY.run()')
    final_snapshot = page.evaluate('window.REBORN_GRAPHICS_RECOVERY.snapshot()')
    browser_version = browser.version
    browser.close()

add('production-runtime-version-loaded', initial['version'] == RUNTIME, initial['version'])
add('headed-swiftshader-webgl2-is-active', str(initial['renderer']).startswith('WebGL2'), initial['renderer'])
add('native-context-loss-extension-is-available', initial['nativeSupported'] is True, initial['nativeSupported'])
add('first-destructive-cycle-passes', first.get('ok') is True, first.get('checks'))
add('second-destructive-cycle-passes', second.get('ok') is True, second.get('checks'))
add('each-cycle-observes-exactly-one-loss-and-recovery', first['after']['losses'] == first['before']['losses'] + 1 and first['after']['recoveries'] == first['before']['recoveries'] + 1 and second['after']['losses'] == second['before']['losses'] + 1 and second['after']['recoveries'] == second['before']['recoveries'] + 1)
add('context-epoch-advances-on-each-rebuild', first['after']['epoch'] == first['before']['epoch'] + 1 and second['after']['epoch'] == second['before']['epoch'] + 1)
add('simulation-state-survives-both-cycles', first['checks']['simulationPreserved'] and second['checks']['simulationPreserved'])
add('no-runtime-frame-error-or-fatal-state-is-created', first['checks']['noNewFrameErrors'] and second['checks']['noNewFrameErrors'] and first['checks']['appNotFatal'] and second['checks']['appNotFatal'] and not final_snapshot.get('errors'))
add('renderer-resources-and-accounting-resume', first['checks']['resourcesRebuilt'] and second['checks']['resourcesRebuilt'] and first['checks']['accountingResumed'] and second['checks']['accountingResumed'])
add('hero-and-mission-protected-visibility-survives', first['checks']['protectedVisibility'] and second['checks']['protectedVisibility'])
add('deferred-governor-resize-completes-after-each-restore', first['checks']['deferredGovernorResizeCompleted'] and second['checks']['deferredGovernorResizeCompleted'])

filtered_errors = [error for error in page_errors if 'localStorage' not in error]
add('no-unexpected-browser-page-errors', not filtered_errors, filtered_errors)

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
report.update({
    'environment': {
        'browser': f'Chromium {browser_version}',
        'backend': 'ANGLE SwiftShader software WebGL2',
        'headedUnderXvfb': True,
        'viewport': {'width': 960, 'height': 540, 'deviceScaleFactor': 1},
    },
    'initial': initial,
    'cycles': [first, second],
    'final': final_snapshot,
    'pageErrors': filtered_errors,
    'localStoragePolicyErrorsIgnored': sum('localStorage' in error for error in page_errors),
    'checks': checks,
    'summary': {'passed': passed, 'failed': failed, 'blocked': 0},
})
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
sys.stdout.flush(); sys.stderr.flush()
os._exit(1 if failed else 0)
