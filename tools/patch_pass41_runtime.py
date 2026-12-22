#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'src/website'
PATH = ROOT / 'play/index.html'
text = PATH.read_text(encoding='utf-8')


def replace_once(old: str, new: str, label: str) -> None:
    global text
    count = text.count(old)
    if count != 1:
        raise SystemExit(f'{label}: expected exactly one match, found {count}')
    text = text.replace(old, new, 1)

replace_once(
"""  function rng(seed = 995) {
    let t = seed >>> 0;
    return () => { t += 0x6D2B79F5; let n = Math.imul(t ^ t >>> 15, 1 | t); n ^= n + Math.imul(n ^ n >>> 7, 61 | n); return ((n ^ n >>> 14) >>> 0) / 4294967296; };
  }
""",
"""  function rng(seed = 995) {
    let t = seed >>> 0;
    const next = () => { t = (t + 0x6D2B79F5) >>> 0; let n = Math.imul(t ^ t >>> 15, 1 | t); n ^= n + Math.imul(n ^ n >>> 7, 61 | n); return ((n ^ n >>> 14) >>> 0) / 4294967296; };
    next.getState = () => t >>> 0;
    next.setState = value => { if (!Number.isFinite(value)) throw new TypeError('Random state must be finite.'); t = Number(value) >>> 0; return t; };
    return next;
  }
""",
'rng state contract')

