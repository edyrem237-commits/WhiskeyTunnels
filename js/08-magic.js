// Spells, fire zones, glyph spellbook and burst glyph.
// ---------- magic ----------
function emitFireFx(x, y, count = 6) {
  const smokeCols = ['#1c1917', '#2b2623', '#3b3530'];
  const blazeCols = ['#e14b4b', '#ff8a3d', '#f3c76a'];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const sp = 0.6 + rnd() * 1.9;
    const dur = 0.65 + rnd() * 0.55;
    fx.push({
      kind: 'dark_smoke',
      x: x + (rnd() - 0.5) * 0.45,
      y: y + (rnd() - 0.5) * 0.45,
      z: 10 + rnd() * 10,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz: 24 + rnd() * 20,
      size: 11 + rnd() * 9,
      c: smokeCols[i % smokeCols.length],
      t: dur,
      dur,
    });
    const bdur = 0.28 + rnd() * 0.25;
    fx.push({
      kind: 'blaze',
      x: x + (rnd() - 0.5) * 0.55,
      y: y + (rnd() - 0.5) * 0.55,
      z: 4 + rnd() * 8,
      vx: Math.cos(a) * sp * 0.4,
      vy: Math.sin(a) * sp * 0.4,
      vz: 32 + rnd() * 18,
      size: 9 + rnd() * 7,
      c: blazeCols[i % blazeCols.length],
      t: bdur,
      dur: bdur,
    });
  }
}
function addPuddle(x, y, r = 0.75, dur = 16) {
  if (!puddles) return;
  puddles.push({ x, y, r, t: dur, maxT: dur });
  if (puddles.length > 90) puddles.shift();
}
function emitWaterSplash(x, y, count = 8, leavePuddle = true) {
  const cols = ['#4ba8e1', '#7cc6ee', '#d8f0ff'];
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const sp = 1.2 + rnd() * 2.8;
    const dur = 0.35 + rnd() * 0.25;
    fx.push({
      kind: 'splash',
      x: x + (rnd() - 0.5) * 0.3,
      y: y + (rnd() - 0.5) * 0.3,
      z: 8 + rnd() * 8,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      vz: 42 + rnd() * 26,
      size: 4 + rnd() * 4,
      c: cols[i % cols.length],
      t: dur,
      dur,
    });
  }
  if (leavePuddle) addPuddle(x, y, 0.7 + rnd() * 0.45, 16);
}
function emitAirGust(x, y, angle, scale = 1.0) {
  const dur = 0.42;
  fx.push({
    kind: 'gust',
    x,
    y,
    angle,
    scale,
    range: 4.2 * scale,
    t: dur,
    dur,
    c: '#cfd6de',
  });
  for (let i = 0; i < 8; i++) {
    const spA = angle + (rnd() - 0.5) * 0.7;
    const sp = (4.5 + rnd() * 4.0) * scale;
    const d2 = 0.32 + rnd() * 0.22;
    fx.push({
      kind: 'smoke',
      x: x + Math.cos(angle) * 0.4 + (rnd() - 0.5) * 0.4,
      y: y + Math.sin(angle) * 0.4 + (rnd() - 0.5) * 0.4,
      z: 10 + rnd() * 14,
      vx: Math.cos(spA) * sp,
      vy: Math.sin(spA) * sp,
      vz: 8 + rnd() * 10,
      size: 5 + rnd() * 4,
      c: i % 2 ? '#e9eef2' : '#9aa6b2',
      t: d2,
      dur: d2,
    });
  }
}
/** Cast a spell with the caster's mastery applied; a cast that goes off is practice. */
function castSpell(m, id, tx, ty, floorZ) {
  const ok = withMastery(m, id, () => castPlainSpell(m, id, tx, ty, floorZ));
  if (ok) practice(m, id);
  return ok;
}
function castPlainSpell(m, id, tx, ty, floorZ) {
  const s = SP[id];
  if (!s) return false;
  if (s.form) return castFormSpell(m, id, tx, ty, floorZ); // data-driven spells (js/20-spells.js)
  if (!m.c.spells) {
    if (m === ctrl) say(m, 'This class has no spells', '#8c8578');
    return false;
  }
  if (!spellKnown(m, id)) {
    if (m === ctrl) say(m, 'Not learned', '#8c8578');
    return false;
  }
  if (s.manaPerTile) return false;
  if (!payMana(m, s.mana)) {
    if (m === ctrl) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
    }
    return false;
  }
  const a = Math.atan2(ty - m.y, tx - m.x),
    el = spellEl(id);
  if (s.manaPerTile) return false; // firewall is laid with the mouse (layFire), not cast
  sfx('cast_' + el, m);
  const cx = m.x + Math.cos(a) * 0.45,
    cy = m.y + Math.sin(a) * 0.45;
  if (el === 'fire') emitFireFx(cx, cy, id === 'fireball' ? 6 : 3);
  else if (el === 'water') emitWaterSplash(cx, cy, 5, true);
  else if (el === 'air') emitAirGust(cx, cy, a, 1.15);
  fxCast(m, el, a);
  const spellProj = {
    x: m.x + Math.cos(a) * 0.4,
    y: m.y + Math.sin(a) * 0.4,
    vx: Math.cos(a) * s.speed,
    vy: Math.sin(a) * s.speed,
    team: 'party',
    kind: el,
    spell: id,
    dmg: s.damage,
    burn: s.burnTime,
    aoe: s.radius || 0,
    life: SPELL_LIFE,
    r: s.radius ? 0.26 : el === 'fire' ? 0.14 : 0.18,
    src: m,
  };
  // Elevation-aware flight: aim at PROJECTILE_TARGET_Z_OFFSET above the floor under the target point.
  applyAim3D(spellProj, aimProjectile3D(m, tx, ty, s.speed, { floorZ, angle: a }));
  projs.push(spellProj);
  return true;
}
// fireball: bursts on whatever it hits, hurting everything around
function explode(p) {
  if (p.done) return;
  p.done = true;
  if (p.form) {
    // data-driven spell (js/20-spells.js): a ball bursts in its radius; a water bolt that meets fire douses it
    const s = SP[p.spell];
    spellArea(p.x, p.y, p.aoe || 0.9, p.aoe ? s : Object.assign({}, s, { damage: 0 }), p.kind, p.src, {
      splash: true,
      quiet: !p.aoe,
    });
    return;
  }
  if (p.kind === 'water') {
    const rad = p.aoe || (SP.water && SP.water.radius) || 2.4;
    const wet = (SP.water && SP.water.wetDuration) || 14;
    sfx('cast_water', p);
    emitWaterSplash(p.x, p.y, 12, true);
    fxImpact('water', p.x, p.y, rad);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + rnd() * 0.8;
      addPuddle(p.x + Math.cos(a) * rad * 0.45, p.y + Math.sin(a) * rad * 0.45, 0.75 + rnd() * 0.35, wet);
    }
    douseFire(p.x, p.y, rad, wet);
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d > rad + e.r) continue;
      damage(e, p.dmg * (1 - (0.4 * d) / rad), p, { col: ELCOL.water, kb: 2 });
      e.slowT = Math.max(e.slowT || 0, (SP.water && SP.water.slowTime) || 2.5);
      e.burn = 0;
    }
    return;
  }
  sfx('fireball_boom', p);
  fx.push({ kind: 'ring', x: p.x, y: p.y, z: p.aim3d ? p.floorZ : undefined, r: p.aoe, t: 0.5, c: ELCOL.fire });
  emitFireFx(p.x, p.y, 10);
  fxImpact('fire', p.x, p.y, p.aoe);
  for (const e of ents) {
    if (e.hp <= 0) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > p.aoe + e.r) continue;
    damage(e, p.dmg * (1 - (0.5 * d) / p.aoe), p, { col: ELCOL.fire, kb: 4 });
    e.burn = p.burn || 0;
  }
  if (p.kind === 'fire') igniteArea(p.x, p.y, Math.max(1.8, p.aoe * 0.85), p.src, p.aoe >= 1.6 ? 1.6 : 0.6);
}
// Firewall: while Magic is held, holding left click lays fire under the cursor. Not on a grid: a point every
// third of a tile. Each tile of length costs manaPerTile. Each point burns for duration seconds. Anyone can walk through.
let fireLay = null;
function layFire(m, dt) {
  withMastery(m, 'firewall', () => layFirePlain(m, dt));
}
function layFirePlain(m, dt) {
  const s = SP.firewall;
  if (!s) return;
  if (!fireLay) {
    fireLay = { kind: 'fire', pts: [], tick: 0, s, src: m, last: null };
    zones.push(fireLay);
  }
  const cur = cursorWorld();
  let x = cur.x,
    y = cur.y;
  const d0 = Math.hypot(x - m.x, y - m.y);
  if (d0 > s.maxRange) {
    x = m.x + ((x - m.x) / d0) * s.maxRange;
    y = m.y + ((y - m.y) / d0) * s.maxRange;
  }
  if (solidAt(x, y)) return;
  const L = fireLay.last;
  if (!L) {
    if (!payMana(m, s.manaPerTile * 0.34)) {
      say(m, 'Not enough mana', '#8c8578');
      sfx('no_mana');
      return;
    }
    fireLay.pts.push({ x, y, t: s.duration });
    emitFireFx(x, y, 3);
    igniteArea(x, y, 0.9, m, 0.65);
    fireLay.last = { x, y };
    return;
  }
  const d = Math.hypot(x - L.x, y - L.y),
    step = 0.34;
  for (let k = step; k <= d; k += step) {
    if (!payMana(m, s.manaPerTile * step)) {
      say(m, 'Out of mana', '#8c8578', 0.5);
      return;
    }
    const px = L.x + ((x - L.x) * k) / d,
      py = L.y + ((y - L.y) * k) / d;
    practice(m, 'firewall', step * 0.3);
    fireLay.pts.push({ x: px, y: py, t: s.duration });
    igniteArea(px, py, 0.9, m, 0.65);
    fireLay.last = { x: px, y: py };
  }
}
function updateZones(dt) {
  for (const z of zones) {
    for (const p of z.pts) p.t -= dt;
    z.pts = z.pts.filter(p => p.t > 0);
    z.tick -= dt;
    if (z.tick > 0 || !z.pts.length) continue;
    z.tick = 0.5;
    const cells = new Map();
    for (const p of z.pts) {
      const i = Math.floor(p.y) * MW + Math.floor(p.x);
      (cells.get(i) || cells.set(i, []).get(i)).push(p);
    }
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const tx = Math.floor(e.x),
        ty = Math.floor(e.y);
      let hit = false;
      for (let yy = ty - 1; yy <= ty + 1 && !hit; yy++)
        for (let xx = tx - 1; xx <= tx + 1 && !hit; xx++) {
          const L = cells.get(yy * MW + xx);
          if (L)
            for (const p of L)
              if (Math.hypot(p.x - e.x, p.y - e.y) < 0.3 + e.r) {
                hit = true;
                break;
              }
        }
      if (hit) {
        damage(
          e,
          z.s.damagePerSecond * 0.5,
          { x: e.x - Math.cos(e.face), y: e.y - Math.sin(e.face) },
          { col: ELCOL.fire, kb: 0, by: z.src }
        );
        e.burn = Math.max(e.burn || 0, z.s.burnTime);
      }
    }
  }
  zones = zones.filter(z => z.pts.length || z === fireLay);
}
const FIRE_LEVELS = {
  low: {
    rank: 1,
    height: 14,
    width: 12,
    tongues: 2,
    glowR: 16,
    glowA: 0.16,
    embers: 1,
    smoke: 1,
    spreadMul: 0.55,
    dmgMul: 0.65,
    fowR: 2,
    outer: '#b93424',
    mid: '#ea6c28',
    core: '#f4b94d',
  },
  med: {
    rank: 2,
    height: 24,
    width: 17,
    tongues: 3,
    glowR: 24,
    glowA: 0.24,
    embers: 2,
    smoke: 2,
    spreadMul: 0.85,
    dmgMul: 1.0,
    fowR: 2,
    outer: '#d93829',
    mid: '#ff7d2c',
    core: '#ffd86b',
  },
  high: {
    rank: 3,
    height: 38,
    width: 23,
    tongues: 4,
    glowR: 34,
    glowA: 0.34,
    embers: 4,
    smoke: 3,
    spreadMul: 1.2,
    dmgMul: 1.35,
    fowR: 3,
    outer: '#e33b24',
    mid: '#ff8e2b',
    core: '#fff099',
  },
  xhigh: {
    rank: 4,
    height: 56,
    width: 30,
    tongues: 5,
    glowR: 48,
    glowA: 0.45,
    embers: 6,
    smoke: 4,
    spreadMul: 1.5,
    dmgMul: 1.75,
    fowR: 4,
    outer: '#f03e1f',
    mid: '#ff9d2e',
    core: '#fffdf0',
  },
};
const fireIntensityFromHeat = heat => (heat < 1.35 ? 'low' : heat < 2.25 ? 'med' : heat < 3.25 ? 'high' : 'xhigh');
const fireIntensityOf = f => (f && FIRE_LEVELS[f.intensity] ? f.intensity : 'med');

