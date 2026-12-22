'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workspace=path.resolve(__dirname,'..');
const play=path.join(workspace,'src/website/play');
const Core=require(path.join(play,'core-simulation.js'));
const Blackwater=require(path.join(play,'blackwater-presentation.js'));
const contract=JSON.parse(fs.readFileSync(path.join(play,'contracts/blackwater-presentation-contract.json'),'utf8'));
const captures=JSON.parse(fs.readFileSync(path.join(play,'contracts/blackwater-captures.json'),'utf8'));
const html=fs.readFileSync(path.join(play,'index.html'),'utf8');
const worldScene=fs.readFileSync(path.join(play,'world-scene.js'),'utf8');
const renderer=fs.readFileSync(path.join(play,'renderer-runtime.js'),'utf8');
const game=fs.readFileSync(path.join(play,'game-runtime.js'),'utf8');
const moduleSource=fs.readFileSync(path.join(play,'blackwater-presentation.js'),'utf8');
const world=Core.createWorld();
const richProps=Blackwater.props(world,'richDesktop');
const balancedProps=Blackwater.props(world,'balanced');
const mobileProps=Blackwater.props(world,'lowerMobile');
const rich=Blackwater.summary(world,'richDesktop');
const balanced=Blackwater.summary(world,'balanced');
const mobile=Blackwater.summary(world,'lowerMobile');
const richIds=new Set(richProps.map(item=>item.id));
const balancedIds=new Set(balancedProps.map(item=>item.id));
const mobileIds=new Set(mobileProps.map(item=>item.id));
const clusterIds=contract.clusters.map(item=>item.id);
const allowedMeshes=new Set(['box','cylinder','cone']);
const allowedMaterials=new Set(['standard','brick','metal','glass','lamp','rubber','water']);
const tests=[];
const test=(name,fn)=>tests.push({name,fn});

// Candidate identity and truthfulness.
test('Pass 57 contract binds the exact Build 067 candidate',()=>{assert.equal(contract.runtime,'0.64.0-world-atmosphere-p067');assert.equal(contract.pass,58);assert.equal(contract.build,67);assert.equal(contract.schema,Blackwater.SCHEMA);assert.equal(contract.id,Blackwater.CONTRACT_ID);});
test('external presentation contract matches the embedded production contract',()=>assert.deepEqual(contract,Blackwater.contract()));
test('external capture contract matches the embedded production capture contract',()=>assert.deepEqual(captures,Blackwater.captureContract()));
test('Blackwater is explicitly a fictional world rather than a survey claim',()=>{assert.equal(contract.world,'Blackwater');assert.equal(contract.worldType,'fictional');assert.equal(contract.truthfulness.fictionalWorld,true);assert.equal(contract.truthfulness.surveyClaim,false);assert.equal(contract.truthfulness.scanAssetClaim,false);});
test('owner, D06, desktop and mobile approvals remain pending',()=>{for(const key of ['ownerWorldApproval','d06BlackwaterCoherence','physicalDesktopEvidence','physicalMobileEvidence'])assert.equal(contract.approval[key],'pending',key);});
test('all seven production clusters are named exactly once',()=>{assert.equal(clusterIds.length,7);assert.equal(new Set(clusterIds).size,7);assert.deepEqual(clusterIds,Blackwater.CLUSTERS.map(item=>item.id));});
test('all four chapters and three retained standalone activities are covered',()=>assert.deepEqual(contract.activityCoverage,Blackwater.ACTIVITY_IDS));
test('production contract validates against the actual Blackwater world',()=>{const value=Blackwater.validateContract(contract,world);assert.equal(value.ok,true);assert.equal(value.ownerWorldApproval,'pending');assert.equal(value.d06BlackwaterCoherence,'pending');});
test('presentation rejects the North Berwick world',()=>assert.throws(()=>Blackwater.props({northBerwick:true},'richDesktop'),/cannot be generated for North Berwick/));

