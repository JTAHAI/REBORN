from __future__ import annotations

import json
import re
from pathlib import Path

WS = Path(__file__).resolve().parents[1]
ROOT = WS / 'src/website'
PLAY = ROOT / 'play'
HTML = PLAY / 'index.html'

OLD_VERSION = '0.45.0-cadence-controls-p048'
VERSION = '0.46.0-visual-oracle-p049'
OLD_CACHE = 'f39cadence48'
CACHE = 'f40oracle49'
OLD_PREFIX = 'REBORN-PASS-39-CADENCE-CONTROLS'
PREFIX = 'REBORN-PASS-40-VISUAL-ORACLE'
STANDALONE = f'{PREFIX}-Standalone.zip'


def replace_once(text: str, old: str, new: str, label: str) -> str:
    count = text.count(old)
    if count != 1:
        raise RuntimeError(f'{label}: expected exactly one match, found {count}')
    return text.replace(old, new, 1)


html = HTML.read_text(encoding='utf-8')
html = html.replace(OLD_VERSION, VERSION)
html = html.replace(OLD_CACHE, CACHE)
html = html.replace('Playable Build 048 / phase-locked cadence and collision-safe controls,',
                    'Playable Build 049 / independently verified MkIV components and fixed visual captures,')

old_factory_header = """const factoryModel={ready:false,parts:[],roofParts:[]};
const FACTORY_GLB='assets/vehicles/jetta-mkiv/volkswagen-bora-jetta-mk4-2005.cc-by-4.0.glb';
// Match the canonical component node in its ancestry, never a reused material
// leaf. The source GLB contains optional rusty, stance and V6 variants that
// share names such as \"headlight-material\" and must not be rendered together.
const exteriorPath=/(^|\\/)BoraVR6_(body|bumper_F|bumper_R|door_(RL|RR|FL|FR)|roof_plain|trunk|windshield|hood|doorglass_(FL|FR|RL|RR)|headlightframe_(L|R)|taillightframe_(L|R)|taillightglass_(L|R)|mirror_(L|R)|fender_L|fender_R|dno|interior|backlight|headlightglass_(L|R))(?=\\/|$)/;
"""
new_factory_header = """const factoryModel={ready:false,parts:[],roofParts:[],oracleOk:false,oracleError:null,oracleSchema:null,oracleComponentCount:0,oraclePrimitiveCount:0,oracleVertexCount:0,oracleTriangleCount:0,hashVerified:null};
const FACTORY_GLB='assets/vehicles/jetta-mkiv/volkswagen-bora-jetta-mk4-2005.cc-by-4.0.glb';
const FACTORY_ORACLE='assets/vehicles/jetta-mkiv/component-oracle.json';
// Audit captures explicitly request software faces. Normal Canvas gameplay keeps
// the proven procedural fallback and does not pay the imported-shell face cost.
const factoryVisualAuditRequested=globalThis.__REBORN_ENABLE_VISUAL_AUDIT__===true||new URLSearchParams(location.search).get('visual-audit')==='1';
function canonicalFactoryComponent(lineage,componentOrder){return componentOrder.find(id=>lineage.includes(id))||null;}
function hexDigest(buffer){return Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');}
"""
html = replace_once(html, old_factory_header, new_factory_header, 'factory header')

