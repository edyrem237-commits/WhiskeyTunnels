// Ground and masonry textures, each drawn once into a small canvas and stamped per tile.
// Everything runs along the tiles (see "Built things follow the tiles" in docs/handoff/art-and-sound.md).
//
// The ground is Wang tiled: every tile edge has one of two colours, taken from the edge's own map position, so the two
// tiles that share it always agree. Whatever crosses an edge (a tuft, a ripple, a stone) is drawn from the edge colour
// alone, by both tiles, so it carries straight over the boundary, and no tile grid or repeat shows.
const TEX_VARIANTS = 4;
const texHash = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % TEX_VARIANTS;

/**
 * A floor diamond with `draw` painting in tile space: (0,0) to (1,1) is the tile. `bleed` lets it run that far past
 * the tile, for paint that has to meet a neighbour of another colour without a hairline between them.
 */
function floorBake(key, draw, bleed = 0) {
  let c = BAKED.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = HW * 2;
  c.height = HH * 2;
  const g = c.getContext('2d');
  g.setTransform(HW, HH, -HW, HH, HW, 0);
  g.beginPath();
  g.rect(-bleed, -bleed, 1 + 2 * bleed, 1 + 2 * bleed);
  g.clip();
  draw(g);
  c.keep = true;
  BAKED.set(key, c);
  return c;
}
/** A random sequence that is always the same for the same text. */
function seededBy(key) {
  let n = 7;
  for (let i = 0; i < key.length; i++) n = (Math.imul(n, 31) + key.charCodeAt(i)) | 0;
  return mulberry32(n >>> 0);
}

/** The Wang colours of the four edges of tile (x, y), a bit each: north, east, south, west. */
const edgeAcross = (x, y) => (hash2D(x, y, 211) < 0.5 ? 0 : 1); // the edge along x, on the north side of (x, y)
const edgeDown = (x, y) => (hash2D(x, y, 223) < 0.5 ? 0 : 1); // the edge along y, on the west side of (x, y)
const wangMask = (x, y) =>
  edgeAcross(x, y) | (edgeDown(x + 1, y) << 1) | (edgeAcross(x, y + 1) << 2) | (edgeDown(x, y) << 3);

/**
 * Call mark(rng, u, v) for what sits on each of the four edges, `n` to an edge, `reach` to either side of it.
 * The tile on the other side makes the same calls one tile over. Marks must stay under 0.18 of a tile across, so they
 * can't reach a corner, where a third and fourth tile meet.
 */
function onEdges(g, mask, key, n, reach, mark) {
  for (let side = 0; side < 4; side++) {
    const across = side === 0 || side === 2,
      rng = seededBy(key + (across ? '|x' : '|y') + ((mask >> side) & 1)),
      at = side === 1 || side === 2 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const along = 0.2 + ((k + rng()) / n) * 0.6,
        off = at + (rng() - 0.5) * 2 * reach;
      mark(rng, across ? along : off, across ? off : along);
    }
  }
}
/** Call mark(rng, u, v) `n` times inside the tile. */
function inside(rng, n, mark) {
  for (let k = 0; k < n; k++) mark(rng, 0.16 + rng() * 0.68, 0.16 + rng() * 0.68);
}

// Marks are drawn upright on screen: (dx, dy) in screen px from a point of the tile.
const screenU = (dx, dy) => (dx / HW + dy / HH) / 2,
  screenV = (dx, dy) => (dy / HH - dx / HW) / 2;
