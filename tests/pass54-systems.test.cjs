'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const workspace=path.resolve(__dirname,'..');
const play=path.join(workspace,'src/website/play');
const contract=JSON.parse(fs.readFileSync(path.join(play,'contracts/qualification-contract.json'),'utf8'));
const registry=JSON.parse(fs.readFileSync(path.join(workspace,'tests/ga-gate-registry.json'),'utf8'));
const config=JSON.parse(fs.readFileSync(path.join(workspace,'release-config.json'),'utf8'));
const recorder=require(path.join(play,'qualification-recorder.js'));
const tests=[];const test=(name,fn)=>tests.push({name,fn});
function fixture(profile='desktopChromiumIntegrated',kind='mixedWeather30',options={synthetic:true}){
  const session=recorder.createSession(contract,profile,kind,{...options,id:'fixture',startedAt:'2026-10-20T00:00:00Z'});
  const p=contract.profiles[profile],k=contract.sessionKinds[kind];
  const minimum=k.minimumSecondsField?Number(p[k.minimumSecondsField]||0):0;
  const fps=p.targetPresentedFps||60;
  const seconds=Math.max(minimum,kind==='mixedWeather30'?1800:kind==='desktopSoak120'?7200:1);
  const count=Math.max(1,Math.ceil(seconds*fps));
  const interval=1000/fps;
  const bin=Math.floor(interval/session.frames.histogram.binWidthMs);
  session.frames.activePresentedFrames=count;
  session.frames.totalPresentedFrames=count+1;
  session.frames.sumIntervalMs=seconds*1000;
  session.frames.maximumIntervalMs=interval;
  session.frames.histogram.bins[bin]=count;
  session.frames.histogram.total=count;
  for(const id of k.requiredChecks)session.checks[id]={at:'2026-10-20T00:00:00Z'};
  session.review.hitchReviewComplete=true;
  session.review.resultReviewed=true;
  session.status='final';session.endedAt='2026-10-20T02:00:00Z';
  return session;
}
function validateMutation(mutator){
  const copy=structuredClone(registry);mutator(copy);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'reborn-gate-'));
  const file=path.join(dir,'registry.json');fs.writeFileSync(file,JSON.stringify(copy));
  return spawnSync('python',['tools/run_ga_gate.py','--validate-only','--registry',file],{cwd:workspace,encoding:'utf8'});
}
// 1
test('qualification contract identity is exact',()=>assert.deepEqual([contract.runtime,contract.pass,contract.build],['0.64.0-world-atmosphere-p067',58,67]));
// 2
test('J01 is engineering-complete while J02 and J03 remain open',()=>{assert.equal(contract.workOrders.J01.status,'engineering-complete');assert.equal(contract.workOrders.J02.ownerApproved,false);assert.equal(contract.workOrders.J03.physicalEvidencePresent,false);});
// 3
test('required proposed support profiles are exact and bounded',()=>assert.deepEqual(contract.supportPolicy.requiredProfiles,['desktopChromiumIntegrated','desktopChromiumDiscrete','androidChromeMidrangeTouch']));
// 4
test('best-effort profiles do not silently block GA',()=>{assert.deepEqual(contract.supportPolicy.bestEffortProfiles,['desktopFirefox','desktopSafari','iosSafari']);assert.equal(contract.supportPolicy.scopeRules.bestEffortDoesNotBlockGaUnlessExplicitlyPromoted,true);});
// 5
test('desktop target and acceptance envelope are pinned',()=>{for(const id of ['desktopChromiumIntegrated','desktopChromiumDiscrete']){const p=contract.profiles[id];assert.equal(p.targetPresentedFps,60);assert.equal(p.minimumAverageRatio,.95);assert.equal(p.maximumP95PeriodMultiplier,1.25);assert.equal(p.maximumP99PeriodMultiplier,2);}});
// 6
test('mobile target and acceptance envelope are pinned',()=>{const p=contract.profiles.androidChromeMidrangeTouch;assert.equal(p.targetPresentedFps,30);assert.equal(p.minimumAverageRatio,.95);assert.equal(p.maximumP95PeriodMultiplier,1.25);assert.equal(p.maximumP99PeriodMultiplier,2);});
// 7
test('thirty-minute and two-hour durations are exact',()=>{assert.equal(contract.profiles.desktopChromiumIntegrated.minimumMixedWeatherSeconds,1800);assert.equal(contract.profiles.desktopChromiumIntegrated.minimumSoakSeconds,7200);assert.equal(contract.profiles.androidChromeMidrangeTouch.minimumSoakSeconds,0);});
// 8
test('loading, menu, pause, shader, hidden and photo mode are excluded',()=>assert.deepEqual(contract.measurement.excludedPhases,['loading','menu','paused','shader-compilation','hidden','photo-mode','unknown']));
// 9
test('histogram policy is bounded and records overflow',()=>{assert.equal(contract.measurement.histogram.binWidthMs,.25);assert.equal(contract.measurement.histogram.maximumBinnedMs,250);assert.equal(contract.measurement.histogram.overflowBin,true);});
// 10
test('physical evidence remains local and explicit-export-only',()=>{assert.equal(contract.physicalEvidence.localOnly,true);assert.equal(contract.physicalEvidence.networkUpload,false);assert.equal(contract.physicalEvidence.explicitExportOnly,true);});
// 11
test('contract validator accepts exact policy',()=>assert.equal(recorder.validateContract(contract).schema,recorder.CONTRACT_SCHEMA));
// 12
test('contract validator rejects network upload',()=>{const bad=structuredClone(contract);bad.physicalEvidence.networkUpload=true;assert.throws(()=>recorder.validateContract(bad),/local only/i);});
// 13
test('session creation binds exact candidate and profile',()=>{const s=recorder.createSession(contract,'desktopChromiumIntegrated','mixedWeather30',{synthetic:true,id:'x'});assert.equal(s.runtime,contract.runtime);assert.equal(s.profileId,'desktopChromiumIntegrated');assert.equal(s.synthetic,true);});
// 14
test('unknown profiles fail closed',()=>assert.throws(()=>recorder.createSession(contract,'imaginary','mixedWeather30'),/Unknown qualification profile/));
// 15
test('steady-driving frames are measured after a baseline frame',()=>{const s=recorder.createSession(contract,'desktopChromiumIntegrated','mixedWeather30',{synthetic:true,id:'frames'});recorder.setPhase(s,'steady-driving',0);assert.equal(recorder.recordFrameInto(s,{timestamp:100,appState:'play',phase:'steady-driving',frameCap:60,resolutionScale:1},contract,false),false);assert.equal(recorder.recordFrameInto(s,{timestamp:116.67,appState:'play',phase:'steady-driving',frameCap:60,resolutionScale:1},contract,false),true);assert.equal(s.frames.activePresentedFrames,1);});
// 16
test('menu frames are excluded rather than averaged into driving',()=>{const s=recorder.createSession(contract,'desktopChromiumIntegrated','mixedWeather30',{synthetic:true,id:'menu'});recorder.setPhase(s,'menu',0);recorder.recordFrameInto(s,{timestamp:100,appState:'menu',phase:'menu'},contract,false);assert.equal(s.frames.excludedFrames,1);assert.equal(s.frames.sumIntervalMs,0);});
// 17
test('hidden frames are always excluded',()=>{const s=recorder.createSession(contract,'desktopChromiumIntegrated','mixedWeather30',{synthetic:true,id:'hidden'});recorder.setPhase(s,'steady-driving',0);recorder.recordFrameInto(s,{timestamp:100,appState:'play',phase:'steady-driving'},contract,true);assert.equal(s.frames.excludedByPhase.hidden,1);});
// 18
test('60 FPS synthetic characterization meets engineering thresholds',()=>{const r=recorder.evaluateSession(fixture(),contract);assert.equal(r.performance.passes,true);assert.equal(r.performance.averagePresentedFps,60);assert.ok(r.performance.p95IntervalMs<=20.8334);});
// 19
test('30 FPS mobile synthetic characterization meets engineering thresholds',()=>{const r=recorder.evaluateSession(fixture('androidChromeMidrangeTouch'),contract);assert.equal(r.performance.passes,true);assert.equal(r.performance.averagePresentedFps,30);assert.ok(r.performance.p95IntervalMs<=41.667);});
// 20
test('bad p95 fails even when the average was made to look acceptable',()=>{const s=fixture();s.frames.histogram.bins.fill(0);const idx=Math.floor(30/s.frames.histogram.binWidthMs);s.frames.histogram.bins[idx]=s.frames.histogram.total;const r=recorder.evaluateSession(s,contract);assert.equal(r.performance.checks.average,true);assert.equal(r.performance.checks.p95,false);assert.equal(r.performance.passes,false);});
// 21
test('a long frame requires explicit review',()=>{const s=fixture();s.frames.longFrameCount=1;s.review.hitchReviewComplete=false;let r=recorder.evaluateSession(s,contract);assert.equal(r.performance.checks.longFramesReviewed,false);recorder.review(s,{hitchReviewComplete:true});r=recorder.evaluateSession(s,contract);assert.equal(r.performance.checks.longFramesReviewed,true);});
// 22
test('required checklist omissions remain visible',()=>{const s=fixture();delete s.checks['save-resume'];const r=recorder.evaluateSession(s,contract);assert.deepEqual(r.checks.missing,['save-resume']);assert.equal(r.physicalEvidenceReady,false);});
// 23
test('synthetic evidence can never qualify as physical evidence',()=>{const s=fixture();recorder.attest(s,{physicalDevice:true,reviewer:'Tester',deviceModel:'Device',osVersion:'OS',browserVersion:'Browser'});const r=recorder.evaluateSession(s,contract);assert.equal(r.synthetic,true);assert.equal(r.attestationReady,true);assert.equal(r.physicalEvidenceReady,false);});
// 24
test('missing attestation can never qualify',()=>{const s=fixture('desktopChromiumIntegrated','mixedWeather30',{synthetic:false});const r=recorder.evaluateSession(s,contract);assert.equal(r.attestationReady,false);assert.equal(r.physicalEvidenceReady,false);});
// 25
test('aggregate readiness keeps J02 and J03 open',()=>{const a=recorder.aggregateReadiness([recorder.evaluateSession(fixture(),contract)],contract);assert.equal(a.gates.J02,false);assert.equal(a.gates.J03,false);assert.ok(a.pending.includes('J02-owner-matrix-approval'));});
// 26
test('registry identity matches release config',()=>assert.deepEqual([registry.runtime,registry.pass,registry.build],[config.runtime,config.pass,config.build]));
// 27
test('registry owns exactly 43 suites and 1123 assertions',()=>assert.deepEqual(registry.expectedTotals,{passed:1123,failed:0,blocked:1,suites:43}));
// 28
test('registry suite ids, commands and transcripts are unique',()=>{assert.equal(new Set(registry.suites.map(x=>x.id)).size,registry.suites.length);assert.equal(new Set(registry.suites.map(x=>JSON.stringify(x.command))).size,registry.suites.length);assert.equal(new Set(registry.suites.map(x=>x.transcript)).size,registry.suites.length);});
// 29
test('registry discovers all executable tests and explains helper exclusions',()=>{assert.deepEqual(registry.discovery.patterns,['tests/*.cjs','tests/*.py']);assert.ok(registry.discovery.exclusions.every(x=>x.path&&x.reason));assert.equal(registry.policy.unregisteredExecutableTestsAllowed,false);});
// 30
test('canonical aggregate runner validates the unmodified registry',()=>{const r=spawnSync('python',['tools/run_ga_gate.py','--validate-only'],{cwd:workspace,encoding:'utf8'});assert.equal(r.status,0,r.stderr||r.stdout);assert.match(r.stdout,/"valid": true/);});
// 31
test('duplicate suite ids are rejected',()=>{const r=validateMutation(x=>x.suites[1].id=x.suites[0].id);assert.notEqual(r.status,0);assert.match(r.stderr,/Duplicate suite id/);});
// 32
test('an unregistered executable suite is rejected',()=>{const r=validateMutation(x=>{x.suites=x.suites.filter(s=>s.id!=='pass54-browser');x.expectedTotals.passed-=18;x.expectedTotals.suites-=1;});assert.notEqual(r.status,0);assert.match(r.stderr,/Unregistered executable test files/);});
// 33
test('duplicate transcripts are rejected',()=>{const r=validateMutation(x=>x.suites[1].transcript=x.suites[0].transcript);assert.notEqual(r.status,0);assert.match(r.stderr,/Duplicate or invalid transcript/);});
// 34
test('unexplained helper exclusions are rejected',()=>{const r=validateMutation(x=>x.discovery.exclusions[0].reason='');assert.notEqual(r.status,0);assert.match(r.stderr,/requires a path and reason/);});
// 35
test('package test command delegates to the canonical aggregate runner',()=>{const pkg=JSON.parse(fs.readFileSync(path.join(workspace,'package.json'),'utf8'));assert.equal(pkg.scripts.test,'python tools/run_ga_gate.py');});
// 36
test('production entry loads recorder and hidden diagnostic lab before the game runtime',()=>{const html=fs.readFileSync(path.join(play,'index.html'),'utf8');assert.ok(html.indexOf('qualification-recorder.js')<html.indexOf('game-runtime.js'));assert.ok(html.indexOf('qualification-lab.js')<html.indexOf('game-runtime.js'));const game=fs.readFileSync(path.join(play,'game-runtime.js'),'utf8');assert.match(game,/RebornQualificationRecorder\?\.recordFrame/);});

(async()=>{let passed=0,failed=0;const checks=[];for(const item of tests){try{await item.fn();passed++;checks.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;checks.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}const report={schema:'reborn-pass54-systems-evidence-v1',runtime:contract.runtime,pass:58,build:67,summary:{passed,failed,blocked:0,total:tests.length},claims:{J01:'engineering-complete-when-aggregate-gate-passes',J02OwnerApproved:false,J03PhysicalEvidenceComplete:false,ownerApproval:false,physicalDeviceCertification:false,rc:false,ga:false},checks};const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass54-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(`SUMMARY ${passed}/${tests.length} Pass 54 system tests passed`);if(failed)process.exitCode=1;})();
