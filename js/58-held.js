// The four first element spells, which work while the left button is held (form in data/defaults.json):
//   stream  a flamethrower: burning gel pours toward the cursor,
//           sticks, and lies burning where it falls                    (firebolt)
//   whip    a water whip that lashes every `interval` seconds        (water)
//   gust    charge for `charge` seconds, then a blast that throws    (air)
//   orbit   rubble gathers behind you, a stone every `gather`
//           seconds; a tap of the button shoots one                  (earth)
// A cast is m.channel. The player's lasts while the button is held (manual); companions and scripts get one
// that runs by itself (heldCast). Gathered rubble is m.rocks and stays until shot or dropped.

const HELD_FORMS = { stream: 1, whip: 1, gust: 1, orbit: 1 };
const HELD_TAP = 0.25; // a shorter press than this shoots a stone
const WHIP_DRAW = 0.2; // seconds to materialise
const WHIP_SWING = 0.3; // seconds of one lash
const HAND_Z = 20; // height of the casting hand, in unzoomed pixels
let flames = [], // flamethrower globs
  pools = [], // burning gel on the floor
  poolTick = 0,
  whipFades = []; // whips coming apart after release

const isHeldSpell = id => !!(SP[id] && HELD_FORMS[SP[id].form]);
const rockCount = m => (m && m.rocks ? m.rocks.length : 0);

/** What a held spell costs, for menus. */
function heldCost(s) {
  if (s.form === 'stream') return (s.manaPerSecond || 0) + ' MP/S';
  return (s.mana || 0) + (s.form === 'whip' ? ' MP / LASH' : s.form === 'orbit' ? ' MP / STONE' : ' MP');
}

function heldDenied(m) {
  if (m === ctrl) {
    say(m, 'Not enough mana', '#8c8578', 0.6);
    sfx('no_mana');
  }
}

/** Start holding a spell. o.target / o.at is where a self-running cast aims. */
function startChannel(m, id, o = {}) {
  m.channel = { id, t: 0, next: 0, tick: 0, lash: null, side: 1, done: false, ...o };
}

/** A cast by a companion or a script: the spell holds itself for as long as one use takes. */
function heldCast(m, id, tx, ty, floorZ) {
  const s = SP[id];
  if (m.channel) return false;
  const cost = s.form === 'stream' ? s.manaPerSecond * 0.2 : s.mana;
  if (!canPayMana(m, cost)) {
    heldDenied(m);
    return false;
  }
  const hold =
    s.form === 'stream'
      ? 1
      : s.form === 'whip'
        ? WHIP_DRAW + WHIP_SWING
        : s.form === 'gust'
          ? (s.charge || 1) + 0.05
          : s.gather * s.max + 0.05;
  startChannel(m, id, { auto: true, left: hold, at: { x: tx, y: ty, z: floorZ } });
  return true;
}

/** The player lets go of the button. */
function releaseHeld(m) {
  const c = m && m.channel;
  if (!c || c.auto) return;
  if (SP[c.id].form === 'orbit' && c.t < HELD_TAP && rockCount(m)) {
    const w = cursorWorld();
    shootRock(m, c.id, w.x, w.y, w.z);
  }
  endChannel(m);
}

function endChannel(m) {
  const c = m.channel;
  if (!c) return;
  if (SP[c.id] && SP[c.id].form === 'whip' && c.t > 0.05) whipFades.push({ pts: whipPoints(m), t: 0.25 });
  m.channel = null;
}

/** Right click: drop the cast and any gathered rubble. */
function cancelHeld(m) {
  if (!m) return;
  endChannel(m);
  dropRocks(m);
}

function dropRocks(m) {
  if (!rockCount(m)) return;
  for (const r of m.rocks) {
    const p = rockSpot(m, r.slot);
    fx.push({ kind: 'puff', x: p.x, y: p.y, t: 0.35, c: ELCOL.earth });
  }
  m.rocks = [];
}

function resetHeld() {
  flames = [];
  pools = [];
  whipFades = [];
  for (const m of party) {
    m.channel = null;
    m.rocks = [];
  }
}

/** Where a channel points: the cursor for the player, the foe or spot it was cast at otherwise. */
function channelAim(m, c) {
  if (!c.auto) return cursorWorld();
  if (c.target && c.target.hp > 0) return { x: c.target.x, y: c.target.y, z: c.target.z || 0 };
  return c.at;
}

