// Builds the six preview fantasy zombie wave maps and merges them into data/maps.json.
// Run: node tools/gen-fantasy-wave-maps.js
const fs = require('fs');
const path = require('path');

const W = 92;
const H = 92;

function grid(w = W, h = H, fill = '.') {
  return Array.from({ length: h }, () => fill.repeat(w));
}

function rect(g, x, y, ww, hh, ch) {
  for (let dy = 0; dy < hh; dy++)
    for (let dx = 0; dx < ww; dx++) {
      const yy = y + dy,
        xx = x + dx;
      if (yy >= 0 && yy < g.length && xx >= 0 && xx < g[0].length)
        g[yy] = g[yy].slice(0, xx) + ch + g[yy].slice(xx + 1);
    }
}

function border(g, ch = '#') {
  const h = g.length,
    w = g[0].length;
  for (let x = 0; x < w; x++) {
    g[0] = g[0].slice(0, x) + ch + g[0].slice(x + 1);
    g[h - 1] = g[h - 1].slice(0, x) + ch + g[h - 1].slice(x + 1);
  }
  for (let y = 0; y < h; y++) {
    g[y] = ch + g[y].slice(1, w - 1) + ch;
  }
}

function biomeGrid(g, fill = 'f') {
  return g.map(row => fill.repeat(row.length));
}

function elevGrid(g, val = 0) {
  return g.map(row => row.split('').map(() => val));
}

function set(g, x, y, ch) {
  if (y < 0 || y >= g.length || x < 0 || x >= g[0].length) return;
  g[y] = g[y].slice(0, x) + ch + g[y].slice(x + 1);
}

function lineH(g, y, x0, x1, ch) {
  for (let x = x0; x <= x1; x++) if (g[y][x] !== '#') set(g, x, y, ch);
}

function lineV(g, x, y0, y1, ch) {
  for (let y = y0; y <= y1; y++) if (g[y][x] !== '#') set(g, x, y, ch);
}

function placeSpawns(g, coords) {
  for (const [x, y] of coords) {
    const ch = g[y]?.[x];
    if (ch && ch !== '@' && ch !== '#' && ch !== 'T' && ch !== 'O' && ch !== 'I') set(g, x, y, 'Z');
  }
}

function ringSpawns(g, inset = 3, step = 5) {
  const h = g.length,
    w = g[0].length;
  const spawnable = ch => ch === '.' || ch === ',' || ch === '=' || ch === ';';
  for (let x = inset; x < w - inset; x += step) {
    for (const y of [inset, h - 1 - inset]) {
      if (spawnable(g[y][x])) g[y] = g[y].slice(0, x) + 'Z' + g[y].slice(x + 1);
    }
  }
  for (let y = inset; y < h - inset; y += step) {
    for (const x of [inset, w - 1 - inset]) {
      if (spawnable(g[y][x])) g[y] = g[y].slice(0, x) + 'Z' + g[y].slice(x + 1);
    }
  }
}

/** Continuous 2–3 tile wide stone decks across water along a straight segment. */
function deckRun(bridges, g, x0, y0, x1, y1, width = 3, z = 1.5) {
  const dx = Math.sign(x1 - x0),
    dy = Math.sign(y1 - y0);
  let x = x0,
    y = y0;
  for (let i = 0; i < 200; i++) {
    for (let w = -(width >> 1); w <= width >> 1; w++) {
      const px = dx === 0 ? x + w : x;
      const py = dy === 0 ? y + w : y;
      if (g[py] && g[py][px] === '~') bridges.push({ x: px, y: py, z, thick: 0.22, color: '#c8d0dc', mat: 'stone' });
    }
    if (x === x1 && y === y1) break;
    if (x !== x1) x += dx;
    if (y !== y1) y += dy;
  }
}

/** Tall impassable gorge: playable band where SLO <= x+y <= SHI (reads left-to-right on screen). */
function carveGorgeLR(g, elev, slo, shi, x0, x1) {
  for (let y = 2; y < H - 2; y++)
    for (let x = x0; x <= x1; x++) {
      const s = x + y;
      if (s < slo - 10 || s > shi + 10) {
        set(g, x, y, '#');
        elev[y][x] = 5.5;
        continue;
      }
      if (s < slo) {
        const t = slo - s;
        elev[y][x] = Math.min(5.5, 0.6 + t * 0.65);
        set(g, x, y, t >= 2 ? '#' : ',');
      } else if (s > shi) {
        const t = s - shi;
        elev[y][x] = Math.min(5.5, 0.6 + t * 0.65);
        set(g, x, y, t >= 2 ? '#' : ',');
      } else {
        set(g, x, y, ',');
        elev[y][x] = 0;
      }
    }
}

