
/* 99½ REBORN — Build 004 hero vehicle — coachwork and fitment.
   Authored parametric geometry, not a cover image. All measurements below are metres.
   This is a detailed Mk IV-inspired reconstruction pending photographs of Justin's exact car. */
(function(root){
'use strict';
const R=root.RebornRenderer, C=root.RebornCore;
const {transform,mul,norm,cross}=R;
const M={STANDARD:0,PAINT:1,GLASS:2,METAL:3,RUBBER:4,ROAD:5,WATER:6,PLATE:7,LAMP:8,BRICK:9,CARBON:10,BADGE:11,STORY:16,STUDIO:18,TIRE:19,ROTOR:20,OPTIC:21,TOWNPHOTO:22};
const TAU=Math.PI*2;
const meta={};
function mesh(name,verts,faces,smooth=false){
 const normals=verts.map(()=>[0,0,0]),valid=[];
 for(const f of faces){const a=verts[f[0]],b=verts[f[1]],c=verts[f[2]],n=cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i]));if(Math.hypot(...n)<1e-11)continue;const nn=norm(n);valid.push({f,n:nn});for(const idx of f)for(let k=0;k<3;k++)normals[idx][k]+=n[k];}
 // Weld coincident seam normals: mirrored wheels no longer reveal a faceted seam.
 if(smooth){const weld=new Map();for(let i=0;i<verts.length;i++){const key=verts[i].map(x=>Math.round(x*1e6)).join(',');const sum=weld.get(key)||[0,0,0];for(let k=0;k<3;k++)sum[k]+=normals[i][k];weld.set(key,sum);}for(let i=0;i<verts.length;i++)normals[i]=weld.get(verts[i].map(x=>Math.round(x*1e6)).join(','));}
 const data=[],sf=[];for(const {f,n}of valid){const pts=f.map(i=>verts[i]);sf.push({pts,normal:n});for(let j=1;j<f.length-1;j++)for(const idx of [f[0],f[j],f[j+1]])data.push(...verts[idx],...(smooth?norm(normals[idx]):n));}
 R.geometries[name]={data:new Float32Array(data),faces:sf};meta[name]={vertices:verts.length,triangles:data.length/18};return name;
}
function grid(name,nu,nv,fn,flip=false,smooth=true){const v=[],f=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)v.push(fn(i/nu,j/nv));for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+2,d=a+nu+1;f.push(flip?[a,d,c,b]:[a,b,c,d]);}return mesh(name,v,f,smooth);}
function latheX(name,profile,segments=48){const v=[],f=[];for(const [x,r]of profile)for(let j=0;j<=segments;j++){const a=j/segments*TAU;v.push([x,Math.sin(a)*r,Math.cos(a)*r]);}for(let i=0;i<profile.length-1;i++)for(let j=0;j<segments;j++){const a=i*(segments+1)+j;f.push([a,a+1,a+segments+2,a+segments+1]);}return mesh(name,v,f,true);}
function rounded(name,w,h,d,r=.04,n=4){
 // Rounded box from six parametric faces, with shared analytic outward normals.
 const data=[],sf=[];for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const a=(axis+1)%3,b=(axis+2)%3,half=[w/2,h/2,d/2],verts=[],normals=[];
  const seg=2*n+2;
  for(let j=0;j<=seg;j++)for(let i=0;i<=seg;i++){
   const p=[0,0,0];p[axis]=half[axis]*sign;p[a]=(i/seg*2-1)*half[a];p[b]=(j/seg*2-1)*half[b];
   const q=p.map((v,k)=>C.clamp(v,-half[k]+r,half[k]-r));const nn=norm(p.map((v,k)=>v-q[k]));verts.push(q.map((v,k)=>v+nn[k]*r));normals.push(nn);
  }
  for(let j=0;j<seg;j++)for(let i=0;i<seg;i++){const x=j*(seg+1)+i,ids=sign>0?[x,x+1,x+seg+2,x+seg+1]:[x,x+seg+1,x+seg+2,x+1];sf.push({pts:ids.map(k=>verts[k]),normal:norm(normals[ids[0]].map((v,k)=>v+normals[ids[2]][k]))});for(const k of [ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]])data.push(...verts[k],...normals[k]);}
 }
 R.geometries[name]={data:new Float32Array(data),faces:sf};meta[name]={triangles:data.length/18};return name;
}
function interp(z,pts){for(let i=1;i<pts.length;i++)if(z<=pts[i][0]){const t=C.clamp((z-pts[i-1][0])/(pts[i][0]-pts[i-1][0]),0,1);return C.lerp(pts[i-1][1],pts[i][1],t*t*(3-2*t));}return pts.at(-1)[1];}
// Continuous shoulder sections. A round shoulder rolls into the door skin rather
// than ending in a flat slab. The reference-informed dimensions are still editable.
// The rim stays inside the wheel; the tyre's outer shoulder is what sits close
// to the Mk IV flare, with a small visible clearance rather than an intersection.
const BODY_Y=.875, WHEEL_X=.790, REAR_WHEEL_X=.870, AXLES=[-1.29,1.23], ARCH=.391, WHEEL_Y=.355/BODY_Y, TIRE_OUTSET=.008, TIRE_DROP=.015, TIRE_WIDTH_SCALE=1.04;
const width=z=>interp(z,[[-2.21,.755],[-2.05,.836],[-1.73,.895],[-1.32,.909],[-.79,.874],[.5,.874],[1.23,.908],[1.80,.855],[2.18,.765]]);
const top=z=>interp(z,[[-2.21,.985],[-2.00,1.024],[-1.2,1.047],[-.75,1.039],[.6,1.045],[1.3,1.05],[1.92,1.007],[2.18,.972]]);
const bottom=z=>{let y=.15;for(const center of AXLES){const d=Math.abs(z-center);if(d<ARCH)y=Math.max(y,WHEEL_Y+Math.sqrt(ARCH*ARCH-d*d)/BODY_Y);}return y;};
// A4/Mk IV sedan: a gently arched, egg-shaped greenhouse—not a flat roof slab.
const cabinRoof=z=>{const t=C.clamp((z+1.01)/2.22,0,1);return 1.418+.080*Math.sin(Math.PI*t)-.006*t;};
const upper=(x,z)=>{const edge=C.clamp(Math.abs(x/width(z)),0,1),hood=z<-.98?Math.sin(Math.PI*C.clamp((z+2.21)/1.23,0,1)):0;
 return top(z)-.098*(1-Math.sqrt(Math.max(0,1-Math.pow(edge,6))))+.009*(1-edge*edge)+.009*hood*Math.exp(-Math.pow((edge-.63)/.14,2));};
const sideX=(z,y)=>{const hi=top(z)-.098;
 const belt=.011*Math.exp(-Math.pow((y-.74)/.065,2));
 const tuck=.038*Math.exp(-Math.pow((y-.36)/.20,2));
 // The real car's wheel arches are not a slab with circles cut out: each fender
 // has a small, continuous swell that fades into the doors and bumper corners.
 const shoulder=t=>{t=C.clamp(t,0,1);return t*t*(3-2*t);};
 const frontFender=.027*Math.exp(-Math.pow((z-AXLES[0])/.29,2))*shoulder((y-.24)/.69);
 const rearFender=.021*Math.exp(-Math.pow((z-AXLES[1])/.32,2))*shoulder((y-.22)/.66);
 return width(z)+belt-tuck+frontFender+rearFender-.007*Math.pow(C.clamp((hi-y)/(hi-.15),0,1),2);};
