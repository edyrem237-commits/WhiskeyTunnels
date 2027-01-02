// How the spells of tier 2 and up look in the campaign's power tiers. The rules are those of js/64-power.js: drawing
// only, and 1 is the plain look, which Dungeons keep. In the campaign and Zombie Waves a spell never looks weaker than
// its own tier (the designer's rule of 2026-12-26): Flamethrower, Firewall and every clerical spell have a tier 2 and a
// tier 3 look; Lightning and Fireball only a tier 3 one. In the same power tier a spell of a higher tier is
// the more impressive: Fireball beats Lightning, Lightning beats Flamethrower, Flamethrower beats Firebolt.

const GLOW_BOLT = ['#d8f4ffff', '#5fb4ff77', '#3f8cff00'],
  BEAM_GREEN = ['#4fae5a', '#b9f5a8', '#fffdf0'];
/** The look (js/54-scale.js, `powerLook`) of spell `id` cast by m, at least that of the spell's own tier. */
function spellLook(m, id) {
  const tier = (SP[id] && SP[id].tier) || 0;
  if (!tier || !tiered() || !isMember(m)) return 1;
  return Math.max(powerLook(m), Math.min(3, tier));
}
/** A slow ball of rolling fire. */
const powerFire = (x, y, z, r, dur, o = {}) =>
  fxAdd({ kind: 'pw_fire', x, y, z, vx: 0, vy: 0, vz: 30, drag: 1.4, r, t: dur, dur, ...o });

// ---------- Flamethrower ----------
/** One glob of the stream, over drawFlamePuff's size. */
const flameGirth = look => (look >= 3 ? 1.75 : look >= 2 ? 1.3 + 0.15 * (look - 2) : 1);
/** The light a glob throws; only some carry one. (x, y) is on the screen. */
function drawFlameLight(f, x, y, age) {
  const top = f.look >= 3;
  if (f.seed > (top ? 1.3 : 0.9)) return;
  drawGlow(x, y, (top ? 95 : 48) * (0.6 + 0.6 * age), GLOW_FIRE, (top ? 0.3 : 0.3) * (1 - age * age));
}
/** What the stream sheds, five times a second: fire at the hand, and from tier 3 rolling fire and smoke at its end. */
function powerFlames(m, s, a, look) {
  const top = look >= 3,
    gz = m.z || 0,
    ux = Math.cos(a),
    uy = Math.sin(a),
    x = m.x + ux * 0.6,
    y = m.y + uy * 0.6;
  powerGlow(x, y, gz, 24, top ? 95 : 60, 0.6, 0.25, GLOW_FIRE);
  for (let i = 0; i < (top ? 9 : 4); i++) {
    const d = fxRand(0.8, s.range);
    fxSpark(m.x + ux * d, m.y + uy * d, 20, a + fxRand(-0.7, 0.7), fxRand(2, 6), fxRand(60, top ? 230 : 130), { bounces: 1, dur: fxRand(0.35, 0.8) }); // prettier-ignore
  }
  if (!top) return;
  powerDust(m.x, m.y, 4, 4, gz, a + Math.PI);
  for (let i = 0; i < 4; i++) {
    const d = s.range * fxRand(0.55, 1),
      b = a + fxRand(-0.09, 0.09),
      ex = m.x + Math.cos(b) * d,
      ey = m.y + Math.sin(b) * d;
    if (!los(m.x, m.y, ex, ey)) continue;
    powerFire(ex, ey, 14, fxRand(20, 34), fxRand(0.3, 0.55), { vx: ux * 3, vy: uy * 3, vz: fxRand(50, 130) });
    const t = fxRand(0.6, 1);
    fxAdd({ kind: 'pw_smoke', x: ex, y: ey, z: 40, vx: ux, vy: uy, vz: 60, r: fxRand(14, 24), t, dur: t });
  }
}

