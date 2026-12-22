(function(root,factory){
  'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RebornOfflineShellClient=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const RUNTIME='0.65.0-full-map-p068',PASS=59,BUILD=68,CLIENT_SCHEMA='reborn-offline-shell-client-v2';
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message);};
  const cleanError=error=>String(error?.message||error||'unknown').slice(0,240);
  async function loadManifest(fetcher,url='shell-manifest.json'){
    if(typeof fetcher!=='function')fail('Offline shell manifest fetch is unavailable.');
    const response=await fetcher(url,{cache:'no-store',redirect:'error'});
    if(!response||response.ok!==true)fail('Offline shell manifest returned HTTP '+Number(response?.status||0)+'.');
    const type=String(response.headers?.get?.('content-type')||'').toLowerCase();
    if(type&&!type.includes('json'))fail('Offline shell manifest returned an unexpected content type.');
    return root.RebornOfflineShell?root.RebornOfflineShell.validateManifest(await response.json()):require('./offline-shell.js').validateManifest(await response.json());
  }
  function chooseWorker(serviceWorker,registration){return serviceWorker?.controller||registration?.active||registration?.waiting||registration?.installing||null;}
  function messageWorker(worker,message,timeoutMs=5000,MessageChannelCtor=root.MessageChannel){
    if(!worker?.postMessage||typeof MessageChannelCtor!=='function')return Promise.reject(new Error('Offline installation worker is unavailable.'));
    return new Promise((resolve,reject)=>{const channel=new MessageChannelCtor();let done=false;const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);try{channel.port1.close();}catch{}fn(value);};const timer=setTimeout(()=>finish(reject,new Error('Offline installation request timed out.')),Math.max(250,Number(timeoutMs)||5000));channel.port1.onmessage=event=>{const data=event?.data||{};if(data.ok===false&&data.error)finish(reject,new Error(data.error));else finish(resolve,data);};worker.postMessage(message,[channel.port2]);});
  }
  function createClient(options={}){
    const shell=options.shell||root.RebornOfflineShell||(typeof require==='function'?require('./offline-shell.js'):null);if(!shell)fail('Offline shell verifier is unavailable.');
    const fetcher=options.fetch||root.fetch?.bind(root),serviceWorker=options.serviceWorker||root.navigator?.serviceWorker||null,manifestUrl=options.manifestUrl||'shell-manifest.json',timeoutMs=Math.max(250,Number(options.timeoutMs)||5000);
    let manifest=null,registration=options.registration||null,state='idle',last=null,checks=0,repairs=0,failures=0,generationState=null,rollbacks=0,cacheClears=0,installError=null;
    const listeners=new Set();
    const emit=()=>{const value=snapshot();for(const listener of listeners){try{listener(value);}catch{}}return value;};
    const set=(next,detail=null)=>{state=next;last=detail?clone(detail):last;if(detail?.generations)generationState=clone(detail);return emit();};
    serviceWorker?.addEventListener?.('message',event=>{if(event.data?.type!=='REBORN_SHELL_INSTALL_FAILED')return;installError=cleanError(event.data.error||'Offline installation failed. Check again when ready.');failures++;set('unavailable',{ok:false,phase:'install',error:installError,scope:String(event.data.scope||'').slice(0,240),saveMutation:false});});
    async function ready(){
      if(registration)return registration;
      if(!serviceWorker?.ready)return null;
      registration=await new Promise((resolve,reject)=>{let done=false;const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);fn(value);};const timer=setTimeout(()=>finish(reject,new Error(installError||'Offline installation is not ready yet. Check again after it finishes.')),timeoutMs);Promise.resolve(serviceWorker.ready).then(value=>finish(resolve,value),error=>finish(reject,error));});
      installError=null;return registration;
    }
    async function request(type,payload={}){const reg=await ready(),worker=chooseWorker(serviceWorker,reg);return messageWorker(worker,{type,runtime:RUNTIME,...payload},timeoutMs,options.MessageChannel||root.MessageChannel);}
    async function initialize(){state='loading';emit();try{manifest=await loadManifest(fetcher,manifestUrl);const value=await check().catch(error=>({ok:false,state:'unavailable',error:cleanError(error)}));if(value.ok===false&&value.state==='unavailable')set('unavailable',value);return snapshot();}catch(error){failures++;return set('unavailable',{ok:false,error:cleanError(error)});}}
    async function check(){if(!manifest)manifest=await loadManifest(fetcher,manifestUrl);set('checking');try{const result=await request('REBORN_SHELL_STATUS',{generation:manifest.generation});checks++;return set(result.ok===false?'degraded':'ready',result);}catch(error){failures++;throw Object.assign(new Error(cleanError(error)),{snapshot:set('unavailable',{ok:false,state:'unavailable',error:cleanError(error)})});}}
    async function repair(){if(!manifest)manifest=await loadManifest(fetcher,manifestUrl);set('repairing');try{const result=await request('REBORN_REPAIR_SHELL',{generation:manifest.generation,explicit:true});repairs+=Number(result.repaired||0);if(result.ok===false)failures++;return set(result.ok===false?'degraded':'ready',result);}catch(error){failures++;return set('degraded',{ok:false,error:cleanError(error),saveMutation:false});}}
    async function activateIfIdle(){try{const result=await request('REBORN_ACTIVATE_IF_IDLE',{generation:manifest?.generation||null,explicit:true});return set(result.ok===false?'degraded':'ready',result);}catch(error){failures++;return {ok:false,error:cleanError(error),saveMutation:false};}}
    async function generations(){try{const result=await request('REBORN_SHELL_GENERATIONS',{explicit:true});generationState=clone(result);return set(result.ok===false?'degraded':state==='unavailable'?'unavailable':'ready',result);}catch(error){failures++;return set('degraded',{ok:false,error:cleanError(error),generations:[],saveMutation:false});}}
    async function rollback(target=null){set('switching-generation');try{const result=await request('REBORN_ROLLBACK_SHELL',{explicit:true,target:target||null});if(result.ok)rollbacks++;else failures++;generationState=clone(result);return set(result.ok?'rollback-ready':'degraded',result);}catch(error){failures++;return set('degraded',{ok:false,error:cleanError(error),saveMutation:false});}}
    async function returnCurrent(){set('switching-generation');try{const result=await request('REBORN_RETURN_CURRENT',{explicit:true,generation:manifest?.generation||null});if(result.ok)rollbacks++;else failures++;generationState=clone(result);return set(result.ok?'ready':'degraded',result);}catch(error){failures++;return set('degraded',{ok:false,error:cleanError(error),saveMutation:false});}}
    async function clearOffline(){set('clearing');try{const result=await request('REBORN_CLEAR_OFFLINE_CACHES',{explicit:true});if(result.ok)cacheClears++;else failures++;generationState=clone(result);return set(result.ok?'idle':'degraded',result);}catch(error){failures++;return set('degraded',{ok:false,error:cleanError(error),saveMutation:false});}}
    function snapshot(){return {schema:CLIENT_SCHEMA,runtime:RUNTIME,pass:PASS,build:BUILD,state,manifest:manifest?{schema:manifest.schema,generation:manifest.generation,cacheName:manifest.cacheName,assetCount:manifest.assets.length,totalBytes:manifest.assets.reduce((n,a)=>n+a.bytes,0)}:null,checks,repairs,rollbacks,cacheClears,failures,last:clone(last),generations:clone(generationState),serviceWorkerAvailable:!!serviceWorker,saveMutation:false,networkUpload:false};}
    return Object.freeze({initialize,check,repair,activateIfIdle,generations,rollback,returnCurrent,clearOffline,snapshot,subscribe(listener){if(typeof listener==='function')listeners.add(listener);return ()=>listeners.delete(listener);},get manifest(){return clone(manifest);}});
  }
  return Object.freeze({CLIENT_SCHEMA,RUNTIME,PASS,BUILD,loadManifest,chooseWorker,messageWorker,createClient});
});
