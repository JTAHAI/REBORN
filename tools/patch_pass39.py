from pathlib import Path
import re

root = Path('/mnt/data/reborn_pass39_work/src/website')
p = root / 'play/index.html'
s = p.read_text(encoding='utf-8')


def replace_once(old, new, label):
    global s
    count = s.count(old)
    if count != 1:
        raise SystemExit(f'{label}: expected 1 occurrence, found {count}')
    s = s.replace(old, new, 1)

replace_once('<link rel="manifest" href="./manifest.webmanifest"><link rel="icon" href="./assets/icon.svg"><link rel="stylesheet" href="./memorial.css?v=f38source47"></head>',
             '<link rel="manifest" href="./manifest.webmanifest"><link rel="icon" href="./assets/icon.svg"><link rel="stylesheet" href="./memorial.css?v=f39cadence48"></head>', 'head cache tag')
replace_once('</div>\n<script>\n/* 99½ REBORN — simulation.',
             '</div>\n<script src="./runtime-integrity.js?v=f39cadence48"></script>\n<script>\n/* 99½ REBORN — simulation.', 'runtime helper load')
replace_once("const VERSION = '0.44.0-source-consolidation-p047';", "const VERSION = '0.45.0-cadence-controls-p048';", 'runtime version')
replace_once('Playable Build 047 / source-consolidated hero-integrity renderer,', 'Playable Build 048 / phase-locked cadence and collision-safe controls,', 'dedication build copy')

old_input = """  const driveKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight']);
  const actionKeys={KeyT:'transform',KeyE:'pulse',KeyF:'town',KeyR:'recover',KeyP:'pause',Escape:'pause',KeyC:'camera',KeyM:'map',KeyJ:'journal'};
  window.addEventListener('keydown',e=>{
   if(e.target?.matches?.('input,select,textarea,[contenteditable=true],dialog *'))return;
   if(this.blocked&&driveKeys.has(e.code))return;
   if(this.blocked&&e.target?.closest?.('button')&&e.code==='Space')return;
   if(driveKeys.has(e.code)||actionKeys[e.code])e.preventDefault();
   this.keys.add(e.code);if(!e.repeat&&actionKeys[e.code])this.actions(actionKeys[e.code]);
  });"""
new_input = """  const driveKeys=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight']);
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
  });"""
replace_once(old_input, new_input, 'input shortcut policy')

replace_once("let fps=0,frameCounter=0,fpsClock=0,lowFpsSeconds=0,highFpsSeconds=0,frameErrors=[],graphicsInterruption=null;",
             "let fps=0,rafFps=0,frameCounter=0,rafFrameCounter=0,fpsClock=0,lowFpsSeconds=0,highFpsSeconds=0,frameErrors=[],graphicsInterruption=null;", 'fps counters')
replace_once("let releaseRenderStamp=0,releaseRenderFrames=0,releaseSkippedFrames=0,releaseChoiceHeld=false;",
             "const releaseFrameGate=new RebornRuntimeIntegrity.PhaseLockedFrameGate();\nlet releaseGovernorStamp=0,releaseRenderFrames=0,releaseSkippedFrames=0,releaseChoiceHeld=false,releasePresentedDelta=1/60,releaseAdmissionLateness=0,releaseAdmissionMissedIntervals=0;", 'frame gate state')

old_gpu_sig = 'function releaseUpdateGpuGovernor(active,mobile,pixels){'
replace_once(old_gpu_sig, 'function releaseUpdateGpuGovernor(active,mobile,pixels,tickScale=1){', 'gpu governor signature')
replace_once(" releaseGpuScore=.88*releaseGpuScore+.12*Math.max(0,Math.min(180,instant));let target=releaseGpuScore>118?'protect':releaseGpuScore>74?'lean':releaseGpuScore>34?'balanced':'quality';",
             " const alpha=1-Math.pow(.88,tickScale);releaseGpuScore=(1-alpha)*releaseGpuScore+alpha*Math.max(0,Math.min(180,instant));let target=releaseGpuScore>118?'protect':releaseGpuScore>74?'lean':releaseGpuScore>34?'balanced':'quality';", 'gpu smoothing')
