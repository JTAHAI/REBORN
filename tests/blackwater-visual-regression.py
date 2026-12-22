from __future__ import annotations
import hashlib,io,json,os,sys
from pathlib import Path
from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright
from browser_harness import WORKSPACE,capture_blackwater_png,new_page,wait_for_blackwater_audit
PLAY=WORKSPACE/'src/website/play';CONTRACT_PATH=PLAY/'contracts/blackwater-captures.json';PRESENTATION_PATH=PLAY/'contracts/blackwater-presentation-contract.json';GOLDEN=PLAY/'audit/blackwater-captures/canvas-compatibility';MANIFEST=GOLDEN/'manifest.json';EVIDENCE=WORKSPACE/'evidence/blackwater-visual-regression';REPORT=WORKSPACE/'evidence/blackwater-visual-regression.json';RUNTIME='0.64.0-world-atmosphere-p067'
def sha256(data:bytes)->str:return hashlib.sha256(data).hexdigest()
def compare(expected_bytes:bytes,actual_bytes:bytes,diff_path:Path)->dict[str,object]:
    expected=Image.open(io.BytesIO(expected_bytes)).convert('RGBA');actual=Image.open(io.BytesIO(actual_bytes)).convert('RGBA')
    if expected.size!=actual.size:return {'dimensionsMatch':False,'expected':list(expected.size),'actual':list(actual.size),'passed':False}
    ea=np.asarray(expected,dtype=np.int16);aa=np.asarray(actual,dtype=np.int16);delta=np.abs(ea-aa);changed=int(np.count_nonzero(np.any(delta!=0,axis=2)));max_delta=int(delta.max(initial=0));absolute_sum=int(delta.sum(dtype=np.int64));squared_sum=int(np.square(delta,dtype=np.int64).sum(dtype=np.int64));pixel_count=expected.width*expected.height;samples=pixel_count*4
    diff_path.parent.mkdir(parents=True,exist_ok=True);Image.fromarray(delta.astype(np.uint8),mode='RGBA').save(diff_path)
    return {'dimensionsMatch':True,'dimensions':[expected.width,expected.height],'changedPixels':changed,'changedPixelRatio':changed/pixel_count,'maxChannelDelta':max_delta,'meanAbsoluteChannelDelta':absolute_sum/samples,'rootMeanSquareChannelDelta':(squared_sum/samples)**.5,'expectedSha256':sha256(expected_bytes),'actualSha256':sha256(actual_bytes),'passed':changed==0 and max_delta==0}
def capture_set(browser,contract):
    images={};metadata={};ready_by_tier={};errors_by_tier={}
    for tier,tier_contract in contract['tiers'].items():
        width,height=tier_contract['dimensions'];page,errors=new_page(browser,blackwater_audit=True,viewport={'width':width,'height':height});ready_by_tier[tier]=wait_for_blackwater_audit(page)
        for scene in contract['scenes']:
            key=(scene['id'],tier);images[key],metadata[key]=capture_blackwater_png(page,scene['id'],tier)
        errors_by_tier[tier]=[item for item in errors if 'localStorage' not in item and 'storage' not in item.lower()];page.close()
    return images,metadata,ready_by_tier,errors_by_tier
contract_bytes=CONTRACT_PATH.read_bytes();presentation_bytes=PRESENTATION_PATH.read_bytes();manifest=json.loads(MANIFEST.read_text());contract=json.loads(contract_bytes);presentation=json.loads(presentation_bytes)
expected_records={(item['id'],item['tier']):item for item in manifest['captures']};contract_integrity=(manifest['runtime']==RUNTIME and manifest['captureContract']['sha256']==sha256(contract_bytes) and manifest['presentationContract']['sha256']==sha256(presentation_bytes) and manifest['captureContract']['sceneCount']==len(contract['scenes']) and manifest['comparisonPolicy']['requiredCaptures']==len(contract['scenes'])*len(contract['tiers']))
EVIDENCE.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']);first,first_meta,first_ready,first_errors=capture_set(browser,contract);second,second_meta,second_ready,second_errors=capture_set(browser,contract);browser.close()
checks=[]
for tier in contract['tiers']:
    for scene in contract['scenes']:
        key=(scene['id'],tier);record=expected_records[key];expected=(GOLDEN/record['file']).read_bytes();actual=first[key];comparison=compare(expected,actual,EVIDENCE/f"{scene['id']}--{tier}--diff.png");repeated=sha256(first[key])==sha256(second[key]);meta=first_meta[key];bp=meta.get('blackwaterPresentation',{});protected=(meta.get('version')==RUNTIME and meta.get('id')==scene['id'] and meta.get('tier')==tier and meta.get('mode')==scene['mode'] and meta.get('camera',{}).get('eye')==scene['camera']['eye'] and meta.get('camera',{}).get('target')==scene['camera']['target'] and bp.get('schema')==presentation['schema'] and bp.get('contractId')==presentation['id'] and bp.get('activityCriticalVisible')==bp.get('summary',{}).get('activityCritical') and bp.get('ownerWorldApproval')=='pending' and bp.get('d06BlackwaterCoherence')=='pending')
        golden_ok=sha256(expected)==record['sha256'];checks.append({'id':scene['id'],'tier':tier,'goldenManifestSha256':record['sha256'],'goldenFileHashMatchesManifest':golden_ok,'candidateRepeatByteIdentical':repeated,'protectedIdentityCameraModeAndContract':protected,'comparison':comparison,'passed':bool(comparison['passed'] and repeated and golden_ok and protected)})
probe_key=('blackwater-motorworks-intro','richDesktop');probe_record=expected_records[probe_key];probe_bytes=(GOLDEN/probe_record['file']).read_bytes();probe=Image.open(io.BytesIO(probe_bytes)).convert('RGBA');original=probe.getpixel((0,0));probe.putpixel((0,0),((original[0]+1)%256,original[1],original[2],original[3]));mutated=io.BytesIO();probe.save(mutated,format='PNG');negative=compare(probe_bytes,mutated.getvalue(),EVIDENCE/'comparator-negative-diff.png');negative_passed=not negative['passed'] and negative['changedPixels']==1
scene_passed=sum(1 for item in checks if item['passed']);passed=scene_passed+int(contract_integrity)+int(negative_passed);failed=len(checks)+2-passed
report={'schema':'reborn-blackwater-capture-regression-v1','runtime':RUNTIME,'backend':'Canvas 3D compatibility','execution':'Full production page executed in Chromium at exact rich-desktop and lower-mobile viewport contracts; pixels came from the production renderer, imported MkIV shell, retained Blackwater activity modes and authored Blackwater presentation layer.','claims':{'actualPixelComparison':True,'candidateRepeatChecked':True,'sevenActivityDistrictScenes':True,'richDesktopAndLowerMobile':True,'protectedComponentsEveryTier':30,'webglPerformanceEvidence':False,'physicalDesktopEvidence':False,'physicalMobileEvidence':False,'ownerWorldApproval':False,'d06BlackwaterCoherenceComplete':False},'contractIntegrity':{'passed':contract_integrity,'presentationContractSha256':sha256(presentation_bytes),'captureContractSha256':sha256(contract_bytes)},'checks':checks,'negativeComparatorTest':{'passed':negative_passed,'metrics':negative},'browserErrors':{'candidateA':first_errors,'candidateB':second_errors},'summary':{'passed':passed,'failed':failed,'capturesCompared':len(checks),'assertions':len(checks)+2}}
REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8');print(json.dumps(report['summary'],indent=2));sys.stdout.flush();sys.stderr.flush();os._exit(1 if failed else 0)
