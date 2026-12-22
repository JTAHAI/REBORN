/* Behavioral checks of the browser update handshake and offline readiness. */
const runTest=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const PLAY=path.resolve(__dirname,'../src/website/play');
const read=name=>fs.readFileSync(path.join(PLAY,name),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const results=[];
const test=(name,body)=>runTest(name,async()=>{try{await body();results.push({name,status:'passed'});}catch(error){results.push({name,status:'failed',error:String(error.message||error)});throw error;}});
runTest.after(()=>{const evidence=path.resolve(__dirname,'../evidence');fs.mkdirSync(evidence,{recursive:true});const report={schema:'reborn-full-map-update-tests-v1',runtime:JSON.parse(read('release.json')).runtime,status:results.every(r=>r.status==='passed')?'passed':'failed',passed:results.filter(r=>r.status==='passed').length,total:results.length,files:['release-client.js','offline-shell-client.js','sw.js'].map(file=>({file,sha256:crypto.createHash('sha256').update(read(file)).digest('hex')})),tests:results,scope:'Behavioral VM checks with mocked browser events, readiness, and service-worker clients; no live browser installation claim.'};fs.writeFileSync(path.join(evidence,'full-map-update.json'),JSON.stringify(report,null,2)+'\n');});
class Target{
 constructor(){this.listeners=new Map();}
 addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,[]);this.listeners.get(type).push(fn);}
 dispatchEvent(event){for(const fn of this.listeners.get(event.type)||[])fn(event);return true;}
}
class Element extends Target{
 constructor(tag){super();this.tag=tag;this.style={};this.children=[];this.hidden=false;this.disabled=false;this.textContent='';}
 setAttribute(){}
 append(...children){this.children.push(...children);}
}
async function releaseHarness({safe=true,scene='pause',idleOnActivation=false}={}){
 const win=new Target(),serviceWorker=new Target(),body=new Element('body'),messages=[],idleReplies=[];
 let saves=0,reloads=0,throwSend=false;
 const waiting={postMessage(message){if(throwSend)throw new Error('Worker disappeared');messages.push(plain(message));if(idleOnActivation){assert.ok(messages.length<3,'idle checks recursively activated the worker');serviceWorker.dispatchEvent({type:'message',data:{type:'REBORN_CHECK_IDLE'},ports:[{postMessage:value=>idleReplies.push(plain(value))}]});}}};
 const registration=new Target();Object.assign(registration,{waiting,installing:new Target(),update:async()=>{}});
 serviceWorker.register=async()=>registration;
 win.isSecureContext=true;win.REBORN={snapshot:()=>({appState:scene,release:{safeToUpdate:safe}})};
 win.addEventListener('reborn-request-safe-update',()=>{if(safe)saves++;win.dispatchEvent({type:'reborn-safe-update-answer',detail:{safe}});});
 const context=vm.createContext({window:win,navigator:{serviceWorker},location:{protocol:'https:',reload(){reloads++;}},document:{body,createElement:tag=>new Element(tag)},Event:class{constructor(type){this.type=type;}},setTimeout,console:{warn(){}}});
 vm.runInContext(read('release-client.js'),context);await tick();
 const box=body.children[0],button=box.children[1];
 return{win,serviceWorker,registration,button,box,messages,idleReplies,get saves(){return saves;},get reloads(){return reloads;},set safe(value){safe=value;},set scene(value){scene=value;},set throwSend(value){throwSend=value;},click(){button.dispatchEvent({type:'click'});},message(data){serviceWorker.dispatchEvent({type:'message',data,ports:[]});},controller(){serviceWorker.dispatchEvent({type:'controllerchange'});}};
}

