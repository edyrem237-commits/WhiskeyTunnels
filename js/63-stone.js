// The two higher earth spells. Numbers in `spells.petrify` and `spells.stone_moon` (data/defaults.json).
// Petrify: a short cone toward the cursor, stopped by walls. Each hit adds a stage: slowed, slowed more, then stone
// for `freeze` seconds. Stages fade after `fade` seconds without a hit; after the stone breaks, `rest` seconds of immunity.
// Stone Moon: held like Rubble Revolver (js/58-held.js) to tear `max` big chunks out of the ground. On release they
// circle the caster for `duration` seconds, then each flies off the way it was going.
const STONE_SPELLS = { petrify: 1, stone_moon: 1 };
const MOON_Z = 24; // height the chunks fly at, in unzoomed pixels
let stoneShots = [], // flung chunks
  stoneFlashes = [], // Petrify casts: the cone lit on the ground, and dust on whoever it took
  stoneBits = [], // soil, grass and stones off a broken chunk
  stoneBreaks = [], // the latest breaks, for the guests
  stoneSeq = 0,
  stoneSeen = 0; // on a guest, the last flash shown

const stoneHeavy = e => !!(e.boss || (e.b && e.b.ai === 'heavy'));

/** How fast a petrifying enemy still moves. */
function stoneMul(e) {
  if (!e.stone || e.stone > 2) return 1;
  const s = SP.petrify;
  return 1 - (stoneHeavy(e) ? s.heavySlow : s.slow)[e.stone - 1];
}

/** One more stage on an enemy. False while it is stone already or still immune. */
function petrifyFoe(e, m, s) {
  if (e.hp <= 0 || e.stoneT > 0 || e.stoneRest > time) return false;
  e.stone = Math.min(3, (e.stone || 0) + 1);
  e.stoneFade = s.fade;
  e.lastBy = m;
  e.aggro = true;
  if (e.stone === 3) {
    e.stoneT = stoneHeavy(e) ? s.heavyFreeze : s.freeze;
    e.anim = null;
    e.blocking = false;
    holdStone(e, 0);
  }
  return true;
}

/** The cone from m along a as ground points, cut short where walls stand. */
function petrifyCone(m, s, a) {
  const half = (s.arc * DEG) / 2,
    pts = [[m.x, m.y]];
  for (let i = 0; i <= 10; i++) {
    const b = a - half + (i / 10) * half * 2;
    let d = 0;
    while (d < s.range && !solidAt(m.x + Math.cos(b) * (d + 0.2), m.y + Math.sin(b) * (d + 0.2))) d += 0.2;
    pts.push([+(m.x + Math.cos(b) * d).toFixed(2), +(m.y + Math.sin(b) * d).toFixed(2)]);
  }
  return pts;
}

/** Nothing flies: every enemy in the cone takes its stage at once. */
function castPetrify(m, s, a) {
  const hits = inArc(m, a, s.range, s.arc)
    .filter(e => petrifyFoe(e, m, s))
    .map(e => [+e.x.toFixed(2), +e.y.toFixed(2), +(e.z || 0).toFixed(2)]);
  stoneFlashes.push({ id: ++stoneSeq, z: groundZ(m), pts: petrifyCone(m, s, a), hits, t: 0.4 });
}

function holdStone(e, dt) {
  e.stoneT -= dt;
  if (e.stoneT > 0) {
    e.st = 'stun';
    e.t = e.stunT = Math.max(e.stunT || 0, 0.15);
    e.kx = e.ky = 0;
    return;
  }
  e.stoneT = e.stone = 0;
  e.stoneRest = time + SP.petrify.rest;
  fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.4, c: '#a8a49a' });
}

