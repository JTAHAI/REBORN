(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornSaveLifecycle=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const CONTRACT_SCHEMA='reborn-save-lifecycle-contract-v1';
  const CHECKPOINT_SCHEMA='reborn-resume-checkpoint-v1';
  const PAYLOAD_SCHEMA='reborn-drive-resume-payload-v1';
  const DEFAULT_CONTRACT=Object.freeze({
    schema:CONTRACT_SCHEMA,runtime:'0.65.0-full-map-p068',pass:59,build:68,
    primaryStorage:Object.freeze({saveKey:'995.reborn.save.v1',storyKey:'995.reborn.story.v1',versionsUnchanged:true,singleWriterGuardRetained:true,corruptPrimaryDataNeverOverwrittenAutomatically:true}),
    resumeCheckpoint:Object.freeze({schema:CHECKPOINT_SCHEMA,payloadSchema:PAYLOAD_SCHEMA,storageKey:'995.reborn.resume.v1',integrity:'SHA-256',maxBytes:1048576,maxAgeMs:604800000,allowedWorlds:Object.freeze(['north-berwick']),allowedModes:Object.freeze(['free']),allowedSourceStates:Object.freeze(['play','pause','map','journey']),restoreState:'pause',automaticResume:false,requiresPlayerConfirmation:true,mainSaveMutationDuringPreview:false}),
    lifecycle:Object.freeze({checkpointOnSuccessfulPrimaryPersist:true,checkpointOnPageHide:true,clearOnGarage:true,clearWhenStartingAnotherDrive:true,runtimeMismatchFailsClosed:true,tamperFailsClosed:true,staleCheckpointFailsClosed:true,invalidCheckpointCanBeExportedBeforeDiscard:true}),
    privacy:Object.freeze({localOnly:true,networkUpload:false,telemetry:false,account:false,cloudSave:false}),
    acceptance:Object.freeze({coldRead:true,sameRuntimeRoundTrip:true,tamperRejection:true,runtimeMismatchRejection:true,staleRejection:true,sizeLimit:true,restorePausesBeforeMotion:true,primaryKeysPreserved:true})
  });
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message)};
  const clean=(value,max=180)=>String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
  const finite=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
  function canonical(value){
    if(value===null||typeof value!=='object')return JSON.stringify(value);
    if(Array.isArray(value))return '['+value.map(item=>canonical(item)).join(',')+']';
    return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
  }
  function utf8(value){return new TextEncoder().encode(String(value));}
  function sha256BytesSync(input){
    const bytes=input instanceof Uint8Array?input:new Uint8Array(input),K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2],bitLength=bytes.length*8,paddedLength=((bytes.length+9+63)>>6)<<6,buffer=new Uint8Array(paddedLength);buffer.set(bytes);buffer[bytes.length]=0x80;const view=new DataView(buffer.buffer);view.setUint32(paddedLength-8,Math.floor(bitLength/0x100000000),false);view.setUint32(paddedLength-4,bitLength>>>0,false);const H=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),W=new Uint32Array(64),rotr=(n,x)=>(x>>>n)|(x<<(32-n));for(let offset=0;offset<paddedLength;offset+=64){for(let i=0;i<16;i++)W[i]=view.getUint32(offset+i*4,false);for(let i=16;i<64;i++){const a=W[i-15],b=W[i-2],s0=rotr(7,a)^rotr(18,a)^(a>>>3),s1=rotr(17,b)^rotr(19,b)^(b>>>10);W[i]=(W[i-16]+s0+W[i-7]+s1)>>>0;}let[a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const s1=rotr(6,e)^rotr(11,e)^rotr(25,e),ch=(e&f)^(~e&g),t1=(h+s1+ch+K[i]+W[i])>>>0,s0=rotr(2,a)^rotr(13,a)^rotr(22,a),maj=(a&b)^(a&c)^(b&c),t2=(s0+maj)>>>0;h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}H[0]=(H[0]+a)>>>0;H[1]=(H[1]+b)>>>0;H[2]=(H[2]+c)>>>0;H[3]=(H[3]+d)>>>0;H[4]=(H[4]+e)>>>0;H[5]=(H[5]+f)>>>0;H[6]=(H[6]+g)>>>0;H[7]=(H[7]+h)>>>0;}return Array.from(H,word=>word.toString(16).padStart(8,'0')).join('');
  }
  const sha256Text=value=>sha256BytesSync(utf8(value));
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Save lifecycle contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported save lifecycle contract schema.');
    if(!/^0\.65\.0-full-map-p068$/.test(c.runtime||''))fail('Save lifecycle runtime differs from Build 068.');
    if(c.pass!==59||c.build!==68)fail('Save lifecycle pass/build differs.');
    if(c.primaryStorage?.saveKey!=='995.reborn.save.v1'||c.primaryStorage?.storyKey!=='995.reborn.story.v1'||c.primaryStorage?.versionsUnchanged!==true)fail('Primary save keys or versions changed.');
    const r=c.resumeCheckpoint||{};
    if(r.schema!==CHECKPOINT_SCHEMA||r.payloadSchema!==PAYLOAD_SCHEMA||r.storageKey!=='995.reborn.resume.v1')fail('Resume checkpoint contract differs.');
    if(r.integrity!=='SHA-256'||r.automaticResume!==false||r.requiresPlayerConfirmation!==true||r.restoreState!=='pause')fail('Resume safety policy is incomplete.');
    if(!Array.isArray(r.allowedWorlds)||!r.allowedWorlds.includes('north-berwick')||!Array.isArray(r.allowedModes)||!r.allowedModes.includes('free'))fail('Resume scope is incomplete.');
    if(c.privacy?.localOnly!==true||c.privacy?.networkUpload!==false||c.privacy?.telemetry!==false||c.privacy?.account!==false||c.privacy?.cloudSave!==false)fail('Save lifecycle must remain local-only.');
    return c;
  }
  function normalizeTrip(raw){
    if(!raw||typeof raw!=='object')return null;
    return {id:clean(raw.id,100),mode:clean(raw.mode,32),world:clean(raw.world,100),startedAt:clean(raw.startedAt,48),startClock:finite(raw.startClock),startSimTime:finite(raw.startSimTime),startOdometer:finite(raw.startOdometer),startVehicle:clone(raw.startVehicle||{}),startRoad:clean(raw.startRoad,120),roads:Array.isArray(raw.roads)?raw.roads.map(item=>clean(item,120)).filter(Boolean).slice(0,500):[],maxMph:Math.max(0,finite(raw.maxMph))};
  }
  function normalizePayload(raw,contract){
    const c=validateContract(contract),p=raw&&typeof raw==='object'?clone(raw):fail('Resume payload is missing.');
    if(p.schema!==PAYLOAD_SCHEMA)fail('Unsupported resume payload schema.');
    if(!c.resumeCheckpoint.allowedWorlds.includes(p.world))fail('This world is not resumable.');
    if(!c.resumeCheckpoint.allowedModes.includes(p.mode))fail('This activity is not resumable.');
    if(!c.resumeCheckpoint.allowedSourceStates.includes(p.sourceState))fail('This source state is not resumable.');
    if(!p.worldIdentity||typeof p.worldIdentity!=='string')fail('Resume world identity is missing.');
    if(!p.simulation||p.simulation.schema!=='reborn-simulation-state-v1')fail('Resume simulation state is incomplete.');
    if(!p.vehicle||typeof p.vehicle!=='object')fail('Resume vehicle state is incomplete.');
    const camera=p.camera&&typeof p.camera==='object'?p.camera:{};
    return {schema:PAYLOAD_SCHEMA,world:p.world,worldIdentity:clean(p.worldIdentity,240),mode:p.mode,sourceState:p.sourceState,selected:clean(p.selected,32)||'free',simulation:p.simulation,vehicle:p.vehicle,camera:{style:Math.max(0,Math.min(2,Math.trunc(finite(camera.style)))),yaw:finite(camera.yaw),eye:camera.eye==null?null:clone(camera.eye),target:camera.target==null?null:clone(camera.target)},verticalSlice:p.verticalSlice==null?null:p.verticalSlice,route:p.route==null?null:p.route,activeTrip:normalizeTrip(p.activeTrip),road:{current:clean(p.road?.current,120),last:clean(p.road?.last,120),lastCarDistance:finite(p.road?.lastCarDistance)},createdFrom:clean(p.createdFrom,80)||'runtime'};
  }
  function checkpointBase(payload,contract,options={}){
    const c=validateContract(contract),now=options.now instanceof Date?options.now:new Date(options.now||Date.now());if(!Number.isFinite(now.getTime()))fail('Checkpoint time is invalid.');
    const normalized=normalizePayload(payload,c),createdAt=clean(options.createdAt||now.toISOString(),48),updatedAt=now.toISOString();
    return {schema:CHECKPOINT_SCHEMA,runtime:c.runtime,createdAt,updatedAt,reason:clean(options.reason||'autosave',80),payload:normalized};
  }
  function createCheckpoint(payload,contract,options={}){
    const c=validateContract(contract),base=checkpointBase(payload,c,options),sha256=sha256Text(canonical(base)),value={...base,integrity:{algorithm:'SHA-256',sha256}};
    const bytes=utf8(JSON.stringify(value)).byteLength;if(bytes>c.resumeCheckpoint.maxBytes)fail('Resume checkpoint exceeds the configured size limit.');
    return value;
  }
  function validateCheckpoint(raw,contract,options={}){
    const c=validateContract(contract),value=raw&&typeof raw==='object'?clone(raw):fail('Resume checkpoint is missing.');
    if(value.schema!==CHECKPOINT_SCHEMA)fail('Unsupported resume checkpoint schema.');
    if(value.runtime!==c.runtime)fail('Resume checkpoint belongs to a different runtime.');
    if(value.integrity?.algorithm!=='SHA-256'||!/^[a-f0-9]{64}$/.test(value.integrity?.sha256||''))fail('Resume checkpoint integrity record is invalid.');
    const base={schema:value.schema,runtime:value.runtime,createdAt:value.createdAt,updatedAt:value.updatedAt,reason:value.reason,payload:value.payload};
    const actual=sha256Text(canonical(base));if(actual!==value.integrity.sha256)fail('Resume checkpoint integrity check failed.');
    const now=options.now instanceof Date?options.now:new Date(options.now||Date.now()),updated=new Date(value.updatedAt);if(!Number.isFinite(now.getTime())||!Number.isFinite(updated.getTime()))fail('Resume checkpoint timestamp is invalid.');
    const ageMs=now.getTime()-updated.getTime();if(ageMs< -300000)fail('Resume checkpoint timestamp is in the future.');if(ageMs>c.resumeCheckpoint.maxAgeMs)fail('Resume checkpoint is stale.');
    value.payload=normalizePayload(value.payload,c);return {...value,ageMs:Math.max(0,ageMs)};
  }
  function serializeCheckpoint(value,contract,options={}){const valid=validateCheckpoint(value,contract,options);const copy=clone(valid);delete copy.ageMs;const text=JSON.stringify(copy);if(utf8(text).byteLength>validateContract(contract).resumeCheckpoint.maxBytes)fail('Resume checkpoint exceeds the configured size limit.');return text;}
  function parseCheckpoint(text,contract,options={}){
    const c=validateContract(contract);if(typeof text!=='string'||!text.trim())fail('Resume checkpoint text is empty.');if(utf8(text).byteLength>c.resumeCheckpoint.maxBytes)fail('Resume checkpoint exceeds the configured size limit.');let raw;try{raw=JSON.parse(text);}catch{fail('Resume checkpoint is not valid JSON.');}return validateCheckpoint(raw,c,options);
  }
  function inspectCheckpoint(text,contract,options={}){try{const value=parseCheckpoint(text,contract,options);return {ok:true,value,summary:summarize(value)};}catch(error){return {ok:false,error:String(error.message||error)};}}
  function summarize(value){const p=value?.payload||{};return {schema:value?.schema||'',runtime:value?.runtime||'',updatedAt:value?.updatedAt||'',reason:value?.reason||'',world:p.world||'',mode:p.mode||'',sourceState:p.sourceState||'',road:p.road?.current||'',verticalActive:p.verticalSlice?.active===true,verticalComplete:p.verticalSlice?.complete===true,ageMs:Number.isFinite(value?.ageMs)?value.ageMs:null,integrity:value?.integrity?.sha256||''};}
  return Object.freeze({CONTRACT_SCHEMA,CHECKPOINT_SCHEMA,PAYLOAD_SCHEMA,DEFAULT_CONTRACT,canonical,sha256BytesSync,sha256Text,validateContract,normalizePayload,createCheckpoint,validateCheckpoint,serializeCheckpoint,parseCheckpoint,inspectCheckpoint,summarize});
});