old_add = """function addFactoryPrimitive(name,doc,bin,primitive){
 const position=decodeAccessor(doc,bin,primitive.attributes.POSITION),normal=primitive.attributes.NORMAL!==undefined?decodeAccessor(doc,bin,primitive.attributes.NORMAL):null;
 const index=primitive.indices!==undefined?decodeAccessor(doc,bin,primitive.indices):{data:Float32Array.from({length:position.count},(_,i)=>i),count:position.count};
 const data=[];for(let i=0;i+2<index.count;i+=3)for(const raw of [index.data[i],index.data[i+2],index.data[i+1]]){
  const n=raw|0,p=position.data,nx=normal?normal.data[n*3]:0,ny=normal?normal.data[n*3+1]:0,nz=normal?normal.data[n*3+2]:1;
  // GLB: X lateral, Y longitudinal, Z vertical. Game: X lateral, Y vertical, Z longitudinal.
  data.push(p[n*3],p[n*3+2]-.134,p[n*3+1],nx,nz,ny);
 }
 R.geometries[name]={data:new Float32Array(data),faces:[]};meta[name]={triangles:data.length/18,source:'CC-BY-4.0 GLB'};
}
"""
new_add = """function addFactoryPrimitive(name,doc,bin,primitive){
 const position=decodeAccessor(doc,bin,primitive.attributes.POSITION),normal=primitive.attributes.NORMAL!==undefined?decodeAccessor(doc,bin,primitive.attributes.NORMAL):null;
 const index=primitive.indices!==undefined?decodeAccessor(doc,bin,primitive.indices):{data:Float32Array.from({length:position.count},(_,i)=>i),count:position.count};
 const data=[],faces=[];for(let i=0;i+2<index.count;i+=3){const points=[];for(const raw of [index.data[i],index.data[i+2],index.data[i+1]]){
  const n=raw|0,p=position.data,nx=normal?normal.data[n*3]:0,ny=normal?normal.data[n*3+1]:0,nz=normal?normal.data[n*3+2]:1,point=[p[n*3],p[n*3+2]-.134,p[n*3+1]];
  // GLB: X lateral, Y longitudinal, Z vertical. Game: X lateral, Y vertical, Z longitudinal.
  points.push(point);data.push(...point,nx,nz,ny);
 }if(factoryVisualAuditRequested)faces.push({pts:points,normal:[0,1,0]});}
 R.geometries[name]={data:new Float32Array(data),faces};meta[name]={triangles:data.length/18,vertices:position.count,source:'CC-BY-4.0 GLB'};
 return {vertices:position.count,triangles:Math.floor(index.count/3)};
}
"""
html = replace_once(html, old_add, new_add, 'factory primitive decoder')

html = replace_once(
    html,
    "if(!groups.has(key))groups.set(key,{style:part,names:[],arrays:[],length:0});\n  const group=groups.get(key),geometry=R.geometries[part.name];if(!geometry)continue;\n  group.names.push(part.name);group.arrays.push(geometry.data);group.length+=geometry.data.length;",
    "if(!groups.has(key))groups.set(key,{style:part,names:[],arrays:[],faces:[],length:0});\n  const group=groups.get(key),geometry=R.geometries[part.name];if(!geometry)continue;\n  group.names.push(part.name);group.arrays.push(geometry.data);group.faces.push(...geometry.faces);group.length+=geometry.data.length;",
    'merge face collection',
)
html = replace_once(
    html,
    "R.geometries[name]={data,faces:[]};meta[name]={triangles:data.length/18,source:'CC-BY-4.0 GLB',mergedPrimitives:group.names.length,material:style.mat};",
    "R.geometries[name]={data,faces:group.faces};meta[name]={triangles:data.length/18,source:'CC-BY-4.0 GLB',mergedPrimitives:group.names.length,material:style.mat};",
    'merged software faces',
)

old_loader = re.search(r"async function loadFactoryModel\(\)\{.*?\n\}\nloadFactoryModel\(\);", html, re.S)
if not old_loader:
    raise RuntimeError('factory loader block not found')
