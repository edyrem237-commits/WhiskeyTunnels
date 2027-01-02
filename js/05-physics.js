// Movement and collision, hybrid 0.5-step Z-levels & bridges, height-aware picking, high-ground FoW, and flow-field pathing.
// ---------- physics ----------
// Movement & jump physics constants. Crouch and sprint numbers live in data/defaults.json (crouch, sprint).
const MOVE = {
  maxMult: 5,
  gravity: 24,
  jumpV: 7.8, // apex ~1.27 blocks: clears 1.0-block ledges cleanly, blocked by >= 1.5 cliffs
  stepClearZ: 0.45,
  walkStep: 0.51, // Δz <= 0.5 walkable/slideable/bhoppable smoothly
  slideAccel: 11.5,
  slideStartMult: 1.1, // a slide needs at least this much of walking speed, with sprint held
  slideMinMult: 1.45, // slide multipliers apply to the sprint speed the slide started from
  slideMaxMult: 2.35,
  slidePeakWindow: 0.25, // 0.25s of sustained Apex slide momentum before decay kicks in
  slideFriction: 1.1, // minimal friction during the 0.25s peak window
  slideDecayFriction: 6.8, // noticeable momentum loss after 0.25s if you stay grounded
  slideJumpGrace: 0.15, // a jump this soon after a slide still counts as a slide jump
  slideJumpKeep: 0.25, // share of the slide's speed above sprint speed that a slide jump keeps
  slideJumpBleed: 10, // how fast the rest bleeds off in the air (per second)
  downhillSlideAccel: 14, // extra acceleration when sliding down 0.5-step slopes
  groundAccel: 26,
  groundFriction: 14,
  airAccel: 10,
  airDrag: 0.45,
  coyote: 0.12,
  jumpBuf: 0.14,
};

// Effective walkable surface height at tile (tx, ty) for an entity currently at height curZ.
// Sparse bridge decks allow walking UNDER (curZ < deck.z - 0.5) and OVER (curZ >= deck.z - 0.5).
function floorZAt(tx, ty, curZ) {
  const ez = elevAt(tx, ty);
  const dk = deckAt(tx, ty);
  if (dk && curZ >= dk.z - 0.5) return dk.z;
  return forts.length ? ez + fortRise(ty * MW + tx) : ez; // built platforms and steps (js/06-build.js)
}

// One-block-high obstacles that a jumping player (z >= ez + MOVE.stepClearZ) can traverse/stand atop.
function jumpableTileAt(tx, ty) {
  if (tx <= 0 || ty <= 0 || tx >= MW - 1 || ty >= MH - 1) return false; // map border is never climbable
  const t = tileAt(tx, ty);
  return t === 1 || t === 6; // 1-block walls & props (crates/chests/barrels); tall keep walls/towers/trees stay solid
}

function prefabBlocksAt(x, y, z) {
  if (!prefabSolidCells) return false;
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  const list = prefabSolidCells[ty * MW + tx];
  if (!list) return false;
  for (const b of list) {
    if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z + 0.85 > b.z0 && z + 0.08 < b.z1)
      if (!b.edges || insideEdges(b.edges, x, y)) return true;
  }
  return false;
}

// Top of the furniture (or other prefab box) under a body's corners that can hold it: one it has jumped above, or
// is falling past. A step-up it can't walk (prefabBlocksAt stops it first), and without this a jump onto a table
// ended inside it, free to walk through.
const PREFAB_CATCH = 0.4; // more than the longest fall of one frame
function prefabTopUnder(o, z) {
  let top = 0;
  for (let k = 0; k < 4; k++) {
    const x = o.x + (k & 1 ? o.r : -o.r),
      y = o.y + (k < 2 ? -o.r : o.r),
      tx = Math.floor(x),
      ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
    const list = prefabSolidCells[ty * MW + tx];
    if (!list) continue;
    for (const b of list)
      if (b.z1 > top && b.z1 <= z + PREFAB_CATCH && x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)
        if (!b.edges || insideEdges(b.edges, x, y)) top = b.z1;
  }
  return top;
}

function solidAtFor(x, y, z, grounded = true) {
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return true;
  const ez = elevAt(tx, ty);
  const fz = floorZAt(tx, ty, z);
  const t = tileAt(tx, ty);
  // structures stop bodies at their exact outline (prefabBlocksAt), not at the tile
  if (solidT(t) && t < T_BUILT) {
    if (!(jumpableTileAt(tx, ty) && z >= ez + MOVE.stepClearZ)) return true;
  }
  const maxStep = grounded ? MOVE.walkStep : 0.12;
  if (fz > z + maxStep) return true;
  if (prefabBlocksAt(x, y, z)) return true;
  return false;
}

/** How deep a body at (x, y) stands in a piece on planks (standSolids), whatever part of it is touched. */
function plankPen(x, y, r, z) {
  let pen = 0;
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const list = tx >= 0 && ty >= 0 && tx < MW && ty < MH && prefabSolidCells[ty * MW + tx];
      if (!list) continue;
      for (const b of list)
        if (!b.edges && z + 0.85 > b.z0 && z + 0.08 < b.z1)
          pen = Math.max(pen, Math.min(x + r - b.x0, b.x1 - x + r, y + r - b.y0, b.y1 - y + r));
    }
  return pen;
}
/**
 * collides() asks about a body's corners. A rail or barricade on planks is thinner than a body, which could walk in from
 * its end with the piece between its corners, and never get out. One already in there may move along it and leave.
 */
function plankStops(o, x, y, z) {
  if (!walkShy.size || !prefabSolidCells) return false;
  const pen = plankPen(x, y, o.r, z);
  return pen > 1e-6 && pen > plankPen(o.x, o.y, o.r, z) + 1e-6;
}

function collides(x, y, r, z = 0, grounded = true) {
  return (
    solidAtFor(x - r, y - r, z, grounded) ||
    solidAtFor(x + r, y - r, z, grounded) ||
    solidAtFor(x - r, y + r, z, grounded) ||
    solidAtFor(x + r, y + r, z, grounded)
  );
}

// Floor height beneath an entity (0.5-step heightmap, upper bridge deck if on top, or 1-block obstacle/fort when vaulted).
function groundZ(o) {
  const z = o.z || 0;
  const r = o.r;
  let best = 0;
  let found = false;
  // Each tile the centre or a corner of the body is on, once: asking about the same tile five times was most of the
  // cost in big crowds. A body under a tile wide touches at most 2x2, all of them under a corner. A wider one is
  // sampled at its centre and corners only.
  const wide = r >= 0.5,
    ax = Math.floor(o.x - r),
    ay = Math.floor(o.y - r),
    nx = wide ? 5 : Math.floor(o.x + r) - ax + 1,
    n = wide ? 5 : nx * (Math.floor(o.y + r) - ay + 1);
  for (let k = 0; k < n; k++) {
    const tx = wide ? Math.floor(k === 0 ? o.x : k & 1 ? o.x - r : o.x + r) : ax + (k % nx),
      ty = wide ? Math.floor(k === 0 ? o.y : k < 3 ? o.y - r : o.y + r) : ay + ((k / nx) | 0);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
    let h = floorZAt(tx, ty, z);
    if (jumpableTileAt(tx, ty) && z >= elevAt(tx, ty) + MOVE.stepClearZ) {
      h = Math.max(h, elevAt(tx, ty) + 1);
    }
    if (h <= z + MOVE.walkStep) {
      if (!found || h > best) {
        best = h;
        found = true;
      }
    }
  }
  if (!found) best = floorZAt(Math.floor(o.x), Math.floor(o.y), z);
  if (prefabSolidCells) best = Math.max(best, prefabTopUnder(o, z));
  if (forts.length && z >= best + MOVE.stepClearZ) {
    for (let ty = Math.floor(o.y - r); ty <= Math.floor(o.y + r); ty++)
      for (let tx = Math.floor(o.x - r); tx <= Math.floor(o.x + r); tx++) {
        if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
        const L = fortCells[ty * MW + tx];
        if (!L) continue;
        for (const f of L) {
          const top = fortBase(f) + (f.d.top || 0);
          if (fortStands(f) && z >= top - 0.55 && fortPen(f, o.x, o.y, r) > 0) best = Math.max(best, top);
        }
      }
  }
  return best;
}

// Ceiling height under an overhead bridge deck when entity is below the deck, or Infinity.
function ceilingZ(o) {
  const z = o.z || 0;
  const dk = deckAt(Math.floor(o.x), Math.floor(o.y));
  if (dk && z < dk.z - 0.5) return dk.z - 0.55;
  return Infinity;
}

/** Height above the floor under an entity (0 when standing on any floor, terrace, stair or bridge deck). */
function airZ(o) {
  return Math.max(0, (o.z || 0) - groundZ(o));
}

/** Terrain floor height under world point (x, y), for ground markers drawn there. */
function surfaceZAt(x, y) {
  return elevAt(Math.floor(x), Math.floor(y));
}

/**
 * Wading: a body standing in a water tile is slowed (waterMul) and drawn sunk into it (o.sink, js/12-actors.js).
 * A jump out of the water stays slow until it lands on dry ground, so hopping can't dodge the slow; a jump that
 * starts on the bank keeps its speed. Bridge decks and banks sit above the water, so standing on them is dry.
 */
function tickWater(o, dt) {
  const tx = Math.floor(o.x),
    ty = Math.floor(o.y),
    under = tileAt(tx, ty) === 11 && (o.z || 0) <= elevAt(tx, ty) + 0.05;
  if (under) o.inWater = true;
  else if (o.inWater && airZ(o) <= 0.05) o.inWater = false;
  const to = under && o.hp > 0 ? wadeSink(o) : 0; // the fallen float, so they can still be found and revived
  if (o.sink === to) return;
  o.sink += (to - o.sink) * (1 - Math.exp(-12 * dt));
  if (Math.abs(to - o.sink) < 0.01) o.sink = to;
}
/** Tiles from world point (x, y), in water, to the nearest dry tile, looking no further than `far`. */
function shoreGap(x, y, far) {
  const tx = Math.floor(x),
    ty = Math.floor(y),
    r = Math.ceil(far);
  let best = far;
  for (let j = ty - r; j <= ty + r; j++)
    for (let i = tx - r; i <= tx + r; i++) {
      if (i < 0 || j < 0 || i >= MW || j >= MH || map[j * MW + i] === 11) continue;
      const d = Math.hypot(x - Math.max(i, Math.min(x, i + 1)), y - Math.max(j, Math.min(y, j + 1)));
      if (d < best) best = d;
    }
  return best;
}
/**
 * How sunk a wading body is: nothing at the water's edge, more with each step out, the usual wading depth `wadeTiles`
 * out. On a map with deep water it goes on down to `deepSink` over the tile after that.
 */
