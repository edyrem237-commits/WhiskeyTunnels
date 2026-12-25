// Dungeon rooms and what stands in them: room outlines, furniture and container models. Everything keeps to the
// tile axes and 45 degrees. Models are stacks of boxes, painted once and reused.

/** Cut the corners of the generated rooms: square notches or 45 degree chamfers, never across a hallway lane. */
function shapeDungeonRooms(rooms, rr) {
  for (const R of rooms) {
    const shape = R.role === 'central' ? 'chamfer' : ['plain', 'chamfer', 'notch', 'chamfer'][rr(0, 3)];
    R.shape = shape;
    if (shape === 'plain') continue;
    for (const [sx, sy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      // free tiles between this corner and the nearest hallway lane, along both walls
      const free = (lane, from, size, far) => Math.min(size, ...lane.map(v => (far ? from + size - 1 - v : v - from)));
      const k = Math.min(shape === 'notch' ? 2 : 3, free(R.laneX, R.x, R.w, sx), free(R.laneY, R.y, R.h, sy));
      for (let dy = 0; dy < k; dy++)
        for (let dx = 0; dx < (shape === 'notch' ? k : k - dy); dx++) {
          const x = sx ? R.x + R.w - 1 - dx : R.x + dx,
            y = sy ? R.y + R.h - 1 - dy : R.y + dy;
          map[y * MW + x] = 1;
        }
    }
  }
}

// ---------- furniture ----------
const WOOD = '#6b4a2e',
  WOOD_D = '#4a3420',
  IRON = '#34343a',
  SLAB = '#77756d';
/**
 * Each piece: tiles it covers, whether it blocks, and its boxes back to front as
 * [x0, y0, x1, y1, base px, height px, colour, wall pattern].
 */
const DUNGEON_PROPS = {
  brazier: {
    w: 1,
    d: 1,
    solid: true,
    fire: 30,
    boxes: [
      [0.34, 0.34, 0.66, 0.66, 0, 4, IRON],
      [0.45, 0.45, 0.55, 0.55, 4, 18, IRON],
      [0.3, 0.3, 0.7, 0.7, 22, 8, IRON],
      [0.36, 0.36, 0.64, 0.64, 29, 2, '#c4501e'],
    ],
  },
  sarcophagus: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      [0.08, 0.14, 1.92, 0.86, 0, 5, '#5c5a54', 'ashlar'],
      [0.16, 0.2, 1.84, 0.8, 5, 14, SLAB, 'ashlar'],
      [0.1, 0.16, 1.9, 0.84, 19, 5, '#8a877e'],
      [0.34, 0.34, 1.66, 0.66, 24, 3, SLAB],
      [0.4, 0.4, 0.62, 0.6, 27, 3, '#8a877e'],
    ],
  },
  rack: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      [0.1, 0.3, 0.2, 0.5, 0, 36, WOOD_D],
      [1.8, 0.3, 1.9, 0.5, 0, 36, WOOD_D],
      [0.2, 0.34, 1.8, 0.44, 28, 4, WOOD],
      [0.4, 0.46, 0.47, 0.52, 2, 38, '#9aa0a8'],
      [0.34, 0.46, 0.53, 0.52, 10, 3, IRON],
      [0.9, 0.46, 0.96, 0.52, 0, 42, WOOD],
      [0.82, 0.46, 1.04, 0.52, 34, 9, '#8b9098'],
      [1.4, 0.46, 1.47, 0.52, 2, 34, '#9aa0a8'],
      [1.34, 0.46, 1.53, 0.52, 9, 3, IRON],
      [0.1, 0.5, 1.9, 0.6, 6, 4, WOOD],
    ],
  },
  table: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      [0.3, 0.02, 1.7, 0.16, 0, 8, WOOD_D, 'planks'],
      [0.16, 0.26, 0.28, 0.38, 0, 16, WOOD_D],
      [1.72, 0.26, 1.84, 0.38, 0, 16, WOOD_D],
      [0.16, 0.66, 0.28, 0.78, 0, 16, WOOD_D],
      [1.72, 0.66, 1.84, 0.78, 0, 16, WOOD_D],
      [0.08, 0.2, 1.92, 0.82, 16, 4, WOOD, 'planks'],
      [0.4, 0.36, 0.52, 0.48, 20, 8, '#8a6a3a'],
      [0.9, 0.42, 1.14, 0.64, 20, 2, '#a8a294'],
      [1.5, 0.34, 1.58, 0.42, 20, 10, '#6b7785'],
      [0.3, 0.86, 1.7, 1, 0, 8, WOOD_D, 'planks'],
    ],
  },
  shelf: {
    w: 2,
    d: 1,
    solid: true,
    boxes: [
      [0.08, 0.1, 1.92, 0.2, 0, 46, WOOD_D, 'planks'],
      [0.08, 0.2, 0.18, 0.55, 0, 46, WOOD],
      [0.18, 0.2, 1.82, 0.52, 10, 3, WOOD],
      [0.3, 0.24, 0.55, 0.46, 13, 10, '#8a6a3a'],
      [1.1, 0.26, 1.3, 0.44, 13, 7, '#6b7785'],
      [0.18, 0.2, 1.82, 0.52, 27, 3, WOOD],
      [0.6, 0.26, 0.72, 0.42, 30, 9, '#7a5a48'],
      [0.82, 0.28, 0.94, 0.42, 30, 6, '#6f7f5a'],
      [1.4, 0.24, 1.7, 0.46, 30, 8, '#8a6a3a'],
      [1.82, 0.2, 1.92, 0.55, 0, 46, WOOD],
      [0.08, 0.1, 1.92, 0.55, 46, 3, WOOD],
    ],
  },
  bones: {
    w: 1,
    d: 1,
    boxes: [
      [0.2, 0.3, 0.6, 0.37, 0, 3, '#b9b2a0'],
      [0.5, 0.5, 0.57, 0.86, 0, 3, '#a8a290'],
      [0.62, 0.24, 0.8, 0.42, 0, 8, '#c4bda9'],
      [0.24, 0.66, 0.46, 0.72, 0, 3, '#b9b2a0'],
    ],
  },
  fountain: {
    w: 2,
    d: 2,
    solid: true,
    boxes: [
      [0.12, 0.12, 1.88, 1.88, 0, 6, '#5c5a54', 'ashlar'],
      [0.24, 0.24, 1.76, 1.76, 6, 9, SLAB, 'ashlar'],
      [0.36, 0.36, 1.64, 1.64, 15, 1, '#3f7f92'],
      [0.8, 0.8, 1.2, 1.2, 16, 18, '#8a877e'],
      [0.66, 0.66, 1.34, 1.34, 34, 4, SLAB],
      [0.76, 0.76, 1.24, 1.24, 38, 1, '#5aa3b8'],
    ],
  },
  grave: {
    w: 1,
    d: 2,
    boxes: [
      [0.2, 0.1, 0.8, 0.26, 0, 26, SLAB, 'ashlar'],
      [0.28, 0.12, 0.72, 0.24, 26, 5, '#8a877e'],
      [0.18, 0.4, 0.82, 1.8, 0, 3, '#4a3d2e'],
      [0.28, 0.52, 0.72, 1.68, 3, 3, '#574837'],
    ],
  },
  rubble: {
    w: 1,
    d: 1,
    boxes: [
      [0.18, 0.16, 0.48, 0.44, 0, 9, '#5f5d57'],
      [0.56, 0.24, 0.72, 0.4, 0, 5, '#6b6961'],
      [0.4, 0.48, 0.78, 0.8, 0, 12, '#66645d'],
      [0.16, 0.66, 0.3, 0.82, 0, 4, '#77756d'],
      [0.78, 0.62, 0.9, 0.74, 0, 3, '#6b6961'],
    ],
  },
};
/** What a room is furnished with; the roles that pace a floor have their own. */
const DUNGEON_THEMES = {
  central: ['brazier', 'brazier', 'brazier', 'brazier', 'rubble', 'rubble'],
  treasure: ['brazier', 'brazier', 'shelf', 'shelf'],
  hatch: ['brazier', 'brazier', 'bones', 'rubble'],
  crypt: ['sarcophagus', 'sarcophagus', 'sarcophagus', 'bones', 'bones', 'brazier'],
  armory: ['rack', 'rack', 'table', 'brazier', 'rubble'],
  mess: ['table', 'table', 'shelf', 'brazier', 'bones'],
  ruin: ['rubble', 'rubble', 'rubble', 'bones', 'bones', 'brazier'],
  // rooms with a purpose (js/62-delve.js)
  camp: ['brazier', 'brazier', 'rubble'],
  den: ['bones', 'bones', 'brazier', 'brazier', 'rubble'],
  shrine: ['fountain', 'brazier', 'brazier'],
  graves: ['grave', 'grave', 'grave', 'bones', 'brazier'],
};