/** The player's channel only lasts while everything that started it is still true. */
function channelBroken(m, c) {
  if (m.hp <= 0 || m.stunT > 0) return true;
  if (c.auto) return !!(c.target && c.target.hp <= 0) || c.left <= 0;
  return !aiming || !mouse.l || m !== ctrl || m.hand !== 'spell' || m.spell !== c.id;
}

function updateHeld(dt) {
  for (const m of party) {
    if (m.hp <= 0 && rockCount(m)) m.rocks = [];
    for (const r of m.rocks || []) r.t += dt;
    if (m.rockCd > 0) m.rockCd -= dt;
    const c = m.channel;
    if (!c) continue;
    if (channelBroken(m, c)) {
      endChannel(m);
      continue;
    }
    c.t += dt;
    if (c.auto) c.left -= dt;
    withMastery(m, c.id, () => tickChannel(m, c, SP[c.id], dt));
  }
  tickFlames(dt);
  tickPools(dt);
  for (const w of whipFades) w.t -= dt;
  keepIf(whipFades, w => w.t > 0);
}

function tickChannel(m, c, s, dt) {
  const aim = channelAim(m, c);
  if (!aim) return;
  const a = Math.atan2(aim.y - m.y, aim.x - m.x);
  if (s.form !== 'orbit') m.face = a;
  if (s.form === 'stream') tickStream(m, c, s, a, dt);
  else if (s.form === 'whip') tickWhip(m, c, s, a, dt);
  else if (s.form === 'gust') tickGust(m, c, s, a);
  else tickOrbit(m, c, s, aim);
}

