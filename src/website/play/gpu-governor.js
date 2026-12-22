/* Hero-safe GPU Governor inherited from Pass 38 and retained through Pass 42 / Build 054. No upload endpoint. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),bytes=n=>n?Math.round(n/104857.6)/10+' MB':'0 MB';
 const TOOL_IDS=[
  'input-lab-open','gpu-governor-open','visual-upgrade-open','photo-mode-button','audio-lab-button',
  'perf-lab-pill','thermal-governor-button','frame-pacer-button','render-opt-button',
  'battery-governor-open','memory-governor-open'
 ];
 const TOOL_HINTS={
  'input-lab-open':'Input Lab · Ctrl+Alt+I','gpu-governor-open':'GPU Governor · F8','visual-upgrade-open':'Visual report · Ctrl+Alt+U',
  'photo-mode-button':'Photo Mode · K','audio-lab-button':'Audio Lab · Ctrl+Alt+O','perf-lab-pill':'Performance Lab · Ctrl+Alt+P',
  'thermal-governor-button':'Thermal Governor · Ctrl+Alt+H','frame-pacer-button':'Frame Pacer · Ctrl+Alt+L',
  'render-opt-button':'Render Optimizer · Ctrl+Alt+Y','battery-governor-open':'Battery Governor · Ctrl+Alt+B',
  'memory-governor-open':'Memory Governor · Ctrl+Alt+M'
 };
 function snap(){try{return window.REBORN?.snapshot?.()||{};}catch{return {};}}
 function report(){const s=snap(),r=s.release||{},g=s.graphics||{},a=g.frameAccounting||r.frameAccounting||null,e=g.resourceEstimate||r.resourceEstimate||null,rec=g.graphicsRecovery||r.graphicsRecovery||null,d=r.governorDecision||null;return {kind:'REBORN_GPU_GOVERNOR_REPORT',schema:'reborn-gpu-diagnostics-v2',version:window.REBORN?.version||'unknown',generatedAt:new Date().toISOString(),appState:s.appState,renderer:s.renderer,fps:s.fps,renderTier:s.renderTier,resolutionScale:s.resolutionScale,canvasPixels:s.canvasPixels,governorDecision:d,governorPolicy:g.governorPolicy||'unified-governor-arbiter-v1',gpuMode:r.gpuMode,gpuTarget:r.gpuTarget,gpuScore:r.gpuScore,gpuCooldownFrames:r.gpuCooldownFrames,gpuFxDivider:r.gpuFxDivider,gpuDroppedFrames:r.gpuDroppedFrames,gpuTransitions:r.gpuTransitions,protectedVisibility:{ok:g.protectedVisibilityOk,hero:{ok:g.heroIntegrityOk,requiredBatches:g.heroRequiredBatches,renderedBatches:g.heroRenderedBatches,missingBatches:g.heroMissingBatches,requiredInstances:g.heroRequiredInstances,renderedInstances:g.heroRenderedInstances},mission:{ok:g.missionIntegrityOk,requiredBatches:g.missionRequiredBatches,renderedBatches:g.missionRenderedBatches,missingBatches:g.missionMissingBatches,requiredInstances:g.missionRequiredInstances,renderedInstances:g.missionRenderedInstances}},budgets:{materialTier:r.gpuMaterialTier,light:r.gpuLightBudget,batch:r.gpuBatchBudget,draw:r.gpuDrawBudget,protectedDrawFloor:g.gpuDrawBudgetFloor,drawOverage:g.gpuDrawBudgetOverage,status:g.gpuDrawBudgetStatus,passPlan:g.gpuPassPlan,passSkips:g.gpuPassSkips,textureLimit:r.gpuTextureLimit,textureBudgetBytes:r.gpuTextureBudgetBytes,pressure:r.gpuBudgetPressure,misses:r.gpuBudgetMisses},resourceEstimate:e,resourceEstimateNotice:e?.status||r.gpuEstimateStatus||'unavailable',frameAccounting:a,graphicsRecovery:rec,scene:{drawCalls:g.drawCalls,sceneTriangles:g.sceneTriangles??g.triangles,submittedTriangles:a?.totals?.trianglesSubmitted??null,instances:g.instances,activeBatches:r.activeBatches,renderedBatches:r.renderedBatches,batchCulled:r.gpuBatchCulled,batchCulledInstances:r.gpuBatchCulledInstances,drawCallsSaved:r.gpuDrawCallsSaved,visualRange:g.visualRange},signals:{thermalMode:r.thermalMode,memoryMode:r.memoryMode,batteryIdleMode:r.batteryIdleMode,frameCap:r.frameCap,frameMode:r.frameMode},viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},webgl2:s.renderer?.startsWith('WebGL2')||false,userAgent:navigator.userAgent,errors:s.errors||[]};}
 function text(){return JSON.stringify(report(),null,2);}
 function download(){const a=document.createElement('a');a.download='REBORN-gpu-governor-report.json';a.href=URL.createObjectURL(new Blob([text()],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200);}
 function ensure(){
  if($('gpu-governor-panel'))return;
  const style=document.createElement('style');style.id='gpu-governor-style';style.textContent=`
#gpu-governor-panel{position:fixed;left:16px;top:74px;z-index:10020;width:min(430px,calc(100vw - 32px));max-height:calc(100dvh - 96px);overflow:auto;background:rgba(10,14,20,.97);color:#f8f3e7;border:1px solid rgba(255,202,119,.42);border-radius:16px;padding:15px;box-shadow:0 22px 80px #000c;font:13px/1.45 system-ui,sans-serif;backdrop-filter:blur(12px)}
#gpu-governor-panel[hidden]{display:none!important}#gpu-governor-panel h2{margin:.1rem 0 .25rem;font-size:18px}#gpu-governor-panel p{margin:.25rem 0 .8rem;color:#d6c9b4}
#gpu-governor-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:10px 0}#gpu-governor-grid div{padding:9px;border:1px solid #ffffff18;border-radius:10px;background:#ffffff08}#gpu-governor-grid b{display:block;color:#ffd18a;font-size:15px;overflow-wrap:anywhere}#gpu-governor-grid span{font-size:9px;letter-spacing:.09em;text-transform:uppercase;color:#b9c4c5}
#gpu-governor-report{white-space:pre-wrap;max-height:15rem;overflow:auto;background:#0005;border-radius:10px;padding:10px;font:11px/1.35 ui-monospace,Consolas,monospace}
#gpu-governor-panel .actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}#gpu-governor-panel button{border:1px solid #ffd18a66;background:#ffd18a;color:#17130d;border-radius:8px;padding:8px 10px;font-weight:800}#gpu-governor-panel button.secondary{background:#ffffff0d;color:#f8f3e7}
#reborn-tuning-dock{position:fixed;left:205px;top:18px;z-index:10010;font:11px/1.2 system-ui,sans-serif;color:#f8f3e7}#reborn-tuning-dock[hidden]{display:none!important}
#reborn-tuning-toggle{min-height:40px;padding:0 13px;border:1px solid #8fb9be66;border-radius:999px;background:rgba(10,25,31,.90);color:#d9edf0;font:800 10px/1 system-ui,sans-serif;letter-spacing:.14em;box-shadow:0 8px 30px #0008;backdrop-filter:blur(10px)}#reborn-tuning-toggle[aria-expanded=true]{border-color:#ffd18a99;color:#ffdca3;background:rgba(39,27,13,.96)}
#reborn-tuning-menu{position:absolute;left:0;top:50px;width:min(360px,calc(100vw - 32px));max-height:min(620px,calc(100dvh - 82px));overflow:auto;padding:12px;background:rgba(7,15,20,.97);border:1px solid #8fb9be55;border-radius:14px;box-shadow:0 22px 80px #000d;backdrop-filter:blur(14px)}#reborn-tuning-menu[hidden]{display:none!important}
.reborn-tuning-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 2px 10px}.reborn-tuning-head b{font-size:11px;letter-spacing:.12em}.reborn-tuning-head button{width:34px;height:34px;border:1px solid #ffffff28;border-radius:8px;background:#ffffff0b;color:#fff;font-size:19px}
#reborn-tuning-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
#reborn-tuning-buttons>button{position:static!important;inset:auto!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;min-width:0!important;min-height:42px!important;height:auto!important;margin:0!important;padding:9px!important;border:1px solid #8fb9be50!important;border-radius:9px!important;background:#102630!important;color:#dcecee!important;box-shadow:none!important;font:800 10px/1.15 system-ui,sans-serif!important;letter-spacing:.08em!important;opacity:1!important;visibility:visible!important}
#reborn-tuning-buttons>button:hover,#reborn-tuning-buttons>button:focus-visible{border-color:#ffd18a99!important;background:#2d281d!important;color:#ffe0a9!important}#reborn-tuning-buttons>#gpu-governor-open{border-color:#ffd18a99!important;color:#ffe0a9!important}
.reborn-tuning-note{margin:10px 2px 1px;color:#9fb2b5;font-size:9px;line-height:1.5}.reborn-tuning-note strong{color:#ffd18a}
@media(max-width:760px){#gpu-governor-panel{inset:8px;width:auto;max-height:calc(100dvh - 16px)}#gpu-governor-grid{grid-template-columns:repeat(2,1fr)}#reborn-tuning-dock{left:12px;top:64px}#reborn-tuning-menu{top:48px;width:min(366px,calc(100vw - 24px));max-height:calc(100dvh - 122px)}#reborn-tuning-buttons{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-height:520px) and (min-width:600px){#reborn-tuning-menu{width:min(540px,calc(100vw - 230px));max-height:calc(100dvh - 66px)}#reborn-tuning-buttons{grid-template-columns:repeat(3,minmax(0,1fr))}.reborn-tuning-note{margin-top:8px}}
`;document.head.append(style);

  const open=document.createElement('button');open.id='gpu-governor-open';open.type='button';open.textContent='GPU';open.setAttribute('aria-controls','gpu-governor-panel');open.setAttribute('aria-expanded','false');open.title=TOOL_HINTS[open.id];
  const panel=document.createElement('section');panel.id='gpu-governor-panel';panel.hidden=true;panel.setAttribute('aria-label','GPU Governor');panel.innerHTML='<h2>GPU Governor</h2><p>Live protected-visibility, unified-governor, actual pass accounting, estimated allocations and recovery state. Estimates are not driver measurements. This report stays local.</p><div id="gpu-governor-grid"></div><pre id="gpu-governor-report">Preparing…</pre><div class="actions"><button id="gpu-governor-copy" type="button">COPY JSON</button><button id="gpu-governor-download" type="button">DOWNLOAD JSON</button><button id="gpu-governor-close" class="secondary" type="button">CLOSE</button></div>';
  document.body.append(open,panel);

  const dock=document.createElement('div');dock.id='reborn-tuning-dock';dock.hidden=true;dock.innerHTML='<button id="reborn-tuning-toggle" type="button" aria-expanded="false" aria-controls="reborn-tuning-menu">TUNING</button><section id="reborn-tuning-menu" hidden aria-label="Tuning and diagnostics"><div class="reborn-tuning-head"><b>TUNING &amp; DIAGNOSTICS</b><button id="reborn-tuning-close" type="button" aria-label="Close tuning menu">×</button></div><div id="reborn-tuning-buttons"></div><p class="reborn-tuning-note"><strong>Local only.</strong> Reports stay in this browser unless you copy or download them. GPU: <strong>F8</strong>.</p></section>';
  document.body.append(dock);
  const toggle=$('reborn-tuning-toggle'),menu=$('reborn-tuning-menu'),buttons=$('reborn-tuning-buttons');
  function setDock(value){menu.hidden=!value;toggle.setAttribute('aria-expanded',String(value));}
  function collectTools(){for(const id of TOOL_IDS){const b=$(id);if(!b||b.parentElement===buttons)continue;b.title=TOOL_HINTS[id]||b.title||b.textContent.trim();b.setAttribute('data-tuning-tool',id);buttons.append(b);}}
  collectTools();requestAnimationFrame(collectTools);setTimeout(collectTools,0);setTimeout(collectTools,500);
  const toolObserver=new MutationObserver(collectTools);toolObserver.observe(document.body,{childList:true,subtree:true});setTimeout(()=>toolObserver.disconnect(),5000);
  toggle.addEventListener('click',()=>setDock(menu.hidden));$('reborn-tuning-close').addEventListener('click',()=>setDock(false));
  buttons.addEventListener('click',e=>{if(e.target.closest('button'))setTimeout(()=>setDock(false),0);});
  document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!dock.contains(e.target))setDock(false);},{capture:true});

  const gate=$('buttercup-dedication');
  function syncGate(){dock.hidden=gate?!gate.hidden:false;if(dock.hidden)setDock(false);}
  syncGate();if(gate)new MutationObserver(syncGate).observe(gate,{attributes:true,attributeFilter:['hidden']});

  function draw(){const r=report(),webgl=!!r.webgl2,p=r.protectedVisibility||{},a=r.frameAccounting||{},e=r.resourceEstimate||{},rec=r.graphicsRecovery||{},stats=[['Protected',webgl?(p.ok?'PASS':'FAIL'):'N/A'],['Hero',webgl?((p.hero?.renderedBatches??'—')+' / '+(p.hero?.requiredBatches??'—')):'N/A'],['Mission',webgl?((p.mission?.renderedBatches??'—')+' / '+(p.mission?.requiredBatches??'—')):'N/A'],['Mode',r.gpuMode||'—'],['Draws',webgl?((a.totals?.drawCalls??r.scene?.drawCalls??'—')+' / '+(a.planned?.drawBudget??r.budgets?.draw??'—')):'N/A'],['Plan',webgl?(a.matchesPlan===true?'MATCH':a.matchesPlan===false?'MISMATCH':'—'):'N/A'],['Estimate',webgl?(e.status||'—'):'N/A'],['Est. bytes',webgl?bytes(e.bytes?.total):'N/A'],['Recovery',webgl?(rec.state||'—'):'N/A']];$('gpu-governor-grid').innerHTML=stats.map(([k,v])=>'<div><b>'+String(v)+'</b><span>'+k+'</span></div>').join('');$('gpu-governor-report').textContent=JSON.stringify(r,null,2);}
  function setOpen(value){panel.hidden=!value;open.setAttribute('aria-expanded',String(value));if(value){setDock(false);draw();}}
  open.addEventListener('click',()=>setOpen(panel.hidden));$('gpu-governor-close').addEventListener('click',()=>setOpen(false));$('gpu-governor-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(text());}catch{download();}});$('gpu-governor-download').addEventListener('click',download);
  document.addEventListener('keydown',e=>{
   if(e.target?.matches?.('input,textarea,select,[contenteditable=true],dialog *'))return;
   if(e.code==='F8'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopPropagation();setOpen(panel.hidden);return;}
   if(e.code==='Escape'&&!menu.hidden){e.preventDefault();e.stopPropagation();setDock(false);toggle.focus();}
  },true);
  setInterval(()=>{if(!panel.hidden)draw();},700);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ensure,{once:true});else ensure();
 window.REBORN_GPU_GOVERNOR={version:'0.65.0-full-map-p068',report,open:()=>{$('gpu-governor-open')?.click();}};
})();
