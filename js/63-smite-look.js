// The picture of the Nun's Divine Smite (js/63-smite.js): the hand she raises, the seal on the ground, the star that
// gathers above it, the pillar that falls and the crater it leaves. Nothing here decides anything. Shares its spikes,
// rock and noise with the Void Circle (js/63-void.js).
const SMITE = {
  high: 210, // how far over the ground the star gathers
  sky: 640, // how far up the pillar starts
  fall: 0.07, // seconds it takes to come down
  beam: 0.75, // seconds it stands
  swing: 0.4, // seconds her hand takes to bring it down and come back
  burst: 0.6, // seconds the blast round its foot lasts
  scar: 3.2, // seconds the crater stays
  dark: '#b97a12',
};
/**
 * The look grows with the caster's power tier (levels 1-7, 8-14, 15 up); the marked area and the timing never do.
 * `beam` and `star` scale the pillar and the star over the target, the rest count what is drawn.
 */
const SMITE_LOOKS = [
  {
    beam: 0.4,
    star: 0.4,
    seal: 1,
    teeth: 0,
    streams: 0,
    bolts: 0,
    spikes: 0,
    burst: 0,
    rocks: 4,
    embers: 5,
    slabs: 0,
    cracks: 5,
    shake: 0,
  },
  {
    beam: 0.7,
    star: 0.68,
    seal: 2,
    teeth: 11,
    streams: 8,
    bolts: 1,
    spikes: 10,
    burst: 72,
    rocks: 13,
    embers: 10,
    slabs: 6,
    cracks: 8,
    shake: 0.5,
  },
  {
    beam: 1,
    star: 1,
    seal: 3,
    teeth: 18,
    streams: 16,
    bolts: 3,
    spikes: 16,
    burst: 120,
    rocks: 26,
    embers: 18,
    slabs: 12,
    cracks: 11,
    shake: 1,
  },
];
const smiteLook = m => SMITE_LOOKS[powerTier(combatLevel(m)) - 1];
/** Where a Smite landed lately: { m, x, y, z, r, at, hits: [{ x, y, z }] }. Only for drawing. */
const smiteScars = [];
/** In someone else's game: the last charge seen of each Nun, to know when hers lands. */
const smiteSeen = new WeakMap();
/** How far a Smite is wound up, 0 to 1, or null. */
function smiteWound(m) {
  if (!m.cast || m.cast.id !== 'divine_smite' || m.hp <= 0) return null;
  return clamp(m.cast.t / spellAs(m, 'divine_smite').charge, 0, 1);
}
/** How far she is through bringing her hand down after a strike, 0 to 1, or null. */
function smiteSwing(m) {
  const S = smiteScars.find(q => q.m === m && time - q.at < SMITE.swing);
  return S && m.hp > 0 && !m.atk ? clamp((time - S.at) / SMITE.swing, 0, 1) : null;
}
/** Her hands as she brings it down: the casting one is thrown out toward the target. */
function smiteDown(m, k) {
  const up = smiteHands(m, 1),
    fx = (Math.cos(m.face) - Math.sin(m.face)) * 24,
    fy = (Math.cos(m.face) + Math.sin(m.face)) * 8 - 15,
    q = 1 - (1 - Math.min(1, k * 3)) ** 3;
  return { palm: [up.palm[0] + (fx - up.palm[0]) * q, up.palm[1] + (fy - up.palm[1]) * q], off: up.off, w: 1 };
}
/** Her hands while she calls it: the casting one reaches for the sky, the other is at her heart. */
function smiteHands(m, w) {
  const side = Math.cos(m.face + 1.35) - Math.sin(m.face + 1.35) < 0 ? -1 : 1,
    lift = 1 - (1 - Math.min(1, w * 2.2)) ** 3;
  return {
    palm: [side * (15 - 2 * lift) + Math.sin(time * 37) * 0.5 * w, -14 - 38 * lift],
    off: [-side * (11 - 7 * lift), -14 - 4 * lift],
    w,
  };
}
/** It lands at c: from here on it is only a picture. */
function smiteLands(m, c, z, r) {
  const hits = ents
    .filter(e => e.team === 'enemy' && Math.hypot(e.x - c.x, e.y - c.y) <= r + e.r && los(c.x, c.y, e.x, e.y))
    .map(e => ({ x: e.x, y: e.y, z: e.z || 0 }));
  const L = smiteLook(m);
  smiteScars.push({ m, L, x: c.x, y: c.y, z, r, at: time, hits });
  if (L.shake && Math.hypot(c.x - ctrl.x, c.y - ctrl.y) < 14) joltCamera((m === ctrl ? 1.3 : 0.6) * L.shake);
}
function trackSmites() {
  for (let i = smiteScars.length - 1; i >= 0; i--)
    if (time < smiteScars[i].at || time - smiteScars[i].at > SMITE.scar) smiteScars.splice(i, 1);
  if (!divineGuest()) return;
  for (const m of party) {
    const was = smiteSeen.get(m),
      w = smiteWound(m);
    if (w !== null) smiteSeen.set(m, { x: m.cast.x, y: m.cast.y, w });
    else if (was) {
      smiteSeen.delete(m);
      if (was.w < 0.88 || m.hp <= 0) continue;
      const c = smiteAt(m, was.x, was.y);
      smiteLands(m, c, targetFloorZAt(c.x, c.y), spellAs(m, 'divine_smite').radius);
    }
  }
}
/** A spot on the ground at angle a and distance r from a middle, h up, on screen. */
function smitePoint(c, a, r, h = 0) {
  const p = toScreenZ(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.z);
  return { x: p.x, y: p.y - h * ZS };
}
function smiteLine(pts, colour, wide, shut = false) {
  ctx.beginPath();
  for (const p of pts) ctx.lineTo(p.x, p.y);
  if (shut) ctx.closePath();
  ctx.strokeStyle = colour;
  ctx.lineWidth = wide * ZS;
  ctx.stroke();
}
/** The seal under the target: its rim is exactly what will be hit, and fills like a clock. */
function drawSmiteSeal(c, r, w, L) {
  const spin = time * (0.5 + 2.2 * w),
    ring = (k, from = 0, part = 1) =>
      Array.from({ length: 49 }, (_, i) => smitePoint(c, from + (i / 48) * Math.PI * 2 * part, r * k)),
    star = (k, inner, n, turn) =>
      Array.from({ length: n * 2 }, (_, i) => smitePoint(c, turn + (i * Math.PI) / n, r * (i % 2 ? inner : k)));
  ctx.save();
  ctx.lineJoin = 'round';
  const mid = smitePoint(c, 0, 0),
    fill = ctx.createRadialGradient(mid.x, mid.y, 0, mid.x, mid.y, r * HW * 1.4);
  fill.addColorStop(0, `rgba(255,250,220,${0.25 + 0.55 * w})`);
  fill.addColorStop(0.5, `rgba(255,215,90,${0.12 + 0.3 * w})`);
  fill.addColorStop(1, 'rgba(255,190,50,0.1)');
  voidShape(ring(1), /** @type {any} */ (fill));
  smiteLine(ring(1), SMITE.dark, 5, true);
  smiteLine(ring(1), DIVINE.gold, 2.6, true);
  smiteLine(ring(1, -Math.PI / 2, w), VOID.white, 4.2);
  if (L.seal > 1) smiteLine(ring(0.84), DIVINE.gold, 1.5, true);
  ctx.globalAlpha = 0.55 + 0.45 * w;
  if (L.seal > 2) smiteLine(star(0.84, 0.36, 8, spin), DIVINE.gold, 2, true);
  smiteLine(star(0.56, L.seal > 1 ? 0.2 : 0.14, 4, -spin * 1.4), VOID.white, 1.8, true);
  // marks running round between the two rims
  for (let i = 0; L.seal > 1 && i < 16; i++) {
    const a = -spin * 0.7 + (i / 16) * Math.PI * 2;
    smiteLine(
      [smitePoint(c, a, r * 0.87), smitePoint(c, a + (i % 2 ? 0.08 : 0), r * 0.97)],
      DIVINE.pale,
      i % 2 ? 1.4 : 2.6
    );
  }
  ctx.restore();
}
/** Spikes of light standing up round the rim, the half behind or the half in front. */
function drawSmiteSpikes(c, r, n, front, tall, seed, alpha = 1) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.7 * voidNoise(i, seed)) / n) * Math.PI * 2;
    if (Math.cos(a) + Math.sin(a) > 0 !== front) continue;
    const p = smitePoint(c, a, r * (0.92 + 0.16 * voidNoise(i, seed + 1))),
      h = tall * (0.4 + 0.75 * voidNoise(i, seed + 2)) * ZS,
      lean = -Math.PI / 2 + (Math.cos(a) - Math.sin(a)) * 0.24,
      w = (2.5 + tall * 0.055) * alpha * ZS;
    if (h < 1) continue;
    voidSpike(p.x, p.y, lean, 0, h * 1.07, w * 1.35, SMITE.dark);
    voidSpike(p.x, p.y, lean, 0, h, w, DIVINE.gold);
    voidSpike(p.x, p.y, lean, 0, h * 0.74, w * 0.42, VOID.white);
  }
  ctx.restore();
}
/** The cracked, molten ground afterwards. */
function drawSmiteCrater(S) {
  const t = time - S.at,
    fade = clamp(SMITE.scar - t, 0, 1),
    heat = clamp(1 - (t - 0.5) / 1.9, 0, 1),
    ring = (k, seed) =>
      Array.from({ length: 22 }, (_, i) =>
        smitePoint(S, (i / 22) * Math.PI * 2, S.r * k * (0.8 + 0.34 * voidNoise(i, seed)))
      );
  if (t < SMITE.fall) return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < S.L.cracks; i++) {
    let a = (i / S.L.cracks) * Math.PI * 2 + voidNoise(i, 71) * 0.4;
    const far = S.r * (0.95 + 0.4 * voidNoise(i, 72)),
      pts = [0.4, 0.6, 0.8, 1].map((k, j) => smitePoint(S, (a += (voidNoise(i, 73 + j) - 0.5) * 0.34), far * k));
    ctx.globalAlpha = fade;
    smiteLine(pts, '#120c08', 5);
    ctx.globalAlpha = fade * heat;
    smiteLine(pts, DIVINE.gold, 2.4);
  }
  ctx.globalAlpha = fade;
  voidShape(ring(0.8, 81), '#2b2119', '#120c08', 2);
  voidShape(ring(0.66, 81), '#140c06');
  ctx.globalAlpha = fade * heat;
  voidShape(ring(0.6, 82), '#c4661a');
  voidShape(ring(0.45, 83), DIVINE.gold);
  voidShape(ring(0.26 * (0.9 + 0.1 * Math.sin(time * 24)), 84), VOID.white);
  // slabs left tipped up round it
  ctx.globalAlpha = fade;
  for (let i = 0; i < S.L.slabs; i++) {
    const a = ((i + voidNoise(i, 91) * 0.6) / S.L.slabs) * Math.PI * 2,
      p = smitePoint(S, a, S.r * 0.8),
      h = (6 + 12 * voidNoise(i, 92)) * ZS,
      w = (5 + 4 * voidNoise(i, 93)) * ZS,
      out = (Math.cos(a) - Math.sin(a)) * 6 * ZS,
      top = { x: p.x - w * 0.5 + out, y: p.y - h };
    voidShape([{ x: p.x - w, y: p.y }, { x: p.x + w, y: p.y + 2 * ZS }, { x: p.x + w * 0.6 + out, y: p.y - h * 0.8 }, top], '#5a4d40', '#1a1410'); // prettier-ignore
    voidShape([{ x: p.x - w, y: p.y }, { x: p.x - w * 0.1, y: p.y }, top], '#a08c70');
  }
  ctx.restore();
}
/** Under everyone: seals, craters and what stands behind. */
function drawSmiteGround() {
  trackSmites();
  for (const S of smiteScars) {
    const t = time - S.at - SMITE.fall,
      k = clamp(t / SMITE.burst, 0, 1);
    drawSmiteCrater(S);
    if (t < 0) continue;
    voidRing(
      S.x,
      S.y,
      S.z,
      0.2 + (S.r + 1.3 * S.L.shake) * Math.sqrt(k),
      8 * S.L.beam * (1 - k) + 0.5,
      DIVINE.gold,
      1 - k
    );
    voidRing(S.x, S.y, S.z, 0.1 + S.r * Math.sqrt(k), 5 * (1 - k) + 0.5, VOID.white, 1 - k);
    drawSmiteSpikes(S, S.r, S.L.spikes, false, 105 * S.L.beam * Math.min(1, t / 0.06) * (1 - k * 0.5), 50, 1 - k);
  }
  for (const m of party) {
    const w = smiteWound(m);
    if (w === null) continue;
    const s = spellAs(m, 'divine_smite'),
      at = smiteAt(m, m.cast.x, m.cast.y),
      c = { x: at.x, y: at.y, z: targetFloorZAt(at.x, at.y) };
    const L = smiteLook(m);
    drawSmiteSeal(c, s.radius, w, L);
    drawSmiteSpikes(
      c,
      s.radius,
      L.teeth,
      false,
      (8 + 26 * w * w) * L.beam * (0.75 + 0.25 * Math.sin(time * 16)),
      Math.floor(time * 7)
    );
  }
}
/** Light in the raised hand, running up into the star over the target. */
function drawSmiteCharge(m, w) {
  const at = smiteAt(m, m.cast.x, m.cast.y),
    c = { x: at.x, y: at.y, z: targetFloorZAt(at.x, at.y) },
    r = spellAs(m, 'divine_smite').radius,
    p = voidHandAt(m, smiteHands(m, w).palm),
    hx = p.x,
    hy = p.y - bobOf(m) - (m.z || 0) * Z_PX - 5 * ZS,
    foot = smitePoint(c, 0, 0),
    L = smiteLook(m),
    top = { x: foot.x, y: foot.y - SMITE.high * ZS };
  drawSmiteSpikes(
    c,
    r,
    L.teeth,
    true,
    (8 + 26 * w * w) * L.beam * (0.75 + 0.25 * Math.sin(time * 16)),
    Math.floor(time * 7)
  );
  ctx.save();
  // a faint shaft already marks where it will come down
  const shaft = ctx.createLinearGradient(0, top.y, 0, foot.y);
  shaft.addColorStop(0, 'rgba(255,246,200,0.55)');
  shaft.addColorStop(1, 'rgba(255,217,90,0.05)');
  ctx.globalAlpha = w * L.star;
  ctx.fillStyle = shaft;
  const wide = r * HW * 1.1;
  ctx.beginPath();
  ctx.moveTo(top.x - 5 * ZS, top.y);
  ctx.lineTo(top.x + 5 * ZS, top.y);
  ctx.lineTo(foot.x + wide, foot.y);
  ctx.lineTo(foot.x - wide, foot.y);
  ctx.fill();
  // mana from her hand to the star, in a high arc
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < L.streams; i++) {
    const beat = time * (0.9 + 0.6 * voidNoise(i)) + voidNoise(i, 3),
      k = beat % 1,
      off = (voidNoise(i, Math.floor(beat)) - 0.5) * 46 * ZS,
      pts = [0, 1, 2, 3, 4, 5].map(j => {
        const q = Math.min(1, k + j * 0.025),
          arch = Math.sin(Math.PI * q);
        return { x: hx + (top.x - hx) * q + off * arch * 0.5, y: hy + (top.y - hy) * q - (36 * ZS + off) * arch };
      });
    ctx.globalAlpha = Math.sin(Math.PI * k) * Math.min(1, w * 3);
    smiteLine(pts, i % 3 ? DIVINE.gold : VOID.white, 1.3 + 2 * voidNoise(i, 5));
  }
  ctx.restore();
  // the palm
  drawGlow(hx, hy, (16 + 20 * w) * L.star * ZS, GLOW_GOLD, 0.8);
  drawSmiteStar(hx, hy, (6 + 7 * w) * L.star, L.seal > 1 ? 8 : 4, 0.5);
  // the star, with everything near it falling in
  drawGlow(top.x, top.y, (30 + 75 * w) * L.star * ZS, GLOW_GOLD, 0.35 + 0.6 * w);
  if (L.streams) drawVoidStreams(top.x, top.y, w * L.star);
  drawSmiteStar(top.x, top.y, (10 + 34 * w) * L.star, L.seal * 4, w * L.star);
}
/** A many-pointed star of light, flickering. */
function drawSmiteStar(x, y, r, n, w) {
  const beat = time * 14;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const t = Math.floor(beat + voidNoise(i, 1)),
      a = (i / n) * Math.PI * 2 + time * 0.8,
      cross = i % (n / 4) === 0 ? 1.5 : 0.85,
      long = r * cross * (0.75 + 0.45 * voidNoise(i, t)) * ZS,
      wide = r * 0.17 * ZS;
    voidSpike(x, y, a, 0, long * 1.08, wide * 1.4, SMITE.dark);
    voidSpike(x, y, a, 0, long, wide, DIVINE.gold);
    voidSpike(x, y, a, 0, long * 0.7, wide * 0.5, VOID.white);
  }
  ctx.fillStyle = VOID.white;
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = (1 + w) * ZS;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3 * ZS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
/** The pillar: ragged edges that jump about, white-hot inside. */
function drawSmitePillar(S) {
  const t = time - S.at,
    k = t / SMITE.beam;
  if (k >= 1) return;
  const foot = smitePoint(S, 0, 0),
    down = Math.min(1, 0.68 + (0.32 * t) / SMITE.fall),
    top = foot.y - SMITE.sky * ZS,
    low = top + (foot.y - top) * down,
    thin = t < SMITE.fall ? 0.55 : (1 - k) ** 0.8 * (1 + 0.25 * Math.exp(-(t - SMITE.fall) * 18)),
    wide = S.r * HW * S.L.beam * thin,
    beat = Math.floor(time * 24),
    n = 15,
    shape = (size, jag, seed) => {
      const left = [],
        right = [];
      for (let i = 0; i <= n; i++) {
        const q = i / n,
          y = top + (low - top) * q,
          flare = 1 + (down >= 1 ? 0.45 * q ** 9 : -0.9 * q ** 6);
        left.push({ x: foot.x - wide * size * flare * (1 + jag * (voidNoise(i, beat + seed) - 0.5)), y });
        right.unshift({ x: foot.x + wide * size * flare * (1 + jag * (voidNoise(i, beat + seed + 7) - 0.5)), y });
      }
      // it ends on the ground in a curve, not a cut
      const sag = down >= 1 ? wide * size * 0.5 : wide * size * 1.5;
      return [...left, { x: foot.x - wide * size * 0.5, y: low + sag * 0.75 }, { x: foot.x, y: low + sag }, { x: foot.x + wide * size * 0.5, y: low + sag * 0.75 }, ...right]; // prettier-ignore
    };
  drawGlow(foot.x, foot.y - 30 * ZS, wide * 4.2, GLOW_GOLD, 0.8 * (1 - k));
  ctx.save();
  ctx.globalAlpha = 0.4 * (1 - k);
  voidShape(shape(1.25, 0.5, 1), DIVINE.gold);
  ctx.globalAlpha = Math.min(1, (1 - k) * 2.2);
  voidShape(shape(0.9, 0.42, 2), SMITE.dark);
  voidShape(shape(0.8, 0.4, 2), DIVINE.gold);
  voidShape(shape(0.56, 0.35, 3), DIVINE.pale);
  voidShape(shape(0.36, 0.25, 4), '#ffffff');
  // lightning wound round it
  ctx.lineJoin = 'round';
  for (let i = 0; i < S.L.bolts; i++) {
    const pts = Array.from({ length: 12 }, (_, j) => {
      const q = j / 11,
        y = top + (low - top) * q;
      return {
        x:
          foot.x +
          Math.sin(q * 9 + time * 22 + i * 2.1) * wide * 1.15 +
          (voidNoise(j + i * 20, beat) - 0.5) * wide * 0.7,
        y,
      };
    });
    smiteLine(pts, SMITE.dark, 5 * thin);
    smiteLine(pts, DIVINE.pale, 3 * thin);
    smiteLine(pts, '#ffffff', 1.3 * thin);
  }
  ctx.restore();
}
/** Over the world: the star and hand of a charge, and everything in front of a strike. */
function drawSmites() {
  for (const m of party) {
    const w = smiteWound(m);
    if (w !== null) drawSmiteCharge(m, w);
  }
  for (const S of smiteScars) {
    const t = time - S.at - SMITE.fall,
      k = t / SMITE.burst,
      foot = smitePoint(S, 0, 0);
    drawSmitePillar(S);
    if (t < 0) continue;
    if (k < 1) {
      drawSmiteSpikes(S, S.r, S.L.spikes, true, 88 * S.L.beam * Math.min(1, t / 0.06) * (1 - k * 0.5), 60, 1 - k);
      if (S.L.burst) drawVoidBurst(foot.x, foot.y - 8 * ZS, k, S.L.burst, 33, SMITE.dark, DIVINE.pale);
      for (const h of S.L.burst ? S.hits : []) {
        const p = toScreenZ(h.x, h.y, h.z);
        drawVoidBurst(p.x, p.y - 20 * ZS, k, S.L.burst * 0.48, Math.floor(h.x * 9 + h.y * 5), SMITE.dark, DIVINE.pale);
      }
    }
    ctx.save();
    for (let i = 0; i < S.L.rocks; i++) {
      const air = 0.55 + 0.5 * voidNoise(i, 7),
        u = t / air;
      if (u >= 1) break;
      const p = smitePoint(
        S,
        voidNoise(i, 8) * Math.PI * 2,
        S.r * (0.4 + 1.5 * voidNoise(i, 9) * u),
        4 * u * (1 - u) * (40 + 90 * voidNoise(i, 10))
      );
      ctx.globalAlpha = Math.min(1, (1 - u) * 5);
      voidRock(p.x, p.y, 3 + 5.5 * voidNoise(i, 11), t * (8 + 9 * voidNoise(i, 12)), i);
    }
    // embers of light drifting up out of the crater
    for (let i = 0; i < S.L.embers; i++) {
      const u = (t - 0.15 - voidNoise(i, 21) * 1.2) / (0.9 + 0.5 * voidNoise(i, 22));
      if (u <= 0 || u >= 1) continue;
      const p = smitePoint(S, voidNoise(i, 23) * Math.PI * 2, S.r * 0.85 * voidNoise(i, 24), 95 * u),
        size = (3 + 3.5 * voidNoise(i, 25)) * ZS;
      ctx.globalAlpha = Math.sin(Math.PI * u);
      for (let q = 0; q < 4; q++) voidSpike(p.x + Math.sin(time * 3 + i) * 4 * ZS, p.y, (q * Math.PI) / 2, 0, size * (q % 2 ? 1.6 : 1), 1.2 * ZS, q % 2 ? VOID.white : DIVINE.gold); // prettier-ignore
    }
    ctx.restore();
  }
}
