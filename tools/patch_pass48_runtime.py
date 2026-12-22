from pathlib import Path
import re
p=Path(__file__).resolve().parents[1]/'src/website/play/index.html'
s=p.read_text(encoding='utf-8')

def once(old,new,label):
    global s
    count=s.count(old)
    if count!=1: raise SystemExit(f'{label}: expected 1, found {count}')
    s=s.replace(old,new,1)

def regex_once(pattern,repl,label,flags=0):
    global s
    s2,n=re.subn(pattern,repl,s,count=1,flags=flags)
    if n!=1: raise SystemExit(f'{label}: expected 1, found {n}')
    s=s2

# Pass 48 layout additions are deliberately scoped and cannot create page rails.
style='''
/* PASS48_CONTENT_CONTROLS_BEGIN */
#touch-controls{--touch-control-scale:1;--touch-control-opacity:.92}
body.touch #touch-controls .touch-left,body.touch #touch-controls .touch-right,body.touch #touch-controls>.touch.transform{opacity:var(--touch-control-opacity);scale:var(--touch-control-scale)}
body.touch #touch-controls .touch-left{transform-origin:left bottom}body.touch #touch-controls .touch-right{transform-origin:right bottom}body.touch #touch-controls>.touch.transform{transform-origin:left bottom}
body.touch[data-touch-handedness="right-stick"] #touch-controls .touch-left{left:auto!important;right:20px!important;transform-origin:right bottom}
body.touch[data-touch-handedness="right-stick"] #touch-controls .touch-right{right:auto!important;left:20px!important;transform-origin:left bottom}
body.touch[data-touch-handedness="right-stick"] #touch-controls>.touch.transform{left:auto!important;right:166px!important;transform-origin:right bottom}
body[data-touch-labels="false"] #touch-controls small,body[data-touch-labels="false"] #drive-stick span{display:none!important}
.pass48-settings{margin:12px 0;padding:12px;border:1px solid #66808780;border-radius:10px;min-width:0}.pass48-settings legend{padding:0 6px;font-weight:800;letter-spacing:.08em}.pass48-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.pass48-settings-grid label{min-width:0}.pass48-settings-grid input[type=range]{width:100%}.pass48-button-map{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:9px}.pass48-button-map label{display:grid;gap:4px;font-size:.72rem}.pass48-runtime-card{margin:10px 0;padding:10px;border-left:3px solid #d9b06f;background:#15232a;border-radius:6px;overflow-wrap:anywhere}.pass48-runtime-card p{margin:.35em 0;line-height:1.45}.pass48-runtime-card output{display:block;font:600 .72rem/1.5 ui-monospace,monospace}.pass48-content-summary{margin:10px 0 0;padding:9px 11px;border:1px solid #59707866;border-radius:8px;font-size:.76rem;line-height:1.5;overflow-wrap:anywhere}
@media(max-width:720px){.pass48-settings-grid,.pass48-button-map{grid-template-columns:1fr}.pass48-settings{padding:9px}}
/* PASS48_CONTENT_CONTROLS_END */
'''
once('</style>',style+'</style>','pass48 style')

# Production modules load before the embedded core/runtime.
once('<script src="./save-lifecycle.js?v=f47flow56"></script>\n<script>', '<script src="./save-lifecycle.js?v=f47flow56"></script>\n<script src="./audio-system.js?v=f48content57"></script>\n<script src="./input-customization.js?v=f48content57"></script>\n<script src="./save-ownership.js?v=f48content57"></script>\n<script src="./retained-content.js?v=f48content57"></script>\n<script>', 'pass48 module includes')

# Existing save schema remains version 1; Pass 48 adds bounded nested fields.
old="function driverPreferences(s={}){return {units:s.units==='kph'?'kph':'mph',hudStyle:s.hudStyle==='minimal'?'minimal':'full',highContrast:s.highContrast===true,controlHints:s.controlHints!==false,tutorialSeen:s.tutorialSeen===true,volume:finite(s.volume,1,0,1),firstRunVersion:Number(s.firstRunVersion)===1?1:0,preferredInput:['keyboard','controller','touch'].includes(s.preferredInput)?s.preferredInput:'keyboard',assistPreset:['classic','comfort','minimal'].includes(s.assistPreset)?s.assistPreset:'classic',resumePrompt:s.resumePrompt!==false,...ReleaseUX.prefs(s)};}"
new="function driverPreferences(s={}){return {units:s.units==='kph'?'kph':'mph',hudStyle:s.hudStyle==='minimal'?'minimal':'full',highContrast:s.highContrast===true,controlHints:s.controlHints!==false,tutorialSeen:s.tutorialSeen===true,volume:finite(s.volume,1,0,1),firstRunVersion:Number(s.firstRunVersion)===1?1:0,preferredInput:['keyboard','controller','touch'].includes(s.preferredInput)?s.preferredInput:'keyboard',assistPreset:['classic','comfort','minimal'].includes(s.assistPreset)?s.assistPreset:'classic',resumePrompt:s.resumePrompt!==false,inputCustomization:RebornInputCustomization.sanitize(s.inputCustomization),...ReleaseUX.prefs(s)};}"
once(old,new,'driver preferences customization')
once('workshopMemories:WorkshopMemories.defaults(),vehicle:defaultVehicle()', 'workshopMemories:WorkshopMemories.defaults(),content:RebornRetainedContent.defaults(),vehicle:defaultVehicle()', 'default retained content')
once('workshopMemories:WorkshopMemories.sanitize(raw.workshopMemories),vehicle:validateVehicle(raw.vehicle)', 'workshopMemories:WorkshopMemories.sanitize(raw.workshopMemories),content:RebornRetainedContent.sanitize(raw.content),vehicle:validateVehicle(raw.vehicle)', 'validated retained content')

