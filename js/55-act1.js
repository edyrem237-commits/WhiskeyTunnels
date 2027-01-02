// Act 1 after the church meeting: the dock and mountain villages (why the village was burned, and making them able to
// protect themselves) and the venture types that gather people for that: refugees, a camp to defend, a waystation to
// repair. Names, numbers and lines: `act1`, `campaign.ventures`, `events` and `ventureTalk` in data/story.json.
const ACT1 = STORY.act1 || { villages: {} };
const SITE_IDS = Object.keys(ACT1.villages);

/** The church meeting is over, so the other villages are on the map. */
const sitesKnown = () => !!(story && story.search && story.search.over);
function act1State() {
  if (!story.act1) story.act1 = { manpower: 0, learned: [], villages: {} };
  return story.act1;
}
function villageState(kind) {
  const all = act1State().villages,
    V = all[kind] || (all[kind] = { repaired: [], guard: 0, defended: false, visits: 0 });
  // saves from when both villages had the same gate, wall and well to repair: each counts as one of the new jobs
  if (V.repaired.some(id => OLD_REPAIRS.includes(id)))
    V.repaired = V.repaired.map(id => (OLD_REPAIRS.includes(id) ? works(kind)[OLD_REPAIRS.indexOf(id)].id : id));
  const spare = V.guard - ACT1.villages[kind].guard;
  if (spare > 0) {
    V.guard -= spare;
    act1State().manpower += spare;
  }
  return V;
}
const OLD_REPAIRS = ['gate', 'wall', 'well'];
/** What has to be done in a village: the dock's boats, or the rockfalls in the mountain pass. */
const works = kind => ACT1.villages[kind].work.items;
const worked = kind => villageState(kind).repaired.length >= works(kind).length;
/** The lair stays shut until both elders have told you what they know and both villages are safe. `lairOpen`: a save that was already at its door. */
const unheard = () => SITE_IDS.filter(kind => !act1State().learned.includes(kind));
const lairShut = () => !!(story && !story.won && !story.lairOpen && (unheard().length || !SITE_IDS.every(secured)));
const lairHex = () => [...HEXES.values()].find(h => h.t === 'L');
/** Why the lair is shut, for the world map. */
const lairShutText = () => {
  if (!sitesKnown()) return 'Closed for now';
  const names = list => list.map(kind => ACT1.villages[kind].name).join(' and ');
  return unheard().length
    ? 'Closed. First hear what the elder knows: ' + names(unheard())
    : 'Closed. First make them safe: ' + names(SITE_IDS.filter(kind => !secured(kind)));
};
/** Saves from before the lair was shut: whoever had already explored up to it can still go in. */
function migrateLair() {
  if (story.lairOpen !== undefined) return;
  const lair = lairHex();
  story.lairOpen = !!lair && [lair, ...hexNeighbors(lair.id)].some(h => story.captured.includes(h.id));
}
const secured = kind => {
  const v = villageState(kind);
  return worked(kind) && v.guard >= ACT1.villages[kind].guard && v.defended;
};

// ---------- where they are on the world map ----------
let siteCache = { key: '', at: /** @type {Record<string, string>} */ ({}) };
/** { dock: hex id, mountain: hex id }, worked out from the campaign's own map, so nothing about it is saved. */
function siteHexes() {
  const key = (story.opening ? 'far|' : '') + story.map.join('|');
  if (siteCache.key === key) return siteCache.at;
  const home = HEXES.get(HOME_HEX),
    steps = new Map([[HOME_HEX, 0]]);
  for (const id of steps.keys())
    for (const h of hexNeighbors(id)) if (!steps.has(h.id)) steps.set(h.id, steps.get(id) + 1);
  const land = [...HEXES.values()].filter(h => h.t !== '~' && h.t !== 'H' && h.t !== 'L' && steps.has(h.id)),
    coast = h => hexNeighbors(h.id).length < 6 && [...HEXES.values()].some(w => w.t === '~' && touching(h, w));
  const best = (list, score) => list.reduce((a, h) => (!a || score(h) < score(a) ? h : a), null);
  // the dock: on the water, south of home, two or three hexes away
  const dock = best(
    land,
    h => (coast(h) ? 0 : 40) + (h.r > home.r ? 0 : 20) + Math.abs(steps.get(h.id) - 2) * 4 + h.c * 0.5
  );
  // the mountain village: in the first third of the map (act 1), in the mountains if any reach that far
  // campaigns with apprenticeships keep more than five hexes between the two villages, for the teachers on the road
  const road = story.opening && dock ? routeDistances(dock.id, new Set()) : null,
    close = h => (road ? Math.max(0, 7 - (road.get(h.id) || 0)) * 1000 : 0);
  const third = Math.ceil(HEX_COLS / 3),
    mountain = best(
      land.filter(h => h !== dock && steps.get(h.id) > 2),
      h => close(h) + (h.c <= third + 1 ? 0 : (h.c - third) * 10) + (h.t === 'm' ? 0 : 6) + Math.abs(h.c - third)
    );
  siteCache = { key, at: { dock: dock && dock.id, mountain: mountain && mountain.id } };
  return siteCache.at;
}
/** Two hexes share a side (water included). */
function touching(a, b) {
  const p = hexCenter(a),
    q = hexCenter(b);
  return Math.hypot(p.x - q.x, p.y - q.y) < 2;
}
/** The village on a hex once you know of it, or null. */
function siteAt(id) {
  if (!sitesKnown() || !id) return null;
  const at = siteHexes();
  return SITE_IDS.find(k => at[k] === id) || null;
}
/** A village you have been to can be gone back to. */
const revisitable = h => !!siteAt(h.id) && story.captured.includes(h.id);
/** The village's mark and name on the world map. */
function drawSiteMark(x, y, s, kind) {
  if (kind === 'dock') {
    // a jetty out over the water's edge
    hexShapes(x, y, s, '#5aa9c9', [[-0.66, 0.3, 0.66, 0.3, 0.66, 0.44, -0.66, 0.44]]);
    hexShapes(x, y, s, '#7a5a38', [[-0.14, 0.18, 0.02, 0.18, 0.02, 0.46, -0.14, 0.46]]);
  } else artPeak(ctx, x, y + s * 0.06, s * 0.8, mulberry32(7));
  artHouse(ctx, x - s * 0.27, y + s * 0.2, s * 0.4);
  artHouse(ctx, x + s * 0.25, y + s * 0.28, s * 0.34);
  ctx.font = uiText(Math.max(8, Math.round(s * 0.28)), true);
  ctx.textAlign = 'center';
  ctx.fillStyle = secured(kind) ? '#7ee07e' : '#f0ede4';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(12,10,10,.85)';
  ctx.strokeText(ACT1.villages[kind].short, x, y + s * 0.62);
  ctx.fillText(ACT1.villages[kind].short, x, y + s * 0.62);
  ctx.lineWidth = 1;
  ctx.textAlign = 'left';
}
/** The second line under the world map for a village hex. */
function siteStatus(kind) {
  const v = villageState(kind),
    C = ACT1.villages[kind];
  if (secured(kind)) return C.name + ': able to protect itself.';
  const jobs = siteJobs(kind)
    .concat('Raid ' + (v.defended ? 'fought off' : 'not yet fought off'))
    .concat(C.guard ? 'People ready to help: ' + act1State().manpower : []);
  return jobs.map(t => t[0].toUpperCase() + t.slice(1)).join('   ·   ');
}
/** How far a village's own job is: ['boats mended 1/3', 'crews 3/8'] or ['rockfalls cleared 1/3']. */
function siteJobs(kind) {
  const V = villageState(kind),
    { work, guard } = ACT1.villages[kind],
    done = work.noun + (work.kind === 'boat' ? ' mended ' : ' cleared ') + V.repaired.length + '/' + work.items.length;
  return guard ? [done, 'crews ' + V.guard + '/' + guard] : [done];
}