// ---------- Firewall ----------
/** The whole wall, over the burning ground it stands on. */
function drawFireWall(z) {
  const order = z.pts.map((p, i) => ({ p, i })).sort((a, b) => a.p.x + a.p.y - b.p.x - b.p.y);
  for (const { p, i } of order) if (!seen || seen[Math.floor(p.y) * MW + Math.floor(p.x)]) drawWallFlame(p, i, z.look);
}
function drawWallFlame(wall, i, look) {
  const top = look >= 3,
    q = toScreenZ(wall.x, wall.y, surfaceZAt(wall.x, wall.y)),
    burn = Math.min(1, wall.t),
    wave = 0.82 + 0.18 * Math.sin(time * 5 + i * 0.9), // the crest runs along the wall
    size = (top ? 2.7 : 1.6 + 0.2 * (look - 2)) * wave * (0.55 + 0.45 * burn);
  if (i % 2 === 0) drawGlow(q.x, q.y - 16 * size, (top ? 95 : 48) * burn, GLOW_FIRE, top ? 0.42 : 0.28);
  drawArcaneFlame(q.x, q.y, size * (i % 2 ? 0.78 : 1), i * 2.13, burn, (weather && weather.wind) || 0);
  if (!top || i % 3) return;
  // tongues torn off the top
  const k = (time * 1.3 + i * 0.37) % 1;
  drawGlow(q.x + Math.sin(i + k * 5) * 9, q.y - 55 - k * 62, 17 * (1 - k), FIRE_HOT, (1 - k) * burn, false);
}
/** A new stretch of the wall catches. */
function powerWallCatch(x, y, look) {
  const top = look >= 3;
  powerGlow(x, y, undefined, 16, top ? 120 : 60, 0.6, 0.35, GLOW_FIRE);
  for (let i = 0; i < (top ? 5 : 2); i++)
    fxSpark(x, y, 8, Math.random() * 6.28, fxRand(0.5, 2.5), fxRand(90, top ? 280 : 160), { bounces: 1, dur: fxRand(0.4, 0.9) }); // prettier-ignore
  if (top) powerFire(x, y, 10, fxRand(24, 36), 0.45, { vz: 130 });
}

