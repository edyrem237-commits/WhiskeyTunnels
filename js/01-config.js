// Data from data/*.json (loaded by js/boot.js), constants, settings and keybinds, canvas setup.
/** Edit mode (js/35-editmode.js): the data as loaded, before this browser's edits, and the edits themselves. */
const EDIT_FILES = {
  stats: WT_copy(WT_load()),
  story: window.WT_STORY_DEFAULT || {},
  origins: window.WT_ORIGINS_DEFAULT,
};
const EDIT_BASE = WT_copy(EDIT_FILES);
const EDITS = WT_loadEdits();
const _editCount = EDITS.edits.length;
EDITS.edits = EDITS.edits.filter(e => {
  const base = WT_editGet(EDIT_BASE, e.path);
  return !(WT_same(e.new, base) || (e.path[0] === 'story' && WT_sameDialogue(e.new, base)));
}); // now part of the game: done
if (EDITS.edits.length < _editCount) {
  try {
    localStorage.setItem(WT_EDITS_KEY, JSON.stringify(EDITS));
  } catch (e) {
    // ignore storage failures during boot
  }
}
for (const e of EDITS.edits) if (e.new !== null) WT_editSet(EDIT_FILES, e.path, e.new);
const D = /** @type {WTData} */ (EDIT_FILES.stats),
  PR = D.props,
  LT = D.loot,
  IT = D.items,
  UN = D.unarmed,
  INV = D.inventory,
  CL = D.classes,
  SW = D.sword,
  SP = D.spells,
  GL = D.glyphs,
  CR = D.clerical,
  EN = D.enemies,
  LV = Object.assign(
    { maxLevel: 20, xpFirst: 40, xpGrowth: 1.35, pointsPerLevel: 1, xpPerEnemyHp: 0.5, zombieXp: 0.25 },
    D.levels
  ),
  FL = D.floors,
  WV = D.waves,
  RS = D.resources,
  TREES = D.trees,
  PLANTS = D.plants,
  BU = D.build,
  PROJ = Object.assign(
    {
      worldRadius: 0.04,
      worldHalfHeight: 0.06,
      cornerSlip: 0.16,
      spawnForward: 0.26,
      spawnClearance: 0.06,
      launchZ: 0.55,
      targetZOffset: 0.5,
      clearZ: 0.3,
      lowPropMaxHeight: 1.05,
      baseSliceMaxZ: 0.4,
      defaultTreeTrunkRadius: 0.18,
      enemyHitRadius: {
        default: 0.22,
        arrow: 0.24,
        bullet: 0.22,
        ballista: 0.28,
        fire: 0.26,
        water: 0.26,
        air: 0.26,
        earth: 0.28,
        ice: 0.24,
        void: 0.22,
        enemy: 0.2,
      },
      blockingTiles: [1, 2, 7, 8],
      nonBlockingPrefabs: [],
      tallPropBase: {},
    },
    D.projectiles
  );