// ---------- Stone Moon ----------
/** While the button is held: a chunk every `gather` seconds, `max` at most. */
function tickMoon(m, c, s) {
  m.moonRocks = m.moonRocks || 0;
  if (m.moonRocks >= s.max || c.t < c.next + s.gather) return;
  if (!payMana(m, s.mana)) {
    if (!c.done) heldDenied(m);
    c.done = true;
    return;
  }
  c.next += s.gather;
  c.acted = true;
  m.moonRocks++;
  practice(m, c.id);
  sfx('cast_earth', m);
  fx.push({ kind: 'puff', x: m.x, y: m.y, t: 0.35, c: ELCOL.earth });
}

/** The button is let go: what has been gathered goes into orbit. */
function launchMoon(m, s) {
  const n = m.moonRocks || 0;
  m.moonRocks = 0;
  if (!n || m.hp <= 0) return;
  m.moon = { t0: time, until: time + s.duration, n, s: { ...s }, hit: new Map() };
}

/** Where chunk i of a moon is, and the way it is going. */
function moonChunk(m, i) {
  const o = m.moon,
    a = (i / o.n) * Math.PI * 2 + (time - o.t0) * o.s.spin;
  return { x: m.x + Math.cos(a) * o.s.orbit, y: m.y + Math.sin(a) * o.s.orbit, dx: -Math.sin(a), dy: Math.cos(a) };
}

function moonHit(e, m, s, dmg, from) {
  e.lastBy = m;
  e.aggro = true;
  spellHit(e, { ...s, damage: dmg }, 'earth', from);
}

function tickOrbitingMoon(m) {
  const o = m.moon,
    near = enemiesNear(m.x, m.y, o.s.orbit + 2);
  for (let i = 0; i < o.n; i++) {
    const p = moonChunk(m, i);
    for (const e of near) {
      if (e.hp <= 0 || (o.hit.get(e) || 0) > time) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) > o.s.size + (e.r || 0.3) || !los(m.x, m.y, e.x, e.y)) continue;
      o.hit.set(e, time + o.s.hitGap);
      moonHit(e, m, o.s, o.s.damage, { x: m.x, y: m.y, src: m });
    }
  }
  if (time < o.until) return;
  for (let i = 0; i < o.n; i++) {
    const p = moonChunk(m, i),
      z = groundZ(m) + airZ(m);
    // one already inside a wall breaks there
    if (solidAt(p.x, p.y) || !los(m.x, m.y, p.x, p.y)) {
      breakChunk({ x: m.x, y: m.y, z: groundZ(m) + airZ(m) });
      continue;
    }
    stoneShots.push({ x: p.x, y: p.y, z, vx: p.dx * o.s.flingSpeed, vy: p.dy * o.s.flingSpeed, by: m, s: o.s, t: o.s.flingLife, hit: new Set(), v: i }); // prettier-ignore
  }
  m.moon = null;
}

/** A chunk comes apart: clods of soil, tufts of grass and its stones. */
function burstChunk(x, y, z) {
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2,
      v = 0.6 + Math.random() * 2;
    stoneBits.push({ x, y, z, h: MOON_Z + Math.random() * 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: 30 + Math.random() * 90, kind: i % 4 === 3 ? 'stone' : i % 4 === 2 ? 'grass' : 'soil', size: 2.2 + Math.random() * 2.8, t: 0.7 + Math.random() * 0.5 }); // prettier-ignore
  }
}
function breakChunk(p) {
  const z = p.z ?? groundZ(p);
  burstChunk(p.x, p.y, z);
  stoneBreaks.push([++stoneSeq, +p.x.toFixed(2), +p.y.toFixed(2), +z.toFixed(2)]);
  if (stoneBreaks.length > 8) stoneBreaks.shift();
  fx.push({ kind: 'puff', x: p.x, y: p.y, t: 0.4, c: '#6b5138' });
  sfx('cast_earth', p);
}
function tickStoneBits(dt) {
  for (const b of stoneBits) {
    b.t -= dt;
    b.vh -= 320 * dt;
    b.h += b.vh * dt;
    if (b.h <= 0) {
      // it lands and lies there until it is gone
      b.h = 0;
      b.vx = b.vy = b.vh = 0;
    }
    const x = b.x + b.vx * dt,
      y = b.y + b.vy * dt;
    if (!solidAt(x, y)) {
      b.x = x;
      b.y = y;
    }
  }
  keepIf(stoneBits, b => b.t > 0);
}