// ---------- Fireball ----------
/** The ball in flight: a small sun, with fire torn off behind it. */
function drawPowerBall(s, p) {
  const R = (p.side || p.echo ? 21 : 34) * (p.big || 1),
    back = screenAngle(p.vx, p.vy) + Math.PI;
  drawGlow(s.x, s.y, R * 8, GLOW_FIRE, 0.85);
  for (let i = 7; i >= 1; i--) {
    const w = Math.sin(time * 17 + i * 1.9) * R * 0.25,
      d = i * R * 0.52;
    drawGlow(
      s.x + Math.cos(back) * d - Math.sin(back) * w,
      s.y + Math.sin(back) * d + Math.cos(back) * w,
      R * (1.5 - i * 0.13),
      i > 4 ? FIRE_COLD : i > 2 ? FIRE_MID : FIRE_HOT,
      0.9 - i * 0.08,
      false
    );
  }
  ctx.save();
  ctx.translate(s.x, s.y);
  // skins of rolling fire, each turning against the next
  for (const [r, c, turn] of /** @type {[number, string, number][]} */ ([
    [1.1, '#b32614', 7],
    [0.95, '#f0591f', -9],
    [0.76, '#ffa431', 11],
    [0.54, '#ffe9a3', -13],
  ])) {
    // prettier-ignore
    const pts = Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + time * turn * 0.3,
        q = R * r * (i % 2 ? 0.92 : 1.05 + 0.07 * Math.sin(time * 21 + i));
      return { x: Math.cos(a) * q, y: Math.sin(a) * q };
    });
    ctx.fillStyle = c;
    ctx.beginPath();
    pts.forEach((o, i) => {
      const n = pts[(i + 1) % 14],
        mx = (o.x + n.x) / 2,
        my = (o.y + n.y) / 2;
      if (!i) ctx.moveTo((pts[13].x + o.x) / 2, (pts[13].y + o.y) / 2);
      ctx.quadraticCurveTo(o.x, o.y, mx, my);
    });
    ctx.fill();
  }
  ctx.fillStyle = '#fffdf0';
  ctx.beginPath();
  ctx.arc(0, 0, R * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
/** What the ball sheds on its way. The ground under it glows. */
function powerBallTrail(p) {
  const gz = p.z != null ? p.z : undefined,
    z = gz != null ? 0 : 18,
    a = Math.atan2(-p.vy, -p.vx);
  powerFire(p.x, p.y, z, fxRand(16, 26) * (p.big || 1), fxRand(0.25, 0.45), {
    gz,
    vx: fxRand(-0.8, 0.8),
    vy: fxRand(-0.8, 0.8),
  });
  for (let i = 0; i < 4; i++)
    fxSpark(p.x, p.y, z, a + fxRand(-0.8, 0.8), fxRand(1, 6), fxRand(10, 170), { gz, bounces: 1, dur: fxRand(0.3, 0.8) }); // prettier-ignore
  const d = fxRand(0.7, 1.2);
  fxAdd({ kind: 'pw_smoke', x: p.x, y: p.y, gz, z: z + 8, vx: fxRand(-0.3, 0.3), vy: fxRand(-0.3, 0.3), vz: 34, r: fxRand(15, 22), t: d, dur: d }); // prettier-ignore
  fireFlash(p.x, p.y, 5, 0.1);
}
/** It bursts: a column of fire that spreads out on top. The burning crack is as wide as the blast that hurts. */
function powerBlast(p) {
  const { x, y } = p,
    k = p.side || p.echo ? 0.6 : 1,
    R = p.aoe;
  fireFlash(x, y, 15 * k, 0.9);
  if (ctrl && Math.hypot(ctrl.x - x, ctrl.y - y) < 14) joltCamera(0.6 * k);
  powerGlow(x, y, undefined, 30, 520 * k, 1, 0.75, GLOW_FIRE);
  fxAdd({ kind: 'pw_crack', x, y, r: R, seed: Math.random() * 6, n: 13, c: '#ff8a3d', t: 3.4, dur: 3.4 });
  fxRing(x, y, 0.3, R, 10 * k, '#fffdf0', 0.4);
  fxRing(x, y, 0.3, R * 1.9, 5, '#fff3c4', 0.55);
  fxRing(x, y, 0.2, R * 1.3, 6, '#ff8a3d', 0.8);
  for (let i = 0; i < 2; i++) powerFire(x, y, 26, 150 * k, 0.3 + i * 0.1, { vz: 60 }); // white hot for an instant
  const n = Math.round(26 * k);
  for (let i = 0; i < n; i++) {
    // the foot of it rolls outward, over the whole blast
    const b = i * 2.4,
      q = Math.sqrt(i / n) * R * 0.8,
      far = Math.cos(b),
      side = Math.sin(b);
    powerFire(x + far * q, y + side * q, 8, fxRand(34, 58) * k, fxRand(0.4, 0.8), { vx: far * 2, vy: side * 2, vz: fxRand(40, 120) }); // prettier-ignore
  }
  for (let i = 0; i < 14 * k; i++)
    powerFire(x, y, 20 + i * 9, fxRand(44, 60) * k, 0.65 + i * 0.03, { vz: 190 * k, drag: 0.6 }); // the stem
  for (let i = 0; i < 16 * k; i++) {
    const b = i * 2.4,
      v = fxRand(1.5, 4) * k,
      d = fxRand(0.7, 1.1);
    powerFire(x, y, 115 * k, fxRand(58, 84) * k, d + 0.15, {
      vx: Math.cos(b) * v,
      vy: Math.sin(b) * v,
      vz: fxRand(50, 110),
    });
    fxAdd({ kind: 'pw_smoke', x, y, z: 120 * k, vx: Math.cos(b) * v * 1.2, vy: Math.sin(b) * v * 1.2, vz: fxRand(60, 110), drag: 1.2, r: fxRand(34, 52) * k, t: d + 0.7, dur: d + 0.7 }); // prettier-ignore
  }
  for (let i = 0; i < 36 * k; i++)
    fxSpark(x, y, 16, Math.random() * 6.28, fxRand(3, 13), fxRand(120, 420), { bounces: 2, dur: fxRand(0.8, 1.6), sz: fxRand(2.4, 4.4) }); // prettier-ignore
  powerChunks(x, y, Math.round(18 * k), undefined, 1.5);
}

// ---------- Lightning ----------
/** Where the bolt strikes: more of them come down out of the sky, close round it, and the ground spits. */
function powerStrike(m, at, hit) {
  const { x, y } = at,
    gz = surfaceZAt(x, y);
  powerCast(m, '#7fe3ff');
  powerGlow(m.x, m.y, m.z || 0, 26, 120, 0.7, 0.2, GLOW_BOLT);
  powerGlow(x, y, gz, 24, 330, 1, 0.45, GLOW_BOLT);
  fireFlash(x, y, 13, 0.25);
  fxGlint(x, y, hit ? 28 : 6, 90, '#ffffff', gz, 0.2);
  fxRing(x, y, 0.2, 2.6, 7, '#7fe3ff', 0.45, gz);
  fxAdd({ kind: 'pw_crack', x, y, gz, r: 2, seed: Math.random() * 6, n: 9, c: '#7fe3ff', t: 2, dur: 2 });
  powerChunks(x, y, 9, gz, 1.1);
  for (let i = 0; i < 4; i++) {
    const b = i * 1.57 + Math.random(),
      q = i ? fxRand(0.3, 0.75) : 0,
      ex = x + Math.cos(b) * q,
      ey = y + Math.sin(b) * q,
      pts = [],
      d = 0.2 + i * 0.07;
    for (let k = 0; k <= 9; k++) {
      const up = 1 - k / 9,
        off = k < 9 ? 0.3 * (0.3 + up) : 0;
      pts.push({ x: ex + (Math.random() - 0.5) * 2 * off, y: ey + (Math.random() - 0.5) * 2 * off, z: up * 430 });
    }
    fxAdd({ kind: 'bolt', x: ex, y: ey, gz, pts, w: i ? 1.3 : 3, t: d, dur: d });
  }
  // arcs creep over the ground for a moment
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + Math.random() * 0.5,
      l = fxRand(0.8, 1.9),
      d = fxRand(0.2, 0.6),
      pts = [];
    for (let k = 0; k <= 5; k++) {
      const q = (k / 5) * l,
        off = k ? fxRand(-0.16, 0.16) : 0;
      pts.push({ x: x + Math.cos(a) * q - Math.sin(a) * off, y: y + Math.sin(a) * q + Math.cos(a) * off, z: 3 });
    }
    fxAdd({ kind: 'bolt', x, y, gz, pts, w: 0.9, t: d, dur: d });
  }
}
/** Light along the bolt from the hand. pts are its corners, from its start. */
function drawStrikeLight(pts, k) {
  for (let i = 0; i < pts.length; i += 2) drawGlow(pts[i].x, pts[i].y, 85, GLOW_BOLT, 0.5 * k);
}

