#!/usr/bin/env python3
from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, install_local_routes, WEBSITE

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'pass53-browser.json'
RUNTIME = '0.64.0-world-atmosphere-p067'
EXPECTED = [
    'core-simulation.js','story-runtime.js','world-scene.js','vehicle-runtime.js',
    'scene-dressing.js','reflection-capture.js','renderer-runtime.js',
    'input-runtime.js','audio-runtime.js','game-runtime.js',
]
checks: list[dict] = []


def add(name: str, passed: bool, actual=None) -> None:
    checks.append({'id': name, 'passed': bool(passed), 'actual': actual})
    print(('PASS ' if passed else 'FAIL ') + name)


def source_page_html() -> str:
    html = (WEBSITE / 'source-boundaries/index.html').read_text(encoding='utf-8')
    return html.replace('<head>', '<head><base href="https://reborn.local/source-boundaries/">', 1)


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],
    )
    page, errors = new_page(browser, viewport={'width': 1280, 'height': 720})
    page.wait_for_function(
        "window.REBORN && window.REBORN_SOURCE_BOUNDARIES && window.REBORN_SOURCE_BOUNDARIES.snapshot().allLoaded && window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",
        timeout=90_000,
    )

    boundary = page.evaluate('window.REBORN_SOURCE_BOUNDARIES.snapshot()')
    add('pass53-runtime-identity-is-exact', boundary.get('runtime') == RUNTIME and boundary.get('pass') == 58 and boundary.get('build') == 67, boundary)
    add('pass53-runtime-order-is-exact', boundary.get('order') == EXPECTED, boundary.get('order'))
    add('pass53-all-ten-boundaries-loaded', boundary.get('allLoaded') is True and all(boundary.get('loaded', {}).get(name) is True for name in EXPECTED), boundary.get('loaded'))
    add('pass53-entry-has-zero-inline-runtime-scripts', boundary.get('inlineRuntimeScripts') == 0, boundary.get('inlineRuntimeScripts'))

    globals_report = page.evaluate("""
    () => ({
      core:!!window.RebornCore,
      story:!!window.RebornStory,
      renderer:!!window.RebornRenderer,
      graphics:!!window.RebornRenderer?.Graphics,
      vehicle:!!window.RebornVehicle,
      art:!!window.RebornArt,
      reflections:!!window.RebornReflections,
      input:!!window.RebornInput,
      audio:!!window.RebornAudio,
      app:!!window.REBORN,
      integrity:!!window.REBORN_RUNTIME_INTEGRITY
    })
    """)
    add('pass53-expected-production-globals-exist', all(globals_report.values()), globals_report)

    runtime = page.evaluate("""
    () => ({
      reborn:window.REBORN.version,
      core:window.RebornCore.VERSION,
      app:window.REBORN.snapshot().appState,
      world:window.REBORN_WORLD_INTEGRITY?.snapshot?.(),
      sourceOrder:[...window.RebornSourceBoundaries.ORDER]
    })
    """)
    add('pass53-core-and-app-share-one-runtime-version', runtime.get('reborn') == RUNTIME and runtime.get('core') == RUNTIME, runtime)
    add('pass53-runtime-diagnostic-order-matches-contract', runtime.get('sourceOrder') == EXPECTED, runtime.get('sourceOrder'))
    add('pass53-world-integrity-remains-live-after-extraction', runtime.get('world', {}).get('orientedFootprints') is True and runtime.get('world', {}).get('exactLineOfSight') is True, runtime.get('world'))
    add('pass53-ordinary-application-state-is-live', runtime.get('app') in {'menu','inspect','play','pause','map','journey','story','town','replay','result'}, runtime.get('app'))

    contract = page.evaluate("""
    async () => {
      const response=await fetch('./contracts/source-boundaries-contract.json');
      return {status:response.status,type:response.headers.get('content-type')||'',body:await response.json()};
    }
    """)
    body = contract.get('body', {})
    add('pass53-contract-loads-as-json', contract.get('status') == 200 and 'json' in contract.get('type','').lower(), {'status':contract.get('status'),'type':contract.get('type')})
    add('pass53-contract-pins-a05-completion', body.get('workOrder') == 'A05' and body.get('status') == 'engineering-complete' and body.get('moduleCount') == 10 and body.get('entry',{}).get('nonEmptyInlineRuntimeScripts') == 0, body)
    add('pass53-contract-does-not-claim-rewrite-or-owner-device-approval', body.get('policy',{}).get('engineRewrite') is False and body.get('acceptance',{}).get('ownerApprovalInferred') is False and body.get('acceptance',{}).get('physicalDeviceApprovalInferred') is False, body.get('acceptance'))

    flow = page.evaluate("""
    () => ({
      player:window.REBORN_PLAYER_FLOW_BRIDGE.snapshot(),
      photo:!!window.REBORN_PHOTO_MODE,
      acceptance:window.RebornAcceptanceDrive?.ready?.()?.ready===true,
      completion:window.REBORN_COMPLETION_AUDIT?.snapshot?.()||null,
      hosting:window.REBORN_HOSTING_POLICY?.snapshot?.()||null
    })
    """)
    add('pass53-retained-player-and-local-only-bridges-remain-live', flow.get('player',{}).get('runtime') == RUNTIME and flow.get('photo') is True and flow.get('acceptance') is True and flow.get('completion') is not None and flow.get('hosting') is not None, flow)

    relevant_errors = [item for item in errors if 'localStorage' not in item and 'storage' not in item.lower()]
    add('pass53-production-page-adds-no-browser-errors', len(relevant_errors) == 0, relevant_errors)
    page.close()

    proof_results=[]
    proof_errors=[]
    for viewport in ({'width':1280,'height':720},{'width':390,'height':844}):
        proof=browser.new_page(viewport=viewport,device_scale_factor=1)
        proof.on('pageerror',lambda error:proof_errors.append(f'pageerror: {error}'))
        proof.on('console',lambda message:proof_errors.append(f'console {message.type}: {message.text}') if message.type=='error' else None)
        install_local_routes(proof)
        proof.set_content(source_page_html(),wait_until='domcontentloaded',timeout=30_000)
        proof.wait_for_timeout(100)
        proof_results.append(proof.evaluate("""
        () => ({
          scrollWidth:document.documentElement.scrollWidth,
          viewport:innerWidth,
          heading:document.querySelector('h1')?.textContent||'',
          pass53:document.body.innerText.includes('PASS 53'),
          build62:document.body.innerText.includes('BUILD 067'),
          contract:!!document.querySelector('a[href="/play/contracts/source-boundaries-contract.json"]')
        })
        """))
        proof.close()
    add('pass53-source-boundary-page-is-contained-on-desktop-and-mobile', all(row['scrollWidth'] <= row['viewport'] and row['heading'] and row['pass53'] and row['build62'] and row['contract'] for row in proof_results), proof_results)
    add('pass53-source-boundary-page-adds-no-browser-errors', len(proof_errors) == 0, proof_errors)
    browser.close()

passed=sum(1 for item in checks if item['passed'])
failed=len(checks)-passed
report={
    'schema':'reborn-pass53-browser-evidence-v1',
    'runtime':RUNTIME,'pass':54,'build':63,
    'tool':'Playwright Chromium / exact production and source-boundary proof pages with locally fulfilled packaged files',
    'claims':{'A05':'production-browser-tested-engineering-complete','ownerApproval':False,'physicalDeviceApproval':False,'rc':False,'ga':False},
    'summary':{'passed':passed,'failed':failed,'total':len(checks)},
    'checks':checks,
}
EVIDENCE.mkdir(parents=True,exist_ok=True)
REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
