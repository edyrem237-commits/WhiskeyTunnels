// The home village: a walled river town on the coast, built from data/village.json (paths for the river, roads and
// walls; lists for bridges, buildings, fields). The same layout is drawn before the fire and after it: buildings,
// walls, bridges and fields carry what the fire does to them.
let VILLAGE = window.WT_VILLAGE_DEFAULT || {};

/** A smooth curve through points (Catmull-Rom), as a denser list of points. */
function smoothPath(P, n = 6) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)],
      p1 = P[i],
      p2 = P[i + 1],
      p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push(
        [0, 1].map(
          j =>
            0.5 *
            (2 * p1[j] +
              (p2[j] - p0[j]) * t +
              (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t +
              (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t)
        )
      );
    }
  }
  out.push(P[P.length - 1]);
  return out;
}
/** Call f(x, y, i) for every tile whose centre is within r of the path. */
function strokeTiles(P, r, f) {
  for (let k = 0; k + 1 < P.length; k++) {
    const [ax, ay] = P[k],
      [bx, by] = P[k + 1],
      dx = bx - ax,
      dy = by - ay,
      L2 = dx * dx + dy * dy || 1;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r)); y <= Math.min(MH - 1, Math.max(ay, by) + r); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - r)); x <= Math.min(MW - 1, Math.max(ax, bx) + r); x++) {
        const t = clamp(((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / L2, 0, 1);
        if (Math.hypot(x + 0.5 - ax - dx * t, y + 0.5 - ay - dy * t) <= r) f(x, y, y * MW + x);
      }
  }
}
function insidePath(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[i],
      [bx, by] = P[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
}
/** Smooth noise 0..1 over the map, for the shoreline, woods and meadows. */
const villageNoise = (x, y, size, seed) => valueNoise2D(x / size, y / size, seed);

function buildVillage(burned) {
  const V = VILLAGE,
    [W, H] = V.size,
    keepRnd = rnd;
  rnd = seededDice((V.seed || 1207) | 0); // same layout every visit
  newMap(W, H, 0);
  for (const id of new Set([...V.buildings, ...V.props].map(b => b.id))) ensurePrefab(id);
  const taken = new Uint8Array(W * H), // 1: keep free of trees, 2: also free of plants
    sand = BIOME_IDS.indexOf('desert'),
    soil = BIOME_IDS.indexOf('field');
  // sea, beach and river
  for (let y = 0; y < H; y++) {
    const shore = V.sea + (villageNoise(3, y, 14, 5) - 0.5) * 5,
      dune = V.beach + (villageNoise(9, y, 11, 6) - 0.5) * 12;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x < shore) map[i] = 11;
      else if (x < dune) biome[i] = sand;
      if (x < dune + 2) taken[i] = 1;
    }
  }
  strokeTiles(smoothPath(V.river.path), V.river.width / 2, (x, y, i) => (map[i] = 11));
  strokeTiles(smoothPath(V.river.path), V.river.width / 2 + 1.3, (x, y, i) => (taken[i] = 1));
  // paved squares and roads
  for (const P of V.paved) {
    // only the tiles in the square's bounding box: testing the whole map against every square slowed loading
    const xs = P.map(q => q[0]),
      ys = P.map(q => q[1]),
      x1 = Math.min(W - 1, Math.ceil(Math.max(...xs))),
      y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= x1; x++)
        if (map[y * W + x] !== 11 && insidePath(P, x + 0.5, y + 0.5)) {
          map[y * W + x] = 9;
          taken[y * W + x] = 2;
        }
  }
  for (const r of V.roads) {
    strokeTiles(r.path, r.width / 2, (x, y, i) => {
      if (map[i] !== 11) map[i] = 9;
    });
    strokeTiles(r.path, r.width / 2 + 1.6, (x, y, i) => (taken[i] = Math.max(1, taken[i])));
  }
  // bridges: decks over the water. The fire leaves only stumps of the lost ones at the banks.
  const lost = b => b.lost && !townBuilt(b.id); // rebuilt by a village project (js/34-manage.js)
  for (const b of V.bridges) {
    const stone = b.mat === 'stone',
      alongY = Math.abs(b.to[1] - b.from[1]) > Math.abs(b.to[0] - b.from[0]);
    /** @type {(f: (x: number, y: number, i: number) => void) => void} */
    const tiles = f => {
      if (!b.land) return strokeTiles([b.from, b.to], b.width / 2, f);
      // a boardwalk has square ends
      const r = b.width / 2,
        [ax, bx] = [Math.min(b.from[0], b.to[0]), Math.max(b.from[0], b.to[0])],
        [ay, by] = [Math.min(b.from[1], b.to[1]), Math.max(b.from[1], b.to[1])],
        [rx, ry] = alongY ? [r, 0] : [0, r];
      for (let y = Math.round(ay - ry); y < Math.round(by + ry); y++)
        for (let x = Math.round(ax - rx); x < Math.round(bx + rx); x++) if (tileAt(x, y) !== 1) f(x, y, y * MW + x);
    };
    tiles((x, y, i) => {
      if (map[i] !== 11 && !b.land) return;
      if (map[i] !== 11) taken[i] = 2;
      const near = Math.min(
        Math.hypot(x + 0.5 - b.from[0], y + 0.5 - b.from[1]),
        Math.hypot(x + 0.5 - b.to[0], y + 0.5 - b.to[1])
      );
      if (burned && lost(b) && near > 5 + hash2D(x, y, 3) * 2.2) return;
      decks.set(i, {
        x,
        y,
        z: 0.5,
        thick: stone ? 0.45 : 0.24,
        color: burned && lost(b) ? (stone ? '#4a453e' : '#33261b') : stone ? '#8a8376' : '#8a6a3a',
        mat: b.mat,
        rail: b.land && map[i] !== 11 ? '' : alongY ? 'y' : 'x', // a boardwalk (`land`) is open to the sand
        boards: b.land ? (alongY ? 'y' : 'x') : '', // which way it runs: its boards lie across
      });
    });
  }
  // walls, arches and towers
  const WL = V.walls,
    [[sx0, sy0], [sx1, sy1]] = WL.standing, // the manor's own wall comes through the fire better
    wallState = (x, y, k) => {
      if (!burned) return 'vines';
      const q = hash2D(Math.floor(x), Math.floor(y), 40 + k);
      if (x > sx0 && x < sx1 && y > sy0 && y < sy1) return q < 0.35 ? 'damaged' : 'vines';
      return q < 0.42 ? 'damaged' : q < 0.72 ? 'breach' : q < 0.88 ? 'rubble' : 'vines';
    };
  let seed = 1;
  for (const run of WL.runs.map(tilePath))
    for (let k = 0; k + 1 < run.length; k++) {
      const [ax, ay] = run[k],
        [bx, by] = run[k + 1],
        n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 7)),
        at = j => [ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n];
      for (let j = 0; j < n; j++) {
        const a = at(j),
          b = at(j + 1);
        addWallRun(a, b, WL, wallState((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1), seed++);
        strokeTiles([a, b], 2.2, (x, y, i) => (taken[i] = Math.max(1, taken[i])));
      }
    }
  for (const [x, y] of WL.towers) {
    const fell = burned && (V.fallen || []).some(f => f[0] === x && f[1] === y),
      st = fell ? 'breach' : wallState(x, y, 2);
    addTower(x, y, WL, burned && st === 'rubble' ? 'breach' : st, seed++);
    strokeTiles([[x, y], [x, y]], WL.towerRadius + 1, (tx, ty, i) => (taken[i] = Math.max(1, taken[i]))); // prettier-ignore
  }
  // the north gate still stands after the fire: it is the way out
  WL.arches.forEach(([a, b], k) => {
    const st = wallState(a[0], a[1], 3);
    if (k > 0 && burned && (st === 'breach' || st === 'rubble')) return;
    addArch(a, b, WL, burned ? 'damaged' : 'vines');
  });
  // buildings and market
  const ruins = [];
  V.buildings.forEach(b => {
    const state = burned && b.after && b.after !== 'intact' && (V.away || !isRebuilt(b)) ? b.after : 'intact',
      S = placeBuilding(b, state);
    if (!S) return;
    for (let y = b.y - 1; y <= b.y + S.d; y++)
      for (let x = b.x - 1; x <= b.x + S.w; x++) if (x >= 0 && y >= 0 && x < W && y < H) taken[y * W + x] = 1;
    if (b.id === 'tavern')
      // keep the way to the door clear of trees
      for (let y = b.y + S.d; y < b.y + S.d + 4; y++)
        for (let x = b.x + 2; x < b.x + S.w - 2; x++) taken[y * W + x] = 2;
    if (state === 'ruin') {
      ruins.push(S);
      for (let y = b.y - 2; y <= b.y + S.d + 1; y++)
        for (let x = b.x - 2; x <= b.x + S.w + 1; x++)
          if (x >= 0 && y >= 0 && x < W && y < H && map[y * W + x] === 0 && rnd() < 0.6) map[y * W + x] = 14;
    }
  });
  V.props.forEach((p, k) => {
    const def = PREFABS[p.id],
      burns = burned && p.burns;
    if (!def) return;
    // shape-piece props (stalls, well, fountain) are burnt by their state; plain box props by recolouring
    const inst = def.structure
      ? addBuilding(p.id, p.x, p.y, p.rot || 0, { state: burns ? 'burnt' : 'intact', burn: 0.9, tint: k })
      : addPrefabInstance(p.id, p.x, p.y, p.rot || 0);
    if (!inst) return;
    for (let y = p.y - 1; y <= p.y + inst.d; y++) for (let x = p.x - 1; x <= p.x + inst.w; x++) taken[y * W + x] = 2;
    if (burns) {
      if (!def.structure) burnPrefab(inst, 0.1);
      ruins.push(inst);
    } else if (burned && !def.structure) for (const b of inst.boxes) b.color = mixColor(b.color, '#2b2623', 0.4);
  });
  if (!burned) for (const [type, x, y] of V.containers) addProp(type, x, y);
  if (burned && !V.away && BOARD.x) {
    ensurePrefab('notice_board');
    addPrefabInstance('notice_board', BOARD.x, BOARD.y);
  }
  // wheat fields: ploughed plots, burnt black where the fire crossed them
  for (const f of V.fields)
    for (let y = f.y; y < f.y + f.d; y++)
      for (let x = f.x; x < f.x + f.w; x++) {
        const i = y * W + x;
        if (map[i] !== 0) continue;
        biome[i] = soil;
        taken[i] = 2;
        if (burned && f.burns && (V.away || !townBuilt('fields'))) map[i] = rnd() < 0.86 ? 14 : 0;
        else setPlant(x, y, 'wheat');
      }
  // planted gardens: flower beds and single trees, set out by hand; the fire takes some of the flowers
  for (const g of V.gardens || [])
    for (let y = g.y; y < g.y + g.d; y++)
      for (let x = g.x; x < g.x + g.w; x++) {
        const i = y * W + x;
        if (map[i] !== 0) continue;
        taken[i] = 2;
        if (burned && hash2D(x, y, 41) < 0.4) map[i] = 14;
        else setPlant(x, y, g.plant);
      }
  for (const [x, y, kind] of V.trees || [])
    if (map[y * W + x] === 0 || map[y * W + x] === 14) {
      setTree(x, y, kind);
      taken[y * W + x] = 2;
    }
  // woods and meadows: chosen per tile, so the same trees stand there before and after the fire
  const kinds = (V.woods || ['oak', 'spruce', 'birch', 'beech', 'cherry']).filter(id => TREES[id]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (map[i] !== 0 || taken[i] === 2 || biome[i] !== 0) continue;
      const edge = Math.min(x - V.beach, W - 1 - x, y, H - 1 - y),
        wood = villageNoise(x, y, 17, 21),
        p =
          x === W - 1 || y === 0 || y === H - 1 ? 0.9 : clamp((wood - 0.5) * 0.42, 0.004, 0.13) + (edge < 9 ? 0.1 : 0);
      if (!taken[i] && hash2D(x, y, 31) < p) {
        const q = hash2D(x, y, 32),
          zone = villageNoise(x, y, 40, 22);
        if (burned && nearRuin(ruins, x, y)) {
          map[i] = 13;
          continue;
        }
        setTree(x, y, kinds[q < 0.04 ? 4 : q < 0.12 ? 3 : zone < 0.42 ? 1 : zone < 0.56 ? 2 : 0] || kinds[0]);
        continue;
      }
      const g = villageNoise(x, y, 8, 23),
        q = hash2D(x, y, 33);
      if (g > 0.62 && !taken[i] && q < 0.8) setPlant(x, y, 'tall_grass');
      else if (g > 0.45 && q < 0.55) setPlant(x, y, 'short_grass');
      else if (g < 0.24 && q < 0.4)
        setPlant(x, y, ['daisy', 'poppy', 'cornflower', 'buttercup'][Math.floor(villageNoise(x, y, 12, 24) * 3.99)]);
    }
  rnd = keepRnd;
  seen.fill(1); // home: the whole map is known
  story.ruins = ruins;
  scorched.clear();
  if (burned) buildAftermath(ruins);
  gate = { x: V.gate.x, y: V.gate.y, label: V.gate.label };
  story.gate = { x: gate.x, y: gate.y };
  placeParty(V.start[0], V.start[1]);
  camX = V.start[0];
  camY = V.start[1];
  prebakeStructures(400, 32);
}
const nearRuin = (ruins, x, y) => ruins.some(r => x > r.x - 5 && x < r.x + r.w + 5 && y > r.y - 5 && y < r.y + r.d + 5);

/** Standing in the north gate: F opens the world map. */
const atGate = m =>
  !!(story && depth === 0 && story.gate && m && Math.hypot(m.x - story.gate.x, m.y - story.gate.y) < 2.6);
function drawGatePrompt() {
  if (dialogue || !atGate(ctrl)) return;
  label(story.gate.x, story.gate.y, 150, '[' + keyName(KB.interact) + '] WORLD MAP', '#7fe3ff');
}