function tickStoneShots(dt) {
  for (const r of stoneShots) {
    r.t -= dt;
    // small steps, so a fast chunk cannot pass through a wall or a body
    const n = Math.max(1, Math.ceil((r.s.flingSpeed * dt) / 0.2));
    for (let k = 0; k < n && r.t > 0; k++) {
      const x = r.x + (r.vx * dt) / n,
        y = r.y + (r.vy * dt) / n;
      if (solidAt(x, y)) {
        breakChunk(r);
        r.broke = true;
        r.t = 0;
        break;
      }
      r.x = x;
      r.y = y;
      for (const e of enemiesNear(x, y, 2)) {
        if (e.hp <= 0 || r.hit.has(e) || Math.hypot(e.x - x, e.y - y) > r.s.size + (e.r || 0.3)) continue;
        r.hit.add(e);
        moonHit(e, r.by, r.s, r.s.flingDamage, { x: x - r.vx * 0.1, y: y - r.vy * 0.1, src: r.by });
      }
    }
  }
  for (const r of stoneShots) if (r.t <= 0 && !r.broke) breakChunk(r);
  keepIf(stoneShots, r => r.t > 0);
}

// ---------- each frame ----------
function tickStone(dt) {
  for (const m of party) {
    if (m.hp <= 0) {
      m.moon = null;
      m.moonRocks = 0;
    } else if (m.moon) withMastery(m, 'stone_moon', () => tickOrbitingMoon(m));
  }
  tickStoneShots(dt);
  tickStoneBits(dt);
  for (const w of stoneFlashes) w.t -= dt;
  keepIf(stoneFlashes, w => w.t > 0);
  for (const e of ents) {
    if (e.stoneT > 0) holdStone(e, dt);
    else if (e.stone && (e.stoneFade -= dt) <= 0) e.stone = 0;
  }
}

function resetStone() {
  stoneShots = [];
  stoneFlashes = [];
  stoneBits = [];
  stoneBreaks = [];
  for (const m of party) {
    m.moon = null;
    m.moonRocks = 0;
  }
}

// ---------- a guest's earth spells ----------
/** What a guest sends: the spell in hand, whether the button is down and how many casts it has let go of. */
const packStoneInput = () =>
  ctrl && STONE_SPELLS[ctrl.spell]
    ? { s: ctrl.spell, h: ctrl.hand === 'spell' && aiming && mouse.l ? 1 : 0, n: MP.stoneFired || 0 }
    : null;

/** The host plays it, checked like anything else a guest sends. */
function stoneHandNet(m) {
  const I = m.netIn,
    V = I && I.stone;
  if (!V || !STONE_SPELLS[V.s] || !magicSpellUnlocked(m, V.s)) return;
  const was = m.stoneFired ?? V.n;
  m.stoneFired = V.n;
  if (V.s === 'petrify') {
    if (V.n !== was && Number.isFinite(I.ax)) castSpell(m, V.s, I.ax, I.ay, I.az);
    return;
  }
  const c = m.channel;
  if (V.h && !c && !m.stoneDown) startChannel(m, V.s, { net: true });
  // let go counts the cast up; anything else that drops the button is a cancel
  if (!V.h && c && c.net) V.n !== was ? releaseHeld(m) : cancelHeld(m);
  m.stoneDown = !!V.h;
}