const PIECES = ['wall', 'gate', 'barricade', 'spikes', 'platform', 'steps', 'ballista', 'brazier'];
/** What you can build now: a piano too, when a bard is there to play it. */
const buildPieces = () => (party.some(isBard) ? [...PIECES, 'piano'] : PIECES);
const WEATHER_TYPES = ['sunny', 'rainy', 'thunder', 'windy'];
const DAY_SECONDS = 300;
const NIGHT_SECONDS = 300;
const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
const ZOMBIE_MAP_SIZE = 144;
const MAPS = window.WT_loadMaps ? WT_loadMaps() : {}; // authored maps from data/maps.json / the editor
const PREFABS = window.WT_loadPrefabs ? WT_loadPrefabs() : {}; // voxel-prism prefabs from data/prefabs.json / the editor
const BIOME_IDS = ['forest', 'snow', 'desert', 'ash', 'field'];
const BIOME_CHAR = { f: 0, s: 1, d: 2, a: 3, w: 4 };
const BIOME_PALETTE = {
  forest: {
    floor: ['#2b3523', '#2f3a26'],
    road: ['#5a554d', '#524d46'],
    sideL: '#3a2e1f',
    sideR: '#4a3b2a',
    treeTop: '#3f5a2c',
    treeL: '#2a3d1d',
    treeR: '#334a24',
    fireMult: 1.0,
    fireRate: 1.0,
  },
  snow: {
    floor: ['#cfd8df', '#c3cdd6'],
    road: ['#8b949e', '#7d8690'],
    sideL: '#62707d',
    sideR: '#7b8a99',
    treeTop: '#e6eef2',
    treeL: '#243c32',
    treeR: '#2d4a3e',
    fireMult: 0.15,
    fireRate: 0.55,
  },
  desert: {
    floor: ['#c9a86a', '#be9c5d'],
    road: ['#9e8355', '#8f754a'],
    sideL: '#806133',
    sideR: '#9e7a45',
    treeTop: '#588c4f',
    treeL: '#365c30',
    treeR: '#4a7a42',
    fireMult: 1.45,
    fireRate: 1.35,
  },
  ash: {
    floor: ['#3a3532', '#322d2a'],
    road: ['#524c48', '#48423e'],
    sideL: '#1d1a18',
    sideR: '#262220',
    treeTop: '#4a3b32',
    treeL: '#2a221d',
    treeR: '#362b25',
    fireMult: 0.2,
    fireRate: 0.7,
  },
  // ploughed farmland
  field: {
    floor: ['#4a3a24', '#43341f'],
    road: ['#5a554d', '#524d46'],
    sideL: '#3a2e1f',
    sideR: '#4a3b2a',
    treeTop: '#3f5a2c',
    treeL: '#2a3d1d',
    treeR: '#334a24',
    fireMult: 1.2,
    fireRate: 1.2,
  },
};
let zSpawns = [];
const CLASS_IDS = Object.keys(CL);
/** Classes out of the game for now: not picked, taught or dropped as loot. Saves that have one still work. Empty the list to bring them back. */
const CLASSES_OFF = ['darkpriest'];
const classOn = cid => !CLASSES_OFF.includes(cid);
const OPEN_CLASS_IDS = CLASS_IDS.filter(classOn);
const CT = Object.assign({ wheelDegreesPerNotch: 4, turnSmoothing: 0.85, altMode: 'hold' }, D.controls);
// Every spell in play. One marked `archived` keeps its numbers in data/defaults.json and nothing else.
const SPELLS = Object.keys(SP).filter(
  k => SP[k] && typeof SP[k] === 'object' && !Array.isArray(SP[k]) && !SP[k].archived
);
// Magic categories: the headings of the spell list. Only integrated categories/spells can be picked;
// locked or class-restricted entries stay visible and greyed out so nothing disappears.
const MAGIC_CATEGORIES = [
  {
    id: 'fire',
    name: 'Fire',
    color: '#ff8a3d',
    integrated: true,
    clericOnly: false,
    spells: ['fire_bolt', 'firebolt', 'fireball', 'firewall'], // Firebolt, Flamethrower (its id is older), ...
  },
  {
    id: 'clerical',
    name: 'Clerical',
    color: '#7ee07e',
    integrated: true,
    clericOnly: true,
    spells: [],
  },
  { id: 'water', name: 'Water', color: '#4ba8e1', integrated: true, clericOnly: false, spells: ['water'] },
  { id: 'air', name: 'Air', color: '#cfd6de', integrated: true, clericOnly: false, spells: ['air'] },
  { id: 'earth', name: 'Earth', color: '#a0723c', integrated: true, clericOnly: false, spells: ['earth'] },
];
// Every other spell in the data joins its element's category (data-driven spells, js/20-spells.js).
for (const cat of MAGIC_CATEGORIES)
  for (const id of SPELLS) if (SP[id].element === cat.id && !cat.spells.includes(id)) cat.spells.push(id);
