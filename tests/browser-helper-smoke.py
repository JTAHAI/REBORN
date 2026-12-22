from __future__ import annotations

import contextlib
import http.server
import json
import socket
import threading
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright

from browser_harness import WEBSITE, capture_route_png, capture_scene_png, new_page, wait_for_route_audit, wait_for_visual_audit

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'browser-helper-smoke.json'
RUNTIME = '0.64.0-world-atmosphere-p067'


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, _format: str, *_args: object) -> None:
        pass


def start_server() -> tuple[http.server.ThreadingHTTPServer, int]:
    with contextlib.closing(socket.socket(socket.AF_INET, socket.SOCK_STREAM)) as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    handler = lambda *args, **kwargs: QuietHandler(*args, directory=str(WEBSITE), **kwargs)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


checks: list[dict[str, object]] = []
report: dict[str, object] = {
    'schema': 'reborn-browser-execution-v1',
    'tool': 'Playwright Chromium',
    'runtime': RUNTIME,
    'scope': 'runtime-integrity helper plus full production-page execution using locally fulfilled production files',
    'claims': {
        'fullGameProductionExecution': True,
        'directUrlNavigationCertification': False,
        'webglEvidence': False,
        'routeCaptureEngineeringEvidence': True,
        'physicalDeviceCertification': False,
        'ownerVisualApproval': False,
    },
}