function meta(base, m) {
  return Object.assign(
    {
      kind: 'waves',
      weather: base.weather || 'sunny',
      dayTime: base.dayTime ?? 420,
      rows: m.rows,
      biomes: m.biomes,
      elev: m.elev,
    },
    base,
    m.extra
  );
}

function saltMirrorCistern() {
  const g = grid();
  border(g);
  const cx = 46,
    cy = 46;
  rect(g, 2, 2, W - 4, H - 4, '~');
  // Compact command island + satellite plazas (mirror water fills the frame)
  rect(g, cx - 8, cy - 5, 16, 10, ',');
  rect(g, cx - 5, cy - 3, 10, 6, '=');
  set(g, cx, cy, '@');
  rect(g, cx - 22, cy - 5, 11, 10, ',');
  rect(g, cx + 12, cy - 7, 12, 12, ',');
  rect(g, cx - 10, cy + 10, 12, 9, ',');
  rect(g, cx + 8, cy + 9, 11, 8, ',');
  rect(g, cx - 28, cy - 3, 5, 6, ',');
  rect(g, cx + 22, cy + 2, 6, 7, ',');
  // 3-wide pale stone causeways over water
  for (let w = -1; w <= 1; w++) {
    lineH(g, cy + w, cx - 22, cx - 9, '=');
    lineH(g, cy + w, cx + 9, cx + 22, '=');
    lineV(g, cx + w, cy - 5, cy - 14, '=');
    lineV(g, cx + w, cy + 5, cy + 14, '=');
    lineH(g, cy + w, cx - 28, cx - 24, ',');
    lineH(g, cy + w, cx + 23, cx + 27, ',');
  }
  rect(g, cx - 6, cy - 14, 12, 3, ',');
  rect(g, cx - 6, cy + 12, 12, 3, ',');
  placeSpawns(g, [
    [cx - 26, cy],
    [cx + 27, cy],
    [cx, cy - 20],
    [cx, cy + 21],
    [cx - 24, cy - 4],
    [cx + 25, cy + 4],
    [cx - 6, cy + 16],
    [cx + 18, cy - 6],
    [cx - 20, cy + 8],
    [cx + 14, cy + 14],
  ]);
  const elev = elevGrid(g, 0);
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      if (g[y][x] === ',' || g[y][x] === '=') elev[y][x] = g[y][x] === '=' ? 0.55 : 0.45;
    }
  const bridges = [];
  deckRun(bridges, g, cx - 9, cy, cx - 22, cy, 3);
  deckRun(bridges, g, cx + 9, cy, cx + 22, cy, 3);
  deckRun(bridges, g, cx, cy - 5, cx, cy - 14, 3);
  deckRun(bridges, g, cx, cy + 5, cx, cy + 14, 3);
  return meta(
    {
      name: 'The Salt-Mirror Cistern',
      palette: 'salt-mirror',
      fx: 'salt-mirror',
      supplyAt: [cx + 4, cy],
    },
    {
      rows: g,
      biomes: biomeGrid(g, 's'),
      elev,
      extra: {
        bridges,
        prefabs: [
          { id: 'desert_arch', x: cx - 12, y: cy - 12 },
          { id: 'desert_arch', x: cx + 10, y: cy - 11 },
          { id: 'stone_pillar', x: cx - 13, y: cy + 2 },
          { id: 'stone_pillar', x: cx + 12, y: cy + 1 },
          { id: 'stone_pillar', x: cx - 2, y: cy - 9 },
          { id: 'pedestal', x: cx + 6, y: cy - 3 },
        ],
        forts: [
          { kind: 'brazier', mat: 'iron', x: cx - 8, y: cy - 5, built: true },
          { kind: 'brazier', mat: 'iron', x: cx + 7, y: cy - 4, built: true },
          { kind: 'brazier', mat: 'iron', x: cx - 6, y: cy + 6, built: true },
        ],
        lights: [
          { x: cx - 8, y: cy - 5, c: '#e8d4a8' },
          { x: cx + 7, y: cy - 4, c: '#e8d4a8' },
          { x: cx, y: cy, c: '#7eb8ff' },
        ],
      },
    }
  );
}