/** For the guests: chunks gathering or circling, and the flung ones. */
const packStone = () => ({
  m: party.map(m => (m.moon ? [m.moonRocks || 0, m.moon.n, m.moon.t0, m.moon.until] : [m.moonRocks || 0])),
  s: stoneShots.map(r => [+r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2), r.v]),
  b: stoneBreaks,
  f: stoneFlashes,
});
function applyStone(v) {
  if (!v) return;
  party.forEach((m, i) => {
    const [gathered, n, t0, until] = v.m[i] || [0];
    m.moonRocks = gathered;
    m.moon = n ? { n, t0, until, s: SP.stone_moon, hit: new Map() } : null;
  });
  for (const [seq, x, y, z] of v.b || [])
    if (seq > stoneSeq) {
      stoneSeq = seq;
      burstChunk(x, y, z);
    }
  for (const w of v.f || [])
    if (w.id > stoneSeen) {
      stoneSeen = w.id;
      stoneFlashes.push({ ...w });
    }
  stoneShots = v.s.map(([x, y, z, n]) => ({ v: n, x, y, z, vx: 0, vy: 0, t: 1, s: SP.stone_moon, hit: new Set() }));
}

// ---------- drawing ----------
const stoneImages = new WeakMap();
/** A drawn enemy's frame turned grey for its stage. Composited, not ctx.filter, which iPhones lack. */
function stoneImage(image, stage) {
  let made = stoneImages.get(image);
  if (!made) stoneImages.set(image, (made = []));
  if (made[stage]) return made[stage];
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0);
  g.globalCompositeOperation = 'saturation';
  g.globalAlpha = [0.55, 0.85, 1][stage - 1];
  g.fillStyle = '#808080';
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = [0.14, 0.3, 0.48][stage - 1];
  g.fillStyle = '#77736a';
  g.fillRect(0, 0, c.width, c.height);
  // the blend above also paints round the figure: cut back to its outline
  g.globalCompositeOperation = 'destination-in';
  g.globalAlpha = 1;
  g.drawImage(image, 0, 0);
  return (made[stage] = c);
}
/** The same for an enemy drawn as plain boxes. */
const stoneColor = (col, stage) => (stage ? ['#857c6e', '#827d73', '#7c786f'][stage - 1] : col);

function queueStone() {
  for (const w of stoneFlashes) {
    const [x, y] = w.pts[0];
    dpush(x + y - SP.petrify.range * 1.5).held = { flash: w };
    for (const [hx, hy, hz] of w.hits) dpush(hx + hy + 0.1).held = { crust: { x: hx, y: hy, z: hz }, w };
  }
  for (const r of stoneShots) dpush(r.x + r.y + 0.1).held = { chunk: r, v: r.v };
  for (const b of stoneBits) dpush(b.x + b.y + 0.05).held = { bit: b };
  for (const m of party) {
    if (m.hp <= 0) continue;
    for (let i = 0; i < (m.moonRocks || 0); i++) {
      const a = (i / SP.stone_moon.max) * Math.PI * 2 + time,
        x = m.x + Math.cos(a) * 0.8,
        y = m.y + Math.sin(a) * 0.8;
      dpush(x + y + (m.z || 0) * 0.35).held = { chunk: { x, y, z: groundZ(m) + airZ(m) }, v: i };
    }
    if (m.moon)
      for (let i = 0; i < m.moon.n; i++) {
        const p = moonChunk(m, i);
        dpush(p.x + p.y + (m.z || 0) * 0.35).held = { chunk: { x: p.x, y: p.y, z: groundZ(m) + airZ(m) }, v: i }; // prettier-ignore
      }
  }
}