function wadeSink(o) {
  const W = D.water,
    d = shoreGap(o.x, o.y, W.wadeTiles + 1),
    shallow = Math.min(1, d / W.wadeTiles);
  return inDeep(o) ? shallow + (W.deepSink - 1) * clamp(d - W.wadeTiles, 0, 1) : shallow;
}
const waterMul = o => (o.inWater ? D.water.speedMultiplier : 1);

function moveBody(o, dx, dy) {
  const z = o.z || 0;
  let gZ = groundZ(o);
  const grounded = z <= gZ + 0.05;
  if (grounded && collides(o.x, o.y, o.r, z, true)) {
    unstick(o);
    gZ = groundZ(o);
  }
  const mag = Math.hypot(dx, dy);
  // Sub-step fast movement (e.g. 5x bhop velocity) so entities never tunnel through cliffs, walls, or prefabs.
  const steps = mag > 0.12 ? Math.min(24, Math.ceil(mag / 0.1)) : 1;
  const sx = dx / steps,
    sy = dy / steps;
  let held = false;
  // gZ always holds groundZ(o) for the body's current position and height, so blocked() needn't recompute it
  for (let i = 0; i < steps; i++) {
    // along a rope at an angle, the x and y halves of a step are each refused: go with the rope instead
    const along = ropeSlide(o, sx, sy);
    if (along && !blocked(o, o.x + along[0], o.y + along[1], gZ)) {
      o.x += along[0];
      o.y += along[1];
      gZ = groundZ(o);
    } else {
      if (!blocked(o, o.x + sx, o.y, gZ)) {
        o.x += sx;
        gZ = groundZ(o);
      } else {
        held = true;
        if (o.vx) o.vx = 0;
      }
      if (!blocked(o, o.x, o.y + sy, gZ)) {
        o.y += sy;
        gZ = groundZ(o);
      } else {
        held = true;
        if (o.vy) o.vy = 0;
      }
    }
    // Smoothly step up/down walkable 0.5-step ramps while grounded
    if (grounded && Math.abs(gZ - (o.z || 0)) <= MOVE.walkStep && gZ !== o.z) {
      o.z = gZ;
      gZ = groundZ(o);
    }
  }
  if (held && grounded && o.ai && o.team === 'party') hopBarricade(o, dx, dy);
}

/** A barricade a companion can jump: built, and low enough to clear. */
const hopFort = f => f.kind === 'barricade' && f.d.blocksParty && fortStands(f);
/**
 * A companion pressing on a barricade jumps it, when there is somewhere to land beyond. It takes HOP.press seconds of
 * pressing, so a shove or a recoil doesn't send anyone over.
 */
const HOP = { press: 0.12, lapse: 0.1, cost: 2 }; // cost: extra path tiles for going over one
function hopBarricade(o, dx, dy) {
  const len = Math.hypot(dx, dy);
  if (!len || !forts.length || o.hp <= 0) return;
  const ux = dx / len,
    uy = dy / len,
    z = o.z || 0;
  let met = false;
  for (let d = 0.1; d <= 2 && !met; d += 0.1) {
    const x = o.x + ux * d,
      y = o.y + uy * d,
      f = fortOn(Math.floor(x), Math.floor(y));
    met = !!f && hopFort(f) && fortPen(f, x, y, o.r) > 0;
    if (!met && collides(x, y, o.r, z, true)) return;
  }
  if (!met) return;
  // somewhere within a jump that is clear of walls and of everything built
  const lands = [1, 1.3, 1.6, 1.9].some(d => {
    const x = o.x + ux * d,
      y = o.y + uy * d;
    if (collides(x, y, o.r, z, true) || shunsDeep(o, x, y)) return false;
    const f = fortOn(Math.floor(x), Math.floor(y));
    return !f || !fortStands(f) || !f.d.blocksParty || fortPen(f, x, y, o.r) <= 0;
  });
  if (!lands) return;
  if (!(time - o.hopSeen <= HOP.lapse)) o.hopFrom = time;
  o.hopSeen = time;
  if (time - o.hopFrom < HOP.press) return;
  o.vz = MOVE.jumpV;
  o.z = z + 0.002;
}

// A body that already overlaps a wall or tree would refuse every move (each step still collides).
// Pull it back fully inside its own tile, which is always free when the tile itself isn't solid. Not on a tile with a
// piece on planks: that would push it further in, and a step out of it is free.
function unstick(o) {
  const tx = Math.floor(o.x),
    ty = Math.floor(o.y);
  if (solid(tx, ty) || o.r >= 0.5 || walkShy.has(ty * MW + tx)) return;
  const m = o.r + 0.001;
  o.x = Math.min(Math.max(o.x, tx + m), tx + 1 - m);
  o.y = Math.min(Math.max(o.y, ty + m), ty + 1 - m);
}

/** Would the body collide at (x, y)? gZ: groundZ(o) at its current spot, when the caller already has it. */
function blocked(o, x, y, gZ = groundZ(o)) {
  const z = o.z || 0;
  const grounded = z <= gZ + 0.05;
  if (collides(x, y, o.r, z, grounded) || shunsDeep(o, x, y)) return true;
  if (ropeStops(o, o.x, o.y, x, y) || plankStops(o, x, y, z)) return true;
  if (!forts.length) return false;
  const enemy = o.team !== 'party';
  for (let ty = Math.floor(y - o.r); ty <= Math.floor(y + o.r); ty++)
    for (let tx = Math.floor(x - o.r); tx <= Math.floor(x + o.r); tx++) {
      if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
      const L = fortCells[ty * MW + tx];
      if (!L) continue;
      for (const f of L) {
        if (!fortStands(f)) continue;
        if (!enemy && !f.d.blocksParty) continue;
        if (!enemy && z >= fortBase(f) + f.d.top - 0.55) continue; // the player can jump onto low pieces
        const pn = fortPen(f, x, y, o.r);
        if (pn <= 0) continue;
        if (pn >= fortPen(f, o.x, o.y, o.r) - 1e-6) return true; // already inside (pushed in): only allow moves that get out
      }
    }
  return false;
}

// Height-aware mouse picking: tests elevated tiles & bridge decks from top down (3.0 -> 0.0 in 0.5 steps).
// If hovering over a translucent bridge deck whose under-tile is visible in Fog of War, picks through to the ground below.
function pickWorld(sx, sy) {
  if (!MW || !MH) return { x: 0, y: 0, z: 0, onDeck: false };
  for (let h = 3.0; h >= 0; h -= 0.5) {
    const w = screenToWorldAtZ(sx, sy, h);
    const tx = Math.floor(w.x),
      ty = Math.floor(w.y);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) continue;
    const dk = deckAt(tx, ty);
    if (dk && Math.abs(dk.z - h) < 0.25) {
      const underVis = vis && vis[ty * MW + tx] > 0;
      const partyUnder =
        party &&
        party.some(p => p.hp > 0 && (p.z || 0) < dk.z - 0.5 && Math.hypot(p.x - (tx + 0.5), p.y - (ty + 0.5)) < 1.8);
      if (!partyUnder && !underVis) return { x: w.x, y: w.y, z: dk.z, onDeck: true };
      if (!partyUnder && ctrl && (ctrl.z || 0) >= dk.z - 0.5) return { x: w.x, y: w.y, z: dk.z, onDeck: true };
    }
    const ez = elevAt(tx, ty);
    if (Math.abs(ez - h) < 0.25) return { x: w.x, y: w.y, z: ez, onDeck: false };
  }
  const fallbackZ = ctrl ? ctrl.z || 0 : 0;
  const w0 = screenToWorldAtZ(sx, sy, fallbackZ);
  return { x: w0.x, y: w0.y, z: fallbackZ, onDeck: false };
}

// ---------- line of sight, high-ground Fog of War, and flow-field pathing ----------
function losZ(ax, ay, az, bx, by, bz) {
  const d = Math.hypot(bx - ax, by - ay),
    n = Math.ceil(d / 0.25);
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const rx = ax + (bx - ax) * f,
      ry = ay + (by - ay) * f,
      rz = az + (bz - az) * f;
    const tx = Math.floor(rx),
      ty = Math.floor(ry);
    const ez = elevAt(tx, ty);
    const t = tileAt(tx, ty);
    if (opaqueT(t) && ez + (t === 2 ? treeTopAt(ty * MW + tx) : 1.0) > rz) return false;
    if (ez >= rz + 0.15) return false; // cliff wall higher than ray blocks low-ground LoS
  }
  return true;
}

function los(ax, ay, bx, by) {
  const az = elevAt(Math.floor(ax), Math.floor(ay)) + 0.85;
  const bz = elevAt(Math.floor(bx), Math.floor(by)) + 0.85;
  return losZ(ax, ay, az, bx, by, bz);
}

/**
 * What member m can see, in tiles: a circle all around them (near) and, for the member you control, a long cone the
 * way they look (ahead). Companions only add their circle, so where you look stays your job.
 * Night shrinks both; a torch widens the circle and, at night, gives back some of the cone. High ground sees further.
 */
