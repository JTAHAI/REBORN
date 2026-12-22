'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workspace=path.resolve(__dirname,'..');
const play=path.join(workspace,'src/website/play');
const World=require(path.join(play,'north-berwick-world-expansion.js'));
const Load=require(path.join(play,'load-recovery.js'));
const contract=JSON.parse(fs.readFileSync(path.join(play,'contracts/north-berwick-world-contract.json'),'utf8'));
const captures=JSON.parse(fs.readFileSync(path.join(play,'contracts/north-berwick-world-captures.json'),'utf8'));
const recovery=JSON.parse(fs.readFileSync(path.join(play,'contracts/load-recovery-contract.json'),'utf8'));
const world=JSON.parse(fs.readFileSync(path.join(play,'assets/worlds/north-berwick/world.json'),'utf8'));
const html=fs.readFileSync(path.join(play,'index.html'),'utf8');
const worldScene=fs.readFileSync(path.join(play,'world-scene.js'),'utf8');
const game=fs.readFileSync(path.join(play,'game-runtime.js'),'utf8');
const moduleSource=fs.readFileSync(path.join(play,'north-berwick-world-expansion.js'),'utf8');
const tests=[];
const test=(name,fn)=>tests.push({name,fn});
const richProps=World.props(world,'richDesktop');
const balancedProps=World.props(world,'balanced');
const mobileProps=World.props(world,'lowerMobile');
const rich=World.summary(world,'richDesktop');
const balanced=World.summary(world,'balanced');
const mobile=World.summary(world,'lowerMobile');
const clusterIds=contract.expansionClusters.map(item=>item.id);
const mobileIds=new Set(mobileProps.map(item=>item.id));
const richIds=new Set(richProps.map(item=>item.id));
const allowedMeshes=new Set(['box','cone','cylinder']);
const allowedMaterials=new Set(['standard','glass','lamp','metal','rubber']);

// 1-8: identity and bounded contract.
test('Pass 56 world contract binds the exact Build 067 candidate',()=>{assert.equal(contract.runtime,'0.64.0-world-atmosphere-p067');assert.equal(contract.pass,58);assert.equal(contract.build,67);assert.equal(contract.schema,World.SCHEMA);assert.equal(contract.id,World.CONTRACT_ID);});
test('world contract is deterministic authored presentation over the existing attributed map',()=>{assert.equal(contract.sourceWorld.name,'North Berwick, Maine');assert.equal(contract.sourceWorld.format,'REBORN_WORLD_V2');assert.equal(contract.sourceWorld.runtimeNetworkRequired,false);});
test('contract names all seven expansion clusters exactly once',()=>{assert.equal(clusterIds.length,7);assert.equal(new Set(clusterIds).size,7);assert.deepEqual(clusterIds,World.CLUSTERS.map(item=>item.id));});
test('contract represents all eleven mapped districts',()=>{assert.equal(contract.districtCoverage.length,11);assert.deepEqual(contract.districtCoverage,World.DISTRICT_IDS);});
test('route-covered districts remain explicitly distinguished from the wider expansion',()=>{assert.deepEqual(contract.routeCoveredDistricts,['olde-woolen-mill','allards-market','hannaford','riverside-farm-stand']);});
test('world contract makes no survey, scan, or owner-reference replacement claim',()=>{assert.equal(contract.truthfulness.surveyClaim,false);assert.equal(contract.truthfulness.scanAssetClaim,false);assert.equal(contract.truthfulness.ownerReferenceReplacement,false);});
test('owner, D04, D05, desktop, and mobile approvals remain pending',()=>{for(const key of ['ownerVisualApproval','d04OwnerAcceptance','d05WorldExpansion','physicalDesktopEvidence','physicalMobileEvidence'])assert.equal(contract.approval[key],'pending',key);});
test('world contract validates through the production module',()=>{const result=World.validateContract(contract,world);assert.equal(result.ok,true);assert.equal(result.ownerVisualApproval,'pending');assert.equal(result.d05WorldExpansion,'pending');});

