from pathlib import Path
p=Path(__file__).resolve().parents[1]/'src/website/play/index.html'
s=p.read_text()

def once(old,new,label):
    global s
    if old not in s:
        raise SystemExit(f'missing {label}')
    if s.count(old)!=1:
        raise SystemExit(f'{label} count {s.count(old)}')
    s=s.replace(old,new,1)

once('<script src="./buttercup-finish.js?v=f46photo55"></script>\n<script>', '<script src="./buttercup-finish.js?v=f46photo55"></script>\n<script src="./save-lifecycle.js?v=f47flow56"></script>\n<script>', 'save lifecycle include')
once("function driverPreferences(s={}){return {units:s.units==='kph'?'kph':'mph',hudStyle:s.hudStyle==='minimal'?'minimal':'full',highContrast:s.highContrast===true,controlHints:s.controlHints!==false,tutorialSeen:s.tutorialSeen===true,volume:finite(s.volume,1,0,1),...ReleaseUX.prefs(s)};}", "function driverPreferences(s={}){return {units:s.units==='kph'?'kph':'mph',hudStyle:s.hudStyle==='minimal'?'minimal':'full',highContrast:s.highContrast===true,controlHints:s.controlHints!==false,tutorialSeen:s.tutorialSeen===true,volume:finite(s.volume,1,0,1),firstRunVersion:Number(s.firstRunVersion)===1?1:0,preferredInput:['keyboard','controller','touch'].includes(s.preferredInput)?s.preferredInput:'keyboard',assistPreset:['classic','comfort','minimal'].includes(s.assistPreset)?s.assistPreset:'classic',resumePrompt:s.resumePrompt!==false,...ReleaseUX.prefs(s)};}", 'driver preferences')
once(" storageAvailable=result.ok;if(result.ok){[rawStoredSave,rawStoredStory]=sessionSave.expected;}\n setUXSaveStatus(storageAvailable);sessionSaveNotice();return result.ok;", " storageAvailable=result.ok;if(result.ok){[rawStoredSave,rawStoredStory]=sessionSave.expected;persistResumeCheckpoint('primary-persist',true);}\n setUXSaveStatus(storageAvailable);sessionSaveNotice();return result.ok;", 'persist checkpoint')
once("let state='menu',selected='free',pausedFromMenu=false,accumulator=0,lastFrame=0,clock=0,uiClock=0,toastUntil=0,cameraStyle=0,cameraYaw=0,cameraEye=null,cameraTarget=null,lastHealth=100,focusBefore=null,lastInput={},releaseVisualAuditActive=false,releaseVisualAuditSaved=null,releaseVisualAuditLast=null,releasePhotoModeActive=false,releasePhotoCaptureSequence=0;", "let state='menu',selected='free',pausedFromMenu=false,accumulator=0,lastFrame=0,clock=0,uiClock=0,toastUntil=0,cameraStyle=0,cameraYaw=0,cameraEye=null,cameraTarget=null,lastHealth=100,focusBefore=null,lastInput={},releaseVisualAuditActive=false,releaseVisualAuditSaved=null,releaseVisualAuditLast=null,releasePhotoModeActive=false,releasePhotoCaptureSequence=0,lastAnnouncedState='menu';", 'state declaration')
once("function showState(){\n", "function showState(trigger='runtime'){\n", 'showState signature')
once(" updateDriverState();releaseUpdateState();\n}\nasync function tryFullscreen", " updateDriverState();releaseUpdateState();\n if(state!==lastAnnouncedState){const from=lastAnnouncedState;lastAnnouncedState=state;window.dispatchEvent(new CustomEvent('reborn-state-transition',{detail:{schema:'reborn-state-transition-v1',runtime:C.VERSION,from,to:state,trigger:String(trigger||'runtime')}}));}\n}\nasync function tryFullscreen", 'showState event')
once("function start(mode=selected,chapterIndex=null){\n", "function start(mode=selected,chapterIndex=null,options={}){\n", 'start signature')
once(" if(mode==='free'&&!Number.isInteger(chapterIndex)&&!northBerwickWorld){notify('NORTH BERWICK IS NOT READY · RETRY THE TOWN LOAD');return;}\n", " if(mode==='free'&&!Number.isInteger(chapterIndex)&&!northBerwickWorld){notify('NORTH BERWICK IS NOT READY · RETRY THE TOWN LOAD');return;}\n if(options?.preserveResume!==true)releaseDiscardResumeCheckpoint(false);\n", 'start clear checkpoint')
once("function garage(confirmed=false){stopMemoryGhost();", "function garage(confirmed=false){releaseDiscardResumeCheckpoint(false);stopMemoryGhost();", 'garage clear checkpoint')