// ---------- Big Heal ----------
/** Light falls on whoever is healed, and halos rise off them. */
function powerBlessing(x, y, look) {
  const top = look >= 3,
    gz = surfaceZAt(x, y),
    d = top ? 0.9 : 0.6;
  fxAdd({ kind: 'pw_beam', x, y, gz, r: top ? 56 : 27, h: top ? 540 : 300, cols: BEAM_GREEN, t: d, dur: d });
  powerGlow(x, y, gz, 26, top ? 240 : 120, 0.9, d, GLOW_GREEN);
  fxRing(x, y, 0.2, top ? 2.4 : 1.4, top ? 5 : 3, '#c8ffc0', 0.5, gz);
  for (let i = 0; i < (top ? 4 : 2); i++)
    fxAdd({ kind: 'halo', x, y, gz, z: 4 + i * 16, vz: 70, r: (top ? 0.75 : 0.5) - i * 0.1, c: i % 2 ? '#c8ffc0' : '#fff6c0', t: 0.8 + i * 0.12, dur: 0.8 + i * 0.12 }); // prettier-ignore
  powerMotes(x, y, gz, top ? 34 : 12, top ? 1.3 : 0.7);
  if (!top) return;
  fxAdd({ kind: 'seal', x, y, gz, r: 1.9, t: 1.6, dur: 1.6 });
  fxRing(x, y, 0.2, 1.5, 3, '#fff6c0', 0.75, gz);
}
/** Crosses of light drifting up out of a circle. */
function powerMotes(x, y, gz, n, r) {
  for (let i = 0; i < n; i++) {
    const b = i * 2.4,
      q = Math.sqrt((i + 0.5) / n) * r,
      d = fxRand(0.8, 1.6);
    fxAdd({ kind: 'mote', x: x + Math.cos(b) * q, y: y + Math.sin(b) * q, gz, z: fxRand(2, 20), vx: 0, vy: 0, vz: fxRand(50, 150), sz: fxRand(4, 7.5), c: i % 2 ? '#fff6c0' : '#a8f09a', cross: true, t: d, dur: d }); // prettier-ignore
  }
}

