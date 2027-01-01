// Zombies leaving an airship (Zombie Waves lanes with `drop`, ships with `drop` in data/maps.json). Each such ship has six
// planks, three a side. A zombie climbs over the rail, walks out along a plank, drops, lands in a crouch and gets up.
// Where it is follows from e.drop alone (`dropPlace`), so the picture, the rules and a guest's copy always agree.

/** Six places to leave each kind of ship: along its length, off its middle line and up to the rail, in tiles from its middle. */
const SHIP_EXITS = {
  small: shipExits([-1.7, 0, 1.7], [0.95, 1, 0.9], 1.35),
  large: shipExits([-5.2, -0.3, 4.9], [1.8, 2.05, 1.45], 2.65),
};
const DROP = {
  climb: 0.45, // seconds to get over the rail
  walk: 0.7, // seconds along the plank
  plank: 1.2, // tiles the plank reaches out
  sunk: 1, // how far below the rail the climb starts
  reach: 3, // how far from the plank's end a zombie may come down
};
/**
 * Eight ways to come down. `pose`: the figure's frames in the air (js/59-foeart.js, `fall`). `turn(u, t)`: how far the body
 * has turned forward in the air, in radians, u from 0 to 1 over the fall and t in seconds. `land`: what it does on the
 * ground, as [seconds, turn, squash, crouching] with everything between read off a straight line; the last one ends it.
 * `slide`: tiles it still travels on the ground.
 */
