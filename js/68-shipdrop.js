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
  land: 0.4, // seconds down in a crouch
  plank: 1.2, // tiles the plank reaches out
  sunk: 1, // how far below the rail the climb starts
  reach: 3, // how far from the plank's end a zombie may come down
};
function shipExits(along, off, up) {
  const z = (up * SHIP_UP) / Z_PX;
  // one side, then the other, never two planks beside each other in a row
  return [0, 4, 2, 3, 1, 5].map(k => ({ a: along[k % 3], b: k < 3 ? off[k % 3] : -off[k % 3], z }));
}
/** Where exit k of a ship is: its rail, which way it leads (unit vector), and whether it is on the side toward the camera. */
function shipExit(s, k) {
  const { a, b, z } = SHIP_EXITS[s.kind][k],
    c = Math.cos(s.face),
    n = Math.sin(s.face),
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
    q = shipExit(best, exit),
    ex = q.x + q.ux * (DROP.plank + 0.4),
    ey = q.y + q.uy * (DROP.plank + 0.4),
    far = ([sx, sy]) => Math.hypot(sx + 0.5 - ex, sy + 0.5 - ey),
    under = spots.filter(p => far(p) < DROP.reach),
    to = under.length ? under[ri(0, under.length - 1)] : spots.reduce((a, b) => (far(b) < far(a) ? b : a));
  const slack = Math.max(0, 0.48 - e.r) * 2; // the whole body inside the tile, as in spawnInTile
  e.drop = {
    ship: airships.indexOf(best),
    exit,
    t: 0,
    x: to[0] + 0.5 + (rnd() - 0.5) * slack,
    y: to[1] + 0.5 + (rnd() - 0.5) * slack,
  };
  putDropped(e);
  return true;
}
/** Where a leaving zombie is, and what it is doing: 'climb', 'walk', 'fall', 'land', or 'done'. */
function dropPlace(d) {
  const q = shipExit(airships[d.ship], d.exit),
    floor = elevAt(Math.floor(d.x), Math.floor(d.y)),
    fall = Math.sqrt((2 * (q.z - floor)) / MOVE.gravity),
    on = (r, z) => ({ x: q.x + q.ux * r, y: q.y + q.uy * r, z });
  let t = d.t;
  if (t < DROP.climb) return { act: 'climb', ...on(-0.2, q.z - DROP.sunk * (1 - t / DROP.climb) ** 1.5) };
  t -= DROP.climb;
  if (t < DROP.walk) return { act: 'walk', ...on(-0.2 + ((DROP.plank + 0.2) * t) / DROP.walk, q.z) };
  t -= DROP.walk;
  const end = on(DROP.plank, 0),
    k = Math.min(1, t / fall);
  if (k < 1)
    return {
      act: 'fall',
      x: end.x + (d.x - end.x) * k,
      y: end.y + (d.y - end.y) * k,
      z: q.z - (MOVE.gravity * t * t) / 2,
    };
  return { act: t - fall < DROP.land ? 'land' : 'done', x: d.x, y: d.y, z: floor };
}
function putDropped(e) {
  const p = dropPlace(e.drop),
    q = shipExit(airships[e.drop.ship], e.drop.exit);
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
  return shipExit(s, e.drop.exit).near && e.z > shipGround(s) + 1.5;
}
/** How clearly a zombie leaving a ship shows: like its ship, or fully once the ground below is in sight. */
const dropSeen = e =>
  vis[Math.floor(e.y) * MW + Math.floor(e.x)] ? 1 : e.hp > 0 ? shipSeen(airships[e.drop.ship]) : 0;
function drawLeaving(e) {
  const v = dropSeen(e);
  if (!v) return;
  ctx.save();
  ctx.globalAlpha = v;
  const q = shipExit(airships[e.drop.ship], e.drop.exit);
  if (q.near && dropPlace(e.drop).act === 'climb') {
    // still behind the rail: only what has come up over it
    const rail = toScreenZ(q.x, q.y, q.z);
    ctx.beginPath();
    ctx.rect(rail.x - 200, rail.y - 400, 400, 404);
    ctx.clip();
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