// 9-17: tier semantics.
test('rich desktop tier exceeds its 3000-prop floor',()=>assert.ok(rich.props>=contract.tiers.richDesktop.minimumProps,rich));
test('balanced tier exceeds its 1400-prop floor',()=>assert.ok(balanced.props>=contract.tiers.balanced.minimumProps,balanced));
test('lower mobile tier exceeds its 300-prop floor',()=>assert.ok(mobile.props>=contract.tiers.lowerMobile.minimumProps,mobile));
test('tier richness strictly descends from rich to balanced to lower mobile',()=>assert.ok(rich.props>balanced.props&&balanced.props>mobile.props,{rich:rich.props,balanced:balanced.props,mobile:mobile.props}));
test('all world-critical objects survive every tier',()=>{assert.equal(rich.worldCritical,balanced.worldCritical);assert.equal(rich.worldCritical,mobile.worldCritical);assert.ok(rich.worldCritical>=200);});
test('lower mobile removes all optional secondary detail',()=>assert.equal(mobile.secondary,0));
test('balanced tier keeps meaningful secondary detail',()=>assert.ok(balanced.secondary>=1000,balanced));
test('balanced props are a strict subset of rich props',()=>{assert.ok(balancedProps.every(item=>richIds.has(item.id)));assert.ok(balancedProps.length<richProps.length);});
test('lower-mobile props are a strict subset of rich props',()=>{assert.ok(mobileProps.every(item=>richIds.has(item.id)));assert.ok(mobileProps.length<richProps.length);});

// 18-25: cluster breadth and protected identity.
test('rich desktop contains every seven expansion clusters plus district connectors',()=>assert.deepEqual(Object.keys(rich.clusters).sort(),[...clusterIds,'district-connectors'].sort()));
test('balanced contains every seven expansion clusters plus district connectors',()=>assert.deepEqual(Object.keys(balanced.clusters).sort(),[...clusterIds,'district-connectors'].sort()));
test('lower mobile preserves all seven expansion clusters',()=>assert.deepEqual(Object.keys(mobile.clusters).sort(),[...clusterIds].sort()));
test('rich desktop cluster floors prove broad district authorship',()=>{for(const [id,min] of Object.entries({'town-office-police':130,'cumberland-farms':90,'fire-department':65,'hurd-manor':120,'mary-hurd-academy':500,'pratt-whitney':1200,'noble-high-school':850}))assert.ok(rich.clusters[id]>=min,`${id}: ${rich.clusters[id]}`);});
test('lower mobile cluster floors preserve recognizable district identity',()=>{for(const [id,min] of Object.entries({'town-office-police':20,'cumberland-farms':20,'fire-department':24,'hurd-manor':28,'mary-hurd-academy':50,'pratt-whitney':110,'noble-high-school':50}))assert.ok(mobile.clusters[id]>=min,`${id}: ${mobile.clusters[id]}`);});
test('no rich world-critical prop is lost on lower mobile',()=>assert.deepEqual(richProps.filter(item=>item.worldCritical&&!mobileIds.has(item.id)),[]));
test('rich presentation ids are unique',()=>assert.equal(richIds.size,richProps.length));
test('every expansion cluster declares required visual features',()=>{for(const row of contract.expansionClusters){assert.ok(row.label);assert.ok(Array.isArray(row.requiredFeatures));assert.ok(row.requiredFeatures.length>=5,row.id);}});

// 26-32: renderer safety and determinism.
test('every authored mesh is supported by the production renderer',()=>assert.ok(richProps.every(item=>allowedMeshes.has(item.mesh))));
test('every authored material has an explicit production mapping',()=>assert.ok(richProps.every(item=>allowedMaterials.has(item.material))));
test('every authored transform is finite',()=>assert.ok(richProps.every(item=>['x','y','z','sx','sy','sz','yaw'].every(key=>Number.isFinite(item[key])))));
test('every authored scale is positive',()=>assert.ok(richProps.every(item=>item.sx>0&&item.sy>0&&item.sz>0)));
test('rich generation is deterministic',()=>assert.deepEqual(World.props(world,'richDesktop'),richProps));
test('balanced generation is deterministic',()=>assert.deepEqual(World.props(world,'balanced'),balancedProps));
test('lower-mobile generation is deterministic',()=>assert.deepEqual(World.props(world,'lowerMobile'),mobileProps));