function visionRange(m, nf = nightFactor()) {
  const V = D.vision,
    lt = light(m),
    mz = m.z || 0,
    far = tuneOf(m, 'reach') > 0 ? D.bard.reachSight : 0, // the trumpet
    // aiming a weapon with `aimView` also sees that much further ahead (half again, by day and by night)
    scope = m.aimTime !== null && m.aimTime !== undefined ? 1 + (weapon(m).aimView || 0) / V.ahead : 1;
  return {
    near: V.near + (V.nightNear - V.near) * nf + lt + Math.floor(mz) + far,
    ahead:
      m === ctrl
        ? (V.ahead + (V.nightAhead - V.ahead + (lt > 0 ? V.torchAhead : 0)) * nf + Math.floor(mz * 2.5) + far) * scope
        : 0,
    // how far fights start, all around (unchanged by facing)
    sense:
      Math.max(2, Math.round(V.sense * (1 - (lt > 0 ? 0.35 : 0.68) * nf) + lt * (1 + 0.7 * nf))) +
      Math.floor(mz * (nf > 0.05 && lt <= 0 ? 1.2 : 2.5)),
  };
}
// ---------- firelight ----------
// At night fire lights the ground round it: flames, fireballs, burning zones and bodies, and a short flash
// wherever fire bursts. Lit tiles can be seen and get a warm glow; walls block the light.
const fireFlashes = []; // {x, y, r, until}
const fireGlow = new Set(); // tiles lit by fire this frame
function fireFlash(x, y, r, dur) {
  fireFlashes.push({ x, y, r, until: time + dur });
  if (fireFlashes.length > 80) fireFlashes.shift();
}
/** One light for each 2x2 block of tiles that holds fire: the widest one there. */
function fireLights() {
  const lights = new Map();
  const add = (x, y, r) => {
    if (Math.abs(x - ctrl.x) > 30 || Math.abs(y - ctrl.y) > 30) return;
    const k = Math.floor(y / 2) * MW + Math.floor(x / 2),
      had = lights.get(k);
    if (!had || had.r < r) lights.set(k, { x, y, r });
  };
  for (const f of fireFlashes) if (f.until > time && f.until - time <= 1.5) add(f.x, f.y, f.r);
  for (const f of flames) add(f.x, f.y, 3);
  for (const f of forts) if (f.built && f.d.light) add(f.x, f.y, f.d.light);
  for (const p of projs) if (p.kind === 'fire' && p.life > 0) add(p.x, p.y, p.look >= 3 ? 9 : p.look >= 2 ? 6 : 4);
  for (const z of zones) if (z.kind === 'fire') for (const p of z.pts) add(p.x, p.y, 3);
  for (const z of spellZones) if (z.el === 'fire') add(z.x, z.y, z.r + 2);
  for (const list of [ents, party]) for (const e of list) if (e.hp > 0 && e.burn > 0) add(e.x, e.y, 2.5);
  return lights.values();
}
function lightByFire(nf) {
  fireGlow.clear();
  if (nf <= 0.05 || !ctrl) return;
  const lit = (x, y) => {
    const i = y * MW + x;
    vis[i] = seen[i] = 1;
    fireGlow.add(i);
  };
  for (const l of fireLights()) {
    const px = Math.floor(l.x),
      py = Math.floor(l.y),
      R = Math.ceil(l.r),
      eyeZ = elevAt(px, py) + 0.85;
    for (let y = Math.max(0, py - R); y <= Math.min(MH - 1, py + R); y++)
      for (let x = Math.max(0, px - R); x <= Math.min(MW - 1, px + R); x++) {
        if ((x - px) ** 2 + (y - py) ** 2 > l.r * l.r || fireGlow.has(y * MW + x)) continue;
        const s = opaqueT(tileAt(x, y)),
          cx = x + 0.5,
          cy = y + 0.5;
        const tx = s ? cx + Math.sign(l.x - cx) * 0.45 : cx,
          ty = s ? cy + Math.sign(l.y - cy) * 0.45 : cy;
        if (losZ(l.x, l.y, eyeZ, tx, ty, elevAt(x, y) + 0.55)) lit(x, y);
      }
  }
  // tiles that are themselves on fire glow too (they are revealed below)
  for (const f of fireTiles.values()) if (seen[f.y * MW + f.x]) lit(f.x, f.y);
}
function markVisDirty() {
  visDirty = 1;
}
function partyVisChanged() {
  for (const m of party) {
    if (m.hp <= 0) continue;
    const lx = m.look ?? m.face;
    if (Math.hypot(m.x - (m._visX ?? m.x - 1), m.y - (m._visY ?? m.y - 1)) > 0.05) return true;
    if (Math.abs(lx - (m._visL ?? lx - 1)) > 0.025) return true;
  }
  return false;
}
function snapshotPartyVis() {
  for (const m of party) {
    m._visX = m.x;
    m._visY = m.y;
    m._visL = m.look ?? m.face;
  }
}
function computeVis() {
  vis.fill(0);
  sense.fill(0);
  const nf = nightFactor(),
    cosHalf = Math.cos((D.vision.coneDegrees * Math.PI) / 360);
  for (const m of party) {
    const r = visionRange(m, nf),
      short = rule('sight') || 1;
    r.near *= short;
    r.ahead *= short;
    const near2 = r.near * r.near,
      ahead2 = r.ahead * r.ahead,
      sense2 = r.sense * r.sense,
      R = Math.ceil(Math.max(r.near, r.ahead, r.sense)),
      look = m.look ?? m.face,
      lx = Math.cos(look),
      ly = Math.sin(look),
      eyeZ = (m.z || 0) + 0.85,
      px = Math.floor(m.x),
      py = Math.floor(m.y);
    for (let y = Math.max(0, py - R); y <= Math.min(MH - 1, py + R); y++)
      for (let x = Math.max(0, px - R); x <= Math.min(MW - 1, px + R); x++) {
        const i = y * MW + x,
          dx = x - px,
          dy = y - py,
          d2 = dx * dx + dy * dy;
        const see = !vis[i] && (d2 <= near2 || (d2 <= ahead2 && dx * lx + dy * ly >= cosHalf * Math.sqrt(d2)));
        const feel = !sense[i] && d2 <= sense2;
        if (!see && !feel) continue;
        const s = opaqueT(tileAt(x, y)),
          cx = x + 0.5,
          cy = y + 0.5;
        const tx = s ? cx + Math.sign(m.x - cx) * 0.45 : cx,
          ty = s ? cy + Math.sign(m.y - cy) * 0.45 : cy;
        if (!losZ(m.x, m.y, eyeZ, tx, ty, elevAt(x, y) + 0.55)) continue;
        if (feel) sense[i] = 1;
        if (see) {
          vis[i] = 1;
          seen[i] = 1;
        }
      }
  }
  commandLight();
  lightByFire(nf);
  // Active forest fires cast a local glow scaled by intensity through Fog of War
  if (fireTiles && fireTiles.size) {
    for (const f of fireTiles.values()) {
      const r = (FIRE_LEVELS[fireIntensityOf(f)] || FIRE_LEVELS.med).fowR;
      const r2 = r * r;
      for (let yy = f.y - r; yy <= f.y + r; yy++)
        for (let xx = f.x - r; xx <= f.x + r; xx++) {
          if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
          if ((xx - f.x) ** 2 + (yy - f.y) ** 2 > r2) continue;
          const idx = yy * MW + xx;
          if (seen[idx]) vis[idx] = sense[idx] = 1;
        }
    }
  }
}

// Flow fields. One search from the party serves every enemy, so a thousand zombies cost the same as one.
// Respects 0.5-step elevation transitions (cliffs > 0.55 block flow unless connected by a bridge deck).
function flowEdgeOk(cx, cy, nx, ny) {
  if (solid(nx, ny)) return false;
  const ce = elevAt(cx, cy),
    ne = elevAt(nx, ny);
  if (Math.abs(ne - ce) <= 0.55) return true;
  const cd = deckAt(cx, cy),
    nd = deckAt(nx, ny);
  if (cd && Math.abs(ne - cd.z) <= 0.55) return true;
  if (nd && Math.abs(nd.z - ce) <= 0.55) return true;
  if (cd && nd && Math.abs(nd.z - cd.z) <= 0.55) return true;
  return false;
}
/** Can a body walk the straight line from (x0, y0) to (x1, y1)? The last tile may hold what it is walking to. */
function straightWay(x0, y0, x1, y1) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2),
    ex = Math.floor(x1),
    ey = Math.floor(y1);
  let tx = Math.floor(x0),
    ty = Math.floor(y0);
  for (let k = 1; k <= n; k++) {
    const nx = Math.floor(x0 + ((x1 - x0) * k) / n),
      ny = Math.floor(y0 + ((y1 - y0) * k) / n);
    if (nx === tx && ny === ty) continue;
    if (nx === ex && ny === ey) return true;
    if (!flowEdgeOk(tx, ty, nx, ny) || openDeep(nx, ny)) return false;
    if (walkShy.has(ny * MW + nx) || ropeBars.has(ty * MW + tx)) return false; // a piece on planks, or a bridge's rope
    tx = nx;
    ty = ny;
  }
  return true;
}
// The search is split over frames: a full one takes several ms, and doing two of them in one frame four times a second
// was a steady stutter. It runs a fixed number of steps per frame (never a time budget, so seeded runs replay exactly)
// into back buffers, which replace the live field only when it is complete. Only tiles the last search wrote are reset,
// because on the 474x290 village a 60-tile search touches a few percent of the map.
const FLOW_STEPS = 2000; // tiles settled per frame and field
function makeFlow() {
  return {
    live: null,
    spare: null,
    dist: null,
    list: null,
    exits: null, // flowExits() of the tiles this search has asked about, plus 256; the search asks two or three times
    n: 0,
    heapI: null,
    heapD: null,
    hn: 0,
    at: -1,
    enemy: false,
    cap: 0,
  };
}
const FLOW_E = makeFlow(), // toward the party, for enemies
  FLOW_P = makeFlow(); // toward the controlled member, for companions