anchor="""function restoreWorldTransition(value){
 if(!value||value.schema!=='reborn-world-transition-v1'||!value.world||!value.simulation)throw new Error('World transition capsule is incomplete.');
 activateWorld(value.world);sim.restoreState(value.simulation,value.world);vehicle=releaseTransitionClone(value.vehicle);save.vehicle=vehicle;renderer.skids=releaseTransitionClone(value.renderer?.skids||[]);renderer.particles=releaseTransitionClone(value.renderer?.particles||[]);renderer.storyGoal=releaseTransitionClone(value.renderer?.storyGoal||null);cameraStyle=value.camera?.style||0;cameraYaw=Number(value.camera?.yaw)||0;cameraEye=releaseTransitionClone(value.camera?.eye);cameraTarget=releaseTransitionClone(value.camera?.target);lastInput=releaseTransitionClone(value.input)||{};lastHealth=Number.isFinite(value.lastHealth)?value.lastHealth:sim.car.health;journeyReturnState=value.journey||'menu';sim.memoryProps=releaseTransitionClone(value.simulationExtensions?.memoryProps||[]);if(value.verticalSlice&&verticalDrive)verticalDrive.restore(value.verticalSlice);
 releaseRoute=releaseTransitionClone(value.route?.value);releaseRouteWorld=value.route?.world||null;releaseRouter=releaseRouteWorld?new C.ReleaseUX.Router(releaseRouteWorld):null;uxDestination=releaseTransitionClone(value.route?.destination);uxLastWorld=value.route?.lastWorld||null;uxMapCenter=releaseTransitionClone(value.route?.mapCenter);uxMapView=releaseTransitionClone(value.route?.mapView);if($('ux-map-search'))$('ux-map-search').value=value.route?.search||'';if($('ux-clear-pin'))$('ux-clear-pin').disabled=!uxDestination;
 return true;
}
"""
if anchor not in s: raise SystemExit('world restore anchor missing')
resume_code=anchor+"""
/* PLAYER_FLOW_SAVE_LIFECYCLE_BEGIN */
const RESUME_STORAGE=RebornSaveLifecycle.DEFAULT_CONTRACT.resumeCheckpoint.storageKey;
let releaseResumeRaw=null,releaseResumeInspection={ok:false,error:'No resume checkpoint is stored.'};
function releaseReadResumeCheckpoint(){
 try{releaseResumeRaw=localStorage.getItem(RESUME_STORAGE);releaseResumeInspection=releaseResumeRaw?RebornSaveLifecycle.inspectCheckpoint(releaseResumeRaw,RebornSaveLifecycle.DEFAULT_CONTRACT):{ok:false,error:'No resume checkpoint is stored.'};}
 catch(error){releaseResumeRaw=null;releaseResumeInspection={ok:false,error:'The browser denied resume-checkpoint storage: '+String(error?.message||error)};}
 window.dispatchEvent(new CustomEvent('reborn-resume-checkpoint',{detail:releaseResumeSnapshot()}));return releaseResumeInspection;
}
function releaseResumeSnapshot(){
 const summary=releaseResumeInspection.ok?releaseResumeInspection.summary:null;
 return {schema:'reborn-resume-checkpoint-runtime-v1',runtime:C.VERSION,present:!!releaseResumeRaw,valid:!!releaseResumeInspection.ok,error:releaseResumeInspection.ok?null:releaseResumeInspection.error,updatedAt:summary?.updatedAt||'',reason:summary?.reason||'',road:summary?.road||'',world:summary?.world||'',mode:summary?.mode||'',sourceState:summary?.sourceState||'',integrity:summary?.integrity||'',storageAvailable,automaticResume:false,requiresConfirmation:true};
}
function releaseTripForResume(){if(!activeTrip)return null;return {...releaseTransitionClone(activeTrip),roads:[...activeTrip.roads]};}
function releaseResumePayload(reason='autosave'){
 const sourceState=state,allowed=RebornSaveLifecycle.DEFAULT_CONTRACT.resumeCheckpoint.allowedSourceStates;
 if(!allowed.includes(sourceState)||!sim.world?.northBerwick||sim.mode!=='free'||director.active||passengerDirector?.state.active||echoDirector?.state.active||memoryReplay||releaseVisualAuditActive||releaseGraphicsRecoveryAuditActive)return null;
 return {schema:RebornSaveLifecycle.PAYLOAD_SCHEMA,world:'north-berwick',worldIdentity:C.worldIdentity(sim.world),mode:'free',sourceState,selected,simulation:sim.captureState(),vehicle:releaseTransitionClone(vehicle),camera:{style:cameraStyle,yaw:cameraYaw,eye:releaseTransitionClone(cameraEye),target:releaseTransitionClone(cameraTarget)},verticalSlice:verticalDrive?.capture?.()||null,route:{value:releaseTransitionClone(releaseRoute),destination:releaseTransitionClone(uxDestination),mapCenter:releaseTransitionClone(uxMapCenter),mapView:releaseTransitionClone(uxMapView),search:$('ux-map-search')?.value||''},activeTrip:releaseTripForResume(),road:{current:currentRoadName,last:lastRoadName,lastCarDistance},createdFrom:String(reason||'runtime')};
}
function persistResumeCheckpoint(reason='autosave',store=false){
 try{
  const payload=releaseResumePayload(reason);if(!payload)return {ok:false,error:'The current activity is not eligible for a drive checkpoint.'};
  const value=RebornSaveLifecycle.createCheckpoint(payload,RebornSaveLifecycle.DEFAULT_CONTRACT,{reason}),text=RebornSaveLifecycle.serializeCheckpoint(value,RebornSaveLifecycle.DEFAULT_CONTRACT);
  if(store){if(!storageAvailable||saveLoadBlocked||!sessionSave.status().canWrite)return {ok:false,error:'Save ownership is not available; the checkpoint was not written.'};localStorage.setItem(RESUME_STORAGE,text);releaseResumeRaw=text;releaseResumeInspection=RebornSaveLifecycle.inspectCheckpoint(text,RebornSaveLifecycle.DEFAULT_CONTRACT);window.dispatchEvent(new CustomEvent('reborn-resume-checkpoint',{detail:releaseResumeSnapshot()}));}
  return {ok:true,value,text,summary:RebornSaveLifecycle.summarize(value)};
 }catch(error){return {ok:false,error:String(error?.message||error)};}
}
function releaseDiscardResumeCheckpoint(confirmDiscard=true){
 if(confirmDiscard&&releaseResumeRaw&&!confirm('Discard the saved road checkpoint? Your ordinary car, story and journal save will remain intact.'))return false;
 try{localStorage.removeItem(RESUME_STORAGE);}catch(_error){}
 releaseResumeRaw=null;releaseResumeInspection={ok:false,error:'No resume checkpoint is stored.'};window.dispatchEvent(new CustomEvent('reborn-resume-checkpoint',{detail:releaseResumeSnapshot()}));return true;
}
function releaseRestoreResumeCheckpoint(envelope=null){
 try{
  if(!northBerwickWorld)throw new Error('North Berwick is still loading.');
  if(!['menu','pause'].includes(state))throw new Error('Return to the garage before resuming a saved road checkpoint.');
  const value=envelope?RebornSaveLifecycle.validateCheckpoint(envelope,RebornSaveLifecycle.DEFAULT_CONTRACT):releaseResumeInspection.ok?releaseResumeInspection.value:RebornSaveLifecycle.parseCheckpoint(releaseResumeRaw,RebornSaveLifecycle.DEFAULT_CONTRACT),payload=value.payload;
  if(payload.worldIdentity!==C.worldIdentity(northBerwickWorld))throw new Error('The checkpoint belongs to a different North Berwick world build.');
  activateWorld(northBerwickWorld);sim.restoreState(payload.simulation,northBerwickWorld);vehicle=releaseTransitionClone(payload.vehicle);save.vehicle=vehicle;selected=payload.selected||'free';cameraStyle=payload.camera?.style||0;cameraYaw=Number(payload.camera?.yaw)||0;cameraEye=releaseTransitionClone(payload.camera?.eye);cameraTarget=releaseTransitionClone(payload.camera?.target);if(payload.verticalSlice&&verticalDrive)verticalDrive.restore(payload.verticalSlice);
  releaseRoute=releaseTransitionClone(payload.route?.value);releaseRouteWorld=releaseRoute?northBerwickWorld:null;releaseRouter=releaseRouteWorld?new C.ReleaseUX.Router(releaseRouteWorld):null;uxDestination=releaseTransitionClone(payload.route?.destination);uxLastWorld=uxDestination?northBerwickWorld:null;uxMapCenter=releaseTransitionClone(payload.route?.mapCenter);uxMapView=releaseTransitionClone(payload.route?.mapView);if($('ux-map-search'))$('ux-map-search').value=payload.route?.search||'';if($('ux-clear-pin'))$('ux-clear-pin').disabled=!uxDestination;
  activeTrip=payload.activeTrip?{...releaseTransitionClone(payload.activeTrip),roads:new Set(payload.activeTrip.roads||[])}:null;currentRoadName=payload.road?.current||'';lastRoadName=payload.road?.last||'';lastCarDistance=Number(payload.road?.lastCarDistance)||sim.car.distance;lastHealth=sim.car.health;applyVehicleCondition();pausedFromMenu=false;focusBefore=$('drive');state='pause';input.clear();accumulator=0;cameraEye=releaseTransitionClone(payload.camera?.eye);cameraTarget=releaseTransitionClone(payload.camera?.target);showState('resume-checkpoint');applySettings();$('resume').textContent='BACK TO THE ROAD';$('recover').hidden=false;$('garage').hidden=false;notify('ROAD CHECKPOINT RESTORED / PAUSED BEFORE MOTION',4);return {ok:true,state,summary:RebornSaveLifecycle.summarize(value),simulation:sim.captureState()};
 }catch(error){return {ok:false,error:String(error?.message||error)};}
}
function releaseExportResumeCheckpoint(){return releaseResumeRaw||'';}
releaseReadResumeCheckpoint();
window.REBORN_SAVE_LIFECYCLE_RUNTIME=Object.freeze({version:C.VERSION,contract:()=>releaseTransitionClone(RebornSaveLifecycle.DEFAULT_CONTRACT),snapshot:releaseResumeSnapshot,capture:(reason='manual',store=false)=>persistResumeCheckpoint(reason,!!store),restore:releaseRestoreResumeCheckpoint,discard:()=>releaseDiscardResumeCheckpoint(false),exportText:releaseExportResumeCheckpoint,refresh:releaseReadResumeCheckpoint});
/* PLAYER_FLOW_SAVE_LIFECYCLE_END */
"""
s=s.replace(anchor,resume_code,1)

