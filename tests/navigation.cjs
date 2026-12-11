const fs=require("node:fs"),path=require("node:path");
function navigationTests(input,menus,settings,shift,editor){
 let n=0;const assert=(v,m)=>{if(!v)throw Error(m);n++};
 let created=0,choices=[],picked=[],now=0;
 const make=()=>({className:"",textContent:"",set innerHTML(v){this.children=[]},children:[],classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(k,fn){this.click=fn},appendChild(b){this.children.push(b)},querySelector(){return null}});
 const host=make(), status=make(), $=()=>status;
 const api=new Function("window","document","localStorage","performance","addEventListener","setTimeout","clearTimeout","setInterval","clearInterval","$","sfx","scanFocus","HOLD_MS",input+"\nreturn Scan;")({}, {createElement(){created++;return make()},addEventListener(){}},{getItem:()=>JSON.stringify({autoScan:false}),setItem(){}},{now:()=>now},()=>{},()=>1,()=>{},()=>1,()=>{},$,()=>{},()=>{},800);
 const items=["a","b","c"].map(id=>({id,label:id,act:()=>picked.push(id)}));
 api.open([...items,{id:"x",disabled:true},{id:"y",hidden:true}],host);assert(api.items.length===3&&api.index===-1,"blank and disabled hidden skipped");
 api.spaceUp();let button=host.children[0];api.spaceUp();assert(host.children[0]===button&&created===3,"DOM buttons stable during scan");
 api.setItems([items[2],items[1],items[0]]);assert(api.items[api.index].id==="b","reorder retains identity");button.click();assert(picked.length===0,"stale click ignored");
 api.setItems([items[2],items[0]]);assert(api.index===-1,"removed selection clears safely");api.enterDown();api.enterUp();assert(!picked.length,"blank inert");
 api.open(items,host,null,"b");assert(api.items[api.index].id==="b","parent restore");
 api.enterGroup(items,host,()=>picked.push("back"),"c");api.spaceUp();api.enterDown();api.enterUp();assert(picked[0]==="back","nested Back");
 let modal,confirmed=0,cancelled=0,started=0,save=true;
 const section=menus.slice(menus.indexOf("function confirmChoice"),menus.indexOf("function hideMenu"));
 const a=new Function("showMenu","savedGame","start",section+"\nreturn {confirmChoice,startNewShift};")((title,detail,items)=>modal={title,detail,items},()=>save,()=>started++);
 a.confirmChoice("Erase?", "Details","Erase",()=>confirmed++,()=>cancelled++);assert(modal.items[0].id==="cancel"&&modal.items[1].id==="confirm"&&confirmed===0,"separate confirmation cancel first");modal.items[0].act();assert(cancelled===1&&confirmed===0,"cancel harmless");modal.items[1].act();assert(confirmed===1,"explicit confirm");
 a.startNewShift("shift","x",()=>cancelled++);assert(started===0&&modal.title==="Replace saved ride?","existing save protected");modal.items[0].act();assert(started===0,"cancel preserves ride");modal.items[1].act();assert(started===1,"confirm starts ride");save=false;a.startNewShift("shift","x",()=>{});assert(started===2,"no extra confirmation without save");
 // Run actual menu navigation and replacement confirmation, not just label checks.
 const menuSource=menus.slice(menus.indexOf("function titleMenu("),menus.indexOf("const HOW"));
 const entry=new Function(`let game={diff:1},save={modeKey:"shift"},menu,writes=0,starts=[],resetArmed=false,earned=0,cash=0;
 const MODES={shift:{}},records={"x:0":50,"x:1":100,"x:2":150},PALETTES=[{name:"Sunny"}],allLevels=()=>[{id:"x",name:"City",builtin:true,theme:0}],todayStr=()=>"today",rankOf=()=>"Rookie";
 const savedGame=()=>save,saveGameSettings=()=>writes++,start=(k,id)=>starts.push({k,id,diff:game.diff}),toMenuScene=()=>{},resume=()=>{},startPractice=()=>{},advancedPracticeMenu=()=>{},openGarage=()=>{},achievementsMenu=()=>{},editorMenu=()=>{},howTo=()=>{},settingsMenu=()=>{},creditsMenu=()=>{},exitGame=()=>{};
 const showMenu=(title,detail,items,speech,keep)=>menu={title,detail,items,speech,keep};
 ${section}
 ${menuSource}
 return {open:titleMenu,choose:id=>menu.items.find(x=>x.id===id).act(),menu:()=>menu,game,starts,writes:()=>writes,removeSave:()=>save=null};`)();
 entry.open();assert(entry.menu().items.slice(0,3).map(x=>x.id).join(",")==="continue,practice,relaxed","Relaxed near top while preserving Continue");
 entry.choose("relaxed");assert(entry.menu().detail==="Relaxed shift"&&entry.menu().items[0].say.includes("50 dollars")&&entry.game.diff===1,"preview Relaxed record without changing preference");
 entry.choose("lvx");assert(entry.menu().title==="Replace saved ride?"&&entry.game.diff===1&&entry.writes()===0&&entry.starts.length===0,"existing ride and preference protected before confirmation");
 entry.choose("cancel");assert(entry.menu().keep==="lvx"&&entry.game.diff===1,"cancel restores selected city");
 entry.choose("back");assert(entry.menu().keep==="relaxed","return to main Relaxed choice");
 entry.choose("relaxed");entry.choose("lvx");entry.choose("confirm");assert(entry.game.diff===0&&entry.starts[0].diff===0&&entry.writes()===1,"confirmed start applies Relaxed");
 entry.open();entry.choose("shift");entry.choose("difficulty");entry.choose("tough");assert(entry.menu().detail==="Tough shift"&&entry.menu().items[0].say.includes("150 dollars")&&entry.game.diff===0,"other difficulty preview separate from saved preference");
 entry.choose("back");assert(entry.menu().keep==="tough","back restores difficulty choice");
 entry.choose("normal");entry.removeSave();entry.choose("lvx");assert(entry.starts[1].diff===1&&entry.writes()===2,"new Normal shift starts without extra confirmation");
 assert(shift.includes("Fuel and passenger patience are unlimited.")&&shift.includes("fuel: game.diff === 0 ? null : 40"),"Relaxed start speaks accurate rules and has unlimited fuel");
 const exitSource=menus.slice(menus.indexOf("function exitGame()"),menus.indexOf("function toMenuScene()"));
 const makeExit=new Function("embedded","fail","moving","practice","testing",`let mode="play",modeKey=practice?"practice":"shift",car={moving},autoT=0,calls=[],menu;
 const window={NarbeScanManager:embedded?{resetInputState(){calls.push("reset")}}:null};
 window.parent=embedded?{postMessage(data,target){calls.push(["post",data,target]);if(fail)throw Error("unreachable")}}:window;
 const clearTimeout=()=>calls.push("timer"),saveGame=()=>calls.push("save"),Voice={speak:()=>calls.push("speech")},Scan={close:()=>calls.push("scan")},suspendGameAudio=()=>calls.push("suspend"),resumeGameAudio=()=>calls.push("resume"),unlockAudio=()=>calls.push("unlock"),titleMenu=()=>calls.push("title"),showMenu=(title,detail,items)=>menu={title,detail,items};
 ${exitSource}
 exitGame();return {calls,menu};`);
 let ex=makeExit(true,false,false,false,false);
 assert(ex.calls.map(x=>Array.isArray(x)?x[0]:x).join(",")==="timer,save,speech,scan,reset,suspend,post","settled exit saves and stops input/audio before Hub message");
 const msg=ex.calls.at(-1);assert(JSON.stringify(msg[1])==='{"action":"focusBackButton"}'&&msg[2]==="*"&&!ex.menu,"exact Hub contract, no private payload");
 ex=makeExit(true,false,true,false,false);assert(!ex.calls.includes("save"),"mid-drive retains completed checkpoint");
 ex=makeExit(true,false,false,true,false);assert(!ex.calls.includes("save"),"practice exit preserves real shift");
 ex=makeExit(true,false,false,false,true);assert(!ex.calls.includes("save"),"editor test exit preserves real shift");
 ex=makeExit(false,false,true,false,false);assert(ex.menu.detail.includes("last completed junction")&&!ex.calls.some(Array.isArray),"standalone does not message parent");
 ex.menu.items[0].act();assert(ex.calls.slice(-3).join(",")==="resume,unlock,title","standalone return restores audio");
 ex=makeExit(true,true,false,false,false);assert(ex.menu.items[0].id==="back","failed Hub post preserves switch-accessible fallback");
 assert(settings.includes('confirmChoice("Use two switches?"')&&settings.includes('garage.owned = [0]')&&settings.includes('shift = null;'),"auto scan warning and reset schema");
 assert(shift.includes('confirmChoice("Restart shift?"')&&editor.includes('confirmChoice("Delete " + l.name')&&editor.includes('confirmChoice("Discard changes?"')&&menus.includes('confirmChoice("Buy " + name'),"destructive actions use confirmations");return n;
}
console.log(`${navigationTests(...["js/input-scanning-voice.js","js/menus.js","js/settings.js","js/shift.js","js/city-editor-and-camera.js"].map(p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8")))} navigation checks passed`);