// ---------- the village maps ----------
/** Points on a circle round (x, y), from angle a to b in degrees (0 is east, 90 is south). */
const arcPath = (x, y, r, a, b, step = 15) => {
  const n = Math.max(1, Math.round(Math.abs(b - a) / step));
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = ((a + ((b - a) * k) / n) * Math.PI) / 180;
    return [Math.round(x + Math.cos(t) * r), Math.round(y + Math.sin(t) * r)];
  });
};
/** Whether a w x d plot at (x, y) comes within `room` tiles of a road's edge. */
function plotOnRoad(roads, x, y, w, d, room = 1) {
  return roads.some(R =>
    R.path.some(([ax, ay], k) => {
      const [bx, by] = R.path[k + 1] || [ax, ay],
        n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay))),
        r = R.width / 2 + room;
      for (let j = 0; j <= n; j++) {
        const px = ax + ((bx - ax) * j) / n,
          py = ay + ((by - ay) * j) / n;
        if (px > x - r && px < x + w + r && py > y - r && py < y + d + r) return true;
      }
      return false;
    })
  );
}
/**
 * A layout in the shape of data/village.json. Both villages stand round their church, and little else is alike. The dock is
 * a half circle of streets open to the water, its main pier running straight up to the church door, with a town wall on
 * the land side. The mountain village is a ring of cottages in a bowl of rock, with one street from the west gate past the
 * church door to the east gate. The campaign seed picks the houses and how badly each one burned.
 */