/** A spot needs the piece's tiles and the ring round them open and level, so nothing is ever blocked off. */
function dungeonSpotFree(x, y, w, d, sx, sy, overFoes = false) {
  if (Math.hypot(x - sx, y - sy) < 4) return false;
  const z = elev[y * MW + x];
  for (let ty = y - 1; ty <= y + d; ty++)
    for (let tx = x - 1; tx <= x + w; tx++) {
      const i = ty * MW + tx;
      if (map[i] !== 3 || elev[i] !== z || dungeonStairs.has(i) || propAt(tx, ty) || prefabSolidCells[i]) return false;
      if (dungeonDecor.some(o => tx >= o.x && tx < o.x + (o.w || 1) && ty >= o.y && ty < o.y + (o.d || 1)))
        return false;
    }
  const on = e => e.x > x - 1 && e.x < x + w + 1 && e.y > y - 1 && e.y < y + d + 1;
  return (overFoes || !ents.some(on)) && !party.some(on);
}
/** Furnish each room along its walls, on its own seed so it never disturbs the layout or the loot. */
function furnishDungeon(rooms, seed, sx, sy) {
  const lr = mulberry32(seed ^ 0x51f0a37);
  const plain = delving()
    ? areaAt()
        .A.themes.split(',')
        .map(t => t.trim())
        .filter(t => DUNGEON_THEMES[t])
    : ['crypt', 'armory', 'mess', 'ruin'];
  let next = Math.floor(lr() * plain.length);
  for (const R of rooms) {
    R.theme = DUNGEON_THEMES[R.role] ? R.role : DUNGEON_THEMES[R.kind] ? R.kind : plain[next++ % plain.length];
    const spots = [];
    for (let y = R.y + 1; y < R.y + R.h - 1; y++)
      for (let x = R.x + 1; x < R.x + R.w - 1; x++) {
        if ((R.laneY || []).includes(y) && (x < R.x + 3 || x > R.x + R.w - 4)) continue;
        if ((R.laneX || []).includes(x) && (y < R.y + 3 || y > R.y + R.h - 4)) continue;
        const edge = Math.min(x - R.x, y - R.y, R.x + R.w - 1 - x, R.y + R.h - 1 - y);
        spots.push([edge + lr() * 1.5, x, y]);
      }
    spots.sort((a, b) => a[0] - b[0]);
    for (const kind of DUNGEON_THEMES[R.theme]) {
      const P = DUNGEON_PROPS[kind];
      // start somewhere random so pieces spread round the room
      const from = Math.floor(lr() * spots.length * 0.6);
      for (let k = 0; k < spots.length; k++) {
        const [, x, y] = spots[(from + k) % spots.length];
        if (x + P.w > R.x + R.w - 1 || y + P.d > R.y + R.h - 1 || !dungeonSpotFree(x, y, P.w, P.d, sx, sy, P.d > 1))
          continue;
        const z = elev[y * MW + x];
        dungeonDecor.push({ kind, x, y, w: P.w, d: P.d, z });
        if (P.solid)
          for (let ty = y; ty < y + P.d; ty++)
            for (let tx = x; tx < x + P.w; tx++) {
              const i = ty * MW + tx;
              (prefabSolidCells[i] || (prefabSolidCells[i] = [])).push({
                x0: tx + (tx === x ? 0.15 : 0),
                y0: ty + (ty === y ? 0.2 : 0),
                x1: tx + (tx === x + P.w - 1 ? 0.85 : 1),
                y1: ty + (ty === y + P.d - 1 ? 0.8 : 1),
                z0: z,
                z1: z + 0.9,
              });
            }
        break;
      }
    }
  }
}

