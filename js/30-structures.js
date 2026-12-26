// Structures: tall buildings and castle walls made of shape pieces.
// A structure is drawn once into an image (shared by every copy of the same building, turn, tint and state) and
// pasted in one-unit-wide vertical strips. Each strip sorts by the front edge of the footprint in that strip, so
// trees, people and other buildings of any size layer correctly around it without sorting its pieces every frame.
// Pieces live in data/prefabs.json (`boxes`, with `shape`, `pattern`, `storey`...); town walls are point paths in
// data/village.json. When a party member stands behind a structure it fades and only a low stub stays solid.
const T_BUILT = 16, // tile under a standing structure: solid and opaque (bodies collide with the exact outline)
  T_RUIN = 17; // tile under a low ruin: solid, but you see over it
const CUT_Z = 0.7, // height of the stub that stays when a structure is faded
  CUT_TOP = '#2c2723'; // its cut surface
/** @type {any[]} */
let structures = [];
const CHAR = '#17130f'; // soot
/** The world grid of solid outlines: prefabSolidCells entries may carry `edges` (a convex outline). */
function insideEdges(E, x, y) {
  for (let k = 0; k < E.length; k += 3) if (E[k] * x + E[k + 1] * y > E[k + 2]) return false;
  return true;
}
/** Half-planes [nx, ny, c]... of a convex outline in either winding, grown by `pad`. */
function polyEdges(P, pad = 0) {
  let area = 0;
  for (let i = 0; i < P.length; i++) {
    const [ax, ay] = P[i],
      [bx, by] = P[(i + 1) % P.length];
    area += ax * by - bx * ay;
  }
  const sg = area > 0 ? 1 : -1,
    E = [];
  for (let i = 0; i < P.length; i++) {
    const [ax, ay] = P[i],
      [bx, by] = P[(i + 1) % P.length],
      L = Math.hypot(bx - ax, by - ay) || 1,
      nx = (sg * (by - ay)) / L,
      ny = (-sg * (bx - ax)) / L;
    E.push(nx, ny, nx * ax + ny * ay + pad);
  }
  return E;
}
/** Range of s = x + y covered by a convex outline on the line x - y = u, or null. */
function polySpan(P, u) {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < P.length; i++) {
    const [ax, ay] = P[i],
      [bx, by] = P[(i + 1) % P.length],
      ua = ax - ay,
      ub = bx - by;
    if (ua < u !== ub < u || ua === u) {
      const f = ua === ub ? 0 : (u - ua) / (ub - ua),
        s = ax + ay + (bx + by - ax - ay) * f;
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
  }
  return hi >= lo ? [lo, hi] : null;
}

// ---------- faces and patterns ----------
let faceSeed = 1;
/** Light on a face from its normal: tops bright, east faces mid, south faces dark (the look of prismAt). */
const faceLight = (nx, ny, nz) => {
  const a = Math.max(0, nx) ** 2,
    b = Math.max(0, ny) ** 2,
    c = Math.max(0, nz) ** 2,
    n = a + b + c || 1;
  return (a * 0.84 + b * 0.62 + c * 1.14) / n;
};
/**
 * Paint one flat face. o: corner; ax, up: unit directions along the face; pts: outline in face units. The pattern is
 * painted in those units, so it follows the slope. Faces pointing away from the camera are skipped.
 */