replace_once(
"""  class SpatialHash {
    constructor(cell = 40) { this.cell = cell; this.cells = new Map(); }
    insert(o) {
      for (let x = Math.floor((o.x - o.w / 2) / this.cell); x <= Math.floor((o.x + o.w / 2) / this.cell); x++)
        for (let z = Math.floor((o.z - o.d / 2) / this.cell); z <= Math.floor((o.z + o.d / 2) / this.cell); z++) {
          const k = x + ',' + z; if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(o);
        }
    }
    query(x, z, r = 4) {
      const found = new Set();
      for (let i = Math.floor((x - r) / this.cell); i <= Math.floor((x + r) / this.cell); i++)
        for (let j = Math.floor((z - r) / this.cell); j <= Math.floor((z + r) / this.cell); j++)
          for (const o of this.cells.get(i + ',' + j) || []) found.add(o);
      return found;
    }
  }
""",
"""  // Collision footprints use the same Y-axis rotation convention as the renderer:
  // worldX = cos(yaw)*localX + sin(yaw)*localZ
  // worldZ = -sin(yaw)*localX + cos(yaw)*localZ
  function footprintFrame(o) {
    const x=Number(o?.x),z=Number(o?.z),w=Math.max(0,Number(o?.w)||0),d=Math.max(0,Number(o?.d)||0),yaw=Number.isFinite(o?.yaw)?Number(o.yaw):0;
    const c=Math.cos(yaw),s=Math.sin(yaw),hw=w/2,hd=d/2;
    return {x,z,w,d,yaw,c,s,hw,hd};
  }
  function footprintAabb(o,padding=0) {
    const f=footprintFrame(o),pad=Math.max(0,Number(padding)||0),extentX=Math.abs(f.c)*f.hw+Math.abs(f.s)*f.hd+pad,extentZ=Math.abs(f.s)*f.hw+Math.abs(f.c)*f.hd+pad;
    return {minX:f.x-extentX,maxX:f.x+extentX,minZ:f.z-extentZ,maxZ:f.z+extentZ};
  }
  function footprintLocal(o,x,z) {
    const f=footprintFrame(o),dx=x-f.x,dz=z-f.z;
    return {frame:f,x:f.c*dx-f.s*dz,z:f.s*dx+f.c*dz};
  }
  function footprintWorldVector(frame,x,z) { return {x:frame.c*x+frame.s*z,z:-frame.s*x+frame.c*z}; }
  function pointInFootprint(o,x,z,padding=0) {
    const p=footprintLocal(o,x,z),pad=Math.max(0,Number(padding)||0);
    return Math.abs(p.x)<=p.frame.hw+pad&&Math.abs(p.z)<=p.frame.hd+pad;
  }
  function circleFootprintContact(o,x,z,radius=0) {
    const p=footprintLocal(o,x,z),f=p.frame,r=Math.max(0,Number(radius)||0),qx=clamp(p.x,-f.hw,f.hw),qz=clamp(p.z,-f.hd,f.hd),dx=p.x-qx,dz=p.z-qz,len=Math.hypot(dx,dz);
    let nx,nz,penetration;
    if(len>1e-9){penetration=r-len;if(penetration<=0)return null;nx=dx/len;nz=dz/len;}
    else{
      const edges=[{v:p.x+f.hw,x:-1,z:0},{v:f.hw-p.x,x:1,z:0},{v:p.z+f.hd,x:0,z:-1},{v:f.hd-p.z,x:0,z:1}].sort((a,b)=>a.v-b.v),edge=edges[0];
      nx=edge.x;nz=edge.z;penetration=r+Math.max(0,edge.v);
    }
    const normal=footprintWorldVector(f,nx,nz);
    return {normalX:normal.x,normalZ:normal.z,penetration,localX:p.x,localZ:p.z,closestLocalX:qx,closestLocalZ:qz};
  }
  function segmentIntersectsFootprint(o,a,b,padding=0) {
    if(!a||!b||![a.x,a.z,b.x,b.z].every(Number.isFinite))return false;
    const p0=footprintLocal(o,a.x,a.z),p1=footprintLocal(o,b.x,b.z),halfX=p0.frame.hw+Math.max(0,Number(padding)||0),halfZ=p0.frame.hd+Math.max(0,Number(padding)||0),dx=p1.x-p0.x,dz=p1.z-p0.z;
    let lo=0,hi=1;
    for(const [start,delta,half] of [[p0.x,dx,halfX],[p0.z,dz,halfZ]]){
      if(Math.abs(delta)<1e-12){if(start<-half||start>half)return false;continue;}
      let aT=(-half-start)/delta,bT=(half-start)/delta;if(aT>bT)[aT,bT]=[bT,aT];lo=Math.max(lo,aT);hi=Math.min(hi,bT);if(lo>hi)return false;
    }
    return hi>=0&&lo<=1;
  }
  function worldIdentity(world) {
    if(!world||typeof world!=='object')return '';
    return [world.northBerwick?'north-berwick':'blackwater',Number(world.seed)||0,String(world.version||''),world.roads?.length||0,world.buildings?.length||0,world.pickups?.length||0].join(':');
  }
  const cloneState = value => value==null?value:JSON.parse(JSON.stringify(value));
  class SpatialHash {
    constructor(cell = 40) { this.cell = cell; this.cells = new Map(); }
    insert(o) {
      const bounds=footprintAabb(o);
      for (let x = Math.floor(bounds.minX / this.cell); x <= Math.floor(bounds.maxX / this.cell); x++)
        for (let z = Math.floor(bounds.minZ / this.cell); z <= Math.floor(bounds.maxZ / this.cell); z++) {
          const k = x + ',' + z; if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(o);
        }
    }
    queryAabb(minX,minZ,maxX,maxZ) {
      const found = new Set(),left=Math.min(minX,maxX),right=Math.max(minX,maxX),top=Math.min(minZ,maxZ),bottom=Math.max(minZ,maxZ);
      for (let i = Math.floor(left / this.cell); i <= Math.floor(right / this.cell); i++)
        for (let j = Math.floor(top / this.cell); j <= Math.floor(bottom / this.cell); j++)
          for (const o of this.cells.get(i + ',' + j) || []) found.add(o);
      return found;
    }
    query(x, z, r = 4) { const radius=Math.max(0,Number(r)||0);return this.queryAabb(x-radius,z-radius,x+radius,z+radius); }
  }
""",
'oriented footprint helpers and spatial hash')

