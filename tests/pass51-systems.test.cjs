'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workspace=path.resolve(__dirname,'..');
const play=path.join(workspace,'src/website/play');
const Audio=require(path.join(play,'audio-lifecycle.js'));
const Experience=require(path.join(play,'experience-lifecycle.js'));
const Data=require(path.join(play,'data-lifecycle.js'));
const OfflineClient=require(path.join(play,'offline-shell-client.js'));
const Offline=require(path.join(play,'offline-shell.js'));
const audioContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/audio-lifecycle-contract.json'),'utf8'));
const experienceContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/experience-lifecycle-contract.json'),'utf8'));
const dataContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/data-lifecycle-contract.json'),'utf8'));
const shellManifest=JSON.parse(fs.readFileSync(path.join(play,'shell-manifest.json'),'utf8'));
const gameHtml=fs.readFileSync(path.join(play,'index.html'),'utf8');
const {productionSource,runtimeSource,order:productionOrder,source:productionFile}=require('./production-source.cjs').load(play);
const sw=fs.readFileSync(path.join(play,'sw.js'),'utf8');
const offlineClientText=fs.readFileSync(path.join(play,'offline-shell-client.js'),'utf8');
const tests=[];
function test(name,fn){tests.push({name,fn});}
class MemoryStorage{
  constructor(values={}){this.map=new Map(Object.entries(values));this.clearCalls=0;}
  get length(){return this.map.size;}
  key(i){return [...this.map.keys()][i]??null;}
  getItem(k){return this.map.has(k)?this.map.get(k):null;}
  setItem(k,v){this.map.set(String(k),String(v));}
  removeItem(k){this.map.delete(k);}
  clear(){this.clearCalls++;this.map.clear();}
}
function audioAdapter(options={}){
  const state={context:false,contextState:'not-created',ensureCalls:0,suspendCalls:0,gains:[],failures:Number(options.failures)||0};
  return {state,
    adapter:{available:()=>options.available!==false,hasContext:()=>state.context,state:()=>state.contextState,
      async ensure(){state.ensureCalls++;if(state.failures>0){state.failures--;throw new Error('simulated audio failure');}state.context=true;state.contextState='running';},
      async suspend(){state.suspendCalls++;if(state.context)state.contextState='suspended';},
      async setAudible(value,seconds,reason){state.gains.push({value,seconds,reason});}
    }
  };
}
function transition(label='entry'){return {schema:'reborn-world-transition-v1',label,world:{id:'north-berwick'},simulation:{time:12,car:{x:1,z:2}},camera:{style:0}};}
function fakeClient(responses){
  class Channel{
    constructor(){const p1={onmessage:null,close(){}};const p2={respond:data=>queueMicrotask(()=>p1.onmessage?.({data}))};this.port1=p1;this.port2=p2;}
  }
  const worker={postMessage(message,ports){const response=typeof responses==='function'?responses(message):responses[message.type];ports[0].respond(response||{ok:true,type:message.type});}};
  const registration={active:worker};
  const serviceWorker={controller:worker,ready:Promise.resolve(registration)};
  const fetcher=async()=>({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>shellManifest});
  return OfflineClient.createClient({shell:Offline,fetch:fetcher,serviceWorker,registration,MessageChannel:Channel,timeoutMs:500});
}