# Touch stick and controller now consume the saved H03 configuration.
old="const move=e=>{if(e.pointerId!==this.stickPointer)return;const r=stick.getBoundingClientRect(),limit=r.width*.255,dx=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width*.5)/limit)),dy=Math.max(-1,Math.min(1,(e.clientY-r.top-r.height*.5)/limit));const dead=.16,curve=v=>{const a=Math.abs(v);return a<dead?0:Math.sign(v)*Math.min(1,(a-dead)/(1-dead));};this.steerTouch=curve(dx);this.driveTouch=curve(dy);this.stickMagnitude=Math.min(1,Math.hypot(this.steerTouch,this.driveTouch));stick.querySelector('i').style.transform=`translate(${dx*limit}px,${dy*limit*.55}px)`;stick.setAttribute('aria-valuenow',String(Math.round(this.steerTouch*100)/100));stick.dataset.x=String(Math.round(this.steerTouch*100)/100);stick.dataset.y=String(Math.round(this.driveTouch*100)/100);stick.dataset.magnitude=String(Math.round(this.stickMagnitude*100)/100);};"
new="const move=e=>{if(e.pointerId!==this.stickPointer)return;const r=stick.getBoundingClientRect(),limit=r.width*.255,dx=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width*.5)/limit)),dy=Math.max(-1,Math.min(1,(e.clientY-r.top-r.height*.5)/limit)),custom=globalThis.__REBORN_INPUT_CUSTOMIZATION__||RebornInputCustomization.defaults();this.steerTouch=RebornInputCustomization.shapeTouchAxis(dx,custom);this.driveTouch=RebornInputCustomization.shapeTouchAxis(dy,custom);this.stickMagnitude=Math.min(1,Math.hypot(this.steerTouch,this.driveTouch));stick.querySelector('i').style.transform=`translate(${dx*limit}px,${dy*limit*.55}px)`;stick.setAttribute('aria-valuenow',String(Math.round(this.steerTouch*100)/100));stick.dataset.x=String(Math.round(this.steerTouch*100)/100);stick.dataset.y=String(Math.round(this.driveTouch*100)/100);stick.dataset.magnitude=String(Math.round(this.stickMagnitude*100)/100);};"
once(old,new,'touch axis conditioning')
once("stick.addEventListener('pointerdown',e=>{if(this.blocked)return;e.preventDefault();this.stickPointer=e.pointerId;", "stick.addEventListener('pointerdown',e=>{if(this.blocked)return;e.preventDefault();globalThis.__REBORN_TOUCH_HAPTIC__?.(8);this.stickPointer=e.pointerId;", 'touch stick haptic')
old="""  if(pad){
   const axis=pad.axes[0]||0;if(Math.abs(axis)>.12)steer=Math.sign(axis)*(Math.abs(axis)-.12)/.88;
   const rt=pad.buttons[7]?.value||0,lt=pad.buttons[6]?.value||0;
   if(rt>.04)throttle=rt;if(lt>.08){backward=true;brake=lt;}
   handbrake ||=!!pad.buttons[0]?.pressed;boost ||=!!pad.buttons[1]?.pressed;
   for(const [n,a] of [[2,'pulse'],[3,'transform'],[9,'pause'],[8,'camera']])if(pad.buttons[n]?.pressed&&!this.padButtons[n])this.actions(a);
   this.padButtons=pad.buttons.map(b=>b.pressed);
  }else this.padButtons=[];"""
new="""  if(pad){
   const custom=globalThis.__REBORN_INPUT_CUSTOMIZATION__||RebornInputCustomization.defaults(),sampled=RebornInputCustomization.sampleGamepad(pad,custom,this.padButtons);steer=sampled.steer;
   if(sampled.throttle>0)throttle=sampled.throttle;if(sampled.brake>0){backward=true;brake=sampled.brake;}
   handbrake ||=sampled.handbrake;boost ||=sampled.boost;
   for(const action of sampled.actions)if(action!=='drift'&&action!=='boost')this.actions(action);
   this.padButtons=sampled.pressed;
  }else this.padButtons=[];"""
once(old,new,'gamepad customization')

