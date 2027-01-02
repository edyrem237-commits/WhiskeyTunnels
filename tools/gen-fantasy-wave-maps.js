// Builds the six authored Zombie Waves battlefields as plain blockouts and merges them into data/maps.json.
// Run: npm run gen:wave-maps   (what each map is for: "Zombie Waves maps" in docs/handoff/world.md)
//
// A map is a function from a tile, given as its offset from the map's middle, to [character, height]. Heights go in
// steps of 0.5: a body walks over 0.5, while 1 is a ledge it can only drop from.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const WALL = ['#', 0];
const LEDGE = 1;
const STEP = 0.5;

/** Fill a map from at(dx, dy). lanes: [{ name, at(dx, dy) }] marks the open tiles where each lane's zombies arrive. */
function build(w, h, at, lanes, extra) {
  const cx = w >> 1,
    cy = h >> 1,
    rows = [],
    elev = [],
    bridges = [],
    laneOut = lanes.map(l => ({ name: l.name, drop: l.drop, spots: [] }));
  for (let y = 0; y < h; y++) {
    let row = '';
    const heights = [];
    for (let x = 0; x < w; x++) {
      const edge = x < 1 || y < 1 || x >= w - 1 || y >= h - 1;
      let [ch, z, deck] = edge ? extra.edge || WALL : at(x - cx, y - cy);
      if (deck) bridges.push({ x, y, ...deck });
      const lane = deck || '#~TRI'.includes(ch) ? -1 : lanes.findIndex(l => l.at(x - cx, y - cy));
      if (lane >= 0) {
        laneOut[lane].spots.push([x, y]);
        if (!lanes[lane].planks) ch = 'Z'; // a Z is drawn as bare ground
      }
      row += ch;
      heights.push(z);
    }
    rows.push(row);
    elev.push(heights);
  }
  const {
    start = [0, 0],
    supply,
    chests,
    braziers = [],
    lights = [],
    biome,
    forts = [],
    ships,
    edge: _,
    ...rest
  } = extra;
  const put = ([x, y]) => [x + cx, y + cy];
  const [sx, sy] = put(start);
  rows[sy] = rows[sy].slice(0, sx) + '@' + rows[sy].slice(sx + 1);
  return {
    kind: 'waves',
    weather: 'sunny',
    ...rest,
    supplyAt: put(supply),
    chestAt: chests.map(put),
    lanes: laneOut,
    ...(bridges.length && { bridges }),
    ...(ships && { ships: ships.map(s => ({ ...s, x: s.x + cx, y: s.y + cy })) }),
    forts: [
      ...braziers.map(p => ({ kind: 'brazier', mat: 'iron', x: put(p)[0], y: put(p)[1], built: true })),
      ...forts.map(f => ({ ...f, x: f.x + cx, y: f.y + cy })),
    ],
    lights: [...braziers.map(p => [...p, '#ffb060']), ...lights].map(([x, y, c]) => ({ x: x + cx, y: y + cy, c })),
    biomes: rows.map(() => biome.repeat(w)),
    rows,
    elev,
  };
}

const four = (x, y) => [
  [x, y],
  [-y, x],
  [-x, -y],
  [y, -x],
];
const SIDES = ['EAST', 'SOUTH', 'WEST', 'NORTH'];
/** Turn (dx, dy) so that the side it is on becomes the east: [out from the middle, along that side, side index]. */
function bySide(dx, dy) {
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? [dx, dy, 0] : [-dx, -dy, 2];
  return dy >= 0 ? [dy, -dx, 1] : [-dy, dx, 3];
}