const curSpell = () => (ctrl && ctrl.spell) || SPELLS[0];
const spellEl = id => (SP[id] && SP[id].element) || id;
// Default lightweight AI formation rank, enemy standoff distance, and allowed combat types per class.
// Barbarian/frontline up front, Cleric 2nd, Mage/ranged in back.
const AI_DIST = {
  close: { label: 'CLOSE', min: 0, max: 1.5, formOffset: -1.35 },
  mid: { label: 'MID', min: 2.2, max: 4.0, formOffset: 0.7 },
  far: { label: 'FAR', min: 4.5, max: 6.5, formOffset: 2.3 },
};
const AI_CLASS_DEFAULTS = {
  barbarian: { rank: 0, dist: 'close', allowed: { melee: true, ranged: false, clerical: false, magic: false } },
  knight: { rank: 0, dist: 'close', allowed: { melee: true, ranged: true, clerical: false, magic: false } },
  engineer: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: false, clerical: false, magic: false } },
  glyph_engineer: { rank: 2, dist: 'far', allowed: { melee: true, ranged: false, clerical: false, magic: false } },
  cleric: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: false, clerical: true, magic: false } },
  darkpriest: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: false, clerical: true, magic: true } },
  mage: { rank: 2, dist: 'far', allowed: { melee: false, ranged: false, clerical: false, magic: true } },
  ranger: { rank: 2, dist: 'far', allowed: { melee: false, ranged: true, clerical: false, magic: false } },
  // a subclass that fights another way than its class
  musketeer: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: true, clerical: false, magic: false } },
  mage_musketeer: { rank: 2, dist: 'far', allowed: { melee: true, ranged: true, clerical: false, magic: false } },
  bard: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: false, clerical: false, magic: false, music: true } },
};
// ---------- settings (Esc): keybinds and turning, saved in this browser ----------
const KB_DEFAULT = {
  up: 'w',
  down: 's',
  left: 'a',
  right: 'd',
  interact: 'f',
  inventory: 'tab',
  settings: 'escape',
  build: 'b',
  reloadA: 'r',
  reloadB: 'g',
  dumpCharge: 'x',
  bayonet: 'v',
  switchChar: '`',
  facingMode: 'alt',
  block: 'mouse2',
  sprint: 'shift',
  slide: 'c',
  jump: ' ',
  skills: 'u',
  light: 'l',
  quests: 'j',
  scores: 'o',
  mainWeapon: '1',
  secondaryWeapon: '2',
  torch: '3',
  healing: '4',
  bandage: 'z',
  ability: 'e',
  pathAbility: 'y',
  execution: ';',
  ultimate: 'q',
  plant: 'p',
  nextWave: 'n',
  worldMap: 'n',
  manage: 'm',
  command: 't',
  buildMaterial: 't',
  rotate: 'r',
  perf: 'f3',
  keyMap: 'k',
  editMode: 'f2',
  saveBug: 'f8',
};
const KB_LABEL = {
  up: 'Move up',
  down: 'Move down',
  left: 'Move left',
  right: 'Move right',
  interact: 'Interact (open containers)',
  inventory: 'Inventory',
  settings: 'Settings',
  build: 'Build mode',
  reloadA: 'Musket reload: cock, barrel powder, full cock; explosive rune',
  reloadB: 'Musket reload: prime pan (hold), ram ball; piercing rune',
  dumpCharge: 'Musket reload: dump the charge; volley rune',
  bayonet: 'Musket: fix / remove bayonet (outside build mode)',
  switchChar: 'Change character',
  facingMode: 'Facing: cursor / wheel rotation',
  block: 'Block / parry',
  sprint: 'Sprint (hold; uses stamina)',
  slide: 'Crouch (hold; stamina returns faster). While sprinting: slide',
  jump: 'Jump (traverse 1 block up; small speed bonus out of a slide)',
  skills: 'Levels and skill tree',
  quests: 'Campaign: quest list',
  scores: 'Leaderboard',
  mainWeapon: 'Hotbar: primary weapon',
  secondaryWeapon: 'Hotbar: secondary weapon',
  torch: 'Hotbar: torch',
  light: 'Light: torch or ball of light, for you and your companions',
  healing: 'Hotbar: healing (hold for heal radial)',
  bandage: 'Use bandage',
  ability: 'Class ability (magic users: spell wheel)',
  pathAbility: 'Path ability (Sword Flurry, Kick Off, and similar)',
  execution: 'Knight: Execution finisher on a stunned wounded foe in reach',
  ultimate: 'Ultimate (glyph users: hold to draw a glyph; Ranger Heartseeker; Nun: prayer book)',
  plant: 'Plant a seed',
  nextWave: 'Skip wave / start the next now',
  worldMap: 'Campaign: world map',
  manage: 'Campaign: local map, in any village (at home also village management)',
  command: 'Village: command mode (order party members)',
  buildMaterial: 'Build: wood / iron',
  rotate: 'Rotate (inventory item or steps you build)',
  perf: 'Performance overlay',
  keyMap: 'Keyboard map (view and edit keys)',
  editMode: 'Edit mode (when turned on in Settings)',
  saveBug: 'Save the last 30 seconds as a bug file',
};
// Keys the designer turned off as game keys: nothing can be bound to them (Ctrl still guards browser shortcuts).
const KB_BLOCKED = new Set(['h', 'control']);
// Actions that only work inside build mode, the inventory or the campaign may share a key with field actions (R rotates there, reloads the musket elsewhere).
const KB_CONTEXT = {
  buildMaterial: 'build',
  rotate: 'build',
  worldMap: 'village',
  manage: 'village',
  command: 'village',
};
const kbCtx = a => KB_CONTEXT[a] || 'field';
/** Bind action a to key k in map; an action in the same context that had k takes a's old key. Returns the actions moved. */
function bindKey(map, a, k) {
  const old = map[a],
    moved = [];
  for (const b of Object.keys(map))
    if (b !== a && map[b] === k && kbCtx(b) === kbCtx(a)) {
      map[b] = old;
      moved.push(b);
    }
  map[a] = k;
  return moved;
}
/** Keys saved while M was the world map and N the local map: trade them, unless either had been moved. */
function swapMapKeys(map, saved) {
  if (saved.worldMap === 'm' && (saved.manage || 'n') === 'n') Object.assign(map, { worldMap: 'n', manage: 'm' });
}
/**
 * Keys saved before the manual musket reload (settings and presets) have no reload keys. Move the bayonet off R, then
 * give each new action its default or the next free key, so nobody's own bindings are taken. map is changed in place.
 */
