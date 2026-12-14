(function(root){
 'use strict';
 function newId(){return root.crypto?.randomUUID?.()??('fare-'+Date.now()+'-'+Math.random().toString(36).slice(2));}
 function events(p,city){
  if(!p||!Array.isArray(p.dest)||p.dest.length!==2||!p.dest.every(Number.isInteger))return [];
  const fare=p.hubFareId||(p.hubFareId=newId());
  const destination=JSON.stringify([String(city??''),...p.dest]);
  return [{type:'hub-achievement-progress',eventId:'fare-delivered',occurrenceId:fare},{type:'hub-achievement-progress',eventId:'destination-visited',occurrenceId:destination}].filter(e=>typeof e.occurrenceId==='string'&&e.occurrenceId.length<=120);
 }
 function delivered(p,city){
  if(!root.parent||root.parent===root)return;
  for(const e of events(p,city))try{root.parent.postMessage(e,root.location.origin)}catch(_){}
 }
 const api={newId,events,delivered};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.SwitchCabAchievements=api;
})(typeof window==='object'?window:globalThis);