// How the Islands are furnished (js/67-islandlook.js), in map tiles. pieces: [prefab, x, y, turn, tint]. Pieces on the
// boardwalk and the piers never block, so hordes and fights flow as on bare boards; those on the sand do and stand clear
// of the ways between the bridges. paths: [x0, y0, x1, y1], trodden sand. grass: tiles with dune grass.
// Each island's own outline, made of ovals added (`land`) and cut out (`sea`): [right, down, half width, half height] as
// shares of the island's size. Coves stay off the lines the rope bridges take.
const ISLANDS_COAST = {
  // a broad back: a hooked point to the west, a long one to the north-east, and coves that the walks cross on posts
  main: {
    land: [[0, -0.05, 0.84, 0.8], [-0.78, 0.12, 0.42, 0.36], [0.72, -0.5, 0.42, 0.28], [1.08, -0.62, 0.26, 0.15], [0.5, 0.4, 0.4, 0.4], [-0.3, -0.66, 0.44, 0.34], [-0.35, 0.62, 0.3, 0.4]],
    sea: [[0.12, 0.98, 0.2, 0.44], [0.22, -1.0, 0.24, 0.36], [1.02, -0.08, 0.3, 0.17], [-0.92, -0.52, 0.3, 0.32], [-0.68, 0.72, 0.13, 0.34]],
  },
  // a crescent round a bay, its horns to the south-west
  west: {
    land: [[0.05, -0.1, 0.86, 0.76], [0.6, 0.45, 0.46, 0.46], [-0.85, -0.5, 0.5, 0.3], [-1.2, -0.28, 0.26, 0.2], [0.1, 0.85, 0.5, 0.26], [-0.35, 1.0, 0.24, 0.16]],
    sea: [[-0.66, 0.36, 0.56, 0.4], [0.2, -0.98, 0.26, 0.26], [1.02, 0.12, 0.2, 0.18]],
  },
  // the lighthouse rock: a head to the north, a deep inlet from the south and a long point to the east
  mid: {
    land: [[-0.25, -0.25, 0.78, 0.7], [0.25, 0.2, 0.8, 0.6], [0.82, 0.1, 0.42, 0.24], [-0.55, 0.6, 0.46, 0.5], [0.4, -0.66, 0.36, 0.38]],
    sea: [[-1.05, 0.18, 0.36, 0.22], [0.22, 0.95, 0.24, 0.5], [0.0, -1.0, 0.24, 0.34]],
  },
  // long and bent, with a sandbar trailing off east
  south: {
    land: [[-0.15, 0.0, 0.84, 0.76], [0.65, 0.3, 0.56, 0.46], [1.15, 0.55, 0.4, 0.2], [1.55, 0.5, 0.26, 0.12], [-0.55, -0.4, 0.5, 0.44], [0.2, -0.66, 0.34, 0.36], [-0.95, 0.35, 0.3, 0.3]],
    sea: [[0.8, -0.42, 0.42, 0.36], [0.28, 1.0, 0.3, 0.34], [-1.0, -0.02, 0.22, 0.14]],
  },
  // two hills of sand joined by a neck, a bay on each side and a spit to the west
  far: {
    land: [[-0.5, -0.05, 0.58, 0.66], [0.48, 0.16, 0.6, 0.78], [0, 0, 0.5, 0.5], [0.15, -0.66, 0.4, 0.4], [-1.08, 0.24, 0.36, 0.2], [-1.4, 0.44, 0.2, 0.16], [1.05, -0.18, 0.24, 0.16]],
    sea: [[-0.08, 0.95, 0.26, 0.64], [0.78, -0.66, 0.3, 0.28], [-0.4, -0.86, 0.22, 0.26]],
  },
  // round enough inside for its palisade, with points and a long spit beyond it
  fort: {
    land: [[0, 0, 0.84, 0.84], [0.8, 0.42, 0.44, 0.34], [1.3, 0.62, 0.4, 0.15], [0.5, -0.82, 0.42, 0.34], [0.86, -1.1, 0.24, 0.16], [-0.6, 0.72, 0.36, 0.34], [-0.7, -0.3, 0.36, 0.34]],
    sea: [[0.12, 0.98, 0.26, 0.2], [0.98, -0.2, 0.2, 0.2]],
  },
}; // prettier-ignore

