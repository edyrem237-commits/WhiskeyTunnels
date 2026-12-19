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
  waterfalls = [];
  puddles = [];
  dungeonStairs = new Map();
  dungeonDecor = [];
  dungeonRooms = [];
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
        color: '#787268',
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

// Detect rectangular open rooms in an authored dungeon map so we can apply noise verticality + formal architecture
function detectDungeonRooms() {
  const visited = new Uint8Array(MW * MH);
  const rooms = [];
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x;
      if (visited[i] || !isDungeonWalkable(x, y)) continue;
      // Check if (x, y) is inside a >= 3x3 open patch (room, not a 1-2 tile corridor)
      let open3 = true;
      for (let dy = 0; dy < 3 && open3; dy++)
        for (let dx = 0; dx < 3 && open3; dx++) if (!isDungeonWalkable(x + dx, y + dy)) open3 = false;
      if (!open3) continue;
      // Flood-fill room tiles (tiles with >= 5 walkable 8-neighbors)
      const q = [[x, y]];
      visited[i] = 1;
      let x0 = x,
        y0 = y,
        x1 = x,
        y1 = y;
      while (q.length) {
        const [cx, cy] = q.pop();
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;
        for (const [nx, ny] of [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ]) {
          if (nx <= 0 || ny <= 0 || nx >= MW - 1 || ny >= MH - 1) continue;
          if (nx - x0 > 9 || ny - y0 > 9 || x1 - nx > 9 || y1 - ny > 9) continue;
          const ni = ny * MW + nx;
          if (visited[ni] || !isDungeonWalkable(nx, ny)) continue;
          let nb = 0;
          for (let oy = -1; oy <= 1; oy++)
            for (let ox = -1; ox <= 1; ox++) if (isDungeonWalkable(nx + ox, ny + oy)) nb++;
          if (nb >= 6) {
            visited[ni] = 1;
            q.push([nx, ny]);
          }
        }
      }
      const w = x1 - x0 + 1,
        h = y1 - y0 + 1;
      if (w >= 4 && h >= 4) {
        rooms.push({ x: x0, y: y0, w, h, cx: x0 + (w >> 1), cy: y0 + (h >> 1), z: 0, style: 'hall' });
      }
    }
  }
  return rooms;
}

