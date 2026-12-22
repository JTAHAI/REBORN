(function(root,factory){
  'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RebornAudioLifecycle=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
  'use strict';
  const CONTRACT_SCHEMA='reborn-audio-lifecycle-contract-v1',RUNTIME='0.65.0-full-map-p068',PASS=59,BUILD=68;
  const DEFAULT_CONTRACT=Object.freeze({"schema":"reborn-audio-lifecycle-contract-v1","runtime":"0.65.0-full-map-p068","pass":59,"build":68,"states":["locked","starting","running","muted","suspended","interrupted","unavailable","failed"],"audibleAppStates":["play","replay","inspect"],"policy":{"contextCreationRequiresUserGesture":true,"oneContextPerPage":true,"automaticNetworkAudio":false,"hiddenAction":"suspend","pageHideAction":"suspend","bfcacheRestore":"resume-if-unlocked-enabled-visible","mutedContextMayRemainAllocated":true,"disabledAudioNeverBlocksGameplay":true,"failureIsNonFatal":true,"maxConsecutiveRecoveryAttempts":3,"gainRampSeconds":0.08,"visibilityRampSeconds":0.04,"stateHistoryLimit":32,"resumeOnlyAfterPriorUnlock":true},"acceptance":{"startIsIdempotent":true,"duplicateNodeGraphsRejected":true,"hiddenPageSuspends":true,"visiblePageDoesNotAutoplayBeforeUnlock":true,"muteUsesGainRamp":true,"interruptionCanRecoverFromLaterGesture":true,"pageLifecycleDoesNotCreateSecondContext":true,"contextFailureRecorded":true,"physicalSpeakerHeadphoneApproval":"pending"}});
  const clone=v=>v==null?v:JSON.parse(JSON.stringify(v)),fail=m=>{throw new Error(m);},clean=v=>String(v||'').slice(0,120);
  function validateContract(raw){
    const c=raw&&typeof raw==='object'?clone(raw):fail('Audio lifecycle contract is missing.');
    if(c.schema!==CONTRACT_SCHEMA||c.runtime!==RUNTIME||c.pass!==PASS||c.build!==BUILD)fail('Audio lifecycle contract differs from Build 068.');
    if(c.policy?.contextCreationRequiresUserGesture!==true||c.policy?.oneContextPerPage!==true||c.policy?.failureIsNonFatal!==true)fail('Audio lifecycle safety policy is incomplete.');
    if(c.policy?.automaticNetworkAudio!==false||c.acceptance?.duplicateNodeGraphsRejected!==true)fail('Audio lifecycle architecture differs.');
    return c;
  }
  function createCoordinator(adapter={},contract=DEFAULT_CONTRACT){
    const c=validateContract(contract),history=[];let enabled=true,visible=true,unlocked=false,appState='menu',state='locked',pending=null,attempts=0,failures=0,contextEpoch=0,lastReason='initial',lastContextState='not-created';
    const push=(next,reason)=>{state=next;lastReason=clean(reason);history.unshift({state:next,reason:lastReason,at:Date.now()});history.splice(c.policy.stateHistoryLimit);return snapshot();};
    const contextState=()=>clean(adapter.state?.()||lastContextState||'unknown');
    const audible=()=>enabled&&visible&&unlocked&&c.audibleAppStates.includes(appState);
    async function setGain(value,reason){try{await adapter.setAudible?.(Math.max(0,Math.min(1,Number(value)||0)),c.policy.gainRampSeconds,reason);}catch(error){noteFailure(error,'gain');}}
    function noteFailure(error,reason='failure'){failures++;lastReason=clean(error?.message||error||reason);push(adapter.available?.()===false?'unavailable':'failed',reason);return snapshot();}
    async function suspend(reason='suspend'){await setGain(0,reason);try{if(adapter.hasContext?.())await adapter.suspend?.(reason);lastContextState=contextState();push(lastContextState==='interrupted'?'interrupted':'suspended',reason);}catch(error){noteFailure(error,reason);}return snapshot();}
    async function ensure(reason='ensure'){
      if(!enabled)return push('muted',reason+'-disabled');if(!visible)return suspend(reason+'-hidden');if(!unlocked)return push('locked',reason+'-locked');
      if(pending)return pending;pending=(async()=>{try{push('starting',reason);const before=!!adapter.hasContext?.();await adapter.ensure?.(reason);const after=!!adapter.hasContext?.();if(!before&&after)contextEpoch++;lastContextState=contextState();attempts=0;await setGain(audible()?1:0,reason);return push(audible()?'running':'muted',reason);}catch(error){attempts++;noteFailure(error,reason);return snapshot();}finally{pending=null;}})();return pending;
    }
    async function reconcile(reason='reconcile'){
      if(!enabled){await setGain(0,reason);return push(adapter.hasContext?.()?'muted':'locked',reason);}
      if(!visible)return suspend(reason);
      if(!unlocked)return push('locked',reason);
      const cs=contextState();if(cs==='interrupted')return push('interrupted',reason);
      if(audible())return ensure(reason);
      await setGain(0,reason);return push(adapter.hasContext?.()?'muted':'locked',reason);
    }
    async function gesture(reason='user-gesture'){unlocked=true;if(state==='interrupted'||state==='failed')attempts=Math.min(attempts,c.policy.maxConsecutiveRecoveryAttempts-1);return reconcile(reason);}
    async function recover(reason='explicit-recovery',gestureAllowed=false){if(gestureAllowed)unlocked=true;if(!unlocked)return push('locked',reason);if(attempts>=c.policy.maxConsecutiveRecoveryAttempts)return push('failed','recovery-limit');return ensure(reason);}
    function contextChanged(next){lastContextState=clean(next);if(next==='interrupted')push('interrupted','context-statechange');else if(next==='closed')push('unavailable','context-closed');else if(next==='running'&&audible())push('running','context-statechange');else if(next==='suspended')push('suspended','context-statechange');return snapshot();}
    function snapshot(){return {schema:'reborn-audio-lifecycle-runtime-v1',runtime:RUNTIME,pass:PASS,build:BUILD,state,enabled,visible,unlocked,appState,audible:audible(),contextState:contextState(),contextEpoch,attempts,failures,pending:!!pending,lastReason,history:clone(history)};}
    return Object.freeze({
      gesture,setEnabled(value){enabled=!!value;return reconcile('enabled-change');},setVisible(value){visible=!!value;return reconcile(visible?'visible':'hidden');},setAppState(value){appState=clean(value)||'menu';return reconcile('app-state');},
      pageHide(persisted=false){visible=false;return suspend(persisted?'pagehide-bfcache':'pagehide');},pageShow(persisted=false){visible=true;return reconcile(persisted?'pageshow-bfcache':'pageshow');},
      suspend,recover,contextChanged,noteFailure,snapshot,get contract(){return clone(c);}
    });
  }
  async function loadContract(url='contracts/audio-lifecycle-contract.json'){const response=await fetch(url,{cache:'no-store'});if(!response.ok)fail('Audio lifecycle contract returned HTTP '+response.status+'.');return validateContract(await response.json());}
  return Object.freeze({CONTRACT_SCHEMA,RUNTIME,PASS,BUILD,DEFAULT_CONTRACT,validateContract,createCoordinator,loadContract});
});