// F04 — audio lifecycle and page ownership.
test('F04 contract pins Build 067 and local nonfatal policy',()=>{const c=Audio.validateContract(audioContract);assert.equal(c.runtime,'0.64.0-world-atmosphere-p067');assert.equal(c.pass,58);assert.equal(c.build,67);assert.equal(c.policy.failureIsNonFatal,true);assert.equal(c.policy.automaticNetworkAudio,false);});
test('F04 audio starts locked without creating a context',()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);const s=c.snapshot();assert.equal(s.state,'locked');assert.equal(s.contextEpoch,0);assert.equal(a.state.ensureCalls,0);});
test('F04 visible reconciliation cannot autoplay before a gesture',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setVisible(true);await c.setAppState('play');assert.equal(a.state.ensureCalls,0);assert.equal(c.snapshot().unlocked,false);});
test('F04 first gesture creates one context and enters running play state',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');const s=await c.gesture('test-gesture');assert.equal(a.state.ensureCalls,1);assert.equal(s.contextEpoch,1);assert.equal(s.state,'running');assert.equal(a.state.gains.at(-1).value,1);});
test('F04 concurrent starts share one pending context creation',async()=>{const a=audioAdapter();let release;a.adapter.ensure=async()=>{a.state.ensureCalls++;await new Promise(r=>release=r);a.state.context=true;a.state.contextState='running';};const c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');const p1=c.gesture('one'),p2=c.gesture('two');release();await Promise.all([p1,p2]);assert.equal(a.state.ensureCalls,1);});
test('F04 app-state muting keeps the one allocated context',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.gesture();await c.setAppState('menu');assert.equal(a.state.context,true);assert.equal(c.snapshot().state,'muted');assert.equal(a.state.gains.at(-1).value,0);});
test('F04 disabling sound uses the contracted gain ramp',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.gesture();await c.setEnabled(false);const g=a.state.gains.at(-1);assert.equal(g.value,0);assert.equal(g.seconds,audioContract.policy.gainRampSeconds);});
test('F04 hiding the page suspends an existing context',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.gesture();const s=await c.setVisible(false);assert.equal(s.state,'suspended');assert.equal(a.state.suspendCalls,1);assert.equal(a.state.contextState,'suspended');});
test('F04 bfcache restore resumes only a previously unlocked enabled page',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.gesture();await c.pageHide(true);a.state.contextState='suspended';const s=await c.pageShow(true);assert.equal(s.state,'running');assert.ok(a.state.ensureCalls>=2);});
test('F04 a locked bfcache restore still does not create audio',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.pageHide(true);await c.pageShow(true);assert.equal(a.state.ensureCalls,0);assert.equal(c.snapshot().state,'locked');});
test('F04 interrupted context state is explicit and recoverable by later gesture',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.gesture();a.state.contextState='interrupted';let s=c.contextChanged('interrupted');assert.equal(s.state,'interrupted');a.state.contextState='running';s=await c.gesture('recover-gesture');assert.equal(s.state,'running');});
test('F04 repeated context failures are bounded',async()=>{const a=audioAdapter({failures:9}),c=Audio.createCoordinator(a.adapter,audioContract);await c.setAppState('play');await c.gesture();await c.recover('r1',true);await c.recover('r2',true);const before=a.state.ensureCalls,s=await c.recover('r3',true);assert.equal(s.state,'failed');assert.equal(s.lastReason,'recovery-limit');assert.equal(a.state.ensureCalls,before);});
test('F04 unavailable audio remains nonfatal and reports state',()=>{const a=audioAdapter({available:false}),c=Audio.createCoordinator(a.adapter,audioContract);const s=c.noteFailure(new Error('unavailable'),'test');assert.equal(s.state,'unavailable');assert.equal(s.failures,1);});
test('F04 history is bounded by the contract',async()=>{const a=audioAdapter(),c=Audio.createCoordinator(a.adapter,audioContract);for(let i=0;i<60;i++)await c.setEnabled(i%2===0);assert.ok(c.snapshot().history.length<=audioContract.policy.stateHistoryLimit);});
test('F04 runtime source delegates context lifecycle to the extracted coordinator',()=>{for(const marker of ['RebornAudioLifecycle.createCoordinator','audioLifecycle.pageHide','audioLifecycle.pageShow','audioLifecycle.setVisible','audioLifecycle.recover'])assert.ok(productionSource.includes(marker),marker);});

