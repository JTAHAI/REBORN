(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornNorthBerwickPresentation=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  const SCHEMA='reborn-north-berwick-presentation-v1';
  const CONTRACT_ID='north-berwick-route-coherence-v1';
  const ROUTE_ID='buttercup-drive-north-berwick-v1';
  const TIERS=Object.freeze({
    richDesktop:Object.freeze({id:'richDesktop',secondaryDetail:true,parkedCars:true,vegetation:true,streetFurniture:true}),
    balanced:Object.freeze({id:'balanced',secondaryDetail:true,parkedCars:true,vegetation:true,streetFurniture:true}),
    lowerMobile:Object.freeze({id:'lowerMobile',secondaryDetail:false,parkedCars:false,vegetation:false,streetFurniture:true})
  });
  const CLUSTERS=Object.freeze([
    Object.freeze({id:'mill',captureId:'slice-town-mill',label:'Olde Woolen Mill / Canal Street'}),
    Object.freeze({id:'market',captureId:'slice-neighborhood-market',label:"Allard's Market / Sunset Avenue"}),
    Object.freeze({id:'commercial',captureId:'slice-commercial-hannaford',label:'Hannaford / Somersworth Road'}),
    Object.freeze({id:'rural',captureId:'slice-rural-riverside',label:'Riverside Farm Stand / Elm Street'}),
    Object.freeze({id:'downtown',captureId:'slice-return-downtown',label:'Downtown return / Market Street'})
  ]);
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number(value)||0));
  const fail=message=>{throw new Error(message);};
  const tierId=value=>TIERS[value]?value:(value==='desktop'||value==='high'?'richDesktop':value==='mobile'||value==='low'?'lowerMobile':'balanced');
  const prop=(id,cluster,mesh,x,y,z,sx,sy,sz,color,yaw=0,material='standard',options={})=>Object.freeze({
    id,cluster,mesh,x:Number(x),y:Number(y),z:Number(z),sx:Number(sx),sy:Number(sy),sz:Number(sz),color,yaw:Number(yaw)||0,material,
    routeCritical:options.routeCritical===true,secondaryDetail:options.secondaryDetail===true,kind:options.kind||'dressing'
  });
  const add=(list,...args)=>{list.push(prop(...args));return list.at(-1);};
  const localPoint=(base,lateral,depth)=>{
    const co=Math.cos(base.yaw),si=Math.sin(base.yaw);
    return {x:base.x+co*lateral+si*depth,z:base.z-si*lateral+co*depth};
  };
  const frontInfo=base=>{
    const yaw=base.frontYaw,nx=Math.sin(yaw),nz=Math.cos(yaw),tx=Math.cos(yaw),tz=-Math.sin(yaw),ax=[Math.cos(base.yaw),-Math.sin(base.yaw)],az=[Math.sin(base.yaw),Math.cos(base.yaw)];
    const extent=Math.abs(nx*ax[0]+nz*ax[1])*base.w/2+Math.abs(nx*az[0]+nz*az[1])*base.d/2;
    return {yaw,nx,nz,tx,tz,extent,x:base.x+nx*extent,z:base.z+nz*extent};
  };
  const facadePoint=(base,lateral,forward=0)=>{const f=frontInfo(base);return {x:f.x+f.tx*lateral+f.nx*forward,z:f.z+f.tz*lateral+f.nz*forward,yaw:f.yaw};};
  function post(list,id,cluster,x,z,height=2.4,color='#5d5142',secondary=false){
    add(list,id,cluster,'cylinder',x,height/2,z,.09,height,.09,color,0,'standard',{secondaryDetail:secondary});
  }
  function sign(list,id,cluster,x,z,yaw,width=2.4,height=1.1,face='#d8d3c4',secondary=false,critical=true){
    const f={x,z,yaw,nx:Math.sin(yaw),nz:Math.cos(yaw),tx:Math.cos(yaw),tz:-Math.sin(yaw)};
    for(const side of [-1,1])add(list,id+'-post-'+(side<0?'a':'b'),cluster,'cylinder',x+f.tx*side*width*.34,height*.62,z+f.tz*side*width*.34,.075,height*1.24,.075,'#5b5145',0,'standard',{secondaryDetail:secondary,routeCritical:critical});
    add(list,id+'-face',cluster,'box',x,height+1.0,z,width,height,.16,face,yaw,'standard',{secondaryDetail:secondary,routeCritical:critical});
    add(list,id+'-cap',cluster,'box',x,height+1.62,z,width+.18,.12,.24,'#3f4947',yaw,'metal',{secondaryDetail:secondary,routeCritical:critical});
  }
  function lamp(list,id,cluster,x,z,yaw=0,secondary=false){
    add(list,id+'-post',cluster,'cylinder',x,3.5,z,.10,7,.10,'#394548',0,'metal',{secondaryDetail:secondary});
    add(list,id+'-arm',cluster,'box',x+Math.cos(yaw)*.5,6.8,z-Math.sin(yaw)*.5,1.0,.09,.09,'#475153',yaw,'metal',{secondaryDetail:secondary});
    add(list,id+'-light',cluster,'box',x+Math.cos(yaw)*.92,6.72,z-Math.sin(yaw)*.92,.54,.10,.28,'#ffe3ae',yaw,'lamp',{secondaryDetail:secondary});
  }
  function planter(list,id,cluster,x,z,size=1.45,secondary=false){
    add(list,id+'-base',cluster,'box',x,.33,z,size,.66,size,'#756d61',0,'standard',{secondaryDetail:secondary});
    add(list,id+'-soil',cluster,'box',x,.69,z,size*.82,.08,size*.82,'#4c3b2d',0,'standard',{secondaryDetail:secondary});
    add(list,id+'-shrub',cluster,'cone',x,1.33,z,size*.62,1.25,size*.62,'#395941',0,'standard',{secondaryDetail:secondary});
  }
  function bench(list,id,cluster,x,z,yaw=0,secondary=true){
    add(list,id+'-seat',cluster,'box',x,.62,z,1.8,.16,.55,'#6b503b',yaw,'standard',{secondaryDetail:secondary});
    const co=Math.cos(yaw),si=Math.sin(yaw);for(const side of [-1,1]){
      const px=x+co*side*.70,pz=z-si*side*.70;
      add(list,id+'-leg-'+side,cluster,'box',px,.33,pz,.12,.55,.42,'#3e4747',yaw,'metal',{secondaryDetail:secondary});
    }
    const bx=x+Math.sin(yaw)*.25,bz=z+Math.cos(yaw)*.25;
    add(list,id+'-back',cluster,'box',bx,1.02,bz,1.8,.72,.12,'#6b503b',yaw,'standard',{secondaryDetail:secondary});
  }
  function tree(list,id,cluster,x,z,height=7,radius=1.6,secondary=true,tone=0){
    add(list,id+'-trunk',cluster,'cylinder',x,height*.24,z,.22,height*.48,.22,'#65503a',0,'standard',{secondaryDetail:secondary});
    add(list,id+'-crown-a',cluster,'cone',x-.25,height*.63,z,radius*1.35,height*.57,radius*1.35,tone?'#496b49':'#3e5d43',0,'standard',{secondaryDetail:secondary});
    add(list,id+'-crown-b',cluster,'cone',x+.35,height*.72,z+.25,radius*1.02,height*.42,radius*1.02,tone?'#3f6044':'#34523d',0,'standard',{secondaryDetail:secondary});
  }
  function hedge(list,id,cluster,x,z,yaw,length=8,height=1.15,secondary=true){
    add(list,id,cluster,'box',x,height/2,z,length,height,1.05,'#35553d',yaw,'standard',{secondaryDetail:secondary});
  }
  function fence(list,id,cluster,x,z,yaw,length=12,secondary=true){
    const co=Math.cos(yaw),si=Math.sin(yaw),count=Math.max(2,Math.floor(length/3));
    for(let i=0;i<=count;i++){const t=i/count-.5,px=x+co*t*length,pz=z-si*t*length;add(list,id+'-post-'+i,cluster,'box',px,.72,pz,.13,1.44,.13,'#846e4f',yaw,'standard',{secondaryDetail:secondary});}
    for(const y of [.55,1.06])add(list,id+'-rail-'+y,cluster,'box',x,y,z,length,.13,.12,'#8b7455',yaw,'standard',{secondaryDetail:secondary});
  }
  function parkedCar(list,id,cluster,x,z,yaw,color='#59676a',secondary=true){
    add(list,id+'-shadow',cluster,'cylinder',x,.095,z,1.72,.025,3.55,'#28302e',yaw,'standard',{secondaryDetail:secondary});
    add(list,id+'-body',cluster,'box',x,.62,z,1.72,.62,3.65,color,yaw,'standard',{secondaryDetail:secondary});
    add(list,id+'-cabin',cluster,'box',x,1.08,z,1.48,.58,1.78,'#263942',yaw,'glass',{secondaryDetail:secondary});
    for(const side of [-1,1])for(const axle of [-1.18,1.18]){
      const co=Math.cos(yaw),si=Math.sin(yaw),px=x+co*side*.90+si*axle,pz=z-si*side*.90+co*axle;
      add(list,id+'-wheel-'+side+'-'+axle,cluster,'cylinder',px,.38,pz,.34,.20,.34,'#121719',yaw,'rubber',{secondaryDetail:secondary});
    }
  }
  function awning(list,id,cluster,base,lateral,y,width,color='#6f3035',secondary=false){
    const p=facadePoint(base,lateral,.40);
    add(list,id,cluster,'wedge',p.x,y,p.z,width,.65,1.15,color,p.yaw,'standard',{secondaryDetail:secondary,routeCritical:!secondary});
  }
  function facadeWindow(list,id,cluster,base,lateral,y,width=1.25,height=1.45,secondary=false,lit=false){
    const p=facadePoint(base,lateral,.17);
    add(list,id,cluster,'box',p.x,y,p.z,width,height,.12,lit?'#e1c88f':'#77929a',p.yaw,lit?'lamp':'glass',{secondaryDetail:secondary,routeCritical:!secondary});
    add(list,id+'-sill',cluster,'box',p.x,y-height*.55,p.z,width+.12,.10,.18,'#c7c1b2',p.yaw,'standard',{secondaryDetail:secondary});
  }

  const BASES=Object.freeze({
    mill:Object.freeze({x:3732.289127,z:4240.797724,w:75,d:25,yaw:1.50466188,frontYaw:1.68386419}),
    market:Object.freeze({x:3354.970539,z:4626.415875,w:22,d:14,yaw:-.283796931,frontYaw:2.876207345}),
    commercial:Object.freeze({x:3171.79455,z:4883.50896,w:74,d:42,yaw:-.040685026,frontYaw:-3.111055847}),
    rural:Object.freeze({x:3091.255293,z:6543.423594,w:38,d:22,yaw:.140570405,frontYaw:-1.927344684}),
    downtown:Object.freeze({x:4055.0,z:4379.0,w:45,d:30,yaw:1.888160863,frontYaw:1.888160863})
  });

  function millCluster(list){
    const c='mill',b=BASES.mill;
    for(let row=0;row<3;row++)for(let col=-7;col<=7;col++)facadeWindow(list,`mill-window-${row}-${col}`,c,b,col*4.45,3.0+row*3.25,1.55,1.72,row>1&&Math.abs(col)>5,(row+col)%4===0);
    for(let col=-8;col<=8;col++){const p=facadePoint(b,col*4.45,0.31);add(list,`mill-pilaster-${col}`,c,'box',p.x,6.7,p.z,.42,13.4,.44,'#704034',p.yaw,'brick',{secondaryDetail:col%2!==0});}
    for(const col of [-4.3,4.3]){const p=facadePoint(b,col,0.34);add(list,`mill-loading-door-${col}`,c,'box',p.x,2.35,p.z,4.8,4.5,.18,'#4d5858',p.yaw,'metal',{routeCritical:true});for(let y=.7;y<4.3;y+=.62)add(list,`mill-door-slat-${col}-${y}`,c,'box',p.x,y,p.z+.02,4.45,.055,.21,'#81908b',p.yaw,'metal',{secondaryDetail:true});}
    const fp=facadePoint(b,0,2.9);add(list,'mill-entry-canopy',c,'box',fp.x,4.8,fp.z,12,.38,4.6,'#3e4848',fp.yaw,'metal',{routeCritical:true});
    for(const side of [-1,1]){const p=facadePoint(b,side*5.2,2.3);add(list,'mill-canopy-post-'+side,c,'cylinder',p.x,2.5,p.z,.14,5,.14,'#3b4646',0,'metal',{routeCritical:true});}
    const canalYaw=1.58;add(list,'mill-canal-water',c,'box',3697.5,.025,4250.4,10,.05,78,'#275c67',canalYaw,'water',{routeCritical:true});
    add(list,'mill-canal-wall-a',c,'box',3703.0,1.0,4250.4,1.2,2.0,80,'#77756b',canalYaw,'standard',{routeCritical:true});
    add(list,'mill-canal-wall-b',c,'box',3692.0,.65,4250.4,.8,1.3,80,'#686a64',canalYaw,'standard',{secondaryDetail:true});
    for(let i=-3;i<=3;i++){const p=localPoint(b,i*9.5,17.5);parkedCar(list,'mill-parked-'+i,c,p.x,p.z,b.yaw+(i%2?Math.PI:0),['#4b5c61','#75564b','#8b8d80','#3e4b50'][Math.abs(i)%4],true);}
    sign(list,'mill-gateway',c,3754.0,4221.0,-1.69,3.2,1.35,'#d9d2bd',false,true);
    for(const [i,x,z] of [[0,3750.8,4218.5],[1,3757.4,4219.1]])lamp(list,'mill-entry-lamp-'+i,c,x,z,-1.69,false);
    for(let i=0;i<6;i++){const p=localPoint(b,-32+i*12,-18.5);tree(list,'mill-river-tree-'+i,c,p.x,p.z,7.2+(i%2),1.6,true,i%2);}
  }
  function marketCluster(list){
    const c='market',b=BASES.market;
    for(const col of [-7.0,-4.6,-2.2,2.2,4.6,7.0])facadeWindow(list,'market-window-'+col,c,b,col,2.55,1.65,2.25,false,Math.abs(col)>5);
    const door=facadePoint(b,0,.24);add(list,'market-door',c,'box',door.x,1.55,door.z,1.55,2.9,.15,'#4c6168',door.yaw,'glass',{routeCritical:true});
    for(const col of [-7,-4.6,-2.2,2.2,4.6,7])awning(list,'market-awning-'+col,c,b,col,4.45,2.0,'#7d3036',false);
    const signP=facadePoint(b,0,.44);add(list,'market-sign-band',c,'box',signP.x,5.25,signP.z,15.8,.85,.22,'#6f2930',signP.yaw,'metal',{routeCritical:true});
    const walk=facadePoint(b,0,2.2);add(list,'market-sidewalk',c,'box',walk.x,.13,walk.z,27,.26,4.2,'#a5a49b',walk.yaw,'standard',{routeCritical:true});
    for(const side of [-1,1]){const p=facadePoint(b,side*9.5,3.3);planter(list,'market-planter-'+side,c,p.x,p.z,1.25,true);}
    sign(list,'market-road-sign',c,3358.8,4615.4,.31,2.55,1.1,'#d8d4bf',false,true);
    hedge(list,'market-hedge-a',c,3339.5,4617.5,.31,18,1.05,true);hedge(list,'market-hedge-b',c,3375.6,4637.0,.31,15,1.10,true);
    for(let i=0;i<5;i++)tree(list,'market-tree-'+i,c,3327+i*12,4598+(i%2)*7,6.8+(i%3),1.45,true,i%2);
    parkedCar(list,'market-parked-a',c,3346.5,4608.5,.31,'#596b6b',true);parkedCar(list,'market-parked-b',c,3368.5,4611.5,.31+Math.PI,'#755a4f',true);
    post(list,'market-mailbox-post',c,3361.3,4607.7,1.15,'#4a5049',true);add(list,'market-mailbox-box',c,'box',3361.3,1.15,4607.7,.68,.55,.92,'#47514c',.31,'metal',{secondaryDetail:true});
  }
  function commercialCluster(list){
    const c='commercial',b=BASES.commercial;
    const f=frontInfo(b);
    for(let i=-8;i<=8;i++){const p=facadePoint(b,i*3.7,.19);add(list,'hannaford-facade-bay-'+i,c,'box',p.x,4.1,p.z,2.85,4.9,.14,i%5===0?'#809991':'#b8b7aa',p.yaw,i%5===0?'glass':'standard',{secondaryDetail:i%3!==0,routeCritical:i===0});}
    for(const side of [-1,1]){const p=facadePoint(b,side*12.5,3.2);add(list,'hannaford-entry-canopy-'+side,c,'box',p.x,4.55,p.z,13,.38,6.2,'#356b50',p.yaw,'metal',{routeCritical:true});for(const edge of [-1,1]){const q=facadePoint(b,side*12.5+edge*5.5,4.9);add(list,'hannaford-entry-post-'+side+'-'+edge,c,'cylinder',q.x,2.35,q.z,.16,4.7,.16,'#d7d6cb',0,'metal',{routeCritical:true});}}
    const signP=facadePoint(b,0,.45);add(list,'hannaford-main-sign',c,'box',signP.x,7.35,signP.z,24,1.35,.30,'#2e6f4e',signP.yaw,'metal',{routeCritical:true});
    sign(list,'hannaford-pylon',c,3139.2,4880.3,.035,4.2,2.0,'#d8d9d2',false,true);
    const lotYaw=.035;
    for(let row=0;row<4;row++)for(let col=-5;col<=5;col++)if((row+col)%3!==0){const x=3137+col*4.8+row*.2,z=4867+row*9.2;parkedCar(list,'hannaford-car-'+row+'-'+col,c,x,z,lotYaw+(row%2?Math.PI:0),['#4c5b60','#72594f','#858a7d','#3d4a51','#8b6e63'][(row*3+col+10)%5],true);}
    for(const row of [0,1])for(const side of [-1,1]){const x=3137+side*27,z=4872+row*25;add(list,'hannaford-island-'+row+'-'+side,c,'box',x,.18,z,3.2,.36,15,'#aaa99d',lotYaw,'standard',{secondaryDetail:true});tree(list,'hannaford-island-tree-'+row+'-'+side,c,x,z,6.2,1.45,true,row);}
    for(const [i,x,z] of [[0,3109,4868],[1,3167,4868],[2,3109,4902],[3,3167,4902]])lamp(list,'hannaford-lot-lamp-'+i,c,x,z,lotYaw,true);
    for(const [i,x,z] of [[0,3123,4878],[1,3151,4890]]){add(list,'hannaford-cart-corral-base-'+i,c,'box',x,.22,z,5,.15,2.6,'#c7cbc6',lotYaw,'metal',{secondaryDetail:true});for(const side of [-1,1])add(list,'hannaford-cart-corral-rail-'+i+'-'+side,c,'box',x,1.05,z+side*1.15,5,.08,.08,'#adb8b5',lotYaw,'metal',{secondaryDetail:true});}
    for(let i=-5;i<=5;i++){const p=facadePoint(b,i*6.2,10.5);add(list,'hannaford-sidewalk-bollard-'+i,c,'cylinder',p.x,.65,p.z,.12,1.3,.12,'#4e5c59',0,'metal',{secondaryDetail:true});}
  }
  function ruralCluster(list){
    const c='rural',b=BASES.rural;
    const f=frontInfo(b);
    for(const col of [-13,-8,-3,3,8,13])facadeWindow(list,'farm-window-'+col,c,b,col,3.25,1.45,1.6,true,(col+13)%5===0);
    const door=facadePoint(b,0,.28);add(list,'farm-barn-door',c,'box',door.x,2.45,door.z,6.8,4.65,.18,'#6f4c37',door.yaw,'standard',{routeCritical:true});
    for(const d of [-2,-1,0,1,2]){const p=facadePoint(b,d*1.3,.42);add(list,'farm-door-board-'+d,c,'box',p.x,2.45,p.z,.12,4.4,.22,'#9c7655',p.yaw,'standard',{secondaryDetail:true});}
    sign(list,'riverside-farm-sign',c,3052.7,6540.2,-1.24,3.5,1.35,'#d6c7a2',false,true);
    fence(list,'riverside-road-fence-a',c,3043.5,6549.0,-1.24,28,false);fence(list,'riverside-road-fence-b',c,3066.0,6556.5,-1.24,18,true);
    for(let i=0;i<10;i++){const x=3028+i*8.4,z=6580+(i%2)*3.5;add(list,'farm-hay-'+i,c,'cylinder',x,.62,z,1.15,1.24,1.15,'#b89b58',.15*i,'standard',{secondaryDetail:true});}
    for(let row=0;row<6;row++){const x=3058+row*6.4,z=6502+row*1.1;add(list,'farm-crop-row-'+row,c,'box',x,.18,z,2.2,.24,48,'#6d4f31',-.98,'standard',{secondaryDetail:row>2});for(let i=0;i<6;i++){const p=localPoint({x,z,yaw:-.98},0,-19+i*7.2);add(list,'farm-crop-'+row+'-'+i,c,'cone',p.x,.48,p.z,.5,.85,.5,row%2?'#48653f':'#3e5a39',0,'standard',{secondaryDetail:true});}}
    const stand={x:3062.8,z:6535.5,yaw:-1.24};add(list,'farm-produce-roof',c,'gableRoof',stand.x,3.2,stand.z,8.5,2.2,5.0,'#7b4438',stand.yaw,'standard',{routeCritical:true});add(list,'farm-produce-counter',c,'box',stand.x,1.0,stand.z,7.4,1.2,2.4,'#9a7650',stand.yaw,'standard',{routeCritical:true});
    for(const side of [-1,1]){const p=localPoint(stand,side*3.4,1.7);add(list,'farm-produce-post-'+side,c,'cylinder',p.x,1.6,p.z,.12,3.2,.12,'#6e543c',0,'standard',{routeCritical:true});}
    for(let i=0;i<7;i++)tree(list,'farm-orchard-'+i,c,3115+i*9,6505+(i%2)*9,6.2,1.5,true,i%2);
    parkedCar(list,'farm-parked-pickup',c,3080.5,6518.5,-1.24,'#6d594b',true);
  }
  function downtownCluster(list){
    const c='downtown';
    // Shopfront rhythm and lit windows along the actual Market/Main Street return.
    const storefronts=[
      {x:4057.3,z:4397.8,yaw:1.888,w:17},{x:4027.4,z:4382.3,yaw:1.888,w:14},{x:4070.0,z:4333.0,yaw:1.888,w:15},{x:4014.1,z:4377.8,yaw:1.888,w:12}
    ];
    storefronts.forEach((s,index)=>{
      for(let col=-2;col<=2;col++){const x=s.x+Math.cos(s.yaw)*col*(s.w/5.4),z=s.z-Math.sin(s.yaw)*col*(s.w/5.4),lit=(index+col)%2===0;add(list,`downtown-window-${index}-${col}`,c,'box',x,2.15,z,2.15,2.65,.14,lit?'#e7c887':'#789097',s.yaw,lit?'lamp':'glass',{secondaryDetail:Math.abs(col)===2,routeCritical:col===0});}
      add(list,'downtown-sign-band-'+index,c,'box',s.x,4.65,s.z,s.w,.75,.22,['#714033','#3d5f59','#695436','#5b4f68'][index],s.yaw,'metal',{routeCritical:true});
      for(const col of [-1,0,1])awning(list,'downtown-awning-'+index+'-'+col,c,{x:s.x,z:s.z,w:s.w,d:10,yaw:s.yaw,frontYaw:s.yaw},col*(s.w/3.5),3.75,s.w/4.5,['#80443b','#3f6259','#6a5438','#5f506d'][index],true);
    });
    for(const [i,x,z,yaw] of [[0,4048.0,4389.5,1.89],[1,4065.0,4377.8,1.89],[2,4036.0,4369.0,1.89],[3,4077.0,4390.0,1.89]])lamp(list,'downtown-lamp-'+i,c,x,z,yaw,false);
    planter(list,'downtown-planter-a',c,4060.5,4375.8,1.55,false);planter(list,'downtown-planter-b',c,4063.0,4383.0,1.55,false);planter(list,'downtown-planter-c',c,4043.0,4387.0,1.45,true);
    bench(list,'downtown-bench-a',c,4066.5,4383.8,1.89,true);bench(list,'downtown-bench-b',c,4041.5,4375.5,1.89,true);
    for(let i=-3;i<=3;i++)add(list,'downtown-crosswalk-main-'+i,c,'box',4058.0+i*1.45,.176,4371.6,1.05,.025,4.4,'#d7d9d2',0,'standard',{routeCritical:true});
    for(let i=-2;i<=2;i++)add(list,'downtown-crosswalk-side-'+i,c,'box',4073.2,.177,4380.0+i*1.45,4.2,.025,1.05,'#d7d9d2',0,'standard',{routeCritical:true});
    for(const [i,x,z,yaw,color] of [[0,4045,4390,1.89,'#53666b'],[1,4074,4365,1.89+Math.PI,'#795d51'],[2,4029,4394,1.89,'#777d72']])parkedCar(list,'downtown-parked-'+i,c,x,z,yaw,color,true);
    sign(list,'downtown-wayfinding',c,4069.5,4386.5,1.89,2.4,1.15,'#d8d3c4',false,true);
    for(const [i,x,z] of [[0,4040,4402],[1,4078,4402],[2,4015,4358]])tree(list,'downtown-tree-'+i,c,x,z,7.2,1.5,true,i%2);
  }
  function corridorDressing(list,world){
    const c='corridor';
    const roads=(world?.roads||[]).filter(r=>['Canal Street','Market Street','Main Street','Elm Street','Somersworth Road','Wells Street'].includes(r.name));
    let reflectors=0;
    for(let i=0;i<roads.length&&reflectors<54;i+=Math.max(1,Math.floor(roads.length/54))){const r=roads[i],dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz);if(len<8)continue;const yaw=Math.atan2(dx,dz),mx=(r.x1+r.x2)/2,mz=(r.z1+r.z2)/2;for(const side of [-1,1]){const x=mx+Math.cos(yaw)*(r.width/2+1.0)*side,z=mz-Math.sin(yaw)*(r.width/2+1.0)*side;add(list,'route-reflector-'+reflectors+'-'+side,c,'box',x,.42,z,.10,.84,.10,'#d9d7c6',yaw,'standard',{secondaryDetail:true});add(list,'route-reflector-face-'+reflectors+'-'+side,c,'box',x,.67,z,.13,.15,.13,side>0?'#f2d685':'#c7d8df',yaw,'lamp',{secondaryDetail:true});}reflectors++;}
    const gateways=[
      [3761,4212,-1.69,'MILL DISTRICT'],[3374,4595,.31,'MARKET'],[3140,4848,.03,'COMMERCIAL'],[3038,6538,-1.24,'RIVERSIDE'],[4068,4362,1.89,'DOWNTOWN']
    ];
    gateways.forEach((g,i)=>sign(list,'route-gateway-'+i,c,g[0],g[1],g[2],2.6,1.0,'#d4cfbf',true,true));
  }

  function allProps(world){
    const list=[];millCluster(list);marketCluster(list);commercialCluster(list);ruralCluster(list);downtownCluster(list);corridorDressing(list,world);
    return list;
  }
  function props(world,tier='richDesktop'){
    const selected=TIERS[tierId(tier)],items=allProps(world).filter(item=>selected.secondaryDetail||!item.secondaryDetail||item.routeCritical);
    return items.map(clone);
  }
  function summary(world,tier='richDesktop'){
    const id=tierId(tier),items=props(world,id),clusters={};
    for(const item of items){clusters[item.cluster]=(clusters[item.cluster]||0)+1;}
    return Object.freeze({schema:SCHEMA,contractId:CONTRACT_ID,routeId:ROUTE_ID,tier:id,props:items.length,routeCritical:items.filter(item=>item.routeCritical).length,secondary:items.filter(item=>item.secondaryDetail).length,clusters:Object.freeze(clusters)});
  }
  function validateContract(value,world){
    if(!value||value.schema!==SCHEMA)fail('Unsupported North Berwick presentation schema');
    if(value.id!==CONTRACT_ID||value.routeContractId!==ROUTE_ID)fail('North Berwick presentation contract identity differs');
    if(!Array.isArray(value.clusters)||value.clusters.length!==CLUSTERS.length)fail('North Berwick presentation contract requires five route clusters');
    for(const expected of CLUSTERS){const row=value.clusters.find(item=>item.id===expected.id);if(!row||row.captureId!==expected.captureId)fail('Missing route presentation cluster: '+expected.id);}
    const rich=summary(world,'richDesktop'),mobile=summary(world,'lowerMobile');
    if(rich.props<Number(value.tiers?.richDesktop?.minimumProps||0))fail('Rich desktop presentation has too few deterministic props');
    if(mobile.props<Number(value.tiers?.lowerMobile?.minimumProps||0))fail('Lower mobile presentation has too few protected props');
    if(mobile.routeCritical!==rich.routeCritical)fail('Lower mobile tier may not remove route-critical props');
    if(value.approval?.ownerVisualApproval!=='pending'||value.approval?.d04OwnerAcceptance!=='pending'||value.approval?.d05WorldExpansion!=='pending')fail('Presentation contract may not infer owner approval');
    return Object.freeze({ok:true,schema:SCHEMA,richDesktop:rich,lowerMobile:mobile,ownerVisualApproval:'pending'});
  }
  function contract(){return clone({schema:SCHEMA,id:CONTRACT_ID,routeContractId:ROUTE_ID,clusters:CLUSTERS,tiers:{richDesktop:{minimumProps:260},lowerMobile:{minimumProps:80}},approval:{ownerVisualApproval:'pending',d04OwnerAcceptance:'pending',d05WorldExpansion:'pending'}});}
  return Object.freeze({SCHEMA,CONTRACT_ID,ROUTE_ID,TIERS,CLUSTERS,BASES,contract,validateContract,props,summary});
});