const ISLANDS_LOOK = {
  pieces: [
    // The boardwalk is the station's way through, from the east pier to the mast. Each stop has what it needs.
    // 1. The east pier: people and cargo come off the boats.
    ['mooring_post', 120, 35],
    ['mooring_post', 124, 35],
    ['mooring_post', 124, 41],
    ['rope_coil', 122, 35],
    ['dock_crane', 120, 42],
    ['dock_stores', 122, 37],
    ['baggage_cart', 115, 38],
    ['dock_lamp', 119, 38],
    // 2. The gate: they wait in line, are looked over, wash, and give their names.
    ['queue_rail', 110, 39],
    ['queue_rail', 110, 40],
    ['dock_lamp', 113, 41],
    ['check_gate', 107, 38],
    ['check_gate', 107, 41],
    ['quarantine_flag', 109, 34],
    ['wash_trough', 104, 41],
    ['registry_desk', 104, 38],
    // 3. The big deck: they wait on benches, by the stores hut, the doctor's and the clerk's.
    ['shore_hut', 79, 26, 0, 1],
    ['shore_hut', 88, 26, 0, 2],
    ['shore_hut', 97, 26],
    ['waiting_bench', 91, 37],
    ['waiting_bench', 91, 39],
    ['waiting_bench', 91, 41],
    ['waiting_bench', 80, 37],
    ['waiting_bench', 80, 39],
    ['luggage', 94, 39],
    ['luggage', 83, 37],
    ['dock_lamp', 97, 35],
    ['dock_lamp', 86, 43],
    ['dock_stores', 84, 28],
    ['fuel_drums', 77, 28],
    ['quarantine_flag', 93, 29],
    // The sick go from the doctor's by cart to the ward beside the deck, away from those who wait.
    ['sick_cart', 80, 43],
    ['sick_ward', 75, 45],
    ['covered_bodies', 81, 53],
    // 4. The mast: ships tied up here, until the walk was shut and the last one cut its rope.
    ['barricade', 71, 44],
    ['barricade', 73, 44],
    ['dock_lamp', 74, 42],
    ['baggage_cart', 71, 41],
    ['luggage', 73, 46],
    ['winch', 71, 49],
    ['fuel_drums', 71, 53],
    ['cut_rope', 71, 58],
    ['mooring_mast', 75, 55],
    // The south pier: stores leave for the other islands.
    ['mooring_post', 92, 68],
    ['mooring_post', 101, 68],
    ['dock_stores', 98, 69],
    ['fuel_drums', 94, 69],
    ['rope_coil', 92, 70],
    ['baggage_cart', 95, 63],
    ['dock_lamp', 98, 60],
    ['dock_lamp', 95, 51],
    // the shore round it: nets dry by the cove, where the boat lies
    ['net_rack', 90, 48],
    ['boat', 90, 52, 1],
    ['shore_rocks', 110, 27],
    ['driftwood', 102, 18],
    // west: the first sick camp. It burned, and the graves are beside it.
    ['sick_tent', 60, 77, 0, 0, 'burnt'],
    ['quarantine_flag', 65, 77],
    ['graves', 63, 83],
    ['sick_cart', 68, 80],
    ['shore_rocks', 50, 79],
    ['driftwood', 63, 91],
    // middle: the lighthouse, its keeper's hut, and the steamer that hit the rocks
    ['lighthouse', 81, 86],
    ['shore_hut', 90, 80, 0, 1],
    ['fuel_drums', 83, 80],
    ['net_rack', 94, 86],
    ['steam_wreck', 82, 92],
    ['shore_rocks', 80, 93],
    ['shore_rocks', 92, 91],
    ['luggage', 88, 90],
    ['dock_stores', 91, 87],
    // south: the airship that came down, with what was thrown clear
    ['fallen_airship', 105, 82],
    ['luggage', 113, 79],
    ['luggage', 109, 80],
    ['dock_stores', 106, 75],
    ['shore_rocks', 112, 69],
    ['driftwood', 127, 73],
    // far: the signal tower, oil for its lamp, and the signaller's boat in the bay
    ['signal_tower', 103, 111],
    ['fuel_drums', 100, 112],
    ['dock_stores', 104, 117],
    ['net_rack', 101, 122],
    ['boat', 97, 124],
    ['shore_rocks', 113, 114],
    ['driftwood', 84, 130],
    // the palisade: where the sick were kept. Wash at the gate, beds under the ward's roof, the dead at the back.
    ['wash_trough', 136, 35],
    ['sick_cart', 136, 33],
    ['sick_ward', 138, 27],
    ['covered_bodies', 141, 33],
    ['graves', 150, 27],
  ],
  paths: [
    [77, 80, 84, 80.5],
    [84, 80.5, 98, 80.5],
    [84, 80.5, 87.5, 88],
    [87.5, 88, 94, 87],
    [81.5, 88, 87.5, 88],
    [86, 91, 91, 97],
    [104, 30, 101, 31.5],
    [48, 71, 60, 73],
    [60, 73, 72, 68],
    [60, 73, 71, 80],
    [103, 81, 110, 76],
    [110, 76, 111, 68],
    [92, 109, 101, 117],
    [101, 117, 106, 120],
    [134, 32, 141, 32],
    [141, 32, 142, 38],
  ],
  // [tile, how many round it]
  grass: [
    [105, 25], [110, 29], [95, 28], [107, 43], [78, 87], [94, 83], [93, 90], [86, 91], [76, 24], [70, 42], [83, 51], [100, 52], [53, 80], [67, 85], [58, 67], [69, 76], [115, 70], [106, 72], [108, 87], [107, 113], [98, 123], [109, 118], [101, 131], [145, 34],
  ], // prettier-ignore
};

