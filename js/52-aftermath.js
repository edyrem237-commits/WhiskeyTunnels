// The burned village over time. Stage 1 is the day you come back from the first venture: fires, smoke everywhere,
// wall turrets on the ground, rubble and wreckage. Each venture after that clears more of it; the ruins stay.
// Everything here is placed by tile hash, so each stage looks the same on every visit.

/** 0 before the fire, then 1 to 4: one step of cleaning up per venture. */
const villageStage = () => (story && story.burned ? clamp(story.completed || 1, 1, 4) : 0);

const WRECK_CHAR = '#2b231e',
  ASH = '#4a4540',
  STONE = '#7d776b',
  DARK_STONE = '#5a554c';

Object.assign(DUNGEON_PROPS, {
  debris: {
    w: 1,
    d: 1,
    solid: false,
    boxes: [
      [0.1, 0.2, 0.34, 0.42, 0, 6, DARK_STONE],
      [0.16, 0.52, 0.92, 0.64, 0, 5, WRECK_CHAR, 'planks'],
      [0.56, 0.1, 0.68, 0.8, 3, 5, '#3a2c20', 'planks'],
      [0.66, 0.62, 0.9, 0.86, 0, 8, STONE],
      [0.3, 0.76, 0.46, 0.9, 0, 4, ASH],
    ],
  },
  beams: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      [0.1, 0.2, 1.9, 0.34, 0, 7, WRECK_CHAR, 'planks'],
      [0.3, 0.5, 1.7, 0.64, 0, 7, '#3a2c20', 'planks'],
      [0.7, 0.12, 0.86, 0.86, 7, 7, WRECK_CHAR, 'planks'],
      [1.3, 0.1, 1.44, 0.8, 7, 6, '#1f1915', 'planks'],
    ],
  },
  cart: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      // tipped onto its side: the bed stands on edge, one wheel in the air
      [0.3, 0.3, 1.6, 0.42, 0, 22, '#5b4128', 'planks'],
      [0.3, 0.42, 0.4, 0.62, 0, 22, '#4a3420'],
      [1.5, 0.42, 1.6, 0.62, 0, 22, '#4a3420'],
      [0.46, 0.2, 0.76, 0.3, 6, 16, '#2c2118'],
      [0.55, 0.16, 0.67, 0.2, 11, 6, '#34343a'],
      [1.6, 0.56, 1.95, 0.62, 0, 5, '#4a3420', 'planks'],
      [1.2, 0.66, 1.42, 0.9, 0, 9, '#8a6a3a', 'planks'],
      [0.5, 0.7, 0.72, 0.9, 0, 6, '#6b4a2e'],
    ],
  },
  heap: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      [0.1, 0.14, 1.9, 0.86, 0, 6, ASH],
      [0.3, 0.22, 1.1, 0.78, 6, 9, DARK_STONE, 'stone'],
      [1.1, 0.3, 1.7, 0.74, 6, 6, WRECK_CHAR, 'planks'],
      [0.5, 0.3, 0.9, 0.66, 15, 6, STONE, 'stone'],
      [0.2, 0.46, 1.6, 0.56, 15, 3, '#3a2c20', 'planks'],
    ],
  },
});

/** A wall turret lying where it fell: shaft in broken lengths, then the roof, along the axis `dx, dy`. */
function fallenTurret([tx, ty, dx, dy]) {
  const R = VILLAGE.walls.towerRadius,
    color = char(VILLAGE.walls.color, 0.22),
    cap = char(VILLAGE.walls.cap, 0.3),
    // [start along the fall, length, half width, height px, colour, pattern]
    parts = [
      [R + 0.4, 2.2, 1.6, 52, color, 'stone'],
      [R + 2.9, 1.7, 1.45, 44, color, 'stone'],
      [R + 5.0, 1.2, 1.25, 34, color, 'stone'],
      [R + 6.5, 1.0, 1.85, 16, color, 'ashlar'],
      [R + 7.7, 1.0, 1.35, 30, cap, 'shingle'],
      [R + 8.7, 1.0, 0.95, 22, cap, 'shingle'],
      [R + 9.7, 0.9, 0.5, 12, cap, 'shingle'],
    ];
  parts.forEach(([from, len, half, h, c, pattern], k) => {
    const n = Math.ceil(half * 2);
    // whole tiles, so each piece sorts and blocks on its own
    const x = tx + (dx > 0 ? Math.floor(from) : dx < 0 ? -Math.ceil(from + len) : -Math.ceil(half)),
      y = ty + (dy > 0 ? Math.floor(from) : dy < 0 ? -Math.ceil(from + len) : -Math.ceil(half)),
      w = dx ? Math.ceil(len) : n,
      d = dy ? Math.ceil(len) : n,
      a = dx ? [0, w / 2 - half] : [w / 2 - half, 0],
      box = [a[0], a[1], dx ? len : a[0] + half * 2, dy ? len : a[1] + half * 2, 0, h, c, pattern];
    const kind = 'turret_' + dx + dy + '_' + k;
    DUNGEON_PROPS[kind] = { w, d, solid: true, tall: h / Z_PX, boxes: [box] };
    addWreck(kind, x, y);
  });
  // stones thrown wide of it
  for (let k = R; k < R + 12; k++)
    for (const side of [-3, -2, 2, 3]) {
      const x = tx + dx * k + Math.abs(dy) * side,
        y = ty + dy * k + Math.abs(dx) * side;
      if (hash2D(x, y, 71) < 0.3 && wreckTileFree(x, y)) addWreck('debris', x, y);
    }
}

