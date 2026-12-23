
/* Build 009: dependency-free WebGL2 material pipeline.
   Real geometry, a mirrored-scene wet-surface pass, PCF shadows, HDR when available,
   a clearcoat response, 8 local lights, tone mapping and a separable bloom pass.
   Canvas 3D remains a compatibility path; it does NOT claim this visual feature set. */
(function(root){'use strict';
const R=root.RebornRenderer,C=root.RebornCore,V=root.RebornVehicle,M=V.M,Q=root.RebornReflections;
/* Windows edition Ultra profile. Only the desktop shell sets window.rebornDesktop.graphics='ultra';
   in the browser ULTRA is false and every value below falls back to the existing browser numbers. */
const ULTRA=(()=>{try{const d=root.rebornDesktop;return !!(d&&d.edition==='windows'&&d.graphics==='ultra');}catch(_e){return false;}})();
const ULTRA_QUALITY=Object.freeze({batchBudget:160,drawBudget:420,textureLimit:8192,textureBudgetBytes:1024*1024*1024,allocationBudgetBytes:3072*1024*1024,pixelScale:1.5,dprScale:1.25,mirrorScale:.85,bloomScale:.36,probeSize:512,sprayDesktop:140,rangeDesktop:1500,meshDesktop:8000,fxDesktop:360});
const SHADOW_SIZE=ULTRA?4096:1024,SHADOW_EXTENT=ULTRA?120:40,SHADOW_DEPTH=ULTRA?420:180,SHADOW_LIFT=ULTRA?160:72,FAR_PLANE=ULTRA?4200:1800,SUPERSAMPLE=ULTRA?1.5:1;
function ultraFog(a){const near=Number(a.fogNear),far=Number(a.fogFar);if(!ULTRA)return [near,far];const murk=Math.min(1,Math.max(0,(Number(a.weatherFog)||0)*1.4+(Number(a.rain)||0)*.5+(Number(a.snow)||0)*.5)),k=1+1.6*(1-murk);return [near*k,Math.min(3800,far*k)];}
R.ultraProfile=Object.freeze({active:ULTRA,shadowSize:SHADOW_SIZE,shadowExtent:SHADOW_EXTENT,farPlane:FAR_PLANE,supersample:SUPERSAMPLE,anisotropy:ULTRA?16:0});R.ultraFog=ultraFog;
R.geometries.fx_quad=R.geometries.hero_label;
const FULL_VS=`#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const SCENE_VS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNormal;
layout(location=2) in mat4 aModel;layout(location=6) in vec4 aColor;layout(location=7) in vec4 aSurface;
uniform mat4 uVP;uniform mat4 uLightVP;
out vec3 vWorld;out vec3 vNormal;out vec4 vColor;out vec4 vSurface;out vec3 vLocal;out vec4 vShadow;flat out float vHandedness;
void main(){vec4 p=aModel*vec4(aPos,1.);vWorld=p.xyz;vLocal=aPos;
vec3 invs=1./max(vec3(dot(aModel[0].xyz,aModel[0].xyz),dot(aModel[1].xyz,aModel[1].xyz),dot(aModel[2].xyz,aModel[2].xyz)),vec3(.00000001));
vHandedness=sign(dot(cross(aModel[0].xyz,aModel[1].xyz),aModel[2].xyz));vNormal=normalize(mat3(aModel)*(aNormal*invs));vColor=aColor;vSurface=aSurface;vShadow=uLightVP*p;gl_Position=uVP*p;}`;
const SCENE_FS=`#version 300 es
precision highp float;
in vec3 vWorld;in vec3 vNormal;in vec4 vColor;in vec4 vSurface;in vec3 vLocal;in vec4 vShadow;flat in float vHandedness;
uniform vec3 uEye;uniform vec3 uFog;uniform vec3 uSunDirection;uniform vec3 uSunColor;uniform vec3 uAmbientSky;uniform vec3 uAmbientGround;uniform float uSunIntensity;uniform float uFogNear;uniform float uFogFar;uniform float uHeadlightStrength;uniform float uNight;uniform float uRain;uniform float uWeatherFog;uniform float uCloud;uniform float uSnow;uniform float uTime;uniform vec2 uSize;
uniform int uMirror;uniform int uStudio;uniform float uWetPaint;uniform int uShadowOn;uniform float uShadowTexel;uniform float uExposure;uniform int uMaterialTier;uniform int uLightBudget;
uniform vec3 uCar;uniform float uYaw;uniform float uBrake;uniform float uGroundHeight;uniform vec3 uLights[8];uniform vec3 uLightColors[8];
uniform samplerCube uLocalEnv;uniform float uProbeMix;uniform vec3 uProbeCenter;
uniform sampler2D uReflection;uniform sampler2D uEnv;uniform sampler2D uShadow;uniform sampler2D uAtlas;uniform sampler2D uStory;uniform sampler2D uTown;
out vec4 frag;
const float PI=3.14159265359;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
vec3 env(vec3 r,float rough){
 vec2 uv=vec2(atan(r.z,r.x)/6.2831853+.5,asin(clamp(r.y,-1.,1.))/PI+.5);
 vec3 authored=pow(textureLod(uEnv,uv,rough*5.0).rgb,vec3(2.2));
 authored=authored*(uStudio==1?1.0:1.25)+vec3(.055,.075,.12)*smoothstep(-.05,.8,r.y)*(1.-uNight*.7);
 if(uProbeMix<=0.)return authored;
 vec3 direction=r;
 // Box projection in the finite studio; road probes keep their direction-only
 // approximation instead of pretending that arbitrary buildings form a box.
 if(uStudio==1){
  vec3 safeR=vec3(r.x>=0.?max(r.x,.0001):min(r.x,-.0001),r.y>=0.?max(r.y,.0001):min(r.y,-.0001),r.z>=0.?max(r.z,.0001):min(r.z,-.0001));
  vec3 bmin=uProbeCenter+vec3(-12.,-1.6,-12.),bmax=uProbeCenter+vec3(12.,8.,12.);
  vec3 t=max((bmin-vWorld)/safeR,(bmax-vWorld)/safeR);float d=min(min(t.x,t.y),t.z);
  direction=vWorld+r*max(d,0.)-uProbeCenter;
 }
 vec3 local=textureLod(uLocalEnv,direction,rough*5.0).rgb;
 return mix(authored,local*(uStudio==1?1.30:1.75),uProbeMix);
}
float shadow(vec3 n){if(uShadowOn==0)return 1.;vec3 p=vShadow.xyz/vShadow.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;float bias=max(.0013*(1.-dot(n,normalize(uSunDirection))),.00038);if(uMaterialTier==0){float depth=texture(uShadow,p.xy).r;return .30+.70*step(p.z-bias,depth);}float occ=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float depth=texture(uShadow,p.xy+vec2(float(x),float(y))*uShadowTexel).r;occ+=step(p.z-bias,depth);}return .26+.74*occ/9.;}
vec3 fresnel(float cosTheta,vec3 f0){return f0+(1.-f0)*pow(1.-cosTheta,5.);}
vec3 brdf(vec3 n,vec3 view,vec3 l,vec3 base,float rough,float metal){vec3 h=normalize(l+view);float nl=max(dot(n,l),0.),nv=max(dot(n,view),.01),nh=max(dot(n,h),0.),vh=max(dot(view,h),0.);float a=max(.035,rough*rough),a2=a*a;float denom=nh*nh*(a2-1.)+1.;float d=a2/max(PI*denom*denom,.0001);float k=pow(rough+1.,2.)/8.;float g=(nl/(nl*(1.-k)+k))*(nv/(nv*(1.-k)+k));vec3 f=fresnel(vh,mix(vec3(.04),base,metal));return ((1.-f)*(1.-metal)*base/PI+d*g*f/max(4.*nv*nl,.01))*nl;}
void main(){
 if(uMirror==1&&vWorld.y<uGroundHeight+.185)discard;
 int mat=int(vSurface.x+.5);if(mat==15){vec2 q=vLocal.xy*2.;float a=max(0.,1.-dot(q,q));a*=a;if(a<.006)discard;frag=vec4(pow(vColor.rgb,vec3(2.2))*.65,a*.19);return;}float glassAlpha=mat==14?.78:1.;if(mat==14)mat=2;vec3 n=normalize(vNormal);bool outward=gl_FrontFacing==(vHandedness*(uMirror==1?-1.:1.)>0.);if(!outward)n=-n;
 vec3 view=normalize(uEye-vWorld),base=pow(max(vColor.rgb,vec3(.0)),vec3(2.2));float rough=vSurface.y,metal=vSurface.z,em=max(vSurface.w,max(vColor.a,0.));
 if(mat==7||mat==11||mat==12||mat==13){vec2 a=clamp(vLocal.xy+.5,0.,1.),at;
 if(mat==7)at=vec2(a.x,.5+a.y*.5);else if(mat==11)at=vec2(a.x*.25,a.y*.5);else if(mat==12)at=vec2(.25+a.x*.75,.25+a.y*.25);else at=vec2(.25+a.x*.75,a.y*.25);
 vec4 t=texture(uAtlas,at);if(t.a<.4)discard;base=pow(t.rgb,vec3(2.2));}
 if(mat==16){vec2 a=clamp(vLocal.xy+.5,0.,1.);vec4 t=texture(uStory,vec2(a.x,(a.y+floor(vSurface.y+.5))*.25));if(t.a<.1)discard;base=pow(t.rgb,vec3(2.2));rough=.75;metal=0.;}
 if(mat==22){vec2 a=clamp(vLocal.xy+.5,0.,1.);float idx=floor(vSurface.y+.5),col=mod(idx,4.),row=floor(idx/4.);vec2 tuv=vec2((col+a.x)/4.,(1.-row+a.y)/2.);vec4 t=texture(uTown,tuv);base=pow(max(t.rgb,vec3(.001)),vec3(2.2));rough=.76;metal=0.;}
 if(mat==21){rough=.18;metal=.03;if(uMaterialTier>1){float aa=1.-smoothstep(.05,.22,length(fwidth(vLocal.xy)));float rib=sin(vLocal.y*220.)*.014*aa;rough=.16+rib;}}
 if(mat==19){rough=.86;metal=0.;if(uMaterialTier>0){float radius=length(vLocal.yz);float theta=atan(vLocal.y,vLocal.z);float anti=1.-smoothstep(.012,.04,length(fwidth(vLocal.yz)));float sideRings=sin(radius*870.)*.023;float tread=sin(theta*94.+sign(vLocal.x)*vLocal.x*95.);float groove=smoothstep(.76,.94,abs(tread));base*=1.-groove*.24*anti*smoothstep(.307,.33,radius)+sideRings*anti;}else base*=.78;}
 if(mat==20&&uMaterialTier>1){float r=length(vLocal.yz),a=atan(vLocal.y,vLocal.z);float anti=1.-smoothstep(.008,.024,length(fwidth(vLocal.yz)));float machining=sin(r*2850.)*.035*anti;float slots=smoothstep(.90,.995,sin(a*18.+r*35.))*smoothstep(.105,.12,r)*(1.-smoothstep(.17,.187,r));base*=1.+machining-slots*.38*anti;}
 // Sparse object-anchored water beading. Pixel derivatives fade subpixel droplets instead of glittering.
 if(mat==1 && uWetPaint>.01 && uMaterialTier>1){
 vec3 d=vWorld-uCar;vec3 local=vec3(d.x*cos(uYaw)+d.z*sin(uYaw),d.y,d.x*-sin(uYaw)+d.z*cos(uYaw));
 vec2 plane=abs(n.y)>.55?local.xz:(abs(n.x)>.55?local.zy:local.xy);vec2 cell=plane*24.,id=floor(cell),q=fract(cell)-.5;
 float seed=hash(id),r=.095+hash(id+4.)*.14;float dome=(1.-smoothstep(r*.4,r,length(q)))*step(.78,seed);
 float visible=1.-smoothstep(.24,.80,length(fwidth(cell)));float wet=dome*uWetPaint*visible;
 vec3 tangent=abs(n.y)>.55?vec3(q.x,0.,q.y):(abs(n.x)>.55?vec3(0.,q.y,q.x):vec3(q.x,q.y,0.));n=normalize(n+tangent*wet*.36);rough=mix(rough,.13,wet*.5);
 }
 float puddle=0.;
 if(mat==18){puddle=.8;rough=.26;}
 if(mat==5){if(uMaterialTier>1){float grain=mix(noise(vWorld.xz*48.),.5,clamp(length(fwidth(vWorld.xz))*36.,0.,1.)),roadPatch=noise(vWorld.xz*.28)+noise(vWorld.xz*.081)*.34;puddle=smoothstep(.45,.90,roadPatch)*uRain;base*=.58+grain*.26;rough=mix(.84,.095,puddle);metal=.04;float gx=noise(vWorld.xz*18.),gz=noise(vWorld.zx*18.+4.);n=normalize(n+vec3(gx-.5,0.,gz-.5)*mix(.14,.045,puddle));}else if(uMaterialTier==1){float grain=noise(vWorld.xz*24.);puddle=smoothstep(.56,.88,noise(vWorld.xz*.18))*uRain;base*=.62+grain*.18;rough=mix(.84,.13,puddle);metal=.03;}else{puddle=uRain*.36;base*=.66;rough=mix(.88,.28,puddle);metal=.02;}
 }else if(mat==9){rough=.89;if(uMaterialTier>0){vec2 p=abs(n.x)>.5?vWorld.zy:vWorld.xy;float row=floor(p.y/.32);vec2 brick=fract(vec2(p.x/.58+mod(row,2.)*.5,p.y/.32));float mortar=max(1.-smoothstep(.025,.075,brick.x),1.-smoothstep(.025,.09,brick.y));base*=mix(.83+(uMaterialTier>1?noise(p*4.)*.24:.08),.65,mortar);}else base*=.78;
 }else if(mat==4){rough=.85;base*=uMaterialTier>1?.76+noise(vWorld.xy*95.)*.32:.86;
 }else if(mat==10){rough=.31;if(uMaterialTier>1){float weave=sin(vLocal.x*110.)*sin(vLocal.z*110.);base*=.7+weave*.10;}else base*=.74;}
 if(mat==6){if(uMaterialTier>0){float a=sin(vWorld.x*.33+uTime*.8)*.023,b=cos(vWorld.z*.25+uTime*.6)*.027;n=normalize(vec3(a,1.,b));}else n=vec3(0.,1.,0.);rough=uMaterialTier>0?.16:.28;puddle=1.;}
 // Restrained snow on upward-facing ground/roofs; lane state comes from road-zone dressing.
 if(uStudio==0 && mat==0 && n.y>.60 && (vWorld.y<.10 || vWorld.y>3.)) {float cover=uSnow*(uMaterialTier>0?.75+noise(vWorld.xz*.65)*.25:.82);base=mix(base,vec3(.70,.77,.80),cover);rough=mix(rough,.94,cover);}
 // The studio floor and cyclorama do not need the hero's eight-light BRDF.
 // Specializing these large surfaces keeps showroom quality without charging every pixel for car paint.
 if(uStudio==1 && mat==18){
  vec3 fwd=vec3(sin(uYaw),0.,-cos(uYaw)),right=vec3(cos(uYaw),0.,sin(uYaw));
  vec3 delta=vWorld-uCar;vec2 local=vec2(dot(delta,right),dot(delta,fwd));
  float ao=exp(-pow(local.x/1.03,4.)-pow(local.y/2.12,4.));
  float f=.055+.23*pow(1.-max(dot(n,view),0.),3.);vec3 c=base*vec3(.35,.41,.49)*(1.-ao*.86);
  if(uMirror==0&&uMaterialTier>0){vec3 refl=textureLod(uReflection,gl_FragCoord.xy/uSize,2.0).rgb;c+=refl*f*(1.-ao*.44);}
  frag=vec4(c,1.);return;
 }
 if(uStudio==1 && mat==0){float side=.52+.35*max(n.y,0.)+.3*max(dot(n,normalize(vec3(-.3,.5,-.7))),0.);frag=vec4(base*vec3(.30,.35,.43)*side,1.);return;}
 // Geometric specular anti-aliasing prevents subpixel wheel and trim highlights sparkling.
 rough=uMaterialTier>0?max(rough,sqrt(clamp(dot(fwidth(n),fwidth(n))*.32,0.,.18))):max(rough,.20);
 vec3 sun=normalize(uSunDirection);float shade=shadow(n);
 vec3 ambient=uStudio==1?vec3(.25,.31,.40):mix(uAmbientGround,uAmbientSky,.48+.52*max(n.y,0.));float skyAccess=.62+.38*max(n.y,0.);
 vec3 col=base*ambient*skyAccess*(1.-metal*.5);
 col+=brdf(n,view,sun,base,rough,metal)*uSunColor*uSunIntensity*shade*(uStudio==1?.16:1.);
 for(int i=0;i<8;i++){if(i>=uLightBudget)break;vec3 delta=uLights[i]-vWorld;float dd=dot(delta,delta);vec3 l=delta*inversesqrt(max(dd,.001));float fall=1./(1.+dd*.045);col+=brdf(n,view,l,base,rough,metal)*uLightColors[i]*fall*(.28+.72*uNight);if(mat==1&&uMaterialTier>1){float cr=max(.15,rough*.70);col+=brdf(n,view,l,vec3(.04),cr,0.)*uLightColors[i]*fall*.15;}}
 // Two forward-facing headlights. They illuminate actual geometry and the wet road.
 vec3 forward=vec3(sin(uYaw),0.,-cos(uYaw)),right=vec3(cos(uYaw),0.,sin(uYaw));
 for(int i=0;i<2;i++){vec3 source=uCar+forward*2.12+right*(i==0?-.56:.56)+vec3(0.,.85,0.);vec3 d=vWorld-source;float len=length(d),cone=dot(normalize(d),normalize(forward+vec3(0.,-.065,0.)));float beam=smoothstep(.80,.977,cone)*(1.-smoothstep(9.,72.,len));float attenuation=beam/(1.+len*len*.023);col+=brdf(n,view,-normalize(d),base,rough,metal)*vec3(8.2,9.7,13.0)*attenuation*(uStudio==1?.05:uHeadlightStrength);}
 vec3 back=uCar-forward*2.2+vec3(0.,.75,0.);vec3 delta=back-vWorld;float rearLight=(.35+uBrake*1.2)/(1.+dot(delta,delta)*1.1);col+=brdf(n,view,normalize(delta),base,rough,metal)*vec3(5.,.018,.035)*rearLight;
 vec3 reflection=reflect(-view,n);float ndv=max(dot(n,view),0.);
 if(mat==1||mat==2||mat==3||(uMaterialTier>0&&(mat==10||mat==20||mat==21))){vec3 f0=mix(vec3(.045),base,metal);float envStrength=mat==2?.72:(uMaterialTier==0?.62:1.);col+=env(reflection,max(rough,uMaterialTier==0?.24:.0))*fresnel(ndv,f0)*envStrength;if(mat==1&&uMaterialTier>0){float coatF=.04+.96*pow(1.-ndv,5.);col*=1.-coatF*.30;col+=env(reflection,max(.16,rough*.72))*coatF*(uMaterialTier>1?.34:.22);float rim=pow(1.-ndv,3.);col+=vec3(.012,.020,.032)*rim;}}
 if((mat==5||mat==6||mat==18)&&uMirror==0&&uMaterialTier>0){vec2 uv=gl_FragCoord.xy/uSize;vec2 perturb=vec2(noise(vWorld.xz*2.),noise(vWorld.zx*2.+7.))-.5;uv+=perturb*mix(.0035,.0007,puddle);vec3 mirror=textureLod(uReflection,clamp(uv,vec2(.001),vec2(.999)),mix(2.8,.6,puddle)).rgb;
 float f=.06+.83*pow(1.-ndv,3.);float strength=mat==18?.62:mat==6?.82:uRain*mix(.28,.91,puddle);col=mix(col,mirror,clamp(f*strength,0.,.90));}
 // Soft contact occlusion at the four tyres, independent of shadow-map resolution.
 if(mat==5||mat==18){vec2 local=vec2(dot(vWorld-uCar,right),dot(vWorld-uCar,forward));float ao=exp(-pow(local.x/1.08,4.)-pow(local.y/2.14,4.));col*=1.-ao*.56;}
 if(mat==8)col+=base*em*2.0;else col+=base*em*2.;
 float distance=length(vWorld-uEye);float haze=smoothstep(uFogNear,max(uFogNear+1.,uFogFar),distance);haze*=uStudio==1?0.:.97;col=mix(col,uFog,haze);
 frag=vec4(max(col,vec3(0.)),glassAlpha);
}`;
const SKY_FS=`#version 300 es
precision highp float;in vec2 uv;uniform mat4 uInvVP;uniform vec3 uSkyTop;uniform vec3 uSkyHorizon;uniform vec3 uFogColor;uniform vec3 uSunDirection;uniform vec3 uSunColor;uniform float uSunIntensity;uniform float uNight;uniform float uRain;uniform float uWeatherFog;uniform float uCloud;uniform float uSnow;uniform float uTime;uniform int uMirror;uniform int uStudio;out vec4 frag;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
 vec4 nearP=uInvVP*vec4(uv*2.-1.,-1.,1.),farP=uInvVP*vec4(uv*2.-1.,1.,1.);vec3 ray=normalize(farP.xyz/farP.w-nearP.xyz/nearP.w);
 if(uStudio==1){frag=vec4(mix(vec3(.012,.019,.03),vec3(.003,.005,.009),smoothstep(0.,1.,ray.y)),1.);return;}
 vec2 p=vec2(atan(ray.z,ray.x)*1.8,ray.y*4.0);float cloud=noise(p*2.+vec2(uTime*.002,0.))*.55+noise(p*5.)*.25+noise(p*11.)*.13;
 vec3 col=mix(uSkyHorizon,uSkyTop,smoothstep(-.03,.70,ray.y))*(.86+cloud*.18);
 float glow=pow(max(dot(ray,normalize(uSunDirection)),0.),mix(28.,220.,uNight));
 col+=uSunColor*glow*uSunIntensity*(1.-uRain*.45);
 col=mix(col,uFogColor,clamp(uCloud*.12+uWeatherFog*.20,0.,.28));
 frag=vec4(col,1.);
}`;
// Deliberately cheaper capture shader. The hero, particles and reflective surface
// recursion are excluded. The resulting local probe is not a ray-traced image.
const PROBE_FS=`#version 300 es
precision highp float;in vec3 vWorld;in vec3 vNormal;in vec4 vColor;in vec4 vSurface;in vec3 vLocal;flat in float vHandedness;
uniform vec3 uEye;uniform vec3 uFog;uniform vec3 uSunDirection;uniform vec3 uSunColor;uniform vec3 uAmbientSky;uniform vec3 uAmbientGround;uniform float uSunIntensity;uniform float uFogNear;uniform float uFogFar;uniform float uNight;uniform int uStudio;uniform sampler2D uStory;uniform sampler2D uTown;out vec4 frag;
void main(){
 vec3 n=normalize(vNormal);if(gl_FrontFacing!=(vHandedness>0.))n=-n;
 vec3 base=pow(max(vColor.rgb,vec3(0.)),vec3(2.2));float em=max(vSurface.w,vColor.a);int mat=int(vSurface.x+.5);
 if(mat==16){vec2 a=clamp(vLocal.xy+.5,0.,1.);vec4 t=texture(uStory,vec2(a.x,(a.y+floor(vSurface.y+.5))*.25));if(t.a<.1)discard;base=pow(t.rgb,vec3(2.2));}
 if(mat==22){vec2 a=clamp(vLocal.xy+.5,0.,1.);float idx=floor(vSurface.y+.5),col=mod(idx,4.),row=floor(idx/4.);base=pow(texture(uTown,vec2((col+a.x)/4.,(1.-row+a.y)/2.)).rgb,vec3(2.2));}
 float sun=max(dot(n,normalize(uSunDirection)),0.);vec3 ambient=mix(uAmbientGround,uAmbientSky,.48+.52*max(n.y,0.));vec3 col=base*(ambient+uSunColor*sun*uSunIntensity);
 col+=base*em*1.8;float fog=uStudio==1?0.:smoothstep(uFogNear,max(uFogNear+1.,uFogFar),length(vWorld-uEye));frag=vec4(mix(col,uFog,fog),1.);
}`;
const SHADOW_VS=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=2) in mat4 aModel;uniform mat4 uVP;void main(){gl_Position=uVP*aModel*vec4(aPos,1.);}`;
const SHADOW_FS=`#version 300 es
precision highp float;void main(){}`;
const BLOOM_FS=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D uScene;uniform vec2 uDirection;uniform int uExtract;out vec4 frag;
vec3 tap(vec2 p){vec3 c=texture(uScene,p).rgb;return uExtract==1?c*smoothstep(.9,2.1,max(max(c.r,c.g),c.b)):c;}
void main(){vec3 c=tap(uv)*.227027;c+=(tap(uv+uDirection*1.384615)+tap(uv-uDirection*1.384615))*.316216;c+=(tap(uv+uDirection*3.230769)+tap(uv-uDirection*3.230769))*.070270;frag=vec4(c,1.);}`;
const POST_FS=`#version 300 es
precision highp float;in vec2 uv;uniform sampler2D uScene;uniform sampler2D uBloom;uniform vec2 uPixel;uniform float uBloomPower;uniform float uNight;uniform float uTime;uniform float uExposure;uniform float uSaturation;uniform float uContrast;out vec4 frag;
vec3 aces(vec3 c){return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);}
void main(){vec3 c=texture(uScene,uv).rgb;vec3 a=texture(uScene,uv+vec2(uPixel.x,0)).rgb,b=texture(uScene,uv-vec2(uPixel.x,0)).rgb,d=texture(uScene,uv+vec2(0,uPixel.y)).rgb,e=texture(uScene,uv-vec2(0,uPixel.y)).rgb;float contrast=length(max(max(a,b),max(d,e))-min(min(a,b),min(d,e)));c=mix(c,(a+b+d+e)*.25,smoothstep(.32,1.6,contrast)*.31);c+=texture(uBloom,uv).rgb*uBloomPower;c=aces(c*uExposure);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSaturation);c=(c-.5)*uContrast+.5;c=pow(max(c,vec3(0.)),vec3(1./2.2));float vignette=1.-.19*pow(length((uv-.5)*vec2(1.,.80))*1.4,2.);c*=vignette;float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;c+=grain/400.;frag=vec4(c,1.);}`;
function shader(gl,type,text){const sh=gl.createShader(type);gl.shaderSource(sh,text);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const msg=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw new Error(msg);}return sh;}
function program(gl,vert,frag){const p=gl.createProgram(),v=shader(gl,gl.VERTEX_SHADER,vert),f=shader(gl,gl.FRAGMENT_SHADER,frag);gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));const uniforms={};return {p,u:name=>uniforms[name]??(uniforms[name]=gl.getUniformLocation(p,name))};}
function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]);}
function atlasCanvas(){const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d');x.clearRect(0,0,1024,512);
 // Owner-correct Maine chickadee / Vacationland plate, drawn procedurally so
 // the shipped build uses no plate photograph while preserving 9855 MD.
 const plate=x.createLinearGradient(0,0,0,256);plate.addColorStop(0,'#f2eed8');plate.addColorStop(.70,'#eef0d9');plate.addColorStop(.71,'#78a95a');plate.addColorStop(1,'#3f7a3c');x.fillStyle=plate;x.fillRect(0,0,1024,256);x.strokeStyle='#171714';x.lineWidth=17;x.strokeRect(10,10,1004,236);x.strokeStyle='#c6b87e';x.lineWidth=3;x.strokeRect(24,24,976,208);
 x.fillStyle='#1a1c17';x.textAlign='center';x.textBaseline='middle';x.font='700 61px Georgia';x.fillText('MAINE',512,53);x.font='700 142px Arial Narrow,Arial';x.fillText('9855 MD',580,142,694);x.font='italic 600 35px Georgia';x.fillText('Vacationland',556,218);
 // Simplified chickadee perched on a pine branch at the plate's left edge.
 x.strokeStyle='#315a31';x.lineWidth=8;x.beginPath();x.moveTo(46,198);x.lineTo(255,113);x.moveTo(74,184);x.lineTo(150,222);x.stroke();for(let i=0;i<7;i++){const px=77+i*25,py=177-i*10;x.strokeStyle=i%2?'#578a45':'#3d773c';x.lineWidth=6;x.beginPath();x.moveTo(px,py);x.lineTo(px-20,py-25);x.moveTo(px,py);x.lineTo(px+22,py+16);x.stroke();}
 x.save();x.translate(159,94);x.fillStyle='#20231f';x.beginPath();x.arc(0,0,35,0,Math.PI*2);x.fill();x.fillStyle='#d9d8c6';x.beginPath();x.ellipse(18,19,34,24,.22,0,Math.PI*2);x.fill();x.fillStyle='#11130f';x.beginPath();x.moveTo(-24,-5);x.lineTo(-57,9);x.lineTo(-24,14);x.closePath();x.fill();x.fillStyle='#eef0dd';x.beginPath();x.arc(8,-5,17,0,Math.PI*2);x.fill();x.fillStyle='#10120f';x.beginPath();x.arc(5,-8,5,0,Math.PI*2);x.fill();x.restore();
 for(const xx of [53,971]){x.fillStyle='#202119';x.beginPath();x.arc(xx,48,9,0,Math.PI*2);x.fill();x.beginPath();x.arc(xx,211,9,0,Math.PI*2);x.fill();}
 x.fillStyle='#0d1520';x.beginPath();x.arc(128,384,116,0,Math.PI*2);x.fill();x.strokeStyle='#e3e9ed';x.lineWidth=9;x.stroke();x.lineWidth=13;x.lineJoin='round';x.beginPath();x.moveTo(75,312);x.lineTo(126,385);x.lineTo(177,312);x.moveTo(36,348);x.lineTo(79,450);x.lineTo(127,381);x.lineTo(172,450);x.lineTo(220,348);x.stroke();
 x.textAlign='center';x.textBaseline='middle';x.font='bold 98px Arial';x.fillStyle='#d3d8de';x.fillText('JETTA',640,326,704);x.font='bold 89px Arial';x.fillText('MK IV',640,451,704);return c;}
