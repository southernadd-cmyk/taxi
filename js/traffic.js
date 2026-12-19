/* ======================= traffic ======================= */
const npcs = [],
  npcMeshes = [];
function spawnTraffic() {
  npcMeshes.forEach((m) => scene.remove(m));
  npcs.length = 0;
  npcMeshes.length = 0;
  const CARCOL = [
    0xc0392b, 0x2c3e50, 0xe8ecef, 0x7f8c8d, 0x2980b9, 0x27ae60, 0x8e44ad, 0x1abc9c, 0xd35400, 0x34495e,
  ];
  for (let i = 0; i < 12; i++) {
    const d = Math.floor(Math.random() * 4);
    const n = {
      x: Math.floor(Math.random() * G),
      y: Math.floor(Math.random() * G),
      d,
      p: Math.random(),
      moving: true,
      ang: (-d * Math.PI) / 2,
    };
    if (!valid(n.x, n.y, n.d)) n.d = [0, 1, 2, 3].find((k) => valid(n.x, n.y, k));
    npcs.push(n);
    const m =
      i % 5 === 4
        ? makeVehicle(i % 2 ? "van" : "sports", CARCOL[i % CARCOL.length])
        : makeSedan(CARCOL[i % CARCOL.length]);
    scene.add(m);
    npcMeshes.push(m);
  }
}

/* ---------- giving way to the cab ----------
   The cab cannot brake between turns, so traffic makes room for it:
   a car in the cab's path pulls ahead faster than the cab is driving,
   a car whose path the cab is in, or is about to cross, waits, and
   while the cab is at a junction, cars keep out of it or clear it. */
const GIVE_WAY_REACH = 8, // how far ahead a car looks, in world units
  GIVE_WAY_WIDTH = 2.3, // half the width of a lane's footprint (lanes are 3.4 apart)
  CAB_LOOKAHEAD = 6, // how far ahead of the cab a waiting car keeps clear
  CAB_AT_JUNCTION = 10, // the cab holds a junction from this far either side of it
  JUNCTION_EDGE = 5.5, // closer to the middle than this, a car is in the junction
  JUNCTION_QUEUE = 13; // a car this close to a held junction waits outside it
function aheadOf(o, x, z) {
  const [ox, oz] = pos(o),
    rx = x - ox,
    rz = z - oz,
    along = rx * DX[o.d] + rz * DZ[o.d],
    side = Math.abs(rx * DZ[o.d] - rz * DX[o.d]);
  return along > -2 && along < GIVE_WAY_REACH && side < GIVE_WAY_WIDTH;
}
// the junction a vehicle is nearest, how far away it is, and whether it is heading into it
function nearJunction(o) {
  const p = o.moving ? o.p : 0;
  return p < 0.5
    ? { x: o.x, y: o.y, dist: p * NODE, entering: false }
    : { x: o.x + DX[o.d], y: o.y + DZ[o.d], dist: (1 - p) * NODE, entering: true };
}
// step: how far traffic would move this frame; cabStep: how far the cab moves (0 if parked)
function stepTraffic(step, cabStep) {
  const [cx, cz] = pos(car),
    fx = cx + DX[car.d] * CAB_LOOKAHEAD,
    fz = cz + DZ[car.d] * CAB_LOOKAHEAD,
    cj = nearJunction(car),
    held = cj.dist < CAB_AT_JUNCTION;
  npcs.forEach((n) => {
    const [nx, nz] = pos(n),
      nj = nearJunction(n),
      sharesJunction = held && nj.x === cj.x && nj.y === cj.y;
    let s = step;
    if (cabStep > 0 && aheadOf(car, nx, nz)) s = Math.max(step, cabStep * 1.35); // in the cab's path: pull ahead
    else if (aheadOf(n, cx, cz)) s = 0; // the cab is right in front: wait
    else if (cabStep > 0 && sharesJunction && (!nj.entering || nj.dist < JUNCTION_EDGE))
      s = Math.max(step, cabStep * 2); // already in the cab's junction: clear it
    else if ((sharesJunction && nj.dist < JUNCTION_QUEUE) || (cabStep > 0 && aheadOf(n, fx, fz)))
      s = 0; // about to cross the cab's path: wait
    stepWalker(n, s, wander);
  });
}
// Traffic spawns before the cab is placed, so a car can start on top of it.
// Moving cars never drive onto a parked cab, so this only moves cars that spawned there.
const CAB_CLEAR = 7;
function clearCabSpot() {
  if (car.moving) return;
  const [cx, cz] = pos(car);
  npcs.forEach((n) => {
    for (let tries = 0; tries < 30; tries++) {
      const [nx, nz] = pos(n);
      if (Math.hypot(nx - cx, nz - cz) >= CAB_CLEAR * (tries ? 3 : 1)) return;
      n.x = Math.floor(Math.random() * G);
      n.y = Math.floor(Math.random() * G);
      n.d = [0, 1, 2, 3].find((k) => valid(n.x, n.y, k) && canGo(n.x, n.y, k)) ?? n.d;
      n.p = Math.random();
      n.ang = (-n.d * Math.PI) / 2;
    }
  });
}