# Audio provenance and deterministic road noise are production behavior, not only metadata.
once("constructor(){this.context=null;this.enabled=true;this.running=false;}", "constructor(provenance=null){this.context=null;this.enabled=true;this.running=false;this.provenance=provenance;this.noiseProof=null;}\n bindProvenance(runtime){this.provenance=runtime;return this;}", 'audio constructor')
once("const a=this.context=new AC();this.master=a.createGain();", "const a=this.context=new AC();this.provenance?.noteContext(a.state||'created');this.master=a.createGain();", 'audio context provenance')
once("this.engine.connect(this.filter);this.filter.connect(this.engineGain);this.engineGain.connect(this.master);this.engine.start();", "this.engine.connect(this.filter);this.filter.connect(this.engineGain);this.engineGain.connect(this.master);this.engine.start();this.provenance?.noteLayer('engine-primary',true);", 'engine layer provenance')
once("this.sub.connect(this.subGain);this.subGain.connect(this.master);this.sub.start();", "this.sub.connect(this.subGain);this.subGain.connect(this.master);this.sub.start();this.provenance?.noteLayer('engine-sub',true);", 'sub layer provenance')
old="const buffer=a.createBuffer(1,a.sampleRate*2,a.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+Math.random()*.10-.05)/1.02;data[i]=last*3.5;}"
new="const buffer=a.createBuffer(1,a.sampleRate*2,a.sampleRate);this.noiseProof=RebornAudioSystem.fillNoiseBuffer(buffer,RebornAudioSystem.DEFAULT_CONTRACT.noise.seed);this.provenance?.noteLayer('road-noise',true);"
once(old,new,'deterministic road noise')
once("await this.context.resume();this.running=true;\n  }catch(_e){/* Driving remains available if audio is blocked by the browser. */}", "await this.context.resume();this.running=true;this.provenance?.noteContext(this.context.state||'running');\n  }catch(error){this.running=false;this.provenance?.failure(error);this.provenance?.noteContext(this.context?.state||'unavailable');/* Driving remains available if audio is blocked by the browser. */}", 'audio context lifecycle')
once("setEnabled(value){this.enabled=!!value;if(this.master)this.master.gain.setTargetAtTime(this.enabled?.22*(this.volume??1):0,this.context.currentTime,.08);if(this.enabled&&this.context)this.start();}", "setEnabled(value){this.enabled=!!value;this.provenance?.setEnabled(this.enabled);if(this.master)this.master.gain.setTargetAtTime(this.enabled?.22*(this.volume??1):0,this.context.currentTime,.08);if(this.enabled&&this.context)this.start();}", 'audio enabled provenance')
once("this.noiseGain.gain.setTargetAtTime(active&&this.enabled?Math.min(.17,Math.abs(car.lateralSpeed)*.011+speed*.0007):0,t,.12);", "this.noiseGain.gain.setTargetAtTime(active&&this.enabled?Math.min(.17,Math.abs(car.lateralSpeed)*.011+speed*.0007):0,t,.12);this.provenance?.noteContext(a.state||'unknown');", 'audio context state update')
old="event(name){if(name==='transform')this.tone(75,950,.7,'sawtooth',.13);else if(name==='pulse')this.tone(700,28,.65,'sawtooth',.3);else if(name==='hit')this.tone(70,25,.2,'triangle',.4);else if(name==='checkpoint')this.tone(660,990,.24,'sine',.24);else if(name==='pickup')this.tone(450,1400,.2,'sine',.18);else if(name==='finish')this.tone(330,1320,.8,'triangle',.20);}"
new="event(name){if(['transform','pulse','hit','checkpoint','pickup','finish'].includes(name))this.provenance?.noteEvent(name);if(name==='transform')this.tone(75,950,.7,'sawtooth',.13);else if(name==='pulse')this.tone(700,28,.65,'sawtooth',.3);else if(name==='hit')this.tone(70,25,.2,'triangle',.4);else if(name==='checkpoint')this.tone(660,990,.24,'sine',.24);else if(name==='pickup')this.tone(450,1400,.2,'sine',.18);else if(name==='finish')this.tone(330,1320,.8,'triangle',.20);}"
once(old,new,'audio event provenance')
once("this.diagnosticNodes={bearing:make('sine',62),charging:make('sine',420),cooling:make('triangle',92),clutch:make('sawtooth',155),brakes:make('square',780)};", "this.diagnosticNodes={bearing:make('sine',62),charging:make('sine',420),cooling:make('triangle',92),clutch:make('sawtooth',155),brakes:make('square',780)};for(const id of Object.keys(this.diagnosticNodes))this.provenance?.noteLayer(id,true);", 'diagnostic audio inventory')
old="AudioEngine.prototype.diagnosticEvent=function(name,severity=.5){if(!this.context||!this.enabled)return;const s=clamp(severity);if(name==='starter')this.tone(110,58,.36,'sawtooth',.04+s*.08);else if(name==='bearing')this.tone(90,65,.22,'sine',.025+s*.04);else if(name==='cooling')this.tone(190,85,.32,'triangle',.03+s*.05);};"
new="AudioEngine.prototype.diagnosticEvent=function(name,severity=.5){if(!this.context||!this.enabled)return;const s=clamp(severity),eventId=name==='bearing'?'bearing-event':name==='cooling'?'cooling-event':name;this.provenance?.noteEvent(eventId);if(name==='starter')this.tone(110,58,.36,'sawtooth',.04+s*.08);else if(name==='bearing')this.tone(90,65,.22,'sine',.025+s*.04);else if(name==='cooling')this.tone(190,85,.32,'triangle',.03+s*.05);};"
once(old,new,'diagnostic event provenance')