// From the designer's drawing, which is what the map looks like on the screen: a big island with a boardwalk, huts and
// docks, four beaches and a palisade island, all joined by rope bridges, a pirate ship and two airships. Water is shallow
// along the beaches and deep beyond.
function islands() {
  // The layout below is drawn at the first size; S grows the islands and the sea between them. Bridges stay 3 wide.
  const S = 1.5,
    sc = v => Math.round(v * S);
  // [x, y, half width and half height on the screen]
  const isles = Object.fromEntries(
    Object.entries({
      main: [-5, -24, 25, 17],
      west: [-24, 2, 13, 11],
      mid: [-6, 8, 10, 10],
      south: [12, 1, 12, 10],
      far: [2, 30, 16, 12],
      fort: [30, -29, 10, 10],
    }).map(([k, v]) => [k, v.map(sc)])
  );
  const reach = (x, y, [ix, iy, a, b]) => Math.hypot((x - ix - (y - iy)) / a, (x - ix + (y - iy)) / b);
  const land = (x, y) =>
    Object.entries(isles).some(([k, i]) => {
      // where on the island, as a share of its half width (right) and half height (down)
      const u = (x - i[0] - (y - i[1])) / i[2],
        v = (x - i[0] + (y - i[1])) / i[3],
        blob = ([bu, bv, ru, rv]) => Math.hypot((u - bu) / ru, (v - bv) / rv) <= 1;
      return ISLANDS_COAST[k].land.some(blob) && !ISLANDS_COAST[k].sea.some(blob);
    });
  // the jetty the pirates come ashore on; their ship floats just west of it (`ships`)
  const ship = (x, y) => x >= sc(-40) && x <= sc(-39) && y >= sc(-10) && y <= sc(6);
  // The boardwalk [x0, y0, x1, y1] and the plank walks off it: to the two docks, each hut door and the rope bridges.
  // The docks are the same walks going on over the water, each ending in a wider head.
  const boards = [
    [-17, -27, 4, -22],
    [-1, -21, 1, -4],
    [-3, -5, 3, -3],
    [5, -25, 17, -23],
    [16, -27, 18, -21],
    [-10, -30, -9, -28],
    [-4, -30, -3, -28],
    [2, -30, 3, -28],
    [4, -30, 9, -28],
    [-7, -21, -5, -10],
    [-17, -21, -15, -12],
  ].map(([a, b, c, d]) => [sc(a), sc(b), sc(c + 1) - 1, sc(d + 1) - 1]); // walks that met still meet
  // short walks on to where the angled bridges come ashore on the big island
  boards.push([-25, -16, -22, -14], [3, -22, 4, -20], [23, -45, 26, -41]);
  const docks = (x, y) => boards.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  // Rope bridges run straight from one island's middle to the next, each at its own angle, and hang from shore to shore.
  const ends = {
    ship: [sc(-39.5), sc(-3)],
    east: [sc(16), sc(-29)],
    ...Object.fromEntries(Object.entries(isles).map(([k, v]) => [k, [v[0], v[1]]])),
  };
  const ropes = [
    ['ship', 'west'],
    ['west', 'main'],
    ['west', 'mid'],
    ['mid', 'main'],
    ['mid', 'south'],
    ['south', 'main'],
    ['mid', 'far'],
    ['fort', 'east'], // passes north of the east dock
  ].map(([from, to]) => {
    const [ax, ay] = ends[from].map(v => v + 0.5),
      [bx, by] = ends[to].map(v => v + 0.5),
      len = Math.hypot(bx - ax, by - ay),
      ux = (bx - ax) / len,
      uy = (by - ay) / len,
      sea = [];
    for (let t = 0; t <= len; t += 0.1) {
      const x = Math.floor(ax + ux * t),
        y = Math.floor(ay + uy * t);
      if (!land(x, y) && !ship(x, y) && !docks(x, y)) sea.push(t);
    }
    // a coast with coves can cross the line more than once: the bridge takes the widest gap
    const gaps = [];
    for (const t of sea) {
      const g = gaps[gaps.length - 1];
      if (g && t - g[1] < 0.15) g[1] = t;
      else gaps.push([t, t]);
    }
    const [first, last] = gaps.sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0];
    // then it goes on until its whole width, posts and all, stands on sand or on a walk
    const dry = t =>
      [-1.6, -0.8, 0, 0.8, 1.6].every(s => {
        const x = Math.floor(ax + ux * t - uy * s),
          y = Math.floor(ay + uy * t + ux * s);
        return land(x, y) || ship(x, y) || docks(x, y);
      });
    const ashore = (t, way) => {
      for (let d = 0; d < 9; d += 0.1) if (dry(t + way * d) && dry(t + way * (d + 0.6))) return t + way * (d + 0.6);
      throw new Error(`the bridge from ${from} to ${to} finds no footing`);
    };
    const t0 = ashore(first, -1),
      t1 = ashore(last, 1);
    return { to, ax, ay, ux, uy, t0, t1, len };
  });
  /** How far along the rope and how far off its line the middle of tile (x, y) is. */
  const onRope = (r, x, y) => {
    const px = x + 0.5 - r.ax,
      py = y + 0.5 - r.ay;
    return [px * r.ux + py * r.uy, Math.abs(px * r.uy - py * r.ux)];
  };
  const at = (dx, dy) => {
    const x = dx - sc(8),
      y = dy;
    if (y >= sc(-33) && y <= sc(-31) + 1 && [-10, -4, 2].some(h => Math.abs(x - sc(h)) <= 2)) return ['.', 0]; // huts, set there by `look`
    const boards = x > sc(4) ? 'x' : 'y',
      walk = docks(x, y),
      ground = ship(x, y) ? ['=', STEP] : !land(x, y) ? ['~', 0] : walk ? ['=', STEP] : ['.', 0]; // the walks stand a step above the sand
    for (const r of ropes) {
      const [t, off] = onRope(r, x, y);
      if (off > 1.7 || t < r.t0 - 0.3 || t > r.t1 + 0.3) continue;
      // the two ends, told from this tile
      const point = d => [r.ax + r.ux * d - x, r.ay + r.uy * d - y].map(v => Math.round(v * 100) / 100);
      const [x0, y0] = point(r.t0),
        [x1, y1] = point(r.t1);
      // an end that lies on a walk over the water keeps the walk's own boards under it
      const under = walk && ground[0] === '~' && { boards };
      return [...ground, { z: STEP, color: '#9a7448', rail: 'rope', rope: { x0, y0, x1, y1 }, ...under }];
    }
    if (walk && ground[0] === '~') return ['~', 0, { z: STEP, color: '#8a6238', rail: boards, boards }];
    return ground;
  };
  const lanes = [
    { name: 'PIRATE SHIP', planks: true, at: (dx, dy) => ship(dx - sc(8), dy) },
    {
      name: 'AIRSHIP',
      drop: true,
      at: (dx, dy) => dx - sc(8) <= 0 && land(dx - sc(8), dy) && reach(dx - sc(8), dy, isles.far) < 0.8,
    },
    {
      name: 'GREAT AIRSHIP',
      drop: true,
      at: (dx, dy) =>
        (dx - sc(8) >= sc(14) && land(dx - sc(8), dy) && reach(dx - sc(8), dy, isles.south) < 0.9) ||
        (dx - sc(8) < sc(28) && Math.abs(reach(dx - sc(8), dy, isles.fort) - 0.88) < 0.07), // between the palisade's gate and the bridge,
    },
  ];
  // the fort island's palisade: walls all round, a gate where the bridge comes in and low barricades beside it
  const palisade = [];
  for (let y = sc(-40); y <= sc(-18); y++)
    for (let x = sc(18); x <= sc(42); x++) {
      const inside = (a, b) => reach(a, b, isles.fort) <= 0.68;
      if (!inside(x, y) || (inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1))) continue;
      const west = x < sc(30),
        off = Math.abs(y - isles.fort[1]);
      const kind = west && off <= 1 ? 'gate' : west && off <= 3 ? 'barricade' : 'wall';
      palisade.push({ kind, mat: 'wood', x: x + sc(8), y });
    }
  return build(sc(112), sc(100), at, lanes, {
    name: 'The Islands',
    gathering: {
      piles: 2,
      hits: 3,
      woodPerPile: 3,
      salvageSeconds: 2,
      salvageRange: 1.6,
      wreckIron: 2,
      wreckWood: 1,
      pileSites: [
        [66, 69],
        [94, 60],
        [102, 81],
        [71, 62],
      ],
      wreckSites: [
        [85, 76],
        [110, 67],
        [52, 74],
      ],
    },
    palette: 'islands',
    fx: 'islands',
    dayTime: 60,
    biome: 'd',
    edge: ['~', 0],
    deepFrom: 3,
    start: [sc(1), sc(-24)],
    supply: [sc(5), sc(-27)],
    chests: [
      [-18, 1],
      [2, 9],
      [18, 0],
      [16, 30],
      [40, -26],
    ].map(p => p.map(sc)),
    ships: [
      { kind: 'afloat', x: sc(-42) - 2 + sc(8), y: sc(-2), z: 0, face: Math.PI / 2, partsSpeed: 3 },
      // `drop`: zombies come down from it, so each hangs over its beach
      { kind: 'small', x: 9, y: 46, z: 4.5, face: Math.PI / 2, drop: true, turnSpeed: 0.2417, partsSpeed: 8 },
      { kind: 'large', x: 36.5, y: 2, z: 6, face: Math.PI / 2, drop: true, turnSpeed: -0.2094, partsSpeed: 8 },
      { kind: 'small', x: 48.5, y: -39.5, z: 4.5, face: Math.PI / 2, drop: true, turnSpeed: 0.2618, partsSpeed: 8 },
    ],
    forts: palisade,
    look: ISLANDS_LOOK,
    braziers: [
      [0, -15.4],
      [5.4, -20],
      [-18, -3],
      [2, 6],
      [18, 3],
      [10, 27],
      [38, -26],
    ].map(p => p.map(sc)),
  });
}