replace_once(" if(target===releaseGpuTarget)releaseGpuTargetFrames++;else{releaseGpuTarget=target;releaseGpuTargetFrames=1;}\n releaseGpuCooldownFrames++;",
             " if(target===releaseGpuTarget)releaseGpuTargetFrames+=tickScale;else{releaseGpuTarget=target;releaseGpuTargetFrames=tickScale;}\n releaseGpuCooldownFrames+=tickScale;", 'gpu clock counters')
replace_once(" if(releaseGpuMode==='recovery'){releaseGpuRecoveryFrames--;if(releaseGpuRecoveryFrames<=0)releaseApplyGpuMode(target);}",
             " if(releaseGpuMode==='recovery'){releaseGpuRecoveryFrames-=tickScale;if(releaseGpuRecoveryFrames<=0)releaseApplyGpuMode(target);}", 'gpu recovery clock')

new_render_due = r'''function releaseRenderDue(timestamp){
 const governorDeltaMs=releaseGovernorStamp?C.clamp(timestamp-releaseGovernorStamp,0,250):RebornRuntimeIntegrity.BASE_FRAME_MS;releaseGovernorStamp=timestamp;const tickScale=RebornRuntimeIntegrity.equivalent60HzFrames(governorDeltaMs);
 if(document.hidden){releaseFrameGate.reset(timestamp,releaseFrameInterval);releaseSkippedFrames++;return false;}
 const active=(state==='play'||state==='replay'||state==='inspect');let cap=active?60:20,mode=active?'desktop-60':'menu-20';
 if(active&&renderer?.gl&&settings.quality==='auto'){const mobile=!!renderer.mobileRenderer,scale=renderer.scale||1,pixels=renderer.lastCanvasPixels||0;if(mobile){cap=scale<.68?30:scale<.82?36:44;mode=scale<.68?'mobile-thermal-30':scale<.82?'mobile-balanced-36':'mobile-clarity-44';}else if(pixels>3200000){cap=48;mode='desktop-heavy-48';}else if(pixels>2600000){cap=54;mode='desktop-balanced-54';}}
 const mobile=!!renderer?.mobileRenderer,pixels=renderer?.lastCanvasPixels||0,presentationAge=releaseLastPresentedFrame?Math.max(0,timestamp-releaseLastPresentedFrame):1000/cap,overBudget=active&&(presentationAge>(1000/cap)*1.55||releaseFrameJitter>13||(mobile&&pixels>1150000));
 if(overBudget)releaseThermalScore=Math.min(240,releaseThermalScore+(mobile?7:4)*tickScale);else releaseThermalScore=Math.max(0,releaseThermalScore-(mobile?1.8:1.1)*tickScale);
 if(active&&mobile&&releaseThermalScore>150){cap=Math.min(cap,26);mode='mobile-thermal-protect-26';releaseThermalCooldownFrames+=tickScale;}else if(active&&mobile&&releaseThermalScore>85){cap=Math.min(cap,30);mode='mobile-thermal-steady-30';releaseThermalCooldownFrames+=tickScale;}else if(active&&!mobile&&releaseThermalScore>170){cap=Math.min(cap,46);mode='desktop-thermal-46';releaseThermalCooldownFrames+=tickScale;}
 releaseThermalMode=releaseThermalScore>150?'protect':releaseThermalScore>85?'steady':releaseThermalScore>25?'watch':'cool';
 const deviceMemory=Number(navigator.deviceMemory||0),bufferPressure=(renderer?.releaseBufferAllocations||0)>8,objectPressure=(renderer?.static?.length||0)>1100,memoryPressure=releaseMemoryGovernor&&active&&(pixels>(mobile?900000:3600000)||(mobile&&deviceMemory&&deviceMemory<=4&&pixels>650000)||bufferPressure||objectPressure);
 if(memoryPressure&&(releaseFrameJitter>8||presentationAge>(1000/cap)*1.25))releaseMemoryScore=Math.min(180,releaseMemoryScore+(mobile?6:3)*tickScale);else releaseMemoryScore=Math.max(0,releaseMemoryScore-(mobile?1.5:.9)*tickScale);releaseMemoryMode=releaseMemoryScore>110?'protect':releaseMemoryScore>55?'trim':'normal';releaseMemoryFxDivider=releaseMemoryMode==='protect'?(mobile?4:2):releaseMemoryMode==='trim'?(mobile?3:1):1;
 if(active&&releaseMemoryMode==='protect'){cap=Math.min(cap,mobile?22:44);mode=mobile?'mobile-memory-protect-22':'desktop-memory-protect-44';releaseMemoryCooldownFrames+=tickScale;}else if(active&&releaseMemoryMode==='trim'){cap=Math.min(cap,mobile?28:50);mode=mobile?'mobile-memory-trim-28':'desktop-memory-trim-50';releaseMemoryCooldownFrames+=tickScale;}
 releaseUpdateGpuGovernor(active,mobile,pixels,tickScale);if(active&&releaseGpuMode==='protect'){cap=Math.min(cap,mobile?22:44);mode=mobile?'mobile-gpu-protect-22':'desktop-gpu-protect-44';}else if(active&&(releaseGpuMode==='lean'||releaseGpuMode==='recovery')){cap=Math.min(cap,mobile?30:52);mode=mobile?'mobile-gpu-lean-30':'desktop-gpu-lean-52';}
 if(graphicsInterruption){cap=Math.min(cap,20);mode='graphics-recovery-20';releaseThermalMode='recovery';releaseMemoryMode='recovery';releaseApplyGpuMode('protect');}
 const inputLoad=Math.abs(lastInput?.steer||0)+Math.abs(lastInput?.throttle||0)+Math.abs(lastInput?.brake||0),carSpeed=Math.hypot(sim.car.vx||0,sim.car.vz||0),batteryIdle=releaseBatteryGovernor&&active&&state==='play'&&!graphicsInterruption&&inputLoad<.06&&carSpeed<.65&&!releaseChoiceHeld;if(batteryIdle)releaseIdleSeconds=Math.min(90,releaseIdleSeconds+governorDeltaMs/1000);else releaseIdleSeconds=Math.max(0,releaseIdleSeconds-2.5*governorDeltaMs/1000);releaseIdleMode=releaseIdleSeconds>10?'parked':releaseIdleSeconds>4?'coast':'active';releaseIdleFxDivider=releaseIdleMode==='active'?1:(mobile?3:2);if(releaseIdleMode==='parked'){cap=Math.min(cap,mobile?20:24);mode=mobile?'mobile-idle-20':'desktop-idle-24';}else if(releaseIdleMode==='coast'){cap=Math.min(cap,mobile?24:30);mode=mobile?'mobile-idle-watch-24':'desktop-idle-watch-30';}releaseIdleFrameCap=cap;
 releaseFrameCap=cap;releaseFrameInterval=1000/cap;releaseFrameMode=mode;const admission=releaseFrameGate.admit(timestamp,releaseFrameInterval);if(!admission.due){releaseSkippedFrames++;releaseThermalDroppedFrames++;if(releaseIdleMode!=='active')releaseIdleDroppedFrames++;if(releaseMemoryMode!=='normal')releaseMemoryDroppedFrames++;if(!['quality','compatibility'].includes(releaseGpuMode))releaseGpuDroppedFrames++;return false;}releaseAdmissionLateness=admission.latenessMs;releaseAdmissionMissedIntervals+=admission.missedIntervals;releasePresentedDelta=Math.min(.075,Math.max(1/240,admission.presentedIntervalMs/1000));releaseFrameJitter=.92*releaseFrameJitter+.08*Math.abs(admission.presentedIntervalMs-releaseFrameInterval);releaseLastPresentedFrame=timestamp;releaseRenderFrames++;return true;
}'''
pat = re.compile(r"function releaseRenderDue\(timestamp\)\{.*?\n\}\nfunction releaseSnapshot", re.S)
m = pat.search(s)
if not m:
    raise SystemExit('releaseRenderDue block not found')
