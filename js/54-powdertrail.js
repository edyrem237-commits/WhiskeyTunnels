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

function powderTrailAngle(p, chain, i) {
  if (i > 0) return Math.atan2(p.y - chain[i - 1].y, p.x - chain[i - 1].x);
  if (i < chain.length - 1) return Math.atan2(chain[i + 1].y - p.y, chain[i + 1].x - p.x);
  return 0;
}

/** Ground stain pass (under characters). */
function drawPowderTrail() {
  if (!wavesMode() || !powderPieces.length) return;
  const chains = new Map();
  for (const p of powderPieces) {
    if (!chains.has(p.bid)) chains.set(p.bid, []);
    chains.get(p.bid).push(p);
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const chain of chains.values()) {
    chain.sort((a, b) => a.seq - b.seq);
    for (let i = 0; i < chain.length; i++) {
      const p = chain[i];
      if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) continue;
      const burning = p.burn > 0;
      const fade = burning ? clamp(p.burn / powderCfg().burn, 0, 1) : clamp(1 - p.age / powderCfg().fade, 0, 1);
      if (fade < 0.05) continue;
      const bName = biomeNameAt(p.x, p.y);
      const snow = bName === 'snow';
      const ang = powderTrailAngle(p, chain, i);
      const s = toScreenZ(p.x, p.y, p.z || 0);
      const w = (burning ? 17 : snow ? 16 : 14) * ZS;
      const h = (burning ? 8 : snow ? 7.5 : 6.5) * ZS;
      const cos = Math.cos(ang),
        sin = Math.sin(ang);
      const pts = [
        { x: s.x - cos * w - sin * h, y: s.y - sin * w + cos * h - 2 * ZS },
        { x: s.x + cos * w - sin * h, y: s.y + sin * w + cos * h - 2 * ZS },
        { x: s.x + cos * w + sin * h, y: s.y + sin * w - cos * h - 2 * ZS },
        { x: s.x - cos * w + sin * h, y: s.y - sin * w - cos * h - 2 * ZS },
      ];
      if (burning) {
        ctx.globalAlpha = fade * 0.35;
        poly(pts, 'rgba(255,120,40,0.55)', '#241512');
        ctx.globalAlpha = fade * 0.9;
        poly(pts, '#ff6a28', '#241512');
      } else {
        const fill = snow ? '#0a0806' : '#6b5638';
        if (snow) {
          ctx.globalAlpha = fade * 0.9;
          poly(pts, '#000000', '#000000');
        }
        ctx.globalAlpha = fade * (snow ? 1 : 0.92);
        poly(pts, fill, snow ? '#000000' : '#14100c');
        ctx.globalAlpha = fade * (snow ? 1 : 0.55);
        ctx.strokeStyle = snow ? '#ffffff' : '#d4c4a0';
        ctx.lineWidth = Math.max(snow ? 2.8 : 1.4, (snow ? 3.2 : 1.8) * ZS);
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const q = pts[k];
          if (k) ctx.lineTo(q.x, q.y);
          else ctx.moveTo(q.x, q.y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      if (i > 0) {
        const prev = chain[i - 1];
        if (vis[Math.floor(prev.y) * MW + Math.floor(prev.x)]) {
          const s0 = toScreenZ(prev.x, prev.y, prev.z || 0);
          ctx.beginPath();
          ctx.moveTo(s0.x, s0.y - 2 * ZS);
          ctx.lineTo(s.x, s.y - 2 * ZS);
          if (snow && !burning) {
            ctx.globalAlpha = fade * 0.85;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 6 * ZS;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(s0.x, s0.y - 2 * ZS);
            ctx.lineTo(s.x, s.y - 2 * ZS);
          }
          ctx.globalAlpha = fade * (burning ? 0.75 : 0.7);
          ctx.strokeStyle = burning ? '#ff8a3d' : snow ? '#0a0806' : '#4a3b28';
          ctx.lineWidth = (burning ? 11 : snow ? 14 : 9) * ZS;
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

/** Bright rims and fire tongues after the night tint. */
function drawPowderTrailBright() {
  if (!wavesMode() || !powderPieces.length) return;
  const nf = nightFactor();
  ctx.save();
  for (const p of powderPieces) {
    if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) continue;
    const burning = p.burn > 0;
    const fade = burning ? clamp(p.burn / powderCfg().burn, 0, 1) : clamp(1 - p.age / powderCfg().fade, 0, 1);
    if (fade < 0.05) continue;
    const snow = biomeNameAt(p.x, p.y) === 'snow';
    const s = toScreenZ(p.x, p.y, p.z || 0);
    const pulse = 0.88 + 0.12 * Math.sin(time * 16 + p.seq);
    if (burning) {
      ctx.globalAlpha = fade * (0.65 + nf * 0.25);
      ctx.fillStyle = '#ffe07a';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 8 * ZS * pulse, 5.5 * ZS, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = fade * 0.5;
      ctx.fillStyle = '#ff5520';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 5 * ZS, 9 * ZS, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const boost = snow ? 0.5 + nf * 0.48 : 0.35 + nf * 0.55;
      if (nf > 0.05) {
        ctx.globalAlpha = fade * boost * 0.42;
        ctx.fillStyle = snow ? '#fff8e8' : '#f0d8a0';
        ctx.beginPath();
        ctx.arc(s.x, s.y - 2 * ZS, (snow ? 11 : 10) * ZS, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = fade * boost;
      ctx.strokeStyle = snow ? '#ffffff' : '#f3e6bc';
      ctx.lineWidth = Math.max(snow ? 3 : 2, (snow ? 3.6 : 2.6) * ZS);
      ctx.beginPath();
      ctx.arc(s.x, s.y - 2 * ZS, (snow ? 9 : 7.5) * ZS, 0, Math.PI * 2);
      ctx.stroke();
      if (snow) {
        ctx.globalAlpha = fade * (0.35 + nf * 0.4);
        ctx.fillStyle = '#14100c';
        ctx.beginPath();
        ctx.arc(s.x, s.y - 2 * ZS, 6 * ZS, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.2 * ZS;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
