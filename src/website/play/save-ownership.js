(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornSaveOwnership=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-save-ownership-contract-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59;
  const BUILD=68;
  const DEFAULT_CONTRACT=Object.freeze({"schema":"reborn-save-ownership-contract-v1","runtime":"0.65.0-full-map-p068","pass":59,"build":68,"primaryKeys":["995.reborn.save.v1","995.reborn.story.v1"],"leaseKey":"995.reborn.save-owner.v1","channel":"995.reborn.save-owner.v1","policy":{"writersPerOrigin":1,"webLocksPreferred":true,"leaseFallback":true,"leaseDurationMs":8000,"heartbeatMs":2000,"silentTakeoverWhileOwnerAlive":false,"explicitRequestRequiredAfterConflict":true,"secondaryTabsRemainPlayable":true,"secondaryTabsSessionOnly":true,"rawPairConflictCheckRetained":true,"existingSaveKeysChanged":false},"messages":{"owner":"This tab owns local saving.","secondary":"Another REBORN tab owns local saving. This tab is session-only.","conflict":"Stored progress changed elsewhere. Export this session or reload the stored game.","released":"Save ownership was released."},"recovery":{"sessionExportAvailable":true,"storedOriginalExportAvailable":true,"reloadRequiresConfirmation":true,"ownerTransferNeverOverwritesUnknownBytes":true},"acceptance":{"simultaneousClaimsProduceOneOwner":true,"heartbeatPreventsTakeover":true,"expiredLeaseCanBeClaimedExplicitly":true,"releaseAllowsExplicitClaim":true,"nonOwnerWriteRejected":true}});
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message);};
  const clean=(value,max=120)=>String(value??'').replace(/[^a-zA-Z0-9._:-]/g,'').slice(0,max);
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Save-ownership contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported save-ownership contract schema.');
    if(c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Save-ownership contract differs from Build 068.');
    if(c.policy?.writersPerOrigin!==1||c.policy?.webLocksPreferred!==true||c.policy?.leaseFallback!==true||c.policy?.silentTakeoverWhileOwnerAlive!==false||c.policy?.rawPairConflictCheckRetained!==true)fail('Save-ownership policy differs.');
    if(!Array.isArray(c.primaryKeys)||!c.primaryKeys.includes('995.reborn.save.v1')||!c.primaryKeys.includes('995.reborn.story.v1'))fail('Primary save keys are not preserved.');
    return c;
  }
  function randomId(random=Math.random){const bytes=[];for(let i=0;i<16;i++)bytes.push(Math.floor(random()*256).toString(16).padStart(2,'0'));return bytes.join('');}
  function parseLease(raw){try{const value=typeof raw==='string'?JSON.parse(raw):raw;if(!value||value.schema!=='reborn-save-owner-lease-v1'||!clean(value.owner)||!Number.isFinite(value.expiresAt)||!Number.isFinite(value.heartbeatAt))return null;return {schema:value.schema,owner:clean(value.owner),generation:Math.max(1,Math.floor(Number(value.generation)||1)),claimedAt:Number(value.claimedAt)||0,heartbeatAt:Number(value.heartbeatAt),expiresAt:Number(value.expiresAt),runtime:clean(value.runtime,80)};}catch{return null;}}
  class Coordinator{
    constructor(options={}){
      this.contract=validateContract(options.contract);this.storage=options.storage||null;this.channel=options.channel||null;this.now=typeof options.now==='function'?options.now:()=>Date.now();this.tabId=clean(options.tabId)||randomId(options.random);this.leaseKey=this.contract.leaseKey;this.ttl=this.contract.policy.leaseDurationMs;this.generation=0;this.owner=null;this.mode='idle';this.reason='not-started';this.listeners=new Set();this.history=[];
      if(this.channel){const handler=event=>this.receive(event?.data??event);if(typeof this.channel.addEventListener==='function')this.channel.addEventListener('message',handler);else this.channel.onmessage=handler;this.channelHandler=handler;}
    }
    emit(type,detail={}){const record={schema:'reborn-save-owner-event-v1',type,at:this.now(),tabId:this.tabId,...clone(detail)};this.history.push(record);if(this.history.length>64)this.history.shift();for(const listener of this.listeners)listener(this.snapshot(),record);try{this.channel?.postMessage?.(record);}catch{}return record;}
    onChange(listener){if(typeof listener==='function')this.listeners.add(listener);return()=>this.listeners.delete(listener);}
    stored(){try{return parseLease(this.storage?.getItem?.(this.leaseKey));}catch{return null;}}
    write(value){try{this.storage?.setItem?.(this.leaseKey,JSON.stringify(value));return parseLease(this.storage?.getItem?.(this.leaseKey));}catch{return null;}}
    removeIfOwned(){try{const current=this.stored();if(current?.owner===this.tabId)this.storage?.removeItem?.(this.leaseKey);}catch{}}
    current(){const stored=this.stored(),now=this.now();if(stored&&stored.expiresAt>now){this.owner=stored;return stored;}if(this.owner?.expiresAt>now)return this.owner;this.owner=null;return null;}
    claim({explicit=false,webLockOwned=false}={}){
      const now=this.now(),current=this.current();
      if(current&&current.owner!==this.tabId){this.mode='secondary';this.reason='owner-alive';this.emit('claim-denied',{owner:current.owner,expiresAt:current.expiresAt,explicit});return false;}
      if(!explicit&&!webLockOwned&&this.mode!=='owner'){this.mode='secondary';this.reason='explicit-required';this.emit('claim-denied',{explicitRequired:true});return false;}
      const generation=Math.max(this.generation+1,(current?.generation||0)+1),lease={schema:'reborn-save-owner-lease-v1',owner:this.tabId,generation,claimedAt:current?.owner===this.tabId?current.claimedAt:now,heartbeatAt:now,expiresAt:now+this.ttl,runtime:RUNTIME},confirmed=this.write(lease);
      if(!confirmed||confirmed.owner!==this.tabId||confirmed.generation!==generation){this.mode='secondary';this.reason='race-lost';this.owner=confirmed;this.emit('claim-denied',{owner:confirmed?.owner||null,explicit});return false;}
      this.generation=generation;this.owner=confirmed;this.mode='owner';this.reason='owned';this.emit('owner',{generation,expiresAt:confirmed.expiresAt,webLockOwned:!!webLockOwned});return true;
    }
    heartbeat(){if(this.mode!=='owner')return false;const now=this.now(),current=this.stored();if(!current||current.owner!==this.tabId||current.generation!==this.generation){this.mode='secondary';this.reason='ownership-lost';this.owner=current;this.emit('ownership-lost',{owner:current?.owner||null});return false;}const next={...current,heartbeatAt:now,expiresAt:now+this.ttl},confirmed=this.write(next);if(!confirmed||confirmed.owner!==this.tabId){this.mode='secondary';this.reason='heartbeat-failed';this.owner=confirmed;this.emit('ownership-lost',{owner:confirmed?.owner||null});return false;}this.owner=confirmed;this.emit('heartbeat',{generation:this.generation,expiresAt:confirmed.expiresAt});return true;}
    receive(message){if(!message||message.tabId===this.tabId)return;const current=this.current();if(message.type==='released'&&current?.owner===message.tabId&&current.expiresAt<=this.now())this.owner=null;else if(['owner','heartbeat'].includes(message.type))this.owner={schema:'reborn-save-owner-lease-v1',owner:message.tabId,generation:Number(message.generation)||1,claimedAt:Number(message.at)||this.now(),heartbeatAt:Number(message.at)||this.now(),expiresAt:Number(message.expiresAt)||this.now()+this.ttl,runtime:RUNTIME};if(this.owner?.owner!==this.tabId&&this.mode!=='owner'){this.mode='secondary';this.reason='owner-broadcast';}for(const listener of this.listeners)listener(this.snapshot(),message);}
    release(){const wasOwner=this.mode==='owner';if(wasOwner)this.removeIfOwned();this.owner=null;this.mode='released';this.reason='released';this.emit('released',{generation:this.generation});return wasOwner;}
    canWrite(){const current=this.current();return this.mode==='owner'&&current?.owner===this.tabId&&current.generation===this.generation&&current.expiresAt>this.now();}
    snapshot(){const current=this.current();return {schema:'reborn-save-ownership-runtime-v1',runtime:RUNTIME,tabId:this.tabId,mode:this.mode,reason:this.reason,canWrite:this.canWrite(),owner:current?{id:current.owner,generation:current.generation,heartbeatAt:current.heartbeatAt,expiresAt:current.expiresAt,remainingMs:Math.max(0,current.expiresAt-this.now())}:null,leaseKey:this.leaseKey,webLocksPreferred:this.contract.policy.webLocksPreferred,leaseFallback:this.contract.policy.leaseFallback,history:clone(this.history.slice(-12))};}
    close(){this.release();try{this.channel?.close?.();}catch{}this.listeners.clear();}
  }
  return Object.freeze({DEFAULT_CONTRACT,CONTRACT_SCHEMA,RUNTIME,PASS,BUILD,validateContract,randomId,parseLease,Coordinator});
});
