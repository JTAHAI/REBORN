(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornQualificationRecorder=api;
  if(root&&root.document){
    const start=()=>api.install().catch(error=>console.warn('Qualification recorder unavailable:',error));
    if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',start,{once:true});else Promise.resolve().then(start);
  }
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-qualification-contract-v1';
  const SESSION_SCHEMA='reborn-device-qualification-session-v1';
  const BUNDLE_SCHEMA='reborn-device-qualification-bundle-v1';
  const SUMMARY_SCHEMA='reborn-device-qualification-summary-v1';
  const PHASES=new Set(['steady-driving','loading','menu','paused','shader-compilation','hidden','photo-mode','unknown']);
  const KINDS=new Set(['mixedWeather30','desktopSoak120','coldLaunch','warmLaunch','interruption']);
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,finite(value,min)));
  const round=(value,digits=3)=>{const scale=10**digits;return Math.round(finite(value)*scale)/scale;};
  const iso=()=>new Date().toISOString();
  const fail=message=>{throw new Error(message);};
  const object=(value,name)=>{if(!value||typeof value!=='object'||Array.isArray(value))fail(name+' must be an object');return value;};
  const text=(value,name)=>{if(typeof value!=='string'||!value.trim())fail(name+' must be non-empty text');return value.trim();};

  function validateContract(raw){
    const contract=clone(object(raw,'qualification contract'));
    if(contract.schema!==CONTRACT_SCHEMA)fail('Unsupported qualification contract');
    text(contract.runtime,'contract runtime');
    if(!Number.isInteger(contract.pass)||!Number.isInteger(contract.build))fail('Qualification contract identity is incomplete');
    const profiles=object(contract.profiles,'qualification profiles');
    for(const id of contract.supportPolicy.requiredProfiles||[]){
      const p=object(profiles[id],`profile ${id}`);
      if(!(p.targetPresentedFps>0)||!(p.minimumAverageRatio>=0)||!(p.maximumP95PeriodMultiplier>0)||!(p.maximumP99PeriodMultiplier>0))fail(`Profile ${id} has invalid thresholds`);
    }
    for(const [id,kind] of Object.entries(object(contract.sessionKinds,'session kinds'))){
      if(!KINDS.has(id)||!Array.isArray(kind.requiredChecks))fail(`Invalid session kind ${id}`);
    }
    const h=object(contract.measurement?.histogram,'histogram policy');
    if(!(h.binWidthMs>0)||!(h.maximumBinnedMs>h.binWidthMs))fail('Invalid histogram policy');
    if(contract.physicalEvidence?.networkUpload!==false||contract.physicalEvidence?.localOnly!==true)fail('Qualification evidence must remain local only');
    return contract;
  }

  function collectDevice(){
    const nav=root?.navigator||{};
    return {
      capturedAt:iso(),
      userAgent:String(nav.userAgent||''),
      platform:String(nav.platform||''),
      language:String(nav.language||''),
      hardwareConcurrency:finite(nav.hardwareConcurrency,null),
      deviceMemory:finite(nav.deviceMemory,null),
      viewport:root?.innerWidth?{width:root.innerWidth,height:root.innerHeight,dpr:finite(root.devicePixelRatio,1)}:null,
      coarsePointer:!!root?.matchMedia?.('(pointer:coarse)')?.matches,
      online:nav.onLine!==false
    };
  }

  function histogramShape(contract){
    const h=contract.measurement.histogram;
    const regular=Math.ceil(h.maximumBinnedMs/h.binWidthMs)+1;
    return {binWidthMs:h.binWidthMs,maximumBinnedMs:h.maximumBinnedMs,bins:Array(regular+1).fill(0),overflowIndex:regular,total:0};
  }

  function createSession(contractInput,profileId,sessionKind='mixedWeather30',options={}){
    const contract=validateContract(contractInput);
    if(!contract.profiles[profileId])fail('Unknown qualification profile');
    if(!KINDS.has(sessionKind)||!contract.sessionKinds[sessionKind])fail('Unknown qualification session kind');
    const startedAt=String(options.startedAt||iso());
    const suffix=String(options.id||Math.random().toString(36).slice(2,10));
    return {
      schema:SESSION_SCHEMA,
      project:'99½ REBORN',runtime:contract.runtime,pass:contract.pass,build:contract.build,
      id:`qual-${Date.parse(startedAt)||Date.now()}-${suffix}`,
      profileId,sessionKind,status:'active',startedAt,endedAt:null,
      phase:'unknown',phaseStartedAtMs:null,phaseDurationsMs:{},
      device:clone(options.device||collectDevice()),
      attestation:{physicalDevice:false,reviewer:'',deviceModel:'',osVersion:'',browserVersion:'',notes:'',attestedAt:null},
      frames:{totalPresentedFrames:0,activePresentedFrames:0,excludedFrames:0,excludedByPhase:{},sumIntervalMs:0,maximumIntervalMs:0,longFrameCount:0,longFrameSamples:[],longFrameOverflow:0,lastActiveTimestamp:null,lastTimestamp:null,histogram:histogramShape(contract),frameCapTransitions:[],qualityTransitions:[],governorTransitions:[],lastFrameCap:null,lastScalePermille:null,lastGovernor:null},
      checks:{},interruptions:[],launch:{readyTimeMs:null,result:null},review:{hitchReviewComplete:false,resultReviewed:false,notes:''},errors:[],synthetic:!!options.synthetic
    };
  }

  function histogramAdd(histogram,value){
    const interval=Math.max(0,finite(value));
    let index=Math.floor(interval/histogram.binWidthMs);
    if(interval>histogram.maximumBinnedMs||index>=histogram.overflowIndex)index=histogram.overflowIndex;
    histogram.bins[index]=(histogram.bins[index]||0)+1;histogram.total++;
  }

  function histogramPercentile(histogram,ratio){
    if(!histogram||!histogram.total)return 0;
    const target=Math.max(1,Math.ceil(histogram.total*clamp(ratio,0,1)));let seen=0;
    for(let i=0;i<histogram.bins.length;i++){
      seen+=histogram.bins[i]||0;
      if(seen>=target)return i===histogram.overflowIndex?histogram.maximumBinnedMs+histogram.binWidthMs:i*histogram.binWidthMs;
    }
    return histogram.maximumBinnedMs+histogram.binWidthMs;
  }

  function setPhase(session,phase,timestampMs=Date.now()){
    if(!session||session.status!=='active')return false;
    const next=PHASES.has(phase)?phase:'unknown';const now=finite(timestampMs,Date.now());
    if(session.phaseStartedAtMs!=null){const elapsed=Math.max(0,now-session.phaseStartedAtMs);session.phaseDurationsMs[session.phase]=(session.phaseDurationsMs[session.phase]||0)+elapsed;}
    session.phase=next;session.phaseStartedAtMs=now;session.frames.lastActiveTimestamp=null;return true;
  }

  function recordFrameInto(session,sample,contractInput,hidden=false){
    const contract=validateContract(contractInput);if(!session||session.status!=='active')return false;
    if(session.runtime!==contract.runtime)fail('Qualification session runtime differs from this candidate');
    const timestamp=finite(sample?.timestamp,NaN);if(!Number.isFinite(timestamp))return false;
    const frames=session.frames;frames.totalPresentedFrames++;
    let phase=PHASES.has(String(sample.phase||''))?String(sample.phase):session.phase;
    if(hidden)phase='hidden';else if(String(sample.appState||'')!=='play')phase=String(sample.appState||'')==='pause'?'paused':'menu';
    if(phase!=='steady-driving'){
      frames.excludedFrames++;frames.excludedByPhase[phase]=(frames.excludedByPhase[phase]||0)+1;frames.lastTimestamp=timestamp;frames.lastActiveTimestamp=null;return false;
    }
    if(frames.lastActiveTimestamp==null){frames.lastActiveTimestamp=timestamp;frames.lastTimestamp=timestamp;return false;}
    const interval=Math.max(0,timestamp-frames.lastActiveTimestamp);frames.lastActiveTimestamp=timestamp;frames.lastTimestamp=timestamp;
    if(interval<=0||interval>60000)return false;
    frames.activePresentedFrames++;frames.sumIntervalMs+=interval;frames.maximumIntervalMs=Math.max(frames.maximumIntervalMs,interval);histogramAdd(frames.histogram,interval);
    const profile=contract.profiles[session.profileId];
    if(interval>profile.longFrameThresholdMs){frames.longFrameCount++;const limit=contract.measurement.maximumLongFrameSamples;if(frames.longFrameSamples.length<limit)frames.longFrameSamples.push({frame:frames.activePresentedFrames,intervalMs:round(interval,2),activeSeconds:round(frames.sumIntervalMs/1000,2),frameCap:Math.round(finite(sample.frameCap,0)),qualityTier:String(sample.qualityTier||''),governor:String(sample.governor||''),world:String(sample.world||''),weather:String(sample.weather||'')});else frames.longFrameOverflow++;}
    const cap=Math.max(0,Math.round(finite(sample.frameCap,0))),scale=Math.round(clamp(sample.resolutionScale,0.1,2)*1000),governor=String(sample.governor||'');
    const limit=contract.measurement.maximumTransitionsPerType;
    if(cap!==frames.lastFrameCap){frames.frameCapTransitions.push({frame:frames.activePresentedFrames,activeSeconds:round(frames.sumIntervalMs/1000,2),cap,mode:String(sample.frameMode||'')});frames.frameCapTransitions=frames.frameCapTransitions.slice(-limit);frames.lastFrameCap=cap;}
    if(scale!==frames.lastScalePermille){frames.qualityTransitions.push({frame:frames.activePresentedFrames,activeSeconds:round(frames.sumIntervalMs/1000,2),scale:scale/1000,tier:String(sample.qualityTier||'')});frames.qualityTransitions=frames.qualityTransitions.slice(-limit);frames.lastScalePermille=scale;}
    if(governor&&governor!==frames.lastGovernor){frames.governorTransitions.push({frame:frames.activePresentedFrames,activeSeconds:round(frames.sumIntervalMs/1000,2),governor});frames.governorTransitions=frames.governorTransitions.slice(-limit);frames.lastGovernor=governor;}
    return true;
  }

  function mark(session,id,detail={}){
    if(!session||session.status!=='active')return false;
    const key=text(String(id),'qualification marker');session.checks[key]={at:iso(),...clone(detail)};
    if(key.startsWith('interruption-'))session.interruptions.push({kind:key.slice(13),at:iso(),...clone(detail)});
    session.interruptions=session.interruptions.slice(-250);return true;
  }

  function review(session,value={}){
    if(!session)fail('Qualification session is unavailable');
    const next={...session.review,...clone(value)};
    next.hitchReviewComplete=next.hitchReviewComplete===true;
    next.resultReviewed=next.resultReviewed===true;
    next.notes=String(next.notes||'').slice(0,6000);
    session.review=next;return clone(next);
  }

  function attest(session,value={}){
    if(!session)fail('Qualification session is unavailable');
    const next={...session.attestation,...clone(value)};
    next.physicalDevice=next.physicalDevice===true;next.reviewer=String(next.reviewer||'').trim().slice(0,120);next.deviceModel=String(next.deviceModel||'').trim().slice(0,160);next.osVersion=String(next.osVersion||'').trim().slice(0,160);next.browserVersion=String(next.browserVersion||'').trim().slice(0,160);next.notes=String(next.notes||'').slice(0,6000);next.attestedAt=next.physicalDevice?iso():null;session.attestation=next;return clone(next);
  }

  function requiredDuration(profile,kind){const field=kind.minimumSecondsField;return field?Math.max(0,finite(profile[field])):0;}
  function evaluateSession(sessionInput,contractInput){
    const contract=validateContract(contractInput),session=clone(object(sessionInput,'qualification session'));
    if(session.schema!==SESSION_SCHEMA)fail('Unsupported qualification session');if(session.runtime!==contract.runtime)fail('Qualification session belongs to another runtime');
    const profile=object(contract.profiles[session.profileId],'session profile'),kind=object(contract.sessionKinds[session.sessionKind],'session kind'),frames=object(session.frames,'session frames');
    const activeSeconds=finite(frames.sumIntervalMs)/1000,averageFps=activeSeconds>0?finite(frames.activePresentedFrames)/activeSeconds:0,target=profile.targetPresentedFps,period=1000/target,p95=histogramPercentile(frames.histogram,.95),p99=histogramPercentile(frames.histogram,.99),minimumSeconds=requiredDuration(profile,kind);
    const performance=kind.performanceThresholdsApply?{
      targetPresentedFps:target,minimumAverageFps:target*profile.minimumAverageRatio,maximumP95Ms:period*profile.maximumP95PeriodMultiplier,maximumP99Ms:period*profile.maximumP99PeriodMultiplier,
      averagePresentedFps:round(averageFps,3),p95IntervalMs:round(p95,3),p99IntervalMs:round(p99,3),maximumIntervalMs:round(frames.maximumIntervalMs,3),activeSeconds:round(activeSeconds,3),longFrameThresholdMs:profile.longFrameThresholdMs,longFrameCount:frames.longFrameCount,longFrameOverflow:frames.longFrameOverflow,
      checks:{average:averageFps>=target*profile.minimumAverageRatio,p95:p95<=period*profile.maximumP95PeriodMultiplier,p99:p99<=period*profile.maximumP99PeriodMultiplier,duration:activeSeconds>=minimumSeconds,longFramesReviewed:frames.longFrameCount===0||session.review?.hitchReviewComplete===true}
    }:{targetPresentedFps:target,activeSeconds:round(activeSeconds,3),checks:{notApplicable:true}};
    performance.passes=kind.performanceThresholdsApply?Object.values(performance.checks).every(Boolean):true;
    const missingChecks=(kind.requiredChecks||[]).filter(id=>!session.checks?.[id]);
    const att=session.attestation||{},attestationReady=att.physicalDevice===true&&!!String(att.reviewer||'').trim()&&!!String(att.deviceModel||'').trim()&&!!String(att.osVersion||'').trim()&&!!String(att.browserVersion||'').trim();
    const exactCandidate=session.runtime===contract.runtime&&session.pass===contract.pass&&session.build===contract.build;
    const physicalEvidenceReady=session.status==='final'&&!session.synthetic&&exactCandidate&&attestationReady&&performance.passes&&missingChecks.length===0;
    return {schema:SUMMARY_SCHEMA,project:'99½ REBORN',runtime:session.runtime,pass:session.pass,build:session.build,sessionId:session.id,profileId:session.profileId,sessionKind:session.sessionKind,status:session.status,synthetic:!!session.synthetic,startedAt:session.startedAt,endedAt:session.endedAt,device:clone(session.device),attestation:clone(att),performance,excluded:{frames:frames.excludedFrames,byPhase:clone(frames.excludedByPhase),phaseDurationsMs:clone(session.phaseDurationsMs||{})},checks:{required:[...(kind.requiredChecks||[])],missing:missingChecks,recorded:Object.keys(session.checks||{}).sort()},interruptions:clone(session.interruptions||[]),exactCandidate,attestationReady,physicalEvidenceReady};
  }

  function aggregateReadiness(records,contractInput){
    const contract=validateContract(contractInput),summaries=[];
    for(const record of records||[]){try{summaries.push(record?.schema===SUMMARY_SCHEMA?clone(record):evaluateSession(record,contract));}catch(_error){}}
    const requiredProfiles=contract.supportPolicy.requiredProfiles||[],mixedByProfile={},launchByProfile={};
    for(const id of requiredProfiles){mixedByProfile[id]=summaries.some(s=>s.profileId===id&&s.sessionKind==='mixedWeather30'&&s.physicalEvidenceReady);launchByProfile[id]={cold:summaries.some(s=>s.profileId===id&&s.sessionKind==='coldLaunch'&&s.physicalEvidenceReady),warm:summaries.some(s=>s.profileId===id&&s.sessionKind==='warmLaunch'&&s.physicalEvidenceReady)};}
    const desktopSoak=summaries.some(s=>['desktopChromiumIntegrated','desktopChromiumDiscrete'].includes(s.profileId)&&s.sessionKind==='desktopSoak120'&&s.physicalEvidenceReady),interruption=summaries.some(s=>s.sessionKind==='interruption'&&s.physicalEvidenceReady),allMixed=requiredProfiles.every(id=>mixedByProfile[id]),allLaunches=requiredProfiles.every(id=>launchByProfile[id].cold&&launchByProfile[id].warm),j02=contract.workOrders.J02.ownerApproved===true,j03=j02&&allMixed&&allLaunches&&desktopSoak&&interruption;
    return {schema:'reborn-device-qualification-aggregate-v1',runtime:contract.runtime,sessions:summaries.length,requiredProfiles,mixedByProfile,launchByProfile,desktopSoak,interruption,ownerMatrixApproved:j02,gates:{J02:j02,J03:j03},pending:[...(j02?[]:['J02-owner-matrix-approval']),...(allMixed?[]:['required-mixed-weather-sessions']),...(allLaunches?[]:['required-cold-warm-launches']),...(desktopSoak?[]:['desktop-soak']),...(interruption?[]:['interruption-session'])]};
  }

  let manager=null;
  function createBrowserManager(){
    const state={contract:null,session:null,imports:[],ready:false,error:null,storageAvailable:null,installPromise:null};
    function persist(){if(!state.contract)return false;try{root.localStorage.setItem(state.contract.physicalEvidence.storageKey,JSON.stringify(state.session));root.localStorage.setItem(state.contract.physicalEvidence.importsKey,JSON.stringify(state.imports.slice(-state.contract.physicalEvidence.maximumImportedSessions)));state.storageAvailable=true;return true;}catch(error){state.storageAvailable=false;state.error=String(error.message||error);return false;}}
    function restore(){try{const raw=root.localStorage.getItem(state.contract.physicalEvidence.storageKey),imports=root.localStorage.getItem(state.contract.physicalEvidence.importsKey);if(raw){const parsed=JSON.parse(raw);if(parsed.runtime===state.contract.runtime)state.session=parsed;}if(imports){const parsed=JSON.parse(imports);if(Array.isArray(parsed))state.imports=parsed.slice(-state.contract.physicalEvidence.maximumImportedSessions);}state.storageAvailable=true;}catch(error){state.storageAvailable=false;state.error=String(error.message||error);}}
    function begin(profileId,sessionKind='mixedWeather30'){state.session=createSession(state.contract,profileId,sessionKind);setPhase(state.session,'menu',root.performance?.now?.()||Date.now());persist();return snapshot();}
    function phase(value){const ok=setPhase(state.session,value,root.performance?.now?.()||Date.now());if(ok)persist();return ok;}
    function recordFrame(sample){if(!state.session||state.session.status!=='active')return false;const next={...sample,phase:state.session.phase};const ok=recordFrameInto(state.session,next,state.contract,!!root.document?.hidden);if(ok&&state.session.frames.activePresentedFrames%600===0)persist();return ok;}
    function markEvent(id,detail){const ok=mark(state.session,id,detail);if(ok)persist();return ok;}
    function attestDevice(value){const result=attest(state.session,value);persist();return result;}
    function reviewSession(value){const result=review(state.session,value);persist();return result;}
    function finalize(){if(!state.session)return null;if(state.session.phaseStartedAtMs!=null)setPhase(state.session,state.session.phase,root.performance?.now?.()||Date.now());state.session.status='final';state.session.endedAt=iso();persist();return evaluateSession(state.session,state.contract);}
    function bundle(){const sessions=[];if(state.session)sessions.push({session:clone(state.session),summary:evaluateSession(state.session,state.contract)});for(const item of state.imports)sessions.push(clone(item));return {schema:BUNDLE_SCHEMA,project:'99½ REBORN',runtime:state.contract.runtime,pass:state.contract.pass,build:state.contract.build,generatedAt:iso(),localOnly:true,networkUpload:false,sessions,aggregate:aggregateReadiness(sessions.map(item=>item.summary||item.session),state.contract)};}
    function download(name,text){const a=root.document.createElement('a');a.href=root.URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;root.document.body.append(a);a.click();setTimeout(()=>{root.URL.revokeObjectURL(a.href);a.remove();},1000);}
    function exportEvidence(){const value=bundle();download(`REBORN-QUALIFICATION-${value.runtime}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`,JSON.stringify(value,null,2)+'\n');return value;}
    function importEvidenceText(raw){const parsed=JSON.parse(raw);if(parsed.schema!==BUNDLE_SCHEMA||parsed.runtime!==state.contract.runtime)fail('Qualification bundle does not match this exact candidate');for(const item of parsed.sessions||[]){const summary=item.summary||evaluateSession(item.session,state.contract);state.imports.push({origin:'imported',importedAt:iso(),summary});}state.imports=state.imports.slice(-state.contract.physicalEvidence.maximumImportedSessions);persist();return state.imports.length;}
    function clear(){state.session=null;state.imports=[];try{root.localStorage.removeItem(state.contract.physicalEvidence.storageKey);root.localStorage.removeItem(state.contract.physicalEvidence.importsKey);}catch(_error){}return true;}
    function snapshot(){return {ready:state.ready,error:state.error,storageAvailable:state.storageAvailable,contract:state.contract?{schema:state.contract.schema,runtime:state.contract.runtime,pass:state.contract.pass,build:state.contract.build}:null,session:state.session?evaluateSession(state.session,state.contract):null,aggregate:state.contract?aggregateReadiness([...(state.session?[state.session]:[]),...state.imports.map(i=>i.summary)],state.contract):null};}
    async function install(){if(state.installPromise)return state.installPromise;state.installPromise=(async()=>{const response=await root.fetch('./contracts/qualification-contract.json',{cache:'no-store'});if(!response.ok)fail('Qualification contract HTTP '+response.status);state.contract=validateContract(await response.json());restore();state.ready=true;const phaseFromState=()=>{let app='unknown';try{app=root.REBORN?.snapshot?.().appState||'unknown';}catch(_error){}phase(app==='play'?'steady-driving':app==='pause'?'paused':app==='photo'?'photo-mode':'menu');};root.addEventListener('reborn-state-transition',phaseFromState);root.addEventListener('reborn-context-lost',()=>markEvent('interruption-context-lost',{}));root.addEventListener('reborn-context-recovered',()=>markEvent('interruption-context-recovered',{}));root.addEventListener('offline',()=>markEvent('interruption-offline',{}));root.addEventListener('online',()=>markEvent('interruption-online',{}));root.document?.addEventListener('visibilitychange',()=>{if(root.document.hidden){markEvent('interruption-hidden',{});phase('hidden');}else{markEvent('interruption-visible',{});phaseFromState();}});root.dispatchEvent(new CustomEvent('reborn-qualification-ready',{detail:{runtime:state.contract.runtime}}));return snapshot();})().catch(error=>{state.error=String(error.message||error);state.ready=false;state.installPromise=null;throw error;});return state.installPromise;}
    return {install,begin,phase,recordFrame,mark:markEvent,attest:attestDevice,review:reviewSession,finalize,bundle,exportEvidence,importEvidenceText,clear,snapshot,ready:()=>({ready:state.ready,error:state.error,contract:state.contract})};
  }

  async function install(){if(!root?.document)return {ready:false,error:'browser document unavailable'};if(!manager)manager=createBrowserManager();return manager.install();}
  const delegate=(name,...args)=>manager?.[name]?.(...args);
  return Object.freeze({CONTRACT_SCHEMA,SESSION_SCHEMA,BUNDLE_SCHEMA,SUMMARY_SCHEMA,PHASES,KINDS,validateContract,collectDevice,createSession,histogramAdd,histogramPercentile,setPhase,recordFrameInto,mark,review,attest,evaluateSession,aggregateReadiness,install,ready:()=>delegate('ready')||{ready:false},begin:(...args)=>delegate('begin',...args),phase:value=>delegate('phase',value),recordFrame:sample=>delegate('recordFrame',sample)||false,markEvent:(...args)=>delegate('mark',...args),reviewSession:value=>delegate('review',value),attestDevice:value=>delegate('attest',value),finalize:()=>delegate('finalize'),bundle:()=>delegate('bundle'),exportEvidence:()=>delegate('exportEvidence'),importEvidenceText:value=>delegate('importEvidenceText',value),clear:()=>delegate('clear'),snapshot:()=>delegate('snapshot')||null});
});