// A shrine on top of two terraces. Three tide roads come out of the sea, each with its own ramps. x runs from the cliff
// behind the shrine (left) down to the water.
function basaltTideway() {
  const at = (dx, dy) => {
    const x = dx + 39,
      ay = Math.abs(dy);
    if (x < 8) return ['#', 4];
    if (x <= 20 && ay <= 9) return ['=', 3];
    if (x <= 22 && ay <= 3) return [',', 2.5]; // the front stair
    if (x >= 12 && x <= 17 && ay <= 11) return [',', 2.5]; // the side stairs
    if (x <= 31 && ay <= 24) return [',', 2];
    if (x <= 33 && (ay <= 3 || Math.abs(ay - 18) <= 3)) return ['=', 1.5]; // three ramps to the upper terrace
    if (x <= 25) return ['#', 2];
    if (x <= 43) {
      if (ay > 34) return ['#', 1];
      if (ay >= 12 && ay <= 13 && (x <= 34 || x >= 39)) return ['#', 1]; // rock ribs keep the lanes apart, with a gap
      return ['=', 1];
    }
    if (ay > 38) return WALL;
    if (x <= 45 && (ay <= 3 || Math.abs(ay - 26) <= 3)) return [',', 0.5]; // three ramps up from the shore
    if (x <= 51) return [',', 0];
    if (ay <= 2 || Math.abs(ay - 26) <= 2) return ['=', 0]; // the tide roads
    if (x > 68) return WALL;
    if (x > 56 && ((x * 7 + dy * 13) & 63) === 0) return WALL; // rocks in the sea
    return ['~', 0];
  };
  const tide = (name, y) => ({ name, at: (dx, dy) => dx >= 22 && Math.abs(dy - y) <= 2 });
  return build(78, 84, at, [tide('NORTH TIDE', -26), tide('MIDDLE TIDE', 0), tide('SOUTH TIDE', 26)], {
    name: 'The Basalt Tideway',
    palette: 'basalt-tide',
    fx: 'basalt-tide',
    dayTime: 60,
    biome: 'd',
    start: [-25, 0],
    supply: [-28, -4],
    chests: [
      [-3, -24],
      [-3, 24],
      [-1, 0],
      [9, -13],
      [9, 13],
    ],
    braziers: [
      [-21, -6],
      [-21, 6],
      [-9, -10],
      [-9, 10],
      [3, -30],
      [3, 30],
    ],
  });
}