function paintFace(o, ax, up, pts, piece, extra) {
  // outward normal: ax x up
  const nx = ax[1] * up[2] - ax[2] * up[1],
    ny = ax[2] * up[0] - ax[0] * up[2],
    nz = ax[0] * up[1] - ax[1] * up[0];
  if (nx + ny + nz <= 0.001) return;
  const px = p => (p[0] - p[1]) * HW,
    py = p => (p[0] + p[1]) * HH - p[2] * Z_PX,
    ox = sxOf(o[0], o[1]),
    oy = syOf(o[0], o[1]) - o[2] * Z_PX;
  ctx.save();
  ctx.transform(px(ax), py(ax), px(up), py(up), ox, oy);
  ctx.beginPath();
  pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
  ctx.closePath();
  const f = faceLight(nx, ny, nz),
    base = piece.color || '#888888';
  ctx.fillStyle = shade(base, +f.toFixed(3));
  if (!piece.open) ctx.fill();
  // the same fill as a hairline closes the seams between neighbouring faces
  ctx.clip();
  let w = 0,
    h = 0;
  for (const [a, b] of pts) {
    if (a > w) w = a;
    if (b > h) h = b;
  }
  const rng = mulberry32(faceSeed++ * 7919),
    pat = PATTERNS[piece.pattern];
  if (pat) pat(w, h, piece, (c, k = 1) => shade(c, +(f * k).toFixed(3)), rng);
  if (extra) extra(w, h, (c, k = 1) => shade(c, +(f * k).toFixed(3)), rng);
  if (piece.vines) paintVines(w, h, (c, k = 1) => shade(c, +(f * k * 1.15).toFixed(3)), rng, piece.vines);
  if (piece.soot) paintSoot(w, h, rng, piece.soot);
  if (nz < 0.01) shadeFace(w, h, o[2]);
  ctx.restore();
}
const fillBar = (a, b, w, h) => ctx.fillRect(a, b, w, h);
function beam(a0, b0, a1, b1, t) {
  ctx.lineWidth = t;
  ctx.beginPath();
  ctx.moveTo(a0, b0);
  ctx.lineTo(a1, b1);
  ctx.stroke();
}
/** Rows of blocks with staggered joints; every few blocks get their own shade. */
function courses(w, h, c, col, rng, rowH, blockW, joint) {
  for (let r = 0, b = 0; b < h; r++, b += rowH) {
    let a = -rng() * blockW * 0.5 - (r % 2) * blockW * 0.5;
    while (a < w) {
      const bw = blockW * (0.75 + rng() * 0.5),
        q = rng();
      if (q < 0.5) {
        ctx.fillStyle = col(c, 0.88 + q * 0.5);
        fillBar(a, b, bw, rowH);
      }
      ctx.fillStyle = col(c, 0.66);
      fillBar(a, b, joint, rowH);
      a += bw;
    }
    ctx.fillStyle = col(c, 0.66);
    fillBar(0, b, w, joint);
  }
}
/** Rows of roof covering: a dark lower edge per row and short staggered splits. */
function roofRows(w, h, c, col, rng, rowH, tileW) {
  for (let r = 0, b = 0; b < h; r++, b += rowH) {
    for (let a = (r % 2) * tileW * -0.5; a < w; a += tileW) {
      const q = rng();
      if (q < 0.55) {
        ctx.fillStyle = col(c, 0.84 + q * 0.6);
        fillBar(a, b, tileW, rowH);
      }
      ctx.fillStyle = col(c, 0.72);
      fillBar(a, b, 0.035, rowH * 0.8);
    }
    ctx.fillStyle = col(c, 0.6);
    fillBar(0, b, w, 0.045);
  }
}
/** @type {Record<string, (w: number, h: number, p: any, col: (c: string, k?: number) => string, rng: () => number) => void>} */
const PATTERNS = {
  plaster(w, h, p, col, rng) {
    for (let k = 0; k < w * h * 2.5; k++) {
      ctx.fillStyle = col(p.color, 0.9 + rng() * 0.16);
      fillBar(rng() * w, rng() * h, 0.1 + rng() * 0.25, 0.05);
    }
  },
  fachwerk(w, h, p, col, rng) {
    PATTERNS.plaster(w, h, p, col, rng);
    const t = 0.13,
      T = p.timber || '#3a291c',
      n = Math.max(1, Math.round(w / (p.spacing || 1.15))),
      step = w / n,
      mid = h * 0.52;
    ctx.fillStyle = ctx.strokeStyle = col(T);
    for (let k = 0; k <= n; k++) fillBar(k * step - (k === n ? t : k ? t / 2 : 0), 0, t, h);
    fillBar(0, 0, w, t);
    fillBar(0, h - t, w, t);
    fillBar(0, mid, w, t * 0.8);
    // braces: long ones at the corners, a cross or a slant under some windows
    for (let k = 0; k < n; k++) {
      const a = k * step,
        q = rng();
      if (k === 0) beam(a, h * 0.95, a + step, t, t * 0.8);
      else if (k === n - 1) beam(a + step, h * 0.95, a, t, t * 0.8);
      else if (q < 0.4) {
        beam(a, t, a + step, mid, t * 0.65);
        beam(a, mid, a + step, t, t * 0.65);
      } else if (q < 0.65) beam(a, t, a + step, mid, t * 0.65);
    }
  },
  stone: (w, h, p, col, rng) => courses(w, h, p.color, col, rng, 0.24, 0.48, 0.035),
  ashlar: (w, h, p, col, rng) => courses(w, h, p.color, col, rng, 0.42, 0.95, 0.035),
  shingle: (w, h, p, col, rng) => roofRows(w, h, p.color, col, rng, 0.26, 0.3),
  tile: (w, h, p, col, rng) => roofRows(w, h, p.color, col, rng, 0.32, 0.24),
  planks(w, h, p, col, rng) {
    for (let a = 0; a < w; a += 0.28) {
      ctx.fillStyle = col(p.color, 0.86 + rng() * 0.26);
      fillBar(a, 0, 0.28, h);
      ctx.fillStyle = col(p.color, 0.55);
      fillBar(a, 0, 0.03, h);
    }
  },
  /** Shingles mended with odd sheets of metal and boards. */
  patched(w, h, p, col, rng) {
    PATTERNS.shingle(w, h, p, col, rng);
    for (let k = 0; k < Math.max(2, w * h * 0.16); k++) {
      const c = ['#7d5a44', '#5f7566', '#6a6258', '#6f5a3c'][Math.floor(rng() * 4)],
        s = 0.55 + rng() * 0.5,
        a = rng() * (w - s),
        b = Math.floor((rng() * (h - 0.5)) / 0.26) * 0.26;
      ctx.fillStyle = col(c, 0.4);
      fillBar(a - 0.03, b - 0.03, s + 0.06, 0.58);
      ctx.fillStyle = col(c, 0.9 + rng() * 0.25);
      fillBar(a, b, s, 0.52);
      ctx.fillStyle = col(c, 0.62);
      for (let q = s / 4; q < s - 0.05; q += s / 4) fillBar(a + q, b, 0.025, 0.52);
    }
  },
  /** Riveted sheets, stained below their joints. */
  plates(w, h, p, col, rng) {
    const S = p.sheet || 0.5;
    for (let b = 0, r = 0; b < h; b += S, r++)
      for (let a = -(r % 2) * S * 0.5; a < w; a += S) {
        ctx.fillStyle = col(p.color, 0.84 + rng() * 0.3);
        fillBar(a, b, S, S);
        ctx.fillStyle = col(p.stain || '#5f7566', 0.9);
        if (rng() < 0.6) fillBar(a + rng() * S * 0.7, b + S * 0.4, 0.07, S * 0.6);
        ctx.fillStyle = col(p.color, 0.42);
        fillBar(a, b, S, 0.03);
        fillBar(a, b, 0.03, S);
        ctx.fillStyle = col(p.color, 1.5);
        for (const q of [0.25, 0.5, 0.75]) fillBar(a + S * q, b + S - 0.08, 0.035, 0.035);
      }
  },
  /** Sewn sailcloth in upright strips of two colours. */
  sailcloth(w, h, p, col, rng) {
    for (let a = 0, k = 0; a < w; a += 0.42, k++) {
      ctx.fillStyle = col(k % 2 && p.stripe ? p.stripe : p.color, 0.88 + rng() * 0.2);
      fillBar(a, 0, 0.42, h);
      ctx.fillStyle = col(p.color, 0.5);
      fillBar(a, 0, 0.025, h);
    }
  },
  /** Barrel staves under two iron hoops. */
  staves(w, h, p, col, rng) {
    for (let a = 0; a < w; a += 0.11) {
      ctx.fillStyle = col(p.color, 0.8 + rng() * 0.3);
      fillBar(a, 0, 0.11, h);
    }
    ctx.fillStyle = col(p.hoop || '#4a4643');
    for (const q of [0.14, 0.7]) fillBar(0, h * q, w, Math.max(0.05, h * 0.09));
  },
  /** A fishing net: cords with nothing between them. */
  net(w, h, p, col) {
    ctx.strokeStyle = col(p.color);
    for (let a = -h; a < w + h; a += 0.17) {
      beam(a, 0, a + h, h, 0.028);
      beam(a, h, a + h, 0, 0.028);
    }
  },
  /** Rope wound in turns. */
  coil(w, h, p, col) {
    for (let b = 0; b < h; b += 0.07) {
      ctx.fillStyle = col(p.color, 0.6);
      fillBar(0, b, w, 0.02);
    }
  },
  flag(w, h, p, col, rng) {
    courses(w, h, p.color, col, rng, 0.8, 0.9, 0.03);
  },
};
function paintVines(w, h, col, rng, amount) {
  const n = Math.round(w * 1.3 * amount);
  for (let k = 0; k < n; k++) {
    // a runner climbs from the ground or hangs from the top, with leaf clumps along it
    const hang = rng() < 0.4,
      len = h * (0.35 + rng() * 0.65);
    let a = rng() * w,
      b = hang ? h : 0;
    for (let q = 0; q < len; q += 0.13) {
      a += (rng() - 0.5) * 0.16;
      b += hang ? -0.13 : 0.13;
      const s = 0.12 + rng() * 0.24 * (1 - q / len);
      ctx.fillStyle = col(['#33502a', '#41642f', '#567a38', '#29401f'][Math.floor(rng() * 4)]);
      fillBar(a - s, b - s * 0.5, s * 2, s);
      if (rng() < 0.4) fillBar(a - s * 1.8, b, s, s * 0.8);
    }
  }
}
function paintSoot(w, h, rng, amount) {
  for (let k = 0; k < w * amount * 2.4; k++) {
    const a = rng() * w,
      s = 0.15 + rng() * 0.5,
      top = h * (0.4 + rng() * 0.6);
    ctx.fillStyle = 'rgba(16,12,9,' + (0.14 + rng() * 0.24).toFixed(2) + ')';
    ctx.beginPath();
    ctx.moveTo(a - s, 0);
    ctx.lineTo(a + s, 0);
    ctx.lineTo(a + s * 0.3, top);
    ctx.lineTo(a - s * 0.4, top * 0.8);
    ctx.fill();
  }
}
/** Burnt-through roof: dark gaps with bare rafters. */
function paintHoles(w, h, col, rng, n) {
  for (let k = 0; k < n; k++) {
    const cx = w * (0.15 + rng() * 0.7),
      cy = h * (0.2 + rng() * 0.55),
      r = Math.min(w, h) * (0.14 + rng() * 0.16);
    ctx.save();
    ctx.beginPath();
    for (let j = 0; j < 9; j++) {
      const t = (j / 9) * 6.283,
        q = r * (0.65 + rng() * 0.6);
      ctx.lineTo(cx + Math.cos(t) * q * 1.3, cy + Math.sin(t) * q);
    }
    ctx.closePath();
    ctx.fillStyle = '#0c0a09';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = col('#3a2a1e', 0.8);
    for (let a = cx - r * 2; a < cx + r * 2; a += 0.42) fillBar(a, cy - r * 2, 0.1, r * 4);
    ctx.restore();
  }
}
/** Windows and doors on a wall face. kinds: window, church (tall pointed), slit, door, gate (wide dark arch). */
function paintOpening(a, b, w, h, kind, col, piece) {
  const T = piece.timber || '#3a291c',
    arch = k => {
      ctx.beginPath();
      ctx.moveTo(a - k, b);
      ctx.lineTo(a - k, b + h * 0.68);
      ctx.quadraticCurveTo(a - k, b + h + k * 0.6, a + w / 2, b + h + k);
      ctx.quadraticCurveTo(a + w + k, b + h + k * 0.6, a + w + k, b + h * 0.68);
      ctx.lineTo(a + w + k, b);
      ctx.closePath();
      ctx.fill();
    };
  const burnt = piece.charred;
  if (kind === 'window') {
    ctx.fillStyle = col(T);
    fillBar(a - 0.07, b - 0.07, w + 0.14, h + 0.14);
    ctx.fillStyle = burnt ? '#0b0908' : col('#27404c', 1.1);
    fillBar(a, b, w, h);
    if (!burnt) {
      ctx.fillStyle = col('#7f9ba3', 1);
      fillBar(a + w * 0.08, b + h * 0.55, w * 0.3, h * 0.32);
    }
    ctx.fillStyle = col(T);
    fillBar(a + w / 2 - 0.025, b, 0.05, h);
    fillBar(a, b + h * 0.5, w, 0.05);
    if (piece.shutter && !burnt) {
      ctx.fillStyle = col(piece.shutter);
      fillBar(a - 0.07 - w * 0.42, b - 0.03, w * 0.4, h + 0.06);
      fillBar(a + w + 0.09, b - 0.03, w * 0.4, h + 0.06);
    }
    return;
  }
  if (kind === 'sash') {
    // a tall Georgian window: pale stone surround, sill and lintel, six panes
    const S = piece.trim || '#e2d8bc';
    ctx.fillStyle = col(S);
    fillBar(a - 0.1, b - 0.06, w + 0.2, h + 0.14);
    fillBar(a - 0.17, b - 0.14, w + 0.34, 0.11);
    fillBar(a - 0.15, b + h + 0.08, w + 0.3, 0.13);
    ctx.fillStyle = burnt ? '#0b0908' : col('#2c4a5c', 1.12);
    fillBar(a, b, w, h);
    if (!burnt) {
      ctx.fillStyle = col('#86a2ad', 1);
      fillBar(a + w * 0.1, b + h * 0.58, w * 0.28, h * 0.3);
    }
    ctx.fillStyle = col(S, 0.92);
    fillBar(a + w / 2 - 0.02, b, 0.04, h);
    for (const q of [0.34, 0.67]) fillBar(a, b + h * q, w, 0.035);
    return;
  }
  if (kind === 'lit') {
    // a lamp behind four panes, and its light on the frame
    ctx.fillStyle = 'rgba(232,160,72,0.22)';
    fillBar(a - 0.2, b - 0.2, w + 0.4, h + 0.4);
    ctx.fillStyle = col(T);
    fillBar(a - 0.08, b - 0.1, w + 0.16, h + 0.18);
    ctx.fillStyle = burnt ? '#0b0908' : '#d99a48';
    fillBar(a, b, w, h);
    if (!burnt) {
      ctx.fillStyle = '#f0c878';
      fillBar(a + w * 0.12, b + h * 0.12, w * 0.5, h * 0.55);
    }
    ctx.fillStyle = col(T);
    fillBar(a + w / 2 - 0.025, b, 0.05, h);
    fillBar(a, b + h * 0.5, w, 0.05);
    return;
  }
  if (kind === 'slit') {
    ctx.fillStyle = '#14110f';
    fillBar(a, b, w, h);
    return;
  }
  ctx.fillStyle = col('#a39b8b', 0.95);
  arch(kind === 'door' ? 0.12 : 0.16);
  if (kind === 'church') {
    ctx.fillStyle = burnt ? '#0b0908' : col('#2f4d6b', 1.15);
    arch(0);
    ctx.fillStyle = col('#5d574d');
    fillBar(a + w / 2 - 0.03, b, 0.06, h * 0.95);
    for (let q = 0.25; q < h * 0.8; q += 0.45) fillBar(a, b + q, w, 0.04);
    return;
  }
  ctx.fillStyle = kind === 'gate' ? '#0f0c0a' : col(burnt ? '#1a1512' : '#4b3320');
  arch(0);
  if (kind === 'door' && !burnt) {
    ctx.fillStyle = col('#2c1d12');
    fillBar(a + w / 2 - 0.02, b, 0.04, h * 0.95);
    fillBar(a, b + h * 0.25, w, 0.05);
    fillBar(a, b + h * 0.6, w, 0.05);
  }
}

