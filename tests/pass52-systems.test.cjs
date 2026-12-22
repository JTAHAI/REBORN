'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workspace=path.resolve(__dirname,'..');
const site=path.join(workspace,'src/website');
const play=path.join(site,'play');
const Retained=require(path.join(play,'retained-content.js'));
const Experience=require(path.join(play,'experience-lifecycle.js'));
const Completion=require(path.join(play,'completion-audit.js'));
const Hosting=require(path.join(play,'hosting-policy.js'));
const completionContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/content-completion-contract.json'),'utf8'));
const hostingContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/hosting-contract.json'),'utf8'));
const retainedContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/retained-content-contract.json'),'utf8'));
const experienceContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/experience-lifecycle-contract.json'),'utf8'));
const gameHtml=fs.readFileSync(path.join(play,'index.html'),'utf8');
const {productionSource,runtimeSource,order:productionOrder,source:productionFile}=require('./production-source.cjs').load(play);
const shellManifest=JSON.parse(fs.readFileSync(path.join(play,'shell-manifest.json'),'utf8'));
const redirects=fs.readFileSync(path.join(site,'_redirects'),'utf8');
const headers=fs.readFileSync(path.join(site,'_headers'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(play,'manifest.webmanifest'),'utf8'));
const tests=[];
function test(name,fn){tests.push({name,fn});}
function clone(v){return JSON.parse(JSON.stringify(v));}
const TOWN=[...completionContract.catalog.townEventTypes];
const STORIES=[...completionContract.catalog.passengerStories];
const ECHO=[...completionContract.catalog.echoAnchors];
function resultFor(mode,seconds=60){
 const r={mode,success:true,missionStatus:'complete',carHealth:92,seconds};
 if(mode==='run')r.checkpoints=9;
 if(mode==='pursuit')r.escapeSeconds=10;
 if(mode==='arena')r.kills=3;
 return r;
}
function finishAllRetained(raw=null){
 const director=new Retained.Director(raw,retainedContract);
 const chapterModes={ignition:'free',road:'run',ghost:'pursuit',evolve:'arena'};
 let seconds=40;
 for(const id of completionContract.catalog.storyChapters){
  const mode=chapterModes[id];director.begin({mode,chapterId:id,source:'pass52-proof'});const done=director.finish(resultFor(mode,seconds++));assert.equal(done.success,true,id);
 }
 for(const mode of ['run','pursuit','arena']){director.begin({mode,source:'pass52-proof'});const done=director.finish(resultFor(mode,mode==='run'?90:mode==='pursuit'?42:70));assert.equal(done.success,true,mode);}
 director.observeTown({resolvedEvents:TOWN.map((type,index)=>({id:`pass52-${String(index+1).padStart(2,'0')}-${type}`,type,state:'resolved',choice:index%2?'help':'detour'}))});
 const passengerState={completed:STORIES,history:STORIES.map((id,index)=>({story:id,outcome:`story-${index+1}-complete`}))};
 director.syncPassenger(passengerState,{type:'complete',story:STORIES.at(-1),eventId:'pass52-passengers-complete',outcome:'all passenger stories complete',metrics:{elapsed:500}});
 const choices=['place','feeling','quiet'];
 const visits=Object.fromEntries(ECHO.map((id,index)=>[id,{present:true,memory:true,choice:choices[index%choices.length]}]));
 director.syncEcho({visits,completed:true,elapsed:620},{type:'complete',id:ECHO.at(-1),eventId:'pass52-echo-complete',seconds:620});
 return director.export();
}
function finishExperience({upgraded=false}={}){
 const coordinator=Experience.createCoordinator(experienceContract);
 if(upgraded)coordinator.hydrate({draft:{active:true,id:'old-draft',world:'north-berwick',mode:'free'}},{completed:false});
 coordinator.workshopOpen(0);coordinator.workshopChoice(2,true,true);
 const recording={id:'pass52-drive-1',duration:12,distanceM:96,samples:[[0,0,0,0],[12,96,0,0]]};
 coordinator.beginRecording({id:recording.id,world:'north-berwick',mode:'free'});coordinator.finishRecording(recording);
 coordinator.beginGhost(recording.id);coordinator.stopGhost('proof-complete');
 const capsule={schema:'reborn-world-transition-v1',world:{id:'north-berwick'},simulation:{time:42,car:{x:2,z:4}},camera:{style:0}};
 coordinator.beginReplay(recording.id,capsule);const replay=coordinator.finishReplay({...capsule,label:'ignored'});assert.equal(replay.ok,true);
 const experience=coordinator.snapshot();
 const save={version:1,content:null,workshopMemories:{completed:true},memories:{recordings:[recording],history:[{type:'ghost',id:recording.id},{type:'replay',id:recording.id}]}};
 return {experience,save};
}
function completeScenario({source='fresh-save',raw=null,upgraded=false}={}){
 const {experience,save}=finishExperience({upgraded});save.content=finishAllRetained(raw);return {source,save,experience};
}

