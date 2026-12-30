// Builds floors and the waves field from the authored maps in data/maps.json.
// ---------- maps ----------
function newMap(w, h, fill) {
  MW = w;
  MH = h;
  map = new Uint8Array(w * h).fill(fill);
  biome = new Uint8Array(w * h);
  flora = new Uint8Array(w * h);
  elev = new Float32Array(w * h);
  decks = new Map();
  worldPrefabs = [];
  prefabSolidCells = new Array(w * h);
  walkShy.clear();
  clearDeepWater();
  structures = [];
  traps = [];
  seen = new Uint8Array(w * h);
  vis = new Uint8Array(w * h);
  sense = new Uint8Array(w * h);
  visFade = new Float32Array(w * h);
  fogSnap = true;
  resetFlow();
  nextE = new Int32Array(w * h).fill(-1);
  nextP = new Int32Array(w * h).fill(-1);
  hashHead = new Int32Array(w * h);
  fortCells = new Array(w * h);
  forts = [];
  treeHp = new Map();
  saplings = new Map();
  fireTiles = new Map();
  wetTiles = new Map();
  waterfalls = [];
  puddles = [];
  airships = [];
  dungeonStairs = new Map();
  dungeonDecor = [];
  dungeonRooms = [];
  dungeonPal = null;
}
const tileAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH ? 1 : map[y * MW + x]);
const biomeAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH || !biome ? 0 : biome[y * MW + x]);
const biomeNameAt = (x, y) => BIOME_IDS[biomeAt(x, y)] || 'forest';
const elevAt = (x, y) => (x < 0 || y < 0 || x >= MW || y >= MH || !elev ? 0 : elev[y * MW + x]);
// Bridge decks are sparse (a Map), but deckAt runs for every collision probe, so a flat per-tile mask skips the Map
// lookup on the many tiles without a deck. syncDeckMask (start of every update) rebuilds it when the deck set
// changes; decks are only ever added, so a size change is enough. Until it is in sync, deckAt asks the Map.
let deckMask = null,
  deckMaskOf = null,
  deckMaskN = -1;
function syncDeckMask() {
  if (!decks || (deckMaskOf === decks && deckMaskN === decks.size && deckMask && deckMask.length === MW * MH)) return;
  deckMask = new Uint8Array(MW * MH);
  for (const k of decks.keys()) if (k >= 0 && k < deckMask.length) deckMask[k] = 1;
  deckMaskOf = decks;
  deckMaskN = decks.size;
}
const deckAt = (x, y) => {
  if (x < 0 || y < 0 || x >= MW || y >= MH || !decks || !decks.size) return null;
  const i = y * MW + x;
  if (deckMaskOf === decks && deckMaskN === decks.size && !deckMask[i]) return null;
  return decks.get(i) || null;
};
function addPrefabInstance(id, x, y, rot = 0) {
  const def = PREFABS && PREFABS[id];
  if (!def || !Array.isArray(def.boxes)) return null;
  if (def.structure) return addBuilding(id, x, y, rot); // shape pieces: js/30-structures.js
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
      tex: b.tex, // a material from PATTERNS, painted on by texturedBox
      solid: !!b.solid,
    };
  });
  const fw = r % 2 === 1 ? d : w,
    fd = r % 2 === 1 ? w : d;
  const maxH = def.boxes.reduce((m, b) => (b.solid ? Math.max(m, (b.z || 0) + (b.h || 0)) : m), 0);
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
  for (const bx of boxes) {
    bx.prefabId = id;
    bx.inst = inst;
    bx.baseZ = baseZ;
    bx.maxH = maxH;
  }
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

function addDungeonPillar(tx, ty) {
  if (tx <= 0 || ty <= 0 || tx >= MW - 1 || ty >= MH - 1) return;
  const idx = ty * MW + tx;
  if (map[idx] !== 3) return;
  const z0 = elevAt(tx, ty);
  const bx = { x0: tx + 0.22, y0: ty + 0.22, x1: tx + 0.78, y1: ty + 0.78, z0, z1: z0 + 2.4 };
  if (!prefabSolidCells[idx]) prefabSolidCells[idx] = [];
  prefabSolidCells[idx].push(bx);
  dungeonDecor.push({ kind: 'pillar', x: tx, y: ty, z: z0, h: 2.4 });
}

function addDungeonArchway(tx, ty, orient) {
  if (tx <= 0 || ty <= 0 || tx >= MW - 1 || ty >= MH - 1) return;
  const z0 = elevAt(tx, ty);
  dungeonDecor.push({ kind: 'archway', x: tx, y: ty, z: z0, orient: orient || 'H' });
}

function addDungeonBalcony(x0, y0, x1, y1, z) {
  const bz = Math.round(z * 2) / 2;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x <= 0 || y <= 0 || x >= MW - 1 || y >= MH - 1) continue;
      if (map[y * MW + x] !== 3) continue;
      decks.set(y * MW + x, {
        x,
        y,
        z: bz,
        thick: 0.24,
        color: '#74726a',
        mat: 'stone',
      });
    }
  }
}

function isDungeonWalkable(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return false;
  const t = map[ty * MW + tx];
  return t === 3 || t === 5;
}

// Relax elevation across all walkable dungeon tiles so every adjacent walkable pair has |Δz| <= 0.5,
// then mark step transitions as real walkable stone staircases (with treads & balustrades).
function smoothDungeonElevAndStairs() {
  for (let pass = 0; pass < 48; pass++) {
    let changed = false;
    for (let y = 1; y < MH - 1; y++) {
      for (let x = 1; x < MW - 1; x++) {
        if (!isDungeonWalkable(x, y)) continue;
        const i = y * MW + x;
        const z = elev[i];
        const nbs = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ];
        for (const [nx, ny] of nbs) {
          if (!isDungeonWalkable(nx, ny)) continue;
          const ni = ny * MW + nx;
          const diff = elev[ni] - z;
          if (diff > 0.51) {
            elev[ni] = Math.round((z + 0.5) * 2) / 2;
            changed = true;
          }
        }
      }
    }
    if (!changed) break;
  }
  // Keep walls raised to at least the highest adjacent floor tile so masonry sits flush
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      if (map[i] !== 1) continue;
      let maxZ = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (isDungeonWalkable(x + dx, y + dy)) {
            const nz = elev[(y + dy) * MW + (x + dx)];
            if (nz > maxZ) maxZ = nz;
          }
        }
      }
      elev[i] = maxZ;
    }
  }
  // Register real walkable stone staircases wherever walkable tiles step up/down by 0.5
  dungeonStairs = new Map();
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      if (!isDungeonWalkable(x, y) || map[y * MW + x] === 5) continue;
      const z = elev[y * MW + x];
      /** @type {[string, number, number][]} */
      const dirs = [
        ['E', x + 1, y],
        ['W', x - 1, y],
        ['S', x, y + 1],
        ['N', x, y - 1],
      ];
      let lowDir = null;
      for (const [d, nx, ny] of dirs) {
        if (isDungeonWalkable(nx, ny) && Math.abs(elev[ny * MW + nx] - (z - 0.5)) < 0.05) {
          lowDir = d;
          break;
        }
      }
      if (lowDir) {
        const horiz = lowDir === 'E' || lowDir === 'W';
        const hasSideWall = horiz
          ? !isDungeonWalkable(x, y - 1) || !isDungeonWalkable(x, y + 1)
          : !isDungeonWalkable(x - 1, y) || !isDungeonWalkable(x + 1, y);
        dungeonStairs.set(y * MW + x, {
          x,
          y,
          zLow: Math.max(0, z - 0.5),
          zHigh: z,
          dir: lowDir,
          balustrade: hasSideWall,
        });
      }
    }
  }
}

