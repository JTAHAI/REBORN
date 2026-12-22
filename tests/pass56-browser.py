#!/usr/bin/env python3
from __future__ import annotations
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, wait_for_world_audit, capture_world_png

WORKSPACE=Path(__file__).resolve().parents[1]
EVIDENCE=WORKSPACE/'evidence'
REPORT=EVIDENCE/'pass56-browser.json'
RUNTIME='0.64.0-world-atmosphere-p067'
SCENES=['world-town-office-police','world-cumberland-farms','world-fire-department','world-hurd-manor','world-mary-hurd-academy','world-pratt-whitney','world-noble-high-school']
CLUSTERS=['town-office-police','cumberland-farms','fire-department','hurd-manor','mary-hurd-academy','pratt-whitney','noble-high-school']
DISTRICTS=['town-office-police','cumberland-farms','fire-department','hurd-manor','olde-woolen-mill','allards-market','mary-hurd-academy','hannaford','pratt-whitney','noble-high-school','riverside-farm-stand']
checks=[]
def add(name,passed,actual=None):
    checks.append({'id':name,'passed':bool(passed),'actual':actual});print(('PASS ' if passed else 'FAIL ')+name)
records=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    errors_by_tier={}
    ready_by_tier={}
    for tier,viewport in [('richDesktop',{'width':1280,'height':720}),('lowerMobile',{'width':844,'height':390})]:
        page,errors=new_page(browser,world_audit=True,viewport=viewport)
        ready=wait_for_world_audit(page);ready_by_tier[tier]=ready;errors_by_tier[tier]=errors
        if tier=='richDesktop':
            add('pass56-world-audit-loads-exact-candidate',ready.get('version')==RUNTIME,ready)
            presentation=ready.get('worldPresentation',{})
            add('pass56-world-contract-is-live-and-approval-remains-pending',ready.get('worldPresentationOk') is True and presentation.get('ownerVisualApproval')=='pending' and presentation.get('d05WorldExpansion')=='pending',presentation)
            rich=presentation.get('richDesktop',{});balanced=presentation.get('balanced',{});mobile=presentation.get('lowerMobile',{})
            add('pass56-production-summary-meets-all-three-tier-floors',rich.get('props',0)>=3000 and balanced.get('props',0)>=1400 and mobile.get('props',0)>=300,{'rich':rich,'balanced':balanced,'mobile':mobile})
            add('pass56-production-summary-preserves-all-world-critical-objects',rich.get('worldCritical')==balanced.get('worldCritical')==mobile.get('worldCritical') and rich.get('worldCritical',0)>=200,{'rich':rich.get('worldCritical'),'balanced':balanced.get('worldCritical'),'mobile':mobile.get('worldCritical')})
            add('pass56-production-summary-covers-all-eleven-district-identities',presentation.get('richDesktop',{}).get('districtIds')==DISTRICTS, presentation.get('richDesktop',{}).get('districtIds'))
            add('pass56-rich-and-mobile-summaries-cover-all-seven-expanded-clusters',all(cluster in rich.get('clusters',{}) for cluster in CLUSTERS) and sorted(mobile.get('clusters',{}))==sorted(CLUSTERS),{'rich':sorted(rich.get('clusters',{})),'mobile':sorted(mobile.get('clusters',{}))})
        for scene in SCENES:
            data,meta=capture_world_png(page,scene,tier)
            digest=hashlib.sha256(data).hexdigest();records.append({'scene':scene,'tier':tier,'sha256':digest,'bytes':len(data),'metadata':meta})
            expansion=meta.get('worldExpansion',{})
            expected_floor=3000 if tier=='richDesktop' else 300
            passed=(meta.get('version')==RUNTIME and meta.get('id')==scene and expansion.get('schema')=='reborn-north-berwick-world-v1' and expansion.get('contractId')=='north-berwick-world-coherence-v1' and expansion.get('objects',0)>=expected_floor and expansion.get('worldCriticalVisible',0)>=200 and sorted(expansion.get('clusters',[]))==(sorted(CLUSTERS+['district-connectors']) if tier=='richDesktop' else sorted(CLUSTERS)) and expansion.get('ownerVisualApproval')=='pending' and expansion.get('d05WorldExpansion')=='pending')
            add(f'pass56-{tier}-{scene}-renders-expanded-production-district',passed,{'sha256':digest,'bytes':len(data),'worldExpansion':expansion,'canvas':meta.get('canvas')})
        page.close()
    rich_record=next(item for item in records if item['scene']==SCENES[0] and item['tier']=='richDesktop')
    page,repeat_errors=new_page(browser,world_audit=True,viewport={'width':1280,'height':720});wait_for_world_audit(page);repeat_data,repeat_meta=capture_world_png(page,SCENES[0],'richDesktop');page.close()
    rich_objects=next(item for item in records if item['tier']=='richDesktop')['metadata']['worldExpansion']['objects']
    mobile_objects=next(item for item in records if item['tier']=='lowerMobile')['metadata']['worldExpansion']['objects']
    add('pass56-rich-and-mobile-world-tiers-submit-different-object-budgets',rich_objects>mobile_objects,{'rich':rich_objects,'mobile':mobile_objects})
    add('pass56-repeated-world-capture-is-byte-identical',hashlib.sha256(repeat_data).hexdigest()==rich_record['sha256'],{'first':rich_record['sha256'],'repeat':hashlib.sha256(repeat_data).hexdigest(),'meta':repeat_meta})
    load_contract=page if False else None
    # Validate the exact eight-resource contract through a fresh production page.
    page,load_errors=new_page(browser,viewport={'width':960,'height':540})
    page.wait_for_function("window.REBORN_LOAD_RECOVERY && window.REBORN_LOAD_RECOVERY.contract",timeout=90_000)
    recovery=page.evaluate('window.REBORN_LOAD_RECOVERY.contract()')
    add('pass56-production-loader-binds-the-atomic-eight-resource-world-bundle',recovery.get('bundle',{}).get('id')=='north-berwick-driving-bundle-v3' and [item.get('id') for item in recovery.get('bundle',{}).get('resources',[])]==['world','vertical-slice','route-captures','driving-input','world-expansion','world-captures','world-atmosphere','atmosphere-captures'],recovery)
    page.close()
    relevant=[]
    for values in [*errors_by_tier.values(),repeat_errors,load_errors]: relevant.extend(item for item in values if 'localStorage' not in item and 'storage' not in item.lower())
    add('pass56-production-world-captures-add-no-browser-errors',len(relevant)==0,relevant)
    browser.close()
passed=sum(1 for item in checks if item['passed']);failed=len(checks)-passed
report={'schema':'reborn-pass56-browser-evidence-v1','runtime':RUNTIME,'pass':58,'build':67,'tool':'Playwright Chromium / exact production world-capture path with locally fulfilled packaged files','claims':{'engineeringCandidate':True,'D04Complete':False,'D05Complete':False,'ownerApproval':False,'physicalDeviceCertification':False,'rc':False,'ga':False},'summary':{'passed':passed,'failed':failed,'blocked':0,'total':len(checks)},'captures':records,'checks':checks}
EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
