// Stream (form `hose`) and Lightning (form `strike`), made to be used together. Stream is a high-pressure jet that
// shoves enemies back, soaks them and lays a trail of puddles. Lightning strikes the first enemy in its way, or the
// spot aimed at; if there is water there, the current runs on through all of the water that touches, for up to
// `waterRange` tiles, and shocks every enemy standing in it. It never hurts the party.
const STRIKE_TIME = 0.42; // seconds a bolt stays in the air
const SURGE_SPEED = 26, // tiles per second the current runs through water
  SURGE_LINGER = 0.35, // seconds the water stays live once the current has reached its end
  SURGE_CELL = 0.5, // the size of the squares the water is searched in
  JET_DAMAGE_STEP = 3; // damage of the jet is saved up to this much, so rounding can't eat it
let jets = [], // bits of water in flight, one after another along the jet
  surges = [], // currents running through water
  strikes = []; // the bolts themselves, from the hand to what they hit

function resetStream() {
  jets = [];
  surges = [];
  strikes = [];
}

// ---------- stream ----------
function tickHose(m, c, s, a, dt) {
  if (!payMana(m, s.manaPerSecond * dt)) {
    heldDenied(m);
    return endChannel(m);
  }
  practice(m, c.id, dt);
  if (c.sound === undefined || c.t - c.sound >= 0.45) {
    c.sound = c.t;
    sfx('hose_spray', m);
  }
  c.shot = c.shot || 0;
  while (c.shot < c.t * s.shots) {
    c.shot++;
    const j = {
      by: m,
      s,
      from: c, // the press it belongs to, and
      n: c.shot, // its place in the jet
      x: m.x + Math.cos(a) * 0.45,
      y: m.y + Math.sin(a) * 0.45,
      z: groundZ(m) + airZ(m),
      a,
      gone: 0, // tiles flown
      wetAt: 1, // where it next drips on the floor
      hits: new Set(),
      wob: rnd() - 0.5,
    };
    jets.push(j);
    // it left somewhere within this frame, not at its end
    flyJet(j, Math.max(0, c.t - c.shot / s.shots), null);
  }
}

function tickJets(dt) {
  if (!jets.length) return;
  const near = new Map(); // the enemies round each caster, found once a frame
  for (const j of jets) {
    let list = near.get(j.by);
    if (!list) near.set(j.by, (list = enemiesNear(j.by.x, j.by.y, j.s.range + 3)));
    flyJet(j, dt, list);
  }
  keepIf(jets, j => !j.done);
}

function flyJet(j, dt, foes) {
  let left = j.s.speed * dt;
  while (left > 0 && !j.done) {
    const d = Math.min(0.25, left),
      x = j.x + Math.cos(j.a) * d,
      y = j.y + Math.sin(j.a) * d;
    left -= d;
    if (solidAt(x, y)) return burstJet(j);
    j.x = x;
    j.y = y;
    j.gone += d;
    if (j.gone >= j.wetAt) {
      j.wetAt += 0.5;
      wetFloor(j.x, j.y, 0.5, j.s.wetDuration);
    }
    for (const e of foes || []) {
      if (e.hp <= 0 || j.hits.has(e) || Math.hypot(e.x - j.x, e.y - j.y) > (e.r || 0.3) + 0.12) continue;
      j.hits.add(e);
      hoseHit(j, e);
      if (j.hits.size >= j.s.pierce) return burstJet(j); // spent on the last body it can get through
    }
    if (j.gone >= j.s.range) return burstJet(j);
  }
}

