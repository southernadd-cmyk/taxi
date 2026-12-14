/* Explicit profile scope; legacy standalone keys remain untouched. */
(function(root){
 const keys=new Set(["switchcity-settings","switchcity-cash","switchcity-access","switchcity-voice","switchcity-records","switchcity-garage2","switchcity-earned","switchcity-tips","switchcity-junction-focus","switchcity-game","switchcity-game2","switchcity-game3","switchcity-levels"]);
 function prefix(search,embedded,parentOrigin,parentPath,origin){
  const q=new URLSearchParams(search);
  if(!q.has("hubProfile"))return "";
  const id=q.get("hubProfile");
  if(!embedded||parentOrigin!==origin||!/^\/switch\/(?:index\.html)?$/.test(parentPath)||!/^[a-f0-9]{32}$/.test(id)||q.getAll("hubProfile").length!==1)return null;
  return "switch-hub-save-v1:"+id+":taxi:";
 }
 function browserPrefix(win){
  let parentOrigin="",parentPath="";
  try{parentOrigin=win.parent.location.origin;parentPath=win.parent.location.pathname}catch{}
  return prefix(win.location.search,win.parent!==win,parentOrigin,parentPath,win.location.origin);
 }
 function key(scope,k){
  if(scope===null||!keys.has(k))throw Error("Invalid taxi save context or key");
  return scope+k;
 }
 function adapter(storage,scope){
  return {getItem:k=>storage.getItem(key(scope,k)),setItem:(k,v)=>storage.setItem(key(scope,k),v),removeItem:k=>storage.removeItem(key(scope,k))};
 }
 const api={prefix,browserPrefix,adapter};
 if(typeof module==="object"&&module.exports)module.exports=api;
 else root.TaxiProfileStorage=api;
})(typeof globalThis==="object"?globalThis:this);
