// Builds the five preview fantasy zombie wave maps and merges them into data/maps.json.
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

function spawnOnStoneRing(g, inset = 4, step = 6) {
  const h = g.length,
    w = g[0].length;
  for (let x = inset; x < w - inset; x += step)
    for (const y of [inset, h - 1 - inset]) if (g[y][x] === ',') g[y] = g[y].slice(0, x) + 'Z' + g[y].slice(x + 1);
  for (let y = inset; y < h - inset; y += step)
    for (const x of [inset, w - 1 - inset]) if (g[y][x] === ',') g[y] = g[y].slice(0, x) + 'Z' + g[y].slice(x + 1);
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

function bridgesAlong(g, ch = '~', z = 1.5) {
  const out = [];
  for (let y = 1; y < g.length - 1; y++)
    for (let x = 1; x < g[0].length - 1; x++) {
      if (g[y][x] !== ch) continue;
      const dry =
        (g[y - 1][x] === ',' || g[y + 1][x] === ',' || g[y][x - 1] === ',' || g[y][x + 1] === ',') &&
        (g[y - 1][x] === ',' || g[y + 1][x] === ',') &&
        (g[y][x - 1] === ',' || g[y][x + 1] === ',');
      if (dry) out.push({ x, y, z, thick: 0.2, color: '#5a4a38', mat: 'stone' });
    }
  return out;
}

// 1. Salt-Mirror Cistern
function saltMirrorCistern() {
  const g = grid();
  border(g);
  const cx = (W / 2) | 0,
    cy = (H / 2) | 0;
  rect(g, 2, 2, W - 4, H - 4, '~');
  const islands = [
    [cx - 18, cy - 12, 14, 8],
    [cx - 6, cy - 16, 10, 7],
    [cx + 8, cy - 10, 12, 9],
    [cx - 10, cy + 6, 11, 8],
    [cx + 6, cy + 10, 10, 7],
  ];
  for (const [x, y, ww, hh] of islands) {
    rect(g, x, y, ww, hh, ',');
    rect(g, x + 1, y + 1, ww - 2, 1, '#');
    rect(g, x + 1, y + hh - 2, ww - 2, 1, '#');
    rect(g, x + 1, y + 1, 1, hh - 2, '#');
    rect(g, x + ww - 2, y + 1, 1, hh - 2, '#');
  }
  lineH(g, cy, cx - 22, cx + 21, ',');
  lineV(g, cx, cy - 22, cy + 21, ',');
  lineH(g, cy - 8, cx - 8, cx + 7, ',');
  lineV(g, cx + 2, cy - 6, cy + 5, ',');
  g[cy] = g[cy].slice(0, cx) + '@' + g[cy].slice(cx + 1);
  for (const [x, y, ww, hh] of islands) {
    for (let dx = 2; dx < ww - 2; dx += 4) {
      set(g, x + dx, y + 1, 'Z');
      set(g, x + dx, y + hh - 2, 'Z');
    }
    for (let dy = 2; dy < hh - 2; dy += 4) {
      set(g, x + 1, y + dy, 'Z');
      set(g, x + ww - 2, y + dy, 'Z');
    }
  }
  for (let x = cx - 20; x <= cx + 20; x += 7) {
    set(g, x, 6, 'Z');
    set(g, x, H - 7, 'Z');
  }
  const elev = elevGrid(g, 0);
  for (const [x, y, ww, hh] of islands)
    for (let dy = 0; dy < hh; dy++) for (let dx = 0; dx < ww; dx++) elev[y + dy][x + dx] = 0.5;
  const biomes = biomeGrid(g, 'f');
  return {
    name: 'The Salt-Mirror Cistern',
    kind: 'waves',
    palette: 'salt-mirror',
    rows: g,
    biomes,
    elev,
    bridges: bridgesAlong(g),
    prefabs: [
      { id: 'desert_arch', x: cx - 20, y: cy - 14 },
      { id: 'desert_arch', x: cx + 14, y: cy - 12 },
      { id: 'sandstone_ruin', x: cx + 10, y: cy + 12 },
      { id: 'stone_pillar', x: cx - 14, y: cy + 8 },
      { id: 'stone_pillar', x: cx + 2, y: cy - 14 },
      { id: 'well', x: cx - 4, y: cy - 2 },
    ],
  };
}

// 2. Basalt Tideway
function basaltTideway() {
  const g = grid();
  border(g);
  const cx = (W / 2) | 0,
    cy = (H / 2) | 0;
  rect(g, 3, 3, W - 6, H - 6, '~');
  for (let ring = 38; ring >= 8; ring -= 9) {
    for (let a = 0; a < 360; a += 12) {
      const rad = (a * Math.PI) / 180;
      const x = Math.round(cx + Math.cos(rad) * ring);
      const y = Math.round(cy + Math.sin(rad) * ring);
      if (x > 2 && x < W - 3 && y > 2 && y < H - 3 && g[y][x] === '~')
        g[y] = g[y].slice(0, x) + ',' + g[y].slice(x + 1);
    }
  }
  rect(g, cx - 10, cy - 10, 20, 20, ',');
  rect(g, cx - 3, cy - 3, 6, 6, '.');
  // Main causeway south (4 wide)
  rect(g, cx - 2, cy + 10, 5, 32, ',');
  // Wide tide-shelf west (6 wide)
  rect(g, 5, cy - 12, 22, 24, ',');
  // Broken sea-arch east (3 wide, gap in wall)
  rect(g, cx + 10, cy - 8, 28, 5, ',');
  rect(g, cx + 10, cy + 4, 28, 5, ',');
  rect(g, cx + 28, cy - 3, 3, 8, ',');
  rect(g, cx + 10, cy - 1, 4, 3, '~');
  rect(g, cx - 8, cy - 16, 16, 2, '#');
  rect(g, cx - 8, cy + 14, 16, 2, '#');
  g[cy] = g[cy].slice(0, cx) + '@' + g[cy].slice(cx + 1);
  ringSpawns(g, 5, 5);
  g[H - 6] = g[H - 6].slice(0, cx) + 'Z' + g[H - 6].slice(cx + 1);
  g[cy - 13] = g[cy - 13].slice(0, 5) + 'Z' + g[cy - 13].slice(6);
  g[cy + 1] = g[cy + 1].slice(0, W - 6) + 'Z' + g[cy + 1].slice(W - 5);
  const elev = elevGrid(g, 0);
  for (let y = 4; y < H - 4; y++)
    for (let x = 4; x < W - 4; x++)
      if (g[y][x] === ',') {
        const d = Math.hypot(x - cx, y - cy);
        elev[y][x] = Math.min(2, Math.round((d / 14) * 2) / 2);
      }
  const biomes = biomeGrid(g, 'd');
  return {
    name: 'The Basalt Tideway',
    kind: 'waves',
    palette: 'basalt-tide',
    rows: g,
    biomes,
    elev,
    bridges: bridgesAlong(g),
    prefabs: [
      { id: 'stone_pillar', x: cx - 2, y: cy - 6 },
      { id: 'stone_pillar', x: cx + 3, y: cy - 6 },
      { id: 'pedestal', x: cx, y: cy - 1 },
      { id: 'desert_arch', x: cx + 24, y: cy - 6 },
    ],
  };
}

// 3. Sunken Root-Sanctum — see sunkenRootSanctumFixed below

// 4. Astrolabe Mesa
function astrolabeMesa() {
  const g = grid();
  border(g);
  const cx = (W / 2) | 0,
    cy = (H / 2) | 0;
  rect(g, 2, 2, W - 4, H - 4, '.');
  for (let r = 40; r >= 6; r -= 7) {
    for (let a = 0; a < 360; a += 4) {
      const rad = (a * Math.PI) / 180;
      const x = Math.round(cx + Math.cos(rad) * r);
      const y = Math.round(cy + Math.sin(rad) * r);
      if (x > 2 && x < W - 3 && y > 2 && y < H - 3) g[y] = g[y].slice(0, x) + ',' + g[y].slice(x + 1);
    }
  }
  rect(g, cx - 2, cy - 2, 4, 4, '=');
  // North: collapsed dome (breached — low walls, not a seal)
  rect(g, cx - 14, 8, 5, 10, '#');
  rect(g, cx + 9, 8, 5, 10, '#');
  rect(g, cx - 6, 10, 12, 8, '.');
  lineH(g, 16, cx - 3, cx + 2, ',');
  // East: nave (stone hall)
  rect(g, cx + 14, cy - 10, 20, 20, ',');
  rect(g, cx + 18, cy - 6, 4, 12, '=');
  // South: bridgehead
  rect(g, cx - 8, cy + 14, 16, 18, ',');
  lineH(g, cy + 22, cx - 6, cx + 5, '=');
  // West: crater dial
  rect(g, 6, cy - 14, 20, 28, ',');
  for (let y = cy - 8; y < cy + 8; y++)
    for (let x = 8; x < 24; x++)
      if ((x - 16) ** 2 + (y - cy) ** 2 < 36) g[y] = g[y].slice(0, x) + '.' + g[y].slice(x + 1);
  rect(g, cx - 12, cy - 4, 24, 2, '#');
  rect(g, cx - 12, cy + 2, 24, 2, '#');
  g[cy] = g[cy].slice(0, cx) + '@' + g[cy].slice(cx + 1);
  ringSpawns(g, 4, 6);
  const biomes = biomeGrid(g, 's');
  for (let y = cy - 20; y < cy + 20; y++)
    for (let x = cx - 20; x < cx + 20; x++)
      if (x > 2 && y > 2 && x < W - 3 && y < H - 3) biomes[y] = biomes[y].slice(0, x) + 'f' + biomes[y].slice(x + 1);
  const elev = elevGrid(g, 0);
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < W - 4; x++) if (g[y][x] === ',') elev[y][x] = 0.5;
  for (let y = cy - 8; y < cy + 8; y++) for (let x = 8; x < 24; x++) if (g[y][x] === '.') elev[y][x] = 0;
  return {
    name: 'The Astrolabe Mesa',
    kind: 'waves',
    palette: 'astrolabe',
    rows: g,
    biomes,
    elev,
    prefabs: [
      { id: 'stone_pillar', x: cx - 10, y: cy - 10 },
      { id: 'stone_pillar', x: cx + 9, y: cy - 9 },
      { id: 'sandstone_ruin', x: cx - 4, y: 8 },
      { id: 'bridge_span', x: cx - 2, y: cy + 18 },
      { id: 'pedestal', x: cx + 20, y: cy - 2 },
    ],
  };
}