function flameTonguePath(bx, by, w, h, lean, whip) {
  const hw = w * 0.5;
  const tipX = bx + lean + whip;
  const tipY = by - h;
  ctx.beginPath();
  ctx.moveTo(bx - hw * 0.68, by);
  ctx.bezierCurveTo(bx - hw * 1.15, by - h * 0.3, bx - hw * 0.55 + lean * 0.35, by - h * 0.72, tipX, tipY);
  ctx.bezierCurveTo(bx + hw * 0.55 + lean * 0.4, by - h * 0.66, bx + hw * 1.15, by - h * 0.28, bx + hw * 0.68, by);
  ctx.quadraticCurveTo(bx, by + Math.max(1.5, hw * 0.32), bx - hw * 0.68, by);
  ctx.closePath();
}

// Deterministic cel-shaded anime fire cluster driven by intensity tier (never calls rnd()).
function drawFlameCluster(qx, qy, levelId, seed, scale = 1, alpha = 1, wind = 0) {
  const spec = FIRE_LEVELS[levelId] || FIRE_LEVELS.med;
  const pulse = 0.92 + 0.08 * Math.sin(time * (6 + spec.rank * 1.6) + seed);
  const wTotal = spec.width * scale;
  const hBase = spec.height * scale;
  const rx = spec.glowR * scale * pulse;
  const ry = rx * 0.52;

  ctx.save();
  // Ground glow & ember bed
  ctx.globalAlpha = alpha * spec.glowA * 0.55;
  ctx.fillStyle = '#ff5a1f';
  ctx.beginPath();
  ctx.ellipse(qx, qy + 2, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = alpha * spec.glowA;
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.ellipse(qx, qy + 1, rx * 0.58, ry * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = alpha * 0.35;
  ctx.fillStyle = '#2a120d';
  ctx.beginPath();
  ctx.ellipse(qx, qy + 1, wTotal * 0.52, Math.max(3, wTotal * 0.24), 0, 0, Math.PI * 2);
  ctx.fill();

  // Rising dark smoke wisps behind the flames
  for (let k = 0; k < spec.smoke; k++) {
    const p = (((time * (0.45 + 0.08 * spec.rank) + seed * 0.31 + k / spec.smoke) % 1) + 1) % 1;
    const sx = qx + wind * 22 * p + Math.sin(p * 6 + seed + k * 2.1) * 4 * scale;
    const sy = qy - hBase * (0.28 + p * 1.18);
    const sz = (5 + spec.rank * 1.8) * scale * (0.55 + p * 1.1);
    ctx.globalAlpha = alpha * 0.52 * Math.sin(p * Math.PI);
    ctx.fillStyle = k % 2 ? '#3a302b' : '#241c19';
    ctx.beginPath();
    ctx.moveTo(sx - sz, sy);
    ctx.lineTo(sx - sz * 0.45, sy - sz * 0.72);
    ctx.lineTo(sx + sz * 0.55, sy - sz * 0.65);
    ctx.lineTo(sx + sz, sy + sz * 0.1);
    ctx.lineTo(sx + sz * 0.4, sy + sz * 0.65);
    ctx.lineTo(sx - sz * 0.6, sy + sz * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  // Build tongue geometry once for the 3 cel-shaded passes
  const n = spec.tongues;
  const tongues = [];
  for (let k = 0; k < n; k++) {
    const u = n === 1 ? 0 : k / (n - 1) - 0.5; // -0.5..0.5
    const centerBias = 1 - Math.abs(u) * 1.1; // tallest in center
    const bx = qx + u * wTotal * 0.84;
    const by = qy + Math.abs(u) * 2.2 * scale;
    const flick = 0.82 + 0.22 * Math.sin(time * (9 + k * 2.3) + seed + k * 1.7);
    const h = hBase * (0.56 + 0.56 * centerBias) * flick;
    const tw = (wTotal / Math.max(1.5, n * 0.58)) * (0.78 + 0.34 * centerBias);
    const lean = wind * (0.28 + 0.08 * spec.rank) * h;
    const whip = Math.sin(time * (11.5 + k * 1.9) + seed * 1.3 + k * 2.4) * (tw * 0.32);
    tongues.push({ bx, by, tw, h, lean, whip, centerBias });
  }

  // Pass 1: outer cel silhouette + dark ink outline
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#241512';
  ctx.lineWidth = Math.max(1.2, 1.8 * Math.min(1.2, scale));
  ctx.lineJoin = 'round';
  ctx.fillStyle = spec.outer;
  for (const tg of tongues) {
    flameTonguePath(tg.bx, tg.by, tg.tw, tg.h, tg.lean, tg.whip);
    ctx.fill();
    ctx.stroke();
  }

  // Pass 2: mid orange plane
  ctx.fillStyle = spec.mid;
  for (const tg of tongues) {
    flameTonguePath(tg.bx, tg.by - 0.5, tg.tw * 0.72, tg.h * 0.76, tg.lean * 0.82, tg.whip * 0.75);
    ctx.fill();
  }

  // Pass 3: bright inner core on central tongues
  ctx.fillStyle = spec.core;
  for (const tg of tongues) {
    if (tg.centerBias < 0.45 && n > 2) continue;
    flameTonguePath(tg.bx, tg.by - 1, tg.tw * 0.4, tg.h * 0.46, tg.lean * 0.6, tg.whip * 0.5);
    ctx.fill();
  }

  // Detached diamond flame licks above the crown (med/high/xhigh)
  const licks = spec.rank >= 4 ? 3 : spec.rank >= 3 ? 2 : spec.rank >= 2 ? 1 : 0;
  for (let k = 0; k < licks; k++) {
    const p = (((time * (1.8 + k * 0.35) + seed * 0.43 + k * 0.37) % 1) + 1) % 1;
    const lx = qx + wind * hBase * 0.45 * p + Math.sin(seed + k * 3.1 + p * 5) * wTotal * 0.28;
    const ly = qy - hBase * (0.78 + p * 0.52);
    const sz = (3.4 + spec.rank * 0.8) * scale * (1 - p * 0.72);
    ctx.globalAlpha = alpha * (1 - p) * 0.95;
    ctx.fillStyle = p < 0.45 ? spec.core : spec.mid;
    ctx.beginPath();
    ctx.moveTo(lx, ly - sz * 1.45);
    ctx.lineTo(lx + sz * 0.72, ly);
    ctx.lineTo(lx, ly + sz * 0.65);
    ctx.lineTo(lx - sz * 0.72, ly);
    ctx.closePath();
    ctx.fill();
  }

  // Rising ember sparks (plus white-hot diagonal streaks at xhigh)
  for (let k = 0; k < spec.embers; k++) {
    const p = (((time * (0.95 + (k % 3) * 0.28) + seed * 0.27 + k * 0.19) % 1) + 1) % 1;
    const ex = qx + wind * 32 * p + Math.sin(p * 7.5 + seed + k * 2.7) * (wTotal * 0.55);
    const ey = qy - hBase * (0.25 + p * 1.45);
    const sz = Math.max(1.2, (1.8 + (k % 2) * 0.8) * Math.min(1.25, scale) * (1 - p * 0.5));
    ctx.globalAlpha = alpha * Math.sin(p * Math.PI);
    if (spec.rank >= 4 && k % 2 === 0) {
      ctx.strokeStyle = '#fffdf0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - wind * 4 - Math.cos(seed + k) * 2.5, ey + 5.5);
      ctx.stroke();
    } else {
      ctx.fillStyle = k % 2 ? '#ff9233' : '#ffe680';
      ctx.fillRect(ex - sz / 2, ey - sz / 2, sz, sz);
    }
  }
  ctx.restore();
}

function drawFireTiles() {
  if (!fireTiles || !fireTiles.size) return;
  const wind = (typeof weather !== 'undefined' && weather && weather.wind) || 0;
  for (const fl of fireTiles.values()) {
    const idx = fl.y * MW + fl.x;
    if (!seen[idx]) continue;
    const q = toScreenZ(fl.x + 0.5, fl.y + 0.5, elevAt(fl.x, fl.y));
    if (q.x < -90 || q.x > VW + 90 || q.y < -120 || q.y > VH + 90) continue;
    const big = fl.isTree && treeKindAt(idx) ? Math.min(1.85, 0.85 + treeTopAt(idx) / 2.6) : 1; // taller trees burn taller
    drawFlameCluster(q.x, q.y, fireIntensityOf(fl), fl.x * 13.7 + fl.y * 7.3, big, vis[idx] ? 0.95 : 0.48, wind);
  }
}
// Deterministic luminous arcane flame for fire spells (no dark soot or charred mud).
function drawArcaneFlame(qx, qy, scale = 1, seed = 0, alpha = 1, wind = 0) {
  const pulse = 0.92 + 0.08 * Math.sin(time * 11 + seed);
  const hBase = 24 * scale * pulse;
  const wBase = 14 * scale;
  ctx.save();
  ctx.globalAlpha = alpha * 0.26;
  ctx.fillStyle = '#ff7a29';
  ctx.beginPath();
  ctx.ellipse(qx, qy + 1, wBase * 1.15, Math.max(4, wBase * 0.55), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = alpha * 0.32;
  ctx.fillStyle = '#ffe07a';
  ctx.beginPath();
  ctx.ellipse(qx, qy + 1, wBase * 0.65, Math.max(2.5, wBase * 0.32), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = alpha;
  const spires = [
    [-0.32, 0.72, 0.68],
    [0.32, 0.78, 0.66],
    [0, 1.0, 0.95],
  ];
  for (let k = 0; k < spires.length; k++) {
    const [u, hm, wm] = spires[k];
    const bx = qx + u * wBase;
    const flick = 0.85 + 0.18 * Math.sin(time * (12 + k * 2.1) + seed + k * 1.8);
    const h = hBase * hm * flick;
    const w = wBase * wm;
    const lean = wind * 0.25 * h + Math.sin(time * 10 + seed + k * 2.3) * 2.2 * scale;
    ctx.fillStyle = '#ff5a1f';
    ctx.strokeStyle = '#a82414';
    ctx.lineWidth = Math.max(1, 1.2 * scale);
    ctx.lineJoin = 'round';
    flameTonguePath(bx, qy, w, h, lean, lean * 0.35);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff9c2e';
    flameTonguePath(bx, qy - 0.5, w * 0.68, h * 0.76, lean * 0.8, lean * 0.25);
    ctx.fill();
    ctx.fillStyle = '#fffdf0';
    flameTonguePath(bx, qy - 1, w * 0.36, h * 0.48, lean * 0.55, lean * 0.15);
    ctx.fill();
  }
  for (let k = 0; k < 2; k++) {
    const p = (((time * (1.6 + k * 0.45) + seed * 0.37 + k * 0.5) % 1) + 1) % 1;
    const sx = qx + wind * 14 * p + Math.sin(p * 6 + seed + k * 2.9) * wBase * 0.45;
    const sy = qy - hBase * (0.45 + p * 0.95);
    const sz = Math.max(1.2, 2.3 * scale * (1 - p * 0.65));
    ctx.globalAlpha = alpha * Math.sin(p * Math.PI);
    ctx.fillStyle = '#fff6c0';
    ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
  }
  ctx.restore();
}
function drawZones() {
  const wind = (typeof weather !== 'undefined' && weather && weather.wind) || 0;
  for (const z of zones) {
    if (z.pts.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < z.pts.length; i++) {
        const a = z.pts[i - 1],
          b = z.pts[i];
        if (Math.hypot(b.x - a.x, b.y - a.y) > 1.2) continue;
        const p0 = toScreenZ(a.x, a.y, surfaceZAt(a.x, a.y));
        const p1 = toScreenZ(b.x, b.y, surfaceZAt(b.x, b.y));
        const al = Math.min(1, Math.min(a.t, b.t));
        ctx.globalAlpha = al * 0.55;
        ctx.strokeStyle = '#ff6a22';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
        ctx.globalAlpha = al * 0.8;
        ctx.strokeStyle = '#ffe680';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }
    z.pts.forEach((p, i) => {
      if (drawSprite('object.fx.firewall', p.x, p.y, -i * 0.13, false, Math.min(1, p.t))) return;
      const q = toScreenZ(p.x, p.y, surfaceZAt(p.x, p.y));
      drawArcaneFlame(q.x, q.y, 0.85, i * 2.13, Math.min(1, p.t), wind);
    });
  }
}
const SPELL_LIFE = 1.4;
const front = (m, d) => ({ x: m.x + Math.cos(m.face) * d, y: m.y + Math.sin(m.face) * d });
// hold C: a long, thin path preview along your facing; the scroll wheel turns it; release to cast
let aiming = false;
function drawSpellPreview() {
  if (!aiming || !ctrl || !canAimSpell(ctrl)) return;
  withMastery(ctrl, curSpell(), drawAimedSpell);
}
function drawAimedSpell() {
  if (isFormSpell(curSpell()) && !PROJECTILE_FORMS[SP[curSpell()].form]) return drawFormPreview(ctrl, curSpell());
  const id = curSpell(),
    s = SP[id],
    el = spellEl(id),
    m = ctrl,
    col = ELCOL[el];
  if (s.manaPerTile) {
    // firewall: show how far you can lay it, and the cursor
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283;
      pts.push(toScreenZ(m.x + Math.cos(a) * s.maxRange, m.y + Math.sin(a) * s.maxRange, groundZ(m)));
    }
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    poly(pts, null, col);
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    drawUiTag(
      mouse.sx,
      mouse.sy - 24,
      s.name.toUpperCase() + ': HOLD LEFT CLICK AND DRAG  ' + s.manaPerTile + ' MP / TILE',
      { color: col }
    );
    return;
  }
  // Non-firewall spells use the 3D elevation-aware aim line + floor marker (drawElevationAim, js/12-render.js).
}
function castLight(m, x, y, scale) {
  const g = GL.light;
  const R = g.radius * scale;
  fx.push({ kind: 'ring', x, y, r: R, t: 0.45, c: ELCOL.light });
  for (const e of ents)
    if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < R + e.r) {
      damage(e, g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1), { x, y }, { col: ELCOL.light, kb: 3, by: m });
      e.stunT = Math.max(e.stunT, g.stun);
      e.st = 'stun';
      e.t = g.stun;
    }
}
function castCrossEight(m, x, y, scale) {
  const g = GL.cross_eight || { damage: 24, radius: 2.8, stun: 0.9, undeadMultiplier: 1.5 };
  const R = g.radius * (0.75 + 0.35 * scale);
  fx.push({ kind: 'ring', x, y, r: R, t: 0.55, c: ELCOL.cross_eight });
  fx.push({ kind: 'ring', x, y, r: R * 0.55, t: 0.42, c: '#f3c76a' });
  fx.push({ kind: 'puff', x, y, t: 0.45, c: ELCOL.cross_eight });
  for (const e of ents) {
    if (e.hp > 0 && Math.hypot(e.x - x, e.y - y) < R + e.r) {
      damage(
        e,
        g.damage * scale * (e.b.undead ? g.undeadMultiplier : 1),
        { x, y },
        { col: ELCOL.cross_eight, kb: 4.2, by: m }
      );
      e.stunT = Math.max(e.stunT, g.stun);
      e.st = 'stun';
      e.t = g.stun;
    }
  }
}
function castGlyph(m, shape) {
  if (!shape) return false;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return false;
  }
  const accPct = shape.accPct != null ? shape.accPct : Math.round((shape.accuracy ?? 1) * 100);
  if (shape.fizzle) {
    say(m, 'Glyph fizzled (' + accPct + '% ACC)', '#8c8578', 1.1);
    if (m === ctrl) sfx('burst_miss');
    return false;
  }
  const g = GL[shape.el] || GL.light;
  if (m.ink < g.ink || !canPayMana(m, g.mana)) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return false;
  }
  payMana(m, g.mana);
  m.ink -= g.ink;
  sfx(shape.el === 'dark' ? 'glyph_dark' : 'glyph_light', m);
  const label = shape.name || (shape.el === 'cross_eight' ? 'Crossed Eight' : shape.el === 'light' ? 'Light' : 'Dark');
  say(m, label + ' ' + accPct + '% ACC', ELCOL[shape.el] || '#f0ede4', 1.1);
  if (shape.el === 'light') castLight(m, shape.cx, shape.cy, shape.scale);
  else if (shape.el === 'cross_eight') castCrossEight(m, shape.cx, shape.cy, shape.scale);
  else {
    const a = Math.atan2(shape.ey - m.y, shape.ex - m.x);
    const darkProj = {
      x: m.x,
      y: m.y,
      vx: Math.cos(a) * g.speed,
      vy: Math.sin(a) * g.speed,
      team: 'party',
      kind: 'dark',
      dmg: g.damage * shape.scale,
      life: 1.4,
      r: 0.2,
      src: m,
    };
    applyAim3D(darkProj, aimProjectile3D(m, shape.ex, shape.ey, g.speed, { floorZ: auxCursor.z, angle: a }));
    projs.push(darkProj);
  }
  return true;
}
// ---------- spreadable forest fire & Water fire negation ----------
const FIRE_CAP = 220;
let fireDmgTick = 0;

function isFlammableTile(t) {
  // Trees (2), grass/forest floor (0), saplings (10), and unburnt stumps (12) can catch fire.
  // Stone/roads (9), dungeon floors (3), walls (1,7,8), rivers (11), and already charred tiles (13,14) do not burn.
  return t === 2 || t === 0 || t === 10 || t === 12;
}
// True if the target tile is water (11) or the segment between two tiles crosses a river tile.
function riverBetweenTiles(x0, y0, x1, y1) {
  if (tileAt(x1, y1) === 11) return true;
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
    if (dx && dy && (tileAt(x1, y0) === 11 || tileAt(x0, y1) === 11)) return true;
    return false;
  }
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 0.35));
  for (let s = 1; s < steps; s++) {
    const f = s / steps;
    const tx = Math.floor(x0 + 0.5 + dx * f);
    const ty = Math.floor(y0 + 0.5 + dy * f);
    if (tileAt(tx, ty) === 11) return true;
  }
  return false;
}
function igniteTile(tx, ty, force = false, by = null, boost = 0) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  const i = ty * MW + tx;
  const t = map[i];
  if (t === 11 || !isFlammableTile(t)) return false;
  if (!force && wetTiles.has(i)) return false;
  if (fireTiles.has(i)) return false;
  if (fireTiles.size >= FIRE_CAP) return false;
  const rain = (typeof weather !== 'undefined' && weather && weather.rain) || 0;
  const wet = (typeof weather !== 'undefined' && weather && weather.wet) || 0;
  const bName = biomeNameAt(tx, ty);
  const bPal = BIOME_PALETTE[bName] || BIOME_PALETTE.forest;
  // Snow/frozen ground resists ignition unless forced
  if (!force && bName === 'snow' && t !== 2 && rnd() > 0.35) return false;
  const isTree = t === 2;
  // Rain resists igniting open ground/brush unless forced
  if (!force && rain > 0.15 && !isTree && rnd() < rain * 0.55) return false;
  const lifeMult = bName === 'snow' ? 0.55 : bName === 'desert' ? 0.85 : 1;
  const maxLife = (isTree ? 9.0 + rnd() * 2.2 : t === 12 ? 5.0 : 5.4 + rnd() * 1.4) * lifeMult;
  const big = isTree && treeKindAt(i) ? Math.min(2.0, treeTopAt(i) / 1.8) : 1;
  const baseHeat = isTree ? 1.95 + (big - 1) * 0.65 : t === 12 ? 1.45 : t === 10 ? 1.05 : 0.95;
  const clBoost = clamp(boost || 0, 0, 2.2);
  const heat = clamp(baseHeat * 0.8 + clBoost - rain * 1.15, 0.35, 4.2);
  const rainDelay = 1 + rain * 2.5 + wet * 0.5;
  fireTiles.set(i, {
    x: tx,
    y: ty,
    life: maxLife,
    maxLife,
    spreadT: ((1.9 + rnd() * 0.9) * rainDelay) / (bPal.fireRate || 1),
    isTree,
    by, // the party member who lit it, for kill credit
    baseHeat,
    boost: clBoost,
    heat,
    intensity: fireIntensityFromHeat(heat),
  });
  return true;
}
function igniteArea(wx, wy, radius, by = null, boost = 0) {
  const r = Math.ceil(radius);
  const cx = Math.floor(wx),
    cy = Math.floor(wy);
  let count = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      const dist = Math.hypot(x + 0.5 - wx, y + 0.5 - wy);
      if (dist <= radius + 0.35) {
        if (riverBetweenTiles(cx, cy, x, y)) continue;
        const tileBoost = Math.max(0, boost * (1 - dist / (radius + 0.5)) + (dist < 0.9 ? 0.35 : 0));
        if (igniteTile(x, y, false, by, tileBoost)) count++;
      }
    }
  return count;
}
// Water magic extinguishes active fire tiles & firewall points, clears burn status, and wets tiles against re-ignition.
function douseFire(wx, wy, radius, wetDuration = 14) {
  const r = Math.ceil(radius);
  const cx = Math.floor(wx),
    cy = Math.floor(wy);
  let putOut = 0;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
      if (Math.hypot(x + 0.5 - wx, y + 0.5 - wy) > radius + 0.35) continue;
      const i = y * MW + x;
      if (fireTiles.delete(i)) {
        putOut++;
        fx.push({ kind: 'puff', x: x + 0.5, y: y + 0.5, t: 0.35, c: '#cfe8f7' });
      }
      wetTiles.set(i, Math.max(wetTiles.get(i) || 0, wetDuration));
    }
  for (const z of zones) {
    if (z.kind !== 'fire') continue;
    const before = z.pts.length;
    z.pts = z.pts.filter(pt => Math.hypot(pt.x - wx, pt.y - wy) > radius);
    putOut += before - z.pts.length;
  }
  for (const p of party) if (p.hp > 0 && Math.hypot(p.x - wx, p.y - wy) <= radius + p.r) p.burn = 0;
  for (const e of ents) if (e.hp > 0 && Math.hypot(e.x - wx, e.y - wy) <= radius + e.r) e.burn = 0;
  fx.push({ kind: 'ring', x: wx, y: wy, r: radius, t: 0.45, c: ELCOL.water });
  fx.push({ kind: 'puff', x: wx, y: wy, t: 0.4, c: ELCOL.water });
  return putOut;
}
function updateFireTiles(dt) {
  if (wetTiles.size) {
    for (const [i, rem] of wetTiles) {
      if (rem - dt <= 0) wetTiles.delete(i);
      else wetTiles.set(i, rem - dt);
    }
  }
  if (!fireTiles.size) return;
  const rain = (typeof weather !== 'undefined' && weather && weather.rain) || 0;
  const wet = (typeof weather !== 'undefined' && weather && weather.wet) || 0;
  const rainDelay = 1 + rain * 2.5 + wet * 0.5;
  const rainSpreadMul = Math.max(0.04, (1 - rain * 0.88) * (1 - wet * 0.35));
  fireDmgTick -= dt;
  const doDmg = fireDmgTick <= 0;
  if (doDmg) fireDmgTick = 0.5;
  const toSpread = [];
  const burnedOut = [];
  for (const [i, f] of fireTiles) {
    f.life -= dt * (1 + rain * 1.15);
    f.boost = Math.max(0, (f.boost || 0) - dt * 0.35);
    let nBurn = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = f.x + dx;
        const ny = f.y + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        if (fireTiles.has(ny * MW + nx)) nBurn++;
      }
    const frac = clamp(f.life / (f.maxLife || 6), 0, 1);
    const env = frac > 0.78 ? 0.78 + ((1 - frac) / 0.22) * 0.24 : frac >= 0.26 ? 1.04 : 0.28 + (frac / 0.26) * 0.76;
    const baseHeat = f.baseHeat ?? (f.isTree ? 2.0 : 1.1);
    f.heat = clamp((baseHeat + nBurn * 0.34 + (f.boost || 0)) * env - rain * 1.35 - wet * 0.2, 0.3, 4.5);
    f.intensity = fireIntensityFromHeat(f.heat);
    f.spreadT -= dt;
    if (f.spreadT <= 0) {
      const bPal = BIOME_PALETTE[biomeNameAt(f.x, f.y)] || BIOME_PALETTE.forest;
      f.spreadT = ((2.3 + rnd() * 1.2) * rainDelay) / (bPal.fireRate || 1);
      toSpread.push(f);
    }
    if (f.life <= 0) burnedOut.push([i, f]);
  }
  for (const f of toSpread) {
    if (fireTiles.size >= FIRE_CAP) break;
    const spec = FIRE_LEVELS[fireIntensityOf(f)] || FIRE_LEVELS.med;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = f.x + dx,
          ny = f.y + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const ni = ny * MW + nx;
        const nt = map[ni];
        if (!isFlammableTile(nt) || wetTiles.has(ni)) continue;
        if (riverBetweenTiles(f.x, f.y, nx, ny)) continue;
        const diag = dx && dy ? 0.55 : 1;
        const nb = BIOME_PALETTE[biomeNameAt(nx, ny)] || BIOME_PALETTE.forest;
        const baseChance = nt === 2 ? 0.27 * (treeKindAt(ni)?.burn ?? 1) : nt === 10 || nt === 12 ? 0.15 : 0.11;
        const chance = baseChance * diag * (nb.fireMult ?? 1) * spec.spreadMul * rainSpreadMul;
        if (rnd() < chance) igniteTile(nx, ny, false, f.by, 0);
      }
  }
  for (const [i, f] of burnedOut) {
    fireTiles.delete(i);
    const t = map[i];
    if (t === 2 || t === 12) {
      map[i] = 13; // charred stump
      treeHp.delete(i);
      flowT = 0;
    } else if (t === 0 || t === 10) {
      map[i] = 14; // scorched ground
      saplings.delete(i);
    }
    fx.push({ kind: 'puff', x: f.x + 0.5, y: f.y + 0.5, t: 0.35, c: '#3a3631' });
  }
  if (doDmg && fireTiles.size) {
    for (const e of ents) {
      if (e.hp <= 0) continue;
      const i = Math.floor(e.y) * MW + Math.floor(e.x);
      const fl = fireTiles.get(i);
      if (fl) {
        const spec = FIRE_LEVELS[fireIntensityOf(fl)] || FIRE_LEVELS.med;
        damage(e, Math.round(6 * spec.dmgMul), { x: e.x, y: e.y }, { col: ELCOL.fire, kb: 0, by: fl.by });
        e.burn = Math.max(e.burn || 0, 1.5);
      }
    }
    for (const p of party) {
      if (p.hp <= 0 || (p.z || 0) >= elevAt(Math.floor(p.x), Math.floor(p.y)) + 0.5) continue;
      const i = Math.floor(p.y) * MW + Math.floor(p.x);
      const fl = fireTiles.get(i);
      if (fl) {
        const spec = FIRE_LEVELS[fireIntensityOf(fl)] || FIRE_LEVELS.med;
        damage(p, Math.round(4 * spec.dmgMul), { x: p.x, y: p.y }, { col: ELCOL.fire, kb: 0 });
        p.burn = Math.max(p.burn || 0, 1.2);
      }
    }
    for (const f of forts.slice()) {
      if (f.mat !== 'wood') continue;
      const hitIdx = f.cells.find(ci => fireTiles.has(ci));
      if (hitIdx !== undefined) {
        const spec = FIRE_LEVELS[fireIntensityOf(fireTiles.get(hitIdx))] || FIRE_LEVELS.med;
        fortHit(f, Math.round(8 * spec.dmgMul));
      }
    }
  }
}
// ---------- $P/$Q multi-stroke point-cloud glyph recognizer (< 1 ms, stroke-order & direction invariant) ----------
const Q_N = 32;
let qTemplatesCache = null;