// G06 completion proof contract and real progression.
test('G06 completion contract pins Build 067 and exact inventory sizes',()=>{const c=Completion.validateContract(completionContract);assert.equal(c.runtime,'0.64.0-world-atmosphere-p067');assert.equal(c.pass,58);assert.equal(c.build,67);assert.equal(c.catalog.storyChapters.length,4);assert.equal(c.catalog.standaloneActivities.length,3);assert.equal(c.catalog.townEventTypes.length,31);assert.equal(c.catalog.passengerStories.length,3);assert.equal(c.catalog.echoAnchors.length,6);});
test('G06 fresh-save progression through retained-content production methods completes all nine sections',()=>{const report=Completion.evaluate(completeScenario(),completionContract);assert.equal(report.complete,true);assert.deepEqual(report.score,{passed:9,total:9});assert.deepEqual(report.missing,[]);});
test('G06 upgraded partial retained-content state preserves progress and completes',()=>{const partial=Retained.defaults();partial.story.completed=['ignition','road'];partial.story.lastChapter='road';partial.activities.run.attempts=2;partial.town.seenResolvedIds=['legacy-event'];partial.town.resolved=1;partial.town.types['disabled-vehicle']=1;partial.unknownFutureField={keep:'outside-sanitized-content'};const scenario=completeScenario({source:'upgraded-save',raw:partial,upgraded:true});const report=Completion.evaluate(scenario,completionContract);assert.equal(report.complete,true);assert.equal(report.source,'upgraded-save');assert.equal(scenario.save.content.story.completed.length,4);assert.ok(scenario.save.content.activities.run.attempts>=3);});
test('G06 evaluator is read-only for fresh and upgraded inputs',()=>{for(const scenario of [completeScenario(),completeScenario({source:'upgraded-save',upgraded:true})]){const before=clone(scenario),report=Completion.evaluate(scenario,completionContract);assert.equal(report.readOnly,true);assert.deepEqual(scenario,before);}});
test('G06 proof record preserves source and completion result without owner or device inference',()=>{const proof=Completion.proofRecord('fresh-save',completeScenario(),completionContract);assert.equal(proof.complete,true);assert.equal(proof.source,'fresh-save');assert.equal(proof.productionMethodsRequired,true);assert.equal(proof.report.ownerApproval,false);assert.equal(proof.report.physicalDeviceApproval,false);});
test('G06 empty new save is incomplete rather than auto-awarded',()=>{const report=Completion.evaluate({source:'fresh-save',save:{version:1,content:Retained.defaults(),workshopMemories:{},memories:{}},experience:Experience.createCoordinator(experienceContract).snapshot()},completionContract);assert.equal(report.complete,false);assert.equal(report.score.passed,0);assert.equal(Object.keys(report.sections).length,9);assert.ok(report.missing.length>=9);});
test('G06 four chapter completion must remain contiguous',()=>{const s=completeScenario();s.save.content.story.completed=['ignition','road','evolve'];const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.story.complete,false);assert.ok(report.sections.story.missing.includes('ghost'));});
test('G06 every standalone activity requires a valid stored grade',()=>{const s=completeScenario();s.save.content.activities.run.bestGrade=null;const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.activities.complete,false);assert.ok(report.sections.activities.missing.includes('harbor-run'));});
test('G06 exact town catalog IDs are required, not an arbitrary count of 31',()=>{const s=completeScenario();delete s.save.content.town.types['disabled-vehicle'];s.save.content.town.types['invented-type']=1;const report=Completion.evaluate(s,completionContract);assert.equal(Object.keys(s.save.content.town.types).length,31);assert.equal(report.sections.town.complete,false);assert.ok(report.sections.town.missing.includes('disabled-vehicle'));});
test('G06 all three ordered passenger stories are required',()=>{const s=completeScenario();s.save.content.narrative.passengers.completed=['long-way-home','last-part'];const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.passengers.complete,false);assert.deepEqual(report.sections.passengers.missing,['first-snow']);});
test('G06 every Echo anchor requires both eras and a valid choice',()=>{const s=completeScenario();delete s.save.content.narrative.echoes.choices['hurd-manor'];const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.echoes.complete,false);assert.ok(report.sections.echoes.missing.includes('hurd-manor'));});
test('G06 workshop completion cannot be inferred from merely opening it',()=>{const s=completeScenario();s.save.workshopMemories.completed=false;const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.workshop.complete,false);});
test('G06 memory recording minimum duration, distance and sample count are enforced',()=>{const s=completeScenario();s.save.memories.recordings[0]={id:'weak',duration:1,distanceM:1,samples:[[0,0,0,0]]};const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.memory.complete,false);});
test('G06 ghost completion requires matching valid recording history and lifecycle stop',()=>{const s=completeScenario();s.experience.history=s.experience.history.filter(x=>x.type!=='ghost-stop');const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.ghost.complete,false);});
test('G06 replay completion rejects any restore-failed lifecycle record',()=>{const s=completeScenario();s.experience.history.unshift({type:'replay-restore-failed'});const report=Completion.evaluate(s,completionContract);assert.equal(report.sections.replay.complete,false);});
test('G06 completion contract rejects duplicate inventory entries',()=>{const broken=clone(completionContract);broken.catalog.echoAnchors[5]=broken.catalog.echoAnchors[0];assert.throws(()=>Completion.validateContract(broken),/duplicates/);});
test('G06 completion contract rejects a different runtime',()=>{const broken=clone(completionContract);broken.runtime='0.0.0-wrong';assert.throws(()=>Completion.validateContract(broken),/Build 067/);});
test('G06 upgraded unknown top-level save fields survive the audit unchanged',()=>{const s=completeScenario({source:'upgraded-save',upgraded:true});s.save.futureExtension={version:9,payload:'keep'};const before=clone(s.save.futureExtension);Completion.evaluate(s,completionContract);assert.deepEqual(s.save.futureExtension,before);});

