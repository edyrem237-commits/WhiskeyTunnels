// Building interiors (`interiors` in data/village.json). An interior is a small map of its own: the world outside is put
// aside whole and put back as it was on the way out, so nothing out there is rebuilt or rerolled. Each interior has a
// repaired and a ruined version; which one you walk into follows the fire and the rebuilding (js/33-rebuild.js).
// Edit mode can look into either version from anywhere (js/35-editmode.js).
const INTERIORS = VILLAGE.interiors || {};
/** The interior on screen, or null outdoors. `world` puts the outdoors back. */
let interior = /** @type {null | { id: string, version: string, preview: boolean, world: () => void }} */ (null);

const interiorVersion = I => (story && story.burned && !hasBuilt(I.building) ? 'ruined' : 'repaired');
const interiorTitle = (id, version) => INTERIORS[id].name + ', ' + version;

/** Put the current world aside. Returns a function that puts it back. */
function holdWorld() {
  const w = { MW, MH, map, biome, flora, elev, decks, worldPrefabs, prefabSolidCells, structures, seen, vis, sense },
    more = { visFade, nextE, nextP, hashHead, fortCells, forts, treeHp, saplings, fireTiles, wetTiles, waterfalls },
    rest = { puddles, dungeonStairs, dungeonDecor, dungeonRooms, dungeonPal, ents, projs, fx, zones, texts, props },
    last = { pickups, gate, residents, camX, camY },
    air = { ...weather },
    bodies = party.map(m => [m, { x: m.x, y: m.y, z: m.z, face: m.face, vx: m.vx, vy: m.vy, vz: m.vz }]),
    outside = story && { gate: story.gate, ruins: story.ruins };
  return () => {
    ({ MW, MH, map, biome, flora, elev, decks, worldPrefabs, prefabSolidCells, structures, seen, vis, sense } = w);
    ({ visFade, nextE, nextP, hashHead, fortCells, forts, treeHp, saplings, fireTiles, wetTiles, waterfalls } = more);
    ({ puddles, dungeonStairs, dungeonDecor, dungeonRooms, dungeonPal, ents, projs, fx, zones, texts, props } = rest);
    ({ pickups, gate, residents, camX, camY } = last);
    Object.assign(weather, air);
    for (const [m, was] of bodies) Object.assign(m, was);
    if (story) Object.assign(story, outside);
    resetFlow();
    fogSnap = true;
    computeVis();
  };
}
/** Walk into (or look into) one version of an interior. */
function enterInterior(id, version = '', preview = false) {
  const I = INTERIORS[id];
  if (!I) return false;
  leaveInterior();
  const v = version || interiorVersion(I),
    V = I.versions[v],
    world = holdWorld(),
    [W, H] = I.size,
    [fx0, fy0, fw, fd] = I.floor,
    dice = rnd;
  rnd = mulberry32(7); // the same room every time, and the run's own dice are left alone
  newMap(W, H, 1);
  for (let y = fy0; y < fy0 + fd; y++) for (let x = fx0; x < fx0 + fw; x++) map[y * W + x] = 3;
  for (const [x, y, w, d, tile] of (I.paint || []).concat(V.paint || []))
    for (let ty = y; ty < y + d; ty++) for (let tx = x; tx < x + w; tx++) map[ty * W + tx] = tile;
  const [dx, dy, dw] = I.exit;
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
  Object.assign(weather, { type: 'sunny', rain: 0, wet: 0, flashT: 0, wind: 0 });
  // looking in shows the whole room with the party in the middle of it; walking in starts at the door
  const [sx, sy] = preview ? I.middle : I.start;
  seen.fill(0);
  placeParty(sx, sy);
  camX = ctrl.x;
  camY = ctrl.y;
  interior = { id, version: v, preview, world };
  fogSnap = true;
  computeVis();
  if (preview) {
    seen.fill(1);
    vis.fill(1);
    visFade.fill(1);
    fogSnap = false;
    bannerT = 0;
  } else banner(interiorTitle(id, v).toUpperCase(), v === 'ruined' ? '#e14b4b' : '#f0ede4');
  return true;
}
function leaveInterior() {
  if (!interior) return;
  const back = interior.world;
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
    if (b && Math.hypot(m.x - b.x - I.door[0], m.y - b.y - I.door[1]) < I.reach) return id;
  }
  return '';
}
const atExit = m => {
  if (!interior || !m) return false;
  const [x, y, w] = INTERIORS[interior.id].exit;
  return m.y > y - 1.2 && m.x > x - 0.3 && m.x < x + w + 0.3;
};
/** F at a door, either side of it. True when it did something. */
function interiorInteract() {
  if (interior) {
    if (atExit(ctrl)) useDoor('');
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
    const [x, y, w] = INTERIORS[interior.id].exit;
    if (atExit(ctrl)) label(x + w / 2, y + 0.5, 60 * ZS, F + 'LEAVE', '#7fe3ff');
    return;
  }
  const id = doorAt(ctrl);
  if (id && !nearResident(ctrl)) label(ctrl.x, ctrl.y, 74 * ZS, F + 'ENTER THE ' + INTERIORS[id].name.toUpperCase(), '#7fe3ff'); // prettier-ignore
}