function addWreck(kind, x, y) {
  const P = DUNGEON_PROPS[kind];
  dungeonDecor.push({ kind, x, y, w: P.w, d: P.d, z: 0 });
  if (!P.solid) return;
  for (let ty = y; ty < y + P.d; ty++)
    for (let tx = x; tx < x + P.w; tx++) {
      const i = ty * MW + tx;
      (prefabSolidCells[i] || (prefabSolidCells[i] = [])).push({
        x0: tx + 0.1,
        y0: ty + 0.15,
        x1: tx + 0.9,
        y1: ty + 0.85,
        z0: 0,
        z1: P.tall || 0.7,
      });
    }
}
/** Open ground that wreckage may lie on: not water, a wall, a building, a bridge or other wreckage. */
function wreckTileFree(x, y) {
  if (x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2) return false;
  const i = y * MW + x,
    t = map[i];
  return (t === 0 || t === 9 || t === 14) && !prefabSolidCells[i] && !decks.get(i);
}
const onWreck = (x, y) => dungeonDecor.some(o => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.d);
/** A solid piece needs its ring open as well, so it can always be walked round. */
function wreckFits(x, y, w, d) {
  for (let ty = y - 1; ty <= y + d; ty++)
    for (let tx = x - 1; tx <= x + w; tx++) if (!wreckTileFree(tx, ty) || onWreck(tx, ty)) return false;
  const V = VILLAGE,
    keep = [V.start, [V.gate.x, V.gate.y], [V.trader.x, V.trader.y]];
  if (BOARD.x) keep.push([BOARD.x, BOARD.y]);
  const door = tavernDoor();
  if (door) keep.push([door.x, door.y]);
  for (const I of Object.values(INTERIORS)) {
    const H = I.door && V.buildings.find(q => q.id === I.building);
    if (H) keep.push([H.x + I.door[0], H.y + I.door[1]]);
  }
  return keep.every(([kx, ky]) => Math.hypot(x - kx, y - ky) > 6);
}
/** Is (x, y) within `r` tiles of one of the two streets in from the north gate? */
const onMainStreet = (x, y, r) =>
  VILLAGE.roads
    .slice(0, 2)
    .some(R => R.path.some((b, k) => k && segmentDistance(x + 0.5, y + 0.5, R.path[k - 1], b) < R.width / 2 + r));
function segmentDistance(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax,
    dy = by - ay,
    t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}

/** Smoke columns over the ruins and the fires in them, filled by `buildAftermath`. */
let villageSmoke = [],
  villageFires = [];
/** Lay the stage's damage over the burned village. */
function buildAftermath(ruins) {
  const stage = villageStage();
  villageSmoke = [];
  villageFires = [];
  if (!stage) return;
  // the turrets stay where they fell through every stage
  (VILLAGE.fallen || []).forEach(fallenTurret);
  // scorch marks stay too
  for (const r of ruins)
    for (let y = Math.floor(r.y) - 3; y <= r.y + r.d + 2; y++)
      for (let x = Math.floor(r.x) - 3; x <= r.x + r.w + 2; x++)
        if (map[y * MW + x] === 9 && hash2D(x, y, 61) < 0.3) scorched.add(y * MW + x);

  // fires and smoke
  for (const r of ruins) {
    const q = hash2D(Math.floor(r.x), Math.floor(r.y), 62),
      cx = r.x + r.w / 2,
      cy = r.y + r.d / 2,
      low = r.state === 'ruin';
    if (stage === 1) {
      villageSmoke.push({ x: cx, y: cy, z: 1, seed: q });
      if (q > 0.75) continue;
      const n = r.w * r.d > 30 ? 3 : r.w * r.d > 12 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        // inside the walls of a ruin, along the near eaves of a house that still stands
        const fx0 = Math.floor(low ? r.x + 1 + (k * (r.w - 2)) / n : r.x + r.w - 1 - (k * r.w) / 3),
          fy0 = Math.floor(r.y + r.d - 1 - (low ? k % 2 : ((k % 2) * r.d) / 2));
        villageFires.push({
          x: fx0 + 0.5,
          y: fy0 + 0.5,
          z: low ? 0.9 : Math.max(0.3, r.h * 0.6),
          level: hash2D(fx0, fy0, 63) < 0.4 ? 'high' : 'med',
        });
      }
    } else if (stage === 2 && q < 0.14) villageSmoke.push({ x: cx, y: cy, z: 0.6, seed: q });
  }
  if (stage === 4) return;

  // wreckage in the streets and against the ruins
  const near = (x, y) => ruins.some(r => x > r.x - 5 && x < r.x + r.w + 5 && y > r.y - 5 && y < r.y + r.d + 5);
  for (let y = 4; y < MH - 4; y++)
    for (let x = 4; x < MW - 4; x++) {
      const q = hash2D(x, y, 64);
      if (q > 0.09 || !wreckTileFree(x, y) || !near(x, y)) continue;
      const road = map[y * MW + x] === 9;
      if (stage === 3) {
        // swept to the roadsides
        const beside = !road && [1, -1, MW, -MW].some(n => map[y * MW + x + n] === 9);
        if (beside && q < 0.045 && wreckFits(x, y, 2, 1)) addWreck('heap', x, y);
        continue;
      }
      if (stage === 2 && onMainStreet(x, y, 1.5)) continue;
      const kind = q < 0.004 ? 'cart' : q < 0.012 ? 'beams' : 'debris';
      if (kind === 'debris') {
        if ((stage === 1 || q < 0.05) && !onWreck(x, y)) addWreck(kind, x, y);
      } else if (wreckFits(x, y, 2, 1)) addWreck(kind, x, y);
    }
}
/** Road tiles the fire blackened. */
const scorched = new Set();