function screenShape(g, u, v, pts) {
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(u + screenU(pts[i], pts[i + 1]), v + screenV(pts[i], pts[i + 1]));
  g.closePath();
  g.fill();
}
/** A soft patch of lighter or darker ground. */
function patch(g, rng, u, v, color) {
  g.fillStyle = shade(color, rng() < 0.5 ? 0.9 : 1.1);
  g.globalAlpha = 0.45;
  const w = 8 + rng() * 6,
    h = 3 + rng() * 2.5;
  screenShape(g, u, v, [-w, 0, -w * 0.5, -h, w * 0.4, -h * 0.8, w, 0, w * 0.5, h, -w * 0.4, h * 0.9]);
  g.globalAlpha = 1;
}
function speck(g, u, v, color, w, h) {
  g.fillStyle = color;
  screenShape(g, u, v, [-w / 2, -h / 2, w / 2, -h / 2, w / 2, h / 2, -w / 2, h / 2]);
}
/** Three short blades. */
function tuft(g, rng, u, v, color) {
  g.fillStyle = shade(color, rng() < 0.5 ? 1.32 : 0.72);
  for (let k = -1; k <= 1; k++) {
    const x = k * 2.6,
      h = 3 + rng() * 3;
    screenShape(g, u, v, [x - 1, 1, x + k * 1.2, -h, x + 1, 1]);
  }
}
/** What each kind of loose ground is covered in: [marks inside, marks to an edge, mark]. */
const GROUND_MARKS = {
  grass: [5, 2, (g, rng, u, v, c) => tuft(g, rng, u, v, c)],
  snow: [3, 1, (g, rng, u, v, c) => speck(g, u, v, shade(c, rng() < 0.6 ? 1.1 : 0.9), 3 + rng() * 6, 1.5)],
  desert: [
    3,
    2,
    (g, rng, u, v, c) => {
      const w = 4 + rng() * 5; // a wind ripple: a lit crest over a shaded trough
      speck(g, u, v, shade(c, 1.12), w * 2, 1.5);
      speck(g, u + screenU(2, 1.5), v + screenV(2, 1.5), shade(c, 0.85), w * 1.6, 1.5);
    },
  ],
  ash: [6, 2, (g, rng, u, v, c) => speck(g, u, v, shade(c, rng() < 0.5 ? 0.6 : 1.45), 2 + rng() * 3, 1.5 + rng())],
  burnt: [7, 2, (g, rng, u, v, c) => speck(g, u, v, shade(c, rng() < 0.6 ? 0.55 : 1.6), 2 + rng() * 4, 1.5 + rng())],
  water: [
    2,
    2,
    (g, rng, u, v, c) => {
      const w = 4 + rng() * 5; // a ripple: a low chevron with its shadow under it
      g.fillStyle = shade(c, rng() < 0.3 ? 1.5 : 1.22);
      screenShape(g, u, v, [-w, 1, 0, -1.5, w, 1, 0, 0]);
      g.fillStyle = shade(c, 0.82);
      screenShape(g, u, v, [-w * 0.7, 3.5, 0, 1.5, w * 0.7, 3.5, 0, 2.8]);
    },
  ],
};
function looseTex(kind, color, mask, variant) {
  const key = ['ground', kind, color, mask, variant].join('|');
  return floorBake(key, g => {
    const [inner, perEdge, mark] = GROUND_MARKS[kind],
      rng = seededBy(key),
      tag = kind + color;
    onEdges(g, mask, tag + 'patch', 1, 0.08, (r, u, v) => patch(g, r, u, v, color));
    inside(rng, 1, (r, u, v) => patch(g, r, u, v, color));
    onEdges(g, mask, tag, perEdge, 0.09, (r, u, v) => mark(g, r, u, v, color));
    inside(rng, inner, (r, u, v) => mark(g, r, u, v, color));
  });
}
/** Ploughed field: furrows straight along the tiles, with clods that cross the edges. */
function fieldTex(color, mask, variant) {
  const key = ['field', color, mask, variant].join('|');
  return floorBake(key, g => {
    for (let r = 0; r < 3; r++) {
      g.fillStyle = shade(color, 0.72);
      g.fillRect(-0.02, r / 3 + 0.08, 1.04, 0.09);
      g.fillStyle = shade(color, 1.16);
      g.fillRect(-0.02, r / 3 + 0.19, 1.04, 0.05);
    }
    const clod = (r, u, v) => speck(g, u, v, shade(color, r() < 0.5 ? 0.6 : 1.35), 3 + r() * 3, 2);
    onEdges(g, mask, 'field' + color, 2, 0.08, clod);
    inside(seededBy(key), 4, clod);
  });
}

/** One stone: a face, a lit top-left edge and a shaded bottom-right one. */
function slab(g, x, y, w, h, color, tone) {
  g.fillStyle = shade(color, +tone.toFixed(2));
  g.fillRect(x, y, w, h);
  g.fillStyle = shade(color, +(tone * 1.14).toFixed(2));
  g.fillRect(x, y, w, 0.025);
  g.fillRect(x, y, 0.025, h);
  g.fillStyle = shade(color, +(tone * 0.8).toFixed(2));
  g.fillRect(x, y + h - 0.03, w, 0.03);
  g.fillRect(x + w - 0.03, y, 0.03, h);
}
/**
 * Courses of uneven stones along x. In every course one stone lies across each east and west edge, cut and toned by
 * that edge's colour, so the joints fall anywhere but on the tile boundary.
 */