function siteLayout(kind) {
  const C = ACT1.villages[kind].layout,
    [W, H] = C.size,
    [cx, cy] = C.church, // the middle of the church
    seed = (story.seed ^ (kind === 'dock' ? 0x1d0c : 0x40c7)) | 0,
    rng = mulberry32(seed),
    dock = kind === 'dock',
    CH = PREFABS.church,
    church = {
      id: 'church',
      x: cx - CH.w / 2,
      y: cy - CH.d / 2,
      name: 'Church',
      after: 'burnt',
      burn: dock ? 0.6 : 0.35,
    },
    door = church.y + CH.d,
    street = door + 5, // the street or quayside square in front of the door
    south = cy + C.wall, // the gate you arrive at
    gap = 4,
    start = [cx, south + 6];
  const roads = [{ width: 4, path: [[cx, H - 1], [cx, street]] }]; // prettier-ignore
  const runs = [],
    towers = [],
    arches = [],
    bridges = [],
    buildings = /** @type {any[]} */ ([church]),
    props = [];
  let paved, river, rings, kinds, exits;
  if (dock) {
    const quay = C.beach + 4;
    roads.push(
      { width: 5, path: [[C.beach - 3, street], [W - 1, street]] }, // prettier-ignore
      { width: 4, path: [[quay, cy - C.wall + 6], [quay, cy + C.wall - 4]] }, // prettier-ignore
      { width: 3, path: arcPath(cx, cy, C.ring, -120, 120) }
    );
    paved = [[[cx - 12, door], [cx + 12, door], [cx + 12, door + 11], [cx - 12, door + 11]]]; // prettier-ignore
    // the wall: a half circle on the land side, from the beach round to the beach, with a gate south and one east
    const side = Math.round((Math.acos((C.beach - cx) / C.wall) * 180) / Math.PI),
      east = Math.round((Math.asin((street - cy) / C.wall) * 180) / Math.PI),
      g = Math.round((gap / C.wall) * 57.3);
    runs.push(
      arcPath(cx, cy, C.wall, -side, east - g),
      arcPath(cx, cy, C.wall, east + g, 90 - g),
      arcPath(cx, cy, C.wall, 90 + g, side)
    );
    river = { width: 6, path: [[W - 1, 8], [W - 30, 14], [cx, 7], [C.beach, 12], [C.sea - 4, 10]] }; // prettier-ignore
    // the piers: the longest is the one that leads to the church
    const walk = C.sea + 2, // the middle of the boardwalk
      pierAt = [cy - 22, cy - 8, street, cy + 30];
    pierAt.slice(0, C.piers).forEach((y, k) => {
      const main = y === street;
      bridges.push({ id: 'pier' + k, name: main ? 'Main pier' : 'Pier', from: [C.sea - (main ? 24 : 13 + (k % 2) * 4), y], to: [walk, y], width: main ? 5 : 3, mat: 'wood', land: true }); // prettier-ignore
      if (!main) buildings.push({ id: 'boathouse', x: C.beach - 3, y: y + 3, after: 'burnt', burn: 0.6 });
    });
    // the boardwalk joins them along the water's edge, with planks up the sand from every pier to the quay road and a
    // branch to each boathouse's wall (`land`: these decks also lie on the sand)
    const plank = (id, from, to, width) =>
      bridges.push({ id, name: 'Boardwalk', from, to, width, mat: 'wood', land: true });
    plank('boardwalk', [walk, pierAt[0] - 1], [walk, pierAt[C.piers - 1] + 4 + PREFABS.boathouse.d / 2], 4);
    pierAt.slice(0, C.piers).forEach((y, k) => {
      const main = y === street;
      plank('planks' + k, [walk, y], [main ? C.beach - 3 : quay - 2, y], main ? 5 : 3);
      if (!main)
        plank(
          'landing' + k,
          [walk, y + 3 + PREFABS.boathouse.d / 2],
          [C.beach - 3, y + 3 + PREFABS.boathouse.d / 2],
          2
        );
    });
    rings = [C.ring + 8, C.ring - 8];
    kinds = ['townhouse_b', 'townhouse_a', 'townhouse_b', 'cottage'];
    exits = [{ id: 'pier', name: 'Main pier', x: C.beach, y: street }];
    props.push(
      { id: 'market_stall', x: cx - 11, y: door + 7, burns: true },
      { id: 'market_stall', x: cx + 7, y: door + 7, burns: true },
      { id: 'crate_stack', x: quay + 3, y: street - 5 },
      { id: 'crate_stack', x: quay + 3, y: street + 4 }
    );
  } else {
    roads.push(
      { width: 5, path: [[0, street], [W - 1, street]] }, // prettier-ignore
      { width: 3, path: arcPath(cx, cy, C.ring, 0, 360) }
    );
    paved = [[[cx - 8, door], [cx + 8, door], [cx + 8, door + 9], [cx - 8, door + 9]]]; // prettier-ignore
    // the rock is the wall (addCrags); masonry only closes the three ways in
    const reach = C.wall - 1;
    for (const [a, b] of [[cx - 13, cx - gap], [cx + gap, cx + 13]]) runs.push([[a, south], [b, south]]); // prettier-ignore
    for (const x of [cx - reach, cx + reach])
      for (const [a, b] of [[street - 9, street - gap], [street + gap, street + 9]]) runs.push([[x, a], [x, b]]); // prettier-ignore
    river = { width: 3, path: [[W - 20, 0], [W - 12, 14], [W - 1, 22]] }; // prettier-ignore
    rings = [C.ring + 6, C.ring - 7];
    kinds = ['cottage', 'cottage', 'cottage', 'townhouse_b', 'barn'];
    exits = [
      { id: 'west', name: 'West gate', x: cx - reach + 3, y: street },
      { id: 'east', name: 'East gate', x: cx + reach - 3, y: street },
    ];
    props.push({ id: 'crate_stack', x: cx + 6, y: door + 7 });
  }
  arches.push([[cx - gap, south], [cx + gap, south]]); // prettier-ignore
  for (const run of runs) towers.push(run[0], run[run.length - 1]);
  props.push({ id: 'well', x: cx - 7, y: door + 2 });
  // houses in rings round the church, wherever a plot is free
  const free = (x, y, w, d) => {
    if (x < 3 || y < 14 || x + w > W - 3 || y + d > H - 3 || (dock && x < C.beach + 8)) return false;
    if (Math.max(...[x, x + w].flatMap(a => [y, y + d].map(b => Math.hypot(a - cx, b - cy)))) > C.wall - 2.5)
      return false;
    if (x < cx + 14 && x + w > cx - 14 && y < door + 12 && y + d > door - 2) return false; // the square stays open
    return (
      !plotOnRoad(roads, x, y, w, d) &&
      !buildings.some(b => x < b.x + PREFABS[b.id].w + 1 && x + w + 1 > b.x && y < b.y + PREFABS[b.id].d + 1 && y + d + 1 > b.y) // prettier-ignore
    );
  };
  const burns = [0.5, 0.7, 0.8, 0.9, 0.9];
  for (const r of rings)
    for (let deg = rng() * 10; deg < 360; deg += 6) {
      const id = kinds[Math.floor(rng() * kinds.length)],
        P = PREFABS[id],
        t = (deg * Math.PI) / 180,
        off = rng() * 3 - 1.5,
        x = Math.round(cx + Math.cos(t) * (r + off) - P.w / 2),
        y = Math.round(cy + Math.sin(t) * (r + off) - P.d / 2);
      if (!free(x, y, P.w, P.d)) continue;
      const ruin = rng() < 0.55;
      buildings.push(ruin ? { id, x, y, after: 'ruin' } : { id, x, y, after: 'burnt', burn: burns[Math.floor(rng() * burns.length)] }); // prettier-ignore
    }
  return {
    away: kind,
    seed,
    size: C.size,
    sea: C.sea,
    beach: C.beach,
    start,
    gate: { x: cx + 0.5, y: south + 0.5, label: 'GATE' },
    door: { x: cx, y: door + 1.5 },
    trader: { x: cx, y: door + 5 }, // wreckage keeps clear of the middle of the square
    street,
    woods: C.woods,
    river,
    roads,
    bridges,
    paved,
    fallen: [],
    walls: { ...VILLAGE.walls, runs, towers, arches, standing: [[0, 0], [0, 0]] }, // prettier-ignore
    buildings,
    props,
    fields: dock ? [0, 1].map(k => ({ x: W - 22, y: cy - 24 + k * 16, w: 16, d: 11, burns: true })) : [],
    containers: [],
    places: [
      { id: 'church', name: 'Church', x: cx, y: door + 3 },
      { id: 'gate', name: 'Gate', x: cx, y: south - 3 },
      ...exits,
    ],
  };
}
/**
 * The mountain village's ground: a bowl of rock with three ways in, snow over everything, and the strip the elder talks
 * about, west gate to east gate past the church door, where the snow has melted and will not lie.
 */