s = s[:m.start()] + new_render_due + '\nfunction releaseSnapshot' + s[m.end():]

new_frame = r'''function frame(timestamp){
 try{
  const rawDelta=lastFrame?Math.max(0,(timestamp-lastFrame)/1000):1/60;lastFrame=timestamp;const dt=Math.min(rawDelta,.075);clock+=dt;rafFrameCounter++;fpsClock+=rawDelta;
  // Poll controller button edges while paused too, so Start can resume.
  if(state!=='play'&&state!=='error')input.sample(sim.car,0,false);
  if(state==='replay'){
   tickMemoryReplay(dt); // Replay never advances live-world or trip time.
  }else if(state==='play'&&!releaseReadingPause()){
   accumulator=Math.min(accumulator+dt,.12);let steps=0;
   while(accumulator>=C.DT&&steps<15&&state==='play'&&!releaseReadingPause()){
    lastInput=conditionDrivingInput(input.sample(sim.car,C.DT,settings.autoThrottle));if(state!=='play')break;if(townDirector?.enabled)lastInput=townDirector.constrainInput(lastInput,sim.car);applyVehicleCondition();applyWeatherRoad(C.DT);sim.step(lastInput,C.DT,!townAvailable()&&settings.weather==='rain');tickLivingCar(C.DT,lastInput);tickTown(C.DT);tickPassengerStories(C.DT);tickEcho(C.DT);tickMemoryGhost(C.DT);sim.memoryProps=memoryGhostProps();director.tick(C.DT,sim);accumulator-=C.DT;steps++;consumeEvents();
   }
   if(sim.car.health<lastHealth-.5){markMemory('impact','Body impact');audio.event('hit');$('damage-flash').style.opacity=settings.reducedMotion?'0':'.7';}
   else $('damage-flash').style.opacity='0';lastHealth=sim.car.health;
  }else if(state==='menu'||state==='inspect'||state==='story'){sim.time+=dt;if(state==='inspect'){sim.car.modeBlend=C.approach(sim.car.modeBlend,sim.car.mode==='reborn'?1:0,3,dt);sim.car.rallyBlend=C.approach(sim.car.rallyBlend,sim.car.mode==='rally'?1:0,3,dt);}}
  const replaySound=state==='replay'&&memoryReplay?memoryReplay.sample():null;audio.update(sim.car,replaySound?{throttle:replaySound.throttle,brake:replaySound.brake}:lastInput,state==='play'||state==='replay'&&!memoryReplay?.paused&&!memoryReplay?.finished);updateDiagnosticAudio();updateEchoAudio();
  if(state!=='play')sim.memoryProps=[];const renderDue=releaseRenderDue(timestamp);if(renderDue){const renderDt=releasePresentedDelta;updateCamera(renderDt);renderer.storyGoal=director.objective(sim)?.destination||passengerObjective()?.destination||null;renderer.update(sim,renderDt,weatherRenderSettings());renderer.render();renderer.drawPlate(sim.car,$('plate'));drawWeather(renderDt);updateWaypoint();frameCounter++;}
  if(fpsClock>=1){fps=frameCounter/fpsClock;rafFps=rafFrameCounter/fpsClock;frameCounter=0;rafFrameCounter=0;fpsClock=0;const activeFrameState=state==='play'||state==='replay'||state==='inspect';if(activeFrameState&&settings.quality==='auto'&&renderer.gl){const target=Math.max(20,releaseFrameCap||60),lowTarget=target*.86,highTarget=target*.97;lowFpsSeconds=fps<lowTarget?lowFpsSeconds+1:0;highFpsSeconds=fps>highTarget?highFpsSeconds+1:0;if(lowFpsSeconds>=2&&renderer.scale>.60){renderer.scale=Math.max(.60,renderer.scale-.10);renderer.resize();lowFpsSeconds=0;highFpsSeconds=0;notify('GRAPHICS AUTO-TUNED FOR STEADIER FPS',3);}else if(highFpsSeconds>=7&&renderer.scale<1){renderer.scale=Math.min(1,renderer.scale+.05);renderer.resize();highFpsSeconds=0;}}}
  uiClock+=dt;if(uiClock>=.10){uiClock=0;if(state==='play')updateHUD();}
  if(clock>toastUntil)$('toast').classList.remove('visible');if(releaseInitialized)releaseFlushNotifications();
 }catch(e){frameErrors.push(String(e));if(frameErrors.length===1){state='error';input.clear();input.blocked=true;$('fatal-message').textContent='The drive stopped safely: '+e.message;$('fatal').hidden=false;console.error(e);}return;}
 requestAnimationFrame(frame);
}'''
pat = re.compile(r"function frame\(timestamp\)\{.*?\n requestAnimationFrame\(frame\);\n\}", re.S)
m = pat.search(s)
if not m:
    raise SystemExit('frame block not found')
