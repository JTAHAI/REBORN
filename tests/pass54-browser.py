#!/usr/bin/env python3
from __future__ import annotations
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, install_local_routes, WEBSITE

WORKSPACE=Path(__file__).resolve().parents[1]
EVIDENCE=WORKSPACE/'evidence'
REPORT=EVIDENCE/'pass54-browser.json'
RUNTIME='0.64.0-world-atmosphere-p067'
checks=[]
def add(name,passed,actual=None):
    checks.append({'id':name,'passed':bool(passed),'actual':actual});print(('PASS ' if passed else 'FAIL ')+name)
def site_html(relative):
    html=(WEBSITE/relative/'index.html').read_text(encoding='utf-8')
    return html.replace('<head>',f'<head><base href="https://reborn.local/{relative}/">',1)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page,errors=new_page(browser,viewport={'width':1280,'height':720})
    page.wait_for_function("window.REBORN && window.RebornQualificationRecorder?.ready?.().ready && window.REBORN_QUALIFICATION_LAB?.snapshot?.().installed && window.REBORN_PLAYER_FLOW_BRIDGE?.snapshot?.().worldReady",timeout=90_000)
    snap=page.evaluate("window.RebornQualificationRecorder.snapshot()")
    add('pass54-recorder-loads-exact-candidate',snap.get('ready') is True and snap.get('contract')=={'schema':'reborn-qualification-contract-v1','runtime':RUNTIME,'pass':58,'build':67},snap)
    lab=page.evaluate("window.REBORN_QUALIFICATION_LAB.snapshot()")
    add('pass54-local-lab-is-installed-with-no-certification-claim',lab.get('installed') is True and lab.get('localOnly') is True and lab.get('networkUpload') is False and lab.get('physicalEvidenceClaimed') is False,lab)
    hidden=page.evaluate("document.querySelector('#reborn-qualification-button')?.hidden")
    add('pass54-qualification-button-stays-off-ordinary-player-path',hidden is True,hidden)
    chord_source=(WEBSITE/'play'/'qualification-lab.js').read_text(encoding='utf-8')
    exact_chord=("event.ctrlKey&&event.altKey&&!event.metaKey&&!event.shiftKey" in chord_source and "event.code==='KeyQ'" in chord_source and "addEventListener('keydown'" in chord_source)
    opened=page.evaluate("() => {window.REBORN_QUALIFICATION_LAB.show();return {open:window.REBORN_QUALIFICATION_LAB.snapshot().open,hidden:document.querySelector('#reborn-qualification-dialog').hidden};}")
    add('pass54-local-recorder-opens-and-source-pins-exact-ctrl-alt-q',exact_chord and opened.get('open') is True and opened.get('hidden') is False,{'sourcePinsExactChord':exact_chord,**opened})
    session=page.evaluate("""
    () => {
      RebornQualificationRecorder.begin('desktopChromiumIntegrated','mixedWeather30');
      RebornQualificationRecorder.phase('steady-driving');
      const base=performance.now();
      for(let i=0;i<8;i++)RebornQualificationRecorder.recordFrame({timestamp:base+i*16.6667,appState:'play',frameCap:60,resolutionScale:1,qualityTier:'richDesktop',governor:'nominal',world:'north-berwick',weather:'clear'});
      RebornQualificationRecorder.phase('menu');
      RebornQualificationRecorder.recordFrame({timestamp:base+200,appState:'menu',frameCap:30,resolutionScale:1});
      return RebornQualificationRecorder.snapshot();
    }
    """)
    add('pass54-browser-session-records-active-presented-frames',session.get('session',{}).get('performance',{}).get('activeSeconds',0)>0 and session.get('session',{}).get('performance',{}).get('averagePresentedFps',0)>50,session.get('session'))
    add('pass54-browser-session-separates-menu-frames',session.get('session',{}).get('excluded',{}).get('frames',0)>=1 and session.get('session',{}).get('excluded',{}).get('byPhase',{}).get('menu',0)>=1,session.get('session',{}).get('excluded'))
    pure=page.evaluate("""
    () => {
      const c=RebornQualificationRecorder.validateContract(window.RebornQualificationRecorder.ready().contract);
      return c;
    }
    """)
    add('pass54-ready-contract-remains-local-only',pure.get('physicalEvidence',{}).get('localOnly') is True and pure.get('physicalEvidence',{}).get('networkUpload') is False,pure.get('physicalEvidence'))
    state=page.evaluate("""
    () => {
      RebornQualificationRecorder.markEvent('clear-weather-driving',{source:'browser'});
      RebornQualificationRecorder.reviewSession({hitchReviewComplete:true,resultReviewed:true});
      RebornQualificationRecorder.attestDevice({physicalDevice:true,reviewer:'Automated browser',deviceModel:'Headless Chromium',osVersion:'container',browserVersion:navigator.userAgent});
      return RebornQualificationRecorder.finalize();
    }
    """)
    add('pass54-short-browser-session-cannot-qualify',state.get('physicalEvidenceReady') is False and state.get('performance',{}).get('checks',{}).get('duration') is False,state)
    bundle=page.evaluate("window.RebornQualificationRecorder.bundle()")
    add('pass54-export-bundle-is-local-only-and-bound-to-runtime',bundle.get('runtime')==RUNTIME and bundle.get('localOnly') is True and bundle.get('networkUpload') is False,bundle)
    add('pass54-aggregate-keeps-j02-and-j03-open',bundle.get('aggregate',{}).get('gates')=={'J02':False,'J03':False} and 'J02-owner-matrix-approval' in bundle.get('aggregate',{}).get('pending',[]),bundle.get('aggregate'))
    rejection=page.evaluate("""
    () => {const value=RebornQualificationRecorder.bundle();value.runtime='0.0.0-wrong';try{RebornQualificationRecorder.importEvidenceText(JSON.stringify(value));return 'accepted';}catch(error){return String(error.message||error);}}
    """)
    add('pass54-cross-runtime-import-is-rejected',rejection!='accepted' and 'exact candidate' in rejection.lower(),rejection)
    contract=page.evaluate("fetch('./contracts/qualification-contract.json').then(async r=>({status:r.status,type:r.headers.get('content-type'),body:await r.json()}))")
    add('pass54-qualification-contract-loads-as-json',contract.get('status')==200 and 'json' in (contract.get('type') or '').lower(),{'status':contract.get('status'),'type':contract.get('type')})
    body=contract.get('body',{})
    add('pass54-contract-closes-only-j01',body.get('workOrders',{}).get('J01',{}).get('status')=='engineering-complete' and body.get('claims',{}).get('J02OwnerApproved') is False and body.get('claims',{}).get('J03PhysicalEvidenceComplete') is False,body.get('claims'))
    source=page.evaluate("""
    () => ({game:window.REBORN.version,core:window.RebornCore.VERSION,boundaries:window.REBORN_SOURCE_BOUNDARIES.snapshot(),qualification:window.RebornQualificationRecorder.ready().contract})
    """)
    add('pass54-production-runtime-remains-live-after-recorder-integration',source.get('game')==RUNTIME and source.get('core')==RUNTIME and source.get('boundaries',{}).get('allLoaded') is True,source)
    relevant=[x for x in errors if 'localStorage' not in x and 'storage' not in x.lower()]
    add('pass54-production-page-adds-no-browser-errors',len(relevant)==0,relevant)
    page.close()

    proof_results=[];proof_errors=[]
    for viewport in ({'width':1280,'height':720},{'width':390,'height':844}):
        proof=browser.new_page(viewport=viewport,device_scale_factor=1)
        proof.on('pageerror',lambda error:proof_errors.append(f'pageerror: {error}'))
        proof.on('console',lambda message:proof_errors.append(f'console {message.type}: {message.text}') if message.type=='error' else None)
        install_local_routes(proof);proof.set_content(site_html('qualification'),wait_until='domcontentloaded',timeout=30_000);proof.wait_for_timeout(100)
        proof_results.append(proof.evaluate("""
        () => ({scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,heading:document.querySelector('h1')?.textContent||'',pass54:document.body.innerText.includes('PASS 54'),build63:document.body.innerText.includes('BUILD 067'),contract:!!document.querySelector('a[href="/play/contracts/qualification-contract.json"]'),j02Open:document.body.innerText.includes('J02')&&document.body.innerText.toLowerCase().includes('pending'),j03Open:document.body.innerText.includes('J03')&&document.body.innerText.toLowerCase().includes('physical')})
        """));proof.close()
    add('pass54-qualification-page-is-contained-on-desktop-and-mobile',all(x['scrollWidth']<=x['viewport'] and x['heading'] and x['pass54'] and x['build63'] and x['contract'] for x in proof_results),proof_results)
    add('pass54-proof-page-keeps-owner-and-hardware-gates-open',all(x['j02Open'] and x['j03Open'] for x in proof_results),proof_results)
    add('pass54-proof-page-adds-no-browser-errors',len(proof_errors)==0,proof_errors)
    browser.close()

passed=sum(1 for x in checks if x['passed']);failed=len(checks)-passed
report={'schema':'reborn-pass54-browser-evidence-v1','runtime':RUNTIME,'pass':58,'build':67,'tool':'Playwright Chromium / exact production and qualification proof pages with locally fulfilled packaged files','claims':{'J01':'production-browser-tested-engineering-complete','J02OwnerApproved':False,'J03PhysicalEvidenceComplete':False,'ownerApproval':False,'physicalDeviceCertification':False,'rc':False,'ga':False},'summary':{'passed':passed,'failed':failed,'blocked':0,'total':len(checks)},'checks':checks}
EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
