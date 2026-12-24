// Building interiors (`interiors` in data/village.json). An interior is a small map of its own: the world outside is put
// aside whole and put back as it was on the way out, so nothing out there is rebuilt or rerolled. Each interior has a
// version from before the fire, a ruined one and a repaired one (still scarred); which one you walk into follows the
// fire and the rebuilding (js/33-rebuild.js). Edit mode can look into any of them from anywhere (js/35-editmode.js).
// An interior may lead on to another by its `stairs` (the manor's two floors), and a version it has not got can't be
// walked into (the manor opens only after the fire).
// Also here: the survivors going inside while it rains.
const INTERIORS = VILLAGE.interiors || {};
/** The interior on screen, or null outdoors. `world` puts the outdoors back; `guests` are [outdoors, indoors] pairs. */
let interior = /** @type {null | { id: string, version: string, preview: boolean, world: () => void, guests: any[][], waiting: () => any[] }} */ (null); // prettier-ignore

/** The version of I that can be walked into now, or '' when it has none. */
const interiorVersion = I => {
  const v = !story || !story.burned ? 'before' : hasBuilt(I.building) ? 'repaired' : 'ruined';
  return I.versions[v] ? v : '';
};
const VERSION_NAMES = { before: 'Before the fire', ruined: 'Ruined', repaired: 'Repaired' };

/** Put the current world aside. Returns a function that puts it back. */
function holdWorld() {
  const w = { MW, MH, map, biome, flora, elev, decks, worldPrefabs, prefabSolidCells, structures, seen, vis, sense },
    more = { visFade, nextE, nextP, hashHead, fortCells, forts, treeHp, saplings, fireTiles, wetTiles, waterfalls },
    rest = {
      traps,
      puddles,
      dungeonStairs,
      dungeonDecor,
      dungeonRooms,
      dungeonPal,
      ents,
      projs,
      fx,
      zones,
      texts,
      props,
    },
    last = { pickups, gate, residents, camX, camY },
    bodies = party.map(m => [m, { x: m.x, y: m.y, z: m.z, face: m.face, vx: m.vx, vy: m.vy, vz: m.vz }]),
    outside = story && { gate: story.gate, ruins: story.ruins };
  return madeBy(worldBack, w, more, rest, last, bodies, outside);
}
function worldBack(w, more, rest, last, bodies, outside) {
  return () => {
    ({ MW, MH, map, biome, flora, elev, decks, worldPrefabs, prefabSolidCells, structures, seen, vis, sense } = w);
    ({ visFade, nextE, nextP, hashHead, fortCells, forts, treeHp, saplings, fireTiles, wetTiles, waterfalls } = more);
    ({ traps, puddles, dungeonStairs, dungeonDecor, dungeonRooms, dungeonPal, ents, projs, fx, zones, texts, props } =
      rest);
    ({ pickups, gate, residents, camX, camY } = last);
    for (const [m, was] of bodies) Object.assign(m, was);
    // someone who joined in here steps out beside you, and no longer stands about
    for (const m of party) if (!bodies.some(b => b[0] === m)) Object.assign(m, { x: ctrl.x, y: ctrl.y, z: ctrl.z });
    residents = residents.filter(o => !party.some(m => m.storyId === o.id));
    if (story) Object.assign(story, outside);
    resetFlow();
    fogSnap = true;
    computeVis();
  };
}
const guestsWaiting = guests => () => guests;
/** Walk into (or look into) one version of an interior. `at` puts the party somewhere else than its start. */
function enterInterior(id, version = '', preview = false, at = null) {
  const I = INTERIORS[id];
  const v = I && (version || interiorVersion(I)),
    V = v && I.versions[v];
  if (!V) return false;
  leaveInterior();
  const guests = preview ? [] : residents.filter(o => gathers(o, id) || sheltersIn(o, id)),
    world = holdWorld(),
    [W, H] = I.size,
    [fx0, fy0, fw, fd] = I.floor,
    dice = rnd;
  rnd = seededDice(7); // the same room every time, and the run's own dice are left alone
  newMap(W, H, 1);
  for (let y = fy0; y < fy0 + fd; y++) for (let x = fx0; x < fx0 + fw; x++) map[y * W + x] = 3;
  for (const [x, y, w, d, tile] of (I.paint || []).concat(V.paint || []))
    for (let ty = y; ty < y + d; ty++) for (let tx = x; tx < x + w; tx++) map[ty * W + tx] = tile;
  const [dx, dy, dw] = I.exit || [0, 0, 0]; // an upper floor has no way out but its stairs
  for (let x = dx; x < dx + dw; x++) map[dy * W + x] = 3;
  ents = [];
  projs = [];
  fx = [];
  zones = [];
  texts = [];
  props = [];
  pickups = [];
  residents = [];
  gate = null;
  if (story) Object.assign(story, { gate: null, ruins: [] });
  for (const [prefab, x, y, rot, state] of I.pieces.concat(V.pieces)) {
    ensurePrefab(prefab);
    if (state) addBuilding(prefab, x, y, rot || 0, { state, burn: V.burn });
    else addPrefabInstance(prefab, x, y, rot || 0);
  }
  rnd = dice;
  // looking in shows the whole room with the party in the middle of it; walking in starts at the door
  const [sx, sy] = preview ? I.middle : at || I.start;
  seen.fill(0);
  placeParty(sx, sy);
  camX = ctrl.x;
  camY = ctrl.y;
  interior = { id, version: v, preview, world, guests: [], waiting: madeBy(guestsWaiting, guests) };
  fogSnap = true;
  computeVis();
  if (preview) {
    seen.fill(1);
    vis.fill(1);
    visFade.fill(1);
    fogSnap = false;
    bannerT = 0;
  } else banner(I.name.toUpperCase(), v === 'ruined' ? '#e14b4b' : '#f0ede4');
  if (raining() || guests.some(o => gathers(o, id))) welcome(guests);
  return true;
}
function leaveInterior() {
  if (!interior) return;
  const back = interior.world;
  for (const [from, guest] of interior.guests) from.said = guest.said;
  interior = null;
  back();
}
/** Walk in or out. A party that walked in is standing inside, so nothing else there needs saving. */
function useDoor(id) {
  if (id) enterInterior(id);
  else leaveInterior();
  sfx('ui_click');
}

