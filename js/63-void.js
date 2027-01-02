// The picture of the Nun's Void Circle (js/63-smite.js): the sphere in her casting hand, how she holds it, and the
// clerical mana that pools into it and spikes around it. Nothing here decides anything; every part is worked out from
// the time and the charge, so a guest sees the same.
const VOID = {
  deep: '#180426',
  mid: '#5b2394',
  rim: '#b57cf0',
  white: '#fffdf0',
  r: [3.5, 11], // the sphere's size, from the first moment to ready
  draw: 62, // how far off the mana starts toward it
  trail: 0.42, // seconds a dash's wake lasts
};
/** Where members have dashed lately: m -> [{ x, y, z, at }]. Only for drawing. */
const voidWakes = new WeakMap();
/** A steady random number, 0 to 1, for thing i at beat n. */
const voidNoise = (i, n = 0) => {
  const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/** How far a Void Circle is wound up, 0 to 1; 1 during the dash; null without one. */
function voidWound(m) {
  if (m.voidDash) return 1;
  if (!m.cast || m.cast.id !== 'void_circle') return null;
  return clamp(m.cast.t / spellAs(m, 'void_circle').charge, 0, 1);
}
/**
 * Her two hands, from her feet, in her own units. Charging, the casting hand gathers it low at her side with the other
 * held over it, then lifts it back behind the shoulder; dashing, it is thrust out ahead and the other trails.
 */
function voidHands(m) {
  const w = voidWound(m);
  if (w === null || m.hp <= 0) return null;
  const fx = Math.cos(m.face) - Math.sin(m.face),
    fy = (Math.cos(m.face) + Math.sin(m.face)) * 0.5,
    len = Math.hypot(fx, fy) || 1;
  if (m.voidDash) {
    const x = fx / len,
      y = fy / len;
    return { palm: [x * 30, y * 20 - 21], off: [-x * 15, -y * 8 - 17], w };
  }
  // always beside her, never behind: the side the casting hand is on, as the screen shows it
  const side = Math.cos(m.face + 1.35) - Math.sin(m.face + 1.35) < 0 ? -1 : 1,
    lift = w * w * (3 - 2 * w),
    shake = w >= 1 ? Math.sin(time * 47) * 0.7 : Math.sin(time * 31) * 0.35 * w;
  return {
    palm: [side * (14 + 7 * lift) + shake, -13 - 17 * lift],
    off: [side * (9 - 15 * lift), -26 + 6 * lift],
    w,
  };
}
/** A hand's spot on screen in the space a body is drawn in (js/13-anim.js): bob and height are already moved there. */
function voidHandAt(m, [x, y]) {
  const s = toScreen(m.x, m.y);
  return { x: s.x + x * ZS, y: s.y + y * ZS };
}
/** Draws both hands round it. True when it did, and the usual ones stay out. */
function drawVoidHands(m, pass) {
  const H = voidHands(m);
  if (!H) return false;
  if (pass === 'front') {
    Dolls.hand(m, voidHandAt(m, H.off), -1);
    Dolls.hand(m, voidHandAt(m, H.palm), 1);
  }
  return true;
}
/** One thin shard of light from (x, y) along angle a. */
function voidSpike(x, y, a, from, to, wide, colour) {
  const c = Math.cos(a),
    s = Math.sin(a);
  ctx.beginPath();
  ctx.moveTo(x + c * from - s * wide, y + s * from + c * wide);
  ctx.lineTo(x + c * to, y + s * to);
  ctx.lineTo(x + c * from + s * wide, y + s * from - c * wide);
  ctx.closePath();
  ctx.fillStyle = colour;
  ctx.fill();
}
/** The pool of mana at her feet, with shards standing up out of it as it fills. Under everyone. */
function drawVoidPool(m, w) {
  const z = m.z || 0,
    R = 0.35 + 0.85 * w,
    edge = (k, wave) => {
      ctx.beginPath();
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2,
          r = R * k * (1 + wave * (Math.sin(a * 5 + time * 5) + Math.sin(a * 3 - time * 7))),
          p = toScreenZ(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, z);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
    },
    c = toScreenZ(m.x, m.y, z);
  ctx.save();
  const fill = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, R * HW * 1.4);
  fill.addColorStop(0, 'rgba(255,246,200,0.75)');
  fill.addColorStop(0.55, 'rgba(255,205,80,0.5)');
  fill.addColorStop(1, 'rgba(255,190,50,0.16)');
  ctx.fillStyle = fill;
  edge(1, 0.045);
  ctx.fill();
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = 2 * ZS;
  ctx.stroke();
  // rings running inward: it drains toward her
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = 1.3 * ZS;
  for (let i = 0; i < 3; i++) {
    const k = 1 - ((time * 1.1 + i / 3) % 1);
    ctx.globalAlpha = 0.75 * (1 - k) + 0.1;
    edge(k, 0.03);
    ctx.stroke();
  }
  ctx.restore();
}
/** Shards bursting up round the pool, the ones behind her or the ones in front. */
function drawVoidShards(m, w, front) {
  const z = m.z || 0,
    R = 0.35 + 0.85 * w,
    n = 14;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const beat = time * (1.6 + w * 1.6) + voidNoise(i),
      k = beat % 1,
      turn = Math.floor(beat),
      a = ((i + voidNoise(i, turn) * 0.8) / n) * Math.PI * 2;
    if (Math.cos(a) + Math.sin(a) > 0 !== front) continue;
    const p = toScreenZ(m.x + Math.cos(a) * R, m.y + Math.sin(a) * R, z),
      tall = (7 + 24 * w * voidNoise(i + 9, turn)) * Math.sin(Math.PI * Math.min(1, k * 1.5)) * ZS;
    if (k > 0.67 || tall < 1) continue;
    const lean = -Math.PI / 2 + Math.sign(p.x - toScreen(m.x, m.y).x) * 0.28;
    ctx.globalAlpha = 0.9;
    voidSpike(p.x, p.y, lean, 0, tall, 3.2 * ZS, DIVINE.gold);
    voidSpike(p.x, p.y, lean, 0, tall * 0.7, 1.4 * ZS, VOID.white);
  }
  ctx.restore();
}
/** Mana running in from all round: streaks that curl into the palm, thicker and faster as it fills. */
function drawVoidStreams(x, y, w) {
  const n = Math.round(14 + 20 * w),
    far = VOID.draw * (0.65 + 0.35 * w) * ZS;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const beat = time * (0.9 + 0.7 * voidNoise(i)) * (1 + 0.6 * w) + voidNoise(i, 3),
      k = beat % 1,
      a0 = voidNoise(i, Math.floor(beat)) * Math.PI * 2,
      at = t => {
        const q = Math.min(1, t),
          r = far * (1 - q) ** 1.5,
          a = a0 + q * 2.6;
        return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8];
      };
    ctx.beginPath();
    for (let j = 0; j <= 5; j++) ctx.lineTo(.../** @type {[number, number]} */ (at(k + j * 0.03)));
    ctx.globalAlpha = Math.sin(Math.PI * k) * 0.85;
    ctx.strokeStyle = i % 3 ? DIVINE.gold : DIVINE.pale;
    ctx.lineWidth = (1 + 1.6 * voidNoise(i, 5)) * ZS;
    ctx.stroke();
  }
  ctx.restore();
}
/** Jagged light between the palm and the air round it. */
function drawVoidArcs(x, y, r, w) {
  const beat = Math.floor(time * 18);
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 2 + Math.round(3 * w); i++) {
    if (voidNoise(i, beat) > 0.35 + 0.5 * w) continue;
    const a = voidNoise(i + 20, beat) * Math.PI * 2,
      long = r + (10 + 24 * w * voidNoise(i + 40, beat)) * ZS,
      pts = [0, 0.3, 0.55, 0.8, 1].map((k, j) => {
        const d = r * 0.8 + (long - r * 0.8) * k,
          b = a + (j % 2 ? 1 : -1) * 0.22 * k;
        return [x + Math.cos(b) * d, y + Math.sin(b) * d];
      });
    for (const [lw, c] of /** @type {[number, string][]} */ ([
      [3.4, i % 2 ? DIVINE.gold : VOID.rim],
      [1.2, VOID.white],
    ])) {
      ctx.beginPath();
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineWidth = lw * ZS;
      ctx.strokeStyle = c;
      ctx.stroke();
    }
  }
  ctx.restore();
}
/** The sphere itself with its crown of spikes: dark and purple within, gold round it, spinning up. */
function drawVoidSphere(x, y, w, back = null) {
  const ready = w >= 1,
    r = (VOID.r[0] + (VOID.r[1] - VOID.r[0]) * w) * ZS * (ready ? 1 + 0.06 * Math.sin(time * 22) : 1),
    spin = time * (4 + 12 * w),
    beat = time * 15,
    n = 13;
  drawGlow(x, y, r * 4.6, GLOW_GOLD, 0.35 + 0.4 * w);
  ctx.save();
  // spikes: each jumps to a new length many times a second; on a dash they all stream back
  for (let i = 0; i < n; i++) {
    const t = Math.floor(beat + voidNoise(i, 1)),
      soft = (beat + voidNoise(i, 1)) % 1,
      jump = voidNoise(i, t) * (1 - soft) + voidNoise(i, t + 1) * soft,
      a = back === null ? (i / n) * Math.PI * 2 + spin * 0.12 : back + (i / (n - 1) - 0.5) * 2.5,
      reach = back === null ? 1 : 1.4 * Math.cos((i / (n - 1) - 0.5) * 2.5) + 0.5,
      long = r + (3 + (6 + 15 * w) * jump ** 1.4) * reach * ZS * (0.35 + 0.65 * w);
    voidSpike(x, y, a, r * 0.8, long, 2.9 * ZS * (0.5 + 0.5 * w), i % 4 ? DIVINE.gold : VOID.rim);
    voidSpike(x, y, a, r * 0.8, r + (long - r) * 0.65, 1.2 * ZS, VOID.white);
  }
  const fill = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, 0, x, y, r);
  fill.addColorStop(0, VOID.deep);
  fill.addColorStop(0.55, VOID.mid);
  fill.addColorStop(1, VOID.rim);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // arms of the whirl inside it
  ctx.strokeStyle = VOID.rim;
  ctx.lineWidth = 1.2 * ZS;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    for (let k = 0; k <= 8; k++) {
      const a = spin + (i * Math.PI * 2) / 3 + k * 0.32;
      ctx.lineTo(x + Math.cos(a) * r * (k / 9), y + Math.sin(a) * r * (k / 9));
    }
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = (ready ? 2.8 : 1.6) * ZS;
  ctx.stroke();
  ctx.strokeStyle = ready ? VOID.white : DIVINE.pale;
  ctx.lineWidth = 1.3 * ZS;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.5, r * 0.45, spin * 0.2 + i * 1.5, spin + i, spin + i + 3.9);
    ctx.stroke();
  }
  ctx.restore();
}
/** The wake of a dash, as wide as what it hits: purple between two gold edges, with shards standing off them. */
function drawVoidWake(m) {
  let L = voidWakes.get(m);
  if (m.voidDash) {
    if (!L) voidWakes.set(m, (L = []));
    const last = L[L.length - 1];
    if (last && Math.hypot(last.x - m.x, last.y - m.y) > 3) L.length = 0;
    if (!last || Math.hypot(last.x - m.x, last.y - m.y) > 0.05) L.push({ x: m.x, y: m.y, z: m.z || 0, at: time });
  }
  if (!L) return;
  while (L.length && (time - L[0].at > VOID.trail || time < L[0].at)) L.shift();
  if (L.length < 2) return m.voidDash ? undefined : void voidWakes.delete(m);
  const wide = SP.void_circle.width,
    dx = L[L.length - 1].x - L[0].x,
    dy = L[L.length - 1].y - L[0].y,
    len = Math.hypot(dx, dy) || 1,
    nx = -dy / len,
    ny = dx / len,
    side = (p, k) => toScreenZ(p.x + nx * wide * k, p.y + ny * wide * k, p.z);
  ctx.save();
  for (let i = 1; i < L.length; i++) {
    const p = L[i - 1],
      q = L[i],
      fresh = 1 - (time - q.at) / VOID.trail,
      [a, b, c, d] = [side(p, fresh), side(q, fresh), side(q, -fresh), side(p, -fresh)];
    ctx.globalAlpha = 0.55 * fresh;
    ctx.fillStyle = VOID.mid;
    ctx.beginPath();
    for (const s of [a, b, c, d]) ctx.lineTo(s.x, s.y);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = fresh;
    ctx.strokeStyle = DIVINE.gold;
    ctx.lineWidth = 3 * ZS * fresh;
    for (const [s, e] of [
      [a, b],
      [d, c],
    ]) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
    }
    for (const s of [b, c]) {
      const tall = (8 + 20 * voidNoise(i, s === b ? 1 : 2)) * fresh * ZS;
      voidSpike(s.x, s.y, -Math.PI / 2 + (voidNoise(i, 4) - 0.5) * 0.7, 0, tall, 2.6 * ZS, DIVINE.gold);
      voidSpike(s.x, s.y, -Math.PI / 2 + (voidNoise(i, 4) - 0.5) * 0.7, 0, tall * 0.6, 1.1 * ZS, VOID.white);
    }
  }
  ctx.restore();
}
/** Under everyone: the pool she stands in, and the wake behind her. */
function drawVoidGround() {
  for (const m of party) {
    const w = m.hp > 0 ? voidWound(m) : null;
    drawVoidWake(m);
    if (w === null || m.voidDash) continue;
    drawVoidPool(m, w);
    drawVoidShards(m, w, false);
  }
}
/** Over the world: everything about the hand. */
function drawVoidCircle(m) {
  const H = voidHands(m);
  if (!H) return;
  const p = voidHandAt(m, H.palm),
    x = p.x,
    y = p.y - bobOf(m) - (m.z || 0) * Z_PX - (m.voidDash ? 2 : 7 + 5 * H.w) * ZS;
  if (m.voidDash) {
    const back = Math.atan2(-(m.voidDash.dx + m.voidDash.dy) * HH, -(m.voidDash.dx - m.voidDash.dy) * HW);
    drawVoidSphere(x, y, 1, back);
    drawVoidArcs(x, y, VOID.r[1] * ZS, 1);
    return;
  }
  drawVoidShards(m, H.w, true);
  drawVoidStreams(x, y, H.w);
  drawVoidSphere(x, y, H.w);
  drawVoidArcs(x, y, (VOID.r[0] + (VOID.r[1] - VOID.r[0]) * H.w) * ZS, H.w);
  // ready: rings of light snap outward from it
  if (H.w < 1) return;
  const k = (time * 2.4) % 1;
  ctx.save();
  ctx.globalAlpha = 1 - k;
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = 2.5 * ZS * (1 - k);
  ctx.beginPath();
  ctx.arc(x, y, (VOID.r[1] + 30 * k) * ZS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