// Apply seeded noise-driven multi-tier height (0.0 -> 2.5), walkable stairs, and formal architecture to a dungeon floor
function applyDungeonVerticalityAndArchitecture(rooms, seed, spawnPos) {
  const s = (seed || depth * 7919 + 1337) | 0;
  // 1. Continuous seeded noise elevation across all walkable tiles (0.0 -> 2.5 in 0.5 steps)
  let minN = 1e9,
    maxN = -1e9;
  const rawN = new Float32Array(MW * MH);
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      if (!isDungeonWalkable(x, y)) continue;
      const n = fbm2D(x * 0.09, y * 0.09, s + 17, 3) * 0.45 + ((x + y) / Math.max(1, MW + MH)) * 0.55;
      rawN[y * MW + x] = n;
      if (n < minN) minN = n;
      if (n > maxN) maxN = n;
    }
  }
  const span = Math.max(0.05, maxN - minN);
  const tiers = [0, 0.5, 1.0, 1.5, 2.0, 2.5];
  for (let y = 1; y < MH - 1; y++) {
    for (let x = 1; x < MW - 1; x++) {
      if (!isDungeonWalkable(x, y)) continue;
      const norm = clamp((rawN[y * MW + x] - minN) / span, 0, 0.999);
      const ti = Math.min(tiers.length - 1, Math.floor(norm * tiers.length));
      elev[y * MW + x] = tiers[ti];
    }
  }

  // 2. Flatten each formal room to its dominant tier and give it architectural character
  const sx = spawnPos ? Math.floor(spawnPos[0]) : -99;
  const sy = spawnPos ? Math.floor(spawnPos[1]) : -99;
  const isBlockedSpot = (tx, ty) => {
    if (Math.hypot(tx - sx, ty - sy) < 2.2) return true;
    if (map[ty * MW + tx] === 5) return true;
    if (propAt(tx, ty)) return true;
    return false;
  };

  dungeonRooms = [];
  const styles = ['grand_chamber', 'pillared_hall', 'colonnade', 'alcove_wing'];
  rooms.forEach((r, idx) => {
    const rNorm = clamp((rawN[r.cy * MW + r.cx] - minN) / span, 0, 0.999);
    const rz = tiers[Math.min(tiers.length - 1, Math.floor(rNorm * tiers.length))];
    const style = r.w >= 7 && r.h >= 7 ? 'grand_chamber' : styles[(idx + 1) % styles.length];
    r.z = rz;
    r.style = style;
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (isDungeonWalkable(x, y)) elev[y * MW + x] = rz;
      }
    }
    // Grand chamber: raised central dais (+0.5) or sunken pit (-0.5)
    if (style === 'grand_chamber' && r.w >= 7 && r.h >= 7) {
      const dz = rz >= 2.0 ? -0.5 : 0.5;
      for (let y = r.y + 2; y < r.y + r.h - 2; y++) {
        for (let x = r.x + 2; x < r.x + r.w - 2; x++) {
          if (isDungeonWalkable(x, y) && map[y * MW + x] !== 5) elev[y * MW + x] = Math.max(0, rz + dz);
        }
      }
    }
    // Alcove wing: carve formal recessed side alcoves into surrounding solid walls
    if (style === 'alcove_wing' || idx % 3 === 2) {
      const ax = r.cx;
      const ay = r.y - 1;
      if (ay > 1 && map[ay * MW + ax] === 1 && map[(ay - 1) * MW + ax] === 1) {
        map[ay * MW + ax] = 3;
        elev[ay * MW + ax] = rz;
        if (!propAt(ax, ay) && rnd() < 0.7) addProp(rnd() < 0.45 ? 'chest' : 'barrel', ax, ay);
      }
    }
    dungeonRooms.push(r);
  });

  // 3. Relax elevation so every walkable transition is <= 0.5 and build real staircases
  smoothDungeonElevAndStairs();

  // 4. Place formal stone pillars, overhanging balconies, and framed doorway archways
  for (const r of dungeonRooms) {
    if (r.style === 'grand_chamber' && r.w >= 7 && r.h >= 7) {
      const corners = [
        [r.x + 1, r.y + 1],
        [r.x + r.w - 2, r.y + 1],
        [r.x + 1, r.y + r.h - 2],
        [r.x + r.w - 2, r.y + r.h - 2],
      ];
      for (const [px, py] of corners) if (!isBlockedSpot(px, py)) addDungeonPillar(px, py);
      // Overhanging stone gallery/balcony along top edge of grand chamber (walkable under & over with partial translucency!)
      addDungeonBalcony(r.x + 1, r.y, r.x + r.w - 2, r.y + 1, r.z + 1.5);
    } else if ((r.style === 'pillared_hall' || r.style === 'colonnade') && r.w >= 5 && r.h >= 5) {
      for (let x = r.x + 1; x <= r.x + r.w - 2; x += 3) {
        if (!isBlockedSpot(x, r.y + 1)) addDungeonPillar(x, r.y + 1);
        if (r.h >= 6 && !isBlockedSpot(x, r.y + r.h - 2)) addDungeonPillar(x, r.y + r.h - 2);
      }
    }
    // Framed stone doorways where corridors meet this room's perimeter
    for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
      if (isDungeonWalkable(x, r.y - 1) && !isDungeonWalkable(x - 1, r.y - 1) && !isDungeonWalkable(x + 1, r.y - 1))
        addDungeonArchway(x, r.y - 1, 'H');
      if (
        isDungeonWalkable(x, r.y + r.h) &&
        !isDungeonWalkable(x - 1, r.y + r.h) &&
        !isDungeonWalkable(x + 1, r.y + r.h)
      )
        addDungeonArchway(x, r.y + r.h, 'H');
    }
    for (let y = r.y + 1; y < r.y + r.h - 1; y++) {
      if (isDungeonWalkable(r.x - 1, y) && !isDungeonWalkable(r.x - 1, y - 1) && !isDungeonWalkable(r.x - 1, y + 1))
        addDungeonArchway(r.x - 1, y, 'V');
      if (
        isDungeonWalkable(r.x + r.w, y) &&
        !isDungeonWalkable(r.x + r.w, y - 1) &&
        !isDungeonWalkable(r.x + r.w, y + 1)
      )
        addDungeonArchway(r.x + r.w, y, 'V');
    }
  }

  // Sync entity heights to final elevation
  for (const m of party || []) m.z = elevAt(Math.floor(m.x), Math.floor(m.y));
  for (const e of ents || []) e.z = elevAt(Math.floor(e.x), Math.floor(e.y));
}

