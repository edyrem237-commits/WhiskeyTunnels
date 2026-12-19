// Builds floors and the waves field from the authored maps in data/maps.json.
// ---------- maps ----------
function newMap(w, h, fill) {
  MW = w;
  MH = h;
  map = new Uint8Array(w * h).fill(fill);
  biome = new Uint8Array(w * h);
  elev = new Float32Array(w * h);
  decks = new Map();
  worldPrefabs = [];
  prefabSolidCells = new Array(w * h);
  seen = new Uint8Array(w * h);
  vis = new Uint8Array(w * h);
  flowE = new Int32Array(w * h);
  flowP = new Int32Array(w * h);
  nextE = new Int32Array(w * h).fill(-1);
  nextP = new Int32Array(w * h).fill(-1);
  hashHead = new Int32Array(w * h);
  fortCells = new Array(w * h);
  forts = [];
  treeHp = new Map();
  saplings = new Map();
  fireTiles = new Map();
  wetTiles = new Map();
}
const tileAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH ? 1 : map[y * MW + x]);
const biomeAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH || !biome ? 0 : biome[y * MW + x]);
const biomeNameAt = (x, y) => BIOME_IDS[biomeAt(x, y)] || 'forest';
const elevAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH || !elev ? 0 : elev[y * MW + x]);
const deckAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH || !decks ? null : decks.get(y * MW + x) || null);
function addPrefabInstance(id, x, y, rot = 0) {
  const def = PREFABS && PREFABS[id];
  if (!def || !Array.isArray(def.boxes)) return null;
  const baseZ = elevAt(Math.floor(x), Math.floor(y));
  const w = def.w || 1,
    d = def.d || 1;
  const r = (((rot || 0) % 4) + 4) % 4;
  const boxes = def.boxes.map(b => {
    let bx = b.x,
      by = b.y,
      bw = b.w,
      bd = b.d;
    if (r === 1) {
      bx = d - b.y - b.d;
      by = b.x;
      bw = b.d;
      bd = b.w;
    } else if (r === 2) {
      bx = w - b.x - b.w;
      by = d - b.y - b.d;
    } else if (r === 3) {
      bx = b.y;
      by = w - b.x - b.w;
      bw = b.d;
      bd = b.w;
    }
    return {
      x0: x + bx,
      y0: y + by,
      x1: x + bx + bw,
      y1: y + by + bd,
      z0: baseZ + b.z,
      z1: baseZ + b.z + b.h,
      h: b.h,
      color: b.color,
      part: b.part || 'prop',
      solid: !!b.solid,
    };
  });
  const fw = r % 2 === 1 ? d : w,
    fd = r % 2 === 1 ? w : d;
  const inst = {
    id,
    x,
    y,
    z: baseZ,
    w: fw,
    d: fd,
    rot: r,
    enterable: !!def.enterable,
    category: def.category || 'prop',
    boxes,
  };
  worldPrefabs.push(inst);
  for (const bx of boxes) {
    if (!bx.solid) continue;
    const tx0 = Math.max(0, Math.floor(bx.x0)),
      tx1 = Math.min(MW - 1, Math.floor(bx.x1 - 1e-6));
    const ty0 = Math.max(0, Math.floor(bx.y0)),
      ty1 = Math.min(MH - 1, Math.floor(bx.y1 - 1e-6));
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const idx = ty * MW + tx;
        (prefabSolidCells[idx] || (prefabSolidCells[idx] = [])).push(bx);
      }
  }
  return inst;
}
const solid = (tx, ty) => solidT(tileAt(tx, ty));
const solidAt = (x, y) => solid(Math.floor(x), Math.floor(y));
const opaqueAt = (x, y) => opaqueT(tileAt(Math.floor(x), Math.floor(y)));