new_loader = r"""async function loadFactoryModel(){
 try{
  const [bytes,oracle]=await Promise.all([
   fetch(FACTORY_GLB).then(r=>{if(!r.ok)throw new Error('GLB '+r.status);return r.arrayBuffer();}),
   fetch(FACTORY_ORACLE).then(r=>{if(!r.ok)throw new Error('component oracle '+r.status);return r.json();})
  ]);
  if(oracle?.schema!=='reborn-mkiv-component-oracle-v1')throw new Error('Unsupported component oracle schema');
  if(bytes.byteLength!==oracle.source.bytes)throw new Error('GLB byte length differs from oracle');
  factoryModel.oracleSchema=oracle.schema;
  if(globalThis.crypto?.subtle){const hash=hexDigest(await crypto.subtle.digest('SHA-256',bytes));factoryModel.hashVerified=hash===oracle.source.sha256;if(!factoryModel.hashVerified)throw new Error('GLB SHA-256 differs from oracle');}
  const view=new DataView(bytes);if(view.getUint32(0,true)!==0x46546c67)throw new Error('Invalid GLB');
  let at=12,doc=null,bin=null;while(at<view.byteLength){const length=view.getUint32(at,true),type=view.getUint32(at+4,true),chunk=bytes.slice(at+8,at+8+length);if(type===0x4e4f534a)doc=JSON.parse(new TextDecoder().decode(chunk));if(type===0x004e4942)bin=new DataView(chunk);at+=8+length;}
  if(!doc||!bin)throw new Error('Incomplete GLB');
  const componentOrder=oracle.contract.componentOrder,expected=new Map(oracle.components.map(component=>[component.id,component])),actual=new Map(componentOrder.map(id=>[id,{primitiveCount:0,vertexCount:0,triangleCount:0}]));
  const exclusions=new Set((oracle.contract.excluded||[]).map(item=>item.nodeIndex+':'+item.meshIndex));
  const parent=[];doc.nodes.forEach((node,i)=>(node.children||[]).forEach(child=>parent[child]=i));
  let count=0;doc.nodes.forEach((node,i)=>{if(node.mesh===undefined)return;const lineage=[];for(let n=i;n!==undefined;n=parent[n])lineage.push(doc.nodes[n].name||'');const component=canonicalFactoryComponent(lineage,componentOrder);if(!component)return;
   if(exclusions.has(i+':'+node.mesh))return;
   const path=lineage.join('/'),style=factoryStyle(path),stats=actual.get(component);doc.meshes[node.mesh].primitives.forEach((primitive,part)=>{if(primitive.attributes.POSITION===undefined)return;const name='mkiv_factory_'+i+'_'+part,decoded=addFactoryPrimitive(name,doc,bin,primitive);factoryModel.parts.push({name,component,color:style[0],mat:style[1],rough:style[2],metal:style[3],em:style[4]});if(component==='BoraVR6_roof_plain')factoryModel.roofParts.push(name);stats.primitiveCount++;stats.vertexCount+=decoded.vertices;stats.triangleCount+=decoded.triangles;count++;});
  });
  const mismatches=[];for(const component of componentOrder){const want=expected.get(component),got=actual.get(component);for(const field of ['primitiveCount','vertexCount','triangleCount'])if(got[field]!==want[field])mismatches.push(component+' '+field+' expected '+want[field]+' got '+got[field]);}
  const totals=Array.from(actual.values()).reduce((sum,item)=>({primitiveCount:sum.primitiveCount+item.primitiveCount,vertexCount:sum.vertexCount+item.vertexCount,triangleCount:sum.triangleCount+item.triangleCount}),{primitiveCount:0,vertexCount:0,triangleCount:0});
  for(const [field,key] of [['primitiveCount','sourcePrimitiveCount'],['vertexCount','vertexCount'],['triangleCount','triangleCount']])if(totals[field]!==oracle.totals[key])mismatches.push('total '+field+' expected '+oracle.totals[key]+' got '+totals[field]);
  if(mismatches.length)throw new Error('Component oracle mismatch: '+mismatches.slice(0,8).join('; '));
  if(!count)throw new Error('No oracle-approved exterior meshes found');
  factoryModel.oracleComponentCount=actual.size;factoryModel.oraclePrimitiveCount=totals.primitiveCount;factoryModel.oracleVertexCount=totals.vertexCount;factoryModel.oracleTriangleCount=totals.triangleCount;
  fitFactorySunroof();mergeFactoryMaterialBatches();
  if(factoryModel.materialBatchCount!==oracle.contract.expectedMaterialBatchesAfterRuntimeMerge)throw new Error('Merged material batch count differs from oracle');
  factoryModel.oracleOk=true;factoryModel.ready=true;root.dispatchEvent(new Event('reborn-vehicle-model-ready'));
 }catch(error){for(const part of factoryModel.parts)delete R.geometries[part.name];factoryModel.parts=[];factoryModel.roofParts=[];factoryModel.ready=false;factoryModel.oracleOk=false;factoryModel.oracleError=String(error);factoryModel.error=String(error);}
}
loadFactoryModel();"""
html = html[:old_loader.start()] + new_loader + html[old_loader.end():]