function basaltTideway() {
  const g = grid();
  border(g);
  const cx = 34,
    cy = 46;
  rect(g, 2, 2, W - 4, H - 4, ',');
  // Foaming surf visible on east and north-east from the shrine terrace
  for (let y = 4; y < H - 4; y++) for (let x = 46; x < W - 4; x++) set(g, x, y, '~');
  for (let y = 4; y < 24; y++) for (let x = 40; x < 48; x++) if ((x + y) % 4 < 2) set(g, x, y, '~');
  for (let y = H - 28; y < H - 4; y++) for (let x = 36; x < 50; x++) if ((x * y) % 5 < 2) set(g, x, y, '~');
  const elev = elevGrid(g, 0);
  for (let y = 6; y < H - 6; y++)
    for (let x = 8; x < 58; x++) {
      if (g[y][x] === '~') continue;
      const step = Math.floor((44 - x) / 5) + Math.floor(Math.abs(y - cy) / 14);
      elev[y][x] = Math.min(3.2, step * 0.55);
      if (g[y][x] === ',') set(g, x, y, step % 2 ? '=' : ',');
    }
  rect(g, cx - 9, cy - 9, 18, 18, '=');
  rect(g, cx - 5, cy - 5, 10, 10, ',');
  set(g, cx, cy, '@');
  for (let w = -1; w <= 1; w++) {
    lineH(g, cy + w, 10, cx - 10, '=');
    lineV(g, cx + w, cy - 9, 12, '=');
  }
  rect(g, 40, cy - 8, 4, 16, ',');
  for (let y = cy - 5; y <= cy + 5; y++) set(g, 41, y, ',');
  rect(g, 38, cy + 12, 16, 4, '=');
  lineV(g, 38, cy + 12, cy + 17, ',');
  for (const [px, py] of [
    [14, cy - 12],
    [22, cy + 14],
    [40, cy + 16],
  ])
    set(g, px, py, 'O');
  placeSpawns(g, [
    [14, cy],
    [22, cy - 6],
    [18, cy + 8],
    [cx + 12, cy + 10],
    [40, cy - 2],
  ]);
  set(g, 10, cy, 'Z');
  set(g, 39, cy + 14, 'Z');
  return meta(
    {
      name: 'The Basalt Tideway',
      palette: 'basalt-tide',
      fx: 'basalt-tide',
      supplyAt: [cx + 5, cy],
      dayTime: 380,
    },
    {
      rows: g,
      biomes: biomeGrid(g, 'd'),
      elev,
      extra: {
        prefabs: [
          { id: 'stone_pillar', x: cx - 6, y: cy - 7 },
          { id: 'stone_pillar', x: cx + 5, y: cy - 6 },
          { id: 'stone_pillar', x: cx - 5, y: cy + 5 },
          { id: 'watchtower', x: 12, y: cy - 10 },
          { id: 'desert_arch', x: 49, y: cy - 5 },
        ],
        forts: [
          { kind: 'brazier', mat: 'iron', x: cx - 3, y: cy - 8, built: true },
          { kind: 'brazier', mat: 'iron', x: 45, y: cy - 2, built: true },
          { kind: 'brazier', mat: 'iron', x: 46, y: cy + 15, built: true },
        ],
        lights: [
          { x: cx - 3, y: cy - 8, c: '#ffcc88' },
          { x: 45, y: cy - 2, c: '#66ddff' },
          { x: 46, y: cy + 15, c: '#66ddff' },
        ],
      },
    }
  );
}