// ---------- shape pieces ----------
/** Openings of a wall piece on one of its faces ('s' or 'e'), painted over the pattern. */
function faceOpenings(p, side) {
  return (w, h, col) => {
    const doors = (p.doors || []).filter(d => d.face === side);
    const W = p.windows;
    if (W && w > W.w + 0.5) {
      const n = Math.max(1, Math.floor((w - 0.3) / (W.every || 1.5))),
        gap = w / n;
      for (let k = 0; k < n; k++) {
        const a = gap * (k + 0.5) - W.w / 2;
        if (doors.some(d => Math.abs((side === 's' ? 1 - d.at : d.at) * w - gap * (k + 0.5)) < (d.w + W.w) / 2 + 0.15))
          continue;
        paintOpening(a, W.z, W.w, W.h, W.kind || 'window', col, p);
      }
    }
    for (const d of doors)
      paintOpening((side === 's' ? 1 - d.at : d.at) * w - d.w / 2, d.z || 0, d.w, d.h, d.kind || 'door', col, p);
  };
}
/** An upright prism over a convex outline (world winding), with patterned sides and a flat top. */
function paintPrism(P, z0, z1, p, top) {
  let area = 0;
  for (let i = 0; i < P.length; i++) {
    const n = P[(i + 1) % P.length];
    area += P[i][0] * n[1] - n[0] * P[i][1];
  }
  const Q = area > 0 ? P : P.slice().reverse();
  for (let i = 0; i < Q.length; i++) {
    const [ax, ay] = Q[i],
      [bx, by] = Q[(i + 1) % Q.length],
      L = Math.hypot(bx - ax, by - ay);
    if (L < 1e-4) continue;
    const d = [(bx - ax) / L, (by - ay) / L, 0],
      h = z1 - z0;
    const box = [
      [0, 0],
      [L, 0],
      [L, h],
      [0, h],
    ];
    paintFace([ax, ay, z0], d, [0, 0, 1], box, p, p.openings ? p.openings(d[0] ** 2 > d[1] ** 2 ? 's' : 'e') : null);
  }
  const T = top || { color: p.top || p.color, pattern: p.topPattern };
  const flat = Q.map(([x, y]) => [x - Q[0][0], y - Q[0][1]]);
  paintFace([Q[0][0], Q[0][1], z1], [1, 0, 0], [0, 1, 0], flat, T, null);
}
/** A sloped face through three or four world points, listed so that a -> b runs along its lower edge. */
function paintSlope(pts, p, extra) {
  pts = [pts[1], pts[0], ...pts.slice(2).reverse()]; // callers list the lower edge left to right as seen from outside
  const [a, b] = pts,
    sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]],
    dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
    unit = u => {
      const L = Math.hypot(u[0], u[1], u[2]) || 1;
      return u.map(q => q / L);
    };
  const ax = unit(sub(b, a)),
    c = sub(pts[2], a),
    along = dot(c, ax),
    up = unit([c[0] - ax[0] * along, c[1] - ax[1] * along, c[2] - ax[2] * along]);
  let shift = 0;
  const flat = pts.map(q => {
    const v = sub(q, a),
      k = dot(v, ax);
    if (k < shift) shift = k;
    return [k, dot(v, up)];
  });
  paintFace(
    [a[0] + ax[0] * shift, a[1] + ax[1] * shift, a[2] + ax[2] * shift],
    ax,
    up,
    flat.map(([k, h]) => [k - shift, h]),
    p,
    extra
  );
}
/** Draw one piece; coordinates are already in the turned building's own space. */
function paintPiece(p) {
  const x0 = p.x,
    y0 = p.y,
    x1 = p.x + p.w,
    y1 = p.y + p.d,
    z0 = p.z,
    z1 = p.z + p.h,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    holes = p.holes ? (w, h, col, rng) => paintHoles(w, h, col, rng, p.holes) : null;
  switch (p.shape) {
    case 'wedge': {
      // gable roof: `over` is how far it hangs past the gable walls it closes
      const o = p.over || 0,
        gp = { color: p.gable || p.color, pattern: p.gablePattern, timber: p.timber, soot: p.soot, charred: p.charred },
        edge = { color: p.timber || '#33251a' },
        t = 0.16;
      if (p.ridge === 'x') {
        const g = x1 - o;
        const slope = (z1 - z0) / (cy - y0);
        paintSlope([[g, y1 - 0.02, z0], [g, y0 + 0.02, z0], [g, cy, z1]], gp, gableWindow(p)); // prettier-ignore
        paintSlope([[x1, y0, z0], [x0, y0, z0], [x0, cy, z1], [x1, cy, z1]], p, holes); // prettier-ignore
        paintSlope([[x0, y1, z0], [x1, y1, z0], [x1, cy, z1], [x0, cy, z1]], p, holes); // prettier-ignore
        const q = (t / slope) * 1;
        paintSlope([[x1, y1, z0], [x1, y1 - q, z0], [x1, cy, z1 - t], [x1, cy, z1]], edge); // prettier-ignore
        paintSlope([[x1, y0 + q, z0], [x1, y0, z0], [x1, cy, z1], [x1, cy, z1 - t]], edge); // prettier-ignore
      } else {
        const g = y1 - o;
        const slope = (z1 - z0) / (cx - x0);
        paintSlope([[x0 + 0.02, g, z0], [x1 - 0.02, g, z0], [cx, g, z1]], gp, gableWindow(p)); // prettier-ignore
        paintSlope([[x0, y0, z0], [x0, y1, z0], [cx, y1, z1], [cx, y0, z1]], p, holes); // prettier-ignore
        paintSlope([[x1, y1, z0], [x1, y0, z0], [cx, y0, z1], [cx, y1, z1]], p, holes); // prettier-ignore
        const q = t / slope;
        paintSlope([[x0, y1, z0], [x0 + q, y1, z0], [cx, y1, z1 - t], [cx, y1, z1]], edge); // prettier-ignore
        paintSlope([[x1 - q, y1, z0], [x1, y1, z0], [cx, y1, z1], [cx, y1, z1 - t]], edge); // prettier-ignore
      }
      return;
    }
    case 'hip': {
      // four slopes up to a ridge along `ridge`; the ends slope in as far as the sides do
      const alongX = p.ridge !== 'y',
        run = (alongX ? p.d : p.w) / 2,
        a = alongX ? [x0 + run, cy, z1] : [cx, y0 + run, z1],
        b = alongX ? [x1 - run, cy, z1] : [cx, y1 - run, z1],
        nw = [x0, y0, z0],
        ne = [x1, y0, z0],
        se = [x1, y1, z0],
        sw = [x0, y1, z0];
      const faces = alongX
        ? [[ne, nw, a, b], [sw, se, b, a], [se, ne, b], [nw, sw, a]] // prettier-ignore
        : [[ne, nw, a], [sw, se, b], [se, ne, a, b], [nw, sw, b, a]]; // prettier-ignore
      faces.forEach((f, i) => paintSlope(f, p, i === 1 || i === 2 ? holes : null));
      return;
    }
    case 'halfwedge': {
      // lean-to: `low` names the side where the roof comes down
      const zs = p.low === 's' ? z0 : z1,
        zn = p.low === 'n' ? z0 : z1,
        ne = p.low === 'e' || p.low === 'n' ? z0 : z1,
        se = p.low === 'e' || p.low === 's' ? z0 : z1,
        sw = p.low === 'w' || p.low === 's' ? z0 : z1;
      const side = { color: p.gable || p.timber || p.color, pattern: p.gablePattern, soot: p.soot };
      if (sw > z0 || se > z0)
        paintSlope([[x0, y1, z0], [x1, y1, z0], [x1, y1, se], [x0, y1, sw]].filter((q, i) => i < 2 || q[2] > z0), side); // prettier-ignore
      if (ne > z0 || se > z0)
        paintSlope([[x1, y1, z0], [x1, y0, z0], [x1, y0, ne], [x1, y1, se]].filter((q, i) => i < 2 || q[2] > z0), side); // prettier-ignore
      if (p.low === 'e') paintSlope([[x1, y1, z0], [x1, y0, z0], [x0, y0, z1], [x0, y1, z1]], p, holes); // prettier-ignore
      else if (p.low === 'w') paintSlope([[x0, y0, z0], [x0, y1, z0], [x1, y1, z1], [x1, y0, z1]], p, holes); // prettier-ignore
      else if (zs < zn) paintSlope([[x0, y1, z0], [x1, y1, z0], [x1, y0, z1], [x0, y0, z1]], p, holes); // prettier-ignore
      else paintSlope([[x1, y0, z0], [x0, y0, z0], [x0, y1, z1], [x1, y1, z1]], p, holes); // prettier-ignore
      return;
    }
    case 'pyramid':
    case 'spire': {
      // built things follow the tiles: whatever a prefab says, roofs have four sides on the tile axes
      const n = 4,
        base = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; // prettier-ignore
      const k = p.shape === 'pyramid' ? 1 - (p.apex === undefined ? 1 : p.apex) : 0,
        tip = base.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k, z1]);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          face = [[base[j][0], base[j][1], z0], [base[i][0], base[i][1], z0], tip[i]]; // prettier-ignore
        if (k > 0) face.push(tip[j]);
        paintSlope(face, p, i === 1 || i === 2 ? holes : null);
      }
      if (k > 0)
        paintPrism(
          tip.map(q => [q[0], q[1]]),
          z1 - 0.01,
          z1,
          { color: p.color }
        );
      return;
    }
    case 'drum': {
      // small round things (barrels, posts, pipes) have eight sides, straight and at 45 degrees
      const a = p.w * 0.29,
        b = p.d * 0.29;
      paintPrism([[x0 + a, y0], [x1 - a, y0], [x1, y0 + b], [x1, y1 - b], [x1 - a, y1], [x0 + a, y1], [x0, y1 - b], [x0, y0 + b]], z0, z1, Object.assign({}, p, { openings: null })); // prettier-ignore
      return;
    }
    case 'cylinder': // no round towers on a tile grid: drawn as a square block
      paintPrism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, Object.assign({}, p, { openings: null })); // prettier-ignore
      return;
    case 'stairs': {
      const n = p.steps || 4,
        alongX = p.dir === 'e' || p.dir === 'w';
      for (let i = 0; i < n; i++) {
        // dir is the way up; draw the far steps first
        const back = p.dir === 'n' || p.dir === 'w',
          k = i,
          lvl = back ? n - k : k + 1,
          a = (k / n) * (alongX ? p.w : p.d),
          s = (alongX ? p.w : p.d) / n;
        paintPrism(
          alongX
            ? [[x0 + a, y0], [x0 + a + s, y0], [x0 + a + s, y1], [x0 + a, y1]] // prettier-ignore
            : [[x0, y0 + a], [x1, y0 + a], [x1, y0 + a + s], [x0, y0 + a + s]], // prettier-ignore
          z0,
          z0 + (p.h * lvl) / n,
          p
        );
      }
      return;
    }
    default:
      paintPrism(
        [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], // prettier-ignore
        z0,
        z1,
        Object.assign({ openings: side => faceOpenings(p, side) }, p)
      );
  }
}
/** A small window high in the gable. */
const gableWindow = p =>
  p.gableWindow
    ? (w, h, col) =>
        paintOpening(w / 2 - 0.3, h * 0.28, 0.6, 0.75, p.gableWindow === 'rose' ? 'church' : 'window', col, p)
    : null;
