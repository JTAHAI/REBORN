
/* Instanced WebGL2 scene + a dependency-free Canvas 3D compatibility renderer.
   North Berwick Build 009 adds oriented footprints, recognizable hero landmarks, open-land context,
   procedural New England streetscapes, and attributed facade reference textures. */
(function(root){
'use strict';
const C=root.RebornCore,A=root.RebornWorldAtmosphere;
const I=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mul(a,b){const r=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)r[j*4+i]=a[i]*b[j*4]+a[4+i]*b[j*4+1]+a[8+i]*b[j*4+2]+a[12+i]*b[j*4+3];return r;}
function transform(x,y,z,sx=1,sy=1,sz=1,ry=0,rx=0,rz=0){
 const cy=Math.cos(ry),syy=Math.sin(ry),cx=Math.cos(rx),sxx=Math.sin(rx),cz=Math.cos(rz),szz=Math.sin(rz);
 return new Float32Array([(cy*cz+syy*sxx*szz)*sx,cx*szz*sx,(-syy*cz+cy*sxx*szz)*sx,0,
 (-cy*szz+syy*sxx*cz)*sy,cx*cz*sy,(syy*szz+cy*sxx*cz)*sy,0,syy*cx*sz,-sxx*sz,cy*cx*sz,0,x,y,z,1]);
}
const point=(m,p)=>[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];
const norm=v=>{const d=Math.hypot(...v)||1;return v.map(x=>x/d);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function lookAt(eye,target){const z=norm(eye.map((x,i)=>x-target[i])),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);}
function perspective(fov,aspect,near=.35,far=1800){const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);}
const rgb=hex=>{if(Array.isArray(hex))return hex;let h=hex.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');return [parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255,0];};
const emissive=(hex,e=.7)=>{const c=rgb(hex).slice();c[3]=e;return c;};
function geometry(vertices,faces){
 const data=[];const fs=[];
 for(const face of faces){const pts=face.map(i=>vertices[i]);const a=pts[0],b=pts[1],c=pts[2],normal=norm(cross(b.map((v,i)=>v-a[i]),c.map((v,i)=>v-a[i])));
  fs.push({pts,normal});for(let i=1;i<pts.length-1;i++)for(const p of [pts[0],pts[i],pts[i+1]])data.push(...p,...normal);
 }return {data:new Float32Array(data),faces:fs};
}
const boxVerts=[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]];
const boxFaces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]];
function cylinder(sides=10,top=.5){const v=[],f=[];for(let i=0;i<sides;i++){const a=i/sides*Math.PI*2;v.push([Math.cos(a)*.5,-.5,Math.sin(a)*.5],[Math.cos(a)*top,.5,Math.sin(a)*top]);}for(let i=0;i<sides;i++){const n=(i+1)%sides;f.push(top===0?[i*2,i*2+1,n*2]:[i*2,i*2+1,n*2+1,n*2]);}f.push(Array.from({length:sides},(_,i)=>i*2));if(top>0)f.push(Array.from({length:sides},(_,i)=>(sides-i-1)*2+1));return geometry(v,f);}
function bodyGeometry(){const verts=[],faces=[];const zs=[-2.20,-1.93,1.92,2.19],ws=[.73,.88,.87,.74],ys=[.91,1.08,1.07,.92];for(let i=0;i<4;i++)verts.push([-ws[i],.49,zs[i]],[ws[i],.49,zs[i]],[ws[i],ys[i]-.1,zs[i]],[ws[i]-.10,ys[i],zs[i]],[-ws[i]+.10,ys[i],zs[i]],[-ws[i],ys[i]-.1,zs[i]]);faces.push([0,5,4,3,2,1]);faces.push([18,19,20,21,22,23]);for(let j=0;j<3;j++)for(let i=0;i<6;i++)faces.push([j*6+i,j*6+(i+1)%6,(j+1)*6+(i+1)%6,(j+1)*6+i]);return geometry(verts,faces);}
const geometries={
 box:geometry(boxVerts,boxFaces),cylinder:cylinder(12),cone:cylinder(7,0),body:bodyGeometry(),
 cabin:geometry([[-.77,1.03,-1.04],[.77,1.03,-1.04],[.65,1.48,-.43],[-.65,1.48,-.43],[-.76,1.03,1.25],[.76,1.03,1.25],[.65,1.48,.58],[-.65,1.48,.58]],boxFaces)
};
// Unit roof shells. The base is y=0 and the ridge/apex reaches y=.5 so callers
// can scale roof rise independently from footprint width/depth.
geometries.gableRoof=geometry([
 [-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[0,.5,-.5],[0,.5,.5]
],[[0,4,5,3],[1,2,5,4],[0,1,4],[3,5,2],[0,3,2,1]]);
geometries.hipRoof=geometry([
 [-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[0,.5,0]
],[[0,1,4],[1,2,4],[2,3,4],[3,0,4],[0,3,2,1]]);
geometries.wedge=geometry([
 [-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5],[-.5,.5,.5],[.5,.5,.5]
],[[0,1,5,4],[1,2,5],[2,3,4,5],[3,0,4],[0,3,2,1]]);

function object(mesh,x,y,z,sx,sy,sz,color,ry=0,rx=0,rz=0,parent=null){const mat=transform(x,y,z,sx,sy,sz,ry,rx,rz);const m=parent?mul(parent,mat):mat;return {mesh,m,color:rgb(color),x:m[12],y:m[13],z:m[14],radius:Math.max(sx,sy,sz)*.9};}
function convexHull(points){
 const pts=points.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])).map(p=>[p[0],p[1]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(pts.length<3)return pts;
 const cross2=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lower=[],upper=[];
 for(const p of pts){while(lower.length>=2&&cross2(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(upper.length>=2&&cross2(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}lower.pop();upper.pop();return lower.concat(upper);
}
function contextGeometry(name,features,y=.01,maxFeatures=140){
 const verts=[],faces=[];let count=0;for(const feature of features||[]){if(count++>=maxFeatures)break;const raw=feature.points||feature;const points=(Array.isArray(raw?.[0]?.[0])?raw.flat(4):raw).filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]));const hull=convexHull(points);if(hull.length<3)continue;const start=verts.length;for(const p of hull)verts.push([p[0],y,p[1]]);faces.push(Array.from({length:hull.length},(_,i)=>start+i));}
 if(!verts.length)return null;geometries[name]=geometry(verts,faces);return name;
}
function buildWorld(world){
 const out=[];const add=(...a)=>{const o=object(...a);out.push(o);return o;};
 if(world.northBerwick){
  const M=root.RebornVehicle.M;
  const b=world.bounds,cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,landmarks=new Map(world.landmarks.map(l=>[l.id,l]));
  const place=(mesh,x,y,z,sx,sy,sz,col,ry=0,mat=M.STANDARD,rough=.72,metal=.03,em=0,rx=0,rz=0,hero=false)=>{const o=add(mesh,x,y,z,sx,sy,sz,col,ry,rx,rz);o.surface=[mat,rough,metal,em];if(hero)o.hero=true;return o;};
  const local=(base,lx,y,lz,sx,sy,sz,col,mat=M.STANDARD,rough=.72,metal=.03,em=0,mesh='box',extraYaw=0)=>{const co=Math.cos(base.yaw||0),si=Math.sin(base.yaw||0),x=base.x+co*lx+si*lz,z=base.z-si*lx+co*lz;return place(mesh,x,y,z,sx,sy,sz,col,(base.yaw||0)+extraYaw,mat,rough,metal,em);};
  const frontInfo=base=>{const yaw=Number.isFinite(base.frontYaw)?base.frontYaw:base.yaw||0,nx=Math.sin(yaw),nz=Math.cos(yaw),tx=Math.cos(yaw),tz=-Math.sin(yaw),ax=[Math.cos(base.yaw||0),-Math.sin(base.yaw||0)],az=[Math.sin(base.yaw||0),Math.cos(base.yaw||0)],extent=Math.abs(nx*ax[0]+nz*ax[1])*base.w/2+Math.abs(nx*az[0]+nz*az[1])*base.d/2,width=Math.abs(tx*ax[0]+tz*ax[1])*base.w+Math.abs(tx*az[0]+tz*az[1])*base.d;return{yaw,nx,nz,tx,tz,extent,width,x:base.x+nx*(extent+.08),z:base.z+nz*(extent+.08)};};
  const facade=(base,index,w,h,y=.0,offset=.13)=>{const f=frontInfo(base),o=place('hero_label',f.x+f.nx*offset,y||h/2,f.z+f.nz*offset,w,h,1,'#ffffff',f.yaw,M.TOWNPHOTO,index,0,0,0,0,true);o.compatibilityHidden=true;return o;};
  const lamp=(x,y,z,em=1.8)=>place('box',x,y,z,.72,.10,.22,'#ffe0ae',0,M.LAMP,.25,.05,em);
  const roadPad=(base,w,d,front=0)=>{const f=frontInfo(base),x=base.x+f.nx*front,z=base.z+f.nz*front;return place('box',x,.055,z,w,.09,d,'#475158',base.yaw,M.ROAD,.80,.03);};
  const windowBand=(base,y,count=4,frontOnly=true,col='#bed2d8')=>{const f=frontInfo(base),usable=Math.max(4,f.width-2),step=usable/count;for(let i=0;i<count;i++){const lateral=-usable/2+step*(i+.5),x=f.x+f.tx*lateral,z=f.z+f.tz*lateral;place('box',x,y,z,Math.min(1.45,step*.62),1.15,.10,col,f.yaw,M.GLASS,.18,.32,(i+base.color)%3===0?.14:0);}};
  const roof=(base,wallH,type=base.roofType||'gable',col='#3d4749',rise=2.25)=>{if(type==='flat'){place('box',base.x,wallH+.18,base.z,base.w+.55,.36,base.d+.55,col,base.yaw,M.STANDARD,.86,.02);return;}place(type==='hip'?'hipRoof':'gableRoof',base.x,wallH,base.z,base.w+.75,rise*2,base.d+.75,col,base.yaw,M.STANDARD,.83,.02);};
  const porch=(base,width=5,depth=2.2)=>{const f=frontInfo(base),x=base.x+f.nx*(f.extent+depth/2),z=base.z+f.nz*(f.extent+depth/2);place('box',x,.18,z,width,.28,depth,'#77756b',f.yaw,M.STANDARD,.90);place('box',x,2.35,z,width+.3,.18,depth+.2,'#4e5651',f.yaw,M.STANDARD,.84);for(const side of [-1,1])place('cylinder',x+f.tx*side*(width/2-.35),1.25,z+f.tz*side*(width/2-.35),.12,2.25,.12,'#e4e2d5',0,M.STANDARD,.65);};
  const house=(base)=>{const wallH=Math.max(3.1,Math.min(base.h,base.stories*3.05)),palette=[['#d5d1c0','#4e5554'],['#c6c9c3','#454d50'],['#b8a88f','#494840'],['#ced6cf','#3d4946'],['#b7c4c2','#4c4d4a'],['#cabfa9','#554a43']][base.color%6],foundation=.48;place('box',base.x,foundation/2,base.z,base.w+.15,foundation,base.d+.15,'#676961',base.yaw,M.STANDARD,.92);place('box',base.x,foundation+wallH/2,base.z,base.w,wallH,base.d,palette[0],base.yaw,M.STANDARD,.84);roof(base,foundation+wallH,base.roofType,palette[1],Math.min(2.8,1.2+Math.min(base.w,base.d)*.11));
   if(base.detailTier>0){const f=frontInfo(base),floors=Math.min(base.stories,3);for(let floor=0;floor<floors;floor++)windowBand(base,foundation+1.65+floor*2.65,Math.max(2,Math.min(6,Math.floor(f.width/3.2))));const dx=f.x-f.nx*.02,dz=f.z-f.nz*.02;place('box',dx,1.35,dz,1.15,2.35,.12,'#4b3d31',f.yaw,M.STANDARD,.76);if(base.detailTier>1){porch(base,Math.min(7,f.width*.54),2.1);local(base,base.w*.25,wallH+1.1,0,.45,3.2,.45,'#6a4c3c',M.BRICK,.90);const mx=f.x+f.tx*(f.width*.37),mz=f.z+f.tz*(f.width*.37);place('cylinder',mx,.65,mz,.07,1.3,.07,'#6c6251');place('box',mx+f.nx*.04,1.22,mz+f.nz*.04,.38,.24,.32,'#525a55',f.yaw,M.METAL,.58,.35);}}
  };
  const commercial=(base)=>{const wall=Math.max(4.2,Math.min(base.h,12)),brick=base.style==='brickIndustrial'||base.archetype==='commercial',col=brick?'#7d5143':['#7e8984','#6f807d','#887d69','#75817d','#7e756a','#697c7b'][base.color%6];place('box',base.x,wall/2,base.z,base.w,wall,base.d,col,base.yaw,brick?M.BRICK:M.STANDARD,brick?.90:.80);roof(base,wall,'flat',brick?'#4f4640':'#495552',.5);if(base.detailTier>0){windowBand(base,Math.min(3.1,wall*.5),Math.max(2,Math.min(9,Math.floor(frontInfo(base).width/4))),true,brick?'#879ba1':'#a2b5b8');}}
  const parkingRows=(x,z,w,d,yaw,rows=3)=>{place('box',x,.035,z,w,.07,d,'#465055',yaw,M.ROAD,.82,.04);const co=Math.cos(yaw),si=Math.sin(yaw);for(let r=0;r<rows;r++){const lz=-d/2+(r+1)*d/(rows+1);for(let lx=-w/2+4;lx<w/2-3;lx+=3.2){const px=x+co*lx+si*lz,pz=z-si*lx+co*lz;place('box',px,.10,pz,.055,.018,2.35,'#d5d8cf',yaw,M.STANDARD,.68);}}};
  const heroBuilding=(base)=>{const id=base.landmarkId,l=landmarks.get(id)||{},bx=Number.isFinite(base.heroX)?base.heroX:base.x,bz=Number.isFinite(base.heroZ)?base.heroZ:base.z,hero={...base,x:bx,z:bz};
   if(id==='town-office-police'){
    place('box',hero.x,hero.h/2,hero.z,hero.w,hero.h,hero.d,'#965747',hero.yaw,M.BRICK,.9);roof(hero,hero.h,'hip','#666964',3.5);
    for(const sx of [-6,6])local(hero,sx,13.4,-3,1.5,3,1.8,'#815041',M.BRICK,.9);
    for(const y of [3.7,7.8])windowBand(hero,y,7);
    local(hero,0,11.8,6,4.3,1.3,2.1,'#666964');local(hero,0,11.8,7.08,3.5,.8,.08,'#536977',M.GLASS,.3);
    local(hero,0,1.5,hero.d/2+.10,1.7,2.8,.18,'#dfd6bd');local(hero,0,3.15,hero.d/2+.65,2.8,.4,1.3,'#7c3034');
    // Parking is to the left of the entrance; retain the lawn to the right.
    const f=frontInfo(hero);parkingRows(hero.x+f.nx*35-f.tx*9,hero.z+f.nz*35-f.tz*9,20,46,f.yaw,2);
    local(hero,2,.13,34,1.5,.16,45,'#bdbaab');local(hero,10,5,39,.10,10,.10,'#bbc3c0',M.METAL,.4,.6);return;
   }
   if(id==='hurd-manor'){hero.w=29;hero.d=22;hero.h=9.7;place('box',hero.x,5.1,hero.z,22,10.2,19,'#a9a9a2',hero.yaw,M.STANDARD,.84);roof({...hero,w:22,d:19},10.2,'gable','#343d43',4);local(hero,9.8,5.0,1,10,10,13,'#aaa9a1',M.STANDARD,.84);roof({...hero,x:hero.x+Math.cos(hero.yaw)*9.8+Math.sin(hero.yaw)*1,z:hero.z-Math.sin(hero.yaw)*9.8+Math.cos(hero.yaw)*1,w:10,d:13},10,'gable','#343d43',3.6);local(hero,-7.3,7.0,-1.8,2.6,14,2.6,'#6f4335',M.BRICK,.9);porch(hero,12,3.0);facade(hero,1,30,19,8.7);return;}
   if(id==='olde-woolen-mill'){hero.w=75;hero.d=25;hero.h=13.5;place('box',hero.x,6.75,hero.z,75,13.5,25,'#824b3c',hero.yaw,M.BRICK,.92);roof(hero,13.5,'gable','#3c4243',4.2);local(hero,3,14.5,-1,10,29,10,'#794536',M.BRICK,.92);local(hero,3,30,-1,5,3,5,'#d0d1c8',M.STANDARD,.78);local(hero,-31,9,4,18,9,17,'#784638',M.BRICK,.92);const f=frontInfo(hero);const stackX=hero.x-f.tx*35-f.nx*18,stackZ=hero.z-f.tz*35-f.nz*18;place('cylinder',stackX,17,stackZ,2.2,34,2.2,'#704538',0,M.BRICK,.95);facade(hero,2,76,24,11.8);const parkX=hero.x+f.nx*50,parkZ=hero.z+f.nz*50;parkingRows(parkX,parkZ,85,34,f.yaw,3);return;}
   if(id==='cumberland-farms'){
    roadPad(hero,36,43,4);
    local(hero,0,1.7,0,hero.w,3.4,hero.d,'#815847',M.BRICK,.9);
    local(hero,0,3.85,0,hero.w+.45,.9,hero.d+.45,'#e4e3d9');
    local(hero,0,1.65,hero.d/2+.04,hero.w-2,2.9,.12,'#4a626b',M.GLASS,.3,.15);
    local(hero,0,.14,hero.d/2+1,hero.w+2,.26,2,'#aaa89c');
    for(let x=-10;x<=10;x+=2){local(hero,x,1.6,hero.d/2+.14,.10,3.1,.15,'#e5e5dc');local(hero,x,.8,hero.d/2+1.5,.12,1.5,.12,'#dedfd7',M.STANDARD,.7,0,0,'cylinder');}
    // Main Street canopy in front; white service wall faces Market Street behind.
    local(hero,0,1.6,-hero.d/2-.03,hero.w,3.2,.12,'#d8dcd6');
    local(hero,-4,4.6,17,21,.65,9,'#e8e6dd');
    for(const x of [-11,3])for(const z of [14.5,19.5])local(hero,x,2.15,z,.55,4.3,.55,'#dddccf');
    for(const x of [-8,0]){local(hero,x,.18,17,2.6,.3,5,'#b0b0a3');local(hero,x,1.2,17,.8,2,.7,'#d6dcd8');local(hero,x,1.65,17.38,.6,.5,.06,'#263c41');local(hero,x,.65,17.4,.75,.55,.05,'#5d996a');}
    for(const x of [-10,10])local(hero,x,1.1,-hero.d/2-1,.12,2.2,.12,'#d9ddd6');return;
   }
   if(id==='fire-department'){
    local(hero,0,hero.h/2,0,hero.w,hero.h,hero.d,'#925543',M.BRICK,.9);roof(hero,hero.h,'flat','#a19a78');
    for(const x of [-6,0,6]){local(hero,x,2.5,hero.d/2+.08,4.7,4.8,.14,'#dbddd8',M.METAL,.6);for(const dx of [-1.3,0,1.3])local(hero,x+dx,2.8,hero.d/2+.17,1,.35,.06,'#354548');}
    for(const x of [-9,-3,3,9])local(hero,x,2.6,hero.d/2+.22,.55,5.2,.45,'#c8bea0');
    local(hero,0,5.25,hero.d/2+.24,hero.w+.3,.6,.55,'#c5ba9c');windowBand(hero,7.55,5);
    local(hero,0,10.7,hero.d/2-.1,5,.65,.5,'#c5ba9c');roadPad(hero,21,12,13.5);return;
   }
   // Provisional site massing for the newly identified businesses. Refine from
   // the owner's forthcoming street-level video; these are not scan assets.
   if(['aroma-joes','north-berwick-crossing','kennebunk-savings','post-office'].includes(id)){
    const plaza=id==='north-berwick-crossing',bank=id==='kennebunk-savings',aroma=id==='aroma-joes';
    local(hero,0,hero.h/2,0,hero.w,hero.h,hero.d,bank?'#935d4e':'#d4d2c4',bank?M.BRICK:M.STANDARD,.88);
    local(hero,0,.45,0,hero.w+.05,.9,hero.d+.05,aroma?'#87969b':'#885e50',M.BRICK,.9);
    const rise=plaza?3.4:2.3;
    if(id==='post-office')roof(hero,hero.h,'gable','#6c716a',rise);
    else local(hero,0,hero.h,0,hero.d+.5,rise*2,hero.w+.5,'#626967',M.STANDARD,.86,0,0,'gableRoof',Math.PI/2);
    windowBand(hero,2.1,plaza?10:aroma?2:3);
    const count=plaza?4:aroma?2:1;
    for(let i=0;i<count;i++){const x=(i-(count-1)/2)*(plaza?8:6.5);local(hero,x,hero.h-.2,hero.d/2+.5,plaza?4:3.3,.25,1.5,'#e9e6d9');local(hero,x,hero.h,hero.d/2-.1,plaza?4:3.3,2.4,2.5,'#d8d8cc',M.STANDARD,.85,0,0,'gableRoof');}
    local(hero,0,1.4,hero.d/2+.13,1.4,2.4,.16,'#56656b',M.GLASS,.3);
    const f=frontInfo(hero),depth=plaza?20:aroma?12:14;parkingRows(hero.x+f.nx*(hero.d/2+depth/2),hero.z+f.nz*(hero.d/2+depth/2),hero.w+7,depth,f.yaw,1);return;
   }
   if(id==='allards-market'){hero.w=22;hero.d=14;hero.h=6.3;place('box',hero.x,3.15,hero.z,22,6.3,14,'#c8c4b3',hero.yaw,M.STANDARD,.82);roof(hero,6.3,'gable','#42494a',2.7);const f=frontInfo(hero);place('box',f.x,2.7,f.z,15,3.2,.11,'#66818b',f.yaw,M.GLASS,.2,.25);place('box',f.x+f.nx*.25,4.85,f.z+f.nz*.25,15,.75,.8,'#6f2930',f.yaw,M.METAL,.45,.2);roadPad(hero,38,28,14);return;}
   if(id==='hannaford'){hero.w=74;hero.d=42;hero.h=9.5;place('box',hero.x,4.75,hero.z,74,9.5,42,'#b8b7aa',hero.yaw,M.STANDARD,.80);roof(hero,9.5,'flat','#4c5450');const f=frontInfo(hero);place('box',f.x,4.0,f.z,34,4.4,.13,'#7d9691',f.yaw,M.GLASS,.20,.25);place('box',f.x+f.nx*.18,7.2,f.z+f.nz*.18,22,1.2,.7,'#2e6f4e',f.yaw,M.METAL,.42,.2);parkingRows(hero.x+f.nx*75,hero.z+f.nz*75,145,92,f.yaw,7);return;}
   if(id==='pratt-whitney'){hero.w=235;hero.d=145;hero.h=13;place('box',hero.x,6.5,hero.z,235,13,145,'#7c8584',hero.yaw,M.STANDARD,.78);roof(hero,13,'flat','#4a5353');for(const lx of [-75,0,75])local(hero,lx,9,-60,55,18,34,'#747e7e',M.STANDARD,.8);for(let lx=-100;lx<=100;lx+=14)local(hero,lx,6.2,72,9,7,.14,'#6c7f84',M.GLASS,.18,.28);const f=frontInfo(hero);parkingRows(hero.x+f.nx*145,hero.z+f.nz*145,215,110,f.yaw,8);return;}
   if(id==='noble-high-school'){hero.x=l.x||hero.x;hero.z=l.z||hero.z;hero.w=125;hero.d=55;hero.h=11;place('box',hero.x,5.5,hero.z,125,11,55,'#8a7664',hero.yaw,M.BRICK,.9);roof(hero,11,'flat','#4a5050');local(hero,-48,7,32,36,14,32,'#80705f',M.BRICK,.9);local(hero,48,7,32,36,14,32,'#80705f',M.BRICK,.9);const f=frontInfo(hero);place('box',f.x,4.5,f.z,42,5.2,.12,'#718a90',f.yaw,M.GLASS,.19,.25);parkingRows(hero.x+f.nx*95,hero.z+f.nz*95,170,105,f.yaw,7);return;}
   if(id==='mary-hurd-academy'){hero.w=66;hero.d=38;hero.h=10;place('box',hero.x,5,hero.z,66,10,38,'#9a826a',hero.yaw,M.BRICK,.9);roof(hero,10,'hip','#454b4c',2.5);local(hero,-25,5.5,26,24,11,25,'#927963',M.BRICK,.9);local(hero,25,5.5,26,24,11,25,'#927963',M.BRICK,.9);windowBand(hero,4.0,10);roadPad(hero,105,65,42);return;}
   if(id==='riverside-farm-stand'){hero.w=38;hero.d=22;hero.h=8;place('box',hero.x,4,hero.z,38,8,22,'#a87c55',hero.yaw,M.STANDARD,.84);roof(hero,8,'gable','#494946',4);const f=frontInfo(hero);for(let i=-1;i<=1;i++){const gx=hero.x+f.tx*i*20-f.nx*24,gz=hero.z+f.tz*i*20-f.nz*24;place('box',gx,2.4,gz,14,4.8,30,'#9fc4b8',hero.yaw,M.GLASS,.18,.08);place('gableRoof',gx,4.8,gz,14.4,3.2,30.4,'#b8d8d0',hero.yaw,M.GLASS,.16,.05);}for(let row=-3;row<=3;row++)place('box',hero.x+f.nx*48+f.tx*row*5,.04,hero.z+f.nz*48+f.tz*row*5,2.4,.05,54,'#74583e',f.yaw,M.STANDARD,.95);return;}
   commercial(hero);
  };
  // Bounded tiles allow distant ground to be culled in the town coordinate space.
  const groundTile=640;
  for(let x0=b.minX;x0<b.maxX;x0+=groundTile)for(let z0=b.minZ;z0<b.maxZ;z0+=groundTile){const tw=Math.min(groundTile,b.maxX-x0)+2,td=Math.min(groundTile,b.maxZ-z0)+2;place('box',x0+tw/2,-.66,z0+td/2,tw,1.2,td,'#50674f',0,M.STANDARD,.97);}
  const context=world.openContext||{};
  // Retain source waterways as bounded segments.  Do not triangulate the large
  // open-context polygons at runtime: their flattened rings can form invalid
  // continent-sized convex hulls across the local scene.
  for(const water of (context.waterways||[]).slice(0,260)){const pts=water.points||[];for(let i=1;i<pts.length;i++){const a=pts[i-1],q=pts[i];if(!a||!q)continue;const dx=q[0]-a[0],dz=q[1]-a[1],len=Math.hypot(dx,dz);if(len<1)continue;place('box',(a[0]+q[0])/2,.018,(a[1]+q[1])/2,Math.max(1.2,Number(water.widthM)||2.2),.035,len,'#2c5863',Math.atan2(dx,dz),M.WATER,.12,.1);}}
  // Roads, shoulders, paint, sidewalks and town-center practical lighting.
  let lightCount=0;
  for(const r of world.roads){const dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz),a=Math.atan2(dx,dz),x=(r.x1+r.x2)/2,z=(r.z1+r.z2)/2,secondary=r.class==='Secondary'||r.width>=7.2,core=Math.hypot(x-world.spawn.x,z-world.spawn.z)<1450;
   place('box',x,.015,z,r.width+(secondary?3.7:2.5),.11,len+.18,r.surface==='gravel'?'#9b8a6c':'#74776f',a,M.STANDARD,.94);
   place('box',x,.092,z,r.width,.12,len+.12,r.surface==='gravel'?'#9d8a67':'#3c4448',a,r.surface==='gravel'?M.STANDARD:M.ROAD,r.surface==='gravel'?.94:.82,.03);
   if(r.surface==='asphalt'&&secondary&&len>15){for(const off of [-.11,.11])place('box',x+Math.cos(a)*off,.166,z-Math.sin(a)*off,.075,.022,len,'#d9bd6c',a,M.STANDARD,.62);for(const side of [-1,1])place('box',x+Math.cos(a)*(r.width/2-.30)*side,.167,z-Math.sin(a)*(r.width/2-.30)*side,.07,.020,len,'#d5d8d0',a,M.STANDARD,.66);}
   else if(r.surface==='asphalt'&&r.width>=6&&len>28){for(let t=8;t<len-5;t+=24){const px=r.x1+dx*t/len,pz=r.z1+dz*t/len;place('box',px,.165,pz,.11,.021,6.5,'#d0b86c',a,M.STANDARD,.67);}}
   if(core&&world.priorityRoadNames.includes(r.name)){for(const side of [-1,1])place('box',x+Math.cos(a)*(r.width/2+1.35)*side,.13,z-Math.sin(a)*(r.width/2+1.35)*side,1.35,.20,len,'#9b9a8f',a,M.STANDARD,.90);}
   if(core&&secondary&&lightCount<90){for(let t=25;t<len-10&&lightCount<90;t+=72){const px=r.x1+dx*t/len+Math.cos(a)*(r.width/2+2.5),pz=r.z1+dz*t/len-Math.sin(a)*(r.width/2+2.5);place('cylinder',px,3.7,pz,.13,7.4,.13,'#465052',0,M.METAL,.58,.5);lamp(px,7.43,pz,1.55);lightCount++;}}
  }
  for(const intersection of world.intersections.slice(0,180)){if(Math.hypot(intersection.x-world.spawn.x,intersection.z-world.spawn.z)>1500)continue;for(let k=-2;k<=2;k++)place('box',intersection.x+k*1.5,.173,intersection.z,1.0,.023,3.2,'#d8d9d2',0,M.STANDARD,.68);}
  // Hero landmarks first so generic footprint boxes never cover them.
  for(const building of world.buildings.filter(b=>b.landmarkId))heroBuilding(building);
  for(const building of world.buildings){if(building.landmarkId)continue;if(building.style==='house'||building.style==='largeHouse'||building.style==='shed')house(building);else commercial(building);}
  // Street trees with layered crowns and real pole/wire silhouettes.
  for(const tree of world.trees){place('cylinder',tree.x,tree.h*.24,tree.z,.34,tree.h*.48,.34,'#66513a',0,M.STANDARD,.93);if(tree.kind==='conifer'){place('cone',tree.x,tree.h*.54,tree.z,tree.r*1.85,tree.h*.72,tree.r*1.85,'#315341',0,M.STANDARD,.95);place('cone',tree.x,tree.h*.79,tree.z,tree.r*1.25,tree.h*.52,tree.r*1.25,'#294839',0,M.STANDARD,.96);}else{place('cone',tree.x-.5,tree.h*.63,tree.z,tree.r*1.45,tree.h*.58,tree.r*1.45,tree.tone>.5?'#456346':'#4f6d50',0,M.STANDARD,.96);place('cone',tree.x+.55,tree.h*.68,tree.z+.35,tree.r*1.30,tree.h*.52,tree.r*1.30,'#3e5d43',0,M.STANDARD,.96);}}
  for(const pole of world.poles){place('cylinder',pole.x,pole.h/2,pole.z,.105,pole.h,.105,'#514738',0,M.STANDARD,.94);place('box',pole.x,pole.h*.84,pole.z,1.65,.10,.10,'#55564e',pole.angle,M.STANDARD,.88);}
  const poles=world.poles;let wireCount=0;for(let i=0;i<poles.length&&wireCount<260;i++){let pick=-1,best=48;for(let j=i+1;j<Math.min(poles.length,i+28);j++){const d=Math.hypot(poles[j].x-poles[i].x,poles[j].z-poles[i].z);if(d>12&&d<best){best=d;pick=j;}}if(pick<0)continue;const a=poles[i],q=poles[pick],dx=q.x-a.x,dz=q.z-a.z,len=Math.hypot(dx,dz),mx=(a.x+q.x)/2,mz=(a.z+q.z)/2,my=(a.h+q.h)*.43;place('cylinder',mx,my,mz,.025,len,.025,'#202426',Math.atan2(dx,dz),M.METAL,.55,.45,0,Math.PI/2);wireCount++;}
  // Route-readable details are authored as generic presentation aids, not survey claims.
  if(globalThis.RebornButtercupFinish)for(const prop of RebornButtercupFinish.routeDressing('richDesktop')){
   const material={standard:M.STANDARD,brick:M.BRICK,metal:M.METAL}[prop.material]??M.STANDARD,o=place(prop.mesh,prop.x,prop.y,prop.z,prop.sx,prop.sy,prop.sz,prop.color,prop.yaw||0,material,prop.material==='metal'?.42:.78,prop.material==='metal'?.55:.03);
   o.routeCaptureId=prop.captureId;o.routeDressing=true;o.routeCritical=prop.routeCritical===true;o.secondaryDetail=prop.secondaryDetail===true;
  }
  // North Berwick presentation tiers are chosen before world construction. Ordinary play defaults to balanced; audits may request exact rich or lower-mobile plans.
  const northBerwickTier=globalThis.__REBORN_WORLD_PRESENTATION_TIER__||'balanced';
  if(globalThis.RebornNorthBerwickPresentation){
   const presentationMaterial={standard:M.STANDARD,brick:M.BRICK,metal:M.METAL,glass:M.GLASS,lamp:M.LAMP,rubber:M.RUBBER,water:M.WATER};
   for(const prop of RebornNorthBerwickPresentation.props(world,northBerwickTier)){
    const material=presentationMaterial[prop.material]??M.STANDARD;
    const finish=prop.material==='metal'?[.42,.58,0]:prop.material==='glass'?[.16,.28,.04]:prop.material==='lamp'?[.22,.04,1.6]:prop.material==='rubber'?[.93,.02,0]:prop.material==='water'?[.18,.12,.08]:prop.material==='brick'?[.91,.02,0]:[.78,.03,0];
    const displayColor=prop.material==='lamp'?emissive(prop.color,1.35):prop.color;
    const o=place(prop.mesh,prop.x,prop.y,prop.z,prop.sx,prop.sy,prop.sz,displayColor,prop.yaw||0,material,finish[0],finish[1],finish[2]);
    o.northBerwickPresentation=true;o.presentationId=prop.id;o.presentationCluster=prop.cluster;o.presentationKind=prop.kind;o.routeCritical=prop.routeCritical===true;o.secondaryDetail=prop.secondaryDetail===true;
   }
  }
  // Pass 56 wider-town candidate: seven additional mapped districts with deterministic identity-preserving tier plans.
  if(globalThis.RebornNorthBerwickWorldExpansion){
   const worldMaterial={standard:M.STANDARD,brick:M.BRICK,metal:M.METAL,glass:M.GLASS,lamp:M.LAMP,rubber:M.RUBBER,water:M.WATER};
   for(const prop of RebornNorthBerwickWorldExpansion.props(world,northBerwickTier)){
    const material=worldMaterial[prop.material]??M.STANDARD;
    const finish=prop.material==='metal'?[.42,.58,0]:prop.material==='glass'?[.16,.28,.04]:prop.material==='lamp'?[.22,.04,1.6]:prop.material==='rubber'?[.93,.02,0]:prop.material==='water'?[.18,.12,.08]:prop.material==='brick'?[.91,.02,0]:[.78,.03,0];
    const displayColor=prop.material==='lamp'?emissive(prop.color,1.35):prop.color;
    const o=place(prop.mesh,prop.x,prop.y,prop.z,prop.sx,prop.sy,prop.sz,displayColor,prop.yaw||0,material,finish[0],finish[1],finish[2]);
    o.northBerwickWorldExpansion=true;o.worldExpansionId=prop.id;o.worldExpansionCluster=prop.cluster;o.worldExpansionKind=prop.kind;o.worldCritical=prop.worldCritical===true;o.secondaryDetail=prop.secondaryDetail===true;
   }
  }
  C.EchoRoads.markStatics(out,world);return out;
 }
 for(let x=-475;x<365;x+=110)for(let z=-495;z<550;z+=110)add('box',x,-.6,z,110,1,110,'#4c6453');
 for(let x=410;x<815;x+=100)for(let z=-840;z<900;z+=120)add('box',x,-1.5,z,100,1,120,[.17,.36,.40,-1]);
 add('box',353,.8,0,6,2,1080,'#b4aa8d');
 add('box',-420,.02,330,175,.1,190,'#565d55');
 // Harbor piers, striped landing aprons and seawall.
 for(const z of [-285,-35,215]){add('box',386,.35,z,92,1.2,23,'#938779');for(const x of [358,388,418])add('cylinder',x,-.5,z,1.4,4,1.4,'#544c43');add('box',389,1.0,z+10,88,.35,.7,'#c2b39b');}
 add('box',124,.05,315,40,.12,43,'#535856');
 const random=C.rng(33995);
 for(const r of world.roads){const dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz),a=Math.atan2(dx,dz),cx=(r.x1+r.x2)/2,cz=(r.z1+r.z2)/2;
  for(let t=0;t<len;t+=45){const step=Math.min(45,len-t),px=r.x1+dx*(t+step/2)/len,pz=r.z1+dz*(t+step/2)/len;
   add('box',px,.02,pz,r.width+3,.13,step+.1,r.surface==='gravel'?'#b5a688':'#777d71',a);
   add('box',px,.095,pz,r.width,.12,step+.10,r.surface==='gravel'?'#a39170':'#394648',a);
  }
  if(r.surface==='asphalt'){
   for(let t=6;t<len-4;t+=13){const x=r.x1+dx*t/len,z=r.z1+dz*t/len;
    // No centre dashes across intersections.
    const nearNode=world.nodes.some(n=>Math.hypot(n.x-x,n.z-z)<12);if(nearNode)continue;
    add('box',x,.169,z,.14,.035,5.5,'#d4bd74',a);
   }
   for(const side of [-1,1])add('box',cx+Math.cos(a)*(r.width/2-.65)*side,.17,cz-Math.sin(a)*(r.width/2-.65)*side,.12,.03,len,'#b7bdb0',a);
   for(let t=28;t<len-4;t+=80){const x=r.x1+dx*t/len+Math.cos(a)*(r.width/2+2.2),z=r.z1+dz*t/len-Math.sin(a)*(r.width/2+2.2);
    add('cylinder',x,3.7,z,.14,7.4,.14,'#394245');add('box',x,7.45,z,1.2,.15,.45,'#646d69');add('box',x,7.36,z,1,.08,.3,emissive('#ffc990',.55));
   }
  }
 }
 for(const n of world.nodes){
  for(const s of [-1,1])for(let x=-5;x<=5;x+=2)add('box',n.x+x,.183,n.z+s*10.8,1.0,.04,2.8,'#a8b0a8');
 }
 const palettes={town:['#84918b','#698082','#8a8b7c','#768075'],mill:['#79594b','#8a6250','#666d62','#987355'],warehouse:['#737f77','#768987','#918772','#607576']};
 for(const b of world.buildings){
  if(b.style==='barrier'){add('box',b.x,b.h/2,b.z,b.w,b.h,b.d,'#a49f8b');continue;}
  if(b.style==='container'){add('box',b.x,b.h/2,b.z,b.w,b.h,b.d,'#796b54');for(let i=-b.w/2+1;i<b.w/2;i+=2)add('box',b.x+i,b.h/2,b.z+b.d/2+.03,.14,b.h,.08,'#a08c6a');continue;}
  const col=b.style==='garage'?'#384d4f':palettes[b.style][b.color];
  add('box',b.x,b.h/2,b.z,b.w,b.h,b.d,col);
  add('box',b.x,b.h+.28,b.z,b.w+1,.7,b.d+1,'#424e4c');
  add('box',b.x,b.h+.75,b.z,6,1.2,4,'#6a7672');
  if(b.style==='garage'){
   add('box',b.x-b.w/2-.09,2.1,b.z,0.2,4.2,8,'#161f24');
   add('box',b.x-b.w/2-.21,5.4,b.z,.1,.25,11,emissive('#f3b96d',.6));
   for(let y=1;y<4;y+=.6)add('box',b.x-b.w/2-.2,y,b.z,.05,.06,7.8,'#74817b');
   continue;
  }
  // Windows are grouped into wide strips for mobile draw cost, with a few mullions.
  for(let y=3;y<b.h-2;y+=5.5){
   const lit=random()>.50;const win=lit?emissive('#dcc18a',.17):'#394e54';
   for(const s of [-1,1]){
    add('box',b.x,y,b.z+s*(b.d/2+.035),b.w-5,2.2,.06,win);
    add('box',b.x+s*(b.w/2+.035),y,b.z,.06,2.2,b.d-5,win);
   }
  }
  for(let x=-b.w/2+3;x<b.w/2;x+=7)for(const s of [-1,1])add('box',b.x+x,b.h/2,b.z+s*(b.d/2+.085),.8,b.h-1,.07,col);
  for(let z=-b.d/2+3;z<b.d/2;z+=7)for(const s of [-1,1])add('box',b.x+s*(b.w/2+.085),b.h/2,b.z+z,.07,b.h-1,.8,col);
  if(b.style==='mill'&&b.color===0){add('cylinder',b.x+b.w*.25,b.h*.95,b.z+b.d*.25,3,b.h*.9,3,'#795d50');add('cylinder',b.x+b.w*.25,b.h*1.42,b.z+b.d*.25,3.6,.7,3.6,'#3d4a49');}
 }
 for(const t of world.trees){
  add('cylinder',t.x,t.h*.28,t.z,.65,t.h*.55,.65,'#675a44');
  const col=t.tone>.5?'#38584b':'#48634d';
  add('cone',t.x,t.h*.56,t.z,t.r*2,t.h*.75,t.r*2,col);
  add('cone',t.x,t.h*.8,t.z,t.r*1.4,t.h*.55,t.r*1.4,col);
 }
 for(let i=0;i<32;i++){
  const a=i/32*Math.PI*2,x=Math.sin(a)*920-100,z=Math.cos(a)*930,h=130+random()*150;
  add('cone',x,h/2-8,z,350+random()*210,h,300+random()*300,'#526d69',random()*Math.PI);
 }
 // Small harbor cranes and stacked containers read at speed without dense textures.
 for(const z of [-280,-90,135]){
  add('box',327,11,z,1.2,22,1.2,'#c69c5f');add('box',344,22,z,35,1,1,'#c69c5f');add('box',358,16,z,.12,12,.12,'#5a6661');
  for(let i=0;i<3;i++)add('box',324,1.8,z+24+i*9,9,3.6,5,i%2?'#735e50':'#788574');
 }
 // Pass 57: authored Blackwater chapter/activity presentation. This changes renderer-only
 // dressing and preserves the established collision and mission geometry.
 if(globalThis.RebornBlackwaterPresentation){
  const M=root.RebornVehicle.M,blackwaterTier=globalThis.__REBORN_BLACKWATER_PRESENTATION_TIER__||'balanced';
  const presentationMaterial={standard:M.STANDARD,brick:M.BRICK,metal:M.METAL,glass:M.GLASS,lamp:M.LAMP,rubber:M.RUBBER,water:M.WATER};
  for(const prop of RebornBlackwaterPresentation.props(world,blackwaterTier)){
   const material=presentationMaterial[prop.material]??M.STANDARD;
   const finish=prop.material==='metal'?[.42,.58,0]:prop.material==='glass'?[.16,.28,.04]:prop.material==='lamp'?[.22,.04,1.6]:prop.material==='rubber'?[.93,.02,0]:prop.material==='water'?[.18,.12,.08]:prop.material==='brick'?[.91,.02,0]:[.78,.03,0];
   const displayColor=prop.material==='lamp'?emissive(prop.color,1.35):prop.color;
   const o=add(prop.mesh,prop.x,prop.y,prop.z,prop.sx,prop.sy,prop.sz,displayColor,prop.yaw||0);
   o.surface=[material,finish[0],finish[1],finish[2]];o.blackwaterPresentation=true;o.blackwaterPresentationId=prop.id;o.blackwaterCluster=prop.cluster;o.blackwaterKind=prop.kind;o.activityCritical=prop.activityCritical===true;o.secondaryDetail=prop.secondaryDetail===true;o.activities=[...(prop.activities||[])];o.missionCritical=o.activityCritical;
  }
 }
 return out;
}
function carObjects(c,hero=true,time=0,kind='hero'){
 if(hero && root.RebornVehicle && !root.RebornVehicle.useLegacy) return root.RebornVehicle.objects(c,time);

 const out=[];const add=(...a)=>out.push(object(...a));
 const ride=c.rallyBlend*.15+c.modeBlend*.06;
 const parent=transform(c.x,ride+.16,c.z,1,1,1,-c.yaw,c.pitch||0,c.roll||0);
 // Our simulation yaw is clockwise from -Z; transform uses standard positive Y.
 // A standard Y rotation maps local forward -Z to -sin(yaw), so -yaw is intentional.
 const local=(mesh,x,y,z,sx,sy,sz,col,ry=0,rx=0,rz=0)=>add(mesh,x,y,z,sx,sy,sz,col,ry,rx,rz,parent);
 add('cylinder',c.x,.179,c.z,2.3,.015,4.5,'#303b37',-c.yaw);
 const npcColors=['#998f77','#42666b','#a0705b','#556164','#c1ba9e'];
 const paint=hero?'#1b252a':kind==='police'?'#263740':kind==='raider'?'#58414a':npcColors[c.color%5];
 local('body',0,0,0,1,1,1,paint);
 local('box',0,.42,0,1.48,.15,3.8,'#10191d');
 local('cabin',0,0,0,1,1,1,hero?'#273c46':'#34474b');
 local('box',0,1.492,.075,1.32,.055,1.06,paint);
 if(hero){
  local('box',0,1.525,.04,.88,.025,.68,'#101b25');
  local('box',0,1.532,.04,.71,.013,.54,'#1c333f');
  for(const s of [-1,1]){
   local('box',s*.70,1.26,.17,.067,.45,.095,paint,0,0,s*.17);
   local('box',s*.73,1.26,-.73,.052,.75,.062,paint,0,.94,s*.13);
   local('box',s*.72,1.26,.88,.065,.81,.065,paint,0,-.98,s*.1);
   local('box',s*.88,.99,.40,.035,.08,.23,'#9baba9');
   local('box',s*.885,.99,-.59,.04,.07,.19,'#a1afaf');
   local('box',s*.96,1.18,-.70,.28,.18,.20,'#cad3cc');
   local('box',s*.86,.59,-.06,.12,.20,3.65,'#172126');
  }
 }
 for(const z of [-1.30,1.22])for(const s of [-1,1]){
  const wheelParent=mul(parent,transform(s*.86,.36,z,1,1,1,z<0?-c.steer*.40:0));
  const wheel=(mesh,x,y,z,sx,sy,sz,col,ry=0,rx=0,rz=0)=>add(mesh,x,y,z,sx,sy,sz,col,ry,rx,rz,wheelParent);
  wheel('cylinder',0,0,0,.71,.26,.71,'#121a1d',0,0,Math.PI/2);
  wheel('cylinder',s*.145,0,0,.53,.025,.53,'#aab8b5',0,0,Math.PI/2);
  wheel('cylinder',s*.164,0,0,.39,.027,.39,'#354448',0,0,Math.PI/2);
  if(hero)for(let n=0;n<10;n++){const a=n/10*Math.PI*2+(c.wheelSpin||0);wheel('box',s*.182,Math.sin(a)*.155,Math.cos(a)*.155,.028,.043,.21,'#cbd6d0',0,-a,0);}
  wheel('cylinder',s*.19,0,0,.11,.028,.11,'#bcc9c7',0,0,Math.PI/2);
 }
 for(const s of [-1,1]){
  local('box',s*.55,.875,-2.12,.44,.21,.10,emissive('#fff0bd',.7));
  local('box',s*.62,.845,2.13,.31,.22,.10,emissive('#de574d',.65));
  if(hero){local('box',s*.55,.625,-2.15,.20,.10,.1,emissive('#d5b475',.35));local('box',s*.78,.71,1.89,.08,.04,.27,emissive('#e76855',.2));}
 }
 local('box',0,.83,-2.184,.55,.20,.035,'#0d1619');
 local('box',0,.71,2.18,.65,.245,.035,'#d9dcca');
 local('box',0,.515,-2.14,1.62,.13,.14,'#131c20');local('box',0,.50,2.10,1.55,.13,.15,'#111a1e');
 if(hero){
  local('box',-.60,.37,2.23,.24,.13,.25,'#a3aba5');
  local('box',-.60,.37,2.36,.18,.08,.016,'#101b20');
  local('box',0,.945,-2.13,.10,.07,.04,'#bcc9bc');
 }
 const b=c.modeBlend||0,r=c.rallyBlend||0;
 if(b>.005){
  const armor='#526165',edge=emissive('#83e7d3',.60);
  for(const s of [-1,1]){
   local('box',s*(.89+b*.11),.72+b*.10,-.01,.17*b,.34,3.36,armor);
   local('box',s*(.985+b*.04),.88+b*.12,-.01,.029,.027,2.75*b,edge);
   local('box',s*.62,1.12+b*.09,-1.63,.36*b,.055,.70,armor);
  }
  local('box',0,.61,-2.21-b*.10,1.88*b,.29,.21,armor);
  local('box',0,.68,-2.335-b*.1,1.28*b,.035,.025,edge);
  local('box',0,1.03+b*.3,1.49,.90*b,.25,.61,armor);
  local('cylinder',0,1.2+b*.3,1.47,.35*b,.14,.35*b,edge);
  local('box',0,1.35,1.92,1.72*b,.07,.3,armor);
 }
 if(r>.01){for(const s of [-1,1]){local('cylinder',s*.4,.92,-2.22,.22*r,.13,.22*r,emissive('#ffdc91',.70),0,Math.PI/2);local('box',s*.87,.22,1.65,.27,.34*r,.055,'#252c2a');}local('box',0,1.58,.05,1.18*r,.08,.15,'#9baba5');}
 if(kind==='police'){
  local('box',0,1.58,.02,.96,.10,.24,'#b4bcb6');
  const flash=Math.sin(time*17+c.color)>0;
  local('box',-.3,1.67,.02,.32,.13,.20,emissive(flash?'#629fff':'#252d46',.9));local('box',.3,1.67,.02,.32,.13,.2,emissive(flash?'#512933':'#ff665e',.9));
 }
 return out;
}
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s;}
function program(gl,vs,fs){const p=gl.createProgram();gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));return p;}
const vs=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
layout(location=2) in mat4 aModel; layout(location=6) in vec4 aColor;
uniform mat4 uVP; out vec3 vWorld; out vec3 vNormal; out vec4 vColor;
void main(){vec4 p=aModel*vec4(aPos,1.);vWorld=p.xyz;vNormal=normalize(mat3(aModel)*aNormal);vColor=aColor;gl_Position=uVP*p;}`;
const fs=`#version 300 es
precision highp float;
in vec3 vWorld;in vec3 vNormal;in vec4 vColor;uniform vec3 uEye;uniform vec3 uFog;uniform vec3 uSunDirection;uniform vec3 uSunColor;uniform vec3 uAmbientSky;uniform vec3 uAmbientGround;uniform float uSunIntensity;uniform float uFogNear;uniform float uFogFar;uniform float uRain;uniform float uTime;out vec4 frag;
void main(){vec3 n=normalize(vNormal),sun=normalize(uSunDirection);float diffuse=max(dot(n,sun),0.);float emission=max(vColor.a,0.);float up=n.y*.5+.5;vec3 ambient=mix(uAmbientGround,uAmbientSky,up);vec3 col=vColor.rgb*(ambient+uSunColor*diffuse*uSunIntensity)+vColor.rgb*emission*(.52+uRain*.15);
vec3 view=normalize(uEye-vWorld);float spec=pow(max(dot(n,normalize(sun+view)),0.),38.);col+=uSunColor*spec*(.05+uRain*.18)*uSunIntensity;
if(vColor.a<-.5){float waves=sin(vWorld.x*.08+uTime*.8)*sin(vWorld.z*.11+uTime*.3);col+=mix(uAmbientGround,uAmbientSky,.55)*(waves*.12+spec*.8);}
float d=length(vWorld-uEye);float fog=smoothstep(uFogNear,max(uFogNear+1.,uFogFar),d);col=mix(col,uFog,fog*.96);frag=vec4(max(col,vec3(0.)),1.);}`;
const skyVS=`#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,.9999,1.);}`;
const skyFS=`#version 300 es
precision highp float;in vec2 uv;uniform vec3 uSkyTop;uniform vec3 uSkyHorizon;uniform vec3 uFogColor;uniform vec3 uSunDirection;uniform vec3 uSunColor;uniform float uSunIntensity;uniform float uCloud;out vec4 frag;
void main(){vec3 c=mix(uSkyHorizon,uSkyTop,smoothstep(.20,1.,uv.y));vec2 sunUv=vec2(.5+uSunDirection.x*.34,.48-uSunDirection.y*.30);float glow=exp(-length((uv-sunUv)*vec2(1.,1.45))*18.);c+=uSunColor*glow*uSunIntensity*.42;c=mix(c,uFogColor,clamp(uCloud*.12*(1.-uv.y),0.,.22));frag=vec4(max(c,vec3(0.)),1.);}`;
class Renderer{
 constructor(canvas,world){
  this.canvas=canvas;this.world=world;this.static=buildWorld(world);this.dynamic=[];this.scale=1;this.eye=[104,319,12];this.target=[100,1,315];this.atmosphere=A.resolve({worldId:world?.northBerwick?'north-berwick':'blackwater',qualityTier:'richDesktop',weather:'clear',minuteOfDay:780});this.night=this.atmosphere.night;this.rain=this.atmosphere.rain;this.climate=this.atmosphere;this.weather='clear';this.kind='WebGL2';this.drawCalls=0;this.particles=[];this.skids=[];
  let gl=null;try{gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false});}catch(_e){}
  if(gl){try{this.gl=gl;this.initGL();}catch(e){this.error=e.message;this.gl=null;}}
  if(!this.gl){
   // A canvas that already owns a failed GL context cannot be converted to 2D.
   if(gl){const replacement=canvas.cloneNode();canvas.replaceWith(replacement);this.canvas=replacement;}
   this.ctx=this.canvas.getContext('2d',{alpha:false});this.kind='Canvas 3D compatibility';
   if(!this.ctx)throw new Error('Neither WebGL2 nor the compatibility renderer is available.');
  }
  this.resize();
 }
 initGL(){const gl=this.gl;this.p=program(gl,vs,fs);this.sky=program(gl,skyVS,skyFS);this.batches={};
  for(const [name,g] of Object.entries(geometries)){
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);const v=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.bufferData(gl.ARRAY_BUFFER,g.data,gl.STATIC_DRAW);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
   const instances=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,instances);
   for(let i=0;i<4;i++){gl.enableVertexAttribArray(2+i);gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,80,i*16);gl.vertexAttribDivisor(2+i,1);}
   gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,4,gl.FLOAT,false,80,64);gl.vertexAttribDivisor(6,1);
   const statics=this.static.filter(o=>o.mesh===name);this.batches[name]={vao,instances,count:g.data.length/6,statics,capacity:0};
  }
  gl.bindVertexArray(null);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
 }
 resize(){const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;const dpr=Math.min(devicePixelRatio||1,this.gl?1.6:1)*this.scale;this.w=w;this.h=h;this.canvas.width=Math.max(1,Math.round(w*dpr));this.canvas.height=Math.max(1,Math.round(h*dpr));this.proj=perspective((h>w?70:61)*Math.PI/180,w/h);}
 setCamera(eye,target){this.eye=eye;this.target=target;this.view=lookAt(eye,target);this.vp=mul(this.proj,this.view);}
 project(x,y,z){const m=this.vp;const p=[x,y,z,1];const a=[0,1,2,3].map(i=>m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]);if(a[3]<=.3)return null;return {x:(a[0]/a[3]+1)*this.w/2,y:(1-a[1]/a[3])*this.h/2,depth:a[3]};}
 update(sim,dt,settings){
  const tier=settings.qualityTier||(settings.quality==='low'?'lowerMobile':settings.quality==='high'?'richDesktop':'balanced'),targetAtmosphere=A.resolve({worldId:settings.worldId||(sim.world.northBerwick?'north-berwick':'blackwater'),qualityTier:tier,weather:settings.weather,minuteOfDay:settings.minuteOfDay,climate:settings.climate});
  this.atmosphere=settings.atmosphereExact||dt<=0?targetAtmosphere:A.transition(this.atmosphere,targetAtmosphere,dt,sim.world.northBerwick?.72:1.1);this.night=this.atmosphere.night;this.rain=Math.max(this.atmosphere.rain,this.atmosphere.freezing,this.atmosphere.wetness*.72);this.climate=this.atmosphere;this.weather=this.atmosphere.kind;
  const objects=[];const add=(...a)=>{const o=object(...a);objects.push(o);return o;};const car=sim.car;this.echoMix=sim.world.northBerwick&&sim.mode==='free'?sim.echoDirector?.mix(car)||0:0;
  for(const a of sim.agents){if(C.dist(a,car)<(this.gl?430:180)&&a.health>0)objects.push(...carObjects(a,false,settings.reducedMotion?0:sim.time,a.kind));}
  objects.push(...carObjects(car,true,sim.time));
  for(const p of sim.world.pickups)if(p.cooldown===0){const col=p.type==='energy'?'#80e6d1':'#ffc17d';add('box',p.x,1.9+Math.sin(sim.time*2+p.x)*.22,p.z,1.1,1.1,1.1,emissive(col,.5),sim.time*.7,0,Math.PI/4);add('box',p.x,.22,p.z,3.2,.04,3.2,'#5b7064');}
  if(sim.mode==='run'&&sim.mission.status==='active'){
   const cp=C.ROUTE[sim.mission.checkpoint];if(cp){
    const prev=C.ROUTE[sim.mission.checkpoint-1]||sim.world.spawn,a=Math.atan2(cp.x-prev.x,cp.z-prev.z);
    for(const s of [-1,1]){const x=cp.x+s*7.9*Math.cos(a),z=cp.z-s*7.9*Math.sin(a);add('box',x,3.0,z,.36,6,.36,emissive('#efc381',.38)).missionCritical=true;add('box',x,.50,z,1,1,1,'#263f3d').missionCritical=true;}
    add('box',cp.x,6,cp.z,16.2,.24,.25,emissive('#efc381',.6),a).missionCritical=true;
    for(let i=-6;i<=6;i+=2)add('box',cp.x+i*Math.cos(a),.24,cp.z-i*Math.sin(a),1,.035,1.2,'#deca93',a).missionCritical=true;
   }
  }
  if(Math.abs(car.lateralSpeed)>3&&Math.abs(car.forwardSpeed)>7&&sim.time-(this.lastSkid||0)>.06){this.lastSkid=sim.time;this.skids.push({x:car.x,z:car.z,yaw:car.yaw,age:0});if(this.skids.length>200)this.skids.shift();}
  for(const s of this.skids){s.age+=dt;if(s.age>14)continue;for(const side of [-1,1])add('box',s.x+Math.cos(s.yaw)*side*.75,.235,s.z+Math.sin(s.yaw)*side*.75,.20,.012,.85,'#2d3936',-s.yaw);}
  this.skids=this.skids.filter(s=>s.age<14);
  if(!settings.reducedMotion&&(car.boosting||((car.surface==='gravel'||car.surface==='grass')&&Math.abs(car.forwardSpeed)>7))&&this.particles.length<(this.mobileRenderer||this.low?36:70)){this.particles.push({x:car.x-Math.sin(car.yaw)*1.8,z:car.z+Math.cos(car.yaw)*1.8,y:.5,age:0,size:.2+Math.random()*.3,boost:car.boosting});}
  for(const p of this.particles){p.age+=dt;p.y+=dt*.65;const s=p.size+p.age*.40;add('box',p.x,p.y,p.z,s,s,s,p.boost?emissive('#b6e3bf',.2):'#b3a485',p.age*2);objects[objects.length-1].fxParticle=true;}
  this.particles=this.particles.filter(p=>p.age<.8);
  for(const e of sim.effects){
   if(e.type==='pulse'){
    const radius=C.lerp(1,e.radius,e.age/e.life);
    for(let i=0;i<60;i++){const a=i/60*Math.PI*2;add('box',e.x+Math.sin(a)*radius,.8,e.z+Math.cos(a)*radius,.30,1.1,radius*.09,emissive('#82eedb',.9),a);}
   }else if(e.type==='burst'){
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=e.age*7;add('box',e.x+Math.sin(a)*r,.8+Math.sin(e.age/e.life*Math.PI)*3,e.z+Math.cos(a)*r,.3,.4,.3,emissive('#ffb87c',.7),a+e.age);}
   }else if(e.type==='shot'){
    const dx=e.tx-e.x,dz=e.tz-e.z,colour=e.age<.4?'#c27b63':'#ffd1a5';add('box',(e.x+e.tx)/2,1,(e.z+e.tz)/2,e.age<.4?.06:.20,.06,Math.hypot(dx,dz),emissive(colour,.6),Math.atan2(dx,dz));
   }
  }
  if(sim.world.northBerwick&&sim.mode==='free'&&sim.weatherDirector)for(const p of sim.weatherDirector.props(sim.car)){const o=object(p.mesh,p.x,p.y,p.z,p.w,p.h,p.d,p.color,p.yaw);o.surface=[p.material||0,p.rough??.9,0,0];objects.push(o);}
  if(sim.world.northBerwick&&sim.mode==='free'&&sim.townDirector)for(const p of sim.townDirector.props(sim.car,sim.time,this.echoMix))objects.push(object(p.mesh,p.x,p.y,p.z,p.w,p.h,p.d,p.color,p.yaw));
  if(sim.world.northBerwick&&sim.mode==='free'&&sim.echoDirector)for(const p of sim.echoDirector.props(sim.car)){const o=object(p.mesh,p.x,p.y,p.z,p.w,p.h,p.d,p.color,p.yaw);o.surface=[p.material||0,.76,p.material===3?.25:0,p.material===8?.75:0];o.echoProp=true;objects.push(o);}
  if(Array.isArray(sim.memoryProps))for(const p of sim.memoryProps){const o=object(p.mesh,p.x,p.y,p.z,p.w,p.h,p.d,p.color,p.yaw);o.surface=[p.material||8,.42,.2,.9];o.memoryGhost=true;objects.push(o);}
  this.dynamic=objects;this.time=sim.time;
 }
 render(){if(this.gl)this.renderGL();else this.renderSoftware();}
 renderGL(){const gl=this.gl,a=this.atmosphere;gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clearColor(...a.fogColor,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);gl.useProgram(this.sky);gl.uniform3fv(gl.getUniformLocation(this.sky,'uSkyTop'),a.skyTop);gl.uniform3fv(gl.getUniformLocation(this.sky,'uSkyHorizon'),a.skyHorizon);gl.uniform3fv(gl.getUniformLocation(this.sky,'uFogColor'),a.fogColor);gl.uniform3fv(gl.getUniformLocation(this.sky,'uSunDirection'),a.sunDirection);gl.uniform3fv(gl.getUniformLocation(this.sky,'uSunColor'),a.sunColor);gl.uniform1f(gl.getUniformLocation(this.sky,'uSunIntensity'),a.sunIntensity);gl.uniform1f(gl.getUniformLocation(this.sky,'uCloud'),a.cloud);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);gl.useProgram(this.p);
  gl.uniformMatrix4fv(gl.getUniformLocation(this.p,'uVP'),false,this.vp);gl.uniform3fv(gl.getUniformLocation(this.p,'uEye'),this.eye);gl.uniform3fv(gl.getUniformLocation(this.p,'uFog'),a.fogColor);gl.uniform3fv(gl.getUniformLocation(this.p,'uSunDirection'),a.sunDirection);gl.uniform3fv(gl.getUniformLocation(this.p,'uSunColor'),a.sunColor);gl.uniform3fv(gl.getUniformLocation(this.p,'uAmbientSky'),a.ambientSky);gl.uniform3fv(gl.getUniformLocation(this.p,'uAmbientGround'),a.ambientGround);gl.uniform1f(gl.getUniformLocation(this.p,'uSunIntensity'),a.sunIntensity);gl.uniform1f(gl.getUniformLocation(this.p,'uFogNear'),a.fogNear);gl.uniform1f(gl.getUniformLocation(this.p,'uFogFar'),a.fogFar);gl.uniform1f(gl.getUniformLocation(this.p,'uRain'),this.rain);gl.uniform1f(gl.getUniformLocation(this.p,'uTime'),this.time||0);
  this.drawCalls=1;
  for(const [name,b] of Object.entries(this.batches)){
   const dynamic=this.dynamic.filter(o=>o.mesh===name),all=b.statics.concat(dynamic),data=new Float32Array(all.length*20);let i=0;
   for(const o of all){data.set(o.m,i);data.set(o.color,i+16);i+=20;}
   gl.bindVertexArray(b.vao);gl.bindBuffer(gl.ARRAY_BUFFER,b.instances);
   if(data.byteLength>b.capacity){b.capacity=Math.ceil(data.byteLength/65536)*65536;gl.bufferData(gl.ARRAY_BUFFER,b.capacity,gl.DYNAMIC_DRAW);}
   gl.bufferSubData(gl.ARRAY_BUFFER,0,data);gl.drawArraysInstanced(gl.TRIANGLES,0,b.count,all.length);this.drawCalls++;
  }gl.bindVertexArray(null);
 }
 fogColor(){return this.atmosphere?.fogColor||[.4,.45,.46];}
 renderSoftware(){
  const ctx=this.ctx,w=this.canvas.width,h=this.canvas.height;const sx=w/this.w,sy=h/this.h;ctx.setTransform(sx,0,0,sy,0,0);
  const css=arr=>'rgb('+arr.map(v=>Math.round(C.clamp(v,0,1)*255)).join(',')+')',a=this.atmosphere;
  const sky=ctx.createLinearGradient(0,0,0,this.h*.65);sky.addColorStop(0,css(a.skyTop));sky.addColorStop(1,css(a.skyHorizon));ctx.fillStyle=sky;ctx.fillRect(0,0,this.w,this.h);
  if(a.sunIntensity>.08){const sx=this.w*(.5+a.sunDirection[0]*.28),sy=this.h*(.28-a.sunDirection[1]*.18),radius=Math.max(18,this.h*.075*a.sunIntensity),glow=ctx.createRadialGradient(sx,sy,0,sx,sy,radius);glow.addColorStop(0,'rgba('+a.sunColor.map(v=>Math.round(v*255)).join(',')+','+Math.min(.48,a.sunIntensity*.42)+')');glow.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=glow;ctx.fillRect(sx-radius,sy-radius,radius*2,radius*2);}
  const faces=[],sun=norm(a.sunDirection),fog=a.fogColor,view=this.view,eye=this.eye;
  const clipNear=pts=>{const out=[];for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length],ain=a[2]<-.4,bin=b[2]<-.4;if(ain)out.push(a);if(ain!==bin){const t=(-.4-a[2])/(b[2]-a[2]);out.push(a.map((v,j)=>C.lerp(v,b[j],t)));}}return out;};
  const pscale=1/Math.tan((this.h>this.w?70:61)*Math.PI/360)*this.h*.5;
  for(const o of this.static.concat(this.dynamic)){
   if(o.compatibilityHidden)continue;
   const dx=o.x-eye[0],dz=o.z-eye[2],len=Math.hypot(dx,dz);
   if(len>Math.max(120,this.atmosphere.fogFar)+o.radius)continue;
   const centre=point(view,[o.x,o.y,o.z]);if(centre[2]>o.radius+2)continue;
   if(o.radius<15&&Math.abs(centre[0])>-centre[2]*(this.w/this.h)*.8+o.radius+5)continue;
   for(const face of geometries[o.mesh].faces){
    const pts=face.pts.map(p=>point(o.m,p));
    const normal=norm(cross(pts[1].map((v,i)=>v-pts[0][i]),pts[2].map((v,i)=>v-pts[0][i])));
    const toEye=eye.map((v,i)=>v-pts[0][i]);if(dot(normal,toEye)<=0)continue;
    const camera=pts.map(p=>point(view,p)),clipped=clipNear(camera);if(clipped.length<3)continue;
    const screen=clipped.map(p=>[this.w/2+p[0]/-p[2]*pscale,this.h/2-p[1]/-p[2]*pscale]);
    if(screen.every(p=>p[0]<0)||screen.every(p=>p[0]>this.w)||screen.every(p=>p[1]<0)||screen.every(p=>p[1]>this.h))continue;
    const depth=camera.reduce((a,p)=>a-p[2],0)/camera.length;
    const up=normal[1]*.5+.5,ambient=a.ambientGround.map((v,i)=>C.lerp(v,a.ambientSky[i],up)),diffuse=Math.max(0,dot(normal,sun))*a.sunIntensity,emission=Math.max(0,o.color[3]),litColor=ambient.map((v,i)=>v+a.sunColor[i]*diffuse);
    const fogAmount=C.clamp((depth-a.fogNear)/Math.max(1,a.fogFar-a.fogNear),0,.96),col=o.color.slice(0,3).map((v,i)=>C.lerp(v*litColor[i]+v*emission*(.48+a.practicalStrength*.45),fog[i],fogAmount));
    const ground=!o.hero&&!o.missionCritical&&o.y<.26&&(o.radius>15||Math.abs(o.m[5])<=1.1);
    const layer=ground?(o.y<0?0:o.y<.06?1:o.y<.13?2:o.y<.175?3:4):10;
    faces.push({screen,depth,col,layer});
   }
  }
  faces.sort((a,b)=>a.layer-b.layer||b.depth-a.depth);
  for(const f of faces){ctx.beginPath();ctx.moveTo(...f.screen[0]);for(let i=1;i<f.screen.length;i++)ctx.lineTo(...f.screen[i]);ctx.closePath();ctx.fillStyle=css(f.col);ctx.fill();}
  this.drawCalls=faces.length;
 }
 drawPlate(car,overlay){
  // World-space plate text is overlaid only when the rear face is visible.
  const m=transform(car.x,.16+car.rallyBlend*.15+car.modeBlend*.06,car.z,1,1,1,-car.yaw,car.pitch||0,car.roll||0);
  const p=point(m,[0,.72,2.21]),normal=[-Math.sin(car.yaw),0,Math.cos(car.yaw)];
  const facing=normal[0]*(this.eye[0]-p[0])+normal[2]*(this.eye[2]-p[2]);const s=this.project(...p);
  if(!s||facing<0||s.depth>28){overlay.hidden=true;return;}
  const width=C.clamp(37/s.depth,1,6);overlay.hidden=false;overlay.style.left=s.x+'px';overlay.style.top=s.y+'px';overlay.style.fontSize=width+'px';
 }
}
root.RebornRenderer={Renderer,geometry,geometries,buildWorld,carObjects,transform,mul,point,lookAt,perspective,object,rgb,emissive,norm,cross,dot};
})(globalThis);