// A06 hosting, redirects and release identity.
test('A06 hosting contract pins canonical static origin and no backend',()=>{const c=Hosting.validateContract(hostingContract);assert.equal(c.canonicalOrigin,'https://reborn.tahai.net');assert.equal(c.architecture.staticFrontEndOnly,true);assert.equal(c.architecture.backendRequired,false);assert.equal(c.architecture.accountRequired,false);assert.equal(c.architecture.telemetry,false);assert.equal(c.architecture.runtimeThirdPartyApi,false);});
test('A06 canonical origin, local preview and file package are classified separately',()=>{assert.equal(Hosting.classifyLocation({protocol:'https:',hostname:'reborn.tahai.net',origin:'https://reborn.tahai.net'}),'production-canonical');assert.equal(Hosting.classifyLocation({protocol:'https:',hostname:'reborn.local',origin:'https://reborn.local'}),'local-preview');assert.equal(Hosting.classifyLocation({protocol:'file:',hostname:'',origin:'null'}),'packaged-file');});
test('A06 MIME policy covers scripts, contracts, manifests, GLB and ZIP',()=>{assert.equal(Hosting.expectedMime('/play/app.js',hostingContract),'text/javascript');assert.equal(Hosting.expectedMime('/play/contracts/x.json',hostingContract),'application/json');assert.equal(Hosting.expectedMime('/play/manifest.webmanifest',hostingContract),'application/manifest+json');assert.equal(Hosting.expectedMime('/play/assets/car.glb',hostingContract),'model/gltf-binary');assert.equal(Hosting.expectedMime('/downloads/game.zip',hostingContract),'application/zip');});
test('A06 valid JavaScript response is accepted',()=>{const r=Hosting.validateResponse({path:'/play/completion-audit.js',status:200,contentType:'text/javascript; charset=utf-8',bodyPrefix:'(function(){})'},hostingContract);assert.equal(r.ok,true);});
test('A06 HTML masquerading as a JavaScript asset is rejected',()=>{const r=Hosting.validateResponse({path:'/play/completion-audit.js',status:200,contentType:'text/html',bodyPrefix:'<!doctype html><html>'},hostingContract);assert.equal(r.ok,false);assert.match(r.reason,/mime|html/);});
test('A06 missing asset returning the HTML fallback is rejected',()=>{const r=Hosting.validateResponse({path:'/play/missing.js',status:404,contentType:'text/html',bodyPrefix:'<html>fallback</html>'},hostingContract);assert.equal(r.ok,false);assert.equal(r.reason,'asset-404-returned-html');});
test('A06 hosting runtime snapshot never claims deployment',()=>{const doc={querySelector:()=>({href:'https://reborn.tahai.net/play/'})};const s=Hosting.snapshot({protocol:'https:',hostname:'reborn.local',origin:'https://reborn.local',pathname:'/play/'},doc,hostingContract);assert.equal(s.mode,'local-preview');assert.equal(s.staticFrontEndOnly,true);assert.equal(s.backendRequired,false);assert.equal(s.deploymentClaimed,false);});
test('A06 redirects include canonical play slash, game, tribute, source and legacy download',()=>{for(const line of ['/play /play/ 301','/game /play/ 302','/tribute /#tribute 302','/source https://github.com/JTAHAI/reborn 302',`/downloads/99-5-REBORN-Memorial-PLAY.html ${hostingContract.paths.standalone} 302`])assert.ok(redirects.includes(line),line);});
test('A06 headers pin service-worker scope, MIME and no-cache behavior',()=>{for(const marker of ['Service-Worker-Allowed: /play/','Content-Type: application/manifest+json; charset=utf-8','Content-Type: model/gltf-binary','Content-Type: application/json; charset=utf-8','X-Content-Type-Options: nosniff'])assert.ok(headers.includes(marker),marker);});
test('A06 PWA manifest identifies Build 067 and current cache generation',()=>{assert.equal(manifest.name,'99½ REBORN — Build 067 Unified Atmosphere');assert.equal(manifest.short_name,'REBORN 067');assert.equal(manifest.start_url,'./?build=f58atmosphere67');});
test('A06 public metadata does not claim deployment or GA',()=>{const release=JSON.parse(fs.readFileSync(path.join(site,'release.json'),'utf8'));assert.equal(release.runtime,'0.64.0-world-atmosphere-p067');assert.equal(release.status,'playable-pre-alpha');assert.match(release.gaReadinessStatus,/pre-RC/i);assert.equal(release.runtimeContracts.hosting.deploymentClaimed,false);});
test('A06 current visitor pages are Build 067 while historical kits are explicitly archived',()=>{const home=fs.readFileSync(path.join(site,'index.html'),'utf8');assert.ok(home.includes('BUILD 067'));for(const rel of ['creator-kit/index.html','pro-tier/index.html','roadmap/index.html']){const text=fs.readFileSync(path.join(site,rel),'utf8');assert.ok(text.includes('ARCHIVED')||text.includes('Origin Build'),rel);}});
test('A06 hosting and completion proof pages exist with machine-readable manifests',()=>{for(const rel of ['hosting/index.html','hosting/hosting-manifest.json','content-completion/index.html','content-completion/content-completion-manifest.json'])assert.equal(fs.existsSync(path.join(site,rel)),true,rel);});

