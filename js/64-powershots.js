// How bows, crossbows, muskets and the tier 1 spells grow with the campaign's three power tiers. The rules are those of
// js/64-power.js (Firebolt and melee): drawing only, `look` comes from `powerLook(m)`, 1 is the plain look and is drawn
// by the usual code, tier 2 is strong, tier 3 superhuman, and nobody else is hit, no matter how big it looks.
// Fire goes its own way in js/64-power.js; everything here is for the kinds in POWER_SHOTS and for the held spells.

const POWER_SHOTS = new Set(['fire', 'arrow', 'bullet', 'ice', 'earth', 'clerical']);
const GLOW_ICE = ['#c9f1ffff', '#7fd0ff66', '#7fd0ff00'],
  GLOW_WATER = ['#7fd0ffff', '#3f9be066', '#3f9be000'],
  GLOW_GOLD = ['#fff2b0ff', '#ffcf5a66', '#ffcf5a00'],
  GLOW_GREEN = ['#c8ffc0ff', '#6fe07a66', '#6fe07a00'],
  MIST = ['#dff3ffff', '#b8dcf099', '#b8dcf000'],
  DUST = '#8d8672',
  // the colours of a streak in the air, from its wide soft edge to its core
  STREAK_STEEL = ['#7db4d8', '#d3e9f6', '#ffffff'],
  STREAK_SHOT = ['#e8641c', '#ffb545', '#fffdf0'],
  STREAK_GOLD = ['#d99a2b', '#ffe07a', '#fffdf0'],
  STREAK_ICE = ['#4f9fd0', '#a9dff5', '#ffffff'];
/** Which way something moving (vx, vy) on the floor goes on the screen. */
const screenAngle = (vx, vy) => Math.atan2((vx + vy) * HH, (vx - vy) * HW);
/** A soft light that fades where it was put. */
const powerGlow = (x, y, gz, z, r, a, dur, stops, vz = 0) =>
  fxAdd({ kind: 'pw_glow', x, y, gz, z, vz, r, a, stops, t: dur, dur });
/** Chunks thrown up from where something heavy landed. */
function powerChunks(x, y, n, gz, up = 1) {
  for (let i = 0; i < n; i++)
    fxAdd({
      kind: 'chunk',
      x,
      y,
      gz,
      z: 6,
      vx: Math.cos(i * 2.4) * fxRand(1.5, 5),
      vy: Math.sin(i * 2.4) * fxRand(1.5, 5),
      vz: fxRand(110, 260) * up,
      grav: 420,
      bounce: 0.4,
      bounces: 2,
      sz: fxRand(3.5, 7),
      t: 1.1,
      dur: 1.1,
    });
}
/** Dust pushed along the ground, all round or in a fan around `a`. */
function powerDust(x, y, n, speed, gz, a = null) {
  for (let i = 0; i < n; i++)
    fxSmoke(x, y, 2, a === null ? (i / n) * 6.28 : a + fxRand(-0.9, 0.9), speed * fxRand(0.7, 1.2), fxRand(5, 16), { gz, c: DUST, alpha: 0.5, sz: 9, dur: fxRand(0.4, 0.8) }); // prettier-ignore
}

