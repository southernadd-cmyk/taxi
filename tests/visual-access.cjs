const fs=require("node:fs"),path=require("node:path");
function visualTests(h,input,city,cam,turns,fx,models,settings){
 let n=0;const assert=(v,msg)=>{if(!v)throw Error(msg);n++};
 const a=cam.slice(cam.indexOf("function applyMotion()"),cam.indexOf('if (motionPreference.addEventListener)'));
 const run=new Function("game","motionPreference","document","setLights","RM","camSnap",a+"\napplyMotion();return {RM,camSnap};");
 for(const [stored,system,expected] of [[false,false,false],[true,false,true],[false,true,true],[true,true,true]]){const doc={documentElement:{dataset:{}}};let light=0;const res=run({motion:stored},{matches:system},doc,()=>light++,false,false);assert(res.RM===expected&&res.camSnap&&doc.documentElement.dataset.motion===(expected?"reduced":"standard")&&light===Number(expected),"motion preference resolution");}
 const surfaces=city.slice(city.indexOf("  const slab = box("),city.indexOf("  const pc = ()"));
 const geometry=new Function(`const SZ=16,cx=10,cz=20,P={side:0},THREE={Color:class{multiplyScalar(){return this}}},texMat=()=>({map:true}),std=()=>({lit:true}),basic=(color,options)=>({color,...options});
 const box=(w,h,d,material)=>({w,h,d,material,position:{set(x,y,z){Object.assign(this,{x,y,z})}}});
 const meshes=[],g={add(m){meshes.push(m)}};
 ${surfaces}
 return meshes;`)();
 const [slab,curb]=geometry,top=m=>m.position.y+m.h/2,bottom=m=>m.position.y-m.h/2;
 assert(Math.abs(top(slab)-.30)<1e-9,"pavement retains original floor height");
 assert(top(slab)-top(curb)>=.07,"pavement and curb top surfaces are separated");
 assert(bottom(slab)>0&&bottom(curb)<0&&top(curb)>bottom(slab),"kerb supports slab above road");
 assert(curb.w>slab.w&&curb.d>slab.d,"kerb remains visible around pavement");
 for(const m of [slab,curb]) assert(m.material.toneMapped===true&&!m.material.map&&!m.material.lit&&m.castShadow===false&&m.receiveShadow===false,"stable untextured and shadow-free paving");
 const camera=cam.slice(cam.indexOf("const cameraBlockBounds"),cam.indexOf("function resize("));
 const THREE=require("../vendor/three-r128/build/three.min.js");
 const harness=new Function("THREE","RM","ang","blocked",`
 const graphicsMode=()=>"high";
 const mode="play",EXT=176,NODE=22,SZ=14,B=8,DX=[0,1,0,-1],DZ=[-1,0,1,0],car={x:4,y:4,d:0,ang,moving:true},game={cam:0,gfx:1},playerMesh={position:{y:7}},pos=()=>[88,88],camPos=new THREE.Vector3(),camLook=new THREE.Vector3();
 const blockGroups=[];if(blocked){const g=new THREE.Group();const m=new THREE.Mesh(new THREE.BoxGeometry(6,26,6));m.position.set(95,13,95);g.add(m);blockGroups[4*B+4]=g;}
 let camSnap=true;const view={position:new THREE.Vector3(),lookAt(v){this.target=v}},camera=view,skyMesh={position:new THREE.Vector3()},sunL={target:{position:new THREE.Vector3()},position:new THREE.Vector3()};
 ${camera} updateCamera(.016,9000);return {pos:camera.position.toArray(),target:camera.target.toArray(),obstructed:cameraObstructed(new THREE.Vector3(88,8.4,88),camera.position)}`);
 const result=(rm,angle,blocked=false)=>harness(THREE,rm,angle,blocked);
 assert(JSON.stringify(result(true,0))===JSON.stringify(result(true,Math.PI/2)),"north-up camera independent of heading");
 assert(result(true,0).pos[1]===52&&result(false,0).pos[1]!==52,"reduced motion no stunt zoom");
 // Deliberately point the interpolated chase camera through a tall corner
 // building; the protected position must retain a clear sightline to the cab.
 assert(!result(false,Math.PI/4,true).obstructed,"corner building cannot occlude the protected cab view");
 assert(turns.includes("game.flash && !RM ?"),"flashing overridden");
 assert(turns.includes("RM ? 0 : 7")&&turns.includes("body.rotation.x = RM ? 0"),"stunt animation reduced");
 assert(turns.includes("stepTraffic(RM ? 0 :")&&turns.includes("else stepTraffic(RM ? 0 :")&&turns.includes("p.t += RM ? 0"),"ambient motion suppressed");
 assert(fx.includes("RM ? 0 : (BLOOM")&&fx.includes("pulsePeriod = RM ? 0"),"bloom and outline pulses disabled");
 assert(models.includes("if (RM) return;")&&models.includes("particles.splice(i, 1); continue;"),"particle emission and existing particles suppressed");
 assert(input.includes("flash: false, motion: false")&&input.includes('behavior: "instant"'),"steady defaults and instant scroll");
 assert(settings.includes('it("motion"')&&settings.includes("applyMotion();"),"switch-accessible motion preference");
 const statusSource=fs.readFileSync(path.join(__dirname,"../js/shift.js"),"utf8").split("function pauseMenu(")[0];
 const statusHarness=new Function(`let modeKey="shift",shift={fuel:12,nitro:2,strikes:1,level:3,earned:120,delivered:2,onboard:[{destName:"Park",patience:8,getaway:true,dare:{have:2,need:5}}]},cash=300,roamCoins=4,nitroArmed=true,heat=3,cops=[{chasing:true}],rival={},waiting=[{x:1,y:2}],car={x:1,y:2,d:1},game={nav:0},MAX_STRIKES=3;
 const previewFareAtJunction=()=>modeKey==="shift"?waiting[0]:null, farePreview=()=>({detail:"Market in 2. Station in 6, 0 spare."});
 const COMPASS=["north","east","south","west"],GOODIES={coins:{name:"coins"}},goodies={1:{item:"coins"}};
 const currentTarget=()=>({name:"Park",node:[3,2]}),moves=()=>2,routeDir=()=>1,relName=d=>["straight on","right","turn around","left"][(d-car.d+4)%4],valid=()=>true,canGo=(x,y,d)=>d!==0,edgeKey=(x,y,d)=>d,danger=d=>d===2,nearestCop=()=>cops.length?{n:2}:null,rivalWarning=()=>" Rival approaching.",seatsFree=()=>3-shift.onboard.length,urgency=()=>6,dareGoal=()=>"Collect coins",practiceStageLabel=()=>"Practice 1 / 3",practiceInstruction=()=>"Drive to passenger";
 let menu,spoken,returned=0;const showMenu=(title,sub,items,speech,keep)=>{menu={title,sub,items,speech,keep}},Voice={speak:s=>spoken=s};
 ${statusSource}
 const back=()=>returned++;
 return {sections:statusSections,open:()=>gameStatusMenu(back),menu:()=>menu,choose:id=>menu.items.find(i=>i.id===id).act(),spoken:()=>spoken,returned:()=>returned,compass:()=>game.nav=1,practice:()=>{modeKey="practice";shift.fuel=null;},cruise:()=>{modeKey="cruise";shift=null;cops=[];rival=null;heat=0;}};
 `)();
 const st=statusHarness,detail=id=>st.sections().find(s=>s.id===id)?.detail||"";
 assert(detail("forecast").includes("Station in 6, 0 spare"),"forecast available in game information");
 assert(detail("resources").includes("12 moves")&&detail("resources").includes("Nitro armed"),"fuel and nitro spoken");
 assert(detail("progress").includes("1 of 3 strikes")&&detail("progress").includes("300 dollars"),"shift progress spoken");
 assert(detail("passenger0").includes("6 spare moves")&&detail("passenger0").includes("2 of 5")&&detail("passenger0").includes("Getaway"),"passenger patience and dare spoken");
 assert(detail("roads").includes("closed")&&detail("roads").includes("police danger")&&detail("roads").includes("coins"),"road hazards spoken");
 assert(detail("danger").includes("Wanted level 3")&&detail("danger").includes("Rival"),"police and rival spoken");
 assert(detail("position").includes("row 3")&&detail("position").includes("GPS: straight on"),"location and GPS spoken");
 st.compass();assert(detail("position").includes("2 east")&&!detail("position").includes("GPS:"),"compass difficulty respected");
 st.open();st.choose("resources");assert(st.menu().speech.includes("12 moves"),"details announced on entry");
 st.choose("repeat");assert(st.spoken()===st.menu().sub,"detail repeat");
 st.choose("back");assert(st.menu().keep==="resources","restore information topic");st.choose("back");assert(st.returned()===1,"return to pause");
 st.practice();assert(detail("task").includes("Drive to passenger")&&!detail("progress"),"practice avoids real shift progress");
 st.cruise();assert(detail("progress").includes("4 coins")&&!detail("seats"),"cruise information without shift");
 const settingsHarness=new Function(`let resetArmed=false,RM=false,localAcc={waitForSpeech:true,inputSensitivity:50,parking:"off",parkLoops:2,spaceBrake:true},game={ui:0,diff:0,nav:0,guide:1,music:true,engine:true,speed:1,wait:0,cops:0,cam:0,motion:false,flash:false,gfx:0,outline:1,sfx:true};
 let current,confirmation,returned=0,saves=0,spoken=[],auto=true,interval=2000;
 const window={},acc=()=>({auto,interval,wait:localAcc.waitForSpeech,sens:localAcc.inputSensitivity,parking:localAcc.parking,loops:localAcc.parkLoops,brake:localAcc.spaceBrake}),Voice={enabled:()=>true,name:()=>"Test voice",speak:s=>spoken.push(s),toggle(){},cycle(){}};
 const Scan={setItems(items,keep){current.items=items;current.keep=keep},retime(){}};
 const showMenu=(title,sub,items,speech,keep)=>{current={title,sub,items,speech,keep}};
 const confirmChoice=(title,detail,label,yes,no)=>{confirmation={title,detail,yes,no}};
 const graphicsLabel=()=>"Graphics: "+(game.gfx?"High":"Low"),cycleGraphics=()=>{game.gfx=game.gfx?0:1;saveGameSettings()};
 const saveGameSettings=()=>saves++,applyUI=()=>{},applyMotion=()=>{},resize=()=>{},updateHud=()=>{},hints=()=>{},store=()=>{},toggleAuto=()=>{auto=!auto},cycleSpeed=()=>{interval+=1000},cycleSensitivity=()=>{const s=[50,100,200,300];localAcc.inputSensitivity=s[(s.indexOf(localAcc.inputSensitivity)+1)%4]},setLocalScanOption=(k,v)=>{localAcc[k]=v};
 ${settings}
 const back=()=>returned++;
 return {open:()=>settingsMenu(back),current:()=>current,choose:id=>current.items.find(x=>x.id===id).act(),confirm:()=>confirmation,game,saves:()=>saves,returned:()=>returned,shared:()=>{window.NarbeScanManager={}},auto:()=>auto,localAcc};
 `)();
 const sh=settingsHarness;sh.open();
 assert(sh.current().items.map(i=>i.id).join(",")==="speech,display,driving,switches,sound,progress,back","settings root categories");
 const expected={switches:["auto","sensitivity","scan","parking","brake","speechwait"],speech:["tts","voice","guide"],sound:["music","engine","sfx"],display:["ui","hud","map","motion","flash","cam","gfx","outline"],driving:["speed","wait","nav","diff","cops"],progress:["reset"]};
 for(const [category,ids] of Object.entries(expected)){
   sh.choose(category);assert(sh.current().items.map(i=>i.id).join(",")===[...ids,"back"].join(","),"category membership and ordering: "+category);
   assert(sh.current().speech.includes(sh.current().title),"category announced");
   sh.choose("back");assert(sh.current().title==="Settings"&&sh.current().keep===category,"return focus to category");
 }
 sh.choose("display");sh.choose("ui");
 assert(sh.game.ui===1&&sh.saves()===1&&sh.current().keep==="ui"&&sh.current().title==="Display and motion","change saved and focus retained");
 sh.choose("hud");assert(sh.game.simpleHud===true&&sh.saves()===2&&sh.current().keep==="hud","simplified HUD opt-in persisted and focus retained");
 sh.choose("hud");assert(sh.game.simpleHud===false&&sh.saves()===3,"full HUD restored");
 sh.choose("map");assert(sh.game.northUpMap===true&&sh.saves()===4&&sh.current().keep==="map","north-up minimap preference saved");
 sh.choose("map");assert(sh.game.northUpMap===false&&sh.saves()===5,"heading-up restored");
 sh.choose("back");sh.choose("driving");
 for(const [value,label] of [[2,"Hint only"],[1,"Off"],[0,"Full"]]){sh.choose("nav");assert(sh.game.nav===value&&sh.current().items.find(x=>x.id==="nav").label==="GPS: "+label&&sh.current().keep==="nav","GPS mode cycles and retains focus");}
 for(const [speed,label] of [[2,"Fast"],[3,"Very fast"],[0,"Slow"],[1,"Normal"]]){sh.choose("speed");assert(sh.game.speed===speed&&sh.current().items.find(x=>x.id==="speed").label==="Driving animation: "+label&&sh.current().keep==="speed","driving animation cycles and retains focus");}
 sh.choose("back");sh.choose("switches");
 sh.choose("sensitivity");assert(sh.localAcc.inputSensitivity===100&&sh.current().keep==="sensitivity","sensitivity change retains focus");
 sh.choose("parking");assert(sh.localAcc.parking==="chosen"&&!sh.current().items.some(x=>x.id==="loops"),"chosen park has no loop setting");
 sh.choose("parking");assert(sh.localAcc.parking==="auto"&&sh.current().items.some(x=>x.id==="loops"),"auto park exposes loops");
 sh.choose("loops");assert(sh.localAcc.parkLoops===3,"loop setting updates");
 sh.choose("brake");assert(!sh.localAcc.spaceBrake,"brake toggle");
 sh.choose("speechwait");assert(!sh.localAcc.waitForSpeech,"speech wait toggle");
 sh.choose("auto");
 assert(sh.confirm().title==="Use two switches?"&&sh.auto(),"switch mode requires confirmation");
 sh.confirm().no();assert(sh.current().keep==="auto"&&sh.auto(),"cancel stays in switch controls");
 sh.choose("auto");sh.confirm().yes();assert(!sh.auto()&&sh.current().keep==="auto","confirmed switch change stays in category");
 assert(sh.current().items.map(x=>x.id).join(",")==="auto,sensitivity,scan,back"&&sh.localAcc.parking==="auto"&&sh.localAcc.parkLoops===3,"manual mode retains advanced settings without scanning inactive controls");
 sh.choose("back");sh.choose("progress");sh.choose("reset");assert(sh.confirm().title==="Erase progress?","reset requires confirmation");
 sh.confirm().no();assert(sh.current().keep==="reset"&&sh.current().title==="Saved progress","cancel reset returns to category");
 sh.choose("back");sh.shared();sh.choose("switches");assert(sh.current().items.map(x=>x.id).join(",")==="auto,scan,back","Hub owns sensitivity and advanced options centrally");
 sh.choose("back");sh.choose("back");assert(sh.returned()===1,"root back returns to originating menu");
 const hudSource=turns.slice(turns.indexOf("function simplifiedDrivingHud("),turns.indexOf("/* ---------- save / resume ---------- */"));
 const hud=new Function(`let mode="play",modeKey="shift",game={cops:1},cash=200,roamCoins=3,level={name:"City"},shift={level:2,strikes:1,fuel:8,nitro:1,earned:25,onboard:[]},heat=3,cops=[{chasing:true}],SEATS=3;
 const elements={},mm={style:{}},$=id=>elements[id]||=( {classList:{toggle(k,v){this[k]=v}}});
 const spareMoves=()=>3,urgency=()=>1,shortName=s=>s,dareStatus=()=>"2 of 5",practiceStageLabel=()=>"Practice stage",practiceInstruction=()=>"Practice instruction";
 ${hudSource}
 return {render(simple,m="play",k="shift"){game.simpleHud=simple;mode=m;modeKey=k;updateHud();return {simple:elements["#hud"].classList["simple-driving"],top:elements["#modeName"],mission:elements["#missionText"],stars:elements["#stars"]}},passenger(){shift.onboard=[{destName:"Park",patience:2,getaway:true,dare:{}}]}};
 `)();
 let hv=hud.render(undefined);assert(!hv.simple&&(hv.mission.innerHTML.match(/Empty seat/g)||[]).length===3,"full HUD default");
 hv=hud.render(true);assert(hv.simple&&hv.mission.innerHTML.includes("No passengers on board")&&!hv.mission.innerHTML.includes("Empty seat"),"simple HUD removes empty seat cards");
 hud.passenger();hv=hud.render(true);assert(hv.mission.innerHTML.includes("Park")&&hv.mission.innerHTML.includes("GETAWAY")&&hv.mission.innerHTML.includes("1 spare")&&hv.mission.innerHTML.includes("2 of 5")&&!hv.mission.innerHTML.includes("Empty seat"),"simple HUD preserves occupied passenger warnings and dares");
 assert(hv.top.innerHTML.includes("Fuel 8")&&hv.top.innerHTML.includes("strike on")&&hv.stars.textContent==="★★★☆☆","fuel, strikes and wanted stars retained");
 hv=hud.render(false);assert(!hv.simple&&hv.mission.innerHTML.includes("Empty seat"),"full HUD can be restored");
 hv=hud.render(true,"play","practice");assert(!hv.simple&&hv.mission.textContent==="Practice instruction","practice instructions unaffected");
 hv=hud.render(true,"editor");assert(!hv.simple&&hv.mission.innerHTML.includes("City"),"editor unaffected");
 assert(h.includes("#hud.simple-driving #mm")&&h.includes("#hud.simple-driving .pbar"),"optional map and redundant progress bar hidden");
 const mapSource=turns.slice(turns.indexOf("function minimapRotation("),turns.indexOf("/* ---------- render loop ---------- */"));
 const mapHarness=new Function(`let RM=false,game={nav:0},mode="play",modeKey="shift",car={d:0,ang:0},G=9,NODE=22,EXT=176,DX=[0,1,0,-1],DZ=[-1,0,1,0],closed=new Set(),goodies={},waiting=[{x:2,y:3,size:"LONG",col:0xffffff}],shift={onboard:[{dest:[4,4]}]},cops=[],mm={width:360};
 let angle=0,stack=[],texts=[],arrows=[],rotations=[];const pos=()=>[88,88],routeNodes=()=>[];
 const mx={save(){stack.push(angle)},restore(){angle=stack.pop()},translate(){},rotate(a){angle+=a;rotations.push(a)},clearRect(){},fillRect(){},beginPath(){},moveTo(x,y){if(x===0&&y===-22)arrows.push(angle)},lineTo(){},stroke(){},arc(){},fill(){},rect(){},closePath(){},fillText(label){texts.push([label,angle])}};
 ${mapSource}
 return (d,north=false,reduced=false)=>{car.d=d;car.ang=-d*Math.PI/2;game.northUpMap=north;RM=reduced;angle=0;stack=[];texts=[];arrows=[];rotations=[];drawMini();return {rotation:minimapRotation(),texts,arrows,stack,angle}};
 `)();
 for(let d=0;d<4;d++){
   const map=mapHarness(d);assert(Math.abs(map.rotation+d*Math.PI/2)<1e-9,"map rotates opposite heading "+d);
   assert(map.texts.map(t=>t[0]).join(",")==="L,1,N"&&map.texts.every(t=>Math.abs(t[1])<1e-9),"map labels stay upright");
   assert(map.arrows.length===1&&Math.abs(map.arrows[0])<1e-9&&!map.stack.length&&map.angle===0,"heading-up arrow points up and canvas state restored");
   assert(mapHarness(d,true).rotation===0&&mapHarness(d,false,true).rotation===0,"north-up preference and reduced motion");
 }
 const progress=fs.readFileSync(path.join(__dirname,"../js/progress.js"),"utf8");
 const achSource=progress.slice(progress.indexOf("const ACHIEVEMENT_GROUPS"),progress.indexOf("function saveProgress("));
 const ach=new Function(`let earned=0,records={},garage={owned:[0]},menu,spoken,returned;
 const RANKS=[[0,"Rookie"],[500,"Cabbie"],[2000,"Pro"],[6000,"Road legend"],[15000,"King of the city"]],LIVERIES=Array(7);
 const showMenu=(title,sub,items,speech,keep)=>{menu={title,sub,items,speech,keep}},Voice={speak:s=>spoken=s},titleMenu=id=>returned=id;
 ${achSource}
 return {entries:achievementEntries,open:()=>achievementsMenu(),menu:()=>menu,choose:id=>menu.items.find(i=>i.id===id).act(),spoken:()=>spoken,returned:()=>returned,progress(e,r,o){earned=e;records=r;garage.owned=o;}};
 `)();
 assert(ach.entries().length===13&&ach.entries().every(a=>!a.unlocked),"new career has 13 locked milestones");
 ach.progress(2000,{"city:1":1500,"daily:2026-11-27:1":600},[0,1,2,3,6]);
 assert(ach.entries().filter(a=>a.unlocked).length===9,"existing rank, records and owned paint recognized");
 ach.open();assert(ach.menu().items.length===4&&ach.menu().sub.includes("9 of 13"),"grouped accessible achievement summary");
 ach.choose("records");ach.choose("daily500");assert(ach.menu().speech.includes("Unlocked")&&ach.menu().speech.includes("500 of 500"),"achievement goal and progress spoken");
 ach.choose("repeat");assert(ach.spoken()===ach.menu().sub,"achievement detail repeated");ach.choose("back");assert(ach.menu().keep==="daily500","return focus to achievement");
 ach.choose("back");assert(ach.menu().keep==="records","return focus to group");ach.choose("back");assert(ach.returned()==="achievements","return focus to main menu");
 ach.progress(0,{},[0]);assert(ach.entries().every(a=>!a.unlocked),"existing progress reset clears achievements");
 assert(fs.readFileSync(path.join(__dirname,"../js/menus.js"),"utf8").includes('id: "achievements"'),"main menu entry wired");
 assert(h.includes('#menuList .opt.on.braked')&&h.includes('outline: 5px dotted #fff'),"menu brake distinct");
 assert(h.includes("max-height: 48dvh")&&h.includes("overflow-y: auto")&&h.includes("max-height: 600px"),"compact layout");
 function lum(hex){return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0)}
 const contrast=(x,y)=>(Math.max(lum(x),lum(y))+.05)/(Math.min(lum(x),lum(y))+.05);
 assert(contrast("ffffff","34265d")>=7&&contrast("211532","ffdb55")>=7,"selected and unselected label contrast exceeds 7:1");
 const badge=/\.chip\.lv \{\s*background: #([0-9a-f]{6});/.exec(h);
 assert(badge&&contrast("ffffff",badge[1])>=4.5,"level badge text contrast is at least 4.5:1");
 // Graphics quality integration: exercise the real renderer/quality helpers.
 const graphicsSource=city.slice(city.indexOf("let renderer;"),city.indexOf("const scene = new THREE.Scene();"));
 const graphicsHarness=new Function("hub",`const window=hub?{NarbeGraphics:{openGame(id,options){if(id!=="switchcab"||options.highRatio!==2)throw Error("bad game id");return hub}}}:{};
 let game={gfx:1},saved=0,resizes=0,spoken="",created,material={},scene={traverse(fn){fn({material})}},sunL={},cv={},devicePixelRatio=3;
 const THREE={PCFSoftShadowMap:5,WebGLRenderer:class{constructor(options){created=options;this.shadowMap={}}}},$=()=>({classList:{remove(){}}});
 const resize=()=>resizes++,saveGameSettings=()=>saved++,Voice={speak:s=>spoken=s};
 ${graphicsSource}
 return {graphicsMode,graphicsLabel,cycleGraphics,graphicsPixelRatio,initializeRenderer,applyGraphicsQuality,state:()=>({saved,resizes,spoken,created,material,sunL,renderer,game})};`);
 let g=graphicsHarness(null);g.initializeRenderer();assert(g.graphicsMode()==="high"&&g.graphicsPixelRatio(1920,1080)===2&&g.state().created.antialias,"standalone retains High default");
 g.cycleGraphics();assert(g.graphicsMode()==="low"&&g.graphicsPixelRatio(1920,1080)===1&&!g.state().renderer.shadowMap.enabled&&g.state().saved===1&&g.state().material.needsUpdate,"standalone Low persists and disables shadows");
 let quality="low",choice="hub",cycles=0;const shared={get:()=>({quality,choice}),label:()=>choice+":"+quality,cycle(){cycles++;choice="standard";quality="standard"},pixelRatio:(r,w,h)=>quality==="low"?Math.sqrt(921600/(w*h)):quality==="high"?2:r,rendererOptions:o=>({...o,antialias:quality!=="low"}),shadows:(renderer,scene,enabled)=>{renderer.shadowMap.enabled=enabled&&quality!=="low"}};
 g=graphicsHarness(shared);g.initializeRenderer();g.applyGraphicsQuality();
 assert(g.graphicsMode()==="low"&&!g.state().created.antialias&&!g.state().renderer.shadowMap.enabled&&g.graphicsPixelRatio(1920,1080)<1,"Hub Low inherited before renderer creation");
 g.cycleGraphics();assert(g.graphicsMode()==="standard"&&cycles===1&&g.state().saved===0&&g.graphicsPixelRatio(1920,1080)===1&&g.state().sunL.castShadow&&g.state().renderer.shadowMap.enabled,"Hub override stays in shared store");
 quality="high";g.applyGraphicsQuality();assert(g.graphicsMode()==="high"&&g.graphicsPixelRatio(1920,1080)===2,"shared quality changes applied");
 assert(h.includes('"graphics-quality"')&&cam.includes("Promise.resolve(hubGraphics?.ready)")&&cam.indexOf("initializeRenderer();")<cam.indexOf("requestAnimationFrame(loop);")&&cam.includes("hubGraphics?.subscribe(applyGraphicsQuality)"),"Hub module, readiness and subscription wired");
 assert(fx.includes('quality !== "low"')&&fx.includes('bloomPass.enabled = quality === "high"'),"Standard preserves post-processing outlines without bloom; Low bypasses composer");
 // Stable focus storage tied to a valid checkpoint, with no automatic activation.
 const focusCode=turns.slice(turns.indexOf("let junctionScanActive"),turns.indexOf("function openJunction("));
 const saveCode=turns.slice(turns.indexOf("function saveGame("),turns.indexOf("/* ---------- minimap ---------- */"));
 const focusHarness=new Function(`let mode="play",modeKey="shift",testing=false,car={x:2,y:3,d:1,moving:false},level={id:"city",builtin:true},shift={},heat=0,turnNo=2,waiting=[],rival=null,cops=[],closed=new Set(),menu=false,hidden=false;
 const data=new Map(),store=(k,v)=>data.set(k,JSON.parse(JSON.stringify(v))),load=(k,d)=>data.get(k)??d,saveProgress=()=>{},menuOpen=()=>menu,$=()=>({classList:{contains:()=>hidden}});
 ${focusCode}
 ${saveCode}
 return {saveGame,savedGame,recordJunctionFocus,restoreJunctionFocus,matchingJunctionFocus,data,active(v){junctionScanActive=v},focus:()=>junctionFocus,menu(v){menu=v},testing(v){testing=v},moving(v){car.moving=v},setMode(v){modeKey=v}};
 `)();
 const fh=focusHarness,dir={id:"dir1",say:"Turn right",act(){throw Error("must never auto-select")}},other={id:"dir2",say:"Straight on"};
 fh.saveGame();const first=fh.savedGame();fh.active(true);fh.recordJunctionFocus(dir);
 assert(fh.data.get("switchcity-junction-focus").checkpoint===first.scanCheckpoint&&fh.focus().id==="dir1","highlight persisted against current checkpoint");
 fh.menu(true);fh.recordJunctionFocus(other);fh.menu(false);assert(fh.focus().id==="dir1","pause menu cannot replace driving focus");
 fh.moving(true);fh.recordJunctionFocus(other);fh.moving(false);assert(fh.focus().id==="dir1","movement cannot replace checkpoint focus");
 fh.saveGame(true);assert(fh.savedGame().scanCheckpoint===first.scanCheckpoint,"settled exit preserves focus");
 fh.restoreJunctionFocus(fh.savedGame());assert(fh.matchingJunctionFocus([other,dir],fh.focus())==="dir1","focus restored by stable identity after reorder");
 assert(fh.matchingJunctionFocus([other],fh.focus())===null&&fh.matchingJunctionFocus([{...dir,say:"Police danger"}],fh.focus())===null&&fh.matchingJunctionFocus([{...dir,disabled:true}],fh.focus())===null,"unavailable or changed choice starts blank");
 fh.recordJunctionFocus(null);assert(fh.focus()===null,"blank scan step persists");
 fh.recordJunctionFocus(dir);fh.saveGame();assert(fh.focus()===null&&fh.savedGame().scanCheckpoint!==first.scanCheckpoint,"new checkpoint resets previous highlight");
 fh.restoreJunctionFocus(first);assert(fh.focus()===null,"old checkpoint cannot restore unrelated focus");
 fh.restoreJunctionFocus({});assert(fh.focus()===null,"legacy saves start blank");
 assert(cam.includes("recordJunctionFocus(it)")&&turns.includes("matchingJunctionFocus(items, restoreFocus)")&&fs.readFileSync(path.join(__dirname,"../js/menus.js"),"utf8").includes('Scan.open(items, $("#opts"), speech, keepId, titleFirst)')&&fs.readFileSync(path.join(__dirname,"../js/hub-scan.js"),"utf8").includes("restoreId:keep??null"),"both scanner paths use stable restore IDs");
 // Automatic gameplay feedback is batched and drained once, not delayed over later scan choices.
 const outcomeSource=turns.slice(turns.indexOf("let automaticSpeech"),turns.indexOf("function takeTips()"));
 const collectSource=turns.slice(turns.indexOf("function collect("),turns.indexOf("function endShift("));
 const dareSource=turns.slice(turns.indexOf("function dareProgress("),turns.indexOf("function dropOff("));
 const earnSource=fs.readFileSync(path.join(__dirname,"../js/progress.js"),"utf8").split("function earn(n) {")[1].split("function applyUI(")[0];
 const outcomes=new Function(`let modeKey="shift",testing=false,combo=0,shift={onboard:[{destName:"Museum",dare:{type:"ramp",have:1,need:2}}],earned:0},heat=2,cops=[],game={cops:true},cash=0,earned=0,segHad=false;
 const DARES=[{type:"ramp",kinds:["ramp"]}],sfx=()=>{},updateHud=()=>{},saveProgress=()=>{},banner=()=>{},rankOf=n=>n>=100?"Expert":"Beginner",startChase=n=>{while(cops.length<n&&cops.length<3)cops.push({chasing:true})};
 ${outcomeSource}
 ${dareSource}
 function earn(n) {${earnSource}
 ${collectSource}
 return {collect,takeOutcomes,queueOutcome,earn,state:()=>({cash,earned,heat,cops,shift})};`)();
 outcomes.collect("coins",10);outcomes.collect("coins",15);outcomes.collect("ramp",80);
 let speech=outcomes.takeOutcomes().join(" ");
 assert(speech.includes("Collected 2 coin rewards. Earned 25 dollars.")&&speech.includes("Promoted!")&&speech.includes("Dare complete for passenger 1, travelling to Museum.")&&speech.includes("Crazy jump! Earned 80 dollars"),"coins, stunt, dare and promotion feedback aggregated");
 assert(outcomes.state().cash===105&&outcomes.state().shift.earned===105,"reward arithmetic unchanged");
 assert(outcomes.takeOutcomes().length===0,"events drained exactly once");
 outcomes.collect("boxes",10);speech=outcomes.takeOutcomes().join(" ");assert(speech.includes("Wanted!")&&outcomes.state().cops.length===2,"new chase announced");
 outcomes.collect("cones",10);assert(outcomes.takeOutcomes().join(" ").includes("Another police car has joined the chase"),"police escalation announced");
 assert(turns.includes("say.push(...takeOutcomes());")&&turns.includes("GPS shortcut stopped early.")&&turns.includes("no spare moves")&&!collectSource.includes("setTimeout(")&&!dareSource.includes("setTimeout("),"arrival feedback before next decision; delayed interruptions removed");
 // Animation-only speed: preserve the original three rates and default.
 const speeds=JSON.parse(city.match(/const SPEEDS = (\[[^\]]+\])/)[1]);
 assert(JSON.stringify(speeds.slice(0,3))===JSON.stringify([0.28,0.42,0.6])&&speeds[3]===0.85&&input.includes("speed: 1"),"existing animation speeds and default unchanged");
 const stepSource=turns.slice(turns.indexOf("const sp = Math.min(1 - car.p, SPEEDS[game.speed]"),turns.indexOf("if (cops.length) {",turns.indexOf("const sp = Math.min(1 - car.p, SPEEDS[game.speed]")));
 const advance=new Function("SPEEDS","speed","nitro","elapsed=.05",`const game={speed},turn={nitro,segs:nitro?2:1,seg:0},car={p:0,x:0,y:0,d:1},RM=true,npcs=[],cops=[],rival=null,DX=[0,1,0,-1],DZ=[-1,0,1,0];let jump=null,rate=0,arrivals=0,events=0,frames=0;
 function segmentEvents(){if(car.p>1)throw Error("overshoot");events++}
 function reachNode(){arrivals++}
 function stepTraffic(){}
 while(!arrivals&&frames++<1000){${stepSource.slice(0,stepSource.lastIndexOf("    }"))}}
 return {frames,arrivals,events,x:car.x};`);
 for(const nitro of [false,true]){
   const results=speeds.map((_,i)=>advance(speeds,i,nitro));
   assert(results.every(r=>r.arrivals===1&&r.x===1&&r.events===r.frames),"each animation speed resolves exactly one block with segment events");
   assert(results.every((r,i)=>!i||r.frames<results[i-1].frames),"faster options reduce animation frames");
 }
 assert(advance(speeds,1,false,.2).frames===12,"5 fps: default drive ends in 2.4 seconds");
 assert(advance(speeds,1,false,12).x===1,"a long frame must stop at the next junction");
 assert(!city.includes("🛹")&&city.includes('icon: "Ramp"'),"ramp is labelled without a skateboard");
 // GPS directions keep their relative ordering unless the player chooses Full.
 const junctionSource=turns.slice(turns.indexOf("function openJunction("),turns.indexOf("function nitroItem("));
 const gpsHarness=new Function("nav","modeKey",`const game={nav,guide:1,wait:5000},car={x:2,y:2,d:0,moving:false},shift=null,DX=[0,1,0,-1],DZ=[-1,0,1,0],NODE=16,COMPASS=["north","east","south","west"],REL=["straight on","right","turn around","left"],DIRWORD=Object.fromEntries(REL.map(x=>[x,[x,x,x,x]]));
 let autoT=null,shown,timers=0,nitroArmed=false;const clearTimeout=()=>{},setTimeout=()=>++timers,target=()=>[3,2],routeDir=()=>1,canGo=()=>true,valid=()=>true,edgeKey=()=>"",goodies={},danger=()=>false,relName=d=>REL[(d-car.d+4)%4],arrows=REL.map(()=>({position:{set(){}},rotation:{},userData:{}})),targets=()=>[],pauseMenu=()=>{},buildRoute=()=>{},updateHud=()=>{},guidance=()=>"Directions",matchingJunctionFocus=()=>null,showBar=items=>shown=items,acc=()=>({auto:false}),quickRouteItem=()=>({id:"quickRoute"});
 ${junctionSource}
 openJunction("Directions");return {roads:shown.filter(x=>x.id.startsWith("dir")),ids:shown.map(x=>x.id),timers};`);
 const fullGPS=gpsHarness(0,"shift"),hintGPS=gpsHarness(2,"shift"),offGPS=gpsHarness(1,"shift");
 assert(fullGPS.roads[0].id==="dir1"&&fullGPS.ids.includes("quickRoute")&&fullGPS.timers===1,"Full prioritises recommended road and supports shortcuts and auto GPS");
 assert(hintGPS.roads.map(x=>x.id).join(",")==="dir0,dir3,dir1,dir2"&&hintGPS.roads[2].say.includes("GPS way")&&!hintGPS.ids.includes("quickRoute")&&hintGPS.timers===0,"Hint names GPS road in natural scan order without shortcuts or auto drive");
 assert(offGPS.roads.map(x=>x.id).join(",")==="dir0,dir3,dir1,dir2"&&offGPS.roads.every(x=>!x.gps&&!x.say.includes("GPS way"))&&offGPS.timers===0&&!offGPS.ids.includes("quickRoute"),"Off has no recommendation");
 assert(gpsHarness(1,"practice").roads[0].id==="dir1","practice keeps teaching GPS regardless of setting");
 assert(cam.includes("game.nav !== 0 && modeKey !== 'practice'")&&turns.includes("const r = game.nav !== 0 && modeKey !== 'practice' ? [] : routeNodes();"),"hint and off hide full route on road and minimap");
 const policeSource=turns.slice(turns.indexOf("function patrolCount("),turns.indexOf("function clearCops("));
 const patrolHarness=new Function(`const game={diff:0,cops:2};let shift={level:1},modeKey="shift",cops=[],copMeshes=[],removed=[];
 const scene={remove:m=>removed.push(m)},copCap=()=>game.diff===2?4:3;
 function addCop(){const c={chasing:true};cops.push(c);copMeshes.push({});return c}
 ${policeSource}
 return {game,shift,patrolCount,topUpPatrols,removeRelaxedPatrols,cops,copMeshes,removed};`)();
 for(let level=1;level<=100;level++){patrolHarness.shift.level=level;patrolHarness.topUpPatrols();assert(patrolHarness.patrolCount()===0&&patrolHarness.cops.length===0,"no Relaxed patrols at level "+level);}
 patrolHarness.game.diff=1;patrolHarness.shift.level=3;patrolHarness.topUpPatrols();assert(patrolHarness.cops.length===1,"Normal patrol appears at level 3");
 patrolHarness.game.diff=0;patrolHarness.cops.push({chasing:true});patrolHarness.copMeshes.push({});patrolHarness.topUpPatrols();assert(patrolHarness.cops.length===1&&patrolHarness.cops[0].chasing&&patrolHarness.removed.length===1&&patrolHarness.copMeshes.length===1,"remove old patrol without removing active chase or misaligning meshes");
 patrolHarness.game.diff=2;patrolHarness.shift.level=2;assert(patrolHarness.patrolCount()===1,"Tough patrol appears at level 2");
 assert(fs.readFileSync(path.join(__dirname,"../js/shift.js"),"utf8").includes(".filter(c => game.diff !== 0 || c.chasing !== false)"),"old saved Relaxed patrols filtered at resume");
 // Feedback is separate from highlight, event banner and scan controls.
 const hubSource=fs.readFileSync(path.join(__dirname,"../js/hub-scan.js"),"utf8");
 assert(h.includes('id="selectionFeedback" class="hide" aria-hidden="true" data-scan-exclude')&&h.includes("#selectionFeedback {")&&h.slice(h.indexOf("#selectionFeedback {"),h.indexOf("/* Optional compact driving HUD.")).includes("pointer-events: none"),"non-interactive high contrast confirmation outside scanner");
 assert(hubSource.includes('sfx("select");\n    showSelectionFeedback(it);')&&hubSource.includes('showSelectionFeedback(BACK)')&&input.includes('showSelectionFeedback({ label: "Pause" })'),"Hub accepted selection, Back and hold-pause share confirmation");
 // Offline package: verify loaded local dependencies and their exact upstream Git blob hashes.
 const root=path.join(__dirname,".."),crypto=require("node:crypto");
 const gitBlob=b=>crypto.createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
 const vendors={"build/three.min.js":"b14f47c0908bab15e890b468d53bb07db0be3a18","examples/js/loaders/GLTFLoader.js":"cfa518ede1b0893f1da14347d78fcd19355f3686","examples/js/shaders/CopyShader.js":"2e89bee22f1dacae0ff72c2dee9edf31e6157de0","examples/js/shaders/LuminosityHighPassShader.js":"a5eab35a5bbf972776b92b45b84e487ab48b9548","examples/js/shaders/FXAAShader.js":"2a45631c727c28e03d1885e755e96e2b6a9992ae","examples/js/postprocessing/EffectComposer.js":"e7054cad6305b1711f80ec33e7ea3e8dbfe59449","examples/js/postprocessing/RenderPass.js":"b212e77958e3eed8d437f8246e676bbd03d5b0c0","examples/js/postprocessing/ShaderPass.js":"9c508b36ee8f4f96f6a5fbbd4c08d945e721e088","examples/js/postprocessing/UnrealBloomPass.js":"66316b38207c6d22d924684cbe2e9e7d23e62a0b","examples/js/postprocessing/OutlinePass.js":"088b40fb592557f264138af65aa10928934c6255"};
 const localScripts=[...h.matchAll(/^\s*<script\s+src="([^"]+)"/gm)].map(m=>m[1].split("?")[0]);
 const links=[...h.matchAll(/<link\b[^>]*href="([^"]+)"/g)];
 // The canonical URL is descriptive metadata, not an offline runtime dependency.
 const canonicalLinks=links.filter(m=>/\brel="canonical"/.test(m[0])).map(m=>m[1]);
 assert(canonicalLinks.length===1&&canonicalLinks[0]==="https://southernadd-cmyk.github.io/taxi/","canonical launch URL is absolute and correct");
 const localLinks=links.filter(m=>!/\brel="canonical"/.test(m[0])).map(m=>m[1]);
 assert([...localScripts,...localLinks].every(p=>!/^([a-z]+:|\/\/)/i.test(p)&&fs.existsSync(path.resolve(root,p))),"all static scripts, styles and icon are bundled locally");
 assert(localScripts.filter(p=>p.startsWith("vendor/three-r128/")).length===Object.keys(vendors).length,"all ten pinned engine scripts loaded");
 for(const [file,sha] of Object.entries(vendors)){
   const p="vendor/three-r128/"+file;
   assert(localScripts.includes(p)&&gitBlob(fs.readFileSync(path.join(root,p)))===sha,"pinned upstream library "+file);
 }
 assert(fs.readFileSync(path.join(root,"vendor/three-r128/LICENSE"),"utf8").includes("MIT"),"Three.js licence retained");
 for(const [font,sha] of [["bungee","59dfddc539f9ebbaf5134c7b272970d88aba0ba9"],["nunito","2ec1f4b0676c83ef33049db87b311171699e9192"]]){
   const p="vendor/fonts/"+font+".css",css=fs.readFileSync(path.join(root,p),"utf8");
   const data=css.match(/data:font\/ttf;base64,([A-Za-z0-9+/=]+)/)?.[1];
   assert(localLinks.includes(p)&&data&&gitBlob(Buffer.from(data,"base64"))===sha,"pinned local "+font+" font");
   assert(fs.readFileSync(path.join(root,"vendor/fonts/"+font+"-OFL.txt"),"utf8").includes("SIL OPEN FONT LICENSE"),"font licence retained");
 }
 for(const p of ["assets/taxi/scene.gltf","assets/city/modular_city_environment.glb"])assert(fs.existsSync(path.join(root,p)),"local model "+p);
 const taxi=JSON.parse(fs.readFileSync(path.join(root,"assets/taxi/scene.gltf"),"utf8"));
 for(const entry of [...(taxi.buffers||[]),...(taxi.images||[])])if(entry.uri&&!entry.uri.startsWith("data:"))assert(!/^(?:[a-z]+:|\/)/i.test(entry.uri)&&fs.existsSync(path.join(root,"assets/taxi",decodeURIComponent(entry.uri))),"local taxi resource "+entry.uri);
 return n;
}
console.log(`${visualTests(...["index.html","js/input-scanning-voice.js","js/city.js","js/city-editor-and-camera.js","js/turns-carpool-police.js","js/visual-effects.js","js/models.js","js/settings.js"].map(p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8")))} visual checks passed`);

