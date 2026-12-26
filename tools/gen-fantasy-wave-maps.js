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
      const lane = '#~TRI'.includes(ch) ? -1 : lanes.findIndex(l => l.at(x - cx, y - cy));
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
  const land = (x, y) => Object.values(isles).some(i => reach(x, y, i) <= 1);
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
  const docks = (x, y) => boards.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  // Rope bridges run straight from one island's middle to the next, each at its own angle, and hang from shore to shore.
  const ends = {
    ship: [sc(-39.5), sc(-3)],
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
    ['fort', 'main'],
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
      if (!land(x, y) && !ship(x, y)) sea.push(t);
    }
    const t0 = sea[0] - 0.1,
      t1 = sea[sea.length - 1] + 0.1;
    return { to, ax, ay, ux, uy, t0, t1, len };
  });
  /** How far along the rope and how far off its line the middle of tile (x, y) is. */
  const onRope = (r, x, y) => {
    const px = x + 0.5 - r.ax,
      py = y + 0.5 - r.ay;
    return [px * r.ux + py * r.uy, Math.abs(px * r.uy - py * r.ux)];
  };
  // on the big island a plank walk carries each bridge's line in to the boardwalk
  const landing = (x, y) =>
    ropes.some(r => {
      if (r.to !== 'main') return false;
      const [t, off] = onRope(r, x, y);
      return off <= 1.2 && t > r.t1 - 1 && t < r.len;
    });
  const at = (dx, dy) => {
    const x = dx - sc(8),
      y = dy;
    if (ship(x, y)) return ['=', LEDGE];
    if (y >= sc(-33) && y <= sc(-31) + 1 && [-10, -4, 2].some(h => Math.abs(x - sc(h)) <= 2)) return ['#', STEP]; // huts
    if (land(x, y)) return docks(x, y) || landing(x, y) ? ['=', LEDGE] : ['.', STEP];
    for (const r of ropes) {
      const [t, off] = onRope(r, x, y);
      if (off > 1.7 || t < r.t0 - 0.8 || t > r.t1 + 0.8) continue;
      // the two shore points, told from this tile
      const point = d => [r.ax + r.ux * d - x, r.ay + r.uy * d - y].map(v => Math.round(v * 100) / 100);
      const [x0, y0] = point(r.t0),
        [x1, y1] = point(r.t1);
      return ['~', 0, { z: STEP, color: '#9a7448', rail: 'rope', rope: { x0, y0, x1, y1 } }];
    }
    if (docks(x, y))
      return ['~', 0, { z: LEDGE, color: '#8a6238', rail: x > sc(4) ? 'x' : 'y', boards: x > sc(4) ? 'x' : 'y' }];
    return ['~', 0];
  };
  const lanes = [
    { name: 'PIRATE SHIP', planks: true, at: (dx, dy) => ship(dx - sc(8), dy) },
    { name: 'AIRSHIP', drop: 7, at: (dx, dy) => dx - sc(8) <= 0 && reach(dx - sc(8), dy, isles.far) < 0.8 },
    {
      name: 'GREAT AIRSHIP',
      drop: 9,
      at: (dx, dy) =>
        (dx - sc(8) >= sc(14) && reach(dx - sc(8), dy, isles.south) < 0.9) ||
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
      [37, -29],
    ].map(p => p.map(sc)),
    ships: [
      { kind: 'afloat', x: sc(-42) - 2 + sc(8), y: sc(-2), z: 0, face: Math.PI / 2 },
      { kind: 'small', x: sc(-9), y: sc(20), z: 8 },
      { kind: 'large', x: sc(36), y: sc(15), z: 10 },
    ],
    forts: palisade,
    // the quarantine station: [kind, x, y] in map tiles, along the walks' edges so the middle stays clear
    dressing: [
      // arrival: the docks, then the register and the gate that newcomers passed
      ...[
        [120.4, 35.4],
        [124.6, 35.4],
        [124.6, 41.6],
        [91.4, 69.6],
        [100.6, 69.6],
      ].map(p => ['post', ...p]),
      ['crane', 121.4, 36.6],
      ['crates', 123.4, 40.6],
      ['crates', 98.6, 69],
      ['gate', 107.4, 39.2],
      ['gate', 107.4, 42.8],
      ['desk', 104.5, 38],
      ['desk', 94.6, 56],
      // the doctor's post
      ['flag', 88.4, 32.4],
      ['flag', 108, 38.6],
      ['flag', 93.8, 57.4],
      ['wash', 95.5, 35.5],
      ...[
        [74, 35.3],
        [86, 43.7],
        [97, 35.3],
        [101, 43.7],
        [89.3, 52],
      ].map(p => ['lantern', ...p]),
      // what is left of the airship waystation
      ['mast', 68, 49],
      ['winch', 69.5, 46],
      ['casks', 68.4, 53.5],
      // signs that it went wrong
      ['barricade', 79, 35.7],
      ['barricade', 79, 43.3],
      ['luggage', 81, 43.4],
      ['luggage', 99.4, 35.4],
      ['luggage', 89.4, 49],
      ['cutRope', 69.4, 58.4],
      ['body', 78, 51.5],
      ['body', 78.4, 52.9],
      ['body', 80.2, 52.2],
    ],
    braziers: [
      [-3, -21],
      [11, -20],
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