// Four pieces of ground torn up: the top edge of grass (left to right), the soil hanging under it, the stones stuck in
// it (x, y, size) and the blades (x, height). Units of the chunk's size.
const TURF = [
  {
    top: [
      [-1.05, -0.3],
      [-0.55, -0.62],
      [0.2, -0.5],
      [0.8, -0.68],
      [1.1, -0.25],
    ],
    soil: [
      [0.8, 0.25],
      [0.45, 0.4],
      [0.15, 0.95],
      [-0.25, 0.55],
      [-0.75, 0.4],
    ],
    stones: [
      [-0.4, 0.15, 0.24],
      [0.45, 0.05, 0.16],
    ],
    blades: [
      [-0.7, 0.4],
      [-0.15, 0.55],
      [0.5, 0.35],
      [0.85, 0.45],
    ],
  },
  {
    top: [
      [-0.75, -0.62],
      [-0.2, -0.85],
      [0.35, -0.72],
      [0.78, -0.45],
    ],
    soil: [
      [0.9, 0.15],
      [0.5, 0.75],
      [0, 0.7],
      [-0.35, 1.1],
      [-0.8, 0.35],
    ],
    stones: [
      [0.15, 0.2, 0.42],
      [-0.35, 0.65, 0.17],
    ],
    blades: [
      [-0.5, 0.3],
      [0.1, 0.4],
      [0.55, 0.28],
    ],
  },
  {
    top: [
      [-1.3, -0.2],
      [-0.7, -0.45],
      [0, -0.32],
      [0.65, -0.48],
      [1.3, -0.15],
    ],
    soil: [
      [0.95, 0.3],
      [0.35, 0.35],
      [0.05, 0.65],
      [-0.55, 0.3],
      [-1.05, 0.25],
    ],
    stones: [
      [-0.75, 0.05, 0.15],
      [-0.05, 0.15, 0.2],
      [0.65, 0.08, 0.22],
    ],
    blades: [
      [-0.95, 0.65],
      [-0.55, 0.45],
      [0.2, 0.75],
      [0.45, 0.5],
      [1, 0.4],
    ],
  },
  {
    top: [
      [-0.9, -0.5],
      [-0.3, -0.48],
      [0.15, -0.8],
      [0.95, -0.4],
    ],
    soil: [
      [0.75, 0.1],
      [1, 0.55],
      [0.35, 0.55],
      [0.2, 1.15],
      [-0.15, 0.6],
      [-0.9, 0.55],
      [-0.7, 0.05],
    ],
    stones: [
      [-0.45, 0.25, 0.3],
      [0.55, 0.28, 0.24],
      [0.05, 0.68, 0.13],
    ],
    blades: [
      [-0.65, 0.35],
      [0.3, 0.6],
      [0.6, 0.3],
    ],
  },
];
/** Piece v of the ground, centred on screen point (x, y). */
function drawTurf(x, y, r, v) {
  const T = TURF[v % TURF.length],
    P = ([px, py]) => ({ x: x + px * r, y: y + py * r }),
    first = T.top[0],
    last = T.top[T.top.length - 1];
  // the soil, darker underneath
  poly([...T.top, ...T.soil].map(P), '#5a422d', FX_INK);
  poly([last, ...T.soil, first].map(P), '#3f2d20');
  poly([first, T.top[1], [0, 0.1], T.soil[T.soil.length - 1]].map(P), '#755838');
  for (const [sx, sy, k] of T.stones) drawStoneInSoil(x + sx * r, y + sy * r, k * r, sx * 9 + v);
  // the turf: a thick lip of grass with tufts hanging over the edge
  const lip = [...T.top].reverse().map(([px, py], i) => [px * 0.94, py + (i % 2 ? 0.42 : 0.26)]);
  poly([...T.top, ...lip].map(P), '#4d6130', FX_INK);
  poly([...T.top, ...[...T.top].reverse().map(([px, py]) => [px * 0.9, py + 0.14])].map(P), '#6f8a3e');
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, r * 0.11);
  T.blades.forEach(([bx, h], i) => {
    // stand each blade on the top edge above bx
    let k = 0;
    while (k < T.top.length - 2 && T.top[k + 1][0] < bx) k++;
    const [ax, ay] = T.top[k],
      [cx, cy] = T.top[k + 1],
      base = ay + ((bx - ax) / (cx - ax)) * (cy - ay) + 0.06;
    ctx.strokeStyle = i % 2 ? '#8aa24c' : '#5f7a36';
    for (const lean of [-0.18, 0.04, 0.22]) {
      ctx.beginPath();
      ctx.moveTo(x + bx * r, y + base * r);
      ctx.lineTo(x + (bx + lean) * r, y + (base - h * (lean ? 0.75 : 1)) * r);
      ctx.stroke();
    }
  });
}
function drawStoneInSoil(x, y, r, seed) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = seed + (i / 6) * Math.PI * 2,
      k = r * (0.8 + 0.3 * Math.abs(Math.sin(seed * 5 + i * 2.1)));
    pts.push({ x: x + Math.cos(a) * k, y: y + Math.sin(a) * k * 0.8 });
  }
  poly(pts, '#8b877d', FX_INK);
  poly([pts[3], pts[4], pts[5], { x, y }], '#b4b0a4');
}