// A05 bounded extraction advances without rewrite claims.
test('A05 completion and hosting boundaries are independent modules',()=>{for(const file of ['completion-audit.js','hosting-policy.js'])assert.equal(fs.existsSync(path.join(play,file)),true,file);});
test('A05 completion and hosting modules load before extracted core startup',()=>{for(const file of ['completion-audit.js','hosting-policy.js'])assert.ok(productionOrder(file)>=0,file);assert.ok(productionOrder('hosting-policy.js')<productionOrder('core-simulation.js'));});
test('A05 production bridges expose completion and hosting snapshots',()=>{for(const bridge of ['REBORN_COMPLETION_AUDIT','REBORN_HOSTING_POLICY'])assert.ok(productionSource.includes(`window.${bridge}`),bridge);assert.ok(productionSource.includes('pass52:{completion:completionAuditSnapshot(),hosting:hostingPolicySnapshot()}'));});
test('A05 extracted policy modules contain no network upload or account method',()=>{for(const file of ['completion-audit.js','hosting-policy.js']){const text=fs.readFileSync(path.join(play,file),'utf8');assert.equal(/XMLHttpRequest|WebSocket|sendBeacon|\.upload\s*\(/.test(text),false,file);}});
test('A05 source-boundary extraction is now complete without an engine rewrite',()=>{assert.ok(gameHtml.length<200000);assert.equal(/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i.test(gameHtml),false);const status=JSON.parse(fs.readFileSync(path.join(workspace,'GA_STATUS.json'),'utf8'));assert.ok(status.completedWorkOrders.includes('A05'));assert.equal(status.advancedWorkOrders.includes('A05'),false);});
test('Pass 52 complete shell includes both new modules and contracts',()=>{const assets=new Set(shellManifest.assets.map(x=>x.path));for(const item of ['completion-audit.js','hosting-policy.js','contracts/content-completion-contract.json','contracts/hosting-contract.json'])assert.ok(assets.has(item),item);});

(async()=>{
 let passed=0,failed=0;const executed=[];
 for(const item of tests){try{await item.fn();passed++;executed.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;executed.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}
 const summary={passed,failed,total:tests.length};console.log(`SUMMARY ${passed}/${tests.length} Pass 52 system tests passed`);
 const output={schema:'reborn-pass52-systems-test-evidence-v1',runtime:Completion.RUNTIME,pass:58,build:67,summary,claims:{G06:'engineering-tested-fresh-and-upgraded-save-completion',A06:'engineering-tested-static-hosting-and-accurate-metadata',A05:'completed-by-pass53-source-boundaries',ownerApproval:false,physicalDeviceApproval:false,deployment:false},checks:executed};
 const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass52-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(output,null,2)+'\n');if(failed)process.exitCode=1;
})();