/** One bit of the jet hits an enemy: a shove, a soaking, and now and then a little damage. */
function hoseHit(j, e) {
  const { s, by } = j,
    heft = e.boss || (e.b && (e.b.ai === 'heavy' || e.type === 'zombie_armored')) ? 0.4 : 1,
    push = (s.knockback / s.shots) * heft;
  e.lastBy = by;
  e.aggro = true;
  e.kx += Math.cos(j.a) * push;
  e.ky += Math.sin(j.a) * push;
  e.jetHurt = (e.jetHurt || 0) + s.damagePerSecond / s.shots;
  let dmg = 0;
  if (e.jetHurt >= JET_DAMAGE_STEP) {
    dmg = e.jetHurt;
    e.jetHurt = 0;
    queueAfterburn(by, [e], dmg);
  }
  spellHit(e, { ...s, knockback: 0 }, 'water', by, dmg, 1, { tick: true });
  if (rnd() < 0.35) emitWaterSplash(j.x, j.y, 1, false);
}

/** The end of the jet: against a wall, on the last enemy it can get through, or spent. */
function burstJet(j) {
  j.done = true;
  if (!solidAt(j.x, j.y)) wetFloor(j.x, j.y, 0.62, j.s.wetDuration);
  if (rnd() < 0.6) emitWaterSplash(j.x, j.y, 2, false);
}

/** Water on the floor: tops up the puddle already there, or starts one. Puts out fire. */
function wetFloor(x, y, r, dur) {
  const tx = Math.floor(x),
    ty = Math.floor(y);
  if (tileAt(tx, ty) === 11) return; // already water
  if (
    fireTiles.has(ty * MW + tx) ||
    zones.some(z => z.kind === 'fire' && z.pts.some(p => Math.hypot(p.x - x, p.y - y) < 0.6))
  )
    douseFire(x, y, 0.6, dur);
  const pd = puddles.find(p => Math.hypot(p.x - x, p.y - y) < 0.4);
  if (!pd) return addPuddle(x, y, r, dur);
  pd.r = Math.max(pd.r, Math.min(0.8, pd.r + 0.01));
  pd.t = pd.maxT = Math.max(pd.t, dur);
}

// ---------- lightning ----------
function castStrike(m, s, tx, ty) {
  const a = Math.atan2(ty - m.y, tx - m.x),
    end = beamEnd(m, a, Math.min(s.range, Math.max(0.5, Math.hypot(tx - m.x, ty - m.y)))),
    ux = Math.cos(a),
    uy = Math.sin(a);
  let hit = null,
    best = Infinity;
  for (const e of enemiesNear(m.x, m.y, end.d + 0.5)) {
    const along = (e.x - m.x) * ux + (e.y - m.y) * uy,
      off = Math.abs((e.x - m.x) * uy - (e.y - m.y) * ux);
    if (along > 0 && along < best && off <= (e.r || 0.3) + 0.25 && los(m.x, m.y, e.x, e.y)) {
      best = along;
      hit = e;
    }
  }
  const at = hit || end,
    hits = new Set();
  fxCast(m, 'lightning', a);
  const z = groundZ(m) + airZ(m);
  strikes.push({
    a: { x: m.x + ux * 0.4, y: m.y + uy * 0.4, z, h: HAND_Z },
    b: { x: at.x, y: at.y, z: hit ? groundZ(hit) : surfaceZAt(at.x, at.y), h: hit ? 22 : 2 },
    t: STRIKE_TIME,
  });
  fxRing(at.x, at.y, 0.1, 1.5, 5, '#7fe3ff', 0.35);
  fxRing(at.x, at.y, 0.1, 0.9, 3, '#ffffff', 0.25);
  for (let i = 0; i < 14; i++)
    fxSpark(at.x, at.y, hit ? 22 : 4, Math.random() * 6.28, 3 + Math.random() * 5, 60 + Math.random() * 120);
  if (m === ctrl) joltCamera(0.8);
  if (hit) {
    hits.add(hit);
    shock(m, s, hit, m);
  }
  const water = waterFrom(at.x, at.y, s.waterRange);
  if (water.size) surges.push({ m, s, hits, water, order: [...water.values()], next: 0, front: 0, t: SURGE_LINGER });
  else stormLeap(m, s, hits);
}

function shock(m, s, e, from) {
  e.lastBy = m;
  spellHit(e, s, 'lightning', { x: from.x, y: from.y, src: m });
}

