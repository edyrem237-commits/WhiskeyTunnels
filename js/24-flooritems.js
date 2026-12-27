// Items lying on the floor: throwing one out of the satchel, picking it up again, the light physics that lets bodies
// kick it and edges tip it, and its picture. The list itself is `pickups` (js/24-loot.js), shared with coins.
//
// Made to cost next to nothing: an item at rest only looks for bodies in the crowd grid that update() has already
// filled (hashHead, js/11-update.js), and one in motion is a point with a leading edge, not a full body.
const FLOOR_ITEM = {
  r: 0.17, // reach of the item for bodies, walls and edges, in tiles
  gravity: 20,
  bounce: 0.32,
  friction: 7, // speed lost per second on the ground
  waterFriction: 16,
  kickMax: 4.2, // fastest a body can knock it, tiles per second
  edgePull: 9, // how hard an edge tips it over
  edgeDrop: 0.3, // floor this much lower counts as an edge
  settle: 6, // an item wedged somewhere stops moving after this long
  reach: 1.3, // F picks it up from this far
  clickReach: 2.4,
  carryReach: 1.9, // how far from the body a carried item can be held out
  carryHeight: 0.7,
  carrySpeed: 9,
  throwSpeed: 9,
  tap: 0.22, // letting go sooner than this, without moving it, puts the item in the satchel
};
const FLOOR_PROBE = { x: 0, y: 0, z: 0, r: 0.02, team: 'party' }; // reused, so asking for the floor allocates nothing
const FLOOR_VIEW = { near: null }; // drawing only: the item with a name tag

