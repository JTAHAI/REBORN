(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornVerticalSlice=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const OWNER_SCHEMA='reborn-buttercup-owner-reference-v1';
  const VEHICLE_SCHEMA='reborn-buttercup-production-contract-v1';
  const DRIVING_SCHEMA='reborn-driving-camera-target-v1';
  const ROUTE_SCHEMA='reborn-north-berwick-vertical-slice-v1';
  const STATE_SCHEMA='reborn-vertical-drive-state-v1';
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(n))?Number(n):min));
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  function fail(message){throw new Error(message);}
  function array(value,name){if(!Array.isArray(value))fail(name+' must be an array');return value;}
  function text(value,name){if(typeof value!=='string'||!value.trim())fail(name+' must be non-empty text');return value.trim();}
  function finite(value,name){if(!Number.isFinite(Number(value)))fail(name+' must be finite');return Number(value);}
  function equal(actual,expected,name){if(actual!==expected)fail(name+' differs from the approved contract');}

  function validateOwnerReference(value){
    if(!value||value.schema!==OWNER_SCHEMA)fail('Unsupported Buttercup owner-reference schema');
    equal(value.identity?.name,'Buttercup','Buttercup name');
    equal(value.identity?.modelYearDesignation,'1999.5','Buttercup model-year designation');
    equal(value.identity?.manufacturer,'Volkswagen','Buttercup manufacturer');
    equal(value.identity?.model,'Jetta','Buttercup model');
    equal(value.identity?.generation,'MkIV','Buttercup generation');
    equal(value.identity?.bodyStyle,'four-door sedan','Buttercup body style');
    equal(value.exterior?.paintPresentation,'black','Buttercup paint presentation');
    if(value.exterior?.frontShape!=='rounded MkIV nose')fail('Buttercup must retain the rounded MkIV nose');
    if(value.exterior?.bodyKit?.scope!=='front-only lower body kit')fail('Buttercup body kit must remain front-only');
    if(value.exterior?.remainingBodyLines!=='factory MkIV')fail('Buttercup must retain factory MkIV body lines outside the front lower kit');
    const priority=array(value.sourcePriority,'sourcePriority');
    if(priority[0]!=='owner photographs' || priority[1]!=='owner-confirmed statements')fail('Owner evidence must outrank concepts and generic references');
    if(value.referenceMedia?.distribution!=='reference-only-until-separately-approved')fail('Owner photographs must remain reference-only');
    const unknowns=new Set(array(value.explicitUnknowns,'explicitUnknowns'));
    for(const required of ['exact engine','transmission','factory trim','paint code','wheel make and size','body-kit manufacturer and dimensions','suspension drop','interior specification'])if(!unknowns.has(required))fail('Missing explicit unknown: '+required);
    if(value.approval?.ownerVisualApproval!=='pending')fail('Owner visual approval may not be inferred');
    return Object.freeze({ok:true,schema:OWNER_SCHEMA,identity:'1999.5 Volkswagen Jetta MkIV / Buttercup',approval:value.approval.ownerVisualApproval,unknowns:[...unknowns]});
  }

  function validateVehicleContract(value,owner,oracle){
    const ownerResult=validateOwnerReference(owner);
    if(!value||value.schema!==VEHICLE_SCHEMA)fail('Unsupported Buttercup production contract schema');
    if(!oracle||oracle.schema!=='reborn-mkiv-component-oracle-v1')fail('Production contract requires the independent MkIV component oracle');
    equal(value.ownerReferenceSchema,OWNER_SCHEMA,'owner-reference schema');
    equal(value.sourceModel?.sha256,oracle.source.sha256,'source model SHA-256');
    equal(value.sourceModel?.bytes,oracle.source.bytes,'source model byte length');
    equal(value.componentOracle?.schema,oracle.schema,'component oracle schema');
    equal(value.componentOracle?.componentCount,oracle.totals.componentCount,'component count');
    equal(value.componentOracle?.sourcePrimitiveCount,oracle.totals.sourcePrimitiveCount,'source primitive count');
    equal(value.componentOracle?.vertexCount,oracle.totals.vertexCount,'vertex count');
    equal(value.componentOracle?.triangleCount,oracle.totals.triangleCount,'triangle count');
    equal(value.componentOracle?.expectedRuntimeMaterialBatches,oracle.contract.expectedMaterialBatchesAfterRuntimeMerge,'runtime material-batch count');
    if(JSON.stringify(value.componentOracle?.gameBounds)!==JSON.stringify(oracle.totals.gameBounds))fail('Game-space bounds differ from component oracle');
    const excluded=array(value.componentOracle?.excluded,'excluded component rules');
    if(JSON.stringify(excluded)!==JSON.stringify(oracle.contract.excluded))fail('Excluded component rules differ from the component oracle');
    const required=new Set(array(value.identityProtection?.requiredComponents,'required components'));
    for(const component of oracle.contract.criticalComponents)if(!required.has(component))fail('Missing protected component: '+component);
    if(value.identityProtection?.bodyKitScope!=='front-only-lower-overlay')fail('Production contract may not extend the owner body kit beyond the front lower overlay');
    if(value.identityProtection?.genericSedanSubstitutionAllowed!==false)fail('Generic sedan substitution must fail closed');
    if(value.runtime?.failurePolicy!=='fail-closed-to-established-fallback')fail('Vehicle import must fail closed');
    if(value.runtime?.protectedRenderRole!=='hero')fail('Buttercup must keep the hero render role');
    if(value.qualityTiers?.lowerMobile?.mayDropButtercupPanels!==false)fail('Lower mobile tier may not drop Buttercup panels');
    if(value.qualityTiers?.lowerMobile?.mayDropMissionCriticalObjects!==false)fail('Lower mobile tier may not drop mission-critical objects');
    if(value.replacementPolicy?.requiresOwnerReview!==true||value.replacementPolicy?.requiresPermittedLicense!==true||value.replacementPolicy?.requiresDemonstrablyMoreFaithful!==true)fail('Replacement policy is incomplete');
    return Object.freeze({ok:true,schema:VEHICLE_SCHEMA,owner:ownerResult.identity,modelSha256:oracle.source.sha256,components:oracle.totals.componentCount,sourcePrimitives:oracle.totals.sourcePrimitiveCount,triangles:oracle.totals.triangleCount,materialBatches:oracle.contract.expectedMaterialBatchesAfterRuntimeMerge});
  }

  const CAMERA_RIGS=Object.freeze([
    Object.freeze({id:'chase',label:'THIRD PERSON',distance:6.45,height:1.92,targetLead:6.1,targetHeight:.94,sideOffset:.30,turnLead:.38,speedDistance:.55,speedHeight:.25,speedLead:2.25,followRate:11,reducedRate:18}),
    Object.freeze({id:'wide',label:'WIDE THIRD',distance:15.15,height:6.15,targetLead:7.4,targetHeight:1.02,sideOffset:0,turnLead:.24,speedDistance:.75,speedHeight:.38,speedLead:2.8,followRate:9,reducedRate:16}),
    Object.freeze({id:'driver',label:'DRIVER VIEW',distance:-1.25,height:1.31,targetLead:34,targetHeight:1.37,sideOffset:-.18,turnLead:.08,speedDistance:0,speedHeight:.04,speedLead:3.5,followRate:35,reducedRate:35})
  ]);
  function cameraPlan(car,style=0,options={}){
    if(!car||![car.x,car.z,car.yaw].every(Number.isFinite))fail('Camera plan requires a finite car pose');
    const index=clamp(Math.trunc(style),0,CAMERA_RIGS.length-1),rig=CAMERA_RIGS[index];
    const portrait=options.portrait===true,reducedMotion=options.reducedMotion===true,boosting=car.boosting===true&&!reducedMotion;
    const speedMps=Math.max(0,Math.abs(Number.isFinite(car.forwardSpeed)?car.forwardSpeed:Math.hypot(Number(car.vx)||0,Number(car.vz)||0))),speed=clamp(speedMps/34,0,1);
    const yaw=Number.isFinite(options.yaw)?Number(options.yaw):car.yaw,turn=clamp(Number(car.yawRate)||0,-1.4,1.4);
    const fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw);
    let distance=rig.distance+rig.speedDistance*speed+(boosting&&index!==2?1.05:0),height=rig.height+rig.speedHeight*speed;
    if(portrait&&index!==2){distance+=1.45;height+=.58;}
    const side=rig.sideOffset+turn*rig.turnLead,targetLead=rig.targetLead+rig.speedLead*speed;
    let eye,target;
    if(index===2){
      const carFx=Math.sin(car.yaw),carFz=-Math.cos(car.yaw),carRx=Math.cos(car.yaw),carRz=Math.sin(car.yaw);
      eye=[car.x+carFx*1.25+carRx*side,height,car.z+carFz*1.25+carRz*side];
      target=[car.x+carFx*targetLead+carRx*turn*1.2,rig.targetHeight+speed*.05,car.z+carFz*targetLead+carRz*turn*1.2];
    }else{
      eye=[car.x-fx*distance+rx*side,height,car.z-fz*distance+rz*side];
      target=[car.x+fx*targetLead+rx*turn*1.15,rig.targetHeight+speed*.11,car.z+fz*targetLead+rz*turn*1.15];
    }
    if(!eye.concat(target).every(Number.isFinite))fail('Camera plan produced non-finite coordinates');
    return Object.freeze({schema:'reborn-camera-plan-v1',rig:rig.id,label:rig.label,eye:Object.freeze(eye),target:Object.freeze(target),followRate:index===2?rig.followRate:(reducedMotion?rig.reducedRate:rig.followRate),speedMps,portrait,reducedMotion});
  }

  function worldTarget(world,checkpoint){
    if(checkpoint.source==='spawn')return {id:checkpoint.id,name:checkpoint.name,x:world.spawn.x,z:world.spawn.z,arrivalRadiusM:checkpoint.arrivalRadiusM,section:checkpoint.section,captureId:checkpoint.captureId};
    const landmark=(world.landmarks||[]).find(item=>item.id===checkpoint.landmarkId);
    if(!landmark)fail('Vertical-slice landmark is absent from the exact world: '+checkpoint.landmarkId);
    return {id:checkpoint.id,name:checkpoint.name||landmark.name,x:landmark.x,z:landmark.z,arrivalRadiusM:checkpoint.arrivalRadiusM,section:checkpoint.section,captureId:checkpoint.captureId,landmarkId:landmark.id};
  }
  function validateRouteContract(value,world){
    if(!value||value.schema!==ROUTE_SCHEMA)fail('Unsupported North Berwick vertical-slice schema');
    if(!world?.northBerwick)fail('Vertical slice requires the North Berwick production world');
    equal(value.world?.mapName,world.mapName,'vertical-slice world name');
    equal(value.world?.seed,world.seed,'vertical-slice world seed');
    equal(value.world?.version,world.version,'vertical-slice world version');
    const checkpoints=array(value.checkpoints,'vertical-slice checkpoints');if(checkpoints.length<5)fail('Vertical slice requires at least five checkpoints');
    const ids=new Set(),sections=new Set();
    for(const checkpoint of checkpoints){
      const id=text(checkpoint.id,'checkpoint id');if(ids.has(id))fail('Duplicate checkpoint id: '+id);ids.add(id);
      finite(checkpoint.arrivalRadiusM,'checkpoint arrival radius');if(checkpoint.arrivalRadiusM<20||checkpoint.arrivalRadiusM>160)fail('Checkpoint arrival radius is outside the reviewed envelope');
      sections.add(text(checkpoint.section,'checkpoint section'));worldTarget(world,checkpoint);
    }
    for(const required of ['town','neighborhood','commercial','rural','return'])if(!sections.has(required))fail('Vertical slice is missing section: '+required);
    const interactions=new Set(array(value.requiredInteractions,'required interactions'));
    for(const required of ['map','weather-change','pause-resume','photo-capture','local-save-resume'])if(!interactions.has(required))fail('Vertical slice is missing interaction: '+required);
    const range=array(value.acceptance?.mappedDistanceM,'mapped distance range');if(range.length!==2||!range.every(Number.isFinite)||range[0]>=range[1])fail('Mapped-distance acceptance range is invalid');
    if(value.acceptance?.ownerVisualApproval!=='pending')fail('Route contract may not infer owner approval');
    return Object.freeze({ok:true,schema:ROUTE_SCHEMA,id:value.id,checkpointCount:checkpoints.length,sections:[...sections],requiredInteractions:[...interactions]});
  }
  function buildRoutePlan(world,contract,Router,context={}){
    validateRouteContract(contract,world);if(typeof Router!=='function')fail('Production route planner is unavailable');
    const router=new Router(world),legs=[];let cursor={x:world.spawn.x,z:world.spawn.z,name:'Downtown North Berwick start'},total=0;
    for(const checkpoint of contract.checkpoints){
      const target=worldTarget(world,checkpoint),route=router.route(cursor,target,checkpoint.profile||'direct',context);
      if(!route?.ok)fail('Vertical-slice leg could not route to '+target.name+': '+(route?.reason||'unknown route failure'));
      legs.push({index:legs.length,id:checkpoint.id,section:checkpoint.section,captureId:checkpoint.captureId,start:{x:cursor.x,z:cursor.z,name:cursor.name},target,route});
      total+=route.distanceM;cursor=target;
    }
    const range=contract.acceptance.mappedDistanceM;if(total<range[0]||total>range[1])fail('Mapped vertical-slice distance '+Math.round(total)+' m is outside '+range[0]+'–'+range[1]+' m');
    return Object.freeze({schema:'reborn-vertical-slice-route-plan-v1',contractId:contract.id,totalDistanceM:total,totalMiles:total/1609.344,targetMinutes:clone(contract.acceptance.targetMinutes),legs:Object.freeze(legs)});
  }

  class DriveController{
    constructor(contract,plan){
      if(!contract||!plan||plan.contractId!==contract.id)fail('Drive controller requires a matching contract and route plan');
      this.contract=contract;this.plan=plan;this.reset();
    }
    reset(){this.state={schema:STATE_SCHEMA,contractId:this.contract.id,active:false,complete:false,checkpointIndex:0,elapsedSeconds:0,visited:[],interactions:Object.fromEntries(this.contract.requiredInteractions.map(id=>[id,false])),startedAt:null,completedAt:null};return this.capture();}
    start(at=0){this.reset();this.state.active=true;this.state.startedAt=Number.isFinite(at)?at:0;return this.capture();}
    current(){return this.state.complete?null:this.plan.legs[this.state.checkpointIndex]||null;}
    markInteraction(id){if(Object.prototype.hasOwnProperty.call(this.state.interactions,id))this.state.interactions[id]=true;return this.capture();}
    tick(position,dt=0){
      if(!this.state.active||this.state.complete)return {advanced:false,complete:this.state.complete,current:this.current(),state:this.capture()};
      this.state.elapsedSeconds+=Math.max(0,Number(dt)||0);const leg=this.current();if(!leg||!position||![position.x,position.z].every(Number.isFinite))return {advanced:false,complete:false,current:leg,state:this.capture()};
      const distance=Math.hypot(position.x-leg.target.x,position.z-leg.target.z);if(distance>leg.target.arrivalRadiusM)return {advanced:false,complete:false,distance,current:leg,state:this.capture()};
      this.state.visited.push({id:leg.id,elapsedSeconds:this.state.elapsedSeconds});this.state.checkpointIndex++;
      if(this.state.checkpointIndex>=this.plan.legs.length){this.state.active=false;this.state.complete=true;this.state.completedAt=this.state.elapsedSeconds;}
      return {advanced:true,arrived:leg,complete:this.state.complete,current:this.current(),missingInteractions:Object.entries(this.state.interactions).filter(([,done])=>!done).map(([id])=>id),state:this.capture()};
    }
    capture(){return clone(this.state);}
    restore(value){
      if(!value||value.schema!==STATE_SCHEMA||value.contractId!==this.contract.id)fail('Vertical-drive state does not match this contract');
      if(!Number.isInteger(value.checkpointIndex)||value.checkpointIndex<0||value.checkpointIndex>this.plan.legs.length)fail('Vertical-drive checkpoint index is invalid');
      const interactions={};for(const id of this.contract.requiredInteractions)interactions[id]=value.interactions?.[id]===true;
      this.state={schema:STATE_SCHEMA,contractId:this.contract.id,active:value.active===true,complete:value.complete===true,checkpointIndex:value.checkpointIndex,elapsedSeconds:Math.max(0,Number(value.elapsedSeconds)||0),visited:Array.isArray(value.visited)?clone(value.visited):[],interactions,startedAt:Number.isFinite(value.startedAt)?value.startedAt:null,completedAt:Number.isFinite(value.completedAt)?value.completedAt:null};
      if(this.state.complete)this.state.active=false;return this.capture();
    }
  }

  return Object.freeze({OWNER_SCHEMA,VEHICLE_SCHEMA,DRIVING_SCHEMA,ROUTE_SCHEMA,STATE_SCHEMA,CAMERA_RIGS,validateOwnerReference,validateVehicleContract,cameraPlan,validateRouteContract,buildRoutePlan,DriveController});
});
