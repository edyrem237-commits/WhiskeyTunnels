// Bomber powder trails: leak while walking, ignite from any fire source, burn damage, water douse, co-op sync.
// Numbers: waves.bomber.trail* in data/defaults.json.

/** @type {{ x: number, y: number, z: number, age: number, burn: number, bid: number, seq: number, by: any }[]} */
let powderPieces = [];
let powderNextBid = 1;
/** @type {{ bid: number, pos: number, by: any, rem: number }[]} fire along chains toward the bomber */
let powderWaves = [];
/** @type {Set<any>} who already took trail burn this tick */
let powderBurnHit = new Set();
let powderDmgTick = 0;
/** Ground-hugging flamethrower globs along burning trail (drawn via drawFlamePuff). */
let powderFlames = [];

function powderCfg() {
  const B = WV && WV.bomber;
  return {
    drop: B?.trailDropSpacing ?? 0.32,
    fade: B?.trailPowderFade ?? 8,
    burn: B?.trailBurnSeconds ?? 3,
    speed: B?.trailFireSpeed ?? 8,
    partyDps: B?.trailPartyDps ?? 8,
    zShare: B?.trailZombieShare ?? 0.5,
    cap: B?.trailMaxPieces ?? 420,
    touch: B?.trailTouchRadius ?? 0.38,
    ignite: B?.trailIgniteRadius ?? 0.42,
  };
}

function resetPowderTrail() {
  powderPieces = [];
  powderWaves = [];
  powderFlames = [];
  powderBurnHit = new Set();
  powderDmgTick = 0;
}

function powderTrailClearWave() {
  powderPieces = [];
  powderWaves = [];
}

function ensureBomberBid(e) {
  if (!e.powderBid) e.powderBid = powderNextBid++;
  if (e.powderSeq == null) e.powderSeq = 0;
  if (!e.powderLast) e.powderLast = { x: e.x, y: e.y };
  return e.powderBid;
}

function trimPowderCap() {
  const cap = powderCfg().cap;
  while (powderPieces.length > cap) powderPieces.shift();
}

function dropPowderPiece(e) {
  if (!wavesMode() || e.type !== 'zombie_bomber' || e.hp <= 0 || e.kegBlown) return;
  const C = powderCfg();
  const bid = ensureBomberBid(e);
  const dx = e.x - e.powderLast.x,
    dy = e.y - e.powderLast.y;
  if (Math.hypot(dx, dy) < C.drop) return;
  e.powderLast = { x: e.x, y: e.y };
  const seq = e.powderSeq++;
  powderPieces.push({
    x: e.x,
    y: e.y,
    z: e.z || 0,
    age: 0,
    burn: 0,
    bid,
    seq,
    by: null,
  });
  trimPowderCap();
}

function powderPiecesFor(bid) {
  return powderPieces.filter(p => p.bid === bid).sort((a, b) => a.seq - b.seq);
}

function powderPieceDir(p) {
  const chain = powderPiecesFor(p.bid);
  const i = chain.findIndex(q => q === p);
  if (i > 0) return Math.atan2(p.y - chain[i - 1].y, p.x - chain[i - 1].x);
  if (i >= 0 && i < chain.length - 1) return Math.atan2(chain[i + 1].y - p.y, chain[i + 1].x - p.x);
  return 0;
}

function spawnPowderFlame(p) {
  const a = powderPieceDir(p),
    life = 0.24 + rnd() * 0.16,
    along = 0.9 + rnd() * 1.4;
  powderFlames.push({
    by: p.by,
    x: p.x + (rnd() - 0.5) * 0.14,
    y: p.y + (rnd() - 0.5) * 0.14,
    x0: p.x,
    y0: p.y,
    dx: Math.cos(a),
    dy: Math.sin(a),
    aside: 0,
    met: [],
    most: 1,
    z: p.z != null ? p.z : surfaceZAt(p.x, p.y),
    h: 5 + rnd() * 11,
    vx: Math.cos(a) * along + (rnd() - 0.5) * 0.35,
    vy: Math.sin(a) * along + (rnd() - 0.5) * 0.35,
    t: life,
    dur: life,
    size: 0.52 + rnd() * 0.32,
    seed: p.seq * 2.17 + p.x * 0.41 + rnd() * 6.28,
    sag: 1,
    look: 3,
  });
  if (powderFlames.length > 200) powderFlames.splice(0, powderFlames.length - 200);
}