/** The interior whose front door m stands at, or ''. */
function doorAt(m) {
  if (!story || depth !== 0 || interior || !m) return '';
  for (const [id, I] of Object.entries(INTERIORS)) {
    const b = (VILLAGE.buildings || []).find(q => q.id === I.building);
    if (b && interiorVersion(I) && Math.hypot(m.x - b.x - I.door[0], m.y - b.y - I.door[1]) < I.reach) return id;
  }
  return '';
}
const atExit = m => {
  const E = interior && INTERIORS[interior.id].exit;
  if (!E || !m) return false;
  const [x, y, w] = E;
  return m.y > y - 1.2 && m.x > x - 0.3 && m.x < x + w + 0.3;
};
/** The stairs m stands at, indoors. */
const stairsAt = m =>
  (interior &&
    m &&
    (INTERIORS[interior.id].stairs || []).find(s => Math.hypot(m.x - s.at[0], m.y - s.at[1]) < s.reach)) ||
  null;
/** F at a door or on the stairs, either side of it. True when it did something. */
function interiorInteract() {
  if (interior) {
    const who = nearResident(ctrl);
    const up = stairsAt(ctrl);
    if (atExit(ctrl)) useDoor('');
    else if (up && !who) {
      enterInterior(up.to, interior.version, interior.preview, up.start);
      sfx('step_wood');
    } else if (who && !searchTalk(who)) talkTo(who);
    return true; // nothing outdoors is in reach from in here
  }
  const id = doorAt(ctrl);
  if (id) useDoor(id);
  return !!id;
}
function drawInteriorPrompts() {
  if (dialogue || state !== 'play') return;
  const F = '[' + keyName(KB.interact) + '] ';
  if (interior) {
    const E = INTERIORS[interior.id].exit,
      up = stairsAt(ctrl);
    if (atExit(ctrl)) label(E[0] + E[2] / 2, E[1] + 0.5, 60 * ZS, F + 'LEAVE', '#7fe3ff');
    else if (up && !nearResident(ctrl)) label(ctrl.x, ctrl.y, 74 * ZS, F + up.label, '#7fe3ff');
    return;
  }
  const id = doorAt(ctrl);
  if (id && !nearResident(ctrl)) label(ctrl.x, ctrl.y, 74 * ZS, F + 'ENTER THE ' + INTERIORS[id].name.toUpperCase(), '#7fe3ff'); // prettier-ignore
}

// ---------- out of the rain ----------
const raining = () => weather.type === 'rainy' || weather.type === 'thunder';
/** The building people without a house sleep in: the manor once they have moved there and it can be walked into. */
const shelterId = () => (story && story.search && INTERIORS.manor ? 'manor' : 'church');
const fromTheFire = o => o.group === 'survivors' || o.group === 'found';
/** Who goes indoors when it rains: survivors with no rebuilt house yet. `id` asks about one building. */
const sheltersIn = (o, id = shelterId()) =>
  !!(story && story.burned && fromTheFire(o) && !o.home && id === shelterId());
/** Everyone waits in the church while the meeting is still to be called. */
const gathers = (o, id) => id === 'church' && searching() && fromTheFire(o);
const SHELTER_WALK = 20; // seconds before someone whose way is blocked is simply inside
/** Survivors who came in while you are in the church stand around it. */
function welcome(list) {
  const spots = INTERIORS[interior.id].shelter || SEARCH.shelter;
  for (const from of list) {
    if (interior.guests.some(g => g[0] === from)) continue;
    const [x, y] = spots[interior.guests.length % spots.length],
      t = freeNear(x + 0.5, y + 0.5, 3, residents);
    if (!t) continue;
    const guest = { ...from, ...t, z: 0, routine: null, indoors: false };
    interior.guests.push([from, guest]);
    residents.push(guest);
  }
}
/** Outdoors, one resident's way to the church door and back. True while the rain decides what they do. */
function shelterResident(o, dt, active) {
  if (interior || !sheltersIn(o) || !INTERIORS[shelterId()]) return false; // once in, they stand where they are
  const I = INTERIORS[shelterId()],
    B = (VILLAGE.buildings || []).find(q => q.id === I.building),
    door = { x: B.x + I.door[0], y: B.y + I.door[1] + 0.4 };
  if (!raining()) {
    if (o.indoors) {
      o.indoors = false;
      o.x = door.x;
      o.y = door.y;
      if (o.routine) o.routine.leg = o.routine.home;
    }
    o.wetT = 0;
    return false;
  }
  if (o.indoors) return true;
  o.wetT = (o.wetT || 0) + dt;
  const dx = door.x - o.x,
    dy = door.y - o.y,
    d = Math.hypot(dx, dy);
  // out of sight, at the door or stuck on the way: they are in
  if (!active || d < 0.7 || o.wetT > SHELTER_WALK) {
    o.indoors = true;
    return true;
  }
  const step = Math.min(d, dt * 2.6),
    x = o.x,
    y = o.y;
  moveBody(o, (dx * step) / d, (dy * step) / d);
  updateWalkBob(o, dt, Math.hypot(o.x - x, o.y - y), o.stride);
  o.face = Math.atan2(dy, dx);
  return true;
}