function drawBit({ bit: b }) {
  const q = toScreenZ(b.x, b.y, b.z),
    y = q.y - b.h * ZS,
    r = b.size * ZS;
  ctx.save();
  ctx.globalAlpha = Math.min(1, b.t / 0.3);
  if (b.kind === 'stone') drawStoneInSoil(q.x, y, r, b.size * 7);
  else if (b.kind === 'grass') {
    ctx.strokeStyle = '#7f9945';
    ctx.lineWidth = 1.5 * ZS;
    ctx.beginPath();
    for (const lean of [-1, 0, 1]) {
      ctx.moveTo(q.x, y);
      ctx.lineTo(q.x + lean * r, y - r * 1.6);
    }
    ctx.stroke();
  } else poly([{ x: q.x - r, y }, { x: q.x, y: y - r * 0.8 }, { x: q.x + r, y: y + r * 0.1 }, { x: q.x, y: y + r * 0.7 }], '#5a422d', FX_INK); // prettier-ignore
  ctx.restore();
}

/** The lit cone, and stone creeping up whoever it took. Both stay where they are. */
function drawPetrifyFlash({ flash, crust, w }) {
  ctx.save();
  if (flash) {
    ctx.globalAlpha = 0.28 * Math.max(0, (flash.t - 0.2) / 0.2);
    poly(flash.pts.map(([x, y]) => toScreenZ(x, y, flash.z)), '#c9c6bc'); // prettier-ignore
  } else {
    const q = toScreenZ(crust.x, crust.y, crust.z),
      p = 1 - w.t / 0.4;
    ctx.globalAlpha = 1 - p;
    for (let i = 0; i < 9; i++) {
      const x = q.x + Math.sin(i * 2.4) * 13 * ZS,
        y = q.y - (p * 34 + (i % 4) * 6) * ZS;
      drawStone(x, y, (2.5 + (i % 3)) * ZS, i);
    }
  }
  ctx.restore();
}

function drawStonePiece(o) {
  if (o.bit) return drawBit(o);
  if (o.flash || o.crust) return drawPetrifyFlash(o);
  const p = o.chunk,
    q = toScreenZ(p.x, p.y, p.z);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(q.x, q.y, 12 * ZS, 6 * ZS, 0, 0, Math.PI * 2);
  ctx.fill();
  drawTurf(q.x, q.y - MOON_Z * ZS, 15 * ZS, o.v || 0);
  ctx.restore();
}

/** The cone on the ground while Petrify is aimed. */
function drawPetrifyAim(m, s) {
  const w = cursorWorld(),
    pts = petrifyCone(m, s, Math.atan2(w.y - m.y, w.x - m.x)).map(([x, y]) => toScreenZ(x, y, groundZ(m)));
  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  poly(pts, null, ELCOL.earth);
  ctx.restore();
  const cd = spellCdLeft(m, 'petrify');
  drawUiTag(mouse.sx, mouse.sy - 24, s.name.toUpperCase() + (cd > 0 ? '  CD ' + Math.ceil(cd) + 'S' : '  ' + s.mana + ' MP'), { color: ELCOL.earth }); // prettier-ignore
}