old_stats = "factoryStats:()=>({ready:factoryModel.ready,sourcePrimitives:factoryModel.sourcePrimitiveCount||0,materialBatches:factoryModel.materialBatchCount||0,error:factoryModel.error||null})"
new_stats = "factoryStats:()=>({ready:factoryModel.ready,oracleOk:factoryModel.oracleOk,oracleSchema:factoryModel.oracleSchema,oracleComponents:factoryModel.oracleComponentCount||0,sourcePrimitives:factoryModel.sourcePrimitiveCount||0,oraclePrimitives:factoryModel.oraclePrimitiveCount||0,oracleVertices:factoryModel.oracleVertexCount||0,oracleTriangles:factoryModel.oracleTriangleCount||0,materialBatches:factoryModel.materialBatchCount||0,hashVerified:factoryModel.hashVerified,oracleError:factoryModel.oracleError||null,error:factoryModel.error||null})"
html = replace_once(html, old_stats, new_stats, 'factory stats')

# Add oracle diagnostics without replacing the enormous entire method.
html = replace_once(
    html,
    "heroSourcePrimitives:V.factoryStats?.().sourcePrimitives||0,heroMaterialBatches:V.factoryStats?.().materialBatches||0,",
    "heroSourcePrimitives:V.factoryStats?.().sourcePrimitives||0,heroMaterialBatches:V.factoryStats?.().materialBatches||0,heroOracleOk:!!V.factoryStats?.().oracleOk,heroOracleSchema:V.factoryStats?.().oracleSchema||null,heroOracleComponents:V.factoryStats?.().oracleComponents||0,heroOracleVertices:V.factoryStats?.().oracleVertices||0,heroOracleTriangles:V.factoryStats?.().oracleTriangles||0,heroHashVerified:V.factoryStats?.().hashVerified??null,heroOracleError:V.factoryStats?.().oracleError||null,",
    'renderer oracle diagnostics',
)

# Main runtime visual-audit state.
html = replace_once(
    html,
    "let state='menu',selected='free',pausedFromMenu=false,accumulator=0,lastFrame=0,clock=0,uiClock=0,toastUntil=0,cameraStyle=0,cameraYaw=0,cameraEye=null,cameraTarget=null,lastHealth=100,focusBefore=null,lastInput={};",
    "let state='menu',selected='free',pausedFromMenu=false,accumulator=0,lastFrame=0,clock=0,uiClock=0,toastUntil=0,cameraStyle=0,cameraYaw=0,cameraEye=null,cameraTarget=null,lastHealth=100,focusBefore=null,lastInput={},releaseVisualAuditActive=false,releaseVisualAuditSaved=null,releaseVisualAuditLast=null;",
    'visual audit state',
)
html = replace_once(
    html,
    "function frame(timestamp){\n try{",
    "function frame(timestamp){\n if(releaseVisualAuditActive){lastFrame=timestamp;requestAnimationFrame(frame);return;}\n try{",
    'visual audit frame freeze',
)

# Build number and oracle snapshot fields.
html = replace_once(html, "return {build:48,heroIntegrity:true,", "return {build:49,componentOracle:true,imageOracle:true,heroIntegrity:true,", 'release build')
html = replace_once(
    html,
    "heroSourcePrimitives:g.heroSourcePrimitives??0,heroMaterialBatches:g.heroMaterialBatches??0,",
    "heroSourcePrimitives:g.heroSourcePrimitives??0,heroMaterialBatches:g.heroMaterialBatches??0,heroOracleOk:!!g.heroOracleOk,heroOracleSchema:g.heroOracleSchema||null,heroOracleComponents:g.heroOracleComponents??0,heroOracleVertices:g.heroOracleVertices??0,heroOracleTriangles:g.heroOracleTriangles??0,heroHashVerified:g.heroHashVerified??null,heroOracleError:g.heroOracleError||null,",
    'release oracle snapshot',
)

