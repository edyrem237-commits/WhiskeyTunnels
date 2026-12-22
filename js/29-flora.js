// Tree species, grasses and flowers. Numbers and colours live in `trees` and `plants` in data/defaults.json.
// `flora` holds one byte per tile: a tree species (1 and up) on tree tiles, or a plant (PLANT0 and up) on grass tiles.
// 0 means nothing there, or the plain block tree. Every kind is drawn once into a small canvas per variant
// (see bake) and stamped, so a frame costs one or two drawImage calls per visible plant, whatever the map size.
const TREE_IDS = Object.keys(TREES),
  PLANT_IDS = Object.keys(PLANTS),
  PLANT0 = 100,
  TREE_SIZES = [0.88, 1, 1.12], // one look per size
  PLANT_VARIANTS = 6;
const TREE_SPRITE = TREE_IDS.map(id => 'object.tree.' + id),
  PLANT_SPRITE = PLANT_IDS.map(id => 'object.plant.' + id);
/** Screen pixels per tile of radius: a circle on the ground is drawn this much wider than its world radius. */
const ROUND_PX = HW * Math.SQRT2;

/** Species data of the tree on tile i, or null for a plain tree (or no tree). */
const treeKindAt = i => TREES[TREE_IDS[flora[i] - 1]] || null;
/** Plant data on tile i, or null. */
const plantKindAt = i => PLANTS[PLANT_IDS[flora[i] - PLANT0]] || null;
/** How high a tree blocks shots and sight, above its floor. */
const treeTopAt = i => {
  const T = treeKindAt(i);
  return T ? T.height : 1.8;
};
/** Put a tree of a species (an id in `trees`) on a tile. */
function setTree(x, y, id) {
  const i = y * MW + x;
  map[i] = 2;
  flora[i] = TREE_IDS.indexOf(id) + 1;
}
/** Put grass or flowers (an id in `plants`) on a tile. They never block movement. */
function setPlant(x, y, id) {
  const i = y * MW + x,
    k = PLANT_IDS.indexOf(id);
  map[i] = 0;
  flora[i] = k < 0 ? 0 : PLANT0 + k;
}
/** Which of n looks tile (x, y) uses; always the same for a tile. */
const floraVariant = (x, y, n) => ((((x * 73856093) ^ (y * 19349663)) >>> 0) >>> 4) % n;