/**
 * Pieces in drawing order. A piece may name a `layer` (roofs over wide walls, a turret in front of that roof): lower
 * layers are drawn first and each layer is ordered on its own.
 */
function sortPieces(L) {
  const layers = [...new Set(L.map(p => p.layer || 0))].sort((a, b) => a - b);
  return layers.flatMap(n => sortLayer(L.filter(p => (p.layer || 0) === n)));
}
/** Order pieces back to front: a piece goes before every piece it is behind, left of, or under. */
function sortLayer(L) {
  const E = 0.02,
    n = L.length,
    behind = (a, b) =>
      a.x + a.w <= b.x + E || a.y + a.d <= b.y + E || a.z + a.h <= b.z + E
        ? !(b.x + b.w <= a.x + E || b.y + b.d <= a.y + E || b.z + b.h <= a.z + E) ||
          a.x + a.w + a.y + a.d + a.z < b.x + b.w + b.y + b.d + b.z
        : false;
  const apart = (a, b) => a.x + a.w - b.y <= b.x - b.y - b.d || b.x + b.w - b.y <= a.x - a.y - a.d; // no shared columns
  const out = [],
    state = new Uint8Array(n);
  const visit = i => {
    if (state[i]) return;
    state[i] = 1;
    for (let j = 0; j < n; j++) if (j !== i && !state[j] && !apart(L[j], L[i]) && behind(L[j], L[i])) visit(j);
    out.push(L[i]);
  };
  [...L.keys()].sort((a, b) => L[a].x + L[a].y + L[a].z - L[b].x - L[b].y - L[b].z).forEach(visit);
  return out;
}

// ---------- building states ----------
const TURN_FACE = { n: 'e', e: 's', s: 'w', w: 'n' }; // a quarter turn clockwise, as addPrefabInstance turns boxes
/** Pieces of a prefab turned by r quarter turns, in the building's own space. */
function turnedPieces(def, r) {
  let W = def.w,
    D2 = def.d,
    L = def.boxes.map(b => Object.assign({}, b));
  for (let k = 0; k < r; k++) {
    L = L.map(b =>
      Object.assign({}, b, {
        x: D2 - b.y - b.d,
        y: b.x,
        w: b.d,
        d: b.w,
        ridge: b.ridge ? (b.ridge === 'x' ? 'y' : 'x') : undefined,
        low: b.low ? TURN_FACE[b.low] : undefined,
        dir: b.dir ? TURN_FACE[b.dir] : undefined,
        doors: b.doors && b.doors.map(d => Object.assign({}, d, { face: TURN_FACE[d.face] })),
      })
    );
    [W, D2] = [D2, W];
  }
  return { L, w: W, d: D2 };
}
const char = (c, k) => mixHex(c, CHAR, k);
const PIECE_COLORS = ['color', 'top', 'gable', 'timber', 'shutter'];
const recolor = (p, f) => {
  for (const k of PIECE_COLORS) if (p[k]) p[k] = f(p[k]);
  return p;
};
/** Burnt but standing: sooty walls, blind windows, holes in the roof. `k` is how badly (0..1). */
function burntPieces(L, k) {
  return L.map(b => {
    const p = recolor(Object.assign({}, b), c => char(c, 0.16 + 0.34 * k));
    if (b.part === 'roof') p.holes = (b.h > 1 && b.shape !== 'spire' ? Math.round(1 + 2.4 * k) : 0) || undefined;
    else p.soot = 0.35 + 0.5 * k;
    p.charred = k > 0.3;
    return p;
  });
}
/** Burnt down: jagged ground-floor walls, the chimney, fallen beams and rubble. */
function ruinPieces(L, w, d, rng) {
  const out = [];
  out.push({ x: 0, y: 0, z: 0, w, d, h: 0.08, color: '#26201b', pattern: 'flag', part: 'base' });
  for (const b of L) {
    const dead = c => char(c, 0.5 + rng() * 0.15);
    if (b.part === 'chimney') {
      out.push(recolor(Object.assign({}, b, { z: 0, h: (b.z + b.h) * (0.5 + rng() * 0.25), soot: 0.9 }), dead));
      continue;
    }
    if (b.part !== 'wall' || (b.storey || 0) > 0 || b.h < 1) continue;
    const t = 0.38,
      side = (x, y, len, alongX) => {
        const n = Math.max(1, Math.round(len / 0.8)),
          step = len / n;
        let h = b.h * (0.4 + rng() * 0.5);
        for (let k = 0; k < n; k++) {
          h = clamp(h + (rng() - 0.5) * b.h * 0.7, 0.15, b.h * (k === 0 || k === n - 1 ? 1.25 : 0.95));
          out.push(
            recolor(
              Object.assign({}, b, {
                x: alongX ? x + k * step : x,
                y: alongX ? y : y + k * step,
                w: alongX ? step : t,
                d: alongX ? t : step,
                h,
                z: 0,
                windows: undefined,
                doors: undefined,
                soot: 0.8,
                charred: true,
                vines: undefined,
              }),
              dead
            )
          );
        }
      };
    side(b.x, b.y, b.w, true);
    side(b.x, b.y + t, b.d - t * 2, false);
    side(b.x + b.w - t, b.y + t, b.d - t * 2, false);
    side(b.x, b.y + b.d - t, b.w, true);
    // what fell inside: beams, plaster, stone
    for (let k = 0; k < b.w * b.d * 0.35; k++) {
      const long = rng() < 0.45,
        a = long ? 0.9 + rng() * 1.4 : 0.25 + rng() * 0.45,
        c = long ? 0.14 : 0.25 + rng() * 0.4,
        fx2 = rng() < 0.5,
        ww = Math.min(b.w - 1, fx2 ? a : c),
        dd = Math.min(b.d - 1, fx2 ? c : a);
      out.push({
        x: b.x + 0.45 + rng() * (b.w - 0.9 - ww),
        y: b.y + 0.45 + rng() * (b.d - 0.9 - dd),
        z: 0.08,
        w: ww,
        d: dd,
        h: 0.12 + rng() * (long ? 0.15 : 0.35),
        color: long ? '#1d1612' : ['#4a443d', '#3a342e', '#57493c'][Math.floor(rng() * 3)],
        part: 'prop',
      });
    }
  }
  return out;
}