function buildSurface() {
  newMap(40, 44, 0);
  // castle wall band across the north, keep in the middle (the entrance)
  for (let x = 2; x < 38; x++) {
    map[6 * MW + x] = 1;
    map[7 * MW + x] = 1;
  }
  for (let y = 0; y < 6; y++) for (let x = 0; x < 40; x++) map[y * MW + x] = 1; // beyond the wall: solid
  for (let y = 1; y <= 9; y++)
    for (let x = 15; x <= 24; x++) map[y * MW + x] = y === 1 || y === 9 || x === 15 || x === 24 ? 7 : 3;
  map[9 * MW + 19] = 9;
  map[9 * MW + 20] = 9; // keep gate (south face)
  map[9 * MW + 18] = 8;
  map[9 * MW + 21] = 8;
  map[10 * MW + 18] = 8;
  map[10 * MW + 21] = 8; // gate towers
  map[3 * MW + 19] = 4;
  map[3 * MW + 20] = 4; // way down
  // forest, keeping a rough path clear from the start to the gate
  for (let y = 10; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const pathX = 19.5 + Math.sin(y * 0.35) * 4;
      const onPath = Math.abs(x - pathX) < 2.2 || (y > 36 && Math.abs(x - 20) < 5);
      if (x === 0 || y === MH - 1 || x === MW - 1) {
        map[y * MW + x] = 2;
        continue;
      }
      if (!onPath && rnd() < 0.34) map[y * MW + x] = 2;
    }
  for (let y = 8; y < 10; y++)
    for (let x = 2; x < 38; x++) if (map[y * MW + x] === 0 && rnd() < 0.15) map[y * MW + x] = 2;
  // stone road from the clearing to the gate
  for (let y = 10; y < 41; y++) {
    const px = Math.round(19.5 + (y < 37 ? Math.sin(y * 0.35) * 4 : 0) * Math.min(1, (y - 10) / 4));
    for (const x of [px - 1, px, px + 1]) if (x > 0 && x < MW - 1 && map[y * MW + x] !== 8) map[y * MW + x] = 9;
  }
  for (let x = 18; x <= 21; x++) for (let y = 10; y <= 12; y++) if (map[y * MW + x] !== 8) map[y * MW + x] = 9;
  gate = { x: 20, y: 9.5 };
  addProp('crate', 16, 11);
  addProp('barrel', 23, 11);
  addProp('chest', 17, 3);
  addProp('barrel', 22, 2);
  for (let y = 0; y <= 12; y++) for (let x = 13; x <= 26; x++) seen[y * MW + x] = 1; // the keep is a landmark: visible from the start
  placeParty(20, 40);
  for (let i = 0; i < FL.forestEnemies; i++) {
    for (let t = 0; t < 50; t++) {
      const x = ri(3, 36),
        y = ri(12, 32);
      if (!map[y * MW + x]) {
        spawnEnemy(rnd() < 0.7 ? 'grunt' : 'archer', x + 0.5, y + 0.5);
        break;
      }
    }
  }
}

