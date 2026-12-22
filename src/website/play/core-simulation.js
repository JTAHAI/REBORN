
/* 99½ REBORN — simulation. No browser dependency; units are metres and seconds. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RebornCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = '0.65.0-full-map-p068';
  const DT = 1 / 120;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
  const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function rng(seed = 995) {
    let t = seed >>> 0;
    const next = () => { t = (t + 0x6D2B79F5) >>> 0; let n = Math.imul(t ^ t >>> 15, 1 | t); n ^= n + Math.imul(n ^ n >>> 7, 61 | n); return ((n ^ n >>> 14) >>> 0) / 4294967296; };
    next.getState = () => t >>> 0;
    next.setState = value => { if (!Number.isFinite(value)) throw new TypeError('Random state must be finite.'); t = Number(value) >>> 0; return t; };
    return next;
  }
  const MODES = Object.freeze({
    street: Object.freeze({ name: 'STREET', drive: 'FWD', accel: 8.7, top: 56, grip: 12.8, dirt: 5.0, response: 8.8, armour: 1, ride: 0, color: '#ffad66' }),
    rally: Object.freeze({ name: 'RALLY', drive: 'RALLY ASSIST', accel: 8.1, top: 48, grip: 11.5, dirt: 11.0, response: 8, armour: .77, ride: .15, color: '#e7ca6c' }),
    reborn: Object.freeze({ name: 'REBORN', drive: 'DEFENSE SYSTEM', accel: 7.6, top: 50, grip: 11.8, dirt: 7.1, response: 7, armour: .42, ride: .06, color: '#75efdc' })
  });
  const ROUTE = [
    { x: 100, z: 240, name: 'MILL STREET' }, { x: 100, z: 40, name: 'LEFT AT THE MILL' },
    { x: -100, z: 40, name: 'NORTHBOUND' }, { x: -100, z: -160, name: 'EAST TO THE HARBOR' },
    { x: 100, z: -160, name: 'KEEP GOING' }, { x: 300, z: -160, name: 'RIGHT / COAST ROAD' },
    { x: 300, z: 40, name: 'COAST ROAD' }, { x: 300, z: 240, name: 'RIGHT / HOME STRAIGHT' },
    { x: 100, z: 240, name: 'HOME' }
  ];
  // Collision footprints use the same Y-axis rotation convention as the renderer:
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
    if(o?.surveyPolygons&&globalThis.RebornMapCollision)return globalThis.RebornMapCollision.contains(o,x,z,padding);
    const p=footprintLocal(o,x,z),pad=Math.max(0,Number(padding)||0);
    return Math.abs(p.x)<=p.frame.hw+pad&&Math.abs(p.z)<=p.frame.hd+pad;
  }
  function circleFootprintContact(o,x,z,radius=0) {
    if(o?.surveyPolygons&&globalThis.RebornMapCollision)return globalThis.RebornMapCollision.contact(o,x,z,radius);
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
    if(o?.surveyPolygons&&a&&b&&globalThis.RebornMapCollision)return globalThis.RebornMapCollision.intersects(o,a,b,padding);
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
  function createWorld(seed = 995) {
    const random = rng(seed);
    const world = { roads: [], buildings: [], trees: [], props: [], nodes: [], pickups: [], hash: new SpatialHash(), seed,
      bounds: { minX: -535, maxX: 366, minZ: -530, maxZ: 530 }, garage: { x: 136, z: 315 },
      arena: { x: -422, z: 330, w: 174, d: 190 }, spawn: { x: 100, z: 315, yaw: 0 } };
    const xs = [-300, -100, 100, 300], zs = [-360, -160, 40, 240, 440];
    for (const x of xs) world.roads.push({ x1: x, z1: -420, x2: x, z2: 485, width: 17, surface: 'asphalt' });
    for (const z of zs) world.roads.push({ x1: -325, z1: z, x2: 332, z2: z, width: 17, surface: 'asphalt' });
    world.roads.push({ x1: -300, z1: 240, x2: -445, z2: 240, width: 18, surface: 'asphalt' });
    const gravel = [ [-300, -360], [-426, -340], [-492, -418], [-460, -490], [-310, -490], [-140, -470], [-100, -360] ];
    for (let i = 1; i < gravel.length; i++) world.roads.push({ x1: gravel[i-1][0], z1: gravel[i-1][1], x2: gravel[i][0], z2: gravel[i][1], width: 14, surface: 'gravel' });
    for (let zi = 0; zi < zs.length; zi++) for (let xi = 0; xi < xs.length; xi++) {
      const id = zi * xs.length + xi, neighbors = [];
      if (xi) neighbors.push(id - 1); if (xi < 3) neighbors.push(id + 1);
      if (zi) neighbors.push(id - 4); if (zi < 4) neighbors.push(id + 4);
      world.nodes.push({ id, x: xs[xi], z: zs[zi], neighbors });
    }
    function solid(o) { world.buildings.push(o); world.hash.insert(o); }
    // Planned blocks, courtyards and alleys; the vehicle never spawns inside a solid.
    for (let xi = 0; xi < 3; xi++) for (let zi = 0; zi < 4; zi++) {
      const bx = xs[xi] + 100, bz = zs[zi] + 100;
      for (let row = -1; row <= 1; row += 2) for (let col = -1; col <= 1; col += 2) {
        if (xi === 2 && zi === 3 && row === -1 && col === -1) continue;
        const x = bx + col * 43 + (random() - .5) * 6, z = bz + row * 43;
        const style = xi === 0 ? 'mill' : xi === 2 ? 'warehouse' : 'town';
        const h = style === 'warehouse' ? 8 + random() * 7 : 12 + random() * 24;
        solid({ x, z, w: 32 + random() * 20, d: 31 + random() * 20, h, style, color: Math.floor(random() * 4) });
      }
    }
    solid({ x: 149, z: 315, w: 25, d: 32, h: 8, style: 'garage', color: 0 });
    // Arena containment. East entrance is deliberately open.
    solid({ x: -512, z: 330, w: 3, d: 192, h: 3, style: 'barrier', color: 0 });
    solid({ x: -424, z: 234, w: 178, d: 3, h: 2.8, style: 'barrier', color: 0 });
    solid({ x: -424, z: 426, w: 178, d: 3, h: 2.8, style: 'barrier', color: 0 });
    for (const [x,z,w,d] of [[-452,287,14,22],[-389,360,22,12],[-466,381,17,12]]) solid({ x, z, w, d, h: 4, style: 'container', color: 0 });
    for (let i = 0; i < 260; i++) {
      const x = -515 + random() * 855, z = -515 + random() * 1030;
      if (roadAt(world,x,z,11) || world.hash.query(x,z,8).size || (x < -330 && z > 210 && z < 450)) continue;
      world.trees.push({ x,z,h: 7 + random() * 10, r: 2 + random() * 2, tone: random() });
    }
    for (const [x,z,type] of [[100,150,'energy'],[-100,-45,'energy'],[300,-60,'energy'],[230,240,'repair'],[-300,-210,'repair'],[-426,-340,'energy'],[-476,330,'energy'],[-366,400,'repair']]) world.pickups.push({x,z,type,cooldown:0});
    return world;
  }
  function simplifyRoadLine(points, tolerance = 4) {
    if (!Array.isArray(points) || points.length < 3) return points || [];
    const threshold = tolerance * tolerance, keep = new Uint8Array(points.length); keep[0] = keep[points.length - 1] = 1;
    const reduce = (first, last) => {
      const a = points[first], b = points[last], dx = b[0] - a[0], dz = b[1] - a[1], denominator = dx * dx + dz * dz;
      let best = threshold, index = -1;
      for (let i = first + 1; i < last; i++) {
        const p = points[i], t = denominator ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / denominator, 0, 1) : 0;
        const ex = p[0] - (a[0] + dx * t), ez = p[1] - (a[1] + dz * t), distance = ex * ex + ez * ez;
        if (distance > best) { best = distance; index = i; }
      }
      if (index > -1) { keep[index] = 1; reduce(first, index); reduce(index, last); }
    };
    reduce(0, points.length - 1);
    return points.filter((_, index) => keep[index]);
  }
  // Static data generated from public Maine GIS sources; no map service is called at runtime.
  function createNorthBerwickWorld(source, seed = 995) {
    if (!source?.boundsLocal || !Array.isArray(source.roads)) throw new Error('North Berwick world data is incomplete.');
    const random = rng(seed + 41), bounds = source.boundsLocal, spawn = source.defaultSpawn || {};
    const world = {
      northBerwick: true, fullMap: source.fullMap||null, surveyBoundary: source.fullMap&&Array.isArray(source.boundary)?{surveyPolygons:source.boundary}:null, noTraffic: true, mapName: 'NORTH BERWICK, ME', roads: [], buildings: [], trees: [], poles: [], props: [], pickups: [], hash: new SpatialHash(), seed,
      bounds: { minX: bounds.minX + 14, maxX: bounds.maxX - 14, minZ: bounds.minZ + 14, maxZ: bounds.maxZ - 14 },
      garage: { x: spawn.x || 0, z: spawn.z || 0 }, arena: { x: 0, z: 0, w: 0, d: 0 },
      spawn: { x: spawn.x || 0, z: spawn.z || 0, yaw: Math.PI }, nodes: [], version: source.format || 'REBORN_WORLD_V1',
      roadLabels: Array.isArray(source.roadLabels) ? source.roadLabels : [], landmarks: Array.isArray(source.landmarks) ? source.landmarks.filter(l=>Number.isFinite(l.x)&&Number.isFinite(l.z)) : [],
      intersections: Array.isArray(source.intersections) ? source.intersections : [], openContext: source.openContext || {}, priorityRoadNames: source.ui?.priorityRoadNames || [], districts: source.districts || [],
      realism: { pass:'driver-eye-v3', facadeAtlas:'assets/worlds/north-berwick/facades-atlas.webp', orientedFootprints:true, heroLandmarks:true, proceduralResidential:true }
    };
    for (const feature of source.roads) for (const line of feature.lines || []) {
      const points = source.fullMap ? line : simplifyRoadLine(line), width = clamp(Number(feature.widthM) || 6.1, source.fullMap ? .5 : 4.5, source.fullMap ? 20 : 13);
      for (let i = 1; i < points.length; i++) {
        const [x1, z1] = points[i - 1], [x2, z2] = points[i];
        if (Math.hypot(x2 - x1, z2 - z1) > (source.fullMap ? .01 : .5)) world.roads.push({ x1, z1, x2, z2, width, surface: feature.class === 'Unpaved' ? 'gravel' : 'asphalt', name: feature.name || 'North Berwick road', class: feature.class || 'Local', speedMph:Number(feature.speedMph)||25 });
      }
    }
    if(source.fullMap){
      // Include the largest indexed query margin, even on 1.2 m footpaths.
      world.roadSpatialIndex=new Map();const cell=128;
      for(const road of world.roads){const pad=road.width*.5+8;
        for(let ix=Math.floor((Math.min(road.x1,road.x2)-pad)/cell);ix<=Math.floor((Math.max(road.x1,road.x2)+pad)/cell);ix++)
          for(let iz=Math.floor((Math.min(road.z1,road.z2)-pad)/cell);iz<=Math.floor((Math.max(road.z1,road.z2)+pad)/cell);iz++){
            const key=ix+','+iz;if(!world.roadSpatialIndex.has(key))world.roadSpatialIndex.set(key,[]);world.roadSpatialIndex.get(key).push(road);
          }
      }
    }
    const closestRoad=(x,z)=>{
      let found=null,best=Infinity,qx=x,qz=z,heading=0;
      for(const r of world.roads){const dx=r.x2-r.x1,dz=r.z2-r.z1,den=dx*dx+dz*dz,t=den?clamp(((x-r.x1)*dx+(z-r.z1)*dz)/den,0,1):0,px=r.x1+dx*t,pz=r.z1+dz*t,d=Math.hypot(x-px,z-pz);if(d<best){best=d;found=r;qx=px;qz=pz;heading=Math.atan2(dx,dz);}}
      return {road:found,distance:best,x:qx,z:qz,heading};
    };
    const frame=points=>{
      const cx=points.reduce((a,p)=>a+p[0],0)/points.length,cz=points.reduce((a,p)=>a+p[1],0)/points.length;
      let xx=0,zz=0,xz=0;for(const p of points){const x=p[0]-cx,z=p[1]-cz;xx+=x*x;zz+=z*z;xz+=x*z;}
      let theta=.5*Math.atan2(2*xz,xx-zz),ux=Math.cos(theta),uz=Math.sin(theta),vx=-uz,vz=ux;
      let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity;for(const p of points){const x=p[0]-cx,z=p[1]-cz,u=x*ux+z*uz,v=x*vx+z*vz;minU=Math.min(minU,u);maxU=Math.max(maxU,u);minV=Math.min(minV,v);maxV=Math.max(maxV,v);}
      let w=Math.max(3,maxU-minU),d=Math.max(3,maxV-minV),yaw=-theta;
      if(d>w){[w,d]=[d,w];yaw-=Math.PI/2;}
      return {x:cx,z:cz,w,d,yaw};
    };
    const hash=id=>{let h=2166136261;for(const c of String(id||'')){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
    const landmarkById=new Map(world.landmarks.map(l=>[l.id,l]));
    const districtFor=(x,z)=>{let match=null,best=Infinity;for(const d of world.districts){const n=Math.hypot(x-d.x,z-d.z);if(n<best){best=n;match=d;}}return match&&best<=match.radiusM?{id:match.id,distance:best}:null;};
    // The supplied downtown coordinate is a roadside point. Start in the right
    // lane, aligned with the actual road segment, rather than facing across it.
    const entry=closestRoad(world.spawn.x,world.spawn.z);
    if(entry.road){const yaw=Math.atan2(entry.road.x2-entry.road.x1,-(entry.road.z2-entry.road.z1)),lane=entry.road.width*.25;world.spawn={x:entry.x+Math.cos(yaw)*lane,z:entry.z+Math.sin(yaw)*lane,yaw};world.garage={x:world.spawn.x,z:world.spawn.z};}
    world.nodes.push({ id: 0, x: world.spawn.x, z: world.spawn.z, neighbors: [] });
    for (const building of source.buildings || []) {
      const points = (building.polygons || []).flat(2).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
      if (!points.length) continue;
      const f=building.authoredFrame||frame(points),area=Number(building.footprintAreaM2)||f.w*f.d,sourceStyle=String(building.style||''),landmarkId=building.landmarkId||null,landmark=landmarkById.get(landmarkId),near=closestRoad(f.x,f.z),district=districtFor(f.x,f.z),seedValue=hash(building.id),height=clamp(Number(building.heightM)||5.2,3.2,landmarkId?18:13.5);
      const style=['civic','fireStation','gasStation','historicQueenAnne','brickIndustrial','smallRetail','school','supermarket','industrialCampus','farmstand'].includes(sourceStyle)?sourceStyle:area>1100?'warehouse':area>420?'commercial':area>240?'largeHouse':area>55?'house':'shed';
      const stories=landmarkId?clamp(Math.round(height/3.2),1,5):clamp(Math.round((height-.6)/3),1,3),roofChoices=style==='house'||style==='largeHouse'?['gable','gable','hip']:style==='shed'?'gable':'flat';
      const roofType=Array.isArray(roofChoices)?roofChoices[seedValue%roofChoices.length]:roofChoices;
      const frontYaw=Number.isFinite(f.frontYaw)?f.frontYaw:Math.atan2(near.x-f.x,near.z-f.z),priority=world.priorityRoadNames.includes(near.road?.name),detailTier=landmarkId?3:district?2:priority||near.distance<24?1:0;
      const solid={ id:building.id,x:f.x,z:f.z,w:f.w,d:f.d,yaw:f.yaw,frontYaw,frontRoad:f.frontRoad||near.road?.name||'',frontDistanceM:near.distance,h:height,stories,roofType,style,archetype:style,color:seedValue%6,detailTier,districtId:district?.id||null,landmarkId,footprintAreaM2:area,sourceCentroid:building.centroid||[f.x,f.z] };
      if(landmark&&landmark.buildingDistanceM>70){solid.heroX=landmark.x;solid.heroZ=landmark.z;}
      if(source.fullMap){solid.surveyPolygons=building.polygons;solid.surveyGround=Number(building.groundElevationM)||0;solid.heightSource=building.heightSource;}
      world.buildings.push(solid);world.hash.insert(solid);
    }
    const sample=(items,limit)=>items.length<=limit?items:items.filter((_,index)=>index%Math.ceil(items.length/limit)===0).slice(0,limit);
    for(const tree of sample(source.props?.trees||[],1100))world.trees.push({x:tree.x,z:tree.z,h:5.5+(Number(tree.scale)||1)*5.5,r:1.4+(Number(tree.scale)||1)*1.2,tone:tree.kind==='conifer'?.72:.32,kind:tree.kind||'deciduous'});
    for(const pole of sample(source.props?.utilityPoles||[],760))world.poles.push({x:pole.x,z:pole.z,h:clamp(Number(pole.heightM)||9,6,13),angle:Number(pole.angleRad)||0});
    return world;
  }
  function roadAt(world, x, z, margin = 0) {
    const candidates=world.roadSpatialIndex&&margin<=8?(world.roadSpatialIndex.get(Math.floor(x/128)+','+Math.floor(z/128))||[]):world.roads;
    for (const r of candidates) {
      const dx = r.x2-r.x1, dz = r.z2-r.z1, t = clamp(((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz),0,1);
      if (Math.hypot(x-r.x1-t*dx,z-r.z1-t*dz) <= r.width/2+margin) return r;
    }
    return null;
  }
  function nearestRoad(world, x, z, maximum = Infinity) {
    let found = null, best = maximum;
    for (const r of world.roads) {
      const dx = r.x2-r.x1, dz = r.z2-r.z1, den = dx*dx+dz*dz, t = den ? clamp(((x-r.x1)*dx+(z-r.z1)*dz)/den,0,1) : 0;
      const distance = Math.hypot(x-r.x1-t*dx,z-r.z1-t*dz);
      if (distance < best) { best = distance; found = r; }
    }
    return found ? { road: found, distance: best } : null;
  }
  function surfaceAt(world, x, z) {
    const a = world.arena;
    if (Math.abs(x-a.x) < a.w/2 && Math.abs(z-a.z) < a.d/2) return 'concrete';
    if (!world.northBerwick && x > 112 && x < 168 && z > 290 && z < 337) return 'concrete';
    return roadAt(world,x,z)?.surface || 'grass';
  }
  function regionAt(x,z,world) {
    if (world?.northBerwick) return world.mapName;
    if (x < -330 && z > 210) return 'BREAKER YARD';
    if (z < -395 || (x < -330 && z < -260)) return 'NORTHWOODS';
    if (x > 220) return 'BLACKWATER HARBOR';
    if (z > 265 && x > 50 && x < 200) return '99½ MOTORWORKS';
    return x < -150 ? 'OLD MILL DISTRICT' : 'MILL STREET';
  }
  function createCar(x = 100,z = 315,yaw = 0) {
    return { x,z,yaw,vx:0,vz:0,steer:0,yawRate:0,health:100,energy:100,mode:'street',modeBlend:0,rallyBlend:0,boosting:false,
      forwardSpeed:0,lateralSpeed:0,roll:0,pitch:0,distance:0,wheelSpin:0,surface:'asphalt',damageCooldown:0,stun:0,pulseCooldown:0,
      tireGrip:1,brakeEffect:1,enginePower:1,fuelAvailable:true,engineTempC:22 };
  }
  function changeMode(car) { car.mode = ['street','rally','reborn'][(['street','rally','reborn'].indexOf(car.mode)+1)%3]; return car.mode; }
  function stepCar(c,input,world,dt=DT,wet=false) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    dt = Math.min(dt, .05);
    const surveyPrevious=world.surveyBoundary?{x:c.x,z:c.z,distance:c.distance}:null;
    const m=MODES[c.mode] || MODES.street;
    const surface=surfaceAt(world,c.x,c.z), asphalt=surface==='asphalt'||surface==='concrete';
    const roadGrip=Number.isFinite(c.roadGrip)?clamp(c.roadGrip,.18,1):1,roadBrake=Number.isFinite(c.roadBrake)?clamp(c.roadBrake,.20,1):1,roadDrive=Number.isFinite(c.roadDrive)?clamp(c.roadDrive,.35,1):1;
    const grip=(asphalt?m.grip:m.dirt)*(wet?(asphalt?.76:.86):1)*(surface==='grass'?.75:1)*clamp(Number(c.tireGrip)||1,.45,1)*roadGrip;
    c.surface=surface; c.stun=Math.max(0,c.stun-dt); c.damageCooldown=Math.max(0,c.damageCooldown-dt);c.pulseCooldown=Math.max(0,c.pulseCooldown-dt);
    c.modeBlend=approach(c.modeBlend,c.mode==='reborn'?1:0,4.5,dt); c.rallyBlend=approach(c.rallyBlend,c.mode==='rally'?1:0,4.5,dt);
    const disabled=c.health<=0 || c.stun>0;
    const throttle=disabled||c.fuelAvailable===false?0:clamp(Number(input.throttle)||0,-1,1), braking=disabled?1:clamp(Number(input.brake)||0,0,1);
    c.braking=braking>.05;
    const handbrake=!disabled&&!!input.handbrake, boost=!disabled&&!!input.boost&&c.energy>1&&throttle>0;
    c.steer=approach(c.steer,disabled?0:clamp(Number(input.steer)||0,-1,1),10,dt);
    const fx=Math.sin(c.yaw),fz=-Math.cos(c.yaw),rx=Math.cos(c.yaw),rz=Math.sin(c.yaw);
    let vf=c.vx*fx+c.vz*fz,vs=c.vx*rx+c.vz*rz;
    const top=m.top*(asphalt?1:surface==='grass'?.57:.78);
    let acceleration=throttle*m.accel*(throttle*vf<0?1.4:clamp(1-Math.abs(vf)/(throttle<0?10:top),.09,1))*clamp(Number(c.enginePower)||1,.35,1);
    if (boost) acceleration+=9.5*clamp(1-Math.max(0,vf-top)/(top*.26),0,1);
    acceleration*=roadDrive;
    const rolling=.48+(asphalt?0:1.35)+(Number.isFinite(c.roadRolling)?clamp(c.roadRolling,0,3):0),drag=.0014*vf*vf;
    let dragForce=Math.sign(vf)*(rolling+drag+braking*19*clamp(Number(c.brakeEffect)||1,.35,1)*roadBrake+(handbrake?3.2:0));
    if (Math.abs(vf)<.05 && Math.abs(throttle)<.01) { vf=0;dragForce=0; }
    if (Math.abs(vf)>0 && Math.abs(dragForce*dt)>Math.abs(vf) && Math.abs(throttle)<.01) dragForce=vf/dt;
    const slipPenalty=asphalt?clamp(1-Math.abs(vs)/22,.45,1):.90;
    acceleration*=slipPenalty;
    vf+=(acceleration-dragForce)*dt;
    vf=clamp(vf,-11,top*(boost?1.27:1.10));
    const latAccel=clamp(-vs*(handbrake?1.2:6.2),-grip,grip); vs+=latAccel*dt;
    let yawTarget=vf/2.51*Math.tan(c.steer*.52/(1+Math.abs(vf)/20))/(1+Math.abs(vf)/35);
    yawTarget=clamp(yawTarget,-(handbrake?2.15:1.28),handbrake?2.15:1.28);
    if(handbrake&&Math.abs(vf)>5) yawTarget*=1.35;
    c.yawRate=approach(c.yawRate,yawTarget,m.response*(handbrake?.7:1)*(Number.isFinite(c.roadResponse)?clamp(c.roadResponse,.55,1):1),dt);
    c.yaw=angle(c.yaw+c.yawRate*dt);
    // World-space momentum persists through a turn instead of snapping to the nose.
    c.vx=fx*vf+rx*vs;c.vz=fz*vf+rz*vs;
    c.x+=c.vx*dt;c.z+=c.vz*dt;
    c.forwardSpeed=vf;c.lateralSpeed=vs;c.boosting=boost;
    c.energy=clamp(c.energy+(boost?-19:7.4)*dt,0,100);
    c.roll=approach(c.roll,clamp(-c.yawRate*vf*.005,-.095,.095),7,dt);
    c.pitch=approach(c.pitch,clamp(-(acceleration-dragForce)*.006,-.07,.07),7,dt);
    c.wheelSpin+=vf*dt/.33; c.distance+=Math.hypot(c.vx,c.vz)*dt;
    resolveWorld(c,world);
    // Keep the drive within the surveyed municipal coverage, including its
    // diagonal edges. An uncovered height cell must never drop the car to sea level.
    if(surveyPrevious&&globalThis.RebornMapCollision&&!globalThis.RebornMapCollision.contains(world.surveyBoundary,c.x,c.z)){
      const p=globalThis.RebornMapCollision.contains(world.surveyBoundary,surveyPrevious.x,surveyPrevious.z)?surveyPrevious:world.spawn;
      c.x=p.x;c.z=p.z;c.vx=0;c.vz=0;c.forwardSpeed=0;c.lateralSpeed=0;c.distance=surveyPrevious.distance;c.boundaryBlocked=true;
    }else if(surveyPrevious)c.boundaryBlocked=false;
  }
  function damage(c,amount) { if(c.damageCooldown>0||c.health<=0)return 0; const loss=Math.max(0,amount)*MODES[c.mode].armour;c.health=clamp(c.health-loss,0,100);c.damageCooldown=.24;return loss; }
  function resolveWorld(c,world) {
    const radius=1.16;
    // The broad phase already contains each rotated footprint's complete AABB.
    for(const building of world.hash.query(c.x,c.z,radius)) {
      // Concave surveyed footprints may contact two adjoining walls. Resolve
      // those contacts together; retain the original one-pass rectangle path.
      for(let pass=0;pass<(building.surveyPolygons?4:1);pass++){
        const contact=circleFootprintContact(building,c.x,c.z,radius);if(!contact||contact.penetration<=1e-7)break;
        const nx=contact.normalX,nz=contact.normalZ,penetration=contact.penetration+(building.surveyPolygons?1e-5:0);
        c.x+=nx*penetration;c.z+=nz*penetration;
        const impact=c.vx*nx+c.vz*nz;
        if(impact<0){c.vx-=impact*1.2*nx;c.vz-=impact*1.2*nz;damage(c,Math.max(0,-impact-3)*1.4);}
      }
    }
    const b=world.bounds;
    for(const [key,vel,lo,hi] of [['x','vx',b.minX,b.maxX],['z','vz',b.minZ,b.maxZ]]){
      if(c[key]<lo||c[key]>hi){damage(c,Math.max(0,Math.abs(c[vel])-5));c[key]=clamp(c[key],lo,hi);c[vel]*=-.25;}
    }
  }
  function nearestNode(world,x,z){let best=world.nodes[0],d=Infinity;for(const n of world.nodes){const v=(n.x-x)**2+(n.z-z)**2;if(v<d){d=v;best=n;}}return best;}
  function findPath(world,fromId,toId){
    if(!world.nodes[fromId]||!world.nodes[toId])return [];
    const queue=[fromId],came=new Map([[fromId,null]]);
    for(let i=0;i<queue.length;i++){const id=queue[i];if(id===toId)break;for(const next of world.nodes[id].neighbors)if(!came.has(next)){came.set(next,id);queue.push(next);}}
    if(!came.has(toId))return [];const path=[];for(let id=toId;id!==null;id=came.get(id))path.push(world.nodes[id]);return path.reverse();
  }
  function segmentCircle(ax,az,bx,bz,cx,cz,r){const dx=bx-ax,dz=bz-az,den=dx*dx+dz*dz;const t=den?clamp(((cx-ax)*dx+(cz-az)*dz)/den,0,1):0;return Math.hypot(ax+t*dx-cx,az+t*dz-cz)<=r;}
  function lineBlocked(world,a,b){
    if(!world?.hash||!a||!b||![a.x,a.z,b.x,b.z].every(Number.isFinite))return false;
    const candidates=world.hash.queryAabb(Math.min(a.x,b.x),Math.min(a.z,b.z),Math.max(a.x,b.x),Math.max(a.z,b.z));
    for(const o of candidates)if(segmentIntersectsFootprint(o,a,b))return true;
    return false;
  }
  class Simulation {
    constructor(seed=995){this.world=createWorld(seed);this.random=rng(seed+8);this.car=createCar();this.time=0;this.mode='free';this.events=[];this.effects=[];this.agents=[];this.mission=null;this.reset('free');}
    emit(type,data={}){this.events.push({type,...data});if(this.events.length>60)this.events.shift();}
    reset(mode='free'){
      this.mode=['free','run','pursuit','arena'].includes(mode)?mode:'free'; this.car=createCar(this.world.spawn.x,this.world.spawn.z,this.world.spawn.yaw);this.time=0;this.effects=[];this.agents=[];this.events=[];this.heat=0;this.escape=0;this.pulseCount=0;this.nearMisses=0;this.kills=0;
      for(const p of this.world.pickups)p.cooldown=0;
      if(!this.world.noTraffic)for(let i=0;i<12;i++)this.spawnAgent('traffic',i);
      this.mission={status:'active',time:0,checkpoint:0,limit:this.mode==='run'?150:0};
      if(this.mode==='pursuit'){this.heat=3;for(let i=0;i<3;i++)this.spawnAgent('police',i);}
      if(this.mode==='arena'){
        this.car=createCar(-410,401,0);this.car.mode='reborn';this.car.modeBlend=1;
        for(let i=0;i<3;i++)this.spawnAgent('raider',i);
      }
      this.emit('start',{mode:this.mode});
    }
    spawnAgent(kind,index){
      let n=this.world.nodes[(index*7+2)%this.world.nodes.length];
      if(kind==='police')n=this.world.nodes[[17,19,10][index%3]];
      const a=createCar(n.x+3,n.z+30,index%2?Math.PI:0);
      Object.assign(a,{id:kind+'-'+index,kind,target:n.id,lastNode:-1,route:[],repath:0,health:kind==='raider'?65:100,mode:kind==='traffic'?'street':'reborn',color:index%5,fireTimer:2+index,near:false,down:false});
      if(kind==='police'){a.x=103;a.z=[365,405,230][index%3];a.yaw=index%3===2?Math.PI:0;a.target=nearestNode(this.world,a.x,a.z).id;}
      if(kind==='raider'){a.x=-482+index*57;a.z=264+(index%2)*54;a.yaw=Math.PI;}
      this.agents.push(a);return a;
    }
    transform(){if(this.car.health<=0)return;this.emit('transform',{mode:changeMode(this.car)});}
    pulse(){
      const c=this.car;
      if(c.health<=0)return false;
      if(c.mode!=='reborn'){this.emit('hint',{text:'Cycle to REBORN to arm the pulse.'});return false;}
      if(c.pulseCooldown>0||c.energy<30){this.emit('hint',{text:c.pulseCooldown>0?'Pulse recharging.':'Pulse needs 30 energy.'});return false;}
      c.energy-=30;c.pulseCooldown=2.8;this.pulseCount++;
      this.effects.push({type:'pulse',x:c.x,z:c.z,age:0,life:.9,radius:70});let hits=0;
      for(const a of this.agents)if(a.kind!=='traffic'&&a.health>0&&dist(c,a)<70&&!lineBlocked(this.world,c,a)){a.stun=3.5;a.health=Math.max(0,a.health-35);hits++;if(a.health===0)this.destroy(a);}
      this.emit('pulse',{hits});return true;
    }
    destroy(a){if(a.down)return;a.down=true;this.kills++;this.effects.push({type:'burst',x:a.x,z:a.z,age:0,life:1.6,radius:5});this.emit('destroy',{kind:a.kind});}
    recover(){
      const n=nearestNode(this.world,this.car.x,this.car.z);this.car.x=n.x+3;this.car.z=n.z+22;this.car.yaw=0;this.car.vx=this.car.vz=this.car.yawRate=0;
      if(this.mode==='arena'){this.car.x=-410;this.car.z=401;}
      if(this.mode==='run')this.mission.time+=5;
      this.emit('recover',{penalty:this.mode==='run'?5:0});
    }
    step(input,dt=DT,wet=false){
      this.time+=dt;this.mission.time+=dt;stepCar(this.car,input,this.world,dt,wet);
      for(const a of this.agents)this.stepAgent(a,dt,wet);
      this.collideAgents();
      for(const p of this.world.pickups){p.cooldown=Math.max(0,p.cooldown-dt);if(p.cooldown===0&&Math.hypot(p.x-this.car.x,p.z-this.car.z)<4){if(p.type==='energy')this.car.energy=clamp(this.car.energy+45,0,100);else this.car.health=clamp(this.car.health+35,0,100);p.cooldown=25;this.emit('pickup',{kind:p.type});}}
      for(const e of this.effects)e.age+=dt;this.effects=this.effects.filter(e=>e.age<e.life);
      const m=this.mission;
      if(m.status!=='active')return;
      if(this.car.health<=0){m.status='failed';this.emit('finish',{success:false,reason:'THE JETTA NEEDS A REBUILD'});return;}
      if(this.mode==='run'){
        const cp=ROUTE[m.checkpoint];
        if(cp&&dist(this.car,cp)<17){m.checkpoint++;this.emit('checkpoint',{index:m.checkpoint});if(m.checkpoint===ROUTE.length){m.status='complete';this.emit('finish',{success:true,time:m.time});}}
        if(m.status==='active'&&m.time>m.limit){m.status='failed';this.emit('finish',{success:false,reason:'OUT OF TIME'});}
      }else if(this.mode==='pursuit'){
        const visible=this.agents.some(a=>a.kind==='police'&&a.health>0&&a.stun<=0&&dist(a,this.car)<150&&!lineBlocked(this.world,a,this.car));
        this.escape=visible?Math.max(0,this.escape-dt*2):Math.min(10,this.escape+dt);
        this.heat=visible?3:Math.max(1,3-Math.floor(this.escape/4));
        if(this.escape>=10){m.status='complete';this.heat=0;this.emit('finish',{success:true,time:m.time});}
      }else if(this.mode==='arena'&&this.kills>=3){m.status='complete';this.emit('finish',{success:true,time:m.time});}
    }
    stepAgent(a,dt,wet){
      if(a.health<=0){a.vx*=Math.exp(-4*dt);a.vz*=Math.exp(-4*dt);return;}
      let tx,tz,desiredSpeed=a.kind==='traffic'?14:25;
      if(a.kind==='raider'){
        const dx=this.car.x-a.x,dz=this.car.z-a.z,d=Math.hypot(dx,dz);tx=this.car.x;tz=this.car.z;
        desiredSpeed=d<18?5:18;
        a.fireTimer-=dt;
        if(a.fireTimer<=0&&d<65&&a.stun<=0&&!lineBlocked(this.world,a,this.car)&&this.mission.status==='active'){
          // A visible warning beam gives the player time to dodge; a pulse interrupts it.
          this.effects.push({type:'shot',x:a.x,z:a.z,tx:this.car.x,tz:this.car.z,age:0,life:.6,source:a.id,hit:false});a.fireTimer=3.0+this.random();
        }
      }else if(a.kind==='police'&&dist(a,this.car)<68&&!lineBlocked(this.world,a,this.car)){
        tx=this.car.x+this.car.vx*.55;tz=this.car.z+this.car.vz*.55;desiredSpeed=clamp(Math.hypot(this.car.vx,this.car.vz)+6,20,37);
      }else{
        a.repath-=dt;
        if(a.kind==='police'&&a.repath<=0){
          const start=nearestNode(this.world,a.x,a.z),end=nearestNode(this.world,this.car.x,this.car.z);a.route=findPath(this.world,start.id,end.id).map(n=>n.id);a.target=a.route.shift()??start.id;a.repath=2.5;
        }
        let n=this.world.nodes[a.target];
        if(Math.hypot(a.x-(n.x+3),a.z-(n.z+3))<13){
          const prev=a.target;
          if(a.kind==='police'&&a.route.length)a.target=a.route.shift();
          else{const choices=n.neighbors.filter(id=>id!==a.lastNode);a.target=choices[Math.floor(this.random()*choices.length)]??n.neighbors[0];}
          a.lastNode=prev;n=this.world.nodes[a.target];
        }
        tx=n.x+3;tz=n.z+3;
      }
      const targetYaw=Math.atan2(tx-a.x,-(tz-a.z)),delta=angle(targetYaw-a.yaw),speed=Math.hypot(a.vx,a.vz);
      let throttle=1,brake=0;
      const cornerSpeed=Math.abs(delta)>.65?7:desiredSpeed;
      if(speed>cornerSpeed){throttle=0;brake=.6;}
      // Avoid the next car in lane rather than piling into every intersection.
      if(a.kind==='traffic')for(const other of this.agents){if(a===other||other.health<=0)continue;const dx=other.x-a.x,dz=other.z-a.z,front=dx*Math.sin(a.yaw)-dz*Math.cos(a.yaw),side=dx*Math.cos(a.yaw)+dz*Math.sin(a.yaw);if(front>0&&front<13&&Math.abs(side)<3){throttle=0;brake=1;}}
      stepCar(a,{steer:clamp(delta*2.4,-1,1),throttle,brake},this.world,dt,wet);
      for(const e of this.effects)if(e.type==='shot'&&e.source===a.id&&!e.hit&&e.age>.4){e.hit=true;if(a.stun<=0&&Math.hypot(this.car.x-e.tx,this.car.z-e.tz)<4.5){damage(this.car,12);this.emit('hit');}}
    }
    collideAgents(){
      const c=this.car;
      for(const a of this.agents){
        if(a.health<=0)continue;
        let dx=c.x-a.x,dz=c.z-a.z,d=Math.hypot(dx,dz);
        if(d<2.45){
          if(d<.001){dx=1;dz=0;d=1;}const nx=dx/d,nz=dz/d,pen=2.45-d;
          c.x+=nx*pen*.6;c.z+=nz*pen*.6;a.x-=nx*pen*.4;a.z-=nz*pen*.4;
          const relative=(c.vx-a.vx)*nx+(c.vz-a.vz)*nz;
          if(relative<0){c.vx-=relative*.6*nx;c.vz-=relative*.6*nz;a.vx+=relative*.5*nx;a.vz+=relative*.5*nz;damage(c,Math.max(0,-relative-2)*.6);const hit=damage(a,Math.max(0,-relative-2)*(c.mode==='reborn'?5:1.5));if(hit&&a.health<=0)this.destroy(a);}
        }
        if(a.kind==='traffic'&&d<6&&d>2.6&&Math.hypot(c.vx,c.vz)>19&&!a.near){a.near=true;this.nearMisses++;c.energy=clamp(c.energy+4,0,100);this.emit('near');}if(d>15)a.near=false;
      }
    }
    captureState(){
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
  }
  /* MAINE_WEATHER_BEGIN */