function envCanvas(){const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d'),random=C.rng(22995);const sky=x.createLinearGradient(0,0,0,512);sky.addColorStop(0,'#263b55');sky.addColorStop(.34,'#75899f');sky.addColorStop(.51,'#c2cbd1');sky.addColorStop(.58,'#384859');sky.addColorStop(1,'#05090f');x.fillStyle=sky;x.fillRect(0,0,1024,512);
 for(let i=0;i<46;i++){const px=i*24+(random()-.5)*7,w=12+random()*28,h=40+random()*156,top=274-h;x.fillStyle=['#1c2734','#344250','#141e2a'][i%3];x.fillRect(px,top,w,h+70);for(let yy=top+6;yy<294;yy+=9)for(let xx=px+3;xx<px+w-2;xx+=6)if(random()>.45){x.fillStyle=random()>.36?'#c5d5e4':'#ffd59e';x.fillRect(xx,yy,2.5,4);}}
 for(const px of [100,355,675,920]){const g=x.createLinearGradient(px-14,0,px+14,0);g.addColorStop(0,'rgba(240,247,255,0)');g.addColorStop(.40,'rgba(240,247,255,.7)');g.addColorStop(.50,'rgba(255,255,255,.98)');g.addColorStop(.60,'rgba(240,247,255,.7)');g.addColorStop(1,'rgba(240,247,255,0)');x.fillStyle=g;x.fillRect(px-14,112,28,182);}return c;}