// ---------- large room-based dungeon layout ----------
// Every dungeon floor is generated as a seeded grid of generous rooms (10..16 x 10..14 interiors) on an
// 84x64 .. 92x70 floor, separated by >= 3 tiles of solid stone and linked ONLY by straight 5-tile-wide
// hallways. Each room gets one bleak palette (dungeonPal), corridors get their own, and tiers/stairs are
// laid out per room and per hallway so stairs are always the full hallway width with flat landings.
const DUNGEON_HALL_W = 5;
const DUNGEON_WALL_GAP = 3;
// Bleak, muted, flat palette families (no gradients, no purple). Index = room palette.
const DUNGEON_PALETTES = [
  // damp slate-blue stone
  { id: 'slate', floor: ['#4e5760', '#495159'], wallTop: '#3e464e', wallL: '#2b3137', wallR: '#343b42' },
  // charcoal / soot-black basalt
  { id: 'basalt', floor: ['#38383a', '#343436'], wallTop: '#2c2d30', wallL: '#1e1e20', wallR: '#252527' },
  // muted moss / verdigris-stained gray flagstones
  { id: 'moss', floor: ['#4c544b', '#474f46'], wallTop: '#3d453d', wallL: '#2a302a', wallR: '#333a32' },
  // weathered ochre / iron-rust stonework
  { id: 'ochre', floor: ['#665445', '#604f41'], wallTop: '#554336', wallL: '#3a2e25', wallR: '#473930' },
];
// Cold pale bone-limestone: stairs, archways, columns, dais / balcony edges
const DUNGEON_BONE = { top: '#7a7870', mid: '#74726a', sideL: '#4e4d48', sideR: '#605e58', edge: '#68665e' };
const dungeonPalAt = (x, y) => (!dungeonPal || x < 0 || y < 0 || x >= MW || y >= MH ? 0 : dungeonPal[y * MW + x]);

// Distance (in tiles, 4-connected) from every tile to the nearest solid tile.
function dungeonWallDistance() {
  const dist = new Int16Array(MW * MH).fill(-1);
  const q = [];
  for (let i = 0; i < MW * MH; i++)
    if (!isDungeonWalkable(i % MW, (i / MW) | 0)) {
      dist[i] = 0;
      q.push(i);
    }
  for (let h = 0; h < q.length; h++) {
    const i = q[h],
      x = i % MW,
      y = (i / MW) | 0;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const ni = ny * MW + nx;
      if (dist[ni] >= 0) continue;
      dist[ni] = dist[i] + 1;
      q.push(ni);
    }
  }
  return dist;
}

// Detect rectangular rooms: cores are tiles >= 4 from any wall (5-wide hallways peak at 3), grown back
// out to the room walls. Works for authored maps and generated floors alike.
function detectDungeonRooms() {
  const dist = dungeonWallDistance();
  const label = new Int16Array(MW * MH).fill(-1);
  const rooms = [];
  for (let y = 1; y < MH - 1; y++)
    for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x;
      if (label[i] >= 0 || dist[i] < 4) continue;
      const id = rooms.length;
      const q = [i];
      label[i] = id;
      for (let h = 0; h < q.length; h++) {
        const c = q[h],
          cx = c % MW,
          cy = (c / MW) | 0;
        for (const [nx, ny] of [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ]) {
          const ni = ny * MW + nx;
          if (label[ni] >= 0 || dist[ni] < 4) continue;
          label[ni] = id;
          q.push(ni);
        }
      }
      rooms.push({ id, core: q });
    }
  // grow cores outward through tiles with distance >= 1 (multi-source BFS keeps rooms apart)
  let frontier = [];
  for (const r of rooms) frontier.push(...r.core);
  for (let step = 0; step < 4 && frontier.length; step++) {
    const next = [];
    for (const c of frontier) {
      const cx = c % MW,
        cy = (c / MW) | 0;
      for (const [nx, ny] of [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ]) {
        if (nx <= 0 || ny <= 0 || nx >= MW - 1 || ny >= MH - 1) continue;
        const ni = ny * MW + nx;
        if (label[ni] >= 0 || !isDungeonWalkable(nx, ny)) continue;
        label[ni] = label[c];
        next.push(ni);
      }
    }
    frontier = next;
  }
  const out = [];
  for (const r of rooms) {
    let x0 = MW,
      y0 = MH,
      x1 = 0,
      y1 = 0;
    for (let i = 0; i < MW * MH; i++) {
      if (label[i] !== r.id) continue;
      const x = i % MW,
        y = (i / MW) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const w = x1 - x0 + 1,
      h = y1 - y0 + 1;
    if (w >= 6 && h >= 6)
      out.push({
        x: x0,
        y: y0,
        w,
        h,
        cx: x0 + (w >> 1),
        cy: y0 + (h >> 1),
        z: 0,
        style: 'hall',
        pal: 0,
        role: 'standard',
      });
  }
  return out;
}

const roomHas = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
function dungeonRoomIndexAt(x, y) {
  for (let k = 0; k < dungeonRooms.length; k++) if (roomHas(dungeonRooms[k], x, y)) return k;
  return -1;
}

// Paint per-tile palette ids: rooms use their own palette, hallways use basalt, walls take the palette
// of the nearest walkable tile (room walls match their room).
function paintDungeonPalettes() {
  dungeonPal = new Uint8Array(MW * MH);
  const owner = new Int16Array(MW * MH).fill(-1);
  const q = [];
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x;
      if (!isDungeonWalkable(x, y)) continue;
      const k = dungeonRoomIndexAt(x, y);
      owner[i] = k >= 0 ? dungeonRooms[k].pal : 1;
      dungeonPal[i] = owner[i];
      q.push(i);
    }
  for (let h = 0; h < q.length; h++) {
    const c = q[h],
      cx = c % MW,
      cy = (c / MW) | 0;
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ]) {
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const ni = ny * MW + nx;
      if (owner[ni] >= 0) continue;
      owner[ni] = owner[c];
      dungeonPal[ni] = owner[c];
      q.push(ni);
    }
  }
}

