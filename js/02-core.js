// Small helpers, shared game state, iso projection.
// ---------- utils ----------
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** The same numbers as mulberry32, and their place can be read and set: dice.state(), dice.state(n). */
function seededDice(a) {
  const dice = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** @param {number} [n] */
  dice.state = n => (n === undefined ? a : (a = n));
  return dice;
}
let rnd = seededDice(Date.now() & 0xffffffff);
/** maker(...args), for a function that is kept in the run: it remembers how to make it again (js/16-recorder.js). */
const madeBy = (maker, ...args) => Object.assign(maker(...args), { made: [maker.name, ...args] });
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const DIRS = ['left', 'right', 'over', 'thrust'];
const DIRSYM = { left: '<', right: '>', over: '^', thrust: 'v' };
const ELEMS = ['water', 'air', 'fire', 'earth'];
let zones = []; // lasting spell areas (firewall)
const ELCOL = {
  ballista: '#7fe3ff',
  water: '#4ba8e1',
  air: '#cfd6de',
  fire: '#ff8a3d',
  earth: '#a0723c',
  clerical: '#7ee07e',
  light: '#fff6c0',
  dark: '#e14b4b',
  cross_eight: '#7fe3ff',
  lightning: '#7fe3ff',
  ice: '#bfe9ff',
  void: '#a45cff',
};

// ---------- state ----------
let MW,
  MH,
  map,
  biome,
  elev,
  decks,
  worldPrefabs,
  prefabSolidCells,
  seen,
  vis,
  sense, // tiles companions and unaware enemies notice each other on: all around, unlike vis
  visFade, // 0..1 per tile, eases toward vis so the fog edge glides
  fogSnap = true, // the next frame shows vis as is, with no fade
  party,
  ents,
  projs,
  fx,
  texts,
  depth,
  ctrl,
  form,
  elem,
  burst,
  drawing,
  glyphPath,
  traps = [], // glyph floor traps waiting on this map
  state,
  flowT,
  camX,
  camY,
  time,
  best = 0;
// mode: 'dungeon', 'waves', or 'devtest' (the dev-test stage: a fixed waves-style map, see data/maps.json)
let godmode = false;
// Dev lab (js/52-devlab.js). `sandbox`: a dev scene is running, so nothing is written over the player's saves.
let sandbox = false,
  devGod = false,
  devFreeze = false,
  devSpeed = 1,
  /** How the Dev lab looks at the world (js/59-devview.js); null is the player's view.
   * @type {{ clear: boolean, bare: boolean, zoom: number, cam: { x: number, y: number } | null } | null} */
  devView = null,
  devPlain = false; // the empty arena: the dev-test stage without its bays
let mode = 'dungeon',
  /** When set, zombie waves use this authored map id from data/maps.json instead of procedural terrain. */
  wavesMapId = null,
  res = { wood: 0, iron: 0, seeds: 0 },
  forts = [],
  fortCells = [],
  treeHp = new Map(),
  flora = new Uint8Array(0), // tree species or plant per tile, see js/29-flora.js
  saplings = new Map(),
  fireTiles = new Map(),
  wetTiles = new Map(),
  waterfalls = [],
  puddles = [],
  airships = [], // pictures of ships over or on this map, see js/66-airships.js
  dungeonStairs = new Map(),
  dungeonDecor = [],
  dungeonRooms = [],
  dungeonPal = null, // per-tile bleak palette id for dungeon floors
  nextE,
  nextP,
  nextProjId = 0,
  hashHead,
  hashNext,
  pushX = new Float32Array(0), // separation pushes summed per body (11-update.js)
  pushY = new Float32Array(0),
  visDirty = 1; // rebuild fog-of-war when the world or party view changes (05-physics.js)
let wave = 0,
  wphase = 'build',
  wT = 0,
  toSpawn = 0,
  waveTotal = 0,
  waveCarryBatches = [],
  spawnAcc = 0,
  bestWave = +(localStorage.getItem('wt-best-wave') || 0);
let buildOn = false,
  buildKind = 0,
  buildMat = 'wood',
  /** Which way steps are placed facing (index into OX8), or null to face the platform. @type {number | null} */
  buildTurn = null,
  /** The line of pieces being drawn (js/06-build.js). @type {{x0: number, y0: number, x1: number, y1: number, remove: boolean, held: boolean} | null} */
  buildLine = null;
