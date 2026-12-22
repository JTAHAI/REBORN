(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornButtercupFinish=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  const FINISH_SCHEMA='reborn-buttercup-finish-contract-v1';
  const INPUT_SCHEMA='reborn-driving-input-tune-v1';
  const CAPTURE_SCHEMA='reborn-route-capture-contract-v1';
  const MOTION_SCHEMA='reborn-buttercup-motion-v1';
  const QUALITY_SCHEMA='reborn-buttercup-quality-plan-v1';
  const EXPECTED_MODEL_SHA256='ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f';
  const MATERIAL_ROLES=Object.freeze(['paint','glass','headlamp','taillamp','metal','rubber']);
  const TIER_ORDER=Object.freeze(['richDesktop','balanced','lowerMobile']);
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(value))?Number(value):min));
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message);};
  const finite=(value,name)=>{if(!Number.isFinite(Number(value)))fail(name+' must be finite');return Number(value);};
  const text=(value,name)=>{if(typeof value!=='string'||!value.trim())fail(name+' must be non-empty text');return value.trim();};
  const array=(value,name)=>{if(!Array.isArray(value))fail(name+' must be an array');return value;};
  const equal=(actual,expected,name)=>{if(actual!==expected)fail(name+' differs from the finish contract');};

  const MATERIALS=Object.freeze({
    paint:Object.freeze({role:'paint',color:'#05070b',material:'paint',roughness:.135,metalness:.018,emission:0,clearcoat:true}),
    glass:Object.freeze({role:'glass',color:'#071823',material:'glass',roughness:.075,metalness:.12,emission:0,tinted:true}),
    headlamp:Object.freeze({role:'headlamp',color:'#c7d7df',material:'lamp',roughness:.12,metalness:.18,emission:.18,optics:'clear'}),
    taillamp:Object.freeze({role:'taillamp',color:'#241b25',material:'glass',roughness:.12,metalness:.42,emission:.10,optics:'smoked-red'}),
    metal:Object.freeze({role:'metal',color:'#b6c1ca',material:'metal',roughness:.19,metalness:.91,emission:0}),
    rubber:Object.freeze({role:'rubber',color:'#111418',material:'rubber',roughness:.82,metalness:.02,emission:0})
  });

  function roleForPath(path,component=''){
    const value=(String(component)+'/'+String(path)).toLowerCase();
    if(/taillight/.test(value))return 'taillamp';
    if(/headlight|highbeam|signal/.test(value))return 'headlamp';
    if(/glass|windshield|doorglass|backlight/.test(value))return 'glass';
    if(/chrome|mirror/.test(value))return 'metal';
    if(/black|frame|nodamage|interior|\bdno\b/.test(value))return 'rubber';
    return 'paint';
  }
  function materialFor(path,component=''){return MATERIALS[roleForPath(path,component)];}

  function validateFinishContract(value,production,oracle){
    if(!value||value.schema!==FINISH_SCHEMA)fail('Unsupported Buttercup finish schema');
    if(!production||production.schema!=='reborn-buttercup-production-contract-v1')fail('Finish contract requires the production vehicle contract');
    if(!oracle||oracle.schema!=='reborn-mkiv-component-oracle-v1')fail('Finish contract requires the independent component oracle');
    equal(value.productionContractSchema,production.schema,'production vehicle schema');
    equal(value.sourceModelSha256,EXPECTED_MODEL_SHA256,'source model SHA-256');
    equal(value.sourceModelSha256,production.sourceModel.sha256,'production source model SHA-256');
    equal(value.sourceModelSha256,oracle.source.sha256,'oracle source model SHA-256');
    equal(value.geometry?.protectedComponentCount,oracle.totals.componentCount,'protected component count');
    equal(value.geometry?.runtimeMaterialBatches,oracle.contract.expectedMaterialBatchesAfterRuntimeMerge,'runtime material batch count');
    const roles=array(value.materials?.roles,'material roles');
    if(JSON.stringify(roles)!==JSON.stringify(MATERIAL_ROLES))fail('Material roles must remain the six reviewed semantic batches');
    const tiers=value.qualityTiers||{};
    for(const id of TIER_ORDER){
      const tier=tiers[id];if(!tier)fail('Missing quality tier: '+id);
      equal(tier.protectedComponentCount,oracle.totals.componentCount,id+' protected component count');
      equal(tier.runtimeMaterialBatches,oracle.contract.expectedMaterialBatchesAfterRuntimeMerge,id+' material batches');
      if(tier.mayDropFactoryPanels!==false||tier.mayDropFrontTreatment!==false)fail(id+' may not drop Buttercup identity geometry');
    }
    if(value.animation?.wheelSpinSource!=='simulation-distance')fail('Wheel spin must remain simulation-distance driven');
    if(value.animation?.inventedPanelAnimationAllowed!==false)fail('Invented panel animation must remain forbidden');
    if(value.approval?.ownerVisualApproval!=='pending'||value.approval?.ownerDrivingApproval!=='pending')fail('Owner approval may not be inferred');
    return Object.freeze({ok:true,schema:FINISH_SCHEMA,modelSha256:value.sourceModelSha256,components:oracle.totals.componentCount,materialBatches:oracle.contract.expectedMaterialBatchesAfterRuntimeMerge,roles:[...MATERIAL_ROLES],ownerVisualApproval:'pending'});
  }

  const QUALITY=Object.freeze({
    richDesktop:Object.freeze({tier:'richDesktop',factoryComponents:30,materialBatches:6,spokeStride:1,raisedBadge:true,intakeHardware:true,lugBolts:true,handleBackplates:true,secondaryDressing:true,reflectionCadence:1,particleDivider:1}),
    balanced:Object.freeze({tier:'balanced',factoryComponents:30,materialBatches:6,spokeStride:1,raisedBadge:true,intakeHardware:true,lugBolts:false,handleBackplates:true,secondaryDressing:true,reflectionCadence:2,particleDivider:2}),
    lowerMobile:Object.freeze({tier:'lowerMobile',factoryComponents:30,materialBatches:6,spokeStride:2,raisedBadge:false,intakeHardware:false,lugBolts:false,handleBackplates:true,secondaryDressing:false,reflectionCadence:4,particleDivider:3})
  });
  function normalizeTier(tier){return QUALITY[tier]?tier:(tier==='desktop'||tier==='high'?'richDesktop':tier==='mobile'||tier==='low'?'lowerMobile':'balanced');}
  function qualityPlan(tier='balanced',distance=0){
    const id=normalizeTier(tier),base=QUALITY[id],far=finite(distance,'vehicle distance')>70;
    return Object.freeze({...base,schema:QUALITY_SCHEMA,tier:id,distanceM:Math.max(0,Number(distance)||0),raisedBadge:base.raisedBadge&&!far,intakeHardware:base.intakeHardware&&!far,lugBolts:base.lugBolts&&!far,protectedGeometry:Object.freeze({factoryComponents:30,frontOnlyLowerBodyKit:true,sunroof:true,wheels:true,registrationPlate:true,mayDropFactoryPanels:false,mayDropFrontTreatment:false})});
  }

  function ackermann(steer,speedMps=0){
    const requested=clamp(steer,-1,1),speed=Math.abs(Number(speedMps)||0),base=Math.abs(requested)*.52/(1+speed/30);
    if(base<1e-8)return Object.freeze({frontLeft:0,frontRight:0,base:0});
    const wheelbase=2.51,track=1.65,radius=wheelbase/Math.tan(base),inner=Math.atan(wheelbase/Math.max(.25,radius-track/2)),outer=Math.atan(wheelbase/(radius+track/2));
    // Renderer local-Y rotation is opposite the simulation's clockwise steering sign.
    if(requested>0)return Object.freeze({frontLeft:-outer,frontRight:-inner,base:-base});
    return Object.freeze({frontLeft:inner,frontRight:outer,base:base});
  }
  function vehicleMotion(car={},time=0){
    const speed=Math.abs(Number(car.forwardSpeed)||0),distance=Math.abs(Number(car.distance)||0),surface=String(car.surface||'asphalt');
    const rough=surface==='grass'?.95:surface==='gravel'?.72:surface==='concrete'?.20:.28;
    const activity=clamp(speed/18,0,1),phase=distance*2.15;
    const roll=clamp(Number(car.roll)||0,-.12,.12),pitch=clamp(Number(car.pitch)||0,-.09,.09);
    const travel=(side,axle,offset)=>clamp((Math.sin(phase+offset)*.010+Math.sin(phase*.37+offset*1.7)*.005)*rough*activity-side*roll*.11+axle*pitch*.075,-.031,.031);
    const suspension=Object.freeze({
      frontLeft:travel(-1,-1,.25),frontRight:travel(1,-1,1.45),rearLeft:travel(-1,1,2.70),rearRight:travel(1,1,3.85)
    });
    const average=(suspension.frontLeft+suspension.frontRight+suspension.rearLeft+suspension.rearRight)/4;
    const bodyHeave=clamp(average*.42+Math.sin(phase*.55)*.003*activity*rough,-.012,.012);
    const steering=ackermann(Number(car.steer)||0,speed);
    return Object.freeze({schema:MOTION_SCHEMA,time:Number(time)||0,bodyHeave,bodyPitch:clamp((suspension.rearLeft+suspension.rearRight-suspension.frontLeft-suspension.frontRight)*.13,-.009,.009),bodyRoll:clamp((suspension.frontRight+suspension.rearRight-suspension.frontLeft-suspension.rearLeft)*.11,-.009,.009),suspension,steering,wheelSpin:Number(car.wheelSpin)||0});
  }

  function curve(value,deadzone,exponent){
    const v=clamp(value,-1,1),m=Math.abs(v);if(m<=deadzone)return 0;return Math.sign(v)*Math.pow((m-deadzone)/(1-deadzone),exponent);
  }
  function approach(current,target,rate,dt){const step=Math.max(0,Number(rate)||0)*Math.max(0,Number(dt)||0);return current<target?Math.min(target,current+step):Math.max(target,current-step);}
  function createInputState(){return {schema:'reborn-driving-input-state-v1',steer:0,throttle:0,brake:0,lastSource:'keyboard'};}
  function shapeInput(state,raw={},dt=1/120,source='keyboard',speedMps=0,contract=null){
    const targetState=state&&typeof state==='object'?state:createInputState(),id=['keyboard','controller','touch'].includes(source)?source:'keyboard';
    const tune=contract?.sources?.[id]||({keyboard:{steerDeadzone:0,steerExponent:1,steerRise:7.2,steerFall:9.5,throttleRise:5.5,throttleFall:8,brakeRise:8,brakeFall:10},controller:{steerDeadzone:.08,steerExponent:1.42,steerRise:12,steerFall:14,throttleRise:8,throttleFall:10,brakeRise:10,brakeFall:12},touch:{steerDeadzone:.06,steerExponent:1.24,steerRise:9.5,steerFall:12,throttleRise:7,throttleFall:9,brakeRise:9,brakeFall:11}}[id]);
    let steer=curve(Number(raw.steer)||0,Number(tune.steerDeadzone)||0,Number(tune.steerExponent)||1);
    const speed=clamp(Math.abs(Number(speedMps)||0)/34,0,1),authority=1-speed*.28;
    steer*=authority;
    const steerRate=Math.abs(steer)>Math.abs(Number(targetState.steer)||0)?tune.steerRise:tune.steerFall;
    targetState.steer=approach(Number(targetState.steer)||0,steer,steerRate,dt);
    targetState.throttle=approach(Number(targetState.throttle)||0,clamp(Number(raw.throttle)||0,-1,1),Math.abs(raw.throttle)>Math.abs(Number(targetState.throttle)||0)?tune.throttleRise:tune.throttleFall,dt);
    targetState.brake=approach(Number(targetState.brake)||0,clamp(Number(raw.brake)||0,0,1),Number(raw.brake)>Number(targetState.brake||0)?tune.brakeRise:tune.brakeFall,dt);
    targetState.lastSource=id;
    return Object.freeze({steer:clamp(targetState.steer,-1,1),throttle:clamp(targetState.throttle,-1,1),brake:clamp(targetState.brake,0,1),handbrake:!!raw.handbrake,boost:!!raw.boost,source:id,steeringAuthority:authority});
  }
  function validateInputContract(value){
    if(!value||value.schema!==INPUT_SCHEMA)fail('Unsupported driving input tune schema');
    equal(value.simulation?.fixedStepHz,120,'input fixed-step rate');
    for(const id of ['keyboard','controller','touch']){const source=value.sources?.[id];if(!source)fail('Missing input source: '+id);for(const key of ['steerDeadzone','steerExponent','steerRise','steerFall','throttleRise','throttleFall','brakeRise','brakeFall'])finite(source[key],id+' '+key);}
    if(value.approval?.physicalControllerEvidence!=='pending'||value.approval?.physicalTouchEvidence!=='pending')fail('Physical input approval may not be inferred');
    return Object.freeze({ok:true,schema:INPUT_SCHEMA,sources:['keyboard','controller','touch'],physicalEvidence:'pending'});
  }

  function validateCaptureContract(value,routeContract,world){
    if(!value||value.schema!==CAPTURE_SCHEMA)fail('Unsupported route capture schema');
    equal(value.routeContractId,routeContract?.id,'route contract id');
    equal(value.world?.mapName,world?.mapName,'capture world name');equal(value.world?.seed,world?.seed,'capture world seed');equal(value.world?.version,world?.version,'capture world version');
    const captureIds=new Set((routeContract?.checkpoints||[]).map(item=>item.captureId)),scenes=array(value.scenes,'capture scenes');
    if(scenes.length!==captureIds.size)fail('Every route checkpoint requires one fixed capture scene');
    const seen=new Set();for(const scene of scenes){const id=text(scene.id,'capture id');if(seen.has(id))fail('Duplicate capture id: '+id);seen.add(id);if(!captureIds.has(id))fail('Capture does not belong to the route: '+id);for(const key of ['x','z','yaw'])finite(scene.car?.[key],id+' car '+key);for(const key of ['x','z'])finite(scene.target?.[key],id+' target '+key);const camera=scene.camera;if(!camera||!Array.isArray(camera.eye)||!Array.isArray(camera.target)||camera.eye.length!==3||camera.target.length!==3||!camera.eye.concat(camera.target).every(Number.isFinite))fail('Capture requires a finite frozen camera: '+id);text(camera.rig,id+' camera rig');if(!['clear','rain','night'].includes(scene.weather))fail('Unsupported capture weather: '+scene.weather);}
    for(const id of captureIds)if(!seen.has(id))fail('Missing route capture: '+id);
    for(const id of ['richDesktop','lowerMobile']){const tier=value.tiers?.[id];if(!tier)fail('Missing route capture tier: '+id);const dimensions=array(tier.dimensions,id+' dimensions');if(dimensions.length!==2||!dimensions.every(Number.isInteger))fail(id+' dimensions must be integer width and height');if(tier.mayDropButtercupPanels!==false||tier.mayDropRouteCriticalObjects!==false)fail(id+' may not hide protected content');}
    if(value.approval?.ownerVisualApproval!=='pending'||value.approval?.physicalDesktopEvidence!=='pending'||value.approval?.physicalMobileEvidence!=='pending')fail('Capture contract may not infer human or device approval');
    return Object.freeze({ok:true,schema:CAPTURE_SCHEMA,sceneCount:scenes.length,tiers:['richDesktop','lowerMobile'],ownerVisualApproval:'pending'});
  }
  function capturePlan(value,id,tier='richDesktop'){
    const scene=(value?.scenes||[]).find(item=>item.id===id);if(!scene)fail('Unknown route capture scene: '+id);const selected=value.tiers?.[tier];if(!selected)fail('Unknown route capture tier: '+tier);
    return Object.freeze({schema:'reborn-route-capture-plan-v1',id:scene.id,label:scene.label,section:scene.section,checkpointId:scene.checkpointId,road:scene.road,weather:scene.weather,car:Object.freeze(clone(scene.car)),target:Object.freeze(clone(scene.target)),camera:Object.freeze({rig:scene.camera.rig,eye:Object.freeze([...scene.camera.eye]),target:Object.freeze([...scene.camera.target])}),cameraStyle:Number.isInteger(scene.cameraStyle)?scene.cameraStyle:0,dimensions:Object.freeze([...selected.dimensions]),tier,quality:qualityPlan(tier,0)});
  }

  const ROUTE_DRESSING=Object.freeze([
    Object.freeze({id:'mill-entry-sign',captureId:'slice-town-mill',mesh:'box',x:3753.8,y:1.35,z:4222.7,sx:2.7,sy:2.2,sz:.24,color:'#d9d2bd',yaw:-1.69,material:'standard',routeCritical:true}),
    Object.freeze({id:'mill-entry-pier-a',captureId:'slice-town-mill',mesh:'box',x:3752.1,y:.95,z:4219.9,sx:.62,sy:1.9,sz:.62,color:'#74483d',yaw:0,material:'brick',routeCritical:true}),
    Object.freeze({id:'mill-entry-pier-b',captureId:'slice-town-mill',mesh:'box',x:3755.6,y:.95,z:4220.3,sx:.62,sy:1.9,sz:.62,color:'#74483d',yaw:0,material:'brick',routeCritical:true}),
    Object.freeze({id:'market-road-sign',captureId:'slice-neighborhood-market',mesh:'box',x:3358.8,y:1.45,z:4615.4,sx:2.3,sy:1.2,sz:.18,color:'#d8d4bf',yaw:.31,material:'standard',routeCritical:true}),
    Object.freeze({id:'market-mailbox',captureId:'slice-neighborhood-market',mesh:'box',x:3361.3,y:.75,z:4607.7,sx:.65,sy:.72,sz:.95,color:'#47514c',yaw:.31,material:'metal',secondaryDetail:true}),
    Object.freeze({id:'hannaford-pylon',captureId:'slice-commercial-hannaford',mesh:'box',x:3139.2,y:4.3,z:4880.3,sx:4.4,sy:7.2,sz:.48,color:'#d8d9d2',yaw:.035,material:'standard',routeCritical:true}),
    Object.freeze({id:'hannaford-sign-face',captureId:'slice-commercial-hannaford',mesh:'box',x:3139.2,y:5.7,z:4880.0,sx:3.8,sy:2.1,sz:.18,color:'#8aa994',yaw:.035,material:'standard',routeCritical:true}),
    Object.freeze({id:'riverside-farm-sign',captureId:'slice-rural-riverside',mesh:'box',x:3052.7,y:1.55,z:6540.2,sx:3.4,sy:1.4,sz:.22,color:'#d6c7a2',yaw:-1.24,material:'standard',routeCritical:true}),
    Object.freeze({id:'riverside-fence-a',captureId:'slice-rural-riverside',mesh:'box',x:3049.0,y:.62,z:6545.0,sx:.18,sy:1.2,sz:12,color:'#8c775a',yaw:-1.24,material:'standard',secondaryDetail:true}),
    Object.freeze({id:'downtown-planter-a',captureId:'slice-return-downtown',mesh:'box',x:4060.5,y:.32,z:4375.8,sx:1.5,sy:.62,sz:1.5,color:'#756e62',yaw:0,material:'standard',secondaryDetail:true}),
    Object.freeze({id:'downtown-planter-b',captureId:'slice-return-downtown',mesh:'box',x:4063.0,y:.32,z:4383.0,sx:1.5,sy:.62,sz:1.5,color:'#756e62',yaw:0,material:'standard',secondaryDetail:true})
  ]);
  function routeDressing(tier='richDesktop'){const plan=qualityPlan(tier,0);return ROUTE_DRESSING.filter(item=>plan.secondaryDressing||!item.secondaryDetail).map(clone);}

  return Object.freeze({FINISH_SCHEMA,INPUT_SCHEMA,CAPTURE_SCHEMA,MOTION_SCHEMA,QUALITY_SCHEMA,MATERIAL_ROLES,MATERIALS,TIER_ORDER,validateFinishContract,roleForPath,materialFor,qualityPlan,ackermann,vehicleMotion,createInputState,shapeInput,validateInputContract,validateCaptureContract,capturePlan,routeDressing});
});
