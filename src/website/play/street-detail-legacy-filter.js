/* Suppress superseded authored attachments only while native street landmarks
 * are active. This does not mutate old presentation modules or their contracts. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.RebornStreetDetailLegacyFilter=api;
})(globalThis,function(){
  'use strict';
  // Affected props all use kind "dressing". Critical flags describe the old
  // presentation tiers, not gameplay. Match source, reviewed cluster and ID.
  const RULES=Object.freeze([
    Object.freeze({source:'expansion',cluster:'town-office-police',landmark:'town-office-police',
      prefixes:Object.freeze(['town-window-','town-entry-','town-office-sign-']),ids:Object.freeze([])}),
    Object.freeze({source:'expansion',cluster:'cumberland-farms',landmark:'cumberland-farms',
      prefixes:Object.freeze(['cumberland-window-','cumberland-fuel-canopy-','cumberland-pump-','cumberland-bollard-']),
      ids:Object.freeze(['cumberland-door','cumberland-sign-band'])}),
    Object.freeze({source:'expansion',cluster:'fire-department',landmark:'fire-department',
      prefixes:Object.freeze(['fire-bay-','fire-apron-line-']),ids:Object.freeze(['fire-sign-band','fire-apron'])}),
    Object.freeze({source:'presentation',cluster:'mill',landmark:'olde-woolen-mill',
      prefixes:Object.freeze(['mill-window-','mill-pilaster-','mill-loading-door-','mill-door-slat-','mill-canopy-post-']),
      ids:Object.freeze(['mill-entry-canopy'])})
  ]);
  function active(world){
    const detail=world?.fullMap?.streetDetail;
    return world?.northBerwick===true&&world?.fullMapNativeRenderer===true&&
      detail?.landmarks===6&&detail?.exteriorOnly===true;
  }
  function replacementFor(object){
    if(!object||object.missionCritical===true)return null;
    for(const rule of RULES){
      const expansion=rule.source==='expansion';
      if(object[expansion?'northBerwickWorldExpansion':'northBerwickPresentation']!==true)continue;
      if(object[expansion?'worldExpansionCluster':'presentationCluster']!==rule.cluster)continue;
      const id=object[expansion?'worldExpansionId':'presentationId'];
      if(typeof id!=='string')continue;
      if(rule.ids.includes(id)||rule.prefixes.some(prefix=>id.startsWith(prefix)))return rule.landmark;
    }
    return null;
  }
  function keep(object,world){return !active(world)||replacementFor(object)===null;}
  return Object.freeze({schema:'reborn-street-legacy-filter-v1',rules:RULES,active,replacementFor,keep});
});
