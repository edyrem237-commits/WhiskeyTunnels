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
  scar: 3.2, // seconds the torn ground behind a dash stays
  gap: 0.34, // tiles between one thing breaking out of the ground and the next
  end: 0.75, // seconds the blast at the end lasts
};
/**
 * Where members have dashed lately, kept only for drawing and worked out from where they are, so a guest's are the same:
 * { m, x, y, z, dx, dy, len, at, end, hits: [{ x, y, z, at }], seen }.
 */
const voidScars = [];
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
  const call = smiteWound(m);
  if (call !== null) return smiteHands(m, call);
  const swing = smiteSwing(m);
  if (swing !== null) return smiteDown(m, swing);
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
function voidHandAt(m, at) {
  const [x, y] = at;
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
function drawVoidSphere(x, y, w, back = null, big = 1) {
  const ready = w >= 1,
    r = (VOID.r[0] + (VOID.r[1] - VOID.r[0]) * w) * big * ZS * (ready ? 1 + 0.06 * Math.sin(time * 22) : 1),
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
/** Keeps the scars: a new one when a dash starts, its length while it runs, the blast when it stops. */
function trackVoid() {
  for (const m of party) {
    let S = voidScars.find(q => q.m === m && !q.end);
    if (m.voidDash && !S) {
      S = {
        m,
        x: m.x,
        y: m.y,
        z: m.z || 0,
        dx: Math.cos(m.face),
        dy: Math.sin(m.face),
        len: 0,
        at: time,
        end: 0,
        hits: [],
        seen: new Set(),
      };
      voidScars.push(S);
      if (m === ctrl) joltCamera(0.8);
    }
    if (!S) continue;
    const far = Math.hypot(m.x - S.x, m.y - S.y);
    if (far > S.len && far < SP.void_circle.distance + 1) {
      S.len = far;
      if (far > 0.2) [S.dx, S.dy] = [(m.x - S.x) / far, (m.y - S.y) / far];
    }
    const near = e => e.team === 'enemy' && Math.hypot(e.x - m.x, e.y - m.y) <= SP.void_circle.width + e.r + 0.2;
    for (const e of [...((m.voidDash && m.voidDash.hit) || []), ...ents.filter(near)]) {
      if (S.seen.has(e)) continue;
      S.seen.add(e);
      S.hits.push({ x: e.x, y: e.y, z: e.z || 0, at: time });
    }
    if (m.voidDash) continue;
    S.end = time;
    if (m === ctrl) joltCamera(1.5);
  }
  for (let i = voidScars.length - 1; i >= 0; i--) {
    const S = voidScars[i];
    if (time < S.at || time - S.at > VOID.scar + 1 || Math.hypot(S.m.x - S.x, S.m.y - S.y) > 40) voidScars.splice(i, 1);
  }
}
/** A spot s tiles along a scar, o to its side and h up, on screen. */
function scarAt(S, s, o, h = 0) {
  const p = toScreenZ(S.x + S.dx * s - S.dy * o, S.y + S.dy * s + S.dx * o, S.z);
  return { x: p.x, y: p.y - h * ZS };
}
/** Draws a closed shape. */
function voidShape(pts, fill, ink = null, wide = 1.4) {
  ctx.beginPath();
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!ink) return;
  ctx.strokeStyle = ink;
  ctx.lineWidth = wide * ZS;
  ctx.stroke();
}
/** A lump of the ground, tumbling. */
function voidRock(x, y, size, turn, n) {
  const pts = [0, 1, 2, 3, 4].map(i => {
    const a = turn + i * 1.257,
      r = size * (0.75 + 0.4 * voidNoise(i, n)) * ZS;
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.85 };
  });
  voidShape(pts, '#6a5c4c', '#1a1410');
  voidShape([pts[3], pts[4], pts[0], { x, y }], '#a08c70');
}
/** The ground a dash tore open: a black gash, lit from inside, slabs heaved up along it. */
function drawVoidGash(S) {
  const age = time - S.at,
    fade = clamp((VOID.scar - age) / 1, 0, 1),
    heat = clamp(1 - (age - 0.5) / 1.6, 0, 1),
    wide = SP.void_circle.width,
    n = Math.max(2, Math.ceil(S.len / 0.28)),
    edge = k => {
      const up = [],
        down = [];
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * S.len,
          tip = Math.min(1, i / 2);
        up.push(scarAt(S, s, -wide * k * tip * (0.72 + 0.34 * voidNoise(i, 11))));
        down.unshift(scarAt(S, s, wide * k * tip * (0.72 + 0.34 * voidNoise(i, 12))));
      }
      return [...up, ...down];
    };
  ctx.save();
  ctx.globalAlpha = fade;
  voidShape(edge(1.06), '#2b2119', '#120c08', 2);
  voidShape(edge(0.86), '#0c0412');
  if (heat > 0) {
    ctx.globalAlpha = fade * heat;
    voidShape(edge(0.74), VOID.mid);
    voidShape(edge(0.5), VOID.rim);
    voidShape(edge(0.26 * (0.8 + 0.2 * Math.sin(time * 30))), VOID.white);
  }
  // cracks forking away from it on both sides, lit gold while it is fresh
  for (let i = 1; i * 0.55 < S.len; i++) {
    const side = i % 2 ? 1 : -1,
      s = i * 0.55,
      long = 0.35 + 0.65 * voidNoise(i, 13),
      pts = [
        scarAt(S, s, side * wide * 0.85),
        scarAt(S, s + 0.22, side * (wide + long * 0.4)),
        scarAt(S, s + 0.1, side * (wide + long * 0.65)),
        scarAt(S, s + 0.4, side * (wide + long)),
      ];
    for (const [lw, c, a] of /** @type {[number, string, number][]} */ ([
      [3.2, '#120c08', 1],
      [1.8, DIVINE.gold, heat],
    ])) {
      ctx.globalAlpha = fade * a;
      ctx.strokeStyle = c;
      ctx.lineWidth = lw * ZS;
      ctx.beginPath();
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}
/** What breaks out of the ground on one side of a dash as it goes by: spears of light, slabs and flying rock. */
function drawVoidEruption(S, side) {
  const wide = SP.void_circle.width,
    speed = SP.void_circle.speed;
  ctx.save();
  for (let i = 0; i * VOID.gap < S.len; i++) {
    const s = i * VOID.gap,
      t = time - S.at - s / speed;
    if (t < 0) continue;
    const grow = Math.min(1, t / 0.07),
      n = side > 0 ? i + 50 : i,
      foot = scarAt(S, s, side * wide * (0.95 + 0.2 * voidNoise(n, 1)));
    // a slab of the ground, tipped up and left leaning
    const fade = clamp(VOID.scar - t, 0, 1),
      tall = (8 + 15 * voidNoise(n, 2)) * grow * ZS,
      w = (6 + 5 * voidNoise(n, 3)) * ZS,
      lean = (side > 0 ? -1 : 1) * 5 * ZS + (voidNoise(n, 4) - 0.5) * 10 * ZS;
    if (i % 2 === 0) {
      ctx.globalAlpha = fade;
      const a = { x: foot.x - w, y: foot.y },
        b = { x: foot.x + w, y: foot.y + 2 * ZS },
        c = { x: foot.x + w * 0.6 + lean, y: foot.y - tall * 0.8 },
        d = { x: foot.x - w * 0.5 + lean, y: foot.y - tall };
      voidShape([a, b, c, d], '#5a4d40', '#1a1410');
      voidShape([a, { x: foot.x - w * 0.2, y: foot.y }, d], '#a08c70');
    }
    // a spear of light, up in a moment and gone in half a second
    const gone = clamp(1 - (t - 0.16) / 0.4, 0, 1);
    if (gone > 0) {
      const high = (34 + 62 * voidNoise(n, 5)) * grow * ZS * (0.5 + 0.5 * gone),
        a = -Math.PI / 2 + (voidNoise(n, 6) - 0.5) * 0.55 - S.dx * 0.12;
      ctx.globalAlpha = gone;
      voidSpike(foot.x, foot.y, a, 0, high * 1.08, 7.5 * ZS * gone, i % 3 ? '#b97a12' : VOID.mid);
      voidSpike(foot.x, foot.y, a, 0, high, 5.5 * ZS * gone, i % 3 ? DIVINE.gold : VOID.rim);
      voidSpike(foot.x, foot.y, a, 0, high * 0.75, 2.3 * ZS * gone, VOID.white);
    }
    // rock thrown clear
    for (let j = 0; j < 2; j++) {
      const q = n * 2 + j,
        air = 0.5 + 0.45 * voidNoise(q, 7);
      if (t > air) continue;
      const u = t / air,
        p = scarAt(
          S,
          s + t * 3 * voidNoise(q, 8),
          side * (wide + t * (0.8 + 2.4 * voidNoise(q, 9))),
          4 * u * (1 - u) * (30 + 65 * voidNoise(q, 10))
        );
      ctx.globalAlpha = Math.min(1, (1 - u) * 5);
      voidRock(p.x, p.y, 2.6 + 4.6 * voidNoise(q, 11), t * (8 + 9 * voidNoise(q, 12)), q);
    }
  }
  ctx.restore();
}
/** A ring racing outward on the ground. */
function voidRing(x, y, z, r, wide, colour, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  groundRing(x, y, z, r, colour, null, wide * ZS);
  ctx.restore();
}
/** Light and rock flung out from a point: k runs 0 to 1. */
function drawVoidBurst(x, y, k, size, seed, dark = VOID.mid, light = VOID.rim) {
  const open = 1 - (1 - k) ** 3;
  ctx.save();
  ctx.globalAlpha = (1 - k) ** 0.7;
  for (let i = 0; i < 16; i++) {
    const a = ((i + voidNoise(i, seed) * 0.7) / 16) * Math.PI * 2,
      far = size * (0.55 + 0.75 * voidNoise(i, seed + 1)) * open * ZS,
      w = (i % 2 ? 7 : 4.5) * (size / 60) * (1 - k) * ZS;
    voidSpike(x, y, a, far * k * 0.8, far, w * 1.35, i % 4 ? '#b97a12' : dark);
    voidSpike(x, y, a, far * k * 0.8, far * 0.97, w, i % 4 ? DIVINE.gold : light);
    voidSpike(x, y, a, far * k * 0.8, far * 0.75, w * 0.4, VOID.white);
  }
  ctx.restore();
}
/** The blast where a dash ends: the sphere lets go of everything it holds. */
function drawVoidBlast(S) {
  const t = time - S.end,
    k = t / VOID.end;
  if (!S.end || k >= 1) return;
  const c = scarAt(S, S.len + 0.4, 0, 16),
    R = HW * 1.5 * (1 - (1 - Math.min(1, k * 1.6)) ** 3),
    thin = clamp(1 - k * 1.5, 0, 1);
  drawGlow(c.x, c.y, R * 2.6, GLOW_GOLD, (1 - k) * 0.95);
  // a column of light straight up
  ctx.save();
  const beam = ctx.createLinearGradient(0, c.y - 260 * ZS, 0, c.y);
  beam.addColorStop(0, 'rgba(255,217,90,0)');
  beam.addColorStop(1, 'rgba(255,250,220,0.95)');
  ctx.globalAlpha = thin;
  ctx.fillStyle = beam;
  for (const [w, glow] of [
    [34, 0.3],
    [22, 0.45],
    [10, 1],
  ]) {
    ctx.globalAlpha = thin * glow;
    voidSpike(c.x, c.y + 10 * ZS, -Math.PI / 2, 0, 290 * ZS, w * ZS * thin, /** @type {any} */ (beam));
  }
  // the dark bubble, swelling and then only a shell
  const fill = ctx.createRadialGradient(c.x, c.y, R * 0.2, c.x, c.y, Math.max(1, R));
  fill.addColorStop(0, VOID.deep);
  fill.addColorStop(0.7, VOID.mid);
  fill.addColorStop(1, VOID.rim);
  ctx.globalAlpha = thin * 0.85;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, R, R * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1 - k;
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = 6 * ZS * (1 - k);
  ctx.stroke();
  ctx.restore();
  drawVoidBurst(c.x, c.y, k, 105, 21);
  drawVoidArcs(c.x, c.y, R * 0.8, 1 - k);
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const a = voidNoise(i, 31) * Math.PI * 2,
      out = (40 + 75 * voidNoise(i, 32)) * k * ZS,
      up = 4 * k * (1 - k) * (35 + 75 * voidNoise(i, 33)) * ZS;
    ctx.globalAlpha = Math.min(1, (1 - k) * 5);
    voidRock(
      c.x + Math.cos(a) * out,
      c.y + 16 * ZS * k + Math.sin(a) * out * 0.5 - up,
      3 + 6 * voidNoise(i, 34),
      t * (7 + i),
      i
    );
  }
  ctx.restore();
}
/** The crater under that blast. */
function drawVoidCrater(S) {
  if (!S.end) return;
  const fade = clamp(VOID.scar - (time - S.at), 0, 1),
    k = (time - S.end) / VOID.end,
    heat = clamp(1 - k * 0.6, 0, 1),
    ring = (r, seed) =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2,
          q = r * (0.78 + 0.4 * voidNoise(i, seed));
        return scarAt(S, S.len + 0.4 + Math.cos(a) * q, Math.sin(a) * q);
      });
  ctx.save();
  ctx.globalAlpha = fade;
  voidShape(ring(1.05, 41), '#2b2119', '#120c08', 2);
  voidShape(ring(0.82, 41), '#0c0412');
  ctx.globalAlpha = fade * heat;
  voidShape(ring(0.6, 42), VOID.mid);
  voidShape(ring(0.3, 43), DIVINE.pale);
  ctx.restore();
  const x = S.x + S.dx * (S.len + 0.4),
    y = S.y + S.dy * (S.len + 0.4);
  voidRing(x, y, S.z, 0.3 + 3.1 * Math.sqrt(clamp(k, 0, 1)), 7 * (1 - k) + 0.5, DIVINE.gold, 1 - k);
  voidRing(x, y, S.z, 0.2 + 2.2 * Math.sqrt(clamp(k, 0, 1)), 4 * (1 - k) + 0.5, VOID.rim, 1 - k);
}
/** The front of a dash: a much bigger sphere, the air folding round it, and light torn off it in long streaks. */
function drawVoidComet(x, y, back) {
  const c = Math.cos(back),
    s = Math.sin(back),
    r = VOID.r[1] * 1.55 * ZS;
  drawGlow(x, y, r * 5, GLOW_GOLD, 0.5);
  ctx.save();
  ctx.lineCap = 'round';
  // streaks
  for (let i = 0; i < 20; i++) {
    const t = Math.floor(time * 24 + voidNoise(i, 1)),
      o = (voidNoise(i, t) - 0.5) * 2,
      from = r * (0.4 + voidNoise(i, t + 1)),
      long = (45 + 90 * voidNoise(i, t + 2)) * (1 - 0.5 * Math.abs(o)) * ZS,
      px = x - s * o * r * 1.9 + c * from,
      py = y + c * o * r * 1.9 + s * from;
    voidSpike(px, py, back, 0, long, 3.4 * ZS, i % 3 ? DIVINE.gold : VOID.rim);
    voidSpike(px, py, back, 0, long * 0.6, 1.3 * ZS, VOID.white);
  }
  // bow waves, one behind another
  for (let i = 2; i >= 0; i--) {
    const flick = 1 + 0.07 * Math.sin(time * 40 + i * 2),
      q = r * (1.55 + i * 0.5) * flick,
      a = back + Math.PI,
      half = 1.25 - i * 0.16;
    ctx.globalAlpha = 1 - i * 0.27;
    ctx.beginPath();
    ctx.arc(x, y, q, a - half, a + half);
    ctx.arc(x + c * q * 0.3, y + s * q * 0.3, q * 1.02, a + half * 0.86, a - half * 0.86, true);
    ctx.closePath();
    ctx.fillStyle = [VOID.white, DIVINE.gold, VOID.rim][i];
    ctx.fill();
  }
  ctx.restore();
  drawVoidSphere(x, y, 1, back, 1.55);
  drawVoidArcs(x, y, r, 1);
}
/** Under everyone: the pool she stands in, and the ground a dash tore up. */
function drawVoidGround() {
  trackVoid();
  for (const S of voidScars) {
    drawVoidGash(S);
    drawVoidCrater(S);
    const k = (time - S.at) / 0.5;
    voidRing(S.x, S.y, S.z, 0.3 + 2.4 * Math.sqrt(k), 6 * (1 - k), DIVINE.gold, 1 - k);
    voidRing(S.x, S.y, S.z, 0.2 + 1.5 * Math.sqrt(k), 4 * (1 - k), VOID.rim, 1 - k);
    // the side further from the eye goes under everyone, the nearer one over them
    drawVoidEruption(S, S.dx - S.dy > 0 ? -1 : 1);
  }
  for (const m of party) {
    const w = m.hp > 0 ? voidWound(m) : null;
    if (w === null || m.voidDash) continue;
    drawVoidPool(m, w);
    drawVoidShards(m, w, false);
  }
}
/** Over the world: the near side of what a dash broke, and its blasts. */
function drawVoidBreak() {
  for (const S of voidScars) {
    drawVoidEruption(S, S.dx - S.dy > 0 ? 1 : -1);
    const k = (time - S.at) / 0.3,
      c = scarAt(S, 0, 0, 20);
    if (k < 1) drawVoidBurst(c.x, c.y, k, 70, 20);
    for (const h of S.hits) {
      const q = (time - h.at) / 0.38,
        p = toScreenZ(h.x, h.y, h.z);
      if (q >= 1) continue;
      drawGlow(p.x, p.y - 20 * ZS, 60 * ZS, GLOW_GOLD, 1 - q);
      drawVoidBurst(p.x, p.y - 20 * ZS, q, 62, Math.floor(h.x * 7));
    }
    drawVoidBlast(S);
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
    const fx = Math.cos(m.face),
      fy = Math.sin(m.face),
      back = Math.atan2(-(fx + fy) * HH, -(fx - fy) * HW);
    return drawVoidComet(x - Math.cos(back) * 8 * ZS, y - Math.sin(back) * 8 * ZS, back);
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