# Audit snapshot and assertion.
html = replace_once(
    html,
    "heroSourcePrimitives:g.heroSourcePrimitives||0,heroMaterialBatches:g.heroMaterialBatches||0,",
    "heroSourcePrimitives:g.heroSourcePrimitives||0,heroMaterialBatches:g.heroMaterialBatches||0,heroOracleOk:!!g.heroOracleOk,heroOracleComponents:g.heroOracleComponents||0,heroOracleVertices:g.heroOracleVertices||0,heroOracleTriangles:g.heroOracleTriangles||0,heroHashVerified:g.heroHashVerified??null,heroOracleError:g.heroOracleError||null,",
    'renderer audit oracle snapshot',
)
html = replace_once(
    html,
    "if(s.heroSourcePrimitives<1||s.heroMaterialBatches<1)reasons.push('factory model batching is not ready');",
    "if(s.heroSourcePrimitives<1||s.heroMaterialBatches<1)reasons.push('factory model batching is not ready');if(!s.heroOracleOk)reasons.push('independent component oracle is not satisfied');if(s.heroOracleComponents!==30||s.heroOracleTriangles!==147954)reasons.push('component oracle totals differ');if(s.heroHashVerified===false)reasons.push('factory GLB hash differs from oracle');",
    'renderer audit oracle assertion',
)

visual_api = r"""
const releaseVisualAuditScenes=Object.freeze({
 'front-three-quarter':Object.freeze({label:'Front three-quarter',eye:[-4.85,2.05,-5.25],target:[0,.72,-.12]}),
 'rear-three-quarter':Object.freeze({label:'Rear three-quarter',eye:[4.85,2.05,5.35],target:[0,.72,.12]}),
 'driver-side':Object.freeze({label:'Driver side',eye:[-6.20,1.70,.05],target:[0,.72,.05]}),
 'roof-front':Object.freeze({label:'Roof and front',eye:[-3.65,3.45,-4.15],target:[0,.62,-.18]})
});
function releaseVisualAuditReady(){const model=RebornVehicle.factoryStats();return {ready:!!(model.ready&&model.oracleOk),renderer:renderer.kind,model,scenes:Object.keys(releaseVisualAuditScenes),canvas:{width:renderer.canvas.width,height:renderer.canvas.height}};}
function releaseVisualAuditCapture(id){const scene=releaseVisualAuditScenes[id];if(!scene)throw new Error('Unknown visual audit scene: '+id);const status=releaseVisualAuditReady();if(!status.ready)throw new Error('Factory model/oracle is not ready: '+(status.model.oracleError||status.model.error||'loading'));
 if(!releaseVisualAuditSaved)releaseVisualAuditSaved={state,static:renderer.static,dynamic:renderer.dynamic,presentation:renderer.presentation,useLegacy:RebornVehicle.useLegacy,scale:renderer.scale,eye:[...renderer.eye],target:[...renderer.target]};
 releaseVisualAuditActive=true;state='inspect';RebornVehicle.useLegacy=false;renderer.scale=1;renderer.resize();renderer.static=[];renderer.presentation='studio';renderer.night=0;renderer.rain=0;renderer.weather='clear';renderer.time=0;
 const car={...sim.car,x:0,z:0,yaw:0,pitch:0,roll:0,steer:0,wheelSpin:0,forwardSpeed:0,lateralSpeed:0,boosting:false,mode:'street',modeBlend:0,rallyBlend:0};renderer.dynamic=RebornVehicle.objects(car,0);renderer.setCamera([...scene.eye],[...scene.target]);renderer.render();$('plate').hidden=true;fxc.clearRect(0,0,fx.width,fx.height);
 releaseVisualAuditLast={id,label:scene.label,version:C.VERSION,renderer:renderer.kind,canvas:{width:renderer.canvas.width,height:renderer.canvas.height},model:RebornVehicle.factoryStats(),objectCount:renderer.dynamic.length,camera:{eye:[...scene.eye],target:[...scene.target]}};return JSON.parse(JSON.stringify(releaseVisualAuditLast));}
function releaseVisualAuditExit(){if(!releaseVisualAuditSaved)return false;renderer.static=releaseVisualAuditSaved.static;renderer.dynamic=releaseVisualAuditSaved.dynamic;renderer.presentation=releaseVisualAuditSaved.presentation;renderer.scale=releaseVisualAuditSaved.scale;renderer.resize();renderer.setCamera(releaseVisualAuditSaved.eye,releaseVisualAuditSaved.target);RebornVehicle.useLegacy=releaseVisualAuditSaved.useLegacy;state=releaseVisualAuditSaved.state;releaseVisualAuditSaved=null;releaseVisualAuditActive=false;return true;}
if(globalThis.__REBORN_ENABLE_VISUAL_AUDIT__===true||new URLSearchParams(location.search).get('visual-audit')==='1')window.REBORN_VISUAL_AUDIT=Object.freeze({version:C.VERSION,scenes:Object.freeze(Object.keys(releaseVisualAuditScenes)),ready:releaseVisualAuditReady,capture:releaseVisualAuditCapture,snapshot:()=>releaseVisualAuditLast?JSON.parse(JSON.stringify(releaseVisualAuditLast)):null,exit:releaseVisualAuditExit});
"""
anchor = "window.REBORN=Object.freeze({version:C.VERSION,snapshot:()=>({...sim.snapshot(),appState:state,camera:cameraNames[cameraStyle],renderer:renderer.kind,fps:Math.round(fps),rafFps:Math.round(rafFps),resolutionScale:renderer.scale,renderTier:renderer.dynamicTier||'desktop',canvasPixels:renderer.lastCanvasPixels||0,storageAvailable,release:releaseSnapshot(),graphics:{...(renderer.diagnostics?.()||{}),interruption:graphicsInterruption?{...graphicsInterruption}:null},story:director.snapshot(),town:townDirector?JSON.parse(JSON.stringify(townDirector.state)):null,weather:weatherSnapshot(),echoes:echoDirector?{...echoDirector.snapshot(sim.car),audioNodes:echoAudio?.nodes.length||0,audioLevel:echoAudio?.gain.gain.value||0}:null,passengers:passengerDirector?passengerDirector.snapshot():{state:save.journeys,active:null,objective:null},memories:memorySnapshot(),livingCar:{vehicle:{...vehicle},roads:Object.keys(roadKnowledge).length,journal:driveJournal.length,serviceHistory:serviceHistory.length,activeFaults:activeFaults().map(([id,fault])=>({id,severity:fault.severity,discovered:fault.discovered})),activeTrip:activeTrip?{mode:activeTrip.mode,roads:activeTrip.roads.size,maxMph:activeTrip.maxMph}:null},inspection:{focus:inspectFocus,distance:inspectDistance},errors:[...frameErrors]}),settings:()=>({...settings})});"
html = replace_once(html, anchor, anchor + "\n" + visual_api, 'visual audit API')