// A sunken court inside a raised cloister, inside two bands of roots. No gap faces the next one, so there is never a
// straight line in, and the cloister is the way around once the court fills up.
function sunkenRootSanctum() {
  const at = (dx, dy) => {
    const [out, along] = bySide(dx, dy),
      a = Math.abs(along);
    const root = ['TR'[(dx * 5 + dy * 3) & 1], LEDGE];
    if (out <= 12) return ['=', 0]; // the court
    if (out === 13) return a <= 3 ? [',', STEP] : [',', LEDGE];
    if (out === 14 && a % 7 === 6) return ['#', LEDGE]; // columns along the rim
    if (out <= 19) return [',', LEDGE]; // the cloister walk
    if (out === 20) return Math.abs(a - 11) <= 2 ? [',', LEDGE] : ['#', LEDGE];
    if (out <= 24) return ['.', LEDGE];
    if (out <= 26) return a <= 2 ? ['.', LEDGE] : root;
    if (out <= 30) return ['.', LEDGE];
    if (out <= 32) return Math.abs(a - 18) <= 2 ? ['.', LEDGE] : root;
    if (out <= 38) return ['.', LEDGE];
    return ['#', LEDGE];
  };
  const lanes = SIDES.map((s, i) => ({
    name: s + ' ROOTS',
    at: (dx, dy) => {
      const [out, along, side] = bySide(dx, dy);
      return side === i && out >= 36 && out <= 38 && Math.abs(along) <= 14 && !(along & 1);
    },
  }));
  return build(84, 84, at, lanes, {
    name: 'The Sunken Root-Sanctum',
    palette: 'root-sanctum',
    fx: 'root-sanctum',
    dayTime: 60,
    biome: 'f',
    supply: [5, -5],
    chests: four(22, 0),
    braziers: [...four(9, 9), ...four(17, 0)],
  });
}