// ---------- placing ----------
/**
 * Register a structure: its outline blocks bodies, its tiles block paths and, when tall, sight.
 * `made` is the call that made it, so a bug file can make it again with its paint function.
 */
function addStructure(S) {
  structBounds(S);
  for (const P of S.solids || [S.poly]) blockPoly(P, S.h > 1.6 && !S.low ? T_BUILT : T_RUIN, S.h, S);
  structures.push(S);
  return S;
}
/** Fade state and the u / bounding box range of a structure (or of one part of it) from its outline. */
function structBounds(S) {
  S.fade = 0;
  let u0 = Infinity,
    u1 = -Infinity,
    bx0 = Infinity,
    by0 = Infinity,
    bx1 = -Infinity,
    by1 = -Infinity;
  for (const [x, y] of S.poly) {
    u0 = Math.min(u0, x - y);
    u1 = Math.max(u1, x - y);
    bx0 = Math.min(bx0, x);
    bx1 = Math.max(bx1, x);
    by0 = Math.min(by0, y);
    by1 = Math.max(by1, y);
  }
  Object.assign(S, { u0, u1, bx0, by0, bx1, by1 });
}
/**
 * A building with several solid blocks (the church: tower, nave, aisle) is drawn as one structure per block, each
 * with its own image and strips, so a body standing in a notch between blocks sorts in front of the blocks behind it
 * and behind the ones in front. Every piece goes to the block its middle stands on, or the nearest one.
 */