/** Enemies within range and half-angle of a, with nothing solid between. */
function inArc(m, a, range, arc) {
  const half = (arc * DEG) / 2;
  return enemiesNear(m.x, m.y, range).filter(e => {
    const da = Math.abs(((Math.atan2(e.y - m.y, e.x - m.x) - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    // a body close by is wider than the arc
    return (
      da <= half + Math.atan2(e.r || 0.3, Math.max(0.3, Math.hypot(e.x - m.x, e.y - m.y))) && los(m.x, m.y, e.x, e.y)
    );
  });
}

// ---------- flamethrower ----------
function tickStream(m, c, s, a, dt) {
  if (!payMana(m, s.manaPerSecond * dt)) {
    heldDenied(m);
    return endChannel(m);
  }
  practice(m, c.id, dt);
  const half = (s.arc * DEG) / 2,
    n = Math.floor((c.t + dt) * 120) - Math.floor(c.t * 120);
  for (let i = 0; i < n; i++) {
    const b = a + (rnd() - 0.5) * half * 1.7,
      life = 0.34 + rnd() * 0.1,
      v = (s.range / life) * (0.75 + rnd() * 0.3);
    flames.push({
      x: m.x + Math.cos(a) * 0.45,
      y: m.y + Math.sin(a) * 0.45,
      z: groundZ(m) + airZ(m),
      h: HAND_Z,
      vx: Math.cos(b) * v,
      vy: Math.sin(b) * v,
      t: life,
      dur: life,
      size: 0.85 + rnd() * 0.55,
      seed: rnd() * 6.28,
      // some globs fall out of the stream early and dribble
      sag: rnd() < 0.18 ? 2.2 : 1,
      src: m,
      // one in a few stays where it lands
      pool: i % 5 === 0 ? { life: s.poolTime, dps: s.poolDamagePerSecond, burn: s.burnTime } : null,
    });
  }
  c.tick -= dt;
  if (c.tick > 0) return;
  c.tick = 0.2;
  if (c.sound === undefined || c.t - c.sound > 0.55) {
    c.sound = c.t;
    sfx('cast_fire', m);
  }
  for (const e of inArc(m, a, s.range, s.arc)) {
    e.lastBy = m;
    e.hosedAt = time;
    spellHit(e, s, 'fire', m, s.damagePerSecond * 0.2);
  }
  // the floor catches here and there where the flame reaches
  const d = 1.2 + rnd() * (s.range - 1.2),
    b = a + (rnd() - 0.5) * half,
    x = m.x + Math.cos(b) * d,
    y = m.y + Math.sin(b) * d;
  if (!solidAt(x, y) && los(m.x, m.y, x, y)) igniteTile(Math.floor(x), Math.floor(y), false, m, 0.2);
}

function tickFlames(dt) {
  for (const f of flames) {
    f.t -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    const drag = Math.pow(0.35, dt),
      age = 1 - Math.max(0, f.t) / f.dur;
    f.vx *= drag;
    f.vy *= drag;
    // heavy stuff: it leaves the hand flat and drops to the floor
    f.h = Math.max(0, HAND_Z * (1 - age * age * f.sag));
    if (solidAt(f.x, f.y)) {
      f.x -= f.vx * dt; // it sticks at the foot of what it hit
      f.y -= f.vy * dt;
      f.t = 0;
    }
    if (f.t <= 0 && f.pool) addPool(f);
  }
  keepIf(flames, f => f.t > 0);
}

/** Leave burning gel where a glob came down, or feed the pool already there. */
function addPool(f) {
  if (solidAt(f.x, f.y)) return;
  const near = pools.find(p => p.z === f.z && Math.hypot(p.x - f.x, p.y - f.y) < 0.45);
  if (near) {
    near.t = f.pool.life;
    near.src = f.src;
    return;
  }
  pools.push({
    x: f.x,
    y: f.y,
    z: f.z,
    t: f.pool.life,
    dps: f.pool.dps,
    burn: f.pool.burn,
    r: 0.45 + rnd() * 0.15,
    seed: f.seed,
    src: f.src,
  });
  if (pools.length > 60) pools.shift();
}

/** Standing in the gel burns, and it comes away stuck to you. Pools do not stack, with each other or the stream. */
function tickPools(dt) {
  for (const p of pools) p.t -= dt;
  keepIf(pools, p => p.t > 0);
  poolTick -= dt;
  if (poolTick > 0 || !pools.length) return;
  poolTick = 0.5;
  for (const e of ents) {
    if (e.hp <= 0 || e.lift > 4 || time - (e.hosedAt ?? -1) < 0.4) continue;
    const p = pools.find(p => Math.hypot(p.x - e.x, p.y - e.y) <= p.r + (e.r || 0.3));
    if (!p) continue;
    e.lastBy = p.src;
    e.burn = Math.max(e.burn || 0, p.burn);
    damage(e, p.dps * 0.5, { x: e.x, y: e.y, src: p.src }, { col: ELCOL.fire, kb: 0, by: p.src });
  }
}

/** Water washes the gel away. */
function dousePools(x, y, r) {
  keepIf(pools, p => Math.hypot(p.x - x, p.y - y) > r + p.r);
}

// ---------- water whip ----------
function tickWhip(m, c, s, a, dt) {
  c.a = a;
  if (c.lash) {
    const l = c.lash;
    l.t += dt;
    if (!l.hit && l.t >= WHIP_SWING * 0.5) {
      l.hit = true;
      whipStrike(m, s, l.a);
    }
    if (l.t >= WHIP_SWING) c.lash = null;
  }
  if (c.t >= Math.max(WHIP_DRAW, c.next) && !c.lash) {
    if (!payMana(m, s.mana)) {
      heldDenied(m);
      return endChannel(m);
    }
    practice(m, c.id);
    c.next = c.t + s.interval;
    c.side = -c.side;
    c.lash = { t: 0, a, hit: false };
    sfx('cast_water', m);
  }
}

function whipStrike(m, s, a) {
  for (const e of inArc(m, a, s.range, s.arc)) {
    e.lastBy = m;
    spellHit(e, s, 'water', m);
    emitWaterSplash(e.x, e.y, 5, false);
  }
  const half = (s.arc * DEG) / 2;
  for (let k = -2; k <= 2; k++) {
    const b = a + (half * k) / 2,
      x = m.x + Math.cos(b) * s.range * 0.8,
      y = m.y + Math.sin(b) * s.range * 0.8;
    if (solidAt(x, y)) continue;
    douseFire(x, y, 0.8, 10);
    emitWaterSplash(x, y, 2, k === 0);
  }
}

/** The whip as points from the hand to the tip: {x, y, h} with h the height above the floor in pixels. */
function whipPoints(m) {
  const c = m.channel,
    s = SP[c.id],
    pts = [],
    N = 16,
    a = c.a ?? m.face,
    grow = Math.min(1, c.t / WHIP_DRAW),
    l = c.lash,
    half = (s.arc * DEG) / 2,
    p = l ? Math.min(1, l.t / WHIP_SWING) : 0,
    ease = p * p * (3 - 2 * p);
  for (let i = 0; i <= N; i++) {
    const k = (i / N) * grow;
    let b, d, h;
    if (l) {
      // the lash sweeps across the arc with the tip trailing behind the hand
      const q = clamp(ease * 1.35 - k * 0.35, 0, 1);
      b = l.a + c.side * half * (q * 2 - 1);
      d = 0.3 + k * (s.range - 0.3);
      h = HAND_Z + Math.sin(k * Math.PI) * 10 * (1 - p) - k * 8;
    } else {
      // held ready: a loose coil hanging off the hand, rippling
      b = a + c.side * (0.5 + k * 1.3) + Math.sin(time * 7 - k * 7) * 0.22 * k;
      d = 0.3 + Math.sin(k * Math.PI * 0.75) * 1.15;
      h = HAND_Z * (1 - k) + 3 * k + Math.sin(time * 9 - k * 9) * 3 * k;
    }
    pts.push({ x: m.x + Math.cos(b) * d, y: m.y + Math.sin(b) * d, z: groundZ(m) + airZ(m), h: Math.max(1, h) });
  }
  return pts;
}

// ---------- wind current ----------
function tickGust(m, c, s, a) {
  if (c.done || c.t < (s.charge || 1)) return;
  c.done = true; // one gust for each press
  if (!payMana(m, s.mana)) return heldDenied(m);
  practice(m, c.id);
  sfx('cast_air', m);
  fxCast(m, 'air', a);
  for (const off of [-0.3, 0, 0.3]) emitAirGust(m.x, m.y, a + off, s.range / 4.2);
  for (const e of inArc(m, a, s.range, s.arc)) {
    e.lastBy = m;
    spellHit(e, s, 'air', m);
    if (e.hp > 0) loftEnemy(e, s);
  }
}

/** Throw an enemy off its feet. Heavies and bosses barely leave the ground. */
function loftEnemy(e, s) {
  const heavy = e.boss || (e.b && e.b.ai === 'heavy'),
    dur = s.airTime * (heavy ? 0.45 : 1);
  e.loft = { t: 0, dur, peak: heavy ? 10 : 38 };
  e.stunT = Math.max(e.stunT || 0, dur + 0.35);
  e.anim = null;
  e.blocking = false;
  if (e.st !== 'stun' || e.t < dur + 0.35) {
    e.st = 'stun';
    e.t = dur + 0.35;
  }
}

/** Height of a thrown body; called with the other status timers. */
function tickLoft(o, dt) {
  const l = o.loft;
  if (!l) return;
  l.t += dt;
  const p = l.t / l.dur;
  o.lift = p < 1 ? Math.sin(p * Math.PI) * l.peak : 0;
  if (p >= 1) {
    o.loft = null;
    if (seen && seen[Math.floor(o.y) * MW + Math.floor(o.x)])
      fx.push({ kind: 'puff', x: o.x, y: o.y, t: 0.35, c: '#cfd6de' });
  }
}

// ---------- rubble revolver ----------
function tickOrbit(m, c, s, aim) {
  m.rocks = m.rocks || [];
  if (c.auto && rockCount(m) >= s.max) {
    while (rockCount(m)) {
      m.rockCd = 0;
      shootRock(m, c.id, aim.x, aim.y, aim.z);
    }
    return endChannel(m);
  }
  if (rockCount(m) >= s.max || c.t < c.next + s.gather) return;
  if (!payMana(m, s.mana)) {
    if (!c.done) heldDenied(m);
    c.done = true;
    return;
  }
  c.next += s.gather;
  const used = new Set(m.rocks.map(r => r.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  // torn out of the floor beside you
  const b = rnd() * Math.PI * 2,
    from = { x: m.x + Math.cos(b) * 0.9, y: m.y + Math.sin(b) * 0.9 };
  m.rocks.push({ slot, t: 0, from, seed: rnd() * 6.28 });
  fx.push({ kind: 'puff', x: from.x, y: from.y, t: 0.3, c: ELCOL.earth });
}

function shootRock(m, id, tx, ty, floorZ) {
  if (!rockCount(m) || m.rockCd > 0) return;
  m.rockCd = 0.12;
  m.rocks.shift();
  const a = Math.atan2(ty - m.y, tx - m.x);
  m.face = a;
  withMastery(m, id, () => {
    sfx('cast_earth', m);
    castFormBolts(m, id, { ...SP[id], count: 1 }, 'earth', tx, ty, floorZ, a);
  });
  practice(m, id);
}

/** The world spot the ring of stones is centred on: just behind the caster. */
const ringCentre = m => ({ x: m.x - Math.cos(m.face) * 0.5, y: m.y - Math.sin(m.face) * 0.5 });

/** Where a ring slot is: on the floor plan and as a screen offset from the ring's centre (unzoomed pixels). */
function rockSpot(m, slot) {
  const max = (SP.earth && SP.earth.max) || 6,
    a = (slot / max) * Math.PI * 2 - Math.PI / 2 + time * 0.7,
    c = ringCentre(m);
  return { x: c.x, y: c.y, dx: Math.cos(a) * 34, dy: Math.sin(a) * 30 - 36 };
}

// ---------- drawing ----------
const onFloor = p => toScreenZ(p.x, p.y, p.z);

/** Add the held spells' pieces to the depth-sorted draw list (js/12-render.js). */
function queueHeld() {
  for (const f of flames) if (!seen || seen[Math.floor(f.y) * MW + Math.floor(f.x)]) dpush(f.x + f.y + 0.05).held = f;
  for (const w of whipFades) queueWhip(w.pts, w.t / 0.25);
  // under the feet of whoever stands in it
  for (const p of pools)
    if (!seen || seen[Math.floor(p.y) * MW + Math.floor(p.x)]) dpush(p.x + p.y - 0.45).held = { gel: p };
  for (const m of party) {
    if (m.hp <= 0) continue;
    if (m.channel && SP[m.channel.id].form === 'whip' && m.channel.t > 0) queueWhip(whipPoints(m), 1);
    if (m.channel && SP[m.channel.id].form === 'gust' && !m.channel.done) dpush(m.x + m.y + 0.4).held = { charge: m };
    for (const r of m.rocks || []) {
      const c = ringCentre(m);
      dpush(c.x + c.y + (m.z || 0) * 0.35).held = { rock: r, m };
    }
  }
}

/** A whip goes into the draw list a piece at a time, so walls and bodies can cover part of it. */
function queueWhip(pts, alpha) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    dpush((a.x + a.y + b.x + b.y) / 2 + 0.05).held = { seg: [a, b], k: i / pts.length, alpha };
  }
}

function drawHeld(o) {
  if (o.seg) drawWhipSegment(o);
  else if (o.rock) drawRingStone(o.m, o.rock);
  else if (o.charge) drawCharge(o.charge);
  else if (o.gel) drawNapalm(o.gel);
  else drawFlamePuff(o);
}

/** A ragged blob of n points around (x, y). */
function blob(x, y, r, squash, seed, n = 10) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = seed + (i / n) * Math.PI * 2,
      rr = r * (i % 2 ? 0.76 : 1.14);
    if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * squash);
    else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * squash);
  }
  ctx.closePath();
  ctx.fill();
}