replace_once(
"""  function resolveWorld(c,world) {
    const radius=1.16;
    for(const b of world.hash.query(c.x,c.z,radius+1)) {
      const minX=b.x-b.w/2,maxX=b.x+b.w/2,minZ=b.z-b.d/2,maxZ=b.z+b.d/2;
      let nx=c.x-clamp(c.x,minX,maxX),nz=c.z-clamp(c.z,minZ,maxZ),len=Math.hypot(nx,nz),penetration=radius-len;
      if(penetration<=0)continue;
      if(len<.00001){ const edges=[{v:c.x-minX,nx:-1,nz:0},{v:maxX-c.x,nx:1,nz:0},{v:c.z-minZ,nx:0,nz:-1},{v:maxZ-c.z,nx:0,nz:1}].sort((a,b)=>a.v-b.v);nx=edges[0].nx;nz=edges[0].nz;penetration=radius+edges[0].v; }
      else{nx/=len;nz/=len;}
      c.x+=nx*penetration;c.z+=nz*penetration;
      const impact=c.vx*nx+c.vz*nz;
      if(impact<0){c.vx-=impact*1.2*nx;c.vz-=impact*1.2*nz;damage(c,Math.max(0,-impact-3)*1.4);}
    }
    const b=world.bounds;
    for(const [key,vel,lo,hi] of [['x','vx',b.minX,b.maxX],['z','vz',b.minZ,b.maxZ]]){
      if(c[key]<lo||c[key]>hi){damage(c,Math.max(0,Math.abs(c[vel])-5));c[key]=clamp(c[key],lo,hi);c[vel]*=-.25;}
    }
  }
""",
"""  function resolveWorld(c,world) {
    const radius=1.16;
    for(const b of world.hash.query(c.x,c.z,radius+Math.max(Number(b?.w)||0,Number(b?.d)||0))) {}
    // The broad phase already contains each rotated footprint's complete AABB.
    for(const building of world.hash.query(c.x,c.z,radius)) {
      const contact=circleFootprintContact(building,c.x,c.z,radius);if(!contact)continue;
      const nx=contact.normalX,nz=contact.normalZ,penetration=contact.penetration;
      c.x+=nx*penetration;c.z+=nz*penetration;
      const impact=c.vx*nx+c.vz*nz;
      if(impact<0){c.vx-=impact*1.2*nx;c.vz-=impact*1.2*nz;damage(c,Math.max(0,-impact-3)*1.4);}
    }
    const b=world.bounds;
    for(const [key,vel,lo,hi] of [['x','vx',b.minX,b.maxX],['z','vz',b.minZ,b.maxZ]]){
      if(c[key]<lo||c[key]>hi){damage(c,Math.max(0,Math.abs(c[vel])-5));c[key]=clamp(c[key],lo,hi);c[vel]*=-.25;}
    }
  }
""",
'resolve rotated footprints')

# Correct an intentionally simple placeholder introduced above: query radius only needs the car radius
# because insertion now covers the full rotated AABB.
text = text.replace("    for(const b of world.hash.query(c.x,c.z,radius+Math.max(Number(b?.w)||0,Number(b?.d)||0))) {}\n", "")

replace_once(
"""  function lineBlocked(world,a,b){
    const dx=b.x-a.x,dz=b.z-a.z,steps=Math.ceil(Math.hypot(dx,dz)/5);
    for(let i=1;i<steps;i++){const x=a.x+dx*i/steps,z=a.z+dz*i/steps;for(const o of world.hash.query(x,z,0))if(x>o.x-o.w/2&&x<o.x+o.w/2&&z>o.z-o.d/2&&z<o.z+o.d/2)return true;}return false;
  }
""",
"""  function lineBlocked(world,a,b){
    if(!world?.hash||!a||!b||![a.x,a.z,b.x,b.z].every(Number.isFinite))return false;
    const candidates=world.hash.queryAabb(Math.min(a.x,b.x),Math.min(a.z,b.z),Math.max(a.x,b.x),Math.max(a.z,b.z));
    for(const o of candidates)if(segmentIntersectsFootprint(o,a,b))return true;
    return false;
  }
""",
'exact rotated line of sight')

