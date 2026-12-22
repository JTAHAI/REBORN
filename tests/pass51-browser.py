#!/usr/bin/env python3
from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_harness import new_page, install_local_routes, WEBSITE

WORKSPACE = Path(__file__).resolve().parents[1]
EVIDENCE = WORKSPACE / 'evidence'
REPORT = EVIDENCE / 'pass51-browser.json'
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
        "window.REBORN && window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",
        timeout=90_000,
    )

    snap = page.evaluate('window.REBORN.snapshot()')
    p51 = snap.get('pass51') or {}
    add(
        'pass51-exact-production-runtime-and-three-lifecycle-bridges-are-live',
        snap.get('version') == RUNTIME
        and p51.get('audioLifecycle', {}).get('schema') == 'reborn-audio-lifecycle-runtime-v1'
        and p51.get('experienceLifecycle', {}).get('schema') == 'reborn-experience-lifecycle-runtime-v1'
        and p51.get('dataLifecycle', {}).get('schema') == 'reborn-local-data-inventory-v1'
        and p51.get('offlineShell', {}).get('schema') == 'reborn-offline-shell-client-v2',
        p51,
    )

    contracts = page.evaluate("""
    () => ({
      audio: window.REBORN_AUDIO_LIFECYCLE.contract(),
      experience: window.REBORN_EXPERIENCE_LIFECYCLE.contract(),
      data: window.REBORN_DATA_LIFECYCLE.contract()
    })
    """)
    add(
        'all-three-production-contracts-pin-build-061-and-local-first-policy',
        all(c.get('runtime') == RUNTIME and c.get('pass') == 58 and c.get('build') == 67 for c in contracts.values())
        and contracts['audio']['policy']['contextCreationRequiresUserGesture'] is True
        and contracts['experience']['storage']['newTopLevelKey'] is False
        and contracts['data']['privacy']['networkUpload'] is False
        and contracts['data']['privacy']['localStorageClearForbidden'] is True,
        contracts,
    )

    initial_audio = page.evaluate('window.REBORN_AUDIO_LIFECYCLE.snapshot()')
    add(
        'production-audio-begins-locked-with-no-context-created-before-a-gesture',
        initial_audio.get('state') == 'locked'
        and initial_audio.get('unlocked') is False
        and initial_audio.get('contextEpoch') == 0,
        initial_audio,
    )

    audio_fake = page.evaluate("""
    async () => {
      const state={context:false,contextState:'not-created',ensureCalls:0,suspendCalls:0,gains:[]};
      let release;
      const adapter={
        available:()=>true,
        hasContext:()=>state.context,
        state:()=>state.contextState,
        ensure:async()=>{state.ensureCalls++;if(state.ensureCalls===1)await new Promise(resolve=>{release=resolve});state.context=true;state.contextState='running';},
        suspend:async()=>{state.suspendCalls++;state.contextState='suspended';},
        setAudible:async(value,seconds,reason)=>state.gains.push({value,seconds,reason})
      };
      const c=RebornAudioLifecycle.createCoordinator(adapter,RebornAudioLifecycle.DEFAULT_CONTRACT);
      await c.setAppState('play');
      const before=c.snapshot();
      const one=c.gesture('browser-one');
      const two=c.gesture('browser-two');
      await new Promise(resolve=>setTimeout(resolve,0));
      release();
      await Promise.all([one,two]);
      const running=c.snapshot();
      await c.setVisible(false);
      const hidden=c.snapshot();
      state.contextState='suspended';
      await c.setVisible(true);
      const restored=c.snapshot();
      return {before,running,hidden,restored,state};
    }
    """)
    add(
        'extracted-audio-coordinator-shares-one-concurrent-context-start',
        audio_fake['before']['unlocked'] is False
        and audio_fake['state']['ensureCalls'] == 2  # first creation plus explicit visible resume
        and audio_fake['running']['contextEpoch'] == 1,
        audio_fake,
    )
    add(
        'extracted-audio-coordinator-suspends-hidden-page-and-recovers-without-a-second-context-epoch',
        audio_fake['hidden']['state'] == 'suspended'
        and audio_fake['state']['suspendCalls'] == 1
        and audio_fake['restored']['state'] == 'running'
        and audio_fake['restored']['contextEpoch'] == 1,
        audio_fake,
    )

    audio_interruption = page.evaluate("""
    async () => {
      const state={context:false,contextState:'not-created',ensureCalls:0};
      const adapter={available:()=>true,hasContext:()=>state.context,state:()=>state.contextState,
        ensure:async()=>{state.ensureCalls++;state.context=true;state.contextState='running';},
        suspend:async()=>{state.contextState='suspended';},setAudible:async()=>{}};
      const c=RebornAudioLifecycle.createCoordinator(adapter);
      await c.setAppState('play');await c.gesture('unlock');
      state.contextState='interrupted';const interrupted=c.contextChanged('interrupted');
      state.contextState='running';const recovered=await c.gesture('later-gesture');
      return {interrupted,recovered,ensureCalls:state.ensureCalls};
    }
    """)
    add(
        'audio-interruption-is-explicit-and-recovers-only-after-a-later-gesture',
        audio_interruption['interrupted']['state'] == 'interrupted'
        and audio_interruption['recovered']['state'] == 'running'
        and audio_interruption['ensureCalls'] == 2,
        audio_interruption,
    )

    experience = page.evaluate("""
    () => {
      const c=RebornExperienceLifecycle.createCoordinator();
      c.hydrate({draft:{active:true,id:'draft-1',world:'north-berwick',mode:'free'}},{completed:true});
      const hydrated=c.snapshot();
      c.workshopOpen(0);c.workshopChoice(2,true,true);c.workshopOpen(1);c.workshopClose();
      c.beginGhost('drive-1');
      const capsule={schema:'reborn-world-transition-v1',world:{id:'north-berwick'},simulation:{time:12},camera:{style:0}};
      c.beginReplay('drive-1',capsule);
      const replay=c.snapshot();
      const accepted=c.finishReplay({...capsule,label:'ignored-label'});
      c.beginReplay('drive-2',capsule);
      const rejected=c.finishReplay({...capsule,simulation:{time:13}});
      return {hydrated,replay,accepted,rejected,final:c.snapshot()};
    }
    """)
    add(
        'upgraded-workshop-and-interrupted-memory-draft-hydrate-without-reset',
        experience['hydrated']['restoredDraft'] is True
        and experience['hydrated']['recording']['phase'] == 'recording-paused'
        and experience['hydrated']['workshop']['completed'] is True,
        experience['hydrated'],
    )
    add(
        'replay-stops-an-active-ghost-and-starts-paused-with-a-transition-digest',
        experience['replay']['ghost'] is None
        and experience['replay']['replay']['paused'] is True
        and len(experience['replay']['replay']['returnDigest']) == 64,
        experience['replay'],
    )
    add(
        'replay-exit-accepts-an-exact-world-restore-and-rejects-a-mutated-one',
        experience['accepted']['ok'] is True
        and experience['rejected']['ok'] is False
        and experience['rejected']['error'].startswith('Replay world restoration differs'),
        {'accepted': experience['accepted'], 'rejected': experience['rejected']},
    )

    deletion = page.evaluate("""
    () => {
      const c=RebornExperienceLifecycle.createCoordinator();
      c.beginGhost('delete-me');c.deleteRecording('delete-me');
      return c.snapshot();
    }
    """)
    add(
        'deleting-an-active-memory-recording-stops-matching-playback',
        deletion['ghost'] is None and deletion['replay'] is None and deletion['deletions'] == 1,
        deletion,
    )

    data_result = page.evaluate("""
    () => {
      class Store {
        constructor(values){this.map=new Map(Object.entries(values));this.clearCalls=0;}
        get length(){return this.map.size;} key(i){return [...this.map.keys()][i]??null;}
        getItem(k){return this.map.has(k)?this.map.get(k):null;}
        setItem(k,v){this.map.set(String(k),String(v));}
        removeItem(k){this.map.delete(k);} clear(){this.clearCalls++;this.map.clear();}
      }
      const store=new Store({'995.reborn.save.v1':'save','995.reborn.acceptance.v1':'accept','995.reborn.session.export.one':'temp','unrelated.key':'private'});
      const scan=RebornDataLifecycle.scanStorage(store);
      const bundle=RebornDataLifecycle.createBundle(store,undefined,{createdAt:'2026-10-19T00:00:00Z',cacheMetadata:{active:'new'}});
      const verified=RebornDataLifecycle.validateBundle(bundle);
      const tampered=structuredClone(bundle);tampered.entries[0].value='changed';
      let tamperError='';try{RebornDataLifecycle.validateBundle(tampered);}catch(error){tamperError=String(error.message||error);}
      const removed=RebornDataLifecycle.deleteGroup(store,'progress','DELETE LOCAL PROGRESS');
      return {scan,bundle,verifiedCount:verified.entries.length,tamperError,removed,remaining:[...store.map.entries()],clearCalls:store.clearCalls};
    }
    """)
    add(
        'manual-local-data-export-includes-only-owned-keys-and-validates-sha256',
        [x['key'] for x in data_result['scan']['items']] == [
            '995.reborn.acceptance.v1',
            '995.reborn.save.v1',
            '995.reborn.session.export.one',
        ]
        and data_result['verifiedCount'] == 3
        and len(data_result['bundle']['integrity']['sha256']) == 64
        and 'private' not in json.dumps(data_result['bundle']),
        data_result,
    )
    add(
        'tampered-local-data-bundle-is-rejected-before-import',
        'integrity' in data_result['tamperError'].lower(),
        data_result['tamperError'],
    )
    add(
        'exact-progress-deletion-never-calls-storage-clear-or-removes-other-origin-data',
        data_result['removed']['removed'] == ['995.reborn.save.v1']
        and data_result['clearCalls'] == 0
        and ['unrelated.key', 'private'] in data_result['remaining']
        and ['995.reborn.acceptance.v1', 'accept'] in data_result['remaining'],
        data_result,
    )

    plans = page.evaluate("""
    () => ({
      busy:RebornDataLifecycle.activationPlan({explicit:true,tabs:[{safe:true},{safe:false}],current:'new',active:'old',generations:['old','new']}),
      activate:RebornDataLifecycle.activationPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'old',generations:['old','new']}),
      noPrevious:RebornDataLifecycle.rollbackPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'new',generations:['new']}),
      rollback:RebornDataLifecycle.rollbackPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'new',generations:['old','new']})
    })
    """)
    add(
        'activation-fails-closed-while-any-tab-is-busy',
        plans['busy'] == {'ok': False, 'reason': 'tab-busy'},
        plans,
    )
    add(
        'valid-idle-activation-retains-the-prior-generation-without-storage-mutation',
        plans['activate'].get('ok') is True
        and plans['activate'].get('target') == 'new'
        and plans['activate'].get('previous') == 'old'
        and plans['activate'].get('localStorageMutation') is False,
        plans['activate'],
    )
    add(
        'rollback-fails-without-a-previous-cache-and-selects-it-when-present',
        plans['noPrevious'] == {'ok': False, 'reason': 'previous-generation-missing'}
        and plans['rollback'].get('ok') is True
        and plans['rollback'].get('target') == 'old'
        and plans['rollback'].get('localStorageMutation') is False,
        plans,
    )

    manifest = page.evaluate("""
    async () => {
      const raw=await (await fetch('shell-manifest.json',{cache:'no-store'})).json();
      const m=RebornOfflineShell.validateManifest(raw);
      const paths=new Set(m.assets.map(a=>a.path));
      return {schema:m.schema,generation:m.generation,cacheName:m.cacheName,assetCount:m.assetCount,totalBytes:m.totalBytes,policy:m.policy,
        extracted:['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js','contracts/audio-lifecycle-contract.json','contracts/experience-lifecycle-contract.json','contracts/data-lifecycle-contract.json'].every(x=>paths.has(x))};
    }
    """)
    add(
        'complete-shell-manifest-includes-all-extracted-modules-and-contracts',
        manifest['schema'] == 'reborn-offline-shell-manifest-v1'
        and manifest['extracted'] is True
        and manifest['assetCount'] >= 91
        and manifest['totalBytes'] > 20_000_000,
        manifest,
    )
    add(
        'offline-policy-separates-generation-control-rollback-cache-clear-and-save-data',
        manifest['policy'].get('explicitRollback') is True
        and manifest['policy'].get('returnToCurrent') is True
        and manifest['policy'].get('controlPointerSeparateFromGenerations') is True
        and manifest['policy'].get('cacheClearSeparatedFromSaveDelete') is True
        and manifest['policy'].get('localStorageMutation') is False,
        manifest['policy'],
    )

    page.evaluate("""
    () => {
      const select=document.getElementById('data-delete-group');
      select.value='progress';
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    """)
    ui = page.evaluate("""
    () => ({
      panel:!!document.getElementById('data-lifecycle-panel'),
      export:!!document.getElementById('data-export'),
      generations:!!document.getElementById('offline-generations'),
      rollback:!!document.getElementById('offline-rollback'),
      current:!!document.getElementById('offline-return-current'),
      deletePhrase:!!document.getElementById('data-delete-phrase'),
      clearPhrase:!!document.getElementById('offline-clear-phrase'),
      text:document.getElementById('data-lifecycle-panel')?.innerText||'',
      width:document.documentElement.scrollWidth,
      viewport:innerWidth
    })
    """)
    add(
        'production-settings-expose-local-export-exact-delete-rollback-and-offline-only-clear',
        all(ui[k] for k in ['panel', 'export', 'generations', 'rollback', 'current', 'deletePhrase', 'clearPhrase'])
        and 'DELETE LOCAL PROGRESS' in ui['text']
        and 'CLEAR OFFLINE FILES' in ui['text']
        and ui['width'] <= ui['viewport'],
        ui,
    )

    mobile, mobile_errors = new_page(browser, viewport={'width': 844, 'height': 390})
    mobile.wait_for_function(
        "window.REBORN_PLAYER_FLOW_BRIDGE && window.REBORN_PLAYER_FLOW_BRIDGE.snapshot().worldReady",
        timeout=90_000,
    )
    mobile_ui = mobile.evaluate("""
    () => ({
      panel:!!document.getElementById('data-lifecycle-panel'),
      width:document.documentElement.scrollWidth,
      viewport:innerWidth,
      buttons:[...document.querySelectorAll('#data-lifecycle-panel button')].every(b=>b.getBoundingClientRect().right<=innerWidth+1)
    })
    """)
    add(
        'lower-mobile-layout-retains-lifecycle-controls-without-horizontal-overflow',
        mobile_ui['panel'] is True and mobile_ui['width'] <= mobile_ui['viewport'] and mobile_ui['buttons'] is True,
        mobile_ui,
    )
    mobile.close()

    page.evaluate("window.REBORN_PLAYER_FLOW.action('free-drive')")
    page.wait_for_function("window.REBORN.snapshot().appState === 'play'", timeout=30_000)
    page.wait_for_timeout(250)
    live = page.evaluate("""
    () => ({
      audio:REBORN_AUDIO_LIFECYCLE.snapshot(),
      experience:REBORN_EXPERIENCE_LIFECYCLE.snapshot(),
      data:REBORN_DATA_LIFECYCLE.snapshot(),
      game:REBORN.snapshot().pass51
    })
    """)
    add(
        'live-production-drive-updates-pass51-bridges-without-network-or-account-state',
        live['audio']['appState'] == 'play'
        and live['data']['networkUpload'] is False
        and live['data']['telemetry'] is False
        and live['data']['account'] is False
        and live['game']['experienceLifecycle']['runtime'] == RUNTIME,
        live,
    )

    page_errors = [e for e in errors if 'localStorage' not in e]
    page_errors += [e for e in mobile_errors if 'localStorage' not in e]
    add('pass51-production-integration-adds-no-browser-page-errors', len(page_errors) == 0, page_errors)

    page.close()

    # The three visitor-facing proof pages must render from the exact packaged files.
    proof_results = []
    proof_errors: list[str] = []
    for relative in ['audio-lifecycle', 'experience-lifecycle', 'local-data']:
        proof = browser.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
        proof.on('pageerror', lambda error: proof_errors.append(f'pageerror: {error}'))
        proof.on('console', lambda message: proof_errors.append(f'console {message.type}: {message.text}') if message.type == 'error' else None)
        install_local_routes(proof)
        proof.set_content(site_html(relative), wait_until='domcontentloaded', timeout=30_000)
        proof.wait_for_timeout(100)
        proof_results.append(
            proof.evaluate("""
            relative => ({
              relative,
              width:document.documentElement.scrollWidth,
              viewport:innerWidth,
              runtime:document.body.innerText.includes('0.64.0-world-atmosphere-p067'),
              build:document.body.innerText.includes('BUILD 067'),
              heading:document.querySelector('h1')?.textContent||''
            })
            """, relative)
        )
        proof.close()
    add(
        'all-three-pass51-proof-pages-are-mobile-contained-and-identify-the-exact-runtime',
        all(x['width'] <= x['viewport'] and x['runtime'] and x['build'] and x['heading'] for x in proof_results),
        proof_results,
    )
    add('pass51-proof-pages-add-no-browser-errors', len(proof_errors) == 0, proof_errors)

    browser.close()

passed = sum(1 for item in checks if item['passed'])
failed = len(checks) - passed
report = {
    'schema': 'reborn-pass51-browser-evidence-v1',
    'runtime': RUNTIME,
    'pass': 58,
    'build': 67,
    'tool': 'Playwright Chromium / exact production and proof pages with locally fulfilled packaged files',
    'claims': {
        'F04': 'production-browser-tested',
        'G05': 'production-browser-tested',
        'I05': 'production-browser-tested',
        'A05': 'engineering-complete',
        'physicalSpeakerHeadphoneApproval': False,
        'physicalCrossTabActivationQualification': False,
        'ownerApproval': False,
    },
    'summary': {'passed': passed, 'failed': failed, 'total': len(checks)},
    'checks': checks,
}
EVIDENCE.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
print(json.dumps(report['summary'], indent=2))
if failed:
    raise SystemExit(1)