function sunkenRootSanctum() {
  const g = grid();
  border(g);
  const cx = 46,
    cy = 46;
  rect(g, 4, 4, W - 8, H - 8, ',');
  // Mossy flagstone temple court with broken colonnades
  rect(g, cx - 22, cy - 18, 44, 36, '=');
  for (let x = cx - 18; x <= cx + 17; x += 9) {
    set(g, x, cy - 18, '#');
    set(g, x, cy + 17, '#');
    if (x % 18 === cx - 18) set(g, x, cy - 17, 'O');
  }
  for (let y = cy - 14; y <= cy + 13; y += 8) {
    set(g, cx - 22, y, '#');
    set(g, cx + 21, y, '#');
  }
  const pass = 5;
  lineH(g, cy - 18, cx - pass, cx + pass - 1, ',');
  lineH(g, cy + 17, cx - pass, cx + pass - 1, ',');
  lineV(g, cx - 22, cy - pass, cy + pass - 1, ',');
  lineV(g, cx + 21, cy - pass, cy + pass - 1, ',');
  rect(g, cx - 7, cy - 5, 14, 10, ',');
  for (let t = 0; t < 36; t++) {
    const x = 8 + ((t * 17) % (W - 16)),
      y = 8 + ((t * 19) % (H - 16));
    if (Math.abs(x - cx) < 14 && Math.abs(y - cy) < 11) continue;
    if (g[y][x] === ',') set(g, x, y, t % 3 ? 'T' : 'I');
  }
  for (const [x, y] of [
    [cx - 16, cy - 14],
    [cx + 14, cy - 13],
    [cx - 15, cy + 12],
    [cx + 15, cy + 11],
  ])
    if (g[y][x] === '=' || g[y][x] === ',') set(g, x, y, 'O');
  set(g, cx, cy, '@');
  placeSpawns(g, [
    [cx - 12, cy - 14],
    [cx + 10, cy - 13],
    [cx - 11, cy + 11],
    [cx + 9, cy + 10],
    [cx, cy - 12],
    [cx, cy + 11],
    [cx - 15, cy],
    [cx + 14, cy],
    [cx - 8, cy - 8],
    [cx + 7, cy + 7],
  ]);
  const elev = elevGrid(g, 0);
  for (let y = cy - 6; y <= cy + 5; y++)
    for (let x = cx - 8; x <= cx + 7; x++) if (g[y][x] === ',' || g[y][x] === '=') elev[y][x] = -0.35;
  for (let y = cy - 18; y <= cy + 17; y++)
    for (let x = cx - 22; x <= cx + 21; x++) if (g[y][x] === '=' || g[y][x] === ',') elev[y][x] = 0;
  return meta(
    {
      name: 'The Sunken Root-Sanctum',
      palette: 'root-sanctum',
      fx: 'root-sanctum',
      supplyAt: [cx + 5, cy],
      dayTime: 520,
    },
    {
      rows: g,
      biomes: biomeGrid(g, 'f'),
      elev,
      extra: {
        prefabs: [
          { id: 'church_pillar_broken', x: cx - 14, y: cy - 14 },
          { id: 'church_pillar_broken', x: cx + 11, y: cy + 10 },
          { id: 'stone_pillar', x: cx - 10, y: cy + 12 },
          { id: 'stone_pillar', x: cx + 9, y: cy - 11 },
          { id: 'church_rubble', x: cx + 14, y: cy - 16 },
          { id: 'sandstone_ruin', x: cx - 18, y: cy + 4 },
        ],
        forts: [{ kind: 'brazier', mat: 'wood', x: cx - 2, y: cy + 7, built: true }],
        lights: [
          { x: cx, y: cy, c: '#c8e8a0' },
          { x: cx - 12, y: cy - 8, c: '#e8c860' },
        ],
      },
    }
  );
}

