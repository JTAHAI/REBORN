#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page

WORKSPACE=Path(__file__).resolve().parents[1]
EVIDENCE=WORKSPACE/'evidence'
REPORT=EVIDENCE/'pass49-browser.json'
RUNTIME='0.64.0-world-atmosphere-p067'
checks=[]

def add(name:str, passed:bool, actual=None):
    checks.append({'id':name,'passed':bool(passed),'actual':actual})
    print(('PASS ' if passed else 'FAIL ')+name)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page,errors=new_page(browser,viewport={'width':1280,'height':720})
    page.wait_for_function("window.REBORN && window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",timeout=90_000)

    snap=page.evaluate('window.REBORN.snapshot()')
    add('pass49-production-runtime-and-all-four-new-system-bridges-are-live',
        snap.get('version')==RUNTIME
        and (snap.get('pass50') or {}).get('audio',{}).get('schema')=='reborn-audio-runtime-v2'
        and (snap.get('pass50') or {}).get('content',{}).get('schema')=='reborn-retained-content-runtime-v3'
        and (snap.get('pass50') or {}).get('accessibility',{}).get('schema')=='reborn-accessibility-runtime-v1'
        and (snap.get('pass50') or {}).get('loadRecovery',{}).get('schema')=='reborn-load-recovery-runtime-v1',
        snap.get('pass50'))

    inventory=page.evaluate("({audio:window.REBORN_AUDIO_PROVENANCE.snapshot(),contract:window.REBORN_AUDIO_PROVENANCE.contract()})")
    add('production-audio-bridge-reports-27-layers-13-cues-and-zero-external-media',
        inventory['audio']['continuousInventory']==27
        and inventory['audio']['eventInventory']==13
        and inventory['contract']['acceptance']['externalAudioFileCount']==0
        and inventory['contract']['sourcePolicy']['runtimeAudioRequests'] is False,
        inventory)

    page.evaluate("window.REBORN_PLAYER_FLOW.action('free-drive')")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'",timeout=30_000)
    page.wait_for_timeout(400)
    live_mix=page.evaluate('window.REBORN_AUDIO_PROVENANCE.mix()')
    add('real-production-game-loop-submits-a-bounded-vehicle-surface-mix',
        bool(live_mix)
        and live_mix.get('schema')=='reborn-vehicle-mix-v1'
        and live_mix.get('surface') in ['asphalt','concrete','gravel','grass']
        and 1<=live_mix.get('gear',0)<=5
        and all(0<=v<=.25 for v in live_mix.get('layers',{}).values()),
        live_mix)

    surface=page.evaluate("""
    () => {
      const dry=RebornAudioSystem.mixFrame({forwardSpeed:20,surface:'gravel',wetness:0,active:true},{gear:2,surface:'gravel'});
      const wet=RebornAudioSystem.mixFrame({forwardSpeed:20,surface:'gravel',wetness:1,active:true},{gear:2,surface:'gravel'});
      return {dry,wet};
    }
    """)
    add('surface-and-wet-layers-remain-separate-in-the-production-browser',
        surface['dry']['layers']['road-gravel']>0
        and surface['dry']['layers']['road-wet']==0
        and surface['wet']['layers']['road-gravel']>0
        and surface['wet']['layers']['road-wet']>0,
        surface)

    content=page.evaluate("""
    () => {
      const d=new RebornRetainedContent.Director(null,RebornRetainedContent.DEFAULT_CONTRACT);
      const result=(mode,seconds)=>({success:true,missionStatus:'complete',carHealth:100,mode,seconds,checkpoints:9,escapeSeconds:10,kills:3});
      const grades={};
      for(const [mode,seconds] of [['run',90],['pursuit',60],['arena',130]]){d.begin({mode});grades[mode]=d.finish(result(mode,seconds)).evaluation.grade;}
      d.observeTown({resolvedEvents:Array.from({length:31},(_,i)=>({id:'event-'+i,type:'type-'+i,state:'resolved',choice:i%2?'help':'detour'}))});
      return {grades,completion:d.completion()};
    }
    """)
    add('graded-activities-and-all-31-town-types-execute-in-the-production-browser',
        content['grades']=={'run':'S','pursuit':'A','arena':'B'}
        and content['completion']['townCatalogCoverage']==31
        and content['completion']['townCatalogComplete'] is True
        and content['completion']['g03PlayerCompletion'] is True,
        content)

    ui=page.evaluate("""
    () => ({
      controls:['ux-caption-mode','ux-reduce-flashes','ux-screen-shake','ux-color-aid','ux-large-targets','ux-text-scale','ux-dialogue-mode'].every(id=>!!document.getElementById(id)),
      width:document.documentElement.scrollWidth,
      viewport:innerWidth,
      reportButton:!!document.getElementById('release-load-export')
    })
    """)
    add('desktop-accessibility-and-load-recovery-controls-are-visible-without-horizontal-overflow',
        ui['controls'] and ui['reportButton'] and ui['width']<=ui['viewport'],ui)

    prefs=page.evaluate("""
    () => {
      const set=(id,value,checked=false)=>{const node=document.getElementById(id);if(checked)node.checked=value;else node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}));};
      set('ux-caption-mode','critical');set('ux-screen-shake','off');set('ux-color-aid','patterns');set('ux-reduce-flashes',true,true);set('ux-large-targets',true,true);set('ux-text-scale','1.5');
      return {runtime:window.REBORN_ACCESSIBILITY.snapshot(),dataset:{...document.body.dataset},scale:getComputedStyle(document.documentElement).getPropertyValue('--reading-scale').trim(),target:getComputedStyle(document.getElementById('release-load-retry')).minHeight};
    }
    """)
    ap=prefs['runtime']['preferences']
    add('saved-accessibility-controls-drive-production-document-state',
        ap['captionMode']=='critical' and ap['screenShake']=='off' and ap['colorAid']=='patterns'
        and ap['reduceFlashes'] is True and ap['largeTargets'] is True and float(ap['textScale'])==1.5
        and prefs['dataset'].get('captionMode')=='critical' and prefs['dataset'].get('reduceFlashes')=='true'
        and prefs['scale']=='1.5' and prefs['target']=='44px',prefs)

    captions=page.evaluate("""
    () => ({shift:window.REBORN_ACCESSIBILITY.caption('shift-up'),hit:window.REBORN_ACCESSIBILITY.caption('hit'),snapshot:window.REBORN_ACCESSIBILITY.snapshot()})
    """)
    add('critical-caption-mode-suppresses-shifts-but-retains-impact-captions',
        captions['shift']=='' and 'Impact' in captions['hit'] and captions['snapshot']['captionCount']>=1,captions)

    off=page.evaluate("""
    () => {const node=document.getElementById('ux-caption-mode');node.value='off';node.dispatchEvent(new Event('change',{bubbles:true}));return {caption:window.REBORN_ACCESSIBILITY.caption('hit'),prefs:window.REBORN_ACCESSIBILITY.preferences(),hidden:document.getElementById('release-audio-caption').hidden};}
    """)
    add('caption-off-mode-suppresses-production-caption-output',off['caption']=='' and off['prefs']['captionMode']=='off',off)

    accessibility_math=page.evaluate("""
    () => ({flash:RebornAccessibility.flashOpacity(.7,{reduceFlashes:true}),shake:RebornAccessibility.shakeScale({screenShake:'off'}),cue:RebornAccessibility.cue('checkpoint',{colorAid:'patterns'})})
    """)
    add('flash-shake-and-non-color-cue-policies-execute-in-browser',
        accessibility_math['flash']==0 and accessibility_math['shake']==0
        and accessibility_math['cue']['usesColorOnly'] is False
        and bool(accessibility_math['cue']['label']) and bool(accessibility_math['cue']['symbol']),accessibility_math)

    recovery_contract=page.evaluate('window.REBORN_LOAD_RECOVERY.contract()')
    add('production-load-recovery-contract-binds-the-exact-eight-resource-town-bundle',
        recovery_contract['bundle']['id']=='north-berwick-driving-bundle-v3'
        and [x['id'] for x in recovery_contract['bundle']['resources']]==['world','vertical-slice','route-captures','driving-input','world-expansion','world-captures','world-atmosphere','atmosphere-captures']
        and recovery_contract['policy']['automaticRetry'] is False
        and recovery_contract['policy']['storedProgressOverwrittenOnFailure'] is False,
        recovery_contract)

    strict=page.evaluate("""
    async () => {
      try{await RebornLoadRecovery.fetchJson({id:'world',url:'world.json',maximumBytes:2048},{fetchImpl:async()=>new Response('<html>bad</html>',{status:200,headers:{'content-type':'text/html'}})});return {ok:true};}
      catch(error){return {ok:false,kind:error.kind,message:error.message};}
    }
    """)
    add('strict-browser-loader-rejects-html-masquerading-as-json',strict['ok'] is False and strict['kind']=='html-instead-of-json',strict)

    failed_retry=page.evaluate("""
    async () => {
      window.REBORN_PLAYER_FLOW.action('settings');
      const before={worldReady:window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady,vehicle:JSON.stringify(window.REBORN.snapshot().livingCar.vehicle),settings:JSON.stringify(window.REBORN.settings())};
      const original=window.fetch.bind(window);window.__PASS49_ORIGINAL_FETCH=original;
      window.fetch=async()=>new Response('<html>service worker fallback</html>',{status:200,headers:{'content-type':'text/html'}});
      await window.REBORN_LOAD_RECOVERY.retry();
      const after={worldReady:window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady,vehicle:JSON.stringify(window.REBORN.snapshot().livingCar.vehicle),settings:JSON.stringify(window.REBORN.settings()),snapshot:window.REBORN_LOAD_RECOVERY.snapshot(),detail:document.getElementById('release-load-detail').textContent,reportVisible:!document.getElementById('release-load-export').hidden};
      window.fetch=original;return {before,after};
    }
    """)
    add('failed-manual-town-retry-preserves-the-working-world-vehicle-and-settings',
        failed_retry['before']['worldReady'] is True and failed_retry['after']['worldReady'] is True
        and failed_retry['before']['vehicle']==failed_retry['after']['vehicle']
        and failed_retry['before']['settings']==failed_retry['after']['settings']
        and failed_retry['after']['snapshot']['status']=='failed'
        and failed_retry['after']['snapshot']['lastError']['kind']=='html-instead-of-json'
        and failed_retry['after']['reportVisible'] is True,
        failed_retry)

    recovered=page.evaluate("""
    async () => {await window.REBORN_LOAD_RECOVERY.retry();return {snapshot:window.REBORN_LOAD_RECOVERY.snapshot(),worldReady:window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady,detail:document.getElementById('release-load-detail').textContent};}
    """)
    add('successful-explicit-retry-recovers-the-town-bundle-after-a-failed-attempt',
        recovered['snapshot']['status']=='ready' and recovered['snapshot']['lastSuccess']['resources'] and len(recovered['snapshot']['lastSuccess']['resources'])==8 and recovered['worldReady'] is True,recovered)

    report=page.evaluate('window.REBORN_LOAD_RECOVERY.report()')
    add('load-recovery-report-is-exportable-and-contains-no-save-payload',
        report['schema']=='reborn-load-recovery-report-v1' and report['savePayloadIncluded'] is False
        and report['policy']['automaticRetry'] is False and report['policy']['saveReset'] is False
        and '995.reborn.save.v1' not in json.dumps(report),report)

    # Mobile containment is checked independently after all production controls exist.
    mobile,mobile_errors=new_page(browser,viewport={'width':844,'height':390})
    mobile.wait_for_function("window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",timeout=90_000)
    mobile_ui=mobile.evaluate("({width:document.documentElement.scrollWidth,viewport:innerWidth,controls:!!document.getElementById('ux-caption-mode'),load:!!document.getElementById('release-load-export')})")
    add('lower-mobile-layout-retains-accessibility-and-recovery-controls-without-horizontal-overflow',
        mobile_ui['controls'] and mobile_ui['load'] and mobile_ui['width']<=mobile_ui['viewport'],mobile_ui)
    mobile.close()

    production_errors=[e for e in errors if 'localStorage' not in e]
    production_errors += [e for e in mobile_errors if 'localStorage' not in e]
    add('pass49-production-integration-adds-no-browser-page-errors',len(production_errors)==0,production_errors)
    page.close();browser.close()

    # Write exact machine evidence before Playwright driver teardown. Some CI/container
    # builds can block indefinitely while closing the already-closed driver pipe.
    passed=sum(1 for x in checks if x['passed']);failed=len(checks)-passed
    report={'schema':'reborn-pass49-browser-evidence-v1','runtime':RUNTIME,'pass':58,'build':67,'tool':'Playwright Chromium / exact production page with locally fulfilled files','claims':{'physicalAudioApproval':False,'physicalAssistiveTechnologyReview':False,'physicalMobileQualification':False,'loadFailureAndExplicitRetryExecuted':True},'summary':{'passed':passed,'failed':failed},'checks':checks}
    EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print(json.dumps(report['summary'],indent=2),flush=True)
    # Chromium is closed and evidence is durable; bypass the inherited Playwright
    # pipe-cleanup stall without weakening or skipping any assertion.
    sys.stdout.flush();sys.stderr.flush();os._exit(1 if failed else 0)
