// Tidal Wave (form `wave`): a wall of water that rolls from the caster toward the cursor. It is made of short lanes side
// by side, and each stops on its own at a wall or the foot of a cliff. It hurts each enemy once, pushes them back and
// leaves them wet; bosses are slowed instead of pushed. Fire, burning trails and powder under it are gone, and it never
// touches the party.
const WAVE_LANE = 0.5, // tiles a lane is wide
  WAVE_STEP = 0.25, // tiles a lane is checked at
  WAVE_PUDDLE = 1.1; // tiles between the puddles it leaves, each way
let tidalWaves = [];

function resetTidalWaves() {
  tidalWaves = [];
}

function castTidalWave(m, s, tx, ty) {
  const a = Math.atan2(ty - m.y, tx - m.x),
    fx0 = Math.cos(a),
    fy0 = Math.sin(a),
    x = m.x,
    y = m.y,
    lanes = [],
    n = Math.round(s.width / WAVE_LANE);
  for (let i = 0; i < n; i++) {
    const off = (i + 0.5) * WAVE_LANE - s.width / 2,
      px = x - fy0 * off,
      py = y + fx0 * off,
      z = floorZAt(Math.floor(px), Math.floor(py), groundZ(m));
    // a lane that would begin behind a wall never does
    lanes.push({ off, d: 0, z, done: solidAt(px, py) || !los(x, y, px, py) || z - groundZ(m) > MOVE.walkStep });
  }
  tidalWaves.push({ m, s, x, y, fx: fx0, fy: fy0, front: 0, lanes, hits: new Set(), fade: 0.3 });
  sfx('hose_spray', m);
}

const waveSpot = (w, off, d) => ({ x: w.x + w.fx * d - w.fy * off, y: w.y + w.fy * d + w.fx * off });

/** One step of a lane over the ground: what burns there goes out, powder washes away, and here and there water stays. */
function washGround(w, l, p) {
  const s = w.s,
    tx = Math.floor(p.x),
    ty = Math.floor(p.y);
  douseFire(p.x, p.y, 0.4, s.waterTime, true);
  for (const t of tornadoes) if (t.fire && Math.hypot(t.x - p.x, t.y - p.y) < 0.7) t.fire = false;
  if (tileAt(tx, ty) === 11 && !deckAt(tx, ty)) return;
  if (puddles.some(q => Math.hypot(q.x - p.x, q.y - p.y) < WAVE_PUDDLE * 0.75 && q.t >= s.waterTime - 1)) return;
  addPuddle(p.x, p.y, 0.7, s.waterTime);
}

function rollLane(w, l, to) {
  while (!l.done && l.d < to) {
    const d = Math.min(to, l.d + WAVE_STEP),
      p = waveSpot(w, l.off, d),
      z = floorZAt(Math.floor(p.x), Math.floor(p.y), l.z);
    if (solidAt(p.x, p.y) || z - l.z > MOVE.walkStep) {
      l.done = true;
      emitWaterSplash(p.x - w.fx * 0.25, p.y - w.fy * 0.25, 3, false);
      return;
    }
    l.d = d;
    l.z = z;
    washGround(w, l, p);
  }
}

function washFoe(w, e) {
  const { m, s } = w;
  w.hits.add(e);
  e.lastBy = m;
  e.aggro = true;
  spellHit(e, { ...s, knockback: 0 }, 'water', { x: e.x - w.fx, y: e.y - w.fy, src: m });
  queueAfterburn(m, [e], s.damage);
  emitWaterSplash(e.x, e.y, 4, false);
  if (e.boss) e.slowT = Math.max(e.slowT || 0, s.bossSlow);
  else if (!e.dummy && !e.warded && !e.spun) {
    e.kx += w.fx * s.push;
    e.ky += w.fy * s.push;
  }
}