function addMusketKeys(map, saved) {
  if ('reloadA' in saved) return;
  const added = ['reloadA', 'reloadB', 'dumpCharge'];
  const todo = map.bayonet === 'r' ? ['bayonet', ...added] : added;
  for (const a of added) delete map[a];
  for (const a of todo) {
    const used = new Set(Object.keys(map).flatMap(b => (b !== a && kbCtx(b) === 'field' ? [map[b]] : [])));
    map[a] = [KB_DEFAULT[a], 'g', 'x', 'v', 'y', 'j', 'u', 'i', 'o', 'm', ';'].find(k => !used.has(k)) || KB_DEFAULT[a];
  }
}
/**
 * Keys saved before the quest list have no quest key. J is the quest key, so whatever else held it in the field moves
 * to its default or the next free key. map is changed in place.
 */
function addQuestKey(map, saved) {
  if ('quests' in saved) return;
  map.quests = 'j';
  for (const a of Object.keys(map)) {
    if (a === 'quests' || map[a] !== 'j' || kbCtx(a) !== 'field') continue;
    const used = new Set(Object.values(map));
    map[a] = [KB_DEFAULT[a], 'u', 'i', 'o', 'y', 'h', ';', "'", ','].find(k => !used.has(k) && !KB_BLOCKED.has(k));
  }
}
/** Keys saved before the leaderboard: O, or the next free key if it is taken. map is changed in place. */
function addScoresKey(map, saved) {
  if ('scores' in saved) return;
  const used = new Set(Object.keys(map).flatMap(a => (a !== 'scores' && kbCtx(a) === 'field' ? [map[a]] : [])));
  map.scores = ['o', 'u', 'i', 'y', ';', "'", ','].find(k => !used.has(k)) || 'o';
}
// L lights torches now. Keys saved earlier with the skill tree on L move it to U, or the next free key.
/** Keys saved before Knight Execution: ; by default, or the next free field key. */
function addExecutionKey(map, saved) {
  if ('execution' in saved) return;
  const used = new Set(Object.keys(map).flatMap(a => (a !== 'execution' && kbCtx(a) === 'field' ? [map[a]] : [])));
  map.execution = [';', "'", ',', 'y'].find(k => !used.has(k) && !KB_BLOCKED.has(k)) || ';';
}
function addLightKey(map, saved) {
  if ('light' in saved) return;
  const used = () => new Set(Object.keys(map).flatMap(a => (a !== 'light' && kbCtx(a) === 'field' ? [map[a]] : [])));
  if (map.skills === 'l') map.skills = ['u', 'i', 'o', 'y', 'h', ';', "'", ','].find(k => !used().has(k)) || 'u';
  map.light = ['l', 'i', 'h', 'y', ';', "'", ','].find(k => !used().has(k)) || 'l';
}
let SET = {
  captions: false, // show what sound is playing (js/40-captions.js)
  aiDetect: false, // show who made what (js/39-origins.js)
  keys: Object.assign({}, KB_DEFAULT),
  altMode: CT.altMode,
  wheelStep: CT.wheelDegreesPerNotch,
  smoothing: CT.turnSmoothing,
  guardCtrlW: true,
  renderScale: 'auto', // 'auto', or a fixed step of RENDER_STEPS (js/15-perf.js)
  softLight: true, // soft light, shading and ambient occlusion (js/12-light.js)
  touch: 'auto', // on-screen touch controls: 'auto' (phones and tablets), 'on' or 'off' (js/60-touch.js)
  touchSize: 1, // how large the touch buttons are
  theme: 'classic', // the look of the menus and bars (js/09-themes.js)
  menuFight: 'window', // the fight on the main menu: 'window', 'behind' (the whole background) or 'off'
  touchSwap: false, // move stick on the right, attack on the left
  editor: false, // edit mode (js/35-editmode.js): off until the player turns it on
  vol: { master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 }, // the player's volume sliders (js/16-audio.js)
};
try {
  const o = JSON.parse(localStorage.getItem('wt-settings-v1') || 'null');
  if (o) {
    // Keep custom bindings when retiring the old weapon swap action.
    if (o.keys && !o.keys.secondaryWeapon) {
      const { swapWeapon, healing, ...rest } = o.keys;
      const free = (...options) => options.find(key => key && !Object.values(rest).includes(key));
      const defaults = (!healing || healing === '2') && (!swapWeapon || swapWeapon === '3');
      rest.healing = free(defaults ? '4' : healing, '4', '2', '3', '5', '6');
      rest.secondaryWeapon = free(defaults ? '2' : swapWeapon, '2', '3', '4', '5', '6');
      rest.torch = free('3', '4', '5', '6', '7');
      o.keys = rest;
    }
    if (o.keys && ('potion' in o.keys || 'clerical' in o.keys)) {
      o.keys = Object.assign({}, o.keys);
      delete o.keys.potion;
      delete o.keys.clerical;
    }
    SET = Object.assign(SET, o, { keys: Object.assign({}, KB_DEFAULT, o.keys || {}) });
    if (!o.mouseBlockMigrated && SET.keys.block === ' ') SET.keys.block = 'mouse2';
    // Migrate the old default once, preserving custom controls and an occupied L.
    if (!o.skillKeyMigrated && SET.keys.skills === 'k' && !Object.values(SET.keys).includes('l')) SET.keys.skills = 'l';
    // Saved settings from before the bayonet: give Fix Bayonet J, or the next free key if J is taken.
    if (o.keys && !o.keys.bayonet) {
      const taken = new Set(Object.values(SET.keys).filter(v => v !== KB_DEFAULT.bayonet));
      SET.keys.bayonet = ['j', 'k', 'u', 'i', 'o', 'm'].find(k => !taken.has(k)) || 'j';
    }
    // Saved settings from before the keyboard map: give it K, or the next free key if K is taken.
    if (o.keys && !o.keys.keyMap) {
      const taken = new Set(
        Object.entries(SET.keys)
          .filter(([a]) => a !== 'keyMap')
          .map(([, v]) => v)
      );
      SET.keys.keyMap = ['k', 'u', 'i', 'o', 'm', ';', "'"].find(k => !taken.has(k)) || 'k';
    }
    // Class keys rework: E = class ability / spell radial, Q = ultimate / glyphs, R = bayonet. Old magic keys are gone.
    if (!o.classKeysMigrated) {
      for (const a of Object.keys(SET.keys)) if (!(a in KB_DEFAULT)) delete SET.keys[a];
      SET.keys.ability = 'e';
      SET.keys.ultimate = 'q';
      SET.keys.bayonet = 'r';
      const fixed = new Set(['ability', 'ultimate', 'bayonet', 'rotate']);
      for (const a of Object.keys(SET.keys)) {
        if (fixed.has(a) || !['e', 'q', 'r'].includes(SET.keys[a])) continue;
        const used = new Set(Object.values(SET.keys));
        SET.keys[a] = [KB_DEFAULT[a], 'g', 'y', 'v', 'j', 'u', 'i', 'o', 'm'].find(k => !used.has(k)) || KB_DEFAULT[a];
      }
      if (SET.keys.rotate !== 'r' && !Object.values(SET.keys).includes('r')) SET.keys.rotate = 'r';
    }
    // Crouch moved from Ctrl to C (Ctrl is now blocked, below). A custom crouch key, or a C used elsewhere, is kept.
    if (!o.crouchKeyMigrated && SET.keys.slide === 'control' && !Object.values(SET.keys).includes('c'))
      SET.keys.slide = 'c';
    if (!o.glyphKeyMigrated && SET.keys.glyph === 'r' && SET.keys.burst === 'g') {
      SET.keys.glyph = 'g';
      SET.keys.burst = 'y';
    }
    if (o.keys) addMusketKeys(SET.keys, o.keys);
    // The world map and the local map traded keys (the designer's wish): saved defaults follow once, other bindings stay.
    if (!o.mapKeysSwapped && o.keys) swapMapKeys(SET.keys, o.keys);
    // Saved settings from before the campaign keys: N (shared with skipping a wave), or the next free key if N is taken.
    if (o.keys && !o.keys.worldMap) {
      const taken = new Set(
        Object.keys(SET.keys).flatMap(a => (a !== 'worldMap' && a !== 'nextWave' ? [SET.keys[a]] : []))
      );
      SET.keys.worldMap = ['n', 'u', 'i', 'o', ';', "'", ','].find(k => !taken.has(k)) || 'n';
    }
    // Saved settings from before command mode: T, or the next free key if T is taken in the field.
    if (o.keys && !o.keys.command) {
      const taken = new Set(Object.keys(SET.keys).flatMap(a => (a !== 'command' && kbCtx(a) !== 'build' ? [SET.keys[a]] : []))); // prettier-ignore
      SET.keys.command = ['t', 'u', 'i', 'o', ';', "'", ','].find(k => !taken.has(k)) || 't';
    }
    // Saved settings from before edit mode: F2, or the next free key if F2 is taken.
    if (o.keys && !o.keys.editMode) {
      const taken = new Set(Object.keys(SET.keys).flatMap(a => (a !== 'editMode' ? [SET.keys[a]] : [])));
      SET.keys.editMode = ['f2', 'f4', 'f6', 'f7', 'f8', 'f9'].find(k => !taken.has(k)) || 'f2';
    }
    // Saved settings from before the bug key: F8, or the next free key if F8 is taken.
    if (o.keys && !o.keys.saveBug) {
      const taken = new Set(Object.keys(SET.keys).flatMap(a => (a !== 'saveBug' ? [SET.keys[a]] : [])));
      SET.keys.saveBug = ['f8', 'f9', 'f7', 'f6'].find(k => !taken.has(k)) || 'f8';
    }
    if (o.keys) addQuestKey(SET.keys, o.keys);
    if (o.keys) addScoresKey(SET.keys, o.keys);
    if (o.keys) addLightKey(SET.keys, o.keys);
    if (o.keys) addExecutionKey(SET.keys, o.keys);
    // The designer set the hotbar order: 1 primary, 2 secondary, 3 torch, 4 healing. Applied once over saved keys.
    if (!o.hotbarOrderMigrated)
      ['mainWeapon', 'secondaryWeapon', 'torch', 'healing'].forEach((a, i) => bindKey(SET.keys, a, String(i + 1)));
    // Retired actions (like the old H party menu) go, and anything saved on a blocked key moves to a free one.
    for (const a of Object.keys(SET.keys)) if (!(a in KB_DEFAULT)) delete SET.keys[a];
    for (const a of Object.keys(SET.keys)) {
      if (!KB_BLOCKED.has(SET.keys[a])) continue;
      const used = new Set(Object.values(SET.keys));
      SET.keys[a] = [KB_DEFAULT[a], 'g', 'y', 'v', 'j', 'u', 'i', 'o', 'm'].find(
        k => !used.has(k) && !KB_BLOCKED.has(k)
      );
    }
  }
} catch (e) {}
const KB = SET.keys;
const saveSettings = () => {
  try {
    localStorage.setItem(
      'wt-settings-v1',
      JSON.stringify({
        ...SET,
        skillKeyMigrated: true,
        mouseBlockMigrated: true,
        glyphKeyMigrated: true,
        classKeysMigrated: true,
        crouchKeyMigrated: true,
        hotbarOrderMigrated: true,
        mapKeysSwapped: true,
      })
    );
  } catch (e) {}
};
// Touch: on a phone or tablet the page is laid out for fingers and driven by on-screen controls (js/60-touch.js).
const TOUCH_ASKED = new URLSearchParams(location.search).get('touch'); // ?touch=1 or 0 overrides the setting
const TOUCH_DEVICE = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
const touchWanted = () =>
  TOUCH_ASKED ? TOUCH_ASKED !== '0' : SET.touch === 'on' || (SET.touch !== 'off' && TOUCH_DEVICE);
