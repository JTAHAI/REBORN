(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornInputCustomization=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-input-customization-contract-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59;
  const BUILD=68;
  const DEFAULT_CONTRACT=Object.freeze({"schema":"reborn-input-customization-contract-v1","runtime":"0.65.0-full-map-p068","pass":59,"build":68,"storage":{"location":"995.reborn.save.v1/settings/inputCustomization","newTopLevelKey":false,"account":false,"network":false},"gamepad":{"presets":["standard","precision","southpaw"],"steeringDeadzone":{"min":0.05,"max":0.3,"default":0.12},"triggerDeadzone":{"min":0,"max":0.25,"default":0.04},"steeringCurves":["linear","soft","precision"],"defaultButtons":{"drift":0,"boost":1,"pulse":2,"transform":3,"camera":8,"pause":9},"buttonRange":[0,15],"connectionAloneQualifiesAcceptance":false},"touch":{"handedness":["left-stick","right-stick"],"scale":{"min":0.8,"max":1.25,"default":1},"opacity":{"min":0.45,"max":1,"default":0.92},"stickDeadzone":{"min":0.05,"max":0.35,"default":0.16},"showLabelsDefault":true,"hapticsDefault":true,"landscapeRequiredWhileDriving":true},"keyboard":{"bindingsChanged":false,"reason":"H03 customizes controller and touch while preserving the established keyboard map and shortcut policy."},"safety":{"pauseAlwaysAvailable":true,"resetToDefaultsAvailable":true,"invalidMappingsSanitized":true,"duplicateCriticalButtonsRejected":true,"controlsRemainLocal":true},"acceptance":{"productionRuntimeConsumesSettings":true,"controllerActivityRequired":true,"touchActivityRequired":true,"physicalControllerEvidence":"pending","physicalTouchEvidence":"pending"}});
  const ACTIONS=Object.freeze(['drift','boost','pulse','transform','camera','pause']);
  const DEFAULT_BUTTONS=Object.freeze({drift:0,boost:1,pulse:2,transform:3,camera:8,pause:9});
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number(value)||0));
  const fail=message=>{throw new Error(message);};
  const defaults=()=>({schema:'reborn-input-customization-state-v1',version:1,gamepad:{preset:'standard',steeringAxis:0,steeringDeadzone:.12,triggerDeadzone:.04,steeringCurve:'linear',invertSteering:false,buttons:{...DEFAULT_BUTTONS}},touch:{handedness:'left-stick',scale:1,opacity:.92,stickDeadzone:.16,showLabels:true,haptics:true}});
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Input customization contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported input customization contract schema.');
    if(c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Input customization contract differs from Build 068.');
    if(!c.gamepad?.presets?.includes('standard')||!c.gamepad.presets.includes('precision')||!c.gamepad.presets.includes('southpaw'))fail('Gamepad presets are incomplete.');
    if(!c.touch?.handedness?.includes('left-stick')||!c.touch.handedness.includes('right-stick'))fail('Touch handedness options are incomplete.');
    if(c.keyboard?.bindingsChanged!==false||c.safety?.pauseAlwaysAvailable!==true||c.safety?.invalidMappingsSanitized!==true||c.safety?.duplicateCriticalButtonsRejected!==true)fail('Input safety contract differs.');
    return c;
  }
  function sanitizeButtons(raw){
    const source=raw&&typeof raw==='object'?raw:{},out={};
    for(const action of ACTIONS){const value=Math.floor(Number(source[action]));out[action]=Number.isInteger(value)&&value>=0&&value<=15?value:DEFAULT_BUTTONS[action];}
    const seen=new Set();
    for(const action of ACTIONS){if(seen.has(out[action]))out[action]=DEFAULT_BUTTONS[action];seen.add(out[action]);}
    if(new Set(Object.values(out)).size!==ACTIONS.length)return {...DEFAULT_BUTTONS};
    return out;
  }
  function sanitize(raw){
    const input=raw&&typeof raw==='object'?raw:{},base=defaults(),gamepad=input.gamepad&&typeof input.gamepad==='object'?input.gamepad:{},touch=input.touch&&typeof input.touch==='object'?input.touch:{};
    const preset=['standard','precision','southpaw'].includes(gamepad.preset)?gamepad.preset:'standard';
    let steeringAxis=Math.floor(Number(gamepad.steeringAxis));if(![0,2].includes(steeringAxis))steeringAxis=preset==='southpaw'?2:0;
    const steeringCurve=['linear','soft','precision'].includes(gamepad.steeringCurve)?gamepad.steeringCurve:(preset==='precision'?'precision':'linear');
    return {schema:base.schema,version:1,gamepad:{preset,steeringAxis,steeringDeadzone:clamp(gamepad.steeringDeadzone??base.gamepad.steeringDeadzone,.05,.30),triggerDeadzone:clamp(gamepad.triggerDeadzone??base.gamepad.triggerDeadzone,0,.25),steeringCurve,invertSteering:gamepad.invertSteering===true,buttons:sanitizeButtons(gamepad.buttons)},touch:{handedness:touch.handedness==='right-stick'?'right-stick':'left-stick',scale:clamp(touch.scale??base.touch.scale,.8,1.25),opacity:clamp(touch.opacity??base.touch.opacity,.45,1),stickDeadzone:clamp(touch.stickDeadzone??base.touch.stickDeadzone,.05,.35),showLabels:touch.showLabels!==false,haptics:touch.haptics!==false}};
  }
  function curveAxis(value,deadzone=.12,curve='linear'){
    const sign=Math.sign(Number(value)||0),magnitude=Math.abs(Number(value)||0),dead=clamp(deadzone,0,.95);if(magnitude<=dead)return 0;
    let normalized=(magnitude-dead)/(1-dead);
    if(curve==='soft')normalized=Math.sqrt(normalized);
    else if(curve==='precision')normalized=normalized*normalized;
    return sign*clamp(normalized,0,1);
  }
  function trigger(value,deadzone=.04){const amount=clamp(value,0,1),dead=clamp(deadzone,0,.95);return amount<=dead?0:(amount-dead)/(1-dead);}
  function sampleGamepad(pad,raw,lastButtons=[]){
    const settings=sanitize(raw),g=settings.gamepad,axis=(pad?.axes?.[g.steeringAxis]||0)*(g.invertSteering?-1:1),buttons=Array.from(pad?.buttons||[]),pressed=buttons.map(button=>!!button?.pressed),actions=[];
    for(const action of ACTIONS){const index=g.buttons[action];if(pressed[index]&&!lastButtons[index])actions.push(action);}
    return {steer:curveAxis(axis,g.steeringDeadzone,g.steeringCurve),throttle:trigger(buttons[7]?.value||0,g.triggerDeadzone),brake:trigger(buttons[6]?.value||0,g.triggerDeadzone),handbrake:!!buttons[g.buttons.drift]?.pressed,boost:!!buttons[g.buttons.boost]?.pressed,actions,pressed,settings};
  }
  function withPreset(raw,preset){const settings=sanitize(raw),id=['standard','precision','southpaw'].includes(preset)?preset:'standard';settings.gamepad.preset=id;if(id==='precision'){settings.gamepad.steeringAxis=0;settings.gamepad.steeringDeadzone=.16;settings.gamepad.steeringCurve='precision';settings.gamepad.invertSteering=false;}else if(id==='southpaw'){settings.gamepad.steeringAxis=2;settings.gamepad.steeringDeadzone=.12;settings.gamepad.steeringCurve='linear';settings.gamepad.invertSteering=false;}else{settings.gamepad.steeringAxis=0;settings.gamepad.steeringDeadzone=.12;settings.gamepad.steeringCurve='linear';settings.gamepad.invertSteering=false;}return sanitize(settings);}
  function shapeTouchAxis(value,raw){const settings=sanitize(raw);return curveAxis(value,settings.touch.stickDeadzone,'linear');}
  function applyTouchLayout(raw,documentRef=root?.document){
    const settings=sanitize(raw),body=documentRef?.body,controls=documentRef?.getElementById?.('touch-controls');if(!body||!controls)return settings;
    body.dataset.touchHandedness=settings.touch.handedness;body.dataset.touchLabels=String(settings.touch.showLabels);controls.style.setProperty('--touch-control-scale',String(settings.touch.scale));controls.style.setProperty('--touch-control-opacity',String(settings.touch.opacity));return settings;
  }
  function describe(raw){const s=sanitize(raw);return `${s.gamepad.preset} pad · ${Math.round(s.gamepad.steeringDeadzone*100)}% steer deadzone · ${s.touch.handedness.replace('-',' ')} · ${Math.round(s.touch.scale*100)}% touch size`;}
  return Object.freeze({DEFAULT_CONTRACT,CONTRACT_SCHEMA,RUNTIME,PASS,BUILD,ACTIONS,DEFAULT_BUTTONS,defaults,validateContract,sanitize,sanitizeButtons,curveAxis,trigger,sampleGamepad,withPreset,shapeTouchAxis,applyTouchLayout,describe});
});