// HUB-A02c: run the real receiver with a fake trusted parent.
{
 const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
 const source=fs.readFileSync(path.join(__dirname,"../js/city-editor-and-camera.js"),"utf8");
 const receiver=source.slice(source.indexOf("function receiveHubDisplay("),source.indexOf("if (switchHosted) {",source.indexOf("function receiveHubDisplay(")));
 const parent={},document={documentElement:{dataset:{}}};let updates=0;
 const receive=new Function("switchHosted","window","location","document","applyMotion","applyUI",receiver+";return receiveHubDisplay")(true,{parent},{origin:"https://example.test"},document,()=>updates++,()=>updates++);
 const event={source:parent,origin:"https://example.test",data:{type:"switch-hub-display-settings-changed",settings:{highContrast:true,largeText:true,reducedMotion:true,highlight:"pink"}}};
 receive({...event,source:{}});receive({...event,origin:"https://invalid.test"});receive({...event,data:{...event.data,settings:{...event.data.settings,highlight:"invalid"}}});assert.equal(updates,0);
 receive(event);assert.deepEqual(document.documentElement.dataset,{hubContrast:"true",hubLarge:"true",hubMotion:"true",hubHighlight:"pink"});assert.equal(updates,2);
 receive({...event,data:{...event.data,settings:{highContrast:false,largeText:false,reducedMotion:false,highlight:"cyan"}}});assert.equal(document.documentElement.dataset.hubMotion,"false");assert.equal(document.documentElement.dataset.hubHighlight,"cyan");
 const motion=source.slice(source.indexOf("function applyMotion()"),source.indexOf("if (motionPreference.addEventListener)"));
 const run=new Function("game","motionPreference","document","setLights","RM","camSnap",motion+";applyMotion();return RM");
 document.documentElement.dataset.hubMotion="true";assert.equal(run({motion:false},{matches:false},document,()=>{},false,false),true);
 console.log("PASS shared display preferences and effective reduced motion");
}
