// Freeze: shards of ice that slow whoever they hit. A shard that lands in water (Stream's puddles, a river, or an
// enemy standing in either) freezes all of the water that touches, and every enemy standing in it, solid for `freeze`
// seconds. Fire thaws them faster. Whoever has just thawed can't be frozen again for a moment, so nobody is held
// for good. The party never freezes, but whoever you control slides on the ice, which lies on the ground for `iceTime`.
const FROST_SPEED = 20, // tiles per second the ice spreads through water
  FIRE_THAW = 4, // how much faster a burning enemy thaws
  FROST_HEAVY = 0.4, // the share of the time bosses and heavies stay frozen
  FROST_REST = 4; // seconds after thawing in which an enemy can't be frozen again
let frosts = []; // ice still spreading

/** A shard has come down, or hit someone. */
function iceLands(p) {
  const s = p.s;
  for (const e of p.hits) if (s.slowTime) e.chillUntil = time + s.slowTime;
  for (let i = 0; i < 2; i++)
    fxAdd({
      kind: 'splash',
      x: p.x,
      y: p.y,
      z: 10,
      vx: (Math.random() - 0.5) * 4,
      vy: (Math.random() - 0.5) * 4,
      vz: 40 + Math.random() * 40,
      size: 3 + Math.random() * 3,
      c: i % 2 ? '#ffffff' : ELCOL.ice,
      t: 0.35,
      dur: 0.35,
    });
  if (p.look >= 2) powerIceLands(p);
  if (!s.freeze) return;
  const water = waterFrom(p.x, p.y, s.waterRange);
  // three shards land close together: the first one freezes the pool
  if (!water.size || frosts.some(f => f.water.has(waterKey(p.x, p.y)))) return;
  sfx('ice_freeze', p);
  frosts.push({ m: p.src, s, water, order: [...water.values()], front: 0 });
}

function tickFrost(dt) {
  for (const f of frosts) {
    const o = f.order[0],
      last = f.order[f.order.length - 1].d;
    f.front += FROST_SPEED * dt;
    const reached = q => {
      const c = f.water.get(waterKey(q.x, q.y));
      return c && c.d <= f.front;
    };
    for (const e of enemiesNear(o.x, o.y, Math.min(f.front, last) + 0.5)) if (reached(e)) freezeFoe(e, f);
    for (const pd of puddles)
      if (!(pd.iceUntil > time) && reached(pd)) {
        pd.iceUntil = time + f.s.iceTime;
        pd.t = pd.maxT = Math.max(pd.t, f.s.iceTime + 3);
      }
    f.done = f.front > last;
  }
  keepIf(frosts, f => !f.done);
  for (const e of ents) if (e.frozenT > 0) holdFrozen(e, dt);
}

/** Is (x, y) on a puddle Freeze has turned to ice, about as far as the ice is drawn? */
const onIce = (x, y) =>
  puddles.some(
    p =>
      p.iceUntil > time &&
      Math.hypot(x - p.x, y - p.y) <= p.r * POOL_LOOK + 0.15 &&
      elevAt(Math.floor(x), Math.floor(y)) === elevAt(Math.floor(p.x), Math.floor(p.y))
  );

function freezeFoe(e, f) {
  if (e.frozenT > 0 || e.frostRest > time) return;
  const heavy = e.boss || (e.b && e.b.ai === 'heavy');
  e.frozenT = e.frozenFor = f.s.freeze * (heavy ? FROST_HEAVY : 1);
  e.lastBy = f.m;
  e.aggro = true;
  e.burn = 0; // it went out; new fire thaws them
  e.anim = null;
  e.blocking = false;
  holdFrozen(e, 0);
}

function holdFrozen(e, dt) {
  e.frozenT -= dt * (e.burn > 0 ? FIRE_THAW : 1);
  if (e.burn > 0 && rnd() < dt * 14) emitWaterSplash(e.x, e.y, 1, false); // melting
  if (e.frozenT > 0) {
    e.st = 'stun';
    e.t = e.stunT = Math.max(e.stunT || 0, 0.15);
    e.kx = e.ky = 0;
    return;
  }
  e.frozenT = 0;
  e.frostRest = time + FROST_REST;
  e.slowT = Math.max(e.slowT || 0, 1);
  emitWaterSplash(e.x, e.y, 8, false);
  sfx('ice_thaw', e);
}

// ---------- drawing ----------
// Freeze is a first spell and looks like one: rime round the feet of whoever is slowed, ice up to the waist of
// whoever is frozen.
function queueIce() {
  for (const e of ents)
    if ((e.frozenT > 0 || e.chillUntil > time) && e.hp > 0 && vis[Math.floor(e.y) * MW + Math.floor(e.x)])
      dpush(e.x + e.y + 0.06).held = { ice: e };
}
function drawIceBlock(e) {
  const q = toScreenZ(e.x, e.y, e.z || 0),
    frozen = e.frozenT > 0,
    left = frozen ? e.frozenT / e.frozenFor : 0,
    k = ZS * Math.max(1, (e.r || 0.3) / 0.3),
    tier = Math.floor(powerLook(ctrl)), // the ice stands higher in later power tiers
    up = (frozen ? 0.65 + 0.35 * left : 0.2) * [1, 1.35, 1.8][tier - 1], // how high it reaches; it melts down
    P = (x, y) => ({ x: q.x + x * k, y: q.y + y * k * (y < 0 ? up : 1) });
  ctx.save();
  ctx.globalAlpha = 0.72;
  poly(
    [P(-17, 3), P(-16, -20), P(-10, -14), P(-5, -32), P(2, -19), P(8, -29), P(12, -13), P(17, -19), P(17, 3), P(1, 9)],
    '#8fc3de',
    '#d9eef8'
  );
  ctx.restore();
}