function addCrags(L) {
  const C = ACT1.villages[L.away].layout,
    [cx, cy] = C.church,
    snow = BIOME_IDS.indexOf('snow');
  for (let y = 0; y < MH; y++)
    for (let x = 0; x < MW; x++) {
      const i = y * MW + x,
        out = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) - C.wall,
        melt = Math.abs(y + 0.5 - L.street) - 3.6 - 2.6 * Math.exp(-(((x - cx) / 9) ** 2)); // widest at the church
      if (map[i] === 11) continue;
      if (melt > (villageNoise(x, y, 4, 63) - 0.5) * 1.6) {
        biome[i] = snow;
        if (map[i] === 0 || map[i] === 9) flora[i] = 0;
        // trodden snow: only the odd paving stone still shows through on the lanes
        if (map[i] === 9 && Math.abs(x - cx) > 3 && villageNoise(x, y, 5, 64) > 0.42) map[i] = 0;
      }
      if (map[i] !== 0 && map[i] !== 2 && map[i] !== 14) continue;
      const way = Math.min(Math.abs(y - L.street), y > cy ? Math.abs(x - cx) : 99);
      if (way < (out > 4 ? 6 : 8)) continue;
      // the rim is a cliff, too high to climb; behind it the slope goes on up in steps
      const rough = Math.max(-1, (villageNoise(x, y, 6, 62) - 0.5) * 6);
      if (out > rough) elev[i] = clamp(1.5 + Math.floor((out - rough) / 5) * 0.5, 1.5, 3.5);
    }
}
/** Build a village hex: the same drawing as home, after its own fire and as far cleaned up as home is. */
function buildSite(kind) {
  const L = siteLayout(kind),
    home = VILLAGE,
    V = villageState(kind),
    C = ACT1.villages[kind];
  VILLAGE = /** @type {any} */ (L);
  try {
    buildVillage(true);
  } finally {
    VILLAGE = home;
  }
  if (C.layout.snow) addCrags(L);
  story.away = kind;
  story.rules = null;
  V.visits++;
  const stand = (id, x, y) => {
    const t = freeNear(x, y, 6, residents) || { x, y };
    return placePerson(id, t.x, t.y);
  };
  // the elder at the church door, the watch in the gate you come in by, everyone else round the square
  const { x: dx, y: dy } = L.door;
  stand(C.elder, dx + 1.5, dy);
  stand(C.captain, L.gate.x + 1.5, L.gate.y - 1.5);
  [[-9, 4], [5, 3], [-3, 8]].forEach(([x, y], k) => {
    const o = C.folk[k] && stand(C.folk[k], dx + x, dy + y),
      after = o && venturePerson(o.id).talkAfter;
    // some have something else to say once the village is safe
    if (after && secured(kind)) Object.assign(o, { talk: after, talkKey: 'talkAfter' });
  }); // prettier-ignore
  // the boats lie on the sand by the piers; the rock fell across the road at both ends of the mountain village
  const [cx, cy] = C.layout.church,
    rim = C.layout.wall,
    at = {
      skiff: [L.beach - 6, cy - 12],
      ferry: [L.beach - 6, L.street + 4],
      fishing: [L.beach - 6, cy + 24],
      west: [cx - rim - 7, L.street - 3],
      east: [cx + rim + 3, L.street - 3],
      far: [cx + rim + 12, L.street - 3],
    };
  siteWorks = {};
  V.spots = works(kind).map(w => {
    const [x, y] = at[w.id],
      done = V.repaired.includes(w.id),
      id = C.work.kind === 'boat' ? (done ? 'boat' : 'boat_wreck') : done ? '' : 'rockfall';
    if (id && ensurePrefab(id)) siteWorks[w.id] = addBuilding(id, x, y);
    // stand on the village's side of it
    const [sx, sy] = C.work.kind === 'boat' ? [x + 2, y + 3] : [x < cx ? x + 4 : x - 1, y + 3];
    return { ...w, ...(freeNear(sx, sy, 6) || L.gate) };
  });
  V.places = L.places;
  // the way home waits just behind where you come in
  const back = freeNear(L.start[0], L.start[1] + 4, 6);
  story.exitBlock = back && { x: back.x, y: back.y, z: elevAt(Math.floor(back.x), Math.floor(back.y)), t: 0 };
  // orcs come for the boats once you have been away and one floats again; they come up the pass as soon as it is clear
  const due = C.work.kind === 'boat' ? V.visits > 1 && V.repaired.length > 0 : worked(kind);
  story.raid = !V.defended && due ? newRaid(kind) : null;
}
/** The boats and rocks standing on this map, by job id. */
let siteWorks = {};
/** A raid on a village: at the middle boat on the dock, or inside the mountain village's east gate. */
function newRaid(kind) {
  const V = villageState(kind),
    east = V.places.find(p => p.id === 'east'),
    { x, y } = east ? { x: east.x - 3, y: east.y } : V.spots[1];
  return { wave: 0, alive: [], x, y };
}