function stoneCourses(g, key, mask, variant, color, rows, gap, len, spread) {
  const rng = seededBy([key, mask, variant].join('|'));
  const straddle = (side, r) => {
    const e = seededBy([key, 'course', (mask >> side) & 1, r].join('|')),
      w = len * (0.8 + e() * 0.5),
      cut = 0.3 + e() * 0.4; // how much of the stone lies west of the edge
    return { west: w * cut, east: w * (1 - cut), tone: 0.92 + e() * spread };
  };
  for (let r = 0; r < rows; r++) {
    const y = r / rows + gap,
      h = 1 / rows - 2 * gap,
      w = straddle(3, r),
      e = straddle(1, r);
    slab(g, -w.west + gap, y, w.west + w.east - 2 * gap, h, color, w.tone);
    slab(g, 1 - e.west + gap, y, e.west + e.east - 2 * gap, h, color, e.tone);
    const x0 = w.east,
      x1 = 1 - e.west,
      n = Math.max(1, Math.round((x1 - x0) / len)),
      cuts = [x0];
    for (let k = 1; k < n; k++) cuts.push(x0 + ((k + (rng() - 0.5) * 0.4) / n) * (x1 - x0));
    cuts.push(x1);
    for (let k = 0; k < n; k++)
      slab(g, cuts[k] + gap, y, cuts[k + 1] - cuts[k] - 2 * gap, h, color, 0.92 + rng() * spread);
  }
}
/** Cobbled road: courses of uneven setts. `edges` is a bit per side without road next to it (n, e, s, w). */
function roadTex(color, mask, variant, edges) {
  const key = ['road', color, mask, variant, edges].join('|');
  return floorBake(key, g => {
    g.fillStyle = shade(color, 0.66);
    g.fillRect(0, 0, 1, 1);
    stoneCourses(g, 'road' + color, mask, variant, color, 4, 0.015, 0.28, 0.22);
    // kerb stones along the sides that meet the ground
    const rng = seededBy(key);
    const kerb = (x, y, w, h) => {
      for (let k = 0; k < 3; k++)
        slab(
          g,
          w > h ? x + k / 3 : x,
          w > h ? y : y + k / 3,
          w > h ? 0.32 : w,
          w > h ? h : 0.32,
          color,
          1.2 + rng() * 0.08
        );
    };
    if (edges & 1) kerb(0, 0, 1, 0.13);
    if (edges & 2) kerb(0.87, 0, 0.13, 1);
    if (edges & 4) kerb(0, 0.87, 1, 0.13);
    if (edges & 8) kerb(0, 0, 0.13, 1);
  });
}
/** Paving and dungeon flagstones: courses of slabs with cracks and grit, and a stain that suits the room. */
function flagTex(color, mask, variant, stain) {
  const key = ['flag', color, mask, variant, stain].join('|');
  return floorBake(key, g => {
    g.fillStyle = shade(color, 0.6);
    g.fillRect(0, 0, 1, 1);
    stoneCourses(g, 'flag' + color, mask, variant, color, 2, 0.016, 0.52, 0.14);
    const rng = seededBy(key);
    if (stain) {
      const blot = (r, u, v) => {
        g.fillStyle = stain;
        g.globalAlpha = 0.18 + r() * 0.2;
        const w = 0.04 + r() * 0.1;
        g.fillRect(u - w / 2, v - w / 3, w, w * 0.6);
        g.globalAlpha = 1;
      };
      onEdges(g, mask, 'stain' + stain, 3, 0.1, blot);
      inside(rng, 7, blot);
    }
    // a crack across one stone, and loose grit
    if (rng() < 0.45) {
      g.strokeStyle = shade(color, 0.58);
      g.lineWidth = 0.018;
      g.beginPath();
      let x = 0.15 + rng() * 0.5,
        y = 0.1 + rng() * 0.3;
      g.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += rng() * 0.16 - 0.04;
        y += 0.08 + rng() * 0.08;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    const grit = (r, u, v) => {
      g.fillStyle = shade(color, r() < 0.5 ? 0.7 : 1.2);
      g.fillRect(u, v, 0.035, 0.035);
    };
    onEdges(g, mask, 'grit' + color, 2, 0.06, grit);
    inside(rng, 4, grit);
  });
}
const STAINS = { slate: '#32424a', basalt: '#121214', moss: '#5c7040', ochre: '#8a4a2a' };

// Where two kinds of ground meet, the one higher up this list creeps over the edge of the other in a ragged fringe.
// Roads and fields keep their straight sides.
const CREEP = { water: 0, stone: 1, burnt: 2, ash: 3, desert: 4, grass: 5, snow: 6 };
/** The kind of ground on tile (x, y), or null when it has no ground texture. */
function groundKind(x, y) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return null;
  const i = y * MW + x,
    t = map[i];
  if (t === 11) return 'water';
  if (t === 9) return 'road';
  if (t === 14 || t === 13) return 'burnt';
  if (t === 3 || t === 5) return 'stone';
  if (t === 0 || t === 2 || t === 10 || t === 12 || t >= T_BUILT) {
    const b = biomeNameAt(x, y);
    return b === 'forest' ? 'grass' : b === 'field' || GROUND_MARKS[b] ? b : 'grass';
  }
  return null;
}
const groundColor = (x, y) => {
  const t = map[y * MW + x];
  return tileColorFor(t === 2 ? 0 : t, x, y);
};
// The eight neighbours a fringe can come from: the four edges (n, e, s, w), then the corners (ne, se, sw, nw).
const AROUND = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
];
const FRINGE = 0.17; // how deep a fringe is where it meets a corner, in tiles
/** Fringes of the neighbouring ground over tile (x, y): [{kind, color, sides}] from lowest to highest, or null. */
function fringesAt(x, y, own) {
  const rank = CREEP[own];
  if (rank === undefined) return null;
  const z = elevAt(x, y);
  let list = null;
  for (let s = 0; s < 8; s++) {
    const nx = x + AROUND[s][0],
      ny = y + AROUND[s][1],
      kind = groundKind(nx, ny);
    if (!(CREEP[kind] > rank) || CREEP[kind] < 2 || elevAt(nx, ny) !== z) continue;
    const color = groundColor(nx, ny);
    if (!list) list = [];
    let f = list.find(o => o.kind === kind && o.color === color);
    if (!f) list.push((f = { kind, color, sides: 0 }));
    f.sides |= 1 << s;
  }
  return list && list.sort((a, b) => CREEP[a.kind] - CREEP[b.kind]);
}
function drawFringe(g, { kind, color, sides }, mask, shore) {
  // along side s: `t` runs 0 to 1, `d` is the distance in from that side
  const at = (s, t, d) => (s === 0 ? [t, d] : s === 1 ? [1 - d, t] : s === 2 ? [t, 1 - d] : [d, t]);
  const band = (s, extra, fill) => {
    const rng = seededBy(['fringe', kind, s & 1, (mask >> s) & 1].join('|'));
    g.fillStyle = fill;
    g.beginPath();
    // the darker layers stop short of the tile's side, or their soft edge would show there as a hairline
    const side = extra > 0 ? 0.04 : -0.03;
    g.moveTo(...at(s, -0.03, side));
    for (let k = 0; k <= 6; k++) {
      const d = k === 0 || k === 6 ? FRINGE : 0.07 + rng() * 0.2;
      g.lineTo(...at(s, k / 6, d + extra));
    }
    g.lineTo(...at(s, 1.03, side));
    g.fill();
  };
  const corner = (c, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(c === 4 || c === 5 ? 1 : 0, c === 5 || c === 6 ? 1 : 0, r, 0, Math.PI * 2);
    g.fill();
  };
  const spread = (extra, fill) => {
    for (let s = 0; s < 4; s++) if (sides & (1 << s)) band(s, extra, fill);
    for (let c = 4; c < 8; c++) if (sides & (1 << c)) corner(c, FRINGE + extra, fill);
  };
  if (shore) spread(0.07, '#6f9db6'); // shallows along the bank
  spread(0.025, shade(color, 0.68));
  spread(0, color);
  if (kind === 'grass')
    for (let s = 0; s < 4; s++) {
      if (!(sides & (1 << s))) continue;
      const rng = seededBy(['blades', s, (mask >> s) & 1].join('|'));
      for (let k = 0; k < 3; k++) tuft(g, rng, ...at(s, 0.2 + k * 0.3, 0.08 + rng() * 0.08), color);
    }
}