function qStrokeLen(pts) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}
function qResampleStroke(pts, n, sid) {
  if (!pts.length || n <= 0) return [];
  if (n === 1 || pts.length === 1) return [{ x: pts[0].x, y: pts[0].y, sid }];
  const total = qStrokeLen(pts);
  if (total < 1e-6) {
    const out = [];
    for (let i = 0; i < n; i++) out.push({ x: pts[0].x, y: pts[0].y, sid });
    return out;
  }
  const I = total / (n - 1);
  let D = 0;
  const out = [{ x: pts[0].x, y: pts[0].y, sid }];
  const src = pts.map(p => ({ x: p.x, y: p.y }));
  for (let i = 1; i < src.length; i++) {
    const d = Math.hypot(src[i].x - src[i - 1].x, src[i].y - src[i - 1].y);
    if (D + d >= I) {
      const qx = src[i - 1].x + ((I - D) / d) * (src[i].x - src[i - 1].x);
      const qy = src[i - 1].y + ((I - D) / d) * (src[i].y - src[i - 1].y);
      const q = { x: qx, y: qy, sid };
      out.push(q);
      src.splice(i, 0, { x: qx, y: qy });
      D = 0;
    } else {
      D += d;
    }
  }
  while (out.length < n) out.push({ x: src[src.length - 1].x, y: src[src.length - 1].y, sid });
  if (out.length > n) out.length = n;
  return out;
}
function qNormalizeCloud(strokes, N = Q_N) {
  const clean = [];
  for (const st of strokes || []) {
    if (!st || st.length < 2) continue;
    clean.push(st.map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y })));
  }
  if (!clean.length) return null;
  const lens = clean.map(qStrokeLen);
  const sumLen = lens.reduce((a, b) => a + b, 0);
  if (sumLen < 1e-4) return null;
  // Allocate N points proportionally across strokes (each stroke gets >= 2 points)
  const counts = lens.map(l => Math.max(2, Math.round((l / sumLen) * N)));
  let diff = counts.reduce((a, b) => a + b, 0) - N;
  while (diff > 0) {
    let best = 0;
    for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
    if (counts[best] <= 2) break;
    counts[best]--;
    diff--;
  }
  while (diff < 0) {
    let best = 0;
    for (let i = 1; i < lens.length; i++) if (lens[i] > lens[best]) best = i;
    counts[best]++;
    diff++;
  }
  const pts = [];
  for (let i = 0; i < clean.length; i++) {
    for (const p of qResampleStroke(clean[i], counts[i], i)) pts.push(p);
  }
  let minx = 1e9,
    miny = 1e9,
    maxx = -1e9,
    maxy = -1e9;
  for (const p of pts) {
    if (p.x < minx) minx = p.x;
    if (p.x > maxx) maxx = p.x;
    if (p.y < miny) miny = p.y;
    if (p.y > maxy) maxy = p.y;
  }
  const scale = Math.max(maxx - minx, maxy - miny);
  if (scale < 1e-4) return null;
  let cx = 0,
    cy = 0;
  for (const p of pts) {
    p.x = (p.x - minx) / scale;
    p.y = (p.y - miny) / scale;
    cx += p.x;
    cy += p.y;
  }
  cx /= pts.length;
  cy /= pts.length;
  for (const p of pts) {
    p.x -= cx;
    p.y -= cy;
  }
  return pts;
}
function qCloudDistance(ptsA, ptsB, start) {
  const n = ptsA.length;
  const matched = new Uint8Array(n);
  let sum = 0,
    wSum = 0;
  let i = start;
  do {
    let best = 1e9,
      idx = -1;
    for (let j = 0; j < n; j++) {
      if (matched[j]) continue;
      const d = Math.hypot(ptsA[i].x - ptsB[j].x, ptsA[i].y - ptsB[j].y);
      if (d < best) {
        best = d;
        idx = j;
      }
    }
    if (idx >= 0) matched[idx] = 1;
    const w = 1 - ((i - start + n) % n) / n;
    sum += w * best;
    wSum += w;
    i = (i + 1) % n;
  } while (i !== start);
  return sum / Math.max(1e-6, wSum);
}
function qGreedyCloudMatch(ptsA, ptsB) {
  const n = ptsA.length;
  const step = Math.max(1, Math.floor(Math.sqrt(n)));
  let best = 1e9;
  for (let i = 0; i < n; i += step) {
    const d1 = qCloudDistance(ptsA, ptsB, i);
    const d2 = qCloudDistance(ptsB, ptsA, i);
    if (d1 < best) best = d1;
    if (d2 < best) best = d2;
  }
  return best;
}
function getQTemplates() {
  if (qTemplatesCache && qTemplatesCache.src === GL.templates) return qTemplatesCache.list;
  const raw = Array.isArray(GL.templates) ? GL.templates : [];
  const list = [];
  for (const t of raw) {
    const cloud = qNormalizeCloud(t.strokes, Q_N);
    if (cloud) list.push({ el: t.el, name: t.name || t.el, strokeCount: t.strokes.length, cloud });
  }
  qTemplatesCache = { src: GL.templates, list };
  return list;
}
function classifyGlyphQ(strokes, pageDiag) {
  const valid = (strokes || []).filter(s => s && s.length >= 2);
  if (!valid.length) return null;
  let minx = 1e9,
    miny = 1e9,
    maxx = -1e9,
    maxy = -1e9,
    ptCount = 0;
  for (const s of valid) {
    for (const p of s) {
      const px = Array.isArray(p) ? p[0] : p.x;
      const py = Array.isArray(p) ? p[1] : p.y;
      if (px < minx) minx = px;
      if (px > maxx) maxx = px;
      if (py < miny) miny = py;
      if (py > maxy) maxy = py;
      ptCount++;
    }
  }
  if (ptCount < 4) return null;
  const diag = Math.hypot(maxx - minx, maxy - miny);
  if (diag < 22) return null;
  const cloud = qNormalizeCloud(valid, Q_N);
  if (!cloud) return null;
  const templates = getQTemplates();
  if (!templates.length) return null;
  let bestT = null,
    bestDist = 1e9;
  for (const t of templates) {
    let d = qGreedyCloudMatch(cloud, t.cloud);
    // Light nudge so multi-stroke templates (e.g. Figure-8 + crossbar) don't collide with single-stroke circles
    if (t.strokeCount >= 2 && valid.length === 1) d += 0.08;
    if (d < bestDist) {
      bestDist = d;
      bestT = t;
    }
  }
  let totalLen = 0;
  for (const s of valid) totalLen += qStrokeLen(s.map(p => (Array.isArray(p) ? { x: p[0], y: p[1] } : p)));
  const chaosPen = totalLen / Math.max(1, diag) > 6.5 ? 0.12 : 0;
  const accuracy = clamp(1 - (bestDist + chaosPen) / 0.27, 0, 1);
  const accPct = Math.round(accuracy * 100);
  const minAcc = GL.minAccuracy != null ? GL.minAccuracy : 0.45;
  const fizzle = accuracy < minAcc;
  const sizeFactor = clamp(diag / Math.max(40, (pageDiag || 160) * 0.55), 0.75, 1.25);
  const scale = clamp((0.55 + 0.95 * accuracy) * (0.85 + 0.15 * sizeFactor), 0.5, 1.6);
  return {
    el: bestT.el,
    name: bestT.name,
    accuracy,
    accPct,
    dist: bestDist,
    scale,
    fizzle,
  };
}
function classify(strokes, pageDiag) {
  return classifyGlyphQ(strokes, pageDiag);
}
function ensureAuxCursor() {
  if (!ctrl) return;
  if (!auxCursor.active) {
    const f = front(ctrl, 3.0);
    auxCursor.x = clamp(f.x, 1, (MW || 10) - 1);
    auxCursor.y = clamp(f.y, 1, (MH || 10) - 1);
    auxCursor.active = true;
  }
}
function setAuxCursor(wx, wy) {
  auxCursor.x = clamp(wx, 0.5, (MW || 10) - 0.5);
  auxCursor.y = clamp(wy, 0.5, (MH || 10) - 0.5);
  auxCursor.z = targetFloorZAt(auxCursor.x, auxCursor.y);
  auxCursor.active = true;
}
function aimShape(m, shape) {
  ensureAuxCursor();
  const tx = auxCursor.active ? auxCursor.x : front(m, 2.6).x;
  const ty = auxCursor.active ? auxCursor.y : front(m, 2.6).y;
  return Object.assign(shape, { cx: tx, cy: ty, ex: tx, ey: ty });
}
// ---------- spellbook (toggle with G, anchored bottom-right, RMB turns page & casts at 2nd cursor) ----------
let book = null;
function bookLayout() {
  const w = Math.min(392, VW - 24),
    h = Math.min(256, VH - 90),
    x = VW - w - 14,
    y = VH - h - 72;
  return { x, y, w, h, px: x + Math.round(w * 0.48) + 8, py: y + 26, pw: Math.round(w * 0.52) - 18, ph: h - 56 };
}
function inBook(L, x, y) {
  return x >= L.x - 8 && x <= L.x + L.w + 8 && y >= L.y - 8 && y <= L.y + L.h + 8;
}
function openBook() {
  if (!ctrl || !ctrl.c.glyphs) {
    if (ctrl) say(ctrl, 'This class has no glyphs', '#8c8578');
    return;
  }
  book = { strokes: [], cur: null, flipT: 0, flipDur: 0.24, pageNum: 1, lastResult: null };
  ensureAuxCursor();
}
function closeBook(cast) {
  if (!book) return;
  const L = bookLayout(),
    shape = cast ? classifyGlyphQ(book.strokes, Math.hypot(L.pw, L.ph)) : null;
  book = null;
  auxCursor.dragging = false;
  if (!isClericFatigueSapping(ctrl)) auxCursor.active = false;
  if (cast && shape) castGlyph(ctrl, aimShape(ctrl, shape));
}
function turnBookPage() {
  if (!book || !ctrl) return null;
  if (book.cur && book.cur.length > 1) book.strokes.push(book.cur);
  book.cur = null;
  const L = bookLayout();
  const shape = classifyGlyphQ(book.strokes, Math.hypot(L.pw, L.ph));
  book.strokes = [];
  book.flipT = book.flipDur || 0.24;
  book.pageNum = (book.pageNum || 1) + 1;
  if (typeof playPageTurnSfx === 'function') playPageTurnSfx();
  if (!shape) {
    say(ctrl, 'Blank page turned', '#8c8578', 0.8);
    book.lastResult = { name: 'BLANK', accPct: 0, fizzle: true, el: 'light', t: 1.8 };
    return null;
  }
  const aimed = aimShape(ctrl, shape);
  const castOk = castGlyph(ctrl, aimed);
  book.lastResult = {
    name: shape.name || shape.el,
    accPct: shape.accPct,
    fizzle: shape.fizzle || !castOk,
    el: shape.el,
    t: 2.6,
  };
  return aimed;
}
function castBookStroke() {
  return !!turnBookPage();
}
function updateBook(dt) {
  if (!book) return;
  if (book.flipT > 0) book.flipT = Math.max(0, book.flipT - dt);
  if (book.lastResult && book.lastResult.t > 0) book.lastResult.t = Math.max(0, book.lastResult.t - dt);
}
function inPage(L, x, y) {
  return x >= L.px && x < L.px + L.pw && y >= L.py && y < L.py + L.ph;
}
function drawBook() {
  if (!book) return;
  const L = bookLayout(),
    m = ctrl,
    mid = L.x + Math.round(L.w * 0.48);
  // charcoal binding like the Settings card, ivory pages
  ctx.fillStyle = '#000';
  ctx.fillRect(L.x + 8, L.y + 8, L.w, L.h);
  ctx.fillStyle = '#343437';
  ctx.fillRect(L.x - 7, L.y - 7, L.w + 14, L.h + 14);
  ctx.strokeStyle = '#565658';
  ctx.strokeRect(L.x - 6.5, L.y - 6.5, L.w + 13, L.h + 13);
  ctx.fillStyle = '#e9e4d4';
  ctx.fillRect(L.x, L.y, mid - L.x - 2, L.h);
  ctx.fillStyle = '#f0ede4';
  ctx.fillRect(mid + 2, L.y, L.x + L.w - mid - 2, L.h);
  ctx.fillStyle = '#242426';
  ctx.fillRect(mid - 2, L.y, 4, L.h);
  ctx.fillStyle = '#19191a';
  ctx.textAlign = 'left';
  ctx.font = uiDisplay(19);
  ctx.fillText('SPELLBOOK', L.x + 8, L.y + 21);
  ctx.font = uiText(10);
  ctx.textAlign = 'right';
  ctx.fillText('[' + keyName(KB.ultimate) + ']  P.' + (book.pageNum || 1), mid - 8, L.y + 20);
  ctx.textAlign = 'left';
  ctx.font = uiText(11);
  const c8 = GL.cross_eight || { mana: 12, ink: 20 };
  const lines = [
    'LMB page: draw strokes',
    'RMB: turn page & cast',
    'LMB map: 2nd cursor',
    '',
    'GLYPHS ($Q):',
    'O     = LIGHT',
    'Z /   = DARK',
    '8+BAR = CROSSED EIGHT',
    '',
    'MP ' + Math.floor(m.mana) + '  INK ' + Math.floor(m.ink),
    'L:' + GL.light.mana + ' D:' + GL.dark.mana + ' 8:' + c8.mana + ' MP',
  ];
  lines.forEach((t, i) => ctx.fillText(t, L.x + 8, L.y + 39 + i * 16));
  if (book.lastResult && book.lastResult.t > 0) {
    const lr = book.lastResult;
    ctx.fillStyle = '#242426';
    ctx.fillRect(L.x + 8, L.y + L.h - 24, mid - L.x - 18, 18);
    ctx.fillStyle = lr.fizzle ? '#e14b4b' : '#7ee07e';
    ctx.font = uiText(10, true);
    ctx.fillText(
      (lr.fizzle ? 'FIZZLE ' : 'CAST ') + lr.name.toUpperCase().slice(0, 10) + ' ' + lr.accPct + '%',
      L.x + 12,
      L.y + L.h - 11
    );
  }
  ctx.strokeStyle = '#8f8a80';
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(L.px, L.py, L.pw, L.ph);
  ctx.setLineDash([]);
  const allStrokes = book.strokes.concat(book.cur ? [book.cur] : []);
  ctx.strokeStyle = '#19191a';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'miter';
  for (const st of allStrokes) {
    if (st.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(st[0].x, st[0].y);
    for (const p of st) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  // Flat-color rough-UI page-flip animation sweeping from right page across spine to left
  if (book.flipT > 0) {
    const prog = 1 - book.flipT / (book.flipDur || 0.24); // 0 -> 1
    const rw = L.x + L.w - mid - 2;
    const lw = mid - L.x - 2;
    if (prog < 0.5) {
      const w = Math.max(4, Math.round(rw * (1 - prog * 2)));
      ctx.fillStyle = '#d6d2c6';
      ctx.fillRect(mid + 2, L.y + 2, w, L.h - 4);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeRect(mid + 2, L.y + 2, w, L.h - 4);
    } else {
      const w = Math.max(4, Math.round(lw * ((prog - 0.5) * 2)));
      ctx.fillStyle = '#e2ded3';
      ctx.fillRect(mid - 2 - w, L.y + 2, w, L.h - 4);
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.strokeRect(mid - 2 - w, L.y + 2, w, L.h - 4);
    }
    ctx.lineWidth = 1;
  }
  const g = classifyGlyphQ(allStrokes, Math.hypot(L.pw, L.ph));
  ctx.fillStyle = '#242426';
  ctx.fillRect(L.px, L.y + L.h - 24, L.pw, 18);
  ctx.font = uiText(11, true);
  if (g) {
    ctx.fillStyle = g.fizzle
      ? '#e14b4b'
      : g.el === 'cross_eight'
        ? '#7fe3ff'
        : g.el === 'light'
          ? '#f3c76a'
          : '#ff8a3d';
    ctx.fillText(g.name.toUpperCase() + '  ' + g.accPct + '% ACC', L.px + 6, L.y + L.h - 11);
  } else {
    ctx.fillStyle = '#dedbd3';
    ctx.fillText(allStrokes.length ? 'RMB: TURN PAGE & CAST' : 'DRAW GLYPH (MULTI-STROKE)', L.px + 6, L.y + L.h - 11);
  }
}
function startBurst() {
  const m = ctrl,
    g = GL.burst;
  if (!m.c.glyphs) {
    say(m, 'This class has no glyphs', '#8c8578');
    return;
  }
  if (m.ink < g.ink || !canPayMana(m, g.mana)) {
    say(m, 'Not enough mana or ink', '#8c8578');
    if (m === ctrl) sfx('no_mana');
    return;
  }
  payMana(m, g.mana);
  m.ink -= g.ink;
  const pts = [],
    w = front(m, 2.6),
    sc = toScreen(w.x, w.y);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * ((Math.PI * 4) / 5);
    pts.push({ sx: sc.x + Math.cos(a) * 70, sy: sc.y - 20 + Math.sin(a) * 70, at: time + 0.75 + i * 0.42, res: null });
  }
  burst = { wx: w.x, wy: w.y, pts, idx: 0, hits: 0 };
}
function burstClick() {
  const p = burst.pts[burst.idx];
  if (!p) return;
  const dt = Math.abs(time - p.at),
    d = Math.hypot(mouse.sx - p.sx, mouse.sy - p.sy);
  if (d < 26 && dt < 0.2) {
    p.res = 'hit';
    burst.hits++;
    sfx('burst_tick');
  } else {
    p.res = 'miss';
    sfx('burst_miss');
  }
  burst.idx++;
}
function updateBurst() {
  if (!burst) return;
  const p = burst.pts[burst.idx];
  if (p && time > p.at + 0.2) {
    p.res = 'miss';
    sfx('burst_miss');
    burst.idx++;
  }
  if (burst.idx >= 5) {
    const g = GL.burst;
    if (burst.hits >= 3) {
      fx.push({ kind: 'ring', x: burst.wx, y: burst.wy, r: g.radius, t: 0.5, c: '#f3c76a' });
      for (const e of ents)
        if (e.hp > 0 && Math.hypot(e.x - burst.wx, e.y - burst.wy) < g.radius + e.r)
          damage(
            e,
            g.damagePerHit * burst.hits * (e.b.undead ? GL.light.undeadMultiplier : 1),
            { x: burst.wx, y: burst.wy },
            { col: '#f3c76a', kb: 4 }
          );
      say(ctrl, 'Burst ' + burst.hits + '/5', '#f0ede4');
      sfx('glyph_light', { x: burst.wx, y: burst.wy });
    } else say(ctrl, 'Burst fizzles', '#8c8578');
    burst = null;
  }
}

// ---------- modular magic unlock helpers & Clerical spells ----------
let healHoverTarget = null;
let healBeam = null; // { from, to } while Simple Heal is actively channeling
let healTextAcc = 0;
let fatigueHoverTarget = null;
let fatigueBeam = null; // { from, to } while Fatigue Sapping is actively channeling
let fatigueTextAcc = 0;

function magicCatUnlocked(m, cat) {
  if (!m || !cat || !cat.integrated) return false;
  if (cat.clericOnly) return !!m.c.clerical;
  return !!m.c.spells;
}
function magicSpellUnlocked(m, id) {
  if (!m || !id || !SP[id]) return false;
  const cat = MAGIC_CATEGORIES.find(c => c.spells.includes(id));
  if (!cat) return false;
  return magicCatUnlocked(m, cat) && spellKnown(m, id);
}
function canOpenMagicRadial(m) {
  return !!(m && (m.c.spells || m.c.clerical));
}
function isClericSimpleHeal(m) {
  return !!(m && m.c.clerical && m.spell === 'simple_heal');
}
function isClericFatigueSapping(m) {
  return !!(m && m.c.clerical && m.spell === 'fatigue_sapping');
}
function isClericPrayer(m) {
  return !!(m && m.c.clerical && m.spell === 'healing_prayer');
}

// Find the party member under the cursor for targeted Clerical spells (Simple Heal & Fatigue Sapping).
function clericalAllyHover() {
  if (!party) return null;
  let best = null,
    bestPx = 46;
  for (const p of party) {
    if (p.hp <= 0) continue;
    const s = toScreen(p.x, p.y);
    const d = Math.hypot(mouse.sx - s.x, mouse.sy - (s.y - 16 * ZS));
    if (d < bestPx) {
      bestPx = d;
      best = p;
    }
  }
  return best;
}
function simpleHealHover(m) {
  return isClericSimpleHeal(m) ? clericalAllyHover() : null;
}
function fatigueSappingHover(m) {
  return isClericFatigueSapping(m) ? clericalAllyHover() : null;
}

// Simple Heal: max distance 2 tiles, highlight hovered teammate, holding left click heals 2 HP/s & drains 3 mana/s.
function tickSimpleHeal(m, dt) {
  return withMastery(m, 'simple_heal', () => tickSimpleHealPlain(m, dt));
}
function tickSimpleHealPlain(m, dt) {
  healBeam = null;
  if (
    !isClericSimpleHeal(m) ||
    m.hand !== 'spell' ||
    invOpen ||
    radial ||
    rtsRad ||
    skillsOpen ||
    book ||
    buildOn ||
    healRad
  ) {
    healHoverTarget = null;
    healTextAcc = 0;
    return false;
  }
  healHoverTarget = simpleHealHover(m);
  if (!mouse.l || !healHoverTarget) {
    healTextAcc = 0;
    return false;
  }
  const sp = SP.simple_heal || { maxRange: 2, healPerSecond: 2, manaPerSecond: 3 };
  const maxD = sp.maxRange || 2;
  if (dist(m, healHoverTarget) > maxD) {
    healTextAcc = 0;
    return false;
  }
  if (healHoverTarget.hp >= healHoverTarget.maxhp || m.mana <= 0) {
    healTextAcc = 0;
    return false;
  }
  const manaCost = manaCostOf(m, (sp.manaPerSecond || 3) * dt);
  const frac = Math.min(1, m.mana / Math.max(1e-6, manaCost));
  m.mana = Math.max(0, m.mana - manaCost * frac);
  m.lastCast = time;
  const gained = Math.min(healHoverTarget.maxhp - healHoverTarget.hp, (sp.healPerSecond || 2) * dt * frac);
  healHoverTarget.hp += gained;
  practice(m, 'simple_heal', dt * frac);
  healXp(m, gained);
  spikeCleanse(m, healHoverTarget);
  healBeam = { from: m, to: healHoverTarget };
  healTextAcc += gained;
  if (healTextAcc >= 1) {
    const shown = Math.floor(healTextAcc);
    healTextAcc -= shown;
    texts.push({ x: healHoverTarget.x, y: healHoverTarget.y, z: 1.35, s: '+' + shown, c: '#7ee07e', t: 0.65 });
  }
  return true;
}

let fatigueZone = null; // { x, y, r, active, count } while Fatigue Sapping AoE is active
// Fatigue Sapping overhaul: uses the secondary world cursor (auxCursor) and casts an AoE zone
// around it that restores stamina to all teammates inside the radius.
function tickFatigueSapping(m, dt) {
  return withMastery(m, 'fatigue_sapping', () => tickFatigueSappingPlain(m, dt));
}
function tickFatigueSappingPlain(m, dt) {
  fatigueBeam = null;
  fatigueZone = null;
  if (
    !isClericFatigueSapping(m) ||
    m.hand !== 'spell' ||
    invOpen ||
    radial ||
    rtsRad ||
    skillsOpen ||
    book ||
    buildOn ||
    healRad
  ) {
    fatigueHoverTarget = null;
    fatigueTextAcc = 0;
    if (!book) {
      auxCursor.active = false;
      auxCursor.dragging = false;
    }
    return false;
  }
  ensureAuxCursor();
  const sp = SP.fatigue_sapping || { maxRange: 5, staminaPerSecond: 5, manaPerSecond: 7, radius: 2.8 };
  const maxD = sp.maxRange || 5;
  const rad = sp.radius || 2.8;
  const dCur = Math.hypot(auxCursor.x - m.x, auxCursor.y - m.y);
  const inRange = dCur <= maxD;
  const channeling = mouse.l && inRange && m.mana > 0;
  fatigueZone = { x: auxCursor.x, y: auxCursor.y, r: rad, inRange, active: false, count: 0 };
  if (!channeling) {
    fatigueTextAcc = 0;
    return false;
  }
  const allies = party.filter(p => p.hp > 0 && Math.hypot(p.x - auxCursor.x, p.y - auxCursor.y) <= rad);
  const needy = allies.filter(p => p.sta < maxSta(p));
  if (!needy.length) {
    fatigueZone.active = true;
    fatigueZone.count = allies.length;
    return true;
  }
  const manaCost = manaCostOf(m, (sp.manaPerSecond || 7) * dt);
  const frac = Math.min(1, m.mana / Math.max(1e-6, manaCost));
  m.mana = Math.max(0, m.mana - manaCost * frac);
  m.lastCast = time;
  let totalGained = 0;
  for (const ally of needy) {
    const ms = maxSta(ally);
    const gained = Math.min(ms - ally.sta, (sp.staminaPerSecond || 5) * dt * frac);
    ally.sta += gained;
    totalGained += gained;
  }
  practice(m, 'fatigue_sapping', dt * frac);
  fatigueZone.active = true;
  fatigueZone.count = needy.length;
  fatigueBeam = { from: m, to: { x: auxCursor.x, y: auxCursor.y } };
  fatigueTextAcc += totalGained / Math.max(1, needy.length);
  if (fatigueTextAcc >= 1) {
    const shown = Math.floor(fatigueTextAcc);
    fatigueTextAcc -= shown;
    for (const ally of needy) {
      texts.push({
        x: ally.x,
        y: ally.y,
        z: 1.35,
        s: '+' + shown + ' STA',
        c: '#f3c76a',
        t: 0.65,
      });
    }
  }
  return true;
}

// Healing Prayer: holding E channels for 3.5s (letting go spills progress to 0).
// Finishing heals all party within 2.5 tiles for 50 HP, costs 55 mana, 45s cooldown.
function tickHealingPrayer(m, dt) {
  if (!m) return;
  if (m.prayerCd > 0) m.prayerCd = Math.max(0, m.prayerCd - dt);
  if (m !== ctrl) return;
  const sp = SP.healing_prayer || { holdTime: 3.5, radius: 2.5, heal: 50, mana: 55, cooldown: 45 };
  const holding =
    isClericPrayer(m) &&
    m.hand === 'spell' &&
    mouse.l &&
    !invOpen &&
    !radial &&
    !rtsRad &&
    !skillsOpen &&
    !book &&
    !buildOn &&
    !healRad;
  if (!holding) {
    m.prayerT = 0;
    return;
  }
  if (m.prayerCd > 0 || !spellKnown(m, 'healing_prayer') || !canPayMana(m, sp.mana || 55)) {
    m.prayerT = 0;
    return;
  }
  m.prayerT = (m.prayerT || 0) + dt;
  const holdTime = sp.holdTime || 3.5;
  if (m.prayerT >= holdTime) {
    m.prayerT = 0;
    payMana(m, sp.mana || 55);
    m.prayerCd = sp.cooldown || 45;
    const rad = sp.radius || 2.5;
    const amt = sp.heal || 50;
    sfx('clerical', m);
    fx.push({ kind: 'ring', x: m.x, y: m.y, r: rad, t: 0.55, c: '#7ee07e' });
    say(m, 'Healing Prayer!', '#7ee07e', 1.1);
    for (const p of party) {
      if (p.hp > 0 && dist(p, m) <= rad) {
        const h = Math.min(amt, p.maxhp - p.hp);
        p.hp += h;
        healXp(m, h);
        spikeCleanse(m, p);
        if (h > 0) texts.push({ x: p.x, y: p.y, z: 1.4, s: '+' + Math.round(h), c: '#7ee07e', t: 0.9 });
      }
    }
  }
}
