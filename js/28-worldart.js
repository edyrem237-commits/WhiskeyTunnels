// Campaign: the painted land of the hex world map (woods, hills, ranges, dunes, a wavy coast).
// Placeholder shapes only, drawn once into a canvas and redrawn only when the map or the window changes.
// The map is seen from a tilt: the ground is squashed by HEX_TILT (js/28-campaign.js), what stands on it is not.
// js/28-campaign.js lays the outlines and tags over it.

/** @type {{ key: string, c: HTMLCanvasElement | null }} */
const worldArt = { key: '', c: null };
const HEX_H = Math.sqrt(3);

/** Draw the land under the world map screen, laid out by worldMapLayout(). Hexes not in `lit` are shaded. */
function drawWorldArt(L, lit) {
  const k = renderScale,
    pad = L.s * 0.5,
    w = Math.ceil(L.s * (HEX_COLS * 1.5 + 1.5)),
    h = Math.ceil(L.s * (HEX_H * HEX_TILT * (HEX_ROWS + 0.5) + HEX_SLAB + 1)),
    key = [
      L.s.toFixed(2),
      k,
      [...HEXES.values()].map(x => x.id + x.t + (lit.has(x.id) ? '*' : '')).join(),
      [...worldRivers()].join(),
    ].join('|');
  if (worldArt.key !== key || !worldArt.c) {
    const c = worldArt.c || document.createElement('canvas');
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(h * k);
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    paintWorld(g, L.s, pad, lit);
    worldArt.c = c;
    worldArt.key = key;
  }
  ctx.drawImage(worldArt.c, L.x - pad, L.y - pad, worldArt.c.width / k, worldArt.c.height / k);
}

/** While set, everything is painted in shade: hexes that are out of reach for now. */
let artShaded = false;
const ART_SHADE = 0.34;
/** @type {Map<string, string>} */
const artInks = new Map();
/** The colour to paint with: as given, or darkened while artShaded is set. */
function artInk(color) {
  if (!artShaded || typeof color !== 'string') return color;
  let ink = artInks.get(color);
  if (!ink) {
    const c =
      color[0] === '#' ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) : color.match(/[\d.]+/g).map(Number);
    const mix = [12, 10, 10].map((v, i) => Math.round(c[i] + (v - c[i]) * ART_SHADE));
    ink = 'rgba(' + mix.join() + ',' + (c[3] ?? 1) + ')';
    artInks.set(color, ink);
  }
  return ink;
}
/** A filled straight-edged shape from a flat list of x, y pairs. */
function artPoly(g, color, p) {
  g.fillStyle = artInk(color);
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath();
  g.fill();
}
function artOval(g, color, x, y, rx, ry = rx) {
  g.fillStyle = artInk(color);
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}
function artLine(g, color, width, p) {
  g.strokeStyle = artInk(color);
  g.lineWidth = width;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
}
/** #rrggbb lightened (k > 0) or darkened (k < 0). */
function artShade(hex, k) {
  const n = parseInt(hex.slice(1), 16),
    f = v => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
}
/** A random point inside a flat-top hex of radius r around (0, 0). */
function artSpot(rng, r) {
  for (;;) {
    const x = (rng() * 2 - 1) * r,
      y = ((rng() * 2 - 1) * r * HEX_H) / 2;
    if (Math.abs(x) * HEX_H + Math.abs(y) <= r * HEX_H) return [x, y];
  }
}