function splitStructure(S) {
  if (!S.solids || S.solids.length < 2) return S;
  S.parts = S.solids.map((P, i) => {
    const part = {
      id: S.id,
      x: S.x,
      y: S.y,
      state: S.state,
      key: S.key + '|p' + i,
      poly: P,
      solids: [P],
      h: S.h,
      imgH: S.imgH,
      over: S.over,
      owner: S,
      paint: cut => S.paint(cut, i),
    };
    structBounds(part);
    return part;
  });
  // the floor slab, steps and low rubble span blocks; they sort as one flat part under whoever stands on them
  const ground = {
    id: S.id,
    x: S.x,
    y: S.y,
    state: S.state,
    key: S.key + '|g',
    poly: S.poly,
    solids: [],
    flat: true,
    h: GROUND_Z,
    imgH: GROUND_Z + 0.2,
    over: S.over,
    owner: S,
    paint: cut => S.paint(cut, S.solids.length),
  };
  structBounds(ground);
  S.parts.push(ground);
  return S;
}
const GROUND_Z = 0.4; // pieces no taller than this belong to a split building's flat ground part
/** Index of the solid block (world outlines, local piece coordinates from x, y) a piece belongs to. */
function pieceBlock(p, solids, x, y) {
  if (p.z + p.h <= GROUND_Z) return solids.length;
  const cx = x + p.x + p.w / 2,
    cy = y + p.y + p.d / 2;
  let best = 0,
    bd = Infinity;
  solids.forEach((P, i) => {
    const xs = P.map(q => q[0]),
      ys = P.map(q => q[1]),
      dx = Math.max(Math.min(...xs) - cx, 0, cx - Math.max(...xs)),
      dy = Math.max(Math.min(...ys) - cy, 0, cy - Math.max(...ys)),
      d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}
/** Tiles filled by a solid piece on planks: paths keep off them (flowCost). */
const walkShy = new Set();
/**
 * Make a piece that stands on planks solid. The ground under it stays as it is (no blocked tile: there is water or a
 * walk there), only its outline stops bodies, and paths keep off the tiles it fills.
 */
function standSolids(S, rects, z) {
  for (const P of rects) {
    const xs = P.map(p => p[0]),
      ys = P.map(p => p[1]),
      x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      y0 = Math.min(...ys),
      y1 = Math.max(...ys),
      bx = { x0, y0, x1, y1, z0: z, z1: z + S.h, owner: S };
    for (let ty = Math.floor(y0); ty <= Math.floor(y1 - 1e-6); ty++)
      for (let tx = Math.floor(x0); tx <= Math.floor(x1 - 1e-6); tx++) {
        const i = ty * MW + tx;
        (prefabSolidCells[i] || (prefabSolidCells[i] = [])).push(bx);
        if (tx + 0.8 > x0 && tx + 0.2 < x1 && ty + 0.8 > y0 && ty + 0.2 < y1) walkShy.add(i);
      }
  }
}
/** Take a structure off the map again, leaving plain ground. */
function removeStructure(S) {
  structures = structures.filter(o => o !== S);
  for (let ty = Math.max(0, Math.floor(S.by0) - 2); ty <= Math.min(MH - 1, S.by1 + 1); ty++)
    for (let tx = Math.max(0, Math.floor(S.bx0) - 2); tx <= Math.min(MW - 1, S.bx1 + 1); tx++) {
      const i = ty * MW + tx,
        L = prefabSolidCells[i];
      if (L && L.some(b => b.owner === S)) {
        const rest = L.filter(b => b.owner !== S);
        prefabSolidCells[i] = rest.length ? rest : undefined;
        if (!rest.length && map[i] >= T_BUILT) map[i] = 0;
      }
      if (map[i] === 14) map[i] = 0; // the scorched ring round a ruin
    }
}
function blockPoly(P, tile, h, owner = null) {
  const E = polyEdges(P),
    near = polyEdges(P, 0.3),
    xs = P.map(p => p[0]),
    ys = P.map(p => p[1]),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys),
    bx = { x0, y0, x1, y1, z0: 0, z1: h, edges: E, owner };
  for (let ty = Math.max(0, Math.floor(y0)); ty <= Math.min(MH - 1, Math.floor(y1 - 1e-6)); ty++)
    for (let tx = Math.max(0, Math.floor(x0)); tx <= Math.min(MW - 1, Math.floor(x1 - 1e-6)); tx++) {
      const i = ty * MW + tx;
      (prefabSolidCells[i] || (prefabSolidCells[i] = [])).push(bx);
      if (insideEdges(near, tx + 0.5, ty + 0.5)) {
        map[i] = tile;
        flora[i] = 0;
      }
    }
}
/**
 * Place a building made of shape pieces. state: 'intact', 'burnt' (standing, `burn` says how badly) or 'ruin'.
 * tint picks one of the prefab's colour sets.
 */
function addBuilding(id, x, y, rot = 0, opts = {}) {
  const def = PREFABS[id];
  if (!def) return null;
  const r = ((rot % 4) + 4) % 4,
    w = r % 2 ? def.d : def.w,
    d = r % 2 ? def.w : def.d,
    state = opts.state || 'intact',
    tint = def.tints && def.tints.length ? (opts.tint || 0) % def.tints.length : 0,
    look = state === 'ruin' ? (opts.look || 0) % 3 : state === 'burnt' ? Math.round((opts.burn ?? 1) * 4) : 0;
  let top = 0;
  for (const b of def.boxes) top = Math.max(top, b.z + b.h);
  const h = state === 'ruin' ? top * 0.75 : top,
    rects = def.solid || [[0, 0, def.w, def.d]],
    solid = opts.ghost ? [] : rects; // a ghost leaves the ground under it alone
  const turn = ([sx, sy, sw, sd]) => {
    let W = def.w,
      D2 = def.d;
    for (let k = 0; k < r; k++) {
      [sx, sy, sw, sd] = [D2 - sy - sd, sx, sd, sw];
      [W, D2] = [D2, W];
    }
    return [[x + sx, y + sy], [x + sx + sw, y + sy], [x + sx + sw, y + sy + sd], [x + sx, y + sy + sd]]; // prettier-ignore
  };
  const solids = solid.map(turn);
  const S = addStructure({
    made: ['addBuilding', id, x, y, rot, opts],
    id,
    x,
    y,
    w,
    d,
    rot: r,
    state,
    name: opts.name || def.name,
    key: 'b|' + id + '|' + r + '|' + state + '|' + look + '|' + tint + (opts.z ? '|z' + opts.z : ''),
    poly: [[x, y], [x + w, y], [x + w, y + d], [x, y + d]], // prettier-ignore
    solids,
    h: state === 'ruin' ? 1.5 : h,
    low: !!def.low, // waist-high things: seen over
    imgH: h + (opts.z || 0),
    over: 0.8,
    paint(cut, block) {
      let L = turnedPieces(def, r).L;
      if (opts.z) L = L.map(p => Object.assign({}, p, { z: p.z + opts.z })); // standing on a pier
      if (tint || def.tints) {
        const set = def.tints[tint];
        L = L.map(p => recolor(p, c => set[c] || c));
      }
      const rng = mulberry32(97 + look * 131 + id.length * 17 + r);
      // a burnt stall loses most of its awning and everything that was laid out on it
      if (state === 'burnt' && def.low)
        L = L.filter(p => (p.part === 'roof' ? rng() > 0.6 : p.part !== 'prop' || p.h > 0.22));
      if (state === 'burnt') L = burntPieces(L, opts.burn ?? 1);
      if (state === 'ruin') L = ruinPieces(L, w, d, rng);
      if (cut)
        L = L.filter(p => p.z < CUT_Z && p.shape !== 'wedge').map(p =>
          Object.assign({}, p, p.h > CUT_Z - p.z ? { h: CUT_Z - p.z, top: CUT_TOP } : {}, { windows: undefined })
        );
      if (block !== undefined) L = L.filter(p => pieceBlock(p, solids, x, y) === block);
      sortPieces(L).forEach(paintPiece);
    },
  });
  if (opts.ghost && opts.stand) standSolids(S, rects.map(turn), opts.z || 0);
  return splitStructure(S);
}

// ---------- town walls ----------
/**
 * A wall path made to follow the tiles: points land on tile corners and every stretch runs along an axis or an exact
 * diagonal. A stretch at any other angle becomes a diagonal followed by a straight.
 */
function tilePath(points) {
  const out = [];
  for (const [px, py] of points) {
    const p = [Math.round(px), Math.round(py)],
      last = out[out.length - 1];
    if (last) {
      const dx = p[0] - last[0],
        dy = p[1] - last[1],
        m = Math.min(Math.abs(dx), Math.abs(dy));
      if (!dx && !dy) continue;
      if (m && Math.abs(dx) !== Math.abs(dy)) out.push([last[0] + Math.sign(dx) * m, last[1] + Math.sign(dy) * m]);
    }
    out.push(p);
  }
  return out;
}
/**
 * One straight run of wall from a to b. state: 'intact', 'vines', 'damaged' (chipped top), 'breach' (a gap you can
 * walk through) or 'rubble'. The battlements stand on the outer side (left of a -> b when `flip` is false).
 */
function addWallRun(a, b, W, state, seed) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / L,
    uy = (b[1] - a[1]) / L,
    t = W.thick / 2,
    n = Math.max(1, Math.round(L)),
    step = L / n,
    rng = mulberry32(seed * 6151 + 11),
    H = W.height;
  const at = (k, o) => [a[0] + ux * k + uy * o, a[1] + uy * k - ux * o];
  // height of the wall in each one-unit column
  const hs = [];
  for (let k = 0; k < n; k++) {
    const mid = Math.abs((k + 0.5) / n - 0.5) * 2; // 0 in the middle, 1 at the ends
    let h = H;
    if (state === 'damaged') h = H * (rng() < 0.45 ? 0.62 + rng() * 0.3 : 1);
    else if (state === 'breach')
      h = mid < 0.5 ? 0.12 + rng() * 0.3 : H * clamp(0.25 + (mid - 0.5) * 1.3 + rng() * 0.2, 0, 1);
    else if (state === 'rubble') h = mid > 0.75 ? 0.9 + rng() * 1.2 : 0.12 + rng() * 0.35;
    hs.push(h);
  }
  const solids = [];
  for (let k = 0; k < n; k++) {
    if (hs[k] < 0.6) continue;
    let e = k;
    while (e + 1 < n && hs[e + 1] >= 0.6) e++;
    solids.push([at(k * step, -t), at((e + 1) * step, -t), at((e + 1) * step, t), at(k * step, t)]);
    k = e;
  }
  const burned = state !== 'intact' && state !== 'vines',
    color = burned ? char(W.color, 0.28) : W.color,
    ref = [Math.floor(a[0]), Math.floor(a[1])];
  return addStructure({
    made: ['addWallRun', a, b, W, state, seed],
    id: 'town_wall',
    x: ref[0],
    y: ref[1],
    state,
    key: 'w|' + [a, b].flat().join() + '|' + state,
    poly: [at(0, -t), at(L, -t), at(L, t), at(0, t)],
    solids,
    h: Math.max(...hs) > 1.6 ? H : 1,
    imgH: H + 0.9,
    over: 0.5,
    paint(cut) {
      const P = (k0, k1, o0, o1) =>
        [at(k0, o0), at(k1, o0), at(k1, o1), at(k0, o1)].map(([x, y]) => [x - ref[0], y - ref[1]]);
      const stone = {
        color,
        pattern: 'stone',
        top: burned ? char('#8b8475', 0.35) : '#8b8475',
        topPattern: 'flag',
        vines: state === 'vines' ? 1 : burned ? 0.12 : 0,
        soot: burned ? 0.5 : 0,
      };
      const order = [...Array(n).keys()];
      if (ux + uy < 0) order.reverse();
      const full = !cut && hs.every(h => h === H);
      const parapet = (o0, o1, h, every) => {
        for (const k of order) {
          if (hs[k] < H * 0.97) continue;
          if (every && burned && rngAt(seed, k) < 0.3) continue;
          paintPrism(P(k * step, (k + (every ? 0.58 : 1)) * step, o0, o1), H, H + h, { color, pattern: 'stone' });
        }
      };
      if (cut) Object.assign(stone, { top: CUT_TOP, topPattern: undefined });
      if (full) paintPrism(P(0, L, -t, t), 0, H, stone);
      else
        for (const k of order) {
          const h = cut ? Math.min(CUT_Z, hs[k]) : hs[k];
          paintPrism(P(k * step, (k + 1) * step, -t, t), 0, h, stone);
        }
      // fallen blocks at the foot of broken stretches
      if (burned) {
        const r2 = mulberry32(seed + 5),
          blocks = [];
        for (let k = 0; k < n; k++)
          if (hs[k] < H * 0.8)
            for (let q = 0; q < 3; q++)
              blocks.push([(k + r2()) * step, (r2() - 0.5) * (W.thick + 1.6), 0.2 + r2() * 0.4]);
        blocks
          .map(([k, o, s]) => ({ p: at(k, o), s }))
          .filter(q => !cut || q.s < 0.5)
          .sort((p, q) => p.p[0] + p.p[1] - q.p[0] - q.p[1])
          .forEach(({ p, s }) => {
            const x = p[0] - ref[0],
              y = p[1] - ref[1];
            paintPrism([[x, y], [x + s, y], [x + s, y + s], [x, y + s]], 0, s * 0.8, { color: char(color, s * 0.4) }); // prettier-ignore
          });
      }
      if (cut) return;
      const outBack = uy - ux < 0; // is the +t side the far one on screen?
      const sides = [() => parapet(t - 0.38, t, 0.75, true), () => parapet(-t, -t + 0.25, 0.32, false)];
      if (!outBack) sides.reverse();
      sides.forEach(f => f());
    },
  });
}
const rngAt = (seed, k) => mulberry32(seed * 131 + k * 17)();
/** A square wall tower on the tile grid. state as for walls; broken ones lose the cap and part of the ring. */
function addTower(x, y, W, state, seed) {
  const R = W.towerRadius,
    H = W.height * 1.5,
    broken = state === 'damaged' || state === 'breach' || state === 'rubble',
    color = broken ? char(W.color, 0.28) : W.color,
    rng = mulberry32(seed * 977 + 3);
  // broken walls of the tower, one height per tile-wide piece of the ring
  const hs = [];
  let h = H * (state === 'damaged' ? 0.85 : 0.55);
  const square = (cx, cy, r) => [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]]; // prettier-ignore
  return addStructure({
    made: ['addTower', x, y, W, state, seed],
    id: 'wall_tower',
    x: Math.floor(x),
    y: Math.floor(y),
    state,
    key: 't|' + (x % 1) + '|' + (y % 1) + '|' + R + '|' + state + '|' + (broken ? seed : 0),
    poly: square(x, y, R),
    h: H,
    imgH: H + (broken ? 0 : R * 1.9),
    over: 0.6,
    paint(cut) {
      const cx = x - Math.floor(x),
        cy = y - Math.floor(y),
        stone = {
          color,
          pattern: 'stone',
          vines: state === 'vines' ? 0.8 : 0,
          soot: broken ? 0.6 : 0,
        };
      if (broken) {
        // a ring of blocks round a hollow, far ones first
        const n = R * 2,
          T = 0.6,
          x0 = cx - R,
          y0 = cy - R,
          ring = [];
        for (let k = 0; k < n; k++) {
          ring.push([x0 + k, y0, 1, T], [x0 + k, y0 + n - T, 1, T]);
          const a = k ? k : T,
            b = k === n - 1 ? n - T : k + 1;
          ring.push([x0, y0 + a, T, b - a], [x0 + n - T, y0 + a, T, b - a]);
        }
        while (hs.length < ring.length) {
          h = clamp(h + (rng() - 0.5) * H * 0.35, H * 0.3, H * 0.95);
          hs.push(h);
        }
        paintPrism(square(cx, cy, R - T), 0, 0.2, { color: '#241f1b' });
        ring
          .map((q, k) => ({ q, h: hs[k] }))
          .sort((a, b) => a.q[0] + a.q[1] + (a.q[2] + a.q[3]) / 2 - (b.q[0] + b.q[1] + (b.q[2] + b.q[3]) / 2))
          .forEach(({ q: [px, py, w, d], h }) => {
            paintPrism([[px, py], [px + w, py], [px + w, py + d], [px, py + d]], 0, cut ? CUT_Z : h, stone); // prettier-ignore
          });
        return;
      }
      const slits = side => (w, h2, col) => {
        if (side && w > 0.9)
          for (const z of [H * 0.3, H * 0.62]) if (z < h2) paintOpening(w / 2 - 0.08, z, 0.16, 0.7, 'slit', col, {});
      };
      paintPrism(
        square(cx, cy, R),
        0,
        cut ? CUT_Z : H - 0.5,
        Object.assign({ openings: slits, top: cut ? CUT_TOP : undefined }, stone)
      );
      if (cut) return;
      paintPrism(square(cx, cy, R + 0.3), H - 0.5, H, { color, pattern: 'ashlar' });
      paintPiece({
        shape: 'pyramid',
        x: cx - R - 0.45,
        y: cy - R - 0.45,
        z: H,
        w: 2 * R + 0.9,
        d: 2 * R + 0.9,
        h: R * 1.85,
        color: W.cap,
        pattern: 'shingle',
      });
    },
  });
}
/** A stone arch over a road, between two towers. The passage under it stays open. */
function addArch(a, b, W, state) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / L,
    uy = (b[1] - a[1]) / L,
    t = W.thick / 2 + 0.5,
    at = (k, o) => [a[0] + ux * k + uy * o, a[1] + uy * k - ux * o],
    ref = [Math.floor(a[0]), Math.floor(a[1])],
    H = W.height + 1.2,
    broken = state === 'damaged' || state === 'breach' || state === 'rubble',
    color = broken ? char(W.color, 0.28) : W.color,
    z0 = 2.7;
  return addStructure({
    made: ['addArch', a, b, W, state],
    id: 'gate_arch',
    x: ref[0],
    y: ref[1],
    state,
    key: 'a|' + [a, b].flat().join() + '|' + state,
    poly: [at(0, -t), at(L, -t), at(L, t), at(0, t)],
    solids: [],
    h: H,
    imgH: H + 1,
    over: 0.5,
    paint(cut) {
      if (cut) return;
      const P = (k0, k1, o0, o1) =>
          [at(k0, o0), at(k1, o0), at(k1, o1), at(k0, o1)].map(([x, y]) => [x - ref[0], y - ref[1]]),
        stone = {
          color,
          pattern: 'ashlar',
          vines: state === 'vines' ? 0.5 : 0,
          soot: broken ? 0.6 : 0,
          top: '#8b8475',
          topPattern: 'flag',
        };
      // springers narrow the opening step by step, so it reads as an arch
      const n = Math.max(1, Math.round(L)),
        order = [...Array(n * 2).keys()];
      if (ux + uy < 0) order.reverse();
      for (const k of order) {
        const f = Math.abs((k + 0.5) / (n * 2) - 0.5) * 2;
        paintPrism(
          P((k * L) / (n * 2), ((k + 1) * L) / (n * 2), -t, t),
          z0 - Math.round(f * f * f * 6) * 0.2,
          z0 + 0.5,
          stone
        );
      }
      paintPrism(P(0, L, -t, t), z0 + 0.5, H, stone);
      for (const o of uy - ux < 0 ? [t - 0.4, -t] : [-t, t - 0.4])
        for (const k of order) if (!(k & 1) && !(broken && rngAt(7, k) < 0.4)) paintPrism(P((k * L) / (n * 2), ((k + 1.1) * L) / (n * 2), o, o + 0.4), H, H + 0.75, { color, pattern: 'stone' }); // prettier-ignore
    },
  });
}

