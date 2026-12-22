#!/usr/bin/env python3
from __future__ import annotations
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, wait_for_blackwater_audit, capture_blackwater_png

WORKSPACE=Path(__file__).resolve().parents[1]
EVIDENCE=WORKSPACE/'evidence'
REPORT=EVIDENCE/'pass57-browser.json'
RUNTIME='0.64.0-world-atmosphere-p067'
SCENES=['blackwater-motorworks-intro','blackwater-first-light','blackwater-mill-run','blackwater-harbor-run','blackwater-coast-road','blackwater-pursuit-alleys','blackwater-breaker-yard']
CLUSTERS=['motorworks','first-light','mill-district','harbor-waterfront','coast-road','pursuit-alleys','breaker-yard']
MODES={'blackwater-motorworks-intro':'free','blackwater-first-light':'free','blackwater-mill-run':'run','blackwater-harbor-run':'run','blackwater-coast-road':'run','blackwater-pursuit-alleys':'pursuit','blackwater-breaker-yard':'arena'}
checks=[]
def add(name,passed,actual=None):
    checks.append({'id':name,'passed':bool(passed),'actual':actual});print(('PASS ' if passed else 'FAIL ')+name)
records=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    errors_by_tier={}
    for tier,viewport in [('richDesktop',{'width':1280,'height':720}),('lowerMobile',{'width':844,'height':390})]:
        page,errors=new_page(browser,blackwater_audit=True,viewport=viewport)
        ready=wait_for_blackwater_audit(page);errors_by_tier[tier]=errors
        if tier=='richDesktop':
            add('pass57-blackwater-audit-loads-exact-candidate',ready.get('version')==RUNTIME,ready)
            presentation=ready.get('presentation',{})
            add('pass57-production-contract-is-live-and-approval-remains-pending',ready.get('presentationOk') is True and presentation.get('ownerWorldApproval')=='pending' and presentation.get('d06BlackwaterCoherence')=='pending',presentation)
            rich=presentation.get('richDesktop',{});balanced=presentation.get('balanced',{});mobile=presentation.get('lowerMobile',{})
            add('pass57-production-summary-meets-all-three-tier-floors',rich.get('props',0)>=1500 and balanced.get('props',0)>=650 and mobile.get('props',0)>=200,{'rich':rich,'balanced':balanced,'mobile':mobile})
            add('pass57-production-summary-preserves-all-activity-critical-objects',rich.get('activityCritical')==balanced.get('activityCritical')==mobile.get('activityCritical') and rich.get('activityCritical',0)>=500,{'rich':rich.get('activityCritical'),'balanced':balanced.get('activityCritical'),'mobile':mobile.get('activityCritical')})
            add('pass57-production-summary-covers-all-seven-clusters-and-activities',sorted(rich.get('clusters',{}))==sorted(CLUSTERS) and len(rich.get('activities',{}))==7,{'clusters':sorted(rich.get('clusters',{})),'activities':sorted(rich.get('activities',{}))})
        for scene in SCENES:
            data,meta=capture_blackwater_png(page,scene,tier)
            digest=hashlib.sha256(data).hexdigest();records.append({'scene':scene,'tier':tier,'sha256':digest,'bytes':len(data),'metadata':meta})
            presentation=meta.get('blackwaterPresentation',{})
            expected_floor=1500 if tier=='richDesktop' else 200
            mission=meta.get('mission',{})
            mode_ok=mission.get('mode')==MODES[scene]
            activity_mode_ok=(scene!='blackwater-pursuit-alleys' or mission.get('agents',[]).count('police')==3) and (scene!='blackwater-breaker-yard' or mission.get('agents',[]).count('raider')==3)
            passed=(meta.get('version')==RUNTIME and meta.get('id')==scene and presentation.get('schema')=='reborn-blackwater-presentation-v1' and presentation.get('contractId')=='blackwater-chapter-activity-coherence-v1' and presentation.get('objects',0)>=expected_floor and presentation.get('activityCriticalVisible',0)>=500 and sorted(presentation.get('clusters',[]))==sorted(CLUSTERS) and len(presentation.get('activities',[]))==7 and presentation.get('ownerWorldApproval')=='pending' and presentation.get('d06BlackwaterCoherence')=='pending' and mode_ok and activity_mode_ok)
            add(f'pass57-{tier}-{scene}-renders-production-activity-world',passed,{'sha256':digest,'bytes':len(data),'presentation':presentation,'mission':mission,'canvas':meta.get('canvas')})
        page.close()
    rich_record=next(item for item in records if item['scene']==SCENES[0] and item['tier']=='richDesktop')
    page,repeat_errors=new_page(browser,blackwater_audit=True,viewport={'width':1280,'height':720});wait_for_blackwater_audit(page);repeat_data,repeat_meta=capture_blackwater_png(page,SCENES[0],'richDesktop');page.close()
    rich_objects=next(item for item in records if item['tier']=='richDesktop')['metadata']['blackwaterPresentation']['objects']
    mobile_objects=next(item for item in records if item['tier']=='lowerMobile')['metadata']['blackwaterPresentation']['objects']
    add('pass57-rich-and-mobile-tiers-submit-different-presentation-budgets',rich_objects>mobile_objects,{'rich':rich_objects,'mobile':mobile_objects})
    add('pass57-repeated-Blackwater-capture-is-byte-identical',hashlib.sha256(repeat_data).hexdigest()==rich_record['sha256'],{'first':rich_record['sha256'],'repeat':hashlib.sha256(repeat_data).hexdigest(),'meta':repeat_meta})
    page,state_errors=new_page(browser,blackwater_audit=True,viewport={'width':960,'height':540});wait_for_blackwater_audit(page)
    before=page.evaluate('window.REBORN_PLAYER_FLOW_BRIDGE.snapshot()')
    capture_blackwater_png(page,'blackwater-pursuit-alleys','richDesktop')
    page.evaluate('window.REBORN_BLACKWATER_AUDIT.exit()')
    after=page.evaluate('window.REBORN_PLAYER_FLOW_BRIDGE.snapshot()')
    add('pass57-audit-exit-restores-the-player-flow-state',before.get('state')==after.get('state') and before.get('runtime')==after.get('runtime'),{'before':before,'after':after})
    page.close()
    relevant=[]
    for values in [*errors_by_tier.values(),repeat_errors,state_errors]:relevant.extend(item for item in values if 'localStorage' not in item and 'storage' not in item.lower())
    add('pass57-production-Blackwater-captures-add-no-browser-errors',len(relevant)==0,relevant)
    browser.close()
passed=sum(1 for item in checks if item['passed']);failed=len(checks)-passed
report={'schema':'reborn-pass57-browser-evidence-v1','runtime':RUNTIME,'pass':58,'build':67,'tool':'Playwright Chromium / exact production Blackwater capture path with locally fulfilled packaged files','claims':{'engineeringCandidate':True,'D06Complete':False,'ownerApproval':False,'physicalDeviceCertification':False,'rc':False,'ga':False},'summary':{'passed':passed,'failed':failed,'blocked':0,'total':len(checks)},'captures':records,'checks':checks}
EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
