/* ======================= turn-based shift: carpool, police, dares, nitro ======================= */
// Every junction is one turn. When the cab moves one block, every police car moves one block and
// every passenger loses one move of patience. Nothing happens between turns, so nothing is timed.
const MODES = {
  shift: { name: "Taxi shift" },
  daily: { name: "Daily challenge" },
  cruise: { name: "Cruise", roam: true },
  practice: { name: "Driving practice" },
};
// Dialogue is cosmetic: exactly the same random draws as the original
// pickup and drop-off lines, so daily challenge and fare mechanics are unchanged.
const PASSENGER_VOICES = [
  {id:"friendly",pickup:["Hello, driver!","Glad you stopped.","Lovely to see a cab."],thanks:["Much appreciated!","Thanks for the lift.","Lovely ride!"]},
  {id:"quiet",pickup:["Hello.","Thanks for stopping.","Just a lift, please."],thanks:["Thank you.","Cheers, driver.","That's great, thanks."]},
  {id:"chatty",pickup:["What a busy city!","Nice cab!","I've been looking for a taxi."],thanks:["I'll remember this cab!","What a trip!","See you around!"]},
  {id:"practical",pickup:["Right, let's get going.","Ready when you are.","Good, a taxi."],thanks:["That's my stop.","Made it, thanks.","Job done, cheers."]},
  {id:"cheerful",pickup:["Perfect timing!","Hello there!","Off we go!"],thanks:["Brilliant, thank you!","Five stars from me!","Have a good shift!"]},
];
function passengerVoice(p) {
  return PASSENGER_VOICES.find(v=>v.id===p.voice)||PASSENGER_VOICES[0];
}
function assignPassengerVoice(p, sample) {
  const slot=Math.min(PASSENGER_VOICES.length*3-1,Math.max(0,Math.floor(sample*PASSENGER_VOICES.length*3)));
  p.voice=PASSENGER_VOICES[Math.floor(slot/3)].id;
  return passengerVoice(p).pickup[slot%3];
}
function passengerPickupLine(p, sample) {
  const intro=p.getaway ? "The police are after me!" : assignPassengerVoice(p,sample);
  return intro+" "+p.destName+", please. Base fare: "+p.pay+" dollars. "+
    (p.patience==null?"No time limit.":"You have "+p.patience+" moves.");
}
function passengerDropLine(p, sample) {
  if(p.getaway)return "Made it to the Hideout.";
  if(p.dare&&p.dare.have<p.dare.need)return "We're here, but the dare wasn't completed.";
  if(p.dare&&p.dare.have>=p.dare.need)return "You did the dare!";
  const bank=passengerVoice(p).thanks;
  return bank[Math.min(bank.length-1,Math.max(0,Math.floor(sample*bank.length)))];
}
const SEATS = 3,
  MAX_STRIKES = 3,
  SPOT = [0, 2, 3];
let mode = "menu",
  modeKey = "shift",
  shift = null,
  waiting = [],
  cops = [],
  copMeshes = [],
  heat = 0,
  evade = 0,
  turnNo = 0,
  turn = null,
  targetPick = null,
  nitroArmed = false,
  pendingDares = [];
let autoT = null,
  resetArmed = false,
  combo = 0,
  segHad = false,
  curSeg = null,
  jump = null,
  testing = false,
  roamCoins = 0,
  buyArmed = null,
  restartArmed = false,
  workGroup = null;
let rand = Math.random;
const TIPS = load("switchcity-tips", {});
let tipQueue = [];
function tip(id, text) {
  if (testing || modeKey === "practice" || TIPS[id]) return;
  TIPS[id] = 1;
  store("switchcity-tips", TIPS);
  tipQueue.push("Tip: " + text);
}
// Automatic outcomes are collected until the next decision. Do not let
// delayed utterances interrupt an unrelated highlighted switch choice.
let automaticSpeech = [], coinReward = 0, coinCount = 0;
function queueOutcome(text) {
  if (text) automaticSpeech.push(text);
}
function takeOutcomes() {
  const coins = coinCount ? "Collected " + coinCount + " coin reward" + (coinCount === 1 ? "" : "s") + ". Earned " + coinReward + " dollars." : "";
  const result = [coins, ...automaticSpeech].filter(Boolean);
  automaticSpeech = [];
  coinReward = coinCount = 0;
  return result;
}
function takeTips() {
  return tipQueue.splice(0).join(" ");
}
const car = { x: 4, y: 4, d: 0, p: 0, moving: false, ang: 0 };
let playerMesh = null;
const playerGlow = new THREE.PointLight(0xffc040, 1.1, 16);
scene.add(playerGlow);
const nodeEq = (a, x, y) => a && a[0] === x && a[1] === y;
const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const shortName = (s) => cap(s.replace(/^the /, ""));