// Give every room its own tier and architecture, every hallway a straight full-width stair run.
function applyDungeonVerticalityAndArchitecture(rooms, seed, spawnPos, delved = false) {
  const s = (seed || depth * 7919 + 1337) | 0;
  const srng = mulberry32(s ^ 0x2545f491);
  dungeonRooms = rooms.map(r => ({ ...r }));
  // palette: greedy graph colouring so rooms joined by a hallway never share a bleak family
  const linked = dungeonRooms.map(() => new Set());
  {
    const inRoom = (x, y) => dungeonRoomIndexAt(x, y) >= 0;
    const seenC = new Uint8Array(MW * MH);
    for (let i = 0; i < MW * MH; i++) {
      const x = i % MW,
        y = (i / MW) | 0;
      if (seenC[i] || !isDungeonWalkable(x, y) || inRoom(x, y)) continue;
      const list = [i],
        touch = new Set();
      seenC[i] = 1;
      for (let h = 0; h < list.length; h++) {
        const c = list[h],
          cx = c % MW,
          cy = (c / MW) | 0;
        for (const [nx, ny] of [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ]) {
          if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || !isDungeonWalkable(nx, ny)) continue;
          const k = dungeonRoomIndexAt(nx, ny);
          if (k >= 0) {
            touch.add(k);
            continue;
          }
          const ni = ny * MW + nx;
          if (seenC[ni]) continue;
          seenC[ni] = 1;
          list.push(ni);
        }
      }
      for (const a of touch) for (const b of touch) if (a !== b) linked[a].add(b);
    }
  }
  dungeonRooms.forEach((r, idx) => {
    let p = (Math.floor(srng() * 4) + idx) % 4;
    for (let t = 0; t < 4 && [...linked[idx]].some(k => k < idx && dungeonRooms[k].pal === p); t++) p = (p + 1) % 4;
    r.pal = p;
  });

  const sx = spawnPos ? Math.floor(spawnPos[0]) : -99;
  const sy = spawnPos ? Math.floor(spawnPos[1]) : -99;
  const isBlockedSpot = (tx, ty) => {
    if (Math.hypot(tx - sx, ty - sy) < 2.2) return true;
    if (map[ty * MW + tx] === 5) return true;
    if (propAt(tx, ty)) return true;
    return false;
  };

  // 1. Room tiers follow a seeded diagonal gradient so floors climb from 0.0 up to 2.5
  const styles = ['grand_chamber', 'pillared_hall', 'colonnade', 'alcove_wing'];
  dungeonRooms.forEach((r, idx) => {
    const t = (r.cx / MW + r.cy / MH) / 2 + (srng() - 0.5) * 0.25;
    r.z = clamp(Math.round(t * 5) * 0.5, 0, 2.5);
    r.style = r.w >= 12 && r.h >= 11 ? (idx % 2 ? 'pillared_hall' : 'grand_chamber') : styles[(idx + 1) % 4];
    if (r.style === 'alcove_wing') r.style = 'colonnade';
    if (r.kind === 'shrine' || r.kind === 'graves') r.style = 'pillared_hall'; // a level middle to put things in
  });
  // Pacing roles override the generic style and palette
  for (const r of dungeonRooms) {
    if (r.role === 'central') r.style = 'grand_chamber';
    else if (r.role === 'hatch') {
      r.style = 'hatch_sanctum';
      r.pal = 1; // soot-black basalt sanctum, bone landmark ring around the hatch
    } else if (r.role === 'treasure') {
      r.style = 'treasure_vault';
      r.pal = 3; // weathered ochre / iron-rust vault
    }
  }
  // spawn room starts low so the climb reads naturally
  const spawnRoom = dungeonRoomIndexAt(sx, sy);
  if (spawnRoom >= 0) dungeonRooms[spawnRoom].z = 0;

  // 2. Find hallway mouths: runs of walkable tiles just outside each room edge that lead into a hallway
  const inAnyRoom = (x, y) => dungeonRoomIndexAt(x, y) >= 0;
  /** @type {{room:number, dir:string, tiles:[number,number][]}[]} */
  const mouths = [];
  dungeonRooms.forEach((r, k) => {
    const scan = (dir, fixed, a0, a1, horiz) => {
      let run = [];
      const flush = () => {
        if (run.length) mouths.push({ room: k, dir, tiles: run });
        run = [];
      };
      for (let a = a0; a <= a1 + 1; a++) {
        const x = horiz ? a : fixed,
          y = horiz ? fixed : a;
        const ok =
          a <= a1 &&
          isDungeonWalkable(x, y) &&
          !inAnyRoom(x, y) &&
          (horiz
            ? isDungeonWalkable(x, fixed + (dir === 'N' ? 1 : -1))
            : isDungeonWalkable(fixed + (dir === 'W' ? 1 : -1), y));
        if (ok) run.push([x, y]);
        else flush();
      }
    };
    scan('N', r.y - 1, r.x, r.x + r.w - 1, true);
    scan('S', r.y + r.h, r.x, r.x + r.w - 1, true);
    scan('W', r.x - 1, r.y, r.y + r.h - 1, false);
    scan('E', r.x + r.w, r.y, r.y + r.h - 1, false);
  });

  // 3. Flatten rooms, then lay hallway floors: landing (room tier) - straight stair run - landing
  for (let i = 0; i < MW * MH; i++) if (map[i] === 3 || map[i] === 5) elev[i] = 0;
  for (const r of dungeonRooms)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) if (isDungeonWalkable(x, y)) elev[y * MW + x] = r.z;

  // corridor tiles = walkable, not in a room
  const corr = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) if (isDungeonWalkable(x, y) && !inAnyRoom(x, y)) corr[y * MW + x] = 1;
  // split corridor into components; each straight hallway between two mouths is one component
  const comp = new Int16Array(MW * MH).fill(-1);
  const comps = [];
  for (let i = 0; i < MW * MH; i++) {
    if (!corr[i] || comp[i] >= 0) continue;
    const id = comps.length,
      list = [i];
    comp[i] = id;
    for (let h = 0; h < list.length; h++) {
      const c = list[h],
        cx = c % MW,
        cy = (c / MW) | 0;
      for (const [nx, ny] of [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1],
      ]) {
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
        const ni = ny * MW + nx;
        if (!corr[ni] || comp[ni] >= 0) continue;
        comp[ni] = id;
        list.push(ni);
      }
    }
    comps.push(list);
  }
  for (let ci = 0; ci < comps.length; ci++) {
    const list = comps[ci];
    const ends = mouths.filter(m => m.tiles.some(([x, y]) => comp[y * MW + x] === ci));
    if (ends.length < 2) {
      const z = ends.length ? dungeonRooms[ends[0].room].z : 0;
      for (const i of list) elev[i] = z;
      continue;
    }
    const A = ends[0],
      B = ends[1];
    const zA = dungeonRooms[A.room].z,
      zB = dungeonRooms[B.room].z;
    // axis along the hallway: from mouth A outward
    const horiz = A.dir === 'E' || A.dir === 'W';
    const coord = i => (horiz ? i % MW : (i / MW) | 0);
    const aPos = coord(A.tiles[0][1] * MW + A.tiles[0][0]);
    const bPos = coord(B.tiles[0][1] * MW + B.tiles[0][0]);
    const len = Math.abs(bPos - aPos) + 1;
    const sgn = bPos >= aPos ? 1 : -1;
    const steps = Math.round(Math.abs(zB - zA) / 0.5);
    const dirUp = zB >= zA ? 1 : -1;
    // landings of >= 2 tiles at both ends, stair run of 'steps' tiles in the middle
    const landing = Math.max(2, Math.floor((len - steps) / 2));
    for (const i of list) {
      const p = (coord(i) - aPos) * sgn; // 0 at mouth A
      let z;
      if (steps === 0) z = zA;
      else if (p < landing) z = zA;
      else if (p >= landing + steps) z = zB;
      else z = zA + dirUp * 0.5 * (p - landing + 1);
      elev[i] = clamp(Math.round(z * 2) / 2, 0, 2.5);
    }
  }

  // 4. Room architecture: dais / pit, columns, balconies, alcoves
  dungeonDecor = [];
  dungeonRooms.forEach((r, idx) => {
    if (r.style === 'grand_chamber') {
      const dz = r.z >= 2.0 ? -0.5 : 0.5;
      for (let y = r.y + 3; y < r.y + r.h - 3; y++)
        for (let x = r.x + 3; x < r.x + r.w - 3; x++)
          if (isDungeonWalkable(x, y) && map[y * MW + x] !== 5) elev[y * MW + x] = Math.max(0, r.z + dz);
      const corners = [
        [r.x + 2, r.y + 2],
        [r.x + r.w - 3, r.y + 2],
        [r.x + 2, r.y + r.h - 3],
        [r.x + r.w - 3, r.y + r.h - 3],
      ];
      for (const [px, py] of corners) if (!isBlockedSpot(px, py) && map[py * MW + px] !== 5) addDungeonPillar(px, py);
      // overhanging gallery along the north wall, leaving the room centre open
      addDungeonBalcony(r.x + 2, r.y, r.x + r.w - 3, r.y + 1, r.z + 1.5);
    } else if (r.style === 'hatch_sanctum') {
      // Landmark: raised bone-limestone dais ring around the hatch, flanked by 4 symmetric corner pillars
      let hx = r.cx,
        hy = r.cy;
      for (let y = r.y; y < r.y + r.h; y++)
        for (let x = r.x; x < r.x + r.w; x++)
          if (map[y * MW + x] === 5) {
            hx = x;
            hy = y;
          }
      r.hatch = [hx, hy];
      for (let y = hy - 2; y <= hy + 2; y++)
        for (let x = hx - 2; x <= hx + 2; x++) {
          if (!roomHas(r, x, y) || !isDungeonWalkable(x, y) || map[y * MW + x] === 5) continue;
          if (Math.max(Math.abs(x - hx), Math.abs(y - hy)) === 2) elev[y * MW + x] = r.z + 0.5;
        }
      const corners = [
        [r.x + 2, r.y + 2],
        [r.x + r.w - 3, r.y + 2],
        [r.x + 2, r.y + r.h - 3],
        [r.x + r.w - 3, r.y + r.h - 3],
      ];
      for (const [px, py] of corners)
        if (!isBlockedSpot(px, py) && Math.max(Math.abs(px - hx), Math.abs(py - hy)) > 2) addDungeonPillar(px, py);
    } else if (r.style === 'treasure_vault') {
      // Vault: guaranteed chests along the walls, plus columns flanking the hoard
      let placed = 0;
      const spots = [];
      for (let x = r.x + 1; x < r.x + r.w - 1; x++) spots.push([x, r.y], [x, r.y + r.h - 1]);
      for (let y = r.y + 1; y < r.y + r.h - 1; y++) spots.push([r.x, y], [r.x + r.w - 1, y]);
      for (const [x, y] of spots) {
        if (placed >= 4) break;
        if (map[y * MW + x] !== 3 || propAt(x, y) || isBlockedSpot(x, y)) continue;
        // keep doorway lanes clear: skip tiles next to a hallway mouth
        let mouth = false;
        for (const [ox, oy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (isDungeonWalkable(x + ox, y + oy) && !roomHas(r, x + ox, y + oy)) mouth = true;
        if (mouth) continue;
        if ((x + y) % 2) continue;
        addProp('chest', x, y);
        placed++;
      }
      for (const [px, py] of [
        [r.x + 2, r.y + 2],
        [r.x + r.w - 3, r.y + r.h - 3],
      ])
        if (!isBlockedSpot(px, py)) addDungeonPillar(px, py);
      if (placed < 2) {
        for (const [x, y] of spots) {
          if (placed >= 2) break;
          if (map[y * MW + x] !== 3 || propAt(x, y)) continue;
          addProp('chest', x, y);
          placed++;
        }
      }
      r.vaultChests = placed;
    } else if (r.style === 'pillared_hall' || r.style === 'colonnade') {
      // two colonnades inset from the long walls, leaving wide aisles (>= 3 tiles) between columns
      for (let x = r.x + 3; x <= r.x + r.w - 4; x += 4) {
        if (!isBlockedSpot(x, r.y + 2)) addDungeonPillar(x, r.y + 2);
        if (!isBlockedSpot(x, r.y + r.h - 3)) addDungeonPillar(x, r.y + r.h - 3);
      }
    }
    // recessed side alcove (3 wide, 2 deep) in the north wall, away from hallway mouths
    if (idx % 2 === 1 || r.role === 'treasure') {
      const ax = r.role === 'treasure' ? r.x + r.w - 5 : r.x + 2;
      const ay = r.y - 1;
      let clear = ay - 2 > 0;
      for (let y = ay - 2; y <= ay && clear; y++)
        for (let x = ax - 1; x <= ax + 3; x++) if (map[y * MW + x] !== 1) clear = false;
      // where the room's corner is cut away the niche would be sealed off
      if (![ax, ax + 1, ax + 2].some(x => map[r.y * MW + x] === 3)) clear = false;
      if (clear) {
        for (let y = ay - 1; y <= ay; y++)
          for (let x = ax; x < ax + 3; x++) {
            map[y * MW + x] = 3;
            elev[y * MW + x] = r.z;
          }
        if (!propAt(ax + 1, ay - 1) && rnd() < 0.75) addProp(rnd() < 0.5 ? 'chest' : 'barrel', ax + 1, ay - 1);
        r.alcove = [ax, ay - 1, 3, 2];
      }
    }
  });

  // 5. Framed doorway archways: jambs at both sides of every wide hallway mouth
  for (const m of mouths) {
    if (m.tiles.length < 3) continue;
    const [fx, fy] = m.tiles[0],
      [lx, ly] = m.tiles[m.tiles.length - 1];
    // mouths on the N/S room edges run along x, so their jambs are separated along x ('H')
    const o = m.dir === 'N' || m.dir === 'S' ? 'H' : 'V';
    addDungeonArchway(fx, fy, o);
    addDungeonArchway(lx, ly, o);
  }

  if (delved) digSecret(s);
  smoothDungeonElevAndStairs();
  paintDungeonPalettes();
  furnishDungeon(dungeonRooms, s, sx, sy);

  for (const m of party || []) m.z = elevAt(Math.floor(m.x), Math.floor(m.y));
  for (const e of ents || []) e.z = elevAt(Math.floor(e.x), Math.floor(e.y));
}

// Build a large room-based dungeon floor (seeded). Returns the room rectangles.
function generateRoomDungeon(seed) {
  const s = seed | 0;
  const lr = mulberry32(s ^ 0x6c8e9cf5);
  const rr = (a, b) => a + Math.floor(lr() * (b - a + 1));
  // Room pacing: layout topology varies with depth so deeper floors are not identical 3x3 stamps
  const fd = Math.max(1, depth || 1);
  const topo = (fd - 1) % 3; // 0: 3x3 (9 rooms), 1: 4x2 (8 rooms), 2: 3x2 (6 rooms, larger cells)
  const cols = 4,
    rows = 3,
    count = [9, 8, 6][topo];
  const W = 84 + rr(0, 2) * 4,
    H = 66 + rr(0, 2) * 3;
  newMap(W, H, 1);
  dungeonPal = null;
  const cw = Math.floor((W - 4) / cols),
    ch = Math.floor((H - 6) / rows);
  const maxW = Math.min(16, cw - 2 * DUNGEON_WALL_GAP - 1),
    maxH = Math.min(14, ch - 2 * DUNGEON_WALL_GAP);
  // grow a connected group of cells, so each floor has its own outline, branches and dead ends
  const cells = [[rr(0, cols - 1), rr(0, rows - 1)]],
    tree = [],
    key = (c, r) => r * cols + c,
    used = new Map([[key(cells[0][0], cells[0][1]), 0]]);
  while (cells.length < count) {
    const from = rr(0, cells.length - 1),
      [c, r] = cells[from],
      [dc, dr] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ][rr(0, 3)],
      nc = c + dc,
      nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || used.has(key(nc, nr))) continue;
    used.set(key(nc, nr), cells.length);
    tree.push([from, cells.length]);
    cells.push([nc, nr]);
  }
  // the room nearest the middle is the centrepiece: it starts at full size and the others stay smaller
  const mid = cells.reduce(
    (best, [c, r], i) =>
      Math.abs(c - 1.5) + Math.abs(r - 1) < Math.abs(cells[best][0] - 1.5) + Math.abs(cells[best][1] - 1) ? i : best,
    0
  );
  const rooms = [];
  cells.forEach(([c, r], i) => {
    const w = i === mid ? maxW : rr(10, maxW - 1),
      h = i === mid ? maxH : rr(10, maxH - 1);
    const x = 2 + c * cw + DUNGEON_WALL_GAP + Math.floor((cw - 2 * DUNGEON_WALL_GAP - w) / 2) + rr(0, 1);
    const y = 3 + r * ch + DUNGEON_WALL_GAP + Math.floor((ch - 2 * DUNGEON_WALL_GAP - h) / 2);
    rooms.push({
      x,
      y,
      w,
      h,
      c,
      r,
      cx: x + (w >> 1),
      cy: y + (h >> 1),
      z: 0,
      style: 'hall',
      pal: 0,
      role: 'standard',
      /** rows and columns that a hallway arrives on */
      laneY: [],
      laneX: [],
    });
  });
  const carve = (x, y) => {
    if (x > 0 && y > 0 && x < W - 1 && y < H - 1) map[y * MW + x] = 3;
  };
  // Central chamber: the room nearest the floor centre becomes a distinctly oversized centrepiece
  const central = rooms[mid];
  {
    const gapOk = (x, y, w, h) =>
      rooms.every(
        o =>
          o === central ||
          x >= o.x + o.w + DUNGEON_WALL_GAP ||
          o.x >= x + w + DUNGEON_WALL_GAP ||
          y >= o.y + o.h + DUNGEON_WALL_GAP ||
          o.y >= y + h + DUNGEON_WALL_GAP
      );
    for (let pass = 0; pass < 8; pass++) {
      // grow one tile on each side while inside the map margin and keeping the stone buffer to neighbours
      const tries = [
        [central.x - 1, central.y, central.w + 1, central.h],
        [central.x, central.y, central.w + 1, central.h],
        [central.x, central.y - 1, central.w, central.h + 1],
        [central.x, central.y, central.w, central.h + 1],
      ];
      for (const [x, y, w, h] of tries) {
        if (x < 2 || y < 2 || x + w > W - 2 || y + h > H - 2) continue;
        if (w > central.w && w > 22) continue;
        if (h > central.h && h > 18) continue;
        if (!gapOk(x, y, w, h)) continue;
        central.x = x;
        central.y = y;
        central.w = w;
        central.h = h;
      }
    }
    central.cx = central.x + (central.w >> 1);
    central.cy = central.y + (central.h >> 1);
    central.role = 'central';
    central.style = 'grand_chamber';
  }
  for (const R of rooms) for (let y = R.y; y < R.y + R.h; y++) for (let x = R.x; x < R.x + R.w; x++) carve(x, y);
  const hw = DUNGEON_HALL_W;
  // the growth tree plus two loops; hallways are straight and axis aligned
  const links = tree.slice();
  const extra = [];
  rooms.forEach((a, i) =>
    rooms.forEach((b, j) => {
      if (j <= i || Math.abs(a.c - b.c) + Math.abs(a.r - b.r) !== 1) return;
      if (!links.some(([p, q]) => (p === i && q === j) || (p === j && q === i))) extra.push([i, j]);
    })
  );
  for (let k = 0; k < 2 && extra.length; k++) links.push(extra.splice(rr(0, extra.length - 1), 1)[0]);
  for (const [i, j] of links) {
    const [a, b] = [rooms[i], rooms[j]].sort((p, q) => p.c - q.c || p.r - q.r);
    if (a.r === b.r) {
      // align on a row inside both rooms
      const lo = Math.max(a.y + 1, b.y + 1),
        hi = Math.min(a.y + a.h - 1, b.y + b.h - 1) - hw;
      const y0 = clamp(Math.round((a.cy + b.cy) / 2) - (hw >> 1), lo, Math.max(lo, hi));
      for (let x = a.x + a.w; x < b.x; x++) for (let y = y0; y < y0 + hw; y++) carve(x, y);
      for (let y = y0; y < y0 + hw; y++) (a.laneY.push(y), b.laneY.push(y));
    } else {
      const lo = Math.max(a.x + 1, b.x + 1),
        hi = Math.min(a.x + a.w - 1, b.x + b.w - 1) - hw;
      const x0 = clamp(Math.round((a.cx + b.cx) / 2) - (hw >> 1), lo, Math.max(lo, hi));
      for (let y = a.y + a.h; y < b.y; y++) for (let x = x0; x < x0 + hw; x++) carve(x, y);
      for (let x = x0; x < x0 + hw; x++) (a.laneX.push(x), b.laneX.push(x));
    }
  }
  shapeDungeonRooms(rooms, rr);
  dungeonLayout = { cols, rows, topo };
  return rooms;
}
let dungeonLayout = null;