# Runtime contract instances and unchanged primary storage keys.
once("const sessionSave=new C.SessionSaves.Guard(()=>localStorage,STORAGE,STORY_STORAGE,rawStoredSave,rawStoredStory,storedPairRead);", "const sessionSave=new C.SessionSaves.Guard(()=>localStorage,STORAGE,STORY_STORAGE,rawStoredSave,rawStoredStory,storedPairRead);\nconst audioProvenanceContract=RebornAudioSystem.validateContract(RebornAudioSystem.DEFAULT_CONTRACT),audioProvenanceRuntime=RebornAudioSystem.createRuntime(audioProvenanceContract);\nconst inputCustomizationContract=RebornInputCustomization.validateContract(RebornInputCustomization.DEFAULT_CONTRACT),saveOwnershipContract=RebornSaveOwnership.validateContract(RebornSaveOwnership.DEFAULT_CONTRACT),retainedContentContract=RebornRetainedContent.validateContract(RebornRetainedContent.DEFAULT_CONTRACT);\nlet ownershipStorage=null,ownershipChannel=null;try{ownershipStorage=localStorage;}catch(_error){}try{ownershipChannel=typeof BroadcastChannel==='function'?new BroadcastChannel(saveOwnershipContract.channel):null;}catch(_error){}\nconst saveOwnership=new RebornSaveOwnership.Coordinator({contract:saveOwnershipContract,storage:ownershipStorage,channel:ownershipChannel});", 'runtime contract instances')
once("const settings=save.settings;let vehicle=save.vehicle", "const settings=save.settings;settings.inputCustomization=RebornInputCustomization.sanitize(settings.inputCustomization);globalThis.__REBORN_INPUT_CUSTOMIZATION__=settings.inputCustomization;let vehicle=save.vehicle", 'input settings bootstrap')
once("const director=new S.Director(storyData);let viewingChapter=S.nextIndex(director.progress);", "const director=new S.Director(storyData),contentDirector=new RebornRetainedContent.Director(save.content,retainedContentContract);contentDirector.syncStory(director.progress.completed);save.content=contentDirector.export();let viewingChapter=S.nextIndex(director.progress);", 'retained content director')
old="""function persist(){
 captureSessionSave();if(saveLoadBlocked){setUXSaveStatus(false);return false;}
 let result;try{result=sessionSave.write(JSON.stringify(save),JSON.stringify(director.progress));}catch{result=sessionSave.fail('unavailable');}
 storageAvailable=result.ok;if(result.ok){[rawStoredSave,rawStoredStory]=sessionSave.expected;persistResumeCheckpoint('primary-persist',true);}
 setUXSaveStatus(storageAvailable);sessionSaveNotice();return result.ok;
}"""
new="""function persist(){
 captureSessionSave();if(saveLoadBlocked){setUXSaveStatus(false);return false;}
 let result;if(!sessionCanWrite())result=sessionSave.fail(saveOwnership.snapshot().mode==='secondary'?'other':'unavailable');else try{result=sessionSave.write(JSON.stringify(save),JSON.stringify(director.progress));}catch{result=sessionSave.fail('unavailable');}
 storageAvailable=result.ok;if(result.ok){[rawStoredSave,rawStoredStory]=sessionSave.expected;persistResumeCheckpoint('primary-persist',true);}
 setUXSaveStatus(storageAvailable);sessionSaveNotice();return result.ok;
}"""
once(old,new,'lease-gated persist')
once("const audio=new RebornAudio();audio.enabled=settings.sound;", "const audio=new RebornAudio(audioProvenanceRuntime);audio.enabled=settings.sound;audioProvenanceRuntime.setEnabled(settings.sound);", 'audio runtime instance')

# Echo oscillator provenance.
once("const nodes=[146.83,220,293.66].map((frequency,i)=>{const o=a.createOscillator();o.type=i?'sine':'triangle';o.frequency.value=frequency;o.connect(g);o.start();return o;});echoAudio={gain:g,filter:f,nodes};", "const nodes=[146.83,220,293.66].map((frequency,i)=>{const o=a.createOscillator();o.type=i?'sine':'triangle';o.frequency.value=frequency;o.connect(g);o.start();return o;});echoAudio={gain:g,filter:f,nodes};audio.provenance?.setEchoLayers(nodes.length);", 'echo audio provenance')
once("if(echoAudio){echoAudio.gain.gain.setTargetAtTime(mix*.065,audio.context.currentTime,.3);", "if(echoAudio){audio.provenance?.setEchoLayers(mix>.001?echoAudio.nodes.length:0);echoAudio.gain.gain.setTargetAtTime(mix*.065,audio.context.currentTime,.3);", 'echo active provenance')

# Town-event completion ledger observes the real production director.
old="function tickTown(dt){if(!townDirector)return;townDirector.tick(dt,{active:state==='play'&&townAvailable(),player:sim.car,vehicle,weather:weatherDirector?.context()||settings.weather});if(weatherDirector)weatherDirector.advanceTo(C.Town.now(townDirector.state),state==='play'&&townAvailable());townMessages();}"
new="function tickTown(dt){if(!townDirector)return;townDirector.tick(dt,{active:state==='play'&&townAvailable(),player:sim.car,vehicle,weather:weatherDirector?.context()||settings.weather});if(weatherDirector)weatherDirector.advanceTo(C.Town.now(townDirector.state),state==='play'&&townAvailable());townMessages();const observed=contentDirector.observeTown(townDirector.state);if(observed.changed){save.content=contentDirector.export();persist();renderPass48Status();}}"
once(old,new,'town outcome ledger')