// ---------- shots ----------
/** The moment a bow, crossbow or musket goes off. `at` is a musket's muzzle. */
function powerShot(m, a, look, at = null) {
  const top = look >= 3,
    gz = m.z || 0,
    x = at ? at.x : m.x + Math.cos(a) * 0.6,
    y = at ? at.y : m.y + Math.sin(a) * 0.6,
    z = at ? at.z : 24,
    ring = (r, dur, c, ahead = 0) =>
      fxAdd({ kind: 'pw_ring', x: x + Math.cos(a) * ahead, y: y + Math.sin(a) * ahead, gz, z, a: screenAngle(Math.cos(a), Math.sin(a)), r, c, t: dur, dur }); // prettier-ignore
  if (!at) {
    // the string throws the air forward
    fxGlint(x, y, z, top ? 34 : 20, '#ffffff', gz, 0.12);
    ring(top ? 40 : 22, 0.22, '#e6f5ff');
    if (top) ring(26, 0.3, '#a9dcff', 0.7);
    powerDust(m.x, m.y, top ? 12 : 5, top ? 4.5 : 2.2, gz);
    if (top) fxRing(m.x, m.y, 0.3, 1.7, 3, '#e6f5ff', 0.3, gz);
    return;
  }
  // a musket: a longer tongue of fire, from tier 3 a cannon's
  powerGlow(x, y, gz, z, top ? 230 : 120, 0.9, top ? 0.3 : 0.2, GLOW_FIRE);
  fireFlash(x, y, top ? 10 : 6, 0.2);
  ring(top ? 52 : 28, 0.25, '#ffe9b0', 0.4);
  if (top) ring(36, 0.32, '#ffb545', 1.1);
  for (let i = 0; i < (top ? 22 : 9); i++) {
    const k = i / (top ? 22 : 9),
      b = a + fxRand(-0.22, 0.22) * (0.4 + k),
      d = fxRand(0.16, 0.34);
    fxAdd({
      kind: 'pw_fire',
      x,
      y,
      gz,
      z,
      vx: Math.cos(b) * k * (top ? 15 : 9),
      vy: Math.sin(b) * k * (top ? 15 : 9),
      vz: fxRand(-10, 30),
      drag: 3,
      r: (top ? 30 : 17) * (1.15 - 0.6 * k),
      t: d,
      dur: d,
    });
  }
  powerDust(m.x, m.y, top ? 16 : 6, top ? 5.5 : 2.6, gz);
  if (top) fxRing(m.x, m.y, 0.3, 2.4, 4, '#ffe9b0', 0.35, gz);
}
/** Anything that flies, on its way: the streak it leaves in the air and what it sheds. */
function powerTrail(p) {
  if (p.kind === 'fire') return p.aoe ? powerBallTrail(p) : powerBoltTrail(p);
  const top = p.look >= 3,
    gz = p.z != null ? p.z : undefined,
    z = gz != null ? 0 : 18,
    shot = p.kind === 'bullet',
    flat = p.kind === 'arrow' || shot;
  const from = p.streakAt || { x: p.px ?? p.x, y: p.py ?? p.y, z: p.pz ?? gz };
  p.streakAt = { x: p.x, y: p.y, z: gz };
  const streak = (w, dur, c) =>
    fxAdd({ kind: 'pw_streak', x: p.x, y: p.y, x1: from.x, y1: from.y, gz, gz1: from.z, z, w, c, t: dur, dur });
  if (flat) {
    streak((top ? 15 : 6.5) * (p.heavy ? 1.35 : 1), top ? 0.34 : 0.22, shot ? STREAK_SHOT : STREAK_STEEL);
    p.shed = (p.shed || 0) + 1;
    // it breaks the air as it goes: rings hang behind it
    if (p.look >= 2.5 && p.shed % (top ? 3 : 5) === 2)
      fxAdd({ kind: 'pw_ring', x: p.x, y: p.y, gz, z, a: screenAngle(p.vx, p.vy), r: (top ? 34 : 17) * (p.heavy ? 1.3 : 1), c: shot ? '#ffd9a0' : '#d6efff', t: 0.3, dur: 0.3 }); // prettier-ignore
    if (top) {
      powerDust(p.x, p.y, 1, 2, undefined);
      if (shot) fxSpark(p.x, p.y, z, Math.random() * 6.28, fxRand(1, 3), fxRand(20, 90), { gz, bounces: 1, dur: 0.4 });
    }
    return;
  }
  if (p.kind === 'ice') {
    streak(top ? 9 : 4.5, top ? 0.3 : 0.2, STREAK_ICE);
    const d = fxRand(0.4, 0.7);
    if (top || Math.random() < 0.5)
      fxAdd({ kind: 'pw_mist', x: p.x, y: p.y, gz, z, vz: -8, r: top ? 17 : 10, t: d, dur: d });
  } else if (p.kind === 'clerical') {
    streak(top ? 15 : 7, top ? 0.36 : 0.24, STREAK_GOLD);
    for (let i = 0; i < (top ? 2 : 1); i++)
      fxAdd({ kind: 'mote', x: p.x, y: p.y, gz, z, vx: fxRand(-1, 1), vy: fxRand(-1, 1), vz: fxRand(20, 70), sz: fxRand(3.5, 6), c: '#fff6c0', cross: true, t: 0.5, dur: 0.5 }); // prettier-ignore
  } else if (p.kind === 'earth')
    fxSmoke(p.x, p.y, z, Math.atan2(-p.vy, -p.vx), 1, 6, { gz, c: DUST, alpha: 0.6, sz: top ? 13 : 8, dur: 0.45 });
}
/** The thing itself, over its streak. s is where it is on the screen. */
function drawPowerShot(s, p) {
  const top = p.look >= 3,
    more = p.look - Math.floor(p.look);
  if (p.kind === 'earth') return drawPowerStone(s.x, s.y, 7 * ZS, time * 9, p.look);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(screenAngle(p.vx, p.vy));
  const shape = (pts, c, ink = null) =>
    poly(
      pts.map(([x, y]) => ({ x, y })),
      c,
      ink
    );
  if (p.kind === 'arrow') {
    const k = (top ? 1.55 : 1.25 + 0.15 * more) * (p.heavy ? 1.2 : 1),
      L = p.heavy ? 20 : 27;
    drawGlow(0, 0, top ? 70 : 34, GLOW_STEEL, top ? 0.8 : 0.5);
    if (top) {
      // the air folds round the head like a spear's blade
      shape([[34, 0], [4, -13], [-46, -4], [-70, 0], [-46, 4], [4, 13]], '#8cc8eeaa'); // prettier-ignore
      shape(
        [
          [31, 0],
          [4, -7],
          [-52, 0],
          [4, 7],
        ],
        '#eaf7ffdd'
      );
    }
    ctx.fillStyle = FX_INK;
    ctx.fillRect(-L * k, -1.7 * k, L * k, 3.4 * k);
    ctx.fillStyle = '#8c6239';
    ctx.fillRect(-L * k, -0.9 * k, L * k, 1.8 * k);
    for (const side of [-1, 1])
      shape([[-L * k + 7 * k, 0], [-L * k + 2 * k, side * 4 * k], [-L * k - 4 * k, side * 4 * k], [-L * k, 0]], '#f0ede4', FX_INK); // prettier-ignore
    const h = (p.heavy ? 4.6 : 3.8) * k;
    shape([[h * 2.4, 0], [-h * 0.6, -h], [0, 0], [-h * 0.6, h]], top ? '#ffffff' : '#e2e6ec', FX_INK); // prettier-ignore
  } else if (p.kind === 'bullet') {
    const R = top ? 10 : 5 + more;
    drawGlow(0, 0, R * (top ? 9 : 7), GLOW_FIRE, top ? 0.9 : 0.6);
    shape([[R * 1.6, 0], [0, -R], [-R * 5, 0], [0, R]], '#e8641c'); // prettier-ignore
    shape([[R * 1.35, 0], [0, -R * 0.68], [-R * 3.4, 0], [0, R * 0.68]], '#ffb545'); // prettier-ignore
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.ellipse(R * 0.3, 0, R * 0.8, R * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'ice') {
    const k = top ? 13 : 7 + 1.5 * more;
    drawGlow(0, 0, k * 5, GLOW_ICE, top ? 0.7 : 0.45);
    if (top)
      for (const side of [-1, 1])
        shape([[k * 0.9, side * k * 0.2], [-k * 0.6, side * k * 1.25], [-k * 1.5, side * k * 0.9], [-k * 0.6, 0]], '#8fc3de', '#e8f8ff'); // prettier-ignore
    shape([[k * 2.1, 0], [k * 0.2, -k * 0.6], [-k * 1.7, 0], [k * 0.2, k * 0.6]], '#a9d3e8', FX_INK); // prettier-ignore
    shape(
      [
        [k * 1.9, 0],
        [k * 0.2, -k * 0.5],
        [-k * 1.3, 0],
      ],
      '#f4fcff'
    );
  } else {
    // Smite: a star of light
    const R = top ? 15 : 8 + 2 * more;
    drawGlow(0, 0, R * 6, GLOW_GOLD, top ? 0.9 : 0.6);
    shape([[R, 0], [0, -R * 0.75], [-R * 4, 0], [0, R * 0.75]], '#ffd566'); // prettier-ignore
    ctx.rotate(-screenAngle(p.vx, p.vy) + Math.sin(time * 9) * 0.12);
    const star = (r, w, c) =>
      shape([[0, -r * 1.35], [w, -w], [r, 0], [w, w], [0, r * 1.35], [-w, w], [-r, 0], [-w, -w]], c); // prettier-ignore
    star(R * 1.9, R * 0.32, '#ffe07a');
    star(R * 1.4, R * 0.24, '#fffdf0');
  }
  ctx.restore();
}
/** Where a shot or a tier 1 spell bolt ends. Freeze has its own, `powerIceLands`. */
function powerImpact(p) {
  if (p.aoe) return; // a ball bursts by itself: powerBlast (js/64-powerspells.js)
  if (p.kind === 'fire') return powerBoltImpact(p);
  powerTrail(p); // the streak reaches what it hit
  if (p.kind === 'ice') return;
  const top = p.look >= 3,
    { x, y } = p,
    gz = surfaceZAt(x, y),
    a = Math.atan2(p.vy, p.vx);
  if (p.kind === 'arrow') {
    fxGlint(x, y, 26, top ? 60 : 32, '#ffffff', gz, 0.16);
    powerGlow(x, y, gz, 26, top ? 110 : 50, 0.7, 0.2, GLOW_STEEL);
    fxHitSparks(x, y, 24, a, top ? 14 : 5, gz);
    powerDust(x, y, top ? 9 : 3, top ? 6 : 3, gz, a);
    if (!top) return;
    fxRing(x, y, 0.2, 1.9, 4, '#e6f5ff', 0.32, gz);
    fxAdd({ kind: 'pw_crack', x, y, gz, r: p.heavy ? 2 : 1.5, seed: a, n: 5, cone: 0.8, c: '#d9efff', t: 1.3, dur: 1.3 }); // prettier-ignore
    if (p.heavy) powerChunks(x, y, 7, gz, 0.8);
  } else if (p.kind === 'bullet') {
    powerGlow(x, y, gz, 24, top ? 190 : 80, 0.85, top ? 0.35 : 0.2, GLOW_FIRE);
    fxHitSparks(x, y, 24, a, top ? 22 : 10, gz);
    for (let i = 0; i < (top ? 12 : 4); i++) {
      const b = i * 2.4,
        d = fxRand(0.22, top ? 0.5 : 0.32);
      fxAdd({ kind: 'pw_fire', x, y, gz, z: 16, vx: Math.cos(b) * 2.4, vy: Math.sin(b) * 2.4, vz: fxRand(20, top ? 150 : 60), drag: 2, r: fxRand(16, top ? 36 : 20), t: d, dur: d }); // prettier-ignore
    }
    if (!top) return;
    fxRing(x, y, 0.3, 2.6, 5, '#ffe9b0', 0.4, gz);
    fxAdd({ kind: 'pw_crack', x, y, gz, r: 1.7, seed: Math.random() * 6, n: 7, c: '#ff8a3d', t: 1.8, dur: 1.8 });
    powerChunks(x, y, 9, gz);
  } else if (p.kind === 'earth') {
    powerChunks(x, y, top ? 9 : 4, gz, top ? 1 : 0.7);
    powerDust(x, y, top ? 8 : 3, top ? 4.5 : 2.2, gz);
    if (!top) return;
    // stones come six at a time: one crater for a volley
    if (fx.some(f => f.kind === 'pw_crack' && f.t > 0.7 && Math.hypot(f.x - x, f.y - y) < 0.7)) return;
    fxRing(x, y, 0.2, 1.7, 4, '#d9ab6c', 0.34, gz);
    fxAdd({ kind: 'pw_crack', x, y, gz, r: 1.4, seed: Math.random() * 6, n: 7, c: '#ffb060', t: 1.2, dur: 1.2 });
    powerGlow(x, y, gz, 18, 110, 0.6, 0.25, GLOW_FIRE);
  } else {
    // Smite calls light down on whoever it hit
    const d = top ? 0.6 : 0.4;
    fxImpact('clerical', x, y, top ? 1.7 : 1);
    fxAdd({ kind: 'pw_beam', x, y, gz, r: top ? 46 : 20, h: top ? 460 : 260, t: d, dur: d });
    powerGlow(x, y, gz, 24, top ? 180 : 100, 0.8, d, GLOW_GOLD);
    if (!top) return;
    fxRing(x, y, 0.3, 3, 5, '#fff6c0', 0.5, gz);
    fxAdd({ kind: 'pw_crack', x, y, gz, r: 2, seed: Math.random() * 6, n: 8, c: '#ffe07a', t: 1.6, dur: 1.6 });
  }
}

// ---------- Freeze ----------
/** A shard comes down: ice grows out of the ground where it lands. */
function powerIceLands(p) {
  const top = p.look >= 3,
    { x, y } = p,
    gz = surfaceZAt(x, y),
    n = top ? 7 : 3;
  powerGlow(x, y, gz, 14, top ? 110 : 50, 0.7, 0.3, GLOW_ICE);
  fxRing(x, y, 0.15, top ? 1.7 : 0.8, 3, '#d6f3ff', 0.35, gz);
  for (let i = 0; i < n; i++) {
    const b = i * 2.4 + p.x,
      q = i ? (top ? 0.62 : 0.34) * fxRand(0.7, 1.2) : 0,
      d = fxRand(0.8, 1.2);
    fxAdd({ kind: 'pw_spike', x: x + Math.cos(b) * q, y: y + Math.sin(b) * q, gz, w: top ? 8 : 5, h: (top ? 58 : 26) * (i ? fxRand(0.5, 0.85) : 1), lean: Math.cos(b) * q * 26, t: d, dur: d }); // prettier-ignore
    fxAdd({ kind: 'pw_mist', x, y, gz, z: 6, vx: Math.cos(b) * 1.6, vy: Math.sin(b) * 1.6, vz: 10, drag: 2, r: top ? 24 : 14, t: d, dur: d }); // prettier-ignore
  }
}

// ---------- Rubble Revolver ----------
/** A stone, bigger with every tier; from four digits on it glows in its cracks. */
function drawPowerStone(x, y, size, seed, look) {
  const top = look >= 3,
    r = size * (top ? 1.85 : 1.3 + 0.2 * (look - 2)),
    hot = look >= 2.5;
  if (hot) drawGlow(x, y, r * (top ? 3 : 2.2), GLOW_FIRE, top ? 0.35 : 0.25);
  drawStone(x, y, r, seed);
  if (!hot) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [w, c] of /** @type {[number, string][]} */ ([
    [top ? 3 : 2, '#e8641c'],
    [1, '#ffe28a'],
  ])) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = seed + 0.5 + (i / 3) * Math.PI * 2;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a + 0.35) * r * 0.45, y + Math.sin(a + 0.35) * r * 0.38);
      ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.72);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- Water Whip ----------