const cellKey = (cx, cy) => cy * MW * 4 + cx;
/** The square of water (x, y) is in, for the map `waterFrom` gives. */
const waterKey = (x, y) => cellKey(Math.floor(x / SURGE_CELL), Math.floor(y / SURGE_CELL));
/**
 * The water that touches (x, y): square key -> { x, y, d, up }, nearest first. `d` is how far the current runs to get
 * there and `up` the square it came from. Empty when the spot is dry.
 */
function waterFrom(x, y, range) {
  const G = SURGE_CELL,
    out = new Map(),
    key = cellKey,
    cell = (cx, cy) => ({ x: (cx + 0.5) * G, y: (cy + 0.5) * G }),
    cx0 = Math.floor(x / G),
    cy0 = Math.floor(y / G);
  if (!isWetAt(x, y)) return out;
  out.set(key(cx0, cy0), { x, y, cx: cx0, cy: cy0, d: 0, up: null });
  const line = [...out.values()];
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cx = c.cx + dx,
          cy = c.cy + dy,
          k = key(cx, cy),
          p = cell(cx, cy),
          d = c.d + G * Math.hypot(dx, dy);
        if (out.has(k) || d > range || solidAt(p.x, p.y) || !isWetAt(p.x, p.y)) continue;
        const o = { ...p, cx, cy, d, up: c };
        out.set(k, o);
        line.push(o);
      }
  }
  const sorted = [...out].sort((a, b) => a[1].d - b[1].d);
  return new Map(sorted);
}

function tickSurges(dt) {
  for (const b of strikes) b.t -= dt;
  keepIf(strikes, b => b.t > 0);
  if (!surges.length) return;
  for (const u of surges) {
    const last = u.order[u.order.length - 1].d;
    u.front += SURGE_SPEED * dt;
    while (u.next < u.order.length && u.order[u.next].d <= u.front) {
      const c = u.order[u.next++];
      if (Math.random() < 0.3) crackle(c);
    }
    // the water behind the front keeps spitting
    for (let i = 0; i < 1 + u.next / 60; i++) crackle(u.order[Math.floor(Math.random() * u.next)]);
    for (const e of enemiesNear(u.order[0].x, u.order[0].y, Math.min(u.front, last) + 0.5)) {
      if (u.hits.has(e)) continue;
      const c = u.water.get(waterKey(e.x, e.y));
      if (!c || c.d > u.front) continue;
      u.hits.add(e);
      fxLightningArc({ x: c.x + Math.random() - 0.5, y: c.y + Math.random() - 0.5 }, e);
      shock(u.m, u.s, e, u.order[0]);
    }
    if (u.front < last) continue;
    u.t -= dt;
    if (u.t <= 0) stormLeap(u.m, u.s, u.hits);
  }
  keepIf(surges, u => u.t > 0);
}

/** A jagged line along the water, from a square back towards where the current came from. */
function crackle(c) {
  if (!c) return;
  const pts = [];
  for (let i = 0; i < 5 && c; i++, c = c.up)
    pts.push({ x: c.x + (Math.random() - 0.5) * 0.25, y: c.y + (Math.random() - 0.5) * 0.25, z: 2 });
  // now and then an arc jumps clear of the water
  const leap = Math.random() < 0.25;
  if (leap)
    pts.forEach((p, i) => (p.z = 2 + Math.sin((i / (pts.length - 1 || 1)) * Math.PI) * (16 + Math.random() * 18)));
  if (pts.length > 1) fxAdd({ kind: 'bolt', x: pts[0].x, y: pts[0].y, pts, w: leap ? 0.8 : 1.1, t: 0.18, dur: 0.18 });
}

