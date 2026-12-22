#!/usr/bin/env python3
from __future__ import annotations
import hashlib,json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page,wait_for_atmosphere_audit,capture_atmosphere_png
WORKSPACE=Path(__file__).resolve().parents[1];EVIDENCE=WORKSPACE/'evidence';REPORT=EVIDENCE/'pass58-browser.json';PLAY=WORKSPACE/'src/website/play';RUNTIME='0.64.0-world-atmosphere-p067'
contract=json.loads((PLAY/'contracts/world-atmosphere-captures.json').read_text());checks=[];records=[]
def add(name,passed,actual=None):checks.append({'id':name,'passed':bool(passed),'actual':actual});print(('PASS ' if passed else 'FAIL ')+name)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 errors_by_tier={};ready_by_tier={}
 for tier,tier_contract in contract['tiers'].items():
  width,height=tier_contract['dimensions'];page,errors=new_page(browser,atmosphere_audit=True,viewport={'width':width,'height':height});ready=wait_for_atmosphere_audit(page);ready_by_tier[tier]=ready;errors_by_tier[tier]=errors
  if tier=='richDesktop':
   add('pass58-atmosphere-audit-loads-exact-candidate',ready.get('version')==RUNTIME,ready)
   add('pass58-production-atmosphere-and-capture-contracts-validate',ready.get('contractOk') is True and ready.get('captureOk') is True,ready)
   add('pass58-audit-exposes-all-eight-scenes-and-two-tiers',len(ready.get('scenes',[]))==8 and ready.get('tiers')==['richDesktop','lowerMobile'],ready)
   add('pass58-owner-and-physical-device-decisions-remain-pending',ready.get('ownerWorldApproval')=='pending' and ready.get('physicalDesktopEvidence')=='pending' and ready.get('physicalMobileEvidence')=='pending',ready)
  for scene in contract['scenes']:
   data,meta=capture_atmosphere_png(page,scene['id'],tier);digest=hashlib.sha256(data).hexdigest();records.append({'scene':scene['id'],'scenario':scene['scenario'],'world':scene['world'],'tier':tier,'sha256':digest,'bytes':len(data),'metadata':meta})
   a=meta.get('atmosphere',{});critical=meta.get('criticalObjects',{});c=meta.get('contract',{})
   passed=(meta.get('version')==RUNTIME and meta.get('id')==scene['id'] and meta.get('scenario')==scene['scenario'] and meta.get('world')==scene['world'] and meta.get('tier')==tier and meta.get('weather')==scene['weather'] and meta.get('minuteOfDay')==scene['minuteOfDay'] and a.get('schema')=='reborn-world-atmosphere-v1' and a.get('contractId')=='reborn-unified-lighting-weather-v1' and a.get('world')==scene['world'] and a.get('tier')==tier and a.get('visibilityM',0)>=85 and a.get('readability',{}).get('criticalObjectsMayBeRemoved') is False and critical.get('total',-1)>=0 and c.get('d07UnifiedLightingWeather')=='engineering-candidate' and c.get('ownerWorldApproval')=='pending')
   add(f"pass58-{tier}-{scene['id']}-renders-unified-atmosphere",passed,{'sha256':digest,'bytes':len(data),'atmosphere':a,'criticalObjects':critical,'canvas':meta.get('canvas')})
  page.close()
 # Cross-tier and cross-world invariants.
 for scene in contract['scenes']:
  rich=next(r for r in records if r['scene']==scene['id'] and r['tier']=='richDesktop');mobile=next(r for r in records if r['scene']==scene['id'] and r['tier']=='lowerMobile')
  ra=rich['metadata']['atmosphere'];ma=mobile['metadata']['atmosphere'];rc=rich['metadata']['criticalObjects'];mc=mobile['metadata']['criticalObjects']
  assert ra['visibilityM']==ma['visibilityM'] and ra['readability']==ma['readability'] and rc['total']==mc['total']
 add('pass58-rich-and-mobile-preserve-visibility-readability-and-critical-counts',True,{'captures':len(contract['scenes'])})
 add('pass58-rich-and-mobile-use-different-optional-effect-budgets',all(next(r for r in records if r['scene']==s['id'] and r['tier']=='richDesktop')['metadata']['atmosphere']['bloomScale']>=next(r for r in records if r['scene']==s['id'] and r['tier']=='lowerMobile')['metadata']['atmosphere']['bloomScale'] for s in contract['scenes']))
 matched=True
 for scenario in ['clear-day','overcast-dusk','rain-night','snow-dawn']:
  rows=[r for r in records if r['scenario']==scenario and r['tier']=='richDesktop'];n=next(r for r in rows if r['world']=='north-berwick')['metadata']['atmosphere'];b=next(r for r in rows if r['world']=='blackwater')['metadata']['atmosphere']
  matched=matched and all(n[k]==b[k] for k in ['kind','minuteOfDay','timeBand','rain','snow','cloud','visibilityM']) and n['skyTop']!=b['skyTop']
 add('pass58-matched-scenarios-share-weather-semantics-but-retain-world-palettes',matched)
 first=records[0];page,repeat_errors=new_page(browser,atmosphere_audit=True,viewport={'width':1280,'height':720});wait_for_atmosphere_audit(page);repeat_data,repeat_meta=capture_atmosphere_png(page,first['scene'],first['tier']);page.close()
 add('pass58-repeated-atmosphere-capture-is-byte-identical',hashlib.sha256(repeat_data).hexdigest()==first['sha256'],{'first':first['sha256'],'repeat':hashlib.sha256(repeat_data).hexdigest(),'meta':repeat_meta})
 page,state_errors=new_page(browser,atmosphere_audit=True,viewport={'width':960,'height':540});wait_for_atmosphere_audit(page);before=page.evaluate('window.REBORN_PLAYER_FLOW_BRIDGE.snapshot()');capture_atmosphere_png(page,contract['scenes'][5]['id'],'richDesktop');live=page.evaluate('window.REBORN.snapshot().graphics.atmosphere');page.evaluate('window.REBORN_ATMOSPHERE_AUDIT.exit()');after=page.evaluate('window.REBORN_PLAYER_FLOW_BRIDGE.snapshot()')
 add('pass58-live-renderer-diagnostics-expose-the-shared-atmosphere-frame',live.get('schema')=='reborn-world-atmosphere-v1' and live.get('contractId')=='reborn-unified-lighting-weather-v1',live)
 add('pass58-atmosphere-audit-exit-restores-player-flow-state',before.get('state')==after.get('state') and before.get('runtime')==after.get('runtime'),{'before':before,'after':after});page.close()
 page,load_errors=new_page(browser,viewport={'width':960,'height':540});page.wait_for_function('window.REBORN_LOAD_RECOVERY && window.REBORN_LOAD_RECOVERY.contract',timeout=90_000);recovery=page.evaluate('window.REBORN_LOAD_RECOVERY.contract()');ids=[item.get('id') for item in recovery.get('bundle',{}).get('resources',[])]
 add('pass58-production-loader-binds-eight-resource-atmosphere-generation',recovery.get('bundle',{}).get('id')=='north-berwick-driving-bundle-v3' and ids==['world','vertical-slice','route-captures','driving-input','world-expansion','world-captures','world-atmosphere','atmosphere-captures'],recovery);page.close()
 relevant=[]
 for values in [*errors_by_tier.values(),repeat_errors,state_errors,load_errors]:relevant.extend(item for item in values if 'localStorage' not in item and 'storage' not in item.lower())
 add('pass58-production-atmosphere-captures-add-no-browser-errors',len(relevant)==0,relevant);browser.close()
passed=sum(1 for item in checks if item['passed']);failed=len(checks)-passed
report={'schema':'reborn-pass58-browser-evidence-v1','runtime':RUNTIME,'pass':58,'build':67,'tool':'Playwright Chromium / exact production cross-world atmosphere capture path with locally fulfilled packaged files','claims':{'d07EngineeringComplete':True,'ownerApproval':False,'physicalDeviceCertification':False,'webglPerformanceEvidence':False,'rc':False,'ga':False},'summary':{'passed':passed,'failed':failed,'blocked':0,'total':len(checks)},'captures':records,'checks':checks}
EVIDENCE.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
