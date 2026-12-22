
/* Build 004 — bounded, double-buffered local reflection capture scheduling.
   The front cubemap is never the write target. A complete six-face cycle is
   published atomically. This is an approximate local probe, not ray tracing. */
(function(root){'use strict';
const FACES=Object.freeze([
 {direction:[1,0,0],up:[0,-1,0]}, {direction:[-1,0,0],up:[0,-1,0]},
 {direction:[0,1,0],up:[0,0,1]}, {direction:[0,-1,0],up:[0,0,-1]},
 {direction:[0,0,1],up:[0,-1,0]}, {direction:[0,0,-1],up:[0,-1,0]}
]);
function sizeFor(quality){return quality==='low'?0:quality==='high'?128:64;}
function inverse(m){
 if(!m||m.length!==16)throw new Error('A 4 × 4 matrix is required');
 const a=Array.from({length:4},(_,row)=>Array.from({length:8},(_,col)=>col<4?m[col*4+row]:(col-4===row?1:0)));
 for(let i=0;i<4;i++){
  let pivot=i;for(let r=i+1;r<4;r++)if(Math.abs(a[r][i])>Math.abs(a[pivot][i]))pivot=r;
  if(!Number.isFinite(a[pivot][i])||Math.abs(a[pivot][i])<1e-12)throw new Error('Singular camera matrix');
  [a[i],a[pivot]]=[a[pivot],a[i]];const div=a[i][i];for(let k=0;k<8;k++)a[i][k]/=div;
  for(let r=0;r<4;r++)if(r!==i){const f=a[r][i];for(let k=0;k<8;k++)a[r][k]-=a[i][k]*f;}
 }
 return new Float32Array(Array.from({length:16},(_,i)=>a[i%4][4+Math.floor(i/4)]));
}
function faceView(center,face){
 const {direction:f,up}=FACES[face];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const z=f.map(v=>-v),x=cross(up,z),y=cross(z,x),dot=(a,b)=>a.reduce((v,n,i)=>v+n*b[i],0);
 return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,center),-dot(y,center),-dot(z,center),1]);
}
class ProbeState{
 constructor(){this.reset();}
 reset(){this.ready=false;this.face=0;this.cycles=0;this.center=null;this.publishedCenter=null;this.signature='';this.pending=null;this.totalFaces=0;}
 invalidate(signature){if(this.signature!==signature){this.reset();this.signature=signature;}}
 next(frame,center,quality='auto'){
  if(!sizeFor(quality))return null;
  // One face per rendered frame while cold; one per two thereafter on Adaptive.
  if(this.ready&&quality!=='high'&&frame%2!==0)return null;
  if(this.pending)return this.pending;
  if(!center||center.length!==3||!center.every(Number.isFinite))throw new Error('Invalid reflection capture position');
  if(this.face===0)this.center=[...center];
  this.pending={face:this.face,center:[...this.center]};return this.pending;
 }
 commit(face){
  if(!this.pending||face!==this.face)throw new Error('Reflection face committed out of order');
  this.pending=null;this.face++;this.totalFaces++;
  if(this.face===6){this.publishedCenter=[...this.center];this.face=0;this.ready=true;this.cycles++;return true;}
  return false;
 }
 diagnostics(){return {ready:this.ready,cycles:this.cycles,facesCaptured:this.totalFaces,pendingFace:this.face,center:this.publishedCenter?[...this.publishedCenter]:null};}
}
root.RebornReflections={FACES,sizeFor,inverse,faceView,ProbeState};
if(typeof module!=='undefined')module.exports=root.RebornReflections;
})(globalThis);

