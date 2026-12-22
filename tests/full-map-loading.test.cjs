'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.resolve(__dirname, '../src/website/play');
const L = require(path.join(base, 'load-recovery.js'));
const source = JSON.parse(fs.readFileSync(path.join(base, 'contracts/load-recovery-contract.json')));
const clone = value => JSON.parse(JSON.stringify(value));
const requestUrl = value => new URL(value, 'https://reborn.tahai.net/play/');
const immediate = value => ({ ok: true, status: 200, headers: new Headers({'content-type':'application/json'}), text: async () => JSON.stringify(value) });
const waitingBody = (signal, ms) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve('{"town":"complete"}'); }, ms);
  const abort = () => { clearTimeout(timer); reject(new Error('aborted')); };
  signal.addEventListener('abort', abort, {once:true});
});
test('live resources allow bounded production transfers with 120 seconds for the world and 60 for small JSON', () => {
  assert.deepEqual(L.DEFAULT_CONTRACT, source);
  const world = source.bundle.resources.find(r => r.id === 'world');
  assert.equal(world.timeoutMs, 120000);
  assert.equal(source.policy.timeoutMs, 60000);
  assert.equal(source.bundle.resources.filter(r => r.timeoutMs !== undefined).length, 1);
  assert.equal(source.policy.automaticRetry, false);
  assert.equal(source.policy.storedProgressOverwrittenOnFailure, false);
});
test('a slow town body can outlast the short contract budget and still commit atomically', async () => {
  const contract = clone(source); contract.policy.timeoutMs = 5;
  contract.bundle.resources[0].timeoutMs = 200;
  const c = L.createCoordinator(contract);
  let validated = false;
  const result = await c.load({fetchImpl: async (url, {signal}) => {
    const response = immediate({ok:true});
    if (requestUrl(url).pathname.endsWith('/world.json')) response.text = () => waitingBody(signal, 35);
    return response;
  }, validate: values => {assert.equal(values.world.town, 'complete'); validated = true;}});
  assert.equal(validated, true); assert.equal(c.snapshot().status, 'ready');
  assert.equal(result.records.find(r => r.resource === 'world').timeoutMs, 200);
});
test('the extended town budget still aborts a stalled response body and keeps the bundle uncommitted', async () => {
  const contract = clone(source); contract.bundle.resources[0].timeoutMs = 15;
  const c = L.createCoordinator(contract);
  await assert.rejects(c.load({fetchImpl: async (url, {signal}) => {
    const response = immediate({ok:true});
    if (requestUrl(url).pathname.endsWith('/world.json')) response.text = () => waitingBody(signal, 200);
    return response;
  }}), error => error.kind === 'timeout' && error.record.resource === 'world');
  assert.equal(c.snapshot().status, 'failed'); assert.equal(c.snapshot().lastSuccess, null);
  assert.equal(c.report().policy.saveReset, false);
});

test('the live town caller requests current runtime JSON instead of the stale unversioned HTTP cache', async () => {
  const calls = [], coordinator = L.createCoordinator(source);
  const currentWorld = {fullMap:true, revision:'current-map'}, staleWorld = {fullMap:false, revision:'old-map'};
  const fetchImpl = async (url, options) => {
    const parsed = requestUrl(url), fresh = parsed.searchParams.get('runtime') === L.RUNTIME && options.cache === 'no-cache';
    calls.push({url, cache:options.cache});
    return immediate(parsed.pathname.endsWith('/world.json') ? (fresh ? currentWorld : staleWorld) : {runtime:fresh ? L.RUNTIME : 'previous-runtime'});
  };
  const game = fs.readFileSync(path.join(base, 'game-runtime.js'), 'utf8');
  const begin = game.indexOf('async function loadNorthBerwick(){'), end = game.indexOf('\nfunction start(', begin);
  assert.ok(begin >= 0 && end > begin);
  let nativeReached = false;
  const save = Object.freeze({retainedProgress:'untouched'});
  const context = vm.createContext({
    loadRecovery:coordinator, fetch:fetchImpl, save, northBerwickWorld:null,
    releaseUpdateState(){}, $:() => ({textContent:''}), console:{warn(){}},
    C:{createNorthBerwickWorld(value){assert.equal(value.fullMap,true); return value;}},
    RebornButtercupFinish:{validateCaptureContract(){},validateInputContract(){}},
    RebornNorthBerwickWorldExpansion:{validateContract(){},validateCaptureContract(){}},
    RebornWorldAtmosphere:{validateContract(){},validateCaptureContract(){}},
    RebornFullMap:{async prepare(world){assert.equal(world.revision,'current-map');nativeReached=true;throw new Error('test stops before gameplay construction');}}
  });
  vm.runInContext(game.slice(begin,end), context);
  await context.loadNorthBerwick();
  assert.equal(nativeReached,true); assert.equal(coordinator.snapshot().status,'ready');
  assert.equal(calls.length,8);
  for(const call of calls){assert.equal(requestUrl(call.url).searchParams.get('runtime'),L.RUNTIME);assert.equal(call.cache,'no-cache');}
  assert.equal(save.retainedProgress,'untouched');
});