// Quality tiers and protected activity identity.
test('rich desktop exceeds its production object floor',()=>assert.ok(rich.props>=contract.tiers.richDesktop.minimumProps,rich));
test('balanced exceeds its production object floor',()=>assert.ok(balanced.props>=contract.tiers.balanced.minimumProps,balanced));
test('lower mobile exceeds its protected object floor',()=>assert.ok(mobile.props>=contract.tiers.lowerMobile.minimumProps,mobile));
test('presentation richness strictly descends by tier',()=>assert.ok(rich.props>balanced.props&&balanced.props>mobile.props,{rich:rich.props,balanced:balanced.props,mobile:mobile.props}));
test('all activity-critical objects survive every tier',()=>{assert.equal(rich.activityCritical,balanced.activityCritical);assert.equal(rich.activityCritical,mobile.activityCritical);assert.ok(rich.activityCritical>=500,rich);});
test('lower mobile removes every optional secondary object',()=>assert.equal(mobile.secondary,0));
test('balanced retains a meaningful optional detail layer',()=>assert.ok(balanced.secondary>=900,balanced));
test('balanced is a strict subset of rich desktop',()=>{assert.ok(balancedProps.every(item=>richIds.has(item.id)));assert.ok(balancedIds.size<richIds.size);});
test('lower mobile is a strict subset of rich desktop',()=>{assert.ok(mobileProps.every(item=>richIds.has(item.id)));assert.ok(mobileIds.size<richIds.size);});
test('no activity-critical rich prop is lost on lower mobile',()=>assert.deepEqual(richProps.filter(item=>item.activityCritical&&!mobileIds.has(item.id)),[]));
test('rich presentation identifiers are unique',()=>assert.equal(richIds.size,richProps.length));

// Breadth across chapters and activities.
test('every tier contains all seven Blackwater clusters',()=>{for(const summary of [rich,balanced,mobile])assert.deepEqual(Object.keys(summary.clusters).sort(),[...clusterIds].sort(),summary.tier);});
test('rich desktop has substantial identity in every cluster',()=>{for(const [id,floor] of Object.entries({motorworks:100,'first-light':100,'mill-district':800,'harbor-waterfront':350,'coast-road':280,'pursuit-alleys':600,'breaker-yard':350}))assert.ok(rich.clusters[id]>=floor,`${id}: ${rich.clusters[id]}`);});
test('lower mobile preserves recognizable identity in every cluster',()=>{for(const [id,floor] of Object.entries({motorworks:20,'first-light':50,'mill-district':80,'harbor-waterfront':60,'coast-road':85,'pursuit-alleys':65,'breaker-yard':190}))assert.ok(mobile.clusters[id]>=floor,`${id}: ${mobile.clusters[id]}`);});
test('every advertised Blackwater activity has protected lower-mobile presentation',()=>{for(const id of contract.activityCoverage)assert.ok(mobile.activities[id]>0,`${id}: ${mobile.activities[id]}`);});
test('Ignition presentation covers Motorworks and First Light',()=>{assert.ok(mobile.clusters.motorworks>0);assert.ok(mobile.clusters['first-light']>0);assert.ok(mobile.activities['chapter-01-ignition']>=70);});
test('Harbor Run presentation spans mills, harbor and Coast Road',()=>{for(const id of ['mill-district','harbor-waterfront','coast-road'])assert.ok(mobile.clusters[id]>0);assert.ok(mobile.activities['harbor-run']>=350);});
test('Lose the Tail presentation spans mills, alleys and waterfront roads',()=>{for(const id of ['mill-district','pursuit-alleys','coast-road'])assert.ok(mobile.clusters[id]>0);assert.ok(mobile.activities['lose-the-tail']>=300);});
test('Breaker Yard presentation is shared by chapter four and its standalone activity',()=>{assert.equal(mobile.activities['chapter-04-evolve'],mobile.activities['breaker-yard']);assert.ok(mobile.activities['breaker-yard']>=190);});
test('every contract cluster declares the required production features',()=>{for(const row of contract.clusters){assert.ok(row.label);assert.equal(row.requiredFeatures.length,5,row.id);}});

