from __future__ import annotations

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_harness import new_page

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'player-flow-browser.json'
RUNTIME = '0.64.0-world-atmosphere-p067'

checks: list[dict[str, object]] = []


def add(identifier: str, passed: bool, actual: object | None = None) -> None:
    checks.append({'id': identifier, 'passed': bool(passed), 'actual': actual})
    print(('PASS ' if passed else 'FAIL ') + identifier, flush=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    page, page_errors = new_page(browser, viewport={'width': 1280, 'height': 720})
    page.set_default_timeout(8_000)
    page.wait_for_function('window.REBORN_PLAYER_FLOW && window.REBORN_PLAYER_FLOW.snapshot().ready === true', timeout=90_000)
    page.wait_for_function('window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady', timeout=90_000)
    page.wait_for_function('window.RebornAcceptanceDrive && window.RebornAcceptanceDrive.ready().ready', timeout=90_000)

    ready = page.evaluate('window.REBORN_PLAYER_FLOW.snapshot()')
    add(
        'player-flow-loads-on-the-complete-production-page',
        ready.get('ready') is True
        and ready.get('runtime') == RUNTIME
        and (ready.get('state') or {}).get('state') == 'menu'
        and (ready.get('state') or {}).get('worldReady') is True
        and (ready.get('state') or {}).get('verticalReady') is True,
        ready,
    )

    menu = page.evaluate(
        """
        () => {
          const root = document.querySelector('#player-flow-menu');
          const ids = ['drive','vertical-drive','story-open','inspect-car','journey-open','intro-help'];
          const advanced = root?.querySelector('.player-flow-more');
          return {
            installed: !!root,
            controls: Object.fromEntries(ids.map(id => [id, !!root?.querySelector('#' + id)])),
            launchHidden: document.querySelector('.launch-row')?.hidden === true,
            advancedOpen: !!advanced?.open,
            acceptanceInAdvanced: document.querySelector('#acceptance-open')?.parentElement === advanced,
            primaryCount: root?.querySelectorAll('.player-flow-actions > button').length || 0,
            secondaryCount: root?.querySelectorAll('.player-flow-secondary > button').length || 0,
          };
        }
        """
    )
    add(
        'ordinary-menu-reuses-the-real-controls-without-removing-content',
        menu['installed']
        and all(menu['controls'].values())
        and menu['launchHidden']
        and menu['primaryCount'] == 3
        and menu['secondaryCount'] == 3,
        menu,
    )
    add(
        'advanced-owner-and-extra-drive-tools-stay-off-the-default-player-path',
        menu['advancedOpen'] is False
        and menu['acceptanceInAdvanced'] is True,
        menu,
    )

    desktop_bounds = page.evaluate(
        """
        () => ({
          viewport: innerWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          menu: document.querySelector('#player-flow-menu')?.getBoundingClientRect().toJSON(),
        })
        """
    )
    add(
        'desktop-player-menu-has-no-horizontal-overflow',
        desktop_bounds['document'] <= desktop_bounds['viewport']
        and desktop_bounds['body'] <= desktop_bounds['viewport']
        and desktop_bounds['menu']['left'] >= -0.5
        and desktop_bounds['menu']['right'] <= desktop_bounds['viewport'] + 0.5,
        desktop_bounds,
    )

    add(
        'first-drive-setup-is-not-forced-when-browser-storage-is-unavailable',
        (ready.get('state') or {}).get('storageAvailable') is False
        and (ready.get('menu') or {}).get('firstRunOpen') is False,
        {'state': ready.get('state'), 'menu': ready.get('menu')},
    )

    opened = page.evaluate('window.REBORN_PLAYER_FLOW.openSetup(false)')
    setup = page.evaluate(
        """
        () => {
          const dialog = document.querySelector('#player-flow-setup');
          return {
            opened: !!dialog?.open,
            automatic: dialog?.dataset.automatic,
            controls: dialog?.querySelectorAll('[name="preferredInput"]').length || 0,
            assists: dialog?.querySelectorAll('[name="assistPreset"]').length || 0,
            starts: dialog?.querySelectorAll('[name="startChoice"]').length || 0,
            copy: dialog?.textContent || '',
          };
        }
        """
    )
    add(
        'manual-first-drive-dialog-exposes-controls-guidance-and-start-choice',
        opened is True
        and setup['opened'] is True
        and setup['automatic'] == 'false'
        and setup['controls'] == 3
        and setup['assists'] == 3
        and setup['starts'] == 4
        and 'NO ACCOUNT' in setup['copy']
        and 'changed later' in setup['copy'],
        setup,
    )
    page.evaluate("document.querySelector('#player-flow-setup-cancel').click()")
    page.wait_for_function("!document.querySelector('#player-flow-setup').open")

    inspect_result = page.evaluate("window.REBORN_PLAYER_FLOW.action('inspect')")
    page.wait_for_function("window.REBORN.snapshot().appState === 'inspect'", timeout=10_000)
    page.evaluate("document.querySelector('#inspect-close').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'menu'", timeout=10_000)
    inspect_ledger = page.evaluate('window.REBORN_PLAYER_FLOW.snapshot().ledger')
    add(
        'inspect-buttercup-round-trip-is-recorded-as-a-known-player-flow',
        inspect_result is True
        and inspect_ledger.get('unknown') == 0
        and any(record.get('from') == 'menu' and record.get('to') == 'inspect' and record.get('known') for record in inspect_ledger.get('records', []))
        and any(record.get('from') == 'inspect' and record.get('to') == 'menu' and record.get('known') for record in inspect_ledger.get('records', [])),
        inspect_ledger,
    )

    free_result = page.evaluate("window.REBORN_PLAYER_FLOW.action('free-drive')")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play' && window.REBORN.snapshot().world.startsWith('north-berwick:')", timeout=30_000)
    page.wait_for_timeout(300)
    drive = page.evaluate('window.REBORN.snapshot()')
    add(
        'free-drive-entry-opens-the-live-north-berwick-production-world',
        free_result is True
        and drive.get('appState') == 'play'
        and str(drive.get('world') or '').startswith('north-berwick:')
        and drive.get('mode') == 'free',
        {'result': free_result, 'state': drive.get('appState'), 'world': drive.get('world'), 'mode': drive.get('mode')},
    )

    checkpoint = page.evaluate(
        """
        () => {
          const result = window.REBORN_SAVE_LIFECYCLE_RUNTIME.capture('browser-round-trip', false);
          window.__p47Checkpoint = result.value;
          window.__p47SimulationDigest = result.value ? JSON.stringify(result.value.payload.simulation) : '';
          return {
            ok: result.ok,
            schema: result.value?.schema,
            runtime: result.value?.runtime,
            sha256: result.value?.integrity?.sha256,
            bytes: result.text ? new TextEncoder().encode(result.text).length : 0,
            world: result.value?.payload?.world,
            mode: result.value?.payload?.mode,
            sourceState: result.value?.payload?.sourceState,
            hasVehicle: !!result.value?.payload?.vehicle,
            hasCamera: !!result.value?.payload?.camera,
            hasSimulation: !!result.value?.payload?.simulation,
          };
        }
        """
    )
    add(
        'live-free-drive-produces-a-complete-sha256-bound-checkpoint',
        checkpoint['ok'] is True
        and checkpoint['schema'] == 'reborn-resume-checkpoint-v1'
        and checkpoint['runtime'] == RUNTIME
        and len(str(checkpoint['sha256'] or '')) == 64
        and int(checkpoint['bytes'] or 0) > 0
        and checkpoint['world'] == 'north-berwick'
        and checkpoint['mode'] == 'free'
        and checkpoint['sourceState'] == 'play'
        and checkpoint['hasVehicle']
        and checkpoint['hasCamera']
        and checkpoint['hasSimulation'],
        checkpoint,
    )

    page.evaluate("document.querySelector('#pause-button').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'pause'", timeout=10_000)
    page.evaluate("document.querySelector('#garage').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'menu'", timeout=10_000)
    after_garage = page.evaluate("({state:window.REBORN.snapshot().appState,resume:window.REBORN_SAVE_LIFECYCLE_RUNTIME.snapshot()})")
    add(
        'garage-return-clears-the-separate-resume-slot-without-auto-resuming',
        after_garage['state'] == 'menu'
        and after_garage['resume']['present'] is False
        and after_garage['resume']['automaticResume'] is False
        and after_garage['resume']['requiresConfirmation'] is True,
        after_garage,
    )

    tampered = page.evaluate(
        """
        () => {
          const bad = structuredClone(window.__p47Checkpoint);
          bad.payload.vehicle.fuel = 0;
          const result = window.REBORN_SAVE_LIFECYCLE_RUNTIME.restore(bad);
          return {result, state: window.REBORN.snapshot().appState};
        }
        """
    )
    add(
        'tampered-checkpoint-is-rejected-before-world-state-mutation',
        tampered['result'].get('ok') is False
        and 'integrity' in str(tampered['result'].get('error') or '').lower()
        and tampered['state'] == 'menu',
        tampered,
    )

    restored = page.evaluate(
        """
        () => {
          const result = window.REBORN_SAVE_LIFECYCLE_RUNTIME.restore(window.__p47Checkpoint);
          return {
            result,
            state: window.REBORN.snapshot().appState,
            world: window.REBORN.snapshot().world,
            exactSimulation: JSON.stringify(result.simulation) === window.__p47SimulationDigest,
            currentTime: window.REBORN.snapshot().time,
          };
        }
        """
    )
    add(
        'valid-checkpoint-restores-the-exact-simulation-and-opens-paused',
        restored['result'].get('ok') is True
        and restored['state'] == 'pause'
        and str(restored['world']).startswith('north-berwick:')
        and restored['exactSimulation'] is True,
        restored,
    )

    page.wait_for_timeout(650)
    paused_after = page.evaluate("({state:window.REBORN.snapshot().appState,time:window.REBORN.snapshot().time,speed:window.REBORN.snapshot().car.speed})")
    add(
        'restored-checkpoint-remains-frozen-until-the-player-resumes',
        paused_after['state'] == 'pause'
        and abs(float(paused_after['time']) - float(restored['currentTime'])) < 1e-9
        and abs(float(paused_after['speed'])) < 1e-9,
        {'before': restored['currentTime'], 'after': paused_after},
    )

    page.evaluate("document.querySelector('#resume').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'", timeout=10_000)
    resumed_time = page.evaluate('window.REBORN.snapshot().time')
    page.wait_for_timeout(400)
    after_resume_time = page.evaluate('window.REBORN.snapshot().time')
    add(
        'explicit-resume-restarts-simulation-only-after-player-action',
        float(after_resume_time) > float(resumed_time),
        {'resumeTime': resumed_time, 'after': after_resume_time},
    )

    page.evaluate("document.querySelector('#ux-map-button').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'map'", timeout=10_000)
    page.evaluate("document.querySelector('#map-resume').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'", timeout=10_000)
    ledger = page.evaluate('window.REBORN_PLAYER_FLOW.snapshot().ledger')
    add(
        'observed-inspect-drive-resume-and-map-paths-match-the-declared-transition-inventory',
        ledger.get('unknown') == 0
        and any(record.get('from') == 'menu' and record.get('to') == 'pause' and record.get('known') for record in ledger.get('records', []))
        and any(record.get('from') == 'play' and record.get('to') == 'map' and record.get('known') for record in ledger.get('records', []))
        and any(record.get('from') == 'map' and record.get('to') == 'play' and record.get('known') for record in ledger.get('records', [])),
        ledger,
    )

    page.evaluate("document.querySelector('#pause-button').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'pause'", timeout=10_000)
    page.evaluate("document.querySelector('#garage').click()")
    page.wait_for_function("window.REBORN.snapshot().appState === 'menu'", timeout=10_000)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(250)
    mobile = page.evaluate(
        """
        () => {
          const menu = document.querySelector('#player-flow-menu')?.getBoundingClientRect();
          return {
            viewport: innerWidth,
            document: document.documentElement.scrollWidth,
            body: document.body.scrollWidth,
            menu: menu?.toJSON(),
            primaryColumns: getComputedStyle(document.querySelector('.player-flow-actions')).gridTemplateColumns,
          };
        }
        """
    )
    add(
        'lower-mobile-menu-remains-contained-with-a-single-primary-column',
        mobile['document'] <= mobile['viewport']
        and mobile['body'] <= mobile['viewport']
        and mobile['menu']['left'] >= -0.5
        and mobile['menu']['right'] <= mobile['viewport'] + 0.5
        and len(str(mobile['primaryColumns']).split()) == 1,
        mobile,
    )

    page.evaluate('window.REBORN_PLAYER_FLOW.openSetup(false)')
    mobile_dialog = page.evaluate(
        """
        () => {
          const rect = document.querySelector('#player-flow-setup')?.getBoundingClientRect();
          return {open: document.querySelector('#player-flow-setup')?.open, rect: rect?.toJSON(), width: innerWidth, height: innerHeight};
        }
        """
    )
    add(
        'first-drive-dialog-is-bounded-on-the-lower-mobile-viewport',
        mobile_dialog['open'] is True
        and mobile_dialog['rect']['left'] >= -0.5
        and mobile_dialog['rect']['right'] <= mobile_dialog['width'] + 0.5
        and mobile_dialog['rect']['top'] >= -0.5
        and mobile_dialog['rect']['bottom'] <= mobile_dialog['height'] + 0.5,
        mobile_dialog,
    )
    page.evaluate("document.querySelector('#player-flow-setup-cancel').click()")

    production_errors = [
        error for error in page_errors
        if 'localStorage' not in error and 'Access is denied for this document' not in error
    ]
    add('player-flow-and-resume-integration-adds-no-production-page-errors', len(production_errors) == 0, production_errors)

    browser.close()

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
report = {
    'schema': 'reborn-player-flow-browser-evidence-v1',
    'runtime': RUNTIME,
    'tool': 'Playwright Chromium / complete production page with exact local file fulfillment',
    'claims': {
        'productionPageIntegration': True,
        'ordinaryMenuUsesExistingControls': True,
        'firstRunOptionalAndLocal': True,
        'checkpointIntegrityVerified': True,
        'restorePausedBeforeMotion': True,
        'automaticResume': False,
        'primaryStorageKeysChanged': False,
        'physicalDeviceCertification': False,
        'ownerApprovalInferred': False,
    },
    'summary': {'passed': passed, 'failed': failed},
    'checks': checks,
}
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
(EVIDENCE / 'player-flow-browser.txt').write_text(
    '\n'.join(f"{'PASSED' if item['passed'] else 'FAILED'} {item['id']}" for item in checks) + '\n',
    encoding='utf-8',
)
print(json.dumps(report['summary'], indent=2))
if failed:
    for item in checks:
        if not item['passed']:
            print(json.dumps(item, indent=2, ensure_ascii=False))
    raise SystemExit(1)
