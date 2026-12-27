// Loot, coins and traders: tiered class weapons in containers, coin and item drops on the ground, item values,
// and traders you buy from and sell to. Numbers live in data/defaults.json: `loot` (drops and tiers), `trade`
// (coins and traders), props.<id>.coinsMin/coinsMax, enemies.<id>.coinsMin/coinsMax and items.<id>.value.
// The story trader's spot and first visit are `trader` in data/story.json.
const TR = Object.assign(
  {
    currencyName: 'Coins',
    sellRate: 0.4,
    buyMarkup: 1,
    traderWeapons: 4,
    traderArmor: 2,
    traderTierAbove: 1,
    traderStock: '',
    freeplayTraderEvery: 2,
    devtestCoins: 500,
  },
  D.trade || {}
);
let coins = 0; // the party's shared purse
/** @type {{x: number, y: number, z: number, coins: number, item: string | null, t: number, full?: boolean, left?: boolean, vx?: number, vy?: number, vz?: number, a?: number, spin?: number, rest?: boolean, awake?: number}[]} */
let pickups = []; // coins and items lying on the floor

// ---------- tiers ----------
const clampTier = t => Math.max(1, Math.min(LT.maxTier || 10, Math.round(t)));
/** What coins scale with: the story visit count, else the dungeon floor (1 at the least). */
const lootLevel = () => Math.max(1, story ? story.visits : depth);
/** The weapon tier found here. In the campaign it follows your level within the land's power tier (js/54-scale.js). */
function lootBaseTier() {
  if (story) return clampTier(1 + ((depth > 0 ? landLevel() : leadLevel()) - 1) * PT.lootPerLevel);
  return clampTier(1 + Math.floor((lootLevel() - 1) * (LT.tierPerDepth ?? 0.75)));
}
/** A weapon tier around the base: sometimes one up, sometimes one down. */
function rollTier(bonus = 0) {
  let t = lootBaseTier() + bonus;
  if (rnd() < (LT.tierUpChance ?? 0.3)) t++;
  else if (rnd() < (LT.tierDownChance ?? 0.3)) t--;
  return clampTier(t);
}
/** @type {Record<string, string[]> | null} */
let weaponIndex = null;
/** Class weapons (not the sidearm dagger or pedestal items) grouped by weaponClass. */
function weaponsByClass() {
  if (weaponIndex) return weaponIndex;
  weaponIndex = {};
  for (const [id, it] of Object.entries(/** @type {Record<string, any>} */ (IT)))
    if (it.type === 'weapon' && it.tier && it.weaponClass && it.weaponClass !== 'sidearm')
      (weaponIndex[it.weaponClass] = weaponIndex[it.weaponClass] || []).push(id);
  return weaponIndex;
}
/** Whose weapons a member uses: their class's, but a Nun carries tomes, not maces. */
const weaponKit = m => (m.subclass === 'nun' ? 'mage' : m.cid);
/** A class to roll a weapon for: usually one in the party (classBias), else any class. */
function lootClass(bias = LT.classBias ?? 0.75) {
  const idx = weaponsByClass(),
    all = Object.keys(idx).filter(classOn);
  if (!all.length) return null;
  const mine = party.map(weaponKit).filter(c => idx[c]);
  if (mine.length && rnd() < bias) return mine[Math.floor(rnd() * mine.length)];
  return all[Math.floor(rnd() * all.length)];
}
/**
 * A class with two kinds of weapon (the Ranger's bows and muskets) has a ladder for each: the one its members hold.
 * Magic weapons go through `magicPool` instead.
 */
function ladderShape(cls, list, who = null) {
  const shapes = [...new Set(list.map(id => IT[id].shape))];
  if (shapes.length < 2) return shapes[0];
  const users = (who ? [who] : party).filter(m => weaponKit(m) === cls);
  const held = users
    .flatMap(m => [m.eq.weapon, m.eq.secondary])
    .map(id => IT[id] && IT[id].shape)
    .filter(s => shapes.includes(s));
  const pool = held.length ? held : shapes;
  return pool[Math.floor(rnd() * pool.length)];
}
/**
 * The ladder a caster's find comes from: mostly the kind of weapon they hold, sometimes the other. A Mage finds tomes
 * and the harmful staffs, a Nun tomes and Mercy, a Cleric maces and Mercy. Null for everyone else's weapons.
 */