/** The texture of tile (x, y), fringes and all, or null. */
function bakeFloor(t, x, y) {
  const isle = islandFloor(t, x, y);
  if (isle !== null) return isle;
  const mask = wangMask(x, y),
    variant = hash2D(x, y, 227) < 0.5 ? 0 : 1;
  if ((t === 3 || t === 5) && dungeonPal && isDungeonUnderground()) {
    if (dungeonStairs && dungeonStairs.has(y * MW + x)) return null;
    const pal = dungeonPaletteAt(x, y);
    return flagTex(tileColorFor(t, x, y), mask, variant, STAINS[pal.id]);
  }
  const kind = groundKind(x, y);
  if (!kind) return null;
  const color = groundColor(x, y);
  let base;
  if (kind === 'road') {
    const road = (tx, ty) => tx < 0 || ty < 0 || tx >= MW || ty >= MH || map[ty * MW + tx] === 9 || !!deckAt(tx, ty);
    const edges =
      (road(x, y - 1) ? 0 : 1) | (road(x + 1, y) ? 0 : 2) | (road(x, y + 1) ? 0 : 4) | (road(x - 1, y) ? 0 : 8);
    return roadTex(scorched.has(y * MW + x) ? tone(color, 0.55) : color, mask, variant, edges);
  }
  if (kind === 'stone') base = flagTex(color, mask, variant, '');
  else if (kind === 'field') return fieldTex(color, mask, variant);
  else base = looseTex(kind, color, mask, variant);
  const fringes = fringesAt(x, y, kind);
  if (!fringes) return base;
  const key = ['edge', kind, color, mask, variant, ...fringes.map(f => f.kind + f.color + f.sides)].join('|');
  return floorBake(
    key,
    g => {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(base, 0, 0);
      g.restore();
      for (const f of fringes) drawFringe(g, f, mask, kind === 'water');
    },
    0.025
  );
}
// The texture each tile was last given, and what it was chosen from, so a frame only compares numbers.
let floorFor = null,
  floorCanvas = [],
  floorCorner = [], // the shade where a tile meets walls (cornerShade in js/12-light.js)
  floorSign = null;