// ---------- talking, repairing and the watch ----------
const siteAway = () => (story && story.overworld && depth > 0 ? story.away : null);
const personNear = id => {
  const o = residents.find(p => p.id === id);
  return o && Math.hypot(o.x - ctrl.x, o.y - ctrl.y) < 1.9 ? o : null;
};
/** The nearest of the villagers with something to say. */
const folkNear = () => {
  const kind = siteAway(),
    near = kind ? ACT1.villages[kind].folk.map(personNear).filter(o => o && o.talk.length) : [];
  return near.sort((a, b) => dist(a, ctrl) - dist(b, ctrl))[0] || null;
};
const ARRIVE_RANGE = 5.5;
/** The first time you walk up to the gate, the watch stops you: who you are, and who to talk to. */
function arriveAtSite() {
  const kind = siteAway();
  if (!kind || story.raid || villageState(kind).visits > 1 || act1State().learned.includes(kind)) return;
  const o = residents.find(p => p.id === ACT1.villages[kind].captain);
  if (!o || dist(o, ctrl) > ARRIVE_RANGE) return;
  o.face = Math.atan2(ctrl.y - o.y, ctrl.x - o.x);
  storyTrigger('siteArrive', null, kind);
}
const openSpot = () => {
  const kind = siteAway();
  if (!kind) return null;
  const V = villageState(kind);
  return (V.spots || []).find(s => !V.repaired.includes(s.id) && Math.hypot(s.x - ctrl.x, s.y - ctrl.y) < 1.9) || null;
};
/** The elder: what this village knows, which depends on whether it is the first or the second you ask. */
function learn(kind) {
  const A = act1State(),
    nth = A.learned.length ? 'second' : 'first';
  if (A.learned.includes(kind)) {
    openDialogue([{ speaker: ACT1.villages[kind].elder, text: !secured(kind) ? 'You have what we know. Help us hold what we have left.' : kind === 'dock' ? 'You have what we know. And I have three boats to count again.' : 'You have what we know. And we have a road again, which I like better than knowing.' }], null); // prettier-ignore
    return;
  }
  A.learned.push(kind);
  storyTrigger(
    'siteInfo',
    () => {
      // with both villages already safe, act 1 ends once you are home (arriveHome), not in the same breath
      if (A.learned.length >= SITE_IDS.length) storyTrigger('act1Why');
    },
    kind + '_' + nth
  );
}
function organize(kind) {
  const A = act1State(),
    V = villageState(kind),
    C = ACT1.villages[kind],
    want = C.guard - V.guard,
    give = Math.min(want, A.manpower),
    say1 = text => openDialogue([{ speaker: C.captain, text }], null);
  if (C.work.kind === 'dig')
    return say1(
      worked(kind)
        ? 'They tried the pass, and they’re still lying in it. I’ll shovel round them.'
        : 'Rock came down on the road at both ends, and our food is on the far side of it. Dig it out. They’ll hear you at it, so keep something sharp within reach.'
    );
  // crews with boats still have their raid to come, and that only starts once you have been away (buildSite)
  if (!want)
    return say1(
      !worked(kind)
        ? 'Every oar has a pair of hands. Now they need something to row. The wrecks are down by the piers.'
        : V.defended
          ? 'Boats out, boats back. I count them in every night.'
          : 'Every oar has a pair of hands. They won’t come for the boats while you’re standing here. They’ll come once you’ve gone, so don’t stay away long.'
    );
  if (!give)
    return say1('I need ' + want + ' more people to crew the boats. Find refugees, camps and waystations out there.');
  openChoice(C.name, 'Send ' + give + ' of your ' + A.manpower + ' people to crew the boats?', () => {
    A.manpower -= give;
    V.guard += give;
    sfx('level_up');
    banner('CREWS ' + V.guard + ' / ' + C.guard, '#7ee07e');
    checkAct1();
  });
}
function repairSpot(spot) {
  const V = villageState(story.away);
  if (res.wood < spot.wood || res.iron < spot.iron) {
    say(ctrl, 'Needs ' + spot.wood + ' wood and ' + spot.iron + ' iron', '#8c8578', 1.8);
    sfx('ui_denied');
    return;
  }
  res.wood -= spot.wood;
  res.iron -= spot.iron;
  V.repaired.push(spot.id);
  const old = siteWorks[spot.id];
  if (old) {
    removeStructure(old);
    ensurePrefab('boat');
    siteWorks[spot.id] = addBuilding('boat', old.x, old.y);
  }
  sfx('build_remove', spot);
  banner(spot.label + ' MENDED', '#7ee07e');
  checkAct1();
}
/** Hold the interact key at a rockfall to dig it out. The first strike brings orcs; the last rock lets the rest of them up the pass. */
function updateDig(dt) {
  const kind = siteAway();
  if (!kind || ACT1.villages[kind].work.kind !== 'dig' || !keys[KB.interact]) return;
  const spot = openSpot(),
    { seconds, ambush, items } = ACT1.villages[kind].work;
  if (!spot) return;
  if (!spot.t) {
    floodHex(Math.floor(ctrl.x), Math.floor(ctrl.y));
    raidWave(spot, ambush + party.length - 1, raiderPick(kind), 1);
    banner('THEY HEARD YOU DIGGING', '#e14b4b');
  }
  spot.t = (spot.t || 0) + dt;
  if (spot.t < seconds) return;
  const V = villageState(kind);
  V.repaired.push(spot.id);
  if (siteWorks[spot.id]) removeStructure(siteWorks[spot.id]);
  delete siteWorks[spot.id];
  sfx('build_remove', spot);
  if (worked(kind) && !V.defended) story.raid = newRaid(kind);
  else banner('ROCKFALL CLEARED · ' + V.repaired.length + ' OF ' + items.length, '#7ee07e');
  checkAct1();
}
/** Beating a village's raid pays salvage once. */
function raidPay(kind) {
  const V = villageState(kind);
  if (!V.defended || V.paid) return false;
  return (V.paid = true);
}
function checkAct1() {
  const A = act1State();
  if (A.done || A.learned.length < SITE_IDS.length || !SITE_IDS.every(secured)) return;
  A.done = true;
  storyTrigger('act1Done', () => banner('ACT 1 COMPLETE · THE LAIR IS OPEN', '#f0ede4'));
}
/** F in a village hex. */
function siteInteract() {
  const kind = siteAway();
  if (!kind) return false;
  if (story.raid && ents.some(e => e.hp > 0)) {
    say(ctrl, 'Not while they are inside', '#8c8578');
    return true;
  }
  const C = ACT1.villages[kind];
  if (personNear(C.elder)) learn(kind);
  else if (personNear(C.captain)) organize(kind);
  else {
    const spot = openSpot(),
      who = spot ? null : folkNear();
    if (!spot && !who) return false;
    if (!spot) talkTo(who);
    else if (C.work.kind === 'boat') repairSpot(spot); // digging is held (updateDig)
  }
  return true;
}

