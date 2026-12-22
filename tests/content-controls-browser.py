from __future__ import annotations

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser_harness import new_page

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'content-controls-browser.json'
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
    page.set_default_timeout(10_000)
    page.wait_for_function('window.REBORN && window.REBORN_AUDIO_PROVENANCE && window.REBORN_RETAINED_CONTENT', timeout=90_000)
    page.wait_for_function('window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady', timeout=90_000)

    snapshot = page.evaluate('window.REBORN.snapshot()')
    add(
        'pass49-systems-load-on-the-complete-production-page',
        snapshot.get('version') == RUNTIME
        and (snapshot.get('pass50') or {}).get('audio', {}).get('schema') == 'reborn-audio-runtime-v2'
        and (snapshot.get('pass50') or {}).get('content', {}).get('schema') == 'reborn-retained-content-runtime-v3'
        and (snapshot.get('pass50') or {}).get('saveOwnership', {}).get('ownership', {}).get('schema') == 'reborn-save-ownership-runtime-v1',
        snapshot.get('pass50'),
    )

    audio = page.evaluate('({snapshot:window.REBORN_AUDIO_PROVENANCE.snapshot(),noise:window.REBORN_AUDIO_PROVENANCE.noise(),contract:window.REBORN_AUDIO_PROVENANCE.contract()})')
    add(
        'production-audio-inventory-is-local-procedural-and-has-no-external-media',
        audio['snapshot']['continuousInventory'] == 27
        and audio['snapshot']['eventInventory'] == 13
        and audio['snapshot']['busInventory'] == 5
        and audio['contract']['acceptance']['externalAudioFileCount'] == 0
        and audio['contract']['sourcePolicy']['runtimeAudioRequests'] is False
        and audio['contract']['sourcePolicy']['claimExactButtercupEngineRecording'] is False,
        audio,
    )
    deterministic = page.evaluate(
        """
        () => {
          const a = Array.from(RebornAudioSystem.deterministicNoise(128, 995059));
          const b = Array.from(RebornAudioSystem.deterministicNoise(128, 995059));
          const c = Array.from(RebornAudioSystem.deterministicNoise(128, 995060));
          return {same: JSON.stringify(a) === JSON.stringify(b), different: JSON.stringify(a) !== JSON.stringify(c), first:a.slice(0,8)};
        }
        """
    )
    add(
        'contracted-road-noise-generator-executes-deterministically-in-the-production-browser',
        deterministic['same'] is True and deterministic['different'] is True and len(deterministic['first']) == 8,
        deterministic,
    )

    ui = page.evaluate(
        """
        () => ({
          panel: !!document.querySelector('#input-customization-panel'),
          controls: ['input-pad-preset','input-steer-curve','input-steer-deadzone','input-trigger-deadzone','input-touch-hand','input-touch-scale','input-touch-opacity','input-touch-deadzone','input-touch-labels','input-touch-haptics','input-controls-reset'].every(id => !!document.getElementById(id)),
          mappings: document.querySelectorAll('#pass49-button-map select').length,
          audioCard: document.querySelector('#audio-provenance-status')?.textContent || '',
          completion: document.querySelector('#retained-content-summary')?.textContent || '',
          saveWriter: document.querySelector('#save-owner-status')?.textContent || '',
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: innerWidth,
        })
        """
    )
    add(
        'controller-touch-provenance-content-and-save-controls-are-visible-without-horizontal-overflow',
        ui['panel'] and ui['controls'] and ui['mappings'] == 6
        and '27 procedural layers' in ui['audioCard']
        and '4 chapters' in ui['completion']
        and bool(ui['saveWriter'])
        and ui['documentWidth'] <= ui['viewportWidth'],
        ui,
    )

    changed = page.evaluate(
        """
        () => {
          const preset = document.querySelector('#input-pad-preset');
          preset.value = 'precision'; preset.dispatchEvent(new Event('change', {bubbles:true}));
          const hand = document.querySelector('#input-touch-hand');
          hand.value = 'right-stick'; hand.dispatchEvent(new Event('change', {bubbles:true}));
          const scale = document.querySelector('#input-touch-scale');
          scale.value = '1.20'; scale.dispatchEvent(new Event('change', {bubbles:true}));
          return {
            runtime: window.REBORN_INPUT_CUSTOMIZATION_RUNTIME.snapshot(),
            bodyHand: document.body.dataset.touchHandedness,
            cssScale: document.querySelector('#touch-controls')?.style.getPropertyValue('--touch-control-scale'),
            status: document.querySelector('#input-customization-status')?.textContent || '',
          };
        }
        """
    )
    add(
        'saved-controller-and-touch-settings-drive-the-production-layout-and-runtime',
        changed['runtime']['gamepad']['preset'] == 'precision'
        and changed['runtime']['gamepad']['steeringCurve'] == 'precision'
        and changed['runtime']['touch']['handedness'] == 'right-stick'
        and abs(float(changed['runtime']['touch']['scale']) - 1.2) < 1e-9
        and changed['bodyHand'] == 'right-stick'
        and changed['cssScale'] == '1.2'
        and 'precision pad' in changed['status'],
        changed,
    )

    remap = page.evaluate(
        """
        () => {
          const pulse = document.querySelector('#input-button-pulse');
          pulse.value = '5'; pulse.dispatchEvent(new Event('change', {bubbles:true}));
          const settings = window.REBORN_INPUT_CUSTOMIZATION_RUNTIME.snapshot();
          const buttons = Array.from({length:16},()=>({pressed:false,value:0}));
          buttons[5] = {pressed:true,value:1}; buttons[7] = {pressed:true,value:.8};
          const sample = RebornInputCustomization.sampleGamepad({axes:[.7,0,0,0],buttons}, settings, Array(16).fill(false));
          return {settings,sample};
        }
        """
    )
    add(
        'production-remapping-is-consumed-by-the-real-gamepad-sampler',
        remap['settings']['gamepad']['buttons']['pulse'] == 5
        and remap['sample']['actions'] == ['pulse']
        and remap['sample']['throttle'] > 0.7
        and remap['sample']['steer'] > 0,
        remap,
    )

    reset = page.evaluate(
        """
        () => {
          document.querySelector('#input-controls-reset').click();
          return window.REBORN_INPUT_CUSTOMIZATION_RUNTIME.snapshot();
        }
        """
    )
    add(
        'controller-and-touch-customization-has-a-real-reset-to-safe-defaults',
        reset['gamepad']['preset'] == 'standard'
        and reset['gamepad']['buttons'] == {'drift':0,'boost':1,'pulse':2,'transform':3,'camera':8,'pause':9}
        and reset['touch']['handedness'] == 'left-stick',
        reset,
    )

    content = page.evaluate(
        """
        () => {
          const d = new RebornRetainedContent.Director(null, RebornRetainedContent.DEFAULT_CONTRACT);
          const result = (mode, extra={}) => ({success:true,missionStatus:'complete',carHealth:100,mode,seconds:42,checkpoints:9,escapeSeconds:10,kills:3,...extra});
          for (const [chapterId,mode] of [['ignition','free'],['road','run'],['ghost','pursuit'],['evolve','arena']]) { d.begin({mode,chapterId}); d.finish(result(mode)); }
          for (const mode of ['run','pursuit','arena']) { d.begin({mode}); d.finish(result(mode)); }
          const first = d.observeTown({resolvedEvents:[{id:'town-1',type:'disabled-car',state:'resolved'}]});
          const second = d.observeTown({resolvedEvents:[{id:'town-1',type:'disabled-car',state:'resolved'}]});
          return {snapshot:d.snapshot(), first:first.added.length, second:second.added.length};
        }
        """
    )
    add(
        'four-chapter-three-activity-town-ledger-can-prove-retained-content-completion-without-false-duplicates',
        content['snapshot']['completion']['storyComplete'] is True
        and content['snapshot']['completion']['standaloneComplete'] is True
        and content['snapshot']['completion']['g02EngineeringComplete'] is True
        and content['first'] == 1 and content['second'] == 0,
        content,
    )

    invalid = page.evaluate(
        """
        () => {
          const d = new RebornRetainedContent.Director(null, RebornRetainedContent.DEFAULT_CONTRACT);
          d.begin({mode:'run',chapterId:'road'});
          const result = d.finish({success:true,missionStatus:'complete',carHealth:100,mode:'run',seconds:42,checkpoints:8,escapeSeconds:0,kills:0});
          return {result,state:d.export()};
        }
        """
    )
    add(
        'invalid-live-result-cannot-advance-story-progress',
        invalid['result']['success'] is False and invalid['state']['story']['completed'] == [],
        invalid,
    )

    ownership = page.evaluate(
        """
        () => {
          const values = new Map();
          const storage = {getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
          let now = 1000;
          const a = new RebornSaveOwnership.Coordinator({contract:RebornSaveOwnership.DEFAULT_CONTRACT,storage,now:()=>now,tabId:'browser-a'});
          const b = new RebornSaveOwnership.Coordinator({contract:RebornSaveOwnership.DEFAULT_CONTRACT,storage,now:()=>now,tabId:'browser-b'});
          const aClaim = a.claim({explicit:true});
          const bDenied = b.claim({explicit:true});
          const heartbeat = (now += 2000, a.heartbeat());
          const blockedAgain = b.claim({explicit:true});
          now += 9000;
          const silentExpired = b.claim();
          const explicitExpired = b.claim({explicit:true});
          return {aClaim,bDenied,heartbeat,blockedAgain,silentExpired,explicitExpired,a:a.snapshot(),b:b.snapshot()};
        }
        """
    )
    add(
        'one-writer-lease-blocks-live-takeover-and-requires-explicit-expired-lease-claim',
        ownership['aClaim'] is True
        and ownership['bDenied'] is False
        and ownership['heartbeat'] is True
        and ownership['blockedAgain'] is False
        and ownership['silentExpired'] is False
        and ownership['explicitExpired'] is True
        and ownership['a']['canWrite'] is False
        and ownership['b']['canWrite'] is True,
        ownership,
    )

    flow = page.evaluate(
        """
        () => {
          window.REBORN_PLAYER_FLOW.action('free-drive');
          return true;
        }
        """
    )
    page.wait_for_function("window.REBORN.snapshot().appState === 'play' && window.REBORN.snapshot().world.startsWith('north-berwick:')", timeout=30_000)
    page.wait_for_timeout(250)
    live_content = page.evaluate('window.REBORN_RETAINED_CONTENT.snapshot()')
    live_noise = page.evaluate('window.REBORN_AUDIO_PROVENANCE.noise()')
    add(
        'production-audio-noise-buffer-is-created-after-the-driving-user-gesture',
        bool(live_noise) and live_noise['seed'] == 995059 and live_noise['samples'] > 1000 and len(live_noise['first']) == 8,
        live_noise,
    )
    add(
        'ordinary-free-drive-starts-a-live-retained-content-attempt-on-the-production-world',
        flow is True
        and (live_content.get('active') or {}).get('mode') == 'free'
        and (live_content.get('active') or {}).get('source') == 'standalone',
        live_content,
    )

    production_errors = [error for error in page_errors if 'localStorage' not in error]
    add('pass49-integration-adds-no-production-page-errors', len(production_errors) == 0, production_errors)
    page.close()
    browser.close()

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
report = {
    'schema':'reborn-content-controls-browser-evidence-v1',
    'runtime':RUNTIME,
    'tool':'Playwright Chromium / exact production page with locally fulfilled files',
    'claims':{
        'productionPageIntegration':True,
        'physicalControllerEvidence':False,
        'physicalTouchEvidence':False,
        'physicalAudioApproval':False,
        'externalPlaytestApproval':False,
        'persistentCrossTabStorageInOpaqueHarness':False,
        'coordinatorMultiWriterSemanticsExecutedInBrowser':True,
    },
    'summary':{'passed':passed,'failed':failed},
    'checks':checks,
}
EVIDENCE.mkdir(parents=True,exist_ok=True)
REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps(report['summary'],indent=2))
if failed:
    raise SystemExit(1)