function buildDungeon(customSeed) {
  // Large room-based floors are generated; the small legacy floor1-3 maps (< 72 wide) are superseded.
  const fm = customSeed == null ? floorMap(depth) : null;
  const authored = fm && Math.max(...fm.rows.map(r => r.length)) >= 72 ? fm : null;
  let rooms, seed, start;
  if (authored) {
    buildFromMap(authored);
    rooms = detectDungeonRooms();
    seed = (depth || 1) * 7919 + 421;
    start = ctrl ? [ctrl.x, ctrl.y] : [MW >> 1, MH >> 1];
    if (Array.isArray(authored.elev)) return;
  } else {
    if (delving()) delveArrive();
    seed = customSeed != null ? customSeed | 0 : delving() ? delveSeed(depth || 1) : ((depth || 1) * 7919 + 421) | 0;
    rooms = generateRoomDungeon(seed);
    // spawn: top-left room; hatch: the room farthest from spawn
    const order = rooms.map((r, i) => i).sort((a, b) => rooms[a].cx + rooms[a].cy - (rooms[b].cx + rooms[b].cy));
    const r0 = rooms[order[0]];
    let rl = rooms[order[order.length - 1]];
    let bestD = -1;
    for (const r of rooms) {
      const d = Math.abs(r.cx - r0.cx) + Math.abs(r.cy - r0.cy);
      if (d > bestD) {
        bestD = d;
        rl = r;
      }
    }
    // Hatch (tile 5) strictly for actual cell/floor separation
    map[rl.cy * MW + rl.cx] = 5;
    rl.role = 'hatch';
    // Treasure vault: a non-spawn, non-central, non-hatch room, preferably a dead end or side room
    const vaultCands = rooms.filter(r => r !== r0 && r !== rl && r.role !== 'central');
    const vault = vaultCands.length ? vaultCands[(seed >>> 3) % vaultCands.length] : null;
    if (vault) vault.role = 'treasure';
    assignRoomKinds(rooms, r0, seed);
    const kinds = lootPropKinds();
    for (const r of rooms) {
      let n = Math.floor(LT.propsPerRoom) + (rnd() < LT.propsPerRoom % 1 ? 1 : 0) + 1;
      for (let k = 0; k < n; k++) {
        for (let t = 0; t < 16; t++) {
          const side = ri(0, 3),
            x = side < 2 ? ri(r.x + 2, r.x + r.w - 3) : side === 2 ? r.x : r.x + r.w - 1,
            y = side >= 2 ? ri(r.y + 2, r.y + r.h - 3) : side === 0 ? r.y : r.y + r.h - 1;
          if (map[y * MW + x] !== 3 || Math.abs(x - r.cx) < 2 || Math.abs(y - r.cy) < 2) continue;
          if (propAt(x, y)) continue;
          addProp(kinds[ri(0, kinds.length - 1)], x, y);
          break;
        }
      }
    }
    placeParty(r0.cx, r0.cy);
    start = [r0.cx, r0.cy];
    maybeDungeonTrader(r0.cx, r0.cy);
    populateDelve(rooms, r0);
  }
  applyDungeonVerticalityAndArchitecture(rooms, seed, start, !authored);
  if (!authored) dressDelve(start[0], start[1]);
}