// ---------- low-poly shapes ----------
/** An eight-sided ring from radius r0 at height z0 to r1 at z1 (heights in px), flat shaded, with its top cap. */
function floraRing(cx, cy, r0, r1, z0, z1, col, turn = 0) {
  const N = 8,
    faces = [];
  for (let k = 0; k < N; k++) {
    const a = ((k + turn) / N) * Math.PI * 2,
      b = ((k + 1 + turn) / N) * Math.PI * 2,
      m = (a + b) / 2;
    faces.push({ a, b, near: Math.cos(m) + Math.sin(m), side: (Math.cos(m) - Math.sin(m)) * Math.SQRT1_2 });
  }
  faces.sort((p, q) => p.near - q.near);
  const lean = clamp((r0 - r1) / Math.max(0.05, (z1 - z0) / Z_PX), -1, 1); // + when the face looks up
  const px = (r, t) => sxOf(cx + Math.cos(t) * r, cy + Math.sin(t) * r),
    py = (r, t) => syOf(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
  for (const f of faces)
    quad(
      px(r0, f.a),
      py(r0, f.a) - z0,
      px(r0, f.b),
      py(r0, f.b) - z0,
      px(r1, f.b),
      py(r1, f.b) - z1,
      px(r1, f.a),
      py(r1, f.a) - z1,
      shade(col, +(0.76 + 0.13 * f.side + 0.14 * lean).toFixed(2))
    );
  ctx.beginPath();
  for (const f of [...faces].sort((p, q) => p.a - q.a)) ctx.lineTo(px(r1, f.a), py(r1, f.a) - z1);
  ctx.closePath();
  ctx.fillStyle = shade(col, 1.06);
  ctx.fill();
}
/** A faceted ball of leaves centred at height z, with a few lighter and darker leaf flecks. */
function floraClump(cx, cy, z, r, h, col, fleck, rng, cap) {
  const turn = rng();
  floraRing(cx, cy, r * 0.62, r, z - h * 0.5, z - h * 0.12, col, turn);
  floraRing(cx, cy, r, r * 0.86, z - h * 0.12, z + h * 0.22, col, turn);
  floraRing(cx, cy, r * 0.86, r * 0.45, z + h * 0.22, z + h * 0.5, cap || col, turn);
  const n = Math.round(10 + r * 16);
  for (let k = 0; k < n; k++) {
    const a = Math.PI / 4 + (rng() - 0.5) * 2.6, // the side facing the camera
      up = rng() - 0.45,
      rr = r * (up > 0.2 ? 0.75 : 0.93);
    ctx.fillStyle = rng() < 0.6 ? fleck : shade(col, 0.62);
    ctx.fillRect(
      Math.round(sxOf(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)),
      Math.round(syOf(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) - z - up * h * 0.8),
      rng() < 0.5 ? 4 : 3,
      2
    );
  }
}

// ---------- trees ----------
// Clumps of each crown shape: [across, back to front, height, radius, depth of the clump], in crown sizes.
const CROWNS = {
  broad: [
    [0, -0.5, 0.5, 0.56, 0.7],
    [-0.52, 0, 0.36, 0.5, 0.6],
    [0.52, 0, 0.4, 0.5, 0.6],
    [0, 0, 0.68, 0.6, 0.64],
    [0.08, 0.42, 0.34, 0.52, 0.6],
  ],
  round: [
    [0, 0, 0.32, 0.92, 0.64],
    [0.05, 0, 0.7, 0.68, 0.6],
  ],
  slim: [
    [0.12, 0, 0.22, 0.72, 0.4],
    [-0.18, 0, 0.5, 0.82, 0.44],
    [0.1, 0, 0.79, 0.52, 0.42],
  ],
  loose: [
    [0, -0.42, 0.52, 0.46, 0.62],
    [-0.56, 0, 0.36, 0.46, 0.6],
    [0.56, 0.02, 0.46, 0.44, 0.6],
    [0, 0.05, 0.7, 0.48, 0.58],
    [-0.12, 0.45, 0.32, 0.42, 0.5],
  ],
};
/** Pixel size of a species' baked canvas: half width, height above the floor and room below it. */
const treeBox = T => {
  const half = Math.ceil(T.crownWidth * 0.5 * ROUND_PX * 1.45) + 8;
  return { half, up: Math.ceil(T.height * Z_PX * 1.2) + 12, down: 30 };
};
function drawTreeKind(T, v, snow) {
  const rng = mulberry32(v * 977 + Math.round(T.height * 100)),
    size = TREE_SIZES[v],
    tr = T.trunkWidth * 0.5,
    th = T.trunkHeight * Z_PX * size,
    top = T.height * Z_PX * size,
    R = T.crownWidth * 0.5 * size;
  // trunk: a flared foot, then a tapering stem that runs up into the crown
  floraRing(0.5, 0.5, tr * 1.5, tr, 0, 7, T.bark);
  floraRing(0.5, 0.5, tr, tr * 0.72, 7, th + (top - th) * 0.35, T.bark);
  const marks = Math.round(T.trunkHeight * 5);
  for (let k = 0; k < marks; k++) {
    const a = Math.PI / 4 + (rng() - 0.5) * 1.8;
    ctx.fillStyle = T.barkMark;
    ctx.fillRect(
      Math.round(sxOf(0.5 + Math.cos(a) * tr * 0.85, 0.5 + Math.sin(a) * tr * 0.85)) - 2,
      Math.round(syOf(0.5 + Math.cos(a) * tr * 0.85, 0.5 + Math.sin(a) * tr * 0.85) - 8 - (th * (k + rng())) / marks),
      4,
      2
    );
  }
  const white = '#e6eef2';
  if (T.crown === 'cone') {
    const tiers = 6,
      step = (top - th) / (tiers + 0.6);
    for (let k = 0; k < tiers; k++) {
      const f = 1 - k / tiers,
        z = th + k * step,
        r = R * (0.2 + 0.8 * f) * (0.95 + rng() * 0.1),
        turn = rng();
      floraRing(0.5, 0.5, r, r * 0.34, z, z + step * 1.6, k % 2 ? T.leaf : shadeHex(T.leaf, 0.9), turn);
      if (snow) floraRing(0.5, 0.5, r * 0.72, r * 0.34, z + step * 0.68, z + step * 1.6, white, turn);
      for (let j = 0; j < 9 * f + 3; j++) {
        const a = Math.PI / 4 + (rng() - 0.5) * 2.7,
          q = rng() * 0.5;
        ctx.fillStyle = j % 3 ? T.leafLight : shade(T.leaf, 0.6);
        ctx.fillRect(
          Math.round(sxOf(0.5 + Math.cos(a) * r * (1 - q), 0.5 + Math.sin(a) * r * (1 - q))),
          Math.round(syOf(0.5 + Math.cos(a) * r * (1 - q), 0.5 + Math.sin(a) * r * (1 - q)) - z - q * step * 1.6 - 2),
          3,
          2
        );
      }
    }
    return;
  }
  const H = top - th * 0.85;
  for (const [across, depth, up, r, deep] of CROWNS[T.crown] || CROWNS.round) {
    // across and depth are screen directions: along (1, -1) and (1, 1) on the map
    const ax = (across + (rng() - 0.5) * 0.14) * R * Math.SQRT1_2,
      dz = depth * R * Math.SQRT1_2;
    floraClump(
      0.5 + ax + dz,
      0.5 - ax + dz,
      th * 0.85 + up * H,
      r * R * (0.94 + rng() * 0.12),
      deep * H,
      T.leaf,
      T.leafLight,
      rng,
      snow ? white : null
    );
  }
}
/** Darken or lighten a hex colour and keep it as hex (shade() returns an rgb string). */
const shadeHex = (hex, f) =>
  '#' +
  [1, 3, 5]
    .map(k =>
      clamp(Math.round(parseInt(hex.slice(k, k + 2), 16) * f), 0, 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
/** Move colour a toward b by k (0..1). */
const mixHex = (a, b, k) =>
  '#' +
  [1, 3, 5]
    .map(j => Math.round(parseInt(a.slice(j, j + 2), 16) * (1 - k) + parseInt(b.slice(j, j + 2), 16) * k))
    .map(n => n.toString(16).padStart(2, '0'))
    .join('');

/** Stamp the species tree on tile (x, y). False when the tile holds a plain tree. */
function drawFloraTree(x, y) {
  const k = flora[y * MW + x] - 1,
    T = TREES[TREE_IDS[k]];
  if (!T) return false;
  if (drawSprite(TREE_SPRITE[k], x + 0.5, y + 0.5, 0, false)) return true;
  const v = floraVariant(x, y, TREE_SIZES.length),
    snow = biomeAt(x, y) === 1,
    b = treeBox(T);
  stamp(
    bake('flora_t' + k + '_' + v + (snow ? 's' : ''), b.half * 2, b.up + b.down, b.half, b.up - HH, () =>
      drawTreeKind(T, v, snow)
    ),
    x,
    y
  );
  return true;
}
/** Soft ground shadow under a species' crown, drawn with the floor so it never darkens anyone. */
function drawTreeShadow(x, y, k) {
  const T = TREES[TREE_IDS[k]],
    r = T.crownWidth * 0.42,
    w = Math.ceil(r * ROUND_PX) + 2;
  stamp(
    bake('flora_s' + k, w * 2, w + 4, w, w / 2 + 2 - HH, () => {
      ctx.beginPath();
      for (let j = 0; j < 10; j++) {
        const a = (j / 10) * Math.PI * 2;
        ctx.lineTo(
          sxOf(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r),
          syOf(0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r)
        );
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(0,0,0,.2)';
      ctx.fill();
    }),
    x,
    y
  );
}

// ---------- grasses and flowers ----------
const GRASS_BIOME = [null, '#b9c6c4', '#c0a55c', '#5b524b']; // how each biome tints the blades
/** One blade: a thin triangle from (px, py) up h pixels, leaning by `lean` pixels at the tip. */
function floraBlade(px, py, h, lean, w, col) {
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(px - w, py);
  ctx.lineTo(px + w, py);
  ctx.lineTo(px + lean, py - h);
  ctx.closePath();
  ctx.fill();
}
/** Draw one tile of a plant. half: 0 the whole tile, 1 its back half, 2 its front half. sway: -2 to 2, left to right. */
function drawPlantKind(P, v, b, half, sway) {
  const rng = mulberry32(v * 613 + Math.round(P.height * 1000) + P.blades * 7),
    tint = GRASS_BIOME[b],
    cols = [P.leaf, P.leafLight].map(c => (tint ? mixHex(c, tint, 0.6) : c)),
    dark = shadeHex(cols[0], 0.72),
    spots = [];
  // one blade per cell of a jittered grid, so neither blades nor flowers clump
  const n = Math.ceil(Math.sqrt(P.blades));
  for (let k = 0; k < n * n; k++)
    if (rng() * n * n < P.blades)
      spots.push({ x: ((k % n) + rng()) / n, y: (Math.floor(k / n) + rng()) / n, a: rng(), c: rng() });
  spots.sort((p, q) => p.x + p.y - q.x - q.y);
  const heads = P.heads / Math.max(1, P.blades);
  for (const s of spots) {
    if (half && s.x + s.y < 1 !== (half === 1)) continue;
    const px = sxOf(s.x, s.y),
      py = syOf(s.x, s.y),
      h = P.height * Z_PX * (0.7 + 0.45 * s.a),
      lean = (s.c - 0.5) * h * 0.45 + sway * Math.max(2.2, h * 0.09); // low plants still move enough to see
    floraBlade(px - 2, py, h * 0.72, lean - h * 0.16, 1.6, dark);
    floraBlade(px, py, h, lean, 1.7, s.c < 0.5 ? cols[0] : cols[1]);
    if ((s.a * 7.31) % 1 >= heads) continue;
    const hx = Math.round(px + lean),
      hy = Math.round(py - h);
    if (P.flower) {
      // four square petals around a centre
      ctx.fillStyle = shade(P.head, 0.72);
      ctx.fillRect(hx - 3, hy - 1, 7, 4);
      ctx.fillStyle = P.head;
      ctx.fillRect(hx - 3, hy - 2, 7, 3);
      ctx.fillRect(hx - 1, hy - 4, 3, 7);
      ctx.fillStyle = P.headCentre;
      ctx.fillRect(hx, hy - 1, 2, 2);
    } else {
      ctx.fillStyle = P.head; // seed head
      ctx.fillRect(hx - 1, hy - 2, 3, 7);
    }
  }
}
// Grass and flowers all lean with the wind, and waves of it run across them the way it blows. The wave's position is
// added up frame by frame, so a gust speeds it up without making the plants jump.
let floraWave = 0,
  floraWaveT = 0;
function tickFloraWind() {
  const dt = clamp(time - floraWaveT, 0, 0.1);
  floraWaveT = time;
  floraWave += dt * (weather.wind < 0 ? -1 : 1) * (1.3 + 2.4 * Math.min(1.5, Math.abs(weather.wind)));
}
/** How far the plants on tile (x, y) lean now, in steps from -2 (left on screen) to 2. */
function floraSway(x, y) {
  if (groundPainting) return [-1, 0, 1, 0][Math.floor((x - y) * 0.3 + (x + y) * 0.11) & 3];
  const wave = [-1, 0, 1, 0][Math.floor((x - y) * 0.3 + (x + y) * 0.11 - floraWave) & 3];
  return clamp(wave + Math.round(clamp(weather.wind * 1.6, -1, 1)), -2, 2);
}
/** Stamp the plant on tile (x, y), standing on height ez. half as in drawPlantKind. */
function drawPlant(x, y, k, half, ez) {
  if (half !== 1 && drawSprite(PLANT_SPRITE[k], x + 0.5, y + 0.5, 0, false)) return;
  const P = PLANTS[PLANT_IDS[k]],
    v = floraVariant(x, y, PLANT_VARIANTS),
    b = biomeAt(x, y);
  const sway = floraSway(x, y);
  const up = Math.ceil(P.height * Z_PX * 1.2) + 8;
  const c = bake(
    'flora_p' + k + '_' + v + '_' + b + '_' + half + '_' + sway,
    HW * 2 + 24,
    HH * 2 + up + 6,
    HW + 12,
    up,
    () => drawPlantKind(P, v, b, half, sway)
  );
  ctx.drawImage(c, Math.round(sxOf(x, y) - c.ox), Math.round(syOf(x, y) - c.oy - ez * Z_PX));
}

// Low plants and tree shadows lie flat, so they are drawn with the floor, before anything that needs sorting.
const floraLow = [];
/** What lies flat on level tile i of type t: a low plant's index, -1 - index of the tree casting a shadow, or null. */
function lowFloraAt(i, t) {
  const f = flora[i];
  if (!f) return null;
  if (t === 2) return f < PLANT0 && TREES[TREE_IDS[f - 1]] ? -f : null;
  const P = t === 0 && f >= PLANT0 && PLANTS[PLANT_IDS[f - PLANT0]];
  return P && !P.tall && !fortCells[i] ? f - PLANT0 : null;
}
/** Can the tall plant on tile i be part of the cached ground? Not when something stands behind it, or it is raised. */
function tallInGround(x, y, i, t) {
  if (t !== 0 || flora[i] < PLANT0 || fortCells[i] || x < 1 || y < 1) return false;
  for (const j of TALL_BEHIND) {
    const q = i - (j & 1) - (j >> 1) * MW;
    if (solidT(map[q]) || map[q] >= T_BUILT || fortCells[q] || (elev && elev[q] > 0)) return false;
  }
  return PLANTS[PLANT_IDS[flora[i] - PLANT0]].tall;
}
const TALL_BEHIND = [0, 1, 2, 3]; // the tile itself, west, north, north-west
function drawLowFlora(x, y, k) {
  if (k < 0) drawTreeShadow(x, y, -k - 1);
  else drawPlant(x, y, k, 0, 0);
}
/** Queue what grows on tile (x, y) at floor height ez. Called for every visible tile by render(). */
function queueFlora(x, y, i, t, ez, v) {
  const f = flora[i];
  if (!ez) {
    const k = lowFloraAt(i, t);
    if (k !== null) {
      if (v > 0) floraLow.push(x, y, k, v); // outside vision it is part of the cached ground
      return;
    }
  }
  const P = t !== 2 && f >= PLANT0 && PLANTS[PLANT_IDS[f - PLANT0]];
  if (!P || fortCells[i]) return;
  // a tall plant in the dark is in the cached ground too, unless lit floor behind it would paint over its top
  if (!v && !visFade[i - 1] && !visFade[i - MW] && !visFade[i - MW - 1] && tallInGround(x, y, i, t)) return;
  // Tall plants are split in two so a body in the tile stands between the halves. On raised ground everything is
  // sorted, just above its own tile.
  for (let half = P.tall ? 1 : 0; half <= (P.tall ? 2 : 0); half++) {
    const o = dpush(
      ez > 0
        ? half === 2
          ? raisedSolidKey(x, y, ez) + 0.3
          : cliffKey(x, y, ez) + 0.01
        : x + y + (half === 1 ? 0.55 : 1.45)
    );
    o.plant = f;
    o.half = half;
    o.x = x;
    o.y = y;
    o.ez = ez;
    o.v = v;
  }
}
function drawFloraLow() {
  for (let j = 0; j < floraLow.length; j += 4) {
    ctx.globalAlpha = floraLow[j + 3];
    drawLowFlora(floraLow[j], floraLow[j + 1], floraLow[j + 2]);
  }
  ctx.globalAlpha = 1;
  floraLow.length = 0;
}
