'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const workspace=path.resolve(__dirname,'..');
const play=path.join(workspace,'src/website/play');
const Atmosphere=require(path.join(play,'world-atmosphere.js'));
const contract=JSON.parse(fs.readFileSync(path.join(play,'contracts/world-atmosphere-contract.json'),'utf8'));
const captures=JSON.parse(fs.readFileSync(path.join(play,'contracts/world-atmosphere-captures.json'),'utf8'));
const html=fs.readFileSync(path.join(play,'index.html'),'utf8');
const worldScene=fs.readFileSync(path.join(play,'world-scene.js'),'utf8');
const renderer=fs.readFileSync(path.join(play,'renderer-runtime.js'),'utf8');
const game=fs.readFileSync(path.join(play,'game-runtime.js'),'utf8');
const loadRecovery=fs.readFileSync(path.join(play,'load-recovery.js'),'utf8');
const photoMode=fs.readFileSync(path.join(play,'photo-mode.js'),'utf8');
const moduleSource=fs.readFileSync(path.join(play,'world-atmosphere.js'),'utf8');
const tests=[];const test=(name,fn)=>tests.push({name,fn});
const scene=(scenario,world)=>captures.scenes.find(item=>item.scenario===scenario&&item.world===world);
const frame=(scenario,world,tier='richDesktop')=>Atmosphere.resolveScene(scene(scenario,world),tier);
const finiteVector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);

// Candidate identity, architecture and validation.
test('Pass 58 contract binds the exact Build 067 candidate',()=>{assert.equal(contract.runtime,'0.64.0-world-atmosphere-p067');assert.equal(contract.pass,58);assert.equal(contract.build,67);assert.equal(contract.schema,Atmosphere.CONTRACT_SCHEMA);assert.equal(contract.id,Atmosphere.CONTRACT_ID);});
test('embedded default contract carries the exact candidate identity',()=>{assert.equal(Atmosphere.DEFAULT_CONTRACT.runtime,contract.runtime);assert.equal(Atmosphere.DEFAULT_CONTRACT.pass,58);assert.equal(Atmosphere.DEFAULT_CONTRACT.build,67);});
test('production atmosphere contract validates',()=>{const value=Atmosphere.validateContract(contract);assert.equal(value.ok,true);assert.equal(value.d07UnifiedLightingWeather,'engineering-candidate');assert.equal(value.ownerWorldApproval,'pending');});
test('production capture contract validates eight matched cross-world scenes',()=>{const value=Atmosphere.validateCaptureContract(captures);assert.equal(value.ok,true);assert.equal(value.sceneCount,8);assert.equal(value.scenarioCount,4);assert.equal(value.worldCount,2);});
test('contract covers exactly both production worlds',()=>assert.deepEqual(contract.worlds,['north-berwick','blackwater']));
test('contract covers all three production quality tiers',()=>assert.deepEqual(contract.qualityTiers,['richDesktop','balanced','lowerMobile']));
test('contract covers all declared weather kinds',()=>assert.deepEqual(contract.weatherKinds,Atmosphere.WEATHER));
test('owner and physical-device decisions remain pending',()=>{assert.equal(contract.approval.ownerWorldApproval,'pending');assert.equal(contract.approval.physicalDesktopEvidence,'pending');assert.equal(contract.approval.physicalMobileEvidence,'pending');});
test('static local-first architecture is explicit',()=>{assert.equal(contract.privacyAndArchitecture.staticFrontEndOnly,true);assert.equal(contract.privacyAndArchitecture.runtimeWeatherApi,false);assert.equal(contract.privacyAndArchitecture.telemetry,false);assert.equal(contract.privacyAndArchitecture.account,false);assert.equal(contract.privacyAndArchitecture.cloudSave,false);});
test('module contains no runtime network, telemetry or account API',()=>assert.doesNotMatch(moduleSource,/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|telemetry|analytics|account/i));