/** A foe for this floor, from its area's `mix`; the `strong` ones wait until the area's second floor. */
function pickEnemy() {
  const { A, at } = areaAt();
  const strong = A.strong.split(',').map(x => x.trim());
  /** @type {[string, number][]} */
  const mix = [];
  for (const part of A.mix.split(',')) {
    const mm = part.trim().match(/^([a-z0-9_]+)(?:\s*x\s*(\d+))?$/i);
    if (mm && EN[mm[1]] && !(strong.includes(mm[1]) && at < 2)) mix.push([mm[1], +mm[2] || 1]);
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
const MAPT = { '.': 0, '#': 1, T: 2, ',': 3, '=': 9, K: 7, '>': 5, '?': 15, '~': 11 };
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
      if (TREES[WT_LEGEND[ch]]) setTree(x, y, WT_LEGEND[ch]);
      else if (PLANTS[WT_LEGEND[ch]]) setPlant(x, y, WT_LEGEND[ch]);
      else if (ch === '@') start = [x, y];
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
        rail: br.rail,
        rope: br.rope,
        boards: br.boards,
      });
    }
  }
  if (Array.isArray(m.prefabs)) {
    for (const inst of m.prefabs) addPrefabInstance(inst.id, inst.x, inst.y, inst.rot || 0);
  }
  if (Array.isArray(m.forts)) {
    for (const b of m.forts) {
      if (!BU[b.kind]) continue;
      addFort(makeFort(b.kind, b.mat || 'wood', b.x, b.y, b.rot || 0, b.built !== false));
    }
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
function hash2D(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}
function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = smoothstep(x - ix),
    fy = smoothstep(y - iy);
  const a = hash2D(ix, iy, seed),
    b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed),
    d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm2D(x, y, seed, octaves = 4) {
  let val = 0,
    amp = 0.5,
    freq = 1,
    norm = 0;
  for (let o = 0; o < octaves; o++) {
    val += valueNoise2D(x * freq, y * freq, seed + o * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

/** The land of the procedural field: the same for the same seed. Touches nothing of a run, so the menu can draw it. */
function waveLand(seed, version = WAVE_LAND_VERSION) {
  const S = ZOMBIE_MAP_SIZE; // 144x144 (4x area of 72x72 waves map)
  const rng = mulberry32(seed ^ 0x5f3759df);
  const map = new Uint8Array(S * S),
    biome = new Uint8Array(S * S),
    elev = new Float32Array(S * S),
    decks = new Map(),
    waterfalls = [];
  const cx = S >> 1,
    cy = S >> 1;

  const modern = version >= 2;
  // A guest may have local editor overrides. Versioned terrain uses the shared data shipped with the game.
  const settings = modern ? WT_DEFAULTS.waves : WV;
  const cfg = WT_DEFAULTS.waves.procedural;
  const climateDice = mulberry32(seed ^ 0x39eb721);
  const menus = climateDice() < cfg.tripleChance ? cfg.triples : cfg.pairs;
  const regions = menus[Math.floor(climateDice() * menus.length)].map(name => BIOME_IDS.indexOf(name));
  const bearing = climateDice() * Math.PI * 2;
  const dx = Math.cos(bearing),
    dy = Math.sin(bearing);

  // 1 or 2 mountains (usually 1, ~35% chance of 2) placed away from center spawn clearing
  const numMountains = rng() < (modern ? cfg.secondMountainChance : 0.35) ? 2 : 1;
  const mountains = [];
  const mAngle0 = modern ? rng() * 2 * Math.PI : -Math.PI * 0.65 + (rng() - 0.5) * 0.7; // version 1 favoured the north
  for (let mi = 0; mi < numMountains; mi++) {
    const ang = mi === 0 ? mAngle0 : mAngle0 + Math.PI * (0.65 + rng() * 0.5);
    const distR = 38 + rng() * 18;
    mountains.push({
      x: clamp(Math.round(cx + Math.cos(ang) * distR), 18, S - 19),
      y: clamp(Math.round(cy + Math.sin(ang) * distR), 18, S - 19),
      r: 16 + rng() * 6,
      peak: 3.0 + (rng() < (modern ? cfg.tallPeakChance : 0.5) ? 0.5 : 0),
    });
  }

  // Snow biome direction & threshold
  const snowAngle = mAngle0 + (rng() - 0.5) * 0.4;
  const snowDx = Math.cos(snowAngle),
    snowDy = Math.sin(snowAngle);

  // Scenic cliff escarpment line in another quadrant
  const cliffAngle = mAngle0 + Math.PI * 0.85;
  const cliffCx = clamp(Math.round(cx + Math.cos(cliffAngle) * 32), 20, S - 21);
  const cliffCy = clamp(Math.round(cy + Math.sin(cliffAngle) * 32), 20, S - 21);

  // Pass 1: noise-generated hills, mountains, cliffs & snow biome
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const dc = Math.hypot(x - cx, y - cy);
      if (modern) {
        const temperature = valueNoise2D(x / cfg.temperatureScale, y / cfg.temperatureScale, seed + 503) - 0.5;
        const moisture = valueNoise2D(x / cfg.moistureScale, y / cfg.moistureScale, seed + 787) - 0.5;
        const climate =
          ((x - cx) * dx + (y - cy) * dy) / cx + temperature * cfg.temperatureWeight + moisture * cfg.moistureWeight;
        biome[i] =
          regions[
            regions.length === 2
              ? Number(climate > cfg.pairBoundary)
              : Number(climate > -cfg.tripleBand) + Number(climate > cfg.tripleBand)
          ];
      }
      // Border wall ring
      if (x === 0 || y === 0 || x === S - 1 || y === S - 1) {
        map[i] = 1;
        continue;
      }
      // Hills from fBm
      const nHill = fbm2D(x * 0.035, y * 0.035, seed + 17, 4);
      let h = 0;
      if (nHill > 0.54) h = Math.min(1.5, Math.round(((nHill - 0.54) / 0.24) * 3) * 0.5);

      // Cliff plateau (steep >= 1.5 drop)
      const dCliff = Math.hypot(x - cliffCx, y - cliffCy);
      if (dCliff < 15 + (fbm2D(x * 0.1, y * 0.1, seed + 91, 2) - 0.5) * 6) {
        h = Math.max(h, dCliff < 11 ? 1.5 : 0);
      }

      // Mountains (peaks up to 3.0 - 3.5)
      for (const mt of mountains) {
        const dm = Math.hypot(x - mt.x, y - mt.y);
        if (dm < mt.r) {
          const t = 1 - dm / mt.r;
          const jitter = (fbm2D(x * 0.12, y * 0.12, seed + 211, 2) - 0.5) * 0.45;
          const mh = Math.max(0, Math.round((t * t * mt.peak + jitter) * 2) / 2);
          h = Math.max(h, Math.min(3.5, mh));
        }
      }

      // Keep center spawn clearing flat & walkable
      if (dc < 13) h = 0;
      else if (dc < 17) h = Math.min(h, 0.5);
      elev[i] = h;

      if (modern) continue;
      // Snow biome: northern/cold sector + high altitude mountain snow
      const proj = ((x - cx) * snowDx + (y - cy) * snowDy) / (S * 0.5);
      const nSnow = fbm2D(x * 0.04, y * 0.04, seed + 503, 3);
      if (h >= 2.0 || proj + (nSnow - 0.5) * 0.55 > 0.22)
        biome[i] = 1; // snow
      else biome[i] = 0; // forest
    }
  }

  // Pass 2: Winding river flowing from near the primary mountain across the map, guaranteeing a waterfall drop
  const m0 = mountains[0];
  let rx = clamp(m0.x + (m0.x < cx ? 6 : -6), 8, S - 9);
  let ry = clamp(m0.y + (m0.y < cy ? 6 : -6), 8, S - 9);
  // River target on opposite edge passing near-ish to center (offset by ~16 tiles so it doesn't flood spawn)
  const targetX = modern ? cx - (rx - cx) : cx + (m0.x < cx ? 55 : -55);
  const targetY = modern ? cy - (ry - cy) : cy + (m0.y < cy ? 55 : -55);
  const riverPts = [];
  const riverSet = new Set();
  const steps = S * 2;
  let curX = rx,
    curY = ry;
  for (let st = 0; st < steps; st++) {
    const t = st / steps;
    const baseX = rx + (targetX - rx) * t;
    const baseY = ry + (targetY - ry) * t;
    const wiggle =
      (modern ? Math.sin(t * Math.PI) * cfg.riverBend : 0) + (fbm2D(t * 5.5, 1.3, seed + 709, 3) - 0.5) * 26;
    const perpX = -(targetY - ry) / Math.max(1, Math.hypot(targetX - rx, targetY - ry));
    const perpY = (targetX - rx) / Math.max(1, Math.hypot(targetX - rx, targetY - ry));
    curX = clamp(baseX + perpX * wiggle, 3, S - 4);
    curY = clamp(baseY + perpY * wiggle, 3, S - 4);
    // Steer gently around the center spawn clearing
    const dCenter = Math.hypot(curX - cx, curY - cy);
    if (dCenter < 15) {
      const push = (15 - dCenter) / Math.max(0.1, dCenter);
      curX = clamp(curX + (curX - cx) * push, 3, S - 4);
      curY = clamp(curY + (curY - cy) * push, 3, S - 4);
    }
    const ix = Math.round(curX),
      iy = Math.round(curY);
    const key = iy * S + ix;
    if (!riverSet.has(key)) {
      riverSet.add(key);
      riverPts.push({ x: ix, y: iy });
    }
  }

  // Carve river channel (width ~2-3 tiles) and enforce monotonic downhill + a clear waterfall cliff drop
  let prevRiverZ = Math.max(1.5, elev[riverPts[0].y * S + riverPts[0].x]);
  let waterfallMade = false;
  for (let pi = 0; pi < riverPts.length; pi++) {
    const pt = riverPts[pi];
    let z = Math.min(prevRiverZ, elev[pt.y * S + pt.x]);
    // Guarantee at least one dramatic waterfall drop of >= 1.0 around 22-35% along the river
    if (!waterfallMade && pi >= Math.floor(riverPts.length * 0.22) && prevRiverZ >= 1.0) {
      z = Math.max(0, prevRiverZ - 1.5);
      waterfallMade = true;
    }
    const drop = prevRiverZ - z;
    if (drop >= 0.5 && pi > 0) {
      const prev = riverPts[pi - 1];
      waterfalls.push({
        x: pt.x,
        y: pt.y,
        zTop: prevRiverZ,
        zBot: z,
        dx: pt.x - prev.x,
        dy: pt.y - prev.y,
      });
    }
    prevRiverZ = z;
    const rad = pi > riverPts.length * 0.4 ? 1 : 1;
    for (let oy = -rad; oy <= rad; oy++) {
      for (let ox = -rad; ox <= rad; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > 1 && rng() > 0.35) continue;
        const tx = pt.x + ox,
          ty = pt.y + oy;
        if (tx <= 1 || ty <= 1 || tx >= S - 2 || ty >= S - 2) continue;
        if (Math.hypot(tx - cx, ty - cy) < 11) continue;
        const idx = ty * S + tx;
        map[idx] = 11; // river water
        elev[idx] = z;
      }
    }
  }
  // If no waterfall happened naturally, carve a guaranteed waterfall at river midpoint
  if (!waterfalls.length && riverPts.length > 10) {
    const wi = Math.floor(riverPts.length * 0.25);
    const wp = riverPts[wi];
    for (let j = 0; j < wi; j++) {
      const p = riverPts[j];
      elev[p.y * S + p.x] = Math.max(elev[p.y * S + p.x], 1.5);
    }
    elev[wp.y * S + wp.x] = 0;
    waterfalls.push({ x: wp.x, y: wp.y, zTop: 1.5, zBot: 0, dx: 0, dy: 1 });
  }

  // Add a wooden bridge across the river point closest to center spawn
  let bridgePt = null,
    bestBd = 1e9;
  for (const pt of riverPts) {
    const d = Math.hypot(pt.x - cx, pt.y - cy);
    if (d < bestBd && d > 12) {
      bestBd = d;
      bridgePt = pt;
    }
  }
  if (!modern && bridgePt) {
    const bz = elev[bridgePt.y * S + bridgePt.x];
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const bx = bridgePt.x + ox,
          by = bridgePt.y + oy;
        if (bx <= 1 || by <= 1 || bx >= S - 2 || by >= S - 2) continue;
        if (map[by * S + bx] === 11) {
          decks.set(by * S + bx, { x: bx, y: by, z: bz + 0.5, thick: 0.2, color: '#8a6a3a', mat: 'wood' });
        }
      }
    }
  }

  // Pass 3: Trees (skip river, spawn clearing, mountain peaks, and steep cliff edges)
  for (let y = 2; y < S - 2; y++) {
    for (let x = 2; x < S - 2; x++) {
      const i = y * S + x;
      if (map[i] !== 0) continue;
      if (Math.hypot(x - cx, y - cy) <= settings.clearRadius + 2) continue;
      if (elev[i] >= 2.5) continue; // rocky/snowy mountain peak
      const nTree = fbm2D(x * 0.08, y * 0.08, seed + 997, 2);
      const dens = modern
        ? settings.treeDensity * cfg.trees[BIOME_IDS[biome[i]]] * (0.65 + nTree * 0.7)
        : biome[i] === 1
          ? WV.treeDensity * 0.72
          : WV.treeDensity * (0.65 + nTree * 0.7);
      if (rng() < dens) map[i] = 2;
    }
  }

  if (modern) {
    // Choose a straight approach from spawn that crosses the river, then clear the way to the far bank.
    const center = cy * S + cx;
    let best = null;
    for (const step of [1, -1, S, -S]) {
      let n = 1;
      while (n < cx - 2 && map[center + n * step] !== 11) n++;
      if (n >= cx - 2) continue;
      let end = n;
      while (end < cx - 2 && map[center + end * step] === 11) end++;
      if (!best || end < best.end) best = { step, end };
    }
    if (best)
      for (let n = 1; n <= best.end + 1; n++) {
        const i = center + n * best.step;
        if (map[i] === 11)
          decks.set(i, { x: i % S, y: Math.floor(i / S), z: 0.5, thick: 0.2, color: '#8a6a3a', mat: 'wood' });
        else {
          map[i] = 0;
          elev[i] = 0;
        }
      }
  }
  // Pass 4: Center road clearing
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) map[y * S + x] = 9;
  return { map, biome, elev, decks, waterfalls };
}
// Four-way paths that both a player and a walking zombie can traverse in either direction.
function waveReachable(tiles, heights, bridges, size) {
  const visited = new Uint8Array(tiles.length),
    queue = new Int32Array(tiles.length);
  queue[0] = (size >> 1) * (size + 1);
  visited[queue[0]] = 1;
  const top = i => bridges.get(i)?.z ?? heights[i];
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const i = queue[head];
    for (const d of [-1, 1, -size, size]) {
      const j = i + d;
      if (visited[j] || solidT(tiles[j]) || (tiles[j] === 11 && !bridges.has(j)) || Math.abs(top(i) - top(j)) > 0.5)
        continue;
      visited[j] = 1;
      queue[tail++] = j;
    }
  }
  return visited;
}
function waveSpawnRing(map, elev, S, reachable) {
  const spots = [],
    cx = S >> 1,
    cy = S >> 1;
  // Build 48 walkable zombie spawn points around 24..56 tiles from center
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const r = 26 + (k % 3) * 12;
    const sx = clamp(Math.round(cx + Math.cos(a) * r), 4, S - 5);
    const sy = clamp(Math.round(cy + Math.sin(a) * r), 4, S - 5);
    const idx = sy * S + sx;
    if (!solidT(map[idx]) && map[idx] !== 11 && elev[idx] <= 1.5 && (!reachable || reachable[idx]))
      spots.push([sx, sy]);
  }
  if (!spots.length && reachable) {
    const far = reachable.findIndex(
      (v, i) => v && map[i] === 0 && Math.hypot((i % S) - cx, Math.floor(i / S) - cy) >= WT_DEFAULTS.waves.clearRadius
    );
    if (far >= 0) spots.push([far % S, Math.floor(far / S)]);
  }
  if (!spots.length && !reachable) spots.push([cx + 22, cy], [cx - 22, cy], [cx, cy + 22], [cx, cy - 22]);
  return spots;
}
function buildWaves(customSeed = waveSeed) {
  const S = ZOMBIE_MAP_SIZE,
    cx = S >> 1,
    cy = S >> 1;
  zombieSeed = customSeed == null ? (rnd() * 0x7fffffff) | 0 : customSeed | 0;
  newMap(S, S, 0);
  ({ map, biome, elev, decks, waterfalls } = waveLand(zombieSeed, waveLandVersion));

  // Starter props, party spawn, and verified zombie spawn ring
  zSpawns = [];
  addProp('chest', cx - 3, cy - 3);
  addProp('crate', cx + 3, cy - 3);
  placeParty(cx, cy);

  zSpawns = waveSpawnRing(map, elev, S, waveLandVersion >= 2 ? waveReachable(map, elev, decks, S) : null);

  computeVis();
  wave = 0;
  wphase = 'build';
  wT = WV.intermission;
  toSpawn = 0;
  waveTotal = 0;
  waveCarryBatches = [];
  spawnAcc = 0;
  startWaveKit(cx, cy);
}
/** Authored fantasy / custom zombie wave map (kind waves in data/maps.json). */
function buildAuthoredWaves(m) {
  buildFromMap(m);
  buildDeepWater(m);
  computeVis();
  wave = 0;
  wphase = 'build';
  wT = WV.intermission;
  toSpawn = 0;
  waveTotal = 0;
  waveCarryBatches = [];
  spawnAcc = 0;
  let sx = MW >> 1,
    sy = MH >> 1;
  if (ctrl) {
    sx = Math.floor(ctrl.x);
    sy = Math.floor(ctrl.y);
  }
  startWaveKit(sx, sy, m.supplyAt ? { supply: m.supplyAt } : null);
  banner(m.name || 'ZOMBIE WAVES', '#e14b4b');
  if (typeof applyAuthoredWaveScene === 'function') applyAuthoredWaveScene(m);
}
// The dev-test stage: a small fixed map (data/maps.json "devtest") with one of each enemy, containers, trees,
// room to build, and a short scripted wave list. startRun seeds the random numbers from it, so every run is the same.
function buildDevtest() {
  const m = MAPS.devtest;
  buildFromMap(m);
  placeDevBayForts();
  addTrader(6, 6); // a trader to test buying and selling next to the start
  devBayCur = null;
  computeVis();
  wave = 0;
  wphase = 'build';
  wT = m.intermission === undefined ? WV.intermission : m.intermission;
  toSpawn = 0;
  waveTotal = 0;
  waveCarryBatches = [];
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
    m.slideGraceT = 0;
    m.hopSp = 0;
    m.crouch = false;
    m.sliding = false;
    m.slideT = 0;
    m.bhopChain = 0;
    m.atk = null;
    clearOrders(m);
    m.order = null; // command mode orders belong to the map they were given on
  });
}