// ---------- smoke ----------
let puffSprite = null;
function smokeSprite() {
  if (puffSprite) return puffSprite;
  const c = (puffSprite = document.createElement('canvas'));
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(122,115,106,1)');
  grad.addColorStop(0.6, 'rgba(122,115,106,.6)');
  grad.addColorStop(1, 'rgba(122,115,106,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}
// Smoke is big, soft and faint, so it is gathered on a canvas a quarter of the size and enlarged once. Blended puff by
// puff at full size it covered the screen several times over, each pixel smoothed from the little sprite.
const SMOKE_DOWN = 4;
let smokeLayer = null;
/** Flames, columns over the ruins, and in the first stage a haze that hangs over the whole village. */
function drawVillageSmoke() {
  const stage = villageStage();
  if (!stage || stage > 2) return;
  // like burning tiles, flames are drawn over the scenery
  for (const f of villageFires) {
    const q = toScreenZ(f.x, f.y, f.z);
    if (q.x < -90 || q.x > VW + 90 || q.y < -120 || q.y > VH + 90) continue;
    drawFlameCluster(q.x, q.y, f.level, f.x * 13.7 + f.y * 7.3, ZS * 1.4, 0.95, weather.wind || 0);
  }
  const img = smokeSprite(),
    base = ctx.globalAlpha,
    w = Math.ceil(VW / SMOKE_DOWN),
    h = Math.ceil(VH / SMOKE_DOWN),
    layer = smokeLayer || (smokeLayer = document.createElement('canvas'));
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  const g = layer.getContext('2d');
  g.clearRect(0, 0, w, h);
  let drawn = 0;
  const puff = (x, y, size, alpha) => {
    const half = size / 2;
    if (x < -half || y < -half || x > VW + half || y > VH + half) return;
    g.globalAlpha = alpha;
    g.drawImage(img, (x - half) / SMOKE_DOWN, (y - half) / SMOKE_DOWN, size / SMOKE_DOWN, size / SMOKE_DOWN);
    drawn++;
  };
  for (const s of villageSmoke) {
    const sx = sxOf(s.x, s.y),
      sy = syOf(s.x, s.y) - s.z * Z_PX;
    if (sx < -200 || sx > VW + 200 || sy < -100 || sy > VH + 260) continue;
    for (let k = 0; k < 4; k++) {
      const p = (time * 0.11 + k / 4 + s.seed * 3) % 1;
      puff(
        sx + p * 70 + Math.sin(p * 7 + k + s.seed * 9) * 10,
        sy - p * 170,
        (34 + p * 90) * ZS,
        (stage === 1 ? 0.7 : 0.35) * Math.sin(p * Math.PI)
      );
    }
  }
  if (stage === 1) {
    const CELL = 9,
      cx = Math.floor(camX / CELL),
      cy = Math.floor(camY / CELL);
    for (let j = cy - 3; j <= cy + 3; j++)
      for (let i = cx - 3; i <= cx + 3; i++) {
        const q = hash2D(i, j, 65),
          t = time * 0.02 + q,
          wx = (i + q) * CELL + Math.sin(t * 6) * 2.5,
          wy = (j + hash2D(i, j, 66)) * CELL + Math.cos(t * 5) * 2.5;
        puff(sxOf(wx, wy), syOf(wx, wy) - 60, (280 + q * 220) * ZS, 0.15 + q * 0.13);
      }
  }
  if (!drawn) return;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer, 0, 0, w * SMOKE_DOWN, h * SMOKE_DOWN);
  ctx.imageSmoothingEnabled = smooth;
  ctx.globalAlpha = base;
}