test('runtime qualification preserves existing query values and fragments and replaces an old runtime once', async () => {
  const original = 'assets/worlds/north-berwick/world.json?mode=a%2Bb&mode=two&runtime=old&runtime=older#view?near=1';
  const resource = {...source.bundle.resources[0],url:original};
  let actual;
  const result = await L.fetchJson(resource,{fetchImpl:async (url,options)=>{actual=url;assert.equal(options.cache,'no-cache');return immediate({current:true});}});
  const parsed = requestUrl(actual);
  assert.equal(parsed.pathname,'/play/assets/worlds/north-berwick/world.json');
  assert.deepEqual(parsed.searchParams.getAll('mode'),['a+b','two']);
  assert.deepEqual(parsed.searchParams.getAll('runtime'),[L.RUNTIME]);
  assert.equal(parsed.hash,'#view?near=1');
  assert.equal(resource.url,original); assert.equal(result.record.url,actual);
});

test('qualified JSON failures remain manual retries without mutating contracts or save policy', async () => {
  const contract = clone(source), before = JSON.stringify(contract), coordinator = L.createCoordinator(contract), calls = [];
  let unavailable = true;
  const fetchImpl = async (url,options) => {
    calls.push(url);assert.equal(options.cache,'no-cache');assert.equal(requestUrl(url).searchParams.get('runtime'),L.RUNTIME);
    if(unavailable && requestUrl(url).pathname.endsWith('/world.json'))throw new Error('temporarily unavailable');
    return immediate({fullMap:true});
  };
  await assert.rejects(coordinator.load({fetchImpl}),error=>error.kind==='network');
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(calls.length,8); assert.equal(coordinator.snapshot().attempts,1);assert.equal(coordinator.snapshot().lastSuccess,null);
  assert.equal(coordinator.report().policy.automaticRetry,false);assert.equal(coordinator.report().policy.saveReset,false);assert.equal(coordinator.report().policy.storedProgressOverwrite,false);
  unavailable=false;
  const result=await coordinator.load({fetchImpl});
  assert.equal(result.values.world.fullMap,true);assert.equal(calls.length,16);assert.equal(coordinator.snapshot().attempts,2);
  assert.equal(JSON.stringify(contract),before);assert.deepEqual(L.DEFAULT_CONTRACT,source);
});

test('player-flow boots with the current contract when an old unversioned HTTP cache entry exists', async () => {
  const current = JSON.parse(fs.readFileSync(path.join(base,'contracts/player-flow-contract.json'))), old = {...current,runtime:'previous-runtime',build:67,pass:58};
  const calls=[];
  const element=()=>({dataset:{state:'menu'},open:false,append(){},setAttribute(){},addEventListener(){},querySelector(){return element();}});
  const document={readyState:'loading',addEventListener(){},body:element(),head:element(),getElementById(){return null;},querySelector(){return null;},createElement:element};
  const context=vm.createContext({
    document,console,setTimeout,clearTimeout,
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},
    MutationObserver:class{observe(){}},addEventListener(){},dispatchEvent(){},
    REBORN_PLAYER_FLOW_BRIDGE:{snapshot:()=>({state:'menu',hadSave:true,storageAvailable:true,onboarding:{firstRunVersion:1}}),action(){throw new Error('no automatic player action permitted');}},
    fetch:async (url,options)=>{calls.push({url,cache:options.cache});const fresh=requestUrl(url).searchParams.get('runtime')===L.RUNTIME&&options.cache==='no-cache';return{ok:true,status:200,json:async()=>fresh?current:old};}
  });
  vm.runInContext(fs.readFileSync(path.join(base,'player-flow.js'),'utf8'),context);
  const installed=await context.RebornPlayerFlow.bootBrowser();
  assert.equal(installed.snapshot().ready,true);assert.equal(installed.snapshot().runtime,L.RUNTIME);assert.equal(calls.length,1);
  assert.equal(requestUrl(calls[0].url).searchParams.get('runtime'),L.RUNTIME);assert.equal(calls[0].cache,'no-cache');
});