replace_once(
"""    snapshot(){const c=this.car;return {version:VERSION,mode:this.mode,time:this.time,car:{x:c.x,z:c.z,yaw:c.yaw,speed:Math.hypot(c.vx,c.vz),health:c.health,energy:c.energy,mode:c.mode,surface:c.surface},mission:{...this.mission},heat:this.heat,escape:this.escape,kills:this.kills,nearMisses:this.nearMisses};}
""",
"""    captureState(){
      return {schema:'reborn-simulation-state-v1',version:VERSION,world:worldIdentity(this.world),randomState:this.random.getState?.()??null,mode:this.mode,time:this.time,car:cloneState(this.car),events:cloneState(this.events),effects:cloneState(this.effects),agents:cloneState(this.agents),mission:cloneState(this.mission),counters:{heat:this.heat,escape:this.escape,pulseCount:this.pulseCount,nearMisses:this.nearMisses,kills:this.kills},pickups:this.world.pickups.map(p=>Math.max(0,Number(p.cooldown)||0))};
    }
    restoreState(value,world=this.world){
      if(!value||value.schema!=='reborn-simulation-state-v1'||value.version!==VERSION)throw new Error('Simulation state schema/version mismatch.');
      if(worldIdentity(world)!==value.world)throw new Error('Simulation state belongs to a different world.');
      if(!value.car||!Array.isArray(value.events)||!Array.isArray(value.effects)||!Array.isArray(value.agents)||!value.mission||!value.counters||!Array.isArray(value.pickups)||value.pickups.length!==(world.pickups?.length||0))throw new Error('Simulation state is incomplete.');
      if(!['free','run','pursuit','arena'].includes(value.mode)||![value.time,value.counters.heat,value.counters.escape,value.counters.pulseCount,value.counters.nearMisses,value.counters.kills].every(Number.isFinite))throw new Error('Simulation state contains invalid scalars.');
      this.world=world;this.mode=value.mode;this.time=value.time;this.car=cloneState(value.car);this.events=cloneState(value.events);this.effects=cloneState(value.effects);this.agents=cloneState(value.agents);this.mission=cloneState(value.mission);
      this.heat=value.counters.heat;this.escape=value.counters.escape;this.pulseCount=value.counters.pulseCount;this.nearMisses=value.counters.nearMisses;this.kills=value.counters.kills;
      world.pickups.forEach((pickup,index)=>{pickup.cooldown=Math.max(0,Number(value.pickups[index])||0);});if(value.randomState!=null)this.random.setState(value.randomState);
      return this.captureState();
    }
    snapshot(){const c=this.car;return {version:VERSION,world:worldIdentity(this.world),mode:this.mode,time:this.time,car:{x:c.x,z:c.z,yaw:c.yaw,speed:Math.hypot(c.vx,c.vz),health:c.health,energy:c.energy,mode:c.mode,surface:c.surface},mission:{...this.mission},heat:this.heat,escape:this.escape,kills:this.kills,nearMisses:this.nearMisses};}
""",
'simulation state round trip')

replace_once(
"""  // Keep discovery / resume positions clear of the production collision hulls.
  // Some rotated source footprints have broader axis-aligned driving hulls;
  // the nearest point on a frontage road can otherwise spawn inside the mill.
  function roadPointClear(world,p,clearance=1.65){
    const bounds=world.bounds;
    if(!p||![p.x,p.z].every(Number.isFinite)||!bounds||p.x<bounds.minX||p.x>bounds.maxX||p.z<bounds.minZ||p.z>bounds.maxZ)return false;
    for(const b of world.hash.query(p.x,p.z,3)){
      const x=clamp(p.x,b.x-b.w/2,b.x+b.w/2),z=clamp(p.z,b.z-b.d/2,b.z+b.d/2);
      if(Math.hypot(p.x-x,p.z-z)<clearance)return false;
    }
    return true;
  }
""",
"""  // Keep discovery / resume positions clear of the same oriented footprints
  // used by rendering, collision response and line-of-sight tests.
  function roadPointClear(world,p,clearance=1.65){
    const bounds=world.bounds;
    if(!p||![p.x,p.z].every(Number.isFinite)||!bounds||p.x<bounds.minX||p.x>bounds.maxX||p.z<bounds.minZ||p.z>bounds.maxZ)return false;
    for(const b of world.hash.query(p.x,p.z,clearance))if(circleFootprintContact(b,p.x,p.z,clearance))return false;
    return true;
  }
""",
'echo oriented clearance')