function buildDungeon() {
  const fm = floorMap(depth);
  if (fm) {
    buildFromMap(fm);
    return;
  }
  newMap(52, 52, 1);
  const rooms = [];
  for (let tries = 0; tries < 300 && rooms.length < 12; tries++) {
    const w = ri(5, 10),
      h = ri(5, 9),
      x = ri(1, MW - w - 2),
      y = ri(1, MH - h - 2);
    if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1) });
  }
  for (const r of rooms)
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) map[y * MW + x] = 3;
  const carve = (x, y) => {
    map[y * MW + x] = 3;
    if (x + 1 < MW - 1) map[y * MW + x + 1] = 3;
  };
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1],
      b = rooms[i];
    for (let x = Math.min(a.cx, b.cx); x <= Math.max(a.cx, b.cx); x++) carve(x, a.cy);
    for (let y = Math.min(a.cy, b.cy); y <= Math.max(a.cy, b.cy); y++) carve(b.cx, y);
  }
  const r0 = rooms[0],
    rl = rooms[rooms.length - 1];
  map[rl.cy * MW + rl.cx] = 5;
  const kinds = Object.keys(PR);
  for (const r of rooms) {
    let n = Math.floor(LT.propsPerRoom) + (rnd() < LT.propsPerRoom % 1 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      // along a wall, never on a corridor mouth
      for (let t = 0; t < 12; t++) {
        const side = ri(0, 3),
          x = side < 2 ? ri(r.x + 1, r.x + r.w - 2) : side === 2 ? r.x : r.x + r.w - 1,
          y = side >= 2 ? ri(r.y + 1, r.y + r.h - 2) : side === 0 ? r.y : r.y + r.h - 1;
        if (map[y * MW + x] !== 3 || x === r.cx || y === r.cy) continue;
        let open = 0;
        for (const [ox, oy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (map[(y + oy) * MW + x + ox] === 3) open++;
        if (open < 2) continue;
        addProp(kinds[ri(0, kinds.length - 1)], x, y);
        break;
      }
    }
  }
  placeParty(r0.cx, r0.cy);
  for (let i = 1; i < rooms.length; i++) {
    const r = rooms[i],
      n = ri(1, Math.min(FL.maxEnemiesPerRoom, 1 + Math.floor(depth / 2)));
    for (let k = 0; k < n; k++) {
      spawnEnemy(pickEnemy(), ri(r.x + 1, r.x + r.w - 2) + 0.5, ri(r.y + 1, r.y + r.h - 2) + 0.5);
    }
  }
}

function pickEnemy() {
  const strong = String(FL.strong || '')
    .split(',')
    .map(x => x.trim());
  /** @type {[string, number][]} */
  const mix = [];
  for (const part of String(FL.mix || 'grunt').split(',')) {
    const mm = part.trim().match(/^([a-z0-9_]+)(?:\s*x\s*(\d+))?$/i);
    if (mm && EN[mm[1]] && !(strong.includes(mm[1]) && depth < FL.strongFromFloor)) mix.push([mm[1], +mm[2] || 1]);
  }
  if (!mix.length) return 'grunt';
  let r = rnd() * mix.reduce((a, m) => a + m[1], 0);
  for (const [id, w] of mix) {
    r -= w;
    if (r < 0) return id;
  }
  return mix[0][0];
}
// zombie waves map: open field with trees around a clearing
// Build a level from an authored map (one character per tile, see the legend in data/maps.json)
const MAPT = { '.': 0, '#': 1, T: 2, ',': 3, '=': 9, K: 7, '>': 5, '?': 15 };
const MAPE = {
  g: 'grunt',
  u: 'undead',
  B: 'brute',
  a: 'archer',
  s: 'skeleton',
  S: 'skeleton_archer',
  m: 'skeleton_mage',
  z: 'zombie',
};
const MAPP = { C: 'chest', c: 'crate', b: 'barrel' };
function buildFromMap(m) {
  const H = m.rows.length,
    W = Math.max(...m.rows.map(r => r.length)),
    base = m.kind === 'waves' || m.kind === 'devtest' ? 0 : 3;
  newMap(W, H, base);
  let start = null;
  const foes = [];
  zSpawns = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const ch = m.rows[y][x] || '#',
        i = y * W + x;
      if (ch in MAPT) {
        map[i] = MAPT[ch];
        continue;
      }
      map[i] = base;
      if (ch === '@') start = [x, y];
      else if (ch === 'Z') zSpawns.push([x, y]);
      else if (MAPP[ch]) addProp(MAPP[ch], x, y);
      else if (MAPE[ch]) foes.push([MAPE[ch], x, y]);
    }
  if (Array.isArray(m.biomes)) {
    for (let y = 0; y < Math.min(H, m.biomes.length); y++) {
      const row = m.biomes[y] || '';
      for (let x = 0; x < Math.min(W, row.length); x++) biome[y * W + x] = BIOME_CHAR[row[x]] || 0;
    }
  }
  if (Array.isArray(m.elev)) {
    for (let y = 0; y < Math.min(H, m.elev.length); y++) {
      const row = m.elev[y];
      if (!Array.isArray(row)) continue;
      for (let x = 0; x < Math.min(W, row.length); x++) {
        const v = Number(row[x]) || 0;
        elev[y * W + x] = Math.round(v * 2) / 2;
      }
    }
  }
  if (Array.isArray(m.bridges)) {
    for (const br of m.bridges) {
      if (br.x < 0 || br.y < 0 || br.x >= W || br.y >= H) continue;
      decks.set(br.y * W + br.x, {
        x: br.x,
        y: br.y,
        z: Math.round((Number(br.z) || 1.5) * 2) / 2,
        thick: Number(br.thick) || 0.22,
        color: br.color || '#8a6a3a',
        mat: br.mat || 'wood',
      });
    }
  }
  if (Array.isArray(m.prefabs)) {
    for (const inst of m.prefabs) addPrefabInstance(inst.id, inst.x, inst.y, inst.rot || 0);
  }
  if (!start) start = [W >> 1, H >> 1];
  placeParty(start[0], start[1]);
  for (const [t, x, y] of foes) {
    spawnEnemy(t, x + 0.5, y + 0.5);
    const last = ents[ents.length - 1];
    if (last) last.z = elevAt(x, y);
  }
}
// dungeon floor N comes from map floorN; deeper floors reuse the deepest map
function floorMap(d) {
  // Godmode can jump straight to any floor. Scan authored maps, not every intervening depth.
  let best = null,
    highest = 0;
  for (const key of Object.keys(MAPS)) {
    if (!/^floor[1-9]\d*$/.test(key)) continue;
    const n = Number(key.slice(5));
    if (n <= d && n > highest) {
      best = MAPS[key];
      highest = n;
    }
  }
  return (
    best ||
    Object.keys(MAPS)
      .filter(k => k.startsWith('floor'))
      .map(k => MAPS[k])[0] ||
    null
  );
}
function buildWaves() {
  if (MAPS.waves) {
    buildFromMap(MAPS.waves);
    computeVis();
    wave = 0;
    wphase = 'build';
    wT = WV.intermission;
    toSpawn = 0;
    waveTotal = 0;
    spawnAcc = 0;
    return;
  }
  const S = WV.mapSize;
  newMap(S, S, 0);
  const c = S / 2;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      if (Math.hypot(x - c, y - c) > WV.clearRadius && rnd() < WV.treeDensity) map[y * S + x] = 2;
  for (let y = c - 3; y <= c + 3; y++) for (let x = c - 3; x <= c + 3; x++) map[y * S + x] = 9;
  addProp('chest', c - 3, c - 3);
  addProp('crate', c + 3, c - 3);
  placeParty(c, c);
  computeVis();
  wave = 0;
  wphase = 'build';
  wT = WV.intermission;
  toSpawn = 0;
  waveTotal = 0;
  spawnAcc = 0;
}
// The dev-test stage: a small fixed map (data/maps.json "devtest") with one of each enemy, containers, trees,
// room to build, and a short scripted wave list. startRun seeds the random numbers from it, so every run is the same.
function buildDevtest() {
  const m = MAPS.devtest;
  buildFromMap(m);
  computeVis();
  wave = 0;
  wphase = 'build';
  wT = m.intermission === undefined ? WV.intermission : m.intermission;
  toSpawn = 0;
  waveTotal = 0;
  spawnAcc = 0;
}
function placeParty(tx, ty) {
  party.forEach((m, i) => {
    let px = tx + 0.5 + ((i % 3) - 1) * 0.8,
      py = ty + 0.5 + Math.floor(i / 3) * 0.8;
    if (collides(px, py, m.r)) {
      px = tx + 0.5;
      py = ty + 0.5;
    }
    m.x = px;
    m.y = py;
    m.vx = 0;
    m.vy = 0;
    m.z = elevAt(Math.floor(px), Math.floor(py));
    m.vz = 0;
    m.slidePeakSp = 0;
    m.slideGraceT = 0;
    m.sliding = false;
    m.slideT = 0;
    m.bhopChain = 0;
    m.atk = null;
  });
}