/** Begin a search toward sources. F.at: -1 idle, 0 searching, 1+ filling in the directions. */
function flowStart(F, sources, enemy, cap) {
  const N = MW * MH;
  if (!F.dist || F.dist.length !== N) {
    F.dist = new Float32Array(N).fill(1e9);
    F.list = new Int32Array(N);
    F.exits = new Uint16Array(N);
    F.n = 0;
    F.heapI = new Int32Array(4096);
    F.heapD = new Float32Array(4096);
    F.spare = null;
  }
  for (let k = 0; k < F.n; k++) F.dist[F.list[k]] = 1e9;
  F.exits.fill(0);
  F.n = F.hn = 0;
  F.at = 0;
  F.enemy = enemy;
  F.cap = cap;
  for (const s of sources) {
    const i = Math.floor(s.y) * MW + Math.floor(s.x);
    if (i >= 0 && i < N && F.dist[i] > 0) {
      if (F.dist[i] >= 1e9) F.list[F.n++] = i;
      F.dist[i] = 0;
      flowPush(F, i, 0);
    }
  }
}
function flowPush(F, i, d) {
  let k = F.hn++;
  if (k >= F.heapI.length) {
    const hi = new Int32Array(k * 2),
      hd = new Float32Array(k * 2);
    hi.set(F.heapI);
    hd.set(F.heapD);
    F.heapI = hi;
    F.heapD = hd;
  }
  const I = F.heapI,
    H = F.heapD;
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (H[p] <= d) break;
    I[k] = I[p];
    H[k] = H[p];
    k = p;
  }
  I[k] = i;
  H[k] = d;
}
function flowPop(F) {
  const I = F.heapI,
    H = F.heapD,
    top = I[0],
    n = --F.hn,
    i = I[n],
    d = H[n];
  let k = 0;
  for (;;) {
    let m = k * 2 + 1;
    if (m >= n) break;
    if (m + 1 < n && H[m + 1] < H[m]) m++;
    if (H[m] >= d) break;
    I[k] = I[m];
    H[k] = H[m];
    k = m;
  }
  I[k] = i;
  H[k] = d;
  return top;
}
function fortPathCost(f, enemy) {
  if (!enemy) return f.d.blocksParty ? (hopFort(f) ? HOP.cost : 30) : 0;
  return Math.max(BU.pathCostMin || 0, (f.hp / (f.grade || 1)) * BU.pathCostPerHp);
}
function fortStandsAt(i) {
  const L = fortCells[i];
  if (!L) return null;
  return L.find(fortStands) || null;
}
function flowCost(i, enemy) {
  // wading is slow, so paths prefer a bridge or the bank when that is quicker
  let c = map[i] === 11 && !deckAt(i % MW, (i / MW) | 0) ? (deepTile(i) ? 30 : 1 / D.water.speedMultiplier) : 1;
  if (ropeRim.has(i) || walkShy.has(i)) c += 20; // past the rope: a body can't reach the middle of it from the planks
  const L = fortCells[i];
  if (L && !enemy)
    for (const f of L) {
      if (!fortStands(f)) continue;
      if (f.d.blocksParty) c += hopFort(f) ? HOP.cost : 30;
    }
  return c;
}
/** Extra cost of the step from tile a to its neighbour b (k: the way from b to a) because of what is built there. */
function flowFortCost(a, b, k, enemy) {
  let c = 0;
  const onA = fortStandsAt(a),
    onB = fortStandsAt(b),
    B = fortCells[b],
    up = fortRise(b) - fortRise(a);
  // Breaching is paid once when stepping onto blocking fort from open ground, not on every tile along a wall.
  if (enemy && onB && !onA) c += fortPathCost(onB, true);
  // nobody climbs the side of a platform. Enemies break it, companions go round by the steps
  if (up > 0.55 && B) c += enemy ? fortPathCost(B[0], true) : Infinity;
  if (k > 3) {
    // between two pieces that meet at this corner, or round the end of one
    const p = fortCells[b + OX8[k]],
      q = fortCells[b + OY8[k] * MW],
      cp =
        p && fortStands(p[0])
          ? enemy
            ? !onA && !onB
              ? fortPathCost(p[0], true)
              : 0
            : hopFort(p[0])
              ? HOP.cost
              : 30
          : 0,
      cq =
        q && fortStands(q[0])
          ? enemy
            ? !onA && !onB
              ? fortPathCost(q[0], true)
              : 0
            : hopFort(q[0])
              ? HOP.cost
              : 30
          : 0;
    c += cp && cq ? Math.min(cp, cq) : cp || cq ? (enemy ? 0 : 1) : 0;
  }
  return c;
}
/** Which of the 8 neighbours tile (cx, cy) can step to, as a bit mask (no corner cutting). */
function flowExits(cx, cy) {
  let m = 0;
  for (let k = 0; k < 4; k++) if (flowEdgeOk(cx, cy, cx + OX8[k], cy + OY8[k])) m |= 1 << k;
  // diagonals need both sides open: 4 = (1,1), 5 = (1,-1), 6 = (-1,1), 7 = (-1,-1)
  for (let k = 4; k < 8; k++)
    if (
      m & (OX8[k] > 0 ? 1 : 2) &&
      m & (OY8[k] > 0 ? 4 : 8) &&
      flowEdgeOk(cx, cy, cx + OX8[k], cy + OY8[k]) &&
      // nor round a corner of deep water, where shunsDeep would hold a walker still
      !openDeep(cx + OX8[k], cy) &&
      !openDeep(cx, cy + OY8[k]) &&
      // nor round the end of a piece standing on planks: its tile is open, and a body cutting the corner lands in it
      !walkShy.has(cy * MW + cx + OX8[k]) &&
      !walkShy.has((cy + OY8[k]) * MW + cx)
    )
      m |= 1 << k;
  return m;
}
/** Run up to steps tiles of the search. Returns the finished direction field once, then goes idle; null until then. */
function flowRun(F, steps) {
  if (F.at < 0) return null;
  const dist = F.dist,
    list = F.list;
  if (F.at === 0) {
    while (F.hn > 0) {
      if (steps <= 0) return null;
      const d0 = F.heapD[0],
        c = flowPop(F);
      if (d0 > dist[c] || d0 > F.cap) continue;
      steps--;
      const cx = c % MW,
        cy = (c / MW) | 0,
        ex = F.exits[c] || (F.exits[c] = 256 | flowExits(cx, cy));
      for (let k = 0; k < 8; k++) {
        if (!(ex & (1 << k))) continue;
        const ni = c + OY8[k] * MW + OX8[k];
        if (ropeBars.get(ni) & (1 << OPP8[k])) continue; // walkers go from ni to c
        const extra = forts.length ? flowFortCost(ni, c, k, F.enemy) : 0,
          nd = Math.fround(d0 + extra + flowCost(ni, F.enemy) * (k > 3 ? 1.414 : 1));
        if (nd < dist[ni]) {
          if (dist[ni] >= 1e9) list[F.n++] = ni;
          dist[ni] = nd;
          flowPush(F, ni, nd);
        }
      }
    }
    F.at = 1;
    if (!F.spare) F.spare = { next: new Int32Array(MW * MH).fill(-1), list: new Int32Array(0) };
    for (let k = 0; k < F.spare.list.length; k++) F.spare.next[F.spare.list[k]] = -1;
  }
  // each tile points at its cheapest neighbour
  const next = F.spare.next;
  for (; F.at <= F.n; F.at++) {
    if (steps-- <= 0) return null;
    const i = list[F.at - 1],
      ex = F.exits[i] || (F.exits[i] = 256 | flowExits(i % MW, (i / MW) | 0));
    let best = -1,
      bv = dist[i];
    for (let k = 0; k < 8; k++) {
      if (!(ex & (1 << k)) || ropeBars.get(i) & (1 << k)) continue;
      const ni = i + OY8[k] * MW + OX8[k];
      if (dist[ni] >= bv) continue;
      const v = dist[ni] + (forts.length ? flowFortCost(i, ni, OPP8[k], F.enemy) : 0);
      if (v < bv) {
        bv = v;
        best = ni;
      }
    }
    next[i] = best;
  }
  F.at = -1;
  const done = F.spare;
  done.list = list.slice(0, F.n);
  F.spare = F.live && F.live.next.length === next.length ? F.live : null;
  F.live = done;
  return done.next;
}
/** Forget both fields (new map): the next update searches from scratch, in one go. */
function resetFlow() {
  for (const F of [FLOW_E, FLOW_P]) Object.assign(F, makeFlow());
}
/** Ask for a field refresh soon without restarting every tile mid-frame (gates, one-tile barricades). */
function queueFlowRebuild() {
  const min = wavesMode() && WV.flowRebuildMin != null ? WV.flowRebuildMin : 0;
  flowT = Math.min(flowT, min);
}
function flowEnemyDist(x, y) {
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || !FLOW_E.dist) return 1e9;
  return FLOW_E.dist[ty * MW + tx];
}
/** Fort pieces on the enemy flow path from (x, y), up to maxSteps tiles. */
function flowFortsOnPath(x, y, maxSteps = 28) {
  const out = [],
    seen = new Set();
  let tx = Math.floor(x),
    ty = Math.floor(y);
  for (let s = 0; s < maxSteps; s++) {
    const i = ty * MW + tx;
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || i < 0) break;
    const L = fortCells[i];
    if (L)
      for (const f of L)
        if (f.built && !f.d.floor && !seen.has(f)) {
          seen.add(f);
          out.push(f);
        }
    const n = nextE[i];
    if (n < 0 || seen.has('t' + n)) break;
    seen.add('t' + i);
    tx = n % MW;
    ty = (n / MW) | 0;
  }
  return out;
}
function refreshEnemyFlowNow() {
  flowStart(FLOW_E, party, true, wavesMode() ? 1e9 : 60);
  while (FLOW_E.at >= 0) flowRun(FLOW_E, 5000);
  if (FLOW_E.live?.next?.length) nextE = FLOW_E.live.next;
}
/** Keep both fields fresh. Without enemies nobody reads theirs, and a lone player has no companion to lead. */
function updateFlow(dt) {
  const W = wavesMode();
  flowT -= dt;
  const due = flowT <= 0;
  if (due) flowT = W && WV.flowRebuildSeconds != null ? WV.flowRebuildSeconds : W ? 0.35 : 0.25;
  if (!ents.length) FLOW_E.live = null;
  else if (!FLOW_E.live || FLOW_E.at >= 0 || due) {
    if (FLOW_E.at < 0) flowStart(FLOW_E, party, true, W ? 1e9 : 60);
    const f = flowRun(FLOW_E, FLOW_E.live ? FLOW_STEPS : Infinity);
    if (f) nextE = f;
  }
  if (party.length < 2) FLOW_P.live = null;
  else if (!FLOW_P.live || FLOW_P.at >= 0 || due) {
    if (FLOW_P.at < 0) flowStart(FLOW_P, [ctrl], false, 60);
    const f = flowRun(FLOW_P, FLOW_P.live ? FLOW_STEPS : Infinity);
    if (f) nextP = f;
  }
}
/**
 * Where to go from tile (tx, ty), which a piece standing on planks or a bridge's rope divides. The tile's own way n is
 * for a body at its middle and can lead through the piece or the rope from here, where it would press on for ever. Then
 * the body makes for the tile beside it that is nearest the target and that it can walk straight to, or n with none.
 */