// ---------- the things that stand on the land; each is (g, x, y, size, rng) with (x, y) at its foot ----------
function artPine(g, x, y, h) {
  artOval(g, 'rgba(0,0,0,.28)', x + h * 0.14, y, h * 0.34, h * 0.13);
  for (const [base, top, half] of [
    [0, 0.72, 0.34],
    [0.34, 1, 0.26],
  ]) {
    artPoly(g, '#2d5232', [x - h * half, y - h * base, x, y - h * top, x, y - h * base]);
    artPoly(g, '#172d1d', [x, y - h * base, x, y - h * top, x + h * half, y - h * base]);
  }
}
function artOak(g, x, y, h, rng) {
  const leaf = rng() < 0.8 ? '#3d6130' : '#6a6a2c';
  artOval(g, 'rgba(0,0,0,.28)', x + h * 0.16, y, h * 0.4, h * 0.14);
  g.fillStyle = artInk('#2a1d14');
  g.fillRect(x - h * 0.05, y - h * 0.28, h * 0.1, h * 0.28);
  artOval(g, artShade(leaf, -0.34), x, y - h * 0.52, h * 0.38, h * 0.34);
  artOval(g, leaf, x - h * 0.07, y - h * 0.6, h * 0.27, h * 0.23);
  artOval(g, artShade(leaf, 0.14), x - h * 0.13, y - h * 0.68, h * 0.12, h * 0.1);
}
function artBush(g, x, y, h) {
  artOval(g, 'rgba(0,0,0,.22)', x + h * 0.2, y, h * 0.7, h * 0.25);
  artOval(g, '#4a5a28', x, y - h * 0.3, h * 0.6, h * 0.4);
  artOval(g, '#72803a', x - h * 0.15, y - h * 0.45, h * 0.3, h * 0.2);
}
function artTuft(g, x, y, h) {
  artLine(g, '#a3ac5c', 1, [x - h * 0.6, y - h * 0.7, x, y, x, y - h, x, y, x + h * 0.6, y - h * 0.7]);
}
/** A round green or brown hill, lit from the left. `ground` is the terrain colour under it. */
function artHill(g, x, y, w, ground) {
  const h = w * 0.42;
  artOval(g, 'rgba(0,0,0,.2)', x + w * 0.2, y, w * 0.62, h * 0.24);
  const foot = h * 0.2;
  g.fillStyle = artInk(artShade(ground, 0.14));
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.bezierCurveTo(x - w * 0.3, y - h * 1.25, x + w * 0.24, y - h * 1.25, x + w / 2, y);
  g.quadraticCurveTo(x, y + foot * 2, x - w / 2, y);
  g.fill();
  g.fillStyle = artInk(artShade(ground, -0.18));
  g.beginPath();
  g.moveTo(x + w / 2, y);
  g.bezierCurveTo(x + w * 0.36, y - h * 0.68, x + w * 0.2, y - h * 0.93, x, y - h * 0.94);
  g.quadraticCurveTo(x + w * 0.26, y - h * 0.5, x + w * 0.1, y + foot * 0.94);
  g.quadraticCurveTo(x + w * 0.34, y + foot * 0.8, x + w / 2, y);
  g.fill();
}
function artPeak(g, x, y, h, rng) {
  const l = h * (0.62 + rng() * 0.16),
    r = h * (0.62 + rng() * 0.16),
    tx = x + h * (rng() - 0.5) * 0.24,
    ty = y - h,
    mx = tx + h * 0.08;
  artOval(g, 'rgba(0,0,0,.25)', x + h * 0.24, y, r, h * 0.14);
  artPoly(g, '#99928a', [x - l, y, tx - l * 0.34, ty + h * 0.42, tx, ty, mx, y - h * 0.48, x, y + h * 0.13]);
  artPoly(g, '#4a4541', [tx, ty, tx + r * 0.3, ty + h * 0.34, x + r, y, x, y + h * 0.13, mx, y - h * 0.48]);
  // snow: the top third, with a ragged lower edge
  const sx = tx - l * 0.25,
    sy = ty + h * 0.31,
    ex = tx + r * 0.27,
    ey = ty + h * 0.31;
  artPoly(g, '#eeeae2', [
    sx,
    sy,
    tx,
    ty,
    mx,
    ty + h * 0.36,
    tx - h * 0.04,
    ty + h * 0.24,
    tx - h * 0.13,
    sy + h * 0.06,
  ]);
  artPoly(g, '#aeb4bd', [tx, ty, ex, ey, tx + h * 0.14, ey - h * 0.07, mx, ty + h * 0.36]);
}
function artDune(g, x, y, w) {
  const h = w * 0.26;
  g.fillStyle = artInk('#d8bd7e');
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.quadraticCurveTo(x, y - h * 2, x + w / 2, y);
  g.quadraticCurveTo(x, y - h * 0.6, x - w / 2, y);
  g.fill();
  g.fillStyle = artInk('#8f7442');
  g.beginPath();
  g.moveTo(x + w * 0.06, y - h);
  g.quadraticCurveTo(x + w * 0.3, y - h * 0.8, x + w / 2, y);
  g.quadraticCurveTo(x + w * 0.22, y - h * 0.3, x - w * 0.02, y - h * 0.3);
  g.fill();
}
function artRock(g, x, y, h) {
  artOval(g, 'rgba(0,0,0,.22)', x + h * 0.3, y, h, h * 0.3);
  artPoly(g, '#8d857a', [x - h, y, x - h * 0.4, y - h * 0.9, x + h * 0.2, y - h * 0.6, x, y]);
  artPoly(g, '#564f47', [x, y, x + h * 0.2, y - h * 0.6, x + h * 0.7, y]);
}
function artCactus(g, x, y, h) {
  artOval(g, 'rgba(0,0,0,.22)', x + h * 0.2, y, h * 0.3, h * 0.1);
  artLine(g, '#4f6b3a', Math.max(1, h * 0.18), [x, y, x, y - h]);
  artLine(g, '#4f6b3a', Math.max(1, h * 0.13), [x - h * 0.3, y - h * 0.75, x - h * 0.3, y - h * 0.45, x, y - h * 0.45]);
  artLine(g, '#4f6b3a', Math.max(1, h * 0.13), [x + h * 0.3, y - h * 0.9, x + h * 0.3, y - h * 0.6, x, y - h * 0.6]);
}
function artSnag(g, x, y, h) {
  artLine(g, '#140b0a', Math.max(1, h * 0.14), [x, y, x, y - h]);
  artLine(g, '#140b0a', 1, [x - h * 0.4, y - h * 0.85, x, y - h * 0.45, x + h * 0.35, y - h * 0.95]);
}
/** A cottage seen from its corner: the gable end on the left, the long wall and roof running back to the right. */
function artHouse(g, x, y, w) {
  const at = p => p.map((v, i) => (i % 2 ? y : x) + v * w);
  artOval(g, 'rgba(0,0,0,.3)', x + w * 0.22, y - w * 0.02, w * 0.68, w * 0.2);
  artPoly(g, '#a89c88', at([-0.05, 0.08, 0.6, -0.14, 0.6, -0.56, -0.05, -0.34]));
  artPoly(g, '#eae2d1', at([-0.55, -0.1, -0.05, 0.08, -0.05, -0.34, -0.3, -0.77, -0.55, -0.52]));
  artPoly(g, '#2a1d14', at([-0.39, -0.04, -0.21, 0.02, -0.21, -0.26, -0.39, -0.32]));
  artPoly(g, '#4a3a2a', at([0.2, -0.2, 0.36, -0.25, 0.36, -0.4, 0.2, -0.35]));
  artPoly(g, '#9c5440', at([-0.3, -0.84, 0.35, -1.05, 0.68, -0.52, 0.01, -0.27]));
  artPoly(g, '#62301f', at([-0.3, -0.84, 0.01, -0.27, -0.05, -0.27, -0.3, -0.7, -0.57, -0.43, -0.62, -0.47]));
}
/** The lair: square towers seen from their corners, with a lit gate. (x, y) is the middle of its ground. */
function artLair(g, x, y, s) {
  const glow = g.createRadialGradient(x, y, 0, x, y, s * 0.95);
  glow.addColorStop(0, 'rgba(225,75,75,.5)');
  glow.addColorStop(1, 'rgba(225,75,75,0)');
  artOval(g, /** @type {any} */ (glow), x, y, s * 0.95, s * 0.95 * HEX_TILT);
  const at = p => p.map((v, i) => (i % 2 ? y : x) + v * s);
  const tower = (cx, foot, r, h, spire) => {
    const top = foot - h;
    artPoly(g, '#4a2626', at([cx - r, foot - r * 0.4, cx, foot, cx, top, cx - r, top - r * 0.4]));
    artPoly(g, '#1c0f0f', at([cx, foot, cx + r, foot - r * 0.4, cx + r, top - r * 0.4, cx, top]));
    artPoly(g, '#5c2c2a', at([cx - r * 1.25, top - r * 0.4, cx, top + r * 0.12, cx, top - spire]));
    artPoly(g, '#261212', at([cx, top + r * 0.12, cx + r * 1.25, top - r * 0.4, cx, top - spire]));
    artPoly(
      g,
      '#ff8a5c',
      at([cx - r * 0.6, top + h * 0.34, cx - r * 0.35, top + h * 0.38, cx - r * 0.47, top + h * 0.18])
    );
  };
  tower(0.02, 0.02, 0.2, 0.52, 0.42);
  tower(-0.42, 0.16, 0.14, 0.38, 0.32);
  tower(0.44, 0.16, 0.14, 0.38, 0.32);
  artPoly(g, '#3a1d1d', at([-0.36, 0.14, 0, 0.32, 0, 0.02, -0.36, -0.14]));
  artPoly(g, '#170d0d', at([0, 0.32, 0.38, 0.14, 0.38, -0.14, 0, 0.02]));
  artPoly(g, '#e14b4b', at([-0.24, 0.2, -0.1, 0.27, -0.1, 0.1, -0.17, 0.0, -0.24, 0.05]));
}