/** How much thicker the whip and Stream's jet are. */
const waterGirth = look => (look >= 3 ? 2.1 : look >= 2 ? 1.4 + 0.2 * (look - 2) : 1);
/** What winds round the whip from tier 2 on. pts are its points on the screen, from the hand to the tip. */
function drawWhipCoils(pts, look, alpha) {
  const top = look >= 3,
    n = pts.length - 1;
  for (let i = 2; i <= n; i += 4) drawGlow(pts[i].x, pts[i].y, top ? 54 : 28, GLOW_WATER, (top ? 0.32 : 0.2) * alpha);
  // a thinner rope of water wound round it: only the half that passes in front shows
  const fine = 5,
    far = [0]; // how far along the whip each point is, in pixels
  for (let i = 1; i <= n; i++) far.push(far[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  for (let c = 0; c < (top ? 2 : 1); c++) {
    ctx.beginPath();
    let open = false;
    for (let j = 0; j <= n * fine; j++) {
      const i = Math.min(n - 1, Math.floor(j / fine)),
        k = j / fine - i,
        o = pts[i],
        q = pts[i + 1],
        l = Math.hypot(q.x - o.x, q.y - o.y) || 1,
        turn = (far[i] + l * k) / ((top ? 15 : 11) * ZS) - time * 16 + c * Math.PI;
      if (Math.cos(turn) < -0.15) {
        open = false;
        continue;
      }
      const off = Math.sin(turn) * (top ? 13 : 8) * ZS * (1 - 0.65 * (j / fine / n)),
        x = o.x + (q.x - o.x) * k - ((q.y - o.y) / l) * off,
        y = o.y + (q.y - o.y) * k + ((q.x - o.x) / l) * off;
      if (open) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      open = true;
    }
    ctx.strokeStyle = '#2f7fb8';
    ctx.lineWidth = (top ? 5 : 3.4) * ZS;
    ctx.stroke();
    ctx.strokeStyle = '#eaf8ff';
    ctx.lineWidth = (top ? 2.6 : 1.6) * ZS;
    ctx.stroke();
  }
}
/** The crack at the whip's tip. */
function powerCrackWhip(m, x, y, a, look) {
  const top = look >= 3,
    gz = m.z || 0;
  powerGlow(x, y, gz, 24, top ? 170 : 80, 0.8, 0.22, GLOW_WATER);
  fxGlint(x, y, 26, top ? 70 : 38, '#ffffff', gz, 0.15);
  fxRing(x, y, 0.2, top ? 2.2 : 1.2, top ? 5 : 3, '#bfe6fa', 0.35, gz);
  powerSpray(x, y, top ? 26 : 10, top ? 1.6 : 1, gz);
  if (!top) return;
  fxAdd({ kind: 'pw_crack', x, y, gz, r: 1.6, seed: a, n: 5, cone: 0.8, c: '#9fdcff', t: 1.3, dur: 1.3 });
  for (let i = 0; i < 8; i++)
    fxAdd({ kind: 'pw_mist', x, y, gz, z: 10, vx: Math.cos(i * 0.8) * 3, vy: Math.sin(i * 0.8) * 3, vz: 40, drag: 2, r: 24, t: 0.6, dur: 0.6 }); // prettier-ignore
}
/** Water thrown up; unlike emitWaterSplash it never touches the run's dice. */
function powerSpray(x, y, n, k, gz) {
  for (let i = 0; i < n; i++) {
    const b = Math.random() * 6.28,
      d = fxRand(0.35, 0.65);
    fxAdd({ kind: 'mote', x, y, gz, z: 12, vx: Math.cos(b) * fxRand(1, 4) * k, vy: Math.sin(b) * fxRand(1, 4) * k, vz: fxRand(60, 190) * k, grav: 420, sz: fxRand(3, 6), c: i % 3 ? '#8fd6f5' : '#ffffff', t: d, dur: d }); // prettier-ignore
  }
}

// ---------- Stream ----------
/** The light and foam round one stretch of the jet, from (x0, y0), its n + 1st bit, to (x1, y1), its nth. `w` is its width. */
function drawJetPower(x0, y0, x1, y1, w, n, look) {
  const top = look >= 3,
    l = Math.hypot(x1 - x0, y1 - y0) || 1,
    nx = -(y1 - y0) / l,
    ny = (x1 - x0) / l;
  drawGlow((x0 + x1) / 2, (y0 + y1) / 2, w * 2.4, GLOW_WATER, top ? 0.35 : 0.2);
  ctx.lineCap = 'round';
  // two ropes of white water winding down it
  for (const side of top ? [0, Math.PI] : [0]) {
    ctx.strokeStyle = '#eaf8ff';
    ctx.lineWidth = Math.max(1.5, w * 0.13);
    ctx.beginPath();
    let open = false;
    for (let i = 0; i <= 8; i++) {
      const k = i / 8,
        turn = (n + 1 - k) * 1.7 + time * 9 + side;
      if (Math.cos(turn) < -0.1) {
        open = false;
        continue;
      }
      const off = Math.sin(turn) * w * 0.6,
        x = x0 + (x1 - x0) * k + nx * off,
        y = y0 + (y1 - y0) * k + ny * off;
      if (open) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      open = true;
    }
    ctx.stroke();
  }
}
function powerJetEnds(j, look) {
  const top = look >= 3;
  powerSpray(j.x, j.y, top ? 6 : 2, top ? 1.2 : 0.8);
  if (top) fxAdd({ kind: 'pw_mist', x: j.x, y: j.y, z: 10, vz: 40, r: 30, t: 0.5, dur: 0.5 });
}

// ---------- Wind Current ----------
/** Wind gathering round the caster, over the plain bands: from tier 2 on a funnel stands up. `p` is the charge, 0 to 1. */
function drawPowerCharge(x, y, p, look) {
  const top = look >= 3,
    n = top ? 11 : 6;
  drawGlow(x, y - 30 * ZS, (top ? 110 : 60) * (0.4 + 0.6 * p), GLOW_STEEL, (top ? 0.4 : 0.25) * p);
  for (let i = 0; i < n; i++) {
    const k = i / n,
      a = time * (9 + 8 * p) * (i % 2 ? 1 : 0.8) + i * 1.9,
      r = (top ? 26 + 46 * k : 26 + 18 * k) * (0.5 + 0.5 * p) * ZS;
    ctx.globalAlpha = (0.25 + 0.6 * p) * (1 - 0.5 * k);
    ctx.strokeStyle = i % 3 ? '#ffffff' : '#a9dcff';
    ctx.lineWidth = (top ? 4 : 2.6) * (0.5 + 0.5 * p);
    ctx.beginPath();
    ctx.ellipse(x, y - (4 + (top ? 120 : 62) * k * (0.4 + 0.6 * p)) * ZS, r, r * 0.4, 0, a, a + 2.2);
    ctx.stroke();
  }
}
/** The gust leaves: walls of air, as far as it reaches and no farther. */
function powerGust(m, s, a, look) {
  const top = look >= 3,
    gz = m.z || 0,
    ux = Math.cos(a),
    uy = Math.sin(a),
    n = top ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const dur = 0.3 + i * 0.05;
    fxAdd({ kind: 'pw_wave', x: m.x + ux * 0.4, y: m.y + uy * 0.4, gz, z: 22, vx: (ux * (s.range - 2)) / dur, vy: (uy * (s.range - 2)) / dur, face: a, tilt: 0, thrust: false, size: (top ? 1.7 : 1.15) - i * 0.2, lift: i * 13, t: dur, dur }); // prettier-ignore
  }
  fxRing(m.x, m.y, 0.3, top ? 2.6 : 1.5, 3, '#e6f5ff', 0.35, gz);
  for (let i = 0; i < (top ? 26 : 10); i++)
    fxSmoke(m.x + ux * fxRand(0.3, 2), m.y + uy * fxRand(0.3, 2), 3, a + fxRand(-0.5, 0.5), fxRand(5, top ? 15 : 10), fxRand(8, 40), { gz, c: i % 2 ? DUST : '#cfd6de', alpha: 0.5, sz: top ? 12 : 8, dur: fxRand(0.4, 0.8) }); // prettier-ignore
  if (!top) return;
  fxAdd({ kind: 'pw_crack', x: m.x + ux, y: m.y + uy, gz, r: 2.6, seed: a, n: 7, cone: 0.5, c: '#d9efff', t: 1.4, dur: 1.4 }); // prettier-ignore
  powerChunks(m.x + ux * 1.4, m.y + uy * 1.4, 8, gz);
}

// ---------- the Cleric's channelled spells ----------
/** Simple Heal's thread of light from a to b (screen points), then the light on whoever is healed. */
function drawHealBeam(a, b, look) {
  const top = look >= 3,
    up = 22 * ZS,
    n = 14;
  drawGlow(b.x, b.y - up, top ? 95 : 52, GLOW_GREEN, top ? 0.75 : 0.5);
  drawGlow(a.x, a.y - up, top ? 50 : 30, GLOW_GREEN, 0.5);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (let c = 0; c < (top ? 4 : 2); c++) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        off = Math.sin(k * 9 - time * 7 + c * 1.7) * Math.sin(k * Math.PI) * (top ? 17 : 8) * ZS,
        x = a.x + (b.x - a.x) * k,
        y = a.y + (b.y - a.y) * k - up - Math.sin(k * Math.PI) * 14 * ZS + off;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.strokeStyle = c % 2 ? '#fff6c0' : '#7ee07e';
    ctx.lineWidth = top ? 4.5 : 3;
    ctx.stroke();
  }
  drawRisingLights(b.x, b.y, 24 * ZS, top ? 12 : 5, '#c8ffc0');
  ctx.restore();
}
/** Fatigue Sapping's circle: light over it, and sparks of it going up. (x, y) is its middle, r its half width. */
function drawRestZone(x, y, r, look) {
  const top = look >= 3;
  drawGlow(x, y - 10, r * 1.15, GLOW_GOLD, top ? 0.42 : 0.24);
  ctx.save();
  drawRisingLights(x, y, r * 0.8, top ? 26 : 10, '#fff2b0');
  ctx.restore();
}
function drawRisingLights(x, y, r, n, c) {
  ctx.fillStyle = c;
  for (let i = 0; i < n; i++) {
    const k = (time * 0.7 + i * 0.618) % 1,
      a = i * 2.4,
      q = Math.sqrt((i + 0.5) / n) * r,
      w = 1.8 * (1 - k) + 1;
    ctx.globalAlpha = Math.sin(k * Math.PI);
    const px = x + Math.cos(a) * q,
      py = y + Math.sin(a) * q * 0.5 - k * 46 * ZS;
    ctx.fillRect(px - w / 2, py - w * 1.5, w, w * 3);
    ctx.fillRect(px - w * 1.5, py - w / 2, w * 3, w);
  }
}

