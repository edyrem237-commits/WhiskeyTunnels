// The picture of the Nun's Angel Summon (js/63-smite.js): a tall knight in full plate and a closed helm, with wings, a
// halo and a glaive. It looks like nobody in the party: it has its own drawing, not their dolls. It is painted
// on a canvas of its own and laid over the world in one go, so it can be seen through as one figure.
const ANGEL = {
  h: 46, // chest height the arms are measured from
  size: 1.12,
  grip: 0.66, // hand height, as a share of h
  pole: 0.95, // tiles of pole ahead of the grip, and behind it
  butt: 0.75,
  blade: 0.95,
  swing: 0.2, // seconds the sweep takes
  from: -2.1, // where the glaive starts and ends, from the way it faces
  to: 1.6,
  windup: 1.6, // tiles before the end of the walk where it draws back
  pad: [165, 210, 95], // room round the feet on its canvas: to a side, up, down
};
/** Plate of gold light, from where it shines to the lines between the pieces. */
const PLATE = { lit: '#fff0b8', mid: '#eec260', dim: '#bd862a', deep: '#754810', edge: '#4a2b08' };
let angelSheet = null;
/** Where the glaive points (a, along the ground; up, off it) and how far into the sweep it is. */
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
/** A filled, outlined shape through the points [x, y], in the angel's own units (up is negative). */
function plate(pts, fill, line = 1.4) {
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!line) return;
  ctx.lineWidth = line;
  ctx.strokeStyle = PLATE.edge;
  ctx.stroke();
}
/** Wide wings of long feathers from high on the back, lifting as it strikes. */
function drawAngelWings(lift, look) {
  const top = look >= 3,
    mid = look >= 2,
    beat = Math.sin(time * 7) * 0.06,
    rows = top ? 3 : mid ? 2 : 2;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * (top ? 6 : 5), -43);
    ctx.scale(side, 1);
    ctx.globalAlpha = top ? 0.58 : 0.5;
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < (top ? 8 : 7) - row; i++) {
        const L =
          (row ? (top ? 30 : mid ? 26 : 24) : top ? 64 : mid ? 56 : 48) -
          i * (row ? (top ? 2.2 : mid ? 2 : 2) : top ? 4.2 : mid ? 3.8 : 4.6);
        ctx.save();
        ctx.translate(i * 0.9, i * 2);
        ctx.rotate(-0.92 - lift * 0.3 + beat + i * (0.27 - beat * 0.4));
        ctx.beginPath();
        ctx.moveTo(0, -2.5);
        ctx.quadraticCurveTo(L * 0.6, -7.5, L, -1);
        ctx.quadraticCurveTo(L * 0.62, 5, 0, 3);
        ctx.fillStyle = row ? PLATE.lit : PLATE.mid;
        ctx.fill();
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = PLATE.dim;
        ctx.stroke();
        ctx.restore();
      }
    ctx.restore();
  }
}
/** The long cloak behind it, split and swaying. */
function drawAngelCloak(sway) {
  plate([[-13, -44], [13, -44], [15 + sway, -8], [11 + sway, -2], [6 + sway, -9], [sway, -3], [-6 + sway, -9], [-11 + sway, -2], [-15 + sway, -8]], '#9a641a'); // prettier-ignore
  plate(
    [
      [-4, -40],
      [0, -10],
      [4, -40],
    ],
    PLATE.deep,
    0
  );
}
/** Legs, faulds, cuirass, pauldrons and the great helm. look: -1 or 1 to the side it faces; away: its back is to us. */
function drawAngelArmor(look, away, stride) {
  for (const side of [-1, 1]) {
    const x = side * 6.5,
      lift = Math.max(0, side * stride) * 3;
    // sabaton, greave, knee cop and cuisse
    plate(
      [
        [x - 4.5, -lift],
        [x - 3.5, -5 - lift],
        [x + 3.5, -5 - lift],
        [x + 4.5 + look * 2.5, -lift],
      ],
      PLATE.mid
    );
    plate(
      [
        [x - 3.5, -4 - lift],
        [x - 4, -14 - lift],
        [x + 4, -14 - lift],
        [x + 3.5, -4 - lift],
      ],
      PLATE.lit
    );
    plate(
      [
        [x - 3.8, -15 - lift],
        [x - 3.2, -23],
        [x + 3.2, -23],
        [x + 3.8, -15 - lift],
      ],
      PLATE.mid
    );
    plate(
      [
        [x - 5, -14.5 - lift],
        [x, -18.5 - lift],
        [x + 5, -14.5 - lift],
        [x, -11.5 - lift],
      ],
      PLATE.lit,
      1.1
    );
  }
  // mail and the faulds over it: three lames flaring to the thighs
  for (let i = 2; i >= 0; i--) {
    const y = -29 + i * 3.6,
      w = 9 + i * 2.2;
    plate(
      [
        [-w, y],
        [w, y],
        [w + 2, y + 4.6],
        [0, y + 6],
        [-w - 2, y + 4.6],
      ],
      i % 2 ? PLATE.mid : PLATE.lit,
      1.1
    );
  }
  // cuirass: broad at the shoulder, pinched at the belt, with a ridge down it
  plate(
    [
      [-13, -45],
      [-14, -38],
      [-8.5, -28],
      [8.5, -28],
      [14, -38],
      [13, -45],
      [6, -48],
      [-6, -48],
    ],
    PLATE.lit
  );
  plate(
    [
      [look * 1.5, -47],
      [look * 13, -43],
      [look * 13, -38],
      [look * 8, -29],
      [look * 1.5, -29],
    ],
    PLATE.mid,
    0
  );
  plate(
    [
      [-9, -31],
      [9, -31],
      [9.5, -27],
      [-9.5, -27],
    ],
    PLATE.dim,
    1.1
  );
  if (away) {
    plate(
      [
        [-1.2, -46],
        [1.2, -46],
        [1.2, -31],
        [-1.2, -31],
      ],
      PLATE.dim,
      0
    );
  } else {
    // a sunburst cross on the breast and a tabard from the belt
    plate([[-1.4, -44], [1.4, -44], [1.4, -41], [5, -41], [5, -38.2], [1.4, -38.2], [1.4, -32], [-1.4, -32], [-1.4, -38.2], [-5, -38.2], [-5, -41], [-1.4, -41]], PLATE.deep, 0); // prettier-ignore
    plate(
      [
        [-5, -28],
        [5, -28],
        [6, -12],
        [0, -8],
        [-6, -12],
      ],
      PLATE.mid
    );
    plate(
      [
        [-1, -25],
        [1, -25],
        [1, -13],
        [-1, -13],
      ],
      PLATE.deep,
      0
    );
  }
  // gorget, then pauldrons of three plates that stand well out past the body
  plate(
    [
      [-8, -49],
      [8, -49],
      [6.5, -44],
      [-6.5, -44],
    ],
    PLATE.mid
  );
  for (const side of [-1, 1])
    for (let i = 2; i >= 0; i--) {
      const x = side * (13.5 + i * 1.7),
        y = -45 + i * 4;
      plate([[x - side * 8, y - 1], [x - side * 3, y - 6 + i], [x + side * 4, y - 4], [x + side * 6, y + 2], [x - side * 5, y + 3]], i % 2 ? PLATE.mid : PLATE.lit, 1.2); // prettier-ignore
    }
  for (const side of [-1, 1])
    plate(
      [
        [side * 14, -50],
        [side * 22, -57],
        [side * 19, -47],
      ],
      PLATE.mid,
      1.1
    );
  // great helm: flat crown, a visor slit with a light in it, breath holes, and a crest
  plate(
    [
      [-2, -64],
      [0, -73],
      [3.5 - look * 3, -70],
      [2, -63],
    ],
    PLATE.mid
  );
  plate([[-7.5, -62], [-5, -65.5], [5, -65.5], [7.5, -62], [7, -51], [3.5, -47.5], [-3.5, -47.5], [-7, -51]], PLATE.lit); // prettier-ignore
  plate([[look * 2, -65], [look * 5, -65], [look * 7.5, -62], [look * 7, -51], [look * 3.5, -48], [look * 2, -48]], PLATE.mid, 0); // prettier-ignore
  if (away)
    return plate(
      [
        [-0.8, -65],
        [0.8, -65],
        [0.8, -49],
        [-0.8, -49],
      ],
      PLATE.dim,
      0
    );
  const x = look * 1.8;
  plate(
    [
      [x - 6, -59.4],
      [x + 6, -59.4],
      [x + 5.6, -56.8],
      [x - 5.6, -56.8],
    ],
    PLATE.edge,
    0
  );
  plate(
    [
      [x - 1, -57],
      [x + 1, -57],
      [x + 1, -49],
      [x - 1, -49],
    ],
    PLATE.edge,
    0
  );
  for (const dx of [-4, 3]) for (const dy of [-54, -51.5]) plate([[x + dx, dy], [x + dx + 1.4, dy], [x + dx + 1.4, dy + 1.3], [x + dx, dy + 1.3]], PLATE.edge, 0); // prettier-ignore
  ctx.fillStyle = '#ffffff';
  for (const dx of [-4, 2]) ctx.fillRect(x + dx, -58.9, 2, 1.6);
}
/** An armored arm from the shoulder to a gauntlet closed round the pole at (x, y). */
function drawAngelArm(sx, sy, x, y) {
  const ex = (sx + x) / 2 + Math.sign(sx) * 5,
    ey = (sy + y) / 2 + 4;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [w, c] of /** @type {[number, string][]} */ ([
    [7.5, PLATE.edge],
    [5, PLATE.mid],
  ])) {
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.lineTo(x, y);
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.stroke();
  }
  plate(
    [
      [ex - 3.4, ey],
      [ex, ey - 3.4],
      [ex + 3.4, ey],
      [ex, ey + 3.4],
    ],
    PLATE.lit,
    1
  );
  plate(
    [
      [x - 4, y - 3],
      [x + 4, y - 3],
      [x + 4.5, y + 2],
      [x, y + 4.5],
      [x - 4.5, y + 2],
    ],
    PLATE.lit,
    1.2
  );
}
/** The whole figure in its own colours, feet at the angel's spot. */
function drawAngelFigure(A, P, tier) {
  const s = toScreen(A.x, A.y),
    away = Math.cos(P.face) + Math.sin(P.face) < 0,
    look = Math.cos(P.face) - Math.sin(P.face) < 0 ? -1 : 1,
    behindIt = Math.cos(P.a) + Math.sin(P.a) < 0,
    lift = A.sweep < 0 ? 0 : 1,
    stride = A.sweep < 0 ? Math.sin(time * 9) : 0,
    lean = A.sweep < 0 ? 0 : (P.k - 0.5) * 0.16 * look,
    // in the angel's units, so the figure and what it holds line up
    body = draw => {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.scale(ZS, ZS);
      draw();
      ctx.restore();
    },
    torso = draw =>
      body(() => {
        ctx.translate(0, -26);
        ctx.rotate(lean);
        ctx.translate(0, 26);
        draw();
      }),
    arms = () => {
      const near = drawGlaive(A, P),
        far = glaivePoint(A, P.a, P.up, ANGEL.pole * 0.42),
        hands = [near, far].map(p => [(p.x - s.x) / ZS, (p.y - s.y) / ZS]).sort((a, b) => a[0] - b[0]);
      // the hand further left goes to the left shoulder, so the arms never cross
      torso(() => {
        drawAngelArm(-14, -43, hands[0][0], hands[0][1]);
        drawAngelArm(14, -43, hands[1][0], hands[1][1]);
      });
    },
    back = () => torso(() => (drawAngelCloak(A.sweep < 0 ? -look * 3 : look * 2), drawAngelWings(lift, tier)));
  if (!away) back();
  if (behindIt) arms();
  torso(() => drawAngelArmor(look, away, stride));
  if (away) back();
  if (!behindIt) arms();
}
/** The streak the blade leaves: a crescent of light from where it was a moment ago. */
function drawGlaiveStreak(A, P, alpha, look) {
  if (A.sweep < 0 || alpha <= 0) return;
  const top = look >= 3,
    start = P.face + ANGEL.from,
    from = Math.max(start, P.a - (top ? 2.8 : 2.4)),
    n = top ? 18 : 14,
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
  const tier = spellLook(A.by, 'angel_summon'),
    top = tier >= 3,
    s = toScreenZ(A.x, A.y, A.z),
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
    drawAngelFigure(A, P, tier);
  } finally {
    ctx = main;
  }
  // warmer and then thinner toward the feet
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const gold = g.createLinearGradient(0, (up - 70 * ZS) * k, 0, up * k);
  gold.addColorStop(0, 'rgba(255,224,130,0.1)');
  gold.addColorStop(1, 'rgba(255,180,36,0.3)');
  g.fillStyle = gold;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const thin = g.createLinearGradient(0, (up - 16 * ZS) * k, 0, (up + 5 * ZS) * k);
  thin.addColorStop(0, 'rgba(0,0,0,0)');
  thin.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = thin;
  g.fillRect((side - 20 * ZS) * k, (up - 16 * ZS) * k, 40 * ZS * k, 26 * ZS * k);
  g.globalCompositeOperation = 'source-over';

  drawGlow(s.x, s.y - 40 * ZS, (top ? 108 : tier >= 2 ? 96 : 88) * ZS, GLOW_GOLD, (top ? 0.55 : 0.45) * fade);
  groundRing(A.x, A.y, A.z, top ? 0.5 : 0.42, DIVINE.gold, (top ? 0.28 : 0.22) * fade, top ? 1.8 : 1.5);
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
  const bodyA = (top ? 0.98 : tier >= 2 ? 0.92 : 0.86) * Math.max(fade, A.sweep >= 0 ? 0.82 : 0.65);
  stamp(0, 0, bodyA);
  ctx.translate(s.x, s.y - hover);
  ctx.scale(ANGEL.size, ANGEL.size);
  ctx.translate(-feet.x, -feet.y);
  drawGlaiveStreak(A, P, fade, tier);
  // halo
  ctx.globalAlpha = 0.95 * fade;
  ctx.beginPath();
  ctx.ellipse(feet.x, feet.y - 79 * ZS, (top ? 12 : tier >= 2 ? 10 : 9) * ZS, (top ? 4 : 3) * ZS, 0, 0, Math.PI * 2);
  ctx.shadowColor = DIVINE.gold;
  ctx.shadowBlur = (top ? 12 : 8) * ZS;
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = (top ? 2.8 : 2) * ZS;
  ctx.stroke();
  if (top) {
    ctx.globalAlpha = 0.55 * fade;
    ctx.beginPath();
    ctx.ellipse(feet.x, feet.y - 79 * ZS, 7 * ZS, 2.2 * ZS, 0, 0, Math.PI * 2);
    ctx.strokeStyle = DIVINE.gold;
    ctx.lineWidth = 1.4 * ZS;
    ctx.stroke();
  }
  ctx.restore();
}
