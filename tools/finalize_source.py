#!/usr/bin/env python3
"""Finalize and validate the exact Pass 58 source tree before packaging."""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

W = Path(__file__).resolve().parents[1]
SITE = W / 'src/website'
PLAY = SITE / 'play'
EVIDENCE = W / 'evidence'
CONFIG = json.loads((W / 'release-config.json').read_text(encoding='utf-8'))
BASELINE_PATH = W / 'baseline/pass57-package-manifest.json'
RUNTIME = CONFIG['runtime']; PASS = CONFIG['pass']; BUILD = CONFIG['build']; CACHE = CONFIG['cacheTag']; PREFIX = CONFIG['prefix']
TITLE = 'Unified Lighting, Weather & Visibility Candidate'
STANDALONE = f'{PREFIX}-Standalone.zip'
COMPLETED = ['A01','A02','A03','A04','B03','H01','B01','B02','D01','D02','B04','B05','B06','C01','C02','E01','E02','D03','C03','C04','C05','B07','G01','H02','I01','F01','G02','H03','I02','F02','G03','H04','I03','F03','G04','H05','I04','F04','G05','I05','G06','A06','A05','J01','D07']
THIS: list[str] = ['D07']
ADVANCED = ['D04','D05','D06','C06','E03','E04','J02','J03']
NEXT = ['C06','D04','E03','E04','J02','J03','J04','J05']
MODULE_ORDER = ['core-simulation.js','story-runtime.js','world-scene.js','vehicle-runtime.js','scene-dressing.js','reflection-capture.js','renderer-runtime.js','input-runtime.js','audio-runtime.js','game-runtime.js']
EXPECTED_GLOBALS = {
    'core-simulation.js':['RebornCore'], 'story-runtime.js':['RebornStory'], 'world-scene.js':['RebornRenderer'],
    'vehicle-runtime.js':['RebornVehicle'], 'scene-dressing.js':['RebornArt'], 'reflection-capture.js':['RebornReflections'],
    'renderer-runtime.js':['RebornRenderer','RebornRenderer.Graphics'], 'input-runtime.js':['RebornInput'],
    'audio-runtime.js':['RebornAudio'], 'game-runtime.js':['REBORN','REBORN_RUNTIME_INTEGRITY'],
}


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def load(path: Path):
    return json.loads(path.read_text(encoding='utf-8'))


def scripts(html: str):
    out = []
    for match in re.finditer(r'<script\b(?P<attrs>[^>]*)>(?P<body>.*?)</script\s*>', html, re.I | re.S):
        src = re.search(r'\bsrc\s*=\s*["\']([^"\']+)["\']', match.group('attrs'), re.I)
        out.append({'attrs': match.group('attrs'), 'body': match.group('body'), 'src': src.group(1) if src else None})
    return out


def module_order(html: str):
    return [
        row['src'].split('?', 1)[0].rsplit('/', 1)[-1]
        for row in scripts(html)
        if isinstance(row['src'], str) and row['src'].split('?', 1)[0].rsplit('/', 1)[-1] in MODULE_ORDER
    ]


