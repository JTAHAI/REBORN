'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workspace=path.resolve(__dirname,'..');
const play=path.join(workspace,'src/website/play');
const core=require(path.join(play,'core-simulation.js'));
const presentation=require(path.join(play,'north-berwick-presentation.js'));
const contract=JSON.parse(fs.readFileSync(path.join(play,'contracts/north-berwick-presentation-contract.json'),'utf8'));
const routeContract=JSON.parse(fs.readFileSync(path.join(play,'contracts/north-berwick-route-captures.json'),'utf8'));
const rawWorld=JSON.parse(fs.readFileSync(path.join(play,'assets/worlds/north-berwick/world.json'),'utf8'));
const world=core.createNorthBerwickWorld(rawWorld);
const rich=presentation.summary(world,'richDesktop');
const mobile=presentation.summary(world,'lowerMobile');
const richProps=presentation.props(world,'richDesktop');
const mobileProps=presentation.props(world,'lowerMobile');
const tests=[];const test=(name,fn)=>tests.push({name,fn});
const clusterIds=['mill','market','commercial','rural','downtown'];
const captureIds=['slice-town-mill','slice-neighborhood-market','slice-commercial-hannaford','slice-rural-riverside','slice-return-downtown'];
const allowedMeshes=new Set(['box','cylinder','cone','wedge','gableRoof','hipRoof']);
const allowedMaterials=new Set(['standard','brick','metal','glass','lamp','rubber','water']);
// 1
test('Pass 55 presentation contract identity is exact',()=>assert.deepEqual([contract.runtime,contract.pass,contract.build],['0.64.0-world-atmosphere-p067',58,67]));
// 2
test('presentation and route identities are exact',()=>assert.deepEqual([contract.schema,contract.id,contract.routeContractId],[presentation.SCHEMA,presentation.CONTRACT_ID,presentation.ROUTE_ID]));
// 3
test('five presentation clusters are declared in route order',()=>assert.deepEqual(contract.clusters.map(x=>x.id),clusterIds));
// 4
test('five frozen capture ids remain exact',()=>assert.deepEqual(contract.clusters.map(x=>x.captureId),captureIds));
// 5
test('presentation contract makes no survey, scan or owner-reference replacement claim',()=>assert.deepEqual([contract.truthfulness.surveyClaim,contract.truthfulness.scanAssetClaim,contract.truthfulness.ownerReferenceReplacement],[false,false,false]));
// 6
test('owner and vertical-slice approvals remain pending',()=>assert.deepEqual([contract.approval.ownerVisualApproval,contract.approval.d04OwnerAcceptance,contract.approval.d05WorldExpansion],['pending','pending','pending']));
// 7
test('physical desktop and mobile evidence remain pending',()=>assert.deepEqual([contract.approval.physicalDesktopEvidence,contract.approval.physicalMobileEvidence],['pending','pending']));
// 8
test('production contract validator accepts exact contract',()=>assert.equal(presentation.validateContract(contract,world).ok,true));
// 9
test('rich desktop contains at least one thousand authored props',()=>assert.ok(rich.props>=1000,rich));
// 10
test('lower mobile retains at least two hundred protected props',()=>assert.ok(mobile.props>=200,mobile));
// 11
test('rich desktop meaningfully exceeds lower-mobile secondary detail',()=>assert.ok(rich.props>mobile.props*3,`${rich.props} versus ${mobile.props}`));
// 12
test('lower mobile preserves every route-critical authored object',()=>assert.equal(mobile.routeCritical,rich.routeCritical));
// 13
test('rich desktop covers every landmark cluster and corridor',()=>assert.deepEqual(Object.keys(rich.clusters).sort(),[...clusterIds,'corridor'].sort()));
// 14
test('lower mobile covers every landmark cluster and corridor',()=>assert.deepEqual(Object.keys(mobile.clusters).sort(),[...clusterIds,'corridor'].sort()));
// 15
test('rich landmark clusters exceed bounded minimums',()=>{for(const [id,min] of Object.entries({mill:180,market:55,commercial:250,rural:110,downtown:95}))assert.ok(rich.clusters[id]>=min,`${id}: ${rich.clusters[id]}`);});
// 16
test('lower-mobile landmark clusters preserve bounded visual identity',()=>{for(const [id,min] of Object.entries({mill:100,market:20,commercial:15,rural:20,downtown:45}))assert.ok(mobile.clusters[id]>=min,`${id}: ${mobile.clusters[id]}`);});
// 17
test('rich presentation ids are unique',()=>assert.equal(new Set(richProps.map(x=>x.id)).size,richProps.length));
// 18
test('lower-mobile props are a strict subset of rich props',()=>{const ids=new Set(richProps.map(x=>x.id));assert.ok(mobileProps.every(x=>ids.has(x.id)));assert.ok(mobileProps.length<richProps.length);});
// 19
test('no route-critical rich prop is lost on lower mobile',()=>{const ids=new Set(mobileProps.map(x=>x.id));assert.deepEqual(richProps.filter(x=>x.routeCritical&&!ids.has(x.id)),[]);});
// 20
test('all presentation meshes are supported by the production renderer',()=>assert.ok(richProps.every(x=>allowedMeshes.has(x.mesh))));
// 21
test('all presentation materials have explicit production mappings',()=>assert.ok(richProps.every(x=>allowedMaterials.has(x.material))));
// 22
test('all transforms are finite',()=>assert.ok(richProps.every(x=>['x','y','z','sx','sy','sz','yaw'].every(k=>Number.isFinite(x[k])))));
// 23
test('all authored scales are positive',()=>assert.ok(richProps.every(x=>x.sx>0&&x.sy>0&&x.sz>0)));
// 24
test('rich presentation generation is deterministic',()=>assert.deepEqual(presentation.props(world,'richDesktop'),richProps));
// 25
test('lower-mobile presentation generation is deterministic',()=>assert.deepEqual(presentation.props(world,'lowerMobile'),mobileProps));
// 26
test('presentation module contains no network or telemetry API',()=>{const source=fs.readFileSync(path.join(play,'north-berwick-presentation.js'),'utf8');assert.doesNotMatch(source,/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|telemetry|analytics/i);});
// 27
test('production entry loads presentation before world scene',()=>{const html=fs.readFileSync(path.join(play,'index.html'),'utf8');assert.ok(html.indexOf('north-berwick-presentation.js')>0);assert.ok(html.indexOf('north-berwick-presentation.js')<html.indexOf('world-scene.js'));});
// 28
test('world scene integrates every semantic presentation material',()=>{const source=fs.readFileSync(path.join(play,'world-scene.js'),'utf8');for(const token of ['northBerwickPresentation','presentationCluster','glass:M.GLASS','lamp:M.LAMP','rubber:M.RUBBER','water:M.WATER'])assert.ok(source.includes(token),token);});
// 29
test('lower-mobile route audit retains secondary route-critical objects',()=>{const source=fs.readFileSync(path.join(play,'game-runtime.js'),'utf8');assert.ok(source.includes("!object.secondaryDetail||object.routeCritical"));});
// 30
test('route audit exports presentation counts, clusters and pending decisions',()=>{const source=fs.readFileSync(path.join(play,'game-runtime.js'),'utf8');for(const token of ['presentationObjects','presentationCriticalVisible','presentationClusters','d04OwnerAcceptance','d05WorldExpansion'])assert.ok(source.includes(token),token);});
// 31
test('route-capture contract still requires engineering comparison without owner approval',()=>assert.equal(routeContract.approval.ownerVisualApproval,'pending'));
// 32
test('independent exact-pixel comparison remains required',()=>assert.equal(contract.acceptance.independentPixelComparisonRequired,true));

(async()=>{let passed=0,failed=0;const checks=[];for(const item of tests){try{await item.fn();passed++;checks.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;checks.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}const report={schema:'reborn-pass55-systems-evidence-v1',runtime:contract.runtime,pass:58,build:67,summary:{passed,failed,blocked:0,total:tests.length},claims:{engineeringCandidate:true,D04Complete:false,D05Complete:false,ownerApproval:false,physicalDeviceCertification:false,rc:false,ga:false},presentation:{richDesktop:rich,lowerMobile:mobile},checks};const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass55-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(`SUMMARY ${passed}/${tests.length} Pass 55 presentation system tests passed`);if(failed)process.exitCode=1;})();