// ---------- Clerical (js/63-divine.js, js/63-smite.js, js/63-angel.js) ----------
const BEAM_DIVINE = ['#fffdf0', '#ffd95a', '#fff2b0'];
/** A prayer's look follows whichever of its pieces asks for more. */
const prayerLook = (m, list) => (list || []).reduce((best, id) => Math.max(best, spellLook(m, id)), 1);
/** Rising halos over someone being healed at tier 3. */
function powerHealHalos(x, y, gz) {
  for (let i = 0; i < 3; i++)
    fxAdd({ kind: 'halo', x, y, gz, z: 6 + i * 14, vz: 62, r: 0.62 - i * 0.12, c: i % 2 ? '#fff6c0' : '#ffd95a', t: 0.75 + i * 0.1, dur: 0.75 + i * 0.1 }); // prettier-ignore
}
/** The beam and rings when a prayer lands. */
function powerPrayerBurst(x, y, gz, r, look) {
  const top = look >= 3,
    mid = look >= 2,
    beamR = top ? 44 : mid ? 36 : 30,
    beamH = top ? 440 : mid ? 380 : 320;
  fxRing(x, y, 0.3, r * (top ? 1.15 : 1.1), top ? 5 : 4, DIVINE.gold, top ? 0.92 : 0.8, gz);
  fxRing(x, y, 0.2, r * (top ? 0.78 : 0.7), top ? 3.2 : 2.5, DIVINE.pale, top ? 0.72 : 0.6, gz);
  fxAdd({
    kind: 'pw_beam',
    x,
    y,
    gz,
    r: beamR,
    h: beamH,
    cols: BEAM_DIVINE,
    t: top ? 0.95 : 0.8,
    dur: top ? 0.95 : 0.8,
  });
  powerMotes(x, y, gz, top ? 22 : mid ? 16 : 10, r * (top ? 1.05 : 0.95));
  if (top) fxAdd({ kind: 'seal', x, y, gz, r: r * 1.15, t: 1.4, dur: 1.4 });
}
/** Divine Smite's column and rings. */
function powerSmiteStrike(m, c, z, radius, look) {
  const top = look >= 3,
    mid = look >= 2,
    beamR = radius * (top ? 32 : mid ? 27 : 22),
    beamH = top ? 520 : mid ? 470 : 420;
  powerCast(m, '#fff2c8');
  powerGlow(c.x, c.y, z, 14, top ? 78 : mid ? 64 : 52, 0.35, 0.11, GLOW_GOLD);
  fireFlash(c.x, c.y, top ? 5 : 4, top ? 0.06 : 0.05);
  fxGlint(c.x, c.y, top ? 16 : 12, top ? 48 : 38, '#fffdf0', z, 0.1);
  fxAdd({
    kind: 'pw_beam',
    x: c.x,
    y: c.y,
    gz: z,
    r: beamR,
    h: beamH,
    cols: BEAM_DIVINE,
    t: top ? 0.42 : 0.36,
    dur: top ? 0.42 : 0.36,
  });
  fxRing(
    c.x,
    c.y,
    0.2,
    radius * (top ? 1.08 : mid ? 1.03 : 1),
    top ? 4.5 : 3.6,
    '#fffdf0',
    top ? 0.34 : mid ? 0.28 : 0.22,
    z
  );
  fxRing(c.x, c.y, 0.1, radius * (top ? 0.82 : mid ? 0.74 : 0.68), top ? 2.8 : 2.3, DIVINE.gold, top ? 0.42 : 0.34, z);
  if (top) fxAdd({ kind: 'seal', x: c.x, y: c.y, gz: z, r: radius * 0.75, t: 0.9, dur: 0.9 });
}