function astrolabeMesa() {
  const g = grid();
  border(g);
  const cx = 46,
    cy = 46;
  rect(g, 2, 2, W - 4, H - 4, ',');
  const elev = elevGrid(g, 0);
  for (let y = 3; y < H - 3; y++)
    for (let x = 3; x < W - 3; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > 38) {
        set(g, x, y, '#');
        elev[y][x] = 1.8;
      } else if (d > 30) {
        set(g, x, y, ',');
        elev[y][x] = 1.1;
      } else set(g, x, y, d < 14 ? '=' : ',');
    }
  for (let ring of [10, 18, 26, 32])
    for (let a = 0; a < 360; a += 8) {
      const x = Math.round(cx + Math.cos((a * Math.PI) / 180) * ring),
        y = Math.round(cy + Math.sin((a * Math.PI) / 180) * ring * 0.82);
      if (g[y][x] !== '#') set(g, x, y, '=');
    }
  rect(g, cx - 5, cy - 26, 10, 4, '#');
  rect(g, cx - 28, cy - 5, 5, 11, ',');
  rect(g, cx + 22, cy - 4, 6, 10, ',');
  rect(g, cx - 6, cy + 20, 12, 5, ',');
  for (let y = cy - 26; y <= cy - 23; y++) for (let x = cx - 3; x <= cx + 2; x++) set(g, x, y, ',');
  set(g, cx, cy, '@');
  for (let deg = 0; deg < 360; deg += 45) {
    const x = Math.round(cx + Math.cos((deg * Math.PI) / 180) * 31),
      y = Math.round(cy + Math.sin((deg * Math.PI) / 180) * 26);
    if (g[y][x] === ',' || g[y][x] === '=') set(g, x, y, 'Z');
  }
  for (let deg = 0; deg < 360; deg += 24) {
    const x = Math.round(cx + Math.cos((deg * Math.PI) / 180) * 24),
      y = Math.round(cy + Math.sin((deg * Math.PI) / 180) * 20);
    if ((g[y][x] === ',' || g[y][x] === '=') && g[y][x] !== 'Z') set(g, x, y, 'Z');
  }
  elev[cy][cx] = 0.5;
  return meta(
    {
      name: 'The Astrolabe Mesa',
      palette: 'astrolabe',
      fx: 'astrolabe',
      supplyAt: [cx + 5, cy],
      dayTime: 1200,
      weather: 'sunny',
    },
    {
      rows: g,
      biomes: biomeGrid(g, 's'),
      elev,
      extra: {
        prefabs: [
          { id: 'stone_pillar', x: cx - 10, y: cy - 10 },
          { id: 'stone_pillar', x: cx + 9, y: cy - 9 },
          { id: 'desert_arch', x: cx - 3, y: cy - 24 },
          { id: 'bridge_span', x: cx - 2, y: cy + 18 },
          { id: 'stone_pillar', x: cx - 26, y: cy - 2 },
        ],
        forts: [{ kind: 'brazier', mat: 'iron', x: cx + 8, y: cy - 3, built: true }],
        lights: [
          { x: cx, y: cy, c: '#88ffe8' },
          { x: cx - 10, y: cy - 10, c: '#e8c050' },
        ],
      },
    }
  );
}

function ashenSprings() {
  const g = grid();
  border(g);
  const cx = 46,
    cy = 46;
  rect(g, 3, 3, W - 6, H - 6, ',');
  const pools = [
    [cx - 16, cy - 4, 11, 8],
    [cx + 3, cy - 6, 12, 9],
    [cx - 8, cy + 5, 13, 8],
    [cx + 7, cy + 4, 10, 7],
  ];
  for (const [x, y, ww, hh] of pools) rect(g, x, y, ww, hh, '~');
  const elev = elevGrid(g, 0);
  for (let y = cy - 18; y <= cy + 16; y++)
    for (let x = cx - 26; x <= cx + 24; x++) {
      if (g[y][x] === '~') {
        elev[y][x] = -0.4;
        continue;
      }
      const rim = pools.some(([px, py, ww, hh]) => x >= px - 2 && x < px + ww + 2 && y >= py - 2 && y < py + hh + 2);
      if (rim && g[y][x] === ',') elev[y][x] = 1.2 + ((x + y) % 3) * 0.55;
      else if (Math.abs(x - cx) > 12 && Math.abs(y - cy) < 12 && g[y][x] === ',')
        elev[y][x] = 1.5 + ((Math.abs(x - cx) + Math.abs(y - cy)) % 4) * 0.4;
    }
  rect(g, cx - 3, cy - 3, 6, 6, '=');
  for (let i = 0; i < 40; i++) {
    const x = 12 + ((i * 11) % (W - 24)),
      y = 12 + ((i * 17) % (H - 24));
    if (g[y][x] === ',') set(g, x, y, 'I');
  }
  for (const [x, y, ww] of [
    [cx - 22, cy - 4, 8],
    [cx + 12, cy + 2, 10],
    [cx - 8, cy + 14, 12],
  ])
    lineH(g, y, x, x + ww - 1, '=');
  set(g, cx, cy, '@');
  ringSpawns(g, 5, 6);
  return meta(
    {
      name: 'The Ashen Springs',
      palette: 'ashen-springs',
      fx: 'ashen-springs',
      supplyAt: [cx + 4, cy],
      dayTime: 440,
    },
    {
      rows: g,
      biomes: biomeGrid(g, 'a'),
      elev,
      extra: {
        prefabs: [
          { id: 'church_rubble', x: cx - 24, y: cy - 16 },
          { id: 'ice_boulder', x: cx + 20, y: cy + 14 },
          { id: 'church_cookfire', x: cx + 10, y: cy - 6 },
        ],
        lights: [
          { x: cx + 10, y: cy - 6, c: '#ff8844' },
          { x: cx - 14, y: cy - 2, c: '#55c8b8' },
          { x: cx + 12, y: cy + 10, c: '#55c8b8' },
        ],
      },
    }
  );
}

