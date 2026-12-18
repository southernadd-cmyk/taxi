const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const base=process.env.TEST_URL||"http://127.0.0.1:8000/";
(async()=>{
 const browser=await chromium.launch({args:["--enable-webgl","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--no-sandbox"]});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:"reduce"});
  await ctx.addInitScript(()=>{
   if(window===top){
    localStorage.setItem("narbe-scan-settings",JSON.stringify({autoScan:false,scanSpeedIndex:0,inputSensitivityIndex:3}));
    localStorage.setItem("switchcity-settings",JSON.stringify({gfx:0,motion:true,speed:0,sfx:false,music:false,engine:false,nav:0,wait:5000}));
   }
  });
  const page=await ctx.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const host=new URL("/switch/index.html",base).href;
  await page.route(host,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en"><title>Keyboard test host</title><body style="margin:0"><button id="before">Before game</button><iframe title="Switch Cab" src="'+new URL("?hubKeyboard=1",base).href+'" style="width:100%;height:650px;border:0"></iframe><button id="after">After game</button><script>window.exited=false;addEventListener("message",e=>{if(e.source===document.querySelector("iframe")?.contentWindow&&e.origin===location.origin&&e.data?.action==="focusBackButton"){exited=true;document.querySelector("iframe").remove();document.getElementById("after").focus();}})</script></body></html>'}));
  await page.goto(host);
  const frame=page.frames().find(f=>f.parentFrame());
  await frame.locator("#menuList button").first().waitFor({timeout:45000});
  assert.equal(await frame.evaluate(()=>window.taxiKeyboardNavigation),true,"trusted Hub flag");
  assert.equal(await frame.locator("#menuList button").evaluateAll(bs=>bs.every(b=>b.tabIndex===0)),true,"native tab order");
  await page.locator("#before").focus();
  const focused=()=>frame.evaluate(()=>Scan.items[Scan.index]?.id??null);
  const go=async(id,key="Enter")=>{
   for(let i=0;i<45;i++){
    if(await focused()===id){await page.keyboard.press(key);return}
    await page.keyboard.press("Tab");
   }
   throw Error("Tab never reached "+id);
  };
  await page.keyboard.press("Tab");
  assert.equal(await focused(),"practice");
  await page.keyboard.press("Tab");
  assert.equal(await focused(),"relaxed");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await focused(),"practice");
  await page.waitForTimeout(1500);
  assert.equal(await focused(),"practice","no automatic cursor movement");
  assert.equal(await frame.locator(".opt.on").count(),0);
  await go("settings","Space");
  await go("driving");
  await go("wait","Space");
  assert.equal(await frame.evaluate(()=>game.wait),5000,"native mode does not mutate automatic-drive preference");
  assert.equal(await focused(),"wait","settings redraw restores focus");
  await go("back");await go("back","Space");
  await go("relaxed");
  const city=await frame.evaluate(()=>Scan.items.find(x=>x.id.startsWith("lv")).id);
  await go(city,"Space");
  await frame.waitForFunction(()=>mode==="play"&&!car.moving&&Scan.items.some(x=>x.id==="pause"),null,{timeout:45000});
  const n=await frame.evaluate(()=>turnNo);
  await page.waitForTimeout(5400);
  assert.equal(await frame.evaluate(()=>turnNo),n,"no auto-drive despite saved GPS wait");
  const road=await frame.evaluate(()=>Scan.items.find(x=>x.id.startsWith("dir")&&!x.danger).id);
  await go(road);
  await frame.getByRole("button",{name:"Pause driving",exact:true}).waitFor();
  assert.equal(await frame.evaluate(()=>document.activeElement?.getAttribute("aria-label")),"Pause driving","focus follows driving action");
  await page.keyboard.press("Space");
  await frame.locator("#menuTitle").filter({hasText:"Paused"}).waitFor();
  // Verify that the moving pause really froze an in-flight turn.
  const state=()=>frame.evaluate(()=>({
   mode,menu:menuOpen(),moving:car.moving,turn:turnNo,x:car.x,y:car.y,p:car.p,
   speed:game.speed,choices:Scan.items.map(x=>x.id)
  }));
  const paused=await state();
  assert.equal(paused.menu,true,"pause menu open");
  assert.equal(paused.moving,true,"paused during an active turn");
  assert.equal(paused.turn,n,"turn not yet complete");
  await page.waitForTimeout(800);
  assert.deepEqual(await state(),paused,"the paused car and turn remain frozen");
  await go("continue");
  const resumed=await state();
  assert.equal(resumed.menu,false,"continue closes the pause menu");
  assert.ok(resumed.moving||resumed.turn>n,"continue resumes the existing turn");
  try{
   // Software WebGL can run at very low frame rates on shared CI runners.
   // At slow speed, the game limits simulated time per rendered frame.
   // Allow enough wall time without changing speed or advancing game state.
   await frame.waitForFunction(n=>!car.moving&&turnNo>n&&Scan.items.some(x=>x.id==="pause"),n,{timeout:90000,polling:250});
  }catch(e){
   console.error("Keyboard resume failed:",JSON.stringify({paused,resumed,current:await state(),errors}));
   throw e;
  }
  await go("pause","Space");
  await go("exit");
  await page.waitForFunction(()=>window.exited===true);
  assert.equal(await page.locator("#after").evaluate(b=>b===document.activeElement),true,"host regained focus");
  assert.deepEqual(errors,[]);
  console.log("Native keyboard: trusted opt-in, Tab, reverse Tab, Enter/Space, focus restoration, no timed GPS, moving pause, resume, and exit passed.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
