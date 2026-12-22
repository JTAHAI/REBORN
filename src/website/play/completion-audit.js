(function(root,factory){
  'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RebornCompletionAudit=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-content-completion-contract-v1',RUNTIME='0.65.0-full-map-p068',PASS=59,BUILD=68;
  const DEFAULT_CONTRACT=Object.freeze({"schema":"reborn-content-completion-contract-v1","runtime":"0.65.0-full-map-p068","pass":59,"build":68,"primarySaveKey":"995.reborn.save.v1","acceptedSaveVersions":[1],"catalog":{"storyChapters":["ignition","road","ghost","evolve"],"standaloneActivities":["harbor-run","lose-the-tail","breaker-yard"],"townEventTypes":["disabled-vehicle","stranded-motorist","overheating","flat-tire","dead-battery","loose-cargo","fallen-branch","storm-debris","utility-line","lane-obstruction","delivery-stall","construction","utility-work","public-works","power-outage","flooded-shoulder","deer","lost-pet","minor-collision","ambulance","fire-response","traffic-stop","school-arrival","school-dismissal","procession","community-traffic","plow-staging","jump-start","directions","detour","return-assistance"],"passengerStories":["long-way-home","last-part","first-snow"],"echoAnchors":["town-office-police","cumberland-farms","fire-department","olde-woolen-mill","hurd-manor","allards-market"]},"requirements":{"story":"all-four-contiguous-chapters","activities":"all-three-completed-with-valid-grade","town":"every-authored-event-type-observed","passengers":"all-three-ordered-stories-completed","echoes":"all-six-anchors-present-and-memory-with-choice","workshop":"completed-or-explicitly-skipped-through-production-state","memory":{"minimumRecordings":1,"minimumDurationSeconds":3,"minimumDistanceMeters":3,"minimumSamples":2},"ghost":"valid-recording-played-and-stopped","replay":"valid-recording-replayed-with-exact-world-return"},"proof":{"freshSaveScenarioRequired":true,"upgradedSaveScenarioRequired":true,"productionMethodsOnly":true,"readOnlyEvaluator":true,"automaticProgressMutation":false,"unknownTopLevelSaveFieldsIgnoredNotDeleted":true,"ownerApprovalInferred":false,"physicalDeviceApprovalInferred":false}});
  const clone=v=>v==null?v:JSON.parse(JSON.stringify(v)),fail=m=>{throw new Error(m);},clean=(v,n=120)=>String(v??'').trim().slice(0,n),finite=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Content-completion contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA||c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Content-completion contract differs from Build 068.');
    if(c.primarySaveKey!=='995.reborn.save.v1'||!c.acceptedSaveVersions?.includes(1))fail('Content-completion save policy differs.');
    if(c.catalog?.storyChapters?.length!==4||c.catalog?.standaloneActivities?.length!==3||c.catalog?.townEventTypes?.length!==31||c.catalog?.passengerStories?.length!==3||c.catalog?.echoAnchors?.length!==6)fail('Content-completion catalog is incomplete.');
    for(const key of ['storyChapters','standaloneActivities','townEventTypes','passengerStories','echoAnchors'])if(new Set(c.catalog[key]).size!==c.catalog[key].length)fail('Content-completion catalog contains duplicates.');
    if(c.proof?.readOnlyEvaluator!==true||c.proof?.automaticProgressMutation!==false||c.proof?.ownerApprovalInferred!==false||c.proof?.physicalDeviceApprovalInferred!==false)fail('Content-completion proof policy differs.');
    return c;
  }
  function retained(){const api=root?.RebornRetainedContent||(typeof require==='function'?require('./retained-content.js'):null);if(!api?.sanitize||!api?.Director)fail('Retained-content runtime is unavailable.');return api;}
  function validRecording(raw,requirements){if(!raw||typeof raw!=='object')return false;return !!clean(raw.id,80)&&finite(raw.duration)>=requirements.minimumDurationSeconds&&finite(raw.distanceM)>=requirements.minimumDistanceMeters&&Array.isArray(raw.samples)&&raw.samples.length>=requirements.minimumSamples;}
  function lifecycleTypes(experience){return new Set((Array.isArray(experience?.history)?experience.history:[]).map(item=>clean(item?.type,60)).filter(Boolean));}
  function evaluate(input={},contract=DEFAULT_CONTRACT){
    const c=validateContract(contract),R=retained(),before=clone(input),save=input.save&&typeof input.save==='object'?input.save:input;
    const content=R.sanitize(save.content),director=new R.Director(content,R.DEFAULT_CONTRACT),summary=director.completion();
    const townMissing=c.catalog.townEventTypes.filter(id=>finite(content.town?.types?.[id])<1);
    const activityById=new Map(Object.values(content.activities||{}).map(item=>[item.id,item]));
    const activitiesMissing=c.catalog.standaloneActivities.filter(id=>{const item=activityById.get(id);return !item||finite(item.completions)<1||!R.GRADES.includes(item.bestGrade);});
    const storyMissing=c.catalog.storyChapters.filter(id=>!content.story.completed.includes(id));
    const passengerMissing=c.catalog.passengerStories.filter(id=>!content.narrative.passengers.completed.includes(id));
    const echoMissing=c.catalog.echoAnchors.filter(id=>!content.narrative.echoes.present.includes(id)||!content.narrative.echoes.memory.includes(id)||!['place','feeling','quiet'].includes(content.narrative.echoes.choices?.[id]));
    const workshop=save.workshopMemories&&typeof save.workshopMemories==='object'?save.workshopMemories:(input.workshop||{}),workshopComplete=workshop.completed===true;
    const memories=save.memories&&typeof save.memories==='object'?save.memories:(input.memories||{}),requirements=c.requirements.memory;
    const recordings=(Array.isArray(memories.recordings)?memories.recordings:[]).filter(item=>validRecording(item,requirements)),recordingIds=new Set(recordings.map(item=>clean(item.id,80)));
    const memoryHistory=Array.isArray(memories.history)?memories.history:[],historyHas=(type)=>memoryHistory.some(item=>item?.type===type&&recordingIds.has(clean(item.id,80)));
    const life=lifecycleTypes(input.experience||input.experienceLifecycle),ghostComplete=historyHas('ghost')&&life.has('ghost-begin')&&life.has('ghost-stop'),replayComplete=historyHas('replay')&&life.has('replay-begin')&&life.has('replay-finish')&&!life.has('replay-restore-failed');
    const sections={
      story:{complete:storyMissing.length===0,missing:storyMissing,actual:summary.storyChapters,required:4},
      activities:{complete:activitiesMissing.length===0,missing:activitiesMissing,actual:c.catalog.standaloneActivities.length-activitiesMissing.length,required:3},
      town:{complete:townMissing.length===0,missing:townMissing,actual:31-townMissing.length,required:31},
      passengers:{complete:passengerMissing.length===0,missing:passengerMissing,actual:3-passengerMissing.length,required:3},
      echoes:{complete:echoMissing.length===0&&content.narrative.echoes.completed===true,missing:echoMissing,actual:6-echoMissing.length,required:6},
      workshop:{complete:workshopComplete,missing:workshopComplete?[]:['red-aem-driveway'],actual:workshopComplete?1:0,required:1},
      memory:{complete:recordings.length>=requirements.minimumRecordings,missing:recordings.length?[]:['drive-memory'],actual:recordings.length,required:requirements.minimumRecordings},
      ghost:{complete:ghostComplete,missing:ghostComplete?[]:['ghost-playback-stop'],actual:ghostComplete?1:0,required:1},
      replay:{complete:replayComplete,missing:replayComplete?[]:['exact-replay-return'],actual:replayComplete?1:0,required:1}
    };
    const entries=Object.entries(sections),passed=entries.filter(([,section])=>section.complete).length,missing=entries.flatMap(([section,value])=>value.missing.map(id=>section+':'+id));
    const source=clean(input.source||'current-save',30),report={schema:'reborn-content-completion-report-v1',runtime:RUNTIME,pass:PASS,build:BUILD,source,saveVersion:Number.isInteger(save.version)?save.version:null,complete:passed===entries.length,score:{passed,total:entries.length},missing,sections,summary:{storyComplete:summary.storyComplete,gradedStandaloneComplete:summary.gradedStandaloneComplete,townCatalogComplete:townMissing.length===0,passengerStoriesComplete:summary.passengerStoriesComplete,echoRoadsComplete:summary.echoRoadsComplete},readOnly:same(before,input),ownerApproval:false,physicalDeviceApproval:false};
    if(!report.readOnly)fail('Content-completion evaluator mutated its input.');return report;
  }
  function proofRecord(source,input={},contract=DEFAULT_CONTRACT){const report=evaluate({...input,source},contract);return {schema:'reborn-content-completion-proof-v1',runtime:RUNTIME,pass:PASS,build:BUILD,source:report.source,complete:report.complete,score:clone(report.score),missing:clone(report.missing),readOnly:report.readOnly,productionMethodsRequired:true,report};}
  async function loadContract(url='contracts/content-completion-contract.json'){const response=await fetch(url,{cache:'no-store'});if(!response.ok)fail('Content-completion contract returned HTTP '+response.status+'.');return validateContract(await response.json());}
  return Object.freeze({CONTRACT_SCHEMA,RUNTIME,PASS,BUILD,DEFAULT_CONTRACT,validateContract,validRecording,evaluate,proofRecord,loadContract});
});