function magicPool(cls, who = null) {
  if (cls !== 'mage' && cls !== 'cleric') return null;
  const all = weaponsByClass(),
    staff = id => IT[id].shape === 'staff',
    users = (who ? [who] : party).filter(m => weaponKit(m) === cls),
    plain = all[cls].filter(id => !staff(id));
  if (!users.length) return plain;
  const m = users[Math.floor(rnd() * users.length)],
    held = twistOf(m),
    other = FOCUS.otherChance;
  if (rnd() >= (held ? 1 - other : other)) return plain;
  const staffs = all[m.cid === 'mage' ? 'mage' : 'cleric'].filter(staff),
    twists = [...new Set(staffs.map(id => IT[id].twist))],
    twist = twists.includes(held) && rnd() >= other ? held : twists[Math.floor(rnd() * twists.length)];
  return staffs.filter(id => IT[id].twist === twist);
}
/** The class weapon closest to a tier on one ladder (ties broken at random), for `who` or anyone in the party. */
function pickWeapon(cls, tier, who = null) {
  const list = magicPool(cls, who) || weaponsByClass()[cls];
  if (!list) return null;
  const shape = ladderShape(cls, list, who);
  let best = null,
    bd = Infinity;
  for (const id of list) {
    if (IT[id].shape !== shape) continue;
    const d = Math.abs(IT[id].tier - tier) + rnd() * 0.5;
    if (d < bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}
function rollWeapon(bonus = 0, bias) {
  const c = lootClass(bias);
  return c ? pickWeapon(c, rollTier(bonus)) : null;
}
/** @type {Record<string, string[]> | null} */
let armorIndex = null;
/** Tiered clothing items grouped by armorClass. */
function armorsByClass() {
  if (armorIndex) return armorIndex;
  armorIndex = {};
  for (const [id, it] of Object.entries(/** @type {Record<string, any>} */ (IT)))
    if (it.type === 'armor' && it.tier && it.armorClass)
      (armorIndex[it.armorClass] = armorIndex[it.armorClass] || []).push(id);
  return armorIndex;
}
const ARMOR_PARENT = {
  bowman: 'knight',
  nun: 'cleric',
  musketeer: 'ranger',
  mage_musketeer: 'ranger',
  carpenter: 'engineer',
  glyph_engineer: 'engineer',
};
/** Display name for any clothing ladder (base class or subclass). */
function armorClassLabel(cls) {
  if (cls === 'musketeer') return 'Musketeer';
  if (ARMOR_PARENT[cls]) return subclassDisplayName(ARMOR_PARENT[cls], cls);
  return (CL[cls] && CL[cls].name) || cls;
}
/** Whose clothing ladder a member uses: its subclass if it has one, else the class id. */
const armorKit = m => (m.subclass && armorsByClass()[m.subclass] ? m.subclass : m.cid);
/** Whether a clothing ladder's parent class is enabled (`darkpriest` stays off while in CLASSES_OFF). */
const armorClassOn = c => classOn(ARMOR_PARENT[c] || c);
/** A clothing ladder to roll for: usually one in the party (classBias), else any enabled ladder. */
function armorLootClass(bias = LT.classBias ?? 0.75) {
  const idx = armorsByClass(),
    all = Object.keys(idx).filter(armorClassOn);
  if (!all.length) return null;
  const mine = party.map(armorKit).filter(c => idx[c]);
  if (mine.length && rnd() < bias) return mine[Math.floor(rnd() * mine.length)];
  return all[Math.floor(rnd() * all.length)];
}
/** The clothing item closest to a tier on one ladder (ties broken at random). */
function pickArmor(cls, tier) {
  const list = armorsByClass()[cls];
  if (!list) return null;
  let best = null,
    bd = Infinity;
  for (const id of list) {
    const d = Math.abs(IT[id].tier - tier) + rnd() * 0.5;
    if (d < bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}
function rollArmor(bonus = 0, bias) {
  const c = armorLootClass(bias);
  return c ? pickArmor(c, rollTier(bonus)) : null;
}
function tablePool(str) {
  const pool = [];
  for (const [id, n] of parseList(str)) for (let k = 0; k < n; k++) pool.push(id);
  return pool;
}
const tableItem = () => {
  const pool = tablePool(LT.table);
  return pool.length ? pool[Math.floor(rnd() * pool.length)] : null;
};

// ---------- containers ----------
/** Fill a container: each roll is a class weapon (weaponChance), clothing (armorChance), or an item from the table. */
function fillContainer(p, rolls) {
  const wc = LT.weaponChance ?? 0,
    ac = LT.armorChance ?? 0.12;
  for (let k = 0; k < rolls; k++) {
    const r = rnd();
    if (r < wc) {
      const w = rollWeapon();
      if (w && autoPlace(p, w)) continue;
    } else if (r < wc + ac) {
      const a = rollArmor();
      if (a && autoPlace(p, a)) continue;
    }
    const id = tableItem();
    if (id) autoPlace(p, id);
  }
}
const coinScale = () => 1 + (LT.coinsPerLevel ?? 0.2) * (lootLevel() - 1);
function scaledCoins(lo, hi) {
  if (!(hi > 0)) return 0;
  return Math.round((lo + rnd() * (hi - lo)) * coinScale());
}
/** A main chest: one or more weapons and clothing a tier up, the usual rolls, and a purse. */
function fillMainChest(chest, rolls) {
  chest.inv = [];
  for (let k = 0; k < (LT.mainChestWeapons ?? 1); k++) {
    const w = rollWeapon(LT.mainChestTierBonus ?? 1, 0.9);
    if (w) autoPlace(chest, w);
  }
  for (let k = 0; k < (LT.mainChestArmor ?? 1); k++) {
    const a = rollArmor(LT.mainChestTierBonus ?? 1, 0.9);
    if (a) autoPlace(chest, a);
  }
  fillContainer(chest, rolls);
  if (!chest.inv.length && IT.health_potion) autoPlace(chest, 'health_potion');
  chest.coins = scaledCoins(LT.mainChestCoinsMin ?? 30, LT.mainChestCoinsMax ?? 60);
}
/** Kinds of container the level generators may scatter (never traders or the waves' own). */
const lootPropKinds = () => Object.keys(PR).filter(k => !PR[k].shop && !PR[k].waveProp);

// ---------- coins and values ----------
/** What the purse is called: zombie waves pay points for kills into the same purse. */
const currency = () => (mode === 'waves' ? WV.points.name : TR.currencyName);
const itemValue = id => Math.max(0, Math.round((IT[id] && IT[id].value) || 0));
const buyPrice = id => Math.max(1, Math.round(itemValue(id) * (TR.buyMarkup ?? 1)));
const sellPrice = id => Math.floor(itemValue(id) * (TR.sellRate ?? 0.4));
function gainCoins(n, at, who) {
  if (!(n > 0)) return;
  coins += n;
  if (at) texts.push({ x: at.x, y: at.y, z: 1.5, s: '+' + n + ' ' + currency(), c: '#e3c26a', t: 1.1 });
  if (!who || who === ctrl) sfx('coin', at || ctrl);
}

// ---------- drops ----------
/** An enemy died: maybe coins, rarely an item, left on the floor where it fell. */
function dropCoins(x, y, z, n) {
  const pile = pickups.find(p => p.coins > 0 && p.z === z && Math.hypot(p.x - x, p.y - y) < SC.coinMergeTiles);
  if (pile) pile.coins += n;
  else pickups.push({ x, y, z, coins: n, item: null, t: 0 });
}
function enemyDrops(e) {
  const b = e.b || {};
  if (e.zombie) return;
  const z = e.z || 0;
  if (b.coinsMax > 0 && rnd() < (LT.enemyCoinChance ?? 0.6)) {
    const n = scaledCoins(b.coinsMin || 0, b.coinsMax);
    if (n > 0) dropCoins(e.x, e.y, z, n);
  }
  if (rnd() < (LT.enemyItemChance ?? 0)) {
    const r = rnd();
    const id = r < 0.4 ? rollWeapon() : r < 0.6 ? rollArmor() : tableItem();
    if (id) addFloorItem(id, e.x + 0.1, e.y + 0.1, z + 0.4, 1.2, 0.8, 2.4);
  }
}
/**
 * Pickups drift to a nearby party member and are collected on touch. Items only go to the member you control, and one
 * you dropped yourself waits for F or a click. An item nobody is drawing in moves by js/24-flooritems.js.
 */
function updatePickups(dt) {
  const R = LT.pickupRadius ?? 1.6;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.t += dt;
    if (grabbed && grabbed.p === p) continue; // in someone's hand
    if (p.item && (p.left || p.full || p.t < 0.35)) tickFloorItem(p, dt);
    if (p.left || p.t < 0.35) continue; // let it land first
    let who = null,
      bd = R;
    for (const m of party) {
      if (m.hp <= 0 || (p.item && m !== ctrl)) continue;
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < bd) {
        bd = d;
        who = m;
      }
    }
    if (!who) {
      if (p.item && !p.full) tickFloorItem(p, dt);
      continue;
    }
    if (bd < (p.full ? 0.75 : 0.4)) {
      if (p.item) {
        if (!autoPlace(who, p.item)) {
          if (!p.full) say(who, 'No room for ' + IT[p.item].name, '#b8b6b0', 0.9);
          p.full = true;
          continue;
        }
        texts.push({ x: who.x, y: who.y, z: 1.5, s: '+ ' + IT[p.item].name, c: '#f0ede4', t: 1.1 });
        sfx('inv_place', who);
      } else gainCoins(p.coins, who, who);
      pickups.splice(i, 1);
      continue;
    }
    if (p.full) continue;
    const k = Math.min(1, (7 * dt) / bd);
    p.x += (who.x - p.x) * k;
    p.y += (who.y - p.y) * k;
    p.z += ((who.z || 0) - p.z) * k;
    p.rest = false;
  }
}
/** Opening a container for the first time pays out its coins. */
function updateLoot(dt) {
  if (openProp && openProp.coins > 0) {
    gainCoins(openProp.coins, { x: openProp.x + 0.5, y: openProp.y + 0.5 });
    openProp.coins = 0;
  }
  if (grabbed) tickGrab(dt);
  updatePickups(dt);
}

// ---------- traders ----------
/** Put a trader at a tile and stock it: party-class weapons and clothing above the loot tier, plus the usual supplies. */
function addTrader(tx, ty, stock) {
  if (!PR.trader) return null;
  const p = addProp('trader', tx, ty);
  if (!p) return null;
  if (stock) p.inv = stock;
  else {
    p.inv = [];
    for (let k = 0; k < (TR.traderWeapons ?? 4); k++) {
      const w = rollWeapon(TR.traderTierAbove ?? 1, 1);
      if (w && !p.inv.some(e => e.id === w)) autoPlace(p, w);
    }
    for (let k = 0; k < (TR.traderArmor ?? 2); k++) {
      const a = rollArmor(TR.traderTierAbove ?? 1, 1);
      if (a && !p.inv.some(e => e.id === a)) autoPlace(p, a);
    }
    for (const [id, n] of parseList(TR.traderStock)) for (let k = 0; k < n; k++) autoPlace(p, id);
  }
  p.coins = 0;
  return p;
}
/** Dungeons: every Nth floor, a trader waits a few steps from where you arrive. */
function maybeDungeonTrader(cx, cy) {
  const every = TR.freeplayTraderEvery || 0;
  if (!every || depth <= 0 || depth % every) return null;
  for (let r = 3; r < 7; r++)
    for (const [dx, dy] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
      [r, r],
      [-r, -r],
    ]) {
      const x = cx + dx,
        y = cy + dy;
      if (x > 0 && y > 0 && x < MW - 1 && y < MH - 1 && map[y * MW + x] === 3 && !propAt(x, y)) return addTrader(x, y);
    }
  return null;
}
/** Buy one item from an open trader into the controlled member's satchel. */
function buyFromTrader(p, entry) {
  const m = ctrl,
    price = buyPrice(entry.id);
  if (p.inv.indexOf(entry) < 0) return false; // stale click: never splice(-1), which takes the last item
  if (coins < price) {
    say(m, 'Not enough ' + currency().toLowerCase() + ' (' + price + ')', '#b8b6b0');
    sfx('ui_denied');
    return false;
  }
  p.inv.splice(p.inv.indexOf(entry), 1);
  if (!autoPlace(m, entry.id)) {
    p.inv.push(entry);
    say(m, 'No room in the pack', '#b8b6b0');
    sfx('ui_denied');
    return false;
  }
  coins -= price;
  texts.push({ x: m.x, y: m.y, z: 1.5, s: '-' + price + ' ' + currency(), c: '#e3c26a', t: 1.1 });
  sfx('coin', m);
  return true;
}
/** Sell an item to an open trader; it goes on the trader's shelf if there is room. */
function sellToTrader(p, id) {
  const price = sellPrice(id);
  autoPlace(p, id);
  coins += price;
  texts.push({ x: ctrl.x, y: ctrl.y, z: 1.5, s: '+' + price + ' ' + currency(), c: '#e3c26a', t: 1.1 });
  sfx('coin', ctrl);
  return price;
}