// ---------- raiders: a camp or a village gate that is being attacked ----------
/** Walking steps to (x, y) from every tile near it, so raiders find their way round trees and walls. */
function marchField(x, y, reach = 40) {
  const steps = new Int16Array(MW * MH).fill(-1),
    q = [Math.floor(y) * MW + Math.floor(x)];
  steps[q[0]] = 0;
  for (let i = 0; i < q.length; i++) {
    const cx = q[i] % MW,
      cy = (q[i] / MW) | 0;
    if (steps[q[i]] >= reach) continue;
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ]) {
      const n = ny * MW + nx;
      if (nx < 1 || ny < 1 || nx >= MW - 1 || ny >= MH - 1 || steps[n] >= 0 || solid(nx, ny)) continue;
      if (Math.abs(elev[n] - elev[q[i]]) > 0.5 || collides(nx + 0.5, ny + 0.5, 0.3, elev[n])) continue;
      steps[n] = steps[q[i]] + 1;
      q.push(n);
    }
  }
  return steps;
}
/** Send the next wave from around (x, y); raiders march on that point until they meet you. */
function raidWave(at, n, pick, mult) {
  const out = [],
    field = marchField(at.x, at.y);
  for (let k = 0; k < n * 4 && out.length < n; k++) {
    const e = spawnAt(pick(), Math.floor(at.x), Math.floor(at.y), 12, 18, mult);
    if (!e) continue;
    // somewhere with no way in: try again
    if (field[Math.floor(e.y) * MW + Math.floor(e.x)] < 0) {
      ents.pop();
      continue;
    }
    e.aggro = true;
    e.march = { x: at.x, y: at.y, field };
    out.push(e);
  }
  return out;
}
/** Called by updateEnemy for a raider with nobody close: walk to what it came for. */
function foeMarch(e, dt) {
  const M = e.march;
  if (Math.hypot(M.x - e.x, M.y - e.y) < 1.6) return;
  const tx = Math.floor(e.x),
    ty = Math.floor(e.y);
  let best = M.field[ty * MW + tx],
    gx = M.x,
    gy = M.y;
  if (best < 0) best = 1e9;
  for (const [nx, ny] of [
    [tx + 1, ty],
    [tx - 1, ty],
    [tx, ty + 1],
    [tx, ty - 1],
  ]) {
    const d = M.field[ny * MW + nx];
    if (d >= 0 && d < best) {
      best = d;
      gx = nx + 0.5;
      gy = ny + 0.5;
    }
  }
  const d = Math.hypot(gx - e.x, gy - e.y) || 1,
    sp = Math.min(d, e.b.speed * 0.8 * stoneMul(e) * waterMul(e) * dt);
  e.face = Math.atan2(gy - e.y, gx - e.x);
  moveBody(e, ((gx - e.x) / d) * sp, ((gy - e.y) / d) * sp);
}
/** Draws a raider type from a village's own mix. */
function raiderPick(kind) {
  const bag = Object.entries(ACT1.villages[kind].raiders).flatMap(([type, n]) => Array(n).fill(type));
  return () => bag[ri(0, bag.length - 1)];
}
function updateRaid(dt) {
  const R = story.raid,
    kind = siteAway();
  if (!R || !kind) return;
  R.alive = R.alive.filter(e => e.hp > 0);
  if (R.alive.length) return;
  if (R.wave >= (ACT1.waves || 2)) {
    villageState(kind).defended = true;
    story.raid = null;
    banner('THE RAID IS BEATEN OFF', '#7ee07e');
    sfx('level_up');
    checkAct1();
    return;
  }
  R.wave++;
  floodHex(Math.floor(ctrl.x), Math.floor(ctrl.y));
  R.alive = raidWave(R, 2 + R.wave + party.length, raiderPick(kind), 1);
  banner('RAIDERS · WAVE ' + R.wave + ' OF ' + (ACT1.waves || 2), '#e14b4b');
}

