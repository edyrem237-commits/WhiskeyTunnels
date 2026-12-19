// Data from data/*.json (loaded by js/boot.js), constants, settings and keybinds, canvas setup.
const D = WT_load(),
  PR = D.props,
  LT = D.loot,
  IT = D.items,
  UN = D.unarmed,
  INV = D.inventory,
  CL = D.classes,
  SW = D.sword,
  FM = D.forms,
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
  BU = D.build;
const PIECES = ['barricade', 'door', 'wall', 'ballista'];
const MAPS = window.WT_loadMaps ? WT_loadMaps() : {}; // authored maps from data/maps.json / the editor
let zSpawns = [];
const CLASS_IDS = Object.keys(CL);
const CT = Object.assign({ wheelDegreesPerNotch: 4, turnSmoothing: 0.85, altMode: 'hold' }, D.controls);
const SPELLS = Object.keys(SP).filter(k => SP[k] && typeof SP[k] === 'object'); // all spells in data/defaults.json
// Modular magic categories for the 2-tier Q radial. Only integrated categories/spells can be picked;
// locked or class-restricted entries stay visible and greyed out so nothing disappears.
const MAGIC_CATEGORIES = [
  {
    id: 'fire',
    name: 'Fire',
    color: '#ff8a3d',
    integrated: true,
    clericOnly: false,
    spells: ['firebolt', 'fireball', 'firewall'],
  },
  {
    id: 'clerical',
    name: 'Clerical',
    color: '#7ee07e',
    integrated: true,
    clericOnly: true,
    spells: ['simple_heal', 'fatigue_sapping', 'healing_prayer'],
  },
  { id: 'water', name: 'Water', color: '#4ba8e1', integrated: true, clericOnly: false, spells: ['water'] },
  { id: 'air', name: 'Air', color: '#cfd6de', integrated: false, clericOnly: false, spells: ['air'] },
  { id: 'earth', name: 'Earth', color: '#a0723c', integrated: false, clericOnly: false, spells: ['earth'] },
];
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
  carpenter: { rank: 0, dist: 'close', allowed: { melee: true, ranged: false, clerical: false, magic: false } },
  cleric: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: false, clerical: true, magic: false } },
  darkpriest: { rank: 1, dist: 'mid', allowed: { melee: true, ranged: false, clerical: true, magic: true } },
  mage: { rank: 2, dist: 'far', allowed: { melee: false, ranged: false, clerical: false, magic: true } },
  ranger: { rank: 2, dist: 'far', allowed: { melee: false, ranged: true, clerical: false, magic: false } },
};
// ---------- settings (Esc): keybinds and turning, saved in this browser ----------
const KB_DEFAULT = {
  up: 'w',
  down: 's',
  left: 'a',
  right: 'd',
  interact: 'f',
  magic: 'e',
  spellCycle: 'q',
  glyph: 'r',
  burst: 'g',
  inventory: 'tab',
  settings: 'escape',
  build: 'b',
  switchChar: '`',
  facingMode: 'alt',
  block: 'mouse2',
  sprint: 'shift',
  slide: 'control',
  jump: ' ',
  skills: 'l',
  mainWeapon: '1',
  secondaryWeapon: '2',
  torch: '3',
  healing: '4',
  bandage: 'z',
  ability: 'v',
  plant: 'p',
  nextWave: 'n',
  buildMaterial: 't',
  buildGrid: 'x',
  rotate: 'r',
  menu: 'h',
  rts: 'f1',
  perf: 'f3',
};
const KB_LABEL = {
  up: 'Move up',
  down: 'Move down',
  left: 'Move left',
  right: 'Move right',
  interact: 'Interact (open containers)',
  magic: 'Magic: hold to aim, let go to cast',
  spellCycle: 'Magic radial (spell slots)',
  glyph: 'Glyphs: hold for the spellbook',
  burst: 'Burst glyph',
  inventory: 'Inventory',
  settings: 'Settings',
  build: 'Build mode',
  switchChar: 'Change character',
  facingMode: 'Facing: cursor / wheel rotation',
  block: 'Block / parry',
  sprint: 'Sprint (hold; uses stamina)',
  slide: 'Slide / grind floor (hold; gains momentum)',
  jump: 'Jump (traverse 1 block up; bhop out of slide)',
  skills: 'Levels and skill tree',
  mainWeapon: 'Hotbar: primary weapon',
  secondaryWeapon: 'Hotbar: secondary weapon',
  torch: 'Hotbar: torch',
  healing: 'Hotbar: healing (hold for heal radial)',
  bandage: 'Use bandage',
  ability: 'Class ability',
  plant: 'Plant a seed',
  nextWave: 'Start next wave now',
  buildMaterial: 'Build: wood / iron',
  buildGrid: 'Build: grid / free',
  rotate: 'Rotate (held item or build piece)',
  menu: 'Party menu',
  rts: 'RTS teammate orders (F1 radial)',
  perf: 'Performance overlay',
};
let SET = {
  keys: Object.assign({}, KB_DEFAULT),
  altMode: CT.altMode,
  wheelStep: CT.wheelDegreesPerNotch,
  smoothing: CT.turnSmoothing,
  guardCtrlW: true,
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
  }
} catch (e) {}
const KB = SET.keys;
const saveSettings = () => {
  try {
    localStorage.setItem(
      'wt-settings-v1',
      JSON.stringify({ ...SET, skillKeyMigrated: true, mouseBlockMigrated: true })
    );
  } catch (e) {}
};
const keyName = k =>
  ({
    mouse2: 'RIGHT CLICK',
    ' ': 'SPACE',
    escape: 'ESC',
    '`': '~',
    tab: 'TAB',
    alt: 'ALT',
    shift: 'SHIFT',
    control: 'CTRL',
    enter: 'ENTER',
  })[k] || k.toUpperCase();
const normKey = e => {
  let k = e.key.toLowerCase();
  if (k === '~') k = '`';
  return k;
};
let wheelMode = false,
  faceTarget = null; // false: you face the cursor. true: the scroll wheel turns you
const cv = /** @type {HTMLCanvasElement} */ (document.getElementById('c'));
let ctx = cv.getContext('2d', { alpha: false }); // ctx is swapped while baking cached sprites (see bake() in 12-render.js)
let VW = 800,
  VH = 600;
function resize() {
  VW = cv.width = innerWidth;
  VH = cv.height = innerHeight;
}
addEventListener('resize', resize);
resize();
const HW = 44,
  HH = 22,
  ZS = HW / 32,
  WALLH = 34 * ZS; // half tile width/height in px, wall height