HTML.write_text(html, encoding='utf-8')

# Global current-release substitutions across the website. Historical prose is left
# alone unless it is an active cache/download/runtime reference.
for path in ROOT.rglob('*'):
    if not path.is_file() or path.suffix.lower() not in {'.html','.js','.json','.txt','.md','.webmanifest','.xml'}:
        continue
    text = path.read_text(encoding='utf-8')
    updated = text.replace(OLD_VERSION, VERSION).replace(OLD_CACHE, CACHE).replace(OLD_PREFIX, PREFIX)
    if updated != text:
        path.write_text(updated, encoding='utf-8')

# Canonical release metadata.
release = json.loads((ROOT / 'release.json').read_text(encoding='utf-8'))
release.update({
    'version': VERSION,
    'pass': 40,
    'build': 49,
    'title': 'Component & Image Oracle',
    'releaseDate': '2026-10-12',
    'completedWorkOrders': ['A01','A02','A03','A04','B03','H01','B01','B02'],
    'nextReadyWorkOrders': ['D01','D02','B04','B05','B06'],
})
release.setdefault('verification', {})['componentOracle'] = {
    'schema': 'reborn-mkiv-component-oracle-v1',
    'components': 30,
    'sourcePrimitives': 107,
    'vertices': 120933,
    'triangles': 147954,
    'failClosed': True,
}
release['verification']['fixedCaptureRegression'] = {
    'scenes': 4,
    'viewport': '960x540 @ DPR 1',
    'backendInThisEnvironment': 'Canvas 3D compatibility',
    'webglDeviceEvidenceClaimed': False,
}
(ROOT / 'release.json').write_text(json.dumps(release, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
(PLAY / 'release.json').write_text(json.dumps(release, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')

# Web manifest current name.
manifest_path = PLAY / 'manifest.webmanifest'
manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
manifest['name'] = '99½ REBORN — Build 049 Visual Oracle'
manifest['short_name'] = 'REBORN 049'
manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')

# Service worker: cache oracle and the fixed-capture evidence that ships with play.
sw_path = PLAY / 'sw.js'
sw = sw_path.read_text(encoding='utf-8')
sw = sw.replace("const CACHE=PREFIX+'pass39-cadence-controls-f40oracle49';", "const CACHE=PREFIX+'pass40-visual-oracle-f40oracle49';")
for asset in [
    './assets/vehicles/jetta-mkiv/component-oracle.json',
    './audit/fixed-captures/canvas-compatibility/manifest.json',
    './audit/fixed-captures/canvas-compatibility/front-three-quarter.png',
    './audit/fixed-captures/canvas-compatibility/rear-three-quarter.png',
    './audit/fixed-captures/canvas-compatibility/driver-side.png',
    './audit/fixed-captures/canvas-compatibility/roof-front.png',
]:
    if asset not in sw:
        match = re.search(r"const SHELL=\[(.*?)\];", sw, re.S)
        if not match:
            raise RuntimeError('service worker shell not found')
        body = match.group(1).rstrip()
        comma = '' if not body else ','
        body += f"{comma}\n'{asset}'"
        sw = sw[:match.start(1)] + body + sw[match.end(1):]
sw_path.write_text(sw, encoding='utf-8')

# Human-readable release notes and standalone instructions.
notes = f"""99½ REBORN — Pass 40 / Build 049
Runtime: {VERSION}
Release: Component & Image Oracle

This pass closes B01 and B02 from the GA roadmap.

Production changes
- The licensed MkIV GLB is checked against a separately generated, checked-in component oracle before the imported shell may become ready.
- The oracle requires 30 canonical components, 107 source primitives, 120,933 vertices, 147,954 triangles, the reviewed GLB byte length/hash, the explicit Bora trunk-badge exclusion and six merged material batches.
- A mismatch fails closed to the established procedural fallback and is exposed in local diagnostics.
- Audit-only Canvas face retention makes the actual imported shell renderable in the compatibility backend for fixed-image regression; ordinary Canvas gameplay keeps the memory-light fallback.
- Four fixed production-renderer capture viewpoints are exposed only through the local visual-audit flag.
- Pixel comparisons generate candidates, diffs and machine-readable measurements. A screenshot by itself is not counted as a comparison.

Evidence boundary
- Fresh image evidence in this environment uses Chromium's Canvas 3D compatibility backend because WebGL2 is unavailable here.
- This is not physical-device, WebGL performance, owner visual-approval, touch, controller, thermal, battery or soak certification.
- Direct Chromium URL navigation remains blocked by the environment; the full game is executed using locally fulfilled production files in an isolated browser page.

Static front-end contract remains unchanged: no backend, accounts, ads, payments, telemetry or mandatory cloud saves.
"""
(ROOT / 'release-notes.txt').write_text(notes, encoding='utf-8')
(ROOT / 'PASS-40-VISUAL-ORACLE-README.txt').write_text(notes, encoding='utf-8')
(PLAY / 'START-HERE.txt').write_text(notes + f"\nOpen index.html through a local static server. Standalone package: {STANDALONE}\n", encoding='utf-8')
(ROOT / 'DEPLOY-README.txt').write_text(f"""99½ REBORN — Pass 40 / Build 049 static website package

Deploy the contents of this ZIP as static files. Keep paths and MIME types intact.
The game remains front-end-only; no server code or cloud service is required.

Current standalone download: downloads/{STANDALONE}
Runtime: {VERSION}

Do not claim WebGL/device certification from the bundled Canvas fixed-capture evidence.
""", encoding='utf-8')

# Provenance append, preserving previous chain.
prov_path = ROOT / 'PROVENANCE.txt'
prov = prov_path.read_text(encoding='utf-8').rstrip()
prov += f"""

Pass 40 / Build 049 additions — 2026-10-12
- Runtime: {VERSION}
- Independent parser/oracle: tools/glb_component_oracle.py
- Checked-in oracle: play/assets/vehicles/jetta-mkiv/component-oracle.json
- Source GLB SHA-256: ac9f1d907807e5cdb0cb02beeb676f2f4ebe6c53f363d5fec3cbe183604d2e3f
- Fixed production-renderer captures: play/audit/fixed-captures/canvas-compatibility/
- No new third-party asset or network dependency was introduced.
"""
prov_path.write_text(prov + '\n', encoding='utf-8')

# Homepage current release card; exact previous copy varies, so replace bounded current label.
index_path = ROOT / 'index.html'
index = index_path.read_text(encoding='utf-8')
index = re.sub(r'Pass 39 · Build 048 · Cadence &amp; Control Integrity', 'Pass 40 · Build 049 · Component &amp; Image Oracle', index, count=1)
index = index.replace('Phase-locked presentation timing · honest presented FPS · elapsed-time governors · protected map/pause keys · Ctrl+Alt diagnostic chords · retained source provenance, Hero Integrity, Photo Mode, route ghosts, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.',
                      'Independent 30-component MkIV oracle · fail-closed imported-shell validation · four fixed production-renderer viewpoints · measured pixel diffs · retained cadence, control integrity, source provenance, Hero Integrity, Photo Mode, routes, replay, Echo Roads, passengers, North Berwick and Buttercup’s memorial framing.')
index_path.write_text(index, encoding='utf-8')

# Workspace metadata.
config = {
    'project': '99½ REBORN',
    'runtime': VERSION,
    'pass': 40,
    'build': 49,
    'cacheTag': CACHE,
    'prefix': PREFIX,
    'sourceWebsite': 'src/website',
    'standaloneSource': 'src/website/play',
    'determinism': {
        'zipTimestamp': '1980-01-01T00:00:00Z',
        'fileMode': '0644',
        'compression': 'ZIP_DEFLATED level 9',
        'pathOrder': 'UTF-8 lexical',
    },
}
(WS / 'release-config.json').write_text(json.dumps(config, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
package = {
    'name': 'reborn-pass-40-visual-oracle',
    'version': '0.46.0',
    'private': True,
    'description': '99½ REBORN Pass 40 / Build 049 local release workspace',
    'scripts': {
        'test': 'node tests/cadence-controls.test.cjs && node tests/source-contract.test.cjs && python tests/component-oracle.py && python tests/visual-regression.py && python tests/browser-helper-smoke.py',
        'test:component-oracle': 'python tests/component-oracle.py',
        'test:visual': 'python tests/visual-regression.py',
        'test:browser-helper': 'python tests/browser-helper-smoke.py',
        'build': 'python tools/build_release.py --output /mnt/data/REBORN-PASS-40-RELEASE',
        'validate': 'python tools/validate_release.py --release /mnt/data/REBORN-PASS-40-RELEASE',
    },
    'engines': {'node': '>=22'},
}
(WS / 'package.json').write_text(json.dumps(package, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
(WS / 'README.md').write_text(f"""# 99½ REBORN — Pass 40 / Build 049 workspace

This is the exact editable source and deterministic release workspace for `{VERSION}`.
It advances the GA campaign through B01 and B02: an independent imported-shell component oracle and actual fixed-capture pixel comparisons.

## Verify

```bash
npm test
```

## Build and validate

```bash
python tools/build_release.py --output /mnt/data/REBORN-PASS-40-RELEASE
python tools/validate_release.py --release /mnt/data/REBORN-PASS-40-RELEASE
```

`baseline/pass39-package-manifest.json` pins the exact Pass 39 input package. Direct browser URL navigation may be policy-blocked in this environment; tests execute the production page using locally fulfilled files and record that distinction.
""", encoding='utf-8')

print('Patched Pass 40 runtime and release metadata.')