// ---------- drawing ----------
const STRUCT_BAKES = new Map(), // key -> images, least recently used first
  STRUCT_PX_MAX = 28e6; // pixels of building images to keep (up to 8 bytes each with the dimmed copy)
let structPx = 0;
/** How big a structure's image is, and where the structure's own point (S.x, S.y) falls in it. */
function structFrame(S) {
  let u0 = Infinity,
    u1 = -Infinity,
    s0 = Infinity,
    s1 = -Infinity;
  for (const [x, y] of S.poly) {
    const u = x - S.x - (y - S.y),
      s = x - S.x + (y - S.y);
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    s0 = Math.min(s0, s);
    s1 = Math.max(s1, s);
  }
  u0 = Math.floor(u0 - S.over);
  u1 = Math.ceil(u1 + S.over);
  return {
    u0,
    ox: Math.ceil(-u0 * HW),
    oy: Math.ceil((S.imgH + 0.3) * Z_PX - (s0 - 1) * HH),
    w: Math.ceil((u1 - u0) * HW),
    h: Math.ceil(Math.ceil((S.imgH + 0.3) * Z_PX - (s0 - 1) * HH) + (s1 + 1) * HH),
  };
}
/** Images of a structure: the full view and, once needed, the low stub. Drawn on first use, then shared by key. */
function structImage(S) {
  let B = STRUCT_BAKES.get(S.key);
  if (B) {
    STRUCT_BAKES.delete(S.key);
    STRUCT_BAKES.set(S.key, B);
    return B;
  }
  const { u0, ox, oy, w, h } = structFrame(S);
  const make = cut => {
    const c = bake('struct', w, h, ox, oy, () => {
      faceSeed = 1;
      S.paint(cut);
    });
    BAKED.delete('struct');
    return { c, dim: null, dimAt: -1 };
  };
  B = { u0, ox, oy, w, h, full: make(false), low: null, make };
  STRUCT_BAKES.set(S.key, B);
  structPx += w * h;
  for (const [k, old] of STRUCT_BAKES) {
    if (structPx <= STRUCT_PX_MAX || old === B) break;
    STRUCT_BAKES.delete(k);
    structPx -= old.w * old.h;
  }
  return B;
}
/** Is a party member hidden behind (or standing under) this structure? */
function structHides(S) {
  if (S.h < 1.2) return false;
  for (const m of party) {
    if (m.hp <= 0) continue;
    const u = m.x - m.y,
      s = m.x + m.y - (m.z || 0) * 2;
    if (u < S.u0 - 0.6 || u > S.u1 + 0.6) continue;
    const span = polySpan(S.poly, clamp(u, S.u0 + 0.01, S.u1 - 0.01));
    if (span && s < span[1] && s > span[1] - 2 * S.h - 0.5) return true;
  }
  return false;
}
const drawnStructs = []; // on screen this frame, for the depth fix-up of bodies
let structT = 0;
/**
 * Draw the images of structures just beyond the screen ahead of time, a few ms per frame, so walking never stalls.
 * Everything within reach counts as recently used, so the images that get dropped are the far ones.
 */
function prebakeStructures(ms, reach) {
  const t0 = performance.now();
  let px = 0;
  for (const S0 of structures)
    for (const S of S0.parts || [S0]) {
      if (S.bx1 < camX - reach || S.bx0 > camX + reach || S.by1 < camY - reach || S.by0 > camY + reach) continue;
      const known = STRUCT_BAKES.has(S.key);
      if (!known && (px > STRUCT_PX_MAX * 0.7 || performance.now() - t0 > ms)) continue;
      const B = structImage(S);
      px += B.w * B.h;
    }
}
/** Queue the strips of every structure on screen. */
function queueStructures(x0, x1, y0, y1) {
  if (!structures.length) return;
  prebakeStructures(3, 42);
  drawnStructs.length = 0;
  dimPaints = 3;
  const dt = clamp(time - structT, 0, 0.1);
  structT = time;
  for (const S0 of structures)
    for (const S of S0.parts || [S0]) {
      if (S.bx1 < x0 || S.bx0 > x1 || S.by1 < y0 || S.by0 > y1) continue;
      const sx = Math.round(sxOf(S.x, S.y)),
        sy = Math.round(syOf(S.x, S.y));
      // rough cull before the image exists
      if (sxOf(S.bx1, S.by0) < -60 || sxOf(S.bx0, S.by1) > VW + 60) continue;
      if (syOf(S.bx1, S.by1) < -60 || syOf(S.bx0, S.by0) - (S.imgH + 1) * Z_PX > VH) continue;
      let known = false;
      outer: for (let ty = Math.max(0, Math.floor(S.by0)); ty <= Math.min(MH - 1, Math.floor(S.by1)); ty++)
        for (let tx = Math.max(0, Math.floor(S.bx0)); tx <= Math.min(MW - 1, Math.floor(S.bx1)); tx++)
          if (seen[ty * MW + tx]) {
            known = true;
            break outer;
          }
      if (!known) continue;
      const B = structImage(S),
        hide = structHides(S) ? 1 : 0;
      S.fade += (hide - S.fade) * (1 - Math.exp(-14 * dt));
      if (Math.abs(hide - S.fade) < 0.02) S.fade = hide;
      if (S.fade > 0 && !B.low) B.low = B.make(true);
      if (!S.keys) structKeys(S, B);
      S.kx = B.u0 + S.x - S.y; // u of the first strip
      const stripVis = structStripFog(S, B, S.keys.length);
      drawnStructs.push(S);
      // the low stub has its own outline, so a building that is fading is copied by its footprint alone
      const rows = S.fade ? null : stripRows(B);
      for (let k = 0; k < S.keys.length; k++) {
        const px = sx - B.ox + k * HW;
        if (px > VW || px + HW < 0) continue;
        const top = rows ? Math.max(S.tops[k], rows[k * 2]) : S.tops[k],
          end = rows ? Math.min(S.ends[k], rows[k * 2 + 1]) : S.ends[k];
        if (end <= top) continue;
        const o = dpush(S.keys[k]);
        o.struct = B;
        o.k = k;
        o.w = HW;
        o.x = px;
        o.y = sy - B.oy;
        o.v = stripVis[k];
        o.fade = S.fade;
        o.top = top;
        o.hgt = end - top;
      }
      if (S.owner) S.owner.fade = Math.max(...S.owner.parts.map(q => q.fade));
    }
}
/**
 * The first and one past the last row with anything on it, for each strip column of a building's image. About half of a
 * column's height is empty air above the roof and ground below the walls, and copying it costs as much as the rest.
 * Read back once per image.
 */