function drawFlamePuff(f) {
  const q = onFloor(f),
    age = 1 - f.t / f.dur,
    r = (3 + age * 10) * f.size * ZS,
    y = q.y - f.h * ZS,
    col = age < 0.16 ? '#ffe9a3' : age < 0.45 ? '#ffa62b' : age < 0.8 ? '#f0641a' : '#b8321a';
  ctx.save();
  // black smoke rolling off the far end of the stream
  if (age > 0.45 && f.seed < 1.6) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#1c1917';
    blob(q.x + Math.sin(f.seed * 9) * 6, y - (10 + age * 26) * ZS, r * 0.85, 0.85, f.seed * 3, 8);
  }
  ctx.globalAlpha = 0.95;
  // a dark skin around the burning gel
  ctx.fillStyle = '#7a1f12';
  blob(q.x, y + 1.5, r * 1.16, 0.85, f.seed);
  ctx.fillStyle = col;
  blob(q.x, y, r * 0.95, 0.85, f.seed);
  if (age < 0.7) {
    ctx.fillStyle = '#ffd86b';
    blob(q.x - r * 0.2, y - r * 0.2, r * 0.42, 0.85, f.seed + 2, 8);
  }
  ctx.restore();
}

function drawNapalm(p) {
  const q = onFloor(p),
    fade = Math.min(1, p.t),
    w = p.r * 40 * ZS,
    wind = (weather && weather.wind) || 0;
  ctx.save();
  ctx.globalAlpha = 0.85 * fade;
  ctx.fillStyle = '#35100a';
  blob(q.x, q.y, w, 0.5, p.seed, 12);
  ctx.fillStyle = '#e8561a';
  blob(q.x, q.y, w * (0.62 + 0.05 * Math.sin(time * 9 + p.seed)), 0.5, p.seed + 1, 12);
  ctx.restore();
  drawFlameCluster(q.x, q.y, p.t > 1.2 ? 'med' : 'low', p.seed, 0.85, fade, wind);
}

