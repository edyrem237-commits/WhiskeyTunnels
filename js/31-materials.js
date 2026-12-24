// Materials for prefab props: wood, crates, canvas, cloth, metal, straw and bare stone, painted onto a box by `tex`.
// Each textured box is drawn once into a small canvas and reused.
/** Streaks and the odd knot running along the longer side of a face. */
function grain(w, h, p, col, rng) {
  const along = w >= h,
    L = along ? w : h,
    T = along ? h : w,
    bar = (a, b, l, t) => (along ? fillBar(a, b, l, t) : fillBar(b, a, t, l));
  for (let k = 0; k < Math.max(2, L * T * 26); k++) {
    ctx.fillStyle = col(p.color, rng() < 0.6 ? 0.76 + rng() * 0.12 : 1.1 + rng() * 0.1);
    bar(rng() * L - 0.1, rng() * T, 0.15 + rng() * 0.4, 0.024);
  }
  if (T < 0.24) return;
  for (let k = 0; k < L * T * 1.6; k++) {
    const a = rng() * (L - 0.1),
      b = rng() * (T - 0.08);
    ctx.fillStyle = col(p.color, 0.6);
    bar(a, b, 0.09, 0.06);
    ctx.fillStyle = col(p.color, 0.85);
    bar(a + 0.025, b + 0.018, 0.04, 0.025);
  }
}
Object.assign(PATTERNS, {
  grain,
  /** Boards with grain, nailed at the ends. */
  crate(w, h, p, col, rng) {
    grain(w, h, p, col, rng);
    ctx.fillStyle = col(p.color, 0.5);
    for (let b = 0.17; b < h - 0.05; b += 0.17) fillBar(0, b, w, 0.025);
    ctx.fillStyle = col(p.color, 1.16);
    fillBar(0, 0, 0.055, h);
    fillBar(w - 0.055, 0, 0.055, h);
  },
  /** Tent cloth: woven flecks, a hem, and a stitched seam where one breadth meets the next. */
  canvas(w, h, p, col, rng) {
    for (let k = 0; k < w * h * 34; k++) {
      ctx.fillStyle = col(p.color, 0.9 + rng() * 0.17);
      fillBar(rng() * w, rng() * h, 0.05 + rng() * 0.16, 0.024);
    }
    ctx.fillStyle = col(p.color, 0.72);
    fillBar(w - 0.03, 0, 0.03, h);
    for (let b = 0.03; b < h; b += 0.09) fillBar(w - 0.075, b, 0.025, 0.045);
    ctx.fillStyle = col(p.color, 0.84);
    fillBar(0, 0, w, 0.03);
  },
  /** Woven cloth with a stitched hem. */
  cloth(w, h, p, col, rng) {
    for (let k = 0; k < w * h * 60; k++) {
      ctx.fillStyle = col(p.color, 0.82 + rng() * 0.34);
      if (rng() < 0.5) fillBar(rng() * w, rng() * h, 0.08, 0.022);
      else fillBar(rng() * w, rng() * h, 0.022, 0.08);
    }
    ctx.fillStyle = col(p.color, 0.68);
    for (const b of [0.045, h - 0.065]) fillBar(0, b, w, 0.02);
    for (const a of [0.045, w - 0.065]) fillBar(a, 0, 0.02, h);
  },
  /** Worked metal: a bright edge, hammer marks and a little rust. */
  metal(w, h, p, col, rng) {
    for (let k = 0; k < w * h * 26; k++) {
      ctx.fillStyle = rng() < 0.2 ? col('#7a5238', 0.95) : col(p.color, 0.82 + rng() * 0.36);
      fillBar(rng() * w, rng() * h, 0.05, 0.04);
    }
    ctx.fillStyle = col(p.color, 1.3);
    fillBar(0, h - 0.025, w, 0.025);
  },
  straw(w, h, p, col, rng) {
    ctx.lineCap = 'butt';
    for (let k = 0; k < w * h * 110; k++) {
      ctx.strokeStyle = col(p.color, 0.68 + rng() * 0.52);
      const a = rng() * w,
        b = rng() * h;
      beam(a, b, a + (rng() - 0.5) * 0.1, b + 0.14, 0.022);
    }
  },
  /** Bare weathered stone, for pieces too small to show courses. */
  rock(w, h, p, col, rng) {
    for (let k = 0; k < w * h * 24; k++) {
      ctx.fillStyle = col(p.color, 0.8 + rng() * 0.32);
      fillBar(rng() * w, rng() * h, 0.04 + rng() * 0.1, 0.035);
    }
  },
});
/**
 * One prefab box with its `tex` painted on, drawn once and reused. `cutE` and `cutS` say the box carries on into the
 * next tile: that face is left out, and the box runs a hair under the next piece so no seam shows.
 */
function texturedBox(bx) {
  const tx = Math.floor(bx.x0 + 1e-6),
    ty = Math.floor(bx.y0 + 1e-6),
    r = n => +n.toFixed(3),
    x0 = r(bx.x0 - tx),
    y0 = r(bx.y0 - ty),
    x1 = r(bx.x1 - tx + (bx.cutE ? 0.02 : 0)),
    y1 = r(bx.y1 - ty + (bx.cutS ? 0.02 : 0)),
    lo = Math.round(bx.z0 * Z_PX),
    h = Math.max(1, Math.round(bx.z1 * Z_PX) - lo),
    v = texHash(tx, ty),
    key = ['box', x0, y0, x1, y1, h, bx.color, bx.tex, bx.cutE, bx.cutS, v].join(),
    ox = Math.ceil((y1 - x0) * HW) + 2,
    oy = Math.ceil(h - (x0 + y0) * HH) + 2;
  const c = bake(key, ox + Math.ceil((x1 - y0) * HW) + 2, oy + Math.ceil((x1 + y1) * HH) + 2, ox, oy, () => {
    const z = h / Z_PX,
      side = { color: bx.color, pattern: bx.tex },
      // looking down on masonry you see its worn upper face, not the courses
      top = { color: bx.color, pattern: bx.tex === 'stone' ? 'rock' : bx.tex },
      wide = x1 - x0,
      deep = y1 - y0,
      face = (w, d) => [[0, 0], [w, 0], [w, d], [0, d]]; // prettier-ignore
    faceSeed = 17 + v * 3;
    if (!bx.cutS) paintFace([x1, y1, 0], [-1, 0, 0], [0, 0, 1], face(wide, z), side, null);
    if (!bx.cutE) paintFace([x1, y0, 0], [0, 1, 0], [0, 0, 1], face(deep, z), side, null);
    paintFace([x0, y0, z], [1, 0, 0], [0, 1, 0], face(wide, deep), top, null);
  });
  ctx.drawImage(c, Math.round(sxOf(tx, ty) - c.ox), Math.round(syOf(tx, ty) - lo - c.oy));
}
