// The two higher earth spells. Numbers in `spells.petrify` and `spells.stone_moon` (data/defaults.json).
// Petrify: a short cone toward the cursor, stopped by walls. Each hit adds a stage: slowed, slowed more, then stone
// for `freeze` seconds. Stages fade after `fade` seconds without a hit; after the stone breaks, `rest` seconds of immunity.
// Stone Moon: held like Rubble Revolver (js/58-held.js) to tear `max` big chunks out of the ground. On release they
// circle the caster for `duration` seconds, then each flies off the way it was going.
const STONE_SPELLS = { petrify: 1, stone_moon: 1 };
const MOON_Z = 24; // height the chunks fly at, in unzoomed pixels
let stoneShots = [], // flung chunks
  stoneWaves = []; // the dust of a Petrify cast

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

function castPetrify(m, s, a) {
  fxCast(m, 'earth', a);
  for (const e of inArc(m, a, s.range, s.arc)) petrifyFoe(e, m, s);
  stoneWaves.push({ x: m.x, y: m.y, z: groundZ(m) + airZ(m), a, range: s.range, arc: s.arc, t: 0.4 });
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
      breakChunk(p);
      continue;
    }
    stoneShots.push({ x: p.x, y: p.y, z, vx: p.dx * o.s.flingSpeed, vy: p.dy * o.s.flingSpeed, by: m, s: o.s, t: o.s.flingLife, hit: new Set() }); // prettier-ignore
  }
  m.moon = null;
}

function breakChunk(p) {
  for (let i = 0; i < 3; i++)
    fx.push({ kind: 'puff', x: p.x + (rnd() - 0.5) * 0.5, y: p.y + (rnd() - 0.5) * 0.5, t: 0.4, c: ELCOL.earth });
  sfx('cast_earth', p);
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
  for (const w of stoneWaves) w.t -= dt;
  keepIf(stoneWaves, w => w.t > 0);
  for (const e of ents) {
    if (e.stoneT > 0) holdStone(e, dt);
    else if (e.stone && (e.stoneFade -= dt) <= 0) e.stone = 0;
  }
}

function resetStone() {
  stoneShots = [];
  stoneWaves = [];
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
  s: stoneShots.map(r => [+r.x.toFixed(2), +r.y.toFixed(2), +r.z.toFixed(2)]),
});
function applyStone(v) {
  if (!v) return;
  party.forEach((m, i) => {
    const [gathered, n, t0, until] = v.m[i] || [0];
    m.moonRocks = gathered;
    m.moon = n ? { n, t0, until, s: SP.stone_moon, hit: new Map() } : null;
  });
  stoneShots = v.s.map(([x, y, z]) => ({ x, y, z, vx: 0, vy: 0, t: 1, s: SP.stone_moon, hit: new Set() }));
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
  for (const w of stoneWaves) {
    const p = 1 - w.t / 0.4,
      half = (w.arc * DEG) / 2;
    for (let i = 0; i < 18; i++) {
      const a = w.a - half + (i / 17) * half * 2,
        d = w.range * p * (0.7 + 0.3 * Math.abs(Math.sin(i * 7.3))),
        x = w.x + Math.cos(a) * d,
        y = w.y + Math.sin(a) * d;
      if (d > 0.4 && los(w.x, w.y, x, y)) dpush(x + y + 0.1).held = { pebble: { x, y, z: w.z }, p, i };
    }
  }
  for (const r of stoneShots) dpush(r.x + r.y + 0.1).held = { chunk: r, seed: r.x * 3 };
  for (const m of party) {
    if (m.hp <= 0) continue;
    for (let i = 0; i < (m.moonRocks || 0); i++) {
      const a = (i / SP.stone_moon.max) * Math.PI * 2 + time,
        x = m.x + Math.cos(a) * 0.8,
        y = m.y + Math.sin(a) * 0.8;
      dpush(x + y + (m.z || 0) * 0.35).held = { chunk: { x, y, z: groundZ(m) + airZ(m) }, seed: i * 1.9 };
    }
    if (m.moon)
      for (let i = 0; i < m.moon.n; i++) {
        const p = moonChunk(m, i);
        dpush(p.x + p.y + (m.z || 0) * 0.35).held = { chunk: { x: p.x, y: p.y, z: groundZ(m) + airZ(m) }, seed: i * 1.9 }; // prettier-ignore
      }
  }
}

function drawStonePiece(o) {
  const p = o.chunk || o.pebble,
    q = toScreenZ(p.x, p.y, p.z);
  ctx.save();
  if (o.chunk) {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, 12 * ZS, 6 * ZS, 0, 0, Math.PI * 2);
    ctx.fill();
    drawStone(q.x, q.y - MOON_Z * ZS, 14 * ZS, o.seed);
  } else {
    ctx.globalAlpha = 1 - o.p * 0.7;
    ctx.fillStyle = 'rgba(168,164,154,.5)';
    ctx.beginPath();
    ctx.ellipse(q.x, q.y - 6 * ZS, (5 + o.p * 9) * ZS, (3 + o.p * 5) * ZS, 0, 0, Math.PI * 2);
    ctx.fill();
    drawStone(q.x, q.y - (4 + Math.sin(o.p * Math.PI) * 14) * ZS, 3.5 * ZS, o.i);
  }
  ctx.restore();
}

/** The cone on the ground while Petrify is aimed. */
function drawPetrifyAim(m, s) {
  const w = cursorWorld(),
    a = Math.atan2(w.y - m.y, w.x - m.x),
    half = (s.arc * DEG) / 2,
    pts = [toScreenZ(m.x, m.y, groundZ(m))];
  for (let i = 0; i <= 10; i++) {
    const b = a - half + (i / 10) * half * 2;
    let d = 0;
    while (d < s.range && !solidAt(m.x + Math.cos(b) * (d + 0.2), m.y + Math.sin(b) * (d + 0.2))) d += 0.2;
    pts.push(toScreenZ(m.x + Math.cos(b) * d, m.y + Math.sin(b) * d, groundZ(m)));
  }
  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  poly(pts, null, ELCOL.earth);
  ctx.restore();
  const cd = spellCdLeft(m, 'petrify');
  drawUiTag(mouse.sx, mouse.sy - 24, s.name.toUpperCase() + (cd > 0 ? '  CD ' + Math.ceil(cd) + 'S' : '  ' + s.mana + ' MP'), { color: ELCOL.earth }); // prettier-ignore
}