// Deterministic shared model.
test('every fixed scene resolves deterministically at every tier',()=>{for(const row of captures.scenes)for(const tier of Object.keys(captures.tiers))assert.deepEqual(Atmosphere.resolveScene(row,tier),Atmosphere.resolveScene(row,tier),`${row.id}/${tier}`);});
test('resolution does not mutate source scene objects',()=>{const input=JSON.parse(JSON.stringify(captures.scenes[0]));const before=JSON.stringify(input);Atmosphere.resolveScene(input,'richDesktop');assert.equal(JSON.stringify(input),before);});
test('every resolved frame has exact schema and candidate identity',()=>{for(const row of captures.scenes){const value=Atmosphere.resolveScene(row,'richDesktop');assert.equal(value.schema,Atmosphere.SCHEMA);assert.equal(value.contractId,contract.id);assert.equal(value.runtime,contract.runtime);assert.equal(value.pass,58);assert.equal(value.build,67);}});
test('every resolved frame has finite production color vectors',()=>{for(const row of captures.scenes){const value=Atmosphere.resolveScene(row,'richDesktop');for(const key of ['sunDirection','sunColor','ambientSky','ambientGround','skyTop','skyHorizon','fogColor','practicalColor','moonColor'])assert.ok(finiteVector(value[key]),`${row.id}/${key}`);}});
test('every resolved frame preserves the minimum visibility floor',()=>{for(const row of captures.scenes)for(const tier of Object.keys(captures.tiers))assert.ok(Atmosphere.resolveScene(row,tier).visibilityM>=85,`${row.id}/${tier}`);});
test('every resolved frame preserves road hero and mission contrast floors',()=>{for(const row of captures.scenes)for(const tier of Object.keys(captures.tiers)){const r=Atmosphere.resolveScene(row,tier).readability;assert.ok(r.roadContrastFloor>=.78);assert.ok(r.heroContrastFloor>=.88);assert.ok(r.missionContrastFloor>=.86);assert.equal(r.criticalObjectsMayBeRemoved,false);}});
test('clear day is brighter than heavy-rain night in both worlds',()=>{for(const world of contract.worlds){const clear=frame('clear-day',world),rain=frame('rain-night',world);assert.ok(clear.daylight>rain.daylight,world);assert.ok(clear.sunIntensity>rain.sunIntensity,world);assert.ok(rain.exposure>=1,world);}});
test('rain night activates wet roads headlights and practical lighting',()=>{for(const world of contract.worlds){const value=frame('rain-night',world);assert.ok(value.wetness>.9);assert.ok(value.roadReflectivity>.5);assert.ok(value.headlightStrength>.5);assert.ok(value.practicalStrength>.5);}});
test('snow dawn activates snow and reduced visibility without violating floors',()=>{for(const world of contract.worlds){const value=frame('snow-dawn',world);assert.ok(value.snow>.7);assert.equal(value.timeBand,'dawn');assert.ok(value.visibilityM>=85);assert.ok(value.visibilityM<frame('clear-day',world).visibilityM);}});
test('overcast dusk is classified consistently across worlds',()=>{for(const world of contract.worlds){const value=frame('overcast-dusk',world);assert.equal(value.timeBand,'dusk');assert.ok(value.cloud>.8);assert.equal(value.kind,'overcast');}});
test('matched scenarios share weather time and visibility semantics across worlds',()=>{for(const scenario of ['clear-day','overcast-dusk','rain-night','snow-dawn']){const n=frame(scenario,'north-berwick'),b=frame(scenario,'blackwater');for(const key of ['kind','minuteOfDay','timeBand','rain','snow','cloud','visibilityM','visibilityClass'])assert.equal(n[key],b[key],`${scenario}/${key}`);}});
test('world palettes remain visually distinct for matched scenarios',()=>{for(const scenario of ['clear-day','overcast-dusk','rain-night','snow-dawn']){const n=frame(scenario,'north-berwick'),b=frame(scenario,'blackwater');assert.notDeepEqual(n.skyTop,b.skyTop,scenario);assert.notDeepEqual(n.fogColor,b.fogColor,scenario);}});
test('Blackwater retains its industrial tone while North Berwick does not',()=>{assert.equal(frame('clear-day','north-berwick').industrialTone,0);assert.equal(frame('clear-day','blackwater').industrialTone,1);});
test('lower mobile preserves visibility and readability exactly',()=>{for(const row of captures.scenes){const rich=Atmosphere.resolveScene(row,'richDesktop'),mobile=Atmosphere.resolveScene(row,'lowerMobile');assert.equal(mobile.visibilityM,rich.visibilityM,row.id);assert.deepEqual(mobile.readability,rich.readability,row.id);}});
test('lower mobile reduces bloom precipitation and wet-road reflection budgets',()=>{for(const row of captures.scenes){const rich=Atmosphere.resolveScene(row,'richDesktop'),mobile=Atmosphere.resolveScene(row,'lowerMobile');assert.ok(mobile.bloomScale<=rich.bloomScale,row.id);assert.ok(mobile.precipitationOpacity<=rich.precipitationOpacity,row.id);assert.ok(mobile.roadReflectivity<=rich.roadReflectivity,row.id);}});
test('balanced tier sits between rich and lower-mobile bloom budgets',()=>{for(const row of captures.scenes){const rich=Atmosphere.resolveScene(row,'richDesktop'),balanced=Atmosphere.resolveScene(row,'balanced'),mobile=Atmosphere.resolveScene(row,'lowerMobile');assert.ok(rich.bloomScale>=balanced.bloomScale&&balanced.bloomScale>=mobile.bloomScale,row.id);}});
test('unknown world identifiers resolve safely to Blackwater rather than a third world',()=>assert.equal(Atmosphere.resolve({worldId:'unknown',weather:'clear'}).world,'blackwater'));
test('legacy night weather identifiers preserve nighttime behavior',()=>{const value=Atmosphere.resolve({worldId:'north-berwick',weather:'night'});assert.equal(value.timeBand,'night');assert.ok(value.night>.6);});