let touchOn = touchWanted();
const touchSafe = { l: 0, r: 0 }; // room to leave beside a phone's camera, in pixels
/** What a finger presses instead of the key k. */
function touchKeyName(k) {
  const a = Object.keys(TOUCH_NAMES).find(id => KB[id] === k);
  if (!a) return '';
  if ((a === 'reloadA' || a === 'rotate') && (buildOn || invOpen)) return TOUCH_NAMES.rotate;
  if (a === 'command' && buildOn) return TOUCH_NAMES.buildMaterial;
  if (a === 'manage' && wavesMode()) return TOUCH_NAMES.nextWave;
  if (a === 'ability' && ctrl && canOpenMagicRadial(ctrl)) return 'SPELLS';
  if (a === 'ultimate' && ctrl && ctrl.c.glyphs) return 'GLYPH';
  if (a === 'ability' && isBard(ctrl)) return 'INSTRUMENT';
  return TOUCH_NAMES[a];
}
const TOUCH_NAMES = {
  interact: 'USE',
  inventory: 'PACK',
  settings: 'CLOSE',
  block: 'GUARD',
  jump: 'JUMP',
  slide: 'CROUCH',
  ability: 'ABILITY',
  ultimate: 'ULTIMATE',
  reloadA: 'LOAD',
  reloadB: 'LOAD',
  dumpCharge: 'DUMP',
  bayonet: 'BAYONET',
  skills: 'LEVELS',
  quests: 'QUESTS',
  worldMap: 'MAP',
  manage: 'VILLAGE',
  command: 'COMMAND',
  switchChar: 'SWITCH',
  bandage: 'BANDAGE',
  build: 'BUILD',
  plant: 'PLANT',
  nextWave: 'NEXT WAVE',
  buildMaterial: 'MATERIAL',
  rotate: 'ROTATE',
};
/** A hint written for a mouse and keys, said for fingers. */
const touchWords = text => (touchOn ? TOUCH_WORDS.reduce((t, [from, to]) => t.replace(from, to), text) : text);
/** @type {[RegExp, string][]} */
const TOUCH_WORDS = [
  [/ {3}LEVELS or right click: close.*$/, ''],
  [/LEVELS or right click: close {3}SWITCH: next member/, ''],
  [/LEVELS or right click: close /, ''],
  [/(greyed out = locked).*$/, '$1'],
  [/ {3}(center \/ )?right click.*$/i, ''],
  [/, RIGHT CLICK, /, ', NEW PAGE, '],
  [/RIGHT CLICK TO REDO/, 'TAP NEW PAGE'],
  [/ · RIGHT CLICK: BURST GLYPH/, ''],
  [/wheel: zoom/, 'pinch: zoom'],
  [/1-\d+ \/ CLICK/, 'TAP'],
  [/ {2}· {2}ESC: LEAVE/, ''],
  [/ {2}\[TAB\]/, ''],
  [/ or LMB 5s/, ''],
  [/hold left click/, 'hold Cast'],
  [/HOLD LEFT CLICK AND DRAG/, 'HOLD CAST AND DRAG'],
  [/HOLD LMB(\/E)?/, 'HOLD CAST'],
  [/LMB FIRE/, 'LET GO TO FIRE'],
  [/\bClick\b/g, 'Tap'],
  [/\bclick\b/g, 'tap'],
  [/\bCLICK\b/g, 'TAP'],
];
const keyName = k =>
  (touchOn && touchKeyName(k)) ||
  {
    mouse2: 'RIGHT CLICK',
    ' ': 'SPACE',
    escape: 'ESC',
    '`': '~',
    tab: 'TAB',
    alt: 'ALT',
    shift: 'SHIFT',
    control: 'CTRL',
    enter: 'ENTER',
    backspace: 'BKSP',
    capslock: 'CAPS',
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→',
    pageup: 'PGUP',
    pagedown: 'PGDN',
    delete: 'DEL',
    insert: 'INS',
  }[k] ||
  k.toUpperCase();