function tickPowderFlames(dt) {
  if (!powderFlames.length) return;
  for (const f of powderFlames) {
    f.t -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    const age = 1 - Math.max(0, f.t) / f.dur,
      drag = Math.pow(0.42, dt);
    f.vx *= drag;
    f.vy *= drag;
    f.h = Math.max(3, 14 * (1 - age * 0.75));
  }
  keepIf(powderFlames, f => f.t > 0);
}

function queuePowderFlames() {
  if (!wavesMode() || !powderFlames.length) return;
  for (const f of powderFlames) {
    if (!vis[Math.floor(f.y) * MW + Math.floor(f.x)]) continue;
    dpush(f.x + f.y + 0.05).held = f;
  }
}

function powderBomber(bid) {
  for (const e of ents) if (e.powderBid === bid && e.hp > 0 && e.type === 'zombie_bomber') return e;
  return null;
}

function distPowder(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function startPowderWave(bid, fromSeq, by) {
  const chain = powderPiecesFor(bid);
  if (!chain.length) return;
  const at = chain.findIndex(p => p.seq >= fromSeq);
  const start = at < 0 ? chain.length - 1 : at;
  const p0 = chain[start];
  if (p0.burn <= 0) {
    p0.burn = powderCfg().burn;
    p0.by = by || p0.by;
  }
  if (powderWaves.some(w => w.bid === bid)) return;
  powderWaves.push({
    bid,
    pos: start,
    by: by || p0.by,
    rem: start < chain.length - 1 ? distPowder(p0, chain[start + 1]) : 0.2,
  });
}

function tryPowderDetonate(bid, by) {
  const e = powderBomber(bid);
  if (!e || e.kegBlown) return;
  const chain = powderPiecesFor(bid);
  if (!chain.length) return;
  const lit = chain.filter(p => p.burn > 0);
  if (!lit.length) return;
  const last = chain[chain.length - 1];
  const maxLit = lit.reduce((m, p) => (p.seq > m.seq ? p : m), lit[0]);
  if (maxLit.seq < last.seq) return;
  if (distPowder(maxLit, e) > powderCfg().touch + (e.r || 0.35) + 0.5) return;
  if (by) e.lastBy = by;
  detonateBomberKeg(e, e.lastBy);
}

function powderTrailRaceBack(e, by) {
  if (!e.powderBid) return;
  const chain = powderPiecesFor(e.powderBid);
  if (!chain.length) return;
  startPowderWave(e.powderBid, chain[0].seq, by || e.lastBy);
}

function powderNear(x, y, r) {
  let best = null,
    bd = r;
  for (const p of powderPieces) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function ignitePowderAt(x, y, by) {
  if (!wavesMode()) return false;
  const p = powderNear(x, y, powderCfg().ignite);
  if (!p || p.burn > 0) return false;
  startPowderWave(p.bid, p.seq, by);
  return true;
}

function powderTrailTouchesFire(x, y) {
  if (!wavesMode()) return;
  const C = powderCfg();
  const i = Math.floor(y) * MW + Math.floor(x);
  if (fireTiles && fireTiles.has(i)) ignitePowderAt(x, y, fireTiles.get(i).by);
  for (const p of powderPieces) if (p.burn > 0 && Math.hypot(p.x - x, p.y - y) < C.ignite) ignitePowderAt(x, y, p.by);
  for (const z of zones)
    if (z.kind === 'fire' && z.pts.some(pt => Math.hypot(pt.x - x, pt.y - y) < C.ignite + 0.35))
      ignitePowderAt(x, y, z.src);
}

function dousePowderTrail(wx, wy, radius) {
  if (!wavesMode() || !powderPieces.length) return 0;
  const r = radius + 0.2;
  let n = 0;
  powderPieces = powderPieces.filter(p => {
    const hit = Math.hypot(p.x - wx, p.y - wy) <= r;
    if (hit) n++;
    return !hit;
  });
  if (n) powderWaves = powderWaves.filter(w => powderPieces.some(p => p.bid === w.bid));
  return n;
}

function tickPowderWaves(dt) {
  const C = powderCfg();
  for (let i = powderWaves.length - 1; i >= 0; i--) {
    const w = powderWaves[i];
    const chain = powderPiecesFor(w.bid);
    if (!chain.length) {
      powderWaves.splice(i, 1);
      continue;
    }
    w.rem -= C.speed * dt;
    while (w.rem <= 0 && w.pos < chain.length - 1) {
      w.pos++;
      const p = chain[w.pos];
      if (p.burn <= 0) {
        p.burn = C.burn;
        p.by = w.by || p.by;
      }
      if (w.pos < chain.length - 1) w.rem += distPowder(p, chain[w.pos + 1]);
      else w.rem = 0.35;
    }
    if (w.pos >= chain.length - 1 && w.rem <= 0) {
      tryPowderDetonate(w.bid, w.by);
      powderWaves.splice(i, 1);
    }
  }
}

function tickPowderTrail(dt) {
  if (!wavesMode()) return;
  for (const e of ents) if (e.type === 'zombie_bomber' && e.hp > 0 && !e.kegBlown) dropPowderPiece(e);
  const C = powderCfg();
  powderBurnHit = new Set();
  for (const p of powderPieces) {
    p.age += dt;
    if (p.burn > 0) p.burn -= dt;
  }
  powderPieces = powderPieces.filter(p => (p.burn > 0 || p.age < C.fade) && p.burn >= -0.05);
  for (const p of powderPieces) {
    if (p.burn <= 0) continue;
    const hot = p.burn / C.burn;
    if (rnd() < dt * (26 + hot * 30)) spawnPowderFlame(p);
    if (rnd() < dt * (14 + hot * 18)) spawnPowderFlame(p);
  }
  tickPowderFlames(dt);
  tickPowderWaves(dt);
  powderDmgTick -= dt;
  if (powderDmgTick > 0) return;
  powderDmgTick = 0.25;
  const zDps = waveHp(Math.max(1, wave)) * EN.zombie.hp * C.zShare;
  const zTick = zDps * 0.25;
  const pTick = C.partyDps * 0.25;
  for (const p of powderPieces) {
    if (p.burn <= 0) continue;
    const litBy = p.by;
    for (const e of ents) {
      if (e.hp <= 0 || powderBurnHit.has(e)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) - (e.r || 0.35) > C.touch) continue;
      powderBurnHit.add(e);
      if (litBy) e.lastBy = litBy;
      damage(e, zTick, { x: p.x, y: p.y }, { col: '#ff8a3d', kb: 0, by: litBy, noZombieHit: true, die: 'fire' });
    }
    for (const m of party) {
      if (m.hp <= 0 || powderBurnHit.has(m)) continue;
      if (Math.hypot(m.x - p.x, m.y - p.y) - m.r > C.touch) continue;
      powderBurnHit.add(m);
      damage(m, pTick, { x: p.x, y: p.y }, { col: '#ff8a3d', kb: 0, die: 'fire' });
    }
  }
}

function powderTrailDangerAt(x, y, who) {
  if (!wavesMode()) return 0;
  const pad = (who && who.r) || 0.35,
    C = powderCfg();
  let d = 0;
  for (const p of powderPieces) {
    if (p.burn <= 0) continue;
    const dd = Math.hypot(p.x - x, p.y - y) - pad;
    if (dd < C.touch + 0.35) d = Math.max(d, (1 - dd / (C.touch + 0.35)) * (0.55 + (p.burn / C.burn) * 0.45));
  }
  return d;
}

function powderTrailSnap() {
  if (!powderPieces.length && !powderWaves.length) return null;
  const idx = e => (e && party.includes(e) ? party.indexOf(e) : -1);
  return {
    pc: powderPieces.map(p => [
      +p.x.toFixed(2),
      +p.y.toFixed(2),
      +(p.z || 0).toFixed(2),
      +p.age.toFixed(2),
      +p.burn.toFixed(2),
      p.bid,
      p.seq,
      idx(p.by),
    ]),
    wv: powderWaves.map(w => [w.bid, w.pos, w.rem, idx(w.by)]),
  };
}

function applyPowderTrailSnap(s) {
  if (!s) {
    resetPowderTrail();
    return;
  }
  powderPieces = (s.pc || []).map(r => ({
    x: r[0],
    y: r[1],
    z: r[2],
    age: r[3],
    burn: r[4],
    bid: r[5],
    seq: r[6],
    by: r[7] >= 0 && party[r[7]] ? party[r[7]] : null,
  }));
  powderWaves = (s.wv || []).map(r => ({
    bid: r[0],
    pos: r[1],
    rem: r[2],
    by: r[3] >= 0 && party[r[3]] ? party[r[3]] : null,
  }));
}

function powderHash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Scattered grains + char bed (matches ground-fire ember palette, not rectangles). */
function drawPowderGrains(s, p, fade, snow) {
  const seed = p.x * 91.7 + p.y * 53.3 + p.seq * 17.1;
  const n = 3 + Math.floor(powderHash(seed) * 3);
  const core = snow ? '#1a1410' : '#2a2018';
  const fleck = snow ? '#3d3228' : '#4a3b28';
  const ash = '#2a120d';
  ctx.globalAlpha = fade * (snow ? 0.92 : 0.82);
  ctx.fillStyle = ash;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - 2 * ZS, 5.5 * ZS, 2.8 * ZS, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < n; k++) {
    const u = powderHash(seed + k * 1.7);
    const v = powderHash(seed + k * 2.9);
    const ox = (u - 0.5) * 12 * ZS;
    const oy = (v - 0.5) * 6 * ZS - 2 * ZS;
    const w = (1.6 + powderHash(seed + k) * 2.4) * ZS;
    const h = (1.1 + powderHash(seed + k + 1.3) * 1.6) * ZS;
    ctx.globalAlpha = fade * (0.75 + u * 0.2);
    ctx.fillStyle = k % 2 ? core : fleck;
    ctx.fillRect(s.x + ox - w * 0.5, s.y + oy - h * 0.5, w, h);
  }
  if (snow) {
    ctx.globalAlpha = fade * 0.35;
    ctx.strokeStyle = '#5c5248';
    ctx.lineWidth = Math.max(1, 1.1 * ZS);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y - 2 * ZS, 5.5 * ZS, 2.8 * ZS, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** Ground pass (under characters): gunpowder grains only. */
function drawPowderTrail() {
  if (!wavesMode() || !powderPieces.length) return;
  ctx.save();
  for (const p of powderPieces) {
    if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) continue;
    if (p.burn > 0) continue;
    const fade = clamp(1 - p.age / powderCfg().fade, 0, 1);
    if (fade < 0.05) continue;
    const snow = biomeNameAt(p.x, p.y) === 'snow';
    drawPowderGrains(toScreenZ(p.x, p.y, p.z || 0), p, fade, snow);
  }
  ctx.restore();
}

/** Unlit grains get a night lift (burning trail drawn as powderFlames in drawFlamePuff). */
function drawPowderTrailBright() {
  if (!wavesMode() || !powderPieces.length) return;
  const nf = nightFactor();
  ctx.save();
  for (const p of powderPieces) {
    if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) continue;
    if (p.burn > 0) continue;
    const fade = clamp(1 - p.age / powderCfg().fade, 0, 1);
    if (fade < 0.05) continue;
    const s = toScreenZ(p.x, p.y, p.z || 0);
    if (nf > 0.08) {
      const snow = biomeNameAt(p.x, p.y) === 'snow';
      const seed = p.x * 91.7 + p.y * 53.3 + p.seq * 17.1;
      ctx.globalAlpha = fade * (0.25 + nf * 0.45);
      ctx.fillStyle = snow ? '#d4c4a8' : '#c9a86a';
      for (let k = 0; k < 2; k++) {
        const u = powderHash(seed + k * 4.1);
        const v = powderHash(seed + k * 5.3);
        const sz = (1.2 + u) * ZS;
        ctx.fillRect(s.x + (v - 0.5) * 8 * ZS - sz / 2, s.y - 2 * ZS + (u - 0.5) * 4 * ZS - sz / 2, sz, sz);
      }
    }
  }
  ctx.restore();
}
