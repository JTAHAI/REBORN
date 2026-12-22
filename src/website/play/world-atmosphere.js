(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornWorldAtmosphere=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  const SCHEMA='reborn-world-atmosphere-v1';
  const CONTRACT_SCHEMA='reborn-world-atmosphere-contract-v1';
  const CAPTURE_SCHEMA='reborn-world-atmosphere-capture-contract-v1';
  const CONTRACT_ID='reborn-unified-lighting-weather-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59,BUILD=68;
  const WORLDS=Object.freeze(['north-berwick','blackwater']);
  const TIERS=Object.freeze(['richDesktop','balanced','lowerMobile']);
  const WEATHER=Object.freeze(['clear','overcast','rain','heavy-rain','fog','frost','snow','sleet','freezing-rain','thaw']);
  const LEGACY_TIME=Object.freeze({night:1320,dusk:1140,dawn:390});
  const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,Number(value)||0));
  const mix=(a,b,t)=>a+(b-a)*clamp(t);
  const mix3=(a,b,t)=>a.map((value,index)=>mix(value,b[index],t));
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const finite=(value,fallback)=>Number.isFinite(Number(value))?Number(value):fallback;
  const round=(value,digits=6)=>Number(finite(value,0).toFixed(digits));
  const freeze3=value=>Object.freeze(value.map(item=>round(item,6)));
  const fail=message=>{throw new Error(message);};
  const worldId=value=>{
    const raw=String(value?.id||value?.world||value||'').toLowerCase();
    if(value?.northBerwick===true||raw.includes('north')||raw.includes('berwick')||raw.includes('hometown'))return 'north-berwick';
    return 'blackwater';
  };
  const tierId=value=>TIERS.includes(value)?value:(value==='high'||value==='desktop'?'richDesktop':value==='low'||value==='mobile'?'lowerMobile':'balanced');
  function weatherId(value){
    const raw=String(value?.kind||value?.mode||value||'clear').toLowerCase();
    if(WEATHER.includes(raw))return raw;
    if(raw.includes('heavy')&&raw.includes('rain'))return 'heavy-rain';
    if(raw.includes('freez'))return 'freezing-rain';
    if(raw.includes('sleet'))return 'sleet';
    if(raw.includes('snow')||raw.includes('ice'))return 'snow';
    if(raw.includes('fog'))return 'fog';
    if(raw.includes('frost'))return 'frost';
    if(raw.includes('rain')||raw.includes('wet')||raw.includes('storm'))return 'rain';
    if(raw.includes('overcast')||raw.includes('cloud'))return 'overcast';
    if(raw.includes('thaw'))return 'thaw';
    return 'clear';
  }
  function minuteOfDay(input,weatherRaw){
    if(Number.isFinite(Number(input?.minuteOfDay)))return ((Number(input.minuteOfDay)%1440)+1440)%1440;
    const raw=String(weatherRaw||'').toLowerCase();
    if(Object.prototype.hasOwnProperty.call(LEGACY_TIME,raw))return LEGACY_TIME[raw];
    if(raw.includes('night'))return LEGACY_TIME.night;
    if(raw.includes('dusk')||raw.includes('sunset'))return LEGACY_TIME.dusk;
    if(raw.includes('dawn')||raw.includes('sunrise'))return LEGACY_TIME.dawn;
    return 780;
  }
  function solar(minute){
    const m=((minute%1440)+1440)%1440;
    const dayAngle=(m-360)/720*Math.PI;
    const elevation=Math.sin(dayAngle);
    const daylight=clamp((elevation+.12)/.92);
    const civil=clamp((elevation+.24)/.36);
    const horizon=clamp(1-Math.abs(elevation)/.42);
    const dawn=clamp((510-m)/150)*clamp((m-300)/120);
    const dusk=clamp((m-930)/210)*clamp((1260-m)/150);
    const twilight=clamp(Math.max(dawn,dusk,horizon*(1-daylight)));
    const night=clamp(1-civil);
    const azimuth=(m/1440)*Math.PI*2-Math.PI*.72;
    const sunDirection=[Math.cos(azimuth)*Math.sqrt(Math.max(.02,1-elevation*elevation)),Math.max(.08,elevation),Math.sin(azimuth)*Math.sqrt(Math.max(.02,1-elevation*elevation))];
    const length=Math.hypot(...sunDirection)||1;
    return {minute:m,elevation,daylight,civil,twilight,dawn,dusk,night,sunDirection:sunDirection.map(value=>value/length)};
  }
  function defaultClimate(kind){
    const table={
      clear:{cloud:.10,rain:0,snow:0,sleet:0,freezing:0,fog:.015,wetness:0,groundSnow:0,wind:.14},
      overcast:{cloud:.82,rain:0,snow:0,sleet:0,freezing:0,fog:.07,wetness:.08,groundSnow:0,wind:.22},
      rain:{cloud:.96,rain:.72,snow:0,sleet:0,freezing:0,fog:.16,wetness:.86,groundSnow:0,wind:.42},
      'heavy-rain':{cloud:1,rain:1,snow:0,sleet:0,freezing:0,fog:.28,wetness:1,groundSnow:0,wind:.78},
      fog:{cloud:.72,rain:0,snow:0,sleet:0,freezing:0,fog:.86,wetness:.30,groundSnow:0,wind:.08},
      frost:{cloud:.15,rain:0,snow:0,sleet:0,freezing:.08,fog:.11,wetness:.18,groundSnow:.08,wind:.09},
      snow:{cloud:.94,rain:0,snow:.78,sleet:0,freezing:0,fog:.30,wetness:.22,groundSnow:.74,wind:.48},
      sleet:{cloud:.98,rain:.10,snow:.12,sleet:.78,freezing:.12,fog:.24,wetness:.82,groundSnow:.28,wind:.58},
      'freezing-rain':{cloud:.99,rain:.12,snow:0,sleet:.12,freezing:.72,fog:.22,wetness:.96,groundSnow:.12,wind:.46},
      thaw:{cloud:.62,rain:.12,snow:0,sleet:0,freezing:0,fog:.15,wetness:.74,groundSnow:.36,wind:.20}
    };
    return table[kind]||table.clear;
  }
  function mergeClimate(kind,input){
    const base=defaultClimate(kind),source=input&&typeof input==='object'?input:{};
    const value={};
    for(const key of ['cloud','rain','snow','sleet','freezing','fog','wetness','groundSnow','wind'])value[key]=clamp(source[key]??base[key]);
    value.precipitation=clamp(Math.max(value.rain,value.snow,value.sleet,value.freezing));
    value.ice=clamp(Math.max(value.freezing,finite(source.iceCover,0),finite(source.ice,0)));
    value.visibilityM=Math.round(clamp(finite(source.visibilityM,0),0,5000));
    return value;
  }
  const WORLD_PALETTES=Object.freeze({
    'north-berwick':Object.freeze({
      clearTop:[.20,.43,.68],clearHorizon:[.72,.82,.89],ground:[.18,.23,.20],fog:[.60,.68,.71],ambient:[.43,.52,.59],practical:[1.00,.73,.43],moon:[.35,.47,.70],industrial:0
    }),
    blackwater:Object.freeze({
      clearTop:[.12,.28,.43],clearHorizon:[.48,.61,.68],ground:[.12,.17,.19],fog:[.38,.48,.52],ambient:[.31,.40,.47],practical:[1.00,.61,.31],moon:[.28,.40,.64],industrial:1
    })
  });
  function resolve(input={}){
    const world=worldId(input.worldId||input.world),tier=tierId(input.qualityTier||input.tier),weatherRaw=input.weather?.kind||input.weather?.mode||input.weather||input.climate?.kind||'clear';
    const kind=weatherId(weatherRaw),minute=minuteOfDay(input,weatherRaw),sun=solar(minute),c=mergeClimate(kind,input.climate),palette=WORLD_PALETTES[world];
    const suppliedDaylight=Number.isFinite(Number(input.climate?.daylight))?clamp(input.climate.daylight):null;
    const daylight=clamp(suppliedDaylight==null?sun.daylight:mix(sun.daylight,suppliedDaylight,.72));
    const night=clamp(Math.max(sun.night,1-daylight)*(.88+c.cloud*.08));
    const dusk=clamp(Math.max(sun.twilight,1-daylight-night*.65));
    const storm=clamp(c.rain*.75+c.sleet*.55+c.freezing*.50+c.snow*.22);
    const cloud=clamp(c.cloud);
    const wetness=clamp(Math.max(c.wetness,c.rain*.92,c.freezing*.72,c.sleet*.68));
    const snow=clamp(Math.max(c.groundSnow,c.snow*.58));
    const weatherFog=clamp(Math.max(c.fog,storm*.18,c.snow*.22));
    const autoVisibility=clamp(1250-weatherFog*980-c.rain*360-c.snow*300-c.sleet*430-c.freezing*260,85,1400);
    const visibilityM=c.visibilityM>0?clamp(c.visibilityM,85,1600):autoVisibility;
    const fogNear=clamp(visibilityM*(world==='blackwater'?.11:.13),16,170);
    const fogFar=clamp(visibilityM*(world==='blackwater'?.82:.92),90,1450);
    const overcastColor=world==='north-berwick'?[.42,.49,.52]:[.30,.39,.43];
    const nightTop=world==='north-berwick'?[.018,.036,.075]:[.012,.027,.052];
    const nightHorizon=world==='north-berwick'?[.09,.14,.18]:[.055,.10,.13];
    const duskWarm=world==='north-berwick'?[.84,.42,.20]:[.66,.25,.14];
    let skyTop=mix3(palette.clearTop,overcastColor,cloud*.64+storm*.24);
    let skyHorizon=mix3(palette.clearHorizon,overcastColor,cloud*.52+storm*.30);
    skyTop=mix3(skyTop,nightTop,night);
    skyHorizon=mix3(skyHorizon,nightHorizon,night);
    skyHorizon=skyHorizon.map((v,i)=>clamp(v+duskWarm[i]*dusk*(1-cloud*.62)*.42));
    const fogBase=mix3(palette.fog,overcastColor,cloud*.56+weatherFog*.35);
    const fogColor=mix3(fogBase,nightHorizon,night*.82);
    const sunWarm=mix3([1.0,.94,.82],[1.0,.48,.24],dusk*.88);
    const sunColor=mix3(sunWarm,[.46,.58,.76],cloud*.63+storm*.28);
    const sunIntensity=clamp((.22+daylight*.98)*(1-cloud*.58)*(1-storm*.20),.045,1.2);
    const ambientDay=mix3(palette.ambient,overcastColor,cloud*.46);
    const ambient=mix3(ambientDay,palette.moon,night*.62).map(value=>clamp(value*(.55+daylight*.58+night*.18)));
    const groundAmbient=mix3(palette.ground,fogColor,.24+cloud*.22).map(value=>clamp(value*(.64+daylight*.42)));
    const practicalStrength=clamp(.08+night*.94+dusk*.48+storm*.18);
    const headlightStrength=clamp(.10+night*.92+dusk*.44+storm*.26+weatherFog*.25);
    const roadReflectivity=clamp(wetness*(tier==='lowerMobile'?.58:tier==='balanced'?.80:1));
    const precipitationOpacity=clamp(c.precipitation*(tier==='lowerMobile'?.64:tier==='balanced'?.82:1));
    const exposure=clamp((world==='blackwater'?1.04:1.08)+(night*.18)-(cloud*.08)-(storm*.06),.82,1.26);
    const saturation=clamp((world==='blackwater'?.88:.96)-cloud*.12-storm*.08+snow*.05,.68,1.04);
    const contrast=clamp((world==='blackwater'?1.08:1.02)+night*.06-cloud*.04,.94,1.18);
    const bloomScale=clamp((tier==='lowerMobile'?.54:tier==='balanced'?.76:1)*(practicalStrength*.78+wetness*.20),0,1);
    const visibilityClass=visibilityM<180?'severe':visibilityM<360?'limited':visibilityM<700?'reduced':'clear';
    const frame={
      schema:SCHEMA,contractId:CONTRACT_ID,runtime:RUNTIME,pass:PASS,build:BUILD,world,tier,kind,minuteOfDay:round(minute,3),timeBand:sun.night>.65?'night':sun.twilight>.25?(sun.dawn>sun.dusk?'dawn':'dusk'):'day',
      daylight:round(daylight),night:round(night),dusk:round(dusk),cloud:round(cloud),rain:round(c.rain),snow:round(c.snow),sleet:round(c.sleet),freezing:round(c.freezing),wetness:round(wetness),groundSnow:round(snow),weatherFog:round(weatherFog),wind:round(c.wind),
      visibilityM:Math.round(visibilityM),visibilityClass,fogNear:round(fogNear,3),fogFar:round(fogFar,3),sunDirection:freeze3(sun.sunDirection),sunColor:freeze3(sunColor),sunIntensity:round(sunIntensity),ambientSky:freeze3(ambient),ambientGround:freeze3(groundAmbient),skyTop:freeze3(skyTop),skyHorizon:freeze3(skyHorizon),fogColor:freeze3(fogColor),practicalColor:freeze3(palette.practical),moonColor:freeze3(palette.moon),
      practicalStrength:round(practicalStrength),headlightStrength:round(headlightStrength),roadReflectivity:round(roadReflectivity),precipitationOpacity:round(precipitationOpacity),exposure:round(exposure),saturation:round(saturation),contrast:round(contrast),bloomScale:round(bloomScale),industrialTone:palette.industrial,
      readability:Object.freeze({roadContrastFloor:.84,missionContrastFloor:.86,heroContrastFloor:.88,minimumVisibilityM:85,criticalObjectsMayBeRemoved:false}),
      source:Object.freeze({weather:String(weatherRaw||'clear'),climateProvided:!!input.climate,minuteProvided:Number.isFinite(Number(input.minuteOfDay)),worldProvided:!!input.world||!!input.worldId})
    };
    return Object.freeze(frame);
  }
  const BLEND_KEYS=Object.freeze(['daylight','night','dusk','cloud','rain','snow','sleet','freezing','wetness','groundSnow','weatherFog','wind','fogNear','fogFar','sunIntensity','practicalStrength','headlightStrength','roadReflectivity','precipitationOpacity','exposure','saturation','contrast','bloomScale']);
  const VECTOR_KEYS=Object.freeze(['sunDirection','sunColor','ambientSky','ambientGround','skyTop','skyHorizon','fogColor','practicalColor','moonColor']);
  function transition(current,target,dt,seconds=.72){
    if(!current||current.schema!==SCHEMA||current.world!==target.world||current.tier!==target.tier||dt<=0)return target;
    const alpha=clamp(1-Math.exp(-Math.max(0,finite(dt,0))/Math.max(.05,seconds)));
    const output={...target};
    for(const key of BLEND_KEYS)output[key]=round(mix(finite(current[key],target[key]),target[key],alpha));
    for(const key of VECTOR_KEYS)output[key]=freeze3(current[key].map((value,index)=>mix(value,target[key][index],alpha)));
    output.visibilityM=Math.round(mix(current.visibilityM,target.visibilityM,alpha));
    output.visibilityClass=output.visibilityM<180?'severe':output.visibilityM<360?'limited':output.visibilityM<700?'reduced':'clear';
    return Object.freeze(output);
  }
  function sceneInput(scene,tier='richDesktop'){
    if(!scene||typeof scene!=='object')fail('Atmosphere scene is required.');
    return {worldId:scene.world,qualityTier:tier,weather:scene.weather,minuteOfDay:scene.minuteOfDay,climate:scene.climate||null,mode:scene.mode||'free'};
  }
  function resolveScene(scene,tier='richDesktop'){return resolve(sceneInput(scene,tier));}
  function validateContract(value){
    if(!value||value.schema!==CONTRACT_SCHEMA)fail('Unsupported world-atmosphere contract schema.');
    if(value.id!==CONTRACT_ID)fail('World-atmosphere contract identity differs.');
    if(value.runtime!==RUNTIME||value.pass!==PASS||value.build!==BUILD)fail('World-atmosphere contract candidate identity differs.');
    if(JSON.stringify(value.worlds)!==JSON.stringify(WORLDS))fail('World-atmosphere world inventory differs.');
    if(JSON.stringify(value.weatherKinds)!==JSON.stringify(WEATHER))fail('World-atmosphere weather inventory differs.');
    if(JSON.stringify(value.qualityTiers)!==JSON.stringify(TIERS))fail('World-atmosphere tier inventory differs.');
    if(value.readability?.minimumVisibilityM!==85||value.readability?.criticalObjectsMayBeRemoved!==false)fail('World-atmosphere readability floor differs.');
    if(value.approval?.d07UnifiedLightingWeather!=='engineering-candidate'||value.approval?.ownerWorldApproval!=='pending')fail('World-atmosphere contract may not infer owner approval.');
    return Object.freeze({ok:true,schema:SCHEMA,id:CONTRACT_ID,worlds:WORLDS,weatherKinds:WEATHER,qualityTiers:TIERS,ownerWorldApproval:'pending',d07UnifiedLightingWeather:'engineering-candidate'});
  }
  function validateCaptureContract(value){
    if(!value||value.schema!==CAPTURE_SCHEMA)fail('Unsupported atmosphere capture contract schema.');
    if(value.atmosphereContractId!==CONTRACT_ID)fail('Atmosphere capture contract identity differs.');
    if(!value.tiers?.richDesktop||!value.tiers?.lowerMobile)fail('Atmosphere captures require rich-desktop and lower-mobile tiers.');
    if(!Array.isArray(value.scenes)||value.scenes.length!==8)fail('Atmosphere capture contract requires eight cross-world scenes.');
    const pairs=new Map();
    for(const scene of value.scenes){
      if(!WORLDS.includes(scene.world))fail('Unknown atmosphere capture world.');
      if(!['clear-day','overcast-dusk','rain-night','snow-dawn'].includes(scene.scenario))fail('Unknown atmosphere capture scenario.');
      const key=scene.scenario;pairs.set(key,(pairs.get(key)||new Set()).add(scene.world));resolveScene(scene,'richDesktop');
    }
    for(const scenario of ['clear-day','overcast-dusk','rain-night','snow-dawn'])if(pairs.get(scenario)?.size!==2)fail('Atmosphere capture scenario must cover both worlds: '+scenario);
    return Object.freeze({ok:true,sceneCount:value.scenes.length,scenarioCount:pairs.size,worldCount:WORLDS.length});
  }
  const DEFAULT_CONTRACT=Object.freeze({schema:CONTRACT_SCHEMA,id:CONTRACT_ID,runtime:RUNTIME,pass:PASS,build:BUILD,worlds:[...WORLDS],weatherKinds:[...WEATHER],qualityTiers:[...TIERS],readability:{minimumVisibilityM:85,criticalObjectsMayBeRemoved:false,roadReadabilityRequiredEveryTier:true,missionReadabilityRequiredEveryTier:true},transitions:{normalSeconds:.72,worldChangeSeconds:1.1,photoModeExactFrame:true},approval:{d07UnifiedLightingWeather:'engineering-candidate',ownerWorldApproval:'pending',physicalDesktopEvidence:'pending',physicalMobileEvidence:'pending'}});
  return Object.freeze({SCHEMA,CONTRACT_SCHEMA,CAPTURE_SCHEMA,CONTRACT_ID,RUNTIME,PASS,BUILD,WORLDS,WEATHER,TIERS,DEFAULT_CONTRACT,worldId,tierId,weatherId,solar,resolve,transition,sceneInput,resolveScene,validateContract,validateCaptureContract,clone});
});