// Transition behavior and negative cases.
test('zero-delta transition returns the exact target frame',()=>{const a=frame('clear-day','north-berwick'),b=frame('rain-night','north-berwick');assert.equal(Atmosphere.transition(a,b,0),b);});
test('world-changing transition returns the exact target frame',()=>{const a=frame('clear-day','north-berwick'),b=frame('clear-day','blackwater');assert.equal(Atmosphere.transition(a,b,.016),b);});
test('same-world temporal transition remains bounded between endpoints',()=>{const a=frame('clear-day','north-berwick'),b=frame('rain-night','north-berwick'),v=Atmosphere.transition(a,b,.1,.72);for(const key of ['daylight','rain','wetness','fogNear','fogFar','exposure'])assert.ok(v[key]>=Math.min(a[key],b[key])&&v[key]<=Math.max(a[key],b[key]),key);});
test('transition converges toward target under repeated application',()=>{const target=frame('rain-night','north-berwick');let value=frame('clear-day','north-berwick');for(let i=0;i<200;i++)value=Atmosphere.transition(value,target,1/60,.72);assert.ok(Math.abs(value.rain-target.rain)<.02);assert.ok(Math.abs(value.exposure-target.exposure)<.02);});
test('contract validation rejects another runtime',()=>{const bad={...contract,runtime:'0.0.0'};assert.throws(()=>Atmosphere.validateContract(bad),/candidate identity differs/);});
test('contract validation rejects lowered readability floor',()=>{const bad=JSON.parse(JSON.stringify(contract));bad.readability.minimumVisibilityM=20;assert.throws(()=>Atmosphere.validateContract(bad),/readability floor differs/);});
test('capture validation rejects a missing cross-world pair',()=>{const bad={...captures,scenes:captures.scenes.slice(1)};assert.throws(()=>Atmosphere.validateCaptureContract(bad),/requires eight/);});
test('capture validation rejects an unknown world',()=>{const bad=JSON.parse(JSON.stringify(captures));bad.scenes[0].world='elsewhere';assert.throws(()=>Atmosphere.validateCaptureContract(bad),/Unknown atmosphere capture world/);});
test('capture validation rejects an unknown scenario',()=>{const bad=JSON.parse(JSON.stringify(captures));bad.scenes[0].scenario='other';assert.throws(()=>Atmosphere.validateCaptureContract(bad),/Unknown atmosphere capture scenario/);});

