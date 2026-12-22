(function(root,factory){'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RebornLoadRecovery=api;})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-load-recovery-contract-v1',RUNTIME='0.65.0-full-map-p068',PASS=59,BUILD=68;
  const DEFAULT_CONTRACT=Object.freeze({"schema":"reborn-load-recovery-contract-v1","runtime":"0.65.0-full-map-p068","pass":59,"build":68,"bundle":{"id":"north-berwick-driving-bundle-v3","resources":[{"id":"world","url":"assets/worlds/north-berwick/world.json","maximumBytes":8388608,"required":true,"timeoutMs":120000},{"id":"vertical-slice","url":"contracts/north-berwick-vertical-slice.json","maximumBytes":524288,"required":true},{"id":"route-captures","url":"contracts/north-berwick-route-captures.json","maximumBytes":524288,"required":true},{"id":"driving-input","url":"contracts/driving-input-tune.json","maximumBytes":524288,"required":true},{"id":"world-expansion","url":"contracts/north-berwick-world-contract.json","maximumBytes":524288,"required":true},{"id":"world-captures","url":"contracts/north-berwick-world-captures.json","maximumBytes":524288,"required":true},{"id":"world-atmosphere","url":"contracts/world-atmosphere-contract.json","maximumBytes":524288,"required":true},{"id":"atmosphere-captures","url":"contracts/world-atmosphere-captures.json","maximumBytes":524288,"required":true}]},"policy":{"timeoutMs":60000,"maximumAttemptsPerSession":12,"automaticRetry":false,"manualRetryAvailable":true,"abortPreviousAttempt":true,"staleCompletionIgnored":true,"rejectHtmlMasqueradingAsJson":true,"rejectEmptyBody":true,"rejectOversizeBody":true,"recordHttpStatus":true,"recordContentType":true,"failureReportExportable":true,"otherActivitiesRemainAvailable":true,"userSaveResetOnFailure":false,"storedProgressOverwrittenOnFailure":false},"errorKinds":["network","timeout","http","empty","oversize","html-instead-of-json","json-parse","validation","aborted","stale"],"acceptance":{"freshSuccessfulBundleCommitsAtomically":true,"partialBundleNeverCommits":true,"olderAttemptCannotReplaceNewerSuccess":true,"retryDoesNotResetSave":true,"reportContainsNoSavePayload":true,"physicalOfflineRepairTest":"pending"}});
  const clone=v=>v==null?v:JSON.parse(JSON.stringify(v)),fail=m=>{throw new Error(m);};
  class LoadError extends Error{constructor(kind,message,record={}){super(message);this.name='RebornLoadError';this.kind=kind;this.record=record;}}
  function validateContract(raw){const c=raw&&typeof raw==='object'?clone(raw):fail('Load-recovery contract is missing.');if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported load-recovery contract schema.');if(c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Load-recovery contract differs from Build 068.');if(!Array.isArray(c.bundle?.resources)||c.bundle.resources.length!==8)fail('North Berwick bundle inventory differs.');if(c.policy?.automaticRetry!==false||c.policy?.storedProgressOverwrittenOnFailure!==false||c.policy?.userSaveResetOnFailure!==false)fail('Load recovery may not retry silently or overwrite player data.');const ids=new Set();for(const resource of c.bundle.resources){if(!resource.id||!resource.url||ids.has(resource.id)||!Number.isInteger(resource.maximumBytes)||resource.maximumBytes<1024||resource.timeoutMs!==undefined&&(!Number.isInteger(resource.timeoutMs)||resource.timeoutMs<1||resource.timeoutMs>180000))fail('Load resource contract is invalid.');ids.add(resource.id);}return c;}
  const headersObject=headers=>{const out={};try{for(const [k,v] of headers?.entries?.()||[])out[String(k).toLowerCase()]=String(v).slice(0,200);}catch{}return out;};
  function runtimeResourceUrl(value){
    const url=String(value),hashAt=url.indexOf('#'),fragment=hashAt<0?'':url.slice(hashAt),withoutFragment=hashAt<0?url:url.slice(0,hashAt),queryAt=withoutFragment.indexOf('?'),path=queryAt<0?withoutFragment:withoutFragment.slice(0,queryAt),query=new URLSearchParams(queryAt<0?'':withoutFragment.slice(queryAt+1));
    query.set('runtime',RUNTIME);return path+'?'+query.toString()+fragment;
  }
  async function fetchJson(resource,{fetchImpl=globalThis.fetch,signal,timeoutMs=60000,cache='no-cache'}={}){
    const url=runtimeResourceUrl(resource.url);
    if(typeof fetchImpl!=='function')throw new LoadError('network','Fetch is unavailable.',{resource:resource.id,url});
    const started=Date.now(),controller=new AbortController(),onAbort=()=>controller.abort(signal?.reason||'parent-abort');if(signal)signal.addEventListener('abort',onAbort,{once:true});const timer=setTimeout(()=>controller.abort('timeout'),timeoutMs);
    let response,body='';
    try{
      response=await fetchImpl(url,{cache,signal:controller.signal});
      const record={resource:resource.id,url,status:Number(response?.status)||0,ok:!!response?.ok,contentType:String(response?.headers?.get?.('content-type')||''),headers:headersObject(response?.headers),elapsedMs:Date.now()-started,timeoutMs};
      if(!response?.ok)throw new LoadError('http','Resource returned HTTP '+record.status+'.',record);
      try{body=await response.text();}catch(error){const timed=controller.signal.reason==='timeout';throw new LoadError(timed?'timeout':signal?.aborted?'aborted':'network',timed?'Resource timed out while reading its body.':'Resource body could not be read.',{...record,elapsedMs:Date.now()-started,error:String(error?.message||error)});}
      record.elapsedMs=Date.now()-started;const bytes=new TextEncoder().encode(body).byteLength;record.bytes=bytes;
      if(!body.trim())throw new LoadError('empty','Resource body was empty.',record);
      if(bytes>resource.maximumBytes)throw new LoadError('oversize','Resource exceeded its byte limit.',record);
      if(/^\s*</.test(body)||/text\/html/i.test(record.contentType))throw new LoadError('html-instead-of-json','Resource returned HTML instead of JSON.',record);
      try{return {value:JSON.parse(body),record};}catch(error){throw new LoadError('json-parse','Resource JSON could not be parsed.',{...record,error:String(error?.message||error)});}
    }catch(error){
      if(error instanceof LoadError)throw error;
      const timed=controller.signal.reason==='timeout';throw new LoadError(timed?'timeout':signal?.aborted?'aborted':'network',timed?'Resource timed out.':'Resource request failed.',{resource:resource.id,url,elapsedMs:Date.now()-started,error:String(error?.message||error)});
    }finally{clearTimeout(timer);if(signal)signal.removeEventListener('abort',onAbort);}
  }
  function createCoordinator(contract=DEFAULT_CONTRACT,{now=()=>Date.now()}={}){
    const c=validateContract(contract);let generation=0,attempts=0,controller=null,status='idle',lastError=null,lastSuccess=null,records=[];
    function snapshot(){return {schema:'reborn-load-recovery-runtime-v1',runtime:RUNTIME,pass:PASS,build:BUILD,bundle:c.bundle.id,generation,attempts,status,lastError:clone(lastError),lastSuccess:clone(lastSuccess),records:clone(records),automaticRetry:false,savePayloadIncluded:false,physicalOfflineRepairTest:c.acceptance.physicalOfflineRepairTest};}
    async function load({fetchImpl=globalThis.fetch,cache='no-cache',validate}={}){
      if(attempts>=c.policy.maximumAttemptsPerSession)throw new LoadError('validation','Manual retry limit reached.',{attempts});
      attempts++;generation++;const mine=generation;if(controller&&c.policy.abortPreviousAttempt)controller.abort('superseded');controller=new AbortController();status='loading';lastError=null;records=[];const started=now();
      try{
        const pairs=await Promise.all(c.bundle.resources.map(async resource=>{const result=await fetchJson(resource,{fetchImpl,signal:controller.signal,timeoutMs:resource.timeoutMs??c.policy.timeoutMs,cache});records.push(result.record);return [resource.id,result.value];}));
        if(mine!==generation)throw new LoadError('stale','An older load completed after a newer attempt.',{attempt:mine,current:generation});
        const values=Object.fromEntries(pairs);if(typeof validate==='function'){try{await validate(values);}catch(error){throw new LoadError('validation',String(error?.message||error||'Bundle validation failed.'),{attempt:mine});}}
        if(mine!==generation)throw new LoadError('stale','Bundle validation completed after a newer attempt.',{attempt:mine,current:generation});
        status='ready';lastSuccess={attempt:mine,at:now(),elapsedMs:Math.max(0,now()-started),resources:records.map(r=>({resource:r.resource,bytes:r.bytes,status:r.status,contentType:r.contentType}))};return {attempt:mine,values,records:clone(records)};
      }catch(error){const issue=error instanceof LoadError?error:new LoadError('validation',String(error?.message||error));if(issue.kind==='stale'&&c.policy.staleCompletionIgnored){status=mine===generation?'failed':status;throw issue;}if(mine===generation){status=issue.kind==='aborted'?'aborted':'failed';lastError={kind:issue.kind,message:issue.message,record:clone(issue.record),attempt:mine,at:now()};}throw issue;}
    }
    function cancel(){if(controller)controller.abort('cancelled');generation++;status='aborted';}
    function report(){const snap=snapshot();return {schema:'reborn-load-recovery-report-v1',runtime:RUNTIME,pass:PASS,build:BUILD,bundle:snap.bundle,status:snap.status,attempts:snap.attempts,lastError:snap.lastError,lastSuccess:snap.lastSuccess,records:snap.records,policy:{automaticRetry:false,saveReset:false,storedProgressOverwrite:false},savePayloadIncluded:false};}
    return Object.freeze({contract:c,load,cancel,snapshot,report});
  }
  return Object.freeze({DEFAULT_CONTRACT,CONTRACT_SCHEMA,RUNTIME,PASS,BUILD,LoadError,validateContract,fetchJson,createCoordinator});
});