# Pass 48 settings/provenance/content panels.
anchor='function applySettings(){\n'
if anchor not in s: raise SystemExit('settings anchor missing')
ui=r'''/* PASS48_RUNTIME_UI_BEGIN */
function pass48Haptic(ms=12){if(!touch||settings.reducedMotion||settings.inputCustomization?.touch?.haptics!==true)return false;try{return navigator.vibrate?.(Math.max(1,Math.min(40,Number(ms)||12)))===true;}catch{return false;}}
globalThis.__REBORN_TOUCH_HAPTIC__=pass48Haptic;
function updateInputCustomization(mutator,announce=true){const next=RebornInputCustomization.sanitize(settings.inputCustomization);mutator?.(next);settings.inputCustomization=RebornInputCustomization.sanitize(next);globalThis.__REBORN_INPUT_CUSTOMIZATION__=settings.inputCustomization;RebornInputCustomization.applyTouchLayout(settings.inputCustomization);renderInputCustomizationUI();if(announce)notify('CONTROLS UPDATED / '+RebornInputCustomization.describe(settings.inputCustomization).toUpperCase(),2.2);persist();}
function buttonOptions(selected){let html='';for(let i=0;i<=15;i++)html+='<option value="'+i+'"'+(i===selected?' selected':'')+'>BUTTON '+i+'</option>';return html;}
function renderInputCustomizationUI(){const value=RebornInputCustomization.sanitize(settings.inputCustomization);settings.inputCustomization=value;globalThis.__REBORN_INPUT_CUSTOMIZATION__=value;RebornInputCustomization.applyTouchLayout(value);const set=(id,v)=>{const node=$(id);if(node)node.value=String(v);};set('input-pad-preset',value.gamepad.preset);set('input-steer-deadzone',value.gamepad.steeringDeadzone);set('input-trigger-deadzone',value.gamepad.triggerDeadzone);set('input-steer-curve',value.gamepad.steeringCurve);if($('input-invert-steer'))$('input-invert-steer').checked=value.gamepad.invertSteering;set('input-touch-hand',value.touch.handedness);set('input-touch-scale',value.touch.scale);set('input-touch-opacity',value.touch.opacity);set('input-touch-deadzone',value.touch.stickDeadzone);if($('input-touch-labels'))$('input-touch-labels').checked=value.touch.showLabels;if($('input-touch-haptics'))$('input-touch-haptics').checked=value.touch.haptics;for(const action of RebornInputCustomization.ACTIONS){const node=$('input-button-'+action);if(node){node.innerHTML=buttonOptions(value.gamepad.buttons[action]);node.value=String(value.gamepad.buttons[action]);}}if($('input-customization-status'))$('input-customization-status').textContent=RebornInputCustomization.describe(value);}
function renderPass48Status(){const completion=contentDirector.completion(),audioState=audioProvenanceRuntime.snapshot(),ownership=sessionSaveStatus();if($('retained-content-summary'))$('retained-content-summary').innerHTML='<strong>LOCAL COMPLETION LEDGER</strong><br>'+completion.storyChapters+' / 4 chapters · '+Object.entries(completion.activities).map(([id,done])=>id.toUpperCase()+' '+(done?'✓':'○')).join(' · ')+' · '+completion.townOutcomes+' town outcomes';if($('audio-provenance-status'))$('audio-provenance-status').textContent=audioState.continuousInventory+' procedural layers · '+audioState.eventInventory+' event cues · 0 audio files · '+audioState.contextState;if($('save-owner-status'))$('save-owner-status').textContent=ownership.canWrite?'THIS TAB OWNS LOCAL SAVING · LEASE '+Math.ceil((ownership.ownership?.owner?.remainingMs||0)/1000)+'s':ownership.ownership?.mode==='secondary'?'SESSION ONLY · ANOTHER TAB OWNS SAVING':'SAVE CONTROL '+String(ownership.ownership?.reason||ownership.reason||'pending').toUpperCase();}
function initPass48UI(){
 const settingsList=document.querySelector('#pause .settings');if(!settingsList||$('input-customization-panel'))return;
 settingsList.insertAdjacentHTML('beforeend','<fieldset id="input-customization-panel" class="pass48-settings"><legend>CONTROLLER & TOUCH</legend><div class="pass48-settings-grid"><label><span>Gamepad preset</span><select id="input-pad-preset"><option value="standard">Standard</option><option value="precision">Precision</option><option value="southpaw">Southpaw</option></select></label><label><span>Steering curve</span><select id="input-steer-curve"><option value="linear">Linear</option><option value="soft">Soft</option><option value="precision">Precision</option></select></label><label><span>Steering deadzone</span><input id="input-steer-deadzone" type="range" min=".05" max=".30" step=".01"></label><label><span>Trigger deadzone</span><input id="input-trigger-deadzone" type="range" min="0" max=".25" step=".01"></label><label><span>Invert steering</span><input id="input-invert-steer" type="checkbox"></label><label><span>Touch handedness</span><select id="input-touch-hand"><option value="left-stick">Stick left</option><option value="right-stick">Stick right</option></select></label><label><span>Touch size</span><input id="input-touch-scale" type="range" min=".8" max="1.25" step=".05"></label><label><span>Touch opacity</span><input id="input-touch-opacity" type="range" min=".45" max="1" step=".05"></label><label><span>Touch deadzone</span><input id="input-touch-deadzone" type="range" min=".05" max=".35" step=".01"></label><label><span>Touch labels</span><input id="input-touch-labels" type="checkbox"></label><label><span>Touch haptics</span><input id="input-touch-haptics" type="checkbox"></label></div><div id="pass48-button-map" class="pass48-button-map"></div><p id="input-customization-status"></p><button id="input-controls-reset" type="button" class="secondary">RESET CONTROLLER / TOUCH DEFAULTS</button></fieldset><details class="pass48-runtime-card"><summary>AUDIO SOURCE & PROVENANCE</summary><p>All current sound is original local Web Audio synthesis. No downloaded recording, microphone capture, account, telemetry, or runtime audio request is used. It is not claimed as an exact recording of Buttercup.</p><output id="audio-provenance-status"></output></details>');
 const map=$('pass48-button-map');for(const action of RebornInputCustomization.ACTIONS){const label=document.createElement('label');label.innerHTML='<span>'+action.toUpperCase()+'</span><select id="input-button-'+action+'"></select>';map.append(label);}
 $('input-pad-preset').addEventListener('change',event=>{settings.inputCustomization=RebornInputCustomization.withPreset(settings.inputCustomization,event.target.value);globalThis.__REBORN_INPUT_CUSTOMIZATION__=settings.inputCustomization;renderInputCustomizationUI();persist();});
 for(const [id,path] of [['input-steer-deadzone',['gamepad','steeringDeadzone']],['input-trigger-deadzone',['gamepad','triggerDeadzone']],['input-steer-curve',['gamepad','steeringCurve']],['input-touch-hand',['touch','handedness']],['input-touch-scale',['touch','scale']],['input-touch-opacity',['touch','opacity']],['input-touch-deadzone',['touch','stickDeadzone']]])$(id).addEventListener('change',event=>updateInputCustomization(value=>value[path[0]][path[1]]=event.target.type==='range'?Number(event.target.value):event.target.value));
 for(const [id,path] of [['input-invert-steer',['gamepad','invertSteering']],['input-touch-labels',['touch','showLabels']],['input-touch-haptics',['touch','haptics']]])$(id).addEventListener('change',event=>updateInputCustomization(value=>value[path[0]][path[1]]=event.target.checked));
 for(const action of RebornInputCustomization.ACTIONS)$('input-button-'+action).addEventListener('change',event=>updateInputCustomization(value=>value.gamepad.buttons[action]=Number(event.target.value)));
 $('input-controls-reset').addEventListener('click',()=>{settings.inputCustomization=RebornInputCustomization.defaults();globalThis.__REBORN_INPUT_CUSTOMIZATION__=settings.inputCustomization;renderInputCustomizationUI();persist();notify('CONTROLLER / TOUCH DEFAULTS RESTORED');});
 const panel=document.querySelector('.launch-panel');if(panel&&!$('retained-content-summary'))panel.insertAdjacentHTML('beforeend','<div id="retained-content-summary" class="pass48-content-summary"></div>');
 const savePanel=document.querySelector('#pause .ux-settings-body');if(savePanel&&!$('save-owner-status'))savePanel.insertAdjacentHTML('afterbegin','<div class="pass48-runtime-card"><strong>SAVE WRITER</strong><output id="save-owner-status"></output></div>');
 renderInputCustomizationUI();renderPass48Status();
}
/* PASS48_RUNTIME_UI_END */
'''
s=s.replace(anchor,ui+anchor,1)