// ---------- drawing ----------
function queueJets() {
  for (const b of strikes) dpush(Math.max(b.a.x + b.a.y, b.b.x + b.b.y) + 0.4).held = { strike: b };
  let prev = null; // the one before in the same jet, which is farther out
  for (const j of jets) {
    const q = prev && prev.from === j.from && prev.n === j.n - 1 ? prev : null;
    prev = j;
    if (q) queueJet(j, q);
    // the newest one is still joined to the hand
    if (j.by.channel === j.from && j.n === j.from.shot) {
      const f = j.by.face;
      queueJet({ ...j, x: j.by.x + Math.cos(f) * 0.4, y: j.by.y + Math.sin(f) * 0.4, gone: 0 }, j);
    }
  }
}
function queueJet(a, b) {
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2;
  if (!seen || seen[Math.floor(y) * MW + Math.floor(x)]) dpush(x + y + 0.1).held = { jet: a, to: b };
}
/** Height of the jet: flat out of the hand, falling at the end. */
const jetHeight = j => HAND_Z * (1 - 0.8 * Math.pow(Math.min(1, j.gone / j.s.range), 3));
function drawJet({ jet, to }) {
  const p = onFloor(jet),
    q = onFloor(to),
    y0 = p.y - jetHeight(jet) * ZS,
    y1 = q.y - jetHeight(to) * ZS,
    // it frays a little on the way, and thins with every body it has gone through
    w = (7 + 5 * (to.gone / to.s.range)) * (1 - 0.18 * to.hits.size) * ZS,
    s0 = (jet.gone ? jet.wob : 0) * w * 0.45, // no two bits lie quite in line, so it churns
    s1 = to.wob * w * 0.45;
  ctx.save();
  const line = (col, width, off, k0 = 0, k1 = 1) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p.x + (q.x - p.x) * k0, y0 + s0 + (y1 + s1 - y0 - s0) * k0 + off);
    ctx.lineTo(p.x + (q.x - p.x) * k1, y0 + s0 + (y1 + s1 - y0 - s0) * k1 + off);
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 0.4;
  line('#8fd6f5', w * 1.7, 0); // mist round it
  ctx.globalAlpha = 1;
  line('#2f7fb8', w * 1.15, 0);
  ctx.lineCap = 'round';
  line('#4ba8e1', w * 0.8, 0);
  line('#d8f0ff', w * 0.26, -w * 0.2 * (to.n % 2 ? 1 : -0.6), 0.1, 0.55 + to.wob * 0.7);
  // drops flung off its sides
  ctx.fillStyle = '#d8f0ff';
  for (let i = 0; i < 5; i++) {
    const h = Math.abs(Math.sin(to.n * 12.9 + i * 78.2) * 43.7) % 1,
      k = (i + h) / 5,
      side = (i % 2 ? 1 : -1) * w * (0.6 + h * 1.1),
      r = (1.2 + h * 1.8) * ZS;
    ctx.fillRect(p.x + (q.x - p.x) * k, y0 + (y1 - y0) * k + side, r, r);
  }
  ctx.restore();
}

