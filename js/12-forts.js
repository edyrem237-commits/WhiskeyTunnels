// How fortifications look: timber stakes and planks, with iron bands and tips once iron is added (rules: js/06-build.js).
// `tier` is the party's power tier (js/54-wavetiers.js): in the second the timber stands on a stone course, in the third
// walls, gateposts and barricades are cut stone set with steel.
// Every look is drawn once with bake() and stamped, so a long wall costs one image per piece.
const TIMBER = ['#8a6238', '#7c5630', '#946c40', '#6f4c2a'],
  TIMBER_LINE = '#20150c',
  TIMBER_CUT = '#c79d62',
  FORT_STEEL = '#9aa6b2',
  FORT_IRON = '#4b525b',
  FORT_STONE = ['#8d8f8c', '#7d807f', '#989a94', '#737775'];
/** Drawing inside a baked piece: the tile runs from (0, 0) to (1, 1), z in px. A hit lights it up. */
function fortBrush(seed, flash) {
  const at = (x, y, z = 0) => up(toScreen(x, y), z),
    c = col => (flash && col[0] === '#' ? shade(col, 1.4) : col),
    rand = k => hash2D(k, seed, 311);
  const face = (pts, fill, line = TIMBER_LINE) => {
    ctx.lineWidth = 1.2;
    poly(pts, c(fill), line);
  };
  /** An upright round log at (x, y), w px wide, sharpened when tip > 0. */
  const log = (x, y, w, z, h, tone, tip = 0, capped = false) => {
    const p = at(x, y, z),
      l = p.x - w / 2,
      r = p.x + w / 2,
      t = p.y - h;
    const g = ctx.createLinearGradient(l, 0, r, 0);
    g.addColorStop(0, c(shade(tone, 0.55)));
    g.addColorStop(0.45, c(shade(tone, 1.18)));
    g.addColorStop(1, c(shade(tone, 0.78)));
    ctx.fillStyle = g;
    ctx.strokeStyle = TIMBER_LINE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(l, t);
    if (tip) ctx.lineTo(p.x, t - tip);
    else ctx.quadraticCurveTo(p.x, t - w * 0.45, r, t);
    ctx.lineTo(r, t);
    ctx.lineTo(r, p.y);
    ctx.quadraticCurveTo(p.x, p.y + w * 0.5, l, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (tip)
      face(
        [
          { x: l, y: t },
          { x: p.x, y: t - tip },
          { x: r, y: t },
          { x: p.x, y: t + w * 0.35 },
        ],
        capped ? FORT_STEEL : TIMBER_CUT
      );
  };
  /** A beam between two points in the picture. */
  const beam = (a, b, w, col, line = TIMBER_LINE) => {
    ctx.lineCap = 'round';
    for (const [lw, s] of [
      [w + 2.4, line],
      [w, c(col)],
    ]) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = s;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  };
  const dot = (p, r, col) => {
    ctx.fillStyle = c(col);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, 7);
    ctx.fill();
  };
  return { at, c, rand, face, log, beam, dot };
}
/** Points along the arms of a joining piece, back to front, so that neighbours carry the row on without a seam. */
function armPoints(arms, gap) {
  const out = [];
  if (arms.length !== 2 || arms[0][0] + arms[1][0] || arms[0][1] + arms[1][1]) out.push({ x: 0.5, y: 0.5 });
  for (const [dx, dy] of arms) {
    const n = Math.max(1, Math.round(Math.hypot(dx, dy) / 2 / gap));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n / 2;
      out.push({ x: 0.5 + dx * t, y: 0.5 + dy * t });
    }
  }
  return out.sort((a, b) => a.x + a.y - b.x - b.y);
}
/** Courses of cut stone along the arms, h px high. Worn ones have lost blocks off the top. */
function paintStones(B, arms, h, worn, thick = 0.17) {
  const rows = Math.max(1, Math.round(h / 9)),
    tall = h / rows,
    runs = arms.length ? arms : [[0, 0]];
  // the arms behind the middle first, then the middle's own block, then those in front
  const order = runs.slice().sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  const block = (x, y, dx, dy, half, k, r) => {
    const len = Math.hypot(dx, dy) || 1,
      ux = dx / len,
      uy = dy / len,
      col = FORT_STONE[Math.floor(B.rand(k * 7 + r * 13) * 4)],
      P = (u, v, z) => B.at(x + ux * u - uy * v, y + uy * u + ux * v, z),
      z0 = r * tall,
      z1 = z0 + tall - 0.6;
    const corners = [
      [-half, -thick],
      [half, -thick],
      [half, thick],
      [-half, thick],
    ];
    // the two sides that face the camera, then the top
    corners.forEach(([u, v], i) => {
      const [p, q] = corners[(i + 1) % 4],
        nx = ux * (q - v) + uy * (p - u),
        ny = uy * (q - v) - ux * (p - u);
      if (nx + ny > 0.001)
        B.face([P(u, v, z0), P(p, q, z0), P(p, q, z1), P(u, v, z1)], shade(col, nx > ny ? 0.92 : 0.7), '#2b2d2c');
    });
    B.face(
      corners.map(([u, v]) => P(u, v, z1)),
      shade(col, 1.2),
      '#2b2d2c'
    );
  };
  for (let r = 0; r < rows; r++) {
    const gone = k => worn > 0 && r >= rows - worn && B.rand(k * 5 + r + 70) < 0.3 + worn * 0.15;
    const arm = ([dx, dy], a) => {
      const len = Math.hypot(dx, dy) / 2;
      if (!len) return;
      const n = 2,
        far = dx + dy > 0 || (dx + dy === 0 && dx > 0);
      for (let i = 0; i < n; i++) {
        const j = far ? i : n - 1 - i,
          t = (j + 0.5) / n / 2;
        if (!gone(a * 3 + j)) block(0.5 + dx * t, 0.5 + dy * t, dx, dy, len / n / 2, a * 3 + j, r);
      }
    };
    order.forEach((d, a) => d[0] + d[1] < 0 && arm(d, a));
    if (arms.length !== 2 || arms[0][0] + arms[1][0] || arms[0][1] + arms[1][1])
      if (!gone(20)) block(0.5, 0.5, 1, 0, thick * 1.15, 20, r);
    order.forEach((d, a) => d[0] + d[1] >= 0 && arm(d, a));
  }
}
/** Steel spikes along the top of a stone piece. */
function paintSpearheads(B, arms, z, worn, size) {
  armPoints(arms, 0.25).forEach((p, k) => {
    if (worn && B.rand(k + 40) < worn * 0.28) return;
    const q = B.at(p.x, p.y, z);
    B.beam({ x: q.x, y: q.y + 2 }, { x: q.x, y: q.y - size * 0.5 }, 2.6, FORT_IRON);
    B.face(
      [
        { x: q.x - 3.6, y: q.y - size * 0.45 },
        { x: q.x, y: q.y - size * 1.25 },
        { x: q.x + 3.6, y: q.y - size * 0.45 },
        { x: q.x, y: q.y - size * 0.2 },
      ],
      '#d3dbe3'
    );
  });
}
/** worn: 0 whole, 1 cracked, 2 broken stakes, 3 nearly gone. */
function paintWall(B, arms, iron, worn, h, tier) {
  if (tier > 2) {
    paintStones(B, arms, h * 0.86, worn);
    if (iron)
      for (const [dx, dy] of arms) {
        // a steel strap down the side that faces the camera
        const s = (dx > dy ? 0.18 : -0.18) / Math.hypot(dx, dy),
          x = 0.5 + dx * 0.25 - dy * s,
          y = 0.5 + dy * 0.25 + dx * s;
        B.beam(B.at(x, y, h * 0.1), B.at(x, y, h * 0.76), 4, FORT_STEEL);
        for (const z of [0.2, 0.43, 0.66]) B.dot(B.at(x, y, h * z), 1.2, FORT_IRON);
      }
    return paintSpearheads(B, arms, h * 0.86, worn, iron ? 17 : 13);
  }
  const foot = tier > 1 ? h * 0.36 : 0,
    pts = armPoints(arms, 0.125);
  if (foot) paintStones(B, arms, foot, 0, 0.19);
  pts.forEach((p, k) => {
    const hurt = worn > 0 && B.rand(k + 40) < worn * 0.24,
      cut = hurt && worn > 1 ? 0.35 + 0.4 * B.rand(k + 60) : 1,
      tall = (h - 9 - foot * 0.8 + 5 * B.rand(k)) * cut;
    B.log(p.x, p.y, 11.5, foot, tall, TIMBER[Math.floor(B.rand(k + 9) * 4)], cut < 1 ? 4 : 9, iron && cut === 1);
    if (hurt) {
      const q = B.at(p.x, p.y, foot + tall * 0.75);
      ctx.strokeStyle = TIMBER_LINE;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(q.x - 3, q.y - 6);
      ctx.lineTo(q.x + 2, q.y);
      ctx.lineTo(q.x - 2, q.y + 5);
      ctx.lineTo(q.x + 3, q.y + 13);
      ctx.stroke();
    }
  });
  // two rails tie the stakes together; iron bands take their place
  for (const [dx, dy] of arms)
    for (const z of foot ? [h * 0.58, h * 0.84] : [h * 0.26, h * 0.68]) {
      if (worn > 2 && z > h / 2) continue;
      const a = B.at(0.54, 0.54, z),
        b = B.at(0.54 + dx / 2, 0.54 + dy / 2, z);
      B.beam(a, b, iron ? 5 : 3.6, iron ? FORT_IRON : '#a77b48');
      if (iron)
        for (const t of [0.25, 0.75]) B.dot({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, 1.5, FORT_STEEL);
    }
}
/** A gate hangs between the two ends of its longest straight run. */
function gateEnds(arms) {
  const a = arms.find(([x, y]) => arms.some(([u, v]) => u === -x && v === -y)) || arms[0];
  const back = a[0] + a[1] < 0 || (a[0] + a[1] === 0 && a[0] < 0) ? a : [-a[0], -a[1]];
  return [
    { x: 0.5 + back[0] * 0.44, y: 0.5 + back[1] * 0.44 },
    { x: 0.5 - back[0] * 0.44, y: 0.5 - back[1] * 0.44 },
  ];
}
function paintGate(B, arms, iron, worn, h, open, tier) {
  const [a, b] = gateEnds(arms),
    dx = b.x - a.x,
    dy = b.y - a.y,
    top = h * 0.8;
  const leaf = (p, q) => {
    const n = 5;
    for (let k = 0; k < n; k++) {
      if (worn > 1 && B.rand(k + 5) < (worn - 1) * 0.3) continue;
      const u = { x: p.x + ((q.x - p.x) * k) / n, y: p.y + ((q.y - p.y) * k) / n },
        v = { x: p.x + ((q.x - p.x) * (k + 1)) / n, y: p.y + ((q.y - p.y) * (k + 1)) / n };
      B.face([B.at(u.x, u.y, 3), B.at(v.x, v.y, 3), B.at(v.x, v.y, top), B.at(u.x, u.y, top)], TIMBER[k % 3]);
    }
    for (const z of [h * 0.2, h * 0.62]) B.beam(B.at(p.x, p.y, z), B.at(q.x, q.y, z), 4, iron ? FORT_IRON : '#a77b48');
    if (!iron) B.beam(B.at(p.x, p.y, h * 0.2), B.at(q.x, q.y, h * 0.62), 3, '#a77b48');
  };
  const post = p => {
    if (tier < 2) return B.log(p.x, p.y, 14, 0, h * 1.02, TIMBER[3], 0);
    // a pillar of cut stone, with a steel point on it in the third tier
    B.log(p.x, p.y, 17, 0, h * 1.08, FORT_STONE[1], 0);
    for (const z of [0.27, 0.54, 0.81]) {
      const q = B.at(p.x, p.y, h * z);
      B.beam({ x: q.x - 7, y: q.y + 1 }, { x: q.x + 7, y: q.y + 1 }, 0.8, '#565a58', '#565a58');
    }
    if (tier > 2) B.log(p.x, p.y, 9, h * 1.08, 5, FORT_STEEL, 15, true);
  };
  post(a);
  if (open) {
    // both leaves swung inwards
    for (const p of [a, b]) leaf(p, { x: p.x + dy * 0.45, y: p.y - dx * 0.45 });
  } else {
    leaf(a, b);
    B.dot(B.at(0.56, 0.56, h * 0.4), 3.2, iron ? FORT_STEEL : FORT_IRON);
  }
  post(b);
}
function paintBarricade(B, arms, iron, worn, h, tier) {
  if (tier > 2) {
    paintStones(B, arms, h * 0.9, worn, 0.2);
    return paintSpearheads(B, arms, h * 0.9, worn, iron ? 14 : 11);
  }
  if (tier > 1) paintStones(B, arms, h * 0.55, 0, 0.22);
  const pts = armPoints(arms, 0.25);
  pts.forEach((p, k) => {
    if (worn > 1 && B.rand(k + 3) < (worn - 1) * 0.35) return;
    for (const s of [-1, 1]) {
      const a = B.at(p.x + 0.13 * s, p.y - 0.13 * s, 0),
        b = B.at(p.x - 0.1 * s, p.y + 0.1 * s, h * 1.5);
      B.beam(a, b, 6, TIMBER[(k + (s > 0 ? 1 : 0)) % 4]);
      B.dot(b, 2.6, iron ? FORT_STEEL : TIMBER_CUT);
    }
  });
  for (const [dx, dy] of arms)
    B.beam(B.at(0.52, 0.52, h * 0.72), B.at(0.52 + dx / 2, 0.52 + dy / 2, h * 0.72), 7, iron ? FORT_IRON : TIMBER[2]);
}
function paintSpikes(B, iron, worn, h, tier) {
  h *= 1 + 0.25 * (tier - 1);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const k = j * 3 + i,
        broken = worn > 0 && B.rand(k + 20) < worn * 0.25,
        x = 0.2 + i * 0.3 + (B.rand(k) - 0.5) * 0.1,
        y = 0.2 + j * 0.3 + (B.rand(k + 11) - 0.5) * 0.1,
        p = B.at(x, y),
        lean = (B.rand(k + 30) - 0.5) * 12,
        t = (broken ? 0.35 : 1) * h * (0.9 + 0.4 * B.rand(k + 50));
      ctx.fillStyle = 'rgba(20,14,8,0.45)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 8, 4, 0, 0, 7);
      ctx.fill();
      B.face(
        [
          { x: p.x - 4, y: p.y },
          { x: p.x + lean, y: p.y - t },
          { x: p.x + 4, y: p.y + 1 },
        ],
        tier > 2 ? '#7d8894' : TIMBER[k % 4]
      );
      if (!broken)
        B.face(
          [
            { x: p.x - 1.8 + lean * 0.55, y: p.y - t * 0.55 },
            { x: p.x + lean, y: p.y - t },
            { x: p.x + 1.8 + lean * 0.55, y: p.y - t * 0.55 },
          ],
          iron || tier > 1 ? '#d3dbe3' : TIMBER_CUT
        );
    }
}
/** reach: bits for the sides (west 1, north 2, east 4, south 8) where the deck runs on to meet a wall. */
function paintPlatform(B, iron, worn, h, reach) {
  const x0 = reach & 1 ? -0.3 : 0,
    y0 = reach & 2 ? -0.3 : 0,
    x1 = reach & 4 ? 1.3 : 1,
    y1 = reach & 8 ? 1.3 : 1,
    deck = 6;
  // the dark underneath, then the frame in front of it
  B.face([B.at(0, 1), B.at(1, 1), B.at(1, 1, h), B.at(0, 1, h)], '#2a1d12');
  B.face([B.at(1, 0), B.at(1, 1), B.at(1, 1, h), B.at(1, 0, h)], '#36261a');
  B.beam(B.at(0.06, 1, 4), B.at(0.94, 1, h - 8), 4, TIMBER[1]);
  B.beam(B.at(0.94, 1, 4), B.at(0.06, 1, h - 8), 4, TIMBER[0]);
  B.beam(B.at(1, 0.06, 4), B.at(1, 0.94, h - 8), 4, TIMBER[2]);
  B.beam(B.at(1, 0.94, 4), B.at(1, 0.06, h - 8), 4, TIMBER[0]);
  for (const [x, y] of [
    [0.95, 0.05],
    [0.05, 0.95],
    [0.96, 0.96],
  ])
    B.log(x, y, 9, 0, h - 4, iron ? FORT_IRON : TIMBER[3]);
  // planks
  const n = 5;
  for (let k = 0; k < n; k++) {
    if (worn > 1 && B.rand(k + 70) < (worn - 1) * 0.25) continue;
    const a = y0 + ((y1 - y0) * k) / n,
      b = y0 + ((y1 - y0) * (k + 1)) / n,
      col = TIMBER[Math.floor(B.rand(k) * 4)],
      cut = worn ? B.rand(k + 80) * 0.12 * worn : 0;
    B.face([B.at(x0, a, h), B.at(x1 - cut, a, h), B.at(x1 - cut, b, h), B.at(x0, b, h)], shade(col, 1.22));
    B.face([B.at(x1 - cut, a, h - deck), B.at(x1 - cut, b, h - deck), B.at(x1 - cut, b, h), B.at(x1 - cut, a, h)], shade(col, 0.85)); // prettier-ignore
  }
  B.face([B.at(x0, y1, h - deck), B.at(x1, y1, h - deck), B.at(x1, y1, h), B.at(x0, y1, h)], shade(TIMBER[1], 0.8));
  if (iron) {
    B.beam(B.at(x0, y1, h - deck / 2), B.at(x1, y1, h - deck / 2), 3, FORT_STEEL);
    B.beam(B.at(x1, y0, h - deck / 2), B.at(x1, y1, h - deck / 2), 3, FORT_STEEL);
  }
}
/** Steps rising towards side dir (0 east, 1 west, 2 south, 3 north, as in OX8 and OY8). */
function paintSteps(B, iron, worn, dir) {
  const n = 4,
    treads = [];
  for (let k = 0; k < n; k++) {
    const a = dir === 0 || dir === 2 ? k / n : 1 - (k + 1) / n,
      b = a + 1 / n;
    treads.push({ k, box: dir < 2 ? [a, 0.06, b, 0.94] : [0.06, a, 0.94, b] });
  }
  treads.sort((p, q) => p.box[0] + p.box[1] - q.box[0] - q.box[1]);
  for (const { k, box } of treads) {
    if (worn > 1 && B.rand(k + 90) < (worn - 1) * 0.3) continue;
    const [x0, y0, x1, y1] = box,
      h = Z_PX * (0.2 + 0.2 * k),
      col = TIMBER[k % 4];
    B.face([B.at(x0, y1), B.at(x1, y1), B.at(x1, y1, h), B.at(x0, y1, h)], shade(col, 0.62));
    B.face([B.at(x1, y0), B.at(x1, y1), B.at(x1, y1, h), B.at(x1, y0, h)], shade(col, 0.82));
    B.face([B.at(x0, y0, h), B.at(x1, y0, h), B.at(x1, y1, h), B.at(x0, y1, h)], shade(col, 1.22));
    if (iron) B.beam(B.at(x0, y1, h - 2), B.at(x1, y1, h - 2), 2.4, FORT_STEEL);
  }
}
function paintStand(B, worn) {
  B.beam(B.at(0.15, 0.5, 4), B.at(0.85, 0.5, 4), 9, TIMBER[1]);
  B.beam(B.at(0.5, 0.15, 4), B.at(0.5, 0.85, 4), 9, TIMBER[0]);
  for (const [x, y] of [
    [0.3, 0.3],
    [0.7, 0.3],
    [0.3, 0.7],
    [0.7, 0.7],
  ])
    if (worn < 3 || x === y) B.beam(B.at(x, y, 4), B.at(0.5, 0.5, 20), 5, TIMBER[2]);
  B.log(0.5, 0.5, 10, 8, 14, FORT_IRON);
}
/** The three folding legs of a field turret. */
function paintTripod(B, worn) {
  for (const [x, y] of [
    [0.24, 0.42],
    [0.72, 0.3],
    [0.56, 0.78],
  ]) {
    B.beam(B.at(x, y), B.at(0.5, 0.5, 21), 4.6, worn > 2 ? TIMBER[2] : TIMBER[1]);
    B.dot(B.at(x, y), 2.6, FORT_IRON);
  }
  B.log(0.5, 0.5, 9, 15, 9, FORT_IRON);
}
/** An upright piano with its stool. The keys are on the south side, or on the east side when turned. */
function paintPiano(B, worn, h, east) {
  const P = (x, y, z) => (east ? B.at(y, x, z) : B.at(x, y, z)),
    box = (x0, y0, x1, y1, z0, z1, col) => {
      const front = shade(col, east ? 0.95 : 0.72),
        side = shade(col, east ? 0.72 : 0.95);
      B.face([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], front);
      B.face([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)], side);
      B.face([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(col, 1.3));
    },
    wood = '#6b3f2a',
    keys = h * 0.46;
  box(0.06, 0.22, 0.94, 0.58, 0, h, wood);
  // a panel in the case, cracked open once it is worn
  B.face([P(0.16, 0.58, keys + 7), P(0.84, 0.58, keys + 7), P(0.84, 0.58, h - 5), P(0.16, 0.58, h - 5)], worn > 1 ? '#1d120c' : '#8a5638'); // prettier-ignore
  if (worn > 1) for (const x of [0.3, 0.45, 0.6, 0.75]) B.beam(P(x, 0.58, keys + 8), P(x, 0.58, h - 6), 0.8, '#d8b25a');
  // the shelf with the keys, on two legs
  for (const x of [0.12, 0.88]) B.beam(P(x, 0.76, 0), P(x, 0.76, keys - 3), 3.4, wood);
  box(0.06, 0.58, 0.94, 0.8, keys - 5, keys, wood);
  B.face([P(0.1, 0.62, keys + 1), P(0.9, 0.62, keys + 1), P(0.9, 0.79, keys + 1), P(0.1, 0.79, keys + 1)], '#efe8d6');
  for (let k = 1; k < 14; k++) {
    const x = 0.1 + (0.8 * k) / 14,
      black = k % 7 !== 3 && k % 7 !== 0,
      a = P(x, 0.62, keys + 1),
      b = P(x, black ? 0.71 : 0.79, keys + 1);
    if (worn && B.rand(k + 15) < worn * 0.15) continue;
    ctx.lineWidth = black ? 2.2 : 0.6;
    ctx.strokeStyle = B.c('#1c1512');
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // the stool
  for (const [x, y] of [
    [0.36, 1.12],
    [0.64, 1.12],
    [0.36, 1.36],
    [0.64, 1.36],
  ])
    B.beam(P(x, y, 0), P(x, y, h * 0.24), 2.6, wood);
  box(0.32, 1.08, 0.68, 1.4, h * 0.24, h * 0.24 + 4, '#7d2f35');
}
function paintBrazier(B) {
  for (const [x, y] of [
    [0.32, 0.4],
    [0.66, 0.34],
    [0.52, 0.72],
  ])
    B.beam(B.at(x, y), B.at(0.5, 0.5, 20), 3.4, FORT_IRON);
  const p = B.at(0.5, 0.5, 22);
  ctx.fillStyle = B.c('#34383e');
  ctx.strokeStyle = '#121417';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 17, 7, 0, 0, Math.PI);
  ctx.quadraticCurveTo(p.x - 14, p.y + 16, p.x, p.y + 15);
  ctx.quadraticCurveTo(p.x + 14, p.y + 16, p.x + 17, p.y);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 17, 7, 0, 0, 7);
  ctx.fillStyle = B.c('#8c2f12');
  ctx.fill();
  ctx.stroke();
  for (let k = 0; k < 7; k++)
    B.dot({ x: p.x + (B.rand(k) - 0.5) * 22, y: p.y + (B.rand(k + 9) - 0.5) * 7 }, 2.4, k % 2 ? '#f08a2c' : '#3a1a10');
}
/** Baked picture of a piece as it is now. kindAt: what is on the tiles around it. */
function fortPicture(f, kindAt, open) {
  const d = f.d,
    tx = Math.floor(f.x),
    ty = Math.floor(f.y),
    iron = f.mat === 'iron',
    left = f.built ? f.hp / f.maxhp : 1,
    worn = left > 0.75 ? 0 : left > 0.5 ? 1 : left > 0.25 ? 2 : 3,
    flash = f.flash > 0,
    seed = Math.floor(hash2D(tx, ty, 97) * 3),
    tier = f.look || 1;
  let more = 0;
  if (JOINS.has(f.kind)) for (const [dx, dy] of f.arms) more |= 1 << ((dy + 1) * 3 + dx + 1);
  else if (f.kind === 'platform') {
    const meets = (x, y) => JOINS.has(kindAt(tx + x, ty + y));
    more = (meets(-1, 0) ? 1 : 0) | (meets(0, -1) ? 2 : 0) | (meets(1, 0) ? 4 : 0) | (meets(0, 1) ? 8 : 0);
  } else if (f.kind === 'steps') more = stepsFace(f);
  else if (f.kind === 'piano') more = f.turn ? 0 : 1;
  if (open) more |= 1024;
  return bake(['fort', f.kind, iron, worn, flash, seed, more, tier].join('|'), 136, 170, 68, 100, () => {
    const B = fortBrush(seed, flash),
      h = d.height * ZS;
    if (f.kind === 'wall') paintWall(B, f.arms, iron, worn, h, tier);
    else if (f.kind === 'gate') paintGate(B, f.arms, iron, worn, h, open, tier);
    else if (f.kind === 'barricade') paintBarricade(B, f.arms, iron, worn, h, tier);
    else if (f.kind === 'spikes') paintSpikes(B, iron, worn, h, tier);
    else if (f.kind === 'platform') paintPlatform(B, iron, worn, Z_PX * d.rise, more);
    else if (f.kind === 'steps') paintSteps(B, iron, worn, more);
    else if (f.kind === 'ballista') paintStand(B, worn);
    else if (f.kind === 'turret') paintTripod(B, worn);
    else if (f.kind === 'piano') paintPiano(B, worn, h, !!more);
    else paintBrazier(B);
  });
}
/** The turning bow of a ballista. */
function drawBallistaBow(f, base) {
  const z = base + 26,
    P = (u, v, w = 0) =>
      up(
        toScreen(f.x + Math.cos(f.aim) * u - Math.sin(f.aim) * v, f.y + Math.sin(f.aim) * u + Math.cos(f.aim) * v),
        z + w
      );
  const wound = clamp(1 - f.cd / f.d.reload, 0, 1),
    nock = P(0.2 - 0.4 * wound, 0, 3),
    l = P(0.12, 0.48, 2),
    r = P(0.12, -0.48, 2);
  const line = (pts, w, col) => {
    ctx.lineWidth = w;
    ctx.strokeStyle = col;
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  };
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [w, col] of [
    [9, TIMBER_LINE],
    [6, TIMBER[0]],
  ])
    line([P(-0.5, 0), P(0.5, 0)], Number(w), String(col));
  for (const [w, col] of [
    [7.5, TIMBER_LINE],
    [4.5, FORT_IRON],
  ])
    line([l, P(0.34, 0.2, 2), P(0.38, 0, 2), P(0.34, -0.2, 2), r], Number(w), String(col));
  line([l, nock, r], 1.5, '#e8dcc0');
  if (wound > 0.6) line([nock, P(0.62, 0, 3)], 3, f.d.color);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.lineWidth = 1;
}
function drawBrazierFire(f, base) {
  const p = up(toScreen(f.x, f.y), base + 24);
  for (const [w, h, col] of [
    [11, 26, '#d9481c'],
    [7.5, 18, '#f59a2e'],
    [4, 10, '#ffe08a'],
  ]) {
    const n = Number(w),
      sway = Math.sin(time * 9 + f.x * 5 + n) * 2.5,
      tall = Number(h) * (1 + 0.14 * Math.sin(time * 13 + f.y * 3 + n));
    ctx.fillStyle = String(col);
    ctx.beginPath();
    ctx.moveTo(p.x - n, p.y);
    ctx.quadraticCurveTo(p.x - n, p.y - tall * 0.5, p.x + sway, p.y - tall);
    ctx.quadraticCurveTo(p.x + n, p.y - tall * 0.5, p.x + n, p.y);
    ctx.quadraticCurveTo(p.x, p.y + 4, p.x - n, p.y);
    ctx.fill();
  }
}
function fortOutline(tx, ty, z, col, dash = false) {
  if (dash) ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2;
  poly(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([x, y]) => up(toScreen(tx + x, ty + y), z)),
    null,
    col
  );
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
}
/** A placed piece, a plan, or (ghost: null or why it can't go there) a preview under the cursor. */
function drawFort(f, ghost) {
  if (f.kind === 'barrier') return drawBarrierPiece(f);
  const preview = ghost !== undefined,
    base = fortBase(f) * Z_PX,
    h = (f.d.rise ? Z_PX * f.d.rise : f.d.height * ZS) + 8,
    tx = Math.floor(f.x),
    ty = Math.floor(f.y),
    p = up(toScreen(f.x, f.y), base);
  if (f.flash > 0) f.flash -= 1 / 60;
  if (!preview && f.built && drawSprite('object.build.' + f.kind, f.x, f.y, f.cd, false)) return;
  if (preview || !f.built) fortOutline(tx, ty, base, ghost ? '#e14b4b' : f.workT > time ? '#7ee07e' : UI.paper, true);
  ctx.globalAlpha = ghost ? 0.25 : preview ? 0.7 : f.built ? 1 : 0.3 + (0.5 * f.effort) / f.effortMax;
  const open =
    f.kind === 'gate' && f.built && party.some(m => m.hp > 0 && Math.abs(m.x - f.x) < 1.1 && Math.abs(m.y - f.y) < 1.1);
  const pic = fortPicture(f, kindOnTile, open),
    o = toScreen(tx, ty);
  ctx.drawImage(pic, Math.round(o.x - pic.ox), Math.round(o.y - pic.oy - base));
  if (f.kind === 'ballista' || f.kind === 'turret') drawBallistaBow(f, base);
  else if (f.kind === 'brazier' && f.built) drawBrazierFire(f, base);
  ctx.globalAlpha = 1;
  if (preview) {
    if (f.d.range && !ghost) {
      ctx.lineWidth = 2;
      const ring = [];
      for (let i = 0; i < 32; i++)
        ring.push(
          up(toScreen(f.x + Math.cos((i / 32) * 6.283) * f.d.range, f.y + Math.sin((i / 32) * 6.283) * f.d.range), base)
        );
      poly(ring, null, f.d.color);
      ctx.lineWidth = 1;
    }
    return;
  }
  // work under way, or what is left of it
  const working = f.workT > time,
    job = !f.built ? f.effort / f.effortMax : f.up !== null ? f.up / f.effortMax : -1;
  if (job < 0 ? f.hp >= f.maxhp : !job && !working) return;
  const part = job >= 0 ? job : f.hp / f.maxhp,
    y = p.y - h - 10;
  ctx.fillStyle = '#000';
  ctx.fillRect(p.x - 17, y, 34, 6);
  ctx.fillStyle = working
    ? '#7ee07e'
    : job >= 0
      ? '#9fc3e6'
      : part > 0.5
        ? UI.paper
        : part > 0.25
          ? '#e0a04a'
          : '#e14b4b';
  ctx.fillRect(p.x - 16, y + 1, 32 * clamp(part, 0, 1), 4);
}
/** A tile the player is about to clear. */
function drawUnbuild(t) {
  const f = fortOn(t.x, t.y),
    z = f ? fortBase(f) * Z_PX : surfaceZAt(t.x, t.y) * Z_PX;
  fortOutline(t.x, t.y, z, f ? '#e14b4b' : 'rgba(225,75,75,0.35)', !f);
}
/** Tell the character depth fix-up (js/12-depth.js) what a piece covers. */
function depthFort(f) {
  if (!f.built) return;
  const z = fortBase(f),
    d = f.d;
  tileVol.key = f.x + f.y + 0.3;
  tileVol.z0 = z;
  if (d.floor) {
    if (!d.rise) return;
    tileVol.z1 = z + d.rise;
    tileVol.x0 = Math.floor(f.x);
    tileVol.y0 = Math.floor(f.y);
    tileVol.x1 = tileVol.x0 + 1;
    tileVol.y1 = tileVol.y0 + 1;
    return depthConsider(tileVol);
  }
  const t = d.thickness / 2;
  tileVol.z1 = z + (d.height * ZS) / Z_PX;
  for (const [dx, dy] of f.arms.length ? f.arms : [[0, 0]]) {
    tileVol.x0 = Math.min(f.x, f.x + dx / 2) - (dx ? 0 : t);
    tileVol.x1 = Math.max(f.x, f.x + dx / 2) + (dx ? 0 : t);
    tileVol.y0 = Math.min(f.y, f.y + dy / 2) - (dy ? 0 : t);
    tileVol.y1 = Math.max(f.y, f.y + dy / 2) + (dy ? 0 : t);
    depthConsider(tileVol);
  }
}
