// How the basic attacks grow with the campaign's three power tiers (`scaling.powerTiers`, js/54-scale.js): the same
// Firebolt and the same swing, drawn stronger. Asked for by the designer on 2026-12-26: tier 1 is human, tier 2 is strong
// and turns inhuman around four digits (halfway through it), tier 3 is superhuman.
// Drawing only: who is hit, reach and speed never change with the tier (knockback does, `powerTiers.knockback`).
// Everything takes `look` from `powerLook(m)`: 1 to 3.99, the tier plus how far through it. No camera shake on swings
// (the designer's rule); only the tier 3 Firebolt's blast shakes the view a little.
// Its effects live in `fx` with the others (js/26-fx.js), under the kinds in POWER_FX.

/** @type {Record<string, HTMLCanvasElement>} */
const glowPictures = {};
/** A soft round light, `r` pixels wide each way. Colour stops are baked once per colour and stretched. */
function drawGlow(x, y, r, stops, alpha, add = true) {
  const key = stops.join();
  let c = glowPictures[key];
  if (!c) {
    c = glowPictures[key] = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'),
      grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach((s, i) => grad.addColorStop(i / (stops.length - 1), s));
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  ctx.save();
  if (add) ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
const GLOW_FIRE = ['#ff7a22ff', '#ff7a2266', '#ff7a2200'],
  GLOW_STEEL = ['#a9dcffff', '#a9dcff55', '#a9dcff00'],
  // rolling fire: white hot, then orange, then dark red
  FIRE_HOT = ['#fff8dcff', '#ffb545ff', '#e8481ccc', '#e8481c00'],
  FIRE_MID = ['#ffc65aff', '#f0641fff', '#a82a12cc', '#a82a1200'],
  FIRE_COLD = ['#c9481cff', '#7a2413ff', '#33160fcc', '#33160f00'],
  SMOKE_WARM = ['#7a3417ff', '#4a281caa', '#2a232000'],
  SMOKE_COLD = ['#2a2320ff', '#2a2320aa', '#2a232000'];

// ---------- Firebolt ----------
/** The bolt in flight, from tier 2 on: a burning head with a tail torn into tongues. */
function drawPowerBolt(s, p) {
  const top = p.look >= 3,
    R = top ? 21 : 10 + 4 * (p.look - 2),
    tail = top ? 7.5 : 5,
    tongues = top ? 5 : 3;
  drawGlow(s.x, s.y, R * (top ? 8 : 5), GLOW_FIRE, top ? 0.7 : 0.5);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2((p.vx + p.vy) * HH, (p.vx - p.vy) * HW));
  const body = (r, l, c, ph, n) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(r * 1.15, 0);
    ctx.quadraticCurveTo(r * 0.9, -r, -r * 0.2, -r);
    for (let i = 0; i < n; i++) {
      const y0 = -r + (2 * r * (i + 0.5)) / n,
        y1 = -r + (2 * r * (i + 1)) / n,
        reach = -r * l * (0.62 + 0.38 * Math.sin(time * 31 + ph + i * 2.4)) * (1 - 0.45 * Math.abs(y0 / r));
      ctx.quadraticCurveTo(reach * 0.45, y0 - r * 0.25, reach, y0 * 0.55 + Math.sin(time * 23 + i + ph) * r * 0.22);
      ctx.quadraticCurveTo(reach * 0.35, y0 + r * 0.1, -r * 0.45, y1 * 0.92);
    }
    ctx.quadraticCurveTo(r * 0.9, r, r * 1.15, 0);
    ctx.fill();
  };
  body(R * 1.12, tail, '#b32614', 0, tongues);
  body(R * 0.92, tail * 0.86, '#f0591f', 1.7, tongues);
  body(R * 0.7, tail * 0.68, '#ffa431', 3.1, tongues);
  body(R * 0.46, tail * 0.5, '#ffe28a', 4.4, 2);
  ctx.fillStyle = '#fffdf0';
  ctx.beginPath();
  ctx.ellipse(R * 0.25, 0, R * 0.5, R * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  if (top) {
    // the air it pushes ahead of itself
    ctx.strokeStyle = '#fff3c4';
    for (let i = 0; i < 2; i++) {
      ctx.globalAlpha = 0.75 - i * 0.35;
      ctx.lineWidth = 3 - i;
      ctx.beginPath();
      ctx.ellipse(-R * (0.1 + i * 0.7), 0, R * (1.7 + i * 0.2), R * (1.45 + i * 0.35), 0, -1.05, 1.05);
      ctx.stroke();
    }
  }
  ctx.restore();
}
/** What it sheds on the way: sparks and light, and from tier 3 smoke. */
function powerBoltTrail(p) {
  const top = p.look >= 3,
    gz = p.z != null ? p.z : undefined,
    z = gz != null ? 0 : 18,
    back = Math.atan2(-p.vy, -p.vx);
  for (let i = 0; i < (top ? 5 : 2); i++)
    fxSpark(p.x, p.y, z, back + fxRand(-0.6, 0.6), fxRand(1, top ? 6 : 3), fxRand(10, top ? 150 : 80), {
      gz,
      bounces: 1,
      dur: fxRand(0.25, 0.6),
      sz: fxRand(1.6, top ? 3.4 : 2.6),
    });
  for (let i = 0; i < (top ? 2 : 1); i++) {
    const d = fxRand(0.25, 0.5);
    fxAdd({ kind: 'pw_glow', x: p.x + fxRand(-0.1, 0.1), y: p.y + fxRand(-0.1, 0.1), gz, z, vz: 25, r: top ? 34 : 17, a: 0.5, t: d, dur: d }); // prettier-ignore
  }
  if (!top) return;
  const d = fxRand(0.6, 1);
  fxAdd({ kind: 'pw_smoke', x: p.x, y: p.y, gz, z: z + 4, vx: fxRand(-0.3, 0.3), vy: fxRand(-0.3, 0.3), vz: 30, r: 13, t: d, dur: d }); // prettier-ignore
}
/** Dust blown off the ground around the caster of a tier 3 bolt. */
function powerCast(m, c = '#ff8a3d') {
  const gz = m.z || 0;
  fxRing(m.x, m.y, 0.3, 1.9, 4, c, 0.4, gz);
  for (let i = 0; i < 12; i++)
    fxSmoke(m.x, m.y, 2, (i / 12) * 6.28, 4.5, 8, { gz, c: '#6d6454', alpha: 0.5, sz: 8, dur: 0.6 });
}
/** Where the bolt ends. The size is only for show: it burns nobody it didn't hit. */
function powerBoltImpact(p) {
  const top = p.look >= 3,
    x = p.x,
    y = p.y,
    d0 = top ? 0.5 : 0.28;
  fxImpact('fire', x, y, top ? 2.4 : 1);
  fireFlash(x, y, top ? 11 : 6, d0);
  fxAdd({ kind: 'pw_glow', x, y, z: 20, r: top ? 300 : 130, a: top ? 0.95 : 0.7, t: d0, dur: d0 });
  if (!top) return;
  if (ctrl && Math.hypot(ctrl.x - x, ctrl.y - y) < 12) joltCamera(0.25);
  fxRing(x, y, 0.4, 4.6, 7, '#fff3c4', 0.45);
  fxRing(x, y, 0.2, 3.7, 4, '#ff8a3d', 0.65);
  fxAdd({ kind: 'pw_crack', x, y, r: 2.6, seed: Math.random() * 6, n: 9, c: '#ff8a3d', t: 2.4, dur: 2.4 });
  for (let i = 0; i < 22; i++) {
    const b = i * 2.4,
      q = Math.sqrt(i / 22) * 1.3,
      d = fxRand(0.3, 0.65);
    fxAdd({
      kind: 'pw_fire',
      x: x + Math.cos(b) * q,
      y: y + Math.sin(b) * q,
      z: 6,
      vx: Math.cos(b) * fxRand(1, 3.5),
      vy: Math.sin(b) * fxRand(1, 3.5),
      vz: fxRand(60, 210) * (1.3 - q / 2),
      drag: 1.4,
      r: fxRand(28, 52),
      t: d,
      dur: d,
    });
  }
  for (let i = 0; i < 14; i++)
    fxAdd({
      kind: 'chunk',
      x,
      y,
      z: 6,
      vx: Math.cos(i * 2.4) * fxRand(2, 6),
      vy: Math.sin(i * 2.4) * fxRand(2, 6),
      vz: fxRand(150, 340),
      grav: 420,
      bounce: 0.4,
      bounces: 2,
      sz: fxRand(4, 8),
      t: 1.3,
      dur: 1.3,
    });
  for (let i = 0; i < 14; i++) {
    const d = fxRand(0.7, 1.3),
      b = i * 1.7;
    fxAdd({ kind: 'pw_smoke', x, y, z: fxRand(8, 60), vx: Math.cos(b) * fxRand(1, 4), vy: Math.sin(b) * fxRand(1, 4), drag: 2, vz: fxRand(30, 90), r: fxRand(18, 32), t: d, dur: d }); // prettier-ignore
  }
}

// ---------- melee ----------
/** How far past the blade's tip its cut is drawn, in blade lengths. */
const cutReach = look => (look >= 3 ? 1.1 + 0.3 * (look - 3) : 0.5 + 0.35 * (look - 2));
/**
 * The smear of a swing from tier 2 on. `rigBack(i)` is the weapon i steps ago (js/07-melee.js, drawSmear).
 * Tier 2 is a long bright cut that outgrows the blade; tier 3 adds a deep veil of cut air and a hot edge.
 */
function drawPowerSmear(rigBack, fade, look) {
  const top = look >= 3,
    n = top ? 34 : 30,
    out = cutReach(look),
    rows = [];
  for (let i = n; i >= 0; i--) {
    const g = rigBack(i * 0.75);
    rows.push({
      u: 1 - i / n,
      at: k =>
        proj3(
          g.tip.x + (g.hand.x - g.tip.x) * k,
          g.tip.y + (g.hand.y - g.tip.y) * k,
          g.tip.z + (g.hand.z - g.tip.z) * k
        ),
    });
  }
  // a band from `from` past the tip to `depth` further in; both open up from nothing at the tail
  const band = (from, depth, c, alpha) => {
    ctx.globalAlpha = alpha * fade;
    poly(rows.map(r => r.at(-from * r.u)).concat(rows.map(r => r.at((depth - from) * r.u)).reverse()), c);
  };
  ctx.save();
  if (top) {
    ctx.globalCompositeOperation = 'lighter';
    band(out + 0.45, out + 1.25, '#2f6d9c', 0.5);
    ctx.globalCompositeOperation = 'source-over';
    band(out, 1.2, '#8cc8ee', 0.6);
    band(out, 0.72, '#dff2ff', 0.85);
    band(out, 0.34, '#ffffff', 1);
  } else {
    band(out, out + 0.7, '#7db4d8', 0.5);
    band(out, 0.6, '#d3e9f6', 0.8);
    band(out, 0.24, '#ffffff', 1);
  }
  const tip = rows[n].at(-out);
  drawGlow(tip.x, tip.y, top ? 58 : 30 + 14 * (look - 2), GLOW_STEEL, (top ? 0.55 : 0.4) * fade);
  ctx.restore();
}
/** The blade comes down on its line: dust, and the air it cuts. From four digits on the cut itself flies a little way. */
function powerSwing(m, a, look) {
  const top = look >= 3,
    ux = Math.cos(a.face),
    uy = Math.sin(a.face),
    gz = m.z || 0;
  for (let i = 0; i < (top ? 14 : 7); i++)
    fxSmoke(m.x + ux * 0.4, m.y + uy * 0.4, 2, a.face + fxRand(-1.3, 1.3), fxRand(1.5, top ? 7 : 4), fxRand(5, 20), {
      gz,
      c: '#8d8672',
      alpha: 0.5,
      sz: top ? 10 : 7,
      dur: fxRand(0.35, 0.8),
    });
  const wave = (speed, dur, size, delay = 0) =>
    fxAdd({
      kind: 'pw_wave',
      x: m.x + ux * (0.9 - delay * speed),
      y: m.y + uy * (0.9 - delay * speed),
      gz,
      z: 22,
      vx: ux * speed,
      vy: uy * speed,
      face: a.face,
      tilt: a.dir === 'left' ? -1 : 1,
      thrust: a.dir === 'thrust',
      size,
      t: dur,
      dur,
    });
  if (look >= 2.5) wave(top ? 15 : 9, top ? 0.36 : 0.2, top ? 1.25 : 0.8);
  if (!top) return;
  wave(13, 0.34, 0.8, 0.05);
  fxAdd({ kind: 'pw_crack', x: m.x + ux * 1.2, y: m.y + uy * 1.2, gz, r: 1.7, seed: a.face, n: 5, cone: 0.9, c: '#d9efff', t: 1.3, dur: 1.3 }); // prettier-ignore
  fxRing(m.x, m.y, 0.4, 2.3, 3, '#e6f5ff', 0.3, gz);
}
/** A swing connected. */
function powerHit(m, e, look) {
  const top = look >= 3,
    a = Math.atan2(e.y - m.y, e.x - m.x),
    gz = e.z || 0;
  fxGlint(e.x, e.y, 28, top ? 62 : 38, '#ffffff', gz, 0.16);
  fxHitSparks(e.x, e.y, 26, a, top ? 24 : 14, gz);
  for (let i = 0; i < (top ? 5 : 2); i++)
    fxSmoke(e.x, e.y, 2, a + fxRand(-0.5, 0.5), fxRand(3, top ? 9 : 5), 8, { gz, c: '#8d8672', alpha: 0.55, sz: 9, dur: 0.7 }); // prettier-ignore
}
/** How much harder a swing of m throws what it hits. */
const powerKnock = m => PT.knockback[Math.floor(powerLook(m)) - 1];

// ---------- tier-up ----------
/** The moment a member reaches a new power tier. */
function powerTierUp(m) {
  const gz = m.z || 0,
    top = powerLook(m) >= 3;
  for (const [r, c, d] of /** @type {[number, string, number][]} */ ([[2.2, '#fffdf0', 0.5], [3.4, '#e6f5ff', 0.8]])) fxRing(m.x, m.y, 0.3, top ? r * 1.4 : r, 5, c, d, gz); // prettier-ignore
  for (let i = 0; i < 16; i++) fxSmoke(m.x, m.y, 2, (i / 16) * 6.28, 5, 10, { gz, c: '#8d8672', alpha: 0.5, sz: 9, dur: 0.8 }); // prettier-ignore
  fxAdd({ kind: 'pw_crack', x: m.x, y: m.y, gz, r: top ? 2.6 : 1.7, seed: 0.4, n: 9, c: '#d9efff', t: 2, dur: 2 });
}

// ---------- drawing ----------
/** The effects drawn over the characters. s is the floor point under the effect. */
function powerFxDraw(f, s) {
  const k = Math.max(0, f.t / f.dur),
    y = s.y - (f.z || 0);
  if (powerShotFxDraw(f, s, k)) return;
  if (f.kind === 'pw_glow') return drawGlow(s.x, y, f.r * (0.5 + 0.5 * k), f.stops || GLOW_FIRE, f.a * k);
  if (f.kind === 'pw_smoke')
    return drawGlow(s.x, y, f.r * (1.5 - 0.6 * k), k > 0.7 ? SMOKE_WARM : SMOKE_COLD, 0.6 * k, false);
  if (f.kind === 'pw_fire')
    return drawGlow(s.x, y, f.r * (1.25 - 0.5 * k), k > 0.65 ? FIRE_HOT : k > 0.35 ? FIRE_MID : FIRE_COLD, k * 2.2, false); // prettier-ignore
  // pw_wave: a crescent of cut air, standing across the way it flies
  const far = (1.3 + 1.1 * (1 - k)) * f.size,
    pt = (b, d) => {
      const p = toScreenZ(
        f.x + Math.cos(f.face + b) * d - Math.cos(f.face) * 1.2 * f.size,
        f.y + Math.sin(f.face + b) * d - Math.sin(f.face) * 1.2 * f.size,
        f.gz
      );
      return { x: p.x, y: p.y - 22 - (f.lift || 0) - f.tilt * b * 20 * f.size };
    };
  const moon = (w, c, alpha) => {
    const outer = [],
      inner = [];
    for (let i = -10; i <= 10; i++) {
      const b = (i / 10) * (f.thrust ? 0.35 : 1);
      outer.push(pt(b, far));
      inner.push(pt(b, far - w * f.size * Math.cos((i / 10) * 1.57)));
    }
    ctx.globalAlpha = alpha * Math.min(1, k * 1.8);
    poly(outer.concat(inner.reverse()), c);
  };
  ctx.save();
  moon(0.75, '#7fbfe8', 0.4);
  moon(0.42, '#d6efff', 0.75);
  moon(0.17, '#ffffff', 1);
  ctx.restore();
}
/** Cracks in the ground that glow and go out: all round (`n` of them), or in a fan of `cone` around `seed`. */
function drawPowerCrack(f) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < f.n; i++) {
    const a = f.cone ? f.seed + ((i + 0.5) / f.n - 0.5) * 2 * f.cone : f.seed + (i / f.n) * 6.283,
      l = f.r * (0.7 + 0.3 * Math.sin(i * 5.1)),
      at = (d, o) => fxFloorPt(f, f.x + Math.cos(a + o) * d * l, f.y + Math.sin(a + o) * d * l),
      pts = [at(0.1, 0), at(0.4, 0.14), at(0.7, -0.08), at(1, 0.1)];
    ctx.beginPath();
    pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    const line = (w, c, alpha) => {
      ctx.globalAlpha = clamp(alpha * Math.min(1, f.t * 2), 0, 1);
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    line(5, '#17110e', 0.85);
    line(2, f.c, (f.t / f.dur - 0.45) * 1.8);
  }
  ctx.restore();
}