replace_once(
"""  return {VERSION,DT,MODES,ROUTE,clamp,lerp,approach,angle,dist,rng,SpatialHash,createWorld,createNorthBerwickWorld,roadAt,nearestRoad,surfaceAt,regionAt,createCar,changeMode,stepCar,resolveWorld,damage,nearestNode,findPath,segmentCircle,lineBlocked,Simulation,defaultVehicle,validateSave,Town,MaineWeather,DriveStories,EchoRoads,MemoryReplay,WorkshopMemories,ReleaseUX,SessionSaves};
""",
"""  return {VERSION,DT,MODES,ROUTE,clamp,lerp,approach,angle,dist,rng,footprintFrame,footprintAabb,footprintLocal,pointInFootprint,circleFootprintContact,segmentIntersectsFootprint,worldIdentity,SpatialHash,createWorld,createNorthBerwickWorld,roadAt,nearestRoad,surfaceAt,regionAt,createCar,changeMode,stepCar,resolveWorld,damage,nearestNode,findPath,segmentCircle,lineBlocked,Simulation,defaultVehicle,validateSave,Town,MaineWeather,DriveStories,EchoRoads,MemoryReplay,WorkshopMemories,ReleaseUX,SessionSaves};
""",
'core exports')

# Application-level transition capsule. It preserves live simulation, route, camera,
# renderer transients and vehicle state across temporary world switches.
replace_once(
"""let releaseRouteWorld=null,releaseMapReturn=null,releaseDialogReturn=null,releaseImport=null;
const releaseFrameGate=new RebornRuntimeIntegrity.PhaseLockedFrameGate();
""",
"""let releaseRouteWorld=null,releaseMapReturn=null,releaseDialogReturn=null,releaseImport=null;
const releaseTransitionClone=value=>value==null?value:JSON.parse(JSON.stringify(value));
function captureWorldTransition(label){
 return {schema:'reborn-world-transition-v1',label:String(label||'transition'),world:sim.world,simulation:sim.captureState(),vehicle:releaseTransitionClone(vehicle),renderer:{skids:releaseTransitionClone(renderer.skids||[]),particles:releaseTransitionClone(renderer.particles||[]),storyGoal:releaseTransitionClone(renderer.storyGoal||null)},camera:{style:cameraStyle,yaw:cameraYaw,eye:releaseTransitionClone(cameraEye),target:releaseTransitionClone(cameraTarget)},input:releaseTransitionClone(lastInput),lastHealth,journey:journeyReturnState,simulationExtensions:{memoryProps:releaseTransitionClone(sim.memoryProps||[])},route:{value:releaseTransitionClone(releaseRoute),world:releaseRouteWorld,destination:releaseTransitionClone(uxDestination),lastWorld:uxLastWorld,mapCenter:releaseTransitionClone(uxMapCenter),mapView:releaseTransitionClone(uxMapView),search:$('ux-map-search')?.value||''}};
}
function restoreWorldTransition(value){
 if(!value||value.schema!=='reborn-world-transition-v1'||!value.world||!value.simulation)throw new Error('World transition capsule is incomplete.');
 activateWorld(value.world);sim.restoreState(value.simulation,value.world);vehicle=releaseTransitionClone(value.vehicle);save.vehicle=vehicle;renderer.skids=releaseTransitionClone(value.renderer?.skids||[]);renderer.particles=releaseTransitionClone(value.renderer?.particles||[]);renderer.storyGoal=releaseTransitionClone(value.renderer?.storyGoal||null);cameraStyle=value.camera?.style||0;cameraYaw=Number(value.camera?.yaw)||0;cameraEye=releaseTransitionClone(value.camera?.eye);cameraTarget=releaseTransitionClone(value.camera?.target);lastInput=releaseTransitionClone(value.input)||{};lastHealth=Number.isFinite(value.lastHealth)?value.lastHealth:sim.car.health;journeyReturnState=value.journey||'menu';sim.memoryProps=releaseTransitionClone(value.simulationExtensions?.memoryProps||[]);
 releaseRoute=releaseTransitionClone(value.route?.value);releaseRouteWorld=value.route?.world||null;releaseRouter=releaseRouteWorld?new C.ReleaseUX.Router(releaseRouteWorld):null;uxDestination=releaseTransitionClone(value.route?.destination);uxLastWorld=value.route?.lastWorld||null;uxMapCenter=releaseTransitionClone(value.route?.mapCenter);uxMapView=releaseTransitionClone(value.route?.mapView);if($('ux-map-search'))$('ux-map-search').value=value.route?.search||'';if($('ux-clear-pin'))$('ux-clear-pin').disabled=!uxDestination;
 return true;
}
const releaseFrameGate=new RebornRuntimeIntegrity.PhaseLockedFrameGate();
""",
'app transition capsule')