# applySettings consumes input settings every time.
once("function applySettings(){\n applyDriverPreferences();", "function applySettings(){\n applyDriverPreferences();\n settings.inputCustomization=RebornInputCustomization.sanitize(settings.inputCustomization);globalThis.__REBORN_INPUT_CUSTOMIZATION__=settings.inputCustomization;RebornInputCustomization.applyTouchLayout(settings.inputCustomization);renderInputCustomizationUI();", 'apply customized input')
once("$('renderer-info').textContent=C.VERSION+' · '+renderer.kind+(storageAvailable?' · LOCAL SAVE':' · SAVE UNAVAILABLE / SESSION ONLY');", "$('renderer-info').textContent=C.VERSION+' · '+renderer.kind+(sessionCanWrite()?' · LOCAL SAVE OWNER':' · SESSION ONLY');renderPass48Status();", 'renderer save ownership status')

# Content attempts bind to the actual activity lifecycle.
once("if(activeTrip)finishTrip('RESTARTED');", "if(contentDirector.active)contentDirector.abandon('restarted');if(activeTrip)finishTrip('RESTARTED');", 'content restart abandon')
once("selected=mode;state='play';accumulator=0;input.clear();", "selected=mode;const chapterId=Number.isInteger(chapterIndex)?S.CHAPTERS[chapterIndex].id:null;contentDirector.begin({mode,chapterId,source:chapterId?'story':'standalone'});save.content=contentDirector.export();state='play';accumulator=0;input.clear();", 'content attempt begin')
once("function garage(confirmed=false){releaseDiscardResumeCheckpoint(false);stopMemoryGhost();", "function garage(confirmed=false){releaseDiscardResumeCheckpoint(false);if(contentDirector.active)contentDirector.abandon('garage');save.content=contentDirector.export();stopMemoryGhost();", 'content garage abandon')
old="const success=e.success,trip=finishTrip(success?'DRIVE COMPLETE':'DRIVE INTERRUPTED');state='result';"
new="const success=e.success,contentResult=contentDirector.finish({success,missionStatus:sim.mission.status,carHealth:sim.car.health,mode:sim.mode,seconds:sim.mission.time,checkpoints:sim.mission.checkpoint,escapeSeconds:sim.escape,kills:sim.kills}),trip=finishTrip(success?'DRIVE COMPLETE':'DRIVE INTERRUPTED');save.content=contentDirector.export();state='result';"
once(old,new,'content result finalize')
once("if(trip&&trip.miles>=.01)text+=' '+trip.miles.toFixed(1)+' miles added to the drive journal.';$('result-copy').textContent=text;updateStoryMenu();updateJourneyPanel();", "if(trip&&trip.miles>=.01)text+=' '+trip.miles.toFixed(1)+' miles added to the drive journal.';$('result-copy').textContent=text;updateStoryMenu();updateJourneyPanel();renderPass48Status();", 'render content result')

