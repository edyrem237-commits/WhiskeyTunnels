// Act 1 after the church meeting: the dock and mountain villages (why the village was burned, and making them able to
// protect themselves) and the venture types that gather people for that: refugees, a camp to defend, a waystation to
// repair. Names, numbers and lines: `act1`, `campaign.ventures`, `events` and `ventureTalk` in data/story.json.
const ACT1 = STORY.act1 || { villages: {}, repairs: [] };
const SITE_IDS = Object.keys(ACT1.villages);

/** The church meeting is over, so the other villages are on the map. */
const sitesKnown = () => !!(story && story.search && story.search.over);
function act1State() {
  if (!story.act1) story.act1 = { manpower: 0, learned: [], villages: {} };
  return story.act1;
}
function villageState(kind) {
  const V = act1State().villages;
  return V[kind] || (V[kind] = { repaired: [], guard: 0, defended: false, visits: 0 });
}
/** The lair stays shut until both elders have told you what they know. `lairOpen`: a save that was already at its door. */
const unheard = () => SITE_IDS.filter(kind => !act1State().learned.includes(kind));
const lairShut = () => !!(story && !story.won && !story.lairOpen && unheard().length);
const lairHex = () => [...HEXES.values()].find(h => h.t === 'L');
/** Why the lair is shut, for the world map. */
const lairShutText = () =>
  sitesKnown()
    ? 'Closed. First hear what the elder knows: ' +
      unheard()
        .map(kind => ACT1.villages[kind].name)
        .join(' and ')
    : 'Closed for now';
/** Saves from before the lair was shut: whoever had already explored up to it can still go in. */
function migrateLair() {
  if (story.lairOpen !== undefined) return;
  const lair = lairHex();
  story.lairOpen = !!lair && [lair, ...hexNeighbors(lair.id)].some(h => story.captured.includes(h.id));
}
const secured = kind => {
  const v = villageState(kind);
  return v.repaired.length >= ACT1.repairs.length && v.guard >= ACT1.villages[kind].guard && v.defended;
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
  return (
    'Repairs ' +
    v.repaired.length +
    '/' +
    ACT1.repairs.length +
    '   ·   Watch ' +
    v.guard +
    '/' +
    C.guard +
    '   ·   Raid ' +
    (v.defended ? 'fought off' : 'not yet fought off') +
    '   ·   People ready to help: ' +
    act1State().manpower
  );
}

// ---------- the village maps ----------
/**
 * A layout in the shape of data/village.json, made from the campaign seed: a walled town with a street grid, houses
 * burnt and ruined like home, and either a harbour with piers (dock) or rock and snow around it (mountain).
 */
