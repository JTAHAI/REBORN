(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornAudioSystem=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-audio-provenance-contract-v2';
  const MIX_SCHEMA='reborn-vehicle-mix-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59;
  const BUILD=68;
  const DEFAULT_CONTRACT=Object.freeze({"schema":"reborn-audio-provenance-contract-v2","runtime":"0.65.0-full-map-p068","pass":59,"build":68,"architecture":"local-procedural-web-audio","sourcePolicy":{"downloadedAudioFiles":false,"runtimeAudioRequests":false,"microphoneAccess":false,"telemetry":false,"account":false,"claimExactButtercupEngineRecording":false,"reason":"The exact engine and transmission remain unconfirmed. Current sound is explicitly synthesized game audio, not a recording or dynamometer model of Buttercup."},"noise":{"generator":"mulberry32-filtered-noise-v1","seed":995059,"seconds":2,"channels":1,"deterministic":true},"buses":[{"id":"master","kind":"gain","purpose":"All game audio","source":"Web Audio API"},{"id":"vehicle","kind":"logical","purpose":"Engine, intake, exhaust, drivetrain, road and mechanical cues","source":"Web Audio API"},{"id":"world","kind":"logical","purpose":"Echo Roads and authored ambience","source":"Web Audio API"},{"id":"events","kind":"logical","purpose":"Checkpoints, impacts, pickups, shifts and completion cues","source":"Web Audio API"},{"id":"voice","kind":"logical","purpose":"Passenger/dialogue priority and future voiced cues; currently drives ducking without downloaded speech","source":"Web Audio API"}],"continuousLayers":[{"id":"engine-primary","kind":"oscillator","waveform":"sawtooth","source":"procedural","bus":"vehicle"},{"id":"engine-sub","kind":"oscillator","waveform":"triangle","source":"procedural","bus":"vehicle"},{"id":"engine-intake","kind":"oscillator-filter","waveform":"square","source":"procedural-load-layer","bus":"vehicle"},{"id":"engine-exhaust","kind":"oscillator-filter","waveform":"sawtooth","source":"procedural-load-layer","bus":"vehicle"},{"id":"drivetrain","kind":"oscillator","waveform":"triangle","source":"procedural-speed-layer","bus":"vehicle"},{"id":"road-asphalt","kind":"seeded-buffer-noise","source":"procedural-surface-layer","bus":"vehicle"},{"id":"road-concrete","kind":"seeded-buffer-noise","source":"procedural-surface-layer","bus":"vehicle"},{"id":"road-gravel","kind":"seeded-buffer-noise","source":"procedural-surface-layer","bus":"vehicle"},{"id":"road-grass","kind":"seeded-buffer-noise","source":"procedural-surface-layer","bus":"vehicle"},{"id":"road-wet","kind":"seeded-buffer-noise","source":"procedural-weather-layer","bus":"vehicle"},{"id":"tire-slip","kind":"seeded-buffer-noise","source":"procedural-dynamics-layer","bus":"vehicle"},{"id":"bearing","kind":"oscillator","waveform":"sine","source":"procedural-diagnostic","bus":"vehicle"},{"id":"charging","kind":"oscillator","waveform":"sine","source":"procedural-diagnostic","bus":"vehicle"},{"id":"cooling","kind":"oscillator","waveform":"triangle","source":"procedural-diagnostic","bus":"vehicle"},{"id":"clutch","kind":"oscillator","waveform":"sawtooth","source":"procedural-diagnostic","bus":"vehicle"},{"id":"brakes","kind":"oscillator","waveform":"square","source":"procedural-diagnostic","bus":"vehicle"},{"id":"echo-low","kind":"oscillator","waveform":"triangle","source":"procedural-memory-soundscape","bus":"world"},{"id":"echo-mid","kind":"oscillator","waveform":"sine","source":"procedural-memory-soundscape","bus":"world"},{"id":"echo-high","kind":"oscillator","waveform":"sine","source":"procedural-memory-soundscape","bus":"world"},{"id":"amb-town","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-rural","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-water","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-industrial","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-night","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-rain","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-snow","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"},{"id":"amb-memory","kind":"seeded-noise-or-oscillator","source":"procedural-world-ambience","bus":"world"}],"eventCues":[{"id":"transform","source":"procedural-tone","bus":"events"},{"id":"pulse","source":"procedural-tone","bus":"events"},{"id":"hit","source":"procedural-tone","bus":"events"},{"id":"checkpoint","source":"procedural-tone","bus":"events"},{"id":"pickup","source":"procedural-tone","bus":"events"},{"id":"finish","source":"procedural-tone","bus":"events"},{"id":"starter","source":"procedural-diagnostic-tone","bus":"vehicle"},{"id":"bearing-event","source":"procedural-diagnostic-tone","bus":"vehicle"},{"id":"cooling-event","source":"procedural-diagnostic-tone","bus":"vehicle"},{"id":"shift-up","source":"procedural-transient","bus":"vehicle"},{"id":"shift-down","source":"procedural-transient","bus":"vehicle"},{"id":"surface-change","source":"procedural-transient","bus":"vehicle"},{"id":"tire-slip-event","source":"procedural-transient","bus":"vehicle"}],"productionMix":{"schema":"reborn-vehicle-mix-v1","fixedInputRateHz":120,"gearCount":5,"rpmRange":[900,6200],"surfaces":["asphalt","concrete","gravel","grass"],"wetLayerSeparate":true,"inputs":["forwardSpeed","lateralSpeed","throttle","brake","handbrake","boosting","surface","wetness","health"],"deterministicForSameInput":true,"boundedOutputs":true,"shiftsRequireGearTransition":true,"doesNotClaimPhysicalEngineSimulation":true},"lifecycle":{"startsAfterUserGesture":true,"muteUsesGainRamp":true,"drivingWithoutAudioAllowed":true,"hiddenOrPausedSimulationDoesNotRequireAudio":true,"contextFailureIsNonFatal":true},"provenance":{"owner":"Justin Tahai / 99½ REBORN","implementation":"Original procedural synthesis in the packaged source","thirdPartyAudioAssets":[],"licenseNote":"No third-party audio recording is distributed by this package."},"acceptance":{"inventoryMustMatchRuntime":true,"noiseMustRepeatForSameSeed":true,"mixMustBeDeterministicAndBounded":true,"surfaceLayersMustBeMutuallyExclusiveBeforeWetBlend":true,"externalAudioFileCount":0,"physicalDeviceAudioApproval":"pending","exactCarAuthenticity":"pending-confirmed-engine-and-owner-approval","worldAmbienceContract":"reborn-ambience-mix-contract-v1"},"finalMix":{"contract":"ambience-mix-contract.json","boundedBusGains":true,"voicePriorityDucking":true,"eventPriorityDucking":true,"smoothedWorldWeatherTransitions":true,"staleLayerClear":true,"headroomDb":-3}});
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message);};
  const clamp=(value,min=0,max=1)=>Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):min;
  const ids=list=>new Set((Array.isArray(list)?list:[]).map(item=>item?.id));
  const SURFACES=Object.freeze(['asphalt','concrete','gravel','grass']);
  const LAYERS=Object.freeze(['engine-primary','engine-sub','engine-intake','engine-exhaust','drivetrain','road-asphalt','road-concrete','road-gravel','road-grass','road-wet','tire-slip','bearing','charging','cooling','clutch','brakes','echo-low','echo-mid','echo-high','amb-town','amb-rural','amb-water','amb-industrial','amb-night','amb-rain','amb-snow','amb-memory']);
  const EVENTS=Object.freeze(['transform','pulse','hit','checkpoint','pickup','finish','starter','bearing-event','cooling-event','shift-up','shift-down','surface-change','tire-slip-event']);
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Audio provenance contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported audio provenance contract schema.');
    if(c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Audio provenance contract differs from Build 068.');
    if(c.architecture!=='local-procedural-web-audio')fail('Audio architecture must remain local and procedural.');
    for(const key of ['downloadedAudioFiles','runtimeAudioRequests','microphoneAccess','telemetry','account','claimExactButtercupEngineRecording'])if(c.sourcePolicy?.[key]!==false)fail('Audio source policy permits '+key+'.');
    if(c.noise?.generator!=='mulberry32-filtered-noise-v1'||c.noise?.deterministic!==true||!Number.isInteger(c.noise?.seed))fail('Deterministic road-noise contract is incomplete.');
    const continuous=ids(c.continuousLayers),events=ids(c.eventCues),buses=ids(c.buses);
    for(const id of LAYERS)if(!continuous.has(id))fail('Audio layer inventory is missing '+id+'.');
    for(const id of EVENTS)if(!events.has(id))fail('Audio event inventory is missing '+id+'.');
    for(const id of ['master','vehicle','world','events','voice'])if(!buses.has(id))fail('Audio bus inventory is missing '+id+'.');
    if(continuous.size!==c.continuousLayers.length||events.size!==c.eventCues.length)fail('Audio inventory IDs must be unique.');
    if(c.productionMix?.schema!==MIX_SCHEMA||c.productionMix?.gearCount!==5||c.productionMix?.deterministicForSameInput!==true||c.productionMix?.boundedOutputs!==true)fail('Production vehicle mix contract is incomplete.');
    if(JSON.stringify(c.productionMix.surfaces)!==JSON.stringify(SURFACES))fail('Production surface inventory differs.');
    if(c.acceptance?.externalAudioFileCount!==0||c.provenance?.thirdPartyAudioAssets?.length!==0)fail('The package unexpectedly declares third-party audio media.');
    return c;
  }
  function mulberry32(seed){let value=seed>>>0;return function(){value=(value+0x6D2B79F5)>>>0;let t=Math.imul(value^(value>>>15),value|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  function deterministicNoise(length,seed=995059){const count=Math.max(0,Math.floor(Number(length)||0)),data=new Float32Array(count),random=mulberry32(seed),filter=.985;let last=0;for(let index=0;index<count;index++){last=(last+(random()-.5)*.10)*filter;data[index]=Math.max(-1,Math.min(1,last*3.5));}return data;}
  function fillNoiseBuffer(buffer,seed=995059){if(!buffer||typeof buffer.getChannelData!=='function')fail('Audio noise buffer is unavailable.');const channel=buffer.getChannelData(0),data=deterministicNoise(channel.length,seed);channel.set(data);return {samples:data.length,seed,first:Array.from(data.slice(0,8))};}
  function normalizeSurface(value){const surface=String(value||'asphalt').toLowerCase();if(SURFACES.includes(surface))return surface;if(['road','pavement','tarmac'].includes(surface))return 'asphalt';if(['dirt','unpaved','sand'].includes(surface))return 'gravel';return 'grass';}
  function gearForSpeed(speed,previous=1){const s=Math.abs(clamp(speed,0,80));const thresholds=[0,7.5,14.5,22.5,31.5];let gear=1;for(let index=1;index<thresholds.length;index++)if(s>=thresholds[index])gear=index+1;const p=Math.max(1,Math.min(5,Math.floor(previous)||1));if(gear>p&&s<thresholds[gear-1]+.75)return p;if(gear<p&&s>thresholds[p-1]-1.1)return p;return gear;}
  function mixFrame(input={},previous={}){
    const speed=Math.abs(clamp(input.forwardSpeed,0,80)),lateral=Math.abs(clamp(input.lateralSpeed,0,40)),throttle=clamp(input.throttle,0,1),brake=clamp(input.brake,0,1),wetness=clamp(input.wetness,0,1),health=clamp(input.health,0,100)/100,surface=normalizeSurface(input.surface),active=input.active!==false;
    const gear=gearForSpeed(speed,previous.gear||1),shift=previous.gear&&gear!==previous.gear?(gear>previous.gear?'shift-up':'shift-down'):null;
    const span=[0,7.5,14.5,22.5,31.5,48],lower=span[gear-1],upper=span[gear],fraction=clamp((speed-lower)/(upper-lower||1));
    const load=clamp(throttle+(input.boosting?.24:0)+Math.max(0,brake-.8)*.08),coast=clamp(1-throttle-brake*.7),rpm=Math.round(clamp(900+fraction*4300+load*820+(input.boosting?300:0),900,6200));
    const slip=clamp(lateral/10+(input.handbrake?.48:0)+Math.max(0,throttle-.7)*(surface==='grass'||surface==='gravel'?.25:.08));
    const road=clamp(speed/36),base=active?1:0,vehicleHealth=.55+.45*health;
    const layers={
      'engine-primary':base*vehicleHealth*(.035+load*.075+road*.012),
      'engine-sub':base*vehicleHealth*(.028+load*.045),
      'engine-intake':base*vehicleHealth*load*(.012+.055*load),
      'engine-exhaust':base*vehicleHealth*(.018+load*.065+coast*.008),
      'drivetrain':base*road*(.008+.022*coast),
      'road-asphalt':base*(surface==='asphalt'?road*.09:0),
      'road-concrete':base*(surface==='concrete'?road*.105:0),
      'road-gravel':base*(surface==='gravel'?road*.14:0),
      'road-grass':base*(surface==='grass'?road*.125:0),
      'road-wet':base*road*wetness*.08,
      'tire-slip':base*slip*(.025+road*.08)
    };
    for(const key of Object.keys(layers))layers[key]=Number(clamp(layers[key],0,.25).toFixed(6));
    const surfaceChange=previous.surface&&previous.surface!==surface?'surface-change':null,tireSlipEvent=slip>.62&&!(previous.slip>.62)?'tire-slip-event':null;
    return Object.freeze({schema:MIX_SCHEMA,gear,rpm,load:Number(load.toFixed(6)),speed:Number(speed.toFixed(6)),slip:Number(slip.toFixed(6)),surface,wetness:Number(wetness.toFixed(6)),layers:Object.freeze(layers),events:Object.freeze([shift,surfaceChange,tireSlipEvent].filter(Boolean))});
  }
  function createRuntime(contract){
    const c=validateContract(contract),eventCounts=Object.create(null),started=new Set(),failures=[];let contextState='not-created',enabled=true,running=false,echoLayers=0,lastMix=null;
    return Object.freeze({
      contract:c,
      noteLayer(id,active=true){if(!ids(c.continuousLayers).has(id))fail('Unknown audio layer '+id+'.');if(active)started.add(id);else started.delete(id);},
      noteEvent(id){if(!ids(c.eventCues).has(id))fail('Unknown audio event '+id+'.');eventCounts[id]=(eventCounts[id]||0)+1;},
      noteMix(value){if(value?.schema!==MIX_SCHEMA)fail('Invalid production mix frame.');lastMix=clone(value);},
      noteContext(state){contextState=String(state||'unknown').slice(0,40);running=contextState==='running';},setEnabled(value){enabled=!!value;},
      setEchoLayers(count){echoLayers=Math.max(0,Math.min(3,Math.floor(Number(count)||0)));for(const id of ['echo-low','echo-mid','echo-high'])started.delete(id);for(let i=0;i<echoLayers;i++)started.add(['echo-low','echo-mid','echo-high'][i]);},
      failure(error){failures.push(String(error?.message||error||'unknown').slice(0,240));if(failures.length>16)failures.shift();},
      snapshot(){return {schema:'reborn-audio-runtime-v2',runtime:RUNTIME,pass:PASS,build:BUILD,architecture:c.architecture,contextState,enabled,running,continuousInventory:c.continuousLayers.length,eventInventory:c.eventCues.length,busInventory:c.buses.length,startedLayers:[...started].sort(),echoLayers,eventCounts:{...eventCounts},lastMix:clone(lastMix),failures:[...failures],sourcePolicy:clone(c.sourcePolicy),provenance:clone(c.provenance),physicalDeviceAudioApproval:c.acceptance.physicalDeviceAudioApproval,exactCarAuthenticity:c.acceptance.exactCarAuthenticity};}
    });
  }
  async function loadContract(url='contracts/audio-provenance-contract.json'){const response=await fetch(url,{cache:'no-store'});if(!response.ok)fail('Audio provenance contract returned HTTP '+response.status+'.');return validateContract(await response.json());}
  return Object.freeze({DEFAULT_CONTRACT,CONTRACT_SCHEMA,MIX_SCHEMA,RUNTIME,PASS,BUILD,SURFACES,LAYERS,EVENTS,validateContract,mulberry32,deterministicNoise,fillNoiseBuffer,normalizeSurface,gearForSpeed,mixFrame,createRuntime,loadContract});
});
