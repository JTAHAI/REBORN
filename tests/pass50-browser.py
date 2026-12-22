#!/usr/bin/env python3
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, install_local_routes, WEBSITE

WORKSPACE=Path(__file__).resolve().parents[1]
EVIDENCE=WORKSPACE/'evidence'
REPORT=EVIDENCE/'pass50-browser.json'
RUNTIME='0.64.0-world-atmosphere-p067'
checks=[]

def add(name:str, passed:bool, actual=None):
    checks.append({'id':name,'passed':bool(passed),'actual':actual})
    print(('PASS ' if passed else 'FAIL ')+name)

def home_html() -> str:
    html=(WEBSITE/'index.html').read_text(encoding='utf-8')
    return html.replace('<head>','<head><base href="https://reborn.local/">',1)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page,errors=new_page(browser,viewport={'width':1280,'height':720})
    page.wait_for_function("window.REBORN && window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",timeout=90_000)

    snap=page.evaluate('window.REBORN.snapshot()')
    p50=snap.get('pass50') or {}
    add('pass50-production-runtime-and-all-four-new-system-bridges-are-live',
        snap.get('version')==RUNTIME
        and p50.get('audio',{}).get('continuousInventory')==27
        and p50.get('ambience',{}).get('schema')=='reborn-ambience-runtime-v1'
        and p50.get('content',{}).get('schema')=='reborn-retained-content-runtime-v3'
        and p50.get('offlineShell',{}).get('schema')=='reborn-offline-shell-client-v2',p50)

    contracts=page.evaluate("({ambience:window.REBORN_AMBIENCE.contract(),audio:window.REBORN_AUDIO_PROVENANCE.contract(),content:window.REBORN_RETAINED_CONTENT.contract()})")
    add('production-contracts-pin-27-audio-layers-eight-ambience-layers-three-stories-and-six-echoes',
        len(contracts['audio']['continuousLayers'])==27
        and len(contracts['ambience']['layers'])==8
        and len(contracts['content']['passengerStories']['ids'])==3
        and len(contracts['content']['echoRoads']['anchors'])==6,contracts)

    mixes=page.evaluate("""
    () => ({
      town: RebornAmbience.mixFrame({world:'north-berwick',roadName:'Main Street',weather:'clear',minuteOfDay:720,active:true}),
      river: RebornAmbience.mixFrame({world:'north-berwick',landmark:'Riverside Farm Stand',weather:'rain',minuteOfDay:60,active:true}),
      harbor: RebornAmbience.mixFrame({world:'blackwater',activity:'run',weather:'clear',minuteOfDay:720,active:true}),
      arena: RebornAmbience.mixFrame({world:'blackwater',activity:'arena',weather:'snow',minuteOfDay:720,active:true})
    })
    """)
    add('world-aware-ambience-selects-distinct-town-river-harbor-and-arena-mixes',
        mixes['town']['region']=='commercial' and mixes['town']['layers']['amb-town']>0
        and mixes['river']['region']=='riverside' and mixes['river']['layers']['amb-water']>0 and mixes['river']['layers']['amb-rain']>0
        and mixes['harbor']['region']=='harbor' and mixes['harbor']['layers']['amb-water']>0
        and mixes['arena']['region']=='breaker-yard' and mixes['arena']['layers']['amb-industrial']>0 and mixes['arena']['layers']['amb-snow']>0,mixes)

    priority=page.evaluate("({voice:RebornAmbience.mixFrame({voiceActive:true,active:true}),event:RebornAmbience.mixFrame({eventActive:true,active:true})})")
    add('voice-and-event-priority-duck-the-production-mix-without-muting-priority-buses',
        priority['voice']['buses']['voice']==1 and priority['voice']['buses']['world']<1
        and priority['event']['buses']['events']==1 and priority['event']['buses']['vehicle']<1,priority)

    page.evaluate("window.REBORN_PLAYER_FLOW.action('free-drive')")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'",timeout=30_000)
    page.wait_for_timeout(450)
    live=page.evaluate("({audio:window.REBORN_AUDIO_PROVENANCE.snapshot(),ambience:window.REBORN_AMBIENCE.snapshot(),mix:window.REBORN_AUDIO_PROVENANCE.mix()})")
    add('actual-production-loop-submits-vehicle-and-world-mix-state',
        live['audio']['lastMix']['schema']=='reborn-vehicle-mix-v1'
        and live['ambience']['updates']>0
        and live['ambience']['last']['schema']=='reborn-world-ambience-mix-v1'
        and live['mix']['surface'] in ['asphalt','concrete','gravel','grass'],live)

    narrative=page.evaluate("""
    () => {
      const d=new RebornRetainedContent.Director(null,RebornRetainedContent.DEFAULT_CONTRACT);
      const stories=['long-way-home','last-part','first-snow'];
      d.syncPassenger({completed:stories,history:stories.map((story,i)=>({story,outcome:'choice-'+i}))});
      const ids=RebornRetainedContent.DEFAULT_CONTRACT.echoRoads.anchors;
      const visits=Object.fromEntries(ids.map(id=>[id,{present:true,memory:true,choice:'place'}]));
      d.syncEcho({visits,completed:true},{type:'complete',id:'echo-all',eventId:'echo-complete'});
      return {snapshot:d.snapshot(),completion:d.completion()};
    }
    """)
    add('all-three-passenger-stories-and-six-two-era-echo-anchors-close-only-the-g04-player-flag',
        narrative['completion']['passengerStories']==3
        and narrative['completion']['echoPresent']==6
        and narrative['completion']['echoMemory']==6
        and narrative['completion']['echoChoices']==6
        and narrative['completion']['g04PlayerCompletion'] is True
        and narrative['completion']['storyComplete'] is False,narrative['completion'])

    upgraded=page.evaluate("""
    () => {
      const raw=RebornRetainedContent.defaults();raw.narrative={passengers:{attempts:0,interruptions:0,completed:['long-way-home','last-part'],outcomes:{'long-way-home':'home'},seenEvents:[]},echoes:{present:['town-office-police'],memory:[],choices:{},completed:false,seenEvents:[]}};const d=new RebornRetainedContent.Director(raw,RebornRetainedContent.DEFAULT_CONTRACT);
      d.syncPassenger({completed:['long-way-home','last-part','first-snow'],history:[{story:'first-snow',outcome:'snow'}]});
      return d.snapshot();
    }
    """)
    add('upgraded-narrative-state-is-sanitized-and-extended-without-erasing-prior-progress',
        upgraded['state']['narrative']['passengers']['completed']==['long-way-home','last-part','first-snow']
        and upgraded['state']['narrative']['passengers']['outcomes'].get('long-way-home')=='home'
        and upgraded['state']['narrative']['echoes']['present']==['town-office-police'],upgraded['state']['narrative'])

    manifest=page.evaluate("""
    async () => {
      const response=await fetch('shell-manifest.json',{cache:'no-store'});
      const raw=await response.json();
      const validated=RebornOfflineShell.validateManifest(raw);
      return {schema:validated.schema,generation:validated.generation,assetCount:validated.assetCount,totalBytes:validated.totalBytes,policy:validated.policy,first:validated.assets[0],last:validated.assets.at(-1)};
    }
    """)
    add('generated-complete-shell-manifest-validates-in-the-production-browser',
        manifest['schema']=='reborn-offline-shell-manifest-v1'
        and manifest['assetCount']>=85 and manifest['totalBytes']>20_000_000
        and manifest['policy']['completeStaticShell'] is True
        and manifest['policy']['preserveSaveData'] is True
        and manifest['policy']['explicitRepair'] is True,manifest)

    asset_proof=page.evaluate("""
    async () => {
      const manifest=RebornOfflineShell.validateManifest(await (await fetch('shell-manifest.json')).json());
      const asset=manifest.assets.find(x=>x.path==='ambience-system.js');
      const response=await fetch(asset.path);const bytes=new Uint8Array(await response.arrayBuffer());
      const digest=RebornPhotoModeCore.sha256BytesSync(bytes);
      const result=RebornOfflineShell.validateResponseMeta(asset,{status:response.status,redirected:response.redirected,contentType:response.headers.get('content-type'),bytes:bytes.byteLength,sha256:digest});
      return {asset,result};
    }
    """)
    add('browser-verifies-a-real-shell-file-by-status-type-size-and-sha256',asset_proof['result']['ok'] is True,asset_proof)

    negative=page.evaluate("""
    async () => {
      const manifest=RebornOfflineShell.validateManifest(await (await fetch('shell-manifest.json')).json());
      const asset=manifest.assets.find(x=>x.path.endsWith('.js'));
      return RebornOfflineShell.validateResponseMeta(asset,{status:200,redirected:false,contentType:'text/html',bytes:asset.bytes,sha256:asset.sha256});
    }
    """)
    add('offline-verifier-rejects-html-masquerading-as-a-shell-script',negative['ok'] is False and negative['reason']=='content-type',negative)

    repair=page.evaluate("""
    async () => {
      const manifest=RebornOfflineShell.validateManifest(await (await fetch('shell-manifest.json')).json());
      const plan=RebornOfflineShell.repairPlan(manifest,[]);
      return {repairCount:plan.repair.length,assetCount:manifest.assetCount,saveMutation:plan.saveMutation,activateAutomatically:plan.activateAutomatically,previousGenerationFallback:plan.previousGenerationFallback};
    }
    """)
    add('empty-cache-repair-plan-covers-the-entire-shell-without-save-mutation-or-auto-activation',
        repair['repairCount']==repair['assetCount'] and repair['saveMutation'] is False
        and repair['activateAutomatically'] is False and repair['previousGenerationFallback'] is True,repair)

    offline_ui=page.evaluate("({check:!!document.getElementById('offline-shell-check'),repair:!!document.getElementById('offline-shell-repair'),status:document.getElementById('offline-shell-status')?.textContent||'',width:document.documentElement.scrollWidth,viewport:innerWidth})")
    add('production-settings-expose-explicit-check-and-repair-with-save-preservation-copy-and-no-overflow',
        offline_ui['check'] and offline_ui['repair'] and 'SAVES UNTOUCHED' in offline_ui['status'] and offline_ui['width']<=offline_ui['viewport'],offline_ui)

    mobile,mobile_errors=new_page(browser,viewport={'width':844,'height':390})
    mobile.wait_for_function("window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",timeout=90_000)
    mobile_ui=mobile.evaluate("({width:document.documentElement.scrollWidth,viewport:innerWidth,check:!!document.getElementById('offline-shell-check'),content:!!document.getElementById('retained-content-summary')})")
    add('lower-mobile-game-layout-retains-offline-and-content-controls-without-horizontal-overflow',mobile_ui['check'] and mobile_ui['content'] and mobile_ui['width']<=mobile_ui['viewport'],mobile_ui)
    mobile.close()

    # Visitor-facing root site at four representative layouts.
    root_errors=[]
    layout_results=[]
    for width,height in [(1920,1080),(1366,768),(844,390),(390,844)]:
        root=browser.new_page(viewport={'width':width,'height':height},device_scale_factor=1)
        root.on('pageerror',lambda error: root_errors.append(f'pageerror: {error}'))
        root.on('console',lambda message: root_errors.append(f'console {message.type}: {message.text}') if message.type=='error' else None)
        install_local_routes(root)
        root.set_content(home_html(),wait_until='domcontentloaded',timeout=30_000)
        root.wait_for_timeout(250)
        layout_results.append(root.evaluate("({width:document.documentElement.scrollWidth,viewport:innerWidth,build:document.body.innerText.includes('BUILD 067'),cards:document.querySelectorAll('.visitor-grid article').length,engineering:!!document.querySelector('.engineering-index'),download:document.querySelector('a[href*=\"REBORN-PASS-58-WORLD-ATMOSPHERE-Standalone.zip\"]')?.getAttribute('href')||''})"))
        root.close()
    add('visitor-first-homepage-is-contained-at-desktop-landscape-and-portrait-mobile-widths',all(x['width']<=x['viewport'] and x['build'] and x['cards']==4 and x['engineering'] and 'PASS-58' in x['download'] for x in layout_results),layout_results)

    root=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=1)
    install_local_routes(root);root.set_content(home_html(),wait_until='domcontentloaded',timeout=30_000)
    root.evaluate("() => {const toggle=document.querySelector('.nav-toggle');toggle.focus();toggle.click();}")
    root.wait_for_timeout(80)
    focus=root.evaluate("() => {const toggle=document.querySelector('.nav-toggle');const nav=document.getElementById('site-nav');const first=nav.querySelector('a,button');return {expanded:toggle.getAttribute('aria-expanded'),hidden:nav.getAttribute('aria-hidden'),inert:nav.inert,firstFocused:document.activeElement===first};}")
    add('mobile-navigation-opens-with-aria-state-inert-cleared-and-focus-moved-inside',focus['expanded']=='true' and focus['hidden']=='false' and focus['inert'] is False and focus['firstFocused'] is True,focus)
    root.keyboard.press('Escape')
    escaped=root.evaluate("({expanded:document.querySelector('.nav-toggle').getAttribute('aria-expanded'),hidden:document.getElementById('site-nav').getAttribute('aria-hidden'),inert:document.getElementById('site-nav').inert,toggleFocused:document.activeElement===document.querySelector('.nav-toggle')})")
    add('escape-closes-mobile-navigation-restores-inert-and-returns-toggle-focus',escaped['expanded']=='false' and escaped['hidden']=='true' and escaped['inert'] is True and escaped['toggleFocused'] is True,escaped)
    root.close()

    zoom=browser.new_page(viewport={'width':1280,'height':720},device_scale_factor=1)
    install_local_routes(zoom);zoom.set_content(home_html(),wait_until='domcontentloaded',timeout=30_000)
    zoom.evaluate("document.documentElement.style.fontSize='200%'")
    zoom_result=zoom.evaluate("({width:document.documentElement.scrollWidth,viewport:innerWidth,tribute:!!document.getElementById('tribute'),project:!!document.getElementById('project')})")
    add('homepage-remains-contained-at-two-hundred-percent-text-size',zoom_result['width']<=zoom_result['viewport'] and zoom_result['tribute'] and zoom_result['project'],zoom_result)
    zoom.close()

    reduced=browser.new_page(viewport={'width':1280,'height':720},device_scale_factor=1,reduced_motion='reduce')
    install_local_routes(reduced);reduced.set_content(home_html(),wait_until='domcontentloaded',timeout=30_000);reduced.wait_for_timeout(100)
    reduced_result=reduced.evaluate("({hidden:[...document.querySelectorAll('[data-reveal]')].filter(x=>!x.classList.contains('is-visible')).length,motion:matchMedia('(prefers-reduced-motion: reduce)').matches})")
    add('reduced-motion-homepage-reveals-content-without-animation-dependency',reduced_result['motion'] is True and reduced_result['hidden']==0,reduced_result)
    reduced.close()

    production_errors=[e for e in errors if 'localStorage' not in e]
    production_errors += [e for e in mobile_errors if 'localStorage' not in e]
    production_errors += root_errors
    add('pass50-production-and-tribute-integration-add-no-browser-page-errors',len(production_errors)==0,production_errors)
    page.close();browser.close()

passed=sum(1 for x in checks if x['passed']);failed=len(checks)-passed
report={'schema':'reborn-pass50-browser-evidence-v1','runtime':RUNTIME,'pass':54,'build':63,'tool':'Playwright Chromium / exact production and visitor pages with locally fulfilled packaged files','claims':{'physicalAudioApproval':False,'physicalOfflineRepairQualification':False,'physicalMobileQualification':False,'ownerApproval':False,'productionAmbienceExecuted':True,'narrativeProjectionExecuted':True,'shellHashVerificationExecuted':True,'responsiveTributeSiteExecuted':True},'summary':{'passed':passed,'failed':failed,'total':len(checks)},'checks':checks}
EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps(report['summary'],indent=2))
if failed: raise SystemExit(1)
