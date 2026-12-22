
(function(root){'use strict';
class AudioEngine {
 constructor(provenance=null,ambienceRuntime=null){this.context=null;this.enabled=true;this.running=false;this.provenance=provenance;this.ambienceRuntime=ambienceRuntime;this.ambienceContract=ambienceRuntime?.contract||RebornAmbience.DEFAULT_CONTRACT;this.noiseProof=null;this.volume=1;this.lifecycleGain=1;this.contextEpoch=0;this.graphEpoch=0;this.mixState={gear:1,surface:'asphalt',slip:0};this.lastMix=null;this.ambienceState=null;this.lastAmbience=null;this.surfaceNodes={};this.ambienceNodes={};this.buses={};this.eventDuckUntil=0;}
 bindProvenance(runtime){this.provenance=runtime;return this;}
 targetMasterGain(){return this.enabled?.22*(this.volume??1)*(this.lastAmbience?.masterGain??.92)*(this.lifecycleGain??1):0;}
 setLifecycleGain(value,seconds=.08,reason='lifecycle'){this.lifecycleGain=Math.max(0,Math.min(1,Number(value)||0));if(this.master&&this.context){const t=Math.max(.01,Number(seconds)||.08);this.master.gain.setTargetAtTime(this.targetMasterGain(),this.context.currentTime,t);}return {gain:this.lifecycleGain,reason:String(reason||'lifecycle'),contextState:this.context?.state||'not-created'};}
 async suspend(reason='lifecycle-suspend'){this.setLifecycleGain(0,.04,reason);if(!this.context)return false;try{if(this.context.state==='running')await this.context.suspend();this.running=false;this.provenance?.noteContext(this.context.state||'suspended');return true;}catch(error){this.provenance?.failure(error);return false;}}
 lifecycleSnapshot(){return {context:this.context?.state||'not-created',contextEpoch:this.contextEpoch,graphEpoch:this.graphEpoch,lifecycleGain:this.lifecycleGain,enabled:this.enabled,running:this.running};}
 outputBus(id='vehicle'){return this.buses?.[id]||this.master;}
 createOscillator(id,type,frequency,filterType=null,filterFrequency=1000,bus='vehicle'){const a=this.context,oscillator=a.createOscillator(),gain=a.createGain();oscillator.type=type;oscillator.frequency.value=frequency;gain.gain.value=0;if(filterType){const filter=a.createBiquadFilter();filter.type=filterType;filter.frequency.value=filterFrequency;oscillator.connect(filter);filter.connect(gain);this[id+'Filter']=filter;}else oscillator.connect(gain);gain.connect(this.outputBus(bus));oscillator.start();this[id]=oscillator;this[id+'Gain']=gain;this.provenance?.noteLayer(id,true);return {oscillator,gain};}
 createNoiseLayers(buffer){const a=this.context,source=a.createBufferSource();source.buffer=buffer;source.loop=true;const specs={
  'road-asphalt':['lowpass',1050,.8],'road-concrete':['bandpass',1450,1.2],'road-gravel':['bandpass',2300,.9],'road-grass':['lowpass',720,.7],'road-wet':['highpass',2600,.6],'tire-slip':['bandpass',1750,1.6]
 };for(const [id,[type,frequency,q]] of Object.entries(specs)){const filter=a.createBiquadFilter(),gain=a.createGain();filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(this.outputBus('vehicle'));this.surfaceNodes[id]={filter,gain};this.provenance?.noteLayer(id,true);}source.start();this.noise=source;}
 async start(){
  if(!this.enabled)return;
  try{
   if(!this.context){const AC=window.AudioContext||window.webkitAudioContext;if(!AC){this.provenance?.noteContext('unavailable');return false;}const a=this.context=new AC();this.contextEpoch++;a.onstatechange=()=>window.dispatchEvent(new CustomEvent('reborn-audio-context-state',{detail:{state:a.state,epoch:this.contextEpoch}}));this.provenance?.noteContext(a.state||'created');this.master=a.createGain();this.master.gain.value=.22*(this.volume??1);this.master.connect(a.destination);for(const id of ['vehicle','world','events','voice']){const gain=a.createGain();gain.gain.value=1;gain.connect(this.master);this.buses[id]=gain;}this.vehicleBus=this.buses.vehicle;this.worldBus=this.buses.world;this.eventsBus=this.buses.events;this.voiceBus=this.buses.voice;
    this.createOscillator('engine-primary','sawtooth',42,'lowpass',520);this.createOscillator('engine-sub','triangle',22);this.createOscillator('engine-intake','square',86,'bandpass',900);this.createOscillator('engine-exhaust','sawtooth',36,'lowpass',410);this.createOscillator('drivetrain','triangle',115,'bandpass',740);
    const buffer=a.createBuffer(1,a.sampleRate*2,a.sampleRate);this.noiseProof=RebornAudioSystem.fillNoiseBuffer(buffer,RebornAudioSystem.DEFAULT_CONTRACT.noise.seed);this.createNoiseLayers(buffer);this.graphEpoch++;
   }
   await this.context.resume();this.running=this.context.state==='running';this.setLifecycleGain(this.lifecycleGain,.04,'context-resume');this.provenance?.noteContext(this.context.state||'running');return this.running;
  }catch(error){this.running=false;this.provenance?.failure(error);this.provenance?.noteContext(this.context?.state||'unavailable');window.dispatchEvent(new CustomEvent('reborn-audio-context-state',{detail:{state:this.context?.state||'failed',error:String(error?.message||error)}}));return false;}
 }
 setEnabled(value){this.enabled=!!value;this.provenance?.setEnabled(this.enabled);if(this.master&&this.context)this.master.gain.setTargetAtTime(this.targetMasterGain(),this.context.currentTime,.08);return this.enabled;}
 setLayer(id,value,time,constant=.10){const node=this[id+'Gain']||this.surfaceNodes[id]?.gain;if(node?.gain)node.gain.setTargetAtTime(Math.max(0,Number(value)||0),time,constant);}
 update(car,input,active,environment={}){
  const mix=RebornAudioSystem.mixFrame({forwardSpeed:car?.forwardSpeed,lateralSpeed:car?.lateralSpeed,throttle:input?.throttle,brake:input?.brake,handbrake:input?.handbrake,boosting:car?.boosting||input?.boost,surface:car?.surface,wetness:environment?.wetness,health:car?.health,active:active&&this.enabled},this.mixState);this.mixState={gear:mix.gear,surface:mix.surface,slip:mix.slip};this.lastMix=mix;this.provenance?.noteMix(mix);for(const event of mix.events)this.event(event,true);
  if(!this.context)return mix;const a=this.context,t=a.currentTime,rpm=mix.rpm,load=mix.load;
  this['engine-primary'].frequency.setTargetAtTime(rpm/31,t,.10);this['engine-sub'].frequency.setTargetAtTime(rpm/62,t,.12);this['engine-intake'].frequency.setTargetAtTime(75+rpm/18,t,.08);this['engine-exhaust'].frequency.setTargetAtTime(rpm/38,t,.12);this.drivetrain.frequency.setTargetAtTime(95+mix.speed*9,t,.14);
  if(this['engine-primaryFilter'])this['engine-primaryFilter'].frequency.setTargetAtTime(360+rpm*.14+load*420,t,.12);if(this['engine-intakeFilter'])this['engine-intakeFilter'].frequency.setTargetAtTime(620+rpm*.18,t,.10);if(this['engine-exhaustFilter'])this['engine-exhaustFilter'].frequency.setTargetAtTime(290+rpm*.07,t,.16);if(this.drivetrainFilter)this.drivetrainFilter.frequency.setTargetAtTime(540+mix.speed*16,t,.14);
  for(const [id,value] of Object.entries(mix.layers))this.setLayer(id,value,t,id==='road-wet'||id==='tire-slip'?.08:.12);this.provenance?.noteContext(a.state||'unknown');return mix;
 }
 tone(start,end,duration=.22,type='sine',volume=.22){if(!this.context||!this.enabled)return;const a=this.context,o=a.createOscillator(),g=a.createGain(),t=a.currentTime;o.type=type;o.frequency.setValueAtTime(Math.max(20,start),t);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),t+duration);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.001,t+duration);o.connect(g);g.connect(this.outputBus('events'));o.start(t);o.stop(t+duration+.03);}
 event(name,fromMix=false){if(this.context)this.eventDuckUntil=Math.max(this.eventDuckUntil,this.context.currentTime+.22);if(RebornAudioSystem.EVENTS.includes(name))this.provenance?.noteEvent(name);root.__REBORN_ACCESSIBILITY_CAPTION__?.(name);if(name==='transform')this.tone(75,950,.7,'sawtooth',.13);else if(name==='pulse')this.tone(700,28,.65,'sawtooth',.3);else if(name==='hit')this.tone(70,25,.2,'triangle',.4);else if(name==='checkpoint')this.tone(660,990,.24,'sine',.24);else if(name==='pickup')this.tone(450,1400,.2,'sine',.18);else if(name==='finish')this.tone(330,1320,.8,'triangle',.20);else if(name==='shift-up')this.tone(180,260,.075,'triangle',.035);else if(name==='shift-down')this.tone(250,165,.09,'triangle',.04);else if(name==='surface-change')this.tone(210,170,.08,'sine',.025);else if(name==='tire-slip-event')this.tone(1200,760,.10,'sawtooth',.025);return fromMix;}
 ensureAmbienceAudio(){
  if(Object.keys(this.ambienceNodes).length||!this.context)return this.ambienceNodes;const a=this.context,buffer=a.createBuffer(1,a.sampleRate*2,a.sampleRate);RebornAudioSystem.fillNoiseBuffer(buffer,995159);const source=a.createBufferSource();source.buffer=buffer;source.loop=true;const filters={'amb-town':['bandpass',780,.55],'amb-rural':['lowpass',540,.5],'amb-water':['highpass',1180,.45],'amb-industrial':['bandpass',190,.8],'amb-rain':['highpass',2500,.45],'amb-snow':['lowpass',370,.35]};for(const [id,[type,frequency,q]] of Object.entries(filters)){const filter=a.createBiquadFilter(),gain=a.createGain();filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;gain.gain.value=0;source.connect(filter);filter.connect(gain);gain.connect(this.outputBus('world'));this.ambienceNodes[id]={filter,gain};this.provenance?.noteLayer(id,true);}source.start();this.ambienceNoise=source;for(const [id,type,frequency] of [['amb-night','sine',118],['amb-memory','triangle',146.83]]){const oscillator=a.createOscillator(),gain=a.createGain();oscillator.type=type;oscillator.frequency.value=frequency;gain.gain.value=0;oscillator.connect(gain);gain.connect(this.outputBus('world'));oscillator.start();this.ambienceNodes[id]={oscillator,gain};this.provenance?.noteLayer(id,true);}return this.ambienceNodes;
 }
 updateAmbience(input={}){try{const eventActive=!!this.context&&this.context.currentTime<this.eventDuckUntil,mix=RebornAmbience.mixFrame({...input,eventActive},this.ambienceState||{},this.ambienceContract);this.ambienceState={world:mix.world,region:mix.region,weather:mix.weather,time:mix.time,activity:mix.activity};this.lastAmbience=mix;this.ambienceRuntime?.note(mix);if(!this.context)return mix;this.ensureAmbienceAudio();const t=this.context.currentTime,constant=Math.max(.05,Math.min(.3,mix.transitionMs/4000));for(const [id,value] of Object.entries(mix.layers)){const node=this.ambienceNodes[id]?.gain;if(node)node.gain.setTargetAtTime(value,t,constant);}for(const [id,value] of Object.entries(mix.buses)){const bus=this.buses[id];if(bus)bus.gain.setTargetAtTime(value,t,.08);}this.master.gain.setTargetAtTime(this.targetMasterGain(),t,.08);return mix;}catch(error){this.ambienceRuntime?.failure(error);return null;}}
 ambienceSnapshot(){return this.lastAmbience?JSON.parse(JSON.stringify(this.lastAmbience)):null;}
 mixSnapshot(){return this.lastMix?JSON.parse(JSON.stringify(this.lastMix)):null;}
}
/* DIAGNOSTIC_AUDIO_BEGIN */
// Local synthesized mechanical cues. No downloaded audio, telemetry, or runtime service.
function installDiagnosticAudio(AudioEngine){
 'use strict';
 if(!AudioEngine||AudioEngine.prototype.updateDiagnostics)return;
 const clamp=(v,lo=0,hi=1)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):lo;
 AudioEngine.prototype.ensureDiagnosticAudio=function(){
  if(this.diagnosticNodes||!this.context||!this.master)return this.diagnosticNodes;
  const a=this.context,make=(type,frequency)=>{const oscillator=a.createOscillator(),gain=a.createGain();oscillator.type=type;oscillator.frequency.value=frequency;gain.gain.value=0;oscillator.connect(gain);gain.connect(this.outputBus('vehicle'));oscillator.start();return {oscillator,gain};};
  this.diagnosticNodes={bearing:make('sine',62),charging:make('sine',420),cooling:make('triangle',92),clutch:make('sawtooth',155),brakes:make('square',780)};for(const id of Object.keys(this.diagnosticNodes))this.provenance?.noteLayer(id,true);
  this.diagnosticLevels={bearing:0,charging:0,cooling:0,clutch:0,brakes:0};
  return this.diagnosticNodes;
 };
 AudioEngine.prototype.updateDiagnostics=function(ctx={}){
  if(!this.context||!this.master)return;const levels=ctx.levels||{},active=ctx.active===true&&ctx.enabled!==false&&this.enabled;
  const peak=Math.max(0,...Object.values(levels).map(v=>clamp(v)));
  if(active&&(peak>.015||(ctx.temp||20)>100))this.ensureDiagnosticAudio();if(!this.diagnosticNodes)return;
  const a=this.context,t=a.currentTime,speed=clamp(Math.abs(ctx.speed||0),0,70),load=clamp(ctx.load||0),brake=clamp(ctx.brake||0),lateral=clamp(Math.abs(ctx.lateral||0)/10),temp=clamp(((ctx.temp||20)-88)/45);
  const targets={
   bearing:active?clamp(levels.bearing)*(0.007+speed*.00055)*(0.65+lateral*.5):0,
   charging:active?clamp(levels.charging)*(0.005+load*.016):0,
   cooling:active?Math.max(clamp(levels.cooling)*.012,temp*.013):0,
   clutch:active?clamp(levels.clutch)*load*(0.005+speed*.00025):0,
   brakes:active?clamp(levels.brakes)*brake*(0.008+speed*.00045):0
  };
  const n=this.diagnosticNodes;
  n.bearing.oscillator.frequency.setTargetAtTime(52+speed*3.2,t,.14);
  n.charging.oscillator.frequency.setTargetAtTime(330+speed*5+load*220,t,.10);
  n.cooling.oscillator.frequency.setTargetAtTime(78+temp*70,t,.25);
  n.clutch.oscillator.frequency.setTargetAtTime(130+speed*6+load*90,t,.09);
  n.brakes.oscillator.frequency.setTargetAtTime(620+speed*15,t,.06);
  for(const [key,value] of Object.entries(targets)){n[key].gain.gain.setTargetAtTime(value,t,key==='cooling'?.25:.1);this.diagnosticLevels[key]=value;}
 };
 AudioEngine.prototype.diagnosticSnapshot=function(){return {nodes:this.diagnosticNodes?Object.keys(this.diagnosticNodes).length*2:0,levels:{...(this.diagnosticLevels||{})}};};
 AudioEngine.prototype.diagnosticEvent=function(name,severity=.5){if(!this.context||!this.enabled)return;const s=clamp(severity),eventId=name==='bearing'?'bearing-event':name==='cooling'?'cooling-event':name;this.provenance?.noteEvent(eventId);if(name==='starter')this.tone(110,58,.36,'sawtooth',.04+s*.08);else if(name==='bearing')this.tone(90,65,.22,'sine',.025+s*.04);else if(name==='cooling')this.tone(190,85,.32,'triangle',.03+s*.05);};
}

/* DIAGNOSTIC_AUDIO_END */
installDiagnosticAudio(AudioEngine);
root.RebornAudio=AudioEngine;
})(globalThis);