// Production integration.
test('production entry loads atmosphere before world and renderer modules',()=>{const i=html.indexOf('world-atmosphere.js'),w=html.indexOf('world-scene.js'),r=html.indexOf('renderer-runtime.js');assert.ok(i>0&&i<w&&i<r,{i,w,r});});
test('atomic North Berwick loader includes both atmosphere resources',()=>{for(const token of ['world-atmosphere','atmosphere-captures','north-berwick-driving-bundle-v3','resources.length!==8'])assert.ok(loadRecovery.includes(token),token);});
test('world renderer consumes shared atmosphere lighting and fog',()=>{for(const token of ['RebornWorldAtmosphere','sunDirection','ambientSky','ambientGround','fogNear','fogFar','skyTop','skyHorizon'])assert.ok(worldScene.includes(token),token);});
test('polished renderer consumes shared atmosphere lighting fog and post controls',()=>{for(const token of ['this.atmosphere.sunDirection','a.sunColor','a.fogNear','a.fogFar','this.atmosphere.exposure','this.atmosphere.saturation','this.atmosphere.contrast'])assert.ok(renderer.includes(token),token);});
test('normal gameplay weather settings call the shared atmosphere resolver',()=>{assert.ok(game.includes('RebornWorldAtmosphere.resolve'));assert.ok(game.includes('worldAtmosphereContract'));assert.ok(worldScene.includes('A.transition(this.atmosphere,targetAtmosphere'));});
test('all fixed audit paths include atmosphere snapshots',()=>{for(const token of ['releaseAtmosphereSnapshot(atmosphere)','REBORN_ROUTE_AUDIT','REBORN_WORLD_AUDIT','REBORN_BLACKWATER_AUDIT','REBORN_ATMOSPHERE_AUDIT'])assert.ok(game.includes(token),token);});
test('Photo Mode preserves atmosphere identity and visibility metadata',()=>{for(const token of ['atmosphere','visibilityM','minuteOfDay','contractId'])assert.ok(photoMode.includes(token),token);});
test('audit exit restores the saved atmosphere frame',()=>{assert.ok(game.includes('releaseRestoreAuditAtmosphere(saved)'));assert.ok(game.includes('atmosphere:renderer.atmosphere'));});
test('capture contract provides exactly four scenarios in both worlds',()=>{const scenarios=[...new Set(captures.scenes.map(item=>item.scenario))];assert.deepEqual(scenarios,['clear-day','overcast-dusk','rain-night','snow-dawn']);for(const value of scenarios)assert.deepEqual(captures.scenes.filter(item=>item.scenario===value).map(item=>item.world).sort(),['blackwater','north-berwick']);});
test('capture viewports remain fixed for rich desktop and lower mobile',()=>{assert.deepEqual(captures.tiers.richDesktop.dimensions,[1280,720]);assert.deepEqual(captures.tiers.lowerMobile.dimensions,[844,390]);});
test('capture contract remains engineering-only with D07 and owner review explicit',()=>{assert.equal(captures.approval.engineeringBaseline,'active');assert.equal(captures.approval.d07UnifiedLightingWeather,'engineering-candidate');assert.equal(captures.approval.ownerWorldApproval,'pending');});

(async()=>{let passed=0,failed=0;const checks=[];for(const item of tests){try{await item.fn();passed++;checks.push({name:item.name,status:'passed'});console.log('PASS '+item.name);}catch(error){failed++;checks.push({name:item.name,status:'failed',error:String(error.stack||error)});console.error('FAIL '+item.name+'\n'+(error.stack||error));}}const report={schema:'reborn-pass58-systems-evidence-v1',runtime:contract.runtime,pass:58,build:67,summary:{passed,failed,blocked:0,total:tests.length},claims:{d07EngineeringComplete:true,ownerApproval:false,physicalDeviceCertification:false,rc:false,ga:false},scenarios:Object.fromEntries(['clear-day','overcast-dusk','rain-night','snow-dawn'].map(value=>[value,Object.fromEntries(contract.worlds.map(world=>[world,frame(value,world)]))])),checks};const out=process.env.REBORN_TEST_OUTPUT||path.join(workspace,'evidence/pass58-systems.json');fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(`SUMMARY ${passed}/${tests.length} Pass 58 atmosphere system tests passed`);if(failed)process.exitCode=1;})();