# Touch haptics honor the player's setting.
once("if(touch&&!settings.reducedMotion)navigator.vibrate?.(30);", "if(touch)pass48Haptic(30);", 'pulse haptic preference')

# Reset includes the new nested state, without changing the top-level save version.
once("save.workshopMemories=defaults.workshopMemories;drivewayStage=-1;", "save.workshopMemories=defaults.workshopMemories;save.content=defaults.content;contentDirector.state=RebornRetainedContent.sanitize(defaults.content);contentDirector.active=null;drivewayStage=-1;", 'reset retained content')
once("director.progress=S.validateProgress(null);viewingChapter=S.nextIndex(director.progress);applySettings();", "director.progress=S.validateProgress(null);contentDirector.syncStory(director.progress.completed);viewingChapter=S.nextIndex(director.progress);applySettings();", 'reset content story sync')

# Save capture and multi-tab ownership.
once("if(memoryRecorder)save.memories=memoryRecorder.export();if(echoDirector)save.echoes=echoDirector.state;if(passengerDirector)save.journeys=passengerDirector.state;if(townDirector)save.town=townDirector.state;if(weatherDirector)save.climate=weatherDirector.state;", "if(memoryRecorder)save.memories=memoryRecorder.export();if(echoDirector)save.echoes=echoDirector.state;if(passengerDirector)save.journeys=passengerDirector.state;if(townDirector)save.town=townDirector.state;if(weatherDirector)save.climate=weatherDirector.state;contentDirector.syncStory(director.progress.completed);save.content=contentDirector.export();settings.inputCustomization=RebornInputCustomization.sanitize(settings.inputCustomization);", 'capture pass48 save fields')
once("function sessionSaveStatus(){return sessionSave.status();}", "function sessionSaveStatus(){const guard=sessionSave.status(),ownership=saveOwnership.snapshot(),canWrite=guard.canWrite&&ownership.canWrite;return {...guard,canWrite,reason:ownership.mode==='secondary'?'other':guard.reason,ownership};}\nfunction sessionCanWrite(){return sessionSaveStatus().canWrite===true;}", 'merged save status')
once("const status=sessionSave.status(),banner=$('session-save-banner'),label=$('session-save-message');", "const status=sessionSaveStatus(),banner=$('session-save-banner'),label=$('session-save-message');", 'save notice merged status')
once("const problem=!sessionSave.last.ok&&status.reason!=='pending';", "const problem=!sessionSave.last.ok&&status.reason!=='pending'||status.ownership.mode==='secondary'||!status.canWrite&&status.ownership.reason!=='not-started';", 'ownership problem display')
once("banner.hidden=!problem;if(label)label.textContent=sessionSave.last.message;", "banner.hidden=!problem;if(label)label.textContent=status.ownership.mode==='secondary'?saveOwnershipContract.messages.secondary:sessionSave.last.message;", 'ownership message')
once("const canRestore=status.canWrite&&status.reason!=='unavailable';", "const canRestore=status.canWrite&&status.reason!=='unavailable';renderPass48Status();", 'ownership status render')
old="""function sessionBeginSaving(){
 let locks;try{locks=navigator.locks;}catch{locks={request(){throw new Error('Lock access denied');}};}
 sessionSave.begin(locks,()=>{if(sessionSave.last.ok&&!saveLoadBlocked)persist();else storageAvailable=false;sessionSaveNotice();});
}"""
new="""function sessionBeginSaving(explicit=false){
 let locks;try{locks=navigator.locks;}catch{locks={request(){throw new Error('Lock access denied');}};}
 sessionSave.begin(locks,()=>{const guard=sessionSave.status();if(guard.canWrite&&!saveLoadBlocked){const owned=saveOwnership.claim({explicit:explicit||sessionSave.mode==='fallback',webLockOwned:sessionSave.mode==='owner'});storageAvailable=owned;if(owned)persist();else sessionSave.fail('other');}else storageAvailable=false;sessionSaveNotice();});
}"""
once(old,new,'save ownership claim')
once("banner.innerHTML='<strong>YOUR SAVE IS PROTECTED</strong><p id=\"session-save-message\" role=\"status\" aria-live=\"polite\"></p><p>Keep playing here without changing stored progress, or export this session first. Close other game tabs before reloading the stored game.</p><div class=\"session-save-actions\"><button id=\"session-export\" type=\"button\" class=\"secondary\">EXPORT THIS SESSION</button><button id=\"session-export-stored\" type=\"button\" class=\"secondary\">EXPORT STORED ORIGINALS</button><button id=\"session-reload\" type=\"button\" class=\"secondary\">RELOAD STORED GAME…</button></div>';", "banner.innerHTML='<strong>YOUR SAVE IS PROTECTED</strong><p id=\"session-save-message\" role=\"status\" aria-live=\"polite\"></p><p>Keep playing here without changing stored progress, or export this session first. Saving requires both the raw-pair guard and the one-writer lease.</p><div class=\"session-save-actions\"><button id=\"session-export\" type=\"button\" class=\"secondary\">EXPORT THIS SESSION</button><button id=\"session-export-stored\" type=\"button\" class=\"secondary\">EXPORT STORED ORIGINALS</button><button id=\"session-take-control\" type=\"button\" class=\"secondary\">TRY SAVE CONTROL</button><button id=\"session-reload\" type=\"button\" class=\"secondary\">RELOAD STORED GAME…</button></div>';", 'ownership banner controls')
once("$('session-reload').addEventListener('click',sessionReloadLatest);", "$('session-take-control').addEventListener('click',()=>{sessionSave.release();saveOwnership.release();sessionBeginSaving(true);});$('session-reload').addEventListener('click',sessionReloadLatest);", 'explicit save control')
old="window.addEventListener('storage',event=>{try{if(event.storageArea!==localStorage||event.key!==null&&!sessionSave.keys.includes(event.key))return;}catch{return;}if(['owner','fallback'].includes(sessionSave.mode)){const result=sessionSave.check();if(!result.ok)storageAvailable=false;sessionSaveNotice();}});"
new="window.addEventListener('storage',event=>{try{if(event.storageArea!==localStorage)return;}catch{return;}if(event.key===saveOwnershipContract.leaseKey||event.key===null){const owned=saveOwnership.canWrite();if(saveOwnership.mode==='owner'&&!owned)storageAvailable=false;sessionSaveNotice();}if(event.key!==null&&!sessionSave.keys.includes(event.key))return;if(['owner','fallback'].includes(sessionSave.mode)){const result=sessionSave.check();if(!result.ok)storageAvailable=false;sessionSaveNotice();}});"
once(old,new,'ownership storage event')
once("window.addEventListener('pagehide',()=>sessionSave.release());", "window.addEventListener('pagehide',()=>{sessionSave.release();saveOwnership.release();});", 'ownership pagehide')
once("sessionBeginSaving();\n}", "sessionBeginSaving();setInterval(()=>{if(saveOwnership.mode==='owner'&&!saveOwnership.heartbeat())storageAvailable=false;sessionSaveNotice();},saveOwnershipContract.policy.heartbeatMs);\n}", 'ownership heartbeat')