s = s[:m.start()] + new_frame + s[m.end():]

# Snapshot/version diagnostics.
s = s.replace("renderer:renderer.kind,fps:Math.round(fps),resolutionScale:", "renderer:renderer.kind,fps:Math.round(fps),rafFps:Math.round(rafFps),resolutionScale:", 1)
s = s.replace('return {build:47,heroIntegrity:true,', 'return {build:48,heroIntegrity:true,', 1)
s = s.replace("frameJitterMs:Number(releaseFrameJitter.toFixed(2)),lastPresentedFrame:",
              "frameJitterMs:Number(releaseFrameJitter.toFixed(2)),presentedFps:Number(fps.toFixed(2)),rafFps:Number(rafFps.toFixed(2)),presentedDeltaMs:Number((releasePresentedDelta*1000).toFixed(2)),admissionLatenessMs:Number(releaseAdmissionLateness.toFixed(2)),admissionMissedIntervals:releaseAdmissionMissedIntervals,shortcutPolicy:'plain-gameplay-ctrl-alt-diagnostics-v1',lastPresentedFrame:", 1)
s = s.replace("releaseGpuCooldownFrames:releaseGpuCooldownFrames,", "releaseGpuCooldownFrames:Math.round(releaseGpuCooldownFrames),", 1)
s = s.replace("memoryCooldownFrames:releaseMemoryCooldownFrames,", "memoryCooldownFrames:Math.round(releaseMemoryCooldownFrames),", 1)
s = s.replace("thermalCooldownFrames:releaseThermalCooldownFrames,", "thermalCooldownFrames:Math.round(releaseThermalCooldownFrames),", 1)

insert_after = "if(new URLSearchParams(location.search).get('renderer-audit')==='1')window.REBORN_RENDERER_AUDIT=Object.freeze({version:C.VERSION,modes:Object.freeze(['quality','balanced','recovery','lean','protect']),setMode:releaseRendererAuditSetMode,clearMode:()=>releaseRendererAuditSetMode(''),snapshot:releaseRendererAuditSnapshot,assert:releaseRendererAuditAssert});"
if insert_after not in s:
    raise SystemExit('renderer audit insertion anchor missing')
s = s.replace(insert_after, insert_after + "\nwindow.REBORN_RUNTIME_INTEGRITY=Object.freeze({frame:()=>({...releaseFrameGate.snapshot(),presentedFps:fps,rafFps,frameCap:releaseFrameCap,jitterMs:releaseFrameJitter,latenessMs:releaseAdmissionLateness,missedIntervals:releaseAdmissionMissedIntervals}),shortcuts:()=>RebornRuntimeIntegrity.shortcutAudit()});", 1)

# Script cache tags.
s = s.replace('f38source47', 'f39cadence48')

p.write_text(s, encoding='utf-8')
print('patched', p, len(s))