// ---------- the venture types that gather people ----------
const GATHER = ['refugees', 'defend', 'repair'];
/** Called by setupVenture. */
function setupGather(v, V) {
  const gx = v.x,
    gy = v.y,
    stand = (id, dx, dy) => {
      const t = hexSpot(gx + dx, gy + dy, 0, 2) || [Math.floor(gx), Math.floor(gy)];
      return placePerson(id, t[0] + 0.5, t[1] + 0.5);
    },
    O = VENT()[v.type] || {},
    hp = Math.round((O.hp || 200) * V.mult);
  if (v.type === 'refugees') {
    v.folk = ['refugee_1', 'refugee_2', 'refugee_3'].map((id, k) => stand(id, k - 1, (k % 2) * 1.5));
    Object.assign(v, { hp, maxhp: hp, home: V.path[0], ambush: [0.6, 0.3], pick: V.pick, mult: V.mult });
  } else if (v.type === 'defend') {
    // quiet until you get there
    ents = ents.filter(e => Math.hypot(e.x - gx, e.y - gy) > 12);
    ensurePrefab('wagon');
    addPrefabInstance('wagon', Math.floor(gx) - 4, Math.floor(gy) - 3, 0);
    addPrefabInstance('wagon', Math.floor(gx) + 1, Math.floor(gy) + 2, 0);
    v.folk = [stand('camp_1', -1, 0), stand('camp_2', 1, 0)];
    Object.assign(v, { hp, maxhp: hp, wave: 0, waves: O.waves || 3, alive: [], pick: V.pick, mult: V.mult });
  } else {
    v.folk = [stand('wayward', 0, 0)];
    v.posts = [0, 1, 2].map(k => {
      const a = (k / 3) * Math.PI * 2,
        t = hexSpot(gx + Math.cos(a) * 5, gy + Math.sin(a) * 5, 0, 2) || [Math.floor(gx), Math.floor(gy)];
      return { x: t[0] + 0.5, y: t[1] + 0.5, z: elevAt(t[0], t[1]), t: 0, done: false, sprung: false };
    });
    Object.assign(v, { pick: V.pick, mult: V.mult });
  }
}
/** A refugee keeps near whoever you are playing. */
function followYou(o, k, dt) {
  const tx = ctrl.x - Math.cos(ctrl.face) * (1.2 + k * 0.8),
    ty = ctrl.y - Math.sin(ctrl.face) * (1.2 + k * 0.8),
    far = Math.hypot(ctrl.x - o.x, ctrl.y - o.y);
  if (far > 14) {
    const t = freeNear(ctrl.x, ctrl.y, 3);
    if (t) Object.assign(o, t);
  } else if (far > 1.6 + k * 0.6) {
    const d = Math.hypot(tx - o.x, ty - o.y) || 1,
      sp = Math.min(d, 3.4 * dt);
    o.face = Math.atan2(ty - o.y, tx - o.x);
    moveBody(o, ((tx - o.x) / d) * sp, ((ty - o.y) / d) * sp);
    o.stride += sp;
  }
  o.z = surfaceZAt(o.x, o.y);
}
/** Enemies on top of the people hurt them; true when there is nobody left to save. */
function hurtFolk(v, x, y, reach, dt) {
  let hurt = 0;
  for (const e of ents) if (e.hp > 0 && e.aggro && Math.hypot(e.x - x, e.y - y) < reach) hurt += e.b.damage * 0.25 * dt;
  v.hp -= hurt;
  return v.hp <= 0;
}
function updateGather(v, dt, near) {
  if (v.type === 'refugees') {
    if (!v.following) return;
    v.folk.forEach((o, k) => followYou(o, k, dt));
    const lead = v.folk[0],
      left = Math.hypot(lead.x - v.home.x, lead.y - v.home.y),
      whole = Math.hypot(v.x - v.home.x, v.y - v.home.y) || 1;
    if (v.folk.some(o => hurtFolk(v, o.x, o.y, 1.9, dt / v.folk.length))) return ventureDone(true);
    if (v.ambush.length && left / whole <= v.ambush[0]) {
      v.ambush.shift();
      springPack(lead.x, lead.y, 4, 5, 8);
      banner('AMBUSH', '#e14b4b');
    }
    if (left < 5) ventureDone();
  } else if (v.type === 'defend') {
    if (!v.met) return;
    if (hurtFolk(v, v.x, v.y, 2.8, dt)) return ventureDone(true);
    v.alive = v.alive.filter(e => e.hp > 0);
    if (v.alive.length) return;
    if (v.wave >= v.waves) return ventureDone();
    v.wave++;
    v.alive = raidWave(v, 2 + v.wave + party.length, v.pick, v.mult);
    banner('DEFEND · WAVE ' + v.wave + ' OF ' + v.waves, '#e14b4b');
  } else {
    for (const p of v.posts) {
      if (p.done) continue;
      const working = v.met && near(p.x, p.y, 1.9) && keys[KB.interact];
      p.t = working ? p.t + dt : 0;
      if (working && !p.sprung) {
        p.sprung = true;
        springPack(p.x, p.y, 3, 6, 9);
      }
      if (p.t >= ((VENT().repair || {}).seconds || 4)) {
        p.done = true;
        sfx('build_remove', p);
        banner('POST ' + v.posts.filter(q => q.done).length + ' OF ' + v.posts.length, '#7ee07e');
      }
    }
    if (v.posts.every(p => p.done)) ventureDone();
  }
}
/** F at the refugees; repairing is held, so the press there is only swallowed. */
function gatherInteract(v) {
  if (v.type === 'repair') return v.met && v.posts.some(p => !p.done && Math.hypot(ctrl.x - p.x, ctrl.y - p.y) < 1.9);
  if (v.type !== 'refugees' || v.following || Math.hypot(ctrl.x - v.x, ctrl.y - v.y) > 2.4) return false;
  if (ents.some(e => e.hp > 0 && Math.hypot(e.x - v.x, e.y - v.y) < 6)) {
    say(ctrl, 'Clear the camp first', '#8c8578');
    sfx('ui_denied');
    return true;
  }
  ventureTalk('meet', 'refugees', () => {
    v.following = v.met = true;
    ents.forEach(e => (e.aggro = e.aggro || Math.hypot(e.x - v.x, e.y - v.y) < 14));
  });
  return true;
}
function gatherGoal(v) {
  if (v.type === 'refugees')
    return v.following
      ? 'Refugees: walk them back to where you came in, ' + Math.max(0, Math.round((v.hp / v.maxhp) * 100)) + '%'
      : 'Refugees: find them at the end of the trail';
  if (v.type === 'defend')
    return v.wave
      ? 'Defend: wave ' + v.wave + ' of ' + v.waves + ', camp ' + Math.max(0, Math.round((v.hp / v.maxhp) * 100)) + '%'
      : 'Defend: reach the camp at the end of the trail';
  return v.met
    ? 'Waystation: hold ' + keyName(KB.interact) + ' at each post, ' + v.posts.filter(p => p.done).length + ' of 3'
    : 'Waystation: reach the keeper at the end of the trail';
}
/** What a finished venture adds to the people ready to help. */
function gatherReward(v) {
  const O = VENT()[v.type] || {};
  if (v.type === 'repair') {
    res.wood += O.wood || 0;
    res.iron += O.iron || 0;
  }
  if (!sitesKnown() || !O.manpower) return;
  act1State().manpower += O.manpower;
  texts.push({ x: ctrl.x, y: ctrl.y, z: 2.8, s: '+' + O.manpower + ' people ready to help', c: '#7ee07e', t: 4 });
}