const FALLS = {
  flail: { pose: [0, 1], turn: (u, t) => Math.sin(t * 11) * 0.16, land: [[0, 0, 0.8, 1], [0.12, 0, 1, 1], [0.4, 0, 1, 1]] }, // prettier-ignore
  // head first, stuck on its head for a moment, then over onto its back
  dive: { pose: [2], turn: u => Math.min(1, u * 1.7) * 2.9, land: [[0, 2.9, 0.75, 0], [0.12, 3.14, 1, 0], [0.4, 3.3, 1, 0], [0.62, 4.71, 1, 0], [0.9, 4.71, 1, 0], [1.2, 6.28, 1, 1], [1.35, 6.28, 1, 1]] }, // prettier-ignore
  // a somersault that rolls on along the ground
  tumble: { pose: [3], turn: u => u * 6.28, slide: 1.3, land: [[0, 6.28, 0.8, 0], [0.55, 12.57, 0.9, 0], [0.56, 12.57, 0.9, 1], [0.8, 12.57, 1, 1]] }, // prettier-ignore
  // flat on its face
  flop: { pose: [4], turn: u => Math.min(1, u * 1.5) * 1.57, land: [[0, 1.57, 1.25, 0], [0.12, 1.57, 1, 0], [0.75, 1.57, 1, 0], [1.05, 0, 1, 1], [1.2, 0, 1, 1]] }, // prettier-ignore
  // rolled up like a cannonball
  ball: { pose: [3], turn: () => 0, land: [[0, 0, 0.5, 1], [0.14, 0, 1.15, 1], [0.26, 0, 0.85, 1], [0.38, 0, 1, 1], [0.5, 0, 1, 1]] }, // prettier-ignore
  // stiff as a board: lands standing, then keels over
  plank: { pose: [4], turn: (u, t) => Math.sin(t * 26) * 0.04, land: [[0, 0, 0.9, 0], [0.1, 0, 1, 0], [0.4, 0.1, 1, 0], [0.62, 1.57, 1, 0], [0.95, 1.57, 1, 0], [1.25, 0, 1, 1], [1.4, 0, 1, 1]] }, // prettier-ignore
  // tips over backwards and lands on its back, legs in the air
  back: { pose: [0, 1], turn: u => -Math.min(1, u * 1.4) * 1.57, land: [[0, -1.57, 1.25, 0], [0.12, -1.57, 1, 0], [0.7, -1.57, 1, 0], [1, 0, 1, 1], [1.15, 0, 1, 1]] }, // prettier-ignore
  // cartwheels all the way, then skids on its face
  wheel: { pose: [4], turn: u => u * 14.14, slide: 0.9, land: [[0, 14.14, 1.2, 0], [0.4, 14.14, 1, 0], [0.7, 14.14, 1, 0], [1, 12.57, 1, 1], [1.15, 12.57, 1, 1]] }, // prettier-ignore
};
const FALL_NAMES = Object.keys(FALLS);
function shipExits(along, off, up) {
  const z = (up * SHIP_UP) / Z_PX;
  // one side, then the other, never two planks beside each other in a row
  return [0, 4, 2, 3, 1, 5].map(k => ({ a: along[k % 3], b: k < 3 ? off[k % 3] : -off[k % 3], z }));
}
/** Where exit k of a ship is: its rail, which way it leads (unit vector), and whether it is on the side toward the camera. */
function shipExit(s, k, face = s.face) {
  const { a, b, z } = SHIP_EXITS[s.kind][k],
    c = Math.cos(face),
    n = Math.sin(face),
    out = Math.sign(b);
  return {
    x: s.x + a * c - b * n,
    y: s.y + a * n + b * c,
    z: shipGround(s) + s.z + z,
    ux: -n * out,
    uy: c * out,
    near: (c - n) * out > 0,
  };
}
/** Exit geometry for a drop: tracks the turning plank while climbing/walking, freezes at launch heading while falling/landing. */
function dropExit(d, phase = null) {
  const s = airships[d.ship],
    launchT = time - d.t + DROP.climb + DROP.walk,
    t = phase === 'launch' || d.t >= DROP.climb + DROP.walk ? launchT : time;
  return shipExit(s, d.exit, shipFace(s, t));
}
/** Start zombie e on the airship nearest to landing tile (x, y), at the exit whose turn it is. False without such a ship. */
function boardForDrop(e, x, y, spots) {
  let best = null,
    bd = Infinity;
  for (const s of airships) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (s.drop && d < bd) [best, bd] = [s, d];
  }
  if (!best) return false;
  const exit = (best.turn = ((best.turn ?? -1) + 1) % 6),
    q = shipExit(best, exit, shipFace(best, time + DROP.climb + DROP.walk)),
    ex = q.x + q.ux * (DROP.plank + 0.4),
    ey = q.y + q.uy * (DROP.plank + 0.4),
    far = ([sx, sy]) => Math.hypot(sx + 0.5 - ex, sy + 0.5 - ey),
    under = spots.filter(p => far(p) < DROP.reach),
    to = under.length ? under[ri(0, under.length - 1)] : spots.reduce((a, b) => (far(b) < far(a) ? b : a));
  // never the same fall twice in a row from one ship
  best.fell = ((best.fell ?? 0) + ri(1, FALL_NAMES.length - 1)) % FALL_NAMES.length;
  const slack = Math.max(0, 0.48 - e.r) * 2; // the whole body inside the tile, as in spawnInTile
  e.drop = {
    ship: airships.indexOf(best),
    exit,
    fall: FALL_NAMES[best.fell],
    t: 0,
    x: to[0] + 0.5 + (rnd() - 0.5) * slack,
    y: to[1] + 0.5 + (rnd() - 0.5) * slack,
  };
  putDropped(e);
  return true;
}
/** Where a leaving zombie is, and what it is doing: 'climb', 'walk', 'fall', 'land', or 'done'. */
function dropPlace(d) {
  const q = dropExit(d),
    floor = elevAt(Math.floor(d.x), Math.floor(d.y)),
    fall = Math.sqrt((2 * (q.z - floor)) / MOVE.gravity),
    on = (r, z) => ({ x: q.x + q.ux * r, y: q.y + q.uy * r, z });
  let t = d.t;
  if (t < DROP.climb) return { act: 'climb', ...on(-0.2, q.z - DROP.sunk * (1 - t / DROP.climb) ** 1.5) };
  t -= DROP.climb;
  if (t < DROP.walk) return { act: 'walk', ...on(-0.2 + ((DROP.plank + 0.2) * t) / DROP.walk, q.z) };
  t -= DROP.walk;
  const end = on(DROP.plank, 0),
    k = Math.min(1, t / fall),
    F = FALLS[d.fall],
    lies = F.land[F.land.length - 1][0],
    // where it touches down: short of its spot when it slides the rest
    gap = Math.hypot(d.x - end.x, d.y - end.y) || 1,
    left = Math.min(F.slide || 0, gap * 0.6) / gap,
    hit = { x: d.x - (d.x - end.x) * left, y: d.y - (d.y - end.y) * left };
  if (k < 1)
    return {
      act: 'fall',
      k,
      s: t,
      x: end.x + (hit.x - end.x) * k,
      y: end.y + (hit.y - end.y) * k,
      z: q.z - (MOVE.gravity * t * t) / 2,
    };
  const s = t - fall,
    slid = 1 - (1 - Math.min(1, s / 0.55)) ** 2;
  return {
    act: s < lies ? 'land' : 'done',
    s,
    x: hit.x + (d.x - hit.x) * slid,
    y: hit.y + (d.y - hit.y) * slid,
    z: floor,
  };
}
function putDropped(e) {
  const p = dropPlace(e.drop),
    q = dropExit(e.drop);
  e.x = p.x;
  e.y = p.y;
  e.z = p.z;
  e.face = Math.atan2(q.uy, q.ux);
  return p.act;
}
/** One step of leaving the ship. True until the zombie is on its feet and walks by itself. */
function fallFromShip(e, dt) {
  if (!e.drop) return false;
  e.flash = Math.max(0, (e.flash || 0) - dt);
  const was = dropPlace(e.drop).act;
  e.drop.t += dt;
  const act = putDropped(e);
  if (was === 'fall' && act !== 'fall') {
    sfx('land', e);
    if (burstRoom('puff'))
      for (const k of [-0.35, 0.35]) fx.push({ kind: 'puff', x: e.x + k, y: e.y - k, t: 0.4, c: '#d9c79a' });
  }
  if (act !== 'done') return true;
  e.drop = null;
  return false;
}
/** Whoever dies in the air comes down all the same. */
function fallDead(f, dt) {
  const floor = elevAt(Math.floor(f.x), Math.floor(f.y));
  if (f.z <= floor + 0.6 && !f.vz) return;
  f.vz = (f.vz || 0) + MOVE.gravity * dt;
  f.z = Math.max(floor, f.z - f.vz * dt);
  if (f.z === floor) f.vz = 0;
}

