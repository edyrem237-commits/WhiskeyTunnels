// Party members, enemies and the grid inventory data.
// ---------- party / entities ----------
/** Extra subclasses beyond each class's single `alternate`. */
const CLASS_EXTRA_SUBCLASSES = {
  ranger: {
    mage_musketeer: {
      items: 'musket, bandage x3, runegun_coat',
      name: 'Mage Musketeer',
      blurb:
        'Inscribes runes around the barrel of a loaded musket: explosive, piercing or a volley, up to three for one shot. Hits far harder than a plain musket, but takes much longer to set up.',
      color: '#7a68b0',
      aiDist: 'far',
      spike: '40% faster reload and the shot pierces 1 more enemy.',
    },
  },
  engineer: {
    glyph_engineer: {
      items: 'eng_hammer, glyph_eng_coat',
      name: 'Glyph Engineer',
      blurb:
        'Sets rune turrets and wards that shoot on their own. Cannot build the heaviest iron machines the Engineer mans by hand.',
      color: '#8a7ab8',
      hp: 75,
      meleeDamage: 0.65,
      meleeSpeed: 0.88,
      blockCost: 1.05,
      aiDist: 'far',
      spike: 'Automated glyph turrets reload 20% faster when two or more are active.',
    },
  },
};
function subclassProfile(cid, subclass) {
  const c = CL[cid];
  if (!c || !subclass || subclass === cid) return null;
  if (subclass === c.alternate) return Object.assign({ items: c.alternateItems }, c.alternateStats);
  const extra = CLASS_EXTRA_SUBCLASSES[cid] && CLASS_EXTRA_SUBCLASSES[cid][subclass];
  if (!extra) return null;
  const stats = cid === 'engineer' && subclass === 'glyph_engineer' ? c.glyphEngineerStats : null;
  return Object.assign({}, extra, stats || null);
}
/** Subclass ids offered in party setup (base class first). */
if (typeof WT_G !== 'undefined') WT_G.CLASS_EXTRA_SUBCLASSES = CLASS_EXTRA_SUBCLASSES;
function subclassOptions(cid) {
  const c = CL[cid];
  const out = [{ id: cid, name: c.name }];
  if (c.alternate) out.push({ id: c.alternate, name: (c.alternateStats || {}).name || c.alternate });
  const more = CLASS_EXTRA_SUBCLASSES[cid];
  if (more)
    for (const [id, def] of Object.entries(more)) if (!out.some(o => o.id === id)) out.push({ id, name: def.name });
  return out;
}
function subclassDisplayName(cid, subclass) {
  const prof = subclassProfile(cid, subclass);
  return (prof && prof.name) || CL[cid].name;
}
function startingItems(cid, subclass) {
  const prof = subclassProfile(cid, subclass);
  return prof ? prof.items : CL[cid].items;
}
function makeMember(
  {
    cid,
    subclass,
    gender,
    hair = null,
    hairColor = null,
    beard = 'none',
    mustache = 'none',
    eyes = null,
    eyeColor = 'default',
    brows = 'default',
    mouth = null,
    blemish = 'none',
    faceAcc = null,
  },
  ai
) {
  const c = Object.assign({}, CL[cid]); // each member has its own copy of the class stats, so skills can raise them
  c.items = startingItems(cid, subclass);
  const prof = subclassProfile(cid, subclass);
  if (prof) Object.assign(c, prof);
  const m = {
    team: 'party',
    cid,
    subclass,
    gender,
    c,
    ai,
    x: 0,
    y: 0,
    r: 0.3,
    hp: c.hp,
    maxhp: c.hp,
    sta: c.stamina,
    mana: c.mana,
    ink: c.ink,
    glyphCasts: {},
    face: 0,
    atk: null,
    blocking: false,
    blockDir: 'right',
    parryT: 0,
    recoilT: 0, // thrown back by a heavy hit
    guardT: 0, // how far into the guard stance (js/07-guard.js)
    guardHit: null, // the blow just caught, while its pose plays
    stunT: 0,
    slowT: 0,
    burn: 0,
    burnTick: 0,
    hurtT: 0,
    staT: 0,
    aiT: 0,
    castT: 0,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    sliding: false,
    slideT: 0,
    slideTrailT: 0,
    slideGraceT: 0,
    slideCdT: 0, // seconds until the next slide can start
    slideSp: 0, // sprint speed the current slide started from
    hopSp: 0, // speed a slide jump settles to in the air (0 = a plain jump)
    crouch: false,
    inWater: false, // wading (js/05-physics.js tickWater)
    sink: 0, // 0 dry .. 1 fully sunk in, eased for drawing
    crouchPose: 0, // 0 standing .. 1 crouched, eased for drawing
    coyoteT: 0,
    jumpBufT: 0,
    bhopChain: 0,
    kx: 0,
    ky: 0,
    dir: 'right',
    inv: [],
    gw: INV.width,
    gh: INV.height,
    reloads: {},
    standT: 0, // how long a standing Mage Musketeer has held the trigger
    runes: null, // runes on the Mage Musketeer's barrel (js/27-runes.js)
    loads: {}, // manual musket reload state per weapon id (js/27-musket.js)
    aimTime: null,
    aimBlend: 0, // musket pose blend: 0 = low ready, 1 = shouldered aim (js/07-combat.js)
    bayonetFixed: false, // musket bayonet mounted: LMB thrusts, shooting is off
    bayonetAction: null, // 'fixing' | 'removing' during the 1.0s bayonet animation
    bayonetTimer: 0, // seconds left in the current bayonet animation
    bayonetMeleeT: 0, // seconds left in the bayonet thrust animation (pauses musket reload)
    bayonetMeleeDur: 0.45,
    bayonetCd: 0, // cooldown between bayonet thrusts
    bayonetClose: false, // AI: going at an enemy with the bayonet
    bowDraw: null,
    bowDrawing: false,
    stride: 0,
    bob: 0, // walk bob offset in px (js/19-hair.js)
    hair: hair || null, // placeholder hairstyle id; null = default for gender and slot
    hairColor: hairColor || null,
    beard: beard || 'none',
    mustache: mustache || 'none',
    eyes: eyes || null,
    eyeColor: eyeColor || 'default',
    brows: brows || 'default',
    mouth: mouth || null,
    blemish: blemish || 'none',
    faceAcc: Array.isArray(faceAcc) ? faceAcc.slice(0, 3) : [],
    eq: { weapon: null, secondary: null, offhand: null, body: null },
    itemT: 0,
  };
  for (const [id, count] of parseList(c.items)) {
    const it = IT[id];
    for (let k = 0; k < count; k++) {
      if (it.type === 'weapon' && !m.eq.weapon) m.eq.weapon = id;
      else if (it.type === 'weapon' && !m.eq.secondary) m.eq.secondary = id;
      else if (it.type === 'light' && !m.eq.offhand) m.eq.offhand = id;
      else if (it.type === 'armor' && !m.eq.body) m.eq.body = id;
      else autoPlace(m, id);
    }
  }
  // everyone who has no ball of light carries a torch for L
  if (!orbUser(m) && m.eq.offhand !== 'torch' && !m.inv.some(e => e.id === 'torch') && IT.torch) autoPlace(m, 'torch');
  // spells: casters start with their one starter spell and learn the rest later
  // (the skill tree, js/50-skilltree.js, or campaign scrolls); unknown spells stay greyed out in the spell list
  if (m.eq.weapon && IT[m.eq.weapon] && IT[m.eq.weapon].shape === 'book' && !m.eq.secondary && IT.dagger)
    m.eq.secondary = 'dagger';
  const known = startingSpells(c);
  m.known = {};
  for (const id of known) m.known[id] = true;
  const n = Math.max(1, SP.slots || 8);
  const wheel = known.filter(id => !(SP[id] && SP[id].prayer)); // prayers are in the prayer book
  m.slots = Array.from({ length: n }, (_, i) => wheel[i] || null);
  m.mem = wheel.slice(n);
  m.spell = wheel[0] || null;
  const rtsDef = AI_CLASS_DEFAULTS[subclass] || AI_CLASS_DEFAULTS[cid] || AI_CLASS_DEFAULTS.knight;
  m.rts = { rank: rtsDef.rank, dist: c.aiDist || rtsDef.dist, allowed: Object.assign({}, rtsDef.allowed) };
  m.hand = 'weapon';
  m.healPick = HEALS[0] || null;
  m.level = 1;
  m.xp = 0;
  m.points = 0; // perk points; path and spell points are pathPts and treePts (js/50-skilltree.js)
  m.pathPts = 0;
  m.pointsMig = pointsMigFor(m);
  m.ranks = {};
  m.tree = {};
  m.treePts = 0;
  m.treeNew = false;
  m.mul = {
    damage: 0,
    armor: 0,
    manaRegen: 0,
    staminaRegen: 0,
    stamina: 0,
    swordDamage: 0,
    attackSpeed: 0,
    manaCost: 0, // spell cost reduction
    manaIdle: 0, // focused regen bonus after not casting for a while
    blockCost: 0, // block stamina cost reduction
    windup: 0, // wind-up time reduction
  };
  m.add = {
    staminaRegen: 0,
    manaOnKill: 0,
    overchannel: 0,
    parryWindow: 0,
    parryStun: 0,
    wrongGuard: 0,
    followWindow: 0,
    crouchArmor: 0,
    crouchSpeed: 0,
    sprintSave: 0,
    execute: 0,
    hpOnKill: 0,
    staOnKill: 0,
    flurryHits: 0,
    flurryCd: 0,
    rageTime: 0,
    chargeDist: 0,
    rageHpOnKill: 0,
    lowHpDamage: 0,
    burnSpread: 0,
    chainWindup: 0,
    burnKillMana: 0,
    idleCastDmg: 0,
    lowHealMana: 0,
    healSta: 0,
    reviveHaste: 0,
    inkOnKill: 0,
    infectBonus: 0,
    lowHpManaRegen: 0,
    voidGlyphHeal: 0,
    deployCd: 0,
    fortArmor: 0,
    repairSta: 0,
    fortExpose: 0,
    wardOnBeat: 0,
    songExtend: 0,
    playWalk: 0,
    accentExecute: 0,
    farShotBonus: 0,
    safeStaRegen: 0,
    markTime: 0,
    sprintShotBonus: 0,
  };
  m.sprintShot = false;
  m.traitLastEl = null;
  m.traitQuickCast = false;
  m.traitIdleCast = false;
  m.abilities = { swordFlurry: false, dualWield: false, wheelStrike: false };
  m.spikeDone = false;
  m.followT = 0;
  m.quickNockT = 0;
  m.activeAbility = null; // which unlocked V ability is equipped
  m.dualWieldOn = false;
  m.dualHand = 'weapon'; // which hand swings next while dual wielding
  m.abilityCd = { swordFlurry: 0 };
  m.flurry = null;
  return m;
}
// ---------- inventory (grid, rotatable) ----------
const dims = (id, rot) => (rot ? [IT[id].h, IT[id].w] : [IT[id].w, IT[id].h]);
function fits(m, id, rot, x, y, skip) {
  const [w, h] = dims(id, rot);
  if (x < 0 || y < 0 || x + w > m.gw || y + h > m.gh) return false;
  for (const e of m.inv) {
    if (e === skip) continue;
    const [ew, eh] = dims(e.id, e.rot);
    if (x < e.x + ew && x + w > e.x && y < e.y + eh && y + h > e.y) return false;
  }
  return true;
}
function autoPlace(m, id) {
  for (const rot of [0, 1])
    for (let y = 0; y < m.gh; y++)
      for (let x = 0; x < m.gw; x++)
        if (fits(m, id, rot, x, y)) {
          m.inv.push({ id, x, y, rot });
          return true;
        }
  return false;
}
/** "id x3, other" -> [['id', 3], ['other', 1]], keeping only known item ids. @returns {[string, number][]} */
/** A comma list of spell ids, keeping the ones that exist. */
const spellList = str =>
  String(str || '')
    .split(',')
    .map(t => t.trim())
    .filter(id => SP[id]);