function buildDungeon(customSeed) {
  const fm = customSeed == null ? floorMap(depth) : null;
  if (fm) {
    buildFromMap(fm);
    if (!Array.isArray(fm.elev)) {
      const rooms = detectDungeonRooms();
      const sp = ctrl ? [ctrl.x, ctrl.y] : [MW >> 1, MH >> 1];
      applyDungeonVerticalityAndArchitecture(rooms, (depth || 1) * 7919 + 421, sp);
    }
    return;
  }
  const seed = customSeed != null ? customSeed | 0 : ((depth || 1) * 7919 + Math.floor(rnd() * 99991)) | 0;
  newMap(56, 56, 1);
  const rooms = [];
  for (let tries = 0; tries < 360 && rooms.length < 13; tries++) {
    const w = ri(6, 11),
      h = ri(6, 10),
      x = ri(2, MW - w - 3),
      y = ri(2, MH - h - 3);
    if (rooms.some(r => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
    rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), z: 0, style: 'hall' });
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
  // Hatch (tile 5) strictly for actual cell/floor separation
  map[rl.cy * MW + rl.cx] = 5;
  const kinds = Object.keys(PR);
  for (const r of rooms) {
    let n = Math.floor(LT.propsPerRoom) + (rnd() < LT.propsPerRoom % 1 ? 1 : 0);
    for (let k = 0; k < n; k++) {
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
  applyDungeonVerticalityAndArchitecture(rooms, seed, [r0.cx, r0.cy]);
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

function buildWaves(customSeed) {
  const S = ZOMBIE_MAP_SIZE; // 144x144 (4x area of 72x72 waves map)
  const seed = customSeed !== undefined ? customSeed | 0 : (rnd() * 0x7fffffff) | 0;
  zombieSeed = seed;
  const rng = mulberry32(seed ^ 0x5f3759df);
  newMap(S, S, 0);
  zSpawns = [];
  const cx = S >> 1,
    cy = S >> 1;

  // 1 or 2 mountains (usually 1, ~35% chance of 2) placed away from center spawn clearing
  const numMountains = rng() < 0.35 ? 2 : 1;
  const mountains = [];
  const mAngle0 = -Math.PI * 0.65 + (rng() - 0.5) * 0.7; // generally northern quadrant
  for (let mi = 0; mi < numMountains; mi++) {
    const ang = mi === 0 ? mAngle0 : mAngle0 + Math.PI * (0.65 + rng() * 0.5);
    const distR = 38 + rng() * 18;
    mountains.push({
      x: clamp(Math.round(cx + Math.cos(ang) * distR), 18, S - 19),
      y: clamp(Math.round(cy + Math.sin(ang) * distR), 18, S - 19),
      r: 16 + rng() * 6,
      peak: 3.0 + (rng() < 0.5 ? 0.5 : 0),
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
  const targetX = cx + (m0.x < cx ? 55 : -55);
  const targetY = cy + (m0.y < cy ? 55 : -55);
  const riverPts = [];
  const riverSet = new Set();
  const steps = S * 2;
  let curX = rx,
    curY = ry;
  for (let st = 0; st < steps; st++) {
    const t = st / steps;
    const baseX = rx + (targetX - rx) * t;
    const baseY = ry + (targetY - ry) * t;
    const wiggle = (fbm2D(t * 5.5, 1.3, seed + 709, 3) - 0.5) * 26;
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
  if (bridgePt) {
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
      if (Math.hypot(x - cx, y - cy) <= WV.clearRadius + 2) continue;
      if (elev[i] >= 2.5) continue; // rocky/snowy mountain peak
      const nTree = fbm2D(x * 0.08, y * 0.08, seed + 997, 2);
      const dens = biome[i] === 1 ? WV.treeDensity * 0.72 : WV.treeDensity * (0.65 + nTree * 0.7);
      if (rng() < dens) map[i] = 2;
    }
  }

  // Pass 4: Center road clearing, starter props, party spawn, and verified zombie spawn ring
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) map[y * S + x] = 9;
  addProp('chest', cx - 3, cy - 3);
  addProp('crate', cx + 3, cy - 3);
  placeParty(cx, cy);

  // Build 48 walkable zombie spawn points around 24..56 tiles from center
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const r = 26 + (k % 3) * 12;
    const sx = clamp(Math.round(cx + Math.cos(a) * r), 4, S - 5);
    const sy = clamp(Math.round(cy + Math.sin(a) * r), 4, S - 5);
    const idx = sy * S + sx;
    if (!solidT(map[idx]) && map[idx] !== 11 && elev[idx] <= 1.5) zSpawns.push([sx, sy]);
  }
  if (!zSpawns.length) zSpawns.push([cx + 22, cy], [cx - 22, cy], [cx, cy + 22], [cx, cy - 22]);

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
  placeDevBayForts();
  devBayCur = null;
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
  auxCursor.active = false;
  auxCursor.dragging = false;
  buildChannelFort = null;
  dayTime = 60;
  weather.type = mode === 'devtest' ? 'sunny' : WEATHER_TYPES[Math.floor(rnd() * WEATHER_TYPES.length)];
  weather.timer = 75 + rnd() * 60;
  weather.lightningT = 4 + rnd() * 8;
  weather.flashT = 0;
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

// ---------- dev-test gym: labeled test bays (data/maps.json devtest.bays / bayForts) ----------
// The original dev-test area stays in the top-left; five bays sit to its right and below it:
// combat, night (chests/props/enemies for day vs night vs torch), biomes, elevation, building.
const devBays = () => (mode === 'devtest' && MAPS.devtest && Array.isArray(MAPS.devtest.bays) ? MAPS.devtest.bays : []);
let devBayCur = null;
function placeDevBayForts() {
  const list = MAPS.devtest && Array.isArray(MAPS.devtest.bayForts) ? MAPS.devtest.bayForts : [];
  for (const b of list) {
    if (!BU[b.kind]) continue;
    addFort(makeFort(b.kind, b.mat || 'wood', b.x, b.y, b.a || 0, b.built !== false));
  }
  refreshFortLinks();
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
  computeVis();
  return light(ctrl) > 0;
}