// ---------- looks ----------
/** Is this one still up beside the hull, on the camera's side? Then it is drawn over the ship (drawFlyingAirships). */
function overShip(e) {
  if (!e.drop) return false;
  const s = airships[e.drop.ship];
  return dropExit(e.drop).near && e.z > shipGround(s) + 1.5;
}
/** How clearly a zombie leaving a ship shows: like its ship, or fully once the ground below is in sight. */
const dropSeen = e =>
  vis[Math.floor(e.y) * MW + Math.floor(e.x)] ? 1 : e.hp > 0 ? shipSeen(airships[e.drop.ship]) : 0;
/** How the body is held right now: turned forward by `turn`, squashed to `squash` of its height, and in which frame. */
function dropPose(d) {
  const p = dropPlace(d),
    F = FALLS[d.fall],
    air = F.pose[Math.floor(d.t * 9) % F.pose.length];
  if (p.act === 'fall') return { act: 'fall', n: air, turn: F.turn(p.k, p.s), squash: 1, down: p.k };
  if (p.act !== 'land') return { act: p.act === 'climb' ? 'fall' : '', n: 0, turn: 0, squash: 1, down: 0 };
  let i = 1;
  while (i < F.land.length - 1 && F.land[i][0] < p.s) i++;
  const a = F.land[i - 1],
    b = F.land[i],
    k = clamp((p.s - a[0]) / (b[0] - a[0]), 0, 1),
    mix = j => a[j] + (b[j] - a[j]) * k,
    crouched = k < 0.5 ? a[3] : b[3];
  return { act: crouched ? 'land' : 'fall', n: crouched ? 0 : air, turn: mix(1), squash: mix(2), down: 1 };
}
function drawLeaving(e) {
  const v = dropSeen(e);
  if (!v) return;
  ctx.save();
  ctx.globalAlpha = v;
  const q = dropExit(e.drop);
  if (q.near && dropPlace(e.drop).act === 'climb') {
    // still behind the rail: only what has come up over it
    const rail = toScreenZ(q.x, q.y, q.z);
    ctx.beginPath();
    ctx.rect(rail.x - 200, rail.y - 400, 400, 404);
    ctx.clip();
  }
  const h = dropPose(e.drop);
  if (h.turn || h.squash !== 1) {
    const at = toScreenZ(e.x, e.y, e.z),
      mid = FoeArt.height(e.type) * 0.45, // it turns round its middle
      flat = Math.abs(Math.sin(h.turn)) * h.down * (mid - 14), // lying down, the middle is near the ground
      way = Math.cos(e.face) < Math.sin(e.face) ? -1 : 1;
    ctx.translate(at.x, at.y);
    ctx.scale(2 - h.squash, h.squash);
    ctx.translate(0, flat - mid);
    ctx.rotate(h.turn * way);
    ctx.translate(-at.x, mid - at.y);
  }
  drawZombie(e);
  ctx.restore();
}
/** The planks on one side of a ship, rail to tip. */
function drawShipPlanks(s, near) {
  if (!s.drop) return;
  const v = shipSeen(s) * s.fade;
  if (!v) return;
  ctx.globalAlpha = v;
  for (let k = 0; k < 6; k++) {
    const q = shipExit(s, k);
    if (q.near !== near) continue;
    const at = (r, w, z = 0) => toScreenZ(q.x + q.ux * r - q.uy * w, q.y + q.uy * r + q.ux * w, q.z + z),
      T = DROP.plank + 0.15,
      W = 0.3,
      side = -q.uy + q.ux > 0 ? W : -W, // the long edge toward the camera
      tip = q.ux + q.uy > 0;
    poly([at(-0.1, side), at(T, side), at(T, side, -0.12), at(-0.1, side, -0.12)], '#4a3423');
    if (tip) poly([at(T, -W), at(T, W), at(T, W, -0.12), at(T, -W, -0.12)], '#5a4029');
    poly([at(-0.1, -W), at(T, -W), at(T, 0), at(-0.1, 0)], '#94714a');
    poly([at(-0.1, 0), at(T, 0), at(T, W), at(-0.1, W)], '#836240');
    ctx.strokeStyle = '#2a1c10';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const [a, b] of [
      [at(-0.1, 0), at(T, 0)],
      [at(0.35, -W), at(0.35, W)],
      [at(T - 0.25, -W), at(T - 0.25, W)],
    ]) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  ctx.globalAlpha = 1;
}
/** Where each falling zombie is about to land: a shadow that closes in on the spot. */
function drawDropShadows() {
  if (!airships.length) return;
  ctx.fillStyle = '#05070c';
  for (const e of ents) {
    if (!e.drop) continue;
    const p = dropPlace(e.drop);
    if (p.act !== 'fall' && p.act !== 'land') continue;
    const floor = elevAt(Math.floor(e.drop.x), Math.floor(e.drop.y)),
      high = clamp((e.z - floor) / 8, 0, 1),
      s = toScreenZ(e.x, e.y, floor);
    ctx.globalAlpha = dropSeen(e) * (0.42 - high * 0.26);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 20 + high * 22, 10 + high * 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
