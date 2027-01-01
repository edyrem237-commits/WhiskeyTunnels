// The picture of the Nun's Angel Summon (js/63-smite.js): a cleric in plate drawn by the same dolls as the party, with
// wings, a halo and a glaive, turned to golden light on a canvas of its own so it can be seen through as one figure.
const ANGEL = {
  h: 30, // body height the dolls are drawn at, as in drawEnt
  size: 1.22,
  grip: 0.56, // hand height, as a share of h
  pole: 0.85, // tiles of pole ahead of the grip, and behind it
  butt: 0.6,
  blade: 0.85,
  swing: 0.2, // seconds the sweep takes
  from: -2.1, // where the glaive starts and ends, from the way it faces
  to: 1.6,
  windup: 1.6, // tiles before the end of the walk where it draws back
  pad: [150, 175, 95], // room round the feet on its canvas: to a side, up, down
};
let angelDoll = null,
  angelSheet = null;
/** The body every angel borrows: never in the party, never in a fight. */
function angelBody() {
  if (angelDoll) return angelDoll;
  angelDoll = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Male' }, true);
  angelDoll.eq = { ...angelDoll.eq, weapon: null, secondary: null, offhand: null, body: 'knight_mythril_plate' };
  return angelDoll;
}
/** Where the glaive points (a, along the ground; up, off it) and how far into the sweep it is. */
function angelPose(A) {
  const face = Math.atan2(A.dy, A.dx),
    ease = k => 1 - (1 - k) ** 3;
  if (A.sweep >= 0) {
    const k = ease(clamp(A.sweep / ANGEL.swing, 0, 1));
    return { face, a: face + ANGEL.from + (ANGEL.to - ANGEL.from) * k, up: 0.12, k };
  }
  // carried upright across the body, then drawn back for the blow
  const k = A.left < ANGEL.windup ? ease(1 - A.left / ANGEL.windup) : 0;
  return { face, a: face + 1.5 + (ANGEL.from - 1.5) * k, up: 1.3 - 1.18 * k, k: 0 };
}
/** A point of the glaive on screen, `along` tiles from the grip. */
function glaivePoint(A, a, up, along) {
  const r = 0.26 + 0.22 * Math.sin(up) + along * Math.cos(up),
    p = toScreen(A.x + Math.cos(a) * r, A.y + Math.sin(a) * r);
  p.y -= ANGEL.h * ANGEL.grip * ZS + along * Math.sin(up) * HW;
  return p;
}
function drawGlaive(A, P) {
  const g = glaivePoint(A, P.a, P.up, 0),
    butt = glaivePoint(A, P.a, P.up, -ANGEL.butt),
    neck = glaivePoint(A, P.a, P.up, ANGEL.pole),
    tip = glaivePoint(A, P.a, P.up, ANGEL.pole + ANGEL.blade),
    len = Math.hypot(tip.x - neck.x, tip.y - neck.y),
    line = (w, c) => {
      ctx.beginPath();
      ctx.moveTo(butt.x, butt.y);
      ctx.lineTo(neck.x, neck.y);
      ctx.lineWidth = w * ZS;
      ctx.strokeStyle = c;
      ctx.stroke();
    };
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  line(5, '#4a2c0c');
  line(2.6, '#d9a441');
  ctx.translate(neck.x, neck.y);
  ctx.rotate(Math.atan2(tip.y - neck.y, tip.x - neck.x));
  const w = ZS;
  // one curved edge that leads the sweep, a hook on the back and a collar where it meets the pole
  ctx.beginPath();
  ctx.moveTo(-2 * w, -2.5 * w);
  ctx.lineTo(len * 0.22, -4 * w);
  ctx.lineTo(len * 0.3, -8 * w);
  ctx.lineTo(len * 0.46, -4 * w);
  ctx.quadraticCurveTo(len * 0.8, -3.5 * w, len, -6 * w);
  ctx.quadraticCurveTo(len * 0.85, 5 * w, len * 0.45, 6 * w);
  ctx.quadraticCurveTo(len * 0.15, 6 * w, -2 * w, 2.5 * w);
  ctx.closePath();
  ctx.fillStyle = '#fff6d0';
  ctx.fill();
  ctx.lineWidth = 1.6 * w;
  ctx.strokeStyle = '#4a2c0c';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(len * 0.1, 1.5 * w);
  ctx.quadraticCurveTo(len * 0.6, 3.5 * w, len * 0.93, -3.5 * w);
  ctx.lineWidth = 1.3 * w;
  ctx.strokeStyle = '#c98f2e';
  ctx.stroke();
  ctx.fillStyle = '#c98f2e';
  ctx.fillRect(-5 * w, -3.2 * w, 5 * w, 6.4 * w);
  ctx.restore();
  return g;
}
/** Two wings of long feathers from between the shoulders, lifting as it strikes. */
function drawAngelWings(x, y, back, lift) {
  const beat = Math.sin(time * 7) * 0.07;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x + side * 3 * ZS, y);
    ctx.scale(side * ZS, ZS);
    ctx.globalAlpha = 0.72;
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 6 - row; i++) {
        const L = (row ? 20 : 39) - i * (row ? 1.8 : 4.2);
        ctx.save();
        ctx.translate(i * 0.8, i * 1.8);
        ctx.rotate(-0.95 - lift * 0.3 + beat + i * (0.29 - beat * 0.4));
        ctx.beginPath();
        ctx.moveTo(0, -2);
        ctx.quadraticCurveTo(L * 0.6, -6.5, L, -1);
        ctx.quadraticCurveTo(L * 0.62, 4.5, 0, 2.5);
        ctx.closePath();
        ctx.fillStyle = row ? '#fff6d8' : back ? '#f7e3a4' : '#eccf86';
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = '#8a5a1c';
        ctx.stroke();
        ctx.restore();
      }
    ctx.restore();
  }
}
/** The whole figure in its own colours, feet at the angel's spot. */
function drawAngelFigure(A, P) {
  const o = angelBody(),
    h = ANGEL.h * ZS,
    s = toScreen(A.x, A.y),
    twist = A.sweep < 0 ? 0 : (P.k - 0.5) * 0.7,
    away = Math.cos(P.face) + Math.sin(P.face) < 0,
    behindIt = Math.cos(P.a) + Math.sin(P.a) < 0,
    lift = A.sweep < 0 ? 0 : 1,
    arms = () => {
      const near = drawGlaive(A, P),
        far = glaivePoint(A, P.a, P.up, ANGEL.pole * 0.42);
      Dolls.hand(o, near, 1);
      Dolls.hand(o, far, -1);
    };
  Object.assign(o, { x: A.x, y: A.y, z: 0, face: P.face + twist, hp: o.maxhp, hurtT: 0, flash: 0, bob: 0 });
  Dolls.prepare(o);
  if (!away) drawAngelWings(s.x, s.y - h * 0.98, false, lift);
  if (behindIt) arms();
  Dolls.body(o, h);
  if (away) drawAngelWings(s.x, s.y - h * 0.98, true, lift);
  if (!behindIt) arms();
}
/** The streak the blade leaves: a crescent of light from where it was a moment ago. */
function drawGlaiveStreak(A, P, alpha) {
  if (A.sweep < 0 || alpha <= 0) return;
  const start = P.face + ANGEL.from,
    from = Math.max(start, P.a - 2.4),
    n = 14,
    at = (i, along) => glaivePoint(A, from + ((P.a - from) * i) / n, P.up, along);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const k = (i + 1) / n,
      inner = ANGEL.pole + ANGEL.blade * (0.75 - 0.75 * k),
      [a, b, c, d] = [at(i, ANGEL.pole + ANGEL.blade), at(i + 1, ANGEL.pole + ANGEL.blade), at(i + 1, inner), at(i, inner)]; // prettier-ignore
    ctx.globalAlpha = alpha * k * k * 0.8;
    ctx.fillStyle = k > 0.7 ? DIVINE.pale : DIVINE.gold;
    ctx.beginPath();
    for (const p of [a, b, c, d]) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
function drawAngel(A) {
  const s = toScreenZ(A.x, A.y, A.z),
    P = angelPose(A),
    walked = SP.angel_summon.distance - A.left,
    fade = A.sweep < 0 ? clamp(walked / 0.7, 0, 1) : 1 - clamp((A.sweep - 0.27) / (SP.angel_summon.fade - 0.27), 0, 1),
    hover = (4 + Math.sin(time * 6) * 1.5) * ZS,
    [side, up, down] = ANGEL.pad.map(v => v * ZS),
    m = ctx.getTransform(),
    k = Math.hypot(m.a, m.b) * ANGEL.size,
    w = Math.ceil(side * 2 * k),
    h = Math.ceil((up + down) * k),
    feet = toScreen(A.x, A.y);
  angelSheet = angelSheet || document.createElement('canvas');
  if (angelSheet.width < w || angelSheet.height < h) {
    angelSheet.width = Math.max(angelSheet.width, w);
    angelSheet.height = Math.max(angelSheet.height, h);
  }
  const main = ctx,
    g = angelSheet.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, angelSheet.width, angelSheet.height);
  g.setTransform(k, 0, 0, k, (side - feet.x) * k, (up - feet.y) * k);
  ctx = g;
  try {
    drawAngelFigure(A, P);
  } finally {
    ctx = main;
  }
  // to gold: the lines and folds stay, the colours go, and it thins out toward the feet
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const gold = g.createLinearGradient(0, (up - 60 * ZS) * k, 0, up * k);
  gold.addColorStop(0, 'rgba(255,232,150,0.42)');
  gold.addColorStop(1, 'rgba(255,190,50,0.6)');
  g.fillStyle = gold;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const thin = g.createLinearGradient(0, (up - 16 * ZS) * k, 0, (up + 5 * ZS) * k);
  thin.addColorStop(0, 'rgba(0,0,0,0)');
  thin.addColorStop(1, 'rgba(0,0,0,0.75)');
  g.fillStyle = thin;
  g.fillRect((side - 20 * ZS) * k, (up - 16 * ZS) * k, 40 * ZS * k, 26 * ZS * k);
  g.globalCompositeOperation = 'source-over';

  drawGlow(s.x, s.y - 30 * ZS, 74 * ZS, GLOW_GOLD, 0.45 * fade);
  groundRing(A.x, A.y, A.z, 0.42, DIVINE.gold, 0.22 * fade, 1.5);
  const stamp = (dx, dy, alpha) => {
    ctx.globalAlpha = alpha * fade;
    ctx.drawImage(angelSheet, 0, 0, w, h, s.x + dx - side * ANGEL.size, s.y + dy - hover - up * ANGEL.size, side * 2 * ANGEL.size, (up + down) * ANGEL.size); // prettier-ignore
  };
  ctx.save();
  // the light it leaves behind on its way
  if (A.sweep < 0)
    for (const back of [0.7, 0.35]) {
      const q = toScreenZ(A.x - A.dx * back, A.y - A.dy * back, A.z);
      stamp(q.x - s.x, q.y - s.y, 0.2);
    }
  stamp(0, 0, 0.84);
  ctx.translate(s.x, s.y - hover);
  ctx.scale(ANGEL.size, ANGEL.size);
  ctx.translate(-feet.x, -feet.y);
  drawGlaiveStreak(A, P, fade);
  // halo
  ctx.globalAlpha = 0.95 * fade;
  ctx.beginPath();
  ctx.ellipse(feet.x, feet.y - 59 * ZS, 8.5 * ZS, 3 * ZS, 0, 0, Math.PI * 2);
  ctx.shadowColor = DIVINE.gold;
  ctx.shadowBlur = 8 * ZS;
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = 2 * ZS;
  ctx.stroke();
  ctx.restore();
}