// Three round tiers. Ramps up from the outer ring sit on the four sides, those to the dais on the diagonals, so every
// way in turns a corner on the middle ring.
function astrolabeMesa() {
  const at = (dx, dy) => {
    const r = Math.hypot(dx, dy),
      [out, along, side] = bySide(dx, dy),
      a = Math.abs(along);
    if (r > 36.5) return WALL;
    if (r <= 7.5) return [r > 6 ? '=' : ',', 2];
    if (r <= 9.5 && out - a <= 3) return ['=', 1.5];
    if (r <= 20.5) return [r > 19 || Math.abs(r - 14) < 0.6 ? '=' : ',', 1];
    if (r <= 22.5 && a <= 3) return ['=', STEP];
    if (out - a <= 1 && r > 25 && r < 31) return WALL; // four spokes part the quadrants
    // each quadrant has cover of its own: broken arc, columns, a pool, open ground
    if (side === 0 && r > 27 && r < 28.6 && a >= 4 && a <= 11) return WALL;
    if (side === 1 && a % 5 === 4 && (out === 25 || out === 29)) return WALL;
    if (side === 2 && r > 25 && r < 30 && a >= 3 && a <= 13) return ['~', 0];
    return [r > 35 || Math.abs(r - 24) < 0.6 ? '=' : ',', 0];
  };
  const lanes = SIDES.map((s, i) => ({
    name: s + ' QUADRANT',
    at: (dx, dy) => {
      const [, along, side] = bySide(dx, dy),
        r = Math.hypot(dx, dy);
      return side === i && r > 33 && r <= 36 && Math.abs(along) <= 11 && !((dx + dy) & 1);
    },
  }));
  return build(84, 84, at, lanes, {
    name: 'The Astrolabe Mesa',
    palette: 'astrolabe',
    fx: 'astrolabe',
    weather: 'windy',
    dayTime: 60,
    endlessDay: true,
    biome: 's',
    supply: [3, -3],
    chests: four(27, 0),
  });
}

// Two rings of five springs, the outer ones in line with the gaps between the inner ones. Each inner spring has a crust
// shelf on one flank: a ledge over the path beside it, climbed from the spring's rim.
function ashenSprings() {
  const turn = Math.PI / 5;
  const pools = [];
  for (let k = 0; k < 5; k++) {
    pools.push({ r: 17, a: 2 * k * turn, shelf: true });
    pools.push({ r: 29, a: (2 * k + 1) * turn });
  }
  for (const p of pools) Object.assign(p, { x: Math.cos(p.a) * p.r, y: Math.sin(p.a) * p.r });
  const wrap = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const at = (dx, dy) => {
    const r = Math.hypot(dx, dy),
      ang = Math.atan2(dy, dx);
    if (r > 40.5) return WALL;
    if (r <= 7) return ['=', STEP];
    for (const p of pools) {
      const d = Math.hypot(dx - p.x, dy - p.y);
      if (d <= 5) return ['~', 0];
      if (d <= 6.5) return ['=', STEP];
      if (p.shelf && d <= 9.6 && wrap(Math.atan2(dy - p.y, dx - p.x) - p.a - Math.PI / 2) < 0.8) return ['=', LEDGE];
    }
    if (r > 28 && r < 30 && pools.some(p => p.shelf && wrap(ang - p.a) < 0.17)) return WALL; // ridges
    if (
      r > 21 &&
      r < 36 &&
      ((dx * 73 + dy * 151) & 1023) % 23 === 0 &&
      !pools.some(p => p.shelf && wrap(ang - p.a) < 0.12)
    )
      return ['I', 0]; // pale trees
    return [',', 0];
  };
  const names = ['SOUTHEAST', 'SOUTH', 'WEST', 'NORTH', 'NORTHEAST'];
  const lanes = names.map((s, k) => ({
    name: s + ' VENTS',
    at: (dx, dy) => {
      const r = Math.hypot(dx, dy);
      return r > 37.5 && r <= 40 && wrap(Math.atan2(dy, dx) - (2 * k + 1) * turn) < 0.2;
    },
  }));
  return build(86, 86, at, lanes, {
    name: 'The Ashen Springs',
    palette: 'ashen-springs',
    fx: 'ashen-springs',
    dayTime: 60,
    biome: 'a',
    supply: [3, -3],
    chests: pools.filter(p => p.shelf).map(p => [Math.round(Math.cos(p.a) * 25.6), Math.round(Math.sin(p.a) * 25.6)]),
    braziers: [
      [-4, -4],
      [4, 4],
    ],
    lights: pools.map(p => [Math.round(p.x), Math.round(p.y), '#55c8b8']),
  });
}

