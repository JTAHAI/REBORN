(()=>{
'use strict';
const VERSION='audio-lab-p037';
const d=document;
let ctx=null,lastReport=null,toneCount=0;
function $(id){return d.getElementById(id)}
function snap(){try{return window.REBORN?.snapshot?.()||{}}catch{return {}}}
function storageSettings(){try{const raw=localStorage.getItem('995.reborn.save.v1');return raw?JSON.parse(raw).settings||{}:{}}catch{return {unreadable:true}}}
function audioState(){return {
 supported:!!(window.AudioContext||window.webkitAudioContext),
 contextState:ctx?.state||'not-created',
 sampleRate:ctx?.sampleRate||null,
 baseLatency:ctx?.baseLatency||null,
 outputLatency:ctx?.outputLatency||null,
 visibility:d.visibilityState,
 userActivation:navigator.userActivation?{active:navigator.userActivation.isActive,hasBeenActive:navigator.userActivation.hasBeenActive}:null,
 toneChecks:toneCount
};}
function report(){const s=snap(),settings=storageSettings();return {tool:'99½ REBORN Audio Lab',version:VERSION,createdAt:new Date().toISOString(),location:location.href,userAgent:navigator.userAgent,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio||1},game:{version:window.REBORN?.version||null,appState:s.appState,errors:s.errors||[],performance:s.performance||{},graphics:s.graphics||{},car:s.car?{speed:s.car.speed}:null},settings:{sound:settings.sound,music:settings.music,diagnosticAudio:settings.diagnosticAudio,replayAudio:settings.replayAudio},audio:audioState(),notes:'Local-only report. No telemetry or network upload.'};}
function css(){if($('audio-lab-style'))return;const st=d.createElement('style');st.id='audio-lab-style';st.textContent=`
#audio-lab-button{position:fixed;right:calc(1rem + env(safe-area-inset-right));bottom:calc(10.2rem + env(safe-area-inset-bottom));z-index:45;border:1px solid rgba(255,255,255,.28);background:rgba(12,17,20,.82);color:#f8e3a0;border-radius:999px;padding:.55rem .72rem;font:800 11px/1 system-ui,sans-serif;letter-spacing:.08em;backdrop-filter:blur(10px)}
#audio-lab-panel{position:fixed;inset:auto calc(1rem + env(safe-area-inset-right)) calc(1rem + env(safe-area-inset-bottom)) auto;width:min(25rem,calc(100vw - 2rem));max-height:min(75vh,44rem);overflow:auto;z-index:80;background:linear-gradient(160deg,rgba(10,15,18,.96),rgba(26,20,12,.95));border:1px solid rgba(248,227,160,.28);border-radius:1rem;box-shadow:0 1.5rem 4rem rgba(0,0,0,.55);color:#f7f0db;padding:1rem;font:14px/1.45 system-ui,sans-serif}
#audio-lab-panel[hidden]{display:none}#audio-lab-panel h2{margin:.1rem 0 .6rem;color:#f8e3a0}#audio-lab-panel pre{white-space:pre-wrap;background:rgba(0,0,0,.32);border:1px solid rgba(255,255,255,.12);border-radius:.7rem;padding:.7rem;font-size:12px;max-height:18rem;overflow:auto}#audio-lab-panel button{margin:.25rem .25rem .25rem 0;border:1px solid rgba(255,255,255,.22);background:#f8e3a0;color:#15100a;border-radius:.55rem;padding:.55rem .7rem;font-weight:800}#audio-lab-panel button.secondary{background:rgba(255,255,255,.08);color:#f7f0db}#audio-lab-panel .bad{color:#ffb4a8}#audio-lab-panel .good{color:#aef0c1}@media(max-width:760px){#audio-lab-button{bottom:calc(13.5rem + env(safe-area-inset-bottom));right:calc(.6rem + env(safe-area-inset-right))}#audio-lab-panel{inset:auto .5rem .5rem .5rem;width:auto;max-height:70vh}}`;
d.head.appendChild(st)}
async function prime(){if(!(window.AudioContext||window.webkitAudioContext))return false;if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();await ctx.resume();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=440;gain.gain.value=.022;osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.09);toneCount++;return true;}
function render(){css();let btn=$('audio-lab-button');if(!btn){btn=d.createElement('button');btn.id='audio-lab-button';btn.type='button';btn.textContent='AUDIO';btn.title='Open Audio Lab (Ctrl+Alt+O)';d.body.appendChild(btn);btn.addEventListener('click',toggle)}let panel=$('audio-lab-panel');if(!panel){panel=d.createElement('section');panel.id='audio-lab-panel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Audio Lab');d.body.appendChild(panel)}lastReport=report();const a=lastReport.audio,settings=lastReport.settings;panel.innerHTML=`<h2>Audio Lab</h2><p>Local audio diagnostics. No upload.</p><p class="${a.supported?'good':'bad'}">Web Audio: ${a.supported?'available':'unavailable'} · context: ${a.contextState}</p><p>Sound setting: ${settings.sound ?? 'unknown'} · Diagnostic audio: ${settings.diagnosticAudio ?? 'unknown'} · Replay audio: ${settings.replayAudio ?? 'unknown'}</p><pre>${JSON.stringify(lastReport,null,2)}</pre><button id="audio-prime" type="button">Prime tiny tone check</button><button id="audio-copy" class="secondary" type="button">Copy JSON</button><button id="audio-download" class="secondary" type="button">Download JSON</button><button id="audio-close" class="secondary" type="button">Close</button>`;
$('audio-prime').onclick=async()=>{try{await prime()}catch(e){console.warn(e)}render();$('audio-lab-panel').hidden=false};$('audio-copy').onclick=async()=>navigator.clipboard?.writeText(JSON.stringify(report(),null,2));$('audio-download').onclick=()=>{const blob=new Blob([JSON.stringify(report(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=d.createElement('a');a.href=url;a.download='reborn-audio-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)};$('audio-close').onclick=()=>panel.hidden=true;}
function toggle(){render();const p=$('audio-lab-panel');p.hidden=!p.hidden}
window.addEventListener('keydown',e=>{if(RebornRuntimeIntegrity.isDiagnosticShortcut(e,'KeyO')){e.preventDefault();e.stopImmediatePropagation();toggle();}});
window.addEventListener('reborn-audio-lab-report',e=>{e.detail.report=report()});
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',render,{once:true});else render();
})();