grid('hero_top',48,106,(u,v)=>{const z=-2.21+v*4.39,x=(u*2-1)*width(z);return [x,upper(x,z),z];},true);
// Align the longitudinal grid exactly with each wheel opening. This avoids
// long triangles crossing from the bottom sill onto the arch at arbitrary samples.
const stations=[-2.21,2.18,...AXLES.flatMap(z=>[z-ARCH,z+ARCH])];
for(let i=0;i<=106;i++)stations.push(-2.21+i/106*4.39);
stations.sort((a,b)=>a-b);const zs=[...new Set(stations.map(x=>+x.toFixed(8)))];
for(const side of [-1,1]){
 const verts=[],faces=[],rows=14;
 for(let j=0;j<=rows;j++)for(const z of zs){const lo=bottom(z),y=C.lerp(lo,top(z)-.098,j/rows);verts.push([side*sideX(z,y),y,z]);}
 for(let j=0;j<rows;j++)for(let i=0;i<zs.length-1;i++){const a=j*zs.length+i,b=a+1,c=a+zs.length+1,d=a+zs.length;faces.push(side>0?[a,d,c,b]:[a,b,c,d]);}
 mesh('hero_side'+side,verts,faces,true);
 for(let k=0;k<2;k++){
  const zc=AXLES[k];
  grid('hero_arch'+side+'_'+k,44,5,(u,v)=>{const a=.005+u*(Math.PI-.01),radius=ARCH+v*.018,z=zc-Math.cos(a)*radius,y=WHEEL_Y+Math.sin(a)*radius/BODY_Y;return [side*(sideX(z,y)+.003+Math.sin(v*Math.PI)*.009),y,z];},side<0);
  // Keep the dark wheel-house liner behind the tyre.  Its old outer edge crossed
  // through the custom wheel, which made the flare appear to clip the sidewall.
  grid('hero_liner'+side+'_'+k,36,3,(u,v)=>{const a=-.13+u*(Math.PI+.26),r=ARCH-.006;return [side*C.lerp(.620,.674,v),WHEEL_Y+Math.sin(a)*r/BODY_Y,zc-Math.cos(a)*r];},side>0);
 }
 // The side skirts curve in both axes and terminate inside the wheel opening.
 grid('hero_skirt'+side,46,8,(u,v)=>{const z=C.lerp(-.874,.814,u),a=v*Math.PI;return [side*(.862+Math.sin(a)*.036),.155+v*.127,z];},side>0);
}
// Roof, bowed glass and proper A/B/C-pillar ribbons. No cylindrical roll-cage bars.
grid('hero_roof',24,20,(u,v)=>{const z=C.lerp(-.405,.565,v),x=(u*2-1)*(.619-.008*Math.cos(v*Math.PI));return [x,cabinRoof(z)+.020*(1-Math.pow(u*2-1,2)),z];},true);
grid('hero_windshield',24,14,(u,v)=>{const z=C.lerp(-1.008,-.399,v),half=C.lerp(.728,.601,v),x=(u*2-1)*half;return [x,C.lerp(1.062,cabinRoof(z),v)+.012*(1-Math.pow(u*2-1,2)),z-.025*(1-Math.pow(u*2-1,2))*Math.sin(v*Math.PI)];},true);
grid('hero_backglass',24,14,(u,v)=>{const z=C.lerp(.568,1.174,v),half=C.lerp(.599,.725,v);return [(u*2-1)*half,C.lerp(cabinRoof(z),1.060,v)+.014*(1-Math.pow(u*2-1,2)),z+.014*Math.sin(v*Math.PI)];},true);
const cabinX=v=>C.lerp(.755,.621,v)+.009*Math.sin(v*Math.PI);
for(const side of [-1,1]){
 for(const part of [0,1])grid('hero_glass'+side+'_'+part,18,10,(u,v)=>{const left=C.lerp(-.956,-.369,v),right=C.lerp(1.074,.505,v),split=.115;const z=part===0?C.lerp(left,split-.04,u):C.lerp(split+.046,right,u);return [side*(cabinX(v)+.002*Math.sin(u*Math.PI)),C.lerp(1.069,cabinRoof(z),v),z];},side>0);
 grid('hero_apillar'+side,6,18,(u,v)=>{const z=C.lerp(C.lerp(-1.031,-.419,v),C.lerp(-.947,-.359,v),u),x=C.lerp(C.lerp(.727,.600,v),cabinX(v)+.003,u);return [side*(x+.005*Math.sin(u*Math.PI)),C.lerp(1.060,1.455,v)+.004*Math.sin(u*Math.PI),z];},side>0);
 grid('hero_bpillar'+side,6,14,(u,v)=>[side*(cabinX(v)+.003+.003*Math.sin(u*Math.PI)),C.lerp(1.059,1.458,v),C.lerp(.071,.165,u)],side>0);
 grid('hero_cpillar'+side,10,18,(u,v)=>{const z=C.lerp(C.lerp(1.063,.495,v),C.lerp(1.205,.588,v),u),x=C.lerp(cabinX(v)+.004,C.lerp(.720,.590,v),u);return [side*(x+.018*Math.sin(u*Math.PI)),C.lerp(1.058,1.456,v)+.005*Math.sin(u*Math.PI),z];},side>0);
}
// Missing upper rear bodywork is now a solid, shaped trunk face with a plate recess.
const rearZ=(x,y)=>2.17+.048*(1-Math.pow(Math.abs(x)/.79,2))-.032*Math.exp(-Math.pow(x/.33,8)-Math.pow((y-.78)/.09,6));
grid('hero_trunk_face',56,16,(u,v)=>{const x=(u*2-1)*.762,y=C.lerp(.66,.972-.030*Math.pow(Math.abs(x)/.762,3),v);return [x,y,rearZ(x,y)];});
// Hood edge / nose brow, shaped to the actual leading edge of the new bonnet.
grid('hero_nose_brow',48,5,(u,v)=>{const x=(u*2-1)*.755,hi=upper(x,-2.21),round=1-Math.pow(Math.abs(x)/.755,2);return [x,hi-v*.043,-2.167-.052*round+.009*v];});
rounded('hero_round',1,1,1,.12,1);
rounded('hero_mirror',.259,.137,.207,.052,5);
rounded('hero_lampbox',.498,.224,.096,.030,5);
rounded('hero_taillamp',.334,.278,.06,.029,4);
rounded('hero_lens_strip',1,1,1,.11,2);
rounded('hero_sunroof',.818,.019,.65,.009,3);
rounded('hero_plate',.535,.121,.020,.009,3);
// Tyres have a real sidewall/shoulder profile. The wheel axis is local X.
latheX('hero_tire',[[-.096,.230],[-.099,.255],[-.089,.282],[-.065,.298],[.060,.298],[.088,.286],[.098,.255],[.097,.224]],64);
latheX('hero_rim',[[-.093,.245],[.085,.245],[.094,.252],[.106,.253],[.113,.246],[.114,.235],[.105,.228],[.096,.231],[.082,.239]],64);
latheX('hero_rotor',[[.061,0],[.061,.196],[.067,.198],[.074,.196],[.074,0]],48);
latheX('hero_hub',[[.099,0],[.099,.048],[.106,.052],[.115,.043],[.115,0]],32);
// The owner reference shows thin, close paired spokes rather than chunky blades.
mesh('hero_spoke',[[.109,.029,-.008],[.109,.029,.008],[.099,.238,.018],[.099,.238,.006],[.098,.029,-.008],[.098,.029,.008],[.086,.238,.018],[.086,.238,.006]],[[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]],false);
// Small ellipsoid used for projector lenses / fastener heads (not bodywork).
grid('hero_sphere',24,12,(u,v)=>{const a=u*TAU,b=.01+v*(Math.PI-.02);return [Math.sin(b)*Math.cos(a)*.5,Math.cos(b)*.5,Math.sin(b)*Math.sin(a)*.5];});
grid('hero_bolt',8,5,(u,v)=>{const a=u*TAU,b=.015+v*(Math.PI-.03);return [Math.sin(b)*Math.cos(a)*.5,Math.cos(b)*.5,Math.sin(b)*Math.sin(a)*.5];});
// Label planes use their XY coordinates as atlas UVs.
mesh('hero_label',[[-.5,-.5,0],[.5,-.5,0],[.5,.5,0],[-.5,.5,0]],[[0,1,2,3]]);
// A contoured front fascia with genuine openings, rather than black decals on a box.
(function bumper(){
 const verts=[],faces=[],nx=72,ny=26;
 for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
  const x=(i/nx*2-1)*.842,y=.18+j/ny*.54;
  const round=1-Math.pow(Math.abs(x)/.842,2);
  const z=-2.104-.152*Math.max(0,round)*(.54+.46*C.clamp((y-.18)/.54,0,1))+.030*Math.exp(-Math.pow((y-.53)/.052,2));
  verts.push([x,y,z]);
 }
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const x=((i+.5)/nx*2-1)*.842,y=.18+(j+.5)/ny*.54;
  const center=Math.abs(x)<.439 && y>.227 && y<.468;
  const fog=Math.abs(x)>.485 && Math.abs(x)<.785 && y>.225 && y<.46;
  if(center||fog)continue;
  const a=j*(nx+1)+i;faces.push([a,a+nx+1,a+nx+2,a+1]);
 }
 mesh('hero_bumper_front',verts,faces,true);
})();
grid('hero_bumper_rear',54,18,(u,v)=>{const x=(u*2-1)*.84,y=.19+v*.525;return [x,y,2.12+.11*(1-Math.pow(Math.abs(x)/.84,3))-.028*Math.exp(-Math.pow((y-.55)/.055,2))];});
// Owner body-kit overlay: confined below the factory grille and lamps. This is
// deliberately a low curved intake surround, not a second bumper in front of one.
grid('hero_kit_lower',60,10,(u,v)=>{const x=(u*2-1)*.800,y=.145+v*.270,round=1-Math.pow(Math.abs(x)/.800,2);return [x,y,-2.114-.058*Math.max(0,round)-.010*v];});
// All honeycomb webs are combined into one mesh, not hundreds of draw calls.
(function honeycomb(){const v=[],f=[],radius=.0215,thickness=.003;
 for(let row=0;row<6;row++)for(let col=0;col<22;col++){
  const cx=(col-10.5)*radius*1.74+(row%2)*radius*.87,cy=(row-2.5)*radius*1.50;
  if(Math.abs(cx)>.414)continue;
  const start=v.length;
  for(const r of [radius,radius-thickness])for(let k=0;k<6;k++){const a=(k/6+.083333)*TAU;v.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r,0]);}
  for(let k=0;k<6;k++)f.push([start+k,start+(k+1)%6,start+6+(k+1)%6,start+6+k]);
 }mesh('hero_honeycomb',v,f,false);
})();
latheX('hero_optic_ring',[[0,.5],[.045,.5],[.085,.45],[.075,.355],[.025,.34],[0,.355]],48);
latheX('hero_exhaust',[[0,.5],[.04,.5],[.065,.46],[.055,.385],[-.43,.385],[-.45,.43]],48);
latheX('hero_steering',[[0,.425],[.10,.44],[.11,.51],[0,.525],[-.1,.51],[-.1,.44],[0,.425]],40);
// Paint remains visibly black under broad studio strips. The clearcoat is a second
// lobe in the material shader, not an excuse to turn the whole body into chrome.
const COLORS={paint:'#05070b',glass:'#071823',black:'#0a0d11',rubber:'#111317',metal:'#aeb8c1',darkmetal:'#47515a',red:'#c01116'};
// The licensed factory shell is kept byte-for-byte as a GLB. We decode only its
// exterior drawables at runtime, map its axes to the game coordinate system, and
// add the owner's front-only kit separately below.
const factoryModel={ready:false,parts:[],roofParts:[],oracleOk:false,oracleError:null,oracleSchema:null,oracleComponentCount:0,oraclePrimitiveCount:0,oracleVertexCount:0,oracleTriangleCount:0,hashVerified:null,ownerReferenceOk:false,ownerReferenceSchema:null,productionContractOk:false,productionContractSchema:null,finishContractOk:false,finishContractSchema:null,finishValidation:null,qualityTier:'richDesktop',contractError:null};
const FACTORY_GLB='assets/vehicles/jetta-mkiv/volkswagen-bora-jetta-mk4-2005.cc-by-4.0.glb';
const FACTORY_ORACLE='assets/vehicles/jetta-mkiv/component-oracle.json';
const BUTTERCUP_OWNER_REFERENCE='contracts/buttercup-owner-reference.json';
const BUTTERCUP_PRODUCTION_CONTRACT='contracts/buttercup-production-contract.json';
const BUTTERCUP_FINISH_CONTRACT='contracts/buttercup-finish-contract.json';
// Audit captures explicitly request software faces. Normal Canvas gameplay keeps
// the proven procedural fallback and does not pay the imported-shell face cost.
const factoryVisualAuditRequested=globalThis.__REBORN_ENABLE_VISUAL_AUDIT__===true||globalThis.__REBORN_ENABLE_ROUTE_AUDIT__===true||new URLSearchParams(location.search).get('visual-audit')==='1'||new URLSearchParams(location.search).get('route-audit')==='1';
function canonicalFactoryComponent(lineage,componentOrder){return componentOrder.find(id=>lineage.includes(id))||null;}
function hexDigest(buffer){return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');}
function factoryStyle(path,component=''){
 const profile=RebornButtercupFinish.materialFor(path,component),material={paint:M.PAINT,glass:M.GLASS,lamp:M.LAMP,metal:M.METAL,rubber:M.RUBBER}[profile.material];
 return [profile.color,material,profile.roughness,profile.metalness,profile.emission,profile.role];
}
function decodeAccessor(doc,bin,index){
 const a=doc.accessors[index],view=doc.bufferViews[a.bufferView],width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 const bytes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType],stride=view.byteStride||width*bytes;
 const read=a.componentType===5126?(o=>bin.getFloat32(o,true)):a.componentType===5125?(o=>bin.getUint32(o,true)):a.componentType===5123?(o=>bin.getUint16(o,true)):a.componentType===5122?(o=>bin.getInt16(o,true)):a.componentType===5121?(o=>bin.getUint8(o)):o=>bin.getInt8(o);
 const base=(view.byteOffset||0)+(a.byteOffset||0),out=new Float32Array(a.count*width);
 for(let i=0;i<a.count;i++)for(let k=0;k<width;k++)out[i*width+k]=read(base+i*stride+k*bytes);
 return {data:out,count:a.count,width};
}
function addFactoryPrimitive(name,doc,bin,primitive){
 const position=decodeAccessor(doc,bin,primitive.attributes.POSITION),normal=primitive.attributes.NORMAL!==undefined?decodeAccessor(doc,bin,primitive.attributes.NORMAL):null;
 const index=primitive.indices!==undefined?decodeAccessor(doc,bin,primitive.indices):{data:Float32Array.from({length:position.count},(_,i)=>i),count:position.count};
 const data=[],faces=[];for(let i=0;i+2<index.count;i+=3){const points=[];for(const raw of [index.data[i],index.data[i+2],index.data[i+1]]){
  const n=raw|0,p=position.data,nx=normal?normal.data[n*3]:0,ny=normal?normal.data[n*3+1]:0,nz=normal?normal.data[n*3+2]:1,point=[p[n*3],p[n*3+2]-.134,p[n*3+1]];
  // GLB: X lateral, Y longitudinal, Z vertical. Game: X lateral, Y vertical, Z longitudinal.
  points.push(point);data.push(...point,nx,nz,ny);
 }if(factoryVisualAuditRequested)faces.push({pts:points,normal:[0,1,0]});}
 R.geometries[name]={data:new Float32Array(data),faces};meta[name]={triangles:data.length/18,vertices:position.count,source:'CC-BY-4.0 GLB'};
 return {vertices:position.count,triangles:Math.floor(index.count/3)};
}
function mergeFactoryMaterialBatches(){
 // The licensed GLB arrives as many small primitives. Keeping every panel is
 // non-negotiable, but drawing each primitive as a separate batch makes the
 // hero car vulnerable to generic batch limits and wastes draw calls. Merge
 // primitives only when their full game material tuple is identical.
 const groups=new Map(),sourceParts=[...factoryModel.parts];
 for(const part of sourceParts){
  const key=[part.color,part.mat,part.rough,part.metal,part.em].join('|');
  if(!groups.has(key))groups.set(key,{style:part,names:[],arrays:[],faces:[],length:0});
  const group=groups.get(key),geometry=R.geometries[part.name];if(!geometry)continue;
  group.names.push(part.name);group.arrays.push(geometry.data);group.faces.push(...geometry.faces);group.length+=geometry.data.length;
 }
 const merged=[];let index=0;
 for(const group of groups.values()){
  const style=group.style,name='mkiv_factory_material_'+String(index++).padStart(2,'0'),data=new Float32Array(group.length);let at=0;
  for(const array of group.arrays){data.set(array,at);at+=array.length;}
  R.geometries[name]={data,faces:group.faces};meta[name]={triangles:data.length/18,source:'CC-BY-4.0 GLB',mergedPrimitives:group.names.length,material:style.mat};
  merged.push({name,color:style.color,mat:style.mat,rough:style.rough,metal:style.metal,em:style.em,role:style.role,sourceParts:group.names.length});
 }
 for(const part of sourceParts){delete R.geometries[part.name];delete meta[part.name];}
 factoryModel.sourcePrimitiveCount=sourceParts.length;factoryModel.materialBatchCount=merged.length;factoryModel.parts=merged;
}
function fitFactorySunroof(){
 const roofY=(x,z)=>{
  let height=-Infinity;
  for(const name of factoryModel.roofParts){const d=R.geometries[name].data;
   for(let i=0;i<d.length;i+=18){
    const ax=d[i],az=d[i+2],bx=d[i+6],bz=d[i+8],cx=d[i+12],cz=d[i+14];
    const den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(den)<1e-10)continue;
    const a=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/den,b=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/den,c=1-a-b;
    if(Math.min(a,b,c)>=-1e-6)height=Math.max(height,a*d[i+1]+b*d[i+7]+c*d[i+13]);
   }
  }
  if(!Number.isFinite(height))throw new Error('Sunroof lies outside the imported roof');
  return height;
 };
 // Sample the curved factory roof in its own coordinates; the procedural shell
 // has a different height. Millimetre offsets keep the glass/gasket on the skin.
 for(const [name,w,d,lift] of [['mkiv_sunroof_gasket',.760,.380,.002],['mkiv_sunroof_glass',.724,.344,.004]]){
  grid(name,24,20,(u,v)=>{const z=(v-.5)*d+.154,r=.035,dz=Math.max(0,Math.abs(z-.154)-(d/2-r)),half=w/2-r+Math.sqrt(Math.max(0,r*r-dz*dz)),x=(u*2-1)*half;return [x,roofY(x,z)+lift,z];},true);
 }
}
async function loadFactoryModel(){
 try{
  const [bytes,oracle,ownerReference,productionContract,finishContract]=await Promise.all([
   fetch(FACTORY_GLB).then(r=>{if(!r.ok)throw new Error('GLB '+r.status);return r.arrayBuffer();}),
   fetch(FACTORY_ORACLE).then(r=>{if(!r.ok)throw new Error('component oracle '+r.status);return r.json();}),
   fetch(BUTTERCUP_OWNER_REFERENCE).then(r=>{if(!r.ok)throw new Error('owner reference '+r.status);return r.json();}),
   fetch(BUTTERCUP_PRODUCTION_CONTRACT).then(r=>{if(!r.ok)throw new Error('production vehicle contract '+r.status);return r.json();}),
   fetch(BUTTERCUP_FINISH_CONTRACT).then(r=>{if(!r.ok)throw new Error('Buttercup finish contract '+r.status);return r.json();})
  ]);
  if(oracle?.schema!=='reborn-mkiv-component-oracle-v1')throw new Error('Unsupported component oracle schema');
  if(!globalThis.RebornVerticalSlice||!globalThis.RebornButtercupFinish)throw new Error('Buttercup contract validators are unavailable');
  const productionValidation=RebornVerticalSlice.validateVehicleContract(productionContract,ownerReference,oracle),finishValidation=RebornButtercupFinish.validateFinishContract(finishContract,productionContract,oracle);
  factoryModel.ownerReferenceOk=true;factoryModel.ownerReferenceSchema=ownerReference.schema;factoryModel.productionContractOk=productionValidation.ok;factoryModel.productionContractSchema=productionContract.schema;factoryModel.finishContractOk=finishValidation.ok;factoryModel.finishContractSchema=finishContract.schema;factoryModel.finishValidation=finishValidation;
  if(bytes.byteLength!==oracle.source.bytes)throw new Error('GLB byte length differs from oracle');
  factoryModel.oracleSchema=oracle.schema;
  if(globalThis.crypto?.subtle){const hash=hexDigest(await crypto.subtle.digest('SHA-256',bytes));factoryModel.hashVerified=hash===oracle.source.sha256;if(!factoryModel.hashVerified)throw new Error('GLB SHA-256 differs from oracle');}
  const view=new DataView(bytes);if(view.getUint32(0,true)!==0x46546c67)throw new Error('Invalid GLB');
  let at=12,doc=null,bin=null;while(at<view.byteLength){const length=view.getUint32(at,true),type=view.getUint32(at+4,true),chunk=bytes.slice(at+8,at+8+length);if(type===0x4e4f534a)doc=JSON.parse(new TextDecoder().decode(chunk));if(type===0x004e4942)bin=new DataView(chunk);at+=8+length;}
  if(!doc||!bin)throw new Error('Incomplete GLB');
  const componentOrder=oracle.contract.componentOrder,expected=new Map(oracle.components.map(component=>[component.id,component])),actual=new Map(componentOrder.map(id=>[id,{primitiveCount:0,vertexCount:0,triangleCount:0}]));
  const exclusions=new Set((oracle.contract.excluded||[]).map(item=>item.nodeIndex+':'+item.meshIndex));
  const parent=[];doc.nodes.forEach((node,i)=>(node.children||[]).forEach(child=>parent[child]=i));
  let count=0;doc.nodes.forEach((node,i)=>{if(node.mesh===undefined)return;const lineage=[];for(let n=i;n!==undefined;n=parent[n])lineage.push(doc.nodes[n].name||'');const component=canonicalFactoryComponent(lineage,componentOrder);if(!component)return;
   if(exclusions.has(i+':'+node.mesh))return;
   const path=lineage.join('/'),style=factoryStyle(path,component),stats=actual.get(component);doc.meshes[node.mesh].primitives.forEach((primitive,part)=>{if(primitive.attributes.POSITION===undefined)return;const name='mkiv_factory_'+i+'_'+part,decoded=addFactoryPrimitive(name,doc,bin,primitive);factoryModel.parts.push({name,component,color:style[0],mat:style[1],rough:style[2],metal:style[3],em:style[4],role:style[5]});if(component==='BoraVR6_roof_plain')factoryModel.roofParts.push(name);stats.primitiveCount++;stats.vertexCount+=decoded.vertices;stats.triangleCount+=decoded.triangles;count++;});
  });
  const mismatches=[];for(const component of componentOrder){const want=expected.get(component),got=actual.get(component);for(const field of ['primitiveCount','vertexCount','triangleCount'])if(got[field]!==want[field])mismatches.push(component+' '+field+' expected '+want[field]+' got '+got[field]);}
  const totals=Array.from(actual.values()).reduce((sum,item)=>({primitiveCount:sum.primitiveCount+item.primitiveCount,vertexCount:sum.vertexCount+item.vertexCount,triangleCount:sum.triangleCount+item.triangleCount}),{primitiveCount:0,vertexCount:0,triangleCount:0});
  for(const [field,key] of [['primitiveCount','sourcePrimitiveCount'],['vertexCount','vertexCount'],['triangleCount','triangleCount']])if(totals[field]!==oracle.totals[key])mismatches.push('total '+field+' expected '+oracle.totals[key]+' got '+totals[field]);
  if(mismatches.length)throw new Error('Component oracle mismatch: '+mismatches.slice(0,8).join('; '));
  if(!count)throw new Error('No oracle-approved exterior meshes found');
  factoryModel.oracleComponentCount=actual.size;factoryModel.oraclePrimitiveCount=totals.primitiveCount;factoryModel.oracleVertexCount=totals.vertexCount;factoryModel.oracleTriangleCount=totals.triangleCount;
  fitFactorySunroof();mergeFactoryMaterialBatches();
  if(factoryModel.materialBatchCount!==oracle.contract.expectedMaterialBatchesAfterRuntimeMerge)throw new Error('Merged material batch count differs from oracle');
  factoryModel.oracleOk=true;factoryModel.ready=true;root.dispatchEvent(new Event('reborn-vehicle-model-ready'));
 }catch(error){for(const part of factoryModel.parts)delete R.geometries[part.name];factoryModel.parts=[];factoryModel.roofParts=[];factoryModel.ready=false;factoryModel.oracleOk=false;factoryModel.ownerReferenceOk=false;factoryModel.productionContractOk=false;factoryModel.finishContractOk=false;factoryModel.oracleError=String(error);factoryModel.contractError=String(error);factoryModel.error=String(error);}
}
loadFactoryModel();
function addOwnerWheels(out,c,add,motion,quality){
 const corners={
  '-1,-1':{travel:motion.suspension.frontLeft,steer:motion.steering.frontLeft},
  '1,-1':{travel:motion.suspension.frontRight,steer:motion.steering.frontRight},
  '-1,1':{travel:motion.suspension.rearLeft,steer:0},
  '1,1':{travel:motion.suspension.rearRight,steer:0}
 };
 for(const z of [-1.29,1.23])for(const s of [-1,1]){
  const axle=z<0?-1:1,corner=corners[s+','+axle],wheelX=z>0?REAR_WHEEL_X:WHEEL_X,wheelBase=transform(c.x,.134,c.z,1,1,1,-c.yaw,(c.pitch||0)+motion.bodyPitch,(c.roll||0)+motion.bodyRoll),wheelRoot=mul(wheelBase,transform(s*wheelX,.316+corner.travel,z,1,1,1,corner.steer)),spin=mul(wheelRoot,transform(0,0,0,s,1,1,0,motion.wheelSpin,0)),tireSpin=mul(spin,transform(TIRE_OUTSET,-TIRE_DROP,0,TIRE_WIDTH_SCALE,1,1));
  const wh=(name,col,mat,rough,metal,par=spin)=>add(name,0,0,0,1,1,1,col,mat,rough,metal,0,0,0,0,par);
  wh('hero_tire','#15191c',M.TIRE,.83,.01,tireSpin);wh('hero_rim','#a6b2bf',M.METAL,.265,.94);wh('hero_rotor','#424a50',M.ROTOR,.56,.75);add('hero_round',s*.060,.063,.155,.035,.129,.065,'#8b2631',M.STANDARD,.43,.55,0,0,0,0,wheelRoot);
  for(let n=0;n<10;n+=quality.spokeStride)for(const offset of [-.030,.030])wh('hero_spoke','#b8c3cd',M.METAL,.285,.95,mul(spin,transform(0,0,0,1,1,.65,0,n/10*TAU+offset,0)));wh('hero_hub','#a9b3bc',M.METAL,.25,.93);add('hero_label',.117,0,0,.072,.072,1,'#ffffff',M.BADGE,.29,.7,0,Math.PI/2,0,0,spin);
  if(quality.lugBolts)for(let n=0;n<5;n++){const a=n/5*TAU;add('hero_bolt',.118,Math.sin(a)*.033,Math.cos(a)*.033,.008,.010,.010,'#292f35',M.METAL,.25,.8,0,0,0,0,spin);}
 }
}
function importedObjects(c,time=0){
 const out=[],motion=RebornButtercupFinish.vehicleMotion(c,time),quality=RebornButtercupFinish.qualityPlan(factoryModel.qualityTier,0),ride=(c.rallyBlend||0)*.15+(c.modeBlend||0)*.06,parent=transform(c.x,.134+ride+motion.bodyHeave,c.z,1,1,1,-c.yaw,(c.pitch||0)+motion.bodyPitch,(c.roll||0)+motion.bodyRoll);
 const add=(name,x,y,z,sx,sy,sz,col,mat=M.STANDARD,rough=.55,metal=0,em=0,ry=0,rx=0,rz=0,par=parent)=>{const m=mul(par,transform(x,y,z,sx,sy,sz,ry,rx,rz)),color=R.rgb(col);color[3]=em;out.push({mesh:name,m,color,surface:[mat,rough,metal,em],x:m[12],y:m[13],z:m[14],radius:3.1,hero:true});};
 for(const part of factoryModel.parts)add(part.name,0,0,0,1,1,1,part.color,part.mat,part.rough,part.metal,part.em);
 // Owner-only modification: a lower intake surround and narrow lip. The model's
 // Mk IV nose, grille, lamps and upper bumper stay visible and unmodified.
 add('hero_kit_lower',0,0,0,1,1,1,COLORS.paint,M.PAINT,.16,.02);add('hero_honeycomb',0,.286,-2.181,1.68,1.13,1,'#1c252b',M.METAL,.46,.38,0,Math.PI);add('hero_round',0,.132,-2.137,1.54,.042,.090,'#111419',M.CARBON,.36,.16);
 // The downloaded shell has a plain roof.  Restore the owner's tinted glass
 // sunroof as a recessed, gasketed overlay instead of pretending it is paint.
 add('mkiv_sunroof_gasket',0,0,0,1,1,1,'#06090d',M.RUBBER,.35);
 add('mkiv_sunroof_glass',0,0,0,1,1,1,'#071a27',M.GLASS,.045,.70);
 // Registration plate sits on the painted bumper-cover strip between the grille
 // and lower intake, never in the grille opening or on the splitter.
 add('hero_plate',0,.318,-2.246,.96,1,1,'#78838e',M.METAL,.19,.9);add('hero_label',0,.318,-2.258,.480,.107,1,'#ffffff',M.PLATE,.4,0,0,Math.PI);addOwnerWheels(out,c,add,motion,quality);
 // Owner trim: carbon-fibre guards are the backing plates; separate chrome
 // handles sit proud of them on all four doors.
 for(const s of [-1,1])for(const z of [-.405,.615]){
  add('hero_round',s*.782,.774,z,.024,.050,.212,'#101318',M.CARBON,.30,.10);
  add('hero_round',s*.807,.796,z,.034,.028,.152,'#c9d0d5',M.METAL,.18,.94);
 }
 // Driver-side AEM cold-air intake remains a close-range detail. Identity-safe
 // lower tiers remove only this hidden hardware, never a factory panel.
 if(quality.intakeHardware){
  add('cylinder',-.675,.468,-1.080,.055,.438,.055,'#c72620',M.METAL,.20,.88,0,0,Math.PI/2);
  add('cylinder',-.570,.528,-.882,.051,.210,.051,'#d32b24',M.METAL,.20,.88,0,0,0,Math.PI/2);
  add('cylinder',-.675,.468,-1.270,.062,.019,.062,'#b7c2c7',M.METAL,.18,.96,0,0,Math.PI/2);
  add('cylinder',-.570,.528,-.975,.057,.018,.057,'#b7c2c7',M.METAL,.18,.96,0,0,0,Math.PI/2);
  add('cone',-.678,.467,-1.360,.118,.170,.118,'#1b2022',M.CARBON,.52,.20,0,0,Math.PI/2);
  add('cylinder',-.678,.467,-1.450,.090,.014,.090,'#b62a25',M.METAL,.25,.72,0,0,Math.PI/2);
 }
 // Identify this Mk IV correctly in chrome on the left side of the trunk.
 // The Bora-specific source decal is excluded while importing above.
 add('hero_label',-.310,.798,2.245,.430,.070,1,'#d3d8de',12,.18,.98);
 // Raised, individual chrome strokes keep the JETTA badge readable in the
 // driving camera as well as in the close inspection view.
 const badgeZ=2.267,badgeY=.798,badgeChrome=(x,y,w,h)=>add('hero_round',x,y,badgeZ,w,h,.012,'#d9e0e5',M.METAL,.13,.99);
 const h=(x,y,w=.068)=>badgeChrome(x,y,w,.008),v=(x,y,hgt=.035)=>badgeChrome(x,y,.008,hgt);
 // J  E  T  T  A — owner-correct chrome trunk lettering, left of center.
 if(quality.raisedBadge){h(-.493,.765,.058);v(-.466,.799,.034);h(-.466,.831,.038);
 v(-.420,.798);h(-.386,.831);h(-.386,.798);h(-.386,.765);
 h(-.304,.831,.072);v(-.304,.798);
 h(-.216,.831,.072);v(-.216,.798);
 h(-.128,.831,.068);h(-.128,.798,.068);v(-.158,.798);v(-.098,.798);}
 const b=c.modeBlend||0,r=c.rallyBlend||0;if(b>.006){for(const s of [-1,1]){add('hero_round',s*(.86+b*.15),.51+b*.03,.131*b,.131*b,.41,1.792,'#35434d',M.METAL,.32,.8);add('hero_round',s*(.96+b*.086),.801,.04,.016,.020,1.42*b,'#48c7ef',M.LAMP,.13,.5,1.3);}add('hero_round',0,.425,-2.278-b*.10,1.739*b,.31,.142,'#35434d',M.METAL,.27,.81);}
 if(r>.006)for(const s of [-1,1])add('cylinder',s*.315,.765,-2.284,.201*r,.105,.201*r,'#eee3c4',M.LAMP,.10,.4,1.8,0,Math.PI/2);
 return out;
}
function objects(c,time=0){
 if(factoryModel.ready)return importedObjects(c,time);
 const out=[],ride=(c.rallyBlend||0)*.15+(c.modeBlend||0)*.06;
 const parent=transform(c.x,.134+ride,c.z,1,BODY_Y,1,-c.yaw,c.pitch||0,c.roll||0);
 function add(name,x,y,z,sx,sy,sz,col,mat=M.STANDARD,rough=.55,metal=0,em=0,ry=0,rx=0,rz=0,par=parent){const m=mul(par,transform(x,y,z,sx,sy,sz,ry,rx,rz));const color=R.rgb(col);color[3]=em;out.push({mesh:name,m,color,surface:[mat,rough,metal,em],x:m[12],y:m[13],z:m[14],radius:Math.max(Math.abs(sx),Math.abs(sy),Math.abs(sz),1)*2.4,hero:true});}
 const part=(name,col=COLORS.paint,mat=M.PAINT,rough=.16,metal=.018)=>add(name,0,0,0,1,1,1,col,mat,rough,metal);
 const box=(x,y,z,w,h,d,col=COLORS.paint,mat=M.PAINT,rough=.18,metal=.025,ry=0,rx=0,rz=0)=>add('hero_round',x,y,z,w,h,d,col,mat,rough,metal,0,ry,rx,rz);
 const line=(a,b,r,col=COLORS.paint,mat=M.PAINT)=>{const d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d),mid=a.map((v,i)=>(v+b[i])/2);add('cylinder',...mid,r,len,r,col,mat,.28,.2,0,Math.atan2(d[0],d[2]),Math.acos(C.clamp(d[1]/len,-1,1)),0);};
 // Street keeps the factory Mk IV rocker and door-line silhouette. The owner's
 // custom coachwork is intentionally concentrated at the front fascia.
 part('hero_top');for(const s of [-1,1]){part('hero_side'+s);for(let k=0;k<2;k++){part('hero_arch'+s+'_'+k);part('hero_liner'+s+'_'+k,'#0c0f12',M.RUBBER,.92,0);}}
 // Chassis / sculpted bumpers / lower intakes, never a stretched cube for the main shell.
 box(0,.341,.02,1.49,.12,3.46,COLORS.black,M.RUBBER,.88);
 part('hero_bumper_front');part('hero_bumper_rear');part('hero_trunk_face');part('hero_nose_brow');
 box(0,.162,-2.178,1.66,.075,.182,'#101316',M.CARBON,.32,.18);
 box(0,.162,2.056,1.59,.078,.24,'#171a20',M.CARBON,.40,.15);
 box(0,.354,-2.218,.865,.252,.018,'#080b0e',M.RUBBER,.85);
 for(const s of [-1,1]){box(s*.631,.325,-2.218,.324,.22,.018,'#06090d',M.RUBBER,.8);}
 add('hero_honeycomb',0,.348,-2.271,1,1,1,'#434a50',M.METAL,.37,.76,0,Math.PI);
 box(0,.341,-2.238,.866,.256,.010,'#030508',M.RUBBER,.96);
 // An interior is visible through the tinted glass; it is geometry, not a painted window.
 for(const s of [-1,1]){box(s*.343,1.168,-.055,.279,.298,.124,'#151a22',M.RUBBER,.95);box(s*.343,1.356,-.045,.172,.143,.106,'#1d232a',M.RUBBER,.95);box(s*.34,1.295,.70,.178,.135,.09,'#191e26',M.RUBBER,.95);}
 box(0,1.134,.744,1.29,.227,.15,'#151a22',M.RUBBER,.98);box(0,1.093,-.694,1.32,.17,.233,'#171c24',M.RUBBER,.9);box(-.41,1.17,-.523,.246,.042,.135,'#0e131a',M.RUBBER,.9);
 part('hero_roof');part('hero_windshield',COLORS.glass,14,.115,.04);part('hero_backglass',COLORS.glass,14,.13,.04);
 for(const s of [-1,1]){
  for(const j of [0,1])part('hero_glass'+s+'_'+j,COLORS.glass,14,.12,.04);
  for(const name of ['apillar','bpillar','cpillar'])part('hero_'+name+s);
  line([s*.623,1.458,-.412],[s*.625,1.457,.578],.016,'#101418',M.RUBBER);
  line([s*.765,1.049,-1.012],[s*.765,1.049,1.186],.020,'#171b20',M.RUBBER);
  line([s*.879,.71,-.87],[s*.882,.71,.79],.019,'#3a4046',M.RUBBER);
  // Door shut-lines / four pull handles / indicator repeaters.
  for(const z of [-.92,.10,.96])line([s*(width(z)+.009),.785,z],[s*(width(z)+.007),1.021,z],.008,'#020405',M.RUBBER);
  line([s*.879,.43,.102],[s*.883,1.013,.102],.009,'#030507',M.RUBBER);
  for(const z of [-.08,.80]){box(s*.883,.927,z,.025,.030,.150,'#080b0e',M.RUBBER);box(s*.895,.942,z,.039,.022,.118,'#1e252b',M.PAINT,.23,.04);}
  box(s*.886,.869,-1.075,.017,.035,.074,'#c59748',M.LAMP,.2,.4);
  box(s*.829,1.089,-.778,.151,.044,.054,COLORS.black,M.RUBBER);
  add('hero_mirror',s*.944,1.142,-.774,s,1,1,'#bbc4ce',M.METAL,.24,.91);
  box(s*.944,1.135,-.666,.224,.087,.012,'#6c8590',M.GLASS,.07,.92);
 }
 add('hero_sunroof',0,1.492,.028,1,1,1,'#0b1014',M.RUBBER,.4);
 add('hero_sunroof',0,1.501,.028,.92,1,.90,'#10232c',M.GLASS,.07,.65);
 // Cowl wipers and pressed shut-lines are geometry and follow the body, not the camera.
 for(const sign of [-1,1]){
  line([sign*.20,1.087,-.986],[sign*.54,1.129,-.925],.016,'#12161b',M.RUBBER);
  line([sign*.12,1.102,-.972],[sign*.65,1.145,-.915],.014,'#191f25',M.RUBBER);
  for(let i=0;i<22;i++){
   const za=-2.06+i/22*1.07,zb=-2.06+(i+1)/22*1.07;
   const xa=sign*width(za)*.815,xb=sign*width(zb)*.815;
   line([xa,upper(xa,za)+.0015,za],[xb,upper(xb,zb)+.0015,zb],.004,'#010205',M.RUBBER);
  }
 }
 line([-.68,upper(-.68,-1.0)+.002,-1.0],[.68,upper(.68,-1.0)+.002,-1.0],.005,'#020406',M.RUBBER);
 // A real steering rim, column and spokes visible behind the tinted front glass.
 add('hero_steering',-.42,1.183,-.537,.20,.25,.25,'#12161b',M.RUBBER,.88,0,0,Math.PI/2,.28);
 line([-.42,1.10,-.66],[-.42,1.18,-.537],.048,'#192129',M.RUBBER);
 for(const sign of [-1,1])line([-.42,1.183,-.54],[-.42+sign*.099,1.20,-.54],.02,'#333c44',M.METAL);
 // Small rear-window heating wires do not overpower the tint.
 for(let j=0;j<7;j++){const v=.22+j*.085,z=C.lerp(.568,1.174,v),half=C.lerp(.617,.743,v)*.91,y=C.lerp(1.454,1.060,v)+.014;
  line([-half,y,z+.007],[half,y,z+.007],.0018,'#665948',M.STANDARD);
 }
 // Broad rectangular Mk IV lamp housings: two muted projector bowls sit behind
 // each smoked lens instead of reading as four exposed round headlights.
 for(const s of [-1,1]){
  add('hero_lampbox',s*.55,.824,-2.110,1,1,1,'#3f4a54',M.METAL,.28,.62);
  box(s*.55,.824,-2.166,.474,.201,.026,'#1c2935',M.GLASS,.16,.16);
  for(const j of [0,1]){const x=s*(.433+j*.211),r=j?.148:.137;
   add('hero_optic_ring',x,.828,-2.197,r,r,r,'#65727c',M.METAL,.32,.65,0,Math.PI/2);
   add('cylinder',x,.828,-2.207,r*.76,.012,r*.76,'#708291',M.LAMP,.24,.08,.16,0,Math.PI/2);
   add('hero_sphere',x,.828,-2.218,r*.58,r*.58,.026,'#b5c5d0',M.LAMP,.22,.06,.22);
  }
  box(s*.642,.328,-2.283,.174,.061,.017,'#a7b3bd',M.METAL,.25,.74);
  box(s*.642,.328,-2.294,.135,.041,.011,'#d5e2e7',M.LAMP,.28,.03,.42);
  const braking=!!c.braking,tailZ=rearZ(s*.618,.83)+.018;
  // Smoked aftermarket reflector/projector assemblies: a charcoal lens, two
  // recessed red projectors, and a restrained clear reverse reflector below.
  add('hero_taillamp',s*.618,.833,tailZ,1,1,1,'#252027',M.GLASS,.12,.50);
  add('hero_lens_strip',s*.618,.909,tailZ+.035,.282,.042,.016,'#531923',M.OPTIC,.22,.23,braking?1.35:.18);
  for(const dx of [-.072,.072])add('hero_sphere',s*.618+dx,.848,tailZ+.042,.050,.050,.015,'#4b1720',M.OPTIC,.17,.46,braking?1.65:.17);
  add('hero_lens_strip',s*.618,.774,tailZ+.035,.254,.035,.016,'#929ba1',M.OPTIC,.19,.42,c.forwardSpeed<-.3?1.1:.025);
  // Lamp seams remain physical geometry even with post-processing disabled.
 }
 box(0,.855,-2.182,.516,.195,.018,'#070a0d',M.RUBBER);
 // The Mk IV grille reads as a shallow framed stack of bright horizontal slats;
 // keep the black cavity behind it so the front remains a car, not a flat decal.
 box(0,.838,-2.196,.538,.206,.018,'#151a1f',M.RUBBER,.82,0);
 for(let j=0;j<6;j++)box(0,.757+j*.034,-2.219,.516,.010,.018,'#a8b2ba',M.METAL,.25,.84);
 line([-.505,.756,-2.222],[-.505,.928,-2.222],.006,'#a8b2ba',M.METAL);
 line([ .505,.756,-2.222],[ .505,.928,-2.222],.006,'#a8b2ba',M.METAL);
 // Physical front/rear registration plates with a texture atlas, not DOM text floating above the car.
 for(const front of [false,true]){
  const z=front?-2.284:2.228,y=front?.58:.770;
  add('hero_plate',0,y,z,.96,1,1,'#78838e',M.METAL,.19,.9);
  add('hero_label',0,y,z+(front?-.012:.012),.480,.107,1,'#ffffff',M.PLATE,.4,0,0,front?Math.PI:0);
 }
 // Round medallions and unobtrusive JETTA / MK IV text. No invented engine trim badge.
 for(const front of [false,true]){
  const z=front?-2.212:2.223,y=front?.88:.973;
  add('cylinder',0,y,z,.097,.016,.097,'#b7c2ca',M.METAL,.16,.97,0,0,Math.PI/2);
  add('hero_label',0,y,z+(front?-.011:.011),.085,.085,1,'#ffffff',M.BADGE,.21,.8,0,front?Math.PI:0);
 }
 add('hero_label',-.465,.949,2.225,.224,.036,1,[.7,.75,.8,0],12,.3,.8);
 add('hero_label',.425,.949,2.225,.163,.032,1,[.7,.75,.8,0],13,.3,.8);
 // Factory trunk shut-line and single exhaust tip; Street has no rear kit.
 box(0,.982,2.126,1.414,.012,.014,'#090c10',M.RUBBER,.85,0);
 add('hero_exhaust',-.574,.205,2.315,.17,.17,.17,'#b8c1c7',M.METAL,.24,.98,0,-Math.PI/2);
 add('cylinder',-.574,.205,2.321,.128,.018,.128,'#050709',M.RUBBER,.94,0,0,0,Math.PI/2);
 for(const z of [-1.29,1.23])for(const s of [-1,1]){
  const wheelBase=transform(c.x,.134,c.z,1,1,1,-c.yaw,c.pitch||0,c.roll||0);
  const wheelRoot=mul(wheelBase,transform(s*(z>0?REAR_WHEEL_X:WHEEL_X),.355,z,1,1,1,z<0?-c.steer*.40:0));
  const spin=mul(wheelRoot,transform(0,0,0,s,1,1,0,(c.wheelSpin||0),0)),tireSpin=mul(spin,transform(TIRE_OUTSET,-TIRE_DROP/BODY_Y,0,TIRE_WIDTH_SCALE,1,1));
  const wh=(name,col,mat,rough,metal,par=spin)=>add(name,0,0,0,1,1,1,col,mat,rough,metal,0,0,0,0,par);
  wh('hero_tire','#15191c',M.TIRE,.83,.01,tireSpin);
  wh('hero_rim','#a6b2bf',M.METAL,.265,.94);
  const fixed=mul(wheelRoot,transform(0,0,0,s,1,1));
  wh('hero_rotor','#424a50',M.ROTOR,.56,.75);
  add('hero_round',s*.060,.063,.155,.035,.129,.065,'#8b2631',M.STANDARD,.43,.55,0,0,0,0,wheelRoot);
  for(let n=0;n<10;n++)for(const offset of [-.030,.030]){
   const spoke=mul(spin,transform(0,0,0,1,1,.65,0,n/10*TAU+offset,0));wh('hero_spoke','#b8c3cd',M.METAL,.285,.95,spoke);
  }
  wh('hero_hub','#a9b3bc',M.METAL,.25,.93);
  add('hero_label',.117,0,0,.072,.072,1,'#ffffff',M.BADGE,.29,.7,0,Math.PI/2,0,0,spin);
  for(let n=0;n<5;n++){const a=n/5*TAU;add('hero_bolt',.118,Math.sin(a)*.033,Math.cos(a)*.033,.008,.010,.010,'#292f35',M.METAL,.25,.8,0,0,0,0,spin);}
 }
 const b=c.modeBlend||0,r=c.rallyBlend||0;
 if(b>.006){
  for(const s of [-1,1]){
   box(s*(.86+b*.15),.51+b*.03,.04,.131*b,.41,1.792,'#35434d',M.METAL,.32,.8);
   add('hero_round',s*(.96+b*.086),.801,.04,.016,.020,1.42*b,'#48c7ef',M.LAMP,.13,.5,1.3);
   box(s*.559,1.056+b*.065,-1.552,.382*b,.051,.564,'#3c4c56',M.METAL,.31,.82);
  }
  box(0,.425,-2.278-b*.10,1.739*b,.31,.142,'#35434d',M.METAL,.27,.81);
  add('hero_round',0,.59,-2.38-b*.1,1.297*b,.023,.022,'#5bd2f2',M.LAMP,.13,.4,1.6);
  box(0,1.047+b*.158,1.58,.705*b,.151,.451,'#344853',M.METAL,.26,.83);
  add('cylinder',0,1.16+b*.17,1.56,.243*b,.07,.243*b,'#70d9f3',M.LAMP,.1,.5,1.8);
  box(0,1.11+b*.25,1.93,1.6*b,.058,.263,'#2d3f4c',M.CARBON,.24,.7);
 }
 if(r>.006){for(const s of [-1,1]){add('cylinder',s*.315,.765,-2.284,.201*r,.105,.201*r,'#eee3c4',M.LAMP,.10,.4,1.8,0,Math.PI/2);box(s*.862,.209,1.614,.24,.298*r,.041,'#161a1d',M.RUBBER,.9);}}
 return out;
}
root.RebornVehicle={objects,meta,M,mesh,grid,rounded,width,top,bottom,upper,sideX,rearZ,WHEEL_X,REAR_WHEEL_X,AXLES,ARCH,WHEEL_Y,BODY_Y,setQualityTier:tier=>{factoryModel.qualityTier=RebornButtercupFinish.qualityPlan(tier,0).tier;return factoryModel.qualityTier;},factoryStats:()=>({ready:factoryModel.ready,oracleOk:factoryModel.oracleOk,oracleSchema:factoryModel.oracleSchema,oracleComponents:factoryModel.oracleComponentCount||0,sourcePrimitives:factoryModel.sourcePrimitiveCount||0,oraclePrimitives:factoryModel.oraclePrimitiveCount||0,oracleVertices:factoryModel.oracleVertexCount||0,oracleTriangles:factoryModel.oracleTriangleCount||0,materialBatches:factoryModel.materialBatchCount||0,materialRoles:[...RebornButtercupFinish.MATERIAL_ROLES],hashVerified:factoryModel.hashVerified,ownerReferenceOk:factoryModel.ownerReferenceOk,ownerReferenceSchema:factoryModel.ownerReferenceSchema,productionContractOk:factoryModel.productionContractOk,productionContractSchema:factoryModel.productionContractSchema,finishContractOk:factoryModel.finishContractOk,finishContractSchema:factoryModel.finishContractSchema,qualityTier:factoryModel.qualityTier,identitySafeLod:true,deterministicSuspension:true,ackermannSteering:true,contractError:factoryModel.contractError||null,oracleError:factoryModel.oracleError||null,error:factoryModel.error||null})};
})(globalThis);