replace_once(
"""let memoryReturn={state:'menu',world:null,mode:'free',car:null,vehicle:null,camera:0,journey:'menu'},memoryReplayClock=0;
""",
"""let memoryReturn={state:'menu',transition:null},memoryReplayClock=0;
""",
'memory return shape')

replace_once(
""" const previousState=state;memoryReturnFocus=document.activeElement;memoryReturn={state:previousState,world:sim.world,mode:sim.mode,car:{...sim.car},vehicle:{engineTempC:vehicle.engineTempC,battery:vehicle.battery},camera:cameraStyle,journey:journeyReturnState};memoryReplay=new MR.Player(rec,{loop:false,camera:0});memoryReplay.paused=true;memoryReplayClock=0;memoryGhost=null;
""",
""" const previousState=state;memoryReturnFocus=document.activeElement;memoryReturn={state:previousState,transition:captureWorldTransition('memory-replay')};memoryReplay=new MR.Player(rec,{loop:false,camera:0});memoryReplay.paused=true;memoryReplayClock=0;memoryGhost=null;
""",
'memory capture transition')

replace_once(
""" if(!memoryReplay)return;const restore=memoryReturn;memoryReplay=null;memoryReplayClock=0;activateWorld(restore.world||blackwaterWorld);sim.mode=restore.mode||'free';Object.assign(sim.car,restore.car||{});if(restore.vehicle){vehicle.engineTempC=restore.vehicle.engineTempC;vehicle.battery=restore.vehicle.battery;}cameraStyle=restore.camera||0;cameraEye=null;cameraTarget=null;journeyReturnState=restore.journey||'menu';state=restore.state==='play'?'play':restore.state==='journey'?'journey':'menu';input.clear();showState();if(state==='journey'){selectDriverTab('memories');renderMemoryPanel(true);}else if(state==='menu')updateJourneyPanel();if(state==='journey')$('ux-tab-memories')?.focus();else memoryReturnFocus?.focus?.();
""",
""" if(!memoryReplay)return;const restore=memoryReturn;memoryReplay=null;memoryReplayClock=0;restoreWorldTransition(restore.transition);state=restore.state==='play'?'play':restore.state==='journey'?'journey':'menu';input.clear();accumulator=0;showState();if(state==='journey'){selectDriverTab('memories');renderMemoryPanel(true);}else if(state==='menu')updateJourneyPanel();if(state==='journey')$('ux-tab-memories')?.focus();else memoryReturnFocus?.focus?.();
""",
'memory restore transition')

replace_once(
""" releaseMapReturn={state,world:sim.world,car:{...sim.car},journey:journeyReturnState};
""",
""" releaseMapReturn={state,transition:captureWorldTransition('expanded-map')};
""",
'map capture transition')

