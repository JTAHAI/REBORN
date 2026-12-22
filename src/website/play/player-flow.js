(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.RebornPlayerFlow=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-player-flow-contract-v1';
  const RUNTIME='0.65.0-full-map-p068';
  const PASS=59;
  const BUILD=68;
  const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
  const fail=message=>{throw new Error(message);};
  const clean=(value,max=120)=>String(value??'').trim().slice(0,max);
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Player-flow contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA)fail('Unsupported player-flow contract schema.');
    if(c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Player-flow contract differs from Build 068.');
    if(!Array.isArray(c.states)||!c.states.includes('menu')||!c.states.includes('play')||!c.states.includes('error'))fail('Player-flow state inventory is incomplete.');
    if(new Set(c.states).size!==c.states.length)fail('Player-flow states must be unique.');
    if(!Array.isArray(c.entryPoints)||new Set(c.entryPoints.map(item=>item.id)).size!==c.entryPoints.length)fail('Player entry points must be unique.');
    if(!Array.isArray(c.transitions)||!c.transitions.length)fail('Player-flow transition inventory is missing.');
    const states=new Set(c.states);
    for(const item of c.entryPoints){
      if(!item?.id||!item?.elementId||!Array.isArray(item.from)||!item.from.length)fail('Player entry point is incomplete.');
      if(item.to&&!states.has(item.to)&&!c.overlays?.includes(item.to))fail('Player entry point targets an unknown state or overlay.');
      if(item.from.some(state=>!states.has(state)))fail('Player entry point starts from an unknown state.');
    }
    for(const item of c.transitions){
      if(item.from!=='*'&&!states.has(item.from)||!states.has(item.to)||!Array.isArray(item.triggers)||!item.triggers.length)fail('Player-flow transition is invalid.');
    }
    const first=c.firstRun||{};
    if(first.version!==1||!first.controlChoices?.includes('keyboard')||!first.controlChoices?.includes('controller')||!first.controlChoices?.includes('touch'))fail('First-drive control choices are incomplete.');
    if(!first.assistPresets?.includes('classic')||!first.assistPresets?.includes('comfort')||!first.assistPresets?.includes('minimal'))fail('First-drive assist presets are incomplete.');
    if(first.neverRequiresAccount!==true||first.neverRequiresNetwork!==true||first.canBeReopened!==true)fail('First-drive setup must remain optional, local and reopenable.');
    if(c.ordinaryMenu?.diagnosticsHiddenByDefault!==true||c.ordinaryMenu?.contentRemoved!==false)fail('Ordinary-menu policy differs.');
    return c;
  }
  function transitionMatch(contract,from,to,trigger=''){
    const c=validateContract(contract),source=clean(from,40),target=clean(to,40),cause=clean(trigger,80);
    return c.transitions.find(item=>(item.from===source||item.from==='*')&&item.to===target&&(!cause||item.triggers.includes(cause)))||null;
  }
  function isTransitionAllowed(contract,from,to,trigger=''){return !!transitionMatch(contract,from,to,trigger);}
  function createLedger(contract,initialState='menu'){
    const c=validateContract(contract);if(!c.states.includes(initialState))fail('Initial player-flow state is unknown.');
    const records=[];let current=initialState,unknown=0,sequence=0;
    return Object.freeze({
      record(to,trigger='observed',detail={}){
        const target=clean(to,40);if(target===current)return {ok:true,duplicate:true,from:current,to:target};
        const match=transitionMatch(c,current,target,trigger)||transitionMatch(c,current,target,'');
        const entry={schema:'reborn-player-flow-transition-v1',sequence:++sequence,from:current,to:target,trigger:clean(trigger,80)||'observed',known:!!match,at:Date.now(),detail:clone(detail||{})};
        records.push(entry);if(records.length>250)records.shift();if(!match)unknown++;current=target;return {ok:!!match,...entry};
      },
      snapshot:()=>({schema:'reborn-player-flow-ledger-v1',runtime:c.runtime,current,unknown,count:records.length,records:clone(records)}),
      current:()=>current
    });
  }
  function sanitizeOnboarding(raw={},contract){
    const c=validateContract(contract),first=c.firstRun,input=raw&&typeof raw==='object'?raw:{};
    const preferredInput=first.controlChoices.includes(input.preferredInput)?input.preferredInput:'keyboard';
    const assistPreset=first.assistPresets.includes(input.assistPreset)?input.assistPreset:'classic';
    const startChoice=first.startChoices.includes(input.startChoice)?input.startChoice:'buttercup-drive';
    return {schema:'reborn-first-drive-choice-v1',version:first.version,preferredInput,assistPreset,startChoice};
  }
  function presetSettings(name,base={}){
    const preset=['classic','comfort','minimal'].includes(name)?name:'classic',value={...base,assistPreset:preset,firstRunVersion:1};
    if(preset==='comfort')Object.assign(value,{controlHints:true,hudStyle:'full',highContrast:false,reducedMotion:true,textScale:1.1,dialogueMode:'pause'});
    else if(preset==='minimal')Object.assign(value,{controlHints:false,hudStyle:'minimal',highContrast:false,reducedMotion:false,textScale:1,dialogueMode:'live'});
    else Object.assign(value,{controlHints:true,hudStyle:'full',highContrast:false,textScale:1,dialogueMode:'live'});
    return value;
  }
  function shouldAutoOpen({hadSave=false,storageAvailable=false,audit=false,firstRunVersion=0}={}){
    return !hadSave&&storageAvailable&&!audit&&Number(firstRunVersion||0)<1;
  }
  function installBrowser(contract){
    if(typeof document==='undefined')return null;
    const c=validateContract(contract),bridge=root.REBORN_PLAYER_FLOW_BRIDGE;
    if(!bridge||typeof bridge.snapshot!=='function'||typeof bridge.action!=='function')fail('Player-flow runtime bridge is unavailable.');
    let snap=bridge.snapshot(),ledger=createLedger(c,c.states.includes(snap.state)?snap.state:'menu'),lastState=ledger.current(),ready=false,dialog=null,flowMenu=null;
    const emit=()=>root.dispatchEvent(new CustomEvent('reborn-player-flow-updated',{detail:snapshot()}));
    function recordObserved(trigger='observed',detail={}){
      const next=document.body.dataset.state||bridge.snapshot().state||'menu';
      if(next===lastState)return;
      ledger.record(next,trigger,detail);lastState=next;refresh();emit();
    }
    root.addEventListener('reborn-state-transition',event=>{const detail=event.detail||{};if(detail.to&&detail.to!==lastState){ledger.record(detail.to,detail.trigger||'runtime',detail);lastState=detail.to;refresh();emit();}});
    new MutationObserver(()=>recordObserved('observed')).observe(document.body,{attributes:true,attributeFilter:['data-state']});
    function style(){
      if(document.getElementById('player-flow-style'))return;
      const node=document.createElement('style');node.id='player-flow-style';node.textContent=`
#player-flow-menu{display:grid;gap:10px;margin:9px 0 4px;min-width:0}.player-flow-actions{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr) minmax(0,.8fr);gap:8px;min-width:0}.player-flow-actions button{min-width:0;white-space:normal;min-height:44px}.player-flow-secondary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.player-flow-secondary button{margin:0!important;max-width:none!important;min-width:0;white-space:normal}.player-flow-more{border:1px solid #9cc6d833;background:#07111bd6;padding:7px 10px;min-width:0}.player-flow-more>summary{cursor:pointer;font-size:10px;letter-spacing:1px;color:#bdd7e9}.player-flow-more[open]>summary{margin-bottom:8px}.player-flow-more .mode-picker{margin-top:6px}.player-flow-resume{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:8px;border:1px solid #8bd5bf66;background:#0c1c24e8;padding:9px 11px}.player-flow-resume[hidden]{display:none}.player-flow-resume p{margin:0;font-size:10px;line-height:1.4;color:#d8edf0}.player-flow-resume strong{display:block;color:#8bd5bf}.player-flow-resume button{min-height:36px;white-space:normal}.player-flow-warning{border-color:#ffb36b88}.player-flow-warning strong{color:#ffbe82}.player-flow-setup{border:1px solid #8db9cd88;background:#07111cf5;color:#e8f5ff;max-width:min(700px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;padding:0;box-shadow:0 22px 80px #000d}.player-flow-setup::backdrop{background:#01060dd9}.player-flow-setup form{padding:22px;display:grid;gap:18px}.player-flow-setup h2{margin:0;font-size:28px}.player-flow-setup p{margin:0;color:#bad0dd;line-height:1.55}.player-flow-setup fieldset{border:1px solid #8db9cd55;display:grid;gap:8px;padding:12px}.player-flow-setup legend{padding:0 6px;font-weight:700;letter-spacing:.6px}.player-flow-setup label{display:flex;gap:9px;align-items:flex-start;padding:6px}.player-flow-setup small{display:block;color:#9eb6c5}.player-flow-setup footer{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}.player-flow-setup button{min-height:42px}.player-flow-setup .primary{background:#dcb878;color:#101820}.player-flow-setup-status{min-height:1.3em;color:#ffc27f!important}.player-flow-reopen{width:100%;margin-top:8px}.buildtag span{white-space:normal}@media(max-width:740px){.player-flow-actions{grid-template-columns:1fr}.player-flow-secondary{grid-template-columns:1fr 1fr}.player-flow-resume{grid-template-columns:1fr 1fr}.player-flow-resume p{grid-column:1/-1}}@media(max-width:520px){.player-flow-secondary{grid-template-columns:1fr}.player-flow-resume{grid-template-columns:1fr}}`;
      document.head.append(node);
    }
    function buildMenu(){
      const panel=document.querySelector('#intro .launch-panel'),picker=panel?.querySelector('.mode-picker'),launch=panel?.querySelector('.launch-row');if(!panel||!picker||!launch)return;
      flowMenu=document.createElement('section');flowMenu.id='player-flow-menu';flowMenu.setAttribute('aria-label','Start or continue driving');
      const primary=document.createElement('div');primary.className='player-flow-actions';
      const secondary=document.createElement('div');secondary.className='player-flow-secondary';
      const resume=document.createElement('aside');resume.id='player-flow-resume';resume.className='player-flow-resume';resume.hidden=true;resume.innerHTML='<p><strong>SAFE RESUME AVAILABLE</strong><span id="player-flow-resume-copy"></span></p><button id="player-flow-resume-open" type="button" class="primary">REVIEW & RESUME</button><button id="player-flow-resume-discard" type="button" class="secondary">DISCARD</button>';
      const more=document.createElement('details');more.className='player-flow-more';more.innerHTML='<summary>MORE DRIVES & GARAGE OPTIONS</summary>';
      const drive=document.getElementById('drive'),vertical=document.getElementById('vertical-drive'),story=document.getElementById('story-open');
      for(const node of [drive,vertical,story])if(node)primary.append(node);
      for(const id of ['inspect-car','journey-open','intro-help']){const node=document.getElementById(id);if(node)secondary.append(node);}
      more.append(picker);const caption=document.getElementById('input-caption');if(caption)more.append(caption);
      flowMenu.append(resume,primary,secondary,more);panel.insertBefore(flowMenu,panel.querySelector('.launch-row'));
      launch.hidden=true;
      document.getElementById('journey-open')?.replaceChildren(document.createTextNode('JETTA & MEMORIES ↗'));
      document.getElementById('player-flow-resume-open')?.addEventListener('click',()=>bridge.action('resume-checkpoint'));
      document.getElementById('player-flow-resume-discard')?.addEventListener('click',()=>{bridge.action('discard-checkpoint');refresh();});
      const tag=document.querySelector('.buildtag');if(tag)tag.innerHTML='<i></i> PLAYER FLOW CANDIDATE <span>/ 056 · LOCAL-FIRST</span>';
      const settingsBody=document.querySelector('#pause .ux-settings-body');if(settingsBody&&!document.getElementById('player-flow-reopen')){const button=document.createElement('button');button.id='player-flow-reopen';button.type='button';button.className='secondary player-flow-reopen';button.textContent='FIRST-DRIVE SETUP…';button.addEventListener('click',()=>openSetup(false));settingsBody.append(button);}
    }
    function buildDialog(){
      dialog=document.createElement('dialog');dialog.id='player-flow-setup';dialog.className='player-flow-setup';dialog.setAttribute('aria-labelledby','player-flow-setup-title');dialog.innerHTML=`<form method="dialog"><header><div class="eyebrow">LOCAL FIRST · NO ACCOUNT</div><h2 id="player-flow-setup-title">Set up your first drive.</h2><p>Choose how you are driving and how much guidance you want. Everything can be changed later.</p></header><fieldset><legend>1 · Controls</legend><label><input type="radio" name="preferredInput" value="keyboard" checked><span>Keyboard <small>WASD or arrow keys.</small></span></label><label><input type="radio" name="preferredInput" value="controller"><span>Controller <small>Analog steering and triggers.</small></span></label><label><input type="radio" name="preferredInput" value="touch"><span>Touch <small>Landscape steering and pedals.</small></span></label></fieldset><fieldset><legend>2 · Guidance</legend><label><input type="radio" name="assistPreset" value="classic" checked><span>Classic <small>Full HUD and driving hints.</small></span></label><label><input type="radio" name="assistPreset" value="comfort"><span>Comfort <small>Reduced motion, larger text and reading pauses.</small></span></label><label><input type="radio" name="assistPreset" value="minimal"><span>Minimal <small>Quiet HUD with fewer prompts.</small></span></label></fieldset><fieldset><legend>3 · Start with</legend><label><input type="radio" name="startChoice" value="buttercup-drive" checked><span>The Buttercup Drive <small>A guided North Berwick route.</small></span></label><label><input type="radio" name="startChoice" value="free-drive"><span>Free drive <small>No clock. Your hometown roads.</small></span></label><label><input type="radio" name="startChoice" value="story"><span>Story <small>Begin the four-chapter Blackwater arc.</small></span></label><label><input type="radio" name="startChoice" value="garage"><span>Stay in the garage <small>Save these choices without starting.</small></span></label></fieldset><p id="player-flow-setup-status" class="player-flow-setup-status" role="status"></p><footer><button id="player-flow-setup-cancel" type="button" class="secondary">NOT NOW</button><button id="player-flow-setup-go" type="submit" class="primary">SAVE & CONTINUE →</button></footer></form>`;
      document.body.append(dialog);
      dialog.querySelector('#player-flow-setup-cancel').addEventListener('click',()=>dialog.close('cancel'));
      dialog.querySelector('form').addEventListener('submit',event=>{event.preventDefault();const data=new FormData(event.currentTarget),choice=sanitizeOnboarding(Object.fromEntries(data),c);try{const result=bridge.applyOnboarding(choice);if(!result?.ok)throw new Error(result?.error||'The setup could not be saved.');dialog.close('complete');refresh();if(choice.startChoice!=='garage')bridge.action(choice.startChoice);}catch(error){dialog.querySelector('#player-flow-setup-status').textContent=String(error.message||error);}});
    }
    function openSetup(automatic=false){
      if(!dialog)return false;const s=bridge.snapshot(),settings=s.onboarding||{};
      for(const [name,value] of Object.entries({preferredInput:settings.preferredInput||'keyboard',assistPreset:settings.assistPreset||'classic',startChoice:'buttercup-drive'})){const input=dialog.querySelector(`[name="${name}"][value="${value}"]`);if(input)input.checked=true;}
      dialog.dataset.automatic=String(automatic);dialog.querySelector('#player-flow-setup-status').textContent='';dialog.showModal();setTimeout(()=>dialog.querySelector('input:checked')?.focus(),0);return true;
    }
    function refresh(){
      snap=bridge.snapshot();if(flowMenu){const resume=document.getElementById('player-flow-resume'),copy=document.getElementById('player-flow-resume-copy'),r=snap.resume||{};if(resume){resume.hidden=!r.present;resume.classList.toggle('player-flow-warning',r.present&&!r.valid);if(copy)copy.textContent=r.present?(r.valid?`${r.road||'North Berwick'} · ${r.updatedAt||'saved locally'} · opens paused`:`Checkpoint needs review: ${r.error||'integrity validation failed'}`):'';}}
    }
    function snapshot(){return {schema:'reborn-player-flow-runtime-v1',runtime:c.runtime,ready,state:bridge.snapshot(),ledger:ledger.snapshot(),menu:{installed:!!flowMenu,firstRunOpen:!!dialog?.open}};}
    style();buildMenu();buildDialog();refresh();ready=true;emit();
    const current=bridge.snapshot(),audit=!!current.audit;
    if(shouldAutoOpen({hadSave:current.hadSave,storageAvailable:current.storageAvailable,audit,firstRunVersion:current.onboarding?.firstRunVersion||0}))setTimeout(()=>openSetup(true),80);
    return Object.freeze({snapshot,openSetup,refresh,action:id=>bridge.action(id),ledger:()=>ledger.snapshot()});
  }
  async function bootBrowser(){
    if(typeof document==='undefined')return null;
    const response=await fetch('./contracts/player-flow-contract.json?runtime='+encodeURIComponent(RUNTIME),{cache:'no-cache'});if(!response.ok)fail('Player-flow contract could not load: '+response.status);
    return installBrowser(await response.json());
  }
  if(typeof document!=='undefined'){
    let resolveReady,rejectReady;const promise=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
    root.REBORN_PLAYER_FLOW=Object.freeze({version:RUNTIME,ready:()=>promise,snapshot:()=>root.__REBORN_PLAYER_FLOW_RUNTIME__?.snapshot?.()||{schema:'reborn-player-flow-runtime-v1',runtime:RUNTIME,ready:false},openSetup:automatic=>root.__REBORN_PLAYER_FLOW_RUNTIME__?.openSetup?.(!!automatic)||false,action:id=>root.__REBORN_PLAYER_FLOW_RUNTIME__?.action?.(id)||false});
    const start=()=>bootBrowser().then(runtime=>{root.__REBORN_PLAYER_FLOW_RUNTIME__=runtime;resolveReady(runtime.snapshot());}).catch(error=>{console.error('Player-flow setup failed:',error);rejectReady(error);});
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
  }
  return Object.freeze({CONTRACT_SCHEMA,RUNTIME,PASS,BUILD,validateContract,transitionMatch,isTransitionAllowed,createLedger,sanitizeOnboarding,presetSettings,shouldAutoOpen,installBrowser,bootBrowser});
});