// 5. Ashen Springs
function ashenSprings() {
  const g = grid();
  border(g);
  const cx = (W / 2) | 0,
    cy = (H / 2) | 0;
  rect(g, 3, 3, W - 6, H - 6, ',');
  const pools = [
    [cx - 24, cy - 8, 10, 8],
    [cx + 12, cy - 14, 12, 9],
    [cx - 10, cy + 12, 14, 10],
    [cx + 16, cy + 10, 11, 8],
  ];
  for (const [x, y, ww, hh] of pools) rect(g, x, y, ww, hh, '~');
  for (let i = 0; i < 35; i++) {
    const x = 10 + ((i * 13) % (W - 20));
    const y = 10 + ((i * 19) % (H - 20));
    if (g[y][x] === ',') g[y] = g[y].slice(0, x) + 'I' + g[y].slice(x + 1);
  }
  lineH(g, cy, 6, W - 7, ',');
  lineV(g, cx, 6, H - 7, ',');
  rect(g, cx - 20, cy - 6, 12, 4, ',');
  rect(g, cx + 8, cy + 4, 14, 4, ',');
  rect(g, cx - 6, cy - 22, 4, 10, ',');
  rect(g, cx + 14, cy + 16, 4, 12, ',');
  for (const [x, y, ww, hh] of [
    [cx - 30, cy - 20, 8, 3],
    [cx + 20, cy - 18, 9, 3],
    [cx - 28, cy + 18, 10, 3],
  ])
    rect(g, x, y, ww, hh, '#');
  g[cy] = g[cy].slice(0, cx) + '@' + g[cy].slice(cx + 1);
  ringSpawns(g, 5, 6);
  const elev = elevGrid(g, 0);
  for (const [x, y, ww, hh] of [
    [cx - 30, cy - 20, 8, 3],
    [cx + 20, cy - 18, 9, 3],
    [cx - 28, cy + 18, 10, 3],
  ])
    for (let dy = 0; dy < hh; dy++) for (let dx = 0; dx < ww; dx++) elev[y + dy][x + dx] = 1;
  return {
    name: 'The Ashen Springs',
    kind: 'waves',
    palette: 'ashen-springs',
    rows: g,
    biomes: biomeGrid(g, 'a'),
    elev,
    prefabs: [
      { id: 'church_rubble', x: cx - 28, y: cy - 22 },
      { id: 'church_beam', x: cx + 22, y: cy - 20 },
      { id: 'church_cookfire', x: cx + 10, y: cy - 8 },
      { id: 'well', x: cx - 12, y: cy + 6 },
    ],
  };
}