/** A jagged line between two screen points, `sway` pixels off straight at most. */
function jagged(x0, y0, x1, y1, n, sway) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1,
    nx = -(y1 - y0) / len,
    ny = (x1 - x0) / len,
    pts = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      off = i % n ? (Math.random() * 2 - 1) * sway : 0;
    pts.push({ x: x0 + (x1 - x0) * k + nx * off, y: y0 + (y1 - y0) * k + ny * off });
  }
  return pts;
}
const strikeLooks = new WeakMap(); // the shape each bolt has right now; only for drawing
/** The bolt: a thick white-hot line that jumps to a new shape every moment, with arcs forking off it. */
function drawStrikeBolt(b) {
  const shape = Math.ceil(b.t * 22);
  let look = strikeLooks.get(b);
  if (!look || look.shape !== shape) {
    strikeLooks.set(b, (look = { shape, lines: [] }));
    const p = onFloor(b.a),
      q = onFloor(b.b),
      main = jagged(
        0,
        0,
        q.x - p.x,
        q.y - b.b.h * ZS - (p.y - b.a.h * ZS),
        9,
        Math.min(13 * ZS, Math.hypot(q.x - p.x, q.y - p.y) * 0.07)
      ),
      dir = Math.atan2(q.y - p.y, q.x - p.x);
    look.lines.push({ pts: main, w: 1 });
    const fork = (at, a, len, w) => {
      const pts = jagged(at.x, at.y, at.x + Math.cos(a) * len, at.y + Math.sin(a) * len, 5, 7 * ZS);
      look.lines.push({ pts, w });
      return pts;
    };
    // arcs off the line, some splitting once more
    for (let i = 1; i < 9; i++) {
      if (Math.random() < 0.2) continue;
      const side = Math.random() < 0.5 ? -1 : 1,
        a = dir + side * (0.5 + Math.random() * 0.8),
        arc = fork(main[i], a, (28 + Math.random() * 45) * ZS, 0.36);
      if (Math.random() < 0.5) fork(arc[3], a + side * 0.7, (14 + Math.random() * 20) * ZS, 0.2);
    }
    // and a burst of them where it lands
    for (let i = 0; i < 6; i++) fork(main[9], Math.random() * 6.28, (20 + Math.random() * 26) * ZS, 0.3);
  }
  const p = onFloor(b.a),
    k = Math.min(1, (b.t / STRIKE_TIME) * 1.6);
  ctx.save();
  ctx.translate(p.x, p.y - b.a.h * ZS);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [col, width, alpha] of STRIKE_COLS) {
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha * k;
    for (const l of look.lines) {
      ctx.lineWidth = Math.max(1, width * l.w * (0.4 + 0.6 * k) * ZS);
      ctx.beginPath();
      l.pts.forEach((o, i) => (i ? ctx.lineTo(o.x, o.y) : ctx.moveTo(o.x, o.y)));
      ctx.stroke();
    }
  }
  ctx.restore();
}
/** @type {[string, number, number][]} */
const STRIKE_COLS = [
  ['#3f8cff', 30, 0.22],
  ['#7fe3ff', 16, 0.75],
  ['#ffffff', 8, 1],
];

/** Puddles of water magic. Each colour is one shape, so puddles that touch read as one body of water. */
function drawPuddles(x0, x1, y0, y1) {
  if (!puddles || !puddles.length) return;
  const byFade = new Map(); // drying, half-fogged and frozen ones are drawn on their own
  for (const pd of puddles) {
    const tx = Math.floor(pd.x),
      ty = Math.floor(pd.y),
      i = ty * MW + tx;
    if (tx < x0 || tx > x1 || ty < y0 || ty > y1 || !seen[i]) continue;
    const alpha = Math.round(fogA(visFade[i]) * Math.min(1, pd.t / 3) * 10) / 10,
      p = toScreenZ(pd.x, pd.y, elevAt(tx, ty));
    const key = pd.iceUntil > time ? -alpha : alpha; // below zero: ice
    if (!byFade.has(key)) byFade.set(key, []);
    byFade.get(key).push({ x: p.x, y: p.y, r: pd.r });
  }
  for (const [alpha, list] of byFade)
    for (const [col, k, lift] of alpha < 0 ? ICE_COLS : PUDDLE_COLS) {
      ctx.globalAlpha = 0.72 * Math.abs(alpha);
      ctx.fillStyle = col;
      ctx.beginPath();
      for (const p of list) {
        const rx = Math.max(6, p.r * HW * k),
          ry = Math.max(3, p.r * HH * k);
        ctx.moveTo(p.x + rx, p.y - lift * p.r * HH);
        ctx.ellipse(p.x, p.y - lift * p.r * HH, rx, ry, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  ctx.globalAlpha = 1;
}
/** @type {[string, number, number][]} */
const ICE_COLS = [
  ['#6fa9cc', 1.05, 0],
  ['#c9e9f8', 0.86, 0],
  ['#ffffff', 0.3, 0.3],
];
/** @type {[string, number, number][]} */
const PUDDLE_COLS = [
  ['#245f8f', 1.05, 0],
  ['#4ba8e1', 0.8, 0],
  ['#8fd6f5', 0.28, 0.25],
];