const auxCursor = { active: false, x: 0, y: 0, z: 0, dragging: false };
// rain, wind, gust*, wet and ripT drive the visuals in js/22-weather.js; boltId counts lightning strikes
const weather = {
  type: 'sunny',
  timer: 95,
  lightningT: 6,
  flashT: 0,
  windPhase: 0,
  rain: 0,
  wind: 0,
  windDir: 1,
  gust: 0,
  gustT: 2,
  gustAge: 99,
  gustLen: 1,
  gustPeak: 0,
  wet: 0,
  ripT: 0,
  boltId: 0,
};
const weatherAudioState = { active: false, type: 'sunny', muffled: false, lowpassHz: 18000, gain: 0 };
let dayTime = 60;
const WAVE_LAND_VERSION = 2;
let waveLandVersion = WAVE_LAND_VERSION;
let zombieSeed = 0;
/** The seed of the next procedural Zombie Waves field, as the party setup shows it. Null rolls one at the start. @type {number | null} */
let waveSeed = null;
const PARTY_MAX = 7;
let partySize = 4;
const partySlots = (
  classOn('darkpriest')
    ? ['knight', 'mage', 'cleric', 'barbarian', 'darkpriest', 'engineer', 'ranger', 'bard']
    : ['knight', 'mage', 'cleric', 'barbarian', 'ranger', 'engineer', 'bard']
).map(cid => ({
  cid,
  subclass: cid,
  gender: 'Unspecified',
}));
const keys = {};
const mouse = { sx: 0, sy: 0, x: 0, y: 0, z: 0, l: false, mdx: 0, mdy: 0, dir: 'right' };
try {
  best = +localStorage.getItem('wt-best') || 0;
} catch (e) {}
// tiles: 0 grass, 1 wall, 2 tree, 3 stone floor, 4 keep descent, 5 stairs, 6 prop, 7 keep wall, 8 gate tower, 9 road, 10 sapling, 11 river/water, 12 stump, 13 charred stump, 14 scorched ground
// 16 standing structure, 17 low ruin (js/30-structures.js)
const solidT = t => t === 1 || t === 2 || t === 6 || t === 7 || t === 8 || t === 16 || t === 17;
const opaqueT = t => t === 1 || t === 2 || t === 7 || t === 8 || t === 16;
let props = [],
  gate = null;

// ---------- iso ----------
const toScreen = (x, y) => ({ x: (x - y) * HW - camSX + VW / 2, y: (x + y) * HH - camSY + VH / 2 });
const toScreenZ = (x, y, z) => ({
  x: (x - y) * HW - camSX + VW / 2,
  y: (x + y) * HH - camSY + VH / 2 - (z || 0) * Z_PX,
});
function screenToWorldAtZ(sx, sy, wz) {
  const ux = sx - VW / 2 + camSX,
    uy = sy + (wz || 0) * Z_PX - VH / 2 + camSY;
  return { x: (ux / HW + uy / HH) / 2, y: (uy / HH - ux / HW) / 2 };
}
let camSX = 0,
  camSY = 0;
const aimPan = { x: 0, y: 0 }; // screen pixels the view is pushed off your character (js/07-combat.js)
let joltAt = -1e9,
  joltPower = 1;
/** Something heavy landed: the view shakes, dying away over most of a second. */
function joltCamera(power = 1) {
  joltAt = performance.now();
  joltPower = power;
}
let attractBusy = false; // the main menu's fight is taking a step (js/64-attract.js)
/** Centre the view on the member you control, plus the aiming push. */
function syncCamera() {
  if (attractBusy) return attractCamera();
  if (typeof cutsceneCamera === 'function' && cutscene) return cutsceneCamera();
  const x = dialogue ? 0 : aimPan.x,
    y = dialogue ? 0 : aimPan.y;
  const free = command || (devView && devView.cam);
  if (free) {
    camX = free.x;
    camY = free.y;
    camSX = (camX - camY) * HW;
    camSY = (camX + camY) * HH - elevAt(Math.floor(camX), Math.floor(camY)) * Z_PX;
    return;
  }
  camX = ctrl.x + (x / HW + y / HH) / 2;
  camY = ctrl.y + (y / HH - x / HW) / 2;
  camSX = (ctrl.x - ctrl.y) * HW + x;
  camSY = (ctrl.x + ctrl.y) * HH - (ctrl.z || 0) * Z_PX + y;
  const t = performance.now() - joltAt,
    k = 1 - t / 900;
  if (k > 0) {
    camSX += Math.sin(t * 0.09) * 22 * joltPower * k * k;
    camSY += Math.cos(t * 0.13) * 17 * k * k;
  }
}
function screenToWorld(sx, sy) {
  const ux = sx - VW / 2 + camSX,
    uy = sy - VH / 2 + camSY;
  return { x: (ux / HW + uy / HH) / 2, y: (uy / HH - ux / HW) / 2 };
}

const SHADES = new Map(); // shade() is called per body per frame; the strings are cached
function shade(hex, f) {
  const k = hex + f;
  let v = SHADES.get(k);
  if (v === undefined) {
    v = shadeRaw(hex, f);
    SHADES.set(k, v);
  }
  return v;
}
function shadeRaw(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) * f) | 0,
    g = Math.min(255, ((n >> 8) & 255) * f) | 0,
    b = Math.min(255, (n & 255) * f) | 0;
  return `rgb(${r},${g},${b})`;
}

/** True in modes that play zombie waves: the waves mode and the dev-test stage. */
const wavesMode = () => mode === 'waves' || mode === 'devtest';
const isDungeonUnderground = () => mode === 'dungeon' && depth > 0 && !(story && story.overworld);
function nightFactor() {
  if (!wavesMode()) return 0;
  const t = ((dayTime % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  if (t < DAY_SECONDS - 20) return 0;
  if (t < DAY_SECONDS + 20) return (t - (DAY_SECONDS - 20)) / 40;
  if (t < CYCLE_SECONDS - 20) return 1;
  return (CYCLE_SECONDS - t) / 20;
}
const isNight = () => nightFactor() >= 0.5;