function sunkenRootSanctumFixed() {
  const g = grid();
  border(g);
  const cx = (W / 2) | 0,
    cy = (H / 2) | 0;
  rect(g, 4, 4, W - 8, H - 8, ',');
  const outer = 6,
    inner = 22;
  rect(g, cx - outer, cy - outer, outer * 2 + 1, outer * 2 + 1, '#');
  rect(g, cx - inner / 2, cy - inner / 2, inner, inner, '.');
  const passW = 4;
  lineH(g, cy - outer, cx - passW, cx + passW - 1, ',');
  lineH(g, cy + outer, cx - passW, cx + passW - 1, ',');
  lineV(g, cx - outer, cy - passW, cy + passW - 1, ',');
  lineV(g, cx + outer, cy - passW, cy + passW - 1, ',');
  lineH(g, cy, cx - inner / 2, cx + inner / 2 - 1, ',');
  lineV(g, cx, cy - inner / 2, cy + inner / 2 - 1, ',');
  for (let t = 0; t < 40; t++) {
    const x = 8 + ((t * 17) % (W - 16));
    const y = 8 + ((t * 23) % (H - 16));
    if (g[y][x] === '.' || g[y][x] === ',') g[y] = g[y].slice(0, x) + (t % 3 ? 'T' : 'I') + g[y].slice(x + 1);
  }
  g[cy] = g[cy].slice(0, cx) + '@' + g[cy].slice(cx + 1);
  ringSpawns(g, 5, 6);
  const elev = elevGrid(g, 0);
  for (let y = cy - inner / 2; y < cy + inner / 2; y++)
    for (let x = cx - inner / 2; x < cx + inner / 2; x++) elev[y][x] = 0;
  for (let y = 4; y < H - 4; y++)
    for (let x = 4; x < W - 4; x++) {
      const dx = Math.abs(x - cx),
        dy = Math.abs(y - cy);
      if (g[y][x] === ',' && dx > outer + 2 && dy > outer + 2) elev[y][x] = 0.5;
    }
  return {
    name: 'The Sunken Root-Sanctum',
    kind: 'waves',
    palette: 'root-sanctum',
    rows: g,
    biomes: biomeGrid(g, 'f'),
    elev,
    prefabs: [
      { id: 'church_pillar_broken', x: cx - 12, y: cy - 12 },
      { id: 'church_pillar_broken', x: cx + 10, y: cy + 9 },
      { id: 'church_rubble', x: cx + 8, y: cy - 10 },
      { id: 'church_rubble', x: cx - 9, y: cy + 7 },
      { id: 'sandstone_ruin', x: cx - 18, y: cy - 4 },
    ],
  };
}

