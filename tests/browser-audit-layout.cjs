const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.TEST_URL || "http://127.0.0.1:8000/";
const launch = (args) => chromium.launch({
  ...(process.env.CHROME_EXECUTABLE ? { executablePath: process.env.CHROME_EXECUTABLE } : {}),
  args: ["--no-sandbox", ...args]
});
const frameSizes = [[1272,664], [845,430], [632,310], [312,647]];

async function inventory(frame, selector) {
  return frame.locator(selector).evaluateAll(buttons => buttons.map(button => {
    const r=button.getBoundingClientRect(),s=getComputedStyle(button);
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {
      name:button.getAttribute("aria-label") || button.innerText,
      rect:[r.x,r.y,r.width,r.height],
      inside:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
      hit:hit===button||button.contains(hit),
      target:r.width>=24&&r.height>=24,
      unclipped:(!["hidden","clip"].includes(s.overflowX)||button.scrollWidth<=button.clientWidth+1)&&(!["hidden","clip"].includes(s.overflowY)||button.scrollHeight<=button.clientHeight+1)
    };
  }));
}
async function geometry(frame, selector, label) {
  const rows=await inventory(frame,selector);
  assert.ok(rows.length, label+" choices present");
  const bad=rows.filter(r=>!r.inside||!r.target||!r.hit||!r.unclipped);
  assert.deepEqual(bad,[],label+" all choices fit and accept input");
}
async function setup(context, auto, parking) {
  await context.addInitScript(({auto,parking})=>{
    if(!localStorage.getItem("switchcity-settings")) {
      localStorage.setItem("switchcity-access", JSON.stringify({autoScan:auto,parking,scanInterval:2000,waitForSpeech:false,inputSensitivity:50}));
      localStorage.setItem("switchcity-voice", JSON.stringify({tts:false}));
      localStorage.setItem("switchcity-settings", JSON.stringify({gfx:0,motion:true,speed:3,sfx:false,music:false,engine:false,nav:0,wait:0}));
      localStorage.setItem("switchcity-cash","900");
      localStorage.setItem("switchcity-earned","2000");
    }
  },{auto,parking});
}
async function runPractice() {
  const browser=await launch(["--disable-webgl"]);
  try {
    const context=await browser.newContext({viewport:{width:632,height:310},reducedMotion:"reduce"});
    await setup(context,true,"chosen");
    const page=await context.newPage();const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(base);
    await page.locator("#menuList button").first().waitFor({timeout:45000});
    assert.ok(await page.locator("#noGL").isVisible(),"no WebGL path exercised");
    assert.ok(await page.locator("#status").isVisible(),"parked on opening menu");
    await geometry(page,"#menuList button","640×360 Hub frame: parked main menu");
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>Scan.items[Scan.index]?.id==="practice");
    await page.waitForTimeout(100);await page.keyboard.press("Enter");
    await page.waitForFunction(()=>modeKey==="practice"&&!menuOpen());
    const state=()=>page.evaluate(()=>({cash,earned,save:localStorage.getItem("switchcity-game3")}));
    const initial=await state();
    async function choose(predicate) {
      const id=await page.evaluate(predicate);
      assert.ok(id,"practice route choice");
      await page.waitForFunction(id=>Scan.items[Scan.index]?.id===id,id,{timeout:25000});
      await page.keyboard.press("Enter");
    }
    await choose(()=>Scan.items.find(x=>x.gps)?.id);
    await page.waitForFunction(()=>!car.moving&&car.x===4&&car.y===5);
    await choose(()=>Scan.items.find(x=>x.id.startsWith("pick"))?.id);
    await page.waitForFunction(()=>shift.onboard.length===1);
    await choose(()=>Scan.items.find(x=>x.gps)?.id);
    await page.locator("#menuTitle").filter({hasText:"Fare complete!"}).waitFor({timeout:30000});
    assert.equal(await page.locator("#modeName").textContent(),"DRIVING PRACTICE · 3 / 3");
    assert.match(await page.locator("#missionText").textContent(),/Practice complete/);
    assert.ok(!(await page.locator("#hud").isVisible()),"result does not show stale driving HUD");
    assert.equal(await page.locator("#banner.show").count(),0,"stale passenger banner gone");
    assert.deepEqual(await state(),initial,"practice changes neither money nor save");
    await geometry(page,"#menuList button","fare completion");
    if(await page.locator("#status").isVisible())await page.keyboard.press("Enter");
    await page.waitForFunction(()=>Scan.items[Scan.index]?.id==="again");
    await page.waitForTimeout(100);await page.keyboard.press("Enter");
    await page.waitForFunction(()=>!menuOpen()&&shift.delivered===0);
    assert.ok(await page.locator("#hud").isVisible(),"replay restores driving HUD");
    assert.equal(await page.locator("#modeName").textContent(),"DRIVING PRACTICE · 1 / 3");
    assert.deepEqual(errors,[]);
    console.log("No-WebGL: parked menu, switch-only practice completion, preserved money/save and replay passed.");
    await context.close();
  } finally { await browser.close(); }
}
async function runLayouts(){
  // Reproduce the actual Hub frame sizes with the existing native keyboard
  // opt-in, while loading the real packaged game, its assets and rules.
  const browser=await launch(["--enable-webgl","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]);
  try {
    const context=await browser.newContext({viewport:{width:1272,height:664},reducedMotion:"reduce"});
    await setup(context,false,"off");
    const page=await context.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    const host=new URL("/switch/index.html",base).href;
    await page.route(host,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en"><body style="margin:0"><iframe title="Switch Cab" src="'+new URL("?hubKeyboard=1",base).href+'" style="width:100vw;height:100vh;border:0;display:block"></iframe></body></html>'}));
    await page.goto(host);
    const frame=page.frames().find(f=>f.parentFrame());
    await frame.locator("#menuList button").first().waitFor({timeout:45000});
    assert.equal(await frame.evaluate(()=>window.taxiKeyboardNavigation),true);
    assert.equal(await frame.locator("#noGL").isVisible(),false,"WebGL path exercised");
    const go=async id=>{
      for(let n=0;n<40;n++){
        if(await frame.evaluate(()=>document.hasFocus()&&Scan.items[Scan.index]?.id)===id){await page.keyboard.press("Enter");return}
        await page.keyboard.press("Tab");
      }
      throw Error("Tab did not reach "+id);
    };
    async function settle() {
      await frame.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
      // Software WebGL can report stale styles until a compositor frame has
      // been presented after resizing or changing stress-test styles.
      await page.screenshot();
    }
    async function layouts(selector, label) {
      for(const [width,height] of frameSizes){
        await page.setViewportSize({width,height});await settle();
        await geometry(frame,selector,label+" "+width+"x"+height);
        console.log("PASS "+label+" "+width+"x"+height);
      }
      await page.setViewportSize({width:1272,height:664});
      await settle();
      // At enlarged text and WCAG text spacing, every focused control
      // must stay wholly visible and clickable; vertical overflow may
      // scroll only when the larger content genuinely needs it.
      for(const kind of ["spacing","size"]){
        const style=await frame.addStyleTag({content:kind==="spacing"?"*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}":"/* doubled computed font sizes below */"});
        const records=await frame.evaluateHandle(kind=>{
          if(kind!=="size")return [];
          const list=[...document.querySelectorAll("body *")].filter(e=>e instanceof HTMLElement&&e.getClientRects().length&&getComputedStyle(e).visibility==="visible"&&[...e.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim())).map(e=>({e,prior:e.style.fontSize,priority:e.style.getPropertyPriority("font-size"),size:parseFloat(getComputedStyle(e).fontSize)}));
          list.forEach(({e,size})=>e.style.setProperty("font-size",2*size+"px","important"));
          return list;
        },kind);
        await settle();
        const choices=frame.locator(selector);
        const count=await choices.count();
        await choices.first().focus();
        for(let i=0;i<count;i++){
          const el=choices.nth(i);
          assert.equal(await el.evaluate(b=>b===document.activeElement),true,label+" Tab order "+i);
          const name=await el.getAttribute("aria-label");
          const active=(await inventory(frame,selector)).find(x=>x.name===name);
          assert.ok(active?.inside&&active.hit&&active.unclipped&&active.target,label+" "+kind+" active choice visible "+JSON.stringify(active));
          if(i<count-1)await page.keyboard.press("Tab");
        }
        await records.evaluate(rs=>rs.forEach(({e,prior,priority})=>prior?e.style.setProperty("font-size",prior,priority):e.style.removeProperty("font-size")));
        await records.dispose();await style.evaluate(e=>e.remove());
        console.log("PASS "+label+" "+kind);
      }
    }
    await go("settings");await go("driving");
    await layouts("#menuList button","driving settings");
    await go("back");await go("back");await go("relaxed");
    await go(await frame.evaluate(()=>Scan.items.find(x=>x.id.startsWith("lv")).id));
    await frame.waitForFunction(()=>mode==="play"&&!car.moving&&Scan.items.some(x=>x.id==="pause"));
    // At the normal desktop frame size, the empty seats use a single
    // instrument row; the square map no longer masks the city's corners.
    const dash=await frame.evaluate(()=>{
      const empty=[...document.querySelectorAll("#missionText>.seat.empty")];
      return { tops:empty.map(e=>Math.round(e.getBoundingClientRect().top)),
        mapRadius:parseFloat(getComputedStyle(document.getElementById("mm")).borderRadius),
        cash:getComputedStyle(document.getElementById("cash"),"::before").content,
        mode:document.getElementById("modeName").textContent };
    });
    assert.equal(dash.tops.length,3,"new relaxed shift shows all three empty seats");
    assert.equal(new Set(dash.tops).size,1,"empty seats share a single desktop row");
    assert.ok(dash.mapRadius<=4,"square map retains all four corners");
    assert.match(dash.cash,/CASH/);
    assert.match(dash.mode,/Nitro.*Shift/);
    await layouts("#opts button","junction start");
    const before=await frame.evaluate(()=>turnNo);
    await go(await frame.evaluate(()=>Scan.items.find(x=>x.id.startsWith("dir")&&!x.danger).id));
    await frame.waitForFunction(n=>!car.moving&&turnNo>n&&Scan.items.some(x=>x.id==="pause"),before,{timeout:90000});
    await layouts("#opts button","junction arrival");
    await go("pause");await layouts("#menuList button","pause");
    assert.deepEqual(errors,[]);
    console.log("WebGL: four gameplay checkpoints, compact and narrow dimensions, enlarged text/spacing and native Tab order passed.");
    await context.close();
  } finally { await browser.close(); }
}
(async()=>{await runPractice();await runLayouts()})().catch(error=>{console.error(error);process.exitCode=1});