// 33-37: capture oracle.
test('world capture contract validates against the production world contract',()=>{const result=World.validateCaptureContract(captures,contract);assert.equal(result.ok,true);assert.equal(result.sceneCount,7);assert.deepEqual(result.tiers,['richDesktop','lowerMobile']);});
test('capture contract contains one fixed view for each expansion cluster',()=>assert.deepEqual(captures.scenes.map(item=>item.cluster),clusterIds));
test('capture contract locks rich-desktop and lower-mobile viewports',()=>{assert.deepEqual(captures.tiers.richDesktop.dimensions,[1280,720]);assert.deepEqual(captures.tiers.lowerMobile.dimensions,[844,390]);});
test('every capture camera and car transform is finite',()=>{for(const scene of captures.scenes){for(const value of [...scene.camera.eye,...scene.camera.target,scene.car.x,scene.car.z,scene.car.yaw])assert.ok(Number.isFinite(value),scene.id);}});
test('capture contract remains engineering-only with owner and D05 approval pending',()=>{assert.equal(captures.approval.engineeringBaseline,'active');assert.equal(captures.approval.ownerVisualApproval,'pending');assert.equal(captures.approval.d05WorldExpansion,'pending');});

// 38-45: actual production integration and atomic load.
test('world expansion module contains no runtime network or telemetry API',()=>assert.doesNotMatch(moduleSource,/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|telemetry|analytics/i));
test('production entry loads world expansion before world scene',()=>{assert.ok(html.indexOf('north-berwick-world-expansion.js')>0);assert.ok(html.indexOf('north-berwick-world-expansion.js')<html.indexOf('world-scene.js'));});
test('world scene maps expansion materials and protected roles',()=>{for(const token of ['northBerwickWorldExpansion','worldExpansionCluster','worldCritical','glass:M.GLASS','lamp:M.LAMP','rubber:M.RUBBER'])assert.ok(worldScene.includes(token),token);});
test('quality changes rebuild North Berwick using the selected production tier',()=>{assert.ok(game.includes("globalThis.__REBORN_WORLD_PRESENTATION_TIER__!==northBerwickPresentationTier()"));assert.ok(game.includes('activateWorld(sim.world)'));});
test('lower-mobile route and world audits preserve world-critical objects',()=>assert.ok(game.includes('!object.secondaryDetail||object.routeCritical||object.worldCritical')));
test('production world audit exports exact tier counts, clusters, and pending decisions',()=>{for(const token of ['REBORN_WORLD_AUDIT','releaseWorldAuditReady','releaseWorldAuditCapture','worldCriticalVisible','d05WorldExpansion'])assert.ok(game.includes(token),token);});
test('North Berwick load contract atomically binds eight required resources',()=>{const value=Load.validateContract(recovery);assert.equal(value.bundle.id,'north-berwick-driving-bundle-v3');assert.deepEqual(value.bundle.resources.map(item=>item.id),['world','vertical-slice','route-captures','driving-input','world-expansion','world-captures','world-atmosphere','atmosphere-captures']);});
test('production load path validates both world-expansion contracts before commit',()=>{for(const token of ['values[\'world-expansion\']','values[\'world-captures\']','validateCaptureContract(worldCaptureContract,northBerwickWorldContract)'])assert.ok(game.includes(token),token);});

(async()=>{let passed=0,failed=0;const checks=[];for(const item of tests){try{await item.fn();passed++;checks.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;checks.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}const report={schema:'reborn-pass56-systems-evidence-v1',runtime:contract.runtime,pass:58,build:67,summary:{passed,failed,blocked:0,total:tests.length},claims:{engineeringCandidate:true,D04Complete:false,D05Complete:false,ownerApproval:false,physicalDeviceCertification:false,rc:false,ga:false},tiers:{richDesktop:rich,balanced,lowerMobile:mobile},checks};const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass56-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(`SUMMARY ${passed}/${tests.length} Pass 56 world-expansion system tests passed`);if(failed)process.exitCode=1;})();