function mountainRavine() {
  const g = grid();
  border(g);
  const cx = (W / 2) | 0,
    cy = (H / 2) | 0;
  rect(g, 2, 2, W - 4, H - 4, ',');
  // Broad central basin (not a single-file choke)
  for (let y = cy - 18; y <= cy + 17; y++) for (let x = cx - 22; x <= cx + 21; x++) set(g, x, y, '.');
  rect(g, cx - 14, cy - 12, 28, 24, ',');
  // North / south gorge mouths (6–7 tiles wide, opening into the basin)
  lineH(g, 10, cx - 5, cx + 4, ',');
  lineH(g, 11, cx - 4, cx + 3, ',');
  lineH(g, H - 11, cx - 5, cx + 4, ',');
  lineH(g, H - 12, cx - 4, cx + 3, ',');
  // Cliff bands east and west
  for (let y = 8; y < H - 8; y++) {
    if (y < cy - 10 || y > cy + 12) set(g, 9, y, '#');
    if (!(y > cy - 6 && y < cy + 5)) set(g, 10, y, '#');
    set(g, W - 10, y, '#');
    if (!(y > cy - 14 && y < cy - 6)) set(g, W - 11, y, '#');
    if (!(y > cy + 8 && y < cy + 16)) set(g, W - 11, y, '#');
  }
  // Three east-flank cleft approaches (4 tiles wide)
  for (const y0 of [cy - 16, cy - 2, cy + 12])
    for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 4; dx++) set(g, W - 14 + dx, y0 + dy, ',');
  lineV(g, W - 15, cy - 15, cy - 11, ',');
  lineV(g, W - 15, cy - 1, cy + 3, ',');
  lineV(g, W - 15, cy + 11, cy + 16, ',');
  // West staggered ledge ramps (4 wide, terraced)
  rect(g, 12, cy - 22, 9, 6, ',');
  rect(g, 14, cy - 14, 8, 5, ',');
  rect(g, 16, cy - 6, 7, 14, ',');
  rect(g, 14, cy + 10, 8, 6, ',');
  lineV(g, 20, cy - 20, cy + 14, ',');
  lineH(g, cy - 8, 18, 26, ',');
  lineH(g, cy + 4, 17, 25, ',');
  // Broken cliff stubs in the basin for bomber targets
  rect(g, cx - 20, cy + 8, 5, 2, '#');
  rect(g, cx + 14, cy - 10, 4, 2, '#');
  rect(g, cx - 6, cy + 14, 6, 2, '#');
  // North/south gorge lip walls (angled, not sealing the basin)
  for (let x = cx - 24; x <= cx + 23; x++) {
    if (Math.abs(x - cx) > 8) {
      set(g, x, 9, '#');
      set(g, x, H - 10, '#');
    }
  }
  set(g, cx, cy, '@');
  ringSpawns(g, 6, 7);
  spawnOnStoneRing(g, 7, 6);
  for (const x of [cx - 20, cx + 18]) {
    set(g, x, 10, 'Z');
    set(g, x, H - 11, 'Z');
  }
  const elev = elevGrid(g, 0);
  for (let y = 12; y < cy - 6; y++) for (let x = 12; x <= 22; x++) if (g[y][x] === ',') elev[y][x] = 1;
  for (let y = cy - 14; y < cy + 4; y++) for (let x = 14; x <= 22; x++) if (g[y][x] === ',') elev[y][x] = 0.5;
  for (let y = cy + 8; y < cy + 16; y++) for (let x = 14; x <= 21; x++) if (g[y][x] === ',') elev[y][x] = 1;
  for (let y = 10; y < H - 10; y++) for (let x = 8; x <= 11; x++) if (g[y][x] === '#') elev[y][x] = 1.5;
  return {
    name: 'Mountain Ravine',
    kind: 'waves',
    palette: 'mountain-ravine',
    fx: 'mountain-ravine',
    rows: g,
    biomes: biomeGrid(g, 'f'),
    elev,
    prefabs: [
      { id: 'ice_boulder', x: cx - 22, y: cy - 6 },
      { id: 'ice_boulder', x: cx + 18, y: cy + 8 },
      { id: 'stone_pillar', x: cx - 16, y: cy + 10 },
      { id: 'stone_pillar', x: cx + 12, y: cy - 12 },
      { id: 'church_rubble', x: 12, y: cy - 20 },
      { id: 'watchtower', x: W - 18, y: cy - 18 },
    ],
  };
}

const MAP_SPECS = {
  'salt-mirror-cistern': saltMirrorCistern,
  'basalt-tideway': basaltTideway,
  'sunken-root-sanctum': sunkenRootSanctumFixed,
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
