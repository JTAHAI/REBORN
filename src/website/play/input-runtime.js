
(function(root){'use strict';
class Input {
 constructor(onAction){
  this.keys=new Set();this.holds=new Map();this.actions=onAction;this.padButtons=[];this.padConnected=false;this.reverseTime=0;this.steerTouch=0;this.driveTouch=0;this.stickPointer=null;this.stickMagnitude=0;this.finishInputState=RebornButtercupFinish.createInputState();this.blocked=false;
  const driveKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight']);
  const actionKeys=RebornRuntimeIntegrity.GAMEPLAY_SHORTCUTS;
  window.addEventListener('keydown',e=>{
   if(RebornRuntimeIntegrity.isEditableTarget(e.target))return;
   const driveKey=driveKeys.has(e.code)&&!e.altKey&&!e.ctrlKey&&!e.metaKey;
   const gameplayAction=!!actionKeys[e.code]&&RebornRuntimeIntegrity.isPlainGameplayShortcut(e,e.code);
   if(this.blocked&&driveKey)return;
   if(this.blocked&&e.target?.closest?.('button')&&e.code==='Space')return;
   if(driveKey||gameplayAction)e.preventDefault();
   if(driveKey)this.keys.add(e.code);
   if(!e.repeat&&gameplayAction)this.actions(actionKeys[e.code]);
  });
  window.addEventListener('keyup',e=>{this.keys.delete(e.code);});
  window.addEventListener('blur',()=>this.clear());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear();});
  window.addEventListener('contextmenu',e=>{if(e.target.closest('[data-hold]'))e.preventDefault();});
  for(const button of document.querySelectorAll('[data-hold]')){
   const hold=button.dataset.hold;this.holds.set(hold,new Set());
   button.addEventListener('pointerdown',e=>{e.preventDefault();if(this.blocked)return;this.holds.get(hold).add(e.pointerId);button.classList.add('held');try{button.setPointerCapture(e.pointerId);}catch(_e){}});
   const release=e=>{this.holds.get(hold).delete(e.pointerId);if(!this.holds.get(hold).size)button.classList.remove('held');};
   button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
  }
  const stick=document.getElementById('drive-stick');if(stick){
   const reset=e=>{if(e&&e.pointerId!==this.stickPointer)return;this.stickPointer=null;this.steerTouch=0;this.driveTouch=0;this.stickMagnitude=0;stick.classList.remove('active');stick.querySelector('i').style.transform='translate(0,0)';stick.setAttribute('aria-valuenow','0');};
   const move=e=>{if(e.pointerId!==this.stickPointer)return;const r=stick.getBoundingClientRect(),limit=r.width*.255,dx=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width*.5)/limit)),dy=Math.max(-1,Math.min(1,(e.clientY-r.top-r.height*.5)/limit)),custom=globalThis.__REBORN_INPUT_CUSTOMIZATION__||RebornInputCustomization.defaults();this.steerTouch=RebornInputCustomization.shapeTouchAxis(dx,custom);this.driveTouch=RebornInputCustomization.shapeTouchAxis(dy,custom);this.stickMagnitude=Math.min(1,Math.hypot(this.steerTouch,this.driveTouch));stick.querySelector('i').style.transform=`translate(${dx*limit}px,${dy*limit*.55}px)`;stick.setAttribute('aria-valuenow',String(Math.round(this.steerTouch*100)/100));stick.dataset.x=String(Math.round(this.steerTouch*100)/100);stick.dataset.y=String(Math.round(this.driveTouch*100)/100);stick.dataset.magnitude=String(Math.round(this.stickMagnitude*100)/100);};
   stick.addEventListener('pointerdown',e=>{if(this.blocked)return;e.preventDefault();globalThis.__REBORN_TOUCH_HAPTIC__?.(8);this.stickPointer=e.pointerId;stick.classList.add('active');try{stick.setPointerCapture(e.pointerId);}catch(_e){}move(e);});stick.addEventListener('pointermove',move);for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,reset);
  }
 }
 clear(){this.keys.clear();for(const s of this.holds.values())s.clear();this.reverseTime=0;this.steerTouch=0;this.driveTouch=0;this.stickPointer=null;this.finishInputState=RebornButtercupFinish.createInputState();const stick=document.getElementById('drive-stick');if(stick){stick.classList.remove('active');stick.querySelector('i').style.transform='translate(0,0)';stick.setAttribute('aria-valuenow','0');}document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'));}
 down(code){return this.keys.has(code);}
 hold(action){return (this.holds.get(action)?.size||0)>0;}
 sample(car,dt,autoThrottle){
  let steer=(this.down('ArrowRight')||this.down('KeyD')?1:0)-(this.down('ArrowLeft')||this.down('KeyA')?1:0);if(Math.abs(this.steerTouch)>.01)steer=this.steerTouch;
  const stickForward=this.driveTouch<-.05?Math.min(1,-this.driveTouch):0,stickBackward=this.driveTouch>.05?Math.min(1,this.driveTouch):0;
  let backward=this.down('ArrowDown')||this.down('KeyS')||this.hold('brake')||stickBackward>0;
  let throttle=(this.down('ArrowUp')||this.down('KeyW')||this.hold('throttle'))?1:stickForward;
  let brake=backward?(stickBackward||1):0,handbrake=this.down('Space')||this.hold('drift'),boost=this.down('ShiftLeft')||this.down('ShiftRight')||this.hold('boost');
  let pad=null;try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.mapping==='standard');}catch(_e){}
  this.padConnected=!!pad;
  if(pad){
   const custom=globalThis.__REBORN_INPUT_CUSTOMIZATION__||RebornInputCustomization.defaults(),sampled=RebornInputCustomization.sampleGamepad(pad,custom,this.padButtons);steer=sampled.steer;
   if(sampled.throttle>0)throttle=sampled.throttle;if(sampled.brake>0){backward=true;brake=sampled.brake;}
   handbrake ||=sampled.handbrake;boost ||=sampled.boost;
   for(const action of sampled.actions)if(action!=='drift'&&action!=='boost')this.actions(action);
   this.padButtons=sampled.pressed;
  }else this.padButtons=[];
  if(backward){throttle=0;this.reverseTime+=dt;if(Math.abs(car.forwardSpeed)<1&&this.reverseTime>.45||car.forwardSpeed<-.2){throttle=-.7;brake=0;}}
  else this.reverseTime=0;
  if(this.blocked){this.finishInputState=RebornButtercupFinish.createInputState();return {steer:0,throttle:0,brake:0,handbrake:false,boost:false,source:'blocked'};}
  const touchActive=Math.abs(this.steerTouch)>.01||Math.abs(this.driveTouch)>.01||this.hold('throttle')||this.hold('brake')||this.hold('drift')||this.hold('boost'),source=pad?'controller':touchActive?'touch':'keyboard';
  return RebornButtercupFinish.shapeInput(this.finishInputState,{steer,throttle,brake,handbrake,boost},dt,source,car.forwardSpeed,globalThis.__REBORN_DRIVING_INPUT_CONTRACT__||null);
 }
}
root.RebornInput=Input;
})(globalThis);