test('one user approval sends exactly one explicit activation and permits one safe reload',async()=>{
 const h=await releaseHarness();h.click();h.click();h.win.dispatchEvent({type:'reborn-safe-update-answer',detail:{safe:true}});
 assert.deepEqual(h.messages,[{type:'REBORN_ACTIVATE',explicit:true}]);assert.equal(h.saves,1);assert.equal(h.button.disabled,true);
 h.controller();h.controller();assert.equal(h.reloads,1);
});
test('the worker idle check saves safely without recursively requesting activation',async()=>{
 const h=await releaseHarness({idleOnActivation:true});h.click();
 assert.equal(h.messages.length,1);assert.equal(h.saves,2);assert.deepEqual(h.idleReplies,[{safe:true}]);h.controller();assert.equal(h.reloads,1);
});
test('busy and failed activation reset consent and require a fresh click',async()=>{
 const h=await releaseHarness();h.click();h.message({type:'REBORN_UPDATE_BUSY'});h.controller();assert.equal(h.reloads,0);assert.equal(h.button.disabled,false);
 h.click();assert.equal(h.messages.length,2);h.message({type:'REBORN_UPDATE_FAILED',error:'Not ready'});h.controller();assert.equal(h.reloads,0);assert.equal(h.button.disabled,false);
 h.click();assert.equal(h.messages.length,3);h.controller();assert.equal(h.reloads,1);
});
test('an unsafe driving tab never activates or reloads from discovery or idle requests',async()=>{
 const h=await releaseHarness({safe:false,scene:'play'});h.registration.dispatchEvent({type:'updatefound'});h.click();h.win.dispatchEvent({type:'reborn-safe-update-answer',detail:{safe:true}});
 const replies=[];h.serviceWorker.dispatchEvent({type:'message',data:{type:'REBORN_CHECK_IDLE'},ports:[{postMessage:value=>replies.push(plain(value))}]});h.controller();
 assert.equal(h.messages.length,0);assert.equal(h.saves,0);assert.equal(h.reloads,0);assert.equal(h.box.hidden,true);assert.deepEqual(replies,[{safe:false}]);
});
test('becoming unsafe after approval cancels reload and a failed post can be retried',async()=>{
 const h=await releaseHarness();h.click();h.safe=false;h.controller();h.safe=true;h.controller();assert.equal(h.reloads,0);
 const failed=await releaseHarness();failed.throwSend=true;failed.click();assert.equal(failed.button.disabled,false);failed.throwSend=false;failed.click();assert.equal(failed.messages.length,1);failed.controller();assert.equal(failed.reloads,1);
});

function workerHarness({networkError=null,idle=true,skipError=null}={}){
 const listeners=new Map(),messages=[],outside=[],scope='https://reborn.test/play/';let skips=0;
 const peer=(url,output)=>({url,id:url,postMessage(message,ports){output.push(plain(message));if(message.type==='REBORN_CHECK_IDLE')ports[0].postMessage({safe:idle});}});
 const peers=[peer(scope,messages),peer('https://reborn.test/elsewhere/',outside),peer('https://other.test/play/',outside)];
 class Channel{constructor(){this.port1={onmessage:null,close(){}};this.port2={postMessage:value=>this.port1.onmessage?.({data:value})};}}
 const self={registration:{scope},clients:{matchAll:async()=>peers},addEventListener:(type,fn)=>listeners.set(type,fn),skipWaiting:async()=>{if(skipError)throw skipError;skips++;}};
 const context=vm.createContext({self,URL,Request,Response,MessageChannel:Channel,setTimeout,clearTimeout,importScripts(){},RebornOfflineShell:{RUNTIME:'test'},fetch:async()=>{throw networkError||new Error('Unexpected network access');},caches:{keys:async()=>[],open:async()=>{throw new Error('Unexpected cache mutation');}}});
 vm.runInContext(read('sw.js'),context);
 return{messages,outside,get skips(){return skips;},install(){let work;listeners.get('install')({waitUntil:value=>{work=value;}});return work;},activate(data){let work;listeners.get('message')({data,source:peers[0],waitUntil:value=>{work=value;}});return work;}};
}
test('install failure reports the bounded original error only to same-scope clients and still rejects',async()=>{
 const error=new Error('Probe install failure '+'.'.repeat(400)),h=workerHarness({networkError:error});await assert.rejects(h.install(),e=>e.message===error.message);
 assert.equal(h.messages.length,1);assert.equal(h.outside.length,0);assert.equal(h.skips,0);const message=h.messages[0];assert.equal(message.type,'REBORN_SHELL_INSTALL_FAILED');assert.equal(message.error.length,240);assert.ok(message.error.startsWith('Probe install failure'));assert.equal(message.scope,'https://reborn.test/play/');assert.equal(message.saveMutation,false);
});
test('the real worker requires explicit consent, retains all-tab idle checks, and reports activation failure',async()=>{
 const noConsent=workerHarness();await noConsent.activate({type:'REBORN_ACTIVATE'});assert.equal(noConsent.skips,0);assert.ok(noConsent.messages.some(m=>m.type==='REBORN_UPDATE_BUSY'));
 const active=workerHarness();await active.activate({type:'REBORN_ACTIVATE',explicit:true});assert.equal(active.skips,1);assert.ok(active.messages.some(m=>m.type==='REBORN_CHECK_IDLE'));
 const busy=workerHarness({idle:false});await busy.activate({type:'REBORN_ACTIVATE',explicit:true});assert.equal(busy.skips,0);assert.ok(busy.messages.some(m=>m.type==='REBORN_UPDATE_BUSY'));
 const failed=workerHarness({skipError:new Error('Activation probe failed')});await failed.activate({type:'REBORN_ACTIVATE',explicit:true});assert.equal(failed.skips,0);assert.ok(failed.messages.some(m=>m.type==='REBORN_UPDATE_FAILED'&&m.error==='Activation probe failed'));
});