/** A new item on the floor. `left`: put there on purpose, so it stays until someone picks it up. */
function addFloorItem(id, x, y, z, vx = 0, vy = 0, vz = 0, left = false) {
  const p = {
    x,
    y,
    z,
    coins: 0,
    item: id,
    t: 0,
    full: false,
    left,
    vx,
    vy,
    vz,
    a: (x * 7.3 + y * 3.1) % 6.283, // how it lies; from the spot, so the run's dice are left alone
    spin: vx || vy ? 7 : 0,
    rest: false,
    awake: 0,
  };
  pickups.push(p);
  return p;
}
/** Throw the item held in the satchel toward the cursor. */
function dropHeld() {
  if (!held || !ctrl) return false;
  const w = pickWorld(mouse.sx, mouse.sy),
    dx = w.x - ctrl.x,
    dy = w.y - ctrl.y,
    d = Math.hypot(dx, dy) || 1,
    v = clamp(d * 1.3, 1.6, 4.5);
  addFloorItem(held.id, ctrl.x, ctrl.y, (ctrl.z || 0) + 0.5, (dx / d) * v, (dy / d) * v, 2.2, true);
  held = null;
  return true;
}
/** Is the mouse over the satchel or the open container beside it? */
function overInvPanels() {
  const L = invLayout(),
    P = propLayout(L),
    { sx, sy } = mouse;
  return (
    (sx >= L.x && sx < L.x + L.pw && sy >= L.y - 100 && sy < L.y + L.ph) ||
    (!!P && sx >= P.x && sx < P.x + P.pw && sy >= P.y && sy < P.y + P.ph)
  );
}
/** The item F picks up: the one under the cursor, else the closest, unless a container is closer. */
function nearFloorItem(m) {
  if (nearDowned(m)) return null;
  const at = m === ctrl && pickups.length ? floorItemAtMouse() : null;
  if (at) return at;
  let best = null,
    bd = FLOOR_ITEM.reach;
  for (const p of pickups) {
    if (!p.item || Math.abs(p.z - (m.z || 0)) > 1.1) continue;
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (!best) return null;
  const c = nearProp(m);
  return c && Math.hypot(c.x + 0.5 - m.x, c.y + 0.5 - m.y) < bd ? null : best;
}
/** The item under the mouse, close enough to reach (for clicking it with the satchel open). */
function floorItemAtMouse() {
  let best = null,
    bd = Infinity;
  for (const p of pickups) {
    if (!p.item || Math.hypot(p.x - ctrl.x, p.y - ctrl.y) > FLOOR_ITEM.clickReach) continue;
    if (Math.abs(p.z - (ctrl.z || 0)) > 1.1) continue;
    const s = toScreenZ(p.x, p.y, p.z),
      d = Math.hypot(s.x - mouse.sx, s.y - mouse.sy);
    if (d < bd && d < floorItemSize(IT[p.item]) / 2 + 6) {
      bd = d;
      best = p;
    }
  }
  return best;
}
/** Put a floor item in the member's satchel. False, and it stays where it is, when there is no room. */
function takeFloorItem(m, p) {
  const at = pickups.indexOf(p);
  if (at < 0) return false;
  if (!autoPlace(m, p.item)) {
    say(m, 'No room for ' + IT[p.item].name, '#b8b6b0', 0.9);
    return false;
  }
  texts.push({ x: m.x, y: m.y, z: 1.5, s: '+ ' + IT[p.item].name, c: '#f0ede4', t: 1.1 });
  sfx('inv_place', m);
  pickups.splice(at, 1);
  return true;
}

// ---------- carrying ----------
/** @type {{ p: any, key: boolean, t: number, sx: number, sy: number, moved: boolean, who: any, arm: number, turn: number } | null} */
let grabbed = null; // the floor item held up and moved with the cursor; `key`: by holding F, else by the mouse button
function grabFloorItem(p, key) {
  // the hinge: where on the item the cursor took it, as a distance and an angle on the item itself
  const s = toScreenZ(p.x, p.y, p.z),
    dx = mouse.sx - s.x,
    dy = (mouse.sy - s.y) / FLOOR_FLAT,
    d = Math.hypot(dx, dy),
    half = floorItemSize(IT[p.item]) / 2,
    arm = d > half * 1.6 ? 0 : Math.min(d, half); // F from beside it holds the middle
  grabbed = { p, key, t: 0, sx: mouse.sx, sy: mouse.sy, moved: false, who: ctrl, arm, turn: Math.atan2(dy, dx) - p.a };
}
/** Let go: a quick tap, or letting go over the satchel, takes the item; else it falls with the speed it had. */
function endGrab() {
  const g = grabbed;
  grabbed = null;
  if (!g || !pickups.includes(g.p)) return;
  if ((g.t < FLOOR_ITEM.tap && !g.moved) || (invOpen && overInvPanels())) {
    if (takeFloorItem(g.who, g.p)) return;
  }
}
/** Throw the carried item at the cursor. */
function throwGrabbed() {
  const { p } = grabbed,
    w = pickWorld(mouse.sx, mouse.sy),
    dx = w.x - p.x,
    dy = w.y - p.y,
    d = Math.hypot(dx, dy) || 1,
    v = Math.min(FLOOR_ITEM.throwSpeed, 2 + d * 1.6);
  p.vx = (dx / d) * v;
  p.vy = (dy / d) * v;
  p.vz = 3;
  p.spin = 12;
  p.t = 0; // clear of the thrower's feet
  grabbed = null;
}
/** Swing the carried item on its hinge: its middle trails behind the point that the cursor drags. */
function swingGrab(g, dt) {
  const p = g.p;
  if (g.arm < 5) {
    p.spin *= Math.exp(-6 * dt); // held by the middle: nothing to swing
  } else {
    const s = toScreenZ(p.x, p.y, p.z),
      dx = mouse.sx - s.x,
      dy = (mouse.sy - s.y) / FLOOR_FLAT,
      off = Math.atan2(dy, dx) - g.turn - p.a,
      pull = Math.min(1, Math.hypot(dx, dy) / g.arm); // weaker as the cursor crosses the middle, so it can't flip
    p.spin += Math.atan2(Math.sin(off), Math.cos(off)) * pull * 260 * dt;
    p.spin = clamp(p.spin * Math.exp(-18 * dt), -16, 16);
  }
  p.a += p.spin * dt;
}
/** The carried item glides toward the cursor, within arm's reach; walls hold it back. */
function tickGrab(dt) {
  const g = grabbed,
    F = FLOOR_ITEM,
    p = g.p,
    m = g.who;
  if (!pickups.includes(p)) {
    grabbed = null;
    return;
  }
  g.t += dt;
  if (Math.hypot(mouse.sx - g.sx, mouse.sy - g.sy) > 8) g.moved = true;
  if (g.t < F.tap && !g.moved) return; // may still be a tap
  p.left = true;
  p.rest = false;
  p.awake = 0;
  p.vz = 0;
  const gone = m !== ctrl || m.hp <= 0 || !!dialogue || (g.key ? invOpen : !invOpen);
  if (gone || Math.hypot(p.x - m.x, p.y - m.y) > F.carryReach + 1.2) {
    grabbed = null;
    return;
  }
  swingGrab(g, dt);
  const at = p.a + g.turn,
    w = screenToWorldAtZ(mouse.sx - Math.cos(at) * g.arm, mouse.sy - Math.sin(at) * g.arm * FLOOR_FLAT, p.z),
    dx = w.x - m.x,
    dy = w.y - m.y,
    k = Math.min(1, F.carryReach / (Math.hypot(dx, dy) || 1)),
    ex = m.x + dx * k - p.x,
    ey = m.y + dy * k - p.y,
    v = Math.min(12, F.carrySpeed / (Math.hypot(ex, ey) || 1));
  p.vx = ex * v;
  p.vy = ey * v;
  slideFloorItem(p, dt);
  const up = Math.max(m.z || 0, floorUnder(p.x, p.y, p.z)) + F.carryHeight;
  p.z += (up - p.z) * Math.min(1, 12 * dt);
}

// ---------- physics ----------
function floorUnder(x, y, z) {
  FLOOR_PROBE.x = x;
  FLOOR_PROBE.y = y;
  FLOOR_PROBE.z = z;
  return groundZ(FLOOR_PROBE);
}
/** Is there something solid at this point, for an item at height z? */
function floorItemStopped(x, y, z) {
  if (solidAtFor(x, y, z, false)) return true;
  if (!forts.length) return false;
  const L = fortCells[Math.floor(y) * MW + Math.floor(x)];
  if (L)
    for (const f of L)
      if (f.built && !f.d.isFloor && z < surfaceZAt(x, y) + MOVE.stepClearZ && fortPen(f, x, y, 0.02) > 0) return true;
  return false;
}
/** Bodies touching the item push it aside and set it going. */
function kickFloorItem(p, dt) {
  const tx = Math.floor(p.x),
    ty = Math.floor(p.y);
  for (let yy = Math.max(0, ty - 1); yy <= ty + 1 && yy < MH; yy++)
    for (let xx = Math.max(0, tx - 1); xx <= tx + 1 && xx < MW; xx++)
      for (let j = hashHead[yy * MW + xx]; j >= 0; j = hashNext[j]) {
        const b = allBuf[j];
        if (!b) break; // the map changed under us this frame
        if (b.hp <= 0) continue;
        const m = b.r + FLOOR_ITEM.r,
          dx = p.x - b.x,
          dy = p.y - b.y;
        if (dx >= m || dx <= -m || dy >= m || dy <= -m) continue;
        const up = p.z - (b.z || 0);
        if (up > 0.9 || up < -0.3) continue;
        const d = Math.hypot(dx, dy);
        if (d >= m) continue;
        const nx = d > 0.001 ? dx / d : Math.cos(p.a),
          ny = d > 0.001 ? dy / d : Math.sin(p.a),
          over = m - d,
          want = Math.min(FLOOR_ITEM.kickMax, (over / dt) * 0.9),
          along = p.vx * nx + p.vy * ny,
          sx = p.x + nx * over,
          sy = p.y + ny * over;
        if (!floorItemStopped(sx + nx * FLOOR_ITEM.r, sy + ny * FLOOR_ITEM.r, p.z)) {
          p.x = sx;
          p.y = sy;
        } else if (p.rest) continue; // squeezed against a wall: they step over it
        if (along < want) {
          p.vx += nx * (want - along);
          p.vy += ny * (want - along);
        }
        if (p.rest) p.awake = 0;
        p.rest = false;
        p.spin = (nx * 5 + ny * 3) * Math.min(1, want / 2);
      }
}
/** Move along the ground, bouncing off walls: only the side it heads for is asked, so it can't catch on a ledge it left. */
function slideFloorItem(p, dt) {
  const F = FLOOR_ITEM,
    nx = p.x + p.vx * dt,
    ny = p.y + p.vy * dt;
  if (p.vx && floorItemStopped(nx + Math.sign(p.vx) * F.r, p.y, p.z)) p.vx *= -F.bounce;
  else p.x = nx;
  if (p.vy && floorItemStopped(p.x, ny + Math.sign(p.vy) * F.r, p.z)) p.vy *= -F.bounce;
  else p.y = ny;
}
/** One frame of an item in motion. */
function moveFloorItem(p, dt) {
  const F = FLOOR_ITEM;
  p.awake += dt;
  slideFloorItem(p, dt);
  const floor = floorUnder(p.x, p.y, p.z);
  if (p.z > floor + 0.01 || p.vz > 0) {
    p.vz -= F.gravity * dt;
    p.z += p.vz * dt;
    p.a += p.spin * dt;
    if (p.z > floor) return;
    p.z = floor;
    p.vz = p.vz < -2.5 ? -p.vz * F.bounce : 0;
    p.spin *= 0.5;
    if (p.vz) return;
  }
  p.z = floor;
  p.vz = 0;
  // on the cusp of an edge: tip toward the side with nothing under it
  let ex = 0,
    ey = 0;
  for (let k = 0; k < 4; k++) {
    const ox = k === 0 ? 1 : k === 1 ? -1 : 0,
      oy = k === 2 ? 1 : k === 3 ? -1 : 0,
      x = p.x + ox * F.r,
      y = p.y + oy * F.r;
    if (floorItemStopped(x, y, p.z)) continue;
    if (floorUnder(x, y, p.z) < p.z - F.edgeDrop) {
      ex += ox;
      ey += oy;
    }
  }
  if (ex || ey) {
    p.vx += ex * F.edgePull * dt;
    p.vy += ey * F.edgePull * dt;
  }
  const v = Math.hypot(p.vx, p.vy),
    wet = tileAt(Math.floor(p.x), Math.floor(p.y)) === 11 && p.z <= surfaceZAt(p.x, p.y) + 0.05,
    left = ex || ey ? v : Math.max(0, v - (wet ? F.waterFriction : F.friction) * dt);
  if (v > 0) {
    p.vx *= left / v;
    p.vy *= left / v;
  }
  p.a += p.spin * dt * Math.min(1, left);
  if ((left < 0.02 && !ex && !ey) || p.awake > F.settle) {
    p.vx = p.vy = p.spin = 0;
    p.rest = true;
  }
}
function tickFloorItem(p, dt) {
  if (p.t > 0.3) kickFloorItem(p, dt); // it clears the feet of whoever threw it first
  if (!p.rest) moveFloorItem(p, dt);
}

// ---------- picture ----------
/** @type {Map<string, HTMLCanvasElement & { turns?: HTMLCanvasElement[] }>} */
const FLOOR_ART = new Map();
/** The item's picture, painted once and small: the weapon drawing, the designer's model, or a shape for the rest. */
function floorArt(id) {
  const it = IT[id],
    model = AN['weapon.' + id],
    ic = model && model.file ? WT_MODELS.icon(model) : null,
    key = id + it.color + (it.glow || '') + (ic ? '+' : '');
  let c = FLOOR_ART.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    wi = !ic && it.type === 'weapon' ? Weapons2D.icon(id) : null;
  g.translate(64, 64);
  g.lineJoin = 'round';
  if (ic) {
    const k = 120 / Math.max(ic.width, ic.height);
    g.drawImage(ic, (-ic.width * k) / 2, (-ic.height * k) / 2, ic.width * k, ic.height * k);
  } else if (wi) {
    const k = 116 / wi.span;
    if (wi.vertical) g.rotate(Math.PI / 2);
    g.drawImage(wi, -128 * k, -64 * k, 256 * k, 128 * k);
  } else {
    g.scale(2, 2);
    g.lineWidth = 2;
    g.strokeStyle = '#1c1c1e';
    paintFloorShape(g, id, it);
  }
  FLOOR_ART.set(key, c);
  return c;
}
/** Simple shapes, about 40 units long, for items with no drawing of their own. */
function paintFloorShape(g, id, it) {
  const box = (x, y, w, h, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.roundRect(x, y, w, h, 3);
    g.fill();
    g.stroke();
  };
  if (it.type === 'light') {
    box(-20, -3, 28, 6, '#6b4a2c');
    box(8, -6, 12, 12, it.color);
  } else if (it.type === 'armor') {
    const cls = it.armorClass || '';
    const vTier = it.tier ? Math.max(1, Math.min(5, Math.ceil(it.tier / 2))) : 1;
    const pal = cls ? outfitPalette(cls, vTier) : null;
    const base = pal ? pal.cloth : it.color;
    const trim = pal ? pal.trim : '#dbbb7a';
    const metal = pal ? pal.metal : it.color;
    const accent = pal ? pal.accent : shade(base, 0.65);
    const mantle = pal ? pal.mantle : shade(base, 0.72);
    const robe = cls === 'mage' || cls === 'cleric' || cls === 'darkpriest' || cls === 'nun';
    const coat = cls === 'musketeer' || cls === 'mage_musketeer';
    const pts = robe
      ? [
          [-9, -18],
          [9, -18],
          [18, -9],
          [14, 0],
          [11, -4],
          [16, 18],
          [-16, 18],
          [-11, -4],
          [-14, 0],
          [-18, -9],
        ]
      : cls === 'knight'
        ? [
            [-10, -18],
            [10, -18],
            [22, -9],
            [17, 1],
            [12, -3],
            [13, 17],
            [-13, 17],
            [-12, -3],
            [-17, 1],
            [-22, -9],
          ]
        : coat
          ? [
              [-9, -18],
              [9, -18],
              [20, -8],
              [15, 1],
              [11, -3],
              [14, 18],
              [-14, 18],
              [-11, -3],
              [-15, 1],
              [-20, -8],
            ]
          : [
              [-9, -18],
              [9, -18],
              [21, -8],
              [15, 1],
              [11, -3],
              [12, 18],
              [-12, 18],
              [-11, -3],
              [-15, 1],
              [-21, -8],
            ];
    g.fillStyle = cls === 'knight' ? metal : base;
    g.beginPath();
    pts.forEach(([px, py], idx) => (idx ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    g.fill();
    g.stroke();
    // Class-specific interior accent
    if (cls === 'knight') {
      g.fillStyle = base;
      g.fillRect(-10, 6, 20, 10);
      g.strokeRect(-10, 6, 20, 10);
      g.fillStyle = trim;
      g.beginPath();
      g.moveTo(0, -11);
      g.lineTo(4, -5);
      g.lineTo(0, 3);
      g.lineTo(-4, -5);
      g.closePath();
      g.fill();
    } else if (cls === 'bowman') {
      g.fillStyle = accent;
      g.fillRect(-9, -12, 18, 18);
      g.strokeRect(-9, -12, 18, 18);
      g.strokeStyle = trim;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(11, -13);
      g.lineTo(-10, 10);
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = '#1c1c1e';
    } else if (cls === 'nun') {
      g.fillStyle = accent;
      g.fillRect(-5, -10, 10, 28);
      g.fillStyle = trim;
      g.beginPath();
      g.moveTo(-10, -16);
      g.lineTo(10, -16);
      g.lineTo(8, -5);
      g.lineTo(0, 0);
      g.lineTo(-8, -5);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (robe) {
      g.fillStyle = cls === 'cleric' ? accent : cls === 'darkpriest' ? accent : mantle;
      g.fillRect(-5, -13, 10, 31);
      g.fillStyle = trim;
      g.fillRect(-2, -11, 4, 27);
    } else if (cls === 'barbarian') {
      g.fillStyle = mantle;
      g.fillRect(-16, -15, 32, 8);
      g.strokeRect(-16, -15, 32, 8);
      g.strokeStyle = accent;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(-12, -10);
      g.lineTo(12, 10);
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = '#1c1c1e';
    } else if (cls === 'bard') {
      g.fillStyle = trim;
      g.beginPath();
      g.moveTo(10, -15);
      g.lineTo(14, -12);
      g.lineTo(-9, 13);
      g.lineTo(-14, 9);
      g.closePath();
      g.fill();
    } else if (cls === 'musketeer') {
      g.fillStyle = accent;
      g.beginPath();
      g.moveTo(-12, -12);
      g.lineTo(11, 12);
      g.lineTo(8, 15);
      g.lineTo(-15, -9);
      g.closePath();
      g.fill();
      g.fillStyle = trim;
      for (const py of [-10, -3, 4]) {
        g.fillRect(-5, py, 3, 3);
        g.fillRect(3, py, 3, 3);
      }
    } else if (cls === 'mage_musketeer') {
      g.fillStyle = accent;
      g.beginPath();
      g.moveTo(-12, -12);
      g.lineTo(11, 12);
      g.lineTo(8, 15);
      g.lineTo(-15, -9);
      g.closePath();
      g.fill();
      g.fillStyle = trim;
      g.beginPath();
      g.moveTo(0, -12);
      g.lineTo(5, -6);
      g.lineTo(0, 0);
      g.lineTo(-5, -6);
      g.closePath();
      g.fill();
    } else if (cls === 'glyph_engineer') {
      g.fillStyle = accent;
      g.fillRect(-8, -11, 16, 27);
      g.strokeRect(-8, -11, 16, 27);
      g.fillStyle = trim;
      g.beginPath();
      g.moveTo(-5, -6);
      g.lineTo(5, -6);
      g.lineTo(0, 4);
      g.closePath();
      g.fill();
    } else if (cls === 'engineer' || cls === 'carpenter') {
      g.fillStyle = accent;
      g.fillRect(-8, -11, 16, 27);
      g.strokeRect(-8, -11, 16, 27);
      g.fillStyle = trim;
      g.fillRect(-6, 5, 12, 6);
    } else if (cls === 'ranger') {
      g.fillStyle = mantle;
      g.fillRect(-14, -17, 28, 9);
      g.fillStyle = accent;
      g.beginPath();
      g.moveTo(-10, -11);
      g.lineTo(11, 10);
      g.lineTo(8, 13);
      g.lineTo(-13, -8);
      g.closePath();
      g.fill();
    }
    // Collar + belt trim
    g.fillStyle = vTier >= 2 ? trim : accent;
    g.fillRect(-11, 1, 22, 4);
    if (vTier >= 3) {
      g.fillStyle = vTier >= 4 ? trim : metal;
      g.fillRect(-11, 13, 22, 3);
    }
    if (vTier >= 4) {
      // Shoulder pauldron caps on high-tier icons
      for (const sx of [-1, 1]) {
        g.fillStyle = cls === 'knight' || cls === 'barbarian' ? metal : mantle;
        g.beginPath();
        g.roundRect(sx > 0 ? 10 : -22, -14, 12, 9, 2);
        g.fill();
        g.stroke();
      }
    }
    g.beginPath();
    g.moveTo(-6, -18);
    g.quadraticCurveTo(0, -9, 6, -18);
    g.stroke();
  } else if (it.type === 'scroll') {
    box(-14, -7, 28, 14, it.color);
    box(-18, -9, 6, 18, shade(it.color, 0.75));
    box(12, -9, 6, 18, shade(it.color, 0.75));
  } else if (id === 'bandage') {
    box(-13, -8, 26, 16, it.color);
    box(-4, -8, 8, 16, shade(it.color, 0.75));
  } else if (id === 'bread') {
    g.fillStyle = it.color;
    g.beginPath();
    g.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    for (const x of [-8, 0, 8]) {
      g.moveTo(x - 2, -5);
      g.lineTo(x + 2, 4);
    }
    g.stroke();
  } else if (it.heal) {
    box(8, -4, 10, 8, '#8a6a3a');
    g.fillStyle = it.color;
    g.beginPath();
    g.ellipse(-3, 0, 14, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.45)';
    g.fillRect(-10, -6, 8, 3);
  } else box(-12, -10, 24, 20, it.color || '#cfd6de');
}
const floorItemSize = it =>
  (it.shape === 'dagger' ? 40 : it.type === 'weapon' ? 58 : it.type === 'armor' ? 50 : it.type === 'light' ? 44 : 30) *
  ZS;
const FLOOR_TURNS = 48;
const FLOOR_FLAT = 0.55; // how much lying flat squashes the picture
/** The item lying flat with its shadow, turned one of FLOOR_TURNS ways, at the size it is drawn: a plain copy each frame. */
function floorLying(id, a) {
  const it = IT[id],
    turn = ((Math.round((a / (Math.PI * 2)) * FLOOR_TURNS) % FLOOR_TURNS) + FLOOR_TURNS) % FLOOR_TURNS,
    art = floorArt(id);
  const turns = art.turns || (art.turns = []);
  let c = turns[turn];
  if (c) return c;
  const size = floorItemSize(it);
  c = turns[turn] = document.createElement('canvas');
  c.width = Math.ceil(size) + 4;
  c.height = Math.ceil(size * 0.6) + 6;
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  g.fillStyle = 'rgba(0,0,0,.3)';
  g.beginPath();
  g.ellipse(0, 3, size * 0.3, size * 0.13, 0, 0, Math.PI * 2);
  g.fill();
  g.scale(1, FLOOR_FLAT);
  g.rotate((turn / FLOOR_TURNS) * Math.PI * 2);
  g.imageSmoothingQuality = 'high';
  g.drawImage(art, -size / 2, -size / 2, size, size);
  return c;
}
/** An item on the floor, or tumbling over its shadow while it is in the air. */
function drawFloorItem(p) {
  const it = IT[p.item];
  if (!it) return;
  const s = toScreen(p.x, p.y),
    y = s.y - p.z * Z_PX - 2,
    air = p.rest ? 0 : p.z - floorUnder(p.x, p.y, p.z);
  if (air < 0.02) {
    const c = floorLying(p.item, p.a);
    ctx.drawImage(c, Math.round(s.x - c.width / 2), Math.round(y - c.height / 2));
    return;
  }
  const size = floorItemSize(it);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(s.x, y + air * Z_PX + 3, size * 0.3, size * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(s.x, y);
  ctx.scale(1, FLOOR_FLAT + (grabbed && grabbed.p === p ? 0 : Math.min(0.35, air * 0.5))); // more upright as it tumbles
  ctx.rotate(p.a);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(floorArt(p.item), -size / 2, -size / 2, size, size);
  ctx.restore();
}
/** The name tag over the item you can take, above everything in the world. */
function drawFloorItemTag() {
  const p = FLOOR_VIEW.near;
  if (!p || grabbed || !IT[p.item] || state !== 'play') return;
  const s = toScreenZ(p.x, p.y, p.z),
    key = invOpen ? 'CLICK' : keyName(KB.interact);
  drawUiTag(s.x, s.y - 28 * ZS, key + ': TAKE ' + IT[p.item].name.toUpperCase(), { edge: UI.paper });
}