function wayRound(o, tx, ty, next, n) {
  const z = o.z || 0,
    open = i => {
      const dx = ((i % MW) + 0.5 - o.x) / 5,
        dy = (((i / MW) | 0) + 0.5 - o.y) / 5;
      for (let k = 0, x = o.x, y = o.y; k < 5; k++, x += dx, y += dy)
        if (ropeStops(o, x, y, x + dx, y + dy) || collides(x + dx, y + dy, o.r, z)) return false;
      return true;
    };
  if (n >= 0 && open(n)) return n;
  const D = next === nextE ? FLOW_E.dist : FLOW_P.dist,
    ex = flowExits(tx, ty);
  let best = 1e9,
    to = n;
  for (let k = 0; k < 8; k++) {
    if (!(ex & (1 << k))) continue;
    const i = (ty + OY8[k]) * MW + tx + OX8[k];
    if (next[i] < 0 || D[i] >= best || !open(i)) continue;
    best = D[i];
    to = i;
  }
  return to;
}
const OX8 = [1, -1, 0, 0, 1, 1, -1, -1],
  OY8 = [0, 0, 1, -1, 1, -1, 1, -1],
  OPP8 = [1, 0, 3, 2, 7, 6, 5, 4]; // the way back
function stepFlow(o, next, sp) {
  const tx = Math.floor(o.x),
    ty = Math.floor(o.y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  let n = next[ty * MW + tx];
  // A building's outline can end partway into its last tile, which has no way of its own: a body in that strip goes to
  // the nearest open tile. Heading straight for the target instead would press it against the wall until it crumbled.
  if (n < 0 && solidT(map[ty * MW + tx])) {
    let best = 1e9;
    for (let k = 0; k < 8; k++) {
      const x = tx + OX8[k],
        y = ty + OY8[k];
      if (x < 0 || y < 0 || x >= MW || y >= MH || next[y * MW + x] < 0) continue;
      const d = Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y);
      if (d < best) {
        best = d;
        n = y * MW + x;
      }
    }
  } else if (walkShy.has(ty * MW + tx) || ropeRim.has(ty * MW + tx)) n = wayRound(o, tx, ty, next, n);
  if (n < 0) return false;
  const a = Math.atan2(((n / MW) | 0) + 0.5 - o.y, (n % MW) + 0.5 - o.x);
  o.face = a;
  moveBody(o, Math.cos(a) * sp, Math.sin(a) * sp);
  return n;
}

// ---------- unified 3D elevation-aware projectile aiming & swept collision ----------
// Shots fly in true 3D from the shooter's launch height to a point PROJECTILE_TARGET_Z_OFFSET above the floor the
// cursor (or target) is on, so a shot from downstairs climbs over the stairs to an upstairs cursor and vice versa.
const PROJECTILE_TARGET_Z_OFFSET = PROJ.targetZOffset ?? 0.5;
const PROJECTILE_LAUNCH_Z = PROJ.launchZ ?? 0.55;
const PROJECTILE_CLEAR_Z = PROJ.clearZ ?? 0.3;
const PROJECTILE_SUBSTEP = 0.2; // kept for compatibility; straight shots use exact continuous sweeps

const PROJ_DEBUG = {
  on: typeof location !== 'undefined' && new URLSearchParams(location.search).has('projdebug'),
  traces: [],
  maxTraces: 80,
  ttl: 6,
};

function projDebugRecord(p, x0, y0, z0, x1, y1, z1, extra) {
  if (!PROJ_DEBUG.on && !(extra && extra.force)) return;
  const id = (p && p.id) || 0;
  let tr = id ? PROJ_DEBUG.traces.find(t => t.id === id) : null;
  if (!tr) {
    tr = {
      id,
      team: (p && p.team) || 'party',
      kind: (p && p.kind) || 'arrow',
      pts: [[x0, y0, z0]],
      slips: [],
      stop: null,
      ttl: PROJ_DEBUG.ttl,
    };
    PROJ_DEBUG.traces.push(tr);
    if (PROJ_DEBUG.traces.length > PROJ_DEBUG.maxTraces) PROJ_DEBUG.traces.shift();
  }
  tr.ttl = PROJ_DEBUG.ttl;
  if (extra && extra.slip) {
    tr.slips.push([extra.slip.fromX, extra.slip.fromY, extra.slip.toX, extra.slip.toY, extra.slip.z]);
    tr.pts.push([extra.slip.toX, extra.slip.toY, extra.slip.z]);
  }
  const last = tr.pts[tr.pts.length - 1];
  if (!last || Math.hypot(x1 - last[0], y1 - last[1]) > 0.01 || Math.abs(z1 - last[2]) > 0.01) {
    tr.pts.push([x1, y1, z1]);
  }
  if (extra && extra.stop) tr.stop = extra.stop;
}

function projDebugTick(dt) {
  if (!PROJ_DEBUG.traces.length) return;
  for (let i = PROJ_DEBUG.traces.length - 1; i >= 0; i--) {
    PROJ_DEBUG.traces[i].ttl -= dt;
    if (PROJ_DEBUG.traces[i].ttl <= 0) PROJ_DEBUG.traces.splice(i, 1);
  }
}

/** Small radius used for wall/prop collision, separate from the forgiving enemy hit radius. */
function projectileWorldRadius(p) {
  return p && p.worldR != null ? p.worldR : (PROJ.worldRadius ?? 0.04);
}

/** Forgiving radius used when testing hits against enemies/targets. */
function projectileEnemyRadius(p) {
  if (p && p.hitR != null) return p.hitR;
  const mapR = /** @type {Record<string, number>} */ (PROJ.enemyHitRadius || {});
  const key = p && p.team === 'enemy' ? 'enemy' : (p && p.kind) || 'default';
  const defR = mapR[key] ?? mapR.default ?? 0.22;
  return Math.max(p && p.r != null ? p.r : 0, defR);
}

/** Does tile id `t` block projectiles according to data/defaults.json (`projectiles.blockingTiles`)? */
function projectileTileBlocks(t) {
  return Array.isArray(PROJ.blockingTiles) ? PROJ.blockingTiles.includes(t) : t === 1 || t === 2 || t === 7 || t === 8;
}

/** Trunk base radius of a tree on tile (tx, ty), matching its rendered trunk width rather than the full 1x1 tile. */
function projectileTreeTrunkRadius(tx, ty) {
  const kind = typeof treeKindAt === 'function' ? treeKindAt(ty * MW + tx) : null;
  if (kind && kind.trunkWidth > 0) return clamp(kind.trunkWidth * 0.5, 0.1, 0.26);
  return PROJ.defaultTreeTrunkRadius ?? 0.18;
}

/** Transform a local prefab base shape into world coordinates honoring prefab rotation (0..3). */
function transformPrefabLocalBox(inst, x0, y0, x1, y1) {
  const def = PREFABS && PREFABS[inst.id];
  const w = (def && def.w) || inst.w || 1;
  const d = (def && def.d) || inst.d || 1;
  const bw = x1 - x0;
  const bd = y1 - y0;
  let bx = x0,
    by = y0,
    rw = bw,
    rd = bd;
  const r = (((inst.rot || 0) % 4) + 4) % 4;
  if (r === 1) {
    bx = d - y0 - bd;
    by = x0;
    rw = bd;
    rd = bw;
  } else if (r === 2) {
    bx = w - x0 - bw;
    by = d - y0 - bd;
  } else if (r === 3) {
    bx = y0;
    by = w - x0 - bw;
    rw = bd;
    rd = bw;
  }
  return { x0: inst.x + bx, y0: inst.y + by, x1: inst.x + bx + rw, y1: inst.y + by + rd };
}

function transformPrefabLocalPoint(inst, px, py) {
  const def = PREFABS && PREFABS[inst.id];
  const w = (def && def.w) || inst.w || 1;
  const d = (def && def.d) || inst.d || 1;
  const r = (((inst.rot || 0) % 4) + 4) % 4;
  let rx = px,
    ry = py;
  if (r === 1) {
    rx = d - py;
    ry = px;
  } else if (r === 2) {
    rx = w - px;
    ry = d - py;
  } else if (r === 3) {
    rx = py;
    ry = w - px;
  }
  return { x: inst.x + rx, y: inst.y + ry };
}

/**
 * Collect projectile-blocking shapes touching tile (tx, ty).
 * When `opts.includePassThrough` is true (debug view), low non-blocking props/tiles are also emitted with `passThrough: true`.
 */