// ---------- shared edges (Wang tiling): both hexes of a pair read one edge, so what crosses it always matches ----------
/** The edge i (0 = lower right, going clockwise) of hex t: its ends, middle and seed, the same from either side. */
function artEdge(t, i, s) {
  const corner = k => [t.x + Math.cos((k * Math.PI) / 3) * s, t.y + Math.sin((k * Math.PI) / 3) * s],
    p = corner(i),
    q = corner(i + 1),
    a = (i * Math.PI) / 3 + Math.PI / 6,
    // the middle in half-radius and half-row steps, whole numbers whatever the window size
    u = Math.round(hexCenter(t.h).x * 4 + Math.cos(a) * HEX_H * Math.cos(Math.PI / 6) * 2),
    v = Math.round((hexCenter(t.h).y * 4) / HEX_H + Math.sin(a) * 2),
    flip = p[0] > q[0] + 0.01 || (Math.abs(p[0] - q[0]) <= 0.01 && p[1] > q[1]);
  return {
    from: flip ? q : p,
    to: flip ? p : q,
    flip,
    mx: (p[0] + q[0]) / 2,
    my: (p[1] + q[1]) / 2,
    out: [Math.cos(a), Math.sin(a)],
    seed: (u * 73856093) ^ (v * 19349663),
  };
}
/**
 * A ragged line along an edge, from corner i to corner i + 1. It starts and ends on the corners, so tiles still fit.
 * With `coast`, it only bulges out into the sea.
 */
