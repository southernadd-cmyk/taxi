const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async()=>{
  const browser=await chromium.launch({args:["--enable-webgl","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--no-sandbox"]});
  let page;
  try{
    page=await browser.newPage({viewport:{width:1024,height:768},reducedMotion:"reduce"});
    const errors=[],missing=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("response",r=>{if(r.status()>=400)missing.push(r.status()+" "+r.url());});
    await page.addInitScript(()=>{
      if(!localStorage.getItem("narbe-graphics-settings"))localStorage.setItem("narbe-graphics-settings",JSON.stringify({quality:"low"}));
      if(!localStorage.getItem("narbe-voice-settings"))localStorage.setItem("narbe-voice-settings",JSON.stringify({ttsEnabled:false}));
      if(!localStorage.getItem("switchcity-settings"))localStorage.setItem("switchcity-settings",JSON.stringify({gfx:0,motion:true,sfx:false,music:false,engine:false}));
    });
    await page.goto("http://127.0.0.1:8000/bennyshub/test-host.html");
    const frame=page.frames().find(f=>f.url().includes("/apps/games/SWITCHCAB/")) || await page.waitForEvent("framenavigated",{predicate:f=>f.url().includes("/apps/games/SWITCHCAB/")});
    await frame.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(await frame.evaluate(()=>!!window.NarbeScanManager&&!!window.NarbeVoiceManager&&!!window.NarbeCommunicationSpeech&&!!hubGraphics),true,"shared modules loaded");
    assert.equal(await frame.evaluate(()=>graphicsMode()),"low","inherited Hub graphics applied before play");
    assert.equal(await frame.evaluate(()=>acc().auto),false,"Hub default uses two switches");
    await frame.locator("#menuTitle").click();
    const stepSelect=async id=>{
      for(let i=0;i<30;i++){
        if(await frame.evaluate(id=>Scan.items[Scan.index]?.id===id,id)){await page.keyboard.press("Enter");await page.waitForTimeout(160);return;}
        await page.keyboard.press("Space"); await page.waitForTimeout(160);
      }
      throw Error("could not reach "+id+" with Space");
    };
    await stepSelect("settings");await stepSelect("switches");
    assert.deepEqual(await frame.evaluate(()=>Scan.items.map(x=>x.id)),["auto","scan","back"],"Hub owns advanced switch settings");
    await stepSelect("back");await stepSelect("back");
    await page.evaluate(()=>{NarbeScanManager.setScanSpeedIndex(0);NarbeScanManager.setAutoScan(true);});
    await frame.waitForFunction(()=>acc().auto&&acc().interval===1000);
    await frame.waitForFunction(()=>Scan.items[Scan.index]?.id==="relaxed",null,{timeout:45000});
    await page.keyboard.press("Enter");
    await frame.locator("#menuSub").filter({hasText:"Relaxed shift"}).waitFor();
    await page.evaluate(()=>NarbeScanManager.setAutoScan(false));
    await frame.waitForFunction(()=>!acc().auto);
    await stepSelect("back");
    await page.evaluate(()=>NarbeGraphics.setHub("standard"));
    await frame.waitForFunction(()=>graphicsMode()==="standard");
    await page.screenshot({path:"browser-hub.png"});
    await stepSelect("exit");
    await page.waitForFunction(()=>window.receivedExit===true);
    assert.deepEqual(errors,[],"no shared integration exceptions");
    assert.deepEqual(missing,[],"no missing Hub or game resources");
    console.log("Pinned Hub modules: actual iframe startup, inherited graphics, switch setting propagation, Enter-only selection, central-only settings and exit message passed.");
  }catch(e){if(page)try{await page.screenshot({path:"browser-hub.png",timeout:5000})}catch(_){}throw e;}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