function decorate(world,items){const out=[];for(const o of items){
 if(o.mesh==='cone'&&o.radius>100)continue; // Replace faceted distant mountains with a fog-layered working waterfront.
 if(o.blackwaterPresentation&&Array.isArray(o.surface)){out.push(o);continue;}
 const sx=Math.hypot(o.m[0],o.m[1],o.m[2]),sy=Math.hypot(o.m[4],o.m[5],o.m[6]),sz=Math.hypot(o.m[8],o.m[9],o.m[10]);let mat=M.STANDARD,rough=.72,metal=.04,em=Math.max(0,o.color[3]);
 if(o.color[3]<-.5){mat=M.WATER;rough=.13;metal=.15;}
 else if(o.mesh==='box'&&o.y>.065&&o.y<.14&&sy<.15&&sx>10){mat=M.ROAD;rough=.78;o.color=R.rgb('#464e5b');}
 else if(o.mesh==='box'&&o.y>3&&sy>6&&sx>20&&sz>20){mat=M.BRICK;rough=.88;}
 else if((sx<.11||sz<.11)&&sy>1&&sy<3&&o.y>2){mat=M.GLASS;rough=.18;metal=.45;em=em?1.05:0;}
 else if(em>.3){mat=M.LAMP;em=1.8;}
 o.surface=[mat,rough,metal,em];out.push(o);
 }
 const add=(...a)=>{const o=R.object(...a);out.push(o);return o;},random=C.rng(21995);
 for(let i=0;i<31;i++){
  const x=500+random()*265,z=-570+i*40,h=24+random()*102,w=15+random()*22,d=18+random()*26;
  let b=add('box',x,h/2,z,w,h,d,['#263746','#24303d','#2e3d4c'][i%3]);b.surface=[M.STANDARD,.7,.13,0];
  for(let y=4;y<h-3;y+=4.7)for(const side of [-1,1]){const lit=random()>.28,col=lit?(random()>.4?'#bac8d8':'#e7b278'):'#263748';b=add('box',x+side*(w/2+.05),y,z,.07,1.42,d-3,col);b.surface=[M.GLASS,.19,.4,lit?.55:0];}
  if(i%4===0){b=add('box',x-w/2-.11,h*.65,z,.08,h*.6,.45,'#57a6d4');b.surface=[M.LAMP,.2,.4,1.4];add('cylinder',x,h+4,z,.35,8,.35,'#2f3944');}
 }
 // Warm/cool practical lighting around the starting garage, with grounded bollards.
 for(const [x,z]of [[91,289],[111,340],[123,303],[76,254]]){add('cylinder',x,3.65,z,.12,7.3,.12,'#3d4854');const l=add('box',x,7.27,z,1.05,.09,.32,'#ffd9a6');l.surface=[M.LAMP,.3,.4,2.3];}
 return out;
}
class PolishedRenderer extends R.Renderer{
 constructor(canvas,world){super(canvas,world);this.kind=this.gl?'WebGL2 / GPU-governed coachwork pipeline':'Canvas 3D compatibility';this.contextLost=false;this.contextEpoch=this.contextEpoch||1;this.contextLosses=0;this.contextRecoveries=0;this.mobileRenderer=false;this.lastCanvasPixels=0;this.dynamicTier='desktop';this.visualUpgrade='adaptive-lod-v2';this.renderOptimizer='shadow-bloom-scheduler-v1';this.gpuGovernor='hero-safe-material-batch-atlas-v2';this.heroIntegrity='required-batch-floor-v1';this.gpuMode=this.gl?'quality':'compatibility';this.gpuScore=0;this.gpuMaterialTier=2;this.gpuLightBudget=8;this.gpuBatchBudget=64;this.gpuDrawBudget=170;this.gpuFxDivider=1;this.gpuTextureLimit=2048;this.gpuTextureBudgetBytes=96*1024*1024;this.gpuTextureBytes=0;this.gpuRenderTargetBytes=0;this.gpuEstimatedBytes=0;this.gpuBudgetPressure=0;this.gpuBudgetMisses=0;this.gpuTransitions=0;this.gpuBatchCulled=0;this.gpuBatchCulledInstances=0;this.gpuDrawCallsSavedFrame=0;this.gpuDrawCallsSavedTotal=0;this.activeBatchCount=0;this.renderedBatchCount=0;this.heroRequiredBatches=0;this.heroRenderedBatches=0;this.heroMissingBatches=0;this.heroRequiredInstances=0;this.heroRenderedInstances=0;this.heroIntegrityOk=true;this.missionRequiredBatches=0;this.missionRenderedBatches=0;this.missionMissingBatches=0;this.missionRequiredInstances=0;this.missionRenderedInstances=0;this.missionIntegrityOk=true;this.protectedVisibilityOk=true;this.heroBatchFloor=0;this.gpuDrawBudgetFloor=0;this.gpuDrawBudgetOverage=0;this.gpuDrawBudgetStatus='unmeasured';this.gpuPassPlan={shadow:false,mirror:false,probe:false,bloom:false};this.gpuPassSkips={shadow:0,mirror:0,probe:0,bloom:0};this.textureRecords=new Map();this.renderBudgetPixels=0;this.renderDprCap=0;this.releaseCulledInstances=0;this.maxSceneInstances=0;this.shadowCadence=1;this.mirrorCadence=1;this.bloomCadence=1;this.probeCadence=1;this.optimizedDrawCallsSaved=0;this.governorPolicy='unified-governor-arbiter-v1';this.renderAccountingSchema='reborn-render-accounting-v1';this.frameAccounting=null;this.accountingMismatchCount=0;this.gpuStaticBufferBytes=0;this.gpuInstanceBufferBytes=0;this.gpuFramebufferFallbacks=0;this.gpuRenderTargetBreakdown={scene:0,mirror:0,bloom:0,shadow:0,probe:0,msaa:0};this.gpuResourceEstimateMethod='explicit-allocation-ledger-v1';this.contextRestoreCooldownFrames=0;this.pendingGovernorResize=false;this.graphicsRecovery={schema:'reborn-graphics-recovery-v1',state:'ready',attempts:0,failures:0,lastError:null,lastLossAt:0,lastRestoreAt:0,lossEpoch:0,restoredEpoch:0,resourcesReady:!!this.gl};V.useLegacy=!this.gl;
 if(this.gl){this.gpuStaticBufferBytes=Object.values(R.geometries).reduce((sum,g)=>sum+(g.data?.byteLength||0),0);this.gpuTextureBytes=Array.from(this.textureRecords?.values?.()||[]).reduce((sum,item)=>sum+(item.bytes||0),0);this.gpuInstanceBufferBytes=Object.values(this.batches||{}).reduce((sum,b)=>sum+(b.capacity||0),0);this.updateRenderTargetEstimate();this.graphicsRecovery.resourcesReady=this.resourcesReady();}
 if(this.gl){this.canvas.addEventListener('webglcontextlost',e=>this.handleContextLost(e));this.canvas.addEventListener('webglcontextrestored',()=>this.handleContextRestored());}
 }
 handleContextLost(event){
  event?.preventDefault?.();this.contextLost=true;this.contextLosses++;this.pendingGovernorResize=false;
  this.graphicsRecovery={...this.graphicsRecovery,state:'lost',attempts:(this.graphicsRecovery.attempts||0)+1,lastError:null,lastLossAt:performance.now(),lossEpoch:this.contextEpoch||0,resourcesReady:false};
  root.dispatchEvent(new CustomEvent('reborn-context-lost',{detail:{losses:this.contextLosses,epoch:this.contextEpoch||0,recovery:this.graphicsRecoverySnapshot()}}));
 }
 handleContextRestored(){
  this.graphicsRecovery={...this.graphicsRecovery,state:'restoring',lastError:null,resourcesReady:false};
  try{
   this.contextLost=false;this.error=null;this.gpuMode='recovery';this.gpuFxDivider=Math.max(2,this.gpuFxDivider||1);this.contextRestoreCooldownFrames=90;this.pendingGovernorResize=false;
   this.initGL();this.safeResize('context-restored');this.contextRecoveries++;
   this.graphicsRecovery={...this.graphicsRecovery,state:'ready',lastRestoreAt:performance.now(),restoredEpoch:this.contextEpoch||0,resourcesReady:this.resourcesReady(),lastError:null};
   root.dispatchEvent(new CustomEvent('reborn-context-restored',{detail:{recoveries:this.contextRecoveries,epoch:this.contextEpoch||0,recovery:this.graphicsRecoverySnapshot()}}));
  }catch(error){
   this.error=String(error.message||error);this.contextLost=true;this.graphicsRecovery={...this.graphicsRecovery,state:'failed',failures:(this.graphicsRecovery.failures||0)+1,lastError:this.error,resourcesReady:false};
   root.dispatchEvent(new CustomEvent('reborn-context-failed',{detail:{message:this.error,recovery:this.graphicsRecoverySnapshot()}}));
  }
 }
 resourcesReady(){return !!(this.gl&&!this.gl.isContextLost?.()&&this.p?.p&&this.postProgram?.p&&this.targets?.main?.fbo&&this.shadowTarget?.fbo&&this.batches&&Object.keys(this.batches).length);}
 graphicsRecoverySnapshot(){return {...this.graphicsRecovery,nativeLossSupported:!!(!this.contextLost&&this.gl?.getExtension?.('WEBGL_lose_context')),contextLost:!!this.contextLost,contextEpoch:this.contextEpoch||0,contextLosses:this.contextLosses||0,contextRecoveries:this.contextRecoveries||0,cooldownFrames:Math.max(0,Math.round(this.contextRestoreCooldownFrames||0)),pendingGovernorResize:!!this.pendingGovernorResize};}
 safeResize(reason='runtime'){
  if(!this.gl)return this.resize();
  if(this.contextLost||this.gl.isContextLost?.()){this.pendingGovernorResize=true;this.graphicsRecovery={...this.graphicsRecovery,lastResizeReason:reason};return false;}
  try{const result=this.resize();this.graphicsRecovery={...this.graphicsRecovery,lastResizeReason:reason,lastError:null,resourcesReady:this.resourcesReady()};return result!==false;}
  catch(error){this.graphicsRecovery={...this.graphicsRecovery,lastError:String(error.message||error),lastResizeReason:reason,resourcesReady:false};throw error;}
 }
 gpuSettings(mode=this.gpuMode){
  const table={
   quality:{materialTier:2,lightBudget:8,batchBudget:64,drawBudget:170,textureLimit:2048,textureBudgetBytes:96*1024*1024,allocationBudgetBytes:176*1024*1024,pixelScale:1.12,dprScale:1.08,mirrorScale:.55,bloomScale:.26,shadowDesktop:1,shadowMobile:2,mirrorDesktop:1,mirrorMobile:2,bloomDesktop:1,bloomMobile:2,probeDesktop:1,probeMobile:6,probeSize:256,sprayDesktop:72,sprayMobile:38,rangeDesktop:760,rangeMobile:380,meshDesktop:3600,meshMobile:1100,fxDesktop:190,fxMobile:72,probeMix:1},
   balanced:{materialTier:1,lightBudget:6,batchBudget:46,drawBudget:128,textureLimit:1536,textureBudgetBytes:64*1024*1024,allocationBudgetBytes:120*1024*1024,pixelScale:1,dprScale:1,mirrorScale:.45,bloomScale:.22,shadowDesktop:1,shadowMobile:3,mirrorDesktop:1,mirrorMobile:3,bloomDesktop:1,bloomMobile:3,probeDesktop:2,probeMobile:10,probeSize:128,sprayDesktop:58,sprayMobile:30,rangeDesktop:680,rangeMobile:340,meshDesktop:3100,meshMobile:950,fxDesktop:155,fxMobile:56,probeMix:.78},
   recovery:{materialTier:1,lightBudget:4,batchBudget:34,drawBudget:96,textureLimit:1024,textureBudgetBytes:44*1024*1024,allocationBudgetBytes:82*1024*1024,pixelScale:.88,dprScale:.94,mirrorScale:.38,bloomScale:.18,shadowDesktop:2,shadowMobile:0,mirrorDesktop:2,mirrorMobile:4,bloomDesktop:2,bloomMobile:4,probeDesktop:5,probeMobile:0,probeSize:64,sprayDesktop:42,sprayMobile:22,rangeDesktop:590,rangeMobile:300,meshDesktop:2450,meshMobile:760,fxDesktop:116,fxMobile:42,probeMix:.52},
   lean:{materialTier:1,lightBudget:4,batchBudget:30,drawBudget:86,textureLimit:1024,textureBudgetBytes:40*1024*1024,allocationBudgetBytes:74*1024*1024,pixelScale:.80,dprScale:.90,mirrorScale:.34,bloomScale:.16,shadowDesktop:2,shadowMobile:0,mirrorDesktop:2,mirrorMobile:4,bloomDesktop:2,bloomMobile:4,probeDesktop:6,probeMobile:0,probeSize:64,sprayDesktop:36,sprayMobile:18,rangeDesktop:550,rangeMobile:285,meshDesktop:2200,meshMobile:690,fxDesktop:104,fxMobile:38,probeMix:.44},
   protect:{materialTier:0,lightBudget:2,batchBudget:24,drawBudget:58,textureLimit:768,textureBudgetBytes:28*1024*1024,allocationBudgetBytes:48*1024*1024,pixelScale:.62,dprScale:.80,mirrorScale:.25,bloomScale:.125,shadowDesktop:0,shadowMobile:0,mirrorDesktop:0,mirrorMobile:0,bloomDesktop:0,bloomMobile:0,probeDesktop:0,probeMobile:0,probeSize:0,sprayDesktop:22,sprayMobile:10,rangeDesktop:430,rangeMobile:235,meshDesktop:1500,meshMobile:500,fxDesktop:64,fxMobile:24,probeMix:0},
   compatibility:{materialTier:0,lightBudget:0,batchBudget:0,drawBudget:0,textureLimit:0,textureBudgetBytes:0,allocationBudgetBytes:0,pixelScale:1,dprScale:1,mirrorScale:0,bloomScale:0,shadowDesktop:0,shadowMobile:0,mirrorDesktop:0,mirrorMobile:0,bloomDesktop:0,bloomMobile:0,probeDesktop:0,probeMobile:0,probeSize:0,sprayDesktop:0,sprayMobile:0,rangeDesktop:0,rangeMobile:0,meshDesktop:0,meshMobile:0,fxDesktop:0,fxMobile:0,probeMix:0}
  };const chosen=table[mode]||table.balanced;return ULTRA&&mode==='quality'?{...chosen,...ULTRA_QUALITY}:chosen;
 }
 setGpuGovernor(state={}){
  const severity=RebornRuntimeIntegrity.GPU_SEVERITY;let next=this.gl?(state.mode||this.gpuMode||'balanced'):'compatibility';
  if(this.contextRestoreCooldownFrames>0&&(severity[next]??0)<severity.recovery)next='recovery';
  const changed=next!==this.gpuMode||state.force;this.gpuScore=Number.isFinite(state.score)?state.score:this.gpuScore;this.gpuFxDivider=Math.max(1,Math.floor(state.fxDivider||1));
  if(!changed||this.contextLost)return;this.gpuMode=next;this.gpuTransitions++;const cfg=this.gpuSettings();this.gpuMaterialTier=cfg.materialTier;this.gpuLightBudget=cfg.lightBudget;this.gpuBatchBudget=cfg.batchBudget;this.gpuDrawBudget=cfg.drawBudget;this.gpuTextureLimit=cfg.textureLimit;this.gpuTextureBudgetBytes=cfg.textureBudgetBytes;
  if(this.gl&&this.p){if(this.contextRestoreCooldownFrames>0)this.pendingGovernorResize=true;else{this.rebuildTextureBudget();this.safeResize('governor-transition');}}
 }
 budgetedSource(source){const width=source.naturalWidth||source.videoWidth||source.width||1,height=source.naturalHeight||source.videoHeight||source.height||1,limit=Math.max(2,this.gpuSettings().textureLimit||Math.max(width,height));if(Math.max(width,height)<=limit)return{source,width,height};const scale=limit/Math.max(width,height),canvas=document.createElement('canvas');canvas.width=Math.max(2,Math.round(width*scale));canvas.height=Math.max(2,Math.round(height*scale));const ctx=canvas.getContext('2d',{alpha:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,canvas.width,canvas.height);return{source:canvas,width:canvas.width,height:canvas.height};}
 uploadTextureSource(texture,source,repeat=false,key='texture'){const gl=this.gl;if(!gl||!texture||!source)return;const budgeted=this.budgetedSource(source);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,budgeted.source);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);if(ULTRA){const af=gl.getExtension('EXT_texture_filter_anisotropic');if(af)gl.texParameterf(gl.TEXTURE_2D,af.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(16,gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1));}const bytes=Math.ceil(budgeted.width*budgeted.height*4*4/3),record=this.textureRecords.get(texture)||{};Object.assign(record,{source,repeat,key,width:budgeted.width,height:budgeted.height,bytes});this.textureRecords.set(texture,record);this.gpuTextureBytes=Array.from(this.textureRecords.values()).reduce((sum,item)=>sum+(item.bytes||0),0);}
 rebuildTextureBudget(){if(!this.gl||!this.textureRecords)return;for(const [texture,record] of this.textureRecords)if(record.source&&this.gl.isTexture(texture))this.uploadTextureSource(texture,record.source,record.repeat,record.key);this.updateGpuAllocationEstimate();}
 updateGpuAllocationEstimate(){
  const cfg=this.gpuSettings();this.gpuBufferBytes=(this.gpuStaticBufferBytes||0)+(this.gpuInstanceBufferBytes||0);this.gpuEstimatedBytes=(this.gpuTextureBytes||0)+(this.gpuRenderTargetBytes||0)+(this.gpuBufferBytes||0);this.gpuBudgetPressure=cfg.allocationBudgetBytes?this.gpuEstimatedBytes/cfg.allocationBudgetBytes:0;
 }
 resourceEstimate(){const cfg=this.gpuSettings(),parts={sourceTextures:this.gpuTextureBytes||0,renderTargets:this.gpuRenderTargetBytes||0,staticGeometryBuffers:this.gpuStaticBufferBytes||0,instanceBuffers:this.gpuInstanceBufferBytes||0};return {schema:'reborn-resource-estimate-v1',status:this.gl?'estimated-not-driver-measured':'not-applicable-canvas',method:this.gpuResourceEstimateMethod,basis:'explicit WebGL allocation dimensions and buffer capacities',excludes:['driver allocation overhead','shader binaries','browser compositor surfaces','temporary driver copies'],bytes:{...parts,total:Object.values(parts).reduce((sum,value)=>sum+value,0)},renderTargetBreakdown:{...(this.gpuRenderTargetBreakdown||{})},budgetBytes:cfg.allocationBudgetBytes||0,pressure:Number((this.gpuBudgetPressure||0).toFixed(4))};}
 updateRenderTargetEstimate(){
  const colorBytes=this.floatTarget?8:4,b={scene:0,mirror:0,bloom:0,shadow:0,probe:0,msaa:0};
  if(this.targets?.main)b.scene=this.targets.main.w*this.targets.main.h*(colorBytes+(this.targets.main.depth?4:0));
  if(this.targets?.mirror)b.mirror=this.targets.mirror.w*this.targets.mirror.h*(colorBytes+(this.targets.mirror.depth?4:0));
  if(this.targets?.bloom)b.bloom+=this.targets.bloom.w*this.targets.bloom.h*colorBytes;
  if(this.targets?.blur)b.bloom+=this.targets.blur.w*this.targets.blur.h*colorBytes;
  if(this.shadowTarget)b.shadow=SHADOW_SIZE*SHADOW_SIZE*4;
  const probeSize=Math.max(0,this.probeSize||0),probeCount=(this.probeBuffers||[]).length;
  if(probeSize&&probeCount)b.probe=probeCount*(RebornRuntimeIntegrity.mipmappedTextureBytes(probeSize,probeSize,4)*6+probeSize*probeSize*2);
  if(this.msaa)b.msaa=(this.canvas.width||0)*(this.canvas.height||0)*(colorBytes+4)*(this.msaa.samples||0);
  this.gpuRenderTargetBreakdown=b;this.gpuRenderTargetBytes=Object.values(b).reduce((sum,value)=>sum+(Number(value)||0),0);this.updateGpuAllocationEstimate();
 }
 beginFrameAccounting(plan,cfg){this.frameAccounting={schema:this.renderAccountingSchema,frame:this.frameNumber,backend:'WebGL2',governorMode:this.gpuMode,planned:{drawBudget:cfg.drawBudget,passPlan:{shadow:!!plan.shadow,mirror:!!plan.mirror,probe:!!plan.probe,bloom:!!plan.bloom},budgetedDrawCalls:plan.predictedDrawCalls||0,candidateDrawCalls:plan.candidateDrawCalls||0},passes:{},totals:{drawCalls:0,instancedDrawCalls:0,fullscreenDrawCalls:0,trianglesSubmitted:0,instancesSubmitted:0,blits:0,mipmapGenerations:0},resourceEstimate:this.resourceEstimate(),withinPlan:true,withinBudget:true};}
 recordPass(name,detail={}){if(!this.frameAccounting)return null;const pass=this.frameAccounting.passes[name]||(this.frameAccounting.passes[name]={executed:false,drawCalls:0,trianglesSubmitted:0,instancesSubmitted:0,operations:0});Object.assign(pass,detail);return pass;}
 recordDraw(passName,kind,triangles=0,instances=0){this.drawCalls++;if(!this.frameAccounting)return;const pass=this.recordPass(passName,{executed:true});pass.drawCalls++;pass.trianglesSubmitted+=Math.max(0,triangles||0);pass.instancesSubmitted+=Math.max(0,instances||0);const totals=this.frameAccounting.totals;totals.drawCalls++;totals.trianglesSubmitted+=Math.max(0,triangles||0);totals.instancesSubmitted+=Math.max(0,instances||0);if(kind==='fullscreen')totals.fullscreenDrawCalls++;else totals.instancedDrawCalls++;}
 recordOperation(passName,kind,count=1){if(!this.frameAccounting)return;const pass=this.recordPass(passName,{executed:true});pass.operations=(pass.operations||0)+count;this.frameAccounting.totals[kind]=(this.frameAccounting.totals[kind]||0)+count;}
 finalizeFrameAccounting(cfg){
  if(!this.frameAccounting)return;const a=this.frameAccounting;a.resourceEstimate=this.resourceEstimate();a.matchesPlan=a.totals.drawCalls===a.planned.budgetedDrawCalls;a.withinPlan=a.matchesPlan;a.withinBudget=a.totals.drawCalls<=cfg.drawBudget||this.gpuDrawBudgetFloor>cfg.drawBudget;a.drawCallDelta=a.totals.drawCalls-a.planned.budgetedDrawCalls;if(!a.matchesPlan)this.accountingMismatchCount++;this.drawCalls=a.totals.drawCalls;
 }
 enforceBatchBudget(){
  const cfg=this.gpuSettings(),active=Object.entries(this.batches).filter(([,b])=>b.active>0),core=/^(box|cylinder|cone|body|cabin|gableRoof|hipRoof|wedge)$/;
  for(const [name,b] of active){
   const pending=b.pending||[];b.heroInstances=pending.reduce((n,o)=>n+(o.hero?1:0),0);b.missionInstances=pending.reduce((n,o)=>n+(o.missionCritical?1:0),0);b.studioInstances=pending.reduce((n,o)=>n+(o.studio?1:0),0);
   b.gpuRole=b.heroInstances?'hero':b.missionInstances?'mission':b.studioInstances?'studio':core.test(name)?'world-core':name==='fx_quad'?'fx':'decorative';
   b.gpuRequired=b.heroInstances>0||b.missionInstances>0||b.studioInstances>0;
   const explicit=b.gpuRole==='hero'?120000:b.gpuRole==='mission'?115000:b.gpuRole==='studio'?108000:b.gpuRole==='world-core'?12000:0;
   b.gpuPriority=explicit+(b.transparent?1600:0)+(name==='fx_quad'?-900:0)+Math.min(800,b.active)+(b.depth<120?500:0);
  }
  active.sort((a,b)=>b[1].gpuPriority-a[1].gpuPriority);
  const required=active.filter(([,b])=>b.gpuRequired),requested=Math.max(0,cfg.batchBudget||active.length),drawFloor=Math.max(1,(cfg.drawBudget||active.length)-2),limit=Math.min(active.length,Math.max(required.length,Math.min(requested,drawFloor))),keep=new Set(required.map(([name])=>name));
  for(const [name] of active)if(keep.size<limit)keep.add(name);
  this.activeBatchCount=active.length;this.renderedBatchCount=0;this.gpuBatchCulled=0;this.gpuBatchCulledInstances=0;this.heroRequiredBatches=0;this.heroRenderedBatches=0;this.heroMissingBatches=0;this.heroRequiredInstances=0;this.heroRenderedInstances=0;this.missionRequiredBatches=0;this.missionRenderedBatches=0;this.missionMissingBatches=0;this.missionRequiredInstances=0;this.missionRenderedInstances=0;
  for(const [name,b] of Object.entries(this.batches)){
   b.gpuEnabled=b.active>0&&keep.has(name);if(b.heroInstances>0||b.missionInstances>0)b.gpuEnabled=true;
   b.renderActive=b.gpuEnabled?b.active:0;
   if(b.gpuEnabled)this.renderedBatchCount++;else if(b.active){this.gpuBatchCulled++;this.gpuBatchCulledInstances+=b.active;}
   if(b.heroInstances>0){this.heroRequiredBatches++;this.heroRequiredInstances+=b.heroInstances;if(b.gpuEnabled){this.heroRenderedBatches++;this.heroRenderedInstances+=b.heroInstances;}else this.heroMissingBatches++;}
   if(b.missionInstances>0){this.missionRequiredBatches++;this.missionRequiredInstances+=b.missionInstances;if(b.gpuEnabled){this.missionRenderedBatches++;this.missionRenderedInstances+=b.missionInstances;}else this.missionMissingBatches++;}
  }
  this.heroBatchFloor=required.length;this.heroIntegrityOk=this.heroMissingBatches===0&&this.heroRequiredBatches===this.heroRenderedBatches&&this.heroRequiredInstances===this.heroRenderedInstances;this.missionIntegrityOk=this.missionMissingBatches===0&&this.missionRequiredBatches===this.missionRenderedBatches&&this.missionRequiredInstances===this.missionRenderedInstances;this.protectedVisibilityOk=this.heroIntegrityOk&&this.missionIntegrityOk;
 }
 batchDrawCounts(){let opaque=0,transparent=0,probe=0;for(const [name,b] of Object.entries(this.batches)){if(!b.renderActive)continue;if(b.transparent)transparent++;else{opaque++;if(b.gpuRole!=='hero'&&name!=='fx_quad')probe++;}}return{opaque,transparent,all:opaque+transparent,probe};}
 planGpuPasses(cfg){
  const counts=this.batchDrawCounts(),budget=Math.max(1,cfg.drawBudget||999999),q=this.settings?.quality||'auto',native=this.fullMapPassCosts?.()||{};
  const predict=plan=>{const value=RebornRuntimeIntegrity.predictRendererDrawCalls(counts,plan);return this.fullMapPrediction?.(value,plan)||value;};
  const shadowCadence=this.low?0:(this.mobileRenderer?cfg.shadowMobile:cfg.shadowDesktop),mirrorCadence=this.mobileRenderer?cfg.mirrorMobile:cfg.mirrorDesktop,bloomCadence=cfg.materialTier===0||this.low||this.settings?.reducedMotion?0:(this.mobileRenderer?cfg.bloomMobile:cfg.bloomDesktop),probeCadence=this.mobileRenderer?cfg.probeMobile:cfg.probeDesktop;
  this.shadowCadence=shadowCadence;this.mirrorCadence=mirrorCadence;this.bloomCadence=bloomCadence;this.probeCadence=probeCadence;
  const probeSize=Math.min(Q.sizeFor(q),cfg.probeSize||0),probeSignature=[this.presentation,this.studioRig||0,probeSize,this.settings?.weather||'rain',this.gpuMode].join(':');this.probeState?.invalidate(probeSignature);
  const probeReadyForFrame=!!probeSize&&!!probeCadence&&(!this.probeState?.ready||q==='high'||this.frameNumber%2===0);
  const due={shadow:!!shadowCadence&&this.frameNumber%shadowCadence===0,mirror:!!mirrorCadence&&this.frameNumber%mirrorCadence===0,probe:probeReadyForFrame&&this.frameNumber%probeCadence===0,bloom:!!bloomCadence&&this.frameNumber%bloomCadence===0};
  const empty={shadow:false,mirror:false,probe:false,bloom:false},base=predict(empty),candidate=predict(due),cost={shadow:counts.opaque+(native.shadow||0),mirror:counts.all+1+(native.mirror||0),probe:counts.probe+1+(native.probe||0),bloom:3},remaining={value:Math.max(0,budget-base.total)},plan={...empty};
  const order=this.gpuMode==='quality'?['shadow','mirror','bloom','probe']:['shadow','bloom','mirror','probe'];
  for(const name of order){if(!due[name])continue;if(cost[name]<=remaining.value){plan[name]=true;remaining.value-=cost[name];}else this.gpuPassSkips[name]=(this.gpuPassSkips[name]||0)+1;}
  const prediction=predict(plan);plan.predictedDrawCalls=prediction.total;plan.candidateDrawCalls=candidate.total;plan.prediction=prediction;plan.candidatePrediction=candidate;
  this.gpuDrawBudgetFloor=base.total;this.gpuDrawBudgetStatus=base.total>budget?'protected-floor':'within-target';this.gpuPassPlan={shadow:plan.shadow,mirror:plan.mirror,probe:plan.probe,bloom:plan.bloom,cost,mainCost:base.total,budget,remaining:remaining.value,predictedDrawCalls:prediction.total,candidateDrawCalls:candidate.total,prediction};return plan;
 }

 setWorld(world){
  const objects=R.buildWorld(world);this.world=world;this.static=objects;this.decorated=false;
  if(this.gl){this.initGL();this.safeResize('world-transition');}
  else {if(!world.northBerwick)this.static=decorate(world,this.static).concat(root.RebornArt.streetSigns(world));this.decorated=true;}
 }
 releaseDisposeGL(){const gl=this.gl;if(!gl)return;
  for(const batch of Object.values(this.batches||{})){if(batch.vao)gl.deleteVertexArray(batch.vao);if(batch.instances)gl.deleteBuffer(batch.instances);if(batch.vertices)gl.deleteBuffer(batch.vertices);}
  for(const key of ['p','probeProgram','sky','shadowProgram','bloomProgram','postProgram']){if(this[key]?.p)gl.deleteProgram(this[key].p);this[key]=null;}
  for(const key of ['envTex','studioTex','storyTex','atlasTex','townTex']){if(this[key])gl.deleteTexture(this[key]);this[key]=null;}
  for(const target of [...Object.values(this.targets||{}),...(this.probeBuffers||[]),...(this.shadowTarget?[this.shadowTarget]:[])]){if(target.texture)gl.deleteTexture(target.texture);if(target.fbo)gl.deleteFramebuffer(target.fbo);if(target.depth)gl.deleteRenderbuffer(target.depth);}
  if(this.msaa){gl.deleteFramebuffer(this.msaa.fbo);gl.deleteRenderbuffer(this.msaa.color);gl.deleteRenderbuffer(this.msaa.depth);}
  this.targets=null;this.probeBuffers=[];this.shadowTarget=null;this.msaa=null;this.batches={};this.textureRecords=new Map();this.gpuTextureBytes=0;this.gpuRenderTargetBytes=0;this.gpuBufferBytes=0;this.gpuStaticBufferBytes=0;this.gpuInstanceBufferBytes=0;this.gpuRenderTargetBreakdown={scene:0,mirror:0,bloom:0,shadow:0,probe:0,msaa:0};
 }
 initGL(){const gl=this.gl;if(!gl||gl.isContextLost?.())throw new Error('WebGL2 context is unavailable');this.contextEpoch=(this.contextEpoch||0)+1;this.releaseDisposeGL();this.floatTarget=!!gl.getExtension('EXT_color_buffer_float');gl.getExtension('OES_texture_float_linear');this.p=program(gl,SCENE_VS,SCENE_FS);this.probeProgram=program(gl,SCENE_VS,PROBE_FS);this.probeState=new Q.ProbeState();this.probeBuffers=[this.createProbe(1),this.createProbe(1)];this.probeSize=1;this.sky=program(gl,FULL_VS,SKY_FS);this.shadowProgram=program(gl,SHADOW_VS,SHADOW_FS);this.bloomProgram=program(gl,FULL_VS,BLOOM_FS);this.postProgram=program(gl,FULL_VS,POST_FS);
 if(!this.decorated){this.static=this.world.northBerwick?this.static:decorate(this.world,this.static).concat(root.RebornArt.streetSigns(this.world));this.studioObjects=root.RebornArt.studio();this.decorated=true;}
 this.batches={};this.gpuStaticBufferBytes=0;this.lamps=this.static.filter(o=>{const ground=this.world?.fullMap?(root.RebornFullMap?.heightAt(o.x,o.z)||0):0;return o.y-ground>6&&o.y-ground<8&&o.surface?.[0]===M.LAMP;});
 for(const[name,g]of Object.entries(R.geometries)){
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);const vertices=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vertices);gl.bufferData(gl.ARRAY_BUFFER,g.data,gl.STATIC_DRAW);this.gpuStaticBufferBytes+=g.data?.byteLength||0;gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
  const instances=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,instances);for(let i=0;i<4;i++){gl.enableVertexAttribArray(2+i);gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,96,i*16);gl.vertexAttribDivisor(2+i,1);}for(let i=6;i<=7;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,96,(i-2)*16);gl.vertexAttribDivisor(i,1);}
  this.batches[name]={vao,instances,vertices,count:g.data.length/6,triangleCount:g.data.length/18,statics:this.static.filter(o=>o.mesh===name),studioStatics:this.studioObjects.filter(o=>o.mesh===name),capacity:0,active:0,renderActive:0,gpuEnabled:true,gpuPriority:0,gpuRole:'inactive',gpuRequired:false,heroInstances:0,missionInstances:0,studioInstances:0,transparent:name==='fx_quad'||/^hero_(windshield|backglass|glass)/.test(name)||V.meta?.[name]?.material===M.GLASS};
 }
 gl.bindVertexArray(null);this.envTex=this.canvasTexture(root.RebornArt.environment(false),true,'road-environment');this.studioTex=this.canvasTexture(root.RebornArt.environment(true),true,'studio-environment');this.storyTex=this.canvasTexture(root.RebornArt.storyAtlas(),false,'story-atlas');this.atlasTex=this.canvasTexture(atlasCanvas(),false,'vehicle-atlas');this.townTex=this.remoteTexture('assets/worlds/north-berwick/facades-atlas.webp','#6c6258','town-facade-atlas');this.targets=null;this.msaa=null;
 const shadow=gl.createFramebuffer(),tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,SHADOW_SIZE,SHADOW_SIZE,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,shadow);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Shadow framebuffer unavailable');this.shadowTarget={fbo:shadow,texture:tex,w:SHADOW_SIZE,h:SHADOW_SIZE};gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);this.frameNumber=0;this.timings={};this.gpuInstanceBufferBytes=0;this.updateRenderTargetEstimate();this.error=null;
 }
 createProbe(size){const gl=this.gl,texture=gl.createTexture(),fbo=gl.createFramebuffer(),depth=gl.createRenderbuffer();
 gl.bindTexture(gl.TEXTURE_CUBE_MAP,texture);for(let i=0;i<6;i++)gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_CUBE_MAP,axis,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
 gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X,texture,0);
 const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);if(status!==gl.FRAMEBUFFER_COMPLETE){gl.deleteTexture(texture);gl.deleteFramebuffer(fbo);gl.deleteRenderbuffer(depth);throw new Error('Local reflection framebuffer unavailable ('+status+')');}gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {texture,fbo,depth,w:size,h:size};
 }
 drawSky(target,vp,mirror=0,passName='main'){const gl=this.gl,a=this.atmosphere;gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);gl.useProgram(this.sky.p);gl.uniformMatrix4fv(this.sky.u('uInvVP'),false,Q.inverse(vp));gl.uniform3fv(this.sky.u('uSkyTop'),a.skyTop);gl.uniform3fv(this.sky.u('uSkyHorizon'),a.skyHorizon);gl.uniform3fv(this.sky.u('uFogColor'),a.fogColor);gl.uniform3fv(this.sky.u('uSunDirection'),a.sunDirection);gl.uniform3fv(this.sky.u('uSunColor'),a.sunColor);gl.uniform1f(this.sky.u('uSunIntensity'),a.sunIntensity);gl.uniform1f(this.sky.u('uNight'),this.night);gl.uniform1f(this.sky.u('uRain'),this.rain);gl.uniform1f(this.sky.u('uWeatherFog'),a.weatherFog);gl.uniform1f(this.sky.u('uCloud'),a.cloud);gl.uniform1f(this.sky.u('uSnow'),a.groundSnow);gl.uniform1f(this.sky.u('uTime'),this.time||0);gl.uniform1i(this.sky.u('uMirror'),mirror);gl.uniform1i(this.sky.u('uStudio'),this.presentation==='studio'?1:0);gl.drawArrays(gl.TRIANGLES,0,3);this.recordDraw(passName,'fullscreen',1,1);gl.enable(gl.DEPTH_TEST);}
 renderProbe(allowed=true){const gl=this.gl,q=this.settings?.quality||'auto',cfg=this.gpuSettings(),requested=Q.sizeFor(q),size=Math.min(requested,cfg.probeSize||0),car=this.car||{x:300,z:315};
 this.probeState.invalidate([this.presentation,this.studioRig||0,size,this.settings?.weather||'rain',this.gpuMode].join(':'));this.probeCadence=this.mobileRenderer?cfg.probeMobile:cfg.probeDesktop;
 if(!allowed||size===0||this.probeCadence===0){this.recordPass('probe',{executed:false});return false;}
 if(size!==this.probeSize){for(const b of this.probeBuffers){gl.deleteTexture(b.texture);gl.deleteFramebuffer(b.fbo);gl.deleteRenderbuffer(b.depth);}this.probeBuffers=[this.createProbe(size),this.createProbe(size)];this.probeSize=size;this.updateRenderTargetEstimate();}
 const next=this.probeState.next(this.frameNumber,[car.x,(this.world?.fullMap&&this.presentation!=='studio'?(this.northBerwickElevation||0):0)+1.55,car.z],q);if(!next){this.recordPass('probe',{executed:false});return false;}
 const write=this.probeBuffers[1],vp=R.mul(R.perspective(Math.PI/2,1,.15,this.presentation==='studio'?60:1000),Q.faceView(next.center,next.face));
 gl.bindFramebuffer(gl.FRAMEBUFFER,write.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+next.face,write.texture,0);gl.viewport(0,0,size,size);gl.depthMask(true);gl.disable(gl.BLEND);gl.clearColor(...this.fogColor(),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 this.drawSky(write,vp,0,'probe');this.uniforms(this.probeProgram,vp,0,{...write,probeEye:next.center});
 for(const [name,b] of Object.entries(this.batches)){if(!b.renderActive||b.transparent||b.gpuRole==='hero'||name==='fx_quad')continue;gl.bindVertexArray(b.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,b.count,b.renderActive);this.recordDraw('probe','instanced',b.triangleCount*b.renderActive,b.renderActive);}
 gl.bindVertexArray(null);
 if(this.probeState.commit(next.face)){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,write.texture);gl.generateMipmap(gl.TEXTURE_CUBE_MAP);this.recordOperation('probe','mipmapGenerations');this.probeBuffers.reverse();}
 return true;
 }
 canvasTexture(canvas,repeat,key='generated'){const gl=this.gl,t=gl.createTexture();this.uploadTextureSource(t,canvas,repeat,key);return t;}
 remoteTexture(url,fallback='#777777',key='remote'){const gl=this.gl,epoch=this.contextEpoch,t=gl.createTexture(),c=document.createElement('canvas');c.width=c.height=2;const x=c.getContext('2d');x.fillStyle=fallback;x.fillRect(0,0,2,2);this.uploadTextureSource(t,c,false,key+'-placeholder');const image=new Image();image.decoding='async';image.onload=()=>{try{if(this.contextLost||epoch!==this.contextEpoch||!gl.isTexture(t))return;this.uploadTextureSource(t,image,false,key);this.updateGpuAllocationEstimate();}catch(_e){}};image.src=url;return t;}
 createTarget(w,h,depth=false){const gl=this.gl;
 const attempt=useFloat=>{const fbo=gl.createFramebuffer(),texture=gl.createTexture(),internal=useFloat?gl.RGBA16F:gl.RGBA8,type=useFloat?gl.HALF_FLOAT:gl.UNSIGNED_BYTE;gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,gl.RGBA,type,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);let z=null;if(depth){z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);}const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);if(status!==gl.FRAMEBUFFER_COMPLETE){if(z)gl.deleteRenderbuffer(z);gl.deleteTexture(texture);gl.deleteFramebuffer(fbo);return {status};}return {fbo,texture,depth:z,w,h,status};};
 let result=attempt(!!this.floatTarget);if(!result.fbo&&this.floatTarget){this.floatTarget=false;this.gpuFramebufferFallbacks++;result=attempt(false);}if(!result.fbo)throw new Error('Scene framebuffer unavailable ('+result.status+')');return result;
 }
 resize(){
 if(!this.gl)return super.resize();if(this.contextLost||this.gl.isContextLost?.()){this.pendingGovernorResize=true;return false;}
 const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight;this.w=w;this.h=h;const coarse=matchMedia('(pointer:coarse)').matches||Math.min(w,h)<520;this.mobileRenderer=coarse;this.dynamicTier=coarse?'mobile':'desktop';const tier=this.qualityHint||'auto',cfg=this.gpuSettings();
 const baseBudget=coarse?(tier==='high'?1120000:tier==='low'?300000:600000):(ULTRA&&tier!=='low'?8300000:tier==='high'?3900000:tier==='low'?600000:2250000),pixelScale=tier==='low'?Math.min(1,cfg.pixelScale):cfg.pixelScale,budget=Math.max(220000,Math.round(baseBudget*pixelScale));const baseCap=coarse?(tier==='high'?1.04:tier==='low'?.70:.90):(ULTRA&&tier!=='low'?2.4:tier==='high'?2:tier==='low'?1:1.58),cap=Math.max(.56,baseCap*cfg.dprScale);
 this.renderBudgetPixels=budget;this.renderDprCap=cap;this.gpuMaterialTier=cfg.materialTier;this.gpuLightBudget=cfg.lightBudget;this.gpuBatchBudget=cfg.batchBudget;this.gpuDrawBudget=cfg.drawBudget;this.gpuTextureLimit=cfg.textureLimit;this.gpuTextureBudgetBytes=cfg.textureBudgetBytes;
 const dpr=Math.max(.52,Math.min((devicePixelRatio||1)*(this.gpuMode==='quality'?SUPERSAMPLE:1),cap,Math.sqrt(budget/Math.max(1,w*h))))*this.scale;this.canvas.width=Math.max(1,Math.round(w*dpr));this.canvas.height=Math.max(1,Math.round(h*dpr));this.lastCanvasPixels=this.canvas.width*this.canvas.height;this.proj=R.perspective((h>w?65:58)*Math.PI/180,w/h,.12,FAR_PLANE);
 if(this.gl&&this.p){const gl=this.gl;if(this.msaa){gl.deleteFramebuffer(this.msaa.fbo);gl.deleteRenderbuffer(this.msaa.color);gl.deleteRenderbuffer(this.msaa.depth);this.msaa=null;}if(this.targets)for(const t of Object.values(this.targets)){gl.deleteTexture(t.texture);gl.deleteFramebuffer(t.fbo);if(t.depth)gl.deleteRenderbuffer(t.depth);}const cw=this.canvas.width,ch=this.canvas.height,ms=cfg.mirrorScale,bs=cfg.bloomScale;this.targets={main:this.createTarget(cw,ch,true),mirror:this.createTarget(Math.max(1,Math.round(cw*ms)),Math.max(1,Math.round(ch*ms)),true),bloom:this.createTarget(Math.max(1,Math.round(cw*bs)),Math.max(1,Math.round(ch*bs))),blur:this.createTarget(Math.max(1,Math.round(cw*bs)),Math.max(1,Math.round(ch*bs)))};
  const format=this.floatTarget?gl.RGBA16F:gl.RGBA8;let supported=[];try{supported=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)||[]);}catch(_e){}const allowMsaa=!coarse&&cfg.materialTier>0&&this.gpuMode!=='lean'&&this.gpuMode!=='recovery'&&tier!=='low'&&!(tier==='auto'&&this.scale<.85),samples=!allowMsaa?0:(this.gpuMode==='quality'?Math.min(ULTRA?8:4,supported[0]||0):(supported.includes(2)?2:Math.min(2,supported[0]||0)));
  if(samples>1){const fbo=gl.createFramebuffer(),color=gl.createRenderbuffer(),depth=gl.createRenderbuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindRenderbuffer(gl.RENDERBUFFER,color);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,cw,ch);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color);gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.DEPTH_COMPONENT24,cw,ch);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE)this.msaa={fbo,color,depth,samples};else{gl.deleteFramebuffer(fbo);gl.deleteRenderbuffer(color);gl.deleteRenderbuffer(depth);}}
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);this.updateRenderTargetEstimate();
 }
 return true;
 }
 update(sim,dt,settings){const vehicleTier=settings.quality==='low'||this.mobileRenderer?'lowerMobile':settings.quality==='high'||this.gpuMode==='quality'?'richDesktop':'balanced';V.setQualityTier?.(vehicleTier);super.update(sim,dt,{...settings,qualityTier:vehicleTier});this.night=this.atmosphere.night;this.rain=Math.max(this.atmosphere.rain,this.atmosphere.freezing,this.atmosphere.wetness*.72);this.climate=this.atmosphere;this.car=sim.car;this.settings=settings;this.brake=sim.car.braking?1:0;this.low=settings.quality==='low'||(settings.quality==='auto'&&this.mobileRenderer&&this.scale<.98);if(this.presentation==='studio'&&this.gl){this.dynamic=V.objects(sim.car,sim.time);this.spray=[];this.particles=[];}
 if(this.presentation!=='studio'&&this.storyGoal){const p=this.storyGoal;for(const side of [-1,1]){const o=R.object('box',p.x+side*6.8,2.8,p.z,.15,5.3,.15,'#ddba76');o.surface=[M.LAMP,.5,0,1.3];o.missionCritical=true;this.dynamic.push(o);}const bar=R.object('box',p.x,5.4,p.z,13.8,.13,.13,'#ddba76');bar.surface=[M.LAMP,.5,0,1.3];bar.missionCritical=true;this.dynamic.push(bar);}
 // Coarse LOD keeps a bounded set of distant vehicles and buildings. The hero stays detailed.
 if(this.gl){
  this.dynamic=this.dynamic.filter(o=>!o.fxParticle);this.spray=this.spray||[];
  if(this.presentation!=='studio'&&!settings.reducedMotion&&this.rain>.1&&Math.abs(sim.car.forwardSpeed)>4&&this.spray.length<Math.max(6,Math.floor((this.mobileRenderer?this.gpuSettings().sprayMobile:this.gpuSettings().sprayDesktop)/Math.max(1,this.gpuFxDivider||1)))){const f=[Math.sin(sim.car.yaw),-Math.cos(sim.car.yaw)],r=[Math.cos(sim.car.yaw),Math.sin(sim.car.yaw)];for(const side of [-1,1])this.spray.push({x:sim.car.x-f[0]*1.65+r[0]*side*.82,z:sim.car.z-f[1]*1.65+r[1]*side*.82,y:.28,dx:-f[0]*1.8+r[0]*side*.5,dz:-f[1]*1.8+r[1]*side*.5,age:0});}
  for(const q of this.spray){q.age+=dt;q.x+=q.dx*dt;q.z+=q.dz*dt;q.y+=dt*.50;}this.spray=this.spray.filter(q=>q.age<.75);
  const v=this.view||[1,0,0,0,0,1,0,0,0,0,1,0];
  const sprite=(q,size,col)=>{const m=new Float32Array([v[0]*size,v[4]*size,v[8]*size,0,v[1]*size,v[5]*size,v[9]*size,0,v[2],v[6],v[10],0,q.x,q.y,q.z,1]);this.dynamic.push({mesh:'fx_quad',m,color:R.rgb(col),surface:[15,.9,0,0],x:q.x,y:q.y,z:q.z,radius:2});};
  if(!settings.reducedMotion){for(const q of this.spray)sprite(q,.20+q.age*1.05,'#a8c6d7');for(const q of this.particles)sprite(q,q.size+q.age*.55,q.boost?'#93d7e8':'#ae9f88');}
 }
 this.carTriangleCount=0;for(const o of this.dynamic)if(o.hero)this.carTriangleCount+=(R.geometries[o.mesh]?.data.length||0)/18;
 }
 fogColor(){return this.atmosphere?.fogColor||[.4,.45,.5];}
 upload(){const gl=this.gl,eye=this.eye,byMesh=new Map(),cfg=this.gpuSettings();this.releaseCulledInstances=0;this.maxSceneInstances=0;this.gpuInstanceBufferBytes=0;
  if(this.releaseStaticSource!==this.static){this.releaseStaticSource=this.static;this.releaseSceneIndex=new C.ReleaseUX.SceneIndex(this.static);}
  const configuredRange=this.mobileRenderer?cfg.rangeMobile:cfg.rangeDesktop,range=this.world.northBerwick?(this.low?Math.min(260,configuredRange):configuredRange):1250;this.visualRange=range;
  const candidates=this.presentation==='studio'?this.studioObjects:this.releaseSceneIndex.candidates(eye[0],eye[2],range);this.releaseCandidateCount=candidates.length;
  const add=o=>{if(!byMesh.has(o.mesh))byMesh.set(o.mesh,[]);byMesh.get(o.mesh).push(o);};for(const o of candidates)add(o);for(const o of this.dynamic)add(o);
  for(const[name,b]of Object.entries(this.batches)){
   let all=(byMesh.get(name)||[]).filter(o=>o.hero||o.missionCritical||o.studio||Math.hypot(o.x-eye[0],o.z-eye[2])<(this.world.northBerwick?range:(o.x>440?1250:this.low?300:510))+(o.radius||0));
   const rawCount=all.length,baseBudget=this.world.northBerwick?(this.mobileRenderer?cfg.meshMobile:cfg.meshDesktop):5000,meshBudget=name==='fx_quad'?(this.mobileRenderer?cfg.fxMobile:cfg.fxDesktop):baseBudget;
   if(all.length>meshBudget){const keep=[],rest=[];for(const o of all)(o.hero||o.missionCritical||o.studio||o.fxParticle?keep:rest).push(o);rest.sort((a,b)=>Math.hypot(a.x-eye[0],a.z-eye[2])-Math.hypot(b.x-eye[0],b.z-eye[2]));all=keep.concat(rest.slice(0,Math.max(0,meshBudget-keep.length)));}
   if(rawCount>all.length)this.releaseCulledInstances+=rawCount-all.length;this.maxSceneInstances=Math.max(this.maxSceneInstances,all.length);if(b.transparent)all.sort((a,b)=>Math.hypot(b.x-eye[0],b.y-eye[1],b.z-eye[2])-Math.hypot(a.x-eye[0],a.y-eye[1],a.z-eye[2]));b.depth=all.length?all.reduce((sum,o)=>sum+Math.hypot(o.x-eye[0],o.y-eye[1],o.z-eye[2]),0)/all.length:0;b.pending=all;b.active=all.length;
  }
  this.enforceBatchBudget();let instanceCount=0,triangles=0;
  for(const b of Object.values(this.batches)){const all=b.pending||[];if(!b.renderActive){b.pending=null;continue;}const length=all.length*24;if(!b.staging||b.staging.length<length){b.staging=new Float32Array(Math.ceil(length/4096)*4096);this.releaseBufferAllocations=(this.releaseBufferAllocations||0)+1;}const data=b.staging;let i=0;for(const o of all){data.set(o.m,i);data.set(o.color,i+16);if(o.echoTone&&this.echoMix>0&&this.presentation!=='studio')for(let j=0;j<3;j++)data[i+16+j]=C.lerp(o.color[j],o.echoTone[j],this.echoMix);data.set(o.surface||[0,.63,.05,Math.max(0,o.color[3])],i+20);i+=24;}gl.bindVertexArray(b.vao);gl.bindBuffer(gl.ARRAY_BUFFER,b.instances);if(data.byteLength>b.capacity){b.capacity=data.byteLength;gl.bufferData(gl.ARRAY_BUFFER,b.capacity,gl.DYNAMIC_DRAW);}gl.bufferSubData(gl.ARRAY_BUFFER,0,data.subarray(0,length));this.gpuInstanceBufferBytes+=b.capacity||data.byteLength;instanceCount+=all.length;triangles+=b.renderActive*b.triangleCount;b.pending=null;}
  gl.bindVertexArray(null);this.instanceCount=instanceCount;this.sceneTriangleCount=triangles;this.triangleCount=triangles;this.updateGpuAllocationEstimate();
 }
 drawBatches(shadow=false,passName=shadow?'shadow':'main'){const gl=this.gl;gl.disable(gl.BLEND);gl.depthMask(true);const draw=b=>{gl.bindVertexArray(b.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,b.count,b.renderActive);this.recordDraw(passName,'instanced',b.triangleCount*b.renderActive,b.renderActive);};for(const b of Object.values(this.batches)){if(!b.renderActive||b.transparent)continue;draw(b);}if(!shadow){gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);for(const b of Object.values(this.batches).filter(b=>b.renderActive&&b.transparent).sort((a,b)=>b.depth-a.depth))draw(b);gl.depthMask(true);gl.disable(gl.BLEND);}gl.bindVertexArray(null);}
 texture(unit,texture){const gl=this.gl;gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);}
 uniforms(p,vp,mirror,target){const gl=this.gl;gl.useProgram(p.p);gl.uniformMatrix4fv(p.u('uVP'),false,vp);gl.uniformMatrix4fv(p.u('uLightVP'),false,this.lightVP);gl.uniform3fv(p.u('uEye'),target.probeEye||(mirror?[this.eye[0],.31-this.eye[1],this.eye[2]]:this.eye));gl.uniform3fv(p.u('uFog'),this.fogColor());const a=this.atmosphere;gl.uniform3fv(p.u('uSunDirection'),a.sunDirection);gl.uniform3fv(p.u('uSunColor'),a.sunColor);gl.uniform3fv(p.u('uAmbientSky'),a.ambientSky);gl.uniform3fv(p.u('uAmbientGround'),a.ambientGround);gl.uniform1f(p.u('uSunIntensity'),a.sunIntensity);const fogRange=ultraFog(a);gl.uniform1f(p.u('uFogNear'),fogRange[0]);gl.uniform1f(p.u('uFogFar'),fogRange[1]);gl.uniform1f(p.u('uHeadlightStrength'),a.headlightStrength);gl.uniform1f(p.u('uNight'),this.presentation==='studio'?(this.studioRig===2?.25:.82):this.night);gl.uniform1f(p.u('uRain'),this.presentation==='studio'?0:this.rain);gl.uniform1f(p.u('uWeatherFog'),this.presentation==='studio'?0:this.atmosphere?.weatherFog||0);gl.uniform1f(p.u('uCloud'),this.presentation==='studio'?0:this.atmosphere?.cloud||0);gl.uniform1f(p.u('uSnow'),this.presentation==='studio'?0:this.atmosphere?.groundSnow||0);gl.uniform1f(p.u('uTime'),this.time||0);gl.uniform1i(p.u('uMirror'),mirror);gl.uniform1i(p.u('uStudio'),this.presentation==='studio'?1:0);gl.uniform1f(p.u('uWetPaint'),this.presentation==='studio'?(this.studioWet?1:0):this.rain);gl.uniform1i(p.u('uShadowOn'),this.low||this.shadowCadence===0?0:1);gl.uniform1f(p.u('uShadowTexel'),1/SHADOW_SIZE);gl.uniform2f(p.u('uSize'),target.w,target.h);const gpu=this.gpuSettings();gl.uniform1i(p.u('uMaterialTier'),gpu.materialTier);gl.uniform1i(p.u('uLightBudget'),gpu.lightBudget);
 const car=this.car||{x:100,z:315,yaw:0};gl.uniform1f(p.u('uGroundHeight'),this.world?.fullMap&&this.presentation!=='studio'?(this.northBerwickElevation||0):0);gl.uniform3f(p.u('uCar'),car.x,.134+(car.rallyBlend||0)*.15+(car.modeBlend||0)*.06,car.z);gl.uniform1f(p.u('uYaw'),car.yaw);gl.uniform1f(p.u('uBrake'),this.brake||0);
 const lamps=this.lamps.slice().sort((a,b)=>Math.hypot(a.x-car.x,a.z-car.z)-Math.hypot(b.x-car.x,b.z-car.z)).slice(0,gpu.lightBudget),positions=new Float32Array(24),colours=new Float32Array(24);for(let i=0;i<lamps.length;i++){positions.set([lamps[i].x,lamps[i].y,lamps[i].z],i*3);colours.set((i%3===0?[4.8,5.9,8.5]:[7.7,4.4,2.2]).map(value=>value*(.22+a.practicalStrength*.78)),i*3);}if(this.presentation==='studio'){
 const rig=[[car.x-4,4.3,car.z-3],[car.x+4,3.6,car.z-1],[car.x,5.8,car.z+2.7],[car.x-4,2.2,car.z+4.8],[car.x+3.4,4.6,car.z+3],[car.x,5.2,car.z-4.0],[car.x-1,3,car.z+7],[car.x+5,3,car.z+5]];
 for(let i=0;i<8;i++){positions.set(rig[i],i*3);let col=i===3?[2.8,3.6,5.0]:i%3===1?[3.6,3.4,3.2]:[4.9,5.2,5.7];if(this.studioRig===1)col=[col[0]*.55,col[1]*.79,col[2]*1.10];if(this.studioRig===2)col=[col[0]*1.18,col[1]*.89,col[2]*.63];colours.set(col,i*3);}
 }
 gl.uniform3fv(p.u('uLights[0]'),positions);gl.uniform3fv(p.u('uLightColors[0]'),colours);
 // Never sample the attachment currently being rendered. The mirror pass uses the inert environment texture.
 this.texture(0,mirror?this.envTex:this.targets.mirror.texture);this.texture(1,this.presentation==='studio'?this.studioTex:this.envTex);this.texture(2,this.shadowTarget.texture);this.texture(3,this.atlasTex);gl.uniform1i(p.u('uReflection'),0);gl.uniform1i(p.u('uEnv'),1);gl.uniform1i(p.u('uShadow'),2);gl.uniform1i(p.u('uAtlas'),3);this.texture(4,this.storyTex);gl.uniform1i(p.u('uStory'),4);this.texture(6,this.townTex);gl.uniform1i(p.u('uTown'),6);
 gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_CUBE_MAP,this.probeBuffers[0].texture);gl.uniform1i(p.u('uLocalEnv'),5);gl.uniform1f(p.u('uProbeMix'),(!this.low&&gpu.probeMix>0&&this.probeState.ready)?(this.presentation==='studio'?.38:.62)*gpu.probeMix:0);gl.uniform3fv(p.u('uProbeCenter'),this.probeState.publishedCenter||[car.x,(this.world?.fullMap&&this.presentation!=='studio'?(this.northBerwickElevation||0):0)+1.55,car.z]);
 }
 scenePass(target,vp,mirror,passName=mirror?'mirror':'main'){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,target===this.targets.main&&this.msaa&&!this.low?this.msaa.fbo:target.fbo);gl.viewport(0,0,target.w,target.h);gl.clearColor(...this.fogColor(),1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);this.drawSky(target,vp,mirror,passName);this.uniforms(this.p,vp,mirror,target);this.drawBatches(false,passName);}
 filter(source,target,direction,extract,passName='bloom'){const gl=this.gl,p=this.bloomProgram;gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.viewport(0,0,target.w,target.h);gl.useProgram(p.p);this.texture(0,source.texture);gl.uniform1i(p.u('uScene'),0);gl.uniform2fv(p.u('uDirection'),direction);gl.uniform1i(p.u('uExtract'),extract);gl.drawArrays(gl.TRIANGLES,0,3);this.recordDraw(passName,'fullscreen',1,1);}
 renderGL(){const gl=this.gl;if(this.contextLost||gl.isContextLost?.())return;
 if(this.contextRestoreCooldownFrames>0)this.contextRestoreCooldownFrames=Math.max(0,this.contextRestoreCooldownFrames-1);
 if(this.contextRestoreCooldownFrames===0&&this.pendingGovernorResize){this.pendingGovernorResize=false;try{this.rebuildTextureBudget();this.safeResize('deferred-governor-transition');}catch(error){this.error=String(error.message||error);this.contextLost=true;this.graphicsRecovery={...this.graphicsRecovery,state:'failed',failures:(this.graphicsRecovery.failures||0)+1,lastError:this.error,resourcesReady:false};root.dispatchEvent(new CustomEvent('reborn-context-failed',{detail:{message:this.error,recovery:this.graphicsRecoverySnapshot()}}));return;}}
 const car=this.car||{x:100,z:315},cfg=this.gpuSettings();this.frameNumber++;this.drawCalls=0;this.gpuDrawCallsSavedFrame=0;this.upload();
 const disabledBatches=Math.max(0,this.activeBatchCount-this.renderedBatchCount),sun=this.atmosphere.sunDirection,mapLighting=this.world?.fullMap&&this.presentation!=='studio',mapElevation=mapLighting?(this.northBerwickElevation||0):0,lightSign=mapLighting?1:-1,eye=[car.x+lightSign*sun[0]*SHADOW_LIFT,Math.max(mapElevation+32,mapElevation+(Number(car.y)||0)+lightSign*sun[1]*SHADOW_LIFT),car.z+lightSign*sun[2]*SHADOW_LIFT],target=[car.x,mapElevation,car.z],plan=this.planGpuPasses(cfg);this.beginFrameAccounting(plan,cfg);this.lightVP=R.mul(ortho(-SHADOW_EXTENT,SHADOW_EXTENT,-SHADOW_EXTENT,SHADOW_EXTENT,1,SHADOW_DEPTH),R.lookAt(eye,target));
 if(plan.shadow){gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowTarget.fbo);gl.viewport(0,0,SHADOW_SIZE,SHADOW_SIZE);gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(this.shadowProgram.p);gl.uniformMatrix4fv(this.shadowProgram.u('uVP'),false,this.lightVP);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.2,2.);this.drawBatches(true,'shadow');this.drawFullMapShadow?.(this.lightVP);gl.disable(gl.POLYGON_OFFSET_FILL);}else if(this.shadowCadence!==1)this.gpuDrawCallsSavedFrame+=this.renderedBatchCount;
 this.renderProbe(plan.probe);
 const mirror=new Float32Array([1,0,0,0,0,-1,0,0,0,0,1,0,0,.31,0,1]);if(plan.mirror){this.scenePass(this.targets.mirror,R.mul(this.vp,mirror),1,'mirror');this.texture(0,this.targets.mirror.texture);gl.generateMipmap(gl.TEXTURE_2D);this.recordOperation('mirror','mipmapGenerations');gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);}else if(this.mirrorCadence!==1)this.gpuDrawCallsSavedFrame+=this.renderedBatchCount+1;
 this.scenePass(this.targets.main,this.vp,0,'main');if(this.msaa&&!this.low){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.msaa.fbo);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.targets.main.fbo);gl.blitFramebuffer(0,0,this.canvas.width,this.canvas.height,0,0,this.canvas.width,this.canvas.height,gl.COLOR_BUFFER_BIT,gl.NEAREST);this.recordOperation('main','blits');}gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
 const modeBloom=cfg.materialTier===0?0:(this.mobileRenderer?(this.presentation==='studio'?.05:.10):(this.presentation==='studio'?.13:.25)),bloomPower=(this.low||this.settings?.reducedMotion)?0:modeBloom*this.atmosphere.bloomScale;if(plan.bloom){this.filter(this.targets.main,this.targets.bloom,[1/this.targets.main.w,1/this.targets.main.h],1,'bloom');this.filter(this.targets.bloom,this.targets.blur,[1/this.targets.bloom.w,0],0,'bloom');this.filter(this.targets.blur,this.targets.bloom,[0,1/this.targets.blur.h],0,'bloom');}else if(this.bloomCadence!==1){this.optimizedDrawCallsSaved=(this.optimizedDrawCallsSaved||0)+3;this.gpuDrawCallsSavedFrame+=3;}
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,this.canvas.width,this.canvas.height);const p=this.postProgram;gl.useProgram(p.p);this.texture(0,this.targets.main.texture);this.texture(1,this.targets.bloom.texture);gl.uniform1i(p.u('uScene'),0);gl.uniform1i(p.u('uBloom'),1);gl.uniform2f(p.u('uPixel'),1/this.canvas.width,1/this.canvas.height);gl.uniform1f(p.u('uBloomPower'),plan.bloom?bloomPower:0);gl.uniform1f(p.u('uNight'),this.night);gl.uniform1f(p.u('uTime'),this.time||0);gl.uniform1f(p.u('uExposure'),this.atmosphere.exposure);gl.uniform1f(p.u('uSaturation'),this.atmosphere.saturation);gl.uniform1f(p.u('uContrast'),this.atmosphere.contrast);gl.drawArrays(gl.TRIANGLES,0,3);this.recordDraw('post','fullscreen',1,1);
 this.finalizeFrameAccounting(cfg);this.gpuDrawCallsSavedFrame+=disabledBatches*Math.max(1,(plan.shadow?1:0)+(plan.mirror?1:0)+1);this.gpuDrawCallsSavedTotal+=this.gpuDrawCallsSavedFrame;this.gpuDrawBudgetOverage=Math.max(0,this.drawCalls-cfg.drawBudget);if(this.gpuDrawBudgetOverage>0)this.gpuDrawBudgetStatus=this.gpuDrawBudgetFloor>cfg.drawBudget?'protected-floor':'over-target';this.gpuFrameBudgetMiss=this.gpuDrawBudgetOverage>0||this.gpuBudgetPressure>1||!this.frameAccounting?.matchesPlan;if(this.gpuFrameBudgetMiss)this.gpuBudgetMisses++;this.graphicsRecovery={...this.graphicsRecovery,resourcesReady:this.resourcesReady(),lastError:null};
 }
 drawPlate(_car,overlay){if(this.gl){overlay.hidden=true;return;}super.drawPlate(_car,overlay);}
 renderSoftware(){super.renderSoftware();this.frameAccounting={schema:this.renderAccountingSchema,frame:this.frameNumber||0,backend:'Canvas 3D compatibility',status:'draw-counted-triangles-not-submitted-by-webgl',planned:null,passes:{compatibility:{executed:true,drawCalls:this.drawCalls||0}},totals:{drawCalls:this.drawCalls||0,instancedDrawCalls:0,fullscreenDrawCalls:0,trianglesSubmitted:null,instancesSubmitted:null,blits:0,mipmapGenerations:0},resourceEstimate:this.resourceEstimate(),matchesPlan:null,withinPlan:null,withinBudget:null};}
 diagnostics(){const cfg=this.gpuSettings(),accounting=this.frameAccounting,actualTriangles=accounting?.totals?.trianglesSubmitted;return {
 pipeline:this.kind,coachwork:'004 / continuous shoulder + closed rear face',gpuGovernor:this.gpuGovernor,governorPolicy:this.governorPolicy,heroIntegrity:this.heroIntegrity,heroIntegrityOk:!!this.heroIntegrityOk,protectedVisibilityOk:!!this.protectedVisibilityOk,
 heroRequiredBatches:this.heroRequiredBatches||0,heroRenderedBatches:this.heroRenderedBatches||0,heroMissingBatches:this.heroMissingBatches||0,heroRequiredInstances:this.heroRequiredInstances||0,heroRenderedInstances:this.heroRenderedInstances||0,
 missionRequiredBatches:this.missionRequiredBatches||0,missionRenderedBatches:this.missionRenderedBatches||0,missionMissingBatches:this.missionMissingBatches||0,missionRequiredInstances:this.missionRequiredInstances||0,missionRenderedInstances:this.missionRenderedInstances||0,missionIntegrityOk:!!this.missionIntegrityOk,
 heroBatchFloor:this.heroBatchFloor||0,heroSourcePrimitives:V.factoryStats?.().sourcePrimitives||0,heroMaterialBatches:V.factoryStats?.().materialBatches||0,heroOracleOk:!!V.factoryStats?.().oracleOk,heroOracleSchema:V.factoryStats?.().oracleSchema||null,heroOracleComponents:V.factoryStats?.().oracleComponents||0,heroOracleVertices:V.factoryStats?.().oracleVertices||0,heroOracleTriangles:V.factoryStats?.().oracleTriangles||0,heroHashVerified:V.factoryStats?.().hashVerified??null,heroOracleError:V.factoryStats?.().oracleError||null,
 gpuDrawBudgetFloor:this.gpuDrawBudgetFloor||0,gpuDrawBudgetOverage:this.gpuDrawBudgetOverage||0,gpuDrawBudgetStatus:this.gpuDrawBudgetStatus||'unmeasured',gpuPassPlan:this.gpuPassPlan||null,gpuPassSkips:{...(this.gpuPassSkips||{})},gpuMode:this.gpuMode,gpuScore:Number((this.gpuScore||0).toFixed(1)),gpuMaterialTier:cfg.materialTier,gpuLightBudget:cfg.lightBudget,gpuBatchBudget:cfg.batchBudget,gpuDrawBudget:cfg.drawBudget,gpuFxDivider:this.gpuFxDivider||1,gpuTextureLimit:cfg.textureLimit,gpuTextureBytes:this.gpuTextureBytes||0,gpuTextureBudgetBytes:cfg.textureBudgetBytes,gpuRenderTargetBytes:this.gpuRenderTargetBytes||0,gpuBufferBytes:this.gpuBufferBytes||0,gpuEstimatedBytes:this.gpuEstimatedBytes||0,gpuEstimateStatus:this.gl?'estimated-not-driver-measured':'not-applicable-canvas',gpuBudgetPressure:Number((this.gpuBudgetPressure||0).toFixed(3)),gpuBudgetMisses:this.gpuBudgetMisses||0,gpuTransitions:this.gpuTransitions||0,gpuFramebufferFallbacks:this.gpuFramebufferFallbacks||0,gpuBatchCulled:this.gpuBatchCulled||0,gpuBatchCulledInstances:this.gpuBatchCulledInstances||0,gpuDrawCallsSaved:this.gpuDrawCallsSavedFrame||0,gpuDrawCallsSavedTotal:this.gpuDrawCallsSavedTotal||0,activeBatches:this.activeBatchCount||0,renderedBatches:this.renderedBatchCount||0,
 frameAccounting:accounting?JSON.parse(JSON.stringify(accounting)):null,accountingMismatchCount:this.accountingMismatchCount||0,resourceEstimate:this.resourceEstimate(),graphicsRecovery:this.graphicsRecoverySnapshot(),localReflections:this.gl?{...this.probeState.diagnostics(),enabled:cfg.probeSize>0&&!this.low,size:cfg.probeSize>0?this.probeSize:0,doubleBuffered:true}:null,
 atmosphere:this.atmosphere?JSON.parse(JSON.stringify(this.atmosphere)):null,presentation:this.presentation||'road',studioRig:this.studioRig||0,paintWet:this.presentation==='studio'?!!this.studioWet:this.rain>.1,storySigns:!!this.storyTex,normalHandedness:'corrected',cameraEye:[...(this.eye||[])],braking:!!this.brake,initializationError:this.error||null,antialiasing:this.msaa&&!this.low?this.msaa.samples+'x MSAA':'post-process',hdr:this.gl?this.floatTarget:false,wetReflections:!!this.gl&&cfg.materialTier>0,shadowMap:this.gl&&this.shadowCadence?'1024 PCF / governed cadence':'off',drawCalls:this.drawCalls||0,triangles:Number.isFinite(actualTriangles)?actualTriangles:(this.triangleCount||0),sceneTriangles:this.triangleCount||0,heroTriangles:this.carTriangleCount||0,instances:this.instanceCount||0,sprayParticles:this.spray?.length||0,
 contextLost:!!this.contextLost,contextEpoch:this.contextEpoch||0,contextLosses:this.contextLosses||0,contextRecoveries:this.contextRecoveries||0,adaptiveTier:this.dynamicTier||'desktop',canvasPixels:this.lastCanvasPixels||0,visualUpgrade:this.visualUpgrade||'adaptive-lod-v2',renderOptimizer:this.renderOptimizer||'shadow-bloom-scheduler-v1',renderBudgetPixels:this.renderBudgetPixels||0,renderDprCap:this.renderDprCap||0,visualRange:this.visualRange||0,culledInstances:this.releaseCulledInstances||0,maxSceneInstances:this.maxSceneInstances||0,shadowCadence:this.shadowCadence||0,mirrorCadence:this.mirrorCadence||0,bloomCadence:this.bloomCadence||0,probeCadence:this.probeCadence||0,optimizedDrawCallsSaved:this.optimizedDrawCallsSaved||0
 };}
}
R.Renderer=PolishedRenderer;R.Graphics={M,SCENE_VS,SCENE_FS,SKY_FS,POST_FS,PROBE_FS,decorate,atlasCanvas,envCanvas};
})(globalThis);