function startRun() {
  waveLandVersion = WAVE_LAND_VERSION;
  rnd = seededDice(
    mode === 'devtest' && MAPS.devtest ? MAPS.devtest.seed || 1 : ((Math.random() * 2 ** 32) ^ 0x9e3779b9) & 0xffffffff
  );
  story = null; // Dungeons, zombie waves and dev test are not story runs
  dialogue = null;
  downed = [];
  resetTally();
  simFrame = lodSeed = 0; // zombie simulation LOD phases (11-update.js), so a seeded run replays exactly
  visDirty = 1;
  party = [];
  for (let i = 0; i < partySize; i++) party.push(makeMember(partySlots[i], i > 0));
  if (typeof knightMigrateParty === 'function') knightMigrateParty();
  if (typeof rangerMigrateParty === 'function') rangerMigrateParty();
  if (mode === 'waves') party.forEach((m, i) => equipWaveWeapon(m, partySlots[i]));
  ctrl = party[0];
  elem = 0;
  depth = 0;
  time = 0;
  buildOn = false;
  res = { wood: RS.startWood, iron: RS.startIron, seeds: RS.startSeeds };
  resetWaveKit();
  delve = mode === 'dungeon' ? newDelve() : null;
  coins = mode === 'devtest' ? TR.devtestCoins || 0 : 0;
  enterFloor();
  state = 'play';
}
function enterFloor() {
  raiseDowned();
  if (invOpen || openProp) closeInv(); // the open chest belongs to the floor being left
  interior = null; // whatever was put aside outside is being replaced
  ents = [];
  projs = [];
  fx = [];
  zones = [];
  resetSpellWorld();
  fireLay = null;
  fireTiles = new Map();
  wetTiles = new Map();
  healRad = null;
  healDown = null;
  radial = null;
  orderMenu = null;
  memOpen = false;
  skillsOpen = false;
  texts = [];
  props = [];
  pickups = [];
  gate = null;
  burst = null;
  book = null;
  traps = [];
  aiming = false;
  drawing = false;
  glyphPath = [];
  flowT = 0;
  auxCursor.active = false;
  auxCursor.dragging = false;
  buildLine = null;
  dayTime = 60;
  weather.type = mode === 'devtest' ? 'sunny' : WEATHER_TYPES[Math.floor(rnd() * WEATHER_TYPES.length)];
  weather.timer = 75 + rnd() * 60;
  weather.lightningT = 4 + rnd() * 8;
  weather.flashT = 0;
  weather.wet = 0;
  rollWeatherWind();
  snapWeatherFx();
  if (mode === 'devtest' && MAPS.devtest) {
    if (typeof setWaveMapFx === 'function') setWaveMapFx('');
    buildDevtest();
    banner('DEV TEST STAGE', '#7fe3ff');
  } else if (mode === 'waves') {
    const authored = wavesMapId && MAPS[wavesMapId] && MAPS[wavesMapId].kind === 'waves' ? MAPS[wavesMapId] : null;
    if (authored) buildAuthoredWaves(authored);
    else {
      if (typeof setWaveMapFx === 'function') setWaveMapFx('');
      buildWaves();
      banner('ZOMBIE WAVES', '#e14b4b');
    }
  } else if (story) {
    buildStoryFloor();
  } else if (depth === 0) {
    buildSurface();
    banner('COASTS OF GALVANIA', '#e14b4b');
  } else {
    buildDungeon();
    banner(areaAt().at === 1 ? areaAt().A.name.toUpperCase() : 'FLOOR ' + depth, '#f0ede4');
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

// ---------- dev-test gym: labeled test bays (data/maps.json devtest.bays / bayForts) ----------
// The original dev-test area stays in the top-left; seven bays sit to its right and below it:
// combat, night (chests/props/enemies for day vs night vs torch), biomes, elevation, building, plants, structures (houses made of shape pieces).
const devBays = () =>
  mode === 'devtest' && !devPlain && MAPS.devtest && Array.isArray(MAPS.devtest.bays) ? MAPS.devtest.bays : [];
let devBayCur = null;
function placeDevBayForts() {
  const list = MAPS.devtest && Array.isArray(MAPS.devtest.bayForts) ? MAPS.devtest.bayForts : [];
  for (const b of list) {
    if (!BU[b.kind]) continue;
    addFort(makeFort(b.kind, b.mat || 'wood', b.x, b.y, 0, b.built !== false));
  }
}
/** Teleport the whole party to a bay centre. Returns the bay, or null if unknown. */
function tpBay(name) {
  const key = String(name || '').toLowerCase();
  const bay = devBays().find(b => b.id === key || String(b.label).toLowerCase() === key);
  if (!bay || !party.length) return null;
  party.forEach((m, i) => {
    m.x = bay.x + ((i % 2) - 0.5) * 0.9;
    m.y = bay.y + (Math.floor(i / 2) - 0.5) * 0.9;
    if (collides(m.x, m.y, m.r)) {
      m.x = bay.x;
      m.y = bay.y;
    }
    m.vx = 0;
    m.vy = 0;
    m.vz = 0;
    m.z = groundZ(m);
  });
  devBayCur = bay.id;
  computeVis();
  return bay;
}
/** Equip (true) or stow (false) a torch in the controlled member's offhand. */
function setTorch(on) {
  if (!ctrl) return false;
  if (on) ctrl.eq.offhand = 'torch';
  else if (ctrl.eq.offhand === 'torch') ctrl.eq.offhand = null;
  setLamp(ctrl, on);
  computeVis();
  return light(ctrl) > 0;
}