def refresh_boundary():
    path = PLAY / 'contracts/source-boundaries-contract.json'
    contract = load(path)
    html = (PLAY / 'index.html').read_text(encoding='utf-8')
    parsed = scripts(html)
    inline = sum(1 for row in parsed if row['src'] is None and row['body'].strip())
    assert contract['schema'] == 'reborn-source-boundaries-contract-v1'
    assert module_order(html) == MODULE_ORDER
    assert inline == 0
    assert (PLAY / 'index.html').stat().st_size < 200000
    rows = {row['file']: row for row in contract['modules']}
    assert set(rows) == set(MODULE_ORDER)
    fresh = []
    for index, name in enumerate(MODULE_ORDER, 1):
        file = PLAY / name
        subprocess.run(['node', '--check', str(file)], cwd=W, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        row = dict(rows[name])
        row.update({
            'order': index, 'classicSynchronousScript': True, 'async': False, 'defer': False, 'typeModule': False,
            'currentModuleSha256': sha(file), 'currentModuleBytes': file.stat().st_size,
            'build66ModuleSha256': sha(file), 'build66ModuleBytes': file.stat().st_size,
            'expectedGlobals': EXPECTED_GLOBALS[name],
        })
        fresh.append(row)
        match = re.search(r'<script\b(?=[^>]*\bsrc=["\']\./' + re.escape(name) + r'(?:\?[^"\']*)?["\'])[^>]*>', html, re.I)
        assert match, name
        tag = match.group(0).lower()
        assert ' async' not in tag and ' defer' not in tag and 'type="module"' not in tag and "type='module'" not in tag
    helper = PLAY / 'source-boundaries.js'
    subprocess.run(['node', '--check', str(helper)], cwd=W, check=True)
    assert html.index('source-boundaries.js') < html.index('core-simulation.js')
    contract.update({'runtime': RUNTIME, 'pass': PASS, 'build': BUILD, 'status': 'engineering-complete', 'moduleCount': len(MODULE_ORDER), 'modules': fresh})
    contract['entry'].update({
        'file': 'index.html', 'currentBytes': (PLAY / 'index.html').stat().st_size,
        'currentSha256': sha(PLAY / 'index.html'), 'build66Bytes': (PLAY / 'index.html').stat().st_size,
        'build66Sha256': sha(PLAY / 'index.html'), 'nonEmptyInlineRuntimeScripts': 0,
    })
    contract['diagnostic'].update({'file': helper.name, 'sha256': sha(helper), 'currentSha256': sha(helper), 'global': 'REBORN_SOURCE_BOUNDARIES', 'allLoadedRequired': True})
    write_json(path, contract)
    return contract


def main() -> int:
    assert (RUNTIME, PASS, BUILD, CACHE, PREFIX) == ('0.64.0-world-atmosphere-p067', 58, 67, 'f58atmosphere67', 'REBORN-PASS-58-WORLD-ATMOSPHERE')
    baseline = load(BASELINE_PATH)
    assert (baseline['runtime'], baseline['pass'], baseline['build']) == ('0.63.0-blackwater-coherence-p066', 57, 66)
    assert baseline['inputSha256'] == '74ee98f378bf1b88f43721e5dad31a99c0e9bf9ba79d90434648ee65fc8ee8ff'
    refresh_boundary()

    for name in [
        'north-berwick-presentation.js','north-berwick-world-expansion.js','blackwater-presentation.js','world-atmosphere.js',
        'load-recovery.js','qualification-recorder.js','qualification-lab.js'
    ]:
        subprocess.run(['node','--check',str(PLAY/name)], cwd=W, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

    presentation = load(PLAY/'contracts/north-berwick-presentation-contract.json')
    assert (presentation['runtime'],presentation['pass'],presentation['build']) == (RUNTIME,PASS,BUILD)
    assert presentation['schema']=='reborn-north-berwick-presentation-v1' and len(presentation['clusters'])==5
    assert presentation['approval']['ownerVisualApproval']=='pending' and presentation['approval']['d04OwnerAcceptance']=='pending' and presentation['approval']['d05WorldExpansion']=='pending'

    world = load(PLAY/'contracts/north-berwick-world-contract.json')
    assert (world['runtime'],world['pass'],world['build'])==(RUNTIME,PASS,BUILD)
    assert world['schema']=='reborn-north-berwick-world-v1' and len(world['districtCoverage'])==11 and len(world['expansionClusters'])==7
    assert world['tiers']['richDesktop']['minimumProps']>=3000 and world['tiers']['balanced']['minimumProps']>=1400 and world['tiers']['lowerMobile']['minimumProps']>=300
    assert world['approval']['ownerVisualApproval']=='pending' and world['approval']['d05WorldExpansion']=='pending' and world['truthfulness']['surveyClaim'] is False

    blackwater = load(PLAY/'contracts/blackwater-presentation-contract.json')
    assert (blackwater['runtime'],blackwater['pass'],blackwater['build'])==(RUNTIME,PASS,BUILD)
    assert blackwater['schema']=='reborn-blackwater-presentation-v1' and len(blackwater['clusters'])==7 and len(blackwater['activityCoverage'])==7
    assert blackwater['tiers']['richDesktop']['minimumProps']>=1500 and blackwater['tiers']['balanced']['minimumProps']>=650 and blackwater['tiers']['lowerMobile']['minimumProps']>=200
    assert blackwater['approval']['ownerWorldApproval']=='pending' and blackwater['approval']['d06BlackwaterCoherence']=='pending'
    assert blackwater['truthfulness']['fictionalWorld'] is True and blackwater['truthfulness']['surveyClaim'] is False

    blackwater_captures = load(PLAY/'contracts/blackwater-captures.json')
    atmosphere = load(PLAY/'contracts/world-atmosphere-contract.json')
    atmosphere_captures = load(PLAY/'contracts/world-atmosphere-captures.json')
    assert blackwater_captures['schema']=='reborn-blackwater-capture-contract-v1' and len(blackwater_captures['scenes'])==7 and set(blackwater_captures['tiers'])=={'richDesktop','lowerMobile'}
    assert (atmosphere['runtime'],atmosphere['pass'],atmosphere['build'])==(RUNTIME,PASS,BUILD)
    assert atmosphere['schema']=='reborn-world-atmosphere-contract-v1' and atmosphere['id']=='reborn-unified-lighting-weather-v1'
    assert atmosphere['approval']['d07UnifiedLightingWeather']=='engineering-candidate' and atmosphere['approval']['ownerWorldApproval']=='pending'
    assert atmosphere_captures['schema']=='reborn-world-atmosphere-capture-contract-v1' and len(atmosphere_captures['scenes'])==8 and set(atmosphere_captures['tiers'])=={'richDesktop','lowerMobile'}

    qualification = load(PLAY/'contracts/qualification-contract.json')
    assert (qualification['runtime'],qualification['pass'],qualification['build'])==(RUNTIME,PASS,BUILD)
    assert qualification['workOrders']['J01']['status']=='engineering-complete'
    assert qualification['claims']['J02OwnerApproved'] is False and qualification['claims']['J03PhysicalEvidenceComplete'] is False

    subprocess.run([sys.executable,'tools/run_ga_gate.py','--validate-only'],cwd=W,check=True)
    subprocess.run([sys.executable,'tools/generate_shell_manifest.py'],cwd=W,check=True)
    shell = load(PLAY/'shell-manifest.json')
    assert (shell['runtime'],shell['pass'],shell['build'])==(RUNTIME,PASS,BUILD)
    assert re.fullmatch(r'pass58-world-atmosphere-[a-f0-9]{20}',shell['cacheName'])
    assert shell['assetCount']==len(shell['assets']) and shell['assetCount']>=166
    assert shell['totalBytes']==sum(row['bytes'] for row in shell['assets'])
    paths=[row['path'] for row in shell['assets']]
    assert paths==sorted(paths)
    required = MODULE_ORDER + [
        'source-boundaries.js','qualification-recorder.js','qualification-lab.js','north-berwick-presentation.js',
        'north-berwick-world-expansion.js','blackwater-presentation.js','world-atmosphere.js','load-recovery.js',
        'contracts/source-boundaries-contract.json','contracts/qualification-contract.json',
        'contracts/north-berwick-presentation-contract.json','contracts/north-berwick-world-contract.json',
        'contracts/north-berwick-world-captures.json','contracts/blackwater-presentation-contract.json',
        'contracts/blackwater-captures.json','contracts/world-atmosphere-contract.json','contracts/world-atmosphere-captures.json','audit/world-captures/canvas-compatibility/manifest.json',
        'audit/blackwater-captures/canvas-compatibility/manifest.json','audit/atmosphere-captures/canvas-compatibility/manifest.json','index.html',
        'assets/worlds/north-berwick/world.json','assets/vehicles/jetta-mkiv/volkswagen-bora-jetta-mk4-2005.cc-by-4.0.glb'
    ]
    for rel in required: assert rel in paths, rel
    assert len([rel for rel in paths if rel.startswith('audit/world-captures/canvas-compatibility/') and rel.endswith('.png')]) == 14
    assert len([rel for rel in paths if rel.startswith('audit/blackwater-captures/canvas-compatibility/') and rel.endswith('.png')]) == 14
    assert len([rel for rel in paths if rel.startswith('audit/atmosphere-captures/canvas-compatibility/') and rel.endswith('.png')]) == 16
    for row in shell['assets']:
        file=PLAY/row['path']; assert file.is_file() and file.stat().st_size==row['bytes'] and sha(file)==row['sha256'], row['path']

    page_manifest_path=SITE/'offline-shell/offline-shell-manifest.json'
    page_manifest=load(page_manifest_path)
    page_manifest.update({'runtime':RUNTIME,'pass':PASS,'build':BUILD,'generation':shell['generation'],'inventorySha256':shell['inventorySha256'],'assetCount':shell['assetCount'],'totalBytes':shell['totalBytes'],'policy':shell['policy']})
    write_json(page_manifest_path,page_manifest)

    release=load(SITE/'release.json')
    assert release==load(PLAY/'release.json')
    assert (release['runtime'],release['pass'],release['build'])==(RUNTIME,PASS,BUILD)
    assert release['cacheTag']==CACHE and release['title']==TITLE and release['standaloneZip']==STANDALONE
    assert release['previousRelease']==baseline['runtime']
    assert release['completedWorkOrders']==COMPLETED and release['completedThisPass']==THIS and release['advancedWorkOrders']==ADVANCED and release['nextReadyWorkOrders']==NEXT
    assert release['runtimeContracts']['qualification']['aggregateSuites']==43
    assert release['runtimeContracts']['northBerwickWorld']['ownerVisualApproval']=='pending'
    assert release['runtimeContracts']['blackwaterPresentation']['ownerWorldApproval']=='pending'
    assert release['runtimeContracts']['blackwaterPresentation']['d06BlackwaterCoherence']=='pending'
    assert release['runtimeContracts']['worldAtmosphere']['d07UnifiedLightingWeather']=='engineering-complete'
    assert release['runtimeContracts']['worldAtmosphere']['ownerWorldApproval']=='pending'
    assert release['sourceBaseline']['fullWebsiteSha256']==baseline['inputSha256']

    for path in sorted((PLAY/'contracts').glob('*.json')):
        data=load(path)
        if isinstance(data.get('runtime'),str): assert data['runtime']==RUNTIME,(path.name,data['runtime'])
        if isinstance(data.get('pass'),int): assert data['pass']==PASS,(path.name,data['pass'])
        if isinstance(data.get('build'),int): assert data['build']==BUILD,(path.name,data['build'])

    for rel in [
        'PASS-58-WORLD-ATMOSPHERE-README.txt','world-atmosphere/index.html','world-atmosphere/atmosphere-manifest.json',
        'blackwater-coherence/index.html','blackwater-coherence/blackwater-manifest.json',
        'north-berwick-world/index.html','north-berwick-world/world-manifest.json','north-berwick-coherence/index.html',
        'qualification/index.html','qualification/qualification-manifest.json','source-boundaries/index.html',
        '_redirects','_headers','DEPLOY-README.txt','PROVENANCE.txt'
    ]:
        assert (SITE/rel).is_file(),rel

    manifest=load(PLAY/'manifest.webmanifest')
    assert manifest['short_name']=='REBORN 067' and manifest['start_url'].startswith('./?build='+CACHE)
    html=(PLAY/'index.html').read_text(encoding='utf-8')
    assert module_order(html)==MODULE_ORDER
    assert html.index('north-berwick-presentation.js')<html.index('world-scene.js')
    assert html.index('north-berwick-world-expansion.js')<html.index('world-scene.js')
    assert html.index('blackwater-presentation.js')<html.index('world-scene.js')
    assert html.index('world-atmosphere.js')<html.index('world-scene.js')
    assert html.index('qualification-recorder.js')<html.index('game-runtime.js')

    registry=load(W/'tests/ga-gate-registry.json')
    assert registry['expectedTotals']=={'passed':1123,'failed':0,'blocked':1,'suites':43}
    summary={
        'schema':'reborn-source-finalization-v4','runtime':RUNTIME,'pass':PASS,'build':BUILD,
        'workOrder':'D07','status':'unified-atmosphere-engineering-complete-owner-and-device-gates-open',
        'entryBytes':(PLAY/'index.html').stat().st_size,'entrySha256':sha(PLAY/'index.html'),
        'moduleCount':10,'moduleOrder':MODULE_ORDER,'inlineRuntimeScripts':0,
        'sourceBoundaryContractSha256':sha(PLAY/'contracts/source-boundaries-contract.json'),
        'qualificationContractSha256':sha(PLAY/'contracts/qualification-contract.json'),
        'northBerwickPresentationContractSha256':sha(PLAY/'contracts/north-berwick-presentation-contract.json'),
        'northBerwickWorldContractSha256':sha(PLAY/'contracts/north-berwick-world-contract.json'),
        'northBerwickWorldCaptureContractSha256':sha(PLAY/'contracts/north-berwick-world-captures.json'),
        'blackwaterPresentationContractSha256':sha(PLAY/'contracts/blackwater-presentation-contract.json'),
        'blackwaterCaptureContractSha256':sha(PLAY/'contracts/blackwater-captures.json'),
        'worldAtmosphereContractSha256':sha(PLAY/'contracts/world-atmosphere-contract.json'),
        'worldAtmosphereCaptureContractSha256':sha(PLAY/'contracts/world-atmosphere-captures.json'),
        'gateRegistrySha256':sha(W/'tests/ga-gate-registry.json'),
        'shell':{'generation':shell['generation'],'inventorySha256':shell['inventorySha256'],'assetCount':shell['assetCount'],'totalBytes':shell['totalBytes']},
        'baseline':{'runtime':baseline['runtime'],'fullWebsiteSha256':baseline['inputSha256']},
        'claims':{'D04Complete':False,'D05Complete':False,'D06Complete':False,'D07EngineeringComplete':True,'J01EngineeringComplete':True,'J02OwnerApproved':False,'J03PhysicalEvidenceComplete':False,'ownerApproval':False,'physicalDeviceCertification':False,'rc':False,'ga':False},
    }
    EVIDENCE.mkdir(exist_ok=True)
    write_json(EVIDENCE/'finalize-source.json',summary)
    print(json.dumps(summary,indent=2))
    return 0


if __name__=='__main__':
    raise SystemExit(main())