function drawWhipSegment({ seg: [a, b], k, alpha }) {
  const p = onFloor(a),
    q = onFloor(b),
    w = (8 - 5.5 * k) * ZS;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  const pass = (col, width, lift) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - a.h * ZS - lift);
    ctx.lineTo(q.x, q.y - b.h * ZS - lift);
    ctx.stroke();
  };
  pass(FX_INK, w + 2.5, 0);
  pass('#4ba8e1', w, 0);
  pass('#d8f0ff', w * 0.35, w * 0.2);
  // a bead of water thrown off now and then
  if (Math.sin(k * 47 + time * 13) > 0.86) {
    ctx.fillStyle = '#7cc6ee';
    ctx.beginPath();
    ctx.arc(q.x + Math.sin(k * 31) * 6, q.y - b.h * ZS - 5 - Math.cos(time * 8 + k * 9) * 3, 1.8 * ZS, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A lump of rubble centred on screen point (x, y). */
function drawStone(x, y, size, seed) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = seed + (i / 6) * Math.PI * 2,
      r = size * (0.78 + 0.3 * Math.abs(Math.sin(seed * 7 + i * 2.6)));
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.85 });
  }
  poly(pts, '#8d7458', FX_INK);
  poly([pts[3], pts[4], pts[5], { x, y }], '#c4a67c');
  poly([pts[0], pts[1], pts[2], { x, y }], '#5e4a36');
}

