(function(root){'use strict';
const RUNTIME='0.65.0-full-map-p068',PASS=59,BUILD=68;
const ORDER=Object.freeze(["core-simulation.js","story-runtime.js","world-scene.js","vehicle-runtime.js","scene-dressing.js","reflection-capture.js","renderer-runtime.js","input-runtime.js","audio-runtime.js","game-runtime.js"]);
const EXPORTS=Object.freeze({
 'core-simulation.js':()=>!!root.RebornCore,
 'story-runtime.js':()=>!!root.RebornStory,
 'world-scene.js':()=>!!root.RebornRenderer,
 'vehicle-runtime.js':()=>!!root.RebornVehicle,
 'scene-dressing.js':()=>!!root.RebornArt,
 'reflection-capture.js':()=>!!root.RebornReflections,
 'renderer-runtime.js':()=>!!root.RebornRenderer?.Graphics,
 'input-runtime.js':()=>!!root.RebornInput,
 'audio-runtime.js':()=>!!root.RebornAudio,
 'game-runtime.js':()=>!!root.REBORN&&!!root.REBORN_RUNTIME_INTEGRITY
});
function snapshot(){const loaded={};for(const name of ORDER)loaded[name]=!!EXPORTS[name]?.();return {schema:'reborn-source-boundaries-runtime-v1',runtime:RUNTIME,pass:PASS,build:BUILD,order:[...ORDER],loaded,allLoaded:Object.values(loaded).every(Boolean),inlineRuntimeScripts:document.querySelectorAll('script:not([src])').length};}
root.RebornSourceBoundaries=Object.freeze({RUNTIME,PASS,BUILD,ORDER,snapshot});
root.REBORN_SOURCE_BOUNDARIES=Object.freeze({snapshot});
})(globalThis);