// ---------- drawing ----------
/** The effects of this file. Returns false for the kinds of js/64-power.js. */
function powerShotFxDraw(f, s, k) {
  const y = s.y - (f.z || 0);
  if (f.kind === 'pw_mist') {
    drawGlow(s.x, y, f.r * (1.6 - 0.6 * k), MIST, 0.45 * k, false);
    return true;
  }
  if (f.kind === 'pw_streak') {
    const b = toScreenZ(f.x1, f.y1, f.gz1 != null ? f.gz1 : f.gz != null ? f.gz : surfaceZAt(f.x1, f.y1)),
      by = b.y - (f.z || 0);
    ctx.save();
    f.c.forEach((c, i) => {
      ctx.globalAlpha = [0.4, 0.75, 1][i] * Math.min(1, k * 1.6);
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(0.6, f.w * k * [1, 0.6, 0.25][i]);
      ctx.beginPath();
      ctx.moveTo(b.x, by);
      ctx.lineTo(s.x, y);
      ctx.stroke();
    });
    ctx.restore();
    return true;
  }
  if (f.kind === 'pw_ring') {
    // a ring standing across the way of flight
    const r = f.r * (0.35 + 0.65 * Math.sqrt(1 - k));
    ctx.save();
    ctx.translate(s.x, y);
    ctx.rotate(f.a);
    ctx.globalAlpha = 0.85 * k;
    ctx.strokeStyle = f.c;
    ctx.lineWidth = 0.8 + 3 * k;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.36, r, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return true;
  }
  if (f.kind === 'pw_spike') {
    const up = Math.min(1, (1 - k) * 9) * Math.min(1, k * 3.5),
      h = f.h * up,
      tip = { x: s.x + f.lean, y: y - h };
    if (h < 2) return true;
    ctx.save();
    ctx.globalAlpha = 0.9 * Math.min(1, k * 3);
    poly([{ x: s.x - f.w, y }, { x: s.x + f.w * 0.1, y: y + f.w * 0.5 }, tip], '#7fb9d8', '#e8f8ff'); // prettier-ignore
    poly([{ x: s.x + f.w * 0.1, y: y + f.w * 0.5 }, { x: s.x + f.w, y }, tip], '#d9f2fd', '#e8f8ff'); // prettier-ignore
    ctx.restore();
    return true;
  }
  if (f.kind !== 'pw_beam') return false;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bar = (w, c, alpha) => {
    ctx.globalAlpha = alpha * Math.min(1, k * 1.6);
    const g = ctx.createLinearGradient(0, y - f.h, 0, y);
    g.addColorStop(0, c + '00');
    g.addColorStop(0.35, c + 'ff');
    g.addColorStop(1, c + 'ff');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(s.x - w * 0.7, y - f.h);
    ctx.lineTo(s.x + w * 0.7, y - f.h);
    ctx.lineTo(s.x + w, y);
    ctx.ellipse(s.x, y, w, w * 0.45, 0, 0, Math.PI);
    ctx.fill();
  };
  const w = f.r * (0.25 + 0.75 * Math.min(1, k * 1.3));
  const [edge, body, core] = f.cols || STREAK_GOLD;
  bar(w, edge, 0.45);
  bar(w * 0.6, body, 0.6);
  bar(w * 0.25, core, 0.95);
  ctx.restore();
  return true;
}