// ---------- drawing ----------
/** A stack of boxes painted once; `ox, oy` is where tile corner (0, 0) lands in the picture. */
function boxModel(key, w, d, boxes) {
  const tall = Math.max(...boxes.map(b => b[4] + b[5]));
  return bake(
    key,
    Math.ceil((w + d) * HW) + 4,
    Math.ceil(tall + (w + d) * HH) + 4,
    Math.ceil(d * HW) + 2,
    Math.ceil(tall) + 2,
    () => {
      faceSeed = 29;
      for (const [x0, y0, x1, y1, z, h, color, pattern] of boxes)
        paintPrism(
          [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ],
          z / Z_PX,
          (z + h) / Z_PX,
          { color, pattern: pattern || 'flat' }
        );
    }
  );
}
const drawModel = (c, x, y, z) => ctx.drawImage(c, Math.round(sxOf(x, y) - c.ox), Math.round(syOf(x, y) - z - c.oy));
function drawDungeonProp(o) {
  const P = DUNGEON_PROPS[o.kind],
    z = o.z * Z_PX;
  drawModel(boxModel('dprop,' + o.kind, P.w, P.d, P.boxes), o.x, o.y, z);
  if (!P.fire) return;
  // square tongues of flame that lick up out of the bowl
  for (let k = 0; k < 5; k++) {
    const t = (time * 1.6 + k * 0.21 + o.x * 0.13) % 1,
      r = 0.1 * (1 - t) + 0.02,
      px = o.x + 0.5 + Math.sin(k * 2.4 + time * 3) * 0.08,
      py = o.y + 0.5 + Math.cos(k * 1.7 + time * 2) * 0.08;
    prismAt(
      px - r,
      py - r,
      px + r,
      py + r,
      z + P.fire + t * 16,
      5 * (1 - t) + 2,
      t < 0.3 ? '#ffd36b' : '#ff8a2a',
      '#b8431a',
      '#e0661f'
    );
  }
}