function parseList(str) {
  /** @type {[string, number][]} */
  const out = [];
  for (const part of String(str || '').split(',')) {
    const mm = part.trim().match(/^([a-z0-9_]+)(?:\s*x\s*(\d+))?$/i);
    if (mm && IT[mm[1]]) out.push([mm[1], +mm[2] || 1]);
  }
  return out;
}
function addProp(type, tx, ty) {
  const d = PR[type];
  if (!d || map[ty * MW + tx] === undefined) return null;
  const p = { type, d, x: tx, y: ty, inv: [], gw: d.w, gh: d.h };
  if (!d.shop && rnd() >= LT.emptyChance) fillContainer(p, d.lootRolls || 0);
  p.coins = d.shop ? 0 : scaledCoins(d.coinsMin || 0, d.coinsMax || 0); // paid out when first opened
  map[ty * MW + tx] = 6;
  props.push(p);
  return p;
}
const propAt = (tx, ty) => props.find(p => p.x === tx && p.y === ty);
function nearProp(m) {
  let best = null,
    bd = 1.7;
  for (const p of props) {
    const d = Math.hypot(p.x + 0.5 - m.x, p.y + 0.5 - m.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}
const weaponId = m => (m.hand === 'weapon' || m.hand === 'secondary' ? m.eq[m.hand] : null);
const weapon = m => IT[weaponId(m)] || UN;
const ZERO_BODY = { armor: 0, stamina: 0, staminaRegen: 0, manaRegen: 0, manaCost: 0, speed: 0 };
/** Dynamic stat bonuses from equipped body clothing (`IT[m.eq.body]`). */
function bodyBonus(m) {
  const it = m && m.eq && m.eq.body ? IT[m.eq.body] : null;
  if (!it || it.type !== 'armor') return ZERO_BODY;
  return {
    armor: it.armor || 0,
    stamina: it.stamina || 0,
    staminaRegen: it.staminaRegen || 0,
    manaRegen: it.manaRegen || 0,
    manaCost: it.manaCost || 0,
    speed: it.speed || 0,
  };
}
const armor = m =>
  Math.min(
    0.9,
    bodyBonus(m).armor +
      (typeof characterOutfitBonus === 'function' ? characterOutfitBonus(m).armor : 0) +
      (m.mul ? m.mul.armor : 0) +
      (m.crouch && m.add ? m.add.crouchArmor || 0 : 0) +
      (typeof engineerFortArmor === 'function' ? engineerFortArmor(m) : 0) +
      buffVal(m, 'ward')
  );
// Dual Wield is on: primary and secondary weapons are held, one in each hand.
const dualWielding = m => !!(m.team === 'party' && m.dualWieldOn && m.abilities && m.abilities.dualWield);
// The off-hand weapon while dual wielding (the one not in the ready hand), or null when missing.
function dualOffId(m) {
  if (!dualWielding(m)) return null;
  const other = m.hand === 'secondary' ? 'weapon' : 'secondary';
  return m.eq[other] || null;
}
// Light is switched with L (toggleLight). Mages call a ball of light that follows them; everyone else burns a torch.
const orbUser = m => m.team === 'party' && (m.cid === 'mage' || m.subclass === 'mage_musketeer');
/** Fire is the element this member has more spells of than any other. */
function fireFocused(m) {
  const n = {};
  for (const id of [...(m.slots || []), ...(m.mem || [])])
    if (id && SP[id]) n[SP[id].element] = (n[SP[id].element] || 0) + 1;
  return !!n.fire && Object.entries(n).every(([el, c]) => el === 'fire' || c < n.fire);
}
/** 'fire' or 'white' while a ball of light follows m, else null. */
const orbOf = m => (m.lamp && orbUser(m) ? (fireFocused(m) ? 'fire' : 'white') : null);
const ORB_LIGHT = 3; // as far as a torch
// The torch stays in its slot but is stowed while both hands are busy.
const torchLit = m =>
  !!m.lamp &&
  !orbUser(m) &&
  !!m.eq.offhand &&
  m.hand !== 'instrument' &&
  !weapon(m).twoHanded &&
  !(dualWielding(m) && dualOffId(m));
const light = m => (orbOf(m) ? ORB_LIGHT : torchLit(m) ? IT[m.eq.offhand].light || 0 : 0);
/** Light or put out m's light, readying a torch from the pack if need be. */
function setLamp(m, on) {
  if (on && !orbUser(m) && !m.eq.offhand) {
    const torch = m.inv.find(e => IT[e.id].type === 'light');
    if (torch) equipFromGrid(m, torch);
  }
  m.lamp = !!on && (orbUser(m) || !!m.eq.offhand);
}
/** L: your light and your companions' lights go on or off together. Other players keep their own. */
function toggleLight() {
  if (!ctrl) return;
  const mine = party.filter(m => m === ctrl || (m.ai && !m.netRemote)),
    on = !mine.some(m => m.lamp); // off again even when you hold none yourself
  for (const m of mine) setLamp(m, on);
  sfx('ui_click');
  if (on && !ctrl.lamp) say(ctrl, 'No torch', '#b8b0a0');
  else if (on && light(ctrl) <= 0) say(ctrl, 'Hands full: the torch is stowed', '#b8b0a0');
  computeVis();
}
function useItem(m, entry) {
  const it = IT[entry.id];
  if (it.type === 'consumable') {
    if (m.hp >= m.maxhp && !(m.infection > 0)) {
      if (m === ctrl) {
        say(m, 'Already at full health', '#8c8578');
        sfx('ui_denied');
      }
      return false;
    }
    if (m === ctrl) sfx('heal_item');
    const h = Math.min(it.heal, m.maxhp - m.hp);
    m.hp += h;
    if (m.infection > 0) m.infection = Math.max(0, m.infection - WV.infection.itemPush);
    texts.push({ x: m.x, y: m.y, z: 1.3, s: '+' + fmtNum(shown(h, m)) + ' ' + it.name, c: '#7ee07e', t: 1 });
    m.inv.splice(m.inv.indexOf(entry), 1);
    return true;
  }
  if (it.type === 'scroll') return readScroll(m, entry);
  return equipFromGrid(m, entry);
}
function slotFor(it) {
  return it.type === 'weapon' ? 'weapon' : it.type === 'light' ? 'offhand' : it.type === 'armor' ? 'body' : null;
}
function readyHand(m, slot) {
  if (m.atk) return;
  if (slot === 'offhand' && !m.eq.offhand) {
    const torch = m.inv.find(e => IT[e.id].type === 'light');
    if (torch) equipFromGrid(m, torch);
  }
  if ((slot === 'secondary' || slot === 'offhand') && !m.eq[slot]) {
    say(m, slot === 'secondary' ? 'No secondary weapon' : 'No torch', '#b8b0a0');
    return;
  }
  if (m.hand !== slot) {
    m.aimTime = null;
    m.bowDraw = null;
    m.bowDrawing = false;
    m.blocking = false;
    m.parryT = 0;
    keys.mouse2 = false;
  }
  m.hand = slot;
  if (slot === 'offhand') m.lamp = true; // a torch held up is a lit one
  healDown = null;
  healRad = null;
}
function equipFromGrid(m, entry) {
  const slot = slotFor(IT[entry.id]);
  if (!slot) return false;
  const old = m.eq[slot];
  m.inv.splice(m.inv.indexOf(entry), 1);
  if (old && !autoPlace(m, old)) {
    m.inv.push(entry);
    if (m === ctrl) say(m, 'No room in the pack', '#8c8578');
    return false;
  }
  m.eq[slot] = entry.id;
  return true;
}
const HEALS = Object.keys(IT).filter(id => IT[id].heal); // anything that heals goes on the heal radial
function quickUse(m, id) {
  const e = m.inv.find(x => x.id === id);
  if (!e) {
    if (m === ctrl) say(m, 'No ' + IT[id].name.toLowerCase() + ' left', '#8c8578');
    return false;
  }
  return useItem(m, e);
}
/** Mana to fill, with a Max Mana blessing on. */
const maxMana = m => m.c.mana * (buffVal(m, 'maxMana') || 1);
const maxSta = m =>
  (m.c.stamina * (1 + (m.mul ? m.mul.stamina || 0 : 0)) +
    bodyBonus(m).stamina +
    (typeof characterOutfitBonus === 'function' ? characterOutfitBonus(m).stamina : 0)) *
  (buffVal(m, 'maxStamina') || 1);

function spawnEnemy(type, x, y, mult) {
  const b = EN[type],
    lvl = spawnLevel(),
    gear = tierGear(lvl),
    m = (mult || 1 + FL.enemyScalingPerFloor * Math.max(0, depth - 1)) * gear.health;
  ents.push({
    team: 'enemy',
    type,
    b,
    x,
    y,
    r: b.size,
    hp: b.hp * m,
    maxhp: b.hp * m,
    lvl,
    gear: gear.health,
    might: gear.might,
    sta: b.stamina ?? 40, // blocking drains it; at 0 the guard breaks (meleeHit)
    maxSta: b.stamina ?? 40,
    staT: 0,
    st: 'idle',
    t: 0,
    face: 0,
    dir: 'right',
    aggro: false,
    kx: 0,
    ky: 0,
    stunT: 0,
    slowT: 0,
    strikeStunT: 0,
    inWater: false,
    sink: 0,
    burn: 0,
    burnTick: 0,
    blocking: false,
    blockDir: 'left',
    flash: 0,
    zombie: type.startsWith('zombie'),
    look: Math.abs(Math.round((x * 7.3 + y * 13.7) * 10)), // which outfit and how its idle is timed (js/59-foeart.js)
    sx: x,
    sy: y,
    stuckT: 0,
  });
}
