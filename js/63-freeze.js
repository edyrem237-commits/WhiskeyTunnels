// Freeze: shards of ice that slow whoever they hit. A shard that lands in water (Stream's puddles, a river, or an
// enemy standing in either) freezes all of the water that touches, and every enemy standing in it, solid for `freeze`
// seconds. Fire thaws them faster. Whoever has just thawed can't be frozen again for a moment, so nobody is held
// for good. The party never freezes.
const FROST_SPEED = 20, // tiles per second the ice spreads through water
  FIRE_THAW = 4, // how much faster a burning enemy thaws
  FROST_HEAVY = 0.4, // the share of the time bosses and heavies stay frozen
  FROST_REST = 4; // seconds after thawing in which an enemy can't be frozen again
let frosts = []; // ice still spreading

/** A shard has come down, or hit someone. */
function iceLands(p) {
  const s = p.s;
  for (let i = 0; i < 5; i++)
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
        pd.iceUntil = time + f.s.freeze;
        pd.t = pd.maxT = Math.max(pd.t, f.s.freeze + 3);
        fxRing(pd.x, pd.y, 0.1, pd.r, 2, '#ffffff', 0.25);
      }
    f.done = f.front > last;
  }
  keepIf(frosts, f => !f.done);
  for (const e of ents) if (e.frozenT > 0) holdFrozen(e, dt);
}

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
function queueIce() {
  for (const e of ents)
    if (e.frozenT > 0 && e.hp > 0 && vis[Math.floor(e.y) * MW + Math.floor(e.x)])
      dpush(e.x + e.y + 0.06).held = { ice: e };
}
/** The block of ice round a frozen enemy. It shrinks and cracks as it thaws. */
function drawIceBlock(e) {
  const q = toScreenZ(e.x, e.y, e.z || 0),
    left = e.frozenT / e.frozenFor,
    k = ZS * (0.82 + 0.18 * left) * Math.max(1, (e.r || 0.3) / 0.3),
    seed = Math.sin((e.id || 1) * 12.9) * 4,
    P = (x, y) => ({ x: q.x + x * k, y: q.y + y * k });
  const outline = [
      P(-23, 4),
      P(-27, -26),
      P(-19 + seed, -58),
      P(-5, -72),
      P(9 + seed, -66),
      P(24, -44),
      P(27, -14),
      P(21, 6),
      P(2, 13),
    ],
    ridge = [P(-6, -30), P(4 + seed, -44), P(3, 13)];
  ctx.save();
  ctx.globalAlpha = 0.5 + 0.2 * left;
  poly(outline, '#9fd8f5', '#e9f8ff');
  ctx.globalAlpha = 0.45;
  poly([outline[0], outline[1], outline[2], outline[3], ridge[0]], '#ffffff');
  poly([outline[5], outline[6], outline[7], outline[8], ridge[1]], '#5fa8d3');
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  // cracks grow as it lets go
  ctx.beginPath();
  for (let i = 0; i < Math.ceil((1 - left) * 5); i++) {
    const a = P(-14 + i * 8, -50 + ((i * 23) % 40)),
      b = P(-8 + i * 7 + seed, -38 + ((i * 23) % 40)),
      c = P(-13 + i * 9, -26 + ((i * 23) % 40));
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
  }
  ctx.stroke();
  ctx.restore();
}