function projectileBlockerShapesInTile(tx, ty, opts = {}) {
  const out = [];
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return out;
  const i = ty * MW + tx;
  const t = tileAt(tx, ty);
  const ez = elevAt(tx, ty);
  const p = opts.proj || null;
  const nonBlock = PROJ.nonBlockingPrefabs || [];
  const tallBases = PROJ.tallPropBase || {};
  const lowMax = PROJ.lowPropMaxHeight ?? 1.05;
  const baseMaxZ = PROJ.baseSliceMaxZ ?? 0.4;

  // Tile walls, keep walls, gate towers, and tree trunk bases
  if (projectileTileBlocks(t)) {
    if (t === 2) {
      out.push({
        kind: 'tree',
        shape: 'circle',
        cx: tx + 0.5,
        cy: ty + 0.5,
        r: projectileTreeTrunkRadius(tx, ty),
        z0: ez,
        z1: solidTopZ(tx, ty),
        tx,
        ty,
        ref: 't:' + i,
      });
    } else {
      out.push({
        kind: 'wall',
        shape: 'aabb',
        x0: tx,
        y0: ty,
        x1: tx + 1,
        y1: ty + 1,
        z0: ez,
        z1: solidTopZ(tx, ty),
        tx,
        ty,
        ref: 'w:' + i,
      });
    }
  } else if (opts.includePassThrough && (t === 6 || t === 11 || t === 12 || t === 13 || t === 17)) {
    out.push({
      kind: 'low',
      passThrough: true,
      shape: 'aabb',
      x0: tx + 0.08,
      y0: ty + 0.08,
      x1: tx + 0.92,
      y1: ty + 0.92,
      z0: ez,
      z1: ez + 0.5,
      tx,
      ty,
      ref: 'lowt:' + i,
    });
  }

  // Elevated terrain (cliffs) & bridge decks
  if (ez > 0) {
    out.push({
      kind: 'cliff',
      shape: 'aabb',
      x0: tx,
      y0: ty,
      x1: tx + 1,
      y1: ty + 1,
      z0: -10,
      z1: ez,
      tx,
      ty,
      ref: 'c:' + i,
    });
  }
  const dk = deckAt(tx, ty);
  if (dk) {
    out.push({
      kind: 'cliff',
      shape: 'aabb',
      x0: tx,
      y0: ty,
      x1: tx + 1,
      y1: ty + 1,
      z0: dk.z - 0.22,
      z1: dk.z,
      tx,
      ty,
      isDeck: true,
      ref: 'd:' + i,
    });
  }

  // Prefabs & standing structures
  const boxes = prefabSolidCells && prefabSolidCells[i];
  if (boxes) {
    for (const b of boxes) {
      if (b.owner) {
        const own = b.owner;
        const isLow = own.low || own.state === 'ruin' || b.z1 - b.z0 <= lowMax || (own.id && nonBlock.includes(own.id));
        if (isLow) {
          if (opts.includePassThrough)
            out.push({
              kind: 'low',
              passThrough: true,
              shape: b.edges ? 'poly' : 'aabb',
              x0: b.x0,
              y0: b.y0,
              x1: b.x1,
              y1: b.y1,
              edges: b.edges,
              z0: b.z0,
              z1: b.z1,
              ref: b,
            });
          continue;
        }
        out.push({
          kind: 'prefab',
          shape: b.edges ? 'poly' : 'aabb',
          x0: b.x0,
          y0: b.y0,
          x1: b.x1,
          y1: b.y1,
          edges: b.edges,
          z0: b.z0,
          z1: b.z1,
          ref: b,
        });
      } else if (b.inst) {
        const pid = b.prefabId || b.inst.id;
        if (nonBlock.includes(pid)) {
          if (opts.includePassThrough)
            out.push({
              kind: 'low',
              passThrough: true,
              shape: 'aabb',
              x0: b.x0,
              y0: b.y0,
              x1: b.x1,
              y1: b.y1,
              z0: b.z0,
              z1: b.z1,
              ref: b,
            });
          continue;
        }
        const tb = tallBases[pid];
        if (tb) {
          const z0 = b.inst.z || 0;
          if (tb.kind === 'circle') {
            const c = transformPrefabLocalPoint(b.inst, tb.cx, tb.cy);
            out.push({
              kind: 'prefab',
              shape: 'circle',
              cx: c.x,
              cy: c.y,
              r: tb.r,
              z0,
              z1: z0 + tb.h,
              prefabId: pid,
              ref: b.inst,
            });
          } else if (tb.kind === 'box') {
            const wb = transformPrefabLocalBox(b.inst, tb.x0, tb.y0, tb.x1, tb.y1);
            out.push({
              kind: 'prefab',
              shape: 'aabb',
              x0: wb.x0,
              y0: wb.y0,
              x1: wb.x1,
              y1: wb.y1,
              z0,
              z1: z0 + tb.h,
              prefabId: pid,
              ref: b.inst,
            });
          } else if (tb.kind === 'boxes' && Array.isArray(tb.boxes)) {
            tb.boxes.forEach((sb, bi) => {
              const wb = transformPrefabLocalBox(b.inst, sb.x0, sb.y0, sb.x1, sb.y1);
              out.push({
                kind: 'prefab',
                shape: 'aabb',
                x0: wb.x0,
                y0: wb.y0,
                x1: wb.x1,
                y1: wb.y1,
                z0,
                z1: z0 + sb.h,
                prefabId: pid,
                ref: b.inst.id + '@' + b.inst.x + ',' + b.inst.y + '#' + bi,
              });
            });
          }
          continue;
        }
        const maxH = b.maxH != null ? b.maxH : b.z1 - (b.baseZ || 0);
        if (maxH <= lowMax) {
          if (opts.includePassThrough)
            out.push({
              kind: 'low',
              passThrough: true,
              shape: 'aabb',
              x0: b.x0,
              y0: b.y0,
              x1: b.x1,
              y1: b.y1,
              z0: b.z0,
              z1: b.z1,
              ref: b,
            });
          continue;
        }
        if (b.z0 <= (b.baseZ || 0) + baseMaxZ) {
          out.push({
            kind: 'prefab',
            shape: 'aabb',
            x0: b.x0,
            y0: b.y0,
            x1: b.x1,
            y1: b.y1,
            z0: b.z0,
            z1: Math.max(b.z1, (b.baseZ || 0) + maxH),
            prefabId: pid,
            ref: b,
          });
        }
      } else if (b.z1 - b.z0 > lowMax) {
        out.push({
          kind: 'prefab',
          shape: b.edges ? 'poly' : 'aabb',
          x0: b.x0,
          y0: b.y0,
          x1: b.x1,
          y1: b.y1,
          edges: b.edges,
          z0: b.z0,
          z1: b.z1,
          ref: b,
        });
      }
    }
  }

  // Built fortifications that block shots
  const fl = typeof fortCells !== 'undefined' && fortCells[i];
  if (fl && !opts.ignoreForts) {
    for (const f of fl) {
      // a Divine Barrier stops the enemy's shots, high or low, and lets the party's through
      if (f.kind === 'barrier' && (!p || p.team !== 'enemy')) continue;
      if (!f.built || !f.d.blocksShots) {
        if (opts.includePassThrough && f.built && !f.d.floor)
          out.push({
            kind: 'low',
            passThrough: true,
            shape: 'capsule',
            fx: f.x,
            fy: f.y,
            arms: f.arms,
            r: (f.d.thickness || 0.3) * 0.5,
            z0: fortBase(f),
            z1: fortBase(f) + 0.8,
            fort: f,
            ref: f,
          });
        continue;
      }
      const wall = f.kind === 'barrier';
      if (!wall && p && (p.kind === 'ballista' || p.over || shotOver(p, f))) continue;
      out.push({
        kind: 'fort',
        shape: 'capsule',
        fx: f.x,
        fy: f.y,
        arms: f.arms,
        r: (f.d.thickness || 0.3) * 0.5,
        z0: fortBase(f),
        z1: fortBase(f) + (wall ? 1.9 : 1.3),
        fort: f,
        ref: f,
      });
    }
  }

  return out;
}

/** Exact 3D slab sweep of segment (x0,y0,z0)->(x1,y1,z1) against expanded AABB. */
function sweepSegAABB(x0, y0, z0, x1, y1, z1, bx0, by0, bx1, by1, bz0, bz1, r, rZ) {
  const minX = bx0 - r,
    maxX = bx1 + r,
    minY = by0 - r,
    maxY = by1 + r,
    minZ = bz0 - rZ,
    maxZ = bz1 + rZ;
  const dx = x1 - x0,
    dy = y1 - y0,
    dz = z1 - z0;
  let t0 = 0,
    t1 = 1,
    nx = 0,
    ny = 0,
    nz = 0;

  if (Math.abs(dx) < 1e-9) {
    if (x0 < minX || x0 > maxX) return null;
  } else {
    let a = (minX - x0) / dx,
      b = (maxX - x0) / dx,
      snx = -1;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
      snx = 1;
    }
    if (a > t0) {
      t0 = a;
      nx = snx;
      ny = 0;
      nz = 0;
    }
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }

  if (Math.abs(dy) < 1e-9) {
    if (y0 < minY || y0 > maxY) return null;
  } else {
    let a = (minY - y0) / dy,
      b = (maxY - y0) / dy,
      sny = -1;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
      sny = 1;
    }
    if (a > t0) {
      t0 = a;
      nx = 0;
      ny = sny;
      nz = 0;
    }
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }

  if (Math.abs(dz) < 1e-9) {
    if (z0 < minZ || z0 > maxZ) return null;
  } else {
    let a = (minZ - z0) / dz,
      b = (maxZ - z0) / dz,
      snz = -1;
    if (a > b) {
      const tmp = a;
      a = b;
      b = tmp;
      snz = 1;
    }
    if (a > t0) {
      t0 = a;
      nx = 0;
      ny = 0;
      nz = snz;
    }
    t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }

  if (t0 === 0 && nx === 0 && ny === 0 && nz === 0) {
    const dl = x0 - minX,
      dr = maxX - x0,
      dt = y0 - minY,
      db = maxY - y0;
    const m = Math.min(dl, dr, dt, db);
    if (m === dl) nx = -1;
    else if (m === dr) nx = 1;
    else if (m === dt) ny = -1;
    else ny = 1;
  }
  return { t: t0, nx, ny, nz };
}