function artRagged(t, i, s, coast) {
  const e = artEdge(t, i, s),
    rng = mulberry32(e.seed),
    dx = e.to[0] - e.from[0],
    dy = e.to[1] - e.from[1];
  let off = [0, 0];
  for (let amp = s * 0.2; off.length < 17; amp *= 0.6)
    off = off.flatMap((v, k) => (k + 1 < off.length ? [v, (v + off[k + 1]) / 2 + (rng() - 0.5) * 2 * amp] : [v]));
  // the normal of the canonical direction, turned to point out of this hex for a coast
  let nx = -dy / s,
    ny = dx / s;
  if (coast && nx * e.out[0] + ny * e.out[1] < 0) [nx, ny] = [-nx, -ny];
  const line = off.map((v, k) => {
    const f = k / (off.length - 1),
      d = coast ? Math.abs(v) : v;
    return [e.from[0] + dx * f + nx * d, e.from[1] + dy * f + ny * d];
  });
  return e.flip ? line.reverse() : line;
}

// ---------- the whole map ----------
/**
 * Paint every hex into g, hex radius s, with the map's corner at (pad, pad). The ground is worked out as if seen from
 * straight above and painted through a squashed view; standing things are moved to their spot and painted upright.
 */
function paintWorld(g, s, pad, lit) {
  const tiles = [...HEXES.values()].map(h => {
      const p = hexCenter(h);
      return {
        h,
        x: pad + p.x * s,
        y: pad / HEX_TILT + p.y * s,
        dark: h.t !== '~' && h.t !== 'L' && !lit.has(h.id),
        rng: mulberry32((h.c * 73856093) ^ (h.r * 19349663)),
        ground: h.t === 'H' ? '#76803f' : (CAMPAIGN.terrain[h.t] || {}).color || '#555555',
      };
    }),
    land = tiles.filter(t => t.h.t !== '~'),
    sea = tiles.filter(t => t.h.t === '~');
  const hexAt = (x, y, r) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r);
    g.closePath();
  };
  const fillHex = (t, color, r) => {
    hexAt(t.x, t.y, r);
    g.fillStyle = color;
    g.fill();
  };
  g.lineCap = 'round';

  // the six neighbours of each hex, by edge; undefined off the map
  const next = (t, i) => {
    const a = (i * Math.PI) / 3 + Math.PI / 6,
      nx = t.x + Math.cos(a) * s * HEX_H,
      ny = t.y + Math.sin(a) * s * HEX_H;
    return tiles.find(q => Math.abs(q.x - nx) < s * 0.3 && Math.abs(q.y - ny) < s * 0.3);
  };
  const around = new Map(tiles.map(t => [t, [0, 1, 2, 3, 4, 5].map(i => next(t, i))]));
  // each hex's outline: straight where the ground carries on, ragged where it meets sea or another ground
  const outlines = new Map(
    land.map(t => [
      t,
      around.get(t).flatMap((q, i) => {
        if (q && (q.h.t === '~' || q.ground !== t.ground)) return artRagged(t, i, s, q.h.t === '~');
        const a = (i * Math.PI) / 3;
        return [[t.x + Math.cos(a) * s, t.y + Math.sin(a) * s]];
      }),
    ])
  );
  const trace = pts => {
    g.beginPath();
    for (const [x, y] of pts) g.lineTo(x, y);
    g.closePath();
  };
  g.save();
  g.scale(1, HEX_TILT);
  // the map is a slab: its near rim shows earth under the land and deep water under the sea
  const corner = (t, i) => [t.x + Math.cos((i * Math.PI) / 3) * s, t.y + Math.sin((i * Math.PI) / 3) * s];
  for (const t of tiles)
    around.get(t).forEach((q, i) => {
      if (q || i > 2) return;
      const [ax, ay] = corner(t, i),
        [bx, by] = corner(t, i + 1),
        wall = (from, to, color) => {
          const u = (from * s * HEX_SLAB) / HEX_TILT,
            v = (to * s * HEX_SLAB) / HEX_TILT;
          artPoly(g, color, [ax, ay + u, bx, by + u, bx, by + v, ax, ay + v]);
        },
        ground = t.h.t === '~' ? '#1c384b' : t.ground,
        light = [-0.62, -0.5, -0.38][i];
      artShaded = t.dark;
      wall(0, 1, artShade(ground, light));
      if (t.h.t !== '~') wall(0.38, 1, artShade('#5a4636', light + 0.12));
    });
  artShaded = false;
  // the sea, darker away from shore
  for (const t of sea) fillHex(t, '#1c384b', s + 0.6);
  g.save();
  g.beginPath();
  for (const t of sea) {
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g[i ? 'lineTo' : 'moveTo'](t.x + Math.cos(a) * (s + 0.6), t.y + Math.sin(a) * (s + 0.6));
    }
    g.closePath();
  }
  g.clip();
  // surf and shallows along the coast; the land stands a little above the sea, so near shores show a low bank
  const bank = (s * 0.08) / HEX_TILT;
  g.lineJoin = 'round';
  for (const [width, color] of /** @type {[number, string][]} */ ([
    [s * 0.6, 'rgba(70,130,150,.22)'],
    [s * 0.36, 'rgba(96,160,170,.3)'],
    [5.2, '#b9d3cf'],
    [2.8, '#a8966a'],
  ]))
    for (const t of land)
      around.get(t).forEach((q, i) => {
        if (!q || q.h.t !== '~') return;
        const drop = i < 3 ? bank : 0;
        artLine(
          g,
          color,
          width,
          artRagged(t, i, s, true).flatMap(([x, y]) => [x, y + drop])
        );
      });
  for (const t of land)
    around.get(t).forEach((q, i) => {
      if (!q || q.h.t !== '~' || i > 2) return;
      const line = artRagged(t, i, s, true);
      artShaded = t.dark;
      artPoly(g, artShade('#8a7450', [-0.4, -0.25, -0.1][i]), [
        ...line.flat(),
        ...line.reverse().flatMap(([x, y]) => [x, y + bank]),
      ]);
    });
  artShaded = false;
  for (const t of sea)
    for (let k = 0; k < 2; k++) {
      const [dx, dy] = artSpot(t.rng, s * 0.7),
        w = s * (0.14 + t.rng() * 0.14);
      artLine(g, 'rgba(150,200,215,.2)', 1.2, [
        t.x + dx - w,
        t.y + dy,
        t.x + dx,
        t.y + dy - w * 0.3,
        t.x + dx + w,
        t.y + dy,
      ]);
    }
  g.restore();

  // the ground, then mottled
  for (const t of land) {
    trace(outlines.get(t));
    artShaded = t.dark;
    g.fillStyle = g.strokeStyle = artInk(t.ground);
    g.lineWidth = 0.8;
    g.fill();
    g.stroke();
  }
  g.save();
  g.beginPath();
  for (const t of land) {
    outlines.get(t).forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.closePath();
  }
  g.clip();
  g.globalAlpha = 0.2;
  for (const t of land) {
    artShaded = t.dark;
    for (let k = 0; k < 22; k++) {
      const [dx, dy] = artSpot(t.rng, s);
      artOval(g, artShade(t.ground, k % 2 ? 0.22 : -0.28), t.x + dx, t.y + dy, s * (0.05 + t.rng() * 0.12), s * 0.07);
    }
  }
  g.globalAlpha = 1;
  g.restore();

  // rivers, cut into canyons where they cross the mountains
  const water = new Map(
    land.map(t => [t, riverLines(t.h).map(line => line.map(([x, y]) => [t.x + x * s, t.y + y * s]))])
  );
  for (const [width, color, only] of /** @type {[number, string, string?][]} */ ([
    [0.4, '#2b2522', 'm'],
    [0.3, '#5b5049', 'm'],
    [0.2, '#8d8260'],
    [0.14, '#2f6484'],
    [0.035, 'rgba(160,210,225,.55)'],
  ]))
    for (const [t, lines] of water) {
      artShaded = t.dark;
      if (!only || t.h.t === only) for (const line of lines) artLine(g, color, width * s, line.flat());
    }
  const banks = [...water].flatMap(([t, lines]) => lines.flat().map(p => [p[0], p[1], t.h.t === 'm' ? 0.3 : 0.17]));

  // what stands on it, drawn from the back forward
  /** @type {{ y: number, dark: boolean, draw: () => void }[]} */
  const things = [];
  let dark = false;
  // nothing stands in a river
  const put = (x, y, draw) => {
    if (!banks.some(([bx, by, r]) => Math.abs(bx - x) < r * s && by - y < r * s && y - by < r * s * 1.6))
      things.push({ y, dark, draw });
  };
  for (const t of land) {
    const { rng, x, y } = t;
    artShaded = dark = t.dark;
    const scatter = (n, r, draw, size) => {
      for (let i = 0; i < n; i++) {
        const [dx, dy] = artSpot(rng, s * r),
          z = size * s * (0.8 + rng() * 0.4);
        put(x + dx, y + dy, () => draw(g, x + dx, y + dy, z, rng));
      }
    };
    switch (t.h.t) {
      case 'f': {
        // four kinds of wood: pines, broadleaf, mixed, and pines round a clearing
        const v = Math.floor(rng() * 4);
        for (let row = -3; row <= 3; row++)
          for (let col = -3; col <= 3; col++) {
            const dx = (col + (row & 1) / 2 + (rng() - 0.5) * 0.5) * s * 0.29,
              dy = (row + (rng() - 0.5) * 0.5) * s * 0.25;
            if (Math.abs(dx) * HEX_H + Math.abs(dy) > s * 0.82 * HEX_H || Math.abs(dy) > s * 0.7) continue;
            if (v === 3 && Math.hypot(dx, dy) < s * 0.34) continue;
            const pine = v === 1 ? rng() < 0.15 : v === 2 ? rng() < 0.5 : true,
              z = s * (0.28 + rng() * 0.12);
            put(x + dx, y + dy + z * 0.3, () => (pine ? artPine : artOak)(g, x + dx, y + dy + z * 0.3, z, rng));
          }
        break;
      }
      case 'p':
        if (rng() < 0.45 && !water.get(t).length) {
          // a ploughed patch
          const [dx, dy] = artSpot(rng, s * 0.4),
            crop = rng() < 0.5 ? '#9c9440' : '#7d6a38';
          artPoly(g, crop, [
            x + dx - s * 0.3,
            y + dy - s * 0.16,
            x + dx + s * 0.24,
            y + dy - s * 0.22,
            x + dx + s * 0.32,
            y + dy + s * 0.14,
            x + dx - s * 0.24,
            y + dy + s * 0.2,
          ]);
          for (let i = -2; i <= 2; i++)
            artLine(g, 'rgba(40,30,10,.3)', 1, [
              x + dx + i * s * 0.1 - s * 0.03,
              y + dy - s * 0.17,
              x + dx + i * s * 0.1 + s * 0.05,
              y + dy + s * 0.15,
            ]);
        }
        scatter(16, 0.82, artTuft, 0.09);
        scatter(2 + Math.floor(rng() * 3), 0.7, artBush, 0.14);
        if (rng() < 0.6) scatter(1 + Math.floor(rng() * 2), 0.5, (gg, a, b, w) => artHill(gg, a, b, w, t.ground), 0.62);
        break;
      case 'd':
        scatter(3 + Math.floor(rng() * 2), 0.6, artDune, 0.8);
        scatter(2, 0.75, artRock, 0.09);
        if (rng() < 0.3) scatter(1 + Math.floor(rng() * 2), 0.6, artCactus, 0.26);
        break;
      case 'm': {
        const big = s * (0.82 + rng() * 0.22),
          dx = (rng() - 0.5) * s * 0.2;
        put(x + dx, y + s * 0.36, () => artPeak(g, x + dx, y + s * 0.36, big, rng));
        for (const side of [-1, 1]) {
          const z = s * (0.4 + rng() * 0.2),
            px = x + side * s * (0.45 + rng() * 0.1),
            py = y + s * (0.15 + rng() * 0.4);
          put(px, py, () => artPeak(g, px, py, z, rng));
        }
        scatter(3, 0.8, artRock, 0.08);
        scatter(3, 0.78, artPine, 0.2);
        break;
      }
      case 'H':
        scatter(7, 0.85, artPine, 0.26);
        for (const [dx, dy, w] of [
          [-0.36, -0.08, 0.3],
          [0.36, 0.06, 0.3],
          [0, 0.34, 0.5],
        ])
          put(x + dx * s, y + dy * s, () => artHouse(g, x + dx * s, y + dy * s, w * s));
        break;
      case 'L':
        scatter(9, 0.85, artSnag, 0.24);
        scatter(6, 0.85, artRock, 0.09);
        put(x, y, () => artLair(g, x, y, s));
        break;
    }
  }
  // across each edge between two hexes of one kind: woods close up, ridges link, dunes and hedges run on
  for (const t of land)
    around.get(t).forEach((q, i) => {
      if (!q || q.h.t !== t.h.t || i > 2) return;
      dark = t.dark && q.dark;
      const e = artEdge(t, i, s),
        rng = mulberry32(e.seed ^ 0x5eed),
        along = (f, jitter) => [
          e.from[0] + (e.to[0] - e.from[0]) * f + (rng() - 0.5) * jitter * s,
          e.from[1] + (e.to[1] - e.from[1]) * f + (rng() - 0.5) * jitter * s,
        ],
        stand = (x, y, z, draw) => put(x, y, () => draw(g, x, y, z * s, rng));
      if (t.h.t === 'f')
        for (let k = 0; k < 10; k++) {
          const [x, y] = along((k % 5) / 4, 0.36);
          stand(x, y + s * 0.08, 0.26 + rng() * 0.12, rng() < 0.6 ? artPine : artOak);
        }
      else if (t.h.t === 'm') {
        for (const f of [0.25, 0.75]) {
          const [x, y] = along(f, 0.16);
          stand(x, y + s * 0.2, 0.36 + rng() * 0.2, artPeak);
        }
      } else if (t.h.t === 'd') {
        const [x, y] = along(0.5, 0.2);
        stand(x, y + s * 0.08, 0.62, artDune);
      } else if (t.h.t === 'p') {
        const hedge = rng() < 0.35;
        for (let k = 0; k < 6; k++) {
          const [x, y] = along(k / 5, hedge ? 0.06 : 0.3);
          stand(x, y, hedge ? 0.11 : 0.09, hedge ? artBush : artTuft);
        }
      }
    });

  // a very faint grid on the ground, so the hexes can still be picked out
  artShaded = false;
  g.lineWidth = 1;
  g.strokeStyle = 'rgba(10,8,6,.16)';
  for (const t of land) {
    hexAt(t.x, t.y, s - 0.5);
    g.stroke();
  }
  g.restore();

  things.sort((a, b) => a.y - b.y);
  for (const t of things) {
    artShaded = t.dark;
    g.save();
    g.translate(0, t.y * (HEX_TILT - 1));
    t.draw();
    g.restore();
  }
  artShaded = false;
}