function floorStamp(x, y) {
  let h = scorched.has(y * MW + x) ? 2 : 1;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const i = ny * MW + nx;
      h = (Math.imul(h, 31) + map[i] * 8 + (biome ? biome[i] : 0) + (deckMask && deckMask[i] ? 64 : 0)) | 0;
    }
  return h;
}
/** The texture to lay over the flat floor colour of a tile, or null. */
function floorTex(t, x, y) {
  if (floorFor !== map) {
    floorFor = map;
    floorCanvas = new Array(MW * MH);
    floorCorner = new Array(MW * MH);
    floorSign = new Int32Array(MW * MH);
  }
  const i = y * MW + x,
    sign = floorStamp(x, y);
  if (floorCanvas[i] === undefined || floorSign[i] !== sign) {
    floorCanvas[i] = bakeFloor(t === 2 ? 0 : t, x, y);
    floorCorner[i] = cornerShade(x, y);
    floorSign[i] = sign;
  }
  return floorCanvas[i];
}
/** The shade to lay over the floor of a tile beside walls or higher ground, or null. Call floorTex for it first. */
const cornerAt = (x, y) => floorCorner[y * MW + x];
const stampFloor = (c, sx, sy) => ctx.drawImage(c, Math.round(sx) - HW, Math.round(sy));

// ---------- masonry ----------
/** A block of dressed stone on the tile grid, `h` px high, painted once. Footprint in tile units. */
function stoneBlock(x0, y0, x1, y1, h, side, top, pattern, variant) {
  const key = ['block', x0, y0, x1, y1, h, side, top, pattern, variant].join();
  const z = h / Z_PX,
    w = Math.ceil((x1 - x0 + (y1 - y0)) * HW) + 4,
    ox = Math.ceil((y1 - x0) * HW) + 2,
    oy = Math.ceil(h - Math.min(0, (x0 + y0) * HH)) + 2,
    hh = oy + Math.ceil((x1 + y1) * HH) + 2;
  return bake(key, Math.max(w, ox + Math.ceil((x1 - y0) * HW) + 2), hh, ox, oy, () => {
    faceSeed = 17 + variant;
    paintPrism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 0, z, { color: side, pattern, top, topPattern: 'flag' }); // prettier-ignore
  });
}
/** `prismAt` with masonry: a textured block at tile (x, y), its base `z` px up. */
function stonePrism(x, y, x0, y0, x1, y1, z, h, side, top, pattern = 'stone') {
  const c = stoneBlock(x0, y0, x1, y1, Math.round(h), side, top, pattern, texHash(x, y));
  ctx.drawImage(c, Math.round(sxOf(x, y) - c.ox), Math.round(syOf(x, y) - z - c.oy));
}