/** A lighter or darker hex colour; box colours must stay hex because painting shades them again. */
const tone = (hex, f) =>
  '#' +
  [1, 3, 5]
    .map(i =>
      clamp(Math.round(parseInt(hex.slice(i, i + 2), 16) * f), 0, 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
/** Chest, crate and barrel. */
function containerBoxes(type, c, open) {
  const wood = c,
    dark = tone(c, 0.62),
    iron = IRON;
  if (type === 'chest' || type === 'gamble_chest') {
    const body = [
      [0.14, 0.24, 0.86, 0.76, 0, 13, wood, 'planks'],
      [0.12, 0.22, 0.2, 0.78, 0, 14, iron],
      [0.8, 0.22, 0.88, 0.78, 0, 14, iron],
    ];
    const lid = open
      ? [
          [0.14, 0.14, 0.86, 0.24, 9, 22, wood, 'planks'],
          [0.2, 0.3, 0.8, 0.7, 13, 1, '#0d0b09'],
        ]
      : [
          [0.14, 0.24, 0.86, 0.76, 13, 5, tone(c, 1.2)],
          [0.14, 0.34, 0.86, 0.66, 18, 3, tone(c, 1.32)],
          [0.2, 0.24, 0.26, 0.76, 13, 6, iron],
          [0.74, 0.24, 0.8, 0.76, 13, 6, iron],
          [0.44, 0.76, 0.56, 0.8, 8, 8, '#c9a24a'],
        ];
    return open ? lid.slice(0, 1).concat(body, lid.slice(1)) : body.concat(lid);
  }
  if (type === 'supply_post')
    return [
      [0.08, 0.3, 0.92, 0.8, 0, 14, wood, 'planks'],
      [0.04, 0.26, 0.96, 0.84, 14, 3, tone(c, 1.3), 'planks'],
      [0.1, 0.32, 0.16, 0.38, 17, 24, dark],
      [0.84, 0.32, 0.9, 0.38, 17, 24, dark],
      [0.02, 0.2, 0.98, 0.7, 41, 3, '#7c3a34'],
      [0.24, 0.42, 0.44, 0.62, 17, 7, '#d8cfb8'],
      [0.56, 0.44, 0.74, 0.6, 17, 9, '#9a2e2e'],
    ];
  if (type === 'crate')
    return [
      [0.2, 0.2, 0.8, 0.8, 0, 22, wood, 'planks'],
      [0.18, 0.76, 0.26, 0.84, 0, 23, dark],
      [0.76, 0.18, 0.84, 0.26, 0, 23, dark],
      [0.76, 0.76, 0.84, 0.84, 0, 23, dark],
      [0.18, 0.18, 0.82, 0.82, 22, 3, tone(c, 1.18), 'planks'],
    ];
  return [
    [0.3, 0.3, 0.7, 0.7, 0, 6, dark, 'planks'],
    [0.26, 0.26, 0.74, 0.74, 6, 3, iron],
    [0.24, 0.24, 0.76, 0.76, 9, 11, wood, 'planks'],
    [0.26, 0.26, 0.74, 0.74, 20, 3, iron],
    [0.3, 0.3, 0.7, 0.7, 23, 6, dark, 'planks'],
    [0.34, 0.34, 0.66, 0.66, 29, 1, tone(c, 1.25)],
  ];
}
function drawContainer(p, open) {
  drawModel(
    boxModel(['container', p.type, p.d.color, open].join(), 1, 1, containerBoxes(p.type, p.d.color, open)),
    p.x,
    p.y,
    0
  );
}
