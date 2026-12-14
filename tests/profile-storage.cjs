const assert=require("node:assert/strict");
const {prefix,adapter}=require("../js/profile-storage.js");
const origin="https://example.com",a="a".repeat(32),b="b".repeat(32);
const id=x=>prefix("?hubProfile="+x,true,origin,"/switch/",origin);
const data=new Map(),raw={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
const p1=adapter(raw,id(a)),p2=adapter(raw,id(b)),legacy=adapter(raw,"");
const keys=["switchcity-settings","switchcity-cash","switchcity-access","switchcity-voice","switchcity-records","switchcity-garage2","switchcity-earned","switchcity-tips","switchcity-junction-focus","switchcity-game","switchcity-game2","switchcity-game3","switchcity-levels"];
for(const k of keys){
 legacy.setItem(k,"old");assert.equal(p1.getItem(k),null);
 p1.setItem(k,"one");assert.equal(p2.getItem(k),null);
 p2.setItem(k,"two");assert.equal(p1.getItem(k),"one");
 p1.removeItem(k);assert.equal(p1.getItem(k),null);assert.equal(p2.getItem(k),"two");assert.equal(legacy.getItem(k),"old");
 assert.equal(raw.getItem("switch-hub-save-v1:"+b+":taxi:"+k),"two");
}
assert.equal(prefix("",false,"","",origin),"");
for(const scope of [prefix("?hubProfile="+a,false,origin,"/switch/",origin),prefix("?hubProfile="+a,true,"https://other.com","/switch/",origin),prefix("?hubProfile=bad",true,origin,"/switch/",origin),prefix("?hubProfile="+a+"&hubProfile="+b,true,origin,"/switch/",origin)]){
 assert.equal(scope,null);assert.throws(()=>adapter(raw,scope).setItem("switchcity-cash","wrong"));
}
assert.throws(()=>p2.setItem("narbe-scan-settings","wrong"));
const fs=require("node:fs"),path=require("node:path");
for(const file of ["settings.js","turns-carpool-police.js","city-editor-and-camera.js"])assert.doesNotMatch(fs.readFileSync(path.join(__dirname,"../js",file),"utf8"),/localStorage\.(?:getItem|setItem|removeItem)/);
console.log("Taxi profile isolation, legacy protection, reset and city records passed");