function startRun() {
  rnd = mulberry32(
    mode === 'devtest' && MAPS.devtest ? MAPS.devtest.seed || 1 : (Date.now() ^ 0x9e3779b9) & 0xffffffff
  );
  party = [];
  for (let i = 0; i < partySize; i++) party.push(makeMember(partySlots[i], i > 0));
  ctrl = party[0];
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  enterFloor();
  state = 'play';
}
function enterFloor() {
  ents = [];
  projs = [];
  fx = [];
  zones = [];
  fireLay = null;
  fireTiles = new Map();
  wetTiles = new Map();
  healRad = null;
  healDown = null;
  radial = null;
  rtsRad = null;
  memOpen = false;
  skillsOpen = false;
  texts = [];
  props = [];
  gate = null;
  burst = null;
  book = null;
  aiming = false;
  drawing = false;
  glyphPath = [];
  flowT = 0;
  if (mode === 'devtest' && MAPS.devtest) {
    buildDevtest();
    banner('DEV TEST STAGE', '#7fe3ff');
  } else if (mode === 'waves') {
    buildWaves();
    banner('ZOMBIE WAVES', '#e14b4b');
  } else if (depth === 0) {
    buildSurface();
    banner('COASTS OF GALVANIA', '#e14b4b');
  } else {
    buildDungeon();
    banner('FLOOR ' + depth, '#f3c76a');
  }
  if (ctrl) {
    camX = ctrl.x;
    camY = ctrl.y;
    camSX = (ctrl.x - ctrl.y) * HW;
    camSY = (ctrl.x + ctrl.y) * HH;
    faceTarget = ctrl.face;
  }
}
let bannerT = 0,
  bannerS = '',
  bannerC = '';
function banner(s, c) {
  bannerS = s;
  bannerC = c;
  bannerT = 2.6;
}