/** Exact sweep of segment against a vertical cylinder in XY and [bz0-rZ, bz1+rZ] in Z. */
function sweepSegCircle(x0, y0, z0, x1, y1, z1, cx, cy, cr, bz0, bz1, r, rZ) {
  const rad = cr + r;
  const dx = x1 - x0,
    dy = y1 - y0,
    dz = z1 - z0;
  const fx = x0 - cx,
    fy = y0 - cy;
  let ct0 = 0,
    ct1 = 1;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) {
    if (fx * fx + fy * fy > rad * rad) return null;
  } else {
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - rad * rad;
    if (c > 0) {
      const disc = b * b - 4 * a * c;
      if (disc < 0) return null;
      const sq = Math.sqrt(disc);
      ct0 = (-b - sq) / (2 * a);
      ct1 = (-b + sq) / (2 * a);
      if (ct1 < 0 || ct0 > 1) return null;
      ct0 = Math.max(0, ct0);
      ct1 = Math.min(1, ct1);
    } else {
      const disc = Math.max(0, b * b - 4 * a * c);
      ct0 = 0;
      ct1 = Math.min(1, (-b + Math.sqrt(disc)) / (2 * a));
    }
  }
  const minZ = bz0 - rZ,
    maxZ = bz1 + rZ;
  let zt0 = 0,
    zt1 = 1;
  if (Math.abs(dz) < 1e-9) {
    if (z0 < minZ || z0 > maxZ) return null;
  } else {
    let za = (minZ - z0) / dz,
      zb = (maxZ - z0) / dz;
    if (za > zb) {
      const tmp = za;
      za = zb;
      zb = tmp;
    }
    zt0 = Math.max(0, za);
    zt1 = Math.min(1, zb);
  }
  const t0 = Math.max(ct0, zt0),
    t1 = Math.min(ct1, zt1);
  if (t0 > t1) return null;
  const hx = x0 + dx * t0 - cx,
    hy = y0 + dy * t0 - cy,
    hl = Math.hypot(hx, hy) || 1;
  return { t: t0, nx: hx / hl, ny: hy / hl, nz: 0 };
}

/** Exact Cyrus-Beck sweep against a convex polygon defined by outward unit-normal `edges` from polyEdges(). */
function sweepSegPoly(x0, y0, z0, x1, y1, z1, edges, bz0, bz1, r, rZ) {
  const dx = x1 - x0,
    dy = y1 - y0,
    dz = z1 - z0;
  let t0 = 0,
    t1 = 1,
    nx = 0,
    ny = 0,
    nz = 0;
  for (let i = 0; i < edges.length; i += 3) {
    const ex = edges[i],
      ey = edges[i + 1],
      ed = edges[i + 2] + r;
    const num = ed - (ex * x0 + ey * y0);
    const den = ex * dx + ey * dy;
    if (Math.abs(den) < 1e-9) {
      if (num < 0) return null;
    } else {
      const t = num / den;
      if (den < 0) {
        if (t > t0) {
          t0 = t;
          nx = ex;
          ny = ey;
          nz = 0;
        }
      } else {
        t1 = Math.min(t1, t);
      }
      if (t0 > t1) return null;
    }
  }
  const minZ = bz0 - rZ,
    maxZ = bz1 + rZ;
  if (Math.abs(dz) < 1e-9) {
    if (z0 < minZ || z0 > maxZ) return null;
  } else {
    let za = (minZ - z0) / dz,
      zb = (maxZ - z0) / dz,
      snz = -1;
    if (za > zb) {
      const tmp = za;
      za = zb;
      zb = tmp;
      snz = 1;
    }
    if (za > t0) {
      t0 = za;
      nx = 0;
      ny = 0;
      nz = snz;
    }
    t1 = Math.min(t1, zb);
    if (t0 > t1) return null;
  }
  return { t: t0, nx, ny, nz };
}

/** Exact sweep against a fort wall capsule (center post + arm segments). */
function sweepSegCapsule(x0, y0, z0, x1, y1, z1, f, r, rZ) {
  let best = sweepSegCircle(x0, y0, z0, x1, y1, z1, f.fx, f.fy, f.r, f.z0, f.z1, r, rZ);
  for (const [adx, ady] of f.arms || []) {
    const bx = f.fx + adx * 0.5,
      by = f.fy + ady * 0.5;
    const endH = sweepSegCircle(x0, y0, z0, x1, y1, z1, bx, by, f.r, f.z0, f.z1, r, rZ);
    if (endH && (!best || endH.t < best.t)) best = endH;
    // Oriented rectangle body of the capsule arm
    const al = Math.hypot(bx - f.fx, by - f.fy);
    if (al < 1e-6) continue;
    const ux = (bx - f.fx) / al,
      uy = (by - f.fy) / al;
    const px = -uy,
      py = ux;
    const edges = [
      px,
      py,
      px * f.fx + py * f.fy + f.r,
      -px,
      -py,
      -px * f.fx - py * f.fy + f.r,
      ux,
      uy,
      ux * bx + uy * by,
      -ux,
      -uy,
      -ux * f.fx - uy * f.fy,
    ];
    const bodyH = sweepSegPoly(x0, y0, z0, x1, y1, z1, edges, f.z0, f.z1, r, rZ);
    if (bodyH && (!best || bodyH.t < best.t)) best = bodyH;
  }
  return best;
}

/** Exact earliest intersection t in [0,1] between segment (x0,y0)->(x1,y1) and target circle (tx,ty,rad). */
function sweepSegEnemy(x0, y0, x1, y1, tx, ty, rad) {
  const dx = x1 - x0,
    dy = y1 - y0;
  const fx = x0 - tx,
    fy = y0 - ty;
  const c = fx * fx + fy * fy - rad * rad;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return null;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}

/** Probe whether a short segment is blocked by any solid projectile blocker (no corner slip). */
function projectileProbeBlocked(x0, y0, z0, x1, y1, z1, p, r) {
  return !!sweepProjectileWorld(x0, y0, z0, x1, y1, z1, p, { worldR: r, noSlip: true });
}

/**
 * Continuous swept world collision for a projectile segment (x0,y0,z0) -> (x1,y1,z1).
 * Returns earliest hit `{ t, x, y, z, nx, ny, nz, kind, shape, fort, tx, ty }`,
 * or `{ slipped: true, t, fromX, fromY, toX, toY, z, shiftX, shiftY }` when grazing an exposed corner,
 * or null if completely clear.
 */
function sweepProjectileWorld(x0, y0, z0, x1, y1, z1, p, opts = {}) {
  const r = opts.worldR != null ? opts.worldR : projectileWorldRadius(p);
  const rZ = PROJ.worldHalfHeight ?? 0.06;
  const dx = x1 - x0,
    dy = y1 - y0,
    dz = z1 - z0;
  let best = null;

  // Map outer bounds
  if (x0 < 0 || x0 > MW || y0 < 0 || y0 > MH) {
    return { t: 0, x: x0, y: y0, z: z0, nx: 0, ny: 0, nz: 0, kind: 'wall', tx: Math.floor(x0), ty: Math.floor(y0) };
  }
  const boundTest = (lim, p0, d, nx, ny) => {
    if (d === 0) return;
    const t = (lim - p0) / d;
    if (t >= 0 && t <= 1 && (!best || t < best.t)) {
      best = {
        t,
        x: x0 + dx * t,
        y: y0 + dy * t,
        z: z0 + dz * t,
        nx,
        ny,
        nz: 0,
        kind: 'wall',
        tx: clamp(Math.floor(x0 + dx * t), 0, MW - 1),
        ty: clamp(Math.floor(y0 + dy * t), 0, MH - 1),
      };
    }
  };
  if (x1 < 0) boundTest(0, x0, dx, 1, 0);
  if (x1 > MW) boundTest(MW, x0, dx, -1, 0);
  if (y1 < 0) boundTest(0, y0, dy, 0, 1);
  if (y1 > MH) boundTest(MH, y0, dy, 0, -1);

  const tx0 = Math.max(0, Math.floor(Math.min(x0, x1) - r - 0.15));
  const tx1 = Math.min(MW - 1, Math.floor(Math.max(x0, x1) + r + 0.15));
  const ty0 = Math.max(0, Math.floor(Math.min(y0, y1) - r - 0.15));
  const ty1 = Math.min(MH - 1, Math.floor(Math.max(y0, y1) + r + 0.15));
  const seenRefs = new Set();

  for (let ty = ty0; ty <= ty1; ty++) {
    for (let tx = tx0; tx <= tx1; tx++) {
      const shapes = projectileBlockerShapesInTile(tx, ty, { proj: p, ignoreForts: opts.ignoreForts });
      for (const s of shapes) {
        if (s.ref !== undefined) {
          if (seenRefs.has(s.ref)) continue;
          seenRefs.add(s.ref);
        }
        const szR = s.kind === 'cliff' ? 0 : rZ;
        let h = null;
        if (s.shape === 'aabb') {
          h = sweepSegAABB(x0, y0, z0, x1, y1, z1, s.x0, s.y0, s.x1, s.y1, s.z0, s.z1, r, szR);
        } else if (s.shape === 'circle') {
          h = sweepSegCircle(x0, y0, z0, x1, y1, z1, s.cx, s.cy, s.r, s.z0, s.z1, r, szR);
        } else if (s.shape === 'poly') {
          h = sweepSegPoly(x0, y0, z0, x1, y1, z1, s.edges, s.z0, s.z1, r, szR);
        } else if (s.shape === 'capsule') {
          h = sweepSegCapsule(x0, y0, z0, x1, y1, z1, s, r, szR);
        }
        if (h && (!best || h.t < best.t)) {
          best = {
            t: h.t,
            x: x0 + dx * h.t,
            y: y0 + dy * h.t,
            z: z0 + dz * h.t,
            nx: h.nx,
            ny: h.ny,
            nz: h.nz,
            kind: s.kind,
            shape: s,
            fort: s.fort || null,
            tx: s.tx != null ? s.tx : Math.floor(x0 + dx * h.t),
            ty: s.ty != null ? s.ty : Math.floor(y0 + dy * h.t),
          };
        }
      }
    }
  }

  // Corner-slip forgiveness for grazing misses on exposed wall/prefab AABB corners
  const slipDist = PROJ.cornerSlip ?? 0.16;
  if (
    best &&
    !opts.noSlip &&
    slipDist > 0 &&
    ((p && p._slips) || 0) < 2 &&
    best.t > 0 &&
    best.shape &&
    best.shape.shape === 'aabb' &&
    (best.kind === 'wall' || best.kind === 'prefab')
  ) {
    const s = best.shape;
    const pad = r + 0.015;
    if (best.nx !== 0 && Math.abs(dx) > 1e-6) {
      const dTop = best.y - s.y0;
      const dBot = s.y1 - best.y;
      const sgnX = Math.sign(dx);
      if (dTop >= -r && dTop <= slipDist && dy <= 0.45 * Math.abs(dx)) {
        const ny = s.y0 - pad;
        if (!projectileProbeBlocked(best.x, ny, best.z, best.x + sgnX * 0.12, ny, best.z, p, r)) {
          return {
            slipped: true,
            t: best.t,
            fromX: best.x,
            fromY: best.y,
            toX: best.x,
            toY: ny,
            z: best.z,
            shiftX: 0,
            shiftY: ny - best.y,
          };
        }
      }
      if (dBot >= -r && dBot <= slipDist && dy >= -0.45 * Math.abs(dx)) {
        const ny = s.y1 + pad;
        if (!projectileProbeBlocked(best.x, ny, best.z, best.x + sgnX * 0.12, ny, best.z, p, r)) {
          return {
            slipped: true,
            t: best.t,
            fromX: best.x,
            fromY: best.y,
            toX: best.x,
            toY: ny,
            z: best.z,
            shiftX: 0,
            shiftY: ny - best.y,
          };
        }
      }
    } else if (best.ny !== 0 && Math.abs(dy) > 1e-6) {
      const dLeft = best.x - s.x0;
      const dRight = s.x1 - best.x;
      const sgnY = Math.sign(dy);
      if (dLeft >= -r && dLeft <= slipDist && dx <= 0.45 * Math.abs(dy)) {
        const nx = s.x0 - pad;
        if (!projectileProbeBlocked(nx, best.y, best.z, nx, best.y + sgnY * 0.12, best.z, p, r)) {
          return {
            slipped: true,
            t: best.t,
            fromX: best.x,
            fromY: best.y,
            toX: nx,
            toY: best.y,
            z: best.z,
            shiftX: nx - best.x,
            shiftY: 0,
          };
        }
      }
      if (dRight >= -r && dRight <= slipDist && dx >= -0.45 * Math.abs(dy)) {
        const nx = s.x1 + pad;
        if (!projectileProbeBlocked(nx, best.y, best.z, nx, best.y + sgnY * 0.12, best.z, p, r)) {
          return {
            slipped: true,
            t: best.t,
            fromX: best.x,
            fromY: best.y,
            toX: nx,
            toY: best.y,
            z: best.z,
            shiftX: nx - best.x,
            shiftY: 0,
          };
        }
      }
    }
  }

  return best;
}