// G05 — workshop, memory, ghost and replay lifecycle.
test('G05 contract pins one primary save subtree and no new top-level key',()=>{const c=Experience.validateContract(experienceContract);assert.equal(c.runtime,Audio.RUNTIME);assert.equal(c.storage.primaryKey,'995.reborn.save.v1');assert.equal(c.storage.newTopLevelKey,false);});
test('G05 upgraded workshop completion hydrates without reset',()=>{const c=Experience.createCoordinator(experienceContract);c.hydrate({}, {completed:true});assert.equal(c.snapshot().workshop.completed,true);});
test('G05 workshop can be opened, closed and reentered without losing completion',()=>{const c=Experience.createCoordinator(experienceContract);c.workshopOpen(0);c.workshopChoice(2,true,true);c.workshopOpen(1);c.workshopClose();const s=c.snapshot();assert.equal(s.workshop.completed,true);assert.equal(s.workshop.sessions,2);assert.equal(s.workshop.active,false);});
test('G05 workshop stage is clamped to the authored three stages',()=>{const c=Experience.createCoordinator(experienceContract);c.workshopOpen(99);assert.equal(c.snapshot().workshop.stage,2);});
test('G05 an interrupted recording draft is recognized on reload',()=>{const c=Experience.createCoordinator(experienceContract);c.hydrate({draft:{active:true,id:'memory-a',world:'north-berwick',mode:'free'}},{});const s=c.snapshot();assert.equal(s.restoredDraft,true);assert.equal(s.recording.phase,'recording-paused');});
test('G05 recordings are restricted to North Berwick free drive',()=>{const c=Experience.createCoordinator(experienceContract);assert.throws(()=>c.beginRecording({id:'x',world:'blackwater',mode:'free'}),/North Berwick/);assert.throws(()=>c.beginRecording({id:'x',world:'north-berwick',mode:'story'}),/Free Drive/);});
test('G05 recording pause and resume are explicit',()=>{const c=Experience.createCoordinator(experienceContract);c.beginRecording({id:'memory-a',world:'north-berwick',mode:'free'});c.pauseRecording('menu');assert.equal(c.snapshot().recording.phase,'recording-paused');c.resumeRecording();assert.equal(c.snapshot().recording.phase,'recording');});
test('G05 interrupted recording never implies completion',()=>{const c=Experience.createCoordinator(experienceContract);c.beginRecording({id:'memory-a',world:'north-berwick',mode:'free'});c.interruptRecording('reload',true);const s=c.snapshot();assert.equal(s.interruptions,1);assert.equal(s.recording.phase,'interrupted');assert.equal(s.history.some(x=>x.type==='recording-finish'),false);});
test('G05 short discarded recording clears active recording',()=>{const c=Experience.createCoordinator(experienceContract);c.beginRecording({id:'memory-a',world:'north-berwick',mode:'free'});c.finishRecording(null);assert.equal(c.snapshot().recording,null);assert.equal(c.snapshot().history[0].type,'recording-discard-short');});
test('G05 completed recording records bounded metrics then clears active state',()=>{const c=Experience.createCoordinator(experienceContract);c.beginRecording({id:'memory-a',world:'north-berwick',mode:'free'});c.finishRecording({id:'memory-a',duration:20,distanceM:100});const s=c.snapshot();assert.equal(s.recording,null);assert.equal(s.history[0].detail.distanceM,100);});
test('G05 ghost playback can pause, resume and stop',()=>{const c=Experience.createCoordinator(experienceContract);c.beginGhost('memory-a');c.toggleGhost();assert.equal(c.snapshot().ghost.paused,true);c.toggleGhost();assert.equal(c.snapshot().ghost.paused,false);c.stopGhost('done');assert.equal(c.snapshot().ghost,null);});
test('G05 replay requires a transition capsule and starts paused',()=>{const c=Experience.createCoordinator(experienceContract);assert.throws(()=>c.beginReplay('memory-a',null),/transition/);const s=c.beginReplay('memory-a',transition()).replay;assert.equal(s.paused,true);assert.match(s.returnDigest,/^[a-f0-9]{64}$/);});
test('G05 starting replay stops an active ghost',()=>{const c=Experience.createCoordinator(experienceContract);c.beginGhost('memory-a');c.beginReplay('memory-a',transition());const s=c.snapshot();assert.equal(s.ghost,null);assert.equal(s.replay.id,'memory-a');});
test('G05 replay transition digest ignores diagnostic labels only',()=>{assert.equal(Experience.transitionDigest(transition('a')),Experience.transitionDigest(transition('b')));const changed=transition('b');changed.simulation.time=99;assert.notEqual(Experience.transitionDigest(transition('a')),Experience.transitionDigest(changed));});
test('G05 exact replay restoration succeeds',()=>{const c=Experience.createCoordinator(experienceContract),t=transition('entry');c.beginReplay('memory-a',t);const r=c.finishReplay({...t,label:'restored'});assert.equal(r.ok,true);assert.equal(c.snapshot().replay,null);});
test('G05 mismatched replay restoration fails closed and records evidence',()=>{const c=Experience.createCoordinator(experienceContract),t=transition();c.beginReplay('memory-a',t);const changed=transition();changed.camera.style=2;const r=c.finishReplay(changed);assert.equal(r.ok,false);assert.match(r.error,/differs/);assert.equal(c.snapshot().history[0].type,'replay-restore-failed');});
test('G05 deleting active ghost recording clears playback',()=>{const c=Experience.createCoordinator(experienceContract);c.beginGhost('memory-a');c.deleteRecording('memory-a');assert.equal(c.snapshot().ghost,null);assert.equal(c.snapshot().deletions,1);});
test('G05 deleting active replay recording clears playback',()=>{const c=Experience.createCoordinator(experienceContract);c.beginReplay('memory-a',transition());c.deleteRecording('memory-a');assert.equal(c.snapshot().replay,null);assert.equal(c.snapshot().history.some(x=>x.type==='replay-stop'),true);});
test('G05 history remains bounded',()=>{const c=Experience.createCoordinator(experienceContract);for(let i=0;i<80;i++){c.workshopOpen(i%3);c.workshopClose();}assert.ok(c.snapshot().history.length<=experienceContract.historyLimit);});
test('G05 production paths feed workshop, memory, ghost and replay coordinator',()=>{for(const marker of ['experienceLifecycle.workshopOpen','experienceLifecycle.beginRecording','experienceLifecycle.beginGhost','experienceLifecycle.beginReplay','experienceLifecycle.finishReplay','experienceLifecycle.deleteRecording'])assert.ok(productionSource.includes(marker),marker);});