// Pure, deterministic game-weather model. Embedded inside RebornCore.
// These are authored game coefficients, NOT surveyed conditions or forecasts.
const MaineWeather = (() => {
  'use strict';
  const LIMITS = Object.freeze({zones:256, observations:160, history:32, catchUpSteps:288, props:144});
  const min=Math.min,max=Math.max;
  const STEP = 5; // town minutes; independent of display framerate
  const SEASONS = Object.freeze(['spring','summer','autumn','winter']);
  const KINDS = Object.freeze(['clear','overcast','rain','heavy-rain','fog','frost','snow','sleet','freezing-rain','thaw']);
  const LABELS = Object.freeze({clear:'Clear skies',overcast:'Overcast',rain:'Rain','heavy-rain':'Heavy rain',fog:'River fog',frost:'Frost',snow:'Snow',sleet:'Sleet','freezing-rain':'Freezing rain',thaw:'Thaw'});
  const HAZARDS = Object.freeze(['dry','wet','puddles','wet-leaves','snow','packed-snow','slush','black-ice','frost']);
  const SURFACE_LABELS = Object.freeze({dry:'Dry pavement',wet:'Wet pavement',puddles:'Standing water','wet-leaves':'Wet leaves',snow:'Unplowed snow','packed-snow':'Packed snow',slush:'Slush','black-ice':'Black ice',frost:'Frost'});
  const num=(v,d,a,b)=>typeof v==='number'&&Number.isFinite(v)?max(a,min(b,v)):d;
  const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v;
  const safeName=n=>typeof n==='string'&&n.length>0&&n.length<=90&&!['__proto__','prototype','constructor'].includes(n);
  const own=(o,k)=>o&&Object.prototype.hasOwnProperty.call(o,k);
  function hash(text){let h=2166136261;for(const c of String(text))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
  function random(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),a|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  const emptyZone=()=>({wet:0,puddle:0,snow:0,packed:0,slush:0,ice:0,leaves:0,salt:0,bank:0,lastService:-1});
  const unitFields=['wet','puddle','snow','packed','slush','ice','leaves','salt','bank'];
  function defaults(time=480,seed=995){return {schemaVersion:1,seed:Math.floor(num(seed,995,0,4294967295)),mode:'dynamic',seasonBase:'autumn',seasonEpochDay:0,cursor:Math.floor(num(time,480,0,1440001439)/STEP),frontKey:'',wipers:true,zones:{},observations:[],history:[],revision:0};}
  function sanitize(raw,time=480,seed=995){
    const d=defaults(time,seed),v=raw&&raw.schemaVersion===1?raw:{};
    d.wipers=v.wipers!==false;
    d.mode=v.mode==='dynamic'||KINDS.includes(v.mode)?v.mode:'dynamic';
    d.seasonBase=SEASONS.includes(v.seasonBase)?v.seasonBase:'autumn';
    d.seasonEpochDay=Math.floor(num(v.seasonEpochDay,0,0,Math.floor(time/1440)));
    d.cursor=Math.floor(num(v.cursor,d.cursor,0,d.cursor));
    d.frontKey=typeof v.frontKey==='string'?v.frontKey.slice(0,100):'';
    d.revision=Math.floor(num(v.revision,0,0,1e9));
    const zones=v.zones&&typeof v.zones==='object'&&!Array.isArray(v.zones)?v.zones:{};
    for(const name of Object.keys(zones).slice(0,LIMITS.zones)){
      if(!safeName(name))continue;const z=emptyZone(),q=zones[name]||{};
      for(const f of unitFields)z[f]=num(q[f],0,0,1);
      z.lastService=Math.floor(num(q.lastService,-1,-1,time));d.zones[name]=z;
    }
    const seen=new Set();for(const o of (Array.isArray(v.observations)?v.observations:[]).slice(0,LIMITS.observations)){
      if(!o||!safeName(o.road)||seen.has(o.road)||!HAZARDS.includes(o.hazard))continue;seen.add(o.road);
      const hazards=Array.isArray(o.hazards)?[...new Set(o.hazards.filter(h=>HAZARDS.includes(h)))].slice(0,9):[o.hazard];
      d.observations.push({road:o.road,hazard:o.hazard,hazards,at:num(o.at,time,0,time),visits:Math.floor(num(o.visits,1,1,1e6))});
    }
    for(const h of (Array.isArray(v.history)?v.history:[]).slice(0,LIMITS.history)){
      if(!h||!['front','treatment','selection'].includes(h.type)||typeof h.text!=='string')continue;
      d.history.push({type:h.type,text:h.text.slice(0,180),at:num(h.at,time,0,time)});
    }
    return d;
  }
  function seasonAt(s,time){return SEASONS[(SEASONS.indexOf(s.seasonBase)+Math.floor(max(0,Math.floor(time/1440)-s.seasonEpochDay)/30))%4];}
  function forecast(s,time){
    time=num(time,480,0,1440001439);const season=seasonAt(s,time),minute=time%1440,front=Math.floor(time/180),rng=random(hash(`${s.seed}:front:${front}`));
    const sunStart=season==='winter'?450:season==='summer'?300:360,dayLength=season==='winter'?540:season==='summer'?900:720;
    const daylight=clamp(Math.sin(clamp((minute-sunStart)/dayLength)*Math.PI)*1.8);
    const base={spring:9,summer:22,autumn:10,winter:-5}[season];
    const daily=random(hash(`${s.seed}:temperature:${Math.floor(time/1440)}`))();
    let temp=base+(daily-.5)*9+Math.sin((minute-540)/1440*Math.PI*2)*5;
    const chance={spring:.42,summer:.25,autumn:.38,winter:.52}[season],roll=rng();let kind='clear';
    if(roll<chance){kind=temp< -1?'snow':temp<1?(rng()<.55?'freezing-rain':'sleet'):rng()<.30?'heavy-rain':'rain';}
    else if(roll<chance+.23)kind='overcast';
    else if(daylight<.15&&temp<1&&season!=='summer')kind='frost';
    else if(daylight<.30&&roll>.90)kind='fog';
    const custom=s.mode!=='dynamic';if(custom)kind=s.mode;
    // Presets are explicit fictional scenarios. Keep precipitation thermodynamically coherent.
    if(kind==='snow')temp=min(temp,-3);if(kind==='sleet')temp=-.4;if(kind==='freezing-rain')temp=-1;
    if(kind==='frost')temp=min(temp,-2);if(kind==='thaw')temp=max(temp,5);
    if(kind==='rain'||kind==='heavy-rain')temp=max(temp,3);
    const intensity=.45+rng()*.4,cloud=['clear','frost'].includes(kind)?.12:kind==='thaw'?.5:kind==='fog'?.85:.95;
    const rain=kind==='heavy-rain'?1:kind==='rain'?intensity:0,snow=kind==='snow'?intensity:0,sleet=kind==='sleet'?.7:0,freezing=kind==='freezing-rain'?.65:0;
    return {kind,season,tempC:temp,rain,snow,sleet,freezing,cloud,daylight,fog:kind==='fog'?.85:kind==='heavy-rain'?.22:kind==='snow'?.30:.02,
      wind:kind==='heavy-rain'?.85:kind==='snow'?.55:.15+rng()*.25,frontKey:`${s.mode}:${season}:${front}`,custom};
  }
  // Road attributes are seeded heuristics. They are not claimed as local measurements.
  function profile(name){const r=random(hash('road-weather:'+name)),primary=/^(main|elm|wells|somersworth)\b/i.test(name),secondary=/high|noble|market|school/i.test(name);return {shade:.15+r()*.7,drainage:.3+r()*.65,priority:primary?1:secondary?2:3,phase:Math.floor(r()*30)*5};}
  function evolve(z,p,w,minutes,time){
    const temp=w.tempC+(w.daylight>.2?(1-p.shade)*1.5:-p.shade*.8),effective=temp+z.salt*4;
    const liquid=w.rain+w.freezing*.3+w.sleet*.18;
    z.wet=clamp(z.wet+minutes*(liquid*.024-(.002+max(temp,0)*.00045)*(1-w.cloud*.5)));
    z.puddle=clamp(z.puddle+minutes*(liquid*(1-p.drainage)*.016-p.drainage*.0035));
    const melt=min(z.snow,max(effective,0)*minutes*.0025);
    z.snow=clamp(z.snow+minutes*w.snow*.0035+minutes*w.sleet*.001-melt);
    z.packed=clamp(z.packed+z.snow*minutes*.0016*(4-p.priority)-max(effective,0)*minutes*.0018);
    z.slush=clamp(z.slush+melt*.7+minutes*w.sleet*.002-max(effective,1)*minutes*.0015);
    if(melt>0)z.wet=clamp(z.wet+melt*.7);
    if(effective<-.3){const freeze=min(z.wet,minutes*(-effective)*.004*(.35+p.shade));z.ice=clamp(z.ice+freeze+minutes*w.freezing*.009+z.slush*minutes*.003);z.wet=clamp(z.wet-freeze*.5);z.puddle=clamp(z.puddle-freeze);z.slush=clamp(z.slush-freeze*.2);}
    else z.ice=clamp(z.ice-max(effective,.3)*minutes*.004);
    if(w.kind==='frost'&&effective<0)z.ice=clamp(max(z.ice,min(.20,z.ice+minutes*.002*p.shade)));
    z.leaves=clamp(z.leaves+minutes*(w.season==='autumn'?.0008+w.wind*.0018:-.002)-minutes*w.rain*.0015);
    z.salt=clamp(z.salt-minutes*(.0005+w.rain*.002));z.bank=clamp(z.bank-max(temp,0)*minutes*.0007);
    // Abstract municipal service: priority corridors first. Actual plow actors are visual representatives.
    const interval=p.priority===1?60:p.priority===2?120:240,slot=Math.floor((time+p.phase)/interval)*interval-p.phase;
    let treated=false;
    if(slot>=0&&slot>z.lastService&&slot>time-minutes&&(z.snow>.055||z.ice>.06||z.slush>.08)&&temp<4){
      z.lastService=slot;z.bank=clamp(z.bank+z.snow*.45);z.snow*=.30;z.packed*=.60;z.slush*=.42;z.salt=max(z.salt,.72);z.ice*=.65;treated=true;
    }
    for(const f of unitFields)z[f]=clamp(z[f]);return treated;
  }
  function condition(z,w,speed=0,tires=100){
    z=z||emptyZone();speed=Math.abs(num(speed,0,0,120));tires=num(tires,100,0,100);
    let hazard='dry',grip=1;
    if(z.wet>.12){hazard='wet';grip=1-z.wet*.18;}
    if(z.puddle>.2){hazard='puddles';grip=min(grip,.83);}
    if(z.leaves>.22&&z.wet>.18){hazard='wet-leaves';grip=min(grip,.76-z.leaves*.18);}
    if(z.snow>.07){hazard='snow';grip=min(grip,.7-z.snow*.3);}
    if(z.slush>.10){hazard='slush';grip=min(grip,.65-z.slush*.18);}
    if(z.packed>.13){hazard='packed-snow';grip=min(grip,.60-z.packed*.25);}
    if(z.ice>.06){hazard=z.ice>.22?'black-ice':'frost';grip=min(grip,.62-z.ice*.40);}
    const hydro=clamp((speed-14)/20)*clamp((z.puddle-.18)/.65)*(.45+(1-tires/100)*.55);
    grip=clamp(grip*(1-hydro*.6),.18,1);
    return {hazard,label:SURFACE_LABELS[hazard],grip,braking:clamp(grip,.20,1),drive:clamp(.5+grip*.5-hydro*.1,.35,1),response:clamp(.55+grip*.45,.55,1),rolling:z.snow*1.4+z.slush*.7,hydro,
      wetness:z.wet,puddle:z.puddle,snowDepth:z.snow,packed:z.packed,slush:z.slush,ice:z.ice,salt:z.salt,bank:z.bank,leaves:z.leaves,
      lastService:z.lastService,tempC:w.tempC,electrical:clamp(.25+(1-w.daylight)*.5+(w.rain+w.snow+w.freezing)*.2+max(0,4-w.tempC)*.012,0,1.5)};
  }
  class Director {
    constructor(raw,world,town={day:0,minuteOfDay:480,seed:995}){
      this.time=num(town.day,0,0,1e6)*1440+num(town.minuteOfDay,480,0,1439.999999);
      this.state=sanitize(raw,this.time,town.seed);this.enabled=false;this.roads=[];this.grid=new Map();this.profiles=new Map();this.byName=new Map();this.cachedProps=[];this.propKey='';
      const names=[...new Set((world.roads||[]).map(r=>r.name).filter(safeName))].sort().slice(0,LIMITS.zones);
      const allowed=new Set(names);this.current=forecast(this.state,this.state.cursor*STEP);
      for(const name of names){this.profiles.set(name,profile(name));this.byName.set(name,[]);if(!own(this.state.zones,name))this.state.zones[name]=this.primeZone(this.current);}
      for(const n of Object.keys(this.state.zones))if(!allowed.has(n))delete this.state.zones[n];
      this.state.observations=this.state.observations.filter(o=>allowed.has(o.road));
      for(const r of world.roads||[]){if(!allowed.has(r.name)||![r.x1,r.x2,r.z1,r.z2,r.width].every(Number.isFinite))continue;
        const len=Math.hypot(r.x2-r.x1,r.z2-r.z1);if(len<.5||len>2000)continue;
        const q={...r,len,yaw:Math.atan2(r.x2-r.x1,r.z2-r.z1),index:this.roads.length};this.roads.push(q);this.byName.get(r.name).push(q);
        for(let x=Math.floor((min(r.x1,r.x2)-25)/200);x<=Math.floor((max(r.x1,r.x2)+25)/200);x++)for(let z=Math.floor((min(r.z1,r.z2)-25)/200);z<=Math.floor((max(r.z1,r.z2)+25)/200);z++){
          const key=x+','+z;if(!this.grid.has(key))this.grid.set(key,[]);this.grid.get(key).push(q);
        }
      }
      this.advanceTo(this.time,true); // bounded old-save catch-up; not wall-clock/offline progress
    }
    primeZone(w){const z=emptyZone();z.wet=w.rain*.55;z.puddle=w.rain>.8?.20:0;z.snow=w.snow*.35;z.ice=w.freezing*.6+(w.kind==='frost'?.12:0);z.slush=w.sleet*.25;z.leaves=w.season==='autumn'?.30:0;return z;}
    note(type,text,time){this.state.history.unshift({type,text,at:time});this.state.history.length=min(this.state.history.length,LIMITS.history);this.state.revision=(this.state.revision+1)%1e9;}
    advanceTo(time,active=true){
      if(!active||!Number.isFinite(time)||time<this.state.cursor*STEP)return;
      this.time=num(time,this.time,0,1440001439);const target=Math.floor(this.time/STEP),s=this.state;if(target===s.cursor)return;
      // A forged/very old cursor never causes an unbounded synchronous catch-up.
      if(target-s.cursor>LIMITS.catchUpSteps){s.cursor=target-LIMITS.catchUpSteps;for(const z of Object.values(s.zones))z.lastService=min(z.lastService,s.cursor*STEP);}
      while(s.cursor<target){s.cursor++;const t=s.cursor*STEP,w=forecast(s,t);let serviced=0;
        for(const [name,p] of this.profiles)if(evolve(s.zones[name],p,w,STEP,t))serviced++;
        if(w.frontKey!==s.frontKey){s.frontKey=w.frontKey;this.note('front',LABELS[w.kind]+' · '+w.season+' · '+Math.round(w.tempC)+'°C',t);}
        if(serviced)this.note('treatment',`Public works treated ${serviced} road corridor${serviced===1?'':'s'}; priority routes first.`,t);
        this.current=w;
      }
      this.current=forecast(s,s.cursor*STEP);
    }
    select(mode,season,time=this.time){
      if(!(mode==='dynamic'||KINDS.includes(mode))||!SEASONS.includes(season))return false;
      const s=this.state;s.mode=mode;s.seasonBase=season;s.seasonEpochDay=Math.floor(time/1440);s.cursor=Math.floor(time/STEP);this.time=time;this.current=forecast(s,s.cursor*STEP);s.frontKey=this.current.frontKey;
      // An explicit scenario selection establishes its starting surface, not an invisible timer skip.
      for(const name of this.profiles.keys())s.zones[name]=this.primeZone(this.current);
      this.note('selection',`${mode==='dynamic'?'Seeded seasonal journey':LABELS[mode]+' scenario'} · ${season}`,time);this.propKey='';return true;
    }
    locate(x,z){let best=null,dist=Infinity;for(const r of this.grid.get(Math.floor(x/200)+','+Math.floor(z/200))||[]){const dx=r.x2-r.x1,dz=r.z2-r.z1,t=clamp(((x-r.x1)*dx+(z-r.z1)*dz)/(r.len*r.len)),d=Math.hypot(x-r.x1-t*dx,z-r.z1-t*dz);if(d<dist&&d<r.width/2+5){best={road:r,t,distance:d};dist=d;}}return best;}
    sample(player,vehicle={tires:100}){const near=this.locate(player.x,player.z),z=near?this.state.zones[near.road.name]:this.primeZone(this.current);return {...condition(z,this.current,Math.hypot(player.vx||0,player.vz||0),vehicle.tires),road:near?.road.name||'',onRoad:!!near,priority:near?this.profiles.get(near.road.name).priority:0};}
    observe(sample,distanceM){if(!sample.road||!Number.isFinite(distanceM)||distanceM<=0)return false;const s=this.state;let o=s.observations.find(o=>o.road===sample.road);
      if(o&&this.time-o.at<15&&o.hazard===sample.hazard)return false;
      if(o){o.hazard=sample.hazard;o.at=this.time;o.visits=min(1e6,o.visits+1);if(!o.hazards.includes(sample.hazard))o.hazards.push(sample.hazard);s.observations=s.observations.filter(x=>x!==o);}
      else o={road:sample.road,hazard:sample.hazard,hazards:[sample.hazard],at:this.time,visits:1};
      s.observations.unshift(o);s.observations.length=min(LIMITS.observations,s.observations.length);return true;
    }
    context(){const key=this.state.cursor+':'+this.state.revision;if(this.contextKey===key)return this.cachedContext;this.contextKey=key;let puddle=0,snow=0,ice=0;const zones=Object.values(this.state.zones);for(const z of zones){puddle=max(puddle,z.puddle);snow=max(snow,z.snow);ice=max(ice,z.ice);}const w=this.current;
      return this.cachedContext={...w,standingWater:puddle,snowCover:snow,iceCover:ice,trafficSpeed:clamp(1-w.fog*.32-w.snow*.25-w.rain*.16-ice*.25,.40,1),needsPlow:snow>.06||ice>.12||w.snow>.1};
    }
    scene(sample){const w=this.current;return {...w,wetness:sample?.wetness||0,groundSnow:clamp((sample?.snowDepth||0)+(sample?.packed||0)+(sample?.bank||0)*.4),visibilityM:Math.round(3/(.0017+w.fog*.026+w.snow*.004))};}
    // Cheap nearby road dressing; cached by movement cell + 5-minute weather tick.
    props(player){if(!this.enabled)return [];const key=[Math.floor(player.x/30),Math.floor(player.z/30),this.state.cursor,this.state.revision].join(':');if(key===this.propKey)return this.cachedProps;this.propKey=key;
      const set=new Set();for(let x=Math.floor(player.x/200)-1;x<=Math.floor(player.x/200)+1;x++)for(let z=Math.floor(player.z/200)-1;z<=Math.floor(player.z/200)+1;z++)for(const r of this.grid.get(x+','+z)||[])set.add(r);
      const out=[];const add=(r,t,off,y,w,h,d,color,material=0,rough=.9)=>{if(out.length>=LIMITS.props)return;const dx=(r.x2-r.x1)/r.len,dz=(r.z2-r.z1)/r.len;out.push({mesh:'box',x:r.x1+dx*r.len*t+dz*off,z:r.z1+dz*r.len*t-dx*off,y,w,h,d,color,yaw:r.yaw,material,rough});};
      const roads=[...set].sort((a,b)=>Math.hypot((a.x1+a.x2)/2-player.x,(a.z1+a.z2)/2-player.z)-Math.hypot((b.x1+b.x2)/2-player.x,(b.z1+b.z2)/2-player.z)).slice(0,50);
      for(const r of roads){const z=this.state.zones[r.name];for(let m=6;m<r.len;m+=14){const t=m/r.len,x=r.x1+(r.x2-r.x1)*t,zz=r.z1+(r.z2-r.z1)*t;if(Math.hypot(x-player.x,zz-player.z)>155)continue;
          if(z.snow>.05||z.bank>.04){const bank=max(z.snow,z.bank);for(const side of [-1,1])add(r,t,side*(r.width/2+.28),.22+bank*.12,.72,.1+bank*.22,10,'#d8e1e4');}
          if(z.snow>.10)add(r,t,0,.22,r.width*.85,.018,11,z.salt>.25?'#b9c6ca':'#d7e0e4');
          else if(z.packed>.15||z.slush>.10)add(r,t,r.width*.19,.225,r.width*.27,.02,9,z.packed>.15?'#bac6cd':'#828f93');
          if(z.ice>.13)add(r,t,-r.width*.14,.242,r.width*.45,.013,7,'#8ba3ad',5,.09);
          else if(z.puddle>.20)add(r,t,-r.width*.28,.238,r.width*.22,.012,4,'#354b54',5,.09);
          if(z.leaves>.20&&z.snow<.10)for(const side of [-1,1])add(r,t,side*r.width*.38,.243,.32+z.leaves,.013,2.2,z.wet>.15?'#705641':'#b38d58');
        }if(out.length>=LIMITS.props)break;
      }this.cachedProps=out;return out;
    }
  }
  return Object.freeze({LIMITS,STEP,SEASONS,KINDS,LABELS,HAZARDS,SURFACE_LABELS,defaults,sanitize,seasonAt,forecast,profile,evolve,condition,Director,hash,random,emptyZone});
})();

  /* MAINE_WEATHER_END */

  /* TOWN_DIRECTOR_BEGIN */
// Embedded inside RebornCore by tools/sync-town.cjs. No runtime dependency.
const Town = (() => {
  'use strict';
  const LIMITS=Object.freeze({events:6,actors:12,history:96,resolved:256,consequences:48,closures:6});
  const num=(v,d,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
  const str=(v,n=120)=>typeof v==='string'?v.slice(0,n):'';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const BANDS=[['Late Night',0,270],['Early Morning',270,390],['Morning Commute',390,510],['School Arrival',510,570],['Daytime',570,870],['School Dismissal',870,990],['Evening Commute',990,1140],['Evening',1140,1380],['Late Night',1380,1440]];
  const band=m=>BANDS.find(b=>m>=b[1]&&m<b[2])?.[0]||'Late Night';
  const now=s=>s.day*1440+s.minuteOfDay;
  function random(seed){let x=seed>>>0;return()=>{x=(x+0x6D2B79F5)>>>0;let t=Math.imul(x^(x>>>15),x|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  function hash(v){let h=2166136261;for(const c of String(v)){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;}
  // All rhythms below are fictional gameplay schedules, not real opening hours.
  const rows=[
    ['disabled-vehicle','Disabled vehicle','A fictional driver has pulled over with a mechanical problem.','vehicle','local',120,'all','any','body',0],
    ['stranded-motorist','Stranded motorist','A fictional motorist needs a safe way home.','vehicle','local',100,'all','any','time',0],
    ['overheating','Overheating vehicle','Steam rises from a stopped car. Let it cool before approaching.','vehicle','local',90,'day','any','coolant',0],
    ['flat-tire','Flat tire','A driver is waiting clear of traffic beside a deflated tire.','vehicle','local',120,'all','any','time',0],
    ['dead-battery','Dead battery','A parked car will not crank. Sharing reserve costs battery charge.','vehicle','commercial',100,'morning','any','battery',0],
    ['loose-cargo','Loose cargo','Boxes have slipped onto the road edge. Slow down before helping.','debris','commercial',70,'day','any','tires',1],
    ['fallen-branch','Fallen branch','A limb narrows one side of the road. Keep the opposite lane clear.','branch','local',100,'all','rain','tires',1],
    ['storm-debris','Storm debris','Windblown debris is collecting at the verge.','debris','local',120,'all','rain','tires',1],
    ['utility-line','Downed utility line','Stay in the car and well clear. Only qualified crews may approach.','utility','local',160,'all','rain','unsafe',1],
    ['lane-obstruction','Temporary lane obstruction','One lane has a temporary obstruction. Opposing access remains open.','barrier','local',80,'day','any','time',1],
    ['delivery-stall','Stalled delivery van','A delivery vehicle is waiting for assistance at the shoulder.','van','commercial',90,'day','any','battery',0],
    ['construction','Road construction','A fictional crew has coned off part of a lane. Use caution.','works','local',180,'day','any','unsafe',1],
    ['utility-work','Utility work','A service crew is working behind a temporary barrier.','utility','commercial',150,'day','any','unsafe',1],
    ['public-works','Public-works activity','A maintenance crew is clearing the shoulder.','works','local',120,'morning','any','time',0],
    ['power-outage','Localized power outage','A block is without power. Report hazards without entering equipment areas.','utility','commercial',180,'all','rain','unsafe',0],
    ['flooded-shoulder','Flooded shoulder','Standing water makes the shoulder unsafe. Stay on the dry lane.','water','local',110,'all','rain','unsafe',1],
    ['deer','Deer near the road','An animal is near the verge. Slow down and leave room.','animal','local',45,'edges','any','unsafe',0],
    ['lost-pet','Lost fictional pet','A fictional pet is waiting near a public roadside area.','animal','commercial',100,'day','any','time',0],
    ['minor-collision','Minor collision','Two fictional drivers are safely out of traffic and need assistance.','emergency','local',90,'commute','any','unsafe',1],
    ['ambulance','Ambulance response','Keep an access lane clear for a fictional medical response.','emergency','commercial',60,'all','any','unsafe',0],
    ['fire-response','Fire response','Responders need space. Do not approach the hazard.','emergency','commercial',100,'all','any','unsafe',1],
    ['traffic-stop','Police traffic stop','A fictional stop occupies the shoulder. Pass slowly without interfering.','emergency','local',55,'evening','any','unsafe',0],
    ['school-arrival','School arrival congestion','Fictional school traffic is slowing at the public approach.','bus','school',60,'arrival','any','time',1],
    ['school-dismissal','School dismissal congestion','Fictional school traffic needs a clear public approach.','bus','school',70,'dismissal','any','time',1],
    ['procession','Funeral procession','A quiet fictional procession is passing. Give it time and space.','vehicle','local',55,'day','any','unsafe',0],
    ['community-traffic','Community-event traffic','Visitors need directions around a fictional public event.','vehicle','commercial',100,'evening','any','time',0],
    ['plow-staging','Plow preparation','A fictional public-works truck is preparing equipment off the travel lane.','works','local',100,'morning','any','unsafe',0],
    ['jump-start','Jump-start requested','A fictional driver asks for help restarting a car.','vehicle','commercial',100,'all','any','battery',0],
    ['directions','Directions requested','A visitor is stopped safely and looking for a public landmark.','vehicle','commercial',75,'day','any','time',0],
    ['detour','Temporary detour','Crews recommend another road while a reduced lane remains passable.','barrier','local',120,'all','any','time',1],
    ['return-assistance','A familiar act of kindness','A fictional volunteer offers reserve supplies after your earlier help.','van','commercial',120,'all','any','reward',0]
  ];
  const catalog=Object.freeze(rows.map(r=>Object.freeze({type:r[0],title:r[1],description:r[2],visual:r[3],district:r[4],duration:r[5],schedule:r[6],condition:r[7],cost:r[8],closure:!!r[9],risk:r[8]==='unsafe'?'Keep clear; call qualified assistance.':r[9]?'Slow down; road-edge hazard.':'Stop fully off the travel lane.',followUp:r[8]==='reward'?'assistance-consumed':'community-support'})));
  const definitions=new Map(catalog.map(d=>[d.type,d]));
  const STATES=['scheduled','active','acknowledged','assistance-called','player-helping','temporarily-stabilized'];
  const FINAL=['resolved','failed','expired-with-consequence'];
  const ACTORS=['commuter','school-bus','delivery','public-works','emergency','late-local','snowplow'];
  const ACTIONS={help:'Stop and help',call:'Call for assistance',warn:'Warn or direct traffic',detour:'Take a detour',continue:'Continue driving',unsafe:'Decline / abandon: Jetta is unsafe',accept:'Accept reserve supplies'};
  const defaults=()=>({schemaVersion:1,seed:995,day:0,minuteOfDay:480,timeScale:1,trust:50,lastSlot:-1,lastActorSlot:-1,revision:0,activeEvents:[],resolvedEvents:[],consequences:[],closures:[],actors:[],history:[],stats:{helped:0,called:0,ignored:0,failed:0,assistance:0}});
  const position=p=>p&&['x','z','t','yaw'].every(k=>typeof p[k]==='number'&&Number.isFinite(p[k]))&&Math.abs(p.x)<1e6&&Math.abs(p.z)<1e6&&p.t>=0&&p.t<=1&&typeof p.roadId==='string'?{x:p.x,z:p.z,t:p.t,yaw:num(p.yaw,0,-Math.PI,Math.PI),roadId:str(p.roadId,140),road:str(p.road,90),side:p.side===-1?-1:1,lane:!!p.lane}:null;
  const eventID=id=>typeof id==='string'&&/^t\d+-\d+-\d+-[a-z-]+$/.test(id)&&id.length<120;
  function sanitize(raw){
    const s=defaults(),v=raw&&typeof raw==='object'?raw:{};
    for(const [k,lo,hi] of [['seed',0,4294967295],['day',0,1000000],['minuteOfDay',0,1439.999999],['timeScale',.1,10],['trust',0,100],['revision',0,1e9]])s[k]=num(v[k],s[k],lo,hi);
    s.seed=Math.floor(s.seed);s.day=Math.floor(s.day);const time=now(s);
    s.lastSlot=Math.floor(num(v.lastSlot,-1,-1,Math.floor(time/90)));s.lastActorSlot=Math.floor(num(v.lastActorSlot,-1,-1,Math.floor(time/30)));
    const arr=(key)=>Array.isArray(v[key])?v[key].slice(0,1024):[];const seen=new Set();
    for(const e of arr('resolvedEvents')){if(s.resolvedEvents.length>=LIMITS.resolved)break;if(!e||!eventID(e.id)||seen.has(e.id)||!definitions.has(e.type)||!FINAL.includes(e.state))continue;seen.add(e.id);s.resolvedEvents.push({id:e.id,type:e.type,state:e.state,at:num(e.at,time,0,time),choice:str(e.choice,30),road:str(e.road,90)});}
    for(const e of arr('activeEvents')){if(s.activeEvents.length>=6)break;const p=position(e?.location);if(!e||!eventID(e.id)||seen.has(e.id)||!definitions.has(e.type)||!STATES.includes(e.state)||!p)continue;seen.add(e.id);const created=num(e.created,time,0,time),expires=num(e.expires,time+60,created,Math.min(time+360,created+360));s.activeEvents.push({id:e.id,type:e.type,state:e.state,location:p,created,expires,actionAt:num(e.actionAt,0,0,time+60),choice:Object.hasOwn(ACTIONS,e.choice)?e.choice:'',impact:!!e.impact});}
    for(const e of arr('history').slice(0,96))if(e&&eventID(e.id)&&definitions.has(e.type))s.history.push({id:e.id,type:e.type,at:num(e.at,time,0,time),text:str(e.text,180),road:str(e.road,90)});
    const used=new Set();for(const e of arr('consequences')){if(s.consequences.length>=48)break;if(!e||!eventID(e.id)||used.has(e.id)||!['support','caution','assisted'].includes(e.kind))continue;used.add(e.id);s.consequences.push({id:e.id,kind:e.kind,until:num(e.until,time,0,time+2880),road:str(e.road,90)});}
    // Closure authority comes only from a valid active event, never imported coordinates.
    for(const e of s.activeEvents)if(definitions.get(e.type).closure)s.closures.push({id:e.id,roadId:e.location.roadId,until:e.expires,widthFactor:.55});
    const actorIDs=new Set();for(const a of arr('actors')){if(s.actors.length>=12)break;const p=position(a?.location);if(!a||!p||!ACTORS.includes(a.kind)||typeof a.id!=='string'||a.id.length>100||!/^a\d+-\d+-\d+$/.test(a.id)||actorIDs.has(a.id))continue;actorIDs.add(a.id);const route=Array.isArray(a.route)?a.route.slice(0,8).filter(r=>typeof r==='string'&&r.length<141):[];if(!route.length)continue;s.actors.push({id:a.id,kind:a.kind,location:p,route,index:Math.floor(num(a.index,0,0,route.length-1)),origin:str(a.origin,140),destination:str(a.destination,140),expires:num(a.expires,time+30,0,time+90),speed:num(a.speed,0,0,15)});}
    for(const k of Object.keys(s.stats))s.stats[k]=Math.floor(num(v.stats?.[k],0,0,1e9));
    return s;
  }
  function eligible(d,s,weather){const w=weather&&typeof weather==='object'?weather:null;if(w){if(d.type==='flooded-shoulder'&&w.standingWater<.18)return false;if(d.type==='plow-staging'&&!w.needsPlow)return false;}const wet=w?(w.rain>.15||w.freezing>.1||w.wind>.55||w.snow>.1):weather==='rain';const b=band(s.minuteOfDay),schedule=d.schedule;return (d.condition==='any'||wet)&&(d.cost!=='reward'||s.trust>=60&&s.consequences.some(c=>c.kind==='support'&&c.until>now(s)))&&(schedule==='all'||schedule==='day'&&['Daytime','School Arrival','School Dismissal'].includes(b)||schedule==='morning'&&['Early Morning','Morning Commute'].includes(b)||schedule==='commute'&&b.includes('Commute')||schedule==='evening'&&['Evening','Late Night'].includes(b)||schedule==='edges'&&['Early Morning','Evening','Late Night'].includes(b)||schedule==='arrival'&&b==='School Arrival'||schedule==='dismissal'&&b==='School Dismissal');}
  const roadID=r=>`${r.name}:${r.x1.toFixed(2)},${r.z1.toFixed(2)}:${r.x2.toFixed(2)},${r.z2.toFixed(2)}`;
  class Grid{
    constructor(size=100){this.size=size;this.cells=new Map();}
    key(x,z){return Math.floor(x/this.size)+','+Math.floor(z/this.size);}
    add(item,minX,minZ,maxX,maxZ){for(let x=Math.floor(minX/this.size);x<=Math.floor(maxX/this.size);x++)for(let z=Math.floor(minZ/this.size);z<=Math.floor(maxZ/this.size);z++){const k=x+','+z;let a=this.cells.get(k);if(!a)this.cells.set(k,a=[]);a.push(item);}}
    at(x,z){return this.cells.get(this.key(x,z))||[];}
  }
  const segmentDistance=(p,r)=>{const dx=r.x2-r.x1,dz=r.z2-r.z1,t=clamp(((p.x-r.x1)*dx+(p.z-r.z1)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(p.x-r.x1-t*dx,p.z-r.z1-t*dz);};
  function inside(p,points){let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>p.z)!==(b[1]>p.z)&&p.x<(b[0]-a[0])*(p.z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
  class Network{
    constructor(world){
      this.world=world;this.roads=new Map();this.ends=new Map();this.water=new Grid();this.buildings=new Grid();this.roadGrid=new Grid(250);
      for(const b of world.buildings||[]){const r=Math.hypot(b.w,b.d)/2+4;this.buildings.add(b,b.x-r,b.z-r,b.x+r,b.z+r);}
      for(const r of world.roads||[]){if(![r.x1,r.x2,r.z1,r.z2,r.width].every(Number.isFinite)||Math.hypot(r.x2-r.x1,r.z2-r.z1)<20)continue;const id=roadID(r),q={...r,id,len:Math.hypot(r.x2-r.x1,r.z2-r.z1)};this.roads.set(id,q);for(const [x,z] of [[r.x1,r.z1],[r.x2,r.z2]]){const k=Math.round(x)+','+Math.round(z);let a=this.ends.get(k);if(!a)this.ends.set(k,a=[]);a.push(id);}this.roadGrid.add(q,Math.min(r.x1,r.x2),Math.min(r.z1,r.z2),Math.max(r.x1,r.x2),Math.max(r.z1,r.z2));}
      for(const f of world.openContext?.waterways||[]){const pts=f.points||[];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i];if(!Array.isArray(a)||!Array.isArray(b)||!a.concat(b).every(Number.isFinite))continue;const r={x1:a[0],z1:a[1],x2:b[0],z2:b[1],width:num(f.widthM,4,1,100)};if(Math.hypot(r.x2-r.x1,r.z2-r.z1)>2000)continue;this.water.add(r,Math.min(r.x1,r.x2)-r.width,Math.min(r.z1,r.z2)-r.width,Math.max(r.x1,r.x2)+r.width,Math.max(r.z1,r.z2)+r.width);}}
      for(const f of world.openContext?.waterPolygons||[]){const pts=f.points;if(!Array.isArray(pts)||pts.length<3||!pts.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))continue;const xs=pts.map(p=>p[0]),zs=pts.map(p=>p[1]),a=Math.min(...xs),b=Math.min(...zs),c=Math.max(...xs),d=Math.max(...zs);if(c-a>3000||d-b>3000)continue;this.water.add({points:pts},a,b,c,d);}
      // Compile public-road pools once. No building/road scan in the fixed-step loop.
      const anchors=world.landmarks||[],spawn=world.spawn||{x:0,z:0};this.pools={local:[],commercial:[],school:[]};
      for(const r of this.roads.values()){const mid={x:(r.x1+r.x2)/2,z:(r.z1+r.z2)/2};if(r.surface==='gravel'||r.len<40)continue;const near=anchors.filter(l=>distance(l,mid)<550);if(distance(mid,spawn)<1500||near.length)this.pools.local.push(r.id);if(near.some(l=>/retail|commercial|civic/.test(l.category)||/farms|market|crossing|town-office|hannaford/.test(l.id)))this.pools.commercial.push(r.id);if(near.some(l=>/school|academy/.test(l.id)))this.pools.school.push(r.id);}
    }
    point(id,t,side=1,lane=false){const r=this.roads.get(id);if(!r)return null;const dx=(r.x2-r.x1)/r.len,dz=(r.z2-r.z1)/r.len,off=(lane?r.width*.25:r.width/2+1.75)*side;return {roadId:id,road:r.name,t,side,lane,x:r.x1+(r.x2-r.x1)*t-dz*off,z:r.z1+(r.z2-r.z1)*t+dx*off,yaw:Math.atan2(dx*side,-dz*side)};}
    valid(p,player,occupied=[],minDistance=65){
      if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z))return false;const b=this.world.bounds;if(b&&(p.x<b.minX+4||p.x>b.maxX-4||p.z<b.minZ+4||p.z>b.maxZ-4))return false;
      if(player&&distance(p,player)<minDistance||occupied.some(q=>distance(p,q)<35))return false;
      if(this.water.at(p.x,p.z).some(w=>w.points?inside(p,w.points):segmentDistance(p,w)<w.width/2+2))return false;
      if(this.buildings.at(p.x,p.z).some(b=>{const dx=p.x-b.x,dz=p.z-b.z,co=Math.cos(b.yaw||0),si=Math.sin(b.yaw||0);return Math.abs(co*dx-si*dz)<b.w/2+2.8&&Math.abs(si*dx+co*dz)<b.d/2+2.8;}))return false;
      return true;
    }
    restore(p){const q=p&&this.point(p.roadId,p.t,p.side,p.lane);return q&&distance(q,p)<.5&&this.valid(q,null)?q:null;}
    placement(d,seed,player,events,closures){const pool=this.pools[d.district]||this.pools.local;if(!pool.length)return null;const r=random(seed),taken=events.map(e=>e.location);for(let i=0;i<64;i++){const id=pool[Math.floor(r()*pool.length)];if(closures.some(c=>c.roadId===id))continue;const p=this.point(id,.22+r()*.56,r()>.5?1:-1,false);if(this.valid(p,player,taken))return p;}return null;}
    route(first,side,seed){const out=[first],r=random(seed);let current=this.roads.get(first);for(let i=0;i<5;i++){const k=Math.round(side===1?current.x2:current.x1)+','+Math.round(side===1?current.z2:current.z1),choices=(this.ends.get(k)||[]).filter(id=>!out.includes(id)&&(()=>{const q=this.roads.get(id);return Math.hypot((side===1?q.x1:q.x2)-(side===1?current.x2:current.x1),(side===1?q.z1:q.z2)-(side===1?current.z2:current.z1))<2;})());if(!choices.length)break;const id=choices[Math.floor(r()*choices.length)];out.push(id);current=this.roads.get(id);}return out;}
  }
  function unsafe(v){return !v||v.body<25||v.brakes<25||v.tires<20||v.battery<15||v.engineTempC>110||v.fuel<2||v.faults?.brakeHydraulics?.active&&v.faults.brakeHydraulics.severity>.5;}
  function choices(e,v){const d=definitions.get(e.type);if(!d)return[];const ids=['call','warn','detour','continue','unsafe'];if(d.cost==='reward')ids.unshift('accept');else if(d.cost!=='unsafe')ids.unshift('help');return ids.map(id=>({id,label:ACTIONS[id],disabled:(id==='help'&&(unsafe(v)||d.cost==='battery'&&v.battery<35||d.cost==='coolant'&&v.coolant<35))||['assistance-called','player-helping','temporarily-stabilized'].includes(e.state)&&!['continue','unsafe'].includes(id),effect:id==='help'?`Requires remaining nearby for 8 town minutes. ${d.cost==='battery'?'Uses 8% battery.':d.cost==='coolant'?'Uses 6% coolant.':'Uses a little fuel; idling raises temperature.'} Trust +2 on completion.`:id==='call'?'Assistance arrives after 15 town minutes. Trust +1 on resolution.':id==='warn'?'Stabilizes the scene; assistance follows after 10 town minutes. Trust +1.':id==='unsafe'?'Safety-first withdrawal: no trust penalty.':id==='accept'?'Receive a small battery/fuel reserve once.':id==='detour'?'Leave this reduced lane; consult M for another named road.':'No reward. Leaving accepted help unfinished reduces trust.'}));}
  const transitions={scheduled:['active'],active:['acknowledged','expired-with-consequence','resolved','failed'],acknowledged:['assistance-called','player-helping','temporarily-stabilized','expired-with-consequence','resolved','failed'], 'assistance-called':['resolved','failed'],'player-helping':['resolved','failed','assistance-called'],'temporarily-stabilized':['resolved','failed']};
  class Director{
    constructor(raw,world){this.state=sanitize(raw);this.network=new Network(world);this.messages=[];this.enabled=false;this.actorAccumulator=0;this.logicAccumulator=0;this.contactCooldown=0;this.attach(world);}
    attach(world){if(this.network.world!==world)this.network=new Network(world);const s=this.state;s.activeEvents=s.activeEvents.filter(e=>{const p=this.network.restore(e.location);if(p){e.location=p;if(e.state==='scheduled')e.state='active';}return !!p;});s.actors=s.actors.filter(a=>this.network.restore(a.location)&&a.route.every(id=>this.network.roads.has(id))&&a.route[a.index]===a.location.roadId&&a.expires>now(s));for(const a of s.actors){a.origin=a.route[0];a.destination=a.route.at(-1);}this.syncClosures();}
    note(e,text){const s=this.state;s.history.unshift({id:e.id,type:e.type,at:now(s),road:e.location.road,text});s.history.length=Math.min(96,s.history.length);s.revision=(s.revision+1)%1e9;this.messages.push({id:e.id,title:definitions.get(e.type).title,text,road:e.location.road});if(this.messages.length>12)this.messages.shift();}
    transition(e,state){if(!transitions[e.state]?.includes(state))return false;e.state=state;return true;}
    syncClosures(){this.state.closures=this.state.activeEvents.filter(e=>definitions.get(e.type).closure&&e.expires>now(this.state)).map(e=>({id:e.id,roadId:e.location.roadId,until:e.expires,widthFactor:.55}));}
    resolve(e,state,trust=0){if(!this.transition(e,state))return false;const s=this.state;if(s.resolvedEvents.some(q=>q.id===e.id))return false;s.trust=clamp(s.trust+trust,0,100);s.resolvedEvents.unshift({id:e.id,type:e.type,state,at:now(s),choice:e.choice,road:e.location.road});s.resolvedEvents.length=Math.min(256,s.resolvedEvents.length);s.activeEvents=s.activeEvents.filter(q=>q.id!==e.id);if(state==='failed')s.stats.failed++;if(state==='expired-with-consequence')s.stats.ignored++;const kind=state==='resolved'&&trust>0?'support':state==='resolved'?'assisted':'caution';s.consequences.unshift({id:e.id,kind,until:now(s)+(kind==='support'?1440:180),road:e.location.road});s.consequences=s.consequences.slice(0,48);this.syncClosures();this.note(e,`${state}: ${e.choice||'timed out'}. ${kind==='caution'?'Caution remains in the town ledger.':kind==='support'?'Community support may become available.':'Response recorded.'}`);return true;}
    generate(player,weather){const s=this.state,slot=Math.floor(now(s)/90);if(slot<=s.lastSlot)return;s.lastSlot=slot;const defs=catalog.filter(d=>eligible(d,s,weather));if(!defs.length)return;const r=random(hash(`${s.seed}:${slot}:${Math.floor(s.trust/10)}`));for(let k=0;k<3&&s.activeEvents.length<6;k++){const d=defs[Math.floor(r()*defs.length)],id=`t${s.seed}-${slot}-${k}-${d.type}`;if(s.activeEvents.some(e=>e.id===id)||s.resolvedEvents.some(e=>e.id===id))continue;const location=this.network.placement(d,hash(id),player,s.activeEvents,s.closures);if(!location)continue;const e={id,type:d.type,state:'scheduled',location,created:now(s),expires:now(s)+d.duration,actionAt:0,choice:'',impact:false};this.transition(e,'active');s.activeEvents.push(e);this.note(e,'Roadside incident active.');}this.syncClosures();}
    scheduleActors(player,weather){const s=this.state,slot=Math.floor(now(s)/30);if(slot<=s.lastActorSlot)return;s.lastActorSlot=slot;const b=band(s.minuteOfDay),kinds=b.includes('School')?['school-bus','commuter']:b.includes('Commute')?['commuter','commuter','delivery']:b==='Late Night'?['late-local']:b==='Early Morning'?['public-works','delivery']:['delivery','commuter','public-works'];if(weather?.needsPlow){const wi=kinds.indexOf('public-works');if(wi>=0)kinds[wi]='snowplow';else kinds.push('snowplow');}if(s.activeEvents.some(e=>definitions.get(e.type).visual==='emergency'||e.state==='assistance-called'))kinds.push('emergency');const r=random(hash(`${s.seed}:actors:${slot}`));for(let k=0;k<kinds.length&&s.actors.length<12;k++){const pool=this.network.pools[kinds[k]==='school-bus'?'school':'local'];for(let tries=0;tries<24&&pool.length;tries++){const id=pool[Math.floor(r()*pool.length)],side=r()>.5?1:-1,p=this.network.point(id,side===1?.12:.88,side,true);if(s.closures.some(c=>c.roadId===id)||!this.network.valid(p,player,s.actors.map(a=>a.location).concat(s.activeEvents.map(e=>e.location)),80))continue;const route=this.network.route(id,side,hash(`${slot}:${k}`));s.actors.push({id:`a${s.seed}-${slot}-${k}`,kind:kinds[k],location:p,route,index:0,origin:route[0],destination:route.at(-1),expires:now(s)+60,speed:0});break;}}}
    interact(id,choice,vehicle,player){const s=this.state,e=s.activeEvents.find(e=>e.id===id);if(!this.enabled||!e||!player||distance(player,e.location)>22||Math.hypot(player.vx||0,player.vz||0)>1.5)return {ok:false,reason:'Stop safely within 22 m of the incident.'};const option=choices(e,vehicle).find(c=>c.id===choice);if(!option||option.disabled)return {ok:false,reason:'This action is unavailable or the Jetta is unsafe.'};if(e.state==='active')this.transition(e,'acknowledged');
      if(choice==='continue'||choice==='detour'){if(e.state==='player-helping'){e.choice=choice;this.resolve(e,'failed',-1);}else{e.choice=choice;this.note(e,choice==='detour'?'Driver chose another route; incident remains.':'Driver continued; incident remains.');}return {ok:true};}
      e.choice=choice;
      if(choice==='unsafe'){if(e.state==='player-helping')this.transition(e,'assistance-called');else if(e.state==='acknowledged')this.transition(e,'assistance-called');e.actionAt=now(s)+15;this.note(e,'Safety-first withdrawal; assistance requested, no trust penalty.');}
      else if(choice==='accept'){vehicle.fuel=clamp(vehicle.fuel+8,0,100);vehicle.battery=clamp(vehicle.battery+12,0,100);s.stats.assistance++;s.consequences=s.consequences.filter(c=>c.kind!=='support');this.resolve(e,'resolved',0);}
      else if(choice==='help'){const d=definitions.get(e.type);if(!this.transition(e,'player-helping'))return {ok:false};if(d.cost==='battery')vehicle.battery=clamp(vehicle.battery-8,0,100);if(d.cost==='coolant')vehicle.coolant=clamp(vehicle.coolant-6,0,100);vehicle.fuel=clamp(vehicle.fuel-.2,0,100);vehicle.engineTempC=clamp(vehicle.engineTempC+2,-30,160);e.actionAt=now(s)+8;this.note(e,'Help accepted. Stay nearby until the task is finished.');}
      else{const target=choice==='call'?'assistance-called':'temporarily-stabilized';if(!this.transition(e,target))return {ok:false};e.actionAt=now(s)+(choice==='call'?15:10);s.stats.called+=choice==='call'?1:0;this.note(e,choice==='call'?'Qualified assistance dispatched.':'Traffic warned; scene stabilized pending assistance.');}
      return {ok:true};
    }
    tick(dt,{active=false,player,vehicle,weather='clear'}={}){
      this.enabled=active;if(!active||!Number.isFinite(dt)||dt<=0)return;const s=this.state,advance=Math.min(dt,1)*s.timeScale,time=Math.min(1440001439,now(s)+advance);s.day=Math.floor(time/1440);s.minuteOfDay=time%1440;
      this.logicAccumulator+=dt;this.actorAccumulator+=dt;this.contactCooldown=Math.max(0,this.contactCooldown-dt);
      if(this.logicAccumulator>=.5){this.logicAccumulator%=.5;
        for(const e of [...s.activeEvents]){if(e.state==='player-helping'&&distance(e.location,player)>45){this.resolve(e,'failed',-1);continue;}if(e.state==='player-helping'&&unsafe(vehicle)){e.choice='unsafe';this.transition(e,'assistance-called');e.actionAt=now(s)+15;this.note(e,'Help stopped: Jetta became unsafe. Assistance called.');}
          if(e.actionAt&&e.actionAt<=now(s)&&['player-helping','assistance-called','temporarily-stabilized'].includes(e.state)){if(e.state==='player-helping')s.stats.helped++;this.resolve(e,'resolved',e.choice==='unsafe'?0:e.state==='player-helping'?2:1);continue;}
          if(e.expires<=now(s)){this.resolve(e,['assistance-called','temporarily-stabilized'].includes(e.state)?'resolved':e.state==='player-helping'?'failed':'expired-with-consequence',e.state==='player-helping'?-1:0);continue;}
          if(!e.impact&&definitions.get(e.type).closure&&distance(e.location,player)<3&&Math.hypot(player.vx||0,player.vz||0)>5){e.impact=true;s.trust=clamp(s.trust-2,0,100);vehicle.tires=clamp(vehicle.tires-2,0,100);const f=vehicle.faults?.alignment;if(f){f.active=true;f.severity=clamp(f.severity+.08,0,1);f.occurrences=clamp(f.occurrences+1,0,1e6);}this.note(e,'Road-edge hazard struck: tires/alignment affected; trust -2.');}}
        s.consequences=s.consequences.filter(c=>c.until>now(s));this.generate(player,weather);this.scheduleActors(player,weather);this.syncClosures();
      }
      if(this.actorAccumulator>=.1){const delta=this.actorAccumulator;this.actorAccumulator=0;for(const a of s.actors){const p=a.location,previousIndex=a.index,r=this.network.roads.get(p.roadId);if(!r){a.expires=0;continue;}let speed=a.kind==='school-bus'?5:['public-works','snowplow'].includes(a.kind)?4:8;speed*=num(weather?.trafficSpeed,1,.4,1);const next=this.network.point(p.roadId,clamp(p.t+p.side*10/r.len,.001,.999),p.side,true);if(s.closures.some(c=>c.roadId===p.roadId)||distance(next,player)<9||s.actors.some(b=>b!==a&&distance(next,b.location)<8)||!this.network.valid(next,null))speed=0;a.speed=speed;let t=p.t+speed*delta/r.len*p.side;if(t>.999||t<.001){a.index++;const id=a.route[a.index];if(!id){a.expires=0;continue;}a.location=this.network.point(id,p.side===1?.001:.999,p.side,true);}else a.location=this.network.point(p.roadId,t,p.side,true);
          if(s.closures.some(c=>c.roadId===a.location.roadId)||!this.network.valid(a.location,null)||s.actors.some(b=>b!==a&&distance(a.location,b.location)<4)){a.location=p;a.index=previousIndex;a.speed=0;}
          if(!this.contactCooldown&&distance(a.location,player)<2.6&&Math.hypot(player.vx||0,player.vz||0)>3){player.vx*=.4;player.vz*=.4;player.health=clamp(player.health-1,0,100);vehicle.body=player.health;this.contactCooldown=2;}}
        s.actors=s.actors.filter(a=>a.expires>now(s));}
    }
    nearest(player,max=22){let best=null;for(const e of this.state.activeEvents)if(distance(e.location,player)<max){max=distance(e.location,player);best=e;}return best;}
    takeMessages(){return this.messages.splice(0);}
    // Every closure is a reduced lane; the opposite lane remains open, so no
    // town incident can disconnect the road graph or trap the player.
    constrainInput(input,player){if(!this.enabled)return input;const close=this.state.activeEvents.find(e=>definitions.get(e.type).closure&&distance(e.location,player)<13);return close?{...input,throttle:Math.min(input.throttle||0,.35)}:input;}
    props(player,time=0,echoMix=0){if(!this.enabled)return[];const out=[];const add=(mesh,p,x,y,z,w,h,d,color)=>{const co=Math.cos(p.yaw),si=Math.sin(p.yaw);out.push({mesh,x:p.x+co*x+si*z,y,z:p.z-si*x+co*z,w,h,d,color,yaw:p.yaw});};
      const car=(p,kind)=>{const bus=kind==='bus'||kind==='school-bus',van=['van','delivery','works','public-works','snowplow','utility','emergency'].includes(kind),color=echoMix>.5&&!van&&!bus?'#827259':bus?'#d5ac49':kind==='emergency'?'#c7d5d9':van?'#869d9c':'#6f8295';add('box',p,0,.8,0,1.8,.8,bus?6:van?4.5:3.8,color);add('box',p,0,van?1.65:1.3,.3,1.55,van?1.2:.6,bus?4.7:van?3:1.9,'#314754');for(const x of [-.9,.9])for(const z of [-1.25,1.25])add('box',p,x,.42,z,.26,.65,.7,'#252b2c');for(const x of [-.65,.65])add('box',p,x,1.05,1.95,.25,.18,.12,Math.floor(time*2)%2?'#efad55':'#614c36');if(kind==='snowplow')add('box',p,0,.42,-2.6,2.65,.8,.35,'#d4934f');if(kind==='emergency'||kind==='snowplow'||kind==='works'||kind==='utility'||kind==='public-works')add('box',p,0,2.35,0,.9,.16,.25,Math.floor(time*3)%2?'#ef8b52':'#729fc8');};
      for(const e of this.state.activeEvents){if(distance(e.location,player)>320)continue;const p=e.location,d=definitions.get(e.type);if(['branch','debris','water','animal'].includes(d.visual)){add('box',p,0,.4,0,d.visual==='animal'?.6:2.4,d.visual==='water'?.05:.6,1,d.visual==='water'?'#537683':d.visual==='animal'?'#9c8a6c':'#6d614c');}else if(d.visual!=='barrier')car(p,d.visual);
        for(const z of [-3.4,3.4]){add('cone',p,-1,.65,z,.45,1,.45,'#e2a15e');add('box',p,-1,.19,z,.7,.12,.7,'#d1d1b5');}if(d.closure)add('box',p,-1.4,.75,0,.18,.4,3.5,'#e3b477');add('box',p,1.3,2.4,0,.32,.6,.32,e.state==='player-helping'?'#8fddbc':'#e1c68d');}
      for(const a of this.state.actors)if(distance(a.location,player)<280){car(a.location,a.kind);if(echoMix>.5&&['commuter','late-local','delivery'].includes(a.kind))for(const z of [-1.95,1.95])add('box',a.location,0,.60,z,1.82,.12,.16,'#b2b4a8');}return out;
    }
  }
  return Object.freeze({LIMITS,BANDS,catalog,definitions,band,now,random,hash,defaults,sanitize,eligible,Network,Director,choices,unsafe,roadID});
})();

  /* TOWN_DIRECTOR_END */
  /* DRIVE_STORIES_BEGIN */
// Embedded inside RebornCore. Fictional passenger drives; no runtime dependency.
const DriveStories = (() => {
  'use strict';
  const LIMITS=Object.freeze({history:64,choices:96,roads:48,completed:3,events:16});
  const num=(v,d,min,max)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
  const str=(v,n=160)=>typeof v==='string'?v.slice(0,n):'';
  const known=(map,id)=>typeof id==='string'&&Object.hasOwn(map,id);
  const clock=at=>num(at,0,0,1440001439);
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const unique=(items,limit)=>[...new Set((Array.isArray(items)?items:[]).slice(0,limit*4).filter(x=>typeof x==='string'&&x).map(x=>x.slice(0,100)))].slice(0,limit);
  const distance=(a,b)=>Math.hypot((a?.x||0)-(b?.x||0),(a?.z||0)-(b?.z||0));
  const PASSENGERS=Object.freeze({
    mara:Object.freeze({id:'mara',name:'Mara',role:'Old friend'}),
    eli:Object.freeze({id:'eli',name:'Eli',role:'Neighbor / gearhead'}),
    nora:Object.freeze({id:'nora',name:'Nora',role:'Family friend'})
  });
  const STORIES=Object.freeze([
    Object.freeze({id:'long-way-home',number:'01',title:'The Long Way Home',passenger:'mara',pickup:'allards-market',stops:Object.freeze(['hurd-manor']),safeMph:48,arrivalRadius:42,
      scene:Object.freeze({minuteOfDay:1225,season:'autumn',weather:'rain'}),
      summary:'Pick Mara up near Allard’s. She asks you not to pass the mill. The route—and whether you fill the silence—matters.',
      objective:'Reach Allard’s, listen to what Mara asks, and bring her to Hurd Manor without turning the drive into a race.',
      opening:'Mara is waiting near Allard’s. She did not say why she wants the long way home.',
      boarding:'Thanks for coming. I know it is out of the way, but… not past the mill tonight.',
      destinationLine:'That porch light is enough. You kept your word.',
      route:Object.freeze({avoidNear:'olde-woolen-mill',avoidRoads:Object.freeze(['Canal Street','Canal Street Extension']),safeRoads:Object.freeze(['Elm Street','Main Street','Market Street','High Street'])}),
      prompts:Object.freeze(['mara-route','mara-arrival'])}),
    Object.freeze({id:'last-part',number:'02',title:'The Last Part Before Closing',passenger:'eli',pickup:'cumberland-farms',stops:Object.freeze(['allards-market','riverside-farm-stand']),safeMph:52,arrivalRadius:45,timeBudgetSeconds:300,
      scene:Object.freeze({minuteOfDay:1025,season:'autumn',weather:'overcast'}),
      summary:'Eli has one relay to collect near Allard’s and one handoff at Riverside. Promise speed, promise care, or make no promise at all.',
      objective:'Pick up Eli, make the fictional relay handoff near Allard’s, then reach Riverside with the Jetta—and the promise—in one piece.',
      opening:'Eli is waiting downtown. A friend near Allard’s has the last relay; the handoff at Riverside will not wait forever.',
      boarding:'Two stops. I would rather arrive late than arrive on a tow truck. But I really do need that relay.',
      midLine:'That is it—the relay is in the glovebox. Riverside is the last stop.',
      destinationLine:'Made it. The part, the car, and both of us. That counts.',
      prompts:Object.freeze(['eli-promise','eli-temp'])}),
    Object.freeze({id:'first-snow',number:'03',title:'First Snow',passenger:'nora',pickup:'mary-hurd-academy',stops:Object.freeze(['noble-high-school']),safeMph:40,arrivalRadius:85,timeBudget:75,
      scene:Object.freeze({minuteOfDay:945,season:'winter',weather:'snow'}),
      summary:'Nora needs a ride across town as the first snow begins to stick. Plowed roads are slower. The shortcut is not.',
      objective:'Pick Nora up near Mary Hurd Academy and bring her toward Noble. Choose the road you can actually control in the snow.',
      opening:'Nora is waiting near Mary Hurd Academy. Snow is beginning to cover the colder roads.',
      boarding:'I am not in a hurry. I just want to get there without pretending the road is dry.',
      destinationLine:'We made it. Slow enough to remember the drive instead of the ditch.',
      route:Object.freeze({shortcutRoads:Object.freeze(['Morrells Mill Road','Old County Road','Old Logging Road','Burma Road']),safeRoads:Object.freeze(['High Street','Somersworth Road','Noble Way','Main Street'])}),
      prompts:Object.freeze(['nora-route','nora-call'])})
  ]);
  const STORY_MAP=new Map(STORIES.map(s=>[s.id,s]));
  const PROMPTS=Object.freeze({
    'mara-route':Object.freeze({speaker:'Mara',text:'Can we take the long way? I do not want to see the mill tonight.',choices:Object.freeze([
      Object.freeze({id:'long',label:'Take the long way',effect:'Promise to avoid the mill corridor.',commitment:'avoid-mill',delta:1,line:'Yeah. Elm Street and the long way. Thank you.'}),
      Object.freeze({id:'ask',label:'Ask what she needs',effect:'Listen first, then honor the same route request.',commitment:'avoid-mill',delta:1,line:'Just… not that building. Not tonight. The long way is enough.'}),
      Object.freeze({id:'silence',label:'Stay quiet and listen',effect:'Silence is a choice. You still turn away from the mill.',commitment:'avoid-mill',delta:1,silence:true,line:'You do not ask. She watches the rain and exhales.'})])}),
    'mara-arrival':Object.freeze({speaker:'Mara',text:'You can leave me at the drive—or wait until the porch light comes on.',choices:Object.freeze([
      Object.freeze({id:'wait',label:'Wait for the porch light',effect:'A small commitment at the end of the drive.',delta:2,line:'There it is. Okay. I am good now.'}),
      Object.freeze({id:'drive',label:'Stop at the drive',effect:'A clean, ordinary goodbye.',delta:0,line:'This is fine. Really. Thanks for the ride.'}),
      Object.freeze({id:'silence',label:'Stay until she gets out',effect:'No speech. No rushed departure.',delta:1,silence:true,line:'The door closes softly. The porch light follows.'})])}),
    'eli-promise':Object.freeze({speaker:'Eli',text:'What are you promising me—the clock, or the car?',choices:Object.freeze([
      Object.freeze({id:'safe',label:'The car comes home',effect:'Promise a smooth, mechanically responsible drive.',commitment:'safe',delta:1,line:'Good. A relay is cheaper than another Jetta.'}),
      Object.freeze({id:'fast',label:'We beat the clock',effect:'Promise to finish within five minutes of active driving time.',commitment:'fast',delta:0,line:'Then make the speed boring. No hero stuff.'}),
      Object.freeze({id:'silence',label:'Make no promise',effect:'Let the driving answer instead.',commitment:'neutral',delta:0,silence:true,line:'Eli nods and listens to the engine.'})])}),
    'eli-temp':Object.freeze({speaker:'Eli',text:'If the temperature starts climbing, do we ease off—even if the handoff has to wait?',choices:Object.freeze([
      Object.freeze({id:'ease',label:'Promise to ease off',effect:'Keep throttle gentle if the engine gets hot. No instant repair.',delta:1,care:'ease',line:'Then let the gauge guide your right foot. The handoff can wait.'}),
      Object.freeze({id:'push',label:'Watch the gauge, keep pace',effect:'Your actual throttle and cooling-system condition decide the risk.',delta:0,care:'watch',line:'Okay. I am watching the gauge, not the clock.'}),
      Object.freeze({id:'silence',label:'Listen, make no promise',effect:'No automatic throttle or temperature change.',delta:0,silence:true,care:'neutral',line:'Eli checks the gauge and leaves you to judge the road.'})])}),
    'nora-route':Object.freeze({speaker:'Nora',text:'Main roads or the shortcut? The shortcut will not have seen a plow yet.',choices:Object.freeze([
      Object.freeze({id:'plowed',label:'Stay on the plowed roads',effect:'Promise the wider, treated route.',commitment:'plowed',delta:1,line:'Thank you. Snow rewards patience more than confidence.'}),
      Object.freeze({id:'shortcut',label:'Take the shortcut carefully',effect:'Accept the rougher route and prove you can manage it.',commitment:'shortcut',delta:0,line:'All right. Slow before every shaded corner.'}),
      Object.freeze({id:'silence',label:'Stay quiet and choose caution',effect:'Silence becomes a cautious-route promise.',commitment:'plowed',delta:1,silence:true,line:'You signal for the main road. Nora settles into the seat.'})])}),
    'nora-call':Object.freeze({speaker:'Nora',text:'These roads are getting slick. Should I report the conditions while you concentrate on driving?',choices:Object.freeze([
      Object.freeze({id:'call',label:'Ask Nora to report it',effect:'Passenger reports conditions. First report earns town trust +1.',delta:2,townTrust:1,line:'Done. They know where the slippery stretch is. You keep watching the road.'}),
      Object.freeze({id:'continue',label:'Keep moving, stay alert',effect:'Concentrate on reaching the destination safely.',delta:0,line:'Okay. We will keep our own pace.'}),
      Object.freeze({id:'silence',label:'Let the silence stand',effect:'No report. Your driving remains your choice.',delta:0,silence:true,line:'Nora watches the snow settle on the verge.'})])})
  });
  function relationship(id,raw){const p=PASSENGERS[id],r=raw&&typeof raw==='object'?raw:{};return {id,name:p.name,role:p.role,trust:num(r.trust,50,0,100),rides:Math.floor(num(r.rides,0,0,1e6)),kept:Math.floor(num(r.kept,0,0,1e6)),broken:Math.floor(num(r.broken,0,0,1e6)),silences:Math.floor(num(r.silences,0,0,1e6)),lastOutcome:str(r.lastOutcome,180)};}
  const defaults=()=>({schemaVersion:1,completed:[],active:null,relationships:Object.fromEntries(Object.keys(PASSENGERS).map(id=>[id,relationship(id)])),history:[],choiceHistory:[],supportGranted:[],lastResult:null,revision:0,stats:{started:0,completed:0,abandoned:0,choices:0,silences:0,commitmentsKept:0,commitmentsBroken:0}});
  function sanitizeMetrics(raw){const m=raw&&typeof raw==='object'?raw:{};return {distanceM:num(m.distanceM,0,0,2e7),elapsed:num(m.elapsed,0,0,86400),maxMph:num(m.maxMph,0,0,250),hardBrakes:Math.floor(num(m.hardBrakes,0,0,10000)),roughSeconds:num(m.roughSeconds,0,0,86400),speedingSeconds:num(m.speedingSeconds,0,0,86400),unsafeSeconds:num(m.unsafeSeconds,0,0,86400),bodyStart:num(m.bodyStart,100,0,100),bodyLoss:num(m.bodyLoss,0,0,100),minGrip:num(m.minGrip,1,.1,1),minFuel:num(m.minFuel,100,0,100),boardedAt:num(m.boardedAt,0,0,1440001439),rideSeconds:num(m.rideSeconds,0,0,86400),fuelStart:num(m.fuelStart,100,0,100),fuelUsed:num(m.fuelUsed,0,0,100),strainSeconds:num(m.strainSeconds,0,0,86400)};}
  function sanitizePosition(raw){return raw&&[raw.x,raw.z,raw.yaw].every(Number.isFinite)?{x:num(raw.x,0,-1e6,1e6),z:num(raw.z,0,-1e6,1e6),yaw:num(raw.yaw,0,-Math.PI*4,Math.PI*4)}:null;}
  function sanitizeActive(raw){
    if(!raw||typeof raw!=='object'||!STORY_MAP.has(raw.id))return null;
    const story=STORY_MAP.get(raw.id),phase=raw.phase==='ride'?'ride':'pickup';
    const allowed=story.id==='long-way-home'?['','avoid-mill']:story.id==='last-part'?['','safe','fast','neutral']:['','plowed','shortcut'];
    const seen=unique(raw.seen,story.prompts.length).filter(id=>story.prompts.includes(id));
    let prompt=null;
    if(phase==='ride'&&story.prompts.includes(raw.prompt?.id)){
      const openedAt=clock(raw.prompt.openedAt);
      prompt={id:raw.prompt.id,openedAt,expiresAt:num(raw.prompt.expiresAt,openedAt+12,openedAt,Math.min(1440001439,openedAt+12))};
      if(!seen.includes(prompt.id))seen.push(prompt.id);
    }
    return {id:story.id,phase,stopIndex:phase==='pickup'?0:Math.floor(num(raw.stopIndex,0,0,story.stops.length-1)),passengerAboard:phase==='ride',startedAt:clock(raw.startedAt),promptDue:clock(raw.promptDue),prompt,seen,roads:unique(raw.roads,LIMITS.roads),lastRoad:str(raw.lastRoad,90),commitment:allowed.includes(raw.commitment)?raw.commitment:'',routeViolation:!!raw.routeViolation,routeEvidence:str(raw.routeEvidence,100),shortcutUsed:!!raw.shortcutUsed,relationshipDelta:num(raw.relationshipDelta,0,-30,30),lastPosition:sanitizePosition(raw.lastPosition),metrics:sanitizeMetrics(raw.metrics),brakeLatched:!!raw.brakeLatched,secondPromptReadyAt:clock(raw.secondPromptReadyAt),departureReadyAt:clock(raw.departureReadyAt),careChoice:['ease','watch','neutral'].includes(raw.careChoice)?raw.careChoice:'',feedbackSeen:unique(raw.feedbackSeen,8),lastAt:clock(raw.lastAt),previousWeather:raw.previousWeather&&['dynamic','clear','overcast','rain','heavy-rain','fog','frost','snow','freezing-rain'].includes(raw.previousWeather.mode)?{mode:raw.previousWeather.mode,season:['spring','summer','autumn','winter'].includes(raw.previousWeather.season)?raw.previousWeather.season:'autumn',epoch:Math.floor(num(raw.previousWeather.epoch,0,0,1e6))}:null};
  }
  function sanitize(raw){
    const out=defaults(),v=raw&&typeof raw==='object'?raw:{};
    const done=new Set(unique(v.completed,3));for(const story of STORIES){if(done.has(story.id))out.completed.push(story.id);else break;}
    for(const id of Object.keys(PASSENGERS))out.relationships[id]=relationship(id,v.relationships?.[id]);
    out.active=sanitizeActive(v.active);
    if(out.active&&!canPlay(out,STORIES.findIndex(story=>story.id===out.active.id)))out.active=null;
    out.history=(Array.isArray(v.history)?v.history:[]).slice(0,LIMITS.history).filter(x=>x&&STORY_MAP.has(x.story)).map(x=>({id:str(x.id,90),story:x.story,at:clock(x.at),outcome:str(x.outcome,180),delta:num(x.delta,0,-20,20),passenger:PASSENGERS[STORY_MAP.get(x.story).passenger].name}));
    out.choiceHistory=(Array.isArray(v.choiceHistory)?v.choiceHistory:[]).slice(0,LIMITS.choices).filter(x=>x&&STORY_MAP.has(x.story)&&STORY_MAP.get(x.story).prompts.includes(x.prompt)&&known(PROMPTS,x.prompt)&&PROMPTS[x.prompt].choices.some(c=>c.id===x.choice)).map(x=>({story:x.story,prompt:x.prompt,choice:x.choice,at:clock(x.at),silence:!!PROMPTS[x.prompt].choices.find(c=>c.id===x.choice).silence}));
    out.supportGranted=unique(v.supportGranted,3).filter(id=>id==='nora-call');
    if(v.lastResult&&STORY_MAP.has(v.lastResult.story))out.lastResult={story:v.lastResult.story,title:STORY_MAP.get(v.lastResult.story).title,outcome:str(v.lastResult.outcome,220),delta:num(v.lastResult.delta,0,-20,20),trust:num(v.lastResult.trust,50,0,100),at:clock(v.lastResult.at)};
    out.revision=Math.floor(num(v.revision,0,0,1e9));for(const k of Object.keys(out.stats))out.stats[k]=Math.floor(num(v.stats?.[k],0,0,1e9));return out;
  }
  function canPlay(state,index){return Number.isInteger(index)&&index>=0&&index<STORIES.length&&STORIES.slice(0,index).every(s=>state.completed.includes(s.id));}
  function project(world,id){const landmark=(world?.landmarks||[]).find(l=>l.id===id);if(!landmark||![landmark.x,landmark.z].every(Number.isFinite))return null;let best=null,bestDistance=Infinity;for(const road of world.roads||[]){if(![road.x1,road.z1,road.x2,road.z2].every(Number.isFinite))continue;const dx=road.x2-road.x1,dz=road.z2-road.z1,den=dx*dx+dz*dz||1,t=clamp(((landmark.x-road.x1)*dx+(landmark.z-road.z1)*dz)/den,0,1),x=road.x1+dx*t,z=road.z1+dz*t,d=Math.hypot(x-landmark.x,z-landmark.z);if(d<bestDistance){bestDistance=d;const len=Math.hypot(dx,dz)||1,yaw=Math.atan2(dx/len,-dz/len);best={id,name:landmark.name,x,z,yaw,road:road.name||'North Berwick road',distanceFromLandmark:d};}}return best;}
  class Director{
    constructor(raw,world){this.state=sanitize(raw);this.world=world;this.points=new Map();for(const story of STORIES){this.points.set(story.pickup,project(world,story.pickup));for(const id of story.stops)this.points.set(id,project(world,id));if(story.route?.avoidNear)this.points.set(story.route.avoidNear,project(world,story.route.avoidNear));}this.events=[];this.enabled=false;this.persistAccumulator=0;if(this.state.active?.lastPosition){const b=world?.bounds,p=this.state.active.lastPosition;if(b&&(p.x<b.minX||p.x>b.maxX||p.z<b.minZ||p.z>b.maxZ))this.state.active.lastPosition=null;}}
    story(id=this.state.active?.id){return STORY_MAP.get(id)||null;}
    available(){return STORIES.map((story,index)=>({story,unlocked:canPlay(this.state,index),complete:this.state.completed.includes(story.id)}));}
    point(id){return this.points.get(id)||null;}
    currentTarget(){const a=this.state.active,s=this.story();if(!a||!s)return null;return a.phase==='pickup'?this.point(s.pickup):this.point(s.stops[a.stopIndex]);}
    startPosition(id){const s=STORY_MAP.get(id),p=s&&this.point(s.pickup);if(!p)return null;const back=16;return {x:p.x-Math.sin(p.yaw)*back,z:p.z+Math.cos(p.yaw)*back,yaw:p.yaw};}
    emit(type,data={}){this.events.push({type,...data});if(this.events.length>LIMITS.events)this.events.splice(0,this.events.length-LIMITS.events);}
    say(speaker,text,duration=6){this.emit('line',{speaker,text,duration});}
    note(story,outcome,delta,at){const p=PASSENGERS[story.passenger],id=`ride-${story.id}-${Math.floor(at)}-${this.state.revision}`;this.state.history.unshift({id,story:story.id,at,outcome:str(outcome,180),delta,passenger:p.name});this.state.history.length=Math.min(LIMITS.history,this.state.history.length);}
    begin(id,at=0){const index=STORIES.findIndex(s=>s.id===id);if(!canPlay(this.state,index)||this.state.active)return {ok:false,reason:this.state.active?'Finish or abandon the current passenger drive first.':'This passenger drive is still locked.'};const story=STORIES[index],rel=this.state.relationships[story.passenger];if(![story.pickup,...story.stops].every(id=>this.point(id)))return {ok:false,reason:'A required road anchor is unavailable.'};at=clock(at);this.state.active={id,phase:'pickup',stopIndex:0,passengerAboard:false,startedAt:at,promptDue:0,prompt:null,seen:[],roads:[],lastRoad:'',commitment:'',routeViolation:false,routeEvidence:'',relationshipDelta:0,lastPosition:null,metrics:sanitizeMetrics({bodyStart:100,minGrip:1,minFuel:100}),brakeLatched:false,secondPromptReadyAt:0,departureReadyAt:0,careChoice:'',feedbackSeen:[],shortcutUsed:false,lastAt:at,previousWeather:null};this.state.stats.started++;this.state.revision++;this.say('MOTORWORKS',story.opening,7);this.emit('started',{story:id,scene:story.scene,passenger:rel.name});return {ok:true,story,scene:story.scene};}
    resume(){
      const story=this.story();if(!story)return null;
      this.say(PASSENGERS[story.passenger].name,this.state.active.passengerAboard?'We are still on the same drive. Take your time.':'I am still waiting. No rush—just get here safely.',6);
      if(this.state.active.prompt)this.emitPrompt();
      return {story,position:this.state.active.lastPosition};
    }
    emitPrompt(){const a=this.state.active,p=a&&PROMPTS[a.prompt?.id];if(!a?.prompt||!p)return;this.emit('prompt',{id:a.prompt.id,speaker:p.speaker,text:p.text,choices:p.choices.map((c,index)=>({id:c.id,label:c.label,effect:c.effect,key:String(index+1)})),expiresAt:a.prompt.expiresAt});}
    openPrompt(id,at){
      const a=this.state.active,s=this.story();if(!a||!s||!s.prompts.includes(id)||!known(PROMPTS,id)||!a.passengerAboard||a.prompt||a.seen.includes(id))return false;
      at=clock(at);a.seen.push(id);a.prompt={id,openedAt:at,expiresAt:Math.min(1440001439,at+12)};this.state.revision++;this.emitPrompt();return true;
    }
    choose(choiceId,at,automatic=false){
      const a=this.state.active,p=a&&PROMPTS[a.prompt?.id];if(!a||!p)return {ok:false,reason:'No passenger choice is waiting.'};
      at=clock(at);if(at<a.prompt.openedAt)return {ok:false,reason:'The response clock cannot move backwards.'};
      if(at>=a.prompt.expiresAt){automatic=true;choiceId='silence';}
      let choice=p.choices.find(c=>c.id===choiceId);if(!choice&&automatic)choice=p.choices.find(c=>c.silence);if(!choice)return {ok:false,reason:'That response is unavailable.'};
      const promptId=a.prompt.id;a.relationshipDelta=clamp(a.relationshipDelta+(choice.delta||0),-30,30);if(choice.commitment)a.commitment=choice.commitment;if(choice.care)a.careChoice=choice.care;
      const silent=!!choice.silence;if(silent){this.state.stats.silences++;this.state.relationships[this.story().passenger].silences++;}
      this.state.stats.choices++;this.state.choiceHistory.unshift({story:a.id,prompt:promptId,choice:choice.id,at,silence:silent});this.state.choiceHistory.length=Math.min(LIMITS.choices,this.state.choiceHistory.length);
      let townTrust=choice.townTrust||0;if(townTrust){if(this.state.supportGranted.includes(promptId))townTrust=0;else this.state.supportGranted.push(promptId);}
      a.prompt=null;if(promptId==='mara-arrival')a.departureReadyAt=at+(choice.id==='drive'?.5:3);this.state.revision++;this.say(p.speaker,choice.line,6);this.emit('choice',{choice:choice.id,townTrust,automatic,silence:silent});return {ok:true,choice};
    }
    board(at){const a=this.state.active,s=this.story();if(!a||a.passengerAboard)return;a.passengerAboard=true;a.phase='ride';a.metrics.boardedAt=at;a.promptDue=0;a.secondPromptReadyAt=at+8;this.state.relationships[s.passenger].rides++;this.state.revision++;this.say(PASSENGERS[s.passenger].name,s.boarding,7);this.emit('boarded',{story:s.id,passenger:PASSENGERS[s.passenger].name});this.openPrompt(s.prompts[0],at);}
    trackRoute(ctx){const a=this.state.active,s=this.story();if(!a||!s||!ctx.roadName)return;if(ctx.roadName!==a.lastRoad){a.lastRoad=ctx.roadName;if(!a.roads.includes(ctx.roadName)){a.roads.push(ctx.roadName);a.roads=a.roads.slice(-LIMITS.roads);}}
      if(s.id==='long-way-home'&&a.commitment==='avoid-mill'&&s.route.avoidRoads.includes(ctx.roadName)){const mill=this.point(s.route.avoidNear);if(mill&&distance(ctx.car,mill)<420){a.routeViolation=true;a.routeEvidence=ctx.roadName;}}
      if(s.id==='first-snow'&&s.route.shortcutRoads.includes(ctx.roadName)){a.shortcutUsed=true;if(a.commitment==='plowed'){a.routeViolation=true;a.routeEvidence=ctx.roadName;}}
    }
    metrics(dt,ctx){const a=this.state.active,m=a.metrics,car=ctx.car,s=this.story();m.elapsed=Math.min(86400,m.elapsed+dt);if(a.passengerAboard)m.rideSeconds=Math.min(86400,(m.rideSeconds||0)+dt);m.distanceM=Math.min(2e7,m.distanceM+num(ctx.distanceM,0,0,100));m.fuelUsed=Math.max(m.fuelUsed||0,m.fuelStart-num(ctx.vehicle?.fuel,100,0,100));if(a.careChoice==='ease'&&num(ctx.vehicle?.engineTempC,0,-30,160)>100&&(ctx.input?.throttle||0)>.8)m.strainSeconds=Math.min(86400,(m.strainSeconds||0)+dt);m.maxMph=Math.max(m.maxMph,Math.abs(car.forwardSpeed||0)*2.236936);m.minGrip=Math.min(m.minGrip,num(ctx.grip,1,.1,1));m.minFuel=Math.min(m.minFuel,num(ctx.vehicle?.fuel,100,0,100));m.bodyLoss=Math.max(m.bodyLoss,m.bodyStart-num(ctx.vehicle?.body,100,0,100));if(Math.abs(car.forwardSpeed||0)*2.236936>s.safeMph)m.speedingSeconds+=dt;if(Math.abs(car.lateralSpeed||0)>3.7)m.roughSeconds+=dt;if(num(ctx.grip,1,.1,1)<.58&&Math.abs(car.forwardSpeed||0)>10)m.unsafeSeconds+=dt;const braking=(ctx.input?.brake||0)>.72&&Math.abs(car.forwardSpeed||0)>8;if(braking&&!a.brakeLatched)m.hardBrakes++;a.brakeLatched=braking;}
    maybeSecondPrompt(ctx,at){const a=this.state.active,s=this.story();if(!a||a.prompt||at<a.secondPromptReadyAt)return;if(s.id==='long-way-home'){const target=this.point(s.stops.at(-1));if(target&&distance(ctx.car,target)<260)this.openPrompt('mara-arrival',at);}
      else if(s.id==='last-part'&&a.stopIndex>=1&&((ctx.vehicle?.engineTempC||0)>92||a.metrics.distanceM>550))this.openPrompt('eli-temp',at);
      else if(s.id==='first-snow'&&(a.metrics.distanceM>650||ctx.grip<.65))this.openPrompt('nora-call',at);
    }
    evaluate(story,a,ctx){const m=a.metrics;let delta=a.relationshipDelta,kept=false,broken=false,outcome='Drive completed.';
      if(story.id==='long-way-home'){if(a.commitment==='avoid-mill'&&!a.routeViolation){delta+=4;kept=true;outcome='You honored the long way and kept the mill out of the windshield.';}else if(a.routeViolation){delta-=5;broken=true;outcome='The route passed the mill after Mara asked you not to.';}else{delta+=1;outcome='You got Mara home, but never made a clear route promise.';}if(m.hardBrakes<=1&&m.bodyLoss<1.5)delta+=1;}
      if(story.id==='last-part'){const elapsedDrive=m.rideSeconds;if(a.commitment==='safe'){if(m.hardBrakes<=2&&m.bodyLoss<1.5&&m.unsafeSeconds<4&&(m.strainSeconds||0)<3){delta+=4;kept=true;outcome='Both handoffs were completed without sacrificing the Jetta.';}else{delta-=3;broken=true;outcome='The handoffs were completed, but the promise to protect the car was not.';}}else if(a.commitment==='fast'){if(elapsedDrive<=story.timeBudgetSeconds&&m.bodyLoss<2.5&&m.hardBrakes<=3){delta+=3;kept=true;outcome='You made the fictional window without turning the trip into damage.';}else{delta-=2;broken=true;outcome='The clock promise was missed—or cost the car too much.';}}else{delta+=1;outcome='The relay reached Riverside with no promise except the drive itself.';}}
      if(story.id==='first-snow'){if(a.commitment==='plowed'){if(!a.routeViolation&&m.unsafeSeconds<5&&m.hardBrakes<=2){delta+=5;kept=true;outcome='You stayed with the safer roads and let the snow set the pace.';}else{delta-=4;broken=true;outcome='The drive left the safer route after promising not to.';}}else if(a.commitment==='shortcut'){if(a.shortcutUsed&&m.bodyLoss<1.5&&m.hardBrakes<=2&&m.unsafeSeconds<5){delta+=2;kept=true;outcome='The shortcut worked because you treated it like winter, not a challenge.';}else{delta-=3;broken=true;outcome=a.shortcutUsed?'The shortcut asked more grip than the car had to give.':'You chose the wider roads instead of the promised shortcut.';}}else{delta+=1;outcome='You reached Noble without making the weather a contest.';}}
      return {delta:Math.round(clamp(delta,-12,12)),kept,broken,outcome};
    }
    complete(ctx){const a=this.state.active,s=this.story();if(!a||!s||!a.passengerAboard||a.prompt||a.stopIndex!==s.stops.length-1||!s.prompts.every(id=>a.seen.includes(id))||distance(ctx.car,this.currentTarget())>s.arrivalRadius||Math.hypot(ctx.car?.vx||0,ctx.car?.vz||0)>=1.8||clock(ctx.at)<(a.departureReadyAt||0))return null;const result=this.evaluate(s,a,ctx),rel=this.state.relationships[s.passenger];rel.trust=clamp(rel.trust+result.delta,0,100);if(result.kept){rel.kept++;this.state.stats.commitmentsKept++;}if(result.broken){rel.broken++;this.state.stats.commitmentsBroken++;}rel.lastOutcome=result.outcome;if(!this.state.completed.includes(s.id)){const index=STORIES.findIndex(x=>x.id===s.id);if(STORIES.slice(0,index).every(x=>this.state.completed.includes(x.id)))this.state.completed.push(s.id);}this.state.stats.completed++;this.state.revision++;const at=ctx.at||0;this.note(s,result.outcome,result.delta,at);this.state.lastResult={story:s.id,title:s.title,outcome:result.outcome,delta:result.delta,trust:rel.trust,at};this.say(PASSENGERS[s.passenger].name,result.broken?'We got here. But that was not the drive you promised.':s.destinationLine,7);this.emit('complete',{story:s.id,title:s.title,passenger:rel.name,outcome:result.outcome,delta:result.delta,trust:rel.trust,metrics:{...a.metrics},roads:a.roads.length,startRoad:a.roads[0]||'',endRoad:a.lastRoad||'',kept:result.kept,broken:result.broken,previousWeather:a.previousWeather});this.state.active=null;return result;}
    abort(reason='Passenger drive abandoned',at=0,safeExit=false){const a=this.state.active,s=this.story();if(!a||!s)return null;const rel=this.state.relationships[s.passenger],delta=a.passengerAboard&&!safeExit?-2:0;rel.trust=clamp(rel.trust+delta,0,100);if(a.passengerAboard&&!safeExit){rel.broken++;this.state.stats.commitmentsBroken++;}rel.lastOutcome=reason;this.state.stats.abandoned++;this.state.revision++;this.note(s,reason,delta,at);this.state.lastResult={story:s.id,title:s.title,outcome:reason,delta,trust:rel.trust,at};this.emit('aborted',{story:s.id,passenger:rel.name,outcome:reason,delta,trust:rel.trust,previousWeather:a.previousWeather});this.state.active=null;return {story:s,delta};}
    tick(dt,ctx={}){
      this.enabled=!!ctx.active;const a=this.state.active,s=this.story();
      if(!a||!s||!this.enabled||!Number.isFinite(dt)||dt<=0||![ctx.car?.x,ctx.car?.z,ctx.car?.yaw].every(Number.isFinite))return;
      const at=clock(ctx.at);if(at<a.lastAt)return;a.lastAt=at;a.lastPosition=sanitizePosition(ctx.car)||a.lastPosition;
      this.metrics(Math.min(dt,.1),ctx);this.trackRoute(ctx);
      if(a.prompt&&at>=a.prompt.expiresAt)this.choose('silence',at,true);
      if(a.passengerAboard&&!a.seen.includes(s.prompts[0]))this.openPrompt(s.prompts[0],at);
      const target=this.currentTarget(),speed=Math.hypot(ctx.car.vx||0,ctx.car.vz||0);
      if(target&&distance(ctx.car,target)<=s.arrivalRadius&&speed<1.8){
        if(a.phase==='pickup')this.board(at);
        else if(!a.prompt&&a.stopIndex<s.stops.length-1){a.stopIndex++;a.secondPromptReadyAt=at+3;this.state.revision++;if(s.midLine)this.say(PASSENGERS[s.passenger].name,s.midLine,6);this.emit('stop',{story:s.id,index:a.stopIndex,target:s.stops[a.stopIndex]});}
        else if(!a.prompt){if(!a.seen.includes(s.prompts[1]))this.openPrompt(s.prompts[1],at);else this.complete({...ctx,at});}
      }
      if(this.state.active){this.maybeSecondPrompt(ctx,at);this.feedback(ctx);}
      this.persistAccumulator+=Math.min(dt,.1);if(this.persistAccumulator>=3){this.persistAccumulator=0;this.emit('persist');}
    }
    feedback(ctx){
      const a=this.state.active,s=this.story();if(!a?.passengerAboard||a.prompt)return;
      const candidates=[['route',a.routeViolation,'This is the road we agreed not to take.'],['brakes',a.metrics.hardBrakes>=3,'Please leave a little more room to stop.'],['grip',a.metrics.unsafeSeconds>3,'The road is not giving us that much grip.'],['heat',ctx.vehicle?.engineTempC>110,'We can stop. Getting home includes the car.'],['damage',a.metrics.bodyLoss>2,'Are we all right? Let us take a breath.']];
      for(const [id,ready,line] of candidates)if(ready&&!a.feedbackSeen.includes(id)){a.feedbackSeen.push(id);this.say(PASSENGERS[s.passenger].name,line,7);break;}
    }
    objective(){const a=this.state.active,s=this.story(),target=this.currentTarget();if(!a||!s||!target)return null;const passenger=PASSENGERS[s.passenger],stage=a.phase==='pickup'?'PICKUP '+passenger.name.toUpperCase():a.stopIndex<s.stops.length-1?'STOP '+(a.stopIndex+1)+' OF '+s.stops.length:'DESTINATION';return {story:s.id,number:s.number,title:s.title,passenger:passenger.name,stage,destination:target,detail:stage+' / '+target.name+' · '+target.road,timeRemaining:s.timeBudgetSeconds?Math.max(0,s.timeBudgetSeconds-(a.metrics.rideSeconds||0)):null,progress:a.phase==='pickup'?.08:clamp((a.stopIndex+1)/(s.stops.length+1),.2,.95),prompt:a.prompt?{...a.prompt}:null};}
    takeEvents(){return this.events.splice(0);}
    snapshot(){return {state:JSON.parse(JSON.stringify(this.state)),active:this.state.active?{id:this.state.active.id,phase:this.state.active.phase,stopIndex:this.state.active.stopIndex,commitment:this.state.active.commitment,routeViolation:this.state.active.routeViolation,metrics:{...this.state.active.metrics}}:null,objective:this.objective(),available:this.available().map(x=>({id:x.story.id,unlocked:x.unlocked,complete:x.complete})),events:this.events.length};}
  }
  return Object.freeze({LIMITS,PASSENGERS,STORIES,STORY_MAP,PROMPTS,defaults,sanitize,canPlay,project,Director});
})();

  /* DRIVE_STORIES_END */
  const PART_IDS=Object.freeze(['alternator','coolingSystem','starter','clutch','wheelBearing','alignment','brakeHydraulics']);
  const FAULT_IDS=Object.freeze(['charging','cooling','starter','clutch','bearing','alignment','brakeHydraulics','tireLeak']);
  /* ECHO_ROADS_BEGIN */
// Embedded inside RebornCore. Echoes are authored memories, not historical surveys.
const EchoRoads = (() => {
  'use strict';
  const VERSION=1, LIMITS=Object.freeze({anchors:6,history:32,events:12,props:220});
  const num=(v,d,lo,hi)=>typeof v==='number'&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d;
  const text=(v,n=120)=>typeof v==='string'?v.slice(0,n):'';
  const point=p=>p&&['x','z','yaw'].every(k=>typeof p[k]==='number'&&Number.isFinite(p[k]))&&Math.abs(p.x)<1e6&&Math.abs(p.z)<1e6?{x:p.x,z:p.z,yaw:num(p.yaw,0,-Math.PI,Math.PI)}:null;
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const CHOICES=Object.freeze({place:'Keep the place',feeling:'Keep the feeling',quiet:'Leave it unspoken'});
  const ANCHORS=Object.freeze([
    {id:'town-office-police',title:'The town keeps its name',detail:'Town Hall / Main Street',prop:'noticeboard',
      present:'A public building. A familiar turn. A place can hold a thousand ordinary departures.',
      memory:'In this imagined 1999½ layer, a paper notice catches the light. No notification. No hurry. Just the next road.'},
    {id:'cumberland-farms',title:'Before the long way home',detail:'Cumberland Farms / Main Street',prop:'payphone',
      present:'Fuel, a clean windshield, a reason to keep going. Ordinary stops become the things you remember.',
      memory:'An imagined payphone and a folded road map. This is a feeling of the time, not a claim that this phone stood here.'},
    {id:'fire-department',title:'Somebody is always awake',detail:'Fire Department / Market Street',prop:'equipment',
      present:'The doors face the road. Somewhere, someone is ready to leave before the rest of the town wakes up.',
      memory:'A brass-colored bell, a hose rack, warm lamps. The memory is about readiness, not an exact old station inventory.'},
    {id:'olde-woolen-mill',title:'What the river carries',detail:'Olde Woolen Mill / Canal Street',prop:'loading',
      present:'Listen between the engine notes. The river is part of the route, even when you cannot see it.',
      memory:'Imagined timber crates and a loading platform return to the mill frontage. The shell stays where the mapped building stands.'},
    {id:'hurd-manor',title:'A light left on',detail:'Hurd Manor / Elm Street',prop:'porch',
      present:'Some buildings ask you to slow down. A roofline, a porch, one light against the evening.',
      memory:'Shutters and warm porch lamps make the familiar silhouette feel like an earlier evening. Not a verified 1999 restoration.'},
    {id:'allards-market',title:'One more ordinary day',detail:'Allard’s / Elm Street',prop:'awning',
      present:'A storefront at the end of a short drive. Nothing extraordinary has to happen for a trip to matter.',
      memory:'A striped canvas shade and newspaper boxes appear in the memory layer. The places are real; this dressing is authored.'}
  ].map(a=>Object.freeze(a)));
  const IDS=new Set(ANCHORS.map(a=>a.id));
  const defaults=()=>({schemaVersion:VERSION,active:false,targetEra:'present',blend:0,elapsed:0,distanceM:0,lastPosition:null,focus:ANCHORS[0].id,completed:false,audio:true,visits:{},history:[],revision:0});
  function sanitize(raw){
    const s=defaults(),v=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    s.active=v.active===true;s.targetEra=v.targetEra==='memory'?'memory':'present';s.blend=num(v.blend,0,0,1);
    s.elapsed=num(v.elapsed,0,0,1e8);s.distanceM=num(v.distanceM,0,0,1e9);s.lastPosition=point(v.lastPosition);
    s.focus=IDS.has(v.focus)?v.focus:ANCHORS[0].id;s.audio=v.audio!==false;s.revision=Math.floor(num(v.revision,0,0,1e9));
    for(const id of IDS){const r=v.visits&&Object.hasOwn(v.visits,id)?v.visits[id]:null;if(!r||typeof r!=='object')continue;
      const present=r.present===true,memory=r.memory===true,choice=present&&memory&&Object.hasOwn(CHOICES,r.choice)?r.choice:'';
      s.visits[id]={present,memory,choice,at:num(r.at,0,0,s.elapsed)};
    }
    const seen=new Set();for(const h of (Array.isArray(v.history)?v.history:[]).slice(0,128)){
      if(!h||!IDS.has(h.id)||seen.has(h.id)||!s.visits[h.id]?.choice)continue;seen.add(h.id);
      s.history.push({id:h.id,choice:s.visits[h.id].choice,at:num(h.at,0,0,s.elapsed)});
    }
    // Completion is derived from six legitimate comparisons, never a trusted flag.
    s.completed=ANCHORS.every(a=>!!s.visits[a.id]?.choice)&&v.completed===true;
    if(!s.active){s.blend=0;s.targetEra='present';}
    return s;
  }
  // Keep discovery / resume positions clear of the same oriented footprints
  // used by rendering, collision response and line-of-sight tests.
  function roadPointClear(world,p,clearance=1.65){
    const bounds=world.bounds;
    if(!p||![p.x,p.z].every(Number.isFinite)||!bounds||p.x<bounds.minX||p.x>bounds.maxX||p.z<bounds.minZ||p.z>bounds.maxZ)return false;
    for(const b of world.hash.query(p.x,p.z,clearance))if(circleFootprintContact(b,p.x,p.z,clearance))return false;
    return true;
  }
  function bind(world){
    if(!world?.northBerwick)return [];
    return ANCHORS.map(a=>{
      const b=world.buildings.find(b=>b.landmarkId===a.id);
      if(!b||![b.x,b.z,b.w,b.d].every(Number.isFinite))return null;
      // Use the maintained building frontage, not the nearest unrelated side street
      // to a landmark pin (the Town Hall pin is closer to Church Avenue).
      let p=null,best=Infinity;
      for(const road of world.roads){if(road.name!==b.frontRoad||![road.x1,road.z1,road.x2,road.z2].every(Number.isFinite))continue;
        const dx=road.x2-road.x1,dz=road.z2-road.z1,den=dx*dx+dz*dz;if(den<1)continue;
        const projected=clamp(((b.x-road.x1)*dx+(b.z-road.z1)*dz)/den,.02,.98);
        const samples=[projected],steps=Math.max(2,Math.min(512,Math.ceil(Math.sqrt(den)/3)));
        for(let i=0;i<=steps;i++)samples.push(.02+.96*i/steps);
        for(const t of samples){const x=road.x1+t*dx,z=road.z1+t*dz,d=Math.hypot(x-b.x,z-b.z);
          if(d<best&&roadPointClear(world,{x,z})){best=d;p={id:a.id,name:a.title,x,z,yaw:Math.atan2(dx,-dz),road:road.name,distanceFromLandmark:d};}
        }
      }
      if(!p||best>160)return null;
      return {...a,detail:a.detail.split(' / ')[0]+' / '+p.road,point:p,building:b};
    }).filter(Boolean);
  }
  function markStatics(objects,world){
    // One-time tagging at world construction. No world or collision data changes.
    const anchors=bind(world);
    for(const o of objects){if(o.y<.6||o.radius>90||!o.color)continue;
      const b=anchors.find(a=>{const b=a.building;return distance(o,{x:b.heroX??b.x,z:b.heroZ??b.z})<Math.hypot(b.w,b.d)/2+2;});
      if(!b||![0,3,9].includes(o.surface?.[0]))continue;
      o.echoTone=[Math.min(1,o.color[0]*1.13+.015),Math.min(1,o.color[1]*.97+.015),o.color[2]*.83,o.color[3]];
    }
    return objects;
  }
  function visualWeight(anchors,p){
    if(!p||![p.x,p.z].every(Number.isFinite)||!anchors.length)return 0;
    const d=Math.min(...anchors.map(a=>distance(p,a.point)));
    return Math.max(0,Math.min(1,(330-d)/110));
  }
  function makeProps(a){
    const out=[],b=a.building,yaw=Number.isFinite(b.frontYaw)?b.frontYaw:b.yaw||0;
    const nx=Math.sin(yaw),nz=Math.cos(yaw),tx=Math.cos(yaw),tz=-Math.sin(yaw);
    const by=b.yaw||0,extent=Math.abs(nx*Math.cos(by)-nz*Math.sin(by))*b.w/2+Math.abs(nx*Math.sin(by)+nz*Math.cos(by))*b.d/2;
    const center={x:b.heroX??b.x,z:b.heroZ??b.z};
    const add=(lx,y,lz,w,h,d,color,kind,material=0,mesh='box')=>out.push({mesh,x:center.x+tx*lx+nx*(extent+lz),y,z:center.z+tz*lx+nz*(extent+lz),w,h,d,color,yaw,material,kind,anchor:a.id});
    const lamp=x=>{add(x,1.85,.32,.12,3.7,.12,'#5b5140','period-lamp',3);add(x,3.75,.32,.5,.7,.5,'#edc185','period-lamp',8);add(x,4.12,.32,.7,.16,.7,'#51493c','period-lamp');};
    const width=Math.max(3,Math.min(12,b.w*.6));
    lamp(-width/2);lamp(width/2);
    if(a.prop==='payphone'){
      add(-2,1.25,.8,.82,2.4,.65,'#53727c','payphone');add(-2,1.9,1.14,.58,.53,.03,'#d9d5ba','payphone',3);
      add(-2.17,1.5,1.17,.10,.4,.06,'#1b2528','payphone');add(-1.9,1.38,1.17,.25,.23,.04,'#aaa9a1','payphone',3);
      add(1,1.55,.7,2.5,.7,.3,'#d6ca9d','paper-map');for(let i=0;i<5;i++)add(.1+i*.4,1.54,.87,.025,.54,.035,'#687878','paper-map');
    }else if(a.prop==='noticeboard'){
      add(0,1.85,.5,3,1.6,.2,'#68513e','noticeboard');for(const x of [-1.1,0,1])add(x,1.92,.64,.7,1.08,.06,'#e2d4b5','paper-notice');
      add(0,.9,.5,3.3,.18,.9,'#75654d','noticeboard');
    }else if(a.prop==='equipment'){
      for(let i=0;i<4;i++)add(-2+i*1.1,.7,.8,.8,1.1,.65,'#b5a27a','hose-rack');
      add(1,2.6,.9,.65,.55,.65,'#c1a36b','station-bell',3,'cone');
    }else if(a.prop==='loading'){
      add(0,.3,.95,width,.4,1.8,'#695b45','loading-platform');
      for(let i=0;i<6;i++){const x=(i-2.5)*1.2;add(x,.95,.95,1.04,.95,1.15,i%2?'#998160':'#836d50','timber-crate');add(x,1.0,1.55,.10,.84,.08,'#574b39','timber-strap');}
    }else if(a.prop==='porch'){
      for(let i=0;i<4;i++){const x=(i-1.5)*2.8;for(const s of [-1,1])add(x+s*.75,3.3,.19,.44,1.6,.16,'#3e594f','window-shutter');}
      add(0,.65,1.0,2.2,.2,.9,'#9f8c69','porch-bench');
    }else if(a.prop==='awning'){
      for(let i=0;i<10;i++)add(-width/2+(i+.5)*width/10,3.3,.75,width/10,.2,1.4,i%2?'#ddd0aa':'#526f64','canvas-awning');
      for(const x of [-1,1]){add(x,1,.8,.7,1.6,.6,'#7c5c45','newspaper-box');add(x,1.3,1.13,.52,.62,.04,'#ded5b9','newspaper-box');}
    }
    // Decorative only. Reject any prop that would intrude into a mapped travel lane.
    return out;
  }
  function placementValid(world,p){
    if(!['x','y','z','w','h','d','yaw'].every(k=>Number.isFinite(p[k]))||p.w<=0||p.h<=0||p.d<=0)return false;
    const r=nearestRoad(world,p.x,p.z,25),pad=Math.hypot(p.w,p.d)/2;
    if(r&&r.distance<=(r.road.width||6)/2+pad)return false;
    const inside=pts=>{let hit=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){const a=pts[i],b=pts[j];if((a[1]>p.z)!==(b[1]>p.z)&&p.x<(b[0]-a[0])*(p.z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
    for(const f of world.openContext?.waterPolygons||[])if(f.points?.length>=3&&inside(f.points))return false;
    for(const f of world.openContext?.waterways||[]){for(let i=1;i<(f.points?.length||0);i++){const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((p.x-a[0])*dx+(p.z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);if(Math.hypot(p.x-a[0]-t*dx,p.z-a[1]-t*dz)<(f.widthM||4)/2+pad)return false;}}
    return true;
  }
  const layoutCache=new WeakMap();
  function layout(world){
    let cached=layoutCache.get(world);if(cached)return cached;
    const anchors=bind(world),props=new Map(anchors.map(a=>[a.id,makeProps(a).filter(p=>placementValid(world,p))]));
    cached={anchors,props};layoutCache.set(world,cached);return cached;
  }
  class Director {
    constructor(raw,world){
      this.state=sanitize(raw);this.world=world;const geometry=layout(world);this.anchors=geometry.anchors;this.events=[];this.enabled=false;
      this.dwell={id:'',era:'',seconds:0};this.cachedProps=[];this.propKey='';
      this.propsByAnchor=geometry.props;
      if(this.anchors.length!==6){this.state.active=false;this.state.blend=0;}
      if(this.state.lastPosition){const p=this.state.lastPosition,b=world.bounds,r=nearestRoad(world,p.x,p.z,25);if(!r||p.x<b.minX||p.x>b.maxX||p.z<b.minZ||p.z>b.maxZ||!roadPointClear(world,p,1.15))this.state.lastPosition=null;}
    }
    emit(e){this.events.push(e);if(this.events.length>LIMITS.events)this.events.shift();}
    changed(){this.state.revision=Math.min(1e9,this.state.revision+1);this.emit({type:'persist'});}
    begin(blocked=false){if(blocked)return {ok:false,reason:'Finish or end the passenger commitment first.'};if(this.anchors.length!==6)return {ok:false,reason:'The complete North Berwick memory corridor is not loaded.'};this.state.active=true;this.changed();return {ok:true};}
    end(){this.state.active=false;this.state.blend=0;this.state.targetEra='present';this.dwell={id:'',era:'',seconds:0};this.changed();}
    toggle(){if(!this.enabled||!this.state.active)return false;this.state.targetEra=this.state.targetEra==='present'?'memory':'present';this.dwell={id:'',era:'',seconds:0};this.changed();return true;}
    focus(id){if(!this.anchors.some(a=>a.id===id))return false;this.state.focus=id;this.changed();return true;}
    nearest(p,max=55){if(!p||![p.x,p.z].every(Number.isFinite))return null;const focused=this.anchors.find(a=>a.id===this.state.focus);if(focused&&distance(focused.point,p)<max)return focused;let best=null;for(const a of this.anchors){const d=distance(a.point,p);if(d<max){best=a;max=d;}}return best;}
    era(){return this.state.blend>=.98?'memory':this.state.blend<=.02?'present':'transition';}
    mix(player){return this.enabled&&this.state.active?this.state.blend*visualWeight(this.anchors,player):0;}
    tick(dt,ctx={}){
      const s=this.state;this.enabled=ctx.available===true&&s.active&&!ctx.passenger;
      if(!this.enabled||!ctx.running||!Number.isFinite(dt)||dt<=0||dt>.25||!point(ctx.car))return;
      s.elapsed=Math.min(1e8,s.elapsed+dt);
      const target=s.targetEra==='memory'?1:0;
      s.blend=ctx.reducedMotion?target:Math.max(0,Math.min(1,s.blend+(target>s.blend?1:-1)*Math.min(Math.abs(target-s.blend),dt/2.4)));
      // Measure observation speed from real displacement. Collision resolution can leave
      // stale internal velocity on a physically stopped car, while a teleport must never
      // count as a slow observation or add impossible route distance.
      const previous=s.lastPosition,moved=previous?distance(ctx.car,previous):0;
      if(previous&&moved<25)s.distanceM=Math.min(1e9,s.distanceM+moved);
      s.lastPosition=point(ctx.car);
      const a=this.nearest(ctx.car),era=this.era(),speed=previous?(moved<25?moved/dt:Infinity):0;
      if(!s.completed&&ANCHORS.every(a=>s.visits[a.id]?.choice)&&era==='present'){
        s.completed=true;this.emit({type:'complete',text:'One hometown. One car. Every road remembers.',seconds:s.elapsed,miles:s.distanceM/1609.344});this.changed();
      }
      if(!a||era==='transition'||speed>2.5){this.dwell={id:'',era:'',seconds:0};return;}
      if(this.dwell.id!==a.id||this.dwell.era!==era)this.dwell={id:a.id,era,seconds:0};
      this.dwell.seconds+=dt;
      if(this.dwell.seconds>=1.5){const v=s.visits[a.id]||(s.visits[a.id]={present:false,memory:false,choice:'',at:0});if(!v[era]){
        v[era]=true;v.at=s.elapsed;s.focus=a.id;this.emit({type:'observed',id:a.id,title:a.title,text:a[era],era});this.changed();
      }}
    }
    remember(id,choice){
      const s=this.state,v=IDS.has(id)?s.visits[id]:null;
      if(!s.active||!v?.present||!v?.memory||v.choice||!Object.hasOwn(CHOICES,choice))return {ok:false};
      v.choice=choice;v.at=s.elapsed;s.history.unshift({id,choice,at:s.elapsed});s.history=s.history.slice(0,LIMITS.history);
      const a=ANCHORS.find(a=>a.id===id);this.emit({type:'remembered',id,title:a.title,choice:CHOICES[choice],road:this.anchors.find(a=>a.id===id)?.point.road||''});
      const next=this.anchors.find(a=>!s.visits[a.id]?.choice);if(next)s.focus=next.id;
      this.changed();return {ok:true};
    }
    objective(){if(!this.enabled)return null;const s=this.state,a=this.anchors.find(a=>a.id===s.focus)||this.anchors[0],n=ANCHORS.filter(a=>s.visits[a.id]?.choice).length;
      if(s.completed)return {title:'Every road remembers.',destination:null,detail:'SIX PLACES KEPT · KEEP DRIVING OR END IN J / ECHO ROADS',progress:1};
      return {title:n===6?'Bring the memory home':a.title,destination:a.point,detail:n===6?'V / RETURN TO TODAY':a.detail+' · SLOW TO OBSERVE BOTH ERAS · J TO REFLECT',progress:n/6};
    }
    props(player){
      if(!this.enabled||!this.state.active||this.mix(player)<.025){this.propKey='';this.cachedProps=[];return [];}
      const scale=Math.round(this.mix(player)*20)/20,key=Math.floor(player.x/20)+':'+Math.floor(player.z/20)+':'+scale;
      if(key===this.propKey)return this.cachedProps;this.propKey=key;const out=[];
      for(const a of this.anchors){if(distance(player,a.point)>250)continue;for(const p of this.propsByAnchor.get(a.id)||[]){out.push({...p,h:p.h*scale,y:p.y*scale});if(out.length>=LIMITS.props)break;}}
      return this.cachedProps=out.slice(0,LIMITS.props);
    }
    takeEvents(){return this.events.splice(0);}
    snapshot(player){return {state:JSON.parse(JSON.stringify(this.state)),enabled:this.enabled,era:this.era(),visualMix:this.mix(player),nearest:this.nearest(player)?.id||null,anchors:this.anchors.map(a=>({id:a.id,title:a.title,point:a.point,props:this.propsByAnchor.get(a.id)?.length||0})),props:this.cachedProps.length,objective:this.objective()};}
  }
  return Object.freeze({VERSION,LIMITS,ANCHORS,CHOICES,defaults,sanitize,bind,markStatics,visualWeight,placementValid,roadPointClear,Director});
})();

  /* ECHO_ROADS_END */
  /* MEMORY_REPLAY_BEGIN */
// Embedded inside RebornCore. Local drive recordings only; no telemetry or network service.
const MemoryReplay = (() => {
  'use strict';
  const VERSION=1;
  const LIMITS=Object.freeze({recordings:5,samples:720,markers:48,history:40,routePoints:180,diagnosticChannels:5});
  const CHANNELS=Object.freeze(['bearing','charging','cooling','clutch','brakes']);
  const clampValue=(v,lo,hi,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):fallback;
  const cleanText=(v,n=120)=>typeof v==='string'?v.slice(0,n):'';
  const round=(v,p=3)=>Math.round(v*10**p)/10**p;
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.abs(p.x)<1e6&&Math.abs(p.z)<1e6?{x:p.x,z:p.z,yaw:Number.isFinite(p.yaw)?Math.atan2(Math.sin(p.yaw),Math.cos(p.yaw)):0}:null;
  const defaults=()=>({schemaVersion:VERSION,enabled:true,diagnosticAudio:true,selectedId:'',recordings:[],draft:null,history:[],stats:{recorded:0,ghostRuns:0,replays:0,deletes:0},revision:0});
  function cleanSample(raw,lastT=0){
    if(!Array.isArray(raw)||raw.length<9)return null;
    if(!Number.isFinite(raw[0])||raw[0]<lastT||raw[0]>1e8||!Number.isFinite(raw[1])||!Number.isFinite(raw[2])||Math.abs(raw[1])>=1e6||Math.abs(raw[2])>=1e6)return null;
    const t=raw[0],x=clampValue(raw[1],-1e6,1e6,NaN),z=clampValue(raw[2],-1e6,1e6,NaN);
    if(!Number.isFinite(x)||!Number.isFinite(z)||t<lastT)return null;
    const out=[t,x,z,Number.isFinite(raw[3])?Math.atan2(Math.sin(raw[3]),Math.cos(raw[3])):0,clampValue(raw[4],0,150,0),clampValue(raw[5],-1,1,0),clampValue(raw[6],0,1,0),clampValue(raw[7],-40,170,20),clampValue(raw[8],0,100,100)];
    for(let i=0;i<LIMITS.diagnosticChannels;i++)out.push(clampValue(raw[9+i],0,1,0));
    out.push(raw[14]===1?1:0);return out.map((v,i)=>round(v,i===0?3:i<4?4:3));
  }
  function cleanMarker(raw,duration=1e8){
    if(!raw||typeof raw!=='object')return null;const p=point(raw);if(!p)return null;
    return {t:clampValue(raw.t,0,duration,0),type:cleanText(raw.type,28)||'note',label:cleanText(raw.label,100),road:cleanText(raw.road,90),x:round(p.x,3),z:round(p.z,3)};
  }
  function summarizeSamples(samples){
    let maxMph=0,maxTemp=-40,minBattery=100,distanceM=0;const diagnostics={bearing:0,charging:0,cooling:0,clutch:0,brakes:0};
    for(let i=0;i<samples.length;i++){
      const s=samples[i];maxMph=Math.max(maxMph,s[4]*2.236936);maxTemp=Math.max(maxTemp,s[7]);minBattery=Math.min(minBattery,s[8]);
      for(let j=0;j<CHANNELS.length;j++)diagnostics[CHANNELS[j]]=Math.max(diagnostics[CHANNELS[j]],s[9+j]||0);
      if(i&&!s[14]){const p=samples[i-1];distanceM+=Math.hypot(s[1]-p[1],s[2]-p[2]);}
    }
    return {maxMph:round(maxMph,2),maxTemp:round(maxTemp,1),minBattery:round(minBattery,1),distanceM:round(distanceM,1),diagnostics};
  }
  function cleanRecording(raw,index=0){
    if(!raw||typeof raw!=='object')return null;const samples=[];let last=-1;
    for(const candidate of (Array.isArray(raw.samples)?raw.samples:[]).slice(0,LIMITS.samples*2)){
      const s=cleanSample(candidate,Math.max(0,last));if(!s||s[0]<=last)continue;samples.push(s);last=s[0];if(samples.length>=LIMITS.samples)break;
    }
    if(samples.length<2)return null;const duration=Math.max(samples[samples.length-1][0],clampValue(raw.duration,0,1e8,0)),summary=summarizeSamples(samples),seen=new Set(),markers=[];
    for(const candidate of (Array.isArray(raw.markers)?raw.markers:[]).slice(0,LIMITS.markers*2)){
      const m=cleanMarker(candidate,duration);if(!m)continue;const key=m.type+':'+m.label+':'+Math.round(m.t*4);if(seen.has(key))continue;seen.add(key);markers.push(m);if(markers.length>=LIMITS.markers)break;
    }
    const id=cleanText(raw.id,80)||('memory-'+index),createdAt=cleanText(raw.createdAt,40),interval=clampValue(raw.interval,.1,30,.75);
    return {id,title:cleanText(raw.title,120)||'North Berwick drive',createdAt,world:cleanText(raw.world,80)||'NORTH BERWICK, MAINE',mode:cleanText(raw.mode,24)||'free',startRoad:cleanText(raw.startRoad,90),endRoad:cleanText(raw.endRoad,90),duration:round(duration,2),distanceM:clampValue(raw.distanceM,0,1e8,summary.distanceM),maxMph:clampValue(raw.maxMph,0,400,summary.maxMph),maxTemp:clampValue(raw.maxTemp,-40,170,summary.maxTemp),minBattery:clampValue(raw.minBattery,0,100,summary.minBattery),interval,samples,markers,diagnostics:Object.fromEntries(CHANNELS.map(k=>[k,clampValue(raw.diagnostics?.[k],0,1,summary.diagnostics[k])])),revision:Math.floor(clampValue(raw.revision,0,1e9,0))};
  }
  function cleanDraft(raw){
    const r=cleanRecording(raw);if(!r)return null;
    return {...r,active:true,accumulator:clampValue(raw.accumulator,0,r.interval,0),lastRoad:cleanText(raw.lastRoad,90),sequence:Math.floor(clampValue(raw.sequence,0,1e9,0))};
  }
  function sanitize(raw){
    const s=defaults(),v=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};s.enabled=v.enabled!==false;s.diagnosticAudio=v.diagnosticAudio!==false;s.revision=Math.floor(clampValue(v.revision,0,1e9,0));
    const seen=new Set();for(const candidate of (Array.isArray(v.recordings)?v.recordings:[]).slice(0,LIMITS.recordings*2)){
      const r=cleanRecording(candidate,s.recordings.length);if(!r||seen.has(r.id))continue;seen.add(r.id);s.recordings.push(r);if(s.recordings.length>=LIMITS.recordings)break;
    }
    s.draft=cleanDraft(v.draft);if(s.draft&&seen.has(s.draft.id))s.draft=null;
    s.selectedId=s.recordings.some(r=>r.id===v.selectedId)?v.selectedId:(s.recordings[0]?.id||'');
    for(const h of (Array.isArray(v.history)?v.history:[]).slice(0,LIMITS.history*2)){
      if(!h||typeof h!=='object')continue;const type=['recorded','ghost','replay','deleted'].includes(h.type)?h.type:'';if(!type)continue;
      s.history.push({type,id:cleanText(h.id,80),at:cleanText(h.at,40),title:cleanText(h.title,100)});if(s.history.length>=LIMITS.history)break;
    }
    const stats=v.stats&&typeof v.stats==='object'?v.stats:{};for(const k of Object.keys(s.stats))s.stats[k]=Math.floor(clampValue(stats[k],0,1e9,0));
    return s;
  }
  function interpolate(recording,time){
    const samples=recording?.samples||[];if(!samples.length)return null;if(time<=samples[0][0])return sampleObject(samples[0]);if(time>=samples[samples.length-1][0])return sampleObject(samples[samples.length-1]);
    let lo=0,hi=samples.length-1;while(lo+1<hi){const mid=(lo+hi)>>1;if(samples[mid][0]<=time)lo=mid;else hi=mid;}
    const a=samples[lo],b=samples[hi],span=Math.max(.001,b[0]-a[0]),t=Math.max(0,Math.min(1,(time-a[0])/span)),turn=Math.atan2(Math.sin(b[3]-a[3]),Math.cos(b[3]-a[3]));
    if(b[14])return {...sampleObject(a),t:time};
    const values=a.map((v,i)=>i===14?0:i===3?v+turn*t:i===0?time:v+(b[i]-v)*t);return sampleObject(values);
  }
  function sampleObject(s){return {t:s[0],x:s[1],z:s[2],yaw:s[3],speed:s[4],throttle:s[5],brake:s[6],temp:s[7],battery:s[8],breakBefore:s[14]===1,diagnostics:Object.fromEntries(CHANNELS.map((k,i)=>[k,s[9+i]||0]))};}
  function route(recording,max=LIMITS.routePoints){
    const samples=recording?.samples||[],limit=Math.floor(clampValue(max,2,LIMITS.routePoints,LIMITS.routePoints)),n=Math.min(samples.length,limit),out=[];let previous=-1;
    for(let i=0;i<n;i++){const index=n===1?0:Math.round(i*(samples.length-1)/(n-1)),s=samples[index],broken=samples.slice(previous+1,index+1).some(v=>v[14]===1);out.push({x:s[1],z:s[2],t:s[0],breakBefore:broken});previous=index;}
    return out;
  }
  function compressDraft(d){
    if(d.samples.length<LIMITS.samples)return;const old=d.samples,kept=[];let previous=-1;for(let i=0;i<old.length;i++){if(i%2===0||i===old.length-1){const s=old[i].slice();s[14]=old.slice(previous+1,i+1).some(p=>p[14]===1)?1:0;kept.push(s);previous=i;}}d.samples=kept.slice(-LIMITS.samples);d.interval=Math.min(30,d.interval*2);d.accumulator=0;
  }
  class Recorder{
    constructor(raw){this.state=sanitize(raw);this.draft=this.state.draft;}
    begin(meta={}){
      if(!this.state.enabled)return null;if(this.draft?.active&&this.draft.mode===meta.mode&&this.draft.world===meta.world)return this.draft;
      if(this.draft)this.cancel('restarted');const p=point(meta.car)||{x:0,z:0,yaw:0},id=cleanText(meta.id,80)||('memory-'+Date.now());
      this.draft={id,title:'North Berwick drive',createdAt:cleanText(meta.createdAt,40)||new Date().toISOString(),world:cleanText(meta.world,80)||'NORTH BERWICK, MAINE',mode:cleanText(meta.mode,24)||'free',startRoad:cleanText(meta.startRoad,90),endRoad:'',duration:0,distanceM:0,maxMph:0,maxTemp:-40,minBattery:100,interval:.75,accumulator:0,samples:[],markers:[],diagnostics:Object.fromEntries(CHANNELS.map(k=>[k,0])),lastRoad:'',sequence:Math.floor(clampValue(meta.sequence,0,1e9,0)),revision:0,active:true};
      this.state.draft=this.draft;this.sample(0,{...meta,car:p,force:true});this.bump();return this.draft;
    }
    sample(dt,ctx={}){
      const d=this.draft;if(!d||!d.active||ctx.running===false||!Number.isFinite(dt)||dt<0)return false;d.duration=clampValue(d.duration+dt,0,1e8,d.duration);d.distanceM=clampValue(d.distanceM+Math.max(0,ctx.distanceM||0),0,1e8,d.distanceM);d.accumulator+=dt;
      const car=ctx.car,p=point(car);if(!p)return false;if(!ctx.force&&d.samples.length&&d.accumulator<d.interval)return false;d.accumulator=0;
      const diagnostics=ctx.diagnostics||{},sample=[d.duration,p.x,p.z,p.yaw,clampValue(ctx.speed??Math.hypot(car.vx||0,car.vz||0),0,150,0),clampValue(ctx.input?.throttle,-1,1,0),clampValue(ctx.input?.brake,0,1,0),clampValue(ctx.vehicle?.engineTempC,-40,170,20),clampValue(ctx.vehicle?.battery,0,100,100),...CHANNELS.map(k=>clampValue(diagnostics[k],0,1,0))].map((v,i)=>round(v,i<4?4:3));
      const previous=d.samples[d.samples.length-1];const gap=previous?Math.hypot(sample[1]-previous[1],sample[2]-previous[2]):0;sample.push(previous&&gap>Math.max(80,(sample[0]-previous[0])*160+5)?1:0);if(previous&&sample[0]===previous[0])d.samples[d.samples.length-1]=sample;else d.samples.push(sample);compressDraft(d);d.maxMph=Math.max(d.maxMph,sample[4]*2.236936);d.maxTemp=Math.max(d.maxTemp,sample[7]);d.minBattery=Math.min(d.minBattery,sample[8]);for(let i=0;i<CHANNELS.length;i++)d.diagnostics[CHANNELS[i]]=Math.max(d.diagnostics[CHANNELS[i]],sample[9+i]);d.revision++;this.state.draft=d;return true;
    }
    mark(type,label,ctx={}){
      const d=this.draft,p=point(ctx.car);if(!d||!p||d.markers.length>=LIMITS.markers)return false;const marker=cleanMarker({t:d.duration,type,label,road:ctx.road,x:p.x,z:p.z},d.duration);if(!marker)return false;const last=d.markers[d.markers.length-1];if(last&&last.type===marker.type&&last.label===marker.label&&Math.abs(last.t-marker.t)<2)return false;d.markers.push(marker);d.revision++;return true;
    }
    road(name,ctx={}){const road=cleanText(name,90);if(!this.draft||!road||road===this.draft.lastRoad)return false;if(!this.draft.startRoad)this.draft.startRoad=road;this.draft.endRoad=road;this.draft.lastRoad=road;return this.mark('road',road,{...ctx,road});}
    finish(meta={}){
      const d=this.draft;if(!d)return null;this.sample(0,{...meta,distanceM:0,force:true});this.draft=null;this.state.draft=null;
      if(d.samples.length<2||d.duration<3||d.distanceM<3){this.bump();return null;}
      d.active=undefined;d.accumulator=undefined;d.lastRoad=undefined;d.sequence=undefined;d.endRoad=cleanText(meta.endRoad,90)||d.endRoad;d.startRoad=cleanText(meta.startRoad,90)||d.startRoad;d.distanceM=Math.max(d.distanceM,clampValue(meta.distanceM,0,1e8,0));d.maxMph=Math.max(d.maxMph,clampValue(meta.maxMph,0,400,0));d.title=cleanText(meta.title,120)||(d.startRoad&&d.endRoad&&d.startRoad!==d.endRoad?d.startRoad+' → '+d.endRoad:d.endRoad||d.startRoad||'North Berwick drive');d.revision++;
      const rec=cleanRecording(d);if(!rec){this.bump();return null;}this.state.recordings=[rec,...this.state.recordings.filter(r=>r.id!==rec.id)].slice(0,LIMITS.recordings);this.state.selectedId=rec.id;this.state.stats.recorded++;this.history('recorded',rec);this.bump();return rec;
    }
    cancel(reason='cancelled'){if(!this.draft)return false;this.draft=null;this.state.draft=null;this.bump();return true;}
    delete(id){const before=this.state.recordings.length,rec=this.state.recordings.find(r=>r.id===id);this.state.recordings=this.state.recordings.filter(r=>r.id!==id);if(this.state.selectedId===id)this.state.selectedId=this.state.recordings[0]?.id||'';if(before!==this.state.recordings.length){this.state.stats.deletes++;this.history('deleted',rec||{id,title:''});this.bump();return true;}return false;}
    select(id){if(!this.state.recordings.some(r=>r.id===id))return null;this.state.selectedId=id;this.bump();return this.selected();}
    selected(){return this.state.recordings.find(r=>r.id===this.state.selectedId)||this.state.recordings[0]||null;}
    history(type,rec){this.state.history.unshift({type,id:rec?.id||'',at:new Date().toISOString(),title:rec?.title||''});this.state.history=this.state.history.slice(0,LIMITS.history);}
    notePlayback(type,rec){if(type==='ghost')this.state.stats.ghostRuns++;else this.state.stats.replays++;this.history(type,rec);this.bump();}
    bump(){this.state.revision++;}
    export(){this.state.draft=this.draft;return sanitize(this.state);}
  }
  class Player{
    constructor(recording,options={}){this.recording=cleanRecording(recording);this.time=0;this.speed=clampValue(options.speed,0.25,4,1);this.paused=false;this.loop=options.loop===true;this.camera=Math.floor(clampValue(options.camera,0,3,0));this.finished=false;}
    tick(dt){if(this.paused||this.finished||!Number.isFinite(dt)||dt<=0||!this.recording)return this.sample();this.time+=dt*this.speed;const duration=this.recording.duration;if(this.time>=duration){if(this.loop&&duration>0)this.time%=duration;else{this.time=duration;this.finished=true;}}return this.sample();}
    sample(){return interpolate(this.recording,this.time);}
    seek(value,ratio=false){const duration=this.recording?.duration||0;this.time=ratio?clampValue(value,0,1,0)*duration:clampValue(value,0,duration,0);this.finished=this.time>=duration;return this.sample();}
    restart(){this.time=0;this.finished=false;this.paused=false;return this.sample();}
    toggle(){if(this.finished){this.restart();return false;}this.paused=!this.paused;return this.paused;}
    cycleCamera(){this.camera=(this.camera+1)%4;return this.camera;}
    progress(){return this.recording?.duration?Math.max(0,Math.min(1,this.time/this.recording.duration)):0;}
    snapshot(){return {id:this.recording?.id||'',time:this.time,duration:this.recording?.duration||0,progress:this.progress(),paused:this.paused,finished:this.finished,loop:this.loop,speed:this.speed,camera:this.camera,sample:this.sample()};}
    props(){return ghostProps(this.recording,this.time);}
  }
  function ghostProps(recording,time){
    const s=interpolate(recording,time);if(!s)return[];const out=[],add=(mesh,x,y,z,w,h,d,color,yaw=s.yaw,material=8)=>out.push({mesh,x,y,z,w,h,d,color,yaw,material,ghost:true});
    const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw),side=(x,z)=>({x:s.x+cs*x+sn*z,z:s.z-sn*x+cs*z});
    let p=side(0,0);add('box',p.x,.62,p.z,1.72,.42,4.15,'#78d8db');p=side(0,2.05);add('box',p.x,.78,p.z,1.46,.28,.18,'#e7ffff');p=side(0,-.1);add('box',p.x,1.12,p.z,1.36,.42,1.92,'#79afb7');
    for(const x of [-.68,.68]){p=side(x,2.15);add('box',p.x,.72,p.z,.25,.16,.15,'#f2ffff');}
    const samples=recording.samples,at=samples.findIndex(v=>v[0]>=time),start=Math.max(0,(at<0?samples.length-1:at)-16);for(let i=start;i<(at<0?samples.length:at);i+=2){const q=samples[i],fade=(i-start+1)/Math.max(1,(at-start));add('box',q[1],.30,q[2],.14,.04,.14,fade>.55?'#5cc1c7':'#376f78',q[3],8);}
    return out.slice(0,32);
  }
  function diagnosticLevels(vehicle={},faults={}){return {bearing:clampValue(faults.bearing,0,1,0),charging:clampValue(faults.charging,0,1,0),cooling:clampValue(faults.cooling,0,1,0),clutch:clampValue(faults.clutch,0,1,0),brakes:Math.max(clampValue(faults.brakeHydraulics,0,1,0),Math.max(0,(45-clampValue(vehicle.brakes,0,100,100))/45))};}
  return Object.freeze({VERSION,LIMITS,CHANNELS,defaults,sanitize,cleanRecording,interpolate,route,ghostProps,diagnosticLevels,Recorder,Player});
})();

  /* MEMORY_REPLAY_END */
  function defaultParts(){const values={alternator:88,coolingSystem:86,starter:90,clutch:82,wheelBearing:88,alignment:80,brakeHydraulics:90},out={};for(const id of PART_IDS)out[id]={condition:values[id],original:true,rebuilds:0,replacements:0};return out;}
  function faultState(active=false,severity=0){return {active,discovered:false,severity,onsetMiles:0,temporaryUntilMiles:0,occurrences:active?1:0};}
  function defaultFaults(){return {charging:faultState(),cooling:faultState(),starter:faultState(),clutch:faultState(),bearing:faultState(),alignment:faultState(true,.14),brakeHydraulics:faultState(),tireLeak:faultState()};}
  function defaultDiagnostics(){return {checks:0,lastInspectionMiles:0,lastResults:[],roadsideFixes:0,startCycles:0,limpMode:false,pullDirection:1};}
  function defaultVehicle(){return {fuel:100,battery:100,tires:100,brakes:100,oil:100,coolant:100,body:100,engineTempC:22,odometerMiles:0,serviceCount:0,lastServiceOdometer:0,parts:defaultParts(),faults:defaultFaults(),diagnostics:defaultDiagnostics()};}
  const finite=(value,fallback,lo=-Infinity,hi=Infinity)=>Number.isFinite(Number(value))?clamp(Number(value),lo,hi):fallback;
  function validatePart(raw,fallback){const p=raw&&typeof raw==='object'?raw:{};return {condition:finite(p.condition,fallback.condition,0,100),original:typeof p.original==='boolean'?p.original:fallback.original,rebuilds:Math.floor(finite(p.rebuilds,0,0,1e6)),replacements:Math.floor(finite(p.replacements,0,0,1e6))};}
  function validateParts(raw){const defaults=defaultParts(),out={};for(const id of PART_IDS)out[id]=validatePart(raw?.[id],defaults[id]);return out;}
  function validateFault(raw,fallback){const f=raw&&typeof raw==='object'?raw:{};return {active:typeof f.active==='boolean'?f.active:fallback.active,discovered:typeof f.discovered==='boolean'?f.discovered:fallback.discovered,severity:finite(f.severity,fallback.severity,0,1),onsetMiles:finite(f.onsetMiles,fallback.onsetMiles,0,1e7),temporaryUntilMiles:finite(f.temporaryUntilMiles,0,0,1e7),occurrences:Math.floor(finite(f.occurrences,fallback.occurrences,0,1e6))};}
  function validateFaults(raw){const defaults=defaultFaults(),out={};for(const id of FAULT_IDS)out[id]=validateFault(raw?.[id],defaults[id]);return out;}
  function validateDiagnostics(raw){const d=raw&&typeof raw==='object'?raw:{},results=Array.isArray(d.lastResults)?d.lastResults.slice(0,8).map(item=>({at:String(item?.at||'').slice(0,40),test:String(item?.test||'').slice(0,60),result:String(item?.result||'').slice(0,180)})):[];return {checks:Math.floor(finite(d.checks,0,0,1e6)),lastInspectionMiles:finite(d.lastInspectionMiles,0,0,1e7),lastResults:results,roadsideFixes:Math.floor(finite(d.roadsideFixes,0,0,1e6)),startCycles:Math.floor(finite(d.startCycles,0,0,1e7)),limpMode:!!d.limpMode,pullDirection:finite(d.pullDirection,1,-1,1)<0?-1:1};}
  function validateVehicle(raw){const d=defaultVehicle(),v=raw&&typeof raw==='object'?raw:{};return {
    fuel:finite(v.fuel,d.fuel,0,100),battery:finite(v.battery,d.battery,0,100),tires:finite(v.tires,d.tires,0,100),brakes:finite(v.brakes,d.brakes,0,100),
    oil:finite(v.oil,d.oil,0,100),coolant:finite(v.coolant,d.coolant,0,100),body:finite(v.body,d.body,0,100),engineTempC:finite(v.engineTempC,d.engineTempC,-30,160),
    odometerMiles:finite(v.odometerMiles,d.odometerMiles,0,1e7),serviceCount:Math.floor(finite(v.serviceCount,0,0,1e6)),lastServiceOdometer:finite(v.lastServiceOdometer,0,0,1e7),parts:validateParts(v.parts),faults:validateFaults(v.faults),diagnostics:validateDiagnostics(v.diagnostics)};}
  function validateRoadKnowledge(raw){const out={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;for(const [name,value] of Object.entries(raw).slice(0,700)){if(typeof name!=='string'||!name.trim())continue;const r=value&&typeof value==='object'?value:{};out[name.slice(0,90)]={distanceM:finite(r.distanceM,0,0,2e7),entries:Math.floor(finite(r.entries,0,0,1e6)),milestone:Math.floor(finite(r.milestone,0,0,100)),lastVisit:finite(r.lastVisit,0,0,Number.MAX_SAFE_INTEGER)};}return out;}
  function validateJournal(raw){if(!Array.isArray(raw))return [];return raw.slice(0,18).filter(item=>item&&typeof item==='object').map((item,index)=>({
    id:String(item.id||('drive-'+index)).slice(0,80),kind:['service','town','journey','echo'].includes(item.kind)?item.kind:'drive',endedAt:String(item.endedAt||'').slice(0,40),mode:String(item.mode||'free').slice(0,24),world:String(item.world||'').slice(0,80),
    reason:String(item.reason||'').slice(0,100),seconds:finite(item.seconds,0,0,86400),miles:finite(item.miles,0,0,10000),roads:Math.floor(finite(item.roads,0,0,1000)),startRoad:String(item.startRoad||'').slice(0,90),endRoad:String(item.endRoad||'').slice(0,90),
    fuelUsed:finite(item.fuelUsed,0,0,100),bodyLoss:finite(item.bodyLoss,0,-100,100),maxMph:finite(item.maxMph,0,0,400),memoryId:String(item.memoryId||'').slice(0,80),memorySamples:Math.floor(finite(item.memorySamples,0,0,10000))}));}
  function validateServiceHistory(raw){if(!Array.isArray(raw))return [];return raw.slice(0,40).filter(item=>item&&typeof item==='object').map((item,index)=>({id:String(item.id||('work-'+index)).slice(0,80),kind:['service','diagnostic','repair','roadside'].includes(item.kind)?item.kind:'service',at:String(item.at||'').slice(0,40),odometerMiles:finite(item.odometerMiles,0,0,1e7),component:String(item.component||'GENERAL').slice(0,70),action:String(item.action||'').slice(0,120),strategy:String(item.strategy||'').slice(0,60),result:String(item.result||'').slice(0,180),laborMinutes:Math.floor(finite(item.laborMinutes,0,0,10000)),originality:finite(item.originality,100,0,100)}));}
  function driverPreferences(s={}){
    const legacy=ReleaseUX.prefs(s),accessibility=globalThis.RebornAccessibility?RebornAccessibility.sanitize(s.accessibility||s):{captionMode:s.diagnosticCaptions===false?'off':'all',reduceFlashes:false,screenShake:'reduced',colorAid:'labels',largeTargets:false,textScale:legacy.textScale,dialogueMode:legacy.dialogueMode,highContrast:s.highContrast===true,reducedMotion:s.reducedMotion===true};
    return {units:s.units==='kph'?'kph':'mph',hudStyle:s.hudStyle==='minimal'?'minimal':'full',highContrast:accessibility.highContrast,controlHints:s.controlHints!==false,tutorialSeen:s.tutorialSeen===true,volume:finite(s.volume,1,0,1),firstRunVersion:Number(s.firstRunVersion)===1?1:0,preferredInput:['keyboard','controller','touch'].includes(s.preferredInput)?s.preferredInput:'keyboard',assistPreset:['classic','comfort','minimal'].includes(s.assistPreset)?s.assistPreset:'classic',resumePrompt:s.resumePrompt!==false,inputCustomization:RebornInputCustomization.sanitize(s.inputCustomization),...legacy,accessibility,textScale:accessibility.textScale,dialogueMode:accessibility.dialogueMode,diagnosticCaptions:accessibility.captionMode!=='off',reducedMotion:accessibility.reducedMotion};
  }
  /* WORKSHOP_MEMORIES_BEGIN */
// Authored, optional recollections. A story choice never changes mechanical state.
const WorkshopMemories = (() => {
  'use strict';
  const ID = 'red-aem-driveway';
  const defaults = () => ({schemaVersion:1, completed:false, language:'mild', asides:true});
  function sanitize(raw) {
    const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return {schemaVersion:1, completed:v.completed===true, language:v.language==='sailor'?'sailor':'mild', asides:v.asides!==false};
  }
  const stages = Object.freeze([
    {
      title:'One driveway. Two mounting points.',
      text:'A red AEM cold-air intake. Installed alone, in the driveway. One mounting point underneath the engine. The other on the other side. In hindsight, this was an excellent test of vocabulary.',
      quote:'It is a pipe. How much of a personality can a pipe possibly have?',
      choices:[['optimist','“This will be a quick job.”'],['toolbox','Give the toolbox a confident nod.']]
    },
    {
      title:'The first mount fits. Naturally.',
      text:'Get one mounting point lined up and the other develops travel plans. Go around to the other side, line that one up, and the first one immediately files for independence.',
      quote:'You two are on the same car. Act like it.',
      choices:[['negotiate','Negotiate with both mounts.'],['sailor','Expand the driveway vocabulary.']]
    },
    {
      title:'Alignment, eventually. Dignity, mostly.',
      text:'Both mounts finally agree to exist in the same universe. The red intake is in. No cheering crowd, no pit crew. Just you, the Jetta, and the quiet satisfaction of having done it yourself.',
      quote:'The intake got cold air. The driveway got hot language.',
      choices:[['keep','Keep this memory.']]
    }
  ]);
  const responses = Object.freeze({
    optimist:'Famous last words. The driveway would like a written estimate.',
    toolbox:'The toolbox says nothing. It has seen this confidence before.',
    negotiate:'Both mounts have been invited to a very small peace conference.',
    sailor:'The mounting points remain unmoved. Your vocabulary does not.'
  });
  function scene(stage=0, language='mild') {
    const index=Number.isInteger(stage)?Math.max(0,Math.min(2,stage)):0, s=stages[index];
    return {...s, stage:index, choices:s.choices.map(([id,label])=>({id,label})),
      quote:language==='sailor'&&index===1?'Line up, you little bastards. You are literally on the same fucking car.':s.quote};
  }
  function choose(stage, id, raw) {
    const s=scene(stage), choice=s.choices.find(c=>c.id===id);
    if(!choice)return {ok:false,stage:s.stage,state:sanitize(raw),feedback:''};
    const state=sanitize(raw),finished=s.stage===2;
    if(finished)state.completed=true;
    return {ok:true,stage:Math.min(2,s.stage+1),state,finished,feedback:finished?'Memory kept. Pride restored. Vocabulary permanently upgraded.':responses[id]||''};
  }
  function skip(raw) { const state=sanitize(raw);state.completed=true;return state; }
  const asides=Object.freeze({
    visual:'A look around first. Still easier than negotiating with that red intake.',
    charging:'Electricity gets a test. The intake mounts only ever got a stern talking-to.',
    cooling:'Coolant gets checked. The driveway vocabulary remains at operating temperature.',
    chassis:'Alignment: a word that still brings back that AEM afternoon.',
    brakes:'Stopping power checked. Some driveway sentences had no brakes at all.',
    drivetrain:'A proper test. “It looks lined up from this side” is not a diagnostic method.',
    repair:'One job sorted. Unlike that intake, this one did not need a peace treaty.',
    service:'A little care for the car. No mounting-point diplomacy required today.'
  });
  function aside(kind, raw) { const s=sanitize(raw);return s.completed&&s.asides?(asides[kind]||asides.repair):''; }
  return Object.freeze({ID,defaults,sanitize,scene,choose,skip,aside});
})();

  /* WORKSHOP_MEMORIES_END */
  /* SESSION_SAVES_BEGIN */
// Build 018: one cooperating writer per origin, plus raw-pair stale-save checks.
// Web Locks excludes other Build 018 writers. Older clients do not honor that
// lock; comparing the expected raw pair is defense-in-depth, not a transaction.
const SessionSaves = (() => {
 'use strict';
 const messages={pending:'Checking which game tab may save…',other:'Another REBORN tab is saving. This tab is session-only.',conflict:'Stored progress changed in another tab. This session will not overwrite it.',unavailable:'Browser storage is unavailable. Export this session before closing.',unknown:'The original stored pair could not be read. Reload before enabling saves.',released:'This page is no longer the saving tab. Reload before enabling saves.'};
 class Guard {
  constructor(getStorage,saveKey,storyKey,saveText,storyText,known=true){
   this.getStorage=getStorage;this.keys=[saveKey,storyKey];this.expected=[saveText,storyText];this.known=known;
   this.mode='pending';this.conflict=false;this.last={ok:false,reason:'pending',message:messages.pending};this.generation=0;this.finish=null;this.changed=()=>{};
  }
  fail(reason){this.last={ok:false,reason,message:messages[reason]||messages.unavailable};return this.last;}
  status(){return {mode:this.mode,conflict:this.conflict,reason:this.last.reason||'',canWrite:!this.conflict&&this.known&&['owner','fallback'].includes(this.mode),message:this.last.message||''};}
  // Called once on startup, and explicitly on BFCache restoration only. A busy
  // tab never silently acquires ownership when the other page later disappears.
  begin(locks,onChange=()=>{}){
   this.release();this.changed=onChange;const generation=++this.generation;
   this.mode='pending';this.fail('pending');this.changed();
   if(!locks?.request){this.mode='fallback';this.check();this.changed();return;}
   try{Promise.resolve(locks.request('995.reborn.save-writer.v1',{mode:'exclusive',ifAvailable:true},lock=>{
    if(generation!==this.generation)return;
    if(!lock){this.mode='other';this.fail('other');this.changed();return;}
    this.mode='owner';const held=new Promise(resolve=>{this.finish=resolve;});this.check();this.changed();return held;
   })).catch(()=>{if(generation===this.generation){this.mode='unavailable';this.fail('unavailable');this.changed();}});}
   catch{this.mode='unavailable';this.fail('unavailable');this.changed();}
  }
  release(){++this.generation;const finish=this.finish;this.finish=null;this.mode='released';this.fail('released');if(finish)finish();}
  read(){const storage=this.getStorage();return {storage,pair:this.keys.map(k=>storage.getItem(k))};}
  check(){
   if(this.conflict)return this.fail('conflict');
   if(!this.known)return this.fail('unknown');
   if(!['owner','fallback'].includes(this.mode))return this.fail(this.mode);
   try{const current=this.read();if(current.pair.some((v,i)=>v!==this.expected[i])){this.conflict=true;return this.fail('conflict');}this.last={ok:true};return {...this.last,...current};}
   catch{return this.fail('unavailable');}
  }
  write(saveText,storyText,recovery=null){
   const check=this.check();if(!check.ok)return check;
   const storage=check.storage,pair=[saveText,storyText],changes=[];
   const put=(key,value)=>{const before=storage.getItem(key);if(before===value)return;storage.setItem(key,value);changes.push({key,before,value});};
   try{
    if(recovery)put(recovery.key,recovery.text);
    pair.forEach((value,i)=>put(this.keys[i],value));
    // Also observe a non-cooperating writer interleaving with this attempt.
    if(this.keys.some((k,i)=>storage.getItem(k)!==pair[i])){this.conflict=true;return this.fail('conflict');}
    this.expected=pair;this.last={ok:true};return this.last;
   }catch{
    let restored=true;
    for(const c of changes.reverse())try{
     const current=storage.getItem(c.key);
     if(current===c.value){if(c.before===null)storage.removeItem(c.key);else storage.setItem(c.key,c.before);}
     else if(current!==c.before)restored=false; // Do not roll back somebody else's new value.
    }catch{restored=false;}
    if(!restored){this.conflict=true;this.last={ok:false,reason:'conflict',restored:false,message:'Storage refused the write and complete recovery. Export this session and inspect stored data before reloading.'};}
    else this.last={ok:false,reason:'unavailable',restored:true,message:'Save failed. Previous stored progress and recovery copy were retained. Export this session before closing.'};
    return this.last;
   }
  }
 }
 return Object.freeze({Guard});
})();

  /* SESSION_SAVES_END */
  /* RELEASE_CORE_BEGIN */
// Pass 8 pure helpers: bounded storage, routing and render-candidate selection.
// Embedded in RebornCore; no remote services and no mutation of world geometry.
const ReleaseUX = (() => {
  'use strict';
  const LIMITS=Object.freeze({backupBytes:4*1024*1024,routeRoads:12000,routeVisits:30000,alerts:8});
  const scales=[1,1.25,1.5,2];
  const prefs=(s={})=>({textScale:scales.includes(s.textScale)?s.textScale:1,dialogueMode:s.dialogueMode==='pause'?'pause':'live',diagnosticCaptions:s.diagnosticCaptions!==false});
  function backup(text){
    if(typeof text!=='string'||text.length>LIMITS.backupBytes)throw new Error('Choose a REBORN JSON backup smaller than 4 MB.');
    let raw;try{raw=JSON.parse(text);}catch{throw new Error('This file is not valid JSON. Nothing was changed.');}
    if(!raw||raw.format!=='REBORN_BACKUP_V1'||!raw.save||raw.save.version!==1)throw new Error('This is not a supported REBORN version-1 backup. Nothing was changed.');
    return {save:validateSave(raw.save),story:raw.story||null,exportedAt:typeof raw.exportedAt==='string'?raw.exportedAt.slice(0,40):''};
  }
  function writePair(storage,saveKey,storyKey,saveText,storyText){
    let a,b;try{a=storage.getItem(saveKey);b=storage.getItem(storyKey);storage.setItem(saveKey,saveText);storage.setItem(storyKey,storyText);return {ok:true};}
    catch(error){let restored=true;try{if(a===null)storage.removeItem(saveKey);else if(a!==undefined)storage.setItem(saveKey,a);if(b===null)storage.removeItem(storyKey);else if(b!==undefined)storage.setItem(storyKey,b);}catch{restored=false;}return {ok:false,restored,message:restored?'Save unavailable. Previous stored progress was retained.':'Storage refused the write and rollback. Export your session before closing.'};}
  }
  function warnings(car,vehicle){const out=[];const add=(id,text,level)=>out.push({id,text,level});
    if(vehicle.fuel<=.02)add('fuel','Out of fuel · stop and arrange help',3);else if(vehicle.fuel<15)add('fuel','Low fuel · plan a garage stop',1);
    if(vehicle.engineTempC>=108)add('heat','Engine overheating · reduce load and stop safely',3);
    if(vehicle.battery<=18)add('battery','Low battery reserve',vehicle.battery<=2?3:2);
    if(vehicle.brakes<30)add('brakes','Brake wear critical · increase stopping room',3);
    if(vehicle.tires<30)add('tires','Tire wear critical · reduce speed',2);
    if(car.health<30)add('body','Body condition critical',2);
    return out.sort((a,b)=>b.level-a.level||a.id.localeCompare(b.id)).slice(0,LIMITS.alerts);
  }
  class SceneIndex {
    constructor(objects,cellSize=128){this.size=cellSize;this.source=objects;this.cells=new Map();this.large=[];this.maxRadius=0;
      for(const o of objects){const r=Number.isFinite(o.radius)?Math.max(0,o.radius):0;if(!Number.isFinite(o.x)||!Number.isFinite(o.z)||r>128||o.hero||o.studio){this.large.push(o);continue;}this.maxRadius=Math.max(this.maxRadius,r);const k=Math.floor(o.x/cellSize)+','+Math.floor(o.z/cellSize);if(!this.cells.has(k))this.cells.set(k,[]);this.cells.get(k).push(o);}
    }
    candidates(x,z,range){const out=this.large.slice(),d=range+this.maxRadius,s=this.size;for(let a=Math.floor((x-d)/s);a<=Math.floor((x+d)/s);a++)for(let b=Math.floor((z-d)/s);b<=Math.floor((z+d)/s);b++){const list=this.cells.get(a+','+b);if(list)out.push(...list);}return out;}
  }
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  function project(p,r){const dx=r.x2-r.x1,dz=r.z2-r.z1,l=dx*dx+dz*dz,t=Math.max(0,Math.min(1,((p.x-r.x1)*dx+(p.z-r.z1)*dz)/(l||1))),x=r.x1+dx*t,z=r.z1+dz*t;return {x,z,t,distance:Math.hypot(p.x-x,p.z-z)};}
  class MinHeap{constructor(){this.a=[];}push(v){let i=this.a.length;this.a.push(v);while(i){const p=(i-1)>>1;if(this.a[p].cost<=v.cost)break;this.a[i]=this.a[p];i=p;}this.a[i]=v;}pop(){const a=this.a,v=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].cost<a[j].cost)j++;if(a[j].cost>=last.cost)break;a[i]=a[j];i=j;}a[i]=last;}return v;}}
  class Router {
    constructor(world){this.roads=(world.roads||[]).filter(r=>[r.x1,r.z1,r.x2,r.z2].every(n=>Number.isFinite(n)&&Math.abs(n)<=100000)&&Math.hypot(r.x2-r.x1,r.z2-r.z1)<20000&&Math.hypot(r.x2-r.x1,r.z2-r.z1)>(world.fullMap ? .01 : .5)).slice(0,LIMITS.routeRoads);this.nodes=[];this.graph=[];this.parts=[];const keys=new Map(),node=p=>{const key=Math.round(p.x*2)+','+Math.round(p.z*2);if(keys.has(key))return keys.get(key);const id=this.nodes.length;keys.set(key,id);this.nodes.push({x:p.x,z:p.z});this.graph.push([]);return id;};
      // Only connect existing endpoints/T-junctions. Do not invent connections at
      // arbitrary geometric crossings (bridges can cross without a junction).
      const buckets=new Map(),size=128,key=(x,z)=>Math.floor(x/size)+','+Math.floor(z/size);
      this.roads.forEach((r,i)=>{for(const p of [{x:r.x1,z:r.z1},{x:r.x2,z:r.z2}]){const k=key(p.x,p.z);if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push({...p,road:i});}});
      this.roads.forEach((r,i)=>{const splits=[{t:0,x:r.x1,z:r.z1},{t:1,x:r.x2,z:r.z2}];for(let x=Math.floor((Math.min(r.x1,r.x2)-.3)/size);x<=Math.floor((Math.max(r.x1,r.x2)+.3)/size);x++)for(let z=Math.floor((Math.min(r.z1,r.z2)-.3)/size);z<=Math.floor((Math.max(r.z1,r.z2)+.3)/size);z++)for(const p of buckets.get(x+','+z)||[]){if(p.road===i)continue;const q=project(p,r);if(q.distance<=.3&&q.t>.0001&&q.t<.9999)splits.push({...q,x:p.x,z:p.z});}splits.sort((a,b)=>a.t-b.t);const unique=splits.filter((s,k)=>!k||s.t-splits[k-1].t>1e-6);this.parts[i]=[];
        for(let j=1;j<unique.length;j++){const a=unique[j-1],b=unique[j],u=node(a),v=node(b),length=Math.hypot(a.x-b.x,a.z-b.z);if(length<.01||u===v)continue;const edge={road:i,u,v,length,a:a.t,b:b.t};this.parts[i].push(edge);this.graph[u].push({to:v,...edge});this.graph[v].push({to:u,...edge});}
      });
    }
    nearest(p){if(!point(p))return null;let best=null;this.roads.forEach((r,i)=>{const q=project(p,r);if(!best||q.distance<best.distance)best={...q,road:i};});return best;}
    route(start,end,profile='direct',context={}){
      const from=this.nearest(start),dest=this.nearest(end);if(!from||!dest||from.distance>100||dest.distance>250)return {ok:false,reason:'No mapped road approach nearby. Pin and bearing only.'};
      const weight=i=>{const r=this.roads[i],f=context.familiarity?.[r.name]?.distanceM||0,s=context.surfaces?.[r.name]||{},incident=(context.closures||[]).some(c=>c.roadId===Town.roadID(r));return profile==='familiar'?1+1/(1+f/2000):profile==='cautious'?1+(r.surface==='gravel'?.4:0)+(s.ice||0)*4+(s.snow||0)*2+(s.puddle||0)*3+(incident?2:0):1;};
      const connectors=p=>{const edge=this.parts[p.road].find(e=>p.t>=e.a-1e-7&&p.t<=e.b+1e-7);return edge?[{id:edge.u,len:Math.hypot(p.x-this.nodes[edge.u].x,p.z-this.nodes[edge.u].z)},{id:edge.v,len:Math.hypot(p.x-this.nodes[edge.v].x,p.z-this.nodes[edge.v].z)}]:[];};
      const origin=connectors(from),targets=connectors(dest);if(!origin.length||!targets.length)return {ok:false,reason:'Mapped road segments are not connected. Pin and bearing only.'};
      const make=segments=>({ok:true,profile,segments:segments.filter(s=>s.length>.01),distanceM:segments.reduce((n,s)=>n+s.length,0),approachM:dest.distance,destination:{x:dest.x,z:dest.z},visits});
      let visits=0;
      const segment=(a,b,i)=>({a:{x:a.x,z:a.z},b:{x:b.x,z:b.z},road:this.roads[i].name||'Unnamed road',roadId:Town.roadID(this.roads[i]),length:Math.hypot(a.x-b.x,a.z-b.z)});
      if(from.road===dest.road)return make([segment(from,dest,from.road)]);
      const heap=new MinHeap(),cost=new Map(),came=new Map();for(const c of origin){cost.set(c.id,c.len*weight(from.road));came.set(c.id,{prev:null,road:from.road});heap.push({id:c.id,cost:cost.get(c.id)});}
      let chosen=null,best=Infinity;while(heap.a.length&&visits++<LIMITS.routeVisits){const q=heap.pop();if(q.cost!==cost.get(q.id))continue;if(q.cost>best)break;for(const t of targets)if(t.id===q.id){const n=q.cost+t.len*weight(dest.road);if(n<best){best=n;chosen=q.id;}}for(const e of this.graph[q.id]){const n=q.cost+e.length*weight(e.road);if(n<(cost.get(e.to)??Infinity)){cost.set(e.to,n);came.set(e.to,{prev:q.id,road:e.road});heap.push({id:e.to,cost:n});}}}
      if(chosen===null)return {ok:false,reason:'No connected mapped route. Pin and bearing only.',visits};
      const links=[];let id=chosen;while(came.get(id)?.prev!==null){const c=came.get(id);if(!c||links.length>this.nodes.length)return {ok:false,reason:'Route limit reached. Pin and bearing only.'};links.push(segment(this.nodes[c.prev],this.nodes[id],c.road));id=c.prev;}links.reverse();links.unshift(segment(from,this.nodes[id],from.road));links.push(segment(this.nodes[chosen],dest,dest.road));return make(links);
    }
  }
  function routeProgress(route,p){if(!route?.ok||!point(p))return null;let near=null,passed=0;for(let i=0;i<route.segments.length;i++){const s=route.segments[i],q=project(p,{x1:s.a.x,z1:s.a.z,x2:s.b.x,z2:s.b.z});if(!near||q.distance<near.distance)near={...q,index:i,passed:passed+s.length*q.t,road:s.road};passed+=s.length;}if(!near)return {remainingM:0,offRoute:false,instruction:'At the mapped approach'};const next=route.segments.slice(near.index+1).find(s=>s.road!==near.road);return {...near,remainingM:Math.max(0,route.distanceM-near.passed),offRoute:near.distance>45,instruction:next?'Follow '+near.road+' → '+next.road:'Follow '+near.road+' to the mapped approach'};}
  return Object.freeze({LIMITS,prefs,backup,writePair,warnings,SceneIndex,Router,project,routeProgress});
})();

  /* RELEASE_CORE_END */
  function validateSave(raw){
    const defaults={version:1,bestRun:null,settings:{sound:true,autoThrottle:false,weather:'clear',quality:'auto',reducedMotion:false,...driverPreferences()},town:Town.defaults(),climate:MaineWeather.defaults(),journeys:DriveStories.defaults(),echoes:EchoRoads.defaults(),memories:MemoryReplay.defaults(),workshopMemories:WorkshopMemories.defaults(),content:RebornRetainedContent.defaults(),vehicle:defaultVehicle(),roadKnowledge:{},journal:[],serviceHistory:[],stats:{trips:0,totalMiles:0,roadsDiscovered:0,sequence:0}};
    if(!raw||typeof raw!=='object'||raw.version!==1)return defaults;
    const s=raw.settings||{},knowledge=validateRoadKnowledge(raw.roadKnowledge),journal=validateJournal(raw.journal),stats=raw.stats&&typeof raw.stats==='object'?raw.stats:{};
    return {version:1,bestRun:Number.isFinite(raw.bestRun)&&raw.bestRun>0&&raw.bestRun<3600?raw.bestRun:null,settings:{
      sound:typeof s.sound==='boolean'?s.sound:true,autoThrottle:typeof s.autoThrottle==='boolean'?s.autoThrottle:false,
      weather:['clear','rain','night'].includes(s.weather)?s.weather:'clear',quality:['auto','high','low'].includes(s.quality)?s.quality:'auto',reducedMotion:!!s.reducedMotion,...driverPreferences(s)},
      town:Town.sanitize(raw.town),climate:MaineWeather.sanitize(raw.climate,Town.now(Town.sanitize(raw.town)),Town.sanitize(raw.town).seed),journeys:DriveStories.sanitize(raw.journeys),echoes:EchoRoads.sanitize(raw.echoes),memories:MemoryReplay.sanitize(raw.memories),workshopMemories:WorkshopMemories.sanitize(raw.workshopMemories),content:RebornRetainedContent.sanitize(raw.content),vehicle:validateVehicle(raw.vehicle),roadKnowledge:knowledge,journal,serviceHistory:validateServiceHistory(raw.serviceHistory),stats:{trips:Math.floor(finite(stats.trips,journal.filter(x=>x.kind==='drive'||x.kind==='journey').length,0,1e7)),totalMiles:finite(stats.totalMiles,journal.reduce((sum,x)=>sum+x.miles,0),0,1e9),roadsDiscovered:Object.keys(knowledge).length,sequence:Math.floor(finite(stats.sequence,journal.length,0,1e9))}};
  }
  return {VERSION,DT,MODES,ROUTE,clamp,lerp,approach,angle,dist,rng,footprintFrame,footprintAabb,footprintLocal,pointInFootprint,circleFootprintContact,segmentIntersectsFootprint,worldIdentity,SpatialHash,createWorld,createNorthBerwickWorld,roadAt,nearestRoad,surfaceAt,regionAt,createCar,changeMode,stepCar,resolveWorld,damage,nearestNode,findPath,segmentCircle,lineBlocked,Simulation,defaultVehicle,validateSave,Town,MaineWeather,DriveStories,EchoRoads,MemoryReplay,WorkshopMemories,ReleaseUX,SessionSaves};
});

