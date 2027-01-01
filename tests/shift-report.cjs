const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync(require("node:path").join(__dirname, "../js/turns-carpool-police.js"), "utf8");
const functions = source.slice(source.indexOf("function shiftReportPages("), source.indexOf("/* ---------- roadworks ---------- */"));
const fixture = new Function(functions + `
let shift, records={}, game={diff:1}, modeKey="shift", level={id:"city"}, shown, spoken, writes=0, removes=0, clears=0, sounds=0, resultAction;
function showMenu(title,sub,items,speech,keepId){shown={title,sub,items,speech,keepId}}
function store(){writes++} function removeSave(){removes++}
function clearWaiting(){clears++} function clearCops(){clears++} function clearRival(){clears++} function refreshMarkers(){clears++}
function sfx(){sounds++} function shiftMenu(){resultAction="again"} function titleMenu(){resultAction="menu"}
const Voice={speak(s){spoken=s}};
return {shiftReportPages,start(s,best=0){shift=s;records["city:1"]=best;endShift()},menu:()=>shown,choose(id){shown.items.find(i=>i.id===id).act()},counts:()=>({writes,removes,clears,sounds}),record:()=>records["city:1"],shift:()=>shift,spoken:()=>spoken,action:()=>resultAction};
`)();
const sample={earned:140,delivered:1,level:2,tips:1,daresWon:1,daresLost:2,walks:1,busts:0,bestCombo:3,bestStreak:1,stolen:1,endReason:"fuel"};
const saved=JSON.stringify(sample);
fixture.start(sample,100);
assert.equal(fixture.record(),140);
assert.equal(fixture.shift(),null);
assert.deepEqual(fixture.menu().items.map(i=>i.id),["again","menu","report"]);
assert.match(fixture.menu().sub,/1 fare /);
assert.equal(JSON.stringify(sample),saved);
const initial=fixture.counts();
assert.deepEqual(initial,{writes:1,removes:1,clears:4,sounds:1});
fixture.choose("report");
const earnings=fixture.menu();assert.match(earnings.sub,/Earnings · 1 of 3/);assert.match(earnings.sub,/140 dollars earned, including 1 dollar in tips/);assert.match(earnings.sub,/New record!/);
function equivalent(){const {sub,speech}=fixture.menu();for(const line of sub.split("\n"))assert.ok(speech.includes(line),line);}
equivalent();
fixture.choose("hear");assert.equal(fixture.spoken(),earnings.speech);fixture.choose("next");assert.match(fixture.menu().sub,/Dares won: 1\. Lost: 2/);assert.match(fixture.menu().sub,/Best combo: 3/);assert.match(fixture.menu().sub,/Best streak: 1/);equivalent();
fixture.choose("next");assert.match(fixture.menu().sub,/1 passenger walk-out\. 0 police busts/);assert.match(fixture.menu().sub,/The rival stole 1 fare/);assert.match(fixture.menu().sub,/Out of fuel/);equivalent();
assert.ok(!fixture.menu().items.some(i=>i.id==="next"));
fixture.choose("previous");fixture.choose("back");assert.equal(fixture.menu().keepId,"report");assert.deepEqual(fixture.counts(),initial);assert.equal(fixture.record(),140);
fixture.choose("again");assert.equal(fixture.action(),"again");
fixture.start({earned:0,delivered:0,level:1,endReason:"strikes"},140);
assert.equal(fixture.record(),140);
fixture.choose("report");assert.match(fixture.menu().sub,/0 dollars earned, including 0 dollars in tips/);assert.match(fixture.menu().sub,/0 fares delivered/);assert.match(fixture.menu().sub,/Your record is 140 dollars/);
fixture.choose("next");fixture.choose("next");assert.match(fixture.menu().sub,/0 passenger walk-outs\. 0 police busts/);assert.match(fixture.menu().sub,/The rival stole 0 fares/);assert.match(fixture.menu().sub,/Strike limit reached/);fixture.choose("back");fixture.choose("menu");assert.equal(fixture.action(),"menu");
console.log("Shift report: complete counters, singular/plural, legacy defaults, spoken/visible equivalence, paging/back/repeat, unchanged records and one-time settlement passed.");
