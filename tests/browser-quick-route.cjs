const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}), args: ["--disable-webgl", "--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem("switchcity-access", JSON.stringify({ autoScan: true, scanInterval: 1000, parking: "off", waitForSpeech: false }));
      localStorage.setItem("switchcity-voice", JSON.stringify({ tts: false }));
      localStorage.setItem("switchcity-settings", JSON.stringify({ gfx: 0, motion: true, speed: 2, sfx: false, music: false, engine: false }));
    });
    await page.goto(process.env.TEST_URL || "http://127.0.0.1:8000/", { waitUntil: "domcontentloaded" });
    const menu = name => page.locator("#menuList").getByRole("button", { name }).first().click();
    await page.locator("#menuTitle").filter({ hasText: "Switch Cab" }).waitFor();
    await menu(/Start a taxi shift/);
    await menu(/Taxi shift. Choose a city/);
    await menu(/Neon Downtown/);
    await page.waitForFunction(() => mode === "play" && !car.moving);

    // A late normal shift has a rival, nonzero mild heat and a completed
    // dare. Pin the road and actor state to exercise the actual turn engine
    // deterministically (without changing any production code or controls).
    const route = await page.evaluate(() => {
      shift.onboard = [{ dest: [7, 1], destName: "the park", patience: 20, dare: { type: "coins", have: 10, need: 10 } }];
      clearWaiting(); clearCops(); clearRival(); clearRoadworks();
      game.nav = 0; game.diff = 1; game.cops = 1; game.wait = 0;
      heat = 2; nitroArmed = false; shift.level = 2; shift.fuel = 40;
      pendingDares = []; combo = 0; rand = rng(1729);
      Object.assign(car, { x: 1, y: 1, d: 1, p: 0, moving: false, ang: -Math.PI / 2 });
      for (const key of Object.keys(goodies)) { city.remove(goodies[key].g); delete goodies[key]; }
      SPEEDS[game.speed] = 4;
      for (let i = 0; i < WANT_WAITING; i++) {
        const w = { id: "corridor-" + i, x: i, y: 8, dest: [6, 6], destName: "the park", pay: 100, size: "SHORT", col: 0x3ccf6a };
        makeWaitingVisual(w); waiting.push(w);
      }
      targetPick = shift.onboard[0];
      addRival();
      Object.assign(rival, { x: 8, y: 0, d: 2, target: waiting[0] });
      planCops(); takeTips();
      openJunction("Safe corridor.");
      window.quickStartTurn = turnNo;
      return { length: quickRouteLength(1, [7, 1]), rival: !!rival, heat };
    });
    assert.deepEqual(route, { length: 3, rival: true, heat: 2 });
    await page.waitForFunction(() => Scan.items[Scan.index]?.id === "quickRoute", null, { timeout: 20000 });
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !car.moving && turnNo >= window.quickStartTurn + 3 && Scan.items.some(x => x.id === "pause"), null, { timeout: 30000 });
    assert.deepEqual(await page.evaluate(() => ({ x: car.x, y: car.y, turns: turnNo-window.quickStartTurn, fuel: shift.fuel, patience: shift.onboard[0].patience })),
      { x: 4, y: 1, turns: 3, fuel: 37, patience: 17 });
    // A fresh passenger at the next junction is still a stop, and a
    // two-block shortcut may not carry the cab past them.
    await page.evaluate(() => {
      const w = waiting[1]; w.x = 5; w.y = 1;
      targetPick = shift.onboard[0]; planCops(); openJunction("New passenger ahead.");
    });
    assert.equal(await page.locator("#opts").getByRole("button", { name: /^GPS shortcut/ }).count(), 0);
    assert.equal(await page.evaluate(() => quickRouteLength(1, [7,1])), 1);
    await page.waitForFunction(() => Scan.items[Scan.index]?.id === "dir1", null, { timeout: 20000 });
    await page.keyboard.press("Enter");
    await page.locator("#opts").getByRole("button", { name: /^Pick up/ }).waitFor();
    assert.equal(await page.evaluate(() => car.x), 5);
    assert.deepEqual(errors, []);
    console.log("GPS shortcut: normal shift with rival, mild heat and complete dare; three real turns via one switch, then stop for passenger.");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
