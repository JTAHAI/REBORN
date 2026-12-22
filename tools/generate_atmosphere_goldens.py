from __future__ import annotations
import argparse,hashlib,json,sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
WORKSPACE=Path(__file__).resolve().parents[1];sys.path.insert(0,str(WORKSPACE/'tests'))
from browser_harness import capture_atmosphere_png,new_page,wait_for_atmosphere_audit  # noqa: E402
PLAY=WORKSPACE/'src/website/play';CONTRACT_PATH=PLAY/'contracts/world-atmosphere-captures.json';ATMOSPHERE_PATH=PLAY/'contracts/world-atmosphere-contract.json';OUTPUT=PLAY/'audit/atmosphere-captures/canvas-compatibility';RUNTIME='0.64.0-world-atmosphere-p067';APPROVED_ON='2026-11-25'
def sha256(data:bytes)->str:return hashlib.sha256(data).hexdigest()
def filename(scene:str,tier:str)->str:return f'{scene}--{tier}.png'
def main()->int:
 parser=argparse.ArgumentParser(description='Generate explicitly approved cross-world atmosphere baselines.');parser.add_argument('--approve',action='store_true');args=parser.parse_args()
 if not args.approve:raise SystemExit('Refusing to refresh atmosphere baselines without --approve')
 contract_bytes=CONTRACT_PATH.read_bytes();atmosphere_bytes=ATMOSPHERE_PATH.read_bytes();contract=json.loads(contract_bytes);atmosphere=json.loads(atmosphere_bytes);OUTPUT.mkdir(parents=True,exist_ok=True);records=[];errors_by_tier={};ready_summary=None
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
  for tier,tier_contract in contract['tiers'].items():
   width,height=tier_contract['dimensions'];page,errors=new_page(browser,atmosphere_audit=True,viewport={'width':width,'height':height});ready=wait_for_atmosphere_audit(page)
   if ready['renderer']!='Canvas 3D compatibility':raise SystemExit(f"Expected compatibility renderer for {tier}, got {ready['renderer']}")
   if ready['version']!=RUNTIME:raise SystemExit(f"Expected runtime {RUNTIME}, got {ready['version']}")
   if ready_summary is None:ready_summary=ready
   for scene in contract['scenes']:
    data,metadata=capture_atmosphere_png(page,scene['id'],tier);target=OUTPUT/filename(scene['id'],tier);target.write_bytes(data)
    with Image.open(target) as image:dimensions=[image.width,image.height]
    if dimensions!=[width,height]:raise SystemExit(f"{scene['id']} / {tier} dimensions {dimensions} do not match {[width,height]}")
    records.append({'id':scene['id'],'tier':tier,'scenario':scene['scenario'],'world':scene['world'],'label':scene['label'],'weather':scene['weather'],'minuteOfDay':scene['minuteOfDay'],'file':target.name,'sha256':sha256(data),'bytes':len(data),'dimensions':dimensions,'metadata':metadata})
   errors_by_tier[tier]=[error for error in errors if 'localStorage' not in error and 'storage' not in error.lower()];page.close()
  browser.close()
 records.sort(key=lambda item:(str(item['tier']),str(item['id'])))
 manifest={'schema':'reborn-world-atmosphere-capture-manifest-v1','project':'99½ REBORN','runtime':RUNTIME,'approvedOn':APPROVED_ON,'purpose':'Expected production pixels for four matched time/weather scenarios in North Berwick and Blackwater at rich-desktop and lower-mobile tiers. Engineering baseline only; not owner approval or physical-device evidence.','atmosphereContract':{'schema':atmosphere['schema'],'id':atmosphere['id'],'sha256':sha256(atmosphere_bytes),'worldCount':len(atmosphere['worlds']),'weatherCount':len(atmosphere['weatherKinds'])},'captureContract':{'schema':contract['schema'],'id':contract['id'],'sha256':sha256(contract_bytes),'sceneCount':len(contract['scenes']),'scenarioCount':len(set(item['scenario'] for item in contract['scenes'])),'tiers':list(contract['tiers'])},'browser':{'engine':'Chromium','executable':'/usr/bin/chromium','launchFlags':['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],'deviceScaleFactor':1,'renderer':'Canvas 3D compatibility'},'comparisonPolicy':{'requiredCaptures':len(contract['scenes'])*len(contract['tiers']),'maxChangedPixelRatio':0.0,'maxChannelDelta':0,'candidateRepeatMustBeByteIdentical':True,'criticalObjectsMayBeRemoved':False,'note':'Environment-local deterministic image gate. It does not certify WebGL performance, physical devices, owner approval, RC or GA.'},'ready':ready_summary,'captures':records,'recordedPageErrors':errors_by_tier,'approval':contract['approval']}
 (OUTPUT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps({'status':'written','captures':len(records),'output':str(OUTPUT)},indent=2));return 0
if __name__=='__main__':raise SystemExit(main())
