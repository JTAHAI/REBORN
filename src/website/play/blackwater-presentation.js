(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornBlackwaterPresentation=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';

  const SCHEMA='reborn-blackwater-presentation-v1';
  const CONTRACT_ID='blackwater-chapter-activity-coherence-v1';
  const CAPTURE_SCHEMA='reborn-blackwater-capture-contract-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59,BUILD=68;
  const TIERS=Object.freeze({
    richDesktop:Object.freeze({id:'richDesktop',secondaryRate:1}),
    balanced:Object.freeze({id:'balanced',secondaryRate:.40}),
    lowerMobile:Object.freeze({id:'lowerMobile',secondaryRate:0})
  });
  const CLUSTERS=Object.freeze([
    Object.freeze({id:'motorworks',label:'Motorworks / starting garage'}),
    Object.freeze({id:'first-light',label:'First Light / Mill Street gateway'}),
    Object.freeze({id:'mill-district',label:'Blackwater mill district'}),
    Object.freeze({id:'harbor-waterfront',label:'Harbor waterfront'}),
    Object.freeze({id:'coast-road',label:'Coast Road'}),
    Object.freeze({id:'pursuit-alleys',label:'Pursuit alleys'}),
    Object.freeze({id:'breaker-yard',label:'Breaker Yard arena'})
  ]);
  const ACTIVITY_IDS=Object.freeze([
    'chapter-01-ignition','chapter-02-road','chapter-03-ghost','chapter-04-evolve',
    'harbor-run','lose-the-tail','breaker-yard'
  ]);
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message);};
  const tierId=value=>TIERS[value]?value:(value==='desktop'||value==='high'?'richDesktop':value==='mobile'||value==='low'?'lowerMobile':'balanced');
  const stableUnit=id=>{let h=2166136261;for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0)/4294967295;};
  const prop=(id,cluster,mesh,x,y,z,sx,sy,sz,color,yaw=0,material='standard',options={})=>Object.freeze({
    id,cluster,mesh,x:Number(x),y:Number(y),z:Number(z),sx:Number(sx),sy:Number(sy),sz:Number(sz),color,yaw:Number(yaw)||0,material,
    activityCritical:options.activityCritical===true,secondaryDetail:options.secondaryDetail===true,kind:options.kind||'dressing',activities:Object.freeze([...(options.activities||[])])
  });
  const add=(list,...args)=>{list.push(prop(...args));return list.at(-1);};
  const local=(base,lateral,forward)=>{const co=Math.cos(base.yaw||0),si=Math.sin(base.yaw||0);return{x:base.x+co*lateral+si*forward,z:base.z-si*lateral+co*forward};};
  const critical=(activities,kind='identity')=>({activityCritical:true,activities,kind});
  const secondary=(activities,kind='detail')=>({secondaryDetail:true,activities,kind});

  function lamp(list,id,cluster,x,z,yaw=0,activities=[],isCritical=false,height=7.4){
    const opts=isCritical?critical(activities,'lighting'):secondary(activities,'lighting');
    add(list,id+'-post',cluster,'cylinder',x,height/2,z,.12,height,.12,'#35414a',0,'metal',opts);
    add(list,id+'-arm',cluster,'box',x+Math.cos(yaw)*.58,height-.36,z-Math.sin(yaw)*.58,1.18,.10,.10,'#4b555b',yaw,'metal',opts);
    add(list,id+'-head',cluster,'box',x+Math.cos(yaw)*1.08,height-.46,z-Math.sin(yaw)*1.08,.62,.14,.32,'#ffe0a3',yaw,'lamp',opts);
  }
  function parkedCar(list,id,cluster,x,z,yaw,color,activities=[],isCritical=false){
    const opts=isCritical?critical(activities,'parked-vehicle'):secondary(activities,'parked-vehicle');
    add(list,id+'-shadow',cluster,'cylinder',x,.08,z,1.78,.03,3.72,'#252c30',yaw,'standard',opts);
    add(list,id+'-body',cluster,'box',x,.59,z,1.78,.62,3.75,color,yaw,'standard',opts);
    add(list,id+'-cabin',cluster,'box',x,1.07,z,1.46,.58,1.78,'#233943',yaw,'glass',opts);
    for(const side of [-1,1])for(const axle of [-1,1]){const px=x+Math.cos(yaw)*side*.91+Math.sin(yaw)*axle*1.12,pz=z-Math.sin(yaw)*side*.91+Math.cos(yaw)*axle*1.12;add(list,id+'-wheel-'+side+'-'+axle,cluster,'cylinder',px,.36,pz,.34,.22,.34,'#101517',yaw,'rubber',opts);}
  }
  function sign(list,id,cluster,x,z,yaw,width,height,color,activities=[],isCritical=true){
    const opts=isCritical?critical(activities,'signage'):secondary(activities,'signage');
    for(const side of [-1,1])add(list,id+'-post-'+side,cluster,'cylinder',x+Math.cos(yaw)*side*width*.34,height*.72,z-Math.sin(yaw)*side*width*.34,.075,height*1.45,.075,'#434c51',0,'metal',opts);
    add(list,id+'-face',cluster,'box',x,height+1.0,z,width,height,.18,color,yaw,'standard',opts);
    add(list,id+'-light',cluster,'box',x,height+1.03,z,width*.74,.12,.22,'#f0d69a',yaw,'lamp',opts);
  }
  function container(list,id,cluster,x,z,yaw,color,activities=[],isCritical=false,stack=0){
    const opts=isCritical?critical(activities,'container'):secondary(activities,'container');
    add(list,id+'-body',cluster,'box',x,1.35+stack*2.72,z,6.0,2.7,2.45,color,yaw,'metal',opts);
    for(let i=-2;i<=2;i++)add(list,id+'-rib-'+i,cluster,'box',x+Math.cos(yaw)*i*1.0,1.35+stack*2.72,z-Math.sin(yaw)*i*1.0,.11,2.45,2.53,'#59636a',yaw,'metal',opts);
  }
  function bollard(list,id,cluster,x,z,color,activities=[],isCritical=false){
    const opts=isCritical?critical(activities,'safety'):secondary(activities,'safety');
    add(list,id+'-post',cluster,'cylinder',x,.52,z,.14,1.04,.14,color,0,'metal',opts);
    add(list,id+'-band',cluster,'cylinder',x,.78,z,.16,.13,.16,'#d8d1a9',0,'lamp',opts);
  }
  function fence(list,id,cluster,x,z,yaw,length,activities=[],isCritical=false){
    const opts=isCritical?critical(activities,'boundary'):secondary(activities,'boundary');
    const count=Math.max(2,Math.floor(length/4)),co=Math.cos(yaw),si=Math.sin(yaw);
    for(let i=0;i<=count;i++){const t=i/count-.5;add(list,id+'-post-'+i,cluster,'box',x+co*t*length,1.1,z-si*t*length,.11,2.2,.11,'#596368',yaw,'metal',opts);}
    for(const y of [.42,1.12,1.83])add(list,id+'-rail-'+y,cluster,'box',x,y,z,length,.07,.07,'#697379',yaw,'metal',opts);
  }
  function crosswalk(list,id,cluster,x,z,yaw,width,activities=[]){
    for(let i=-4;i<=4;i++){const p=local({x,z,yaw},i*1.35,0);add(list,id+'-'+i,cluster,'box',p.x,.185,p.z,.72,.025,width,'#d9ddd5',yaw,'standard',critical(activities,'road-marking'));}
  }
  function signal(list,id,cluster,x,z,yaw,activities=[]){
    const p=local({x,z,yaw},0,0),opts=critical(activities,'traffic-control');
    add(list,id+'-pole',cluster,'cylinder',p.x,3.8,p.z,.13,7.6,.13,'#454f53',0,'metal',opts);
    add(list,id+'-arm',cluster,'box',p.x+Math.cos(yaw)*3.2,7.35,p.z-Math.sin(yaw)*3.2,6.4,.12,.12,'#515a5e',yaw,'metal',opts);
    for(let i=0;i<3;i++)add(list,id+'-head-'+i,cluster,'box',p.x+Math.cos(yaw)*(5.35-i*1.15),6.92,p.z-Math.sin(yaw)*(5.35-i*1.15),.42,.78,.28,i===0?'#d9534f':i===1?'#d7ac4f':'#5fb777',yaw,'lamp',opts);
  }
  function facadeWindows(list,prefix,cluster,base,w,h,rows,cols,activities=[],secondaryOnly=true,color='#4c6976'){
    for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
      const lx=-w/2+(col+.5)*w/cols, y=2.2+row*(h-3)/Math.max(1,rows-1), p=local(base,lx,-base.d/2-.12), opts=secondaryOnly?secondary(activities,'facade-window'):critical(activities,'facade-window');
      add(list,prefix+'-'+row+'-'+col,cluster,'box',p.x,y,p.z,Math.max(.65,w/cols*.54),1.25,.12,(row+col)%5===0?'#e4bd76':color,base.yaw,'glass',opts);
    }
  }
  function loadingDoor(list,id,cluster,base,lateral,width,height,activities=[],isCritical=true){
    const p=local(base,lateral,-base.d/2-.16),opts=isCritical?critical(activities,'loading-door'):secondary(activities,'loading-door');
    add(list,id+'-door',cluster,'box',p.x,height/2,p.z,width,height,.16,'#56636b',base.yaw,'metal',opts);
    for(let y=.5;y<height;y+=.62)add(list,id+'-slat-'+Math.round(y*10),cluster,'box',p.x,y,p.z,width-.18,.055,.20,'#7c868a',base.yaw,'metal',opts);
    add(list,id+'-lamp',cluster,'box',p.x,height+.48,p.z,.82,.18,.32,'#ffd89c',base.yaw,'lamp',opts);
  }
  function fireEscape(list,id,cluster,base,lateral,levels,activities=[]){
    const p=local(base,lateral,-base.d/2-.55),opts=secondary(activities,'fire-escape');
    for(let level=0;level<levels;level++){
      const y=3.0+level*3.2;add(list,id+'-platform-'+level,cluster,'box',p.x,y,p.z,3.8,.10,1.18,'#4d575b',base.yaw,'metal',opts);
      for(const side of [-1,1])add(list,id+'-rail-'+level+'-'+side,cluster,'box',p.x+Math.cos(base.yaw)*side*1.82,y+.58,p.z-Math.sin(base.yaw)*side*1.82,.07,1.1,1.15,'#5c6669',base.yaw,'metal',opts);
      if(level<levels-1)add(list,id+'-ladder-'+level,cluster,'box',p.x+Math.cos(base.yaw)*1.45,y+1.65,p.z-Math.sin(base.yaw)*1.45,.12,3.2,.18,'#6b7375',base.yaw+.27,'metal',opts);
    }
  }

  function motorworks(list){
    const c='motorworks',activities=['chapter-01-ignition','chapter-02-road','harbor-run'];
    const base={x:149,z:315,yaw:-Math.PI/2,d:32};
    add(list,'motorworks-roof-band',c,'box',149,8.35,315,26.3,.55,33.1,'#26363c',0,'metal',critical(activities,'building-identity'));
    add(list,'motorworks-sign-wall',c,'box',136.25,6.2,315,.22,1.25,12.0,'#7e252b',0,'metal',critical(activities,'signage'));
    add(list,'motorworks-sign-light',c,'box',136.02,6.18,315,.16,.35,9.5,'#ffd39a',0,'lamp',critical(activities,'signage'));
    for(let bay=0;bay<3;bay++){
      const z=306+bay*9;add(list,'motorworks-bay-'+bay,c,'box',136.0,2.35,z,.20,4.55,6.4,'#18252b',0,'metal',critical(activities,'service-bay'));
      for(let y=.55;y<4.2;y+=.55)add(list,'motorworks-bay-slat-'+bay+'-'+Math.round(y*10),c,'box',135.86,y,z,.08,.055,6.05,'#708087',0,'metal',secondary(activities,'service-bay-detail'));
      add(list,'motorworks-bay-lamp-'+bay,c,'box',135.78,5.1,z,.16,.22,2.2,'#ffcb86',0,'lamp',critical(activities,'lighting'));
    }
    add(list,'motorworks-canopy',c,'box',128.5,4.7,315,15,.32,29,'#334248',0,'metal',critical(activities,'entry-canopy'));
    for(const z of [303,315,327])add(list,'motorworks-canopy-post-'+z,c,'cylinder',122.0,2.35,z,.16,4.7,.16,'#8b9597',0,'metal',critical(activities,'entry-canopy'));
    sign(list,'motorworks-road-sign',c,104,287,0,5.2,1.35,'#1b2930',activities,true);
    for(let i=0;i<12;i++){const x=100+(i%4)*8,z=298+Math.floor(i/4)*10;add(list,'motorworks-lot-stripe-'+i,c,'box',x,.17,z,.12,.025,6.3,'#c6c9bd',0,'standard',secondary(activities,'lot-marking'));}
    for(const [i,x,z,yaw,color] of [[0,114,301,0,'#59666c'],[1,114,316,0,'#67474c'],[2,114,331,0,'#776d58'],[3,167,290,Math.PI,'#46545e'],[4,176,300,Math.PI,'#806353']])parkedCar(list,'motorworks-car-'+i,c,x,z,yaw,color,activities,false);
    for(let i=0;i<5;i++){const z=300+i*6.5;add(list,'motorworks-tire-stack-'+i,c,'cylinder',170,.42,z,.48,.22,.48,'#111719',0,'rubber',secondary(activities,'workshop-detail'));add(list,'motorworks-tire-stack-b-'+i,c,'cylinder',170,.72,z,.48,.22,.48,'#111719',0,'rubber',secondary(activities,'workshop-detail'));}
    for(const [i,x,z] of [[0,118,286],[1,118,343],[2,170,343],[3,171,286]])lamp(list,'motorworks-lamp-'+i,c,x,z,i%2?Math.PI:0,activities,i<2);
    for(let i=0;i<18;i++){const a=i/18*Math.PI*2,x=149+Math.cos(a)*(37+(i%3)*3),z=315+Math.sin(a)*(34+(i%2)*4);add(list,'motorworks-edge-reflector-'+i,c,'box',x,.42,z,.12,.84,.12,'#efdc9f',a,'lamp',secondary(activities,'route-guide'));}
  }

  function firstLight(list){
    const c='first-light',activities=['chapter-01-ignition','chapter-02-road','harbor-run'];
    crosswalk(list,'first-light-east-west',c,100,240,0,15,activities);crosswalk(list,'first-light-north-south',c,100,240,Math.PI/2,15,activities);
    const signals=[[84,224,0],[116,256,Math.PI],[84,256,Math.PI/2],[116,224,-Math.PI/2]];
    signals.forEach((v,i)=>signal(list,'first-light-signal-'+i,c,...v,activities));
    sign(list,'first-light-gateway',c,100,211,0,6.4,1.1,'#25353d',activities,true);
    add(list,'first-light-gateway-text',c,'box',100,3.15,211,4.8,.25,.20,'#e1c88e',0,'lamp',critical(activities,'signage'));
    for(let i=-10;i<=10;i++){add(list,'first-light-lane-reflector-'+i,c,'box',100+i*4,.22,240,.12,.045,.26,i%2?'#e9d190':'#d5d9d4',0,'lamp',secondary(activities,'road-marking'));add(list,'first-light-cross-reflector-'+i,c,'box',100,.22,240+i*4,.26,.045,.12,i%2?'#e9d190':'#d5d9d4',0,'lamp',secondary(activities,'road-marking'));}
    for(const [i,x,z] of [[0,74,214],[1,126,266],[2,74,266],[3,126,214]])lamp(list,'first-light-corner-lamp-'+i,c,x,z,i%2?Math.PI:0,activities,true);
    for(let i=0;i<8;i++){const side=i%2?-1:1,x=100+side*(23+Math.floor(i/2)*3),z=205+Math.floor(i/2)*24;add(list,'first-light-planter-'+i,c,'box',x,.4,z,2.2,.8,1.2,'#586056',0,'standard',secondary(activities,'streetscape'));add(list,'first-light-shrub-'+i,c,'cone',x,1.4,z,1.7,2.6,1.7,'#3d5948',0,'standard',secondary(activities,'streetscape'));}
  }

  function millDistrict(list){
    const c='mill-district',activities=['chapter-02-road','chapter-03-ghost','harbor-run','lose-the-tail'];
    const mills=[
      {id:'southwest',x:-243,z:-303,w:43,d:41,h:27,yaw:0},{id:'southeast',x:-157,z:-303,w:46,d:38,h:22,yaw:0},
      {id:'midwest',x:-243,z:-103,w:48,d:44,h:30,yaw:0},{id:'mideast',x:-157,z:-103,w:42,d:40,h:24,yaw:0},
      {id:'northwest',x:-243,z:97,w:45,d:38,h:28,yaw:0},{id:'northeast',x:-157,z:97,w:48,d:44,h:32,yaw:0}
    ];
    for(const m of mills){
      add(list,'mill-cornice-'+m.id,c,'box',m.x,m.h+.45,m.z,m.w+1.2,.65,m.d+1.2,'#5b463d',m.yaw,'brick',critical(activities,'mill-identity'));
      facadeWindows(list,'mill-window-'+m.id,c,m,m.w,m.h,Math.max(3,Math.floor(m.h/4.2)),Math.max(6,Math.floor(m.w/5.2)),activities,true,'#435d67');
      for(let col=0;col<Math.max(5,Math.floor(m.w/6));col++){const lx=-m.w/2+(col+.5)*m.w/Math.max(5,Math.floor(m.w/6)),p=local(m,lx,-m.d/2-.20);add(list,'mill-pilaster-'+m.id+'-'+col,c,'box',p.x,m.h/2,p.z,.55,m.h,.24,'#7b5144',m.yaw,'brick',secondary(activities,'facade-detail'));}
      loadingDoor(list,'mill-loading-'+m.id,c,m,-m.w*.22,5.2,4.6,activities,true);
      loadingDoor(list,'mill-loading-b-'+m.id,c,m,m.w*.22,4.4,4.2,activities,false);
      fireEscape(list,'mill-fire-escape-'+m.id,c,m,m.w*.34,Math.max(2,Math.floor(m.h/4)),activities);
      add(list,'mill-stack-'+m.id,c,'cylinder',m.x+m.w*.23,m.h+8,m.z+m.d*.18,2.1,18,2.1,'#735145',0,'brick',critical(activities,'skyline'));
      add(list,'mill-stack-cap-'+m.id,c,'cylinder',m.x+m.w*.23,m.h+17.1,m.z+m.d*.18,2.45,.65,2.45,'#404b4e',0,'metal',secondary(activities,'skyline-detail'));
      for(let vent=0;vent<5;vent++){add(list,'mill-roof-vent-'+m.id+'-'+vent,c,'cylinder',m.x-m.w*.34+vent*m.w*.17,m.h+1.1,m.z, .45,2.2,.45,'#556166',0,'metal',secondary(activities,'roof-detail'));}
    }
    for(let row=0;row<5;row++)for(let col=0;col<8;col++){const x=-282+col*21,z=-337+row*17;add(list,'mill-yard-pallet-'+row+'-'+col,c,'box',x,.18,z,2.5,.36,1.8,'#79684e',0,'standard',secondary(activities,'yard-detail'));}
    for(let i=0;i<14;i++)lamp(list,'mill-street-lamp-'+i,c,-290+(i%7)*31,-365+Math.floor(i/7)*220,i%2?Math.PI:0,activities,i<4);
    sign(list,'mill-district-sign',c,-100,12,Math.PI/2,5.6,1.2,'#4a3230',activities,true);
    for(let i=0;i<18;i++)parkedCar(list,'mill-parked-'+i,c,-285+(i%6)*32,-330+Math.floor(i/6)*104,i%2?0:Math.PI,['#56656b','#6e5149','#65705f','#4d5961'][i%4],activities,false);
  }

  function harborWaterfront(list){
    const c='harbor-waterfront',activities=['chapter-02-road','harbor-run','chapter-03-ghost','lose-the-tail'];
    for(const [pier,z] of [[0,-285],[1,-35],[2,215]]){
      add(list,'harbor-pier-edge-a-'+pier,c,'box',386,1.28,z-11.2,92,.35,.35,'#d7c6a8',0,'standard',critical(activities,'pier-edge'));
      add(list,'harbor-pier-edge-b-'+pier,c,'box',386,1.28,z+11.2,92,.35,.35,'#d7c6a8',0,'standard',critical(activities,'pier-edge'));
      for(let i=0;i<9;i++){const x=346+i*10; bollard(list,'harbor-bollard-'+pier+'-'+i,c,x,z-9.8,'#d29a4a',activities,i%4===0); if(i%2===0)lamp(list,'harbor-pier-lamp-'+pier+'-'+i,c,x,z+8.7,Math.PI/2,activities,i===0,6.2);}
      sign(list,'harbor-pier-sign-'+pier,c,347,z+6.7,Math.PI/2,4.4,1.0,'#243b48',activities,true);
      for(let i=0;i<7;i++)container(list,'harbor-container-'+pier+'-'+i,c,330+(i%3)*13,z-28+Math.floor(i/3)*8,i%2?Math.PI/2:0,['#6e4d43','#485d64','#6d6952'][i%3],activities,false,i===6?1:0);
    }
    for(let i=0;i<30;i++){const z=-420+i*29;add(list,'harbor-seawall-post-'+i,c,'box',343,.9,z,.22,1.8,.22,'#777e79',0,'metal',secondary(activities,'seawall'));add(list,'harbor-seawall-rail-'+i,c,'box',343,1.25,z+7.2,.18,.10,14.4,'#7d8683',0,'metal',secondary(activities,'seawall'));}
    for(let i=0;i<11;i++){const z=-300+i*55;lamp(list,'harbor-road-lamp-'+i,c,325,z,Math.PI/2,activities,i<3);}
    for(const [i,x,z] of [[0,310,-320],[1,315,-220],[2,310,-115],[3,315,-5],[4,310,105],[5,315,215]])parkedCar(list,'harbor-truck-'+i,c,x,z,Math.PI/2,i%2?'#59646a':'#72584a',activities,false);
    add(list,'harbor-water-band',c,'box',474,-.95,-20,245,.35,930,'#315e6b',0,'water',critical(activities,'waterfront-identity'));
    sign(list,'harbor-waterfront-sign',c,307,-35,Math.PI/2,6.2,1.25,'#2a4c5a',activities,true);
    for(let crane=0;crane<4;crane++){
      const z=-285+crane*165,x=332;add(list,'harbor-crane-tower-'+crane,c,'box',x,13,z,1.1,26,1.1,'#bd9255',0,'metal',critical(activities,'harbor-skyline'));
      add(list,'harbor-crane-boom-'+crane,c,'box',x+15,25,z,31,.85,.85,'#bd9255',0,'metal',critical(activities,'harbor-skyline'));
      add(list,'harbor-crane-cable-'+crane,c,'cylinder',x+27,17,z,.06,16,.06,'#4d5659',0,'metal',secondary(activities,'harbor-detail'));
    }
  }

  function coastRoad(list){
    const c='coast-road',activities=['chapter-02-road','chapter-03-ghost','harbor-run','lose-the-tail'];
    for(let i=0;i<34;i++){
      const z=-380+i*25;add(list,'coast-guard-post-'+i,c,'box',329,.62,z,.16,1.24,.16,'#757e7d',0,'metal',critical(activities,'road-boundary'));
      if(i<33)add(list,'coast-guard-rail-'+i,c,'box',329,1.02,z+12.5,.18,.22,25,'#89918e',0,'metal',critical(activities,'road-boundary'));
      add(list,'coast-reflector-'+i,c,'box',327.8,.72,z,.11,.28,.12,i%2?'#f3d17f':'#d7e2e2',0,'lamp',secondary(activities,'road-guide'));
    }
    for(let i=0;i<18;i++){const z=-360+i*45;lamp(list,'coast-lamp-'+i,c,318,z,Math.PI/2,activities,i<4);if(i%3===0)sign(list,'coast-sign-'+i,c,281,z+7,Math.PI/2,2.3,.85,'#36565f',activities,i<6);}
    for(let i=0;i<42;i++){const z=-410+i*20;add(list,'coast-lane-stud-'+i,c,'box',300,.21,z,.17,.035,.30,i%2?'#e6c778':'#e5e7dc',0,'lamp',secondary(activities,'road-marking'));}
    for(let i=0;i<12;i++)parkedCar(list,'coast-parked-'+i,c,270,-330+i*61,i%2?0:Math.PI,['#48575d','#756157','#606c61'][i%3],activities,false);
    sign(list,'coast-road-gateway',c,300,-185,0,4.8,1.05,'#274450',activities,true);
  }

  function pursuitAlleys(list){
    const c='pursuit-alleys',activities=['chapter-03-ghost','lose-the-tail','chapter-02-road','harbor-run'];
    const blocks=[
      {id:'southwest',x:-43,z:-303,w:38,d:39,h:18,yaw:0},{id:'southeast',x:43,z:-303,w:42,d:37,h:20,yaw:0},
      {id:'midwest',x:-43,z:-103,w:40,d:40,h:22,yaw:0},{id:'mideast',x:43,z:-103,w:37,d:43,h:19,yaw:0},
      {id:'northwest',x:-43,z:97,w:42,d:39,h:25,yaw:0},{id:'northeast',x:43,z:97,w:39,d:42,h:23,yaw:0}
    ];
    for(const b of blocks){
      facadeWindows(list,'alley-window-'+b.id,c,b,b.w,b.h,Math.max(3,Math.floor(b.h/4.4)),Math.max(5,Math.floor(b.w/5.5)),activities,true,'#334e59');
      loadingDoor(list,'alley-loading-'+b.id,c,b,0,4.2,4.0,activities,true);
      fireEscape(list,'alley-fire-'+b.id,c,b,b.w*.30,Math.max(2,Math.floor(b.h/4)),activities);
      for(let vent=0;vent<4;vent++)add(list,'alley-roof-vent-'+b.id+'-'+vent,c,'cylinder',b.x-b.w*.28+vent*b.w*.18,b.h+1.0,b.z,.38,2,.38,'#586368',0,'metal',secondary(activities,'roof-detail'));
    }
    for(let lane=0;lane<4;lane++)for(let i=0;i<13;i++){
      const x=-82+lane*54,z=-340+i*51;add(list,'alley-overhead-post-'+lane+'-'+i,c,'cylinder',x,3.4,z,.10,6.8,.10,'#414b50',0,'metal',secondary(activities,'alley-lighting'));
      add(list,'alley-overhead-light-'+lane+'-'+i,c,'box',x,6.55,z,.65,.12,.42,'#f2c995',0,'lamp',secondary(activities,'alley-lighting'));
    }
    for(let i=0;i<24;i++){const x=-78+(i%4)*52,z=-325+Math.floor(i/4)*105;add(list,'alley-dumpster-'+i,c,'box',x,.75,z,2.1,1.5,1.2,'#405851',0,'metal',secondary(activities,'alley-detail'));add(list,'alley-dumpster-lid-'+i,c,'box',x,1.56,z,2.18,.12,1.28,'#2f4240',0,'metal',secondary(activities,'alley-detail'));}
    for(let i=0;i<16;i++){const x=-70+(i%4)*47,z=-355+Math.floor(i/4)*200;parkedCar(list,'alley-parked-'+i,c,x,z,i%2?0:Math.PI,['#4d5d65','#76594e','#5b6d62','#6b6d58'][i%4],activities,false);}
    sign(list,'pursuit-alley-sign',c,-100,68,Math.PI/2,4.6,1.05,'#432f35',activities,true);
    for(const [i,x,z] of [[0,-86,-143],[1,86,-143],[2,-86,57],[3,86,57],[4,-86,257],[5,86,257]])lamp(list,'pursuit-critical-lamp-'+i,c,x,z,i%2?Math.PI:0,activities,true);
  }

  function breakerYard(list){
    const c='breaker-yard',activities=['chapter-04-evolve','breaker-yard'];
    add(list,'breaker-entry-gantry',c,'box',-333,7.6,330,2.2,15.2,26,'#6f5f50',0,'metal',critical(activities,'arena-entry'));
    add(list,'breaker-entry-header',c,'box',-333,13.8,330,2.4,2.0,27.5,'#382e2e',0,'metal',critical(activities,'arena-entry'));
    add(list,'breaker-entry-light',c,'box',-331.7,13.8,330,.20,.35,18,'#ffb977',0,'lamp',critical(activities,'arena-entry'));
    sign(list,'breaker-yard-sign',c,-342,330,Math.PI/2,5.6,1.3,'#563a34',activities,true);
    fence(list,'breaker-west-fence',c,-508,330,0,184,activities,true);fence(list,'breaker-north-fence',c,-422,422,Math.PI/2,170,activities,true);fence(list,'breaker-south-fence',c,-422,238,Math.PI/2,170,activities,true);
    for(const [i,x,z] of [[0,-500,245],[1,-500,415],[2,-345,245],[3,-345,415]]){
      add(list,'breaker-flood-tower-'+i,c,'box',x,8,z,.8,16,.8,'#4e5659',0,'metal',critical(activities,'arena-lighting'));
      add(list,'breaker-flood-bar-'+i,c,'box',x,15.6,z,4.5,.35,.8,'#596267',0,'metal',critical(activities,'arena-lighting'));
      for(let head=-1;head<=1;head++)add(list,'breaker-flood-head-'+i+'-'+head,c,'box',x+head*1.35,15.35,z-.5,.9,.55,.3,'#ffd098',0,'lamp',critical(activities,'arena-lighting'));
    }
    for(let pile=0;pile<34;pile++){
      const x=-492+(pile%7)*23,z=260+Math.floor(pile/7)*32,yaw=(pile%4)*.35;
      add(list,'breaker-scrap-base-'+pile,c,'box',x,.75,z,5.5,1.5,3.8,['#5d5149','#596168','#6c594d'][pile%3],yaw,'metal',secondary(activities,'scrap'));
      add(list,'breaker-scrap-top-'+pile,c,'box',x+1.1,1.85,z-.7,3.8,1.0,2.4,['#77685d','#48565e','#6e5f51'][pile%3],yaw+.25,'metal',secondary(activities,'scrap'));
    }
    for(let i=0;i<18;i++)container(list,'breaker-container-'+i,c,-487+(i%6)*27,271+Math.floor(i/6)*58,i%2?Math.PI/2:0,['#67493f','#4b5e64','#72674c'][i%3],activities,i<3,i>13?1:0);
    for(const [i,x,z,color] of [[0,-476,330,'#79e9d6'],[1,-366,400,'#8cd8ff'],[2,-412,285,'#f0c26c']]){
      add(list,'breaker-pickup-pad-'+i,c,'cylinder',x,.17,z,3.1,.18,3.1,'#2b3b3d',0,'metal',critical(activities,'pickup-landmark'));
      add(list,'breaker-pickup-ring-'+i,c,'cylinder',x,.52,z,1.3,.70,1.3,color,0,'lamp',critical(activities,'pickup-landmark'));
    }
    add(list,'breaker-crane-tower',c,'box',-474,15,370,1.2,30,1.2,'#a1784d',0,'metal',critical(activities,'arena-skyline'));
    add(list,'breaker-crane-boom',c,'box',-446,29,370,56,1,1,'#a1784d',0,'metal',critical(activities,'arena-skyline'));
    add(list,'breaker-crane-cable',c,'cylinder',-420,19,370,.07,20,.07,'#3f484b',0,'metal',secondary(activities,'arena-detail'));
    for(let i=0;i<28;i++){const a=i/28*Math.PI*2,r=52+(i%3)*9,x=-422+Math.cos(a)*r,z=330+Math.sin(a)*r;add(list,'breaker-ring-marker-'+i,c,'box',x,.20,z,.28,.04,1.3,i%2?'#d5a75f':'#a9504f',a,'lamp',secondary(activities,'arena-marking'));}
  }

  function allProps(){const list=[];motorworks(list);firstLight(list);millDistrict(list);harborWaterfront(list);coastRoad(list);pursuitAlleys(list);breakerYard(list);return list;}
  function props(world,tier='richDesktop'){
    if(world?.northBerwick)fail('Blackwater presentation cannot be generated for North Berwick');
    const selected=TIERS[tierId(tier)],items=allProps().filter(item=>!item.secondaryDetail||item.activityCritical||stableUnit(item.id)<selected.secondaryRate);
    return items.map(clone);
  }
  function summary(world,tier='richDesktop'){
    const id=tierId(tier),items=props(world,id),clusters={},activities={};
    for(const item of items){clusters[item.cluster]=(clusters[item.cluster]||0)+1;for(const activity of item.activities)activities[activity]=(activities[activity]||0)+1;}
    return Object.freeze({schema:SCHEMA,contractId:CONTRACT_ID,tier:id,props:items.length,activityCritical:items.filter(item=>item.activityCritical).length,secondary:items.filter(item=>item.secondaryDetail).length,clusters:Object.freeze(clusters),activities:Object.freeze(activities)});
  }
  const DEFAULT_CONTRACT=Object.freeze({
    schema:SCHEMA,id:CONTRACT_ID,runtime:RUNTIME,pass:PASS,build:BUILD,world:'Blackwater',worldType:'fictional',
    purpose:'Coherent production presentation for all retained Blackwater chapters and standalone activities without changing gameplay geometry or claiming owner/device approval.',
    clusters:CLUSTERS.map(item=>({id:item.id,label:item.label,requiredFeatures:['route identity','activity-critical landmarks','lighting','roadside dressing','quality-tier preservation']})),
    activityCoverage:[...ACTIVITY_IDS],
    tiers:{
      richDesktop:{minimumProps:1500,mayDropActivityCritical:false},
      balanced:{minimumProps:650,mayDropActivityCritical:false},
      lowerMobile:{minimumProps:200,mayDropActivityCritical:false}
    },
    truthfulness:{fictionalWorld:true,surveyClaim:false,scanAssetClaim:false,ownerReferenceReplacement:false,physicalDeviceEvidence:false},
    approval:{ownerWorldApproval:'pending',d06BlackwaterCoherence:'pending',physicalDesktopEvidence:'pending',physicalMobileEvidence:'pending'}
  });
  const DEFAULT_CAPTURE_CONTRACT=Object.freeze({
    schema:CAPTURE_SCHEMA,id:'blackwater-fixed-captures-v1',runtime:RUNTIME,pass:PASS,build:BUILD,world:'Blackwater',presentationContractId:CONTRACT_ID,
    tiers:{richDesktop:{dimensions:[1280,720]},lowerMobile:{dimensions:[844,390]}},
    scenes:[
      {id:'blackwater-motorworks-intro',cluster:'motorworks',label:'Motorworks departure',weather:'dusk',mode:'free',time:4,car:{x:112,z:315,yaw:-1.5707963267948966},camera:{eye:[82,12,341],target:[139,3,315],rig:'wide-third-person'}},
      {id:'blackwater-first-light',cluster:'first-light',label:'First Light on Mill Street',weather:'rain',mode:'free',time:18,car:{x:100,z:263,yaw:0},camera:{eye:[132,13,285],target:[100,3,240],rig:'chase'}},
      {id:'blackwater-mill-run',cluster:'mill-district',label:'Mill district Harbor Run',weather:'overcast',mode:'run',time:48,missionCheckpoint:3,car:{x:-100,z:-116,yaw:0},camera:{eye:[-66,18,-73],target:[-185,6,-112],rig:'wide-third-person'}},
      {id:'blackwater-harbor-run',cluster:'harbor-waterfront',label:'Harbor waterfront run',weather:'dusk',mode:'run',time:82,missionCheckpoint:6,car:{x:300,z:-250,yaw:3.141592653589793},camera:{eye:[290,18,-320],target:[380,5,-250],rig:'wide-third-person'}},
      {id:'blackwater-coast-road',cluster:'coast-road',label:'Coast Road home straight',weather:'dusk',mode:'run',time:112,missionCheckpoint:7,car:{x:300,z:115,yaw:3.141592653589793},camera:{eye:[268,12,160],target:[310,4,75],rig:'chase'}},
      {id:'blackwater-pursuit-alleys',cluster:'pursuit-alleys',label:'Lose the Tail alleys',weather:'rain',mode:'pursuit',time:36,car:{x:-100,z:86,yaw:0},camera:{eye:[-100,10,170],target:[-100,4,35],rig:'chase'}},
      {id:'blackwater-breaker-yard',cluster:'breaker-yard',label:'Breaker Yard evolution',weather:'dusk',mode:'arena',time:52,car:{x:-412,z:386,yaw:3.141592653589793},camera:{eye:[-350,15,414],target:[-430,4,330],rig:'wide-third-person'}}
    ],
    approval:{engineeringBaseline:'active',ownerWorldApproval:'pending',d06BlackwaterCoherence:'pending',physicalDesktopEvidence:'pending',physicalMobileEvidence:'pending'}
  });
  function validateContract(value,world){
    if(!value||value.schema!==SCHEMA)fail('Unsupported Blackwater presentation schema');if(value.id!==CONTRACT_ID)fail('Blackwater presentation identity differs');if(value.runtime!==RUNTIME||value.pass!==PASS||value.build!==BUILD)fail('Blackwater presentation belongs to another candidate');if(world?.northBerwick)fail('Blackwater presentation received the North Berwick world');
    if(!Array.isArray(value.clusters)||value.clusters.length!==CLUSTERS.length)fail('Blackwater presentation requires seven clusters');for(const row of CLUSTERS)if(!value.clusters.some(item=>item.id===row.id))fail('Missing Blackwater cluster: '+row.id);
    if(JSON.stringify(value.activityCoverage)!==JSON.stringify(ACTIVITY_IDS))fail('Blackwater activity coverage differs');
    const rich=summary(world,'richDesktop'),balanced=summary(world,'balanced'),mobile=summary(world,'lowerMobile');
    if(rich.props<Number(value.tiers?.richDesktop?.minimumProps||0))fail('Rich desktop Blackwater presentation has too few props');if(balanced.props<Number(value.tiers?.balanced?.minimumProps||0))fail('Balanced Blackwater presentation has too few props');if(mobile.props<Number(value.tiers?.lowerMobile?.minimumProps||0))fail('Lower mobile Blackwater presentation has too few props');
    if(rich.activityCritical!==balanced.activityCritical||rich.activityCritical!==mobile.activityCritical)fail('A Blackwater tier removed activity-critical objects');
    for(const id of ACTIVITY_IDS)if(!rich.activities[id]||!mobile.activities[id])fail('Blackwater activity has no protected presentation: '+id);
    if(value.approval?.ownerWorldApproval!=='pending'||value.approval?.d06BlackwaterCoherence!=='pending')fail('Blackwater presentation may not infer approval');
    return Object.freeze({ok:true,schema:SCHEMA,richDesktop:rich,balanced,lowerMobile:mobile,ownerWorldApproval:'pending',d06BlackwaterCoherence:'pending'});
  }
  function validateCaptureContract(value,presentationContract){
    if(!value||value.schema!==CAPTURE_SCHEMA)fail('Unsupported Blackwater capture schema');if(value.presentationContractId!==CONTRACT_ID)fail('Blackwater capture presentation identity differs');if(value.runtime!==RUNTIME||value.pass!==PASS||value.build!==BUILD)fail('Blackwater captures belong to another candidate');if(!Array.isArray(value.scenes)||value.scenes.length!==CLUSTERS.length)fail('Blackwater capture contract requires seven scenes');
    const clusters=new Set(value.scenes.map(scene=>scene.cluster));for(const row of CLUSTERS)if(!clusters.has(row.id))fail('Missing Blackwater capture for '+row.id);if(!value.tiers?.richDesktop||!value.tiers?.lowerMobile)fail('Blackwater captures require rich desktop and lower mobile tiers');if(presentationContract&&presentationContract.id!==CONTRACT_ID)fail('Blackwater capture and presentation contracts differ');
    return Object.freeze({ok:true,sceneCount:value.scenes.length,tiers:Object.keys(value.tiers),clusters:[...clusters]});
  }
  return Object.freeze({SCHEMA,CONTRACT_ID,CAPTURE_SCHEMA,RUNTIME,PASS,BUILD,TIERS,CLUSTERS,ACTIVITY_IDS,DEFAULT_CONTRACT,DEFAULT_CAPTURE_CONTRACT,contract:()=>clone(DEFAULT_CONTRACT),captureContract:()=>clone(DEFAULT_CAPTURE_CONTRACT),validateContract,validateCaptureContract,props,summary});
});
