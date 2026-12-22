(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornAmbience=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-ambience-mix-contract-v1';
  const MIX_SCHEMA='reborn-world-ambience-mix-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59,BUILD=68;
  const WORLDS=Object.freeze(['north-berwick','blackwater']);
  const WEATHER=Object.freeze(['clear','overcast','rain','snow']);
  const TIMES=Object.freeze(['day','dusk','night']);
  const ACTIVITIES=Object.freeze(['free','story','run','pursuit','arena','passenger','echo','replay','menu']);
  const LAYERS=Object.freeze(['amb-town','amb-rural','amb-water','amb-industrial','amb-night','amb-rain','amb-snow','amb-memory']);
  const BUSES=Object.freeze(['vehicle','world','events','voice']);
  const DEFAULT_CONTRACT=Object.freeze({
    schema:CONTRACT_SCHEMA,runtime:RUNTIME,pass:PASS,build:BUILD,
    architecture:'local-procedural-world-ambience',
    worlds:{
      'north-berwick':['town','commercial','residential','rural','riverside'],
      blackwater:['city','harbor','industrial','breaker-yard']
    },
    weather:[...WEATHER],timeBands:[...TIMES],activities:[...ACTIVITIES],
    layers:LAYERS.map(id=>({id,source:'procedural-web-audio',bus:'world'})),
    buses:[
      {id:'vehicle',maxGain:1},{id:'world',maxGain:1},{id:'events',maxGain:1},{id:'voice',maxGain:1}
    ],
    mix:{maxLayerGain:.12,maxWorldLayerSum:.24,masterGain:.92,headroomDb:-3,voiceDuck:{vehicle:.72,world:.58,events:.82},eventDuck:{vehicle:.84,world:.74},transitionMs:{normal:320,weather:520,world:760},deterministicForSameInput:true,boundedOutputs:true},
    policy:{downloadedAudio:false,runtimeRequests:false,microphone:false,telemetry:false,authenticRecordingClaim:false,gameplayWithoutAudio:true},
    acceptance:{worldsDistinct:true,weatherTransitionsSmoothed:true,staleLayersCleared:true,nodeCountBounded:true,physicalAudioApproval:'pending'}
  });
  const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
  const fail=m=>{throw new Error(m);};
  const clamp=(v,lo=0,hi=1)=>Number.isFinite(Number(v))?Math.max(lo,Math.min(hi,Number(v))):lo;
  const round=v=>Number(clamp(v,0,1).toFixed(6));
  const ids=list=>new Set((Array.isArray(list)?list:[]).map(x=>x?.id));
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Ambience contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported ambience contract schema.');
    if(c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Ambience contract differs from Build 068.');
    if(c.architecture!=='local-procedural-world-ambience')fail('Ambience must remain local and procedural.');
    if(JSON.stringify(c.weather)!==JSON.stringify(WEATHER)||JSON.stringify(c.timeBands)!==JSON.stringify(TIMES)||JSON.stringify(c.activities)!==JSON.stringify(ACTIVITIES))fail('Ambience state inventory differs.');
    const layerIds=ids(c.layers),busIds=ids(c.buses);for(const id of LAYERS)if(!layerIds.has(id))fail('Ambience layer missing '+id+'.');for(const id of BUSES)if(!busIds.has(id))fail('Ambience bus missing '+id+'.');
    if(c.layers.length!==layerIds.size||c.buses.length!==busIds.size)fail('Ambience IDs must be unique.');
    for(const key of ['downloadedAudio','runtimeRequests','microphone','telemetry','authenticRecordingClaim'])if(c.policy?.[key]!==false)fail('Ambience policy permits '+key+'.');
    if(c.policy?.gameplayWithoutAudio!==true||c.mix?.deterministicForSameInput!==true||c.mix?.boundedOutputs!==true)fail('Ambience resilience contract differs.');
    return c;
  }
  function normalizeWorld(value){return String(value||'').toLowerCase().includes('north')?'north-berwick':'blackwater';}
  function normalizeWeather(value){const v=String(value||'clear').toLowerCase();if(v.includes('snow')||v.includes('ice'))return 'snow';if(v.includes('rain')||v.includes('storm')||v.includes('wet'))return 'rain';if(v.includes('overcast')||v.includes('cloud')||v.includes('fog'))return 'overcast';return 'clear';}
  function timeBand(minute){const m=((Number(minute)||720)%1440+1440)%1440;return m<360||m>=1260?'night':m<480||m>=1080?'dusk':'day';}
  function normalizeActivity(value){const v=String(value||'free').toLowerCase();return ACTIVITIES.includes(v)?v:'free';}
  function classifyRegion(input={}){
    const world=normalizeWorld(input.world),road=String(input.roadName||'').toLowerCase(),activity=normalizeActivity(input.activity),landmark=String(input.landmark||'').toLowerCase();
    if(world==='blackwater'){
      if(activity==='arena'||/breaker|yard|scrap/.test(road+' '+landmark))return 'breaker-yard';
      if(activity==='run'||/harbor|dock|quay|canal|waterfront/.test(road+' '+landmark))return 'harbor';
      if(/industrial|mill|plant|warehouse|foundry/.test(road+' '+landmark))return 'industrial';
      return 'city';
    }
    if(/canal|mill|river|riverside|water/.test(road+' '+landmark))return 'riverside';
    if(/hannaford|market|commercial|wells street|main street/.test(road+' '+landmark))return 'commercial';
    if(/somersworth|madison|old county|burma|logging|farm|rural|noble way/.test(road+' '+landmark))return 'rural';
    if(/elm street|high street|academy|hurd|residential/.test(road+' '+landmark))return 'residential';
    return 'town';
  }
  function mixFrame(input={},previous={},contract=DEFAULT_CONTRACT){
    const c=validateContract(contract),active=input.active!==false,world=normalizeWorld(input.world),weather=normalizeWeather(input.weather),time=timeBand(input.minuteOfDay),activity=normalizeActivity(input.activity),region=classifyRegion({...input,world,activity});
    const voice=!!input.voiceActive,event=!!input.eventActive,echo=activity==='echo'||clamp(input.echoBlend)>0,memory=echo?Math.max(.45,clamp(input.echoBlend)):activity==='replay'?.38:0;
    const layers=Object.fromEntries(LAYERS.map(id=>[id,0]));
    if(active){
      if(world==='north-berwick'){
        if(['town','commercial','residential'].includes(region))layers['amb-town']=region==='commercial'?.07:region==='residential'?.045:.06;
        if(region==='rural')layers['amb-rural']=.075;
        if(region==='riverside'){layers['amb-water']=.082;layers['amb-town']=.025;}
      }else{
        if(['city','harbor'].includes(region))layers['amb-town']=region==='harbor'?.035:.05;
        if(region==='harbor')layers['amb-water']=.09;
        if(['industrial','breaker-yard'].includes(region))layers['amb-industrial']=region==='breaker-yard'?.095:.078;
      }
      if(time==='night')layers['amb-night']=world==='north-berwick'?.052:.036;else if(time==='dusk')layers['amb-night']=.022;
      if(weather==='rain')layers['amb-rain']=.09;else if(weather==='snow')layers['amb-snow']=.072;else if(weather==='overcast')layers['amb-rain']=.018;
      if(memory)layers['amb-memory']=.095*memory;
    }
    let sum=Object.values(layers).reduce((a,b)=>a+b,0),scale=sum>c.mix.maxWorldLayerSum?c.mix.maxWorldLayerSum/sum:1;for(const id of LAYERS)layers[id]=round(Math.min(c.mix.maxLayerGain,layers[id]*scale));
    const buses={vehicle:1,world:1,events:1,voice:1};if(voice){buses.vehicle=c.mix.voiceDuck.vehicle;buses.world=c.mix.voiceDuck.world;buses.events=c.mix.voiceDuck.events;}else if(event){buses.vehicle=c.mix.eventDuck.vehicle;buses.world=c.mix.eventDuck.world;}
    for(const id of BUSES)buses[id]=round(buses[id]);
    const changedWorld=previous.world&&previous.world!==world,changedWeather=previous.weather&&previous.weather!==weather,changedRegion=previous.region&&previous.region!==region;
    const transitionMs=changedWorld?c.mix.transitionMs.world:changedWeather?c.mix.transitionMs.weather:changedRegion?c.mix.transitionMs.normal:Math.min(220,c.mix.transitionMs.normal);
    return Object.freeze({schema:MIX_SCHEMA,world,region,weather,time,activity,active,voiceActive:voice,eventActive:event,transitionMs,masterGain:c.mix.masterGain,layers:Object.freeze(layers),buses:Object.freeze(buses)});
  }
  function createRuntime(contract=DEFAULT_CONTRACT){
    const c=validateContract(contract);let last=null,transitions=0,updates=0;const failures=[];
    return Object.freeze({
      contract:c,
      note(frame){if(frame?.schema!==MIX_SCHEMA)fail('Invalid ambience mix frame.');if(last&&(last.world!==frame.world||last.region!==frame.region||last.weather!==frame.weather||last.time!==frame.time||last.activity!==frame.activity))transitions++;last=clone(frame);updates++;return frame;},
      failure(error){failures.push(String(error?.message||error||'unknown').slice(0,240));if(failures.length>16)failures.shift();},
      snapshot(){return {schema:'reborn-ambience-runtime-v1',runtime:RUNTIME,pass:PASS,build:BUILD,updates,transitions,last:clone(last),layerInventory:LAYERS.length,busInventory:BUSES.length,failures:[...failures],physicalAudioApproval:c.acceptance.physicalAudioApproval};}
    });
  }
  async function loadContract(url='contracts/ambience-mix-contract.json'){const response=await fetch(url,{cache:'no-store'});if(!response.ok)fail('Ambience contract returned HTTP '+response.status+'.');return validateContract(await response.json());}
  return Object.freeze({DEFAULT_CONTRACT,CONTRACT_SCHEMA,MIX_SCHEMA,RUNTIME,PASS,BUILD,WORLDS,WEATHER,TIMES,ACTIVITIES,LAYERS,BUSES,validateContract,normalizeWorld,normalizeWeather,timeBand,normalizeActivity,classifyRegion,mixFrame,createRuntime,loadContract});
});