// Runs left to right on the screen, which is a diagonal of the tile grid: u goes right, v goes down. Two mouths, a basin
// between them with a ledge on either flank, and from each ledge a narrow cleft back into the gorge.
function mountainRavine() {
  const near = (u, v, pts, w) => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        t = Math.max(0, Math.min(1, ((u - ax) * (bx - ax) + (v - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      if (Math.hypot(u - ax - (bx - ax) * t, v - ay - (by - ay) * t) <= w) return true;
    }
    return false;
  };
  const cleft = [
    [-36, -4],
    [-31, -17],
    [-12, -21],
    [-4, -13],
  ];
  const open = (dx, dy) => {
    const u = (dx - dy) / Math.SQRT2,
      v = (dx + dy) / Math.SQRT2,
      au = Math.abs(u),
      av = Math.abs(v);
    if (au > 49) return null;
    if (au <= 18 && av <= 14.5) {
      if (av > 9 && au <= 12) return [',', LEDGE];
      if (av > 9 && au <= 14) return ['=', STEP];
      return ['=', 0];
    }
    if (av <= 6 || (au > 18 && au < 23 && av <= 14.5 - (au - 18) * 1.7)) return [',', 0];
    // the second cleft is the first one turned half around
    if (near(u, v, cleft, 2.6) || near(-u, -v, cleft, 2.6)) return [',', STEP];
    return null;
  };
  const at = (dx, dy) => {
    const o = open(dx, dy);
    if (o) return o;
    // Cliffs tower only where nothing lies behind them, or they would hide it.
    let near = 99;
    for (let k = 1; k <= 14; k++) {
      if (open(dx - k, dy - k) || open(dx - k + 1, dy - k) || open(dx - k, dy - k + 1)) return ['#', 0];
      if (near === 99 && (open(dx + k, dy + k) || open(dx + k - 1, dy + k) || open(dx + k, dy + k - 1))) near = k;
    }
    return ['#', near === 99 ? 5 : Math.min(5, 1 + near)];
  };
  const mouth = (name, s) => ({
    name,
    at: (dx, dy) => ((dx - dy) / Math.SQRT2) * s > 44 && Math.abs(dx + dy) <= 7,
  });
  return build(92, 92, at, [mouth('WEST MOUTH', -1), mouth('EAST MOUTH', 1)], {
    name: 'Mountain Ravine',
    palette: 'mountain-ravine',
    fx: 'mountain-ravine',
    dayTime: 60,
    biome: 'f',
    supply: [3, -3],
    chests: [
      [-8, -8],
      [8, 8],
      [15, -15],
      [-15, 15],
    ],
    braziers: [
      [9, -9],
      [-9, 9],
      [-5, -3],
      [5, 3],
    ],
  });
}

const MAP_SPECS = {
  islands,
  'basalt-tideway': basaltTideway,
  'sunken-root-sanctum': sunkenRootSanctum,
  'astrolabe-mesa': astrolabeMesa,
  'ashen-springs': ashenSprings,
  'mountain-ravine': mountainRavine,
};

const root = path.join(__dirname, '..');
const mapsPath = path.join(root, 'data', 'maps.json');
const data = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
delete data.maps['salt-mirror-cistern']; // replaced by the Islands
for (const [id, make] of Object.entries(MAP_SPECS)) {
  const m = (data.maps[id] = make());
  console.log(id, m.rows[0].length + 'x' + m.rows.length, m.lanes.map(l => l.name + ' ' + l.spots.length).join(', '));
}
fs.writeFileSync(mapsPath, JSON.stringify(data, null, 2) + '\n');
execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', mapsPath], { cwd: root, stdio: 'inherit' });
