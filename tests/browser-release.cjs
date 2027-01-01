const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.TEST_URL || "http://127.0.0.1:8000/";
const live = process.env.LIVE_CHECK === "1";
(async () => {
  const browser = await chromium.launch({args:["--enable-webgl","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--no-sandbox"]});
  let page;
  try {
    const errors=[], broken=[], cityRequests=[];
    const context=await browser.newContext({viewport:{width:1024,height:768},reducedMotion:"reduce"});
    page=await context.newPage();
    page.on("pageerror",e=>errors.push(e.message));
    page.on("request",r=>{if(new URL(r.url()).pathname.endsWith("/assets/city/modular_city_environment.glb")) cityRequests.push(r.url());});
    page.on("response",r=>{if(r.status()>=400 && new URL(r.url()).origin===new URL(base).origin) broken.push(r.status()+" "+r.url());});
    page.on("requestfailed",r=>{if(new URL(r.url()).origin===new URL(base).origin && r.failure()?.errorText!=="net::ERR_ABORTED") broken.push(r.failure()?.errorText+" "+r.url());});
    // The packaged build must not rely on external CDNs.
    await page.route("**/*",route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
    await page.addInitScript(()=>{
      if(!localStorage.getItem("switchcity-access")) localStorage.setItem("switchcity-access",JSON.stringify({autoScan:true,scanInterval:1000,parking:"off",waitForSpeech:false,inputSensitivity:50}));
      localStorage.setItem("switchcity-voice",JSON.stringify({tts:false}));
      if(!localStorage.getItem("switchcity-settings")) localStorage.setItem("switchcity-settings",JSON.stringify({gfx:0,motion:true,speed:2,sfx:false,music:false,engine:false}));
    });
    await page.goto(base,{waitUntil:"domcontentloaded",timeout:45000});
    await page.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(await page.locator("#noGL").isVisible(),false,"WebGL available");
    assert.equal(await page.evaluate(()=>typeof THREE.WebGLRenderer==="function"&&!!renderer),true,"real Three.js renderer initialized");
    assert.equal(await page.locator("#menuTitle").innerText(),"Switch Cab");
    assert.ok(await page.locator("#menuList button").count()>=5,"main menu populated");
    assert.deepEqual(errors,[],"uncaught startup errors");
    assert.deepEqual(broken,[],"all same-origin resources load");
    if(live){ await page.screenshot({path:"browser-release.png"}); console.log("Published site: real browser startup passed"); return; }

    // Routing is deliberately active, so Chromium's ordinary HTTP cache is
    // disabled: only Switch Cab's verified, path-scoped model cache can
    // avoid a second transfer. Real imported meshes must still be used.
    const cityCount=await page.evaluate(()=>ASSETS.buildings.length);
    assert.ok(cityCount>0,"imported city buildings loaded");
    assert.equal(cityRequests.length,1,"initial city model downloaded once");
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(cityRequests.length,1,"repeat startup reuses intact city GLB");
    assert.equal(await page.evaluate(()=>ASSETS.buildings.length),cityCount,"same imported buildings on repeat");
    // Simulate a corrupted stored asset with an otherwise matching version.
    await page.evaluate(async()=>{
      const url=new URL(CITY_MODEL_PATH,document.baseURI);
      const cache=await caches.open("switchcab-city-model-v1:"+url.pathname);
      await cache.put(url.href,new Response(new Uint8Array([0,1,2]),{headers:{"X-SwitchCab-Model":CITY_MODEL_SHA256}}));
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(cityRequests.length,2,"corrupt cache replaced from network");
    assert.equal(await page.evaluate(()=>ASSETS.buildings.length),cityCount,"same imported buildings after cache repair");

    // Every selection in this sequence uses Enter alone. Test IDs only observe
    // the highlighted item; they never select it or change scanner state.
    const select=async id=>{
      await page.waitForFunction(id=>Scan.items[Scan.index]?.id===id,id,{timeout:45000});
      await page.keyboard.press("Enter");
      await page.waitForTimeout(180);
    };
    await select("relaxed");
    assert.match(await page.locator("#menuSub").innerText(),/Relaxed shift/);
    const cityId=await page.evaluate(()=>Scan.items.find(x=>x.id.startsWith("lv")).id);
    await select(cityId);
    await page.waitForFunction(()=>mode==="play"&&modeKey==="shift"&&!car.moving&&Scan.items.some(x=>x.id==="pause"));
    assert.equal(await page.evaluate(()=>game.diff===0&&shift.fuel===null&&patrolCount()===0&&cops.length===0),true,"Relaxed begins with unlimited fuel and no patrols");
    const road=await page.evaluate(()=>Scan.items.find(x=>x.id.startsWith("dir")&&!x.danger).id);
    const beforeTurn=await page.evaluate(()=>turnNo);
    await select(road);
    await page.waitForFunction(n=>!car.moving&&turnNo>n&&Scan.items.some(x=>x.id==="pause"),beforeTurn,{timeout:30000});
    await select("pause");
    await page.locator("#menuTitle").filter({hasText:"Paused"}).waitFor();
    assert.deepEqual(await page.evaluate(()=>Scan.items.slice(0,2).map(x=>x.id)),["continue","help"]);
    await select("settings");
    await select("driving");
    await select("nav");
    assert.equal(await page.evaluate(()=>game.nav),2,"Hint only selected by one switch");
    assert.equal(await page.evaluate(()=>Scan.items[Scan.index]?.id),"nav","setting redraw preserves identity");
    await select("back");
    await select("back");
    await select("continue");
    assert.equal(await page.evaluate(()=>mode==="play"&&!menuOpen()),true);
    await select("pause");
    await select("menu");
    await page.locator("#menuTitle").filter({hasText:"Switch Cab"}).waitFor();
    assert.ok(await page.evaluate(()=>!!savedGame()),"settled shift saved");
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(cityRequests.length,2,"saved shift reload also reuses repaired city cache");
    await select("continue");
    assert.equal(await page.evaluate(()=>game.diff===0&&game.nav===2&&shift.fuel===null),true,"saved game and preferences survive reload");
    await select("pause");
    await select("menu");
    await select("exit");
    await page.locator("#menuTitle").filter({hasText:"Exit Game"}).waitFor();
    await select("back");
    await page.locator("#menuTitle").filter({hasText:"Switch Cab"}).waitFor();
    console.log("Enter-only path: Relaxed, pause, GPS settings, resume, reload and exit passed");

    // Check manual navigation and usable hit targets at tablet dimensions.
    await page.setViewportSize({width:1024,height:600});
    await select("settings"); await select("switches");
    await select("auto");
    // If a confirmation is needed, select it with the already active scanner.
    if(await page.locator("#menuTitle").innerText()==="Use two switches?") await select("confirm");
    assert.equal(await page.evaluate(()=>acc().auto),false,"two-switch mode selected");
    await page.waitForTimeout(160);
    const previous=await page.evaluate(()=>Scan.index);
    await page.keyboard.press("Space");
    assert.notEqual(await page.evaluate(()=>Scan.index),previous,"Space steps manual scan");
    const heights=await page.locator("#menuList button").evaluateAll(bs=>bs.map(b=>b.getBoundingClientRect().height));
    assert.ok(heights.length && heights.every(h=>h>=64),"tablet buttons at least 64 CSS pixels: "+heights.join(","));
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator("#menuList button").first().isVisible(),true,"narrow screen menu remains available");
    assert.deepEqual(errors,[],"uncaught browser errors");
    assert.deepEqual(broken,[],"packaged resources available without external network");
    await page.screenshot({path:"browser-release.png"});
    console.log("Two-switch step, tablet target size, narrow menu, offline dependency loading passed.");
  } catch(e) {
    if(page){try{console.error("Release state:",JSON.stringify(await page.evaluate(()=>({title:document.querySelector("#menuTitle")?.textContent,mode:typeof mode==="undefined"?null:mode,items:typeof Scan==="undefined"?[]:Scan.items.map(x=>x.id),index:typeof Scan==="undefined"?null:Scan.index}))));await page.screenshot({path:"browser-release.png",timeout:5000});}catch(_){}}
    throw e;
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