// ---------- on screen ----------
function drawAct1() {
  if (!story || depth === 0 || !story.overworld || state !== 'play') return;
  const F = '[' + keyName(KB.interact) + '] ',
    v = story.venture,
    shown = (x, y) => seen[Math.floor(y) * MW + Math.floor(x)];
  const bar = (x, y, z, frac, color) => {
    const s = toScreenZ(x, y, z);
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 30, s.y - 62 * ZS, 60, 6);
    ctx.fillStyle = color;
    ctx.fillRect(s.x - 29, s.y - 62 * ZS + 1, 58 * clamp(frac, 0, 1), 4);
  };
  if (v && GATHER.includes(v.type) && !dialogue) {
    if (v.type === 'refugees' && !v.following && shown(v.x, v.y)) label(v.x, v.y, 66 * ZS, F + 'REFUGEES', '#7fe3ff');
    if (v.type === 'refugees' && v.following) bar(v.folk[0].x, v.folk[0].y, v.folk[0].z, v.hp / v.maxhp, '#7ee07e');
    if (v.type === 'defend' && shown(v.x, v.y)) {
      groundRing(v.x, v.y, v.z, 2.8, '#7fe3ff');
      bar(v.x, v.y, v.z + 1, v.hp / v.maxhp, '#7ee07e');
    }
    if (v.type === 'repair')
      for (const p of v.posts) {
        if (!shown(p.x, p.y)) continue;
        groundRing(p.x, p.y, p.z, 0.8, p.done ? '#7ee07e' : '#e3c26a', 0, 3);
        if (!p.done && p.t) bar(p.x, p.y, p.z, p.t / ((VENT().repair || {}).seconds || 4), '#7fe3ff');
      }
  }
  const kind = siteAway();
  if (!kind) return;
  const C = ACT1.villages[kind],
    V = villageState(kind),
    A = act1State();
  for (const s of V.spots || []) {
    const done = V.repaired.includes(s.id);
    groundRing(s.x, s.y, elevAt(Math.floor(s.x), Math.floor(s.y)), 0.9, done ? '#7ee07e' : '#e3c26a', 0, 3);
    if (!done && !dialogue && Math.hypot(s.x - ctrl.x, s.y - ctrl.y) < 8)
      label(
        s.x,
        s.y,
        40 * ZS,
        C.work.kind === 'dig'
          ? 'HOLD ' + F + s.label
          : 'MEND ' + s.label + ': ' + s.wood + ' WOOD, ' + s.iron + ' IRON',
        '#e3c26a'
      );
    if (!done && s.t) bar(s.x, s.y, elevAt(Math.floor(s.x), Math.floor(s.y)), s.t / C.work.seconds, '#7fe3ff');
  }
  if (!dialogue)
    for (const [id, tag] of [
      [C.elder, A.learned.includes(kind) ? 'ELDER' : 'ASK THE ELDER'],
      [C.captain, 'THE WATCH'],
    ]) {
      const o = residents.find(p => p.id === id);
      // the key only shows once it would do something
      if (o) label(o.x, o.y, 66 * ZS + 10, (personNear(id) ? F : '') + tag, '#7fe3ff');
    }
  const who = dialogue || story.raid || openSpot() ? null : folkNear();
  if (who) label(who.x, who.y, 66 * ZS + 10, F + who.name.toUpperCase(), '#7fe3ff');
  const text = story.raid
    ? C.name + (C.work.kind === 'boat' ? ': beat off the raiders at the boats' : ': hold the pass')
    : secured(kind)
      ? C.name + ' can protect itself'
      : C.name + ': ' + siteJobs(kind).join(', ');
  ctx.font = uiText(13, true);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(12,10,10,.72)';
  const w = ctx.measureText(text).width + 24;
  ctx.fillRect(VW / 2 - w / 2, 40, w, 24);
  ctx.fillStyle = UI.paper;
  ctx.fillText(text, VW / 2, 57);
  ctx.textAlign = 'left';
}