// I05 — safe activation, rollback and local-data privacy.
test('I05 contract pins local-only, no-account, no-telemetry behavior',()=>{const c=Data.validateContract(dataContract);assert.equal(c.privacy.localOnly,true);assert.equal(c.privacy.networkUpload,false);assert.equal(c.privacy.telemetry,false);assert.equal(c.privacy.account,false);assert.equal(c.privacy.cloudSave,false);});
test('I05 storage inventory returns only exact app-owned keys and prefixes',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save','995.reborn.story.v1':'story','995.reborn.session.export.a':'temp','unrelated.key':'secret'}),scan=Data.scanStorage(storage,dataContract);assert.deepEqual(scan.items.map(x=>x.key),['995.reborn.save.v1','995.reborn.session.export.a','995.reborn.story.v1']);assert.equal(scan.items.some(x=>x.value==='secret'),false);});
test('I05 manual export is deterministic for a fixed timestamp',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save'}),a=Data.createBundle(storage,dataContract,{createdAt:'2026-10-19T00:00:00Z'}),b=Data.createBundle(storage,dataContract,{createdAt:'2026-10-19T00:00:00Z'});assert.deepEqual(a,b);assert.match(a.integrity.sha256,/^[a-f0-9]{64}$/);});
test('I05 valid same-runtime export verifies',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save'}),bundle=Data.createBundle(storage,dataContract,{createdAt:'2026-10-19T00:00:00Z'});assert.equal(Data.validateBundle(bundle,dataContract).entries[0].key,'995.reborn.save.v1');});
test('I05 tampered local-data export is rejected',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save'}),bundle=Data.createBundle(storage,dataContract,{createdAt:'2026-10-19T00:00:00Z'});bundle.entries[0].value='tampered';assert.throws(()=>Data.validateBundle(bundle,dataContract),/integrity/);});
test('I05 wrong-runtime local-data export is rejected',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save'}),bundle=Data.createBundle(storage,dataContract,{createdAt:'2026-10-19T00:00:00Z'});bundle.runtime='other';assert.throws(()=>Data.validateBundle(bundle,dataContract),/different runtime/);});
test('I05 injected unknown origin key is rejected even with recomputed-looking record',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save'}),bundle=Data.createBundle(storage,dataContract,{createdAt:'2026-10-19T00:00:00Z'});bundle.entries.push({key:'unrelated.key',group:'progress',value:'x'});assert.throws(()=>Data.validateBundle(bundle,dataContract),/integrity|unknown origin/);});
test('I05 deletion requires exact confirmation phrase',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save'});assert.throws(()=>Data.deleteGroup(storage,'progress','delete',dataContract),/confirmation/);assert.equal(storage.getItem('995.reborn.save.v1'),'save');});
test('I05 exact progress deletion leaves unrelated and acceptance keys intact',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save','995.reborn.acceptance.v1':'accept','unrelated.key':'keep'}),r=Data.deleteGroup(storage,'progress','DELETE LOCAL PROGRESS',dataContract);assert.deepEqual(r.removed,['995.reborn.save.v1']);assert.equal(storage.getItem('995.reborn.acceptance.v1'),'accept');assert.equal(storage.getItem('unrelated.key'),'keep');assert.equal(storage.clearCalls,0);});
test('I05 acceptance deletion is separate from progress deletion',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'save','995.reborn.acceptance.v1':'accept'});Data.deleteGroup(storage,'acceptance','DELETE ACCEPTANCE DATA',dataContract);assert.equal(storage.getItem('995.reborn.save.v1'),'save');assert.equal(storage.getItem('995.reborn.acceptance.v1'),null);});
test('I05 activation requires explicit consent',()=>{const r=Data.activationPlan({tabs:[{safe:true}],current:'new',active:'old',generations:['old','new']},dataContract);assert.equal(r.ok,false);assert.equal(r.reason,'explicit-consent-required');});
test('I05 activation fails closed while any tab is busy',()=>{const r=Data.activationPlan({explicit:true,tabs:[{safe:true},{safe:false}],current:'new',active:'old',generations:['old','new']},dataContract);assert.equal(r.ok,false);assert.equal(r.reason,'tab-busy');});
test('I05 activation requires the current generation to be cached',()=>{const r=Data.activationPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'old',generations:['old']},dataContract);assert.equal(r.reason,'current-generation-missing');});
test('I05 valid activation plan retains the prior generation without local-storage mutation',()=>{const r=Data.activationPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'old',generations:['old','new']},dataContract);assert.deepEqual(r,{ok:true,action:'activate',target:'new',previous:'old',localStorageMutation:false});});
test('I05 rollback fails closed without a previous cached generation',()=>{const r=Data.rollbackPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'new',generations:['new']},dataContract);assert.equal(r.reason,'previous-generation-missing');});
test('I05 valid rollback selects a cached previous generation without save mutation',()=>{const r=Data.rollbackPlan({explicit:true,tabs:[{safe:true}],current:'new',active:'new',generations:['old','new']},dataContract);assert.equal(r.ok,true);assert.equal(r.target,'old');assert.equal(r.localStorageMutation,false);});
test('I05 privacy summary excludes values and unrelated keys',()=>{const storage=new MemoryStorage({'995.reborn.save.v1':'secret-save','unrelated.key':'secret-other'}),s=Data.privacySummary(storage,dataContract);assert.deepEqual(s.keys.map(x=>x.key),['995.reborn.save.v1']);assert.equal(JSON.stringify(s).includes('secret-save'),false);assert.equal(s.networkUpload,false);});
test('I05 production source never calls localStorage.clear for app data',()=>{assert.equal(productionSource.includes('localStorage.clear('),false);assert.equal(sw.includes('localStorage'),false);assert.equal(offlineClientText.includes('localStorage'),false);});
test('I05 service worker has explicit generation listing, rollback, current and cache-clear messages',()=>{for(const marker of ['REBORN_SHELL_GENERATIONS','REBORN_ROLLBACK_SHELL','REBORN_RETURN_CURRENT','REBORN_CLEAR_OFFLINE_CACHES'])assert.ok(sw.includes(marker),marker);assert.ok(sw.includes('saveMutation:false'));});
test('I05 service worker uses a control pointer separate from generation caches',()=>{assert.ok(sw.includes('CONTROL_CACHE'));assert.ok(sw.includes('activeCacheName'));assert.ok(sw.includes('writeControl'));});
test('I05 local-data settings expose export, rollback, exact deletion and offline-only clear',()=>{for(const id of ['data-lifecycle-panel','data-export','offline-generations','offline-rollback','offline-return-current','data-delete-group','data-delete-phrase','offline-clear-phrase'])assert.ok(productionSource.includes(`id="${id}"`),id);assert.ok(productionSource.includes('CLEAR OFFLINE FILES ONLY'));});
test('I05 offline client sends explicit generation operations and never claims save mutation',async()=>{const seen=[];const client=fakeClient(message=>{seen.push(message);return {ok:true,generations:[{cacheName:'old'},{cacheName:'new'}],active:'new',current:'new',saveMutation:false};});await client.generations();await client.rollback('old');await client.returnCurrent();await client.clearOffline();assert.deepEqual(seen.map(x=>x.type),['REBORN_SHELL_GENERATIONS','REBORN_ROLLBACK_SHELL','REBORN_RETURN_CURRENT','REBORN_CLEAR_OFFLINE_CACHES']);assert.ok(seen.slice(1).every(x=>x.explicit===true));assert.equal(client.snapshot().saveMutation,false);});
test('I05 offline client records rollback and clear counters only on success',async()=>{const client=fakeClient(message=>message.type==='REBORN_CLEAR_OFFLINE_CACHES'?{ok:true,saveMutation:false}:{ok:true,generations:[],saveMutation:false});await client.rollback('old');await client.returnCurrent();await client.clearOffline();const s=client.snapshot();assert.equal(s.rollbacks,2);assert.equal(s.cacheClears,1);});