bridge_anchor="window.REBORN_VERTICAL_SLICE=Object.freeze({version:C.VERSION,schemas:Object.freeze({owner:RebornVerticalSlice.OWNER_SCHEMA,vehicle:RebornVerticalSlice.VEHICLE_SCHEMA,driving:RebornVerticalSlice.DRIVING_SCHEMA,route:RebornVerticalSlice.ROUTE_SCHEMA,state:RebornVerticalSlice.STATE_SCHEMA}),snapshot:verticalSliceSnapshot,start:startVerticalDrive,markInteraction:verticalMarkInteraction,camera:(car,style,options)=>RebornVerticalSlice.cameraPlan(car,style,options)});\n\n"
if bridge_anchor not in s: raise SystemExit('bridge anchor missing')
bridge_code=bridge_anchor+"""/* PLAYER_FLOW_BRIDGE_BEGIN */
function releasePlayerAuditMode(){const q=new URLSearchParams(location.search);return releaseVisualAuditActive||releaseGraphicsRecoveryAuditActive||globalThis.__REBORN_ENABLE_VISUAL_AUDIT__===true||globalThis.__REBORN_ENABLE_ROUTE_AUDIT__===true||globalThis.__REBORN_ENABLE_RECOVERY_AUDIT__===true||q.has('visual-audit')||q.has('route-audit')||q.has('recovery-audit')||q.has('renderer-audit');}
function releasePlayerSnapshot(){const continuation=releaseContinuation();return {schema:'reborn-player-flow-bridge-v1',runtime:C.VERSION,state,selected,hadSave,storageAvailable,saveLoadBlocked,audit:releasePlayerAuditMode(),worldReady:!!northBerwickWorld,verticalReady:!!verticalDrive,onboarding:{firstRunVersion:settings.firstRunVersion||0,preferredInput:settings.preferredInput||'keyboard',assistPreset:settings.assistPreset||'classic',resumePrompt:settings.resumePrompt!==false},continuation,resume:releaseResumeSnapshot()};}
function releaseApplyOnboarding(raw){
 try{const choice=RebornPlayerFlow.sanitizeOnboarding(raw,{...RebornPlayerFlowContractFallback});const next=RebornPlayerFlow.presetSettings(choice.assistPreset,settings);Object.assign(settings,next,{preferredInput:choice.preferredInput,assistPreset:choice.assistPreset,firstRunVersion:1});applySettings();const ok=persist();return {ok,choice,storageAvailable};}catch(error){return {ok:false,error:String(error?.message||error)};}
}
const RebornPlayerFlowContractFallback={schema:'reborn-player-flow-contract-v1',runtime:C.VERSION,pass:47,build:56,states:['menu','inspect','story','play','pause','map','town','journey','replay','result','passenger-exit','passenger-result','error'],overlays:['memorial','first-run','photo-mode','acceptance-drive','save-restore'],entryPoints:[{id:'continue',elementId:'drive',from:['menu'],to:'play'}],transitions:[{from:'menu',to:'play',triggers:['drive']}],firstRun:{version:1,controlChoices:['keyboard','controller','touch'],assistPresets:['classic','comfort','minimal'],startChoices:['buttercup-drive','free-drive','story','garage'],neverRequiresAccount:true,neverRequiresNetwork:true,canBeReopened:true},ordinaryMenu:{diagnosticsHiddenByDefault:true,contentRemoved:false}};
function releasePlayerAction(id){
 const actionId=String(id||'');
 if(actionId==='continue'){start();return state==='play';}
 if(actionId==='buttercup-drive'){startVerticalDrive();return state==='play';}
 if(actionId==='free-drive'){selected='free';start('free');return state==='play';}
 if(actionId==='story'){openStory();return state==='story';}
 if(actionId==='inspect'){return !!$('inspect-car')?.click();}
 if(actionId==='settings'){pause();return state==='pause';}
 if(actionId==='jetta-hub'){openJourney();return state==='journey';}
 if(actionId==='resume-checkpoint'){if(!releaseResumeRaw)return {ok:false,error:'No resume checkpoint is stored.'};if(!confirm('Restore the saved road checkpoint? It will open paused before the car can move.'))return {ok:false,error:'Resume cancelled.'};return releaseRestoreResumeCheckpoint();}
 if(actionId==='discard-checkpoint')return releaseDiscardResumeCheckpoint(true);
 return {ok:false,error:'Unknown player action.'};
}
window.REBORN_PLAYER_FLOW_BRIDGE=Object.freeze({version:C.VERSION,snapshot:releasePlayerSnapshot,applyOnboarding:releaseApplyOnboarding,action:releasePlayerAction});
/* PLAYER_FLOW_BRIDGE_END */

"""
s=s.replace(bridge_anchor,bridge_code,1)

once("<script src=\"./memorial.js?v=f46photo55\"></script><script src=\"./release-client.js?v=f46photo55\"></script>", "<script src=\"./memorial.js?v=f46photo55\"></script><script src=\"./player-flow.js?v=f47flow56\"></script><script src=\"./release-client.js?v=f46photo55\"></script>", 'player flow include')
p.write_text(s)
print('patched',p)