function siteLayout(kind) {
  const C = ACT1.villages[kind].layout,
    [W, H] = C.size,
    [x0, y0, x1, y1] = C.walls,
    seed = (story.seed ^ (kind === 'dock' ? 0x1d0c : 0x40c7)) | 0,
    rng = mulberry32(seed),
    mx = Math.round((x0 + x1) / 2),
    my = Math.round((y0 + y1) / 2),
    cut = 10,
    gap = 5;
  const roads = [
    { width: 5, path: [[mx, H - 1], [mx, y0 - 1]] }, // prettier-ignore
    { width: 4, path: [[C.piers ? C.beach - 4 : x0 - 20, my], [W - 1, my]] }, // prettier-ignore
  ];
  const across = [y0 + 30, y1 - 30],
    down = [x0 + 34, x1 - 34];
  for (const y of across) roads.push({ width: 3, path: [[x0 + 6, y], [x1 - 6, y]] }); // prettier-ignore
  for (const x of down) roads.push({ width: 3, path: [[x, y0 + 6], [x, y1 - 6]] }); // prettier-ignore
  const square = [
    [mx - 11, my - 8],
    [mx + 11, my - 8],
    [mx + 11, my + 8],
    [mx - 11, my + 8],
  ];
  // houses: a jittered grid inside the walls, then keep a seeded share of the free plots
  const onRoad = (x, y, w, d) =>
    roads.some(R => {
      const [[ax, ay], [bx, by]] = R.path,
        r = R.width / 2 + 1;
      return x < Math.max(ax, bx) + r && x + w > Math.min(ax, bx) - r && y < Math.max(ay, by) + r && y + d > Math.min(ay, by) - r; // prettier-ignore
    }) ||
    (x < mx + 13 && x + w > mx - 13 && y < my + 10 && y + d > my - 10);
  const kinds = ['townhouse_b', 'cottage', 'townhouse_a', 'townhouse_b', 'cottage', 'townhouse_a', 'barn'];
  const plots = [];
  for (let gy = y0 + 4; gy < y1 - 8; gy += 9)
    for (let gx = x0 + 4; gx < x1 - 9; gx += 8) {
      const id = kinds[Math.floor(rng() * kinds.length)],
        P = PREFABS[id],
        x = gx + Math.floor(rng() * 2),
        y = gy + Math.floor(rng() * 2);
      // the corners are cut at 45 degrees
      const corner = Math.min(x - x0, x1 - x - P.w) + Math.min(y - y0, y1 - y - P.d) < cut + 2;
      if (!corner && x + P.w < x1 - 2 && y + P.d < y1 - 2 && !onRoad(x, y, P.w, P.d)) plots.push({ id, x, y });
    }
  while (plots.length > C.houses) plots.splice(Math.floor(rng() * plots.length), 1);
  const burns = [0.5, 0.7, 0.8, 0.9, 0.9];
  const buildings = plots.map(b =>
    rng() < 0.66 ? { ...b, after: 'ruin' } : { ...b, after: 'burnt', burn: burns[Math.floor(rng() * burns.length)] }
  );
  if (C.piers)
    for (let k = 0; k < C.piers; k++)
      buildings.push({ id: 'boathouse', x: C.beach - 2, y: y0 + 8 + k * 24 + (k > 2 ? 14 : 0), after: 'burnt', burn: 0.6 }); // prettier-ignore
  const bridges = [];
  for (let k = 0; k < C.piers; k++) {
    const y = y0 + 16 + k * 24 + (k > 2 ? 14 : 0);
    bridges.push({ id: 'pier' + k, from: [C.sea - 24 - (k % 2) * 8, y], to: [C.beach, y], width: 4, mat: 'wood' });
  }
  const runs = [
    [[mx + gap, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, my - gap]], // prettier-ignore
    [[x1, my + gap], [x1, y1 - cut], [x1 - cut, y1], [mx + gap, y1]], // prettier-ignore
    [[mx - gap, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, my + gap]], // prettier-ignore
    [[x0, my - gap], [x0, y0 + cut], [x0 + cut, y0], [mx - gap, y0]], // prettier-ignore
  ];
  const arches = [
    [[mx - gap, y1], [mx + gap, y1]], // prettier-ignore
    [[mx - gap, y0], [mx + gap, y0]], // prettier-ignore
  ];
  const towers = [
    [mx - gap, y1],
    [mx + gap, y1],
    [mx - gap, y0],
    [mx + gap, y0], // prettier-ignore
    [x0, y0 + cut],
    [x0 + cut, y0],
    [x1, y0 + cut],
    [x1 - cut, y0], // prettier-ignore
    [x0, y1 - cut],
    [x0 + cut, y1],
    [x1, y1 - cut],
    [x1 - cut, y1], // prettier-ignore
  ];
  const H0 = VILLAGE.walls;
  const start = [mx, Math.min(H - 8, y1 + 14)];
  return {
    away: kind,
    seed,
    size: C.size,
    sea: C.sea,
    beach: C.beach,
    start,
    gate: { x: mx + 0.5, y: y1 + 0.5, label: 'GATE' },
    trader: { x: mx, y: my },
    river: C.piers
      ? { width: 8, path: [[W - 1, 24], [W - 90, 40], [mx, 36], [x0 - 10, 46], [30, 40]] } // prettier-ignore
      : { width: 4, path: [[W - 40, 0], [W - 56, y0], [W - 48, my + 20], [W - 62, H - 1]] }, // prettier-ignore
    roads,
    bridges,
    paved: [square],
    fallen: [],
    walls: { ...H0, runs, towers, arches, standing: [[0, 0], [0, 0]] }, // prettier-ignore
    buildings,
    props: [
      { id: 'well', x: mx - 6, y: my - 6 },
      { id: 'market_stall', x: mx + 4, y: my - 6, burns: true },
      { id: 'market_stall', x: mx + 4, y: my + 3, burns: true },
    ],
    fields: [0, 1, 2].map(k => ({ x: x1 + 8, y: y0 + 12 + k * 18, w: 20, d: 13, burns: true })),
    containers: [],
  };
}
/** Rock and snow around the mountain village, clear of the walls, roads and water. */
function addCrags(L) {
  const [x0, y0, x1, y1] = ACT1.villages[L.away].layout.walls,
    snow = BIOME_IDS.indexOf('snow');
  for (let y = 1; y < MH - 1; y++)
    for (let x = 1; x < MW - 1; x++) {
      const i = y * MW + x,
        out = Math.max(x0 - x, x - x1, y0 - y, y - y1);
      if (out < 6 || map[i] === 9 || map[i] === 11 || decks.get(i)) continue;
      if (villageNoise(x, y, 22, 61) > 0.5) biome[i] = snow;
      if (map[i] === 0 && out > 14 && Math.abs(x - L.start[0]) > 8 && villageNoise(x, y, 7, 62) > 0.73) {
        map[i] = 1;
        flora[i] = 0;
      }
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
  const [mx, my] = L.trader.x !== undefined ? [L.trader.x, L.trader.y] : L.start;
  const stand = (id, x, y) => {
    const t = freeNear(x, y, 6) || { x, y };
    return placePerson(id, t.x, t.y);
  };
  stand(C.elder, mx, my - 2);
  stand(C.captain, mx + 3, L.gate.y - 6);
  C.folk.forEach((id, k) => stand(id, mx - 7 + k * 7, my + 4 + (k % 2) * 3));
  const [x0, y0] = C.layout.walls;
  const spots = { gate: [mx - 4, L.gate.y - 3], wall: [x0 + 12, y0 + 12], well: [mx - 5, my - 3] };
  V.spots = ACT1.repairs.map(r => ({ ...r, ...(freeNear(spots[r.id][0], spots[r.id][1], 8) || L.gate) }));
  // the way home waits just behind where you come in
  const back = freeNear(L.start[0], L.start[1] + 4, 6);
  story.exitBlock = back && { x: back.x, y: back.y, z: elevAt(Math.floor(back.x), Math.floor(back.y)), t: 0 };
  // from the second visit on, raiders are at the gate until they have been beaten once
  story.raid = !V.defended && V.visits > 1 ? { wave: 0, alive: [], x: L.gate.x, y: L.gate.y - 8 } : null;
}

// ---------- talking, repairing and the watch ----------
const siteAway = () => (story && story.overworld && depth > 0 ? story.away : null);
const personNear = id => {
  const o = residents.find(p => p.id === id);
  return o && Math.hypot(o.x - ctrl.x, o.y - ctrl.y) < 1.9 ? o : null;
};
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
    openDialogue([{ speaker: ACT1.villages[kind].elder, text: secured(kind) ? 'You have what we know, and we have a gate that shuts.' : 'You have what we know. Help us hold what we have left.' }], null); // prettier-ignore
    return;
  }
  A.learned.push(kind);
  storyTrigger(
    'siteInfo',
    () => {
      if (A.learned.length >= SITE_IDS.length)
        storyTrigger('act1Why', () => {
          // with both villages already safe, act 1 ends once you are home (arriveHome), not in the same breath
          banner('THE LAIR IS OPEN ON THE WORLD MAP', '#f0ede4');
        });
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
  // a full watch still has its raid to come, and that only starts once you have been away (buildSite)
  if (!want)
    return say1(
      V.defended
        ? 'The watch is full. Nobody sleeps through a bell now.'
        : 'The watch is full. They won’t try the gate while you’re standing in it. They’ll come once you’ve gone, so don’t stay away long.'
    );
  if (!give) return say1('I need ' + want + ' more people. Find refugees, camps and waystations out there.');
  openChoice(C.name, 'Send ' + give + ' of your ' + A.manpower + ' people to the watch?', () => {
    A.manpower -= give;
    V.guard += give;
    sfx('level_up');
    banner('WATCH ' + V.guard + ' / ' + C.guard, '#7ee07e');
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
  sfx('build_remove', spot);
  banner(spot.label + ' REPAIRED', '#7ee07e');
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
  storyTrigger('act1Done', () => banner('ACT 1 COMPLETE', '#f0ede4'));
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
    const spot = openSpot();
    if (!spot) return false;
    repairSpot(spot);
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
    sp = Math.min(d, e.b.speed * 0.8 * waterMul(e) * dt);
  e.face = Math.atan2(gy - e.y, gx - e.x);
  moveBody(e, ((gx - e.x) / d) * sp, ((gy - e.y) / d) * sp);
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
  const bag = [];
  for (const [type, n] of Object.entries(ACT1.villages[kind].raiders)) for (let k = 0; k < n; k++) bag.push(type);
  floodHex(Math.floor(ctrl.x), Math.floor(ctrl.y));
  R.alive = raidWave(R, 2 + R.wave + party.length, () => bag[ri(0, bag.length - 1)], 1);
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
      label(s.x, s.y, 40 * ZS, 'REPAIR ' + s.label + ': ' + s.wood + ' WOOD, ' + s.iron + ' IRON', '#e3c26a');
  }
  if (!dialogue)
    for (const [id, tag] of [
      [C.elder, A.learned.includes(kind) ? 'ELDER' : F + 'ASK THE ELDER'],
      [C.captain, V.guard < C.guard ? F + 'THE WATCH' : 'THE WATCH'],
    ]) {
      const o = residents.find(p => p.id === id);
      if (o) label(o.x, o.y, 66 * ZS + 10, tag, '#7fe3ff');
    }
  const text = story.raid
    ? C.name + ': beat off the raiders at the gate'
    : secured(kind)
      ? C.name + ' can protect itself'
      : C.name + ': repairs ' + V.repaired.length + '/' + ACT1.repairs.length + ', watch ' + V.guard + '/' + C.guard;
  ctx.font = uiText(13, true);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(12,10,10,.72)';
  const w = ctx.measureText(text).width + 24;
  ctx.fillRect(VW / 2 - w / 2, 40, w, 24);
  ctx.fillStyle = UI.paper;
  ctx.fillText(text, VW / 2, 57);
  ctx.textAlign = 'left';
}