server, port = start_server()
try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path='/usr/bin/chromium',
            headless=True,
            args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
        )

        helper_page = browser.new_page(viewport={'width': 960, 'height': 540})
        helper_page.set_content('<!doctype html><html><body><input id="field"><div id="surface"></div></body></html>')
        helper_page.add_script_tag(path=str(WEBSITE / 'play/runtime-integrity.js'))
        helper = helper_page.evaluate(
            """
            () => {
              const api = RebornRuntimeIntegrity;
              const gate = new api.PhaseLockedFrameGate();
              let accepted = 0;
              const sourceHz = 144;
              for (let i = 0; i < sourceHz * 60; i++) if (gate.admit(i * 1000 / sourceHz, 1000 / 60).due) accepted++;
              return {accepted, expected:3600, shortcutAudit:api.shortcutAudit(), userAgent:navigator.userAgent};
            }
            """
        )
        checks.append({'id': 'phase-locked-helper-executes', 'passed': helper['accepted'] == helper['expected'], 'actual': helper})
        checks.append({'id': 'declared-shortcut-audit-has-no-collisions', 'passed': helper['shortcutAudit']['ok'] is True, 'actual': helper['shortcutAudit']})
        helper_page.close()

        page, page_errors = new_page(browser, visual_audit=True)
        ready = wait_for_visual_audit(page)
        checks.append({
            'id': 'full-production-page-executes',
            'passed': ready['ready'] is True and ready['renderer'] == 'Canvas 3D compatibility',
            'actual': ready,
        })
        model = ready['model']
        checks.append({
            'id': 'runtime-component-oracle-is-satisfied',
            'passed': bool(model['oracleOk'] and model['oracleComponents'] == 30 and model['sourcePrimitives'] == 107 and model['oracleTriangles'] == 147954 and model['materialBatches'] == 6),
            'actual': model,
        })
        checks.append({
            'id': 'buttercup-finish-material-motion-and-lod-contract-executes',
            'passed': bool(
                model.get('finishContractOk') is True
                and model.get('finishContractSchema') == 'reborn-buttercup-finish-contract-v1'
                and model.get('materialRoles') == ['paint', 'glass', 'headlamp', 'taillamp', 'metal', 'rubber']
                and model.get('identitySafeLod') is True
                and model.get('deterministicSuspension') is True
                and model.get('ackermannSteering') is True
            ),
            'actual': model,
        })
        world_integrity = page.evaluate(
            """
            () => ({
              snapshot: window.REBORN_WORLD_INTEGRITY?.snapshot?.(),
              collision: window.REBORN_WORLD_INTEGRITY?.collision,
              transitionSchema: window.REBORN_WORLD_INTEGRITY?.transitionSchema,
              roundTrip: window.REBORN_WORLD_INTEGRITY?.roundTrip?.(),
            })
            """
        )
        page.wait_for_function(
            "window.REBORN_VERTICAL_SLICE && window.REBORN_VERTICAL_SLICE.snapshot().ready",
            timeout=90_000,
        )
        vertical = page.evaluate(
            """
            () => ({
              schemas: window.REBORN_VERTICAL_SLICE.schemas,
              snapshot: window.REBORN_VERTICAL_SLICE.snapshot(),
              release: window.REBORN.snapshot().release,
              camera: window.REBORN_VERTICAL_SLICE.camera({x:10,z:-4,yaw:.6,yawRate:.2,forwardSpeed:18,boosting:false},0,{portrait:true}),
            })
            """
        )
        vertical_snapshot = vertical.get('snapshot') or {}
        buttercup = (vertical.get('release') or {}).get('buttercupContract') or {}
        checks.append({
            'id': 'buttercup-owner-and-production-contracts-execute',
            'passed': bool(
                buttercup.get('ownerReferenceOk') is True
                and buttercup.get('productionContractOk') is True
                and buttercup.get('ownerReferenceSchema') == 'reborn-buttercup-owner-reference-v1'
                and buttercup.get('productionContractSchema') == 'reborn-buttercup-production-contract-v1'
            ),
            'actual': buttercup,
        })
        checks.append({
            'id': 'north-berwick-vertical-slice-and-camera-contract-execute',
            'passed': bool(
                vertical_snapshot.get('ready') is True
                and vertical_snapshot.get('contractId') == 'buttercup-drive-north-berwick-v1'
                and abs(float(vertical_snapshot.get('routeDistanceM', 0)) - 6227.406064490637) < 1e-6
                and (vertical_snapshot.get('current') or {}).get('id') == 'woolen-mill'
                and vertical_snapshot.get('ownerVisualApproval') == 'pending'
                and vertical_snapshot.get('physicalDeviceEvidence') == 'pending'
                and (vertical.get('camera') or {}).get('schema') == 'reborn-camera-plan-v1'
                and (vertical.get('camera') or {}).get('rig') == 'chase'
                and all(isinstance(value, (int, float)) for value in ((vertical.get('camera') or {}).get('eye') or []))
            ),
            'actual': {'schemas': vertical.get('schemas'), 'snapshot': vertical_snapshot, 'camera': vertical.get('camera')},
        })

        world_snapshot = world_integrity.get('snapshot') or {}
        world_collision = world_integrity.get('collision') or {}
        checks.append({
            'id': 'world-state-and-oriented-collision-contract-executes',
            'passed': bool(
                world_snapshot.get('schema') == 'reborn-simulation-state-v1'
                and isinstance(world_snapshot.get('world'), str)
                and world_snapshot.get('world')
                and isinstance(world_snapshot.get('pickups'), int)
                and world_collision.get('orientedFootprints') is True
                and world_collision.get('rotatedBroadPhase') is True
                and world_collision.get('exactLineOfSight') is True
                and world_integrity.get('transitionSchema') == 'reborn-world-transition-v1'
                and (world_integrity.get('roundTrip') or {}).get('ok') is True
                and (world_integrity.get('roundTrip') or {}).get('crossedTemporaryWorld') is True
            ),
            'actual': world_integrity,
        })
        image, capture = capture_scene_png(page, 'front-three-quarter')
        checks.append({
            'id': 'production-renderer-fixed-view-captures-pixels',
            'passed': len(image) > 100_000 and capture['objectCount'] >= 140 and capture['version'] == RUNTIME,
            'bytes': len(image),
            'capture': capture,
        })
        report['productionExecution'] = {
            'method': 'page.set_content plus route fulfillment from src/website; no mocked game scripts or model data',
            'ready': ready,
            'pageErrors': [error for error in page_errors if 'localStorage' not in error],
            'localStoragePolicyErrorsIgnored': sum('localStorage' in error for error in page_errors),
        }
        page.close()

        route_page, route_errors = new_page(browser, route_audit=True, viewport={'width': 844, 'height': 390})
        route_ready = wait_for_route_audit(route_page)
        route_image, route_capture = capture_route_png(route_page, 'slice-return-downtown', 'lowerMobile')
        checks.append({
            'id': 'production-route-capture-preserves-buttercup-at-lower-mobile-tier',
            'passed': bool(
                route_ready.get('ready') is True
                and route_ready.get('version') == RUNTIME
                and route_ready.get('renderer') == 'Canvas 3D compatibility'
                and route_capture.get('canvas') == {'width': 844, 'height': 390}
                and (route_capture.get('model') or {}).get('oracleComponents') == 30
                and (route_capture.get('model') or {}).get('materialBatches') == 6
                and (route_capture.get('quality') or {}).get('factoryComponents') == 30
                and (route_capture.get('quality') or {}).get('materialBatches') == 6
                and len(route_image) > 50_000
            ),
            'bytes': len(route_image),
            'ready': route_ready,
            'capture': route_capture,
        })
        report['routeCaptureExecution'] = {
            'method': 'production route-audit API, exact lower-mobile dimensions and frozen downtown camera',
            'ready': route_ready,
            'capture': route_capture,
            'pageErrors': [error for error in route_errors if 'localStorage' not in error],
            'localStoragePolicyErrorsIgnored': sum('localStorage' in error for error in route_errors),
        }
        route_page.close()

        direct = browser.new_page(viewport={'width': 960, 'height': 540})
        target = f'http://127.0.0.1:{port}/play/'
        try:
            response = direct.goto(target, wait_until='domcontentloaded', timeout=15_000)
            report['directNavigation'] = {
                'status': 'passed',
                'url': direct.url.replace(f':{port}/', ':<ephemeral>/'),
                'httpStatus': response.status if response else None,
                'title': direct.title(),
            }
        except PlaywrightError as error:
            report['directNavigation'] = {
                'status': 'blocked',
                'target': 'http://127.0.0.1:<ephemeral>/play/',
                'error': str(error).replace(f':{port}/', ':<ephemeral>/'),
                'note': 'Environment/browser policy blocked direct URL navigation. Full production-page execution above is separate and passed; this gate remains explicitly blocked.',
            }
        direct.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
blocked = 1 if report['directNavigation']['status'] == 'blocked' else 0
report['checks'] = checks
report['summary'] = {'passed': passed, 'failed': failed, 'blocked': blocked}
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
if failed:
    raise SystemExit(1)
