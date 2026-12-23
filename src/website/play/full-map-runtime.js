/* North Berwick surveyed map integration for 99.5 REBORN.
 * Static, same-origin glTF 2.0 assets; preserves the existing renderer, input,
 * fixed-step horizontal simulation, narrative directors and local save keys.
 * The native GPU pass shares the game's depth buffer and atmosphere.
 */
(function (root) {
  'use strict';
  const VERSION = 'north-berwick-survey-r2-street-fast1';
  /* Windows edition Ultra profile (installed map, larger budgets). Off in the browser, where every value
     below keeps its existing browser number. Read from the renderer so both halves agree. */
  const ULTRA = !!root.RebornRenderer?.ultraProfile?.active;
  const U = (ultra, browser) => (ULTRA ? ultra : browser);
  const ultraFog = root.RebornRenderer?.ultraFog || (a => [a.fogNear, a.fogFar]);
  const LOD_REACH = U(2.2, 1);
  const DEFAULT_MANIFEST = './assets/worlds/north-berwick/full-map/manifest.json';
  const state = { status: 'idle', error: null, manifest: null, base: null, grids: [], detailGrids: [], assets: new Map(), images: new Map(), queued: [], queuedIds: new Set(), active: 0, gridQueued: [], gridQueuedIds: new Set(), gridActive: 0, downloadedBytes: 0, startupBytes: 0, startupAssets: 0, warmAssets: 0, startupStartedAt: 0, readyAt: 0, lastStream: 0, worlds: new WeakSet(), activeRenderer: null, progress: 0 };
  const gpuByRenderer = new WeakMap();
  const identity = () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const finite = values => values.every(Number.isFinite);
  function connectionProfile(){const c=root.navigator?.connection||root.navigator?.mozConnection||root.navigator?.webkitConnection,type=String(c?.effectiveType||'unknown').toLowerCase(),saveData=!!c?.saveData,concurrency=saveData||type.includes('2g')?2:type.includes('3g')?3:6;return{effectiveType:type,saveData,concurrency};}
  const mul = (a,b) => {const m=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)m[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return m;};
  const transformPoint = (m,x,y,z) => [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
  const event = () => {if(typeof root.dispatchEvent==='function'&&typeof root.CustomEvent==='function')root.dispatchEvent(new CustomEvent('reborn-full-map-state',{detail:snapshot()}));};
  function snapshot() {
    const gpu=state.activeRenderer&&gpuByRenderer.get(state.activeRenderer);
    return {schema:'reborn-full-map-runtime-v1',version:VERSION,dataVersion:state.manifest?.version||null,status:state.status,error:state.error,coverage:state.manifest?{terrainAreaKm2:state.manifest.terrain_area_km2,buildings:state.manifest.total_buildings,sourceVersion:state.manifest.source_version}:null,tilesAvailable:state.assets.size,tilesLoaded:[...state.assets.values()].filter(x=>x.cpu).length,tilesRequested:state.active,downloadedBytes:state.downloadedBytes,startup:{assets:state.startupAssets,bytes:state.startupBytes,readyMs:state.readyAt&&state.startupStartedAt?Math.max(0,state.readyAt-state.startupStartedAt):null,warmAssets:state.warmAssets,network:connectionProfile()},streaming:{queued:state.queued.length,active:state.active,gridQueued:state.gridQueued.length,gridActive:state.gridActive},renderedTiles:gpu?.visibleTiles||0,renderedDraws:gpu?.draws||0,shadowDraws:gpu?.shadow?.length||0,reflectionDraws:gpu?.reflection?.length||0,culledOptionalTiles:gpu?.culledTiles||0,gpuTextureCount:gpu?.textures?.size||0,imageCacheBytes:[...state.images.values()].reduce((n,r)=>n+r.bytes,0),gpuBytes:gpu?.bytes||0,terrainReady:state.grids.length>0,heightfieldsLoaded:state.grids.length,coordinateFrame:'existing REBORN X-east/Z-south; surveyed elevations in metres',physics:'existing fixed-step horizontal model; terrain-following presentation and road-deck contact',errors:[...[...state.assets.values()].filter(x=>x.error).map(x=>({id:x.id,error:x.error})),...[...(gpu?.textures?.values()||[])].filter(x=>x.error).map(x=>({id:new URL(x.key).pathname,error:x.error})),...[...(state.detailGrids||[])].filter(x=>x.error).map(x=>({id:x.path,error:x.error}))].slice(0,8)};
  }
  function safeURL(path,base=state.base) {
    const result=new URL(path,base),allowed=new URL(state.base);
    if(result.origin!==allowed.origin||!result.pathname.startsWith(allowed.pathname))throw new Error('Map asset path leaves its static package');
    if(state.manifest?.version)result.searchParams.set('v',state.manifest.version);return result.href;
  }
  async function fetchBounded(url,options={},type='arrayBuffer') {
    let error;for(let attempt=0;attempt<2;attempt++){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);try{const r=await fetch(url,{...options,signal:controller.signal});if(!r.ok){const e=new Error('Map asset unavailable: '+r.status+' '+new URL(url).pathname);e.status=r.status;throw e;}return await r[type]();}catch(e){error=e;if(e.status&&e.status<500&&e.status!==408&&e.status!==429)break;if(attempt===0)await new Promise(resolve=>setTimeout(resolve,350));}finally{clearTimeout(timer);}}throw error;
  }
  async function request(path,type='arrayBuffer',base) {
    const value=await fetchBounded(safeURL(path,base),{cache:'force-cache',credentials:'same-origin'},type);
    if(type==='arrayBuffer')state.downloadedBytes+=value.byteLength;return value;
  }
  async function imageBlob(url){
    let record=state.images.get(url);
    if(record){record.lastUsed=performance.now();return record.promise;}
    record={bytes:0,pending:true,lastUsed:performance.now(),promise:null};
    record.promise=fetchBounded(url,{cache:'force-cache',credentials:'same-origin'},'blob').then(blob=>{
      record.bytes=blob.size;record.pending=false;state.downloadedBytes+=blob.size;return blob;
    }).catch(error=>{if(state.images.get(url)===record)state.images.delete(url);throw error;});
    state.images.set(url,record);return record.promise;
  }
  function pruneImageCache(keep=new Set(),limit=64*1048576,now=performance.now()){
    let bytes=[...state.images.values()].reduce((sum,r)=>sum+r.bytes,0);
    for(const [key,r] of [...state.images].sort((a,b)=>a[1].lastUsed-b[1].lastUsed)){
      if(r.pending||keep.has(key))continue;
      if(bytes<=limit&&now-r.lastUsed<15000)continue;
      state.images.delete(key);bytes-=r.bytes;
    }
    return bytes;
  }
  function matrixForNode(node) {
    if(node.matrix)return new Float32Array(node.matrix);
    const t=node.translation||[0,0,0],s=node.scale||[1,1,1],q=node.rotation||[0,0,0,1],x=q[0],y=q[1],z=q[2],w=q[3];
    return new Float32Array([(1-2*y*y-2*z*z)*s[0],(2*x*y+2*w*z)*s[0],(2*x*z-2*w*y)*s[0],0,(2*x*y-2*w*z)*s[1],(1-2*x*x-2*z*z)*s[1],(2*y*z+2*w*x)*s[1],0,(2*x*z+2*w*y)*s[2],(2*y*z-2*w*x)*s[2],(1-2*x*x-2*y*y)*s[2],0,t[0],t[1],t[2],1]);
  }
  const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
  const types={5120:{bytes:1,Array:Int8Array,get:'getInt8'},5121:{bytes:1,Array:Uint8Array,get:'getUint8'},5122:{bytes:2,Array:Int16Array,get:'getInt16'},5123:{bytes:2,Array:Uint16Array,get:'getUint16'},5125:{bytes:4,Array:Uint32Array,get:'getUint32'},5126:{bytes:4,Array:Float32Array,get:'getFloat32'}};
  function parseGLB(buffer,url) {
    const view=new DataView(buffer);if(buffer.byteLength<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength)throw new Error('Invalid glTF binary');
    let json,binStart=0,binLength=0;
    for(let at=12;at+8<=buffer.byteLength;){const length=view.getUint32(at,true),kind=view.getUint32(at+4,true);at+=8;if(at+length>buffer.byteLength)throw new Error('Truncated glTF chunk');if(kind===0x4e4f534a)json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,at,length)));else if(kind===0x004e4942){binStart=at;binLength=length;}at+=length;}
    if(!json||!binStart)throw new Error('glTF is missing JSON or geometry');
    for(const extension of json.extensionsRequired||[])if(!['KHR_materials_unlit'].includes(extension))throw new Error('Unsupported required glTF extension '+extension);
    const accessor=index=>{
      const a=json.accessors[index],b=json.bufferViews[a?.bufferView],type=types[a?.componentType],size=components[a?.type];
      if(!a||!b||!type||!size||a.sparse||b.buffer!==0)throw new Error('Unsupported or invalid glTF accessor');
      const offset=(b.byteOffset||0)+(a.byteOffset||0),stride=b.byteStride||type.bytes*size,total=(a.count-1)*stride+type.bytes*size;
      if(a.count<0||offset<0||offset+total>binLength)throw new Error('glTF accessor outside buffer');
      let data;if(stride===type.bytes*size&&(binStart+offset)%type.bytes===0)data=new type.Array(buffer,binStart+offset,a.count*size);else{data=new type.Array(a.count*size);for(let i=0;i<a.count;i++)for(let c=0;c<size;c++)data[i*size+c]=view[type.get](binStart+offset+i*stride+c*type.bytes,true);}
      return {data,size,count:a.count,type:a.componentType,normalized:!!a.normalized,min:a.min,max:a.max};
    };
    const draws=[];
    function walk(index,parent,depth=0){if(depth>64)throw new Error('glTF node hierarchy exceeds 64 levels');const node=json.nodes[index];if(!node)return;const model=mul(parent,matrixForNode(node));if(node.mesh!==undefined){for(const p of json.meshes[node.mesh].primitives){if(p.mode!==undefined&&p.mode!==4)continue;const position=accessor(p.attributes.POSITION),normal=p.attributes.NORMAL===undefined?null:accessor(p.attributes.NORMAL),uv=p.attributes.TEXCOORD_0===undefined?null:accessor(p.attributes.TEXCOORD_0),color=p.attributes.COLOR_0===undefined?null:accessor(p.attributes.COLOR_0),indices=p.indices===undefined?null:accessor(p.indices);if(position.size!==3||position.type!==5126)throw new Error('Map POSITION must be float32 VEC3');const count=indices?.count||position.count;if(count%3)throw new Error('Map triangle indices not divisible by three');draws.push({position,normal,uv,color,indices,count,model,material:json.materials?.[p.material]||{},name:node.name||'',extras:node.extras||{}});}}for(const child of node.children||[])walk(child,model,depth+1);}
    const scene=json.scenes?.[json.scene||0];for(const node of scene?.nodes||[])walk(node,identity());
    if(!draws.length)throw new Error('Map tile contains no triangles');
    return {json,buffer,binStart,binLength,url,draws,roadIndex:null};
  }
  function affineFrom(manifest){
    const raw=manifest.game_affine?.forward||manifest.nativeToGame||manifest.coordinateTransform?.nativeToGame||manifest.transform?.nativeToGame||manifest.coordinates?.nativeToGame;
    const a=Array.isArray(raw)?raw:raw?.coefficients;
    if(!a||a.length!==6||!finite(a))throw new Error('Map needs six native-to-game affine coefficients');
    const determinant=a[0]*a[4]-a[1]*a[3];if(Math.abs(determinant)<.5||Math.abs(determinant)>2)throw new Error('Map transform has invalid metric scale');
    return a;
  }
  function nativeToGame(x,z){const q=state.quadratic;if(q){const n=q.normalization,u=(x-n.centerX)/n.scale,v=(z-n.centerZ)/n.scale,t=[1,u,v,u*u,u*v,v*v];return[q.x_coefficients.reduce((s,c,i)=>s+c*t[i],0),q.z_coefficients.reduce((s,c,i)=>s+c*t[i],0)];}const a=state.affine;return a?[a[0]*x+a[1]*z+a[2],a[3]*x+a[4]*z+a[5]]:[x,z];}
  function jacobian(x,z){const q=state.quadratic;if(!q){const a=state.affine;return[a[0],a[1],a[3],a[4]];}const n=q.normalization,u=(x-n.centerX)/n.scale,v=(z-n.centerZ)/n.scale,a=q.x_coefficients,b=q.z_coefficients;return[(a[1]+2*a[3]*u+a[4]*v)/n.scale,(a[2]+a[4]*u+2*a[5]*v)/n.scale,(b[1]+2*b[3]*u+b[4]*v)/n.scale,(b[2]+b[4]*u+2*b[5]*v)/n.scale];}
  function gameToNative(x,z){const a=state.affine;if(!a)return[x,z];const dx=x-a[2],dz=z-a[5],d=a[0]*a[4]-a[1]*a[3];let nx=(dx*a[4]-dz*a[1])/d,nz=(dz*a[0]-dx*a[3])/d;if(state.quadratic)for(let i=0;i<3;i++){const g=nativeToGame(nx,nz),j=jacobian(nx,nz),ex=g[0]-x,ez=g[1]-z,det=j[0]*j[3]-j[1]*j[2];nx-=(ex*j[3]-ez*j[1])/det;nz-=(ez*j[0]-ex*j[2])/det;}return[nx,nz];}
  function boundsOf(t){const b=t.bounds||t.boundsNative||t.bbox;if(Array.isArray(b)&&b.length===6)return b;if(Array.isArray(b)&&b.length===4)return[b[0],-50,b[1],b[2],400,b[3]];if(b&&Number.isFinite(b.minX))return[b.minX,b.minY||0,b.minZ,b.maxX,b.maxY||300,b.maxZ];throw new Error('Tile needs native bounds');}
  function distanceToBounds(x,z,b){return Math.hypot(Math.max(b[0]-x,0,x-b[3]),Math.max(b[2]-z,0,z-b[5]));}
  function normalizeTiles(manifest){
    const list=manifest.assets||manifest.tiles;if(!Array.isArray(list)||!list.length)throw new Error('Map manifest contains no tiles');
    return list.map((raw,i)=>{
      const t={...raw,id:String(raw.id||raw.path||i),path:raw.path||raw.url,layer:raw.layer||raw.kind||'detail',bounds:boundsOf(raw)};
      t.isTerrain=/terrain/i.test(t.layer);
      // Roadside vegetation and decorative street meshes must never become driveable decks.
      t.isRoad=/^(roads?|road[-_]surface|road[-_]deck)$/i.test(t.layer)||raw.roadContact===true;
      t.isWater=/water/i.test(t.layer);t.spacing=Number(t.spacing_m)||16;
      t.groupKey=t.replaceGroup||(t.isTerrain?t.id:null);t.isBase=!!(t.alwaysLoaded||t.base||t.fallback||t.lod==='base');
      const defaultPriority=t.isTerrain?0:t.isRoad?1:/landmark/i.test(t.layer)?1.4:/street-detail/i.test(t.layer)?1.6:/building/i.test(t.layer)?2:/facade/i.test(t.layer)?2.2:/roadside-vegetation/i.test(t.layer)?2.4:t.isWater?3:/rail|street/i.test(t.layer)?4:5;
      t.priority=Number.isFinite(Number(raw.priority))?clamp(Number(raw.priority),-10,20):defaultPriority;
      t.maxDistance=Number.isFinite(Number(raw.maxDistance_m))&&Number(raw.maxDistance_m)>0?Number(raw.maxDistance_m):Infinity;
      t.minDistance=Math.max(0,Number(raw.minDistance_m)||0);
      t.castsShadow=raw.castsShadow!==false&&/building|landmark|vegetation|street-detail|facade/i.test(t.layer);
      t.cpu=null;t.promise=null;t.error=null;t.wanted=false;t.lastUsed=0;return t;
    });
  }
  function frustumPlanes(vp){
    if(!vp||vp.length!==16||!Array.from(vp).every(Number.isFinite))return [];
    const planes=[];
    for(const row of [0,1,2])for(const sign of [-1,1]){
      const p=[vp[3]+sign*vp[row],vp[7]+sign*vp[4+row],vp[11]+sign*vp[8+row],vp[15]+sign*vp[12+row]],length=Math.hypot(p[0],p[1],p[2]);
      if(length>1e-9)planes.push(p.map(x=>x/length));
    }
    return planes;
  }
  function boundsInFrustum(b,planes,margin=24){
    return planes.every(p=>p[0]*(p[0]>=0?b[3]:b[0])+p[1]*(p[1]>=0?b[4]:b[1])+p[2]*(p[2]>=0?b[5]:b[2])+p[3]>=-margin);
  }
  function gameBounds(bounds){
    const points=[];for(const x of [bounds[0],(bounds[0]+bounds[3])*.5,bounds[3]])for(const z of [bounds[2],(bounds[2]+bounds[5])*.5,bounds[5]])points.push(nativeToGame(x,z));
    return [Math.min(...points.map(p=>p[0]))-1,bounds[1],Math.min(...points.map(p=>p[1]))-1,Math.max(...points.map(p=>p[0]))+1,bounds[4],Math.max(...points.map(p=>p[1]))+1];
  }
  function gridDescriptor(raw){const g={...raw};g.path=g.path||g.url;g.width=g.width||g.columns;g.height=g.height||g.rows;g.minX=g.minX??g.originX??g.origin?.[0];g.minZ=g.minZ??g.originZ??g.origin?.[1];g.step=g.step??g.cellSize??g.resolution;g.scale=g.scale??.01;g.offset=g.offset??0;g.nodata=g.nodata??65535;if(!g.path||!finite([g.width,g.height,g.minX,g.minZ,g.step,g.scale,g.offset])||g.width<2||g.height<2||g.step<=0)throw new Error('Invalid terrain heightfield descriptor');return g;}
  async function loadGrid(raw){const g=gridDescriptor(raw),bytes=await request(g.path);if(bytes.byteLength!==g.width*g.height*2)throw new Error('Terrain heightfield dimensions do not match bytes');g.data=new Uint16Array(bytes);return g;}
  function sampleGrid(g,x,z){const fx=(x-g.minX)/g.step,fz=(z-g.minZ)/g.step;if(fx<0||fz<0||fx>g.width-1||fz>g.height-1)return null;const ix=Math.min(g.width-2,Math.floor(fx)),iz=Math.min(g.height-2,Math.floor(fz)),tx=fx-ix,tz=fz-iz,ids=[iz*g.width+ix,iz*g.width+ix+1,(iz+1)*g.width+ix,(iz+1)*g.width+ix+1],weights=[(1-tx)*(1-tz),tx*(1-tz),(1-tx)*tz,tx*tz];let sum=0,w=0;for(let i=0;i<4;i++){const v=g.data[ids[i]];if(v!==g.nodata){sum+=(v*g.scale+g.offset)*weights[i];w+=weights[i];}}return w>1e-9?sum/w:null;}
  function nearestGridEdge(g,x,z){const fx=(x-g.minX)/g.step,fz=(z-g.minZ)/g.step,radius=Math.min(6,48/g.step);if(fx<-radius||fz<-radius||fx>g.width-1+radius||fz>g.height-1+radius)return null;const cx=Math.round(fx),cz=Math.round(fz);let bestDistance=radius*radius,best=null;for(let iz=Math.max(0,cz-6);iz<=Math.min(g.height-1,cz+6);iz++)for(let ix=Math.max(0,cx-6);ix<=Math.min(g.width-1,cx+6);ix++){const distance=(ix-fx)**2+(iz-fz)**2;if(distance>bestDistance)continue;const value=g.data[iz*g.width+ix];if(value===g.nodata)continue;bestDistance=distance;best=value*g.scale+g.offset;}return best;}
  function buildRoadIndex(cpu){const cells=new Map(),cell=24,triangles=[];for(const d of cpu.draws){if(/marking|stripe|rail/i.test(d.material.name||d.name))continue;const p=d.position.data,ids=d.indices?.data;for(let i=0;i<d.count;i+=3){const out=[];for(let k=0;k<3;k++){const n=(ids?ids[i+k]:i+k)*3;out.push(...transformPoint(d.model,p[n],p[n+1],p[n+2]));}const minX=Math.min(out[0],out[3],out[6]),maxX=Math.max(out[0],out[3],out[6]),minZ=Math.min(out[2],out[5],out[8]),maxZ=Math.max(out[2],out[5],out[8]);if(maxX-minX>250||maxZ-minZ>250)continue;const idx=triangles.length;triangles.push(out);for(let x=Math.floor(minX/cell);x<=Math.floor(maxX/cell);x++)for(let z=Math.floor(minZ/cell);z<=Math.floor(maxZ/cell);z++){const key=x+','+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(idx);}}}return{cells,triangles,cell};}
  function roadHeightNative(x,z){let best=null;for(const t of state.assets.values()){if(!t.isRoad||!t.cpu||distanceToBounds(x,z,t.bounds)>1)continue;const idx=t.cpu.roadIndex||(t.cpu.roadIndex=buildRoadIndex(t.cpu)),ids=idx.cells.get(Math.floor(x/idx.cell)+','+Math.floor(z/idx.cell));for(const i of ids||[]){const q=idx.triangles[i],den=(q[5]-q[8])*(q[0]-q[6])+(q[6]-q[3])*(q[2]-q[8]);if(Math.abs(den)<1e-9)continue;const a=((q[5]-q[8])*(x-q[6])+(q[6]-q[3])*(z-q[8]))/den,b=((q[8]-q[2])*(x-q[6])+(q[0]-q[6])*(z-q[8]))/den,c=1-a-b;if(a>=-.002&&b>=-.002&&c>=-.002){const y=a*q[1]+b*q[4]+c*q[7];if(best===null||y>best)best=y;}}}return best;}
  function bridgeHeightNative(x,z){let best=null;for(const bridge of state.bridges||[]){const points=bridge.centerline_native_xzy;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1],len2=dx*dx+dz*dz;if(len2<.0001)continue;const t=((x-a[0])*dx+(z-a[1])*dz)/len2;if(t<0||t>1)continue;if(Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)>bridge.width_m*.5)continue;const y=a[2]+t*(b[2]-a[2]);if(best===null||y>best)best=y;}}return best;}
  function heightAt(x,z,roads=true){if(state.status!=='ready')return 0;const n=gameToNative(x,z);if(roads){const road=roadHeightNative(n[0],n[1]),bridge=bridgeHeightNative(n[0],n[1]),y=road===null?bridge:bridge===null?road:Math.max(road,bridge);if(Number.isFinite(y))return y-.12;}for(const g of state.grids){const y=sampleGrid(g,n[0],n[1]);if(y!==null)return y;}for(const g of state.grids.filter(grid=>grid.step>=8).concat(state.grids.filter(grid=>grid.step<8))){const y=nearestGridEdge(g,n[0],n[1]);if(y!==null)return y;}return 0;}
  async function loadAsset(t){if(t.cpu)return t.cpu;if(t.promise)return t.promise;t.promise=(async()=>{const url=safeURL(t.path),bytes=await request(t.path),cpu=parseGLB(bytes,url);t.cpu=cpu;t.error=null;t.lastUsed=performance.now();return cpu;})().catch(error=>{t.error=String(error.message||error);throw error;}).finally(()=>{t.promise=null;});return t.promise;}
  function markWorld(world){const previous=world.fullMap&&typeof world.fullMap==='object'?world.fullMap:{};world.fullMap={...previous,version:state.manifest?.version||previous.version};if(state.manifest?.street_detail)world.fullMap.streetDetail=state.manifest.street_detail;state.worlds.add(world);return world;}
  function gridDistance(g,x,z){return Math.hypot(Math.max(g.minX-x,0,x-(g.minX+(g.width-1)*g.step)),Math.max(g.minZ-z,0,z-(g.minZ+(g.height-1)*g.step)));}
  function startupPlan(nativeSpawn){
    const all=[...state.assets.values()];for(const t of all)t.distance=distanceToBounds(nativeSpawn[0],nativeSpawn[1],t.bounds);
    const terrain=(group,spacing,radius,limit)=>all.filter(t=>t.isTerrain&&t.group===group&&t.spacing===spacing&&t.distance<radius).sort((a,b)=>a.distance-b.distance||a.priority-b.priority).slice(0,limit);
    const roads=all.filter(t=>t.isRoad&&t.distance<260).sort((a,b)=>a.distance-b.distance||a.priority-b.priority||Number(a.bytes||0)-Number(b.bytes||0)).slice(0,2);
    const critical=[...terrain('downtown',8,620,12),...terrain('region',16,900,6),...roads];
    if(!critical.some(t=>t.isTerrain)){const fallback=all.filter(t=>t.isTerrain).sort((a,b)=>a.distance-b.distance||b.spacing-a.spacing)[0];if(fallback)critical.push(fallback);}
    const ids=new Set(critical.map(t=>t.id));
    const warm=all.filter(t=>!ids.has(t.id)&&t.distance<520&&(t.isRoad||t.isTerrain||/building|landmark|street-environment|facade-detail|street-vegetation/i.test(t.layer))).sort((a,b)=>Number(!a.inView)-Number(!b.inView)||a.distance-b.distance||a.priority-b.priority).slice(0,48);
    return{critical:[...new Map(critical.map(t=>[t.id,t])).values()],warm};
  }
  function enqueueAssets(tiles,kind='stream'){
    const kindRank=kind==='startup'?0:kind==='stream'?1:2;
    for(const t of tiles){
      if(!t||t.cpu||t.promise||t.error)continue;
      const rank=kindRank*1e7+(t.inView?0:1e6)+Math.floor(Number(t.distance||0))*100+Number(t.priority||0);
      if(state.queuedIds.has(t.id)){if(kind==='stream'&&t.queueKind==='warm'){t.queueKind=kind;t.queueRank=rank;}continue;}
      t.queueKind=kind;t.queueRank=rank;state.queued.push(t);state.queuedIds.add(t.id);
    }
    state.queued.sort((a,b)=>a.queueRank-b.queueRank);pump();
  }
  function pumpGrids(){const limit=connectionProfile().saveData?1:2;while(state.gridActive<limit&&state.gridQueued.length){const g=state.gridQueued.shift();state.gridQueuedIds.delete(g.path);if(g.loaded||g.promise||g.error)continue;state.gridActive++;g.promise=loadGrid(g).then(loaded=>{g.loaded=loaded;state.grids.push(loaded);state.grids.sort((a,b)=>a.step-b.step);}).catch(error=>{g.error=String(error.message||error);event();}).finally(()=>{g.promise=null;state.gridActive--;pumpGrids();});}}
  async function prepare(world,manifestURL=DEFAULT_MANIFEST){
    if(!world?.northBerwick)return world;
    if(state.status==='ready')return markWorld(world);
    if(!state.preparing){state.preparing=(async()=>{
      state.status='loading';state.error=null;state.startupStartedAt=performance.now();state.startupBytes=0;state.startupAssets=0;state.warmAssets=0;event();
      const fullURL=new URL(manifestURL,document.baseURI);state.manifest=await fetchBounded(fullURL,{cache:'no-cache',credentials:'same-origin'},'json');state.base=new URL('.',fullURL).href;state.affine=affineFrom(state.manifest);state.quadratic=state.manifest.game_projection?.type==='quadratic'?state.manifest.game_projection:null;
      state.bridges=state.manifest.bridge_decks?(await request(state.manifest.bridge_decks,'json')).bridges:[];for(const bridge of state.bridges)if(!Array.isArray(bridge.centerline_native_xzy)||!Number.isFinite(bridge.width_m)||bridge.centerline_native_xzy.some(p=>p.length!==3||!finite(p)))throw new Error('Invalid bridge deck contact data');
      state.assets.clear();for(const tile of normalizeTiles(state.manifest))state.assets.set(tile.id,tile);
      const raw=state.manifest.heightfields||state.manifest.heightFields,coarse=raw?.region16m||raw?.region8m;if(!coarse)throw new Error('Map has no coarse terrain heights');
      state.grids=[await loadGrid(coarse)];state.grids.sort((a,b)=>a.step-b.step);
      state.detailGrids=[raw?.region8m,...(raw?.detail4m||[]),...(raw?.downtown?.lod1_2m||[]),...(raw?.downtown?.lod0_0_5m||[])].filter(item=>item&&item.path!==coarse.path).map(gridDescriptor);
      state.gridQueued=[];state.gridQueuedIds.clear();state.gridActive=0;
      const spawn=gameToNative(world.spawn.x,world.spawn.z),plan=startupPlan(spawn);state.startupAssets=plan.critical.length;state.warmAssets=plan.warm.length;
      const before=state.downloadedBytes,concurrency=U(8,Math.max(2,Math.min(4,connectionProfile().concurrency)));for(let i=0;i<plan.critical.length;i+=concurrency)await Promise.all(plan.critical.slice(i,i+concurrency).map(loadAsset));state.startupBytes=state.downloadedBytes-before;
      state.status='ready';state.progress=1;state.readyAt=performance.now();event();setTimeout(()=>enqueueAssets(plan.warm,'warm'),600);return true;
    })().catch(error=>{state.status='failed';state.error=String(error.message||error);event();throw error;}).finally(()=>{state.preparing=null;});}
    await state.preparing;return markWorld(world);
  }
  function tierFor(renderer,mode=renderer.gpuMode){return renderer.mobileRenderer||renderer.low||['lean','recovery','protect'].includes(mode)?'low':(renderer.settings?.quality==='high'||(ULTRA&&renderer.settings?.quality!=='low'))&&mode==='quality'?'high':'balanced';}
  function mapPolicy(renderer,mode=renderer.gpuMode){const tier=tierFor(renderer,mode);return tier==='high'?{tier,textureLimit:U(8192,4096),gpuBudget:U(1536,224)*1048576,drawBudget:U(1200,340),cpuBudget:U(2048e6,240e6)}:tier==='balanced'?{tier,textureLimit:3072,gpuBudget:144*1048576,drawBudget:260,cpuBudget:160e6}:{tier,textureLimit:1536,gpuBudget:56*1048576,drawBudget:180,cpuBudget:80e6};}
  function distanceVariant(variants,distance){
    const ordered=[...variants].sort((a,b)=>b.minDistance-a.minDistance||a.maxDistance-b.maxDistance);
    const desired=ordered.find(t=>distance>=t.minDistance&&distance<t.maxDistance);
    if(!desired)return {desired:null,available:null};
    const gap=t=>Math.max(t.minDistance-distance,0,distance-t.maxDistance);
    const available=desired.cpu?desired:ordered.filter(t=>t.cpu).sort((a,b)=>gap(a)-gap(b)||a.priority-b.priority)[0]||null;
    return {desired,available};
  }
  function select(renderer){
    const anchor=renderer.car||{x:renderer.eye?.[0]||0,z:renderer.eye?.[2]||0},n=gameToNative(anchor.x,anchor.z),tier=tierFor(renderer),radius=tier==='low'?450:tier==='high'?U(2600,1250):850,groups=new Map(),detailGroups=new Map(),tiles=[],visible=[],casters=[],reflections=[],planes=frustumPlanes(renderer.vp);
    const include=(t,display=true)=>{t.wanted=true;tiles.push(t);if(!display||!t.cpu)return;if(t.inView)visible.push(t);if(t.castsShadow&&t.distance<U(300,110))casters.push(t);if(tier==='high'&&t.distance<U(520,260)&&!t.isWater)reflections.push(t);};
    for(const t of state.assets.values()){
      t.distance=distanceToBounds(n[0],n[1],t.bounds);t.wanted=false;t.gameBounds=t.gameBounds||gameBounds(t.bounds);t.inView=boundsInFrustum(t.gameBounds,planes,36);
      if(t.isTerrain){if(!groups.has(t.groupKey))groups.set(t.groupKey,[]);groups.get(t.groupKey).push(t);continue;}
      if(t.groupKey){if(!detailGroups.has(t.groupKey))detailGroups.set(t.groupKey,[]);detailGroups.get(t.groupKey).push(t);continue;}
      if((t.distance>=Math.min(radius,t.maxDistance)||t.distance<t.minDistance)&&!t.isBase)continue;
      if(t.inView||t.distance<140||t.isBase)include(t);
    }
    for(const variants of detailGroups.values()){
      const distance=Math.min(...variants.map(t=>t.distance));if(distance>=radius||(!variants.some(t=>t.inView)&&distance>=140))continue;
      const {desired,available}=distanceVariant(variants,distance/LOD_REACH);if(!desired)continue;
      include(desired,desired===available);if(available&&available!==desired)include(available);
    }
    for(const variants of groups.values()){
      variants.sort((a,b)=>a.spacing-b.spacing);const distance=Math.min(...variants.map(t=>t.distance)),isCore=variants[0].group==='downtown';if(distance>radius+650&&!variants.some(t=>t.isBase))continue;
      const target=isCore?(tier==='high'&&distance<U(380,130)?.5:(tier==='low'?distance<220:distance<U(1100,550))?2:8):((tier==='high'&&distance<U(3200,1400))||(tier==='balanced'&&distance<700)?4:16);
      const desired=variants.find(t=>t.spacing>=target)||variants[variants.length-1],coarse=variants[variants.length-1];desired.wanted=true;tiles.push(desired);
      if(!desired.cpu&&desired!==coarse){coarse.wanted=true;tiles.push(coarse);}
      const available=variants.filter(t=>t.cpu).sort((a,b)=>Math.abs(a.spacing-target)-Math.abs(b.spacing-target));if(available.length){available[0].wanted=true;if(available[0].inView)visible.push(available[0]);}
    }
    const rank=(a,b)=>(a.isBase?-1:0)-(b.isBase?-1:0)||Math.floor(a.distance/180)-Math.floor(b.distance/180)||a.priority-b.priority||a.distance-b.distance||b.spacing-a.spacing;
    tiles.sort(rank);visible.sort(rank);casters.sort(rank);reflections.sort(rank);return{tiles,visible,casters,reflections,tier,radius,n};
  }
  function scheduleGrids(selected){const n=selected.n,candidates=[];for(const g of state.detailGrids||[]){const distance=gridDistance(g,n[0],n[1]),wanted=g.step<1?selected.tier==='high'&&distance<U(420,160):g.step<=2?distance<U(1100,360):g.step<=4?distance<U(1600,520):distance<U(2600,700);g.distance=distance;if(wanted&&!g.loaded&&!g.promise&&!g.error&&!state.gridQueuedIds.has(g.path))candidates.push(g);if(g.loaded&&distance>4000){state.grids=state.grids.filter(item=>item!==g.loaded);g.loaded=null;}}candidates.sort((a,b)=>a.distance-b.distance||b.step-a.step);for(const g of candidates){state.gridQueued.push(g);state.gridQueuedIds.add(g.path);}pumpGrids();}
  function schedule(renderer){if(state.status!=='ready'||!renderer.world?.fullMap||renderer.presentation==='studio')return;const now=performance.now();if(now-state.lastStream<250)return;state.lastStream=now;const selected=select(renderer);enqueueAssets(selected.tiles,'stream');scheduleGrids(selected);const maxBytes=mapPolicy(renderer).cpuBudget;let bytes=[...state.assets.values()].reduce((sum,t)=>sum+(t.cpu?.buffer.byteLength||0),0);if(bytes>maxBytes){const release=[...state.assets.values()].filter(t=>t.cpu&&!t.wanted&&!t.isBase).sort((a,b)=>a.lastUsed-b.lastUsed);for(const t of release){bytes-=t.cpu.buffer.byteLength;t.cpu=null;const gpu=gpuByRenderer.get(renderer);if(gpu?.tiles.has(t.id)){disposeTile(renderer.gl,gpu.tiles.get(t.id));gpu.tiles.delete(t.id);}if(bytes<maxBytes*.8)break;}}}
  function pump(){const limit=U(12,connectionProfile().concurrency);while(state.active<limit&&state.queued.length){const t=state.queued[0];if(t.queueKind==='warm'&&state.active>=Math.min(2,limit))break;state.queued.shift();state.queuedIds.delete(t.id);if(t.cpu||t.promise||t.error)continue;if(t.queueKind==='stream'&&!t.wanted&&!t.isBase)continue;state.active++;loadAsset(t).catch(()=>event()).finally(()=>{state.active--;pump();});}}
  const MATERIAL_ROLES=Object.freeze({standard:0,asphalt:1,concrete:2,brick:3,clapboard:4,shingle:5,glass:6,metal:7,grass:8,bark:9,foliage:10,wood:11,paint:12,water:13,gravel:14,terrain:15});
  function materialProfile(material={},layer='',extras={}){
    const pbr=material.pbrMetallicRoughness||{},name=String(material.name||'').toLowerCase();
    let role=String(material.extras?.rebornMaterial||extras.rebornMaterial||'').toLowerCase();
    if(!Object.hasOwn(MATERIAL_ROLES,role)){
      role=/terrain/.test(layer)?'terrain':/water/.test(layer)?'water':
        /asphalt|tarmac/.test(name)?'asphalt':/concrete|walk|curb|foundation|bridge_deck|platform/.test(name)?'concrete':
        /brick|masonry/.test(name)?'brick':/clapboard|siding/.test(name)?'clapboard':/roof|shingle/.test(name)?'shingle':
        /glass|window.*pane|lens/.test(name)?'glass':/steel|metal|rail_generic|railings|gutter/.test(name)?'metal':
        /grass|lawn|verge/.test(name)?'grass':/bark|trunk|branch/.test(name)?'bark':/canopy|foliage|leav|hedge|shrub/.test(name)?'foliage':
        /wood|timber|sleepers|fence/.test(name)?'wood':/marking|stripe|paint|trim/.test(name)?'paint':/gravel|ballast|path|soil/.test(name)?'gravel':'standard';
      if(/procedural wall finish/.test(name))role=['clapboard','clapboard','brick','clapboard','brick','paint'][(Math.max(1,Number(name.match(/\d+/)?.[0])||1)-1)%6];
    }
    const fallbackRough={glass:.18,metal:.4,water:.2,asphalt:.9,paint:.65,foliage:.88};
    return {role,roleId:MATERIAL_ROLES[role],rough:clamp(pbr.roughnessFactor??fallbackRough[role]??.85,.055,1),metal:clamp(pbr.metallicFactor??(role==='metal'?.65:0),0,1),
      color:pbr.baseColorFactor||[1,1,1,1],emissive:material.emissiveFactor||[0,0,0],unlit:!!material.extensions?.KHR_materials_unlit,
      alphaMode:material.alphaMode==='MASK'?1:material.alphaMode==='BLEND'?2:0,alphaCutoff:material.alphaMode==='MASK'?(material.alphaCutoff??.5):.01,
      normalScale:material.normalTexture?.scale??1,occlusionStrength:material.occlusionTexture?.strength??1};
  }
  const VS=`#version 300 es
  precision highp float;layout(location=0)in vec3 aPosition;layout(location=1)in vec3 aNormal;layout(location=2)in vec2 aUV;layout(location=3)in vec4 aColor;
  uniform mat4 uVP;uniform mat4 uModel;uniform mat4 uLightVP;uniform vec3 uNorm;uniform vec3 uGX0;uniform vec3 uGX1;uniform vec3 uGZ0;uniform vec3 uGZ1;out vec3 vWorld;out vec3 vNormal;out vec2 vUV;out vec4 vColor;out vec4 vShadow;
  void main(){vec4 native=uModel*vec4(aPosition,1.);float u=(native.x-uNorm.x)/uNorm.z,v=(native.z-uNorm.y)/uNorm.z;vec3 t0=vec3(1.,u,v),t1=vec3(u*u,u*v,v*v);vec4 w=vec4(dot(t0,uGX0)+dot(t1,uGX1),native.y,dot(t0,uGZ0)+dot(t1,uGZ1),1.);float xx=(uGX0.y+2.*uGX1.x*u+uGX1.y*v)/uNorm.z,xz=(uGX0.z+uGX1.y*u+2.*uGX1.z*v)/uNorm.z,zx=(uGZ0.y+2.*uGZ1.x*u+uGZ1.y*v)/uNorm.z,zz=(uGZ0.z+uGZ1.y*u+2.*uGZ1.z*v)/uNorm.z;mat3 jac=mat3(xx,0.,zx,0.,1.,0.,xz,0.,zz);vWorld=w.xyz;vNormal=normalize(transpose(inverse(jac*mat3(uModel)))*aNormal);vUV=aUV;vColor=aColor;vShadow=uLightVP*w;gl_Position=uVP*w;}`;
  const FS=`#version 300 es
  precision highp float;in vec3 vWorld;in vec3 vNormal;in vec2 vUV;in vec4 vColor;in vec4 vShadow;out vec4 frag;
  uniform sampler2D uTexture;uniform sampler2D uNormalTexture;uniform sampler2D uPbrTexture;uniform sampler2D uOcclusionTexture;uniform sampler2D uEmissiveTexture;uniform sampler2D uShadow;uniform sampler2D uReflection;
  uniform int uTextured;uniform int uNormalOn;uniform int uPbrOn;uniform int uOcclusionOn;uniform int uEmissiveOn;uniform int uShadowOn;uniform int uReflectionOn;uniform int uMirrorPass;uniform int uRole;uniform int uTier;uniform int uUnlit;uniform int uAlphaMode;
  uniform vec4 uBase;uniform vec3 uEmissive;uniform vec3 uEye;uniform vec3 uFog;uniform vec3 uSun;uniform vec3 uSunColor;uniform vec3 uAmbientSky;uniform vec3 uAmbientGround;uniform float uSunIntensity;uniform float uFogNear;uniform float uFogFar;uniform float uNight;uniform float uRain;uniform float uSnow;uniform float uTime;uniform float uRough;uniform float uMetal;uniform float uNormalScale;uniform float uOcclusionStrength;uniform float uAlphaCutoff;uniform float uBaseHeight;uniform float uReflectionHeight;uniform vec2 uSize;uniform vec3 uCar;uniform vec2 uForward;uniform float uHeadlight;uniform vec3 uLights[4];uniform vec3 uLightColors[4];uniform int uLightCount;
  const float PI=3.14159265359;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
  float grain(vec2 p,float scale){vec2 q=p*scale;return mix(.5,noise(q),1.-smoothstep(.28,1.4,length(fwidth(q))));}
  float seam(float x,float size,float width){float edge=min(fract(x/size),1.-fract(x/size))*size;return 1.-smoothstep(width,width+max(fwidth(x)*1.1,.002),edge);}
  vec3 fresnel(float c,vec3 f0){return f0+(1.-f0)*pow(1.-clamp(c,0.,1.),5.);}
  vec3 brdf(vec3 n,vec3 view,vec3 l,vec3 base,float rough,float metal){vec3 h=normalize(l+view);float nl=max(dot(n,l),0.),nv=max(dot(n,view),.001),nh=max(dot(n,h),0.),vh=max(dot(view,h),0.);float a=max(.035,rough*rough),a2=a*a,dn=nh*nh*(a2-1.)+1.,d=a2/max(PI*dn*dn,.0001),k=(rough+1.)*(rough+1.)/8.;float g=(nl/(nl*(1.-k)+k))*(nv/(nv*(1.-k)+k));vec3 f=fresnel(vh,mix(vec3(.04),base,metal));return ((1.-f)*(1.-metal)*base/PI+d*g*f/max(4.*nv*nl,.001))*nl;}
  float shadow(vec3 n){if(uShadowOn==0)return 1.;vec3 p=vShadow.xyz/max(vShadow.w,.0001)*.5+.5;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.||p.z<0.)return 1.;float bias=max(.0011*(1.-dot(n,normalize(uSun))),.00045);float sum=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)sum+=step(p.z-bias,texture(uShadow,p.xy+vec2(float(x),float(y))/${ULTRA?'4096.':'1024.'}).r);return .18+.82*sum/9.;}
  vec3 mappedNormal(vec3 n){vec3 dp1=dFdx(vWorld),dp2=dFdy(vWorld);vec2 duv1=dFdx(vUV),duv2=dFdy(vUV);vec3 t=cross(dp2,n)*duv1.x+cross(n,dp1)*duv2.x,b=cross(dp2,n)*duv1.y+cross(n,dp1)*duv2.y;float scale=max(dot(t,t),dot(b,b));if(scale<1e-12)return n;vec3 sampleN=texture(uNormalTexture,vUV).xyz*2.-1.;sampleN.xy*=uNormalScale;return normalize(mat3(t*inversesqrt(scale),b*inversesqrt(scale),n)*sampleN);}
  void main(){
    if(uMirrorPass==1&&vWorld.y<uReflectionHeight)discard;
    vec4 color=uBase*vColor;if(uTextured==1)color*=texture(uTexture,vUV);if(uAlphaMode!=0&&color.a<uAlphaCutoff)discard;
    vec3 base=max(color.rgb,vec3(0.)),n=normalize(vNormal);if(gl_FrontFacing!=(uMirrorPass==0))n=-n;if(uNormalOn==1)n=mappedNormal(n);
    vec3 view=normalize(uEye-vWorld),sun=normalize(uSun);float rough=uRough,metal=uMetal,ao=1.;
    if(uPbrOn==1){vec4 mr=texture(uPbrTexture,vUV);rough*=mr.g;metal*=mr.b;}if(uOcclusionOn==1)ao=mix(1.,texture(uOcclusionTexture,vUV).r,uOcclusionStrength);
    vec2 plane=abs(n.y)>.65?vWorld.xz:(abs(n.x)>.55?vWorld.zy:vWorld.xy);float fine=uTier>0?grain(plane,48.):.5,puddle=0.;
    if(uRole==1){
      float roadPatch=noise(vWorld.xz*.19)*.72+noise(vWorld.xz*.047)*.28;puddle=smoothstep(.53,.80,roadPatch)*uRain;
      base*=.43+fine*.22;rough=mix(max(rough,.78),.12,puddle);metal=min(metal,.04);
      if(uTier>0){vec2 grit=vec2(grain(vWorld.xz,27.),grain(vWorld.zx+5.,27.))-.5;n=normalize(n+vec3(grit.x,0.,grit.y)*mix(.12,.025,puddle));}
    }else if(uRole==2){float joint=max(seam(plane.x,1.65,.009),seam(plane.y,1.65,.009));base*=(.86+fine*.12)*(1.-joint*.19);rough=max(rough,.74);
    }else if(uRole==3){float row=floor(plane.y/.075);float mortar=max(seam(plane.x+mod(row,2.)*.1075,.215,.004),seam(plane.y,.075,.004));float brickDetail=1.-smoothstep(.018,.075,max(fwidth(plane.x),fwidth(plane.y)));float variation=mix(.88,.78+hash(vec2(floor((plane.x+mod(row,2.)*.1075)/.215),row))*.20,brickDetail);base=mix(base*variation,base*.58,mortar);rough=max(rough,.78);if(uTier>0)n=normalize(n+vec3(0.,(fine-.5)*.055,0.));
    }else if(uRole==4){float board=fract(plane.y/.165),line=seam(plane.y,.165,.006);base*=(.84+grain(vec2(plane.x,plane.y*.12),12.)*.12)*(1.-line*.25);if(uTier>0)n=normalize(n+vec3(0.,(board-.5)*.085,0.));rough=max(rough,.65);
    }else if(uRole==5){float row=floor(plane.y/.19),line=max(seam(plane.y,.19,.006),seam(plane.x+mod(row,2.)*.16,.32,.004));base*=(.84+fine*.13)*(1.-line*.18);rough=max(rough,.77);
    }else if(uRole==6){base*=.45;rough=clamp(rough,.07,.32);metal=0.;
    }else if(uRole==7){base*=.88+fine*.12;
    }else if(uRole==8){base*=.70+grain(vWorld.xz,.8)*.25+fine*.08;rough=.96;if(uTier>0)n=normalize(n+vec3((fine-.5)*.16,0.,(grain(vWorld.zx+4.,23.)-.5)*.16));
    }else if(uRole==9){float furrow=grain(vec2(plane.x*7.,plane.y*.25),9.);base*=.62+furrow*.39;rough=.93;
    }else if(uRole==10){base*=.76+grain(plane,2.8)*.24;rough=.90;ao*=.80+.20*max(n.y,0.);if(uTier>0){vec3 micro=vec3(grain(vWorld.xy,7.),grain(vWorld.yz+3.,7.),grain(vWorld.zx+5.,7.))-.5;n=normalize(n+micro*.13);}
    }else if(uRole==11){float fibers=grain(vec2(plane.x*.20,plane.y*4.),9.);base*=.75+fibers*.24;rough=max(rough,.68);
    }else if(uRole==12){base*=.94+fine*.06;
    }else if(uRole==13){float wave=sin(vWorld.x*.23+uTime*.65)*cos(vWorld.z*.18-uTime*.45);n=normalize(n+vec3(wave*.055,0.,sin(vWorld.z*.37+uTime*.5)*.045));rough=clamp(rough,.08,.28);puddle=1.;
    }else if(uRole==14){base*=.67+grain(vWorld.xz,9.)*.29;rough=.97;
    }else if(uRole==15&&uTier>0){float green=smoothstep(.005,.06,base.g-max(base.r,base.b));base*=mix(.96,.82+grain(vWorld.xz,12.)*.20,green);rough=.97;}
    float top=smoothstep(.35,.85,n.y),snow=uSnow*top*(uRole==6?0.:.86);base=mix(base,vec3(.70,.77,.80),snow);base*=1.-uRain*.11*top*(1.-snow);rough=mix(rough,.96,snow);
    rough=clamp(max(rough,sqrt(clamp(dot(fwidth(n),fwidth(n))*.25,0.,.16))),.055,1.);metal=clamp(metal,0.,1.);
    if(uRole==3||uRole==4||uRole==11)ao*=mix(.72,1.,smoothstep(0.,1.25,vWorld.y-uBaseHeight));
    vec3 ambient=mix(uAmbientGround,uAmbientSky,n.y*.5+.5);vec3 lit=base*ambient*(.70+.30*max(n.y,0.))*(1.-metal*.65)*ao;
    lit+=brdf(n,view,sun,base,rough,metal)*uSunColor*uSunIntensity*shadow(n)*2.2;
    for(int i=0;i<4;i++){if(i>=uLightCount||(uTier==0&&i>=1))break;vec3 delta=uLights[i]-vWorld;float dd=dot(delta,delta);lit+=brdf(n,view,delta*inversesqrt(max(dd,.001)),base,rough,metal)*uLightColors[i]*(.28+.72*uNight)/(1.+dd*.045);}
    vec3 reflection=reflect(-view,n),environment=mix(uAmbientGround*.55,uAmbientSky*1.35,smoothstep(-.12,.65,reflection.y));vec3 f=fresnel(max(dot(n,view),0.),mix(vec3(.04),base,metal));
    lit+=environment*f*(1.-rough*.72)*(uRole==6?1.25:.65);
    if(uRole==10)lit+=base*uSunColor*uSunIntensity*.055*max(dot(-n,sun),0.);
    vec3 forward=vec3(uForward.x,0.,uForward.y),right=vec3(-uForward.y,0.,uForward.x);
    for(int i=0;i<2;i++){vec3 source=uCar+forward*2.12+right*(i==0?-.56:.56)+vec3(0.,.75,0.);vec3 delta=vWorld-source;float len=length(delta);vec3 direction=delta/max(len,.001);float beam=smoothstep(.80,.977,dot(direction,normalize(forward+vec3(0.,-.065,0.))))*(1.-smoothstep(9.,72.,len));lit+=brdf(n,view,-direction,base,rough,metal)*vec3(8.2,9.7,13.)*beam*uHeadlight/(1.+len*len*.023);}
    if(uRole==1||uRole==2||uRole==14||uRole==15){vec2 local=vec2(dot(vWorld-uCar,right),dot(vWorld-uCar,forward));float contact=exp(-pow(local.x/1.07,4.)-pow(local.y/2.12,4.));lit*=1.-contact*.54;}
    if(uReflectionOn==1&&uMirrorPass==0&&(uRole==13||(uRole==1&&uRain>.02))){vec2 uv=gl_FragCoord.xy/uSize;vec2 shift=(vec2(noise(vWorld.xz*2.),noise(vWorld.zx*2.+7.))-.5)*mix(.003,.0006,puddle);vec3 reflected=textureLod(uReflection,clamp(uv+shift,vec2(.002),vec2(.998)),mix(2.8,.7,puddle)).rgb;float strength=(uRole==13?.68:uRain*mix(.15,.67,puddle))*(.06+.85*pow(1.-max(dot(n,view),0.),5.));lit=mix(lit,reflected,clamp(strength,0.,.72));}
    vec3 emissive=uEmissive;if(uEmissiveOn==1)emissive*=texture(uEmissiveTexture,vUV).rgb;lit+=emissive;if(uUnlit==1)lit=color.rgb+emissive;
    float fog=smoothstep(uFogNear,max(uFogNear+1.,uFogFar),length(uEye-vWorld));frag=vec4(mix(max(lit,vec3(.001)),uFog,fog),uAlphaMode==2?color.a:1.);
  }`;
  const DEPTH_FS=`#version 300 es
  precision highp float;in vec2 vUV;in vec4 vColor;uniform sampler2D uTexture;uniform int uTextured;uniform int uAlphaMode;uniform float uAlphaCutoff;uniform vec4 uBase;
  void main(){if(uAlphaMode!=0){float alpha=uBase.a*vColor.a;if(uTextured==1)alpha*=texture(uTexture,vUV).a;if(alpha<uAlphaCutoff)discard;}}`;
  function compile(gl,type,source){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(shader);gl.deleteShader(shader);throw new Error('Map shader: '+error);}return shader;}
  function makeProgram(gl,fragment=FS){const v=compile(gl,gl.VERTEX_SHADER,VS),f=compile(gl,gl.FRAGMENT_SHADER,fragment),p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(p);gl.deleteProgram(p);throw new Error('Map shader link: '+message);}const locations=new Map();return{p,u:name=>{if(!locations.has(name))locations.set(name,gl.getUniformLocation(p,name));return locations.get(name);}};}
  function whiteTexture(gl){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return t;}
  function gpuState(renderer){
    let g=gpuByRenderer.get(renderer);const policy=mapPolicy(renderer);
    if(g&&(g.textureLimit!==policy.textureLimit||g.gl!==renderer.gl||g.epoch!==renderer.contextEpoch)){dispose(renderer);g=null;}
    if(!g){g={gl:renderer.gl,epoch:renderer.contextEpoch,textureLimit:policy.textureLimit,program:makeProgram(renderer.gl),depthProgram:makeProgram(renderer.gl,DEPTH_FS),white:whiteTexture(renderer.gl),tiles:new Map(),textures:new Map(),textureBytes:0,bytes:4,visible:[],shadow:[],reflection:[],visibleTiles:0,draws:0,lastPrune:0,culledTiles:0};gpuByRenderer.set(renderer,g);}
    return g;
  }
  function disposeTile(gl,tile){for(const d of tile.draws){gl.deleteVertexArray(d.vao);for(const b of d.buffers)gl.deleteBuffer(b);}}
  function dispose(renderer,clearImages=false){const g=gpuByRenderer.get(renderer);if(!g)return;const gl=g.gl;for(const tile of g.tiles.values())disposeTile(gl,tile);for(const tex of g.textures.values()){tex.deleted=true;gl.deleteTexture(tex.texture);}gl.deleteTexture(g.white);gl.deleteProgram(g.program.p);gl.deleteProgram(g.depthProgram.p);gpuByRenderer.delete(renderer);renderer.fullMapShadowValid=false;renderer.fullMapMirrorValid=false;if(clearImages)state.images.clear();else pruneImageCache(new Set(),48*1048576);}
  function startupImageUri(cpu,image){
    if(!image?.uri)return null;const path=new URL(cpu.url).pathname;
    if(path.includes('/terrain/downtown/lod2_8m/')&&/downtown_2025\.jpg(?:$|[?#])/.test(image.uri))return image.uri.replace('downtown_2025.jpg','downtown_start.webp');
    if(path.includes('/tiles/terrain_coarse/')&&/region_2025\.jpg(?:$|[?#])/.test(image.uri))return image.uri.replace('region_2025.jpg','region_start.webp');
    return image.uri;
  }
  function imageKey(cpu,image){const uri=startupImageUri(cpu,image);return uri?safeURL(uri,cpu.url):cpu.url+'#image-'+image.bufferView;}
  function textureFor(renderer,g,cpu,info,usage='base'){
    if(info?.index===undefined||(info.texCoord||0)!==0)return null;
    const def=cpu.json.textures?.[info.index],image=cpu.json.images?.[def?.source];if(!image)return null;
    const url=imageKey(cpu,image),srgb=usage==='base'||usage==='emissive',key=url+'|'+(srgb?'srgb':'linear')+'|'+(def.sampler??-1);
    if(g.textures.has(key))return g.textures.get(key);
    const gl=g.gl,texture=gl.createTexture(),sampler=cpu.json.samplers?.[def.sampler]||{},record={texture,ready:false,bytes:4,key,url,error:null,deleted:false};g.textures.set(key,record);
    const initial=usage==='normal'?[128,128,255,255]:usage==='base'?[180,185,175,255]:[255,255,255,255];
    gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(initial));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,sampler.magFilter===gl.NEAREST?gl.NEAREST:gl.LINEAR);
    const wrap=value=>[gl.REPEAT,gl.MIRRORED_REPEAT,gl.CLAMP_TO_EDGE].includes(value)?value:gl.REPEAT;
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap(sampler.wrapS));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap(sampler.wrapT));
    (async()=>{
      let blob;if(image.uri)blob=await imageBlob(url);else{const b=cpu.json.bufferViews[image.bufferView];blob=new Blob([new Uint8Array(cpu.buffer,cpu.binStart+(b.byteOffset||0),b.byteLength)],{type:image.mimeType||'image/jpeg'});}
      let bitmap=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'});const limit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),g.textureLimit);
      if(bitmap.width>limit||bitmap.height>limit){const scale=Math.min(limit/bitmap.width,limit/bitmap.height),next=await createImageBitmap(bitmap,{resizeWidth:Math.round(bitmap.width*scale),resizeHeight:Math.round(bitmap.height*scale),resizeQuality:'high'});bitmap.close();bitmap=next;}
      if(gpuByRenderer.get(renderer)!==g||record.deleted||g.textures.get(key)!==record||gl.isContextLost()){bitmap.close();return;}
      gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      const aniso=gl.getExtension('EXT_texture_filter_anisotropic');if(aniso)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1));
      record.bytes=Math.ceil(bitmap.width*bitmap.height*4*4/3);record.ready=true;bitmap.close();refreshBytes(g);renderer.updateGpuAllocationEstimate();
    })().catch(error=>{if(!record.deleted&&gpuByRenderer.get(renderer)===g){record.error=String(error.message||error);event();}});return record;
  }
  function refreshBytes(g){g.textureBytes=[...g.textures.values()].reduce((n,t)=>n+t.bytes,0);g.bytes=4+g.textureBytes+[...g.tiles.values()].reduce((n,t)=>n+t.bytes,0);return g.bytes;}
  function primitiveBounds(primitive){
    const p=primitive.position,lo=p.min?[...p.min]:[Infinity,Infinity,Infinity],hi=p.max?[...p.max]:[-Infinity,-Infinity,-Infinity];
    if(!p.min||!p.max)for(let i=0;i<p.data.length;i+=3)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p.data[i+k]);hi[k]=Math.max(hi[k],p.data[i+k]);}
    const points=[];for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]])points.push(transformPoint(primitive.model,x,y,z));
    return [0,1,2].map(k=>Math.min(...points.map(p=>p[k]))).concat([0,1,2].map(k=>Math.max(...points.map(p=>p[k]))));
  }
  function uploadTile(renderer,g,t){
    if(g.tiles.has(t.id))return g.tiles.get(t.id);const gl=g.gl,cpu=t.cpu;if(!cpu)return null;const result={draws:[],bytes:0};
    for(const primitive of cpu.draws){
      const vao=gl.createVertexArray(),buffers=[],missing=[];gl.bindVertexArray(vao);
      function attribute(location,a,fallback){
        if(!a){gl.disableVertexAttribArray(location);missing.push([location,fallback]);return;}
        const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,a.data,gl.STATIC_DRAW);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,a.size,a.type,a.normalized,0,0);gl.vertexAttribDivisor(location,0);result.bytes+=a.data.byteLength;
      }
      attribute(0,primitive.position,[0,0,0]);attribute(1,primitive.normal,[0,1,0]);attribute(2,primitive.uv,[0,0]);attribute(3,primitive.color,[1,1,1,1]);
      if(primitive.indices){const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,primitive.indices.data,gl.STATIC_DRAW);result.bytes+=primitive.indices.data.byteLength;}
      const material=primitive.material,pbr=material.pbrMetallicRoughness||{},profile=materialProfile(material,t.layer,primitive.extras),bounds=primitiveBounds(primitive);
      const textures={base:textureFor(renderer,g,cpu,pbr.baseColorTexture,'base'),normal:textureFor(renderer,g,cpu,material.normalTexture,'normal'),pbr:textureFor(renderer,g,cpu,pbr.metallicRoughnessTexture,'pbr'),occlusion:textureFor(renderer,g,cpu,material.occlusionTexture,'occlusion'),emissive:textureFor(renderer,g,cpu,material.emissiveTexture,'emissive')};
      result.draws.push({...profile,vao,buffers,missing,count:primitive.count,indexType:primitive.indices?.type,model:primitive.model,textures,texture:textures.base,bounds,gameBounds:gameBounds(bounds),tile:t,transparent:profile.alphaMode===2,castsShadow:t.castsShadow&&profile.role!=='glass'&&profile.alphaMode!==2});
    }
    gl.bindVertexArray(null);g.tiles.set(t.id,result);return result;
  }
  function pruneGpuResources(renderer,g,keepIds,now=performance.now()){
    const policy=mapPolicy(renderer);refreshBytes(g);
    for(const id of [...g.tiles.keys()].filter(id=>!keepIds.has(id)).sort((a,b)=>(state.assets.get(a)?.lastUsed||0)-(state.assets.get(b)?.lastUsed||0))){
      if(g.bytes<=policy.gpuBudget&&now-(state.assets.get(id)?.lastUsed||0)<15000)continue;
      const tile=g.tiles.get(id);disposeTile(renderer.gl,tile);g.tiles.delete(id);g.bytes-=tile.bytes;
    }
    // A texture can be shared by several retained tiles. Release only after its last reference.
    const referenced=new Set(),imageUrls=new Set();
    for(const tile of g.tiles.values())for(const draw of tile.draws)for(const texture of Object.values(draw.textures||{}))if(texture){referenced.add(texture.key);imageUrls.add(texture.url);}
    for(const [key,texture] of g.textures)if(!referenced.has(key)){texture.deleted=true;renderer.gl.deleteTexture(texture.texture);g.textures.delete(key);}
    refreshBytes(g);pruneImageCache(imageUrls,policy.tier==='low'?16*1048576:48*1048576,now);g.lastPrune=now;
  }
  function boundedDraws(draws,maxDraws,maxTriangles){
    const selected=[];let triangles=0;
    for(const d of draws){if(selected.length>=maxDraws)break;const count=d.count/3;if(triangles+count>maxTriangles&&selected.length)continue;selected.push(d);triangles+=count;}
    return selected;
  }
  function updateVisible(renderer){
    if(!renderer.gl||state.status!=='ready'||!renderer.world?.fullMap||renderer.presentation==='studio')return null;
    const g=gpuState(renderer),selection=select(renderer),policy=mapPolicy(renderer),planes=frustumPlanes(renderer.vp),keepIds=new Set(),now=performance.now();
    g.visible=[];g.shadow=[];g.reflection=[];g.visibleTiles=0;g.culledTiles=0;
    const uploads=new Map();
    const obtain=t=>{let tile=uploads.get(t.id);if(!tile){tile=uploadTile(renderer,g,t);if(tile)uploads.set(t.id,tile);}return tile;};
    for(const t of selection.visible){
      const tile=obtain(t);if(!tile)continue;
      const draws=tile.draws.filter(d=>boundsInFrustum(d.gameBounds,planes,24));
      const required=t.isTerrain||t.isRoad||t.distance<140;
      if(!required&&g.visible.length+draws.length>policy.drawBudget){g.culledTiles++;continue;}
      if(draws.length){g.visible.push(...draws);g.visibleTiles++;keepIds.add(t.id);t.lastUsed=now;}
    }
    const shadowCandidates=[];
    for(const t of selection.casters){const tile=obtain(t);if(tile)for(const d of tile.draws)if(d.castsShadow&&distanceToBounds(renderer.car?.x||0,renderer.car?.z||0,d.gameBounds)<U(300,110))shadowCandidates.push(d);}
    g.shadow=boundedDraws(shadowCandidates,selection.tier==='high'?U(420,72):48,selection.tier==='high'?U(4200000,360000):180000);
    if(selection.tier==='high'){
      const reflectionCandidates=[];
      for(const t of selection.reflections){const tile=obtain(t);if(tile)reflectionCandidates.push(...tile.draws.filter(d=>!d.transparent&&d.role!=='water'));}
      g.reflection=boundedDraws(reflectionCandidates,64,300000);
    }
    for(const d of [...g.shadow,...g.reflection]){keepIds.add(d.tile.id);d.tile.lastUsed=now;}
    // Opaque depth first; blended surfaces sorted back-to-front after it.
    const eye=renderer.eye||[0,0,0],depth=d=>Math.hypot((d.gameBounds[0]+d.gameBounds[3])*.5-eye[0],(d.gameBounds[1]+d.gameBounds[4])*.5-eye[1],(d.gameBounds[2]+d.gameBounds[5])*.5-eye[2]);
    g.visible.sort((a,b)=>Number(a.transparent)-Number(b.transparent)||(a.transparent?depth(b)-depth(a):0));
    g.draws=g.visible.length;refreshBytes(g);if(now-g.lastPrune>1000||g.bytes>policy.gpuBudget)pruneGpuResources(renderer,g,keepIds,now);
    renderer.updateGpuAllocationEstimate();return g;
  }
  function projectionUniforms(p,gl){
    const q=state.quadratic,af=state.affine,norm=q?[q.normalization.centerX,q.normalization.centerZ,q.normalization.scale]:[0,0,1],xc=q?q.x_coefficients:[af[2],af[0],af[1],0,0,0],zc=q?q.z_coefficients:[af[5],af[3],af[4],0,0,0];
    gl.uniform3fv(p.u('uNorm'),norm);gl.uniform3fv(p.u('uGX0'),xc.slice(0,3));gl.uniform3fv(p.u('uGX1'),xc.slice(3));gl.uniform3fv(p.u('uGZ0'),zc.slice(0,3));gl.uniform3fv(p.u('uGZ1'),zc.slice(3));
  }
  function submitNativeDraw(renderer,p,d,passName){
    const gl=renderer.gl;gl.uniformMatrix4fv(p.u('uModel'),false,d.model);gl.bindVertexArray(d.vao);
    for(const [location,value] of d.missing){if(value.length===2)gl.vertexAttrib2f(location,...value);else if(value.length===3)gl.vertexAttrib3f(location,...value);else gl.vertexAttrib4f(location,...value);}
    if(d.indexType)gl.drawElements(gl.TRIANGLES,d.count,d.indexType,0);else gl.drawArrays(gl.TRIANGLES,0,d.count);
    renderer.recordDraw(passName,'native-map',d.count/3,1);
  }
  function drawShadow(renderer,vp){
    const g=gpuByRenderer.get(renderer);if(!g||!renderer.world?.fullMap||renderer.presentation==='studio')return;
    const gl=renderer.gl,p=g.depthProgram;gl.useProgram(p.p);projectionUniforms(p,gl);gl.uniformMatrix4fv(p.u('uVP'),false,vp);gl.disable(gl.BLEND);gl.depthMask(true);gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0);gl.uniform1i(p.u('uTexture'),0);
    for(const d of g.shadow){gl.bindTexture(gl.TEXTURE_2D,d.texture?.texture||g.white);gl.uniform1i(p.u('uTextured'),d.texture?1:0);gl.uniform4fv(p.u('uBase'),d.color);gl.uniform1i(p.u('uAlphaMode'),d.alphaMode);gl.uniform1f(p.u('uAlphaCutoff'),d.alphaCutoff);submitNativeDraw(renderer,p,d,'shadow');}
    gl.bindVertexArray(null);renderer.fullMapShadowMatrix=new Float32Array(vp);renderer.fullMapShadowValid=true;
  }
  function drawMap(renderer,vp,passName='main',target){
    const g=gpuByRenderer.get(renderer);if(!g)return;const mirror=passName==='mirror',draws=mirror?g.reflection:g.visible;if(!draws.length)return;
    const gl=renderer.gl,p=g.program,a=renderer.atmosphere||{},car=renderer.car||{},eye=renderer.eye||[0,100,0],height=renderer.northBerwickElevation||0,e=mirror?[eye[0],2*height+.31-eye[1],eye[2]]:eye;
    gl.useProgram(p.p);projectionUniforms(p,gl);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true);
    gl.uniformMatrix4fv(p.u('uVP'),false,vp);gl.uniformMatrix4fv(p.u('uLightVP'),false,renderer.fullMapShadowMatrix||renderer.lightVP||identity());
    gl.uniform3fv(p.u('uEye'),e);gl.uniform3fv(p.u('uFog'),a.fogColor||[.35,.45,.55]);gl.uniform3fv(p.u('uSun'),a.sunDirection||[.3,.8,.4]);gl.uniform3fv(p.u('uSunColor'),a.sunColor||[1,.95,.85]);gl.uniform3fv(p.u('uAmbientSky'),a.ambientSky||[.45,.50,.58]);gl.uniform3fv(p.u('uAmbientGround'),a.ambientGround||[.15,.18,.14]);
    gl.uniform1f(p.u('uSunIntensity'),a.sunIntensity??1);const fogRange=ultraFog({fogNear:a.fogNear??300,fogFar:a.fogFar??1400,weatherFog:a.weatherFog,rain:a.rain,snow:a.snow});gl.uniform1f(p.u('uFogNear'),fogRange[0]);gl.uniform1f(p.u('uFogFar'),fogRange[1]);gl.uniform1f(p.u('uNight'),a.night||0);gl.uniform1f(p.u('uRain'),renderer.rain||0);gl.uniform1f(p.u('uSnow'),a.groundSnow||0);gl.uniform1f(p.u('uTime'),renderer.time||0);
    gl.uniform3f(p.u('uCar'),car.x||0,height+.134,car.z||0);gl.uniform2f(p.u('uForward'),Math.sin(car.yaw||0),-Math.cos(car.yaw||0));gl.uniform1f(p.u('uHeadlight'),a.headlightStrength||0);
    const lamps=(renderer.lamps||[]).filter(l=>Math.hypot(l.x-(car.x||0),l.z-(car.z||0))<95).sort((a,b)=>Math.hypot(a.x-(car.x||0),a.z-(car.z||0))-Math.hypot(b.x-(car.x||0),b.z-(car.z||0))).slice(0,4),positions=new Float32Array(12),colors=new Float32Array(12);
    for(let i=0;i<lamps.length;i++){positions.set([lamps[i].x,lamps[i].y,lamps[i].z],i*3);colors.set((i%3===0?[4.8,5.9,8.5]:[7.7,4.4,2.2]).map(v=>v*(.22+(a.practicalStrength||0)*.78)),i*3);}
    gl.uniform3fv(p.u('uLights[0]'),positions);gl.uniform3fv(p.u('uLightColors[0]'),colors);gl.uniform1i(p.u('uLightCount'),lamps.length);
    const tier=tierFor(renderer);gl.uniform1i(p.u('uTier'),tier==='high'?2:tier==='balanced'?1:0);gl.uniform1i(p.u('uMirrorPass'),mirror?1:0);gl.uniform1f(p.u('uReflectionHeight'),height+.185);gl.uniform2f(p.u('uSize'),target?.w||renderer.canvas.width,target?.h||renderer.canvas.height);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,renderer.shadowTarget?.texture||g.white);gl.uniform1i(p.u('uShadow'),7);gl.uniform1i(p.u('uShadowOn'),renderer.low||!renderer.shadowCadence||!renderer.fullMapShadowValid?0:1);
    const reflect=tier==='high'&&!mirror&&renderer.gpuPassPlan?.mirror&&renderer.fullMapMirrorValid;gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,reflect?renderer.targets.mirror.texture:g.white);gl.uniform1i(p.u('uReflection'),6);gl.uniform1i(p.u('uReflectionOn'),reflect?1:0);
    const slots=[['base','uTexture','uTextured'],['normal','uNormalTexture','uNormalOn'],['pbr','uPbrTexture','uPbrOn'],['occlusion','uOcclusionTexture','uOcclusionOn'],['emissive','uEmissiveTexture','uEmissiveOn']];
    for(const d of draws){
      gl.uniform4fv(p.u('uBase'),d.color);gl.uniform3fv(p.u('uEmissive'),d.emissive);gl.uniform1f(p.u('uRough'),d.rough);gl.uniform1f(p.u('uMetal'),d.metal);gl.uniform1i(p.u('uRole'),d.roleId);gl.uniform1i(p.u('uUnlit'),d.unlit?1:0);gl.uniform1i(p.u('uAlphaMode'),d.alphaMode);gl.uniform1f(p.u('uAlphaCutoff'),d.alphaCutoff);gl.uniform1f(p.u('uNormalScale'),d.normalScale);gl.uniform1f(p.u('uOcclusionStrength'),d.occlusionStrength);gl.uniform1f(p.u('uBaseHeight'),d.bounds[1]);
      for(let unit=0;unit<slots.length;unit++){const [key,sampler,flag]=slots[unit],texture=d.textures[key];gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture?.texture||g.white);gl.uniform1i(p.u(sampler),unit);gl.uniform1i(p.u(flag),texture&&(unit===0||texture.ready)?1:0);}
      if(d.transparent){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);}
      submitNativeDraw(renderer,p,d,passName);
      if(d.transparent){gl.disable(gl.BLEND);gl.depthMask(true);}
    }
    gl.bindVertexArray(null);gl.depthMask(true);gl.activeTexture(gl.TEXTURE0);
  }
  function nativePassPrediction(prediction,plan,costs={}){
    const added={main:Math.max(0,costs.main||0),shadow:plan.shadow?Math.max(0,costs.shadow||0):0,mirror:plan.mirror?Math.max(0,costs.mirror||0):0,probe:plan.probe?Math.max(0,costs.probe||0):0},breakdown={...prediction.breakdown};
    for(const [pass,count] of Object.entries(added))breakdown[pass]=(breakdown[pass]||0)+count;
    const nativeMap=Object.values(added).reduce((sum,n)=>sum+n,0);return {...prediction,breakdown,nativeMap,nativeMapPasses:added,total:prediction.total+nativeMap};
  }
  function liftObject(o,y){if(!Number.isFinite(y)||!o.m||o._nbMapLifted===VERSION)return;o.m[13]+=y;o.y=(Number(o.y)||0)+y;o._nbMapLifted=VERSION;}
  function install(){
    const R=root.RebornRenderer,C=root.RebornCore;if(!R?.Renderer||R.Renderer.prototype.fullMapAdapterInstalled)return false;const P=R.Renderer.prototype;P.fullMapAdapterInstalled=true;
    const oldBuild=R.buildWorld;R.buildWorld=function(world){const objects=oldBuild(world);if(!world?.fullMap||!world.fullMapNativeRenderer)return objects;return objects.filter(o=>(o.missionCritical===true||o.routeDressing||o.northBerwickPresentation||o.northBerwickWorldExpansion)&&(root.RebornStreetDetailLegacyFilter?.keep(o,world)??true)).map(o=>{liftObject(o,heightAt(o.x,o.z));return o;});};
    const oldSettings=P.gpuSettings;P.gpuSettings=function(mode){const config=oldSettings.call(this,mode);if(!this.world?.fullMap||this.presentation==='studio')return config;const policy=mapPolicy(this,mode);return{...config,drawBudget:config.drawBudget+policy.drawBudget,allocationBudgetBytes:config.allocationBudgetBytes+policy.gpuBudget,nativeMapDrawBudget:policy.drawBudget,nativeMapAllocationBudgetBytes:policy.gpuBudget};};
    const oldAllocation=P.updateGpuAllocationEstimate;P.updateGpuAllocationEstimate=function(){oldAllocation.call(this);const native=gpuByRenderer.get(this)?.bytes||0;if(native){this.gpuEstimatedBytes+=native;const cfg=this.gpuSettings();this.gpuBudgetPressure=cfg.allocationBudgetBytes?this.gpuEstimatedBytes/cfg.allocationBudgetBytes:0;}};
    const oldSetWorld=P.setWorld;P.setWorld=function(world){if(world?.fullMap)world.fullMapNativeRenderer=!!this.gl;return oldSetWorld.call(this,world);};
    const oldUpdate=P.update;P.update=function(sim,dt,settings){state.activeRenderer=this;const active=!!this.gl&&sim.world?.fullMap&&this.presentation!=='studio';if(!active){this.northBerwickElevation=0;if(gpuByRenderer.has(this))dispose(this,true);return oldUpdate.call(this,sim,dt,settings);}const c=sim.car,y=heightAt(c.x,c.z),pitch=c.pitch||0,roll=c.roll||0,fx=Math.sin(c.yaw),fz=-Math.cos(c.yaw),rx=Math.cos(c.yaw),rz=Math.sin(c.yaw),front=heightAt(c.x+fx*1.25,c.z+fz*1.25),rear=heightAt(c.x-fx*1.25,c.z-fz*1.25),right=heightAt(c.x+rx*.75,c.z+rz*.75),left=heightAt(c.x-rx*.75,c.z-rz*.75);this.northBerwickElevation=y;c.pitch=pitch+clamp(Math.atan2(front-rear,2.5),-.27,.27);c.roll=roll+clamp(Math.atan2(right-left,1.5),-.18,.18);try{oldUpdate.call(this,sim,dt,settings);}finally{c.pitch=pitch;c.roll=roll;}for(const o of this.dynamic||[])liftObject(o,o.hero?y:heightAt(o.x,o.z));schedule(this);};
    const oldCamera=P.setCamera;P.setCameraAbsolute=function(eye,target){return oldCamera.call(this,eye,target);};P.setCamera=function(eye,target,options={}){if(options.absolute===true||eye===this.eye&&target===this.target)return oldCamera.call(this,eye,target);if(this.gl&&this.world?.fullMap&&this.presentation!=='studio'&&state.status==='ready'){const car=this.car,anchor=car&&Math.hypot(target[0]-car.x,target[2]-car.z)<150?car:{x:target[0],z:target[2]},y=heightAt(anchor.x,anchor.z),e=[eye[0],eye[1]+y,eye[2]],t=[target[0],target[1]+y,target[2]];e[1]=Math.max(e[1],heightAt(e[0],e[2],false)+.65);return oldCamera.call(this,e,t);}return oldCamera.call(this,eye,target);};
    const oldRender=P.render;P.render=function(){if(this.gl&&this.world?.fullMap&&this.presentation!=='studio'){const c=this.car||{},y=heightAt(c.x||0,c.z||0);this.northBerwickElevation=y;for(const o of this.dynamic||[])liftObject(o,o.hero?y:heightAt(o.x,o.z));schedule(this);}return oldRender.call(this);};
    const oldUniforms=P.uniforms;P.uniforms=function(p,vp,mirror,target){oldUniforms.call(this,p,vp,mirror,target);if(this.world?.fullMap&&this.presentation!=='studio'){const c=this.car||{},gl=this.gl,y=heightAt(c.x||0,c.z||0);gl.uniformMatrix4fv(p.u('uLightVP'),false,this.fullMapShadowMatrix||this.lightVP);if(!this.fullMapShadowValid)gl.uniform1i(p.u('uShadowOn'),0);gl.uniform3f(p.u('uCar'),c.x||0,y+.134+(c.rallyBlend||0)*.15+(c.modeBlend||0)*.06,c.z||0);if(mirror&&!target.probeEye)gl.uniform3f(p.u('uEye'),this.eye[0],2*y+.31-this.eye[1],this.eye[2]);}};
    P.fullMapPassCosts=function(){const g=gpuByRenderer.get(this);return g&&this.world?.fullMap&&this.presentation!=='studio'?{main:g.visible.length,shadow:g.shadow.length,mirror:g.reflection.length,probe:0}:{main:0,shadow:0,mirror:0,probe:0};};
    P.fullMapPrediction=function(prediction,plan){return nativePassPrediction(prediction,plan,this.fullMapPassCosts());};
    P.drawFullMapShadow=function(vp){drawShadow(this,vp);};
    const oldPlan=P.planGpuPasses;P.planGpuPasses=function(cfg){
      const g=updateVisible(this),plan=oldPlan.call(this,cfg);
      if(g){this.gpuPassPlan={...this.gpuPassPlan,nativeMapDraws:g.draws,nativeMapShadowDraws:g.shadow.length,nativeMapReflectionDraws:g.reflection.length,nativeMapDrawBudget:cfg.nativeMapDrawBudget};const triangles=g.visible.reduce((sum,d)=>sum+d.count/3,0);this.sceneTriangleCount+=triangles;this.triangleCount+=triangles;}
      return plan;
    };
    const oldRecord=P.recordDraw;P.recordDraw=function(pass,kind,triangles,instances){oldRecord.call(this,pass,kind,triangles,instances);if(kind==='native-map'&&this.frameAccounting){const totals=this.frameAccounting.totals;totals.instancedDrawCalls--;totals.nativeMapDrawCalls=(totals.nativeMapDrawCalls||0)+1;}};
    const oldScene=P.scenePass;P.scenePass=function(target,vp,mirror,passName=mirror?'mirror':'main'){
      if(!this.world?.fullMap||this.presentation==='studio')return oldScene.call(this,target,vp,mirror,passName);
      if(mirror){const reflection=identity();reflection[5]=-1;reflection[13]=2*(this.northBerwickElevation||0)+.31;vp=R.mul(this.vp,reflection);}
      const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,target===this.targets.main&&this.msaa&&!this.low?this.msaa.fbo:target.fbo);gl.viewport(0,0,target.w,target.h);gl.clearColor(...this.fogColor(),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);this.drawSky(target,vp,mirror,passName);drawMap(this,vp,passName,target);this.uniforms(this.p,vp,mirror,target);this.drawBatches(false,passName);if(mirror)this.fullMapMirrorValid=true;
    };
    const oldDispose=P.releaseDisposeGL;P.releaseDisposeGL=function(){dispose(this,true);return oldDispose.call(this);};
    const oldEstimate=P.resourceEstimate;P.resourceEstimate=function(){const result=oldEstimate.call(this),gpu=gpuByRenderer.get(this);if(gpu){result.bytes.nativeMap=gpu.bytes;result.bytes.total+=gpu.bytes;result.nativeMap={tiles:gpu.tiles.size,draws:gpu.draws,textureBytes:gpu.textureBytes,estimate:'explicit GPU buffers and decoded texture dimensions'};}return result;};
    const oldDiagnostics=P.diagnostics;P.diagnostics=function(){return{...oldDiagnostics.call(this),surveyedNorthBerwick:snapshot(),terrainElevation:this.northBerwickElevation||0};};
    return true;
  }
  function retryResources(){for(const t of state.assets.values())t.error=null;for(const g of state.detailGrids||[])g.error=null;if(state.activeRenderer){dispose(state.activeRenderer);state.lastStream=0;schedule(state.activeRenderer);}event();return snapshot();}
  root.RebornFullMap={VERSION,prepare,retryResources,heightAt,gameToNative,nativeToGame,snapshot,install,parseGLB,sampleGrid,streetRendering:Object.freeze({materialRoles:MATERIAL_ROLES,materialProfile,frustumPlanes,boundsInFrustum,normalizeTiles,distanceVariant,nativePassPrediction,connectionProfile,startupPlan,startupImageUri})};
  install();
})(globalThis);
