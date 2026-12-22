/* Exact horizontal footprint contact for the surveyed North Berwick source.
 * Original rectangle collision remains the default for other worlds. */
(function(root,factory){'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.RebornMapCollision=api;})(globalThis,function(){
 'use strict';
 function ringContains(ring,x,z){let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
 function inside(polygons,x,z){for(const rings of polygons){if(!rings.length||!ringContains(rings[0],x,z))continue;if(!rings.slice(1).some(r=>ringContains(r,x,z)))return true;}return false;}
 function closest(polygons,x,z){let result=null;for(const rings of polygons)for(const ring of rings)for(let i=1;i<ring.length;i++){const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],den=dx*dx+dz*dz;if(den<1e-12)continue;const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/den)),qx=a[0]+t*dx,qz=a[1]+t*dz,d=Math.hypot(x-qx,z-qz);if(!result||d<result.distance)result={x:qx,z:qz,distance:d,dx,dz};}return result;}
 function contact(object,x,z,radius=0){const polygons=object.surveyPolygons;if(!Array.isArray(polygons)||!Number.isFinite(x)||!Number.isFinite(z))return null;const c=closest(polygons,x,z);if(!c)return null;const solid=inside(polygons,x,z),r=Math.max(0,Number(radius)||0);if(!solid&&c.distance>=r)return null;let nx,nz;if(c.distance>1e-8){const sign=solid?-1:1;nx=(x-c.x)/c.distance*sign;nz=(z-c.z)/c.distance*sign;}else{const length=Math.hypot(c.dx,c.dz);nx=-c.dz/length;nz=c.dx/length;if(inside(polygons,x+nx*.01,z+nz*.01)){nx=-nx;nz=-nz;}}
 return {normalX:nx,normalZ:nz,penetration:solid?r+c.distance:r-c.distance,closestX:c.x,closestZ:c.z,surveyFootprint:true};}
 function contains(object,x,z,padding=0){if(inside(object.surveyPolygons,x,z))return true;if(padding<=0)return false;const c=closest(object.surveyPolygons,x,z);return !!c&&c.distance<=padding;}
 function cross(ax,az,bx,bz){return ax*bz-az*bx;}
 function intersects(object,a,b,padding=0){if(contains(object,a.x,a.z,padding)||contains(object,b.x,b.z,padding))return true;const dx=b.x-a.x,dz=b.z-a.z;for(const rings of object.surveyPolygons)for(const ring of rings)for(let i=1;i<ring.length;i++){const p=ring[i-1],q=ring[i],ex=q[0]-p[0],ez=q[1]-p[1],den=cross(dx,dz,ex,ez);if(Math.abs(den)<1e-12)continue;const ox=p[0]-a.x,oz=p[1]-a.z,t=cross(ox,oz,ex,ez)/den,u=cross(ox,oz,dx,dz)/den;if(t>=0&&t<=1&&u>=0&&u<=1)return true;}
 // Segment padding is only used by visibility/clearance paths, not the car's
 // fixed-step contact solver. Sample at sub-radius spacing for those paths.
 if(padding>0){const steps=Math.min(8192,Math.ceil(Math.hypot(dx,dz)/Math.max(.1,padding*.5)));for(let i=1;i<steps;i++)if(contains(object,a.x+dx*i/steps,a.z+dz*i/steps,padding))return true;}return false;}
 return Object.freeze({inside,closest,contact,contains,intersects});
});