function tickTidalWaves(dt) {
  if (!tidalWaves.length) return;
  for (const w of tidalWaves) {
    if (w.front >= w.s.length || w.lanes.every(l => l.done)) {
      w.fade -= dt;
      continue;
    }
    w.front = Math.min(w.s.length, w.front + w.s.speed * dt);
    for (const l of w.lanes) rollLane(w, l, w.front);
    for (const e of enemiesNear(w.x, w.y, w.front + w.s.width)) {
      if (e.team !== 'enemy' || w.hits.has(e) || e.drop) continue;
      const dx = e.x - w.x,
        dy = e.y - w.y,
        along = dx * w.fx + dy * w.fy,
        off = dy * w.fx - dx * w.fy,
        r = e.r || 0.3;
      // under any lane that has got as far as they stand
      if (along > -r && w.lanes.some(l => Math.abs(l.off - off) <= WAVE_LANE / 2 + r && l.d >= along - r && l.d > 0))
        washFoe(w, e);
    }
  }
  keepIf(tidalWaves, w => w.fade > 0);
}

// ---------- co-op ----------
function packTidalWaves() {
  return tidalWaves.map(w => [
    +w.x.toFixed(2),
    +w.y.toFixed(2),
    +w.fx.toFixed(3),
    +w.fy.toFixed(3),
    +w.fade.toFixed(2),
    w.lanes.map(l => [l.off, +l.d.toFixed(2), l.z, l.done ? 1 : 0]),
  ]);
}
function applyTidalWaves(list) {
  tidalWaves = (list || []).map(([x, y, fx0, fy0, fade, lanes]) => ({
    x,
    y,
    fx: fx0,
    fy: fy0,
    fade,
    front: 0,
    s: SP.tidal_wave,
    m: null,
    hits: new Set(),
    lanes: lanes.map(([off, d, z, done]) => ({ off, d, z, done: !!done })),
  }));
}

// ---------- drawing ----------
function queueTidalWaves() {
  for (const w of tidalWaves)
    for (const l of w.lanes) {
      if (!l.d) continue;
      const p = waveSpot(w, l.off, l.d);
      if (!seen || seen[Math.floor(p.y) * MW + Math.floor(p.x)]) dpush(p.x + p.y + 0.15).held = { wave: w, lane: l };
    }
}
/** One lane of the wall: a standing sheet of water with a curling white crest. A stopped lane sinks away. */
function drawWaveLane(w, l) {
  const stopped = l.done || l.d >= w.s.length,
    sink = stopped ? Math.max(0, w.fade / 0.3) : 1;
  if (l.done && w.front < w.s.length && w.front - l.d > 1) return;
  const edge = (off, d) => {
      const p = waveSpot(w, off, d);
      return toScreenZ(p.x, p.y, l.z);
    },
    a = edge(l.off - WAVE_LANE * 0.56, l.d),
    b = edge(l.off + WAVE_LANE * 0.56, l.d),
    c = edge(l.off + WAVE_LANE * 0.56, l.d - 0.9),
    e = edge(l.off - WAVE_LANE * 0.56, l.d - 0.9),
    h = (30 + 5 * Math.sin(time * 11 + l.off * 3)) * ZS * sink;
  ctx.save();
  ctx.globalAlpha = 0.5 * sink;
  ctx.fillStyle = '#2f7fb8';
  poly([e, c, { x: b.x, y: b.y - h }, { x: a.x, y: a.y - h }], '#2f7fb8');
  ctx.globalAlpha = 0.75 * sink;
  poly([a, b, { x: b.x, y: b.y - h }, { x: a.x, y: a.y - h }], '#4ba8e1');
  ctx.globalAlpha = 0.95 * sink;
  ctx.strokeStyle = '#d8f0ff';
  ctx.lineWidth = 4 * ZS;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - h);
  ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - h - 7 * ZS * sink, b.x, b.y - h);
  ctx.stroke();
  ctx.fillStyle = '#d8f0ff';
  for (let i = 0; i < 3; i++) {
    const u = (time * 2 + i * 0.33 + l.off) % 1;
    ctx.fillRect(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - h * (0.2 + ((i * 0.37) % 0.6)), 2.5 * ZS, 2.5 * ZS);
  }
  ctx.restore();
}