# Checkpoint/update writes require both save gates.
once("if(store){if(!storageAvailable||saveLoadBlocked||!sessionSave.status().canWrite)return", "if(store){if(!storageAvailable||saveLoadBlocked||!sessionCanWrite())return", 'checkpoint ownership gate')
once("&&sessionSave.status().canWrite;}", "&&sessionCanWrite();}", 'safe update ownership gate')

# Add explicit production snapshots for tests and diagnostics.
once("window.REBORN=Object.freeze({version:C.VERSION,", "window.REBORN_AUDIO_PROVENANCE=Object.freeze({contract:()=>JSON.parse(JSON.stringify(audioProvenanceContract)),snapshot:()=>audioProvenanceRuntime.snapshot(),noise:()=>audio.noiseProof?JSON.parse(JSON.stringify(audio.noiseProof)):null});\nwindow.REBORN_INPUT_CUSTOMIZATION_RUNTIME=Object.freeze({contract:()=>JSON.parse(JSON.stringify(inputCustomizationContract)),snapshot:()=>RebornInputCustomization.sanitize(settings.inputCustomization),reset:()=>{settings.inputCustomization=RebornInputCustomization.defaults();globalThis.__REBORN_INPUT_CUSTOMIZATION__=settings.inputCustomization;applySettings();return persist();}});\nwindow.REBORN_SAVE_OWNERSHIP=Object.freeze({contract:()=>JSON.parse(JSON.stringify(saveOwnershipContract)),snapshot:()=>sessionSaveStatus(),claim:()=>{sessionBeginSaving(true);return sessionSaveStatus();}});\nwindow.REBORN_RETAINED_CONTENT=Object.freeze({contract:()=>JSON.parse(JSON.stringify(retainedContentContract)),snapshot:()=>contentDirector.snapshot()});\nwindow.REBORN=Object.freeze({version:C.VERSION,", 'pass48 globals')
once("livingCar:{vehicle:{...vehicle}", "pass48:{audio:audioProvenanceRuntime.snapshot(),input:RebornInputCustomization.sanitize(settings.inputCustomization),saveOwnership:sessionSaveStatus(),content:contentDirector.snapshot()},livingCar:{vehicle:{...vehicle}", 'pass48 main snapshot')

# Initialize new UI before settings are applied.
once("initDriveStoriesUI();initDriverUX();initWeatherUI();initEchoUI();initMemoryReplayUI();initWorkshopMemory();initReleaseUX();initSessionSaves();applySettings();", "initDriveStoriesUI();initDriverUX();initWeatherUI();initEchoUI();initMemoryReplayUI();initWorkshopMemory();initReleaseUX();initPass48UI();initSessionSaves();applySettings();", 'pass48 UI init')

# Script cache tags are updated later by metadata, but new modules must stay exact now.
p.write_text(s,encoding='utf-8')
print('patched Pass 48 runtime')