// A05 — bounded extraction only, no rewrite claim.
test('A05 three lifecycle boundaries are separate runtime modules',()=>{for(const file of ['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js'])assert.equal(fs.existsSync(path.join(play,file)),true,file);});
test('A05 retained lifecycle modules load before extracted core startup',()=>{for(const file of ['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js'])assert.ok(productionOrder(file)>=0,file);assert.ok(productionOrder('data-lifecycle.js')<productionOrder('core-simulation.js'));});
test('A05 production bridges expose versioned snapshots without network methods',()=>{for(const bridge of ['REBORN_AUDIO_LIFECYCLE','REBORN_EXPERIENCE_LIFECYCLE','REBORN_DATA_LIFECYCLE'])assert.ok(productionSource.includes(`window.${bridge}`),bridge);for(const module of [Audio,Experience,Data])assert.equal(module.RUNTIME,'0.64.0-world-atmosphere-p067');});
test('A05 lifecycle modules remain external after full runtime-boundary extraction',()=>{assert.ok(gameHtml.length<200000);for(const file of ['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js'])assert.ok(fs.existsSync(path.join(play,file)),file);const status=JSON.parse(fs.readFileSync(path.join(workspace,'GA_STATUS.json'),'utf8'));assert.ok(status.completedWorkOrders.includes('A05'));});
test('Pass 51 complete shell includes all three extracted modules and contracts',()=>{const assets=new Set(shellManifest.assets.map(x=>x.path));for(const item of ['audio-lifecycle.js','experience-lifecycle.js','data-lifecycle.js','contracts/audio-lifecycle-contract.json','contracts/experience-lifecycle-contract.json','contracts/data-lifecycle-contract.json'])assert.ok(assets.has(item),item);});

(async()=>{
 let passed=0,failed=0;const executed=[];
 for(const item of tests){try{await item.fn();passed++;executed.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;executed.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}
 const summary={passed,failed,total:tests.length};console.log(`SUMMARY ${passed}/${tests.length} Pass 51 system tests passed`);
 const output={schema:'reborn-pass51-systems-test-evidence-v1',runtime:Audio.RUNTIME,pass:58,build:67,summary,claims:{F04:'engineering-tested',G05:'engineering-tested',I05:'engineering-tested',A05:'advanced-not-complete',physicalCrossTabQualification:false,ownerApproval:false},checks:executed};
 const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass51-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(output,null,2)+'\n');if(failed)process.exitCode=1;
})();