replace_once(
""" if(!releaseMapReturn)return false;const v=releaseMapReturn;releaseMapReturn=null;
 if(sim.world!==v.world){activateWorld(v.world);Object.assign(sim.car,v.car);}
 journeyReturnState=v.journey;state=v.state;input.clear();accumulator=0;showState();if(state==='journey')$('hub-map-open').focus();return true;
""",
""" if(!releaseMapReturn)return false;const v=releaseMapReturn;releaseMapReturn=null;
 restoreWorldTransition(v.transition);state=v.state;input.clear();accumulator=0;showState();if(state==='journey')$('hub-map-open').focus();return true;
""",
'map restore transition')

replace_once(
"""window.REBORN_RUNTIME_INTEGRITY=Object.freeze({frame:()=>({...releaseFrameGate.snapshot(),presentedFps:fps,rafFps,frameCap:releaseFrameCap,jitterMs:releaseFrameJitter,latenessMs:releaseAdmissionLateness,missedIntervals:releaseAdmissionMissedIntervals}),shortcuts:()=>RebornRuntimeIntegrity.shortcutAudit()});
""",
"""window.REBORN_RUNTIME_INTEGRITY=Object.freeze({frame:()=>({...releaseFrameGate.snapshot(),presentedFps:fps,rafFps,frameCap:releaseFrameCap,jitterMs:releaseFrameJitter,latenessMs:releaseAdmissionLateness,missedIntervals:releaseAdmissionMissedIntervals}),shortcuts:()=>RebornRuntimeIntegrity.shortcutAudit()});
function releaseTransitionDigest(value){
 const route=value.route||{};return JSON.stringify({world:C.worldIdentity(value.world),simulation:value.simulation,vehicle:value.vehicle,renderer:value.renderer,camera:value.camera,input:value.input,lastHealth:value.lastHealth,journey:value.journey,simulationExtensions:value.simulationExtensions,route:{value:route.value,world:C.worldIdentity(route.world),destination:route.destination,lastWorld:C.worldIdentity(route.lastWorld),mapCenter:route.mapCenter,mapView:route.mapView,search:route.search}});
}
function releaseWorldIntegrityRoundTrip(){
 const before=captureWorldTransition('integrity-probe'),expected=releaseTransitionDigest(before),probe=C.createWorld(50050);activateWorld(probe);sim.reset('pursuit');sim.car.x+=111;sim.time+=7;renderer.skids=[{x:1,z:2}];renderer.particles=[{x:3,z:4}];renderer.storyGoal={x:5,z:6};cameraStyle=(cameraStyle+1)%3;cameraYaw+=.75;lastInput={steer:.5,throttle:1};lastHealth=1;journeyReturnState='probe';sim.memoryProps=[{x:9,z:9}];restoreWorldTransition(before);const actual=releaseTransitionDigest(captureWorldTransition('integrity-probe-result'));return {ok:actual===expected&&sim.world===before.world,crossedTemporaryWorld:probe!==before.world,simulationSchema:before.simulation.schema,transitionSchema:before.schema,world:C.worldIdentity(sim.world)};
}
window.REBORN_WORLD_INTEGRITY=Object.freeze({version:C.VERSION,snapshot:()=>{const value=sim.captureState();return {schema:value.schema,world:value.world,mode:value.mode,agents:value.agents.length,effects:value.effects.length,pickups:value.pickups.length,orientedFootprints:true,exactLineOfSight:true};},roundTrip:releaseWorldIntegrityRoundTrip,collision:Object.freeze({orientedFootprints:true,rotatedBroadPhase:true,exactLineOfSight:true}),transitionSchema:'reborn-world-transition-v1'});
""",
'world integrity diagnostics')

# Runtime/cache strings in the production game shell.
text = text.replace('0.46.0-visual-oracle-p049', '0.47.0-world-collision-p050')
text = text.replace('f40oracle49', 'f41world50')
text = text.replace('Playable Build 049 / independently verified MkIV components and fixed visual captures,', 'Playable Build 050 / world-state continuity and renderer-matched rotated collision footprints,')

PATH.write_text(text, encoding='utf-8')
print('Patched Pass 41 runtime mechanics and transition paths.')
