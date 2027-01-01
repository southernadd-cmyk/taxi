// Review regression: exercise the packaged game in a same-origin Hub-style
// frame, using manual switch presses rather than clicking game controls.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const base=process.env.TEST_URL||"http://127.0.0.1:8000/";
(async()=>{
  const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{}),args:["--no-sandbox","--enable-webgl","--use-angle=swiftshader","--enable-unsafe-swiftshader","--mute-audio"]});
  try {
    const ctx=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:"no-preference"});
    await ctx.addInitScript(()=>{
      if(!localStorage.getItem("switchcity-settings")){
        localStorage.setItem("switchcity-settings",JSON.stringify({gfx:0,cam:0,motion:false,sfx:false,music:false,engine:false,speed:3}));
        localStorage.setItem("switchcity-access",JSON.stringify({autoScan:false,waitForSpeech:false,parking:"off",inputSensitivity:50}));
        localStorage.setItem("switchcity-voice",JSON.stringify({tts:false}));
        localStorage.setItem("narbe-scan-settings",JSON.stringify({autoScan:false,parking:"off",waitForSpeech:false}));
        localStorage.setItem("narbe-voice-settings",JSON.stringify({ttsEnabled:false}));
      }
    });
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const host=new URL("/switch/index.html",base).href;
    await page.route(host,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en"><body style="margin:0"><div style="height:48px">Hub header</div><iframe title="Switch Cab" src="'+base+'" style="width:100vw;height:calc(100vh - 48px);border:0;display:block"></iframe></body></html>'}));
    await page.goto(host);
    const fr=page.frames().find(f=>f.parentFrame())||await page.waitForEvent("frameattached");
    await fr.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(await fr.evaluate(()=>switchHosted&&!acc().auto),true);
    await fr.locator("#menuTitle").click();
    const go=async id=>{
      for(let i=0;i<38;i++){
        if(await fr.evaluate(()=>Scan.items[Scan.index]?.id)===id){
          await page.keyboard.press("Enter");await page.waitForTimeout(150);return;
        }
        await page.keyboard.press("Space");await page.waitForTimeout(125);
      }
      throw Error("Cannot reach "+id);
    };
    const status=fr.locator("#status");
    assert.ok(await status.isVisible(),"manual neutral scan has a visible cue");
    assert.match(await status.innerText(),/Next switch/);
    await page.keyboard.press("Space");await page.waitForTimeout(150);
    assert.ok(!(await status.isVisible()),"cue disappears when choice is highlighted");
    await go("how");
    const fit=async(label)=>{
      await fr.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
      await page.screenshot();
      const layout=await fr.evaluate(()=>{
        const m=document.querySelector("#menu"),s=document.querySelector("#menuSub"),r=s.getBoundingClientRect();
        const buttons=[...document.querySelectorAll("#menuList button")];
        return {scroll:m.scrollTop,overflow:m.scrollHeight-m.clientHeight,top:r.top,bottom:r.bottom,height:innerHeight,buttons:buttons.map(b=>{const r=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&r.width>=24&&r.height>=24;})};
      });
      assert.equal(layout.scroll,0,label+" opens at the top");
      assert.ok(layout.top>=0&&layout.bottom<=layout.height+1,label+" whole page text visible");
      assert.ok(layout.buttons.every(Boolean),label+" all scan stops visible");
    };
    for(let n=1;n<=8;n++){
      assert.match(await fr.locator("#menuSub").innerText(),new RegExp(n+" of 8"));
      await fit("help page "+n);
      if(n<8)await go("next");
    }
    await go("previous");
    assert.match(await fr.locator("#menuSub").innerText(),/7 of 8/);
    for(const [width,height] of [[390,844],[844,480],[1280,720]]){
      await page.setViewportSize({width,height});
      await fit("help responsive "+width+"x"+height);
    }
    await go("back");
    assert.equal(await fr.locator("#menuTitle").innerText(),"Switch Cab");
    await go("shift");await go("shift");
    await go(await fr.evaluate(()=>Scan.items.find(x=>x.id.startsWith("lv")).id));
    await fr.waitForFunction(()=>mode==="play"&&!car.moving);
    const hud=fr.locator("#hud");
    assert.ok(await hud.isVisible(),"HUD visible when driving");
    await go("pause");assert.ok(!(await hud.isVisible())&&!(await fr.locator("#mm").isVisible()),"pause hides the entire HUD including the minimap");
    await go("settings");await go("driving");assert.ok(!(await hud.isVisible()),"nested settings do not cover a visible HUD");
    await go("back");await go("back");await go("continue");
    assert.ok(await hud.isVisible(),"resume restores the unchanged HUD");
    // Sample the true camera-to-cab segment against world-space city bounds
    // for eight actual turns. The unprotected build reproduced intersections.
    await fr.evaluate(()=>{
      const bounds=blockGroups.flatMap(g=>g?g.children.map(c=>new THREE.Box3().setFromObject(c)).filter(b=>b.max.y>=2.8):[]);
      let samples=0,blocked=0;
      window.reviewCamera={get:()=>({samples,blocked})};
      reviewCamera.timer=setInterval(()=>{
        if(mode!=="play"||menuOpen()||!car.moving)return;
        samples++;
        const [x,z]=pos(car),target=new THREE.Vector3(x,1.4+(playerMesh?.position.y||0),z);
        const direction=new THREE.Vector3().subVectors(camera.position,target),distance=direction.length();
        const ray=new THREE.Ray(target,direction.normalize());
        for(const b of bounds){const hit=ray.intersectBox(b,new THREE.Vector3());if(hit&&hit.distanceTo(target)<distance-.6){blocked++;break;}}
      },30);
    });
    let turns=0;
    for(let n=0;n<8;n++){
      const id=await fr.evaluate(()=>Scan.items.find(x=>x.id==="right")?.id||Scan.items.find(x=>x.id==="left")?.id||Scan.items.find(x=>x.id.startsWith("go"))?.id||Scan.items.find(x=>x.id.startsWith("d"))?.id||Scan.items.find(x=>x.gps)?.id);
      assert.ok(id,"a road choice is available");
      await go(id);await fr.waitForFunction(()=>!car.moving&&Scan.items.some(x=>x.id==="pause"),null,{timeout:30000});turns++;
    }
    const result=await fr.evaluate(()=>{clearInterval(reviewCamera.timer);return reviewCamera.get();});
    assert.equal(turns,8);assert.ok(result.samples>=8,"camera sampled during real turns");
    assert.equal(result.blocked,0,"city props cannot occlude the cab on the test route");
    // Complete a real shift through its end screen, using a deterministic
    // counter fixture to cover all report facts without a long random shift.
    await fr.evaluate(()=>{
      Object.assign(shift,{earned:140,delivered:1,level:2,tips:1,daresWon:1,daresLost:2,walks:1,busts:0,bestCombo:3,bestStreak:1,stolen:1,endReason:"fuel"});
      endShift();
    });
    assert.deepEqual(await fr.evaluate(()=>Scan.items.map(i=>i.id)),["again","menu","report"]);
    const record=await fr.evaluate(()=>JSON.stringify(records));
    await go("report");assert.match(await fr.locator("#menuSub").innerText(),/140 dollars earned, including 1 dollar in tips/);
    for(const [width,height] of [[1280,720],[390,844],[844,480]]){
      await page.setViewportSize({width,height}); await fit("report earnings "+width+"x"+height);
      await go("next");assert.match(await fr.locator("#menuSub").innerText(),/Best combo: 3/);await fit("report skills "+width+"x"+height);
      await go("next");assert.match(await fr.locator("#menuSub").innerText(),/The rival stole 1 fare/);assert.match(await fr.locator("#menuSub").innerText(),/Out of fuel/);await fit("report road "+width+"x"+height);
      await go("previous");await go("previous");
    }
    await go("back");
    assert.deepEqual(await fr.evaluate(()=>Scan.items.map(i=>i.id)),["again","menu","report"]);
    assert.equal(await fr.evaluate(()=>JSON.stringify(records)), record,"reading the report cannot settle twice");
    await go("menu");assert.equal(await fr.locator("#menuTitle").innerText(),"Switch Cab");
    assert.deepEqual(errors,[]);console.log("Manual blank, eight help pages, responsive layout, pause/settings/resume, and camera: ",result);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