function offlineHarness(){
 let resolveReady;const serviceWorker=new Target();serviceWorker.ready=new Promise(resolve=>{resolveReady=resolve;});
 const timers=new Map();let serial=0,cleared=0,requests=0;
 const setTimer=(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},clearTimer=id=>{cleared++;timers.delete(id);};
 class Channel{constructor(){this.port1={onmessage:null,close(){}};this.port2={postMessage:value=>this.port1.onmessage?.({data:value})};}}
 const manifest={schema:'fixture',generation:'fixture',cacheName:'fixture',assets:[]},shell={validateManifest:value=>value};
 const context=vm.createContext({setTimeout:setTimer,clearTimeout:clearTimer,RebornOfflineShell:shell,MessageChannel:Channel});vm.runInContext(read('offline-shell-client.js'),context);
 const client=context.RebornOfflineShellClient.createClient({shell,serviceWorker,timeoutMs:250,MessageChannel:Channel,fetch:async()=>({ok:true,headers:{get:()=> 'application/json'},json:async()=>manifest})});
 const registration={active:{postMessage(message,ports){requests++;ports[0].postMessage({ok:true,generation:'fixture',valid:0,missing:0,invalid:0});}}};
 return{client,serviceWorker,timers,get cleared(){return cleared;},get requests(){return requests;},resolve(){resolveReady(registration);},timeout(){for(const {fn}of [...timers.values()])fn();}};
}
test('offline readiness uses the injected bound, clears timers, and can succeed on a later explicit check',async()=>{
 const h=offlineHarness(),first=h.client.check();await tick();assert.equal(h.timers.size,1);assert.equal([...h.timers.values()][0].ms,250);h.timeout();await assert.rejects(first,/not ready yet.*Check again/);
 assert.equal(h.timers.size,0);assert.equal(h.client.snapshot().state,'unavailable');assert.equal(h.requests,0);h.resolve();await h.client.check();assert.equal(h.client.snapshot().state,'ready');assert.equal(h.requests,1);assert.equal(h.timers.size,0);assert.ok(h.cleared>=3);
});
test('install-error notifications reach existing subscribers and initialization has only one readiness wait',async()=>{
 const h=offlineHarness(),seen=[];h.client.subscribe(value=>seen.push(plain(value)));const initializing=h.client.initialize();await tick();h.serviceWorker.dispatchEvent({type:'message',data:{type:'REBORN_SHELL_INSTALL_FAILED',scope:'https://reborn.test/play/',error:'Invalid terrain response '+'.'.repeat(400)}});
 assert.equal(seen.at(-1).state,'unavailable');assert.equal(seen.at(-1).last.phase,'install');assert.equal(seen.at(-1).last.error.length,240);assert.equal(seen.at(-1).saveMutation,false);assert.equal(seen.at(-1).networkUpload,false);h.timeout();await initializing;
 assert.equal(h.timers.size,0);assert.equal(h.requests,0);assert.ok(h.client.snapshot().last.error.startsWith('Invalid terrain response'));
});
