#!/usr/bin/env python3
from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, install_local_routes, WEBSITE

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'pass52-browser.json'
RUNTIME = '0.64.0-world-atmosphere-p067'
checks: list[dict] = []


def add(name: str, passed: bool, actual=None) -> None:
    checks.append({'id': name, 'passed': bool(passed), 'actual': actual})
    print(('PASS ' if passed else 'FAIL ') + name)


def site_html(relative: str) -> str:
    html = (WEBSITE / relative / 'index.html').read_text(encoding='utf-8')
    return html.replace('<head>', f'<head><base href="https://reborn.local/{relative}/">', 1)


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path='/usr/bin/chromium',
        headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
    )
    page, errors = new_page(browser, viewport={'width': 1280, 'height': 720})
    page.wait_for_function(
        "window.REBORN && window.REBORN_COMPLETION_AUDIT && window.REBORN_HOSTING_POLICY && window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",
        timeout=90_000,
    )

    snap = page.evaluate('window.REBORN.snapshot()')
    p52 = snap.get('pass52') or {}
    add(
        'pass52-exact-runtime-and-both-production-bridges-are-live',
        snap.get('version') == RUNTIME
        and p52.get('completion', {}).get('schema') == 'reborn-content-completion-report-v1'
        and p52.get('hosting', {}).get('schema') == 'reborn-hosting-runtime-v1',
        p52,
    )

    contracts = page.evaluate("""
    () => ({
      completion:window.REBORN_COMPLETION_AUDIT.contract(),
      hosting:window.REBORN_HOSTING_POLICY.contract()
    })
    """)
    add(
        'pass52-contracts-pin-build-061-and-local-first-policy',
        all(c.get('runtime') == RUNTIME and c.get('pass') == 58 and c.get('build') == 67 for c in contracts.values())
        and contracts['completion']['proof']['readOnlyEvaluator'] is True
        and contracts['completion']['proof']['automaticProgressMutation'] is False
        and contracts['hosting']['architecture']['staticFrontEndOnly'] is True
        and contracts['hosting']['architecture']['backendRequired'] is False
        and contracts['hosting']['policy']['deploymentClaimed'] is False,
        contracts,
    )

    add(
        'current-new-save-snapshot-remains-incomplete-without-auto-awarded-progress',
        p52.get('completion', {}).get('complete') is False
        and p52.get('completion', {}).get('score', {}).get('passed', 99) < 9,
        p52.get('completion'),
    )

    proof = page.evaluate("""
    () => {
      const town=window.REBORN_COMPLETION_AUDIT.contract().catalog.townEventTypes;
      const stories=window.REBORN_COMPLETION_AUDIT.contract().catalog.passengerStories;
      const echoes=window.REBORN_COMPLETION_AUDIT.contract().catalog.echoAnchors;
      const result=(mode,seconds)=>{
        const value={mode,success:true,missionStatus:'complete',carHealth:94,seconds};
        if(mode==='run')value.checkpoints=9;
        if(mode==='pursuit')value.escapeSeconds=10;
        if(mode==='arena')value.kills=3;
        return value;
      };
      function scenario(source, upgraded){
        const raw=RebornRetainedContent.defaults();
        if(upgraded){raw.story.completed=['ignition','road'];raw.story.lastChapter='road';raw.activities.run.attempts=2;raw.town.types['disabled-vehicle']=1;raw.town.seenResolvedIds=['legacy-disabled'];raw.town.resolved=1;}
        const director=new RebornRetainedContent.Director(raw,RebornRetainedContent.DEFAULT_CONTRACT);
        const modes={ignition:'free',road:'run',ghost:'pursuit',evolve:'arena'};
        let seconds=40;
        for(const id of ['ignition','road','ghost','evolve']){director.begin({mode:modes[id],chapterId:id,source});director.finish(result(modes[id],seconds++));}
        for(const mode of ['run','pursuit','arena']){director.begin({mode,source});director.finish(result(mode,mode==='run'?90:mode==='pursuit'?42:70));}
        director.observeTown({resolvedEvents:town.map((type,index)=>({id:`browser-${source}-${index}-${type}`,type,state:'resolved',choice:index%2?'help':'detour'}))});
        director.syncPassenger({completed:stories,history:stories.map((id,index)=>({story:id,outcome:`story-${index}`}))},{type:'complete',story:stories[2],eventId:`${source}-passenger-complete`,outcome:'complete',metrics:{elapsed:500}});
        const choices=['place','feeling','quiet'];
        const visits=Object.fromEntries(echoes.map((id,index)=>[id,{present:true,memory:true,choice:choices[index%3]}]));
        director.syncEcho({visits,completed:true,elapsed:620},{type:'complete',id:echoes[5],eventId:`${source}-echo-complete`,seconds:620});
        const life=RebornExperienceLifecycle.createCoordinator(RebornExperienceLifecycle.DEFAULT_CONTRACT);
        if(upgraded)life.hydrate({draft:{active:true,id:'old-draft',world:'north-berwick',mode:'free'}},{completed:false});
        life.workshopOpen(0);life.workshopChoice(2,true,true);
        const recording={id:`${source}-drive`,duration:12,distanceM:96,samples:[[0,0,0,0],[12,96,0,0]]};
        life.beginRecording({id:recording.id,world:'north-berwick',mode:'free'});life.finishRecording(recording);
        life.beginGhost(recording.id);life.stopGhost('browser-proof');
        const capsule={schema:'reborn-world-transition-v1',world:{id:'north-berwick'},simulation:{time:42,car:{x:2,z:4}},camera:{style:0}};
        life.beginReplay(recording.id,capsule);life.finishReplay({...capsule,label:'ignored'});
        const input={source,save:{version:1,content:director.export(),workshopMemories:{completed:true},memories:{recordings:[recording],history:[{type:'ghost',id:recording.id},{type:'replay',id:recording.id}]},futureExtension:upgraded?{keep:'yes'}:undefined},experience:life.snapshot()};
        const before=JSON.stringify(input);
        const report=window.REBORN_COMPLETION_AUDIT.evaluate(input);
        return {report,unchanged:before===JSON.stringify(input),future:input.save.futureExtension||null};
      }
      return {fresh:scenario('fresh-save',false),upgraded:scenario('upgraded-save',true)};
    }
    """)
    add(
        'fresh-save-production-progression-completes-all-nine-sections',
        proof['fresh']['report']['complete'] is True
        and proof['fresh']['report']['score'] == {'passed': 9, 'total': 9}
        and proof['fresh']['report']['missing'] == [],
        proof['fresh'],
    )
    add(
        'upgraded-save-production-progression-preserves-unknown-top-level-data-and-completes',
        proof['upgraded']['report']['complete'] is True
        and proof['upgraded']['future'] == {'keep': 'yes'},
        proof['upgraded'],
    )
    add(
        'browser-completion-evaluator-is-read-only-for-both-save-paths',
        proof['fresh']['unchanged'] is True and proof['upgraded']['unchanged'] is True,
        {'fresh': proof['fresh']['unchanged'], 'upgraded': proof['upgraded']['unchanged']},
    )

    negatives = page.evaluate("""
    () => {
      const c=window.REBORN_COMPLETION_AUDIT.contract();
      const empty={source:'negative',save:{version:1,content:RebornRetainedContent.defaults(),workshopMemories:{completed:false},memories:{}},experience:RebornExperienceLifecycle.createCoordinator().snapshot()};
      const emptyReport=window.REBORN_COMPLETION_AUDIT.evaluate(empty);
      const html=window.REBORN_HOSTING_POLICY.validateResponse({path:'/play/missing.js',status:404,contentType:'text/html',bodyPrefix:'<html>fallback</html>'});
      const good=window.REBORN_HOSTING_POLICY.validateResponse({path:'/play/completion-audit.js',status:200,contentType:'text/javascript; charset=utf-8',bodyPrefix:'(function(){})'});
      return {emptyReport,html,good};
    }
    """)
    add(
        'empty-save-negative-case-does-not-pass-any-completion-section',
        negatives['emptyReport']['complete'] is False and negatives['emptyReport']['score']['passed'] == 0,
        negatives['emptyReport'],
    )
    add(
        'host-policy-rejects-html-fallback-for-missing-script-and-accepts-real-script',
        negatives['html']['ok'] is False
        and negatives['html']['reason'] == 'asset-404-returned-html'
        and negatives['good']['ok'] is True,
        negatives,
    )

    hosting = page.evaluate("""
    () => ({
      harness:window.REBORN_HOSTING_POLICY.snapshot(),
      local:RebornHostingPolicy.snapshot({protocol:'https:',hostname:'reborn.local',origin:'https://reborn.local',pathname:'/play/'},document,RebornHostingPolicy.DEFAULT_CONTRACT)
    })
    """)
    add(
        'production-hosting-snapshot-is-honest-about-opaque-harness-and-classifies-local-preview-explicitly',
        hosting['harness'].get('mode') == 'other-origin'
        and hosting['harness'].get('origin') == 'null'
        and hosting['local'].get('mode') == 'local-preview'
        and hosting['local'].get('canonicalOrigin') == 'https://reborn.tahai.net'
        and hosting['local'].get('serviceWorkerPath') == '/play/sw.js'
        and hosting['local'].get('serviceWorkerScope') == '/play/'
        and hosting['local'].get('deploymentClaimed') is False,
        hosting,
    )

    runtime_text = page.evaluate("""
    () => ({
      completion:document.querySelector('#retained-content-summary')?.textContent||'',
      runtime:window.REBORN.version,
      pass52:window.REBORN.snapshot().pass52
    })
    """)
    add(
        'production-completion-ledger-exposes-full-proof-score-without-hiding-existing-detail',
        'full proof' in runtime_text['completion'].lower()
        and runtime_text['runtime'] == RUNTIME,
        runtime_text,
    )

    page_errors = [e for e in errors if 'localStorage' not in e]
    add('pass52-production-integration-adds-no-browser-page-errors', len(page_errors) == 0, page_errors)
    page.close()

    # Exact packaged visitor pages at desktop and portrait-mobile sizes.
    proof_results=[];proof_errors=[]
    for relative in ['content-completion','hosting']:
        for viewport in ({'width':1280,'height':720},{'width':390,'height':844}):
            proof_page=browser.new_page(viewport=viewport,device_scale_factor=1)
            proof_page.on('pageerror',lambda error:proof_errors.append(f'pageerror: {error}'))
            proof_page.on('console',lambda message:proof_errors.append(f'console {message.type}: {message.text}') if message.type=='error' else None)
            install_local_routes(proof_page)
            proof_page.set_content(site_html(relative),wait_until='domcontentloaded',timeout=30_000)
            proof_page.wait_for_timeout(100)
            proof_results.append(proof_page.evaluate("""
            args => ({
              relative:args.relative,width:document.documentElement.scrollWidth,viewport:innerWidth,
              build:document.body.innerText.includes('BUILD 067'),
              current:document.body.innerText.includes('0.64.0-world-atmosphere-p067')||!!document.querySelector(`a[href*="${args.relative}-manifest.json"]`),
              heading:document.querySelector('h1')?.textContent||''
            })
            """,{'relative':relative}))
            proof_page.close()
    add(
        'pass52-proof-pages-are-contained-at-desktop-and-portrait-mobile-widths',
        all(x['width'] <= x['viewport'] and x['build'] and x['current'] and x['heading'] for x in proof_results),
        proof_results,
    )
    add('pass52-proof-pages-add-no-browser-errors',len(proof_errors)==0,proof_errors)

    browser.close()

passed=sum(1 for item in checks if item['passed'])
failed=len(checks)-passed
report={
    'schema':'reborn-pass52-browser-evidence-v1','runtime':RUNTIME,'pass':54,'build':63,
    'tool':'Playwright Chromium / exact production and proof pages with locally fulfilled packaged files',
    'claims':{'G06':'production-browser-tested-fresh-and-upgraded','A06':'production-browser-tested-static-host-policy','A05':'engineering-complete','ownerApproval':False,'physicalDeviceApproval':False,'deployment':False},
    'summary':{'passed':passed,'failed':failed,'total':len(checks)},'checks':checks,
}
EVIDENCE.mkdir(parents=True,exist_ok=True)
REPORT.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
print(json.dumps(report['summary'],indent=2))
if failed:raise SystemExit(1)
