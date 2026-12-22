'use strict';

const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const workspace = path.resolve(__dirname, '..');
const site = path.join(workspace, 'src/website');
const play = path.join(site, 'play');
const contract = JSON.parse(fs.readFileSync(path.join(play, 'contracts/source-boundaries-contract.json'), 'utf8'));
const release = JSON.parse(fs.readFileSync(path.join(site, 'release.json'), 'utf8'));
const status = JSON.parse(fs.readFileSync(path.join(workspace, 'GA_STATUS.json'), 'utf8'));
const shell = JSON.parse(fs.readFileSync(path.join(play, 'shell-manifest.json'), 'utf8'));
const helper = fs.readFileSync(path.join(play, 'source-boundaries.js'), 'utf8');
const sourcePage = fs.readFileSync(path.join(site, 'source-boundaries/index.html'), 'utf8');
const sourcePageManifest = JSON.parse(fs.readFileSync(path.join(site, 'source-boundaries/source-boundaries-manifest.json'), 'utf8'));
const {html, scripts, productionSource, order} = require('./production-source.cjs').load(play);
const expectedFiles = ['core-simulation.js','story-runtime.js','world-scene.js','vehicle-runtime.js','scene-dressing.js','reflection-capture.js','renderer-runtime.js','input-runtime.js','audio-runtime.js','game-runtime.js'];
const expectedOldHashes = {
  'core-simulation.js':'ae66f4485591ec4e5490e5f0398ca3b4030047fa3a249b4c5b60aef981bf4cba',
  'story-runtime.js':'e55f9fc5b42b4ce6ef40b5420d3a8f3f1a04c9af0b5c169f04ec514ab354d938',
  'world-scene.js':'c9c408e77456896c99d6ec9de59d295b37638e4a62309098054bad0bd6d9917f',
  'vehicle-runtime.js':'d553981830ce9b9a3626f5901e4d06e5bf1e925429e8d639e08869f306dc6f5c',
  'scene-dressing.js':'68ba49ea338632e41f036d4d19c7df51c29449689387a7722e17201eaae13872',
  'reflection-capture.js':'a65e410824c0ffd3fd2a85f4648ca82534709208009f34dfca5d12c7cb142f1a',
  'renderer-runtime.js':'6cff5155959b3f400c75a5f7ec2e78424dc136cd82bbf31d4f4a7f9d43884f39',
  'input-runtime.js':'618c61849860ab7598da2005f93804c191dcf50601121c9abe6daf241a48a53f',
  'audio-runtime.js':'b249df9a32609b88cc2d9fc1cde86b888790f153e994428b28a1b92fefb039d1',
  'game-runtime.js':'b51195bfbccd4466e2b786b1515b6ef71ef0c63e73fa606f5b35cef3d49b9e76',
};
const expectedOldBytes = [175983,9231,46421,43552,5157,3050,81593,6435,14089,290483];
const tests=[];
function test(name,fn){tests.push({name,fn});}
function shaFile(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
function nonEmptyInline(source){const pattern=/<script([^>]*)>([\s\S]*?)<\/script>/gi;let m,count=0;while((m=pattern.exec(source))){if(!/\bsrc\s*=/.test(m[1]||'')&&!/type\s*=\s*["']application\/ld\+json/.test(m[1]||'')&&(m[2]||'').trim())count++;}return count;}

// 1
test('A05 contract remains current while preserving the exact Pass 53 extraction history',()=>{assert.equal(contract.schema,'reborn-source-boundaries-contract-v1');assert.equal(contract.runtime,'0.64.0-world-atmosphere-p067');assert.equal(contract.pass,58);assert.equal(contract.build,67);assert.equal(contract.workOrder,'A05');assert.equal(contract.status,'engineering-complete');assert.equal(contract.entry.build62Sha256,'528423df6e9d639173513d5c516f6bfec5446a4cd4b80b952fc51c88d0495205');});
// 2
test('A05 source baseline is the exact Pass 52 package',()=>{assert.deepEqual(contract.sourceBaseline,{runtime:'0.58.0-completion-hosting-p061',pass:52,build:61,playIndexSha256:'22d0b782266315a5c2d519bb8e15577e51281be074c689554f559f14c419b2a1',fullWebsiteSha256:'24c985ce50ba8b627cf546ea52e32350b124e0ae1f8fc805c5b8fcece9a83e6a'});});
// 3
test('A05 policy is behavior-preserving and rejects rewrite claims',()=>{assert.equal(contract.policy.behaviorPreservingExtraction,true);assert.equal(contract.policy.engineRewrite,false);assert.equal(contract.policy.frameworkIntroduced,false);assert.equal(contract.policy.bundlerRequired,false);assert.equal(contract.policy.networkBehaviorAdded,false);assert.equal(contract.policy.storageBehaviorAdded,false);});
// 4
test('A05 covers every required logical runtime boundary',()=>{assert.deepEqual(contract.logicalBoundaries,['Core','Story','Renderer','Vehicle','Input','Audio','Application']);});
// 5
test('A05 lists ten external modules in exact original order',()=>{assert.equal(contract.moduleCount,10);assert.deepEqual(contract.modules.map(row=>row.file),expectedFiles);assert.deepEqual(contract.modules.map(row=>row.order),[1,2,3,4,5,6,7,8,9,10]);});
// 6
test('A05 module IDs, files and orders are unique',()=>{assert.equal(new Set(contract.modules.map(row=>row.id)).size,10);assert.equal(new Set(contract.modules.map(row=>row.file)).size,10);assert.equal(new Set(contract.modules.map(row=>row.order)).size,10);});
// 7
test('A05 contract pins every exact Pass 52 inline hash and byte count',()=>{contract.modules.forEach((row,index)=>{assert.equal(row.pass52InlineSha256,expectedOldHashes[row.file],row.file);assert.equal(row.pass52InlineBytes,expectedOldBytes[index],row.file);});});
// 8
test('A05 contract pins every current module hash and byte count',()=>{for(const row of contract.modules){const file=path.join(play,row.file);assert.equal(fs.statSync(file).size,row.currentModuleBytes,row.file);assert.equal(shaFile(file),row.currentModuleSha256,row.file);assert.equal(row.currentModuleBytes,row.build66ModuleBytes,row.file);assert.equal(row.currentModuleSha256,row.build66ModuleSha256,row.file);}});
// 9
test('A05 entry loads all ten modules as adjacent synchronous classic scripts',()=>{const start=order(expectedFiles[0]);assert.ok(start>=0);expectedFiles.forEach((file,index)=>assert.equal(order(file),start+index,file));});
// 10
test('A05 extracted script tags carry no async defer or module attributes',()=>{for(const file of expectedFiles){const escaped=file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const match=html.match(new RegExp(`<script([^>]*)src=["']\\./${escaped}\\?v=f58atmosphere67["']([^>]*)><\\/script>`));assert.ok(match,file);const attrs=(match[1]||'')+(match[2]||'');assert.doesNotMatch(attrs,/\basync\b|\bdefer\b|type\s*=\s*["']module["']/i,file);}});
// 11
test('source-boundary diagnostic loads immediately before core startup',()=>{assert.equal(order('source-boundaries.js')+1,order('core-simulation.js'));});
// 12
test('game entry contains zero non-empty inline runtime scripts',()=>{assert.equal(nonEmptyInline(html),0);assert.equal(contract.entry.nonEmptyInlineRuntimeScripts,0);});
// 13
test('game entry is reduced by more than 650 KB and remains below 200 KB',()=>{assert.equal(contract.entry.pass52Bytes,836833);assert.ok(contract.entry.pass52Bytes-contract.entry.currentBytes>650000);assert.ok(contract.entry.currentBytes<200000);assert.equal(fs.statSync(path.join(play,'index.html')).size,contract.entry.currentBytes);assert.equal(contract.entry.currentBytes,contract.entry.build66Bytes);assert.equal(contract.entry.currentSha256,contract.entry.build66Sha256);});
// 14
test('former inline runtime declarations are absent from the HTML entry',()=>{for(const marker of ['/* 99½ REBORN — simulation.','/* Story / campaign */','class Graphics extends Renderer'])assert.equal(html.includes(marker),false,marker);});
// 15
test('extracted modules retain representative production code markers',()=>{const markers={'core-simulation.js':'class Simulation','story-runtime.js':'RebornStory','world-scene.js':'RebornRenderer','vehicle-runtime.js':'RebornVehicle','scene-dressing.js':'RebornArt','reflection-capture.js':'RebornReflections','renderer-runtime.js':'R.Graphics={M,SCENE_VS','input-runtime.js':'RebornInput','audio-runtime.js':'RebornAudio','game-runtime.js':'const C=RebornCore,S=RebornStory'};for(const [file,marker] of Object.entries(markers))assert.ok(fs.readFileSync(path.join(play,file),'utf8').includes(marker),`${file}:${marker}`);});
// 16
test('every extracted module passes the Node syntax parser',()=>{for(const file of expectedFiles)childProcess.execFileSync(process.execPath,['--check',path.join(play,file)],{stdio:'pipe'});});
// 17
test('source-boundary diagnostic adds no network or storage behavior',()=>{assert.equal(/fetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|caches\./.test(helper),false);});
// 18
test('source-boundary diagnostic exposes exact runtime identity and all expected global checks',()=>{for(const token of ["RUNTIME='0.64.0-world-atmosphere-p067'",'PASS=58','BUILD=67','allLoaded:Object.values(loaded).every(Boolean)','inlineRuntimeScripts'])assert.ok(helper.includes(token),token);for(const row of contract.modules)for(const global of row.expectedGlobals)assert.ok(helper.includes(global.split('.').pop()),`${row.file}:${global}`);});
// 19
test('release metadata marks A05 engineering-complete',()=>{assert.equal(release.runtimeContracts.sourceBoundaries.status,'engineering-complete');assert.equal(release.runtimeContracts.sourceExtraction.status,'engineering-complete');assert.equal(release.workOrderStatus.A05,'engineering-complete-core-story-renderer-vehicle-input-audio-and-application-source-boundaries-externalized');});
// 20
test('GA status keeps A05 closed without retaining it as advanced',()=>{assert.ok(status.completedWorkOrders.includes('A05'));assert.deepEqual(status.completedThisPass,['D07']);assert.equal(status.advancedWorkOrders.includes('A05'),false);});
// 21
test('owner and physical-device gates remain explicitly open',()=>{for(const id of ['C06','D04','E03','E04']){assert.equal(status.humanAndDeviceGates[id],'pending');assert.equal(status.completedWorkOrders.includes(id),false);}});
// 22
test('source-boundary proof page is current and links the contract',()=>{assert.ok(sourcePage.includes('PASS 53 · BUILD 067 · A05'));assert.ok(sourcePage.includes('/play/contracts/source-boundaries-contract.json'));assert.ok(sourcePage.includes('behavior-preserving extraction'));});
// 23
test('source-boundary page manifest is machine-readable and honest',()=>{assert.equal(sourcePageManifest.schema,'reborn-source-boundaries-page-v1');assert.equal(sourcePageManifest.runtime,contract.runtime);assert.equal(sourcePageManifest.moduleCount,10);assert.equal(sourcePageManifest.nonEmptyInlineRuntimeScripts,0);assert.equal(sourcePageManifest.engineRewrite,false);assert.equal(sourcePageManifest.ownerApproval,false);assert.equal(sourcePageManifest.physicalDeviceApproval,false);});
// 24
test('complete offline shell inventories every extracted module and contract',()=>{const assets=new Set(shell.assets.map(row=>row.path));for(const file of [...expectedFiles,'source-boundaries.js','contracts/source-boundaries-contract.json'])assert.ok(assets.has(file),file);});
// 25
test('checked-in extraction tool owns the exact ten-file mapping',()=>{const source=fs.readFileSync(path.join(workspace,'tools/extract_runtime_modules.py'),'utf8');for(const file of expectedFiles)assert.ok(source.includes(file),file);assert.ok(source.includes('Non-empty inline scripts remain after extraction'));});
// 26
test('current runtime identity resides in authoritative core and application modules',()=>{assert.ok(fs.readFileSync(path.join(play,'core-simulation.js'),'utf8').includes("const VERSION = '0.64.0-world-atmosphere-p067';"));assert.ok(fs.readFileSync(path.join(play,'game-runtime.js'),'utf8').includes('version:C.VERSION'));});
// 27
test('extracted module files do not contain HTML script wrappers',()=>{for(const file of expectedFiles){const source=fs.readFileSync(path.join(play,file),'utf8');assert.equal(/<script|<\/script>/i.test(source),false,file);}});
// 28
test('principal boundary declarations are singly owned after extraction',()=>{const joined=expectedFiles.map(file=>fs.readFileSync(path.join(play,file),'utf8'));const ownership=[['const VERSION =',0],['root.RebornStory = api',1],['R.Graphics={M,SCENE_VS',6],['root.RebornInput=Input',7],['root.RebornAudio=AudioEngine',8]];for(const [marker,index] of ownership){const owners=joined.map((source,i)=>source.includes(marker)?i:-1).filter(i=>i>=0);assert.deepEqual(owners,[index],marker);}});
// 29
test('diagnostic file hash is pinned by the source-boundary contract',()=>{assert.equal(contract.diagnostic.file,'source-boundaries.js');assert.equal(contract.diagnostic.sha256,shaFile(path.join(play,'source-boundaries.js')));assert.equal(contract.diagnostic.global,'REBORN_SOURCE_BOUNDARIES');assert.equal(contract.diagnostic.allLoadedRequired,true);});
// 30
test('production-source reader sees all extracted modules and the post-runtime helpers',()=>{for(const file of expectedFiles)assert.ok(scripts.some(row=>row.file===file),file);assert.ok(order('game-runtime.js')<order('player-flow.js'));assert.ok(productionSource.includes('window.REBORN_PLAYER_FLOW_BRIDGE=Object.freeze'));});

(async()=>{
  let passed=0,failed=0;const checks=[];
  for(const item of tests){try{await item.fn();passed++;checks.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;checks.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}
  const report={schema:'reborn-pass53-systems-evidence-v1',runtime:contract.runtime,pass:58,build:67,summary:{passed,failed,total:tests.length},claims:{A05:'engineering-complete-behavior-preserving-source-boundaries',ownerApproval:false,physicalDeviceApproval:false,rc:false,ga:false},checks};
  const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass53-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(`SUMMARY ${passed}/${tests.length} Pass 53 system tests passed`);if(failed)process.exitCode=1;
})();