// Determinism and renderer safety.
test('every authored mesh is supported by the production renderer',()=>assert.ok(richProps.every(item=>allowedMeshes.has(item.mesh))));
test('every authored material has an explicit production mapping',()=>assert.ok(richProps.every(item=>allowedMaterials.has(item.material))));
test('every authored transform is finite',()=>assert.ok(richProps.every(item=>['x','y','z','sx','sy','sz','yaw'].every(key=>Number.isFinite(item[key])))));
test('every authored scale is positive',()=>assert.ok(richProps.every(item=>item.sx>0&&item.sy>0&&item.sz>0)));
test('every prop references at least one retained Blackwater activity',()=>assert.ok(richProps.every(item=>Array.isArray(item.activities)&&item.activities.length>0)));
test('rich generation is deterministic',()=>assert.deepEqual(Blackwater.props(world,'richDesktop'),richProps));
test('balanced generation is deterministic',()=>assert.deepEqual(Blackwater.props(world,'balanced'),balancedProps));
test('lower-mobile generation is deterministic',()=>assert.deepEqual(Blackwater.props(world,'lowerMobile'),mobileProps));
test('production module contains no runtime network, telemetry or account API',()=>assert.doesNotMatch(moduleSource,/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|telemetry|analytics|account/i));

// Capture oracle and production integration.
test('Blackwater capture contract validates through the production module',()=>{const value=Blackwater.validateCaptureContract(captures,contract);assert.equal(value.ok,true);assert.equal(value.sceneCount,7);assert.deepEqual(value.tiers,['richDesktop','lowerMobile']);});
test('capture contract contains one fixed view for every Blackwater cluster',()=>assert.deepEqual(captures.scenes.map(item=>item.cluster),clusterIds));
test('capture contract includes free, run, pursuit and arena production modes',()=>assert.deepEqual([...new Set(captures.scenes.map(item=>item.mode))].sort(),['arena','free','pursuit','run']));
test('capture contract locks rich-desktop and lower-mobile viewports',()=>{assert.deepEqual(captures.tiers.richDesktop.dimensions,[1280,720]);assert.deepEqual(captures.tiers.lowerMobile.dimensions,[844,390]);});
test('every capture camera and vehicle transform is finite',()=>{for(const scene of captures.scenes)for(const value of [...scene.camera.eye,...scene.camera.target,scene.car.x,scene.car.z,scene.car.yaw])assert.ok(Number.isFinite(value),scene.id);});
test('capture contract remains engineering-only with D06 and owner approval pending',()=>{assert.equal(captures.approval.engineeringBaseline,'active');assert.equal(captures.approval.ownerWorldApproval,'pending');assert.equal(captures.approval.d06BlackwaterCoherence,'pending');});
test('production entry loads Blackwater presentation before world construction',()=>{assert.ok(html.indexOf('blackwater-presentation.js')>0);assert.ok(html.indexOf('blackwater-presentation.js')<html.indexOf('world-scene.js'));});
test('world builder maps Blackwater materials and protects activity-critical objects',()=>{for(const token of ['blackwaterPresentation','blackwaterPresentationId','blackwaterCluster','activityCritical','o.missionCritical=o.activityCritical','water:M.WATER'])assert.ok(worldScene.includes(token),token);});
test('renderer preserves authored Blackwater surfaces through compatibility decoration',()=>assert.ok(renderer.includes('o.blackwaterPresentation&&Array.isArray(o.surface)')));
test('quality changes rebuild both North Berwick and Blackwater tier plans',()=>{for(const token of ['blackwaterPresentationTier()','__REBORN_BLACKWATER_PRESENTATION_TIER__','activateWorld(sim.world)'])assert.ok(game.includes(token),token);});
test('production Blackwater audit exports modes, critical visibility and pending D06 decision',()=>{for(const token of ['REBORN_BLACKWATER_AUDIT','releaseBlackwaterAuditReady','releaseBlackwaterAuditCapture','activityCriticalVisible','d06BlackwaterCoherence'])assert.ok(game.includes(token),token);});
test('audit mode includes the explicit Blackwater audit path',()=>assert.ok(game.includes("q.has('blackwater-audit')")));

(async()=>{let passed=0,failed=0;const checks=[];for(const item of tests){try{await item.fn();passed++;checks.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;checks.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}const report={schema:'reborn-pass57-systems-evidence-v1',runtime:contract.runtime,pass:58,build:67,summary:{passed,failed,blocked:0,total:tests.length},claims:{engineeringCandidate:true,D06Complete:false,ownerApproval:false,physicalDeviceCertification:false,rc:false,ga:false},tiers:{richDesktop:rich,balanced,lowerMobile:mobile},checks};const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass57-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(`SUMMARY ${passed}/${tests.length} Pass 57 Blackwater system tests passed`);if(failed)process.exitCode=1;})();
