// Tornado (form `tornado`): a funnel that travels slowly to the spot aimed at. Ordinary enemies that come near are
// sucked up and spun (`e.spun`), then dropped where they are. Bosses and heavies are only slowed and pulled, and the
// party never feels it. Fire or a bomber's powder trail on its way turns it into a fire tornado.
const TORNADO_TICK = 0.5, // seconds between two bites of damage
  TORNADO_ORBIT = 4.2, // radians a second the caught go round
  TORNADO_TALL = 44; // how high they are carried, in screen pixels
let tornadoes = [],
  tornadoLifted = []; // a guest's carried enemies, to set down again

function resetTornado() {
  for (const t of tornadoes) dropTornado(t);
  tornadoes = [];
  tornadoLifted = [];
}

function castTornado(m, s, tx, ty) {
  const p = clampToRange(m, tx, ty, s.range),
    a = Math.atan2(p.y - m.y, p.x - m.x),
    x = m.x + Math.cos(a) * 0.5,
    y = m.y + Math.sin(a) * 0.5,
    open = !solidAt(x, y);
  tornadoes.push({
    m,
    s,
    x: open ? x : m.x,
    y: open ? y : m.y,
    z: groundZ(m),
    tx: p.x,
    ty: p.y,
    t: s.duration,
    tick: TORNADO_TICK,
    fire: false,
    held: [],
  });
}

/** Too big to leave the ground. */
const tooHeavy = e => !!(e.boss || e.warded || e.dummy || e.type === 'zombie_armored' || (e.b && e.b.ai === 'heavy'));

/** It goes on toward its spot, and stops at a wall or the foot of a cliff. Down a drop it carries on. */
function moveTornado(t, dt) {
  const d = Math.hypot(t.tx - t.x, t.ty - t.y);
  if (d < 0.05) return;
  const step = Math.min(d, t.s.speed * dt),
    x = t.x + ((t.tx - t.x) / d) * step,
    y = t.y + ((t.ty - t.y) / d) * step,
    z = floorZAt(Math.floor(x), Math.floor(y), t.z);
  if (solidAt(x, y) || z - t.z > MOVE.walkStep) {
    t.tx = t.x;
    t.ty = t.y;
    return;
  }
  t.x = x;
  t.y = y;
  t.z = z;
}

function tornadoFire(t) {
  if (typeof ignitePowderAt === 'function' && wavesMode() && powderNear(t.x, t.y, 0.7)) {
    ignitePowderAt(t.x, t.y, t.m); // it lights the trail as any fire does
    return true;
  }
  if (fireTiles.has(Math.floor(t.y) * MW + Math.floor(t.x))) return true;
  return zones.some(z => z.kind === 'fire' && z.pts.some(p => Math.hypot(p.x - t.x, p.y - t.y) < 0.9));
}

function catchInTornado(t) {
  if (t.held.length >= t.s.catch) return;
  for (const e of enemiesNear(t.x, t.y, t.s.catchRadius)) {
    if (e.team !== 'enemy' || e.spun || e.drop || e.loft || tooHeavy(e) || !los(t.x, t.y, e.x, e.y)) continue;
    e.spun = t;
    e.aggro = true;
    e.anim = null;
    e.tele = null;
    e.special = null;
    e.blocking = false;
    t.held.push({ e, a: Math.atan2(e.y - t.y, e.x - t.x), r: 0.35 + 0.7 * rnd(), up: 0 });
    if (t.held.length >= t.s.catch) return;
  }
}

/** The rest of them are dragged toward it; walls stop them as they would anyone. */
function pullToTornado(t, dt) {
  for (const e of enemiesNear(t.x, t.y, t.s.pullRadius)) {
    if (e.team !== 'enemy' || e.spun || e.dummy || e.warded || e.drop) continue;
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    if (d < 0.5 || !los(t.x, t.y, e.x, e.y)) continue;
    const heavy = tooHeavy(e),
      step = Math.min(d - 0.5, t.s.pull * (heavy ? 0.5 : 1) * dt);
    e.lastBy = t.m;
    e.aggro = true;
    if (heavy) e.slowT = Math.max(e.slowT || 0, 0.3);
    moveBody(e, ((t.x - e.x) / d) * step, ((t.y - e.y) / d) * step);
  }
}

function spinHeld(t, dt) {
  for (const h of t.held) {
    const e = h.e;
    h.a += TORNADO_ORBIT * dt;
    h.up = Math.min(1, h.up + dt * 3);
    // round the funnel where there is room; where a wall or a cliff is in the way they stay where they last were
    const x = t.x + Math.cos(h.a) * h.r,
      y = t.y + Math.sin(h.a) * h.r,
      z = floorZAt(Math.floor(x), Math.floor(y), t.z);
    if (z - t.z <= MOVE.walkStep && !solidAt(x, y)) {
      const was = e.z;
      e.z = z;
      if (blocked(e, x, y)) e.z = was;
      else {
        e.x = x;
        e.y = y;
      }
    }
    e.lift = h.up * (TORNADO_TALL + 6 * Math.sin(h.a * 2)) * (t.s.lift ?? 1);
  }
}

