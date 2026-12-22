#!/usr/bin/env python3
from __future__ import annotations
import hashlib,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page,wait_for_route_audit,capture_route_png
WORKSPACE=Path(__file__).resolve().parents[1]
EVIDENCE=WORKSPACE/'evidence';REPORT=EVIDENCE/'pass55-browser.json'
RUNTIME='0.64.0-world-atmosphere-p067'
SCENES=['slice-town-mill','slice-neighborhood-market','slice-commercial-hannaford','slice-rural-riverside','slice-return-downtown']
CLUSTERS=['commercial','corridor','downtown','market','mill','rural']
checks=[]
def add(name,passed,actual=None):
    checks.append({'id':name,'passed':bool(passed),'actual':actual});print(('PASS ' if passed else 'FAIL ')+name)
records=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    pages=[]
    ready_by_tier={}
    errors_by_tier={}
    for tier,viewport in [('richDesktop',{'width':1280,'height':720}),('lowerMobile',{'width':844,'height':390})]:
        page,errors=new_page(browser,route_audit=True,viewport=viewport);pages.append(page);ready=wait_for_route_audit(page);ready_by_tier[tier]=ready;errors_by_tier[tier]=errors
        if tier=='richDesktop':
            add('pass55-route-audit-loads-exact-candidate',ready.get('version')==RUNTIME,ready)
            add('pass55-presentation-contract-is-live-and-owner-pending',ready.get('presentationOk') is True and ready.get('presentation',{}).get('ownerVisualApproval')=='pending',ready.get('presentation'))
            rich=ready.get('presentation',{}).get('richDesktop',{});mobile=ready.get('presentation',{}).get('lowerMobile',{})
            add('pass55-production-summary-has-bounded-rich-and-mobile-counts',rich.get('props',0)>=1000 and mobile.get('props',0)>=200,{'rich':rich,'mobile':mobile})
            add('pass55-production-summary-preserves-route-critical-count',rich.get('routeCritical')==mobile.get('routeCritical') and rich.get('routeCritical',0)>100,{'rich':rich.get('routeCritical'),'mobile':mobile.get('routeCritical')})
            add('pass55-production-summary-covers-all-five-clusters-and-corridor',sorted(rich.get('clusters',{}))==CLUSTERS and sorted(mobile.get('clusters',{}))==CLUSTERS,{'rich':sorted(rich.get('clusters',{})),'mobile':sorted(mobile.get('clusters',{}))})
        for scene in SCENES:
            data,meta=capture_route_png(page,scene,tier)
            digest=hashlib.sha256(data).hexdigest();records.append({'scene':scene,'tier':tier,'sha256':digest,'bytes':len(data),'metadata':meta})
            presentation=meta.get('presentation',{})
            passed=(meta.get('version')==RUNTIME and meta.get('id')==scene and presentation.get('schema')=='reborn-north-berwick-presentation-v1' and presentation.get('contractId')=='north-berwick-route-coherence-v1' and presentation.get('objects',0)>= (1000 if tier=='richDesktop' else 200) and presentation.get('routeCriticalVisible',0)>100 and sorted(presentation.get('clusters',[]))==CLUSTERS and presentation.get('ownerVisualApproval')=='pending' and presentation.get('d04OwnerAcceptance')=='pending' and presentation.get('d05WorldExpansion')=='pending')
            add(f'pass55-{tier}-{scene}-renders-coherent-production-scene',passed,{'sha256':digest,'bytes':len(data),'presentation':presentation,'canvas':meta.get('canvas')})
        page.close()
    rich_record=next(x for x in records if x['scene']==SCENES[0] and x['tier']=='richDesktop')
    page,repeat_errors=new_page(browser,route_audit=True,viewport={'width':1280,'height':720});wait_for_route_audit(page);repeat_data,repeat_meta=capture_route_png(page,SCENES[0],'richDesktop');page.close()
    add('pass55-rich-and-mobile-tiers-submit-different-object-budgets',next(x for x in records if x['tier']=='richDesktop')['metadata']['presentation']['objects']>next(x for x in records if x['tier']=='lowerMobile')['metadata']['presentation']['objects'],{'rich':next(x for x in records if x['tier']=='richDesktop')['metadata']['presentation']['objects'],'mobile':next(x for x in records if x['tier']=='lowerMobile')['metadata']['presentation']['objects']})
    add('pass55-repeated-production-capture-is-byte-identical',hashlib.sha256(repeat_data).hexdigest()==rich_record['sha256'],{'first':rich_record['sha256'],'repeat':hashlib.sha256(repeat_data).hexdigest(),'meta':repeat_meta})
    relevant=[]
    for values in [*errors_by_tier.values(),repeat_errors]: relevant.extend(x for x in values if 'localStorage' not in x and 'storage' not in x.lower())
    add('pass55-production-captures-add-no-browser-errors',len(relevant)==0,relevant)
    browser.close()
passed=sum(1 for x in checks if x['passed']);failed=len(checks)-passed
report={'schema':'reborn-pass55-browser-evidence-v1','runtime':RUNTIME,'pass':58,'build':67,'tool':'Playwright Chromium / exact production route-capture path with locally fulfilled packaged files','claims':{'engineeringCandidate':True,'D04Complete':False,'D05Complete':False,'ownerApproval':False,'physicalDeviceCertification':False,'rc':False,'ga':False},'summary':{'passed':passed,'failed':failed,'blocked':0,'total':len(checks)},'captures':records,'checks':checks}
EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