/**
 * Place a projectile's spawn safely outside walls and tall props so it never starts inside a blocker or snags beside the shooter.
 */
function placeProjectileSpawn(shooter, angle, forward, p) {
  const fwd = forward != null ? forward : (PROJ.spawnForward ?? 0.26);
  const clearance = PROJ.spawnClearance ?? 0.06;
  const ux = Math.cos(angle),
    uy = Math.sin(angle);
  let sx = shooter.x,
    sy = shooter.y;
  const sz = p.z != null ? p.z : (shooter.z || 0) + PROJECTILE_LAUNCH_Z;
  const r = projectileWorldRadius(p);

  // If shooter center somehow overlaps a wall/tall prop, try small lateral nudges perpendicular to shot
  if (projectileProbeBlocked(sx, sy, sz, sx, sy, sz, p, r)) {
    const px = -uy,
      py = ux;
    const nudge = PROJ.cornerSlip ?? 0.16;
    for (const d of [nudge * 0.6, -nudge * 0.6, nudge, -nudge]) {
      const tx = sx + px * d,
        ty = sy + py * d;
      if (!projectileProbeBlocked(tx, ty, sz, tx, ty, sz, p, r)) {
        sx = tx;
        sy = ty;
        break;
      }
    }
  }

  const ex = sx + ux * fwd,
    ey = sy + uy * fwd;
  const hit = sweepProjectileWorld(sx, sy, sz, ex, ey, sz, p, { worldR: r });
  if (hit && hit.slipped) {
    const nx = ex + hit.shiftX,
      ny = ey + hit.shiftY;
    if (!projectileProbeBlocked(nx, ny, sz, nx, ny, sz, p, r)) {
      p.x = nx;
      p.y = ny;
      p.px = nx;
      p.py = ny;
      if (p.z == null) p.z = sz;
      if (p.pz == null) p.pz = sz;
      return p;
    }
  }
  if (hit) {
    const safeDist = Math.max(0, hit.t * fwd - clearance);
    p.x = sx + ux * safeDist;
    p.y = sy + uy * safeDist;
  } else {
    p.x = ex;
    p.y = ey;
  }
  p.px = p.x;
  p.py = p.y;
  if (p.z == null) p.z = sz;
  if (p.pz == null) p.pz = sz;
  return p;
}

/** Height-aware cursor point: the world (x, y) and floor height z of the surface under screen point (sx, sy). */
function cursorWorld(sx = mouse.sx, sy = mouse.sy) {
  if (ctrl) syncCamera();
  const w = pickWorld(sx, sy);
  return { x: w.x, y: w.y, z: w.z || 0, onDeck: !!w.onDeck };
}

/** Floor height at world (x, y) for something flying at height refZ (bridge deck if above it, else terrain/stairs). */
function flightFloorZ(x, y, refZ) {
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return 0;
  return floorZAt(tx, ty, refZ);
}

/** Floor height under a targeted point: an entity's own z when given, otherwise the terrain/deck there. */
function targetFloorZAt(x, y, hintZ) {
  if (hintZ != null) return hintZ;
  const tx = Math.floor(x),
    ty = Math.floor(y);
  const dk = deckAt(tx, ty);
  if (dk && ctrl && (ctrl.z || 0) >= dk.z - 0.5) return dk.z;
  return elevAt(tx, ty);
}

/**
 * Shared 3D aim solution from shooter to (tx, ty) on floor targetFloorZ.
 * Returns launch point, target point (targetFloorZ + offset), horizontal unit direction, speeds and clearance arc.
 */
function aimProjectile3D(shooter, tx, ty, speed, opts = {}) {
  const floorZ = opts.floorZ != null ? opts.floorZ : targetFloorZAt(tx, ty, opts.hintZ);
  const targetZ = floorZ + (opts.offset != null ? opts.offset : PROJECTILE_TARGET_Z_OFFSET);
  const z0 = (shooter.z || 0) + (opts.launch != null ? opts.launch : PROJECTILE_LAUNCH_Z);
  const dx = tx - shooter.x,
    dy = ty - shooter.y;
  let dist = Math.hypot(dx, dy);
  let angle = dist > 1e-4 ? Math.atan2(dy, dx) : shooter.face || 0;
  if (opts.angle != null) angle = opts.angle;
  if (dist < 0.5) dist = 0.5;
  const ux = Math.cos(angle),
    uy = Math.sin(angle);
  // Straight 3D line launch -> target; add a small arc over intermediate steps/ramps,
  // but do NOT arc flat shots over sheer cliffs taller than both shooter and target.
  let arc = 0;
  const maxEndZ = Math.max(z0, targetZ) + 0.05;
  const n = Math.max(2, Math.ceil(dist / 0.2));
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const px = shooter.x + ux * dist * f,
      py = shooter.y + uy * dist * f;
    const lineZ = z0 + (targetZ - z0) * f;
    const terr = elevAt(Math.floor(px), Math.floor(py));
    if (terr > maxEndZ) continue;
    const need = terr + PROJECTILE_CLEAR_Z - lineZ;
    if (need > 0) arc = Math.max(arc, need / (4 * f * (1 - f)));
  }
  arc = Math.min(arc, 1.5);
  return { tx, ty, floorZ, targetZ, z0, dist, angle, ux, uy, arc, speed };
}

/** Attach a 3D aim solution to a projectile (sets z, vz-equivalent path parameters and trail start). */
function applyAim3D(p, aim) {
  p.z = aim.z0;
  p.pz = aim.z0;
  p.z0 = aim.z0;
  p.tz = aim.targetZ;
  p.floorZ = aim.floorZ;
  p.aimDist = aim.dist;
  p.arc = aim.arc;
  p.traveled = 0;
  p.aim3d = true;
  p.tx = aim.tx;
  p.ty = aim.ty;
  return p;
}

/** Height of a 3D-aimed projectile after travelling `traveled` tiles horizontally. */
function aim3DHeight(p, traveled) {
  const f = Math.min(1, traveled / Math.max(0.01, p.aimDist));
  if (traveled > p.aimDist) return p.tz;
  return p.z0 + (p.tz - p.z0) * f + (p.arc || 0) * 4 * f * (1 - f);
}

/** Top height of a solid tile (walls, trees, props, keep walls, towers). */
function solidTopZ(tx, ty) {
  const t = tileAt(tx, ty),
    ez = elevAt(tx, ty);
  if (t === 2) return ez + treeTopAt(ty * MW + tx);
  if (t === 7 || t === 8) return ez + 2.2;
  return ez + 1.0;
}

/** Point compatibility wrapper for projectile world collision. Returns 'wall' | 'terrain' | null. */
function projectileTerrainHit(p) {
  const z = p.z == null ? 0 : p.z;
  const hit = sweepProjectileWorld(p.x, p.y, z, p.x, p.y, z, p, { noSlip: true });
  if (!hit) return null;
  return hit.kind === 'cliff' ? 'terrain' : 'wall';
}

/** Vertical overlap between a projectile and a target body (feet .. feet + 1.2). */
function projectileHitsHeight(p, t) {
  if (!p.aim3d || p.z == null) return true;
  const bz = t.z || 0;
  return p.z >= bz - 0.15 && p.z <= bz + 1.2;
}