/** Called by the enemy's own update while it is up there: it only burns and flashes. */
function spunFoe(e, dt) {
  e.kx = e.ky = 0;
  e.st = 'stun';
  e.t = e.stunT = 0.25;
  e.anim = null;
  tickStatus(e, dt);
}

function letGo(e) {
  e.spun = null;
  e.lift = 0;
  e.kx = e.ky = 0;
  e.st = 'stun';
  e.t = e.stunT = 0.35; // getting its feet back
}
function dropTornado(t) {
  for (const h of t.held) if (h.e.spun === t) letGo(h.e);
  t.held = [];
}

function biteTornado(t) {
  const s = t.s,
    dmg = s.damagePerSecond * TORNADO_TICK * (t.fire ? s.fireMult : 1),
    list = t.held.map(h => h.e);
  queueAfterburn(t.m, list.slice(), dmg);
  for (const e of list) {
    e.lastBy = t.m;
    damage(e, dmg, t.m, {
      col: t.fire ? '#ff8a3d' : ELCOL.air,
      kb: 0,
      by: t.m,
      noZombieHit: true,
      die: t.fire ? 'fire' : spellDeath(s, 'air'),
    });
    if (t.fire && e.hp > 0) e.burn = Math.max(e.burn || 0, s.burnTime);
  }
}

function tickTornadoes(dt) {
  if (!tornadoes.length) return;
  for (const t of tornadoes) {
    t.t -= dt;
    moveTornado(t, dt);
    if (!t.fire && tornadoFire(t)) {
      t.fire = true;
      emitFireFx(t.x, t.y, 8);
    } else if (t.fire && wavesMode() && powderNear(t.x, t.y, 0.7)) ignitePowderAt(t.x, t.y, t.m);
    t.held = t.held.filter(h => h.e.hp > 0 && h.e.spun === t && ents.includes(h.e));
    catchInTornado(t);
    pullToTornado(t, dt);
    spinHeld(t, dt);
    t.tick -= dt;
    if (t.tick <= 0) {
      t.tick += TORNADO_TICK;
      biteTornado(t);
    }
    if (t.t <= 0) dropTornado(t);
  }
  keepIf(tornadoes, t => t.t > 0);
}

// ---------- co-op ----------
function packTornadoes() {
  return tornadoes.map(t => [
    +t.x.toFixed(2),
    +t.y.toFixed(2),
    t.z,
    +t.t.toFixed(2),
    t.fire ? 1 : 0,
    t.held.map(h => [ents.indexOf(h.e), Math.round(h.e.lift || 0)]),
  ]);
}
function applyTornadoes(list) {
  for (const e of tornadoLifted) e.lift = 0;
  tornadoLifted = [];
  tornadoes = (list || []).map(([x, y, z, t, fire, up]) => {
    for (const [i, lift] of up) {
      const e = ents[i];
      if (!e) continue;
      e.lift = lift;
      tornadoLifted.push(e);
    }
    return { x, y, z, t, fire: !!fire, held: [], s: SP.tornado, m: null, tx: x, ty: y, tick: 1 };
  });
}

// ---------- drawing ----------
function queueTornadoes() {
  for (const t of tornadoes)
    if (!seen || seen[Math.floor(t.y) * MW + Math.floor(t.x)]) dpush(t.x + t.y + 0.2).held = { tornado: t };
}
/** Rings stacked wider toward the top, each swaying and turning on its own. */
function drawTornado(t) {
  const p = toScreenZ(t.x, t.y, t.z),
    k = Math.min(1, t.t / 0.4, (t.s.duration - t.t) / 0.3 + 0.2),
    cols = t.fire ? ['#e14b4b', '#ff8a3d', '#f3c76a'] : ['#8f99a6', '#cfd6de', '#f4fbff'];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.25 * k;
  ctx.fillStyle = cols[0];
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 30 * ZS, 14 * ZS, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 11; i++) {
    const u = i / 10,
      w = (7 + 34 * u * u + 6 * u) * ZS,
      x = p.x + Math.sin(time * 5 + i * 0.7) * 6 * u * ZS,
      y = p.y - u * 92 * ZS,
      turn = time * (11 - 4 * u) + i * 1.9;
    for (let j = 0; j < 3; j++) {
      ctx.globalAlpha = (0.85 - 0.3 * u - j * 0.12) * k;
      ctx.strokeStyle = cols[(i + j) % 3];
      ctx.lineWidth = (4.5 - j) * ZS;
      ctx.beginPath();
      ctx.ellipse(x, y, w, w * 0.36, 0, turn + j * 2.1, turn + j * 2.1 + 1.7);
      ctx.stroke();
    }
  }
  // bits of the ground going round in it
  ctx.globalAlpha = 0.9 * k;
  for (let i = 0; i < 9; i++) {
    const u = (time * 0.8 + i * 0.137) % 1,
      a = time * 7 + i * 2.4,
      w = (10 + 30 * u) * ZS;
    ctx.fillStyle = t.fire ? cols[2] : '#6e5a43';
    ctx.fillRect(p.x + Math.cos(a) * w, p.y - u * 90 * ZS + Math.sin(a) * w * 0.36, 3 * ZS, 3 * ZS);
  }
  ctx.restore();
}