/* ---------- places and waiting passengers ---------- */
function places() {
  const out = [];
  const nm = {
    PZ: "Pizza Palace",
    MU: "the City Museum",
    HO: "the Hideout",
    P: "the park",
    W: "the pool",
    S: "the shops",
    H: "the houses",
    T: "the office towers",
    Z: "the plaza",
  };
  level.blocks.forEach((c, i) => {
    const bx = i % B,
      by = Math.floor(i / B);
    out.push({
      name: nm[c],
      code: c,
      node: [
        [bx, by],
        [bx + 1, by],
        [bx, by + 1],
        [bx + 1, by + 1],
      ][i % 4],
    });
  });
  return out;
}
function fareColor(n) {
  return n >= 10 ? 0x3ccf6a : n >= 6 ? 0xffd23f : 0xff4a3c;
}
function makeWaitingVisual(w) {
  const g = new THREE.Group();
  const p = person();
  p.position.set(LANE + 2.6, 0, LANE + 2.6);
  p.rotation.y = -Math.PI * 0.75;
  g.add(p);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 3.4, 40),
    basic(w.col, { side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(LANE + 2.6, 0.12, LANE + 2.6);
  g.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 26, 20, 1, true),
    basic(w.col, {
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  beam.position.set(LANE + 2.6, 13, LANE + 2.6);
  g.add(beam);
  const ic = emojiSprite("🙋", 4.5);
  ic.position.set(LANE + 2.6, 5.2, LANE + 2.6);
  g.add(ic);
  const tag = labelSprite(w.size + " $" + w.pay, "#1d1238", "#" + w.col.toString(16).padStart(6, "0"), 0.55);
  tag.position.set(LANE + 2.6, 9, LANE + 2.6);
  g.add(tag);
  g.position.set(w.x * NODE, 0, w.y * NODE);
  scene.add(g);
  w.g = g;
  w.icon = ic;
}
const WANT_WAITING = 4;
function spawnWaiting(near) {
  if (!shift) return;
  let guard = 0;
  while (waiting.length < WANT_WAITING && guard++ < 20) {
    const pl = places();
    let node,
      tries = 0;
    const close = near || rand() < 0.6;
    near = false;
    do {
      node = [Math.floor(rand() * G), Math.floor(rand() * G)];
      tries++;
    } while (
      tries < 120 &&
      ((close && tries < 80 && moves(car.x, car.y, node[0], node[1]) > 6) ||
        Math.abs(node[0] - car.x) + Math.abs(node[1] - car.y) < 2 ||
        (rival && nodeEq([rival.x, rival.y], node[0], node[1])) ||
        waiting.some((w) => w.x === node[0] && w.y === node[1]) ||
        shift.onboard.some((p) => nodeEq(p.dest, node[0], node[1])))
    );
    const cands = pl.filter(
      (p) => Math.abs(p.node[0] - node[0]) + Math.abs(p.node[1] - node[1]) >= 3 && p.code !== "HO",
    );
    const dst = cands[Math.floor(rand() * cands.length)] || pl[0];
    const n = moves(node[0], node[1], dst.node[0], dst.node[1]);
    const w = {
      id: "w" + Math.floor(Math.random() * 1e9),
      hubFareId: globalThis.SwitchCabAchievements?.newId(),
      x: node[0],
      y: node[1],
      dest: dst.node,
      destName: dst.name,
      dist: n,
      pay: Math.round((40 + n * 18) * (1 + 0.12 * (shift.level - 1))),
      col: fareColor(n),
      size: n >= 10 ? "LONG" : n >= 6 ? "MEDIUM" : "SHORT",
    };
    makeWaitingVisual(w);
    waiting.push(w);
  }
}
function clearWaiting() {
  waiting.forEach((w) => w.g && scene.remove(w.g));
  waiting = [];
}

/* ---------- difficulty curve ---------- */
function spareMoves(lv = shift ? shift.level : 1) {
  const s = SPARE[game.diff];
  if (s == null) return null;
  return Math.max(game.diff === 2 ? 1 : 2, s - Math.floor((lv - 1) / 2));
}
// The preview and the actual meter round each bonus in the same order.
function boardingPay(pay) {
  return game.nav === 1 ? Math.round(pay * 1.5) : pay;
}
function meter(p, others, streak, dareWon = p.dare && p.dare.have >= p.dare.need) {
  let pay = p.pay;
  if (p.dare) pay = dareWon ? pay * 2 : Math.round(pay / 2);
  pay += Math.max(0, p.patience ?? 0) * 10;
  const pool = Math.round(pay * 0.25 * others);
  pay += pool;
  const sb = Math.round(pay * 0.1 * Math.min(5, streak - 1));
  return { pay: pay + sb, pool, sb };
}
function fuelAfterDrop(fuel, p) {
  return Math.min(60, fuel + 3 + Math.max(0, p.patience ?? 2));
}

// Walk each ordinary GPS leg on today's roads. Never run events, roll random
// numbers or change the real target. The advertised fare may change at pickup.
function carpoolPlan(w = null) {
  let x = car.x, y = car.y, d = car.d, fuel = shift.fuel, streak = shift.streak || 0;
  let riders = shift.onboard.map(p => ({...p}));
  const drops = [];
  let turns = 0, low = 0, high = 0, risk = "";
  function leg(dest) {
    while (!nodeEq(dest, x, y)) {
      if (moves(x, y, ...dest) >= 1e9) return "Road closed";
      d = routeDir(x, y, ...dest, d);
      if (!(d >= 0)) return "No route";
      x += DX[d]; y += DZ[d]; turns++;
      if (fuel != null) fuel--;
      for (const p of riders) if (p.patience != null) p.patience--;
      // nodeEvents drops everyone at the junction in boarding order, even en route.
      for (const p of riders.filter(p => nodeEq(p.dest, x, y))) {
        riders.splice(riders.indexOf(p), 1);
        streak++;
        low += meter(p, riders.length, streak).pay;
        high += meter(p, riders.length, streak, true).pay;
        if (fuel != null) fuel = fuelAfterDrop(fuel, p);
        drops.push({name:p.destName, at:turns, spare:p.patience});
      }
      const late = riders.find(p => p.patience != null && p.patience < moves(x, y, ...p.dest));
      if (late) return shortName(late.destName) + " passenger may leave";
      if (fuel != null && fuel <= 0 && game.diff !== 0) return "Fuel may run out";
    }
    return "";
  }
  if (w) {
    risk = leg([w.x, w.y]);
    if (risk) return {risk};
    if (riders.length >= SEATS) return {risk:"Cab full"};
    const spare = spareMoves(Math.max(shift.level, 1 + Math.floor((shift.delivered + drops.length) / 3)));
    riders.push({dest:w.dest, destName:w.destName, pay:boardingPay(w.pay),
      patience:spare == null ? null : moves(x,y,...w.dest) + spare});
  }
  const seats = riders.length, pickup = turns;
  let best = null;
  // Branch only on distinct remaining destinations (at most six orders).
  function visit() {
    if (!riders.length) {
      const margin = Math.min(...drops.map(p => p.spare ?? Infinity));
      if (!best || margin > best.margin || (margin === best.margin &&
          (turns < best.turns || (turns === best.turns && low > best.low)))) {
        best = {seats, pickup, turns, low, high, margin, drops:drops.slice(), fuel};
      }
      return;
    }
    const seen = new Set();
    for (const p of riders.slice()) {
      const key = p.dest.join();
      if (seen.has(key)) continue;
      seen.add(key);
      const saved = [x,y,d,fuel,streak,turns,low,high,drops.length,riders];
      riders = riders.map(q => ({...q}));
      const problem = nodeEq(p.dest,x,y) ? "Check destination" : leg(p.dest);
      if (!problem) visit();
      else risk ||= problem;
      [x,y,d,fuel,streak,turns,low,high,drops.length,riders] = saved;
    }
  }
  visit();
  return best || {risk};
}
function farePreview(w) {
  const plan = carpoolPlan(w);
  const count = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  const ride = moves(w.x,w.y,...w.dest);
  const price = boardingPay(w.pay);
  const approach = moves(car.x, car.y, w.x, w.y);
  const offer = shortName(w.destName) + ", " + price + " dollars. " +
    (approach ? count(approach,"move") + " to pickup. " : "") + count(ride,"move") + " direct.";
  if (plan.risk) return {price, brief:shortName(w.destName)+" · "+plan.risk, say:offer+" "+plan.risk+".", detail:offer+" "+plan.risk+". No safe order found on current roads."};
  const base = shift.onboard.length ? carpoolPlan() : null;
  const extra = base && !base.risk ? plan.turns - base.turns : null;
  const cost = extra == null ? count(ride,"move") : extra === 0 ? "No detour" :
    count(Math.abs(extra),"move") + (extra < 0 ? " fewer" : " extra");
  const tight = plan.drops.find(p => p.spare === plan.margin);
  const margin = tight ? shortName(tight.name)+" "+plan.margin+" spare" : "";
  const first = plan.drops.find(p => p.at > plan.pickup);
  const order = game.nav !== 1 && plan.seats > 1 && first ? shortName(first.name)+" first" : "";
  const brief = [shortName(w.destName), approach && count(approach,"move")+" to pickup", cost, order, margin].filter(Boolean).join(" · ");
  const total = plan.low === plan.high ? plan.low : plan.low+" to "+plan.high;
  const change = base && !base.risk && base.low === base.high && plan.low === plan.high ? plan.low-base.low : null;
  const earnings = "Estimated "+total+" dollars"+(change == null ? "" : ", "+Math.abs(change)+(change<0?" less":" more"))+".";
  const say = [offer, extra == null ? "" : cost+".", order && order+".", margin && margin+".", earnings].filter(Boolean).join(" ");
  const stops = plan.drops.map(p => shortName(p.name)+" in "+p.at+(p.spare == null ? "" : ", "+p.spare+" spare")).join(". ");
  const estimate = plan.low === plan.high ? "$"+plan.low : "$"+plan.low+"–$"+plan.high;
  return {
    price, say, brief:brief+" · Est. "+estimate+" total",
    detail:offer+" "+plan.seats+" of "+SEATS+" seats at pickup. "+stops+". "+earnings+
      " Assumes current roads, ordinary moves and no surprises.",
  };
}
function previewFareAtJunction() {
  if (!shift || modeKey === "practice" || !seatsFree() || car.moving) return null;
  const here = waiting.find(w => w.x === car.x && w.y === car.y);
  if (here) return here;
  const selected = currentTarget();
  return selected?.kind === "pick" && shift.onboard.length ? selected.ref : null;
}

function seatsFree() {
  return shift ? SEATS - shift.onboard.length : 0;
}

/* ---------- targets (GPS) ---------- */
function targets() {
  if (!shift) return [];
  const t = shift.onboard.map((p) => ({ kind: "drop", ref: p, node: p.dest, name: p.destName }));
  if (seatsFree() > 0)
    waiting.forEach((w) =>
      t.push({ kind: "pick", ref: w, node: [w.x, w.y], name: "fare to " + w.destName }),
    );
  return t;
}
function urgency(p) {
  return p.patience == null ? 99 : p.patience - moves(car.x, car.y, p.dest[0], p.dest[1]);
}
function currentTarget() {
  if (modeKey === "practice" && shift?.practice) return advancedTarget();
  const t = targets();
  if (!t.length) return null;
  const keep = targetPick && t.find((x) => x.ref === targetPick);
  if (keep) return keep;
  const drops = t.filter((x) => x.kind === "drop");
  if (drops.length) {
    drops.sort(
      (a, b) =>
        urgency(a.ref) - urgency(b.ref) ||
        moves(car.x, car.y, a.node[0], a.node[1]) - moves(car.x, car.y, b.node[0], b.node[1]),
    );
    return drops[0];
  }
  t.sort((a, b) => moves(car.x, car.y, a.node[0], a.node[1]) - moves(car.x, car.y, b.node[0], b.node[1]));
  return t[0];
}
function target() {
  const t = currentTarget();
  return t ? t.node : null;
}
function targetName() {
  const t = currentTarget();
  return t ? t.name : "";
}
const REL = ["straight on", "right", "turn around", "left"],
  COMPASS = ["north", "east", "south", "west"];
function relName(d) {
  return REL[(d - car.d + 4) % 4];
}
function routeNodes() {
  const t = target();
  if (!t) return [];
  let x = car.x,
    y = car.y,
    d = car.d;
  const out = [[x, y]];
  for (let i = 0; i < 60; i++) {
    const g = routeDir(x, y, t[0], t[1], d);
    if (g < 0 || g === undefined) break;
    x += DX[g];
    y += DZ[g];
    d = g;
    out.push([x, y]);
  }
  return out;
}
let lastGuide = "";
function guidance(full) {
  const t = target();
  let s = "";
  if (t) {
    const n = moves(car.x, car.y, t[0], t[1]);
    if (game.nav === 1 && modeKey !== 'practice') {
      const dx = t[0] - car.x,
        dy = t[1] - car.y;
      const parts = [];
      if (dy) parts.push(Math.abs(dy) + " " + (dy < 0 ? "north" : "south"));
      if (dx) parts.push(Math.abs(dx) + " " + (dx > 0 ? "east" : "west"));
      if (parts.length)
        s = `${cap(targetName())} is ${parts.join(" and ")}. You are facing ${COMPASS[car.d]}.`;
    } else {
      const g = routeDir(car.x, car.y, t[0], t[1], car.d);
      if (g >= 0) {
        const r = relName(g),
          how = r === "straight on" ? "go straight on" : r === "turn around" ? "turn around" : "turn " + r;
        const key = targetName();
        const brief = !full && key === lastGuide;
        lastGuide = key;
        s =
          game.guide || full
            ? brief
              ? `${cap(how)}, ${n} to go.`
              : `GPS: ${how}. ${n} move${n > 1 ? "s" : ""} to ${targetName()}.`
            : `GPS: ${how}.`;
      }
    }
  }
  if (shift) {
    shift.onboard.forEach((p, i) => {
      const u = urgency(p);
      if (u <= 1) s += ` Passenger ${i + 1} has ${u} spare move${u === 1 ? "" : "s"}!`;
    });
  }
  const cd = nearestCop();
  if (cd && cd.n <= 3) s += ` Police ${cd.n} move${cd.n > 1 ? "s" : ""} away.`;
  s += rivalWarning();
  if (full && shift && shift.fuel != null) s += ` Fuel: ${shift.fuel} moves.`;
  if (full && shift && shift.onboard.length)
    s +=
      " On board: " +
      shift.onboard
        .map((p, i) => `${i + 1}, ${p.destName}${p.patience != null ? ", " + urgency(p) + " spare" : ""}${p.dare ? ". Dare: " + dareGoal(p.dare) + ". " + Math.min(p.dare.have, p.dare.need) + " of " + p.dare.need + " complete" : ""}`)
        .join(". ") +
      ".";
  return s.trim();
}
function nearestCop(chasingOnly) {
  const list = chasingOnly ? cops.filter((c) => c.chasing) : cops;
  if (!list.length) return null;
  let best = null;
  list.forEach((c) => {
    const n = moves(c.x, c.y, car.x, car.y);
    if (!best || n < best.n) best = { c, n };
  });
  return best;
}

/* ---------- rival cab: races you for fares, one block per turn ---------- */
let rival = null,
  rivalMesh = null;
const rivalMat = basic(0xb05cff, { transparent: true, opacity: 0.95 });
function rivalActive() {
  return !!shift && game.diff > 0 && (game.diff === 2 || shift.level >= 2);
}
function addRival() {
  if (rival || !rivalActive()) return;
  const D = bfsFrom(car.x, car.y);
  const far = [];
  for (let x = 0; x < G; x++)
    for (let y = 0; y < G; y++) if (D[y * G + x] >= 4 && D[y * G + x] < 1e9) far.push([x, y]);
  if (!far.length) return;
  const [x, y] = far[Math.floor(rand() * far.length)];
  const d = [0, 1, 2, 3].find((k) => canGo(x, y, k));
  rival = { x, y, d, p: 0, moving: false, ang: (-d * Math.PI) / 2, plan: -1, target: null };
  rivalMesh = makeTaxi(0x8a3cff);
  const tag = labelSprite("RIVAL", "#ffffff", "#8a3cff", 0.5);
  tag.position.y = 6;
  rivalMesh.add(tag);
  scene.add(rivalMesh);
  tip(
    "rival",
    "A rival cab is after your fares. Purple arrows show its next move. If it reaches a waiting passenger before you, it steals the fare.",
  );
  return rival;
}
function clearRival() {
  if (rivalMesh) scene.remove(rivalMesh);
  rival = null;
  rivalMesh = null;
}
function rivalTarget() {
  if (!rival || !waiting.length) return null;
  let best = null,
    bv = -1;
  waiting.forEach((w) => {
    const m = moves(rival.x, rival.y, w.x, w.y);
    if (m >= 1e9) return;
    const v = w.pay / (m + 2);
    if (v > bv) {
      bv = v;
      best = w;
    }
  });
  return best;
}
function planRival() {
  if (!rival) return;
  const keep = rival.target && waiting.includes(rival.target) ? rival.target : null;
  const w = keep || rivalTarget();
  rival.target = w;
  const per = game.diff === 2 ? 4 : shift.level < 4 ? 2 : 3;
  const rest = turnNo % per === per - 1;
  rival.plan = !w || rest ? -1 : routeDir(rival.x, rival.y, w.x, w.y, rival.d);
  if (rival.plan === undefined) rival.plan = -1;
  rival.resting = rest;
  if (rival.plan >= 0)
    for (let k = 1; k < 6; k++) {
      const t = k / 6;
      const m = new THREE.Mesh(chevGeo, rivalMat);
      m.scale.setScalar(1.5);
      m.position.set(
        rival.x * NODE + DX[rival.plan] * NODE * t - DZ[rival.plan] * LANE,
        0.12,
        rival.y * NODE + DZ[rival.plan] * NODE * t + DX[rival.plan] * LANE,
      );
      m.rotation.y = (-rival.plan * Math.PI) / 2;
      intentGroup.add(m);
    }
}
function rivalNext() {
  return rival && rival.plan >= 0
    ? [rival.x + DX[rival.plan], rival.y + DZ[rival.plan]]
    : rival
      ? [rival.x, rival.y]
      : null;
}
function rivalSteal() {
  if (!rival) return "";
  const w = waiting.find((w) => w.x === rival.x && w.y === rival.y && !(w.x === car.x && w.y === car.y));
  if (!w) return "";
  scene.remove(w.g);
  waiting = waiting.filter((x) => x !== w);
  if (targetPick === w) targetPick = null;
  rival.target = null;
  shift.stolen = (shift.stolen || 0) + 1;
  sfx("steal");
  banner("Fare stolen!", "The rival got the " + w.size.toLowerCase() + " fare");
  return `The rival cab stole the ${w.size.toLowerCase()} fare to ${w.destName}!`;
}
function rivalWarning() {
  if (!rival || !rival.target) return "";
  const w = rival.target,
    m = moves(rival.x, rival.y, w.x, w.y),
    mine = moves(car.x, car.y, w.x, w.y);
  if (m > 3) return "";
  return ` The rival is ${m} move${m === 1 ? "" : "s"} from the ${w.size.toLowerCase()} fare${seatsFree() > 0 ? ", you are " + mine : ""}.`;
}

/* ---------- destination beacons ---------- */
const beacon = new THREE.Group();
scene.add(beacon);
function refreshMarkers() {
  while (beacon.children.length) beacon.remove(beacon.children[0]);
  if (!shift || mode !== "play") {
    updateHud();
    buildRoute();
    return;
  }
  shift.onboard.forEach((p, i) => {
    const g = new THREE.Group();
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 3, 90, 28, 1, true),
      basic(0xffd23f, {
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    col.position.y = 45;
    g.add(col);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 4.6, 48),
      basic(0xffd23f, { side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    g.add(ring);
    const hot = urgency(p) <= 1;
    const lab = labelSprite(
      i + 1 + "  " + shortName(p.destName).toUpperCase() + (hot ? "  HURRY" : ""),
      hot ? "#ffffff" : "#1d1238",
      hot ? "#e8261b" : "#ffd23f",
      0.8,
    );
    lab.position.y = 11;
    g.add(lab);
    g.position.set(p.dest[0] * NODE, 0, p.dest[1] * NODE);
    beacon.add(g);
  });
  if (museumDuck) {
    museumDuck.visible = true;
    museumDuck.userData.glow.visible = true;
  }
  updateHud();
  buildRoute();
}
const refreshMission = refreshMarkers;

/* ---------- police: one block per turn, plans shown in advance ---------- */
const intentGroup = new THREE.Group();
scene.add(intentGroup);
const intentMat = basic(0xff2a40, { transparent: true, opacity: 0.9 });
function copNext(c) {
  return c.plan >= 0 ? [c.x + DX[c.plan], c.y + DZ[c.plan]] : [c.x, c.y];
}
function patrolDir(c) {
  const ch = [0, 1, 2, 3].filter((d) => d !== (c.d + 2) % 4 && canGo(c.x, c.y, d));
  return ch.length ? ch[Math.floor(rand() * ch.length)] : [0, 1, 2, 3].find((d) => canGo(c.x, c.y, d));
}
function planCops() {
  while (intentGroup.children.length) intentGroup.remove(intentGroup.children[0]);
  removeRelaxedPatrols();
  let spotted = false;
  cops.forEach((c, i) => {
    if (!c.chasing && moves(c.x, c.y, car.x, car.y) <= SPOT[game.cops]) {
      c.chasing = true;
      spotted = true;
    }
    const rest = c.chasing && (game.cops === 1 ? (turnNo + i) % 3 === 2 : (turnNo + i) % 5 === 4);
    c.plan = rest ? -1 : c.chasing ? routeDir(c.x, c.y, car.x, car.y, c.d) : patrolDir(c);
    if (c.plan === undefined) c.plan = -1;
    c.resting = rest;
    if (c.plan >= 0) {
      for (let k = 1; k < 6; k++) {
        const t = k / 6;
        const m = new THREE.Mesh(chevGeo, intentMat);
        m.scale.setScalar(1.6);
        m.position.set(
          c.x * NODE + DX[c.plan] * NODE * t - DZ[c.plan] * LANE,
          0.1,
          c.y * NODE + DZ[c.plan] * NODE * t + DX[c.plan] * LANE,
        );
        m.rotation.y = (-c.plan * Math.PI) / 2;
        intentGroup.add(m);
      }
    } else {
      const z = labelSprite("WAITING", "#ffffff", "#2266ff", 0.4);
      z.position.set(c.x * NODE, 6, c.y * NODE);
      intentGroup.add(z);
    }
    if (!c.chasing) {
      const z = labelSprite("PATROL", "#ffffff", "#2266ff", 0.4);
      z.position.set(c.x * NODE, 8, c.y * NODE);
      intentGroup.add(z);
    }
  });
  planRival();
  if (spotted) {
    sfx("siren1", 0.9);
    tip(
      "spotted",
      "A patrol car spotted you and is now chasing. Its red arrows show where it will move next. Stay five moves away from every chasing car for two turns to lose them.",
    );
  }
  return spotted;
}
function addCop() {
  const D = bfsFrom(car.x, car.y);
  const far = [];
  for (let x = 0; x < G; x++)
    for (let y = 0; y < G; y++) if (D[y * G + x] >= 5 && D[y * G + x] < 1e9) far.push([x, y]);
  if (!far.length) return;
  const [x, y] = far[Math.floor(rand() * far.length)];
  const d = [0, 1, 2, 3].find((k) => canGo(x, y, k));
  cops.push({ x, y, d, p: 0, moving: false, ang: (-d * Math.PI) / 2, plan: -1, chasing: true });
  const m = makeSedan(0, "police");
  scene.add(m);
  copMeshes.push(m);
  return cops[cops.length - 1];
}
function patrolCount() {
  if (!shift || !game.cops || game.diff === 0) return 0;
  return Math.max(0, Math.min(3, Math.floor((shift.level - 1 + (game.diff === 2 ? 1 : 0)) / 2)));
}
function removeRelaxedPatrols() {
  if (game.diff !== 0 || modeKey === 'practice') return;
  for (let i = cops.length - 1; i >= 0; i--) {
    if (cops[i].chasing) continue;
    scene.remove(copMeshes[i]);
    cops.splice(i, 1);
    copMeshes.splice(i, 1);
  }
}
function topUpPatrols() {
  removeRelaxedPatrols();
  const want = patrolCount();
  let have = cops.filter((c) => !c.chasing).length;
  while (have < want && cops.length < copCap()) {
    const c = addCop();
    if (!c) break;
    c.chasing = false;
    have++;
  }
}
function clearCops() {
  copMeshes.forEach((m) => scene.remove(m));
  copMeshes = [];
  cops = [];
  evade = 0;
  while (intentGroup.children.length) intentGroup.remove(intentGroup.children[0]);
  updateHud();
}
function copCap() {
  return game.diff === 2 ? 4 : 3;
}
function startChase(n) {
  if (!game.cops) return;
  if (!cops.some((c) => c.chasing)) evade = 0;
  cops.forEach((c) => (c.chasing = true));
  while (cops.length < Math.min(copCap(), n)) addCop();
  if (!car.moving) planCops();
  updateHud();
}
function calmCops() {
  const keep = patrolCount();
  evade = 0;
  cops.forEach((c) => (c.chasing = false));
  while (cops.length > keep) {
    cops.pop();
    scene.remove(copMeshes.pop());
  }
  if (!car.moving) planCops();
  updateHud();
}
function pathNodes(d) {
  const n1 = [car.x + DX[d], car.y + DZ[d]];
  const out = [n1];
  if (nitroArmed && canGo(n1[0], n1[1], d)) out.push([n1[0] + DX[d], n1[1] + DZ[d]]);
  return out;
}
function danger(d) {
  const path = pathNodes(d);
  return cops.some((c) => {
    const nx = copNext(c);
    return (
      path.some(([x, y]) => nodeEq(nx, x, y)) ||
      (nodeEq(path[0], c.x, c.y) && nodeEq(nx, car.x, car.y)) ||
      (path.length > 1 && nodeEq([c.x, c.y], path[1][0], path[1][1]) && nodeEq(nx, path[0][0], path[0][1]))
    );
  });
}

/* ---------- a turn ---------- */
// A player may explicitly authorise a short, straight GPS run. Each block is
// still a normal turn; recheck the route and all conditions after every block.
function quickRouteAllowed() {
  return mode === "play" && modeKey === "shift" && !!shift && game.nav === 0 &&
    !testing && !nitroArmed && heat < 3 && !cops.some(c => c.chasing) &&
    !pendingDares.length && !shift.onboard.some(p =>
      p.getaway || (p.dare && !(p.dare.have >= p.dare.need)) || urgency(p) <= 1) &&
    (shift.fuel == null || shift.fuel > 10);
}
function quickRouteStop(x, y) {
  return waiting.some(w => w.x === x && w.y === y) ||
    shift.onboard.some(p => nodeEq(p.dest, x, y));
}
// A patrol or rival elsewhere in the city does not need a stop at every
// junction. Bound their future motion to one block per turn; stop before
// getting into patrol spotting range or entering the rival's warning range.
// Manhattan distance is a lower bound even when streets are closed.
function quickRouteThreat(x, y, steps) {
  const distance = (actor, tx, ty) => Math.abs(actor.x - tx) + Math.abs(actor.y - ty);
  if (cops.some(c => !Number.isFinite(c.x) || !Number.isFinite(c.y) ||
      distance(c, x, y) <= (SPOT[game.cops] ?? 3) + steps)) return true;
  if (!rival) return false;
  // The rival retains its target until it is gone, but a missing target can
  // be assigned during the next turn; require manual play when uncertain.
  if (!Number.isFinite(rival.x) || !Number.isFinite(rival.y)) return true;
  if (!rival.target || !waiting.includes(rival.target)) return waiting.length > 0;
  if (distance(rival, rival.target.x, rival.target.y) <= 3 + steps) return true;
  // Do not skip a possible theft of a different waiting passenger either.
  return waiting.some(w => distance(rival, w.x, w.y) <= steps);
}
function quickRouteLength(d, destination, limit = 3) {
  if (!quickRouteAllowed() || !destination || !Number.isInteger(d) || d < 0 || d > 3 ||
      quickRouteStop(car.x, car.y)) return 0;
  let x = car.x, y = car.y, facing = car.d, count = 0;
  for (let i = 0; i < limit; i++) {
    if (routeDir(x, y, destination[0], destination[1], facing) !== d || !canGo(x, y, d)) break;
    if (shift.fuel != null && shift.fuel - i <= 10) break;
    const gd = goodies[edgeKey(x, y, d)];
    // Active goodies are decisions, as are any that could respawn before
    // the next block; leave them manual rather than skipping their reward.
    if (gd && (!gd.used || !(gd.cool > i + 1))) break;
    const nx = x + DX[d], ny = y + DZ[d];
    if (quickRouteThreat(x, y, i) || quickRouteThreat(nx, ny, i + 1)) break;
    if (shift.onboard.some(p => p.patience != null && p.patience - i - 1 - moves(nx, ny, p.dest[0], p.dest[1]) <= 1)) break;
    count++; x = nx; y = ny; facing = d;
    if (quickRouteStop(x, y) || nodeEq(destination, x, y)) break;
  }
  return count;
}
function quickRouteItem(d, destination) {
  const count = quickRouteLength(d, destination);
  if (count < 2) return null;
  const direction = relName(d);
  return {
    id: "quickRoute",
    label: "⭐ GPS: " + direction + " · " + count + " blocks",
    say: "GPS shortcut. " + direction + ", " + count + " blocks. Stops for changes or passenger events.",
    focus: "⭐ GPS · " + count + " BLOCKS",
    sound: DIRWORD[direction][2],
    act: () => {
      const targetNow = currentTarget();
      if (!targetNow || !nodeEq(destination, targetNow.node[0], targetNow.node[1]) ||
          quickRouteLength(d, destination, count) < count) return openJunction("Route changed. Choose your next move.");
      drive(d, { d, destination: [...destination], ref: targetNow.ref, remaining: count - 1 });
    }
  };
}
function continueQuickRoute(say) {
  const q = turn && turn.quick;
  if (!q || q.remaining <= 0 || say.some(Boolean)) return false;
  const now = currentTarget();
  if (!now || now.ref !== q.ref || !nodeEq(q.destination, now.node[0], now.node[1]) ||
      quickRouteLength(q.d, q.destination, 1) !== 1) return false;
  drive(q.d, { ...q, remaining: q.remaining - 1 });
  return true;
}
// A small separate record avoids rewriting the entire ride on each scan step.
let junctionScanActive = false, junctionCheckpoint = null, junctionFocus = null, checkpointSequence = 0;
function recordJunctionFocus(item) {
  if (!junctionScanActive || !junctionCheckpoint || mode !== "play" || testing || modeKey === "practice" || car.moving || menuOpen() || $("#bar").classList.contains("hide")) return;
  const next = item?.id ? { id: item.id, say: item.say || item.label || "" } : null;
  if (JSON.stringify(next) === JSON.stringify(junctionFocus)) return;
  junctionFocus = next;
  store("switchcity-junction-focus", { checkpoint: junctionCheckpoint, focus: next });
}
function restoreJunctionFocus(sg) {
  junctionCheckpoint = sg.scanCheckpoint || null;
  const saved = load("switchcity-junction-focus", null);
  junctionFocus = junctionCheckpoint && saved?.checkpoint === junctionCheckpoint ? saved.focus : null;
}
function matchingJunctionFocus(items, focus) {
  if (!focus || typeof focus.id !== "string") return null;
  const item = items.find(it => it.id === focus.id && !it.disabled && !it.hidden);
  return item && (item.say || item.label || "") === focus.say ? item.id : null;
}
function openJunction(speech, restoreFocus = null, firstShiftStop = false) {
  const practice = modeKey === 'practice';
  car.moving = false;
  clearTimeout(autoT);
  const t = target(),
    g = t ? routeDir(car.x, car.y, t[0], t[1], car.d) : -1,
    gps = practice && shift?.practice?.kind === "police" ? practicePoliceDirection() : game.nav === 1 && !practice ? -1 : g;
  let opts = [0, 3, 1, 2].map((r) => ({ d: (car.d + r) % 4 })).filter((o) => canGo(car.x, car.y, o.d));
  opts.forEach((o) => {
    o.gps = o.d === gps;
    const gd = goodies[edgeKey(car.x, car.y, o.d)];
    o.goodie = gd && !gd.used ? gd.item : null;
    o.danger = danger(o.d);
  });
  if (game.nav === 0 || practice) opts.sort((a, b) => b.gps - a.gps);
  const items = opts.map((o) => {
    const W = DIRWORD[relName(o.d)],
      gi = o.goodie ? GOODIES[o.goodie] : null,
      cmp = game.nav === 1 && !practice ? " (" + COMPASS[o.d] + ")" : "";
    return {
      id: "dir" + o.d,
      d: o.d,
      gps: o.gps,
      danger: o.danger,
      sound: W[2],
      focus:
        W[3] +
        "  " +
        W[1] +
        (nitroArmed ? "  🔥" : "") +
        (gi ? "  " + gi.icon : "") +
        (o.danger ? "  🚨" : "") +
        (o.gps ? "  ★" : ""),
      say:
        W[0] +
        cmp +
        (nitroArmed ? ", with nitro" : "") +
        (o.gps ? ", GPS way" : "") +
        (gi ? ", " + gi.name : "") +
        (o.danger ? ", police danger!" : ""),
      html: `<span class="ar" aria-hidden="true">${W[3]}</span>${W[0]}${game.nav === 1 && !practice ? '<span class="tag">' + COMPASS[o.d].toUpperCase() + "</span>" : ""}${gi ? ' <span aria-hidden="true">' + gi.icon + "</span>" : ""}${o.danger ? ' <span class="tag" style="background:#ff2a40;color:#fff">POLICE</span>' : ""}${o.gps ? ' <span class="tag">GPS</span>' : ""}`,
      act: () => drive(o.d),
    };
  });
  const shortcut = gps >= 0 && !practice && game.nav === 0 ? quickRouteItem(gps, t) : null;
  if (shortcut) items.unshift(shortcut);
  const advertised = shift && !practice ? previewFareAtJunction() : null;
  const forecast = advertised && farePreview(advertised);
  if (shift && seatsFree() > 0)
    waiting
      .filter((w) => w.x === car.x && w.y === car.y)
      .forEach((w) => {
        const preview = practice ? null : w === advertised ? forecast : farePreview(w);
        items.unshift({
          id: "pick" + w.id,
          label: "🙋 Pick up: " + shortName(w.destName) + (practice ? "" : " $" + preview.price),
          sound: "score",
          focus: practice ? "🙋  PICK UP" : "🙋  " + shortName(w.destName) + " $" + preview.price,
          say: practice ? "Pick up your passenger for " + w.destName + ". No time limit." : "Pick up. " + preview.say,
          act: () => {
            if (practice) return practicePickup(w);
            const s = pickUp(w);
            spawnWaiting();
            refreshMarkers();
            saveGame();
            if (pendingDares.length) offerDare(s);
            else openJunction(s + " " + (game.guide ? guidance() : "") + " " + takeTips());
          },
        });
      });
  if (shift && shift.nitro > 0) items.push(nitroItem());
  if (!practice && targets().length > 1) items.push(targetItem());
  items.push({
    id: "pause",
    label: "⏸ Pause",
    sound: "pause",
    focus: "⏸  PAUSE",
    say: "Pause",
    act: pauseMenu,
  });
  arrows.forEach((a) => (a.visible = false));
  opts.forEach((o) => {
    const a = arrows[o.d];
    a.visible = true;
    a.position.set(car.x * NODE + DX[o.d] * 7, 0.2, car.y * NODE + DZ[o.d] * 7);
    a.rotation.y = (-o.d * Math.PI) / 2;
    a.userData.danger = o.danger;
  });
  const shut = [0, 3, 1, 2]
    .map((r) => (car.d + r) % 4)
    .filter((d) => valid(car.x, car.y, d) && !canGo(car.x, car.y, d))
    .map((d) =>
      relName(d) === "straight on"
        ? "ahead"
        : relName(d) === "turn around"
          ? "behind you"
          : "on your " + relName(d),
    );
  buildRoute();
  updateHud();
  // In manual mode a blank stop ignores Select. Only seed the very first
  // choice; later junctions, saved focus, parking and timed driving own theirs.
  let focusId = matchingJunctionFocus(items, restoreFocus);
  if (firstShiftStop && !restoreFocus && !acc().auto && !globalThis.taxiKeyboardNavigation &&
      !(game.nav === 0 && game.wait)) {
    const first = items.find(it => it.id.startsWith("pick")) ||
      items.find(it => it.d != null && !it.danger) || items.find(it => it.d != null);
    focusId = first?.id ?? null;
  }
  showBar(
    items,
    (
      (speech || (game.guide ? guidance() : "")) +
      (shut.length ? " Road closed " + shut.join(" and ") + "." : "")
    ).trim() || null,
    forecast?.brief || "", focusId, true, firstShiftStop,
  );
  if (!practice && game.nav === 0 && game.wait && !acc().auto && g >= 0 && !danger(g) && !globalThis.taxiKeyboardNavigation)
    autoT = setTimeout(() => {
      if (game.nav === 0 && !acc().auto && Scan.index === -1 && !menuOpen() && mode === "play" && !car.moving) drive(g);
    }, game.wait);
}
function nitroItem() {
  return {
    id: "nitro",
    label: nitroArmed ? "🔥 Nitro ON" : "🔥 Nitro (" + shift.nitro + ")",
    sound: "pause",
    focus: nitroArmed ? "🔥  NITRO ON" : "🔥  NITRO",
    say: nitroArmed
      ? "Nitro is on. Your next move goes two blocks. Choose again to turn it off."
      : "Nitro. Go two blocks in one move. " + shift.nitro + " left.",
    act: toggleNitro,
  };
}
function toggleNitro() {
  nitroArmed = !nitroArmed;
  sfx(nitroArmed ? "jump" : "pause", 0.6);
  Voice.speak(nitroArmed ? "Nitro on. Choose a way to go two blocks." : "Nitro off.");
  refreshOptions("nitro");
}
function targetItem() {
  const t = currentTarget();
  return {
    id: "target",
    label: "🎯 Next target",
    sound: "pause",
    focus: "🎯  " + (t ? shortName(t.name).toUpperCase() : "TARGET"),
    say: "Change GPS target. Now: " + (t ? t.name : "none"),
    act: cycleTarget,
  };
}
function cycleTarget() {
  const list = targets();
  const cur = currentTarget();
  const i = list.findIndex((x) => x.ref === (cur && cur.ref));
  const nx = list[(i + 1) % list.length];
  targetPick = nx.ref;
  const m = moves(car.x, car.y, nx.node[0], nx.node[1]);
  Voice.speak(
    nx.kind === "drop"
      ? `Drop off at ${nx.name}, ${m} moves.${nx.ref.patience != null ? " " + urgency(nx.ref) + " spare." : ""}`
      : farePreview(nx.ref).say,
  );
  refreshOptions("target");
}
function refreshOptions(keep) {
  openJunction(" ");
  Scan.setItems(Scan.items, keep);
}
function drive(d, quick = null) {
  // Do not include time spent choosing in the first driving frame.
  lt = performance.now();
  junctionScanActive = false;
  clearTimeout(autoT);
  const segs = nitroArmed && canGo(car.x + DX[d], car.y + DZ[d], d) ? 2 : 1;
  if (segs === 2) {
    shift.nitro--;
    sfx("jump", 0.8);
  }
  nitroArmed = false;
  turn = { segs, seg: 0, path: [[car.x, car.y]], nitro: segs === 2, speech: [], quick };
  car.d = d;
  car.p = 0;
  car.moving = true;
  segHad = false;
  cops.forEach((c) => {
    c.from = [c.x, c.y];
    c.to = copNext(c);
  });
  if (rival) {
    rival.to = rival.plan >= 0 ? rivalNext() : null;
  }
  cops.forEach((c) => {
    if (c.plan < 0) c.to = null;
  });
  while (intentGroup.children.length) intentGroup.remove(intentGroup.children[0]);
  Scan.close();
  hideArrows();
  $("#bar").classList.add("hide");
  resize();
  setSeg();
  if (globalThis.taxiKeyboardNavigation) updateMovingPause();
}
function setSeg() {
  const gd = goodies[edgeKey(car.x, car.y, car.d)];
  curSeg = gd && !gd.used ? gd : null;
  if (curSeg) curSeg.rev = car.d === 0 || car.d === 3;
}
// called by the render loop when the cab reaches a junction
function reachNode() {
  turn.path.push([car.x, car.y]);
  if (turn.seg + 1 < turn.segs && canGo(car.x, car.y, car.d)) {
    const mid = [car.x, car.y];
    if (cops.some((c) => nodeEq(c.to, mid[0], mid[1]) || (nodeEq(c.from, mid[0], mid[1]) && c.plan < 0))) {
      car.moving = false;
      endTurn();
      return;
    }
    const s = nodeEvents();
    if (s) turn.speech.push(s);
    turn.seg++;
    setSeg();
    return;
  }
  car.moving = false;
  endTurn();
}
function endTurn() {
  cops.forEach((c) => {
    if (c.plan >= 0 && c.to) {
      c.x = c.to[0];
      c.y = c.to[1];
      c.d = c.plan;
    }
    c.p = 0;
    c.moving = false;
    c.plan = -1;
  });
  if (rival) {
    if (rival.plan >= 0 && rival.to) {
      rival.x = rival.to[0];
      rival.y = rival.to[1];
      rival.d = rival.plan;
    }
    rival.p = 0;
    rival.moving = false;
    rival.plan = -1;
  }
  turnNo++;
  const P = turn.path;
  const caught = cops.some(
    (c) =>
      nodeEq([c.x, c.y], car.x, car.y) ||
      P.some(
        (n, k) => k < P.length - 1 && nodeEq(c.from, P[k + 1][0], P[k + 1][1]) && nodeEq(c.to, n[0], n[1]),
      ) ||
      P.slice(1, -1).some((n) => nodeEq([c.x, c.y], n[0], n[1])),
  );
  arrive(caught);
}
function arrive(caught) {
  if (modeKey === 'practice') return practiceArrive(caught);
  const say = [...(turn ? turn.speech : [])];
  const add = (s) => {
    if (s) say.push(s);
  };
  if (caught) {
    add(busted());
    if (mode !== "play") return;
  }
  if (segHad) {
    combo++;
    if (shift) shift.bestCombo = Math.max(shift.bestCombo || 0, combo);
    if (combo >= 2) {
      sfx("combo");
      $("#combo").textContent = "COMBO ×" + Math.min(5, combo);
      add("Combo times " + Math.min(5, combo) + "!");
    }
  } else {
    if (combo >= 2) $("#combo").textContent = "";
    combo = 0;
  }
  Object.values(goodies).forEach((g) => {
    if (g.used && --g.cool <= 0) buildGoodie(edgeKey(g.x, g.y, g.d));
  });
  if (shift) {
    shift.onboard.forEach((p) => {
      if (p.patience != null) p.patience--;
    });
    if (shift.fuel != null) shift.fuel--;
  }
  add(nodeEvents());
  if (shift) add(rivalSteal());
  if (shift) {
    shift.onboard.slice().forEach((p) => {
      if (p.patience != null && p.patience < moves(car.x, car.y, p.dest[0], p.dest[1])) add(walkOut(p));
    });
  }
  if (cops.some((c) => c.chasing) && !(shift && shift.onboard.some((p) => p.getaway))) {
    const nc = nearestCop(true);
    if (nc.n >= 5) {
      evade++;
      if (evade >= 2) add(lostThem());
      else add("The police are losing you. Keep away one more move.");
    } else evade = 0;
  }
  if (shift) {
    const patrols = cops.filter(c => !c.chasing).length;
    topUpPatrols();
    const newPatrols = cops.filter(c => !c.chasing).length - patrols;
    if (newPatrols > 0) add(newPatrols + " police patrol" + (newPatrols === 1 ? " has" : "s have") + " entered the city.");
    if (rivalActive() && !rival) {
      addRival();
      if (rival) add("A rival taxi has entered the city and is competing for fares.");
    }
  }
  if (shift && game.diff !== 0 && shift.fuel != null) {
    if (shift.fuel <= 0) {
      saveProgress();
      shift.endReason = "fuel";
      ((s) =>
        setTimeout(() => {
          if (shift === s) endShift();
        }, 1800))(shift);
      sfx("bust");
      Voice.speak([...say, ...takeOutcomes()].join(" ") + " Out of fuel! Your shift is over.");
      return;
    }
    if (shift.fuel === 10 || shift.fuel === 5) {
      sfx("urgent", 0.8);
      add(`Fuel low: ${shift.fuel} moves left. Deliver fares to refuel.`);
    }
  }
  if (shift && game.diff !== 0 && shift.strikes >= MAX_STRIKES) {
    shift.endReason = "strikes";
    saveProgress();
    ((s) =>
      setTimeout(() => {
        if (shift === s) endShift();
      }, 1800))(shift);
    Voice.speak([...say, ...takeOutcomes()].join(" ") + " Three strikes. Your shift is over.");
    return;
  }
  if (shift) spawnWaiting();
  if (targetPick && !targets().some((t) => t.ref === targetPick)) targetPick = null;
  planCops();
  refreshMarkers();
  saveGame();
  if (shift) {
    const urgent = shift.onboard.filter(p => urgency(p) <= 1);
    if (urgent.length) {
      sfx("urgent", 0.8);
      urgent.forEach(p => add("Passenger for " + p.destName + ": " + (urgency(p) <= 0 ? "no spare moves" : "one spare move") + "."));
    }
  }
  say.push(...takeOutcomes());
  // Drain queued tips once; a new event or tutorial must be heard at a junction.
  const tips = takeTips();
  if (!caught && !tips && continueQuickRoute(say)) return;
  const quickFeedback = turn && turn.quick ? (turn.quick.remaining <= 0 ? "GPS shortcut complete. " : "GPS shortcut stopped early. Choose your next move. ") : "";
  const speech = quickFeedback + say.join(" ") + " " + (game.guide ? guidance() : "") + " " + tips;
  if (pendingDares.length) offerDare(speech);
  else openJunction(speech);
}
function nodeEvents() {
  if (!shift) {
    return "";
  }
  const say = [];
  shift.onboard.forEach((p) => {
    if (p.dare && p.dare.type === "visit" && nodeEq(p.dare.node, car.x, car.y) && p.dare.have < 1) {
      p.dare.have = 1;
      sfx("combo");
      say.push("Dare done! You drove past " + p.dare.place + ".");
    }
  });
  shift.onboard.filter((p) => nodeEq(p.dest, car.x, car.y)).forEach((p) => say.push(dropOff(p)));
  waiting
    .filter((w) => w.x === car.x && w.y === car.y)
    .forEach((w) => {
      say.push(
        seatsFree() > 0
          ? `Someone here wants a cab: ${w.size.toLowerCase()} fare to ${w.destName}, ${boardingPay(w.pay)} dollars.`
          : "Someone here wants a cab, but you are full.",
      );
    });
  return say.join(" ");
}
const DARES = [
  { type: "ramp", need: 2, text: "Hit two stunt ramps before you drop me off.", kinds: ["ramp"] },
  { type: "coins", need: 10, text: "Grab ten coins before you drop me off.", kinds: ["coins"] },
  {
    type: "smash",
    need: 2,
    text: "Smash two lots of crates or cones before you drop me off. The police might notice!",
    kinds: ["boxes", "cones"],
  },
  { type: "visit", need: 1, text: "Drive past {L} on the way.", kinds: [] },
];
function pickUp(w) {
  scene.remove(w.g);
  waiting = waiting.filter((x) => x !== w);
  if (targetPick === w) targetPick = null;
  const hide = landmarkNode(level, "HO"),
    getaway = game.cops > 0 && hide && rand() < 0.12 + 0.04 * shift.level && !nodeEq(hide, car.x, car.y);
  const p = { hubFareId: w.hubFareId || globalThis.SwitchCabAchievements?.newId(), dest: w.dest, destName: w.destName, pay: w.pay, getaway, dare: null, size: w.size };
  if (getaway) {
    p.dest = hide;
    p.destName = "the Hideout";
    p.pay = Math.round(
      (60 + moves(car.x, car.y, hide[0], hide[1]) * 20 + 250) * (1 + 0.12 * (shift.level - 1)),
    );
  }
  p.pay = boardingPay(p.pay);
  const sp = spareMoves();
  p.patience = sp == null ? null : moves(car.x, car.y, p.dest[0], p.dest[1]) + sp;
  shift.onboard.push(p);
  sfx("score");
  banner("Fare!", shortName(p.destName));
  tip(
    "pickup",
    "Your cab has three seats. Each passenger gives you a number of moves. If they run out, they walk out and you get a strike. You can pick up more people on the way, but plan the order you drop them off.",
  );
  if (!seatsFree()) tip("full", "Your cab is full. Drop someone off before you pick up anyone else.");
  const line = passengerPickupLine(p, getaway ? 0 : rand());
  if (getaway) {
    heat = Math.max(heat, 3);
    startChase(2 + (game.cops === 2 && shift.level >= 6 ? 1 : 0));
    tip(
      "getaway",
      "Getaway passengers bring the police. Red arrows show where each police car will move next, and a road marked police danger will get you caught.",
    );
  } else if (rand() < 0.4) {
    const opts = DARES.filter((D) =>
      D.type === "visit"
        ? ["PZ", "MU", "HO"].some((c) => {
            const n = landmarkNode(level, c);
            return n && !nodeEq(n, p.dest[0], p.dest[1]);
          })
        : Object.values(goodies).some((g) => D.kinds.includes(g.item)),
    );
    if (opts.length) {
      const D = opts[Math.floor(rand() * opts.length)];
      const dare = { type: D.type, need: D.need, have: 0, text: D.text };
      if (D.type === "visit") {
        const lm = ["PZ", "MU", "HO"]
          .map((c) => [c, landmarkNode(level, c)])
          .filter(([c, n]) => n && !nodeEq(n, p.dest[0], p.dest[1]));
        const [c, n] = lm[Math.floor(rand() * lm.length)];
        dare.node = n;
        dare.place = { PZ: "Pizza Palace", MU: "the City Museum", HO: "the Hideout" }[c];
        dare.text = D.text.replace("{L}", dare.place);
      }
      pendingDares.push({ p, dare });
    }
  }
  return line + (getaway ? " Police are now chasing your cab." : "") + (!seatsFree() ? " Your cab is full." : "");
}
function dareGoal(dare) {
  switch (dare.type) {
    case "ramp": return "Hit two stunt ramps";
    case "coins": return "Collect ten coins";
    case "smash": return "Smash two lots of crates or cones";
    case "visit": return "Drive past " + (["Pizza Palace", "the City Museum", "the Hideout"].includes(dare.place) ? dare.place : "the landmark");
    default: return "Complete the dare";
  }
}
function dareStatus(dare) {
  return dareGoal(dare) + " · " + Math.min(dare.have, dare.need) + "/" + dare.need;
}
function offerDare(carry) {
  const { p, dare } = pendingDares[0];
  tip(
    "dare",
    "A dare is optional. Accept it, and the passenger pays double if you do it, or half if you do not. Say no and you get the normal fare.",
  );
  const goal = dareGoal(dare);
  const challenge = "Passenger dare: " + dare.text + " Complete it for double the base fare. If you accept but fail, you get half the base fare. Decline for the normal fare.";
  const extra = [carry, ...takeOutcomes(), takeTips()].filter(Boolean).join(" ");
  const items = [
    {
      id: "no",
      label: "❌ No thanks — normal fare",
      say: "No thanks. Keep the normal fare.",
      act: () => {
        pendingDares.shift();
        saveGame();
        next("Dare declined. Normal fare.");
      },
    },
    {
      id: "yes",
      label: "✅ Accept the dare — " + goal,
      say: "Accept the dare. " + dare.text + " Double base fare if completed, half if not.",
      act: () => {
        pendingDares.shift();
        p.dare = dare;
        sfx("combo");
        updateHud();
        saveGame();
        next("Dare accepted. " + goal + " before dropping off the passenger.");
      },
    },
    {
      id: "repeat",
      label: "🔊 Hear dare again",
      say: "Hear dare again",
      act: () => Voice.speak(challenge),
    },
  ];
  const next = feedback => (pendingDares.length ? offerDare(feedback) : openJunction([feedback, game.guide ? guidance() : ""].filter(Boolean).join(" ")));
  updateHud();
  showBar(items, [challenge, extra].filter(Boolean).join(" "), challenge);
}
function dareProgress(kind) {
  if (!shift) return;
  shift.onboard.forEach((p, i) => {
    const D = p.dare;
    if (!D || D.have >= D.need) return;
    const def = DARES.find((x) => x.type === D.type);
    if (!def.kinds.includes(kind)) return;
    D.have++;
    if (D.have >= D.need) {
      sfx("combo");
      queueOutcome("Dare complete for passenger " + (i + 1) + ", travelling to " + p.destName + ".");
    }
  });
}
function dropOff(p) {
  shift.onboard = shift.onboard.filter((x) => x !== p);
  if (targetPick === p) targetPick = null;
  let note = "";
  const {pay, pool, sb} = meter(p, shift.onboard.length, (shift.streak || 0) + 1);
  if (p.dare) {
    if (p.dare.have >= p.dare.need) {
      note = " Dare complete, double fare!";
      shift.daresWon = (shift.daresWon || 0) + 1;
    } else {
      note = " You failed the dare, so half fare.";
      shift.daresLost = (shift.daresLost || 0) + 1;
    }
  }
  const others = shift.onboard.length;
  if (pool) note += ` Carpool bonus, plus ${pool}.`;
  shift.streak = (shift.streak || 0) + 1;
  shift.bestStreak = Math.max(shift.bestStreak || 0, shift.streak);
  if (sb) note += ` Streak of ${shift.streak}, plus ${sb}.`;
  if (others)
    tip(
      "carpool",
      "Carpool bonus! Every other passenger still in the cab adds a quarter to the fare. Carry more people at once for bigger fares.",
    );
  if (shift.fuel != null) {
    const beforeFuel = shift.fuel;
    shift.fuel = fuelAfterDrop(shift.fuel, p);
    note += ` Fuel now ${shift.fuel}. Added ${shift.fuel - beforeFuel}.`;
    tip(
      "fuel",
      "Your cab uses one fuel every move. Each drop-off refuels it, and quick deliveries refuel more. Run out and the shift ends.",
    );
  }
  earn(pay);
  shift.delivered++;
  if (!testing && modeKey !== 'practice') globalThis.SwitchCabAchievements?.delivered(p,level.id);
  sfx("win");
  burst(car.x * NODE, 3, car.y * NODE, [0xffd23f, 0xff4fa3, 0x2ad1c9, 0xffffff], 50, 14);
  banner("Fare paid", "+$" + pay);
  let s = passengerDropLine(p, rand()) + note + ` Plus ${pay} dollars.`;
  if (p.getaway && !shift.onboard.some((x) => x.getaway) && heat >= 3) {
    heat = 0;
    calmCops();
    s += " The heat is off.";
  } else if (heat > 0) {
    heat--;
    if (heat < 3 && cops.some((c) => c.chasing) && !shift.onboard.some((x) => x.getaway)) {
      calmCops();
      s += " The police lose interest.";
    }
  }
  if (shift.onboard.length < SEATS) spawnWaiting(true);
  const lv = 1 + Math.floor(shift.delivered / 3);
  if (lv > shift.level) {
    shift.level = lv;
    shift.nitro = Math.min(3, shift.nitro + 1);
    rollRoadworks();
    sfx("rank");
    banner("Level " + lv, "The city gets busier");
    tip(
      "level",
      "Each level brings more roadworks, less patience and, later on, police patrols. You also get a nitro, up to three.",
    );
    s += ` Level ${lv}! The city gets busier: more roadworks and less patience. You get an extra nitro.`;
  }
  return s;
}
function walkOut(p) {
  shift.onboard = shift.onboard.filter((x) => x !== p);
  if (targetPick === p) targetPick = null;
  shift.strikes++;
  shift.walks = (shift.walks || 0) + 1;
  sfx("bust");
  banner("Strike " + shift.strikes, "A passenger walked out");
  const lost = shift.streak >= 2;
  shift.streak = 0;
  return (
    `Passenger to ${p.destName} ran out of patience and left without paying. Strike ${shift.strikes}.` +
    (lost ? " Your streak is over." : "")
  );
}
function busted() {
  const lost = shift ? shift.onboard.length : 0;
  clearCops();
  heat = 0;
  if (shift) shift.busts = (shift.busts || 0) + 1;
  const fine = Math.min(100, cash);
  cash = Math.max(0, cash - 100);
  if (shift) {
    shift.onboard = [];
    if (game.diff !== 0) shift.strikes++;
    shift.streak = 0;
  }
  sfx("bust");
  banner("Busted", shift && game.diff !== 0 ? "Strike " + shift.strikes : "Fined $" + fine);
  saveProgress();
  return (
    "Busted! The police caught you. " +
    (lost ? "Your passengers ran off without paying. " : "") +
    "You lost " + fine + " dollars." +
    (shift && game.diff !== 0 ? " Strike " + shift.strikes + "." : shift ? " Your relaxed shift continues." : "")
  );
}
function lostThem() {
  calmCops();
  heat = 0;
  earn(75);
  sfx("win");
  banner("You lost them!", "+$75");
  return "You lost the police! Plus 75 dollars.";
}
function collect(kind, amount) {
  if (modeKey === "practice") return practiceCollect(kind);
  if (testing) return;
  const m = 1 + Math.min(4, combo) * 0.5,
    onb = shift ? Math.max(1, shift.onboard.length) : 1,
    v = Math.round(amount * m * onb);
  if (shift) shift.tips = (shift.tips || 0) + v;
  segHad = true;
  earn(v);
  dareProgress(kind);
  const NM = { coins: "Cash grab", ramp: "Crazy jump", boxes: "Crazy smash", cones: "Crazy smash" };
  if (kind === "coins") {
    coinCount++;
    coinReward += v;
  } else queueOutcome(NM[kind] + "! Earned " + v + " dollars" + (onb > 1 ? ", with " + onb + " passengers cheering" : "") + ".");
  if ((kind === "boxes" || kind === "cones") && game.cops) {
    heat++;
    updateHud();
    if (heat >= 3 && !cops.length) {
      startChase(2);
      queueOutcome("Wanted! All that smashing got the police after you. Stay five moves away from them for two turns to lose them, or deliver fares to cool things down.");
    } else if (heat > 3 && cops.length) {
      const before = cops.length;
      startChase(cops.length + 1);
      if (cops.length > before) queueOutcome("Another police car has joined the chase.");
    }
  }
}
// A read-only report built from the completed shift's own counters. The
// same words are shown and spoken; no new scoring, storage or game actions.
function shiftReportPages(s, rec, best) {
  const count = (n, singular, plural = singular + "s") => n + " " + (n === 1 ? singular : plural);
  const reason = s.endReason === "fuel" ? "Out of fuel." : s.endReason === "strikes" ? "Strike limit reached." : "";
  return [
    { title: "Earnings", lines: [
      count(s.earned, "dollar") + " earned, including " + count(s.tips || 0, "dollar") + " in tips.",
      count(s.delivered, "fare") + " delivered. Level " + s.level + ".",
      rec ? "New record!" : best ? "Your record is " + count(best, "dollar") + "." : "",
    ] },
    { title: "Driving skills", lines: [
      "Dares won: " + (s.daresWon || 0) + ". Lost: " + (s.daresLost || 0) + ".",
      "Best combo: " + (s.bestCombo || 0) + ".",
      "Best streak: " + (s.bestStreak || 0) + ".",
    ] },
    { title: "On the road", lines: [
      count(s.walks || 0, "passenger walk-out") + ". " + count(s.busts || 0, "police bust") + ".",
      "The rival stole " + count(s.stolen || 0, "fare") + ".",
      reason,
    ] },
  ].map(p => ({ title: p.title, lines: p.lines.filter(Boolean) }));
}
function endShift() {
  const s = shift;
  if (!s) return;
  const daily = modeKey === "daily";
  const key = daily ? "daily:" + todayStr() + ":" + game.diff : level.id + ":" + game.diff;
  const best = records[key] || 0,
    rec = s.earned > best;
  if (rec) {
    records[key] = s.earned;
    store("switchcity-records", records);
  }
  try {
    removeSave("switchcity-game3");
  } catch (e) {}
  shift = null;
  clearWaiting();
  clearCops();
  clearRival();
  refreshMarkers();
  const pages = shiftReportPages(s, rec, best);
  const sum = "Shift over. " + pages.flatMap(p => p.lines).join(" ");
  const showResult = keepId => showMenu(
    rec ? "New record!" : "Shift over",
    `$${s.earned} earned   ${s.delivered} fare${s.delivered === 1 ? "" : "s"}   Level ${s.level}` +
      (best && !rec ? `   Record $${best}` : ""),
    [
      { id: "again", label: "🚕  Another shift", say: "Another shift", act: shiftMenu },
      { id: "menu", label: "🏠  Main Menu", say: "Main menu", act: titleMenu },
      { id: "report", label: "Shift report", say: "Read the shift report", act: () => showReport(0) },
    ],
    sum,
    keepId
  );
  function showReport(at) {
    const p = pages[at];
    const heading = p.title + " · " + (at + 1) + " of " + pages.length;
    const detail = [heading, ...p.lines].join("\n");
    const spoken = "Shift report. " + heading + ". " + p.lines.join(" ");
    const items = [];
    if (at < pages.length - 1) items.push({ id: "next", label: "Next page", say: "Next page", act: () => showReport(at + 1) });
    if (at > 0) items.push({ id: "previous", label: "Previous page", say: "Previous page", act: () => showReport(at - 1) });
    items.push({ id: "hear", label: "Hear this page", say: "Hear this page", act: () => Voice.speak(spoken) });
    items.push({ id: "back", label: "Back to result", say: "Back to result", act: () => showResult("report") });
    showMenu("Shift report", detail, items, spoken);
  }
  sfx("rank");
  showResult();
}

/* ---------- roadworks ---------- */
function clearRoadworks() {
  closed = new Set();
  bfsCache.clear();
  if (workGroup) {
    scene.remove(workGroup);
    workGroup = null;
  }
}
function rollRoadworks(list) {
  clearRoadworks();
  const n = Math.min(10, WORKS[game.diff] + (shift ? shift.level - 1 : 0));
  const all = [];
  for (let x = 0; x < G; x++)
    for (let y = 0; y < G; y++)
      [1, 2].forEach((d) => {
        if (valid(x, y, d) && !level.segs[x + "," + y + "," + d]) all.push(x + "," + y + "," + d);
      });
  if (list) closed = new Set(list);
  else
    for (let tries = 0; tries < 60; tries++) {
      closed = new Set();
      bfsCache.clear();
      const pool = all.filter((k) => {
        const [x, y] = k.split(",").map(Number);
        return Math.abs(x - car.x) + Math.abs(y - car.y) > 1;
      });
      while (closed.size < n && pool.length) closed.add(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
      if (connected()) break;
    }
  bfsCache.clear();
  workGroup = new THREE.Group();
  scene.add(workGroup);
  closed.forEach((k) => {
    const [x, y, d] = k.split(",").map(Number);
    const cx = (x + DX[d] / 2) * NODE,
      cz = (y + DZ[d] / 2) * NODE;
    [-1, 1].forEach((s) => {
      const bar = new THREE.Group();
      const board = box(ROAD - 0.6, 0.6, 0.25, std(0xffffff));
      board.position.y = 1.3;
      bar.add(board);
      for (let k2 = -2; k2 <= 2; k2 += 2) {
        const st = box(0.9, 0.62, 0.27, std(0xe8261b));
        st.position.set(k2 * 1.1, 1.3, 0);
        bar.add(st);
      }
      [-1, 1].forEach((q) => {
        const leg = box(0.15, 1.3, 0.15, MAT.dark);
        leg.position.set(q * (ROAD / 2 - 0.6), 0.65, 0);
        bar.add(leg);
      });
      const lamp = glow(0xffa020, 3);
      lamp.position.set(0, 2.1, 0);
      bar.add(lamp);
      bar.position.set(cx + (d === 2 ? 0 : s * 2.5), 0, cz + (d === 1 ? 0 : s * 2.5));
      bar.rotation.y = d === 1 ? Math.PI / 2 : 0;
      workGroup.add(bar);
    });
    const sg = labelSprite("ROAD CLOSED", "#ffffff", "#e8261b", 0.55);
    sg.position.set(cx, 5, cz);
    workGroup.add(sg);
  });
}

/* ---------- HUD ---------- */
function simplifiedDrivingHud() {
  return !!game.simpleHud && mode === "play" && modeKey !== "practice";
}
function updateHud() {
  const simple = simplifiedDrivingHud();
  $("#hud").classList.toggle("simple-driving", simple);
  $("#cash").textContent = "$" + cash.toLocaleString();
  mm.style.visibility = mode === "editor" ? "hidden" : "visible";
  const mt = $("#missionText"),
    top = $("#modeName");
  if (modeKey === 'practice' && mode === 'play' && shift) {
    top.textContent = practiceStageLabel();
    mt.textContent = practiceInstruction();
  } else if (mode === "editor") {
    top.innerHTML = '<span class="chip">CITY EDITOR</span>';
    mt.innerHTML = '<div class="seat"><b>' + level.name + "</b></div>";
  } else if (!shift) {
    top.innerHTML =
      '<span class="chip">CRUISE</span><span class="chip ghost">' + (level ? level.name : "") + "</span>";
    mt.innerHTML = '<div class="seat"><b>🪙 ' + roamCoins + " coins</b></div>";
  } else {
    const strikes = [0, 1, 2]
      .map((i) => `<i class="strike${i < shift.strikes ? " on" : ""}">✖</i>`)
      .join("");
    const fuel =
      shift.fuel != null
        ? `<span class="fuel" title="Fuel"><span style="width:${Math.max(0, Math.min(100, (shift.fuel / 60) * 100))}%" class="${shift.fuel <= 10 ? "low" : ""}"></span><em>Fuel ${shift.fuel}</em></span>`
        : "";
    top.innerHTML = `<span class="chip lv">LEVEL ${shift.level}</span>${game.diff === 0 ? "" : `<span class="strikes">${strikes}</span>`}${fuel}<span class="chip">Nitro ${shift.nitro}</span><span class="chip money">Shift $${shift.earned.toLocaleString()}</span>`;
    const sp = Math.max(1, spareMoves() || 1);
    const cards = shift.onboard.map((p, i) => {
      const u = urgency(p),
        D = p.dare,
        pct = p.patience == null ? 100 : Math.max(0, Math.min(100, (u / Math.max(sp, 1)) * 100));
      const cls = p.patience == null ? "ok" : u <= 1 ? "bad" : u <= 2 ? "warn" : "ok";
      return (
        `<div class="seat ${cls}"><span class="num">${i + 1}</span><b>${shortName(p.destName)}</b>${p.getaway ? '<span class="tagx red">🚨 GETAWAY</span>' : ""}${D ? `<span class="tagx">🎲 ${dareStatus(D)}</span>` : ""}` +
        (p.patience != null
          ? `<span class="pbar"><span style="width:${pct}%"></span></span><span class="spare">${u} spare</span>`
          : "") +
        "</div>"
      );
    });
    if (simple) {
      if (!cards.length) cards.push('<div class="seat empty">No passengers on board</div>');
    } else {
      for (let i = shift.onboard.length; i < SEATS; i++)
        cards.push(`<div class="seat empty"><span class="num">${i + 1}</span>Empty seat</div>`);
    }
    mt.innerHTML = cards.join("");
  }
  const hot = Math.max(heat, cops.some((c) => c.chasing) ? 3 : 0);
  $("#stars").textContent =
    (game.cops || (modeKey === "practice" && shift?.practice?.kind === "police")) && mode === "play" && hot
      ? "★".repeat(Math.min(5, hot)) + "☆".repeat(Math.max(0, 5 - hot))
      : "";
}

/* ---------- save / resume ---------- */
function todayStr() {
  const d = new Date();
  return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();
}
function saveGame(preserveFocus = false) {
  if (modeKey === 'practice' || testing || mode !== "play") return;
  if (!preserveFocus || !junctionCheckpoint) {
    junctionCheckpoint = Date.now() + ":" + (++checkpointSequence);
    junctionFocus = null;
    store("switchcity-junction-focus", { checkpoint: junctionCheckpoint, focus: null });
  }
  saveProgress();
  store("switchcity-game3", {
    scanCheckpoint: junctionCheckpoint,
    modeKey,
    levelId: level.id,
    ...(level.builtin ? {} : { citySnapshot: JSON.parse(JSON.stringify(level)) }),
    car: { x: car.x, y: car.y, d: car.d },
    shift,
    heat,
    turnNo,
    waiting: waiting.map(({ g, icon, ...w }) => w),
    rival: rival ? { x: rival.x, y: rival.y, d: rival.d } : null,
    cops: cops.map((c) => ({ x: c.x, y: c.y, d: c.d, chasing: c.chasing })),
    closed: [...closed],
  });
}
function savedGame() {
  return load("switchcity-game3", null);
}

/* ---------- minimap ---------- */
// Rotate by complete junction headings, not the animated vehicle angle.
// A square city stays fully in view; reduced motion always stays north-up.
function minimapRotation() {
  return RM || game.northUpMap ? 0 : -car.d * Math.PI / 2;
}
function drawMini() {
  if (mode !== "play") return;
  const s = mm.width,
    pad = 26,
    k = (s - pad * 2) / EXT,
    P = (v) => pad + v * k;
  mx.clearRect(0, 0, s, s);
  mx.fillStyle = "#251a45";
  mx.fillRect(0, 0, s, s);
  const headingUp = !RM && !game.northUpMap;
  const rotation = minimapRotation();
  mx.save();
  mx.translate(s / 2, s / 2);
  mx.rotate(rotation);
  mx.translate(-s / 2, -s / 2);
  // Counter-rotate text so fare letters and destination numbers remain legible.
  const uprightText = (label, x, y) => {
    mx.save();
    mx.translate(x, y);
    mx.rotate(-rotation);
    mx.fillText(label, 0, 1);
    mx.restore();
  };
  mx.strokeStyle = "#6b5f99";
  mx.lineWidth = 9;
  for (let n = 0; n < G; n++) {
    mx.beginPath();
    mx.moveTo(P(n * NODE), 0);
    mx.lineTo(P(n * NODE), s);
    mx.moveTo(0, P(n * NODE));
    mx.lineTo(s, P(n * NODE));
    mx.stroke();
  }
  closed.forEach((key) => {
    const [x, y, d] = key.split(",").map(Number);
    const px = P((x + DX[d] / 2) * NODE),
      py = P((y + DZ[d] / 2) * NODE);
    mx.strokeStyle = "#ff2a2a";
    mx.lineWidth = 7;
    mx.beginPath();
    mx.moveTo(px - 11, py - 11);
    mx.lineTo(px + 11, py + 11);
    mx.moveTo(px + 11, py - 11);
    mx.lineTo(px - 11, py + 11);
    mx.stroke();
  });
  Object.values(goodies).forEach((g) => {
    if (g.used) return;
    mx.fillStyle = g.item === "coins" ? "#ffd23f" : g.item === "ramp" ? "#2ad1c9" : "#ff8a3c";
    mx.beginPath();
    mx.arc(P((g.x + DX[g.d] / 2) * NODE), P((g.y + DZ[g.d] / 2) * NODE), 6, 0, 7);
    mx.fill();
  });
  const r = game.nav !== 0 && modeKey !== 'practice' ? [] : routeNodes();
  if (r.length > 1) {
    mx.strokeStyle = "#ff4fa3";
    mx.lineWidth = 9;
    mx.beginPath();
    r.forEach(([x, y], i) => (i ? mx.lineTo(P(x * NODE), P(y * NODE)) : mx.moveTo(P(x * NODE), P(y * NODE))));
    mx.stroke();
  }
  mx.font = "bold 22px sans-serif";
  mx.textAlign = "center";
  mx.textBaseline = "middle";
  waiting.forEach((w) => {
    mx.fillStyle = "#" + w.col.toString(16).padStart(6, "0");
    mx.strokeStyle = "#fff";
    mx.lineWidth = 4;
    mx.beginPath();
    mx.arc(P(w.x * NODE), P(w.y * NODE), 17, 0, 7);
    mx.fill();
    mx.stroke();
    mx.fillStyle = "#1d1238";
    uprightText(w.size[0], P(w.x * NODE), P(w.y * NODE));
  });
  if (shift)
    shift.onboard.forEach((p, i) => {
      mx.fillStyle = "#ffd23f";
      mx.strokeStyle = "#1d1238";
      mx.lineWidth = 4;
      mx.beginPath();
      mx.rect(P(p.dest[0] * NODE) - 17, P(p.dest[1] * NODE) - 17, 34, 34);
      mx.fill();
      mx.stroke();
      mx.fillStyle = "#1d1238";
      uprightText(String(i + 1), P(p.dest[0] * NODE), P(p.dest[1] * NODE));
    });
  cops.forEach((c) => {
    const p = pos(c);
    if (!c.moving && c.plan >= 0) {
      mx.strokeStyle = "#ff2a40";
      mx.lineWidth = 6;
      mx.beginPath();
      mx.moveTo(P(c.x * NODE), P(c.y * NODE));
      mx.lineTo(P((c.x + DX[c.plan]) * NODE), P((c.y + DZ[c.plan]) * NODE));
      mx.stroke();
    }
    mx.fillStyle = "#2266ff";
    mx.strokeStyle = "#ff2a40";
    mx.lineWidth = 5;
    mx.beginPath();
    mx.arc(P(p[0]), P(p[1]), 13, 0, 7);
    mx.fill();
    mx.stroke();
  });
  const p = pos(car);
  mx.save();
  mx.translate(P(p[0]), P(p[1]));
  mx.rotate(headingUp ? -rotation : -car.ang);
  mx.fillStyle = "#fff";
  mx.strokeStyle = "#1d1238";
  mx.lineWidth = 4;
  mx.beginPath();
  mx.moveTo(0, -22);
  mx.lineTo(16, 16);
  mx.lineTo(-16, 16);
  mx.closePath();
  mx.fill();
  mx.stroke();
  mx.restore();
  // North indicator follows the world, but its letter remains upright.
  mx.font = "bold 18px sans-serif";
  mx.fillStyle = "#ffffff";
  mx.strokeStyle = "#251a45";
  mx.lineWidth = 2;
  mx.beginPath();
  mx.arc(s / 2, 12, 11, 0, Math.PI * 2);
  mx.fillStyle = "#251a45";
  mx.fill();
  mx.fillStyle = "#ffffff";
  uprightText("N", s / 2, 12);
  mx.restore();
}

/* ---------- render loop ---------- */
let lt = performance.now();
document.addEventListener("visibilitychange", () => { lt = performance.now(); });
function loop(now) {
  // Keep camera/particles capped, but don't discard driving time on slow GPUs.
  const elapsed = Math.max(0, (now - lt) / 1000);
  const dt = Math.min(0.05, elapsed);
  lt = now;
  updateMovingPause();
  let siren = 0,
    rate = 0;
  if (mode === "play") {
    if (car.moving && !menuOpen() && !document.hidden) {
      // Discard excess at the junction. A slow frame cannot spend another turn.
      const sp = Math.min(1 - car.p, SPEEDS[game.speed] * elapsed * (turn && turn.nitro ? 1.9 : 1));
      car.p = Math.min(1, car.p + sp);
      rate = (turn && turn.nitro) || jump ? 1 : 0.6;
      stepTraffic(RM ? 0 : sp * 0.8, sp); // still gives way when reduced motion parks traffic
      segmentEvents();
      const tp = turn ? Math.min(1, (turn.seg + Math.min(1, car.p)) / turn.segs) : 0;
      cops.forEach((c) => {
        if (c.plan >= 0 && c.to) {
          c.moving = true;
          c.d = c.plan;
          c.p = tp;
        }
      });
      if (rival && rival.plan >= 0 && rival.to) {
        rival.moving = true;
        rival.d = rival.plan;
        rival.p = tp;
      }
      if (turn && turn.nitro && !RM && Math.random() < 0.5) {
        const [x, z] = pos(car);
        burst(x - DX[car.d] * 2.5, 0.6, z - DZ[car.d] * 2.5, [0xff8a20, 0xffd23f], 1, 2, 0.6);
      }
      if (car.p >= 1) {
        car.x += DX[car.d];
        car.y += DZ[car.d];
        car.p = 0;
        jump = null;
        reachNode();
      }
    }
    if (cops.length) {
      const a = pos(car);
      const dmin = Math.min(
        ...cops.map((c) => {
          const b = pos(c);
          return Math.hypot(a[0] - b[0], a[1] - b[1]);
        }),
      );
      siren = Math.max(0, 1 - dmin / 90);
    }
  } else stepTraffic(RM ? 0 : dt * 0.3, 0);
  clearCabSpot();
  ease(car, dt);
  npcs.forEach((n) => ease(n, dt));
  cops.forEach((c) => ease(c, dt));
  if (rival && rivalMesh) {
    ease(rival, dt);
    place(rivalMesh, rival);
  }
  if (playerMesh) {
    place(playerMesh, car);
    const body = playerMesh.userData.body;
    if (jump && curSeg) {
      const f = Math.min(1, Math.max(0, (car.p - 0.38) / 0.42));
      playerMesh.position.y = Math.sin(Math.PI * f) * (RM ? 0 : 7);
      body.rotation.x = RM ? 0 : -f * Math.PI * 2;
    } else {
      body.rotation.x = 0;
    }
    const [x, z] = pos(car);
    playerGlow.position.set(x, 1.4 + playerMesh.position.y, z);
  }
  npcs.forEach((n, i) => {
    place(npcMeshes[i], n);
    if (!RM) npcMeshes[i].userData.wheels.forEach((w) => (w.rotation.x -= dt * 6));
  });
  const flip = game.flash && !RM ? ((now / 500) | 0) % 2 : 0;
  cops.forEach((c, i) => {
    const m = copMeshes[i];
    if (!m) return;
    place(m, c);
    const u = m.userData;
    u.red.color.setHex(flip ? 0x2266ff : 0xff2244);
    u.blue.color.setHex(flip ? 0xff2244 : 0x2266ff);
    u.rg.material.color.setHex(flip ? 0x2266ff : 0xff2244);
    u.bg.material.color.setHex(flip ? 0xff2244 : 0x2266ff);
  });
  peds.forEach((p) => {
    p.t += RM ? 0 : p.sp * dt;
    const [x, z, a] = pedPos(p);
    p.m.position.set(x, 0.3, z);
    p.m.rotation.y = a;
    const s = RM ? 0 : Math.sin(now / 160 + p.t * 50) * 0.5;
    const u = p.m.userData;
    u.l1.rotation.x = s;
    u.l2.rotation.x = -s;
    u.a1.rotation.x = -s;
    u.a2.rotation.x = s;
  });
  waiting.forEach((w, i) => {
    if (!w.g) return;
    const near = camera.position.distanceTo(w.g.position) < 32;
    w.g.children.forEach((c) => {
      if (c.isSprite) c.visible = !near;
    });
    if (!RM) {
      w.icon.position.y = 5.2 + Math.sin(now / 400 + i) * 0.5;
      const u = w.g.children[0].userData;
      u.a1.rotation.x = Math.PI + Math.sin(now / 200 + i) * 0.4;
    }
  });
  if (!RM) {
    spinners.forEach(([m, s]) => (m.rotation.y += dt * s));
    if (museumDuck) museumDuck.rotation.y = now / 2200;
    blinkers.forEach((b) => (b.visible = ((now / 700) | 0) % 2 === 0));
    Object.values(goodies).forEach((g) => {
      if (g.item === "coins") g.parts.forEach((pt) => (pt.m.rotation.y = now / 400));
    });
  }
  if (hl.visible) hl.material.opacity = RM ? 0.45 : 0.35 + Math.sin(now / 250) * 0.15;
  if (mode === "play" && !car.moving && Scan.isActive() && !menuOpen()) {
    const cur = Scan.items[Scan.index];
    Object.values(arrowLabels).forEach((s) => (s.visible = false));
    arrows.forEach((a, d) => {
      if (!a.visible) return;
      const on = cur && cur.d === d,
        dg = a.userData.danger;
      a.material.color.setHex(on ? 0xffd23f : dg ? 0xff3040 : 0xffffff);
      a.material.emissive.setHex(on ? 0xffa000 : dg ? 0x800000 : 0xffffff);
      a.material.opacity = on ? 1 : 0.55;
      const sc = on ? 2.1 : 1.3;
      a.scale.set(sc, on ? 2.5 : 1, sc);
      a.position.y = on && !RM ? 0.3 + Math.abs(Math.sin(now / 350)) * 0.7 : 0.2;
    });
    if (cur && cur.d !== undefined && Scan.braked) {
      brakeRing.visible = true;
      brakeRing.position.set(arrows[cur.d].position.x, 0.1, arrows[cur.d].position.z);
    } else brakeRing.visible = false;
  }
  updateParticles(dt);
  updateLoops({ engineOn: mode === "play" && !menuOpen(), rate, siren });
  if (!RM && ((now / 2500) | 0) !== loop.tl) {
    loop.tl = (now / 2500) | 0;
    setLights(loop.tl);
  }
  updateCamera(dt, now);
  // Keep simulation, input and audio at their normal cadence. While the
  // player is waiting to choose, avoid submitting the city on every refresh.
  const idle = mode === "play" && !car.moving && !globalThis.taxiKeyboardNavigation;
  if (!idle || loop.lastPaint == null || now - loop.lastPaint >= 1000 / 24) {
    loop.lastPaint = now;
    renderFrame();
    drawMini();
  }
  requestAnimationFrame(loop);
}