function mountainRavine() {
  const g = grid();
  border(g);
  const cx = 46,
    cy = 46;
  const elev = elevGrid(g, 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(g, x, y, '#');
  carveGorgeLR(g, elev, 88, 100, 6, 86);
  for (let y = cy - 10; y <= cy + 9; y++)
    for (let x = cx - 22; x <= cx + 21; x++) {
      const s = x + y;
      if (s >= 88 && s <= 100) {
        set(g, x, y, '=');
        elev[y][x] = 0;
      }
    }
  // Staggered side-ledge ramps (north & south within gorge)
  for (let x = cx - 16; x <= cx + 15; x += 8) {
    lineV(g, x, cy - 12, cy - 8, ',');
    lineV(g, x + 1, cy - 12, cy - 8, ',');
    lineV(g, x, cy + 8, cy + 12, ',');
    lineV(g, x + 1, cy + 8, cy + 12, ',');
    for (let y = cy - 12; y <= cy - 8; y++) elev[y][x] = elev[y][x + 1] = 0.5;
    for (let y = cy + 8; y <= cy + 12; y++) elev[y][x] = elev[y][x + 1] = 0.5;
  }
  // Flank cleft breaches in the tall cliffs (top & bottom of screen)
  for (const [x, y, w, h] of [
    [14, 30, 4, 6],
    [68, 52, 5, 6],
    [28, 58, 4, 5],
  ])
    rect(g, x, y, w, h, ',');
  ringSpawns(g, 8, 7);
  set(g, 12, cy, 'Z');
  set(g, 78, cy, 'Z');
  set(g, cx, cy, '@');
  return meta(
    {
      name: 'Mountain Ravine',
      palette: 'mountain-ravine',
      fx: 'mountain-ravine',
      supplyAt: [cx + 5, cy],
      dayTime: 300,
    },
    {
      rows: g,
      biomes: biomeGrid(g, 'f'),
      elev,
      extra: {
        prefabs: [
          { id: 'ice_boulder', x: cx - 20, y: cy - 4 },
          { id: 'ice_boulder', x: cx + 16, y: cy + 3 },
          { id: 'stone_pillar', x: cx - 14, y: cy + 6 },
        ],
        forts: [
          { kind: 'brazier', mat: 'iron', x: cx - 10, y: cy, built: true },
          { kind: 'brazier', mat: 'iron', x: cx + 9, y: cy + 2, built: true },
          { kind: 'brazier', mat: 'iron', x: cx, y: cy - 6, built: true },
        ],
        lights: [
          { x: cx - 10, y: cy, c: '#ff9933' },
          { x: cx + 9, y: cy + 2, c: '#ff9933' },
          { x: cx, y: cy - 6, c: '#ff9933' },
          { x: cx - 20, y: cy - 4, c: '#66ffee' },
          { x: cx + 16, y: cy + 3, c: '#b388ff' },
        ],
      },
    }
  );
}

const MAP_SPECS = {
  'salt-mirror-cistern': saltMirrorCistern,
  'basalt-tideway': basaltTideway,
  'sunken-root-sanctum': sunkenRootSanctum,
  'astrolabe-mesa': astrolabeMesa,
  'ashen-springs': ashenSprings,
  'mountain-ravine': mountainRavine,
};

const mapsPath = path.join(__dirname, '..', 'data', 'maps.json');
const data = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));

for (const [id, fn] of Object.entries(MAP_SPECS)) {
  data.maps[id] = fn();
  console.log('Wrote map', id, data.maps[id].rows.length + 'x' + data.maps[id].rows[0].length);
}

fs.writeFileSync(mapsPath, JSON.stringify(data, null, 2) + '\n');
console.log('Updated', mapsPath);