const normKey = e => {
  let k = e.key.toLowerCase();
  if (k === '~') k = '`';
  // Shift (sprint) turns 1 into ! and so on: number keys still count as their digit
  if (e.shiftKey && /^Digit\d$/.test(e.code || '')) k = e.code.slice(5);
  return k;
};
/** The key each physical key was pressed as, so its release clears that one even if Shift or Ctrl changed in between. */
const downAs = {};
let wheelMode = false,
  faceTarget = null; // false: you face the cursor. true: the scroll wheel turns you
const cv = /** @type {HTMLCanvasElement} */ (document.getElementById('c'));
let ctx = cv.getContext('2d', { alpha: false }); // ctx is swapped while baking cached sprites (see bake() in 12-actors.js)
const worldCtx = ctx;
let VW = 800, // the view in CSS pixels; all drawing uses these, whatever the render scale
  VH = 600;
// Render scale: the world can be drawn on a smaller canvas that the browser enlarges, while the HUD and panels go to a
// full-size canvas above it (uiCtx) and stay sharp. Steps are n/22 so tile and image edges land on whole pixels.
const RENDER_STEPS = [22, 20, 18, 16, 14, 12];
let renderScale = 1,
  uiRes = 1, // canvas pixels per CSS pixel for the HUD canvas: above 1 on phones, whose screens are finer
  uiCtx = null;