function stripRows(B) {
  if (B.rows) return B.rows;
  const { w, h } = B,
    px = new Uint32Array(B.full.c.getContext('2d').getImageData(0, 0, w, h).data.buffer),
    R = (B.rows = []);
  for (let x0 = 0; x0 < w; x0 += HW) {
    const x1 = Math.min(w, x0 + HW),
      used = y => {
        for (let i = y * w + x0, e = y * w + x1; i < e; i++) if (px[i]) return true;
        return false;
      };
    let top = 0,
      end = h;
    while (top < end && !used(top)) top++;
    while (end > top && !used(end - 1)) end--;
    R.push(top, end);
  }
  return R;
}
/** Sort key of each strip (the front edge of the footprint there) and the part of the image it covers. */
function structKeys(S, B) {
  const n = Math.round(B.w / HW),
    o = Math.ceil(S.over) + 1;
  S.keys = [];
  S.tops = [];
  S.ends = [];
  for (let k = 0; k < n; k++) {
    const u = clamp(B.u0 + S.x - S.y + k + 0.5, S.u0 + 0.05, S.u1 - 0.05),
      [lo, hi] = polySpan(S.poly, u) || [S.x + S.y, S.x + S.y];
    S.keys.push(S.flat ? lo + 0.02 : hi - 0.02);
    S.tops.push(Math.max(0, Math.floor(B.oy + (lo - S.x - S.y - o) * HH - (S.imgH + 0.3) * Z_PX)));
    S.ends.push(Math.min(B.h, Math.ceil(B.oy + (hi - S.x - S.y + o) * HH)));
  }
}
/**
 * The image as it looks under full fog. The fog level creeps at dusk and dawn, so only a few images are redone per
 * frame and the rest stay a shade behind; redoing every building on screen at once was a visible hitch.
 */
let structStripVis = new Float32Array(0); // per-strip fog, reused by queueStructures
/** Max fog visibility on each vertical strip from the tiles under that strip only. */
function structStripFog(S, B, n) {
  if (structStripVis.length < n) structStripVis = new Float32Array(Math.max(n, structStripVis.length * 2 || 32));
  structStripVis.fill(0, 0, n);
  const baseU = B.u0 + S.x - S.y,
    E = polyEdges(S.poly);
  for (let ty = Math.max(0, Math.floor(S.by0)); ty <= Math.min(MH - 1, Math.floor(S.by1)); ty++)
    for (let tx = Math.max(0, Math.floor(S.bx0)); tx <= Math.min(MW - 1, Math.floor(S.bx1)); tx++) {
      if (!insideEdges(E, tx + 0.5, ty + 0.5)) continue;
      const k = clamp(Math.floor(tx - ty - baseU), 0, n - 1),
        v = fogVisTile(tx, ty);
      if (v > structStripVis[k]) structStripVis[k] = v;
    }
  return structStripVis;
}
let dimPaints = 0; // left this frame, set by queueStructures
function dimImage(img, dim) {
  if (img.dimAt !== dim && (!img.dim || dimPaints > 0)) {
    dimPaints--;
    const c = img.dim || (img.dim = document.createElement('canvas'));
    c.width = img.c.width;
    c.height = img.c.height;
    const g = c.getContext('2d');
    g.drawImage(img.c, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = dim;
    g.fillStyle = '#0a0908';
    g.fillRect(0, 0, c.width, c.height);
    img.dimAt = dim;
  }
  return img.dim;
}
let drawBox = new Float32Array(0); // left, right, top, bottom of each sorted draw, for joinStrips
/**
 * Join neighbouring strips of a building into one wider copy. A strip may join an earlier neighbour when nothing sorted
 * between the two touches it on screen, so the picture is the same with a fraction of the draw calls.
 */
function joinStrips() {
  if (!drawnStructs.length) return;
  const n = draws.length;
  if (drawBox.length < n * 4) drawBox = new Float32Array(n * 8);
  const R = drawBox,
    open = new Map(); // image -> its runs so far
  for (let i = 0; i < n; i++) {
    const o = draws[i];
    let l = -1e9,
      r = 1e9,
      t = -1e9,
      b = 1e9; // anything of unknown size blocks every join across it
    if (o.struct) {
      l = o.x;
      r = o.x + o.w;
      t = o.y + o.top;
      b = t + o.hgt;
    } else if (o.plant || o.tile === 2 || o.ent) {
      const e = o.ent || o,
        half = o.ent ? 0 : 0.5,
        sx = sxOf(e.x + half, e.y + half),
        sy = syOf(e.x + half, e.y + half) - (o.ent ? e.z || 0 : o.ez || 0) * Z_PX,
        w = o.plant ? 70 : o.ent ? 150 : 220;
      l = sx - w;
      r = sx + w;
      t = sy - (o.plant ? 120 : o.ent ? 220 : 420);
      b = sy + (o.ent ? 90 : 60);
    }
    R[i * 4] = l;
    R[i * 4 + 1] = r;
    R[i * 4 + 2] = t;
    R[i * 4 + 3] = b;
    if (!o.struct) continue;
    let runs = open.get(o.struct);
    if (!runs) open.set(o.struct, (runs = []));
    let joined = false;
    for (let q = runs.length - 1; q >= 0 && !joined; q--) {
      const at = runs[q],
        a = draws[at],
        right = a.x + a.w === o.x;
      if ((!right && o.x + o.w !== a.x) || a.y !== o.y || a.v !== o.v || a.fade !== o.fade) continue;
      const top = Math.min(a.top, o.top),
        end = Math.max(a.top + a.hgt, o.top + o.hgt),
        jl = Math.min(a.x, l),
        jr = Math.max(a.x + a.w, r);
      let clear = true;
      for (let j = (at + 1) * 4; j < i * 4 && clear; j += 4)
        clear = R[j] >= jr || R[j + 1] <= jl || R[j + 2] >= o.y + end || R[j + 3] <= o.y + top;
      if (!clear) continue;
      if (!right) {
        a.k = o.k;
        a.x = o.x;
      }
      a.w += o.w;
      a.top = top;
      a.hgt = end - top;
      o.w = 0; // drawn with its neighbour
      joined = true;
    }
    if (!joined) runs.push(i);
  }
}
function drawStructStrip(o) {
  if (!o.w) return;
  const B = o.struct,
    sx = o.k * HW,
    top = o.top,
    h = o.hgt,
    dim = +(1 - fogDim).toFixed(2),
    paste = (c, a) => {
      ctx.globalAlpha = a;
      ctx.drawImage(c, sx, top, o.w, h, o.x, o.y + top, o.w, h);
    },
    put = (img, a) => {
      if (o.v < 1 && dim > 0) paste(dimImage(img, dim), a);
      if (o.v > 0 || dim <= 0) paste(img.c, a * (dim <= 0 ? 1 : o.v));
    };
  if (o.fade > 0) put(B.low, 1);
  put(B.full, 1 - 0.78 * o.fade);
  ctx.globalAlpha = 1;
}
/** Keep a body in front of or behind the strips it overlaps on screen (called from resolveEntDepth). */
function depthStructs() {
  for (const S of drawnStructs) {
    if (dsil.u1 < S.u0 || dsil.u0 > S.u1) continue;
    const span = polySpan(S.poly, clamp(dsil.x - dsil.y, S.u0 + 0.01, S.u1 - 0.01));
    if (!span) continue;
    if (S.flat) {
      // a floor: whoever is on it or in front of it draws after it, whoever is behind it before it
      const a = Math.max(0, Math.floor(dsil.u0 - S.kx)),
        b = Math.min(S.keys.length - 1, Math.floor(dsil.u1 - S.kx));
      for (let k = a; k <= b; k++)
        if (dsil.x + dsil.y >= span[0]) dsil.lo = Math.max(dsil.lo, S.keys[k]);
        else dsil.hi = Math.min(dsil.hi, S.keys[k]);
      continue;
    }
    const front = dsil.x + dsil.y >= (span[0] + span[1]) / 2 && !(S.solids && !S.solids.length),
      a = Math.max(0, Math.floor(dsil.u0 - S.kx)),
      b = Math.min(S.keys.length - 1, Math.floor(dsil.u1 - S.kx));
    for (let k = a; k <= b; k++) {
      if (front && dsil.x + dsil.y >= span[1] - 0.02) dsil.lo = Math.max(dsil.lo, S.keys[k]);
      else if (dsil.x + dsil.y < span[1]) dsil.hi = Math.min(dsil.hi, S.keys[k]);
    }
  }
}
