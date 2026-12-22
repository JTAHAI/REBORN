
/* Build 003: procedural, runtime 3D set dressing and authored lighting textures.
   No generated artwork, fetched textures, screenshots or remote resources. */
(function(root){'use strict';
 const R=root.RebornRenderer,V=root.RebornVehicle,C=root.RebornCore,M=V.M;
 V.grid('studio_cove',64,24,(u,v)=>{
   const a=v*Math.PI/2;return [(u*2-1)*18,.155+2.4*(1-Math.cos(a)),8+2.4*Math.sin(a)];
 },true);
 V.grid('studio_disc',96,1,(u,v)=>{const a=u*Math.PI*2,r=.001+v*4.15;return [Math.sin(a)*r,0,Math.cos(a)*r];},true);
 V.grid('studio_ring',112,1,(u,v)=>{const a=u*Math.PI*2,r=4.14+v*.027;return [Math.sin(a)*r,0,Math.cos(a)*r];},true);
 function text(objects,x,y,z,w,h,index,rotation=0){const o=R.object('hero_label',x,y,z,w,h,1,'#ffffff',rotation);o.surface=[M.STORY,index,0,.12];objects.push(o);return o;}
 function studio(x=300,z=315){
   const out=[];
   const add=(mesh,px,py,pz,w,h,d,col,mat=M.STANDARD,rough=.6,metal=.02,em=0,ry=0,rx=0)=>{
     const o=R.object(mesh,x+px,py,z+pz,w,h,d,col,ry,rx);o.surface=[mat,rough,metal,em];o.studio=true;out.push(o);return o;
   };
   add('box',0,.10,0,40,.10,40,'#202733',M.STUDIO,.30,.05);
   add('studio_disc',0,.158,0,1,1,1,'#252f3a',M.STUDIO,.23,.06);
   add('studio_ring',0,.164,0,1,1,1,'#6c7a8a',M.METAL,.33,.85);
   add('studio_cove',0,0,0,1,1,1,'#111923');
   add('box',0,6.5,10.45,36,8,.15,'#111923');
   for(const sign of [-1,1]){
     add('box',sign*11,8.8,2.0,.10,3.4,2.5,'#15202b');
     add('box',sign*10.93,8.8,2.0,.04,3.0,2.0,'#bacddd',M.LAMP,.6,0,.9);
     add('box',sign*5.7,9.8,-1,1.0,.045,5,'#d8e1e9',M.LAMP,.6,0,.8);
     add('box',sign*8.6,2.8,5.5,.055,5.4,.18,'#719cb7',M.LAMP,.5,0,.45);
   }
   text(out,x,3.6,z+10.32,10,.76,0,Math.PI);
   text(out,x,2.68,z+10.31,6.8,.70,1,Math.PI);
   return out;
 }
 function streetSigns(world){
   const out=[];
   const add=(...a)=>{const o=R.object(...a);out.push(o);return o;};
   // On the existing workshop's facade; nothing replaces the real hero-car livery.
   add('box',136.38,6.25,315,.13,1.8,13,'#101923');
   text(out,136.29,6.63,315,11,.54,0,-Math.PI/2);
   text(out,136.28,5.98,315,8.1,.49,1,-Math.PI/2);
   // An overhead sign beside Coast Road repeats the theme as an in-world landmark.
   for(const zz of [119,137])add('box',334,5,zz,.24,10,.24,'#3c4856');
   add('box',334,9,128,.24,3.0,19,'#121c28');
   text(out,333.83,9.60,128,17,.76,0,-Math.PI/2);
   text(out,333.82,8.39,128,11,.83,1,-Math.PI/2);
   // Garage detail: framed roller door, vent slats and work lights.
   for(const zz of [308,322]){
     add('box',136.1,2.0,zz,.22,4.0,.24,'#344553');
     const light=add('box',135.91,4.12,zz,.15,.21,.55,'#edce9d');light.surface=[M.LAMP,.6,0,1.4];
   }
   for(let zz=301;zz<330;zz+=1.8){const b=add('box',136.44,7.48,zz,.10,.12,1.2,'#4d5964');b.surface=[M.METAL,.45,.75,0];}
   // Raised metal manhole covers and drains, kept flush with the road surface.
   for(const [xx,zz] of [[100,278],[300,286],[100,120],[300,164]]){
     const o=add('cylinder',xx,.173,zz,1.05,.022,1.05,'#434c53');o.surface=[M.METAL,.65,.63,0];
     for(let j=-2;j<=2;j++)add('box',xx+j*.13,.187,zz,.035,.006,.71,'#19222c');
   }
   return out;
 }
 function storyAtlas(){
   const c=document.createElement('canvas');c.width=2048;c.height=512;const x=c.getContext('2d');
   x.clearRect(0,0,c.width,c.height);x.textAlign='center';x.textBaseline='middle';
   const texts=['LEGENDS NEVER DIE','they EVOLVE.','99½ MOTORWORKS','SAME SOUL. NEXT CHAPTER.'];
   texts.forEach((t,i)=>{x.font=(i===1?'italic 600 ':'600 ')+(i===1?100:88)+'px Arial';x.fillStyle=i===1?'#9bc2df':'#c3ccd5';x.fillText(t,1024,(3-i)*128+68,1960);});
   return c;
 }
 function environment(studioMode=false){
   const c=document.createElement('canvas');c.width=2048;c.height=1024;const x=c.getContext('2d'),random=C.rng(993);
   const bg=x.createLinearGradient(0,0,0,1024);
   bg.addColorStop(0,studioMode?'#273748':'#263649');bg.addColorStop(.43,studioMode?'#405168':'#556d86');bg.addColorStop(.55,studioMode?'#131b25':'#263648');bg.addColorStop(1,'#05090e');
   x.fillStyle=bg;x.fillRect(0,0,2048,1024);
   if(!studioMode){
     for(let i=0;i<38;i++){
       const px=i*56,w=22+random()*30,h=65+random()*130;
       x.fillStyle=['#192431','#253446','#2a3a4b'][i%3];x.fillRect(px,530-h,w,h+180);
       for(let yy=534-h;yy<551;yy+=18)for(let xx=px+7;xx<px+w-5;xx+=12)if(random()>.38){x.fillStyle=random()>.30?'#7f95aa':'#a59477';x.fillRect(xx,yy,4,7);}
     }
   }
   // Broad soft sources reveal a gloss-black surface without turning it into a chrome mirror.
   for(const [px,py,w,h,warm]of (studioMode?[[210,144,200,295,0],[980,170,305,170,0],[1670,238,155,320,1],[590,325,50,184,0]]:[[210,192,82,256,0],[996,160,133,230,0],[1700,315,46,206,1]])){
     const g=x.createLinearGradient(px-w*.12,0,px+w*1.12,0);
     g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.20,warm?'#ccaa82':'#cbd5dd');g.addColorStop(.55,warm?'#e1bc92':'#ebeff2');g.addColorStop(.80,warm?'#ccaa82':'#cbd5dd');g.addColorStop(1,'rgba(255,255,255,0)');
     x.fillStyle=g;x.fillRect(px-w*.12,py,w*1.24,h);
   }
   return c;
 }
 root.RebornArt={studio,streetSigns,storyAtlas,environment,text};
})(globalThis);