// The panels need this much height; a phone held sideways has about 390. There the page (<body>) is laid out this high
// and shrunk to the window by a transform. The phone's own zoom is left alone: iPhones lose track of it when turned.
const PAGE_HIGH = 540;
let pageShrink = 1, // window pixels per page pixel
  pageFor = ''; // the window size the page was last laid out for
const windowSize = () => innerWidth + 'x' + innerHeight;
/** Where a finger or the mouse is on the page. Events the game sends itself are in page pixels already. */
const pageX = e => (e.isTrusted ? e.clientX / pageShrink : e.clientX),
  pageY = e => (e.isTrusted ? e.clientY / pageShrink : e.clientY);
function resize() {
  const root = document.documentElement,
    phone = touchOn && Math.min(screen.width, screen.height) < PAGE_HIGH && innerWidth > innerHeight;
  pageFor = windowSize();
  pageShrink = phone ? innerHeight / PAGE_HIGH : 1;
  VW = Math.round(innerWidth / pageShrink);
  VH = Math.round(innerHeight / pageShrink);
  root.classList.toggle('shrunk', phone);
  for (const [k, v] of Object.entries({
    '--shrink': pageShrink,
    '--shrink-x': innerWidth / VW,
    '--page-w': VW + 'px',
    '--page-h': VH + 'px',
    '--page-vw': VW / 100 + 'px',
    '--page-vh': VH / 100 + 'px',
  }))
    root.style.setProperty(k, String(v));
  cv.width = Math.ceil(VW * renderScale);
  cv.height = Math.ceil(VH * renderScale);
  cv.style.width = cv.width / renderScale + 'px';
  cv.style.height = cv.height / renderScale + 'px';
  // the menus grow evenly with windows larger than 1920x945 (css/game.css)
  root.style.setProperty('--ui', String(Math.max(1, Math.min(VW / 1920, VH / 945))));
  const fine = (devicePixelRatio * Math.min(screen.width, screen.height)) / VH;
  // a phone that has had to shrink the world a lot gets a lighter HUD canvas too
  uiRes = touchOn ? Math.max(1, Math.min(renderScale < 0.8 ? 1.5 : 2, Math.round(2 * fine) / 2)) : 1;
  const split = renderScale < 1 || uiRes > 1;
  if (split && !uiCtx) {
    const c = document.createElement('canvas');
    c.id = 'ui';
    cv.after(c);
    uiCtx = c.getContext('2d');
  }
  if (!uiCtx) return;
  uiCtx.canvas.hidden = !split;
  uiCtx.canvas.width = split ? VW * uiRes : 1;
  uiCtx.canvas.height = split ? VH * uiRes : 1;
  uiCtx.canvas.style.width = VW + 'px';
  uiCtx.canvas.style.height = VH + 'px';
}
function setRenderScale(k) {
  if (k === renderScale) return;
  renderScale = k;
  resize();
}
/** Start drawing the world: the scale, optional cutscene zoom, and the camera held to whole pixels of the smaller canvas (no seams). */
function beginWorld() {
  ctx = worldCtx;
  const z = typeof cutsceneZoom === 'function' ? cutsceneZoom() : 1;
  if (z !== 1) {
    ctx.setTransform(
      renderScale * z,
      0,
      0,
      renderScale * z,
      (renderScale * VW * (1 - z)) / 2,
      (renderScale * VH * (1 - z)) / 2
    );
    return;
  }
  const snap = v => {
    const at = Math.ceil(v - 0.5) * renderScale;
    return at - Math.round(at);
  };
  if (renderScale === 1) ctx.setTransform(1, 0, 0, 1, 0, 0);
  else ctx.setTransform(renderScale, 0, 0, renderScale, snap(camSX - VW / 2), snap(camSY - VH / 2));
}
/** Everything after this is HUD: it goes to the sharp canvas on top when the world is scaled down. */
function beginUi() {
  if (renderScale === 1 && uiRes === 1) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }
  ctx = uiCtx;
  ctx.setTransform(uiRes, 0, 0, uiRes, 0, 0);
  ctx.clearRect(0, 0, VW, VH);
}
addEventListener('resize', () => touchOn || resize()); // with touch on, touchSetup() does it
resize();
// Movement stamina costs (balanced so Cleric's Fatigue Sapping is valuable while keeping short bhop chains snappy)
const SLIDE_STAM_COST = 14;
const SLIDE_STAM_PER_SEC = 4;
const JUMP_STAM_COST = 12;
const BHOP_JUMP_STAM_COST = 10;
const MOVE_STAM_DELAY = 0.55;
const HW = 44,
  HH = 22,
  ZS = HW / 32,
  WALLH = 34 * ZS,
  Z_PX = 2 * HH; // 1.0 world Z = 44 px, so a 0.5 elevation step = 22 px (1 * HH)
