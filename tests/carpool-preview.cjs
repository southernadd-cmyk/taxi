// node tests/carpool-preview.cjs — real road, boarding, arrival and meter code.
// Stub rendering, persistence and unrelated random events only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = name => fs.readFileSync(__dirname + "/../js/" + name + ".js","utf8");
const noop = () => {};
const context = vm.createContext({
  assert, performance, noop, clearTimeout, matchMedia:()=>({}), game:{diff:1,nav:0,cops:0},
  THREE:{PointLight:class {},Group:class {}}, scene:{add:noop,remove:noop},
  basic:noop, document:{addEventListener:noop}, load:()=>({}), goodies:{},
  cash:0, level:{}, landmarkNode:noop, banner:noop, sfx:noop, burst:noop, saveGame:noop,
  Voice:{speak:noop}, SPARE:[null,5,2],
});
vm.runInContext(read("city").split("/* ======================= themes")[0]+
  read("turns-carpool-police")+"\n"+read("shift"),context);
vm.runInContext(`
testing = true;
const junction = openJunction, DIRWORD = Object.fromEntries(REL.map(r=>[r,[r,r,r,r]]));
const arrows = REL.map(()=>({position:{set:noop}, rotation:{}, userData:{}}));
let bar;
function showBar(items, speech, detail) {bar={items,detail}}
function buildRoute(){}
updateHud = noop;
tip = spawnWaiting = planCops = refreshMarkers = openJunction = topUpPatrols = rollRoadworks = noop;
rivalActive = continueQuickRoute = () => false;
function earn(amount){shift.earned += amount}
function reset(){
  Object.assign(car,{x:4,y:4,d:1});
  closed.clear();
  game.diff=1; game.nav=0;
  shift={onboard:[],fuel:20,level:5,delivered:12,earned:0,strikes:0};
  waiting=[];targetPick=null;
  rand=()=>{throw Error("Preview consumed a random draw")};
}
function rider(destName,dest,patience,pay=100){return {destName,dest,patience,pay}}
function job(){return {x:4,y:4,destName:"Market",dest:[5,3],pay:80,size:"SHORT",id:"m"}}
function driveTo(dest){
  while(!nodeEq(dest,car.x,car.y)){
    car.d=routeDir(car.x,car.y,...dest,car.d);
    car.x+=DX[car.d];car.y+=DZ[car.d];
    arrive(false);
  }
}
reset();
const w=job();
shift.onboard.push(rider("Station",[8,4],6));
waiting=[w];targetPick=w;
const snapshot=()=>JSON.stringify([shift,car,waiting,targetPick]);
const before=snapshot();
const plan=carpoolPlan(w);
assert.equal(plan.low,248);
assert.equal(plan.high,248);
assert.equal(plan.turns,6);
assert.equal(plan.margin,0);
assert.equal(carpoolPlan().low,120);
assert.match(farePreview(w).say,/128 more/);
assert.match(farePreview(w).brief,/2 moves extra/);
junction("Test");
assert.match(bar.detail,/248 total/);
assert.equal(bar.items[0].id,"pickm");
assert.match(bar.items[0].say,/Market first/);
assert.equal(bar.items.length,7);
assert.match(statusSections().find(s=>s.id==="forecast").detail,/Station in 6, 0 spare/);
modeKey="practice";
assert.equal(previewFareAtJunction(),null);
modeKey="shift";
assert.equal(snapshot(),before);
rand=()=>0.95;
pickUp(w);
driveTo(w.dest);
assert.equal(shift.earned,138);
driveTo([8,4]);
assert.equal(shift.earned,plan.low);
assert.equal(shift.fuel,plan.fuel);
assert.equal(shift.strikes,0);

reset();
shift.onboard.push(rider("Station",[8,4],5));
assert.match(carpoolPlan(w).risk,/may leave/);
reset();
shift.fuel=1;
assert.match(carpoolPlan(w).risk,/Fuel/);
shift.fuel=2;
assert.equal(carpoolPlan(w).fuel,6);
reset();
game.diff=0;shift.fuel=null;game.nav=1;
assert.equal(carpoolPlan(w).low,120);
assert.doesNotMatch(farePreview(w).say,/spare|first/);
reset();
shift.onboard.push(rider("Park",[5,4],1),rider("Pool",[5,4],2));
const distant={...w,x:6,y:4,dest:[7,4]};
const enRoute=carpoolPlan(distant);
assert.equal(enRoute.seats,1);
assert.equal(enRoute.drops.length,3);
assert.equal(enRoute.drops[0].at,1);
assert.equal(enRoute.drops[1].at,1);
rand=()=>0.95;
driveTo([6,4]);pickUp(distant);driveTo(distant.dest);
assert.equal(shift.earned,enRoute.low);
assert.equal(shift.fuel,enRoute.fuel);
reset();
shift.onboard.push(rider("A",[4,3],12),rider("B",[6,4],12));
assert.equal(carpoolPlan(w).drops.length,3);
shift.onboard.push(rider("C",[2,4],12));
assert.equal(carpoolPlan(w).risk,"Cab full");
reset();
closed.add(edgeKey(4,4,1));
closed.add(edgeKey(4,4,0));
assert.equal(carpoolPlan(w).turns,4);
assert.equal(meter({pay:81,dare:{have:0,need:1}},0,1).pay,41);
assert.equal(meter({pay:81,dare:{have:1,need:1}},0,1).pay,162);

// Give three passengers different destinations. Replay the forecast with
// ordinary moves, using the real pickup, walk-out checks and payment handlers.
const random=rng(4321);
for(let n=0;n<96;n++){
  reset();
  game.nav=n%3;
  game.diff=Math.floor(n/3)%3;
  shift.streak=n%7;
  shift.fuel=game.diff ? 40 : null;
  const points=[[0,1],[1,8],[7,2],[8,8],[1,4],[4,2],[6,4],[5,5]];
  const next=()=>points.splice(Math.floor(random()*points.length),1)[0];
  const a=rider("A",next(),game.diff ? 35 : null,127);
  const b=rider("B",next(),game.diff ? 35 : null,91);
  const c={...job(),dest:next()};
  shift.onboard=[a,b];
  const projected=carpoolPlan(c);
  assert.equal(projected.risk,undefined);
  rand=()=>0.95;
  pickUp(c);
  for(const stop of projected.drops){
    const passenger=shift.onboard.find(p=>p.destName===stop.name);
    if(passenger)driveTo(passenger.dest);
  }
  assert.equal(shift.strikes,0);
  assert.equal(shift.delivered,15);
  assert.equal(shift.earned,projected.low);
  assert.equal(shift.fuel,projected.fuel);
}
`,context,{timeout:3000});
console.log("Carpool forecasts match committed fares and fuel.");