function drawRingStone(m, r) {
  const spot = rockSpot(m, r.slot),
    z = groundZ(m) + airZ(m),
    q = toScreenZ(spot.x, spot.y, z),
    k = Math.min(1, r.t / 0.3),
    e = k * (2 - k),
    s = toScreenZ(r.from.x, r.from.y, z);
  const x = s.x + (q.x + spot.dx * ZS - s.x) * e,
    y = s.y + (q.y + spot.dy * ZS - s.y) * e;
  drawStone(x, y, 7 * ZS, r.seed);
}

/** Wind gathering round the caster while the gust charges. */
function drawCharge(m) {
  const c = m.channel;
  if (!c) return;
  const p = Math.min(1, c.t / (SP[c.id].charge || 1)),
    q = toScreenZ(m.x, m.y, groundZ(m) + airZ(m));
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = time * (5 + 7 * p) + (i * Math.PI) / 2,
      r = (30 - 14 * p + i * 2) * ZS;
    ctx.globalAlpha = 0.35 + 0.6 * p;
    ctx.strokeStyle = i % 2 ? '#ffffff' : '#cfd6de';
    ctx.lineWidth = 1.5 + 2 * p;
    ctx.beginPath();
    ctx.ellipse(q.x, q.y - (6 + i * 9) * ZS, r, r * 0.45, 0, a, a + 1.6 + p);
    ctx.stroke();
  }
  ctx.restore();
}

/** The tag by the cursor while a held spell is readied and the button is down. */
function drawHeldPreview(m, id) {
  const s = SP[id],
    c = m.channel;
  let text = s.name.toUpperCase() + '  ' + heldCost(s);
  if (s.form === 'gust' && c && !c.done) text += '  ' + Math.round(Math.min(1, c.t / s.charge) * 100) + '%';
  if (s.form === 'orbit') text += '  ' + rockCount(m) + '/' + s.max + (rockCount(m) ? '  TAP TO SHOOT' : '');
  drawUiTag(mouse.sx, mouse.sy - 24, text, { color: ELCOL[spellEl(id)] });
}
