// WhiskeyTunnels demo data. Every tunable value lives here.
// Names and descriptions of classes come from the Game Notes doc. All numbers and kits are PLACEHOLDERS to tune in the editor.
// The editor (editor.html) saves overrides to this browser's localStorage; the game merges them over these defaults.
window.WT_DEFAULTS = {
  classes: {
    knight:     { name: 'Galvanian Knight', blurb: 'Stoic yet noble, the knight hails from their country to rid the realm of filth - proving to Galvania of their innocence.', color: '#c9c4b4', hp: 120, stamina: 110, mana: 20, ink: 0, speed: 3.2, items: 'iron_sword, torch, bandage x3, knight_gear', sword: true, spells: false, glyphs: false, clerical: false, form: 'defense', skills: 'hp +10 x5, stamina +10 x5, armor +2% x5, damage +4% x5' },
    mage:       { name: 'Wandering Mage', blurb: "Wizened and in search of knowledge, the wizard desires the tomes of the dungeon - finally introducing the cure to their family's petrification.", color: '#4f86c6', hp: 70, stamina: 70, mana: 120, ink: 80, speed: 3.0, items: 'tome, bandage x2, health_potion, mage_robes', sword: true, spells: true, glyphs: true, clerical: false, form: 'defense', skills: 'mana +10 x5, ink +8 x5, manaRegen +10% x5, hp +6 x5' },
    cleric:     { name: 'Adolescent Cleric', blurb: "Empathetic and idealistic, the cleric wishes to ail the dungeon's explorers - showing their adeptness as an apprentice.", color: '#e8d9b0', hp: 85, stamina: 80, mana: 110, ink: 0, speed: 3.1, items: 'morning_star, cleric_robes', sword: true, spells: false, glyphs: false, clerical: true, form: 'defense', skills: 'mana +10 x5, manaRegen +10% x5, hp +8 x5, stamina +6 x5' },
    darkpriest: { name: 'Dark Priest', blurb: 'Scheming and corrupt, the dark priest must find their old mentor and kill him - lest he furthers dark rumors and hexes.', color: '#7a2f2f', hp: 80, stamina: 75, mana: 100, ink: 70, speed: 3.0, items: 'morning_star, health_potion x2, dark_priest_robes', sword: true, spells: false, glyphs: true, clerical: true, form: 'attack', skills: 'mana +10 x5, ink +8 x5, hp +8 x5, damage +4% x5' },
    barbarian:  { name: 'Barbarian', blurb: "Raw and hardy, the barbarian has to rip and tear through the dungeon - displaying that his bloodlust hasn't been lost.", color: '#b5652d', hp: 140, stamina: 130, mana: 0, ink: 0, speed: 3.4, items: 'two_handed_axe', sword: true, spells: false, glyphs: false, clerical: false, form: 'attack', skills: 'hp +12 x5, stamina +12 x5, damage +5% x5, speed +0.1 x3' },
    carpenter:  { name: 'Carpenter', blurb: 'Oblivious and scared, the carpenter simply wishes to find his way home.', color: '#8a6a3a', hp: 90, stamina: 90, mana: 0, ink: 0, speed: 3.1, items: 'one_handed_axe', sword: true, spells: false, glyphs: false, clerical: false, form: 'attack', skills: 'hp +8 x5, stamina +10 x5, speed +0.1 x3, damage +4% x5' },
  },
  // form: the one sword form this class uses (placeholder). skills: the class's skill tree, 'stat +amount xRanks' (hp, stamina, mana, ink, speed, damage %, armor %, manaRegen %, staminaRegen %). Placeholders: common stat increases only.
  // Starting items come from Game Notes. Grid sizes are placeholders except the sword (2x5, from Game Notes).
  items: {
    iron_sword:        { name: 'Iron sword', type: 'weapon', shape: 'sword', damage: 28, speed: 1.0, reach: 1.35, staminaCost: 14, twoHanded: false, w: 2, h: 5, color: '#cfd6de' },
    morning_star:      { name: 'Morning star', type: 'weapon', shape: 'mace', damage: 26, speed: 0.9, reach: 1.2, staminaCost: 15, twoHanded: false, w: 2, h: 4, color: '#9fb0c8' },
    two_handed_axe:    { name: 'Large two handed axe', type: 'weapon', shape: 'axe', damage: 26, speed: 0.72, reach: 1.55, staminaCost: 22, twoHanded: true, w: 2, h: 6, color: '#b8b0a0' },
    one_handed_axe:    { name: 'One handed axe', type: 'weapon', shape: 'axe', damage: 23, speed: 1.05, reach: 1.15, staminaCost: 12, twoHanded: false, w: 2, h: 3, color: '#b8b0a0' },
    tome:              { name: 'Tome', type: 'tool', w: 2, h: 2, color: '#7a5530' },
    torch:             { name: 'Torch', type: 'light', light: 3, w: 1, h: 3, color: '#ff8a3d' },
    bandage:           { name: 'Bandage', type: 'consumable', heal: 15, w: 1, h: 1, color: '#e9e4d4' },
    health_potion:     { name: 'Health potion', type: 'consumable', heal: 40, w: 1, h: 2, color: '#c63d3d' },
    knight_gear:       { name: 'Knight gear', type: 'armor', armor: 0.25, w: 3, h: 3, color: '#8fa3b8' },
    mage_robes:        { name: 'Mage robes', type: 'armor', armor: 0.05, w: 2, h: 3, color: '#4f86c6' },
    cleric_robes:      { name: 'Cleric robes', type: 'armor', armor: 0.08, w: 2, h: 3, color: '#e8d9b0' },
    dark_priest_robes: { name: 'Dark priest robes', type: 'armor', armor: 0.08, w: 2, h: 3, color: '#7a2f2f' },
  },
  // Containers in the world. Each has its own grid. Names are generic placeholders.
  props: {
    chest:  { name: 'Chest', w: 6, h: 4, color: '#7a5530', lootRolls: 3 },
    crate:  { name: 'Crate', w: 4, h: 4, color: '#8a6a3a', lootRolls: 2 },
    barrel: { name: 'Barrel', w: 3, h: 3, color: '#5b4128', lootRolls: 1 },
  },
  loot: { table: 'bandage x4, health_potion x2, torch, one_handed_axe, morning_star, iron_sword', propsPerRoom: 1.2, emptyChance: 0.25 },
  unarmed: { damage: 7, speed: 1.1, reach: 0.9, staminaCost: 8 },
  inventory: { width: 7, height: 7 },
  vision: { base: 7 },
  // Defaults for the player settings (Esc in game). Scroll up turns clockwise. turnSmoothing 0 = instant, 0.95 = very heavy (a stabilizer).
  controls: { wheelDegreesPerNotch: 4, turnSmoothing: 0.85, altMode: 'hold' },
  sword: {
    minVelocity: 0.4, staminaRegen: 30, windup: 0.16, recover: 0.22,
    blockCostPerDamage: 1.1, wrongGuardDamage: 0.5, parryWindow: 0.22, parryStun: 1.2,
  },
  forms: {
    attack:  { name: 'Attack form', damage: 1.3, speed: 1.2, blockCost: 1.4, maxStamina: 1.0 },
    defense: { name: 'Defense form', damage: 0.7, speed: 0.9, blockCost: 0.6, maxStamina: 1.3 },
  },
  spells: {
    manaRegen: 4,
    slots: 8, // spells on the radial bar (Q). Any more known spells go to spell memory
    // Q cycles through these in order. Fire spells are the designer's (fireball, firebolt, firewall); the firewall is drawn with the mouse.
    water:    { name: 'Water', element: 'water', mana: 14, damage: 10, slow: 0.5, slowTime: 2.5, speed: 9 },
    air:      { name: 'Air', element: 'air', mana: 12, damage: 6, knockback: 7, speed: 12 },
    fireball: { name: 'Fireball', element: 'fire', mana: 30, damage: 70, radius: 2.6, burnTime: 3, speed: 8 },
    firebolt: { name: 'Firebolt', element: 'fire', mana: 9, damage: 16, burnTime: 0, speed: 15 },
    // firewall (designer): hold Magic, then hold left click and drag to lay a static wall of fire. Passable. Costs manaPerTile for each tile of length laid, lasts duration seconds.
    firewall: { name: 'Firewall', element: 'fire', mana: 0, manaPerTile: 6, duration: 6, damagePerSecond: 12, burnTime: 1, maxRange: 8, speed: 0 },
    earth:    { name: 'Earth', element: 'earth', mana: 20, damage: 22, stun: 0.8, speed: 7 },
  },
  glyphs: {
    inkRegen: 3,
    light: { mana: 8, ink: 15, damage: 16, radius: 2.2, stun: 0.6, undeadMultiplier: 2 },
    dark:  { mana: 8, ink: 15, damage: 14, drain: 0.5, speed: 10 },
    burst: { mana: 10, ink: 25, damagePerHit: 9, radius: 2.6 },
  },
  clerical: { mana: 22, heal: 30, radius: 3.5, undeadDamage: 25 },
  // Enemy names are the designer's (Skeleton, Skeleton Archer, Skeleton Mage, Zombie). Stats are placeholders.
  // ranged enemies shoot "bolt": arrow, or a spell element (water, air, fire, earth) which applies that element's effect.
  // Tuned 2026-12-18 to the designer's targets: a zombie takes ~3 barbarian hits, ~5 knight hits, 6 firebolts (at full stamina).
  enemies: {
    grunt:  { name: 'Grunt', hp: 66, speed: 2.6, size: 0.3, damage: 7, reach: 1.1, windup: 0.45, recover: 0.5, guard: 0.1, undead: false, ranged: false, bolt: '', boltSpeed: 9, color: '#6fae4a' },
    undead: { name: 'Undead', hp: 100, speed: 2.0, size: 0.32, damage: 11, reach: 1.25, windup: 0.55, recover: 0.6, guard: 0.2, undead: true, ranged: false, bolt: '', boltSpeed: 9, color: '#d8d0b8' },
    brute:  { name: 'Brute', hp: 210, speed: 1.5, size: 0.42, damage: 22, reach: 1.35, windup: 0.85, recover: 0.8, guard: 0.4, undead: false, ranged: false, bolt: '', boltSpeed: 9, color: '#8fa3b8' },
    archer: { name: 'Archer', hp: 54, speed: 2.0, size: 0.3, damage: 9, reach: 8, windup: 0.6, recover: 1.3, guard: 0, undead: false, ranged: true, bolt: 'arrow', boltSpeed: 9, color: '#c58a4a' },
    skeleton:        { name: 'Skeleton', hp: 78, speed: 2.4, size: 0.28, damage: 9, reach: 1.15, windup: 0.5, recover: 0.55, guard: 0.15, undead: true, ranged: false, bolt: '', boltSpeed: 9, color: '#e6e0cc' },
    skeleton_archer: { name: 'Skeleton Archer', hp: 54, speed: 2.1, size: 0.28, damage: 8, reach: 8, windup: 0.55, recover: 1.2, guard: 0, undead: true, ranged: true, bolt: 'arrow', boltSpeed: 10, color: '#cfc6a8' },
    skeleton_mage:   { name: 'Skeleton Mage', hp: 66, speed: 1.9, size: 0.28, damage: 12, reach: 7, windup: 0.85, recover: 1.7, guard: 0, undead: true, ranged: true, bolt: 'fire', boltSpeed: 6.5, color: '#b9c4d8' },
    zombie:          { name: 'Zombie', hp: 95, speed: 1.25, size: 0.27, damage: 6, reach: 0.85, windup: 0.55, recover: 0.7, guard: 0, undead: true, ranged: false, bolt: '', boltSpeed: 9, color: '#7f9a6a' },
  },
  // mix: enemy id x weight. strongFromFloor: the ids listed in strong only spawn from that floor down.
  // Levels: XP from kills (enemy hp x xpPerEnemyHp, zombies x zombieXp), shared by the party. Each level gives skill points.
  levels: { maxLevel: 20, xpFirst: 40, xpGrowth: 1.35, pointsPerLevel: 1, xpPerEnemyHp: 0.2, zombieXp: 0.25 },
  floors: { enemyScalingPerFloor: 0.15, maxEnemiesPerRoom: 3, forestEnemies: 4, mix: 'grunt x3, undead x2, skeleton x3, skeleton_archer x2, skeleton_mage x1, archer x2, brute x1', strong: 'brute, skeleton_mage', strongFromFloor: 2 },
  // Zombie waves mode. Wave n has firstWave * growth^(n-1) zombies, up to maxPerWave.
  waves: { mapSize: 80, treeDensity: 0.16, clearRadius: 9, firstWave: 10, growth: 1.45, maxPerWave: 3000, maxAlive: 3000, spawnPerSecond: 40, spawnSecondsMax: 20, intermission: 30, hpPerWave: 0.04, healBetweenWaves: 0.5, rewardWood: 8, rewardWoodPerWave: 2, rewardIron: 2, rewardIronPerWave: 1 },
  // Wood comes from cutting trees (melee swings) and wave rewards; iron from wave rewards. Cut trees never regrow: plant seeds (P).
  resources: { startWood: 15, startIron: 0, startSeeds: 3, treeHp: 30, woodPerTree: 4, seedsMin: 1, seedsMax: 2, saplingGrowSeconds: 90 },
  // Fortifications (Z build mode). Iron costs iron and is stronger. Lengths/thickness in tiles, height in px.
  // maxOverlap: how much a new piece may overlap existing pieces (0-1). pathCostPerHp: how hard zombies try to walk around a piece instead of breaking it.
  build: {
    range: 7, refund: 0.5, maxOverlap: 0.2, pathCostPerHp: 0.08, rotateStepFree: 15,
    barricade: { name: 'Barricade', length: 1, thickness: 0.45, height: 14, woodCost: 3, woodHp: 60, ironCost: 2, ironHp: 160, blocksParty: true, blocksShots: false },
    door:      { name: 'Door', length: 1, thickness: 0.3, height: 30, woodCost: 5, woodHp: 80, ironCost: 3, ironHp: 220, blocksParty: false, blocksShots: true },
    wall:      { name: 'Wall', length: 1, thickness: 0.5, height: 34, woodCost: 6, woodHp: 140, ironCost: 4, ironHp: 380, blocksParty: true, blocksShots: true },
    // magical ballista: costs wood AND iron AND mana (taken from the party's mana), then fires by itself at the nearest enemy in range
    ballista:  { name: 'Ballista', length: 0.9, thickness: 0.9, height: 20, woodCost: 8, ironCost: 4, manaCost: 30, hp: 200, range: 10, reload: 1.1, damage: 32, boltSpeed: 16, pierce: 2, blocksParty: true, blocksShots: false, color: '#7fe3ff' },
  },
};
window.WT_KEY = 'wt-data-v2';
window.WT_merge = function merge(base, over){
  if (!over || typeof over !== 'object') return base;
  const out = { ...base };
  for (const k of Object.keys(over)) {
    if (!(k in base)) continue;
    out[k] = base[k] && typeof base[k] === 'object' ? merge(base[k], over[k]) : (typeof over[k] === typeof base[k] ? over[k] : base[k]);
  }
  return out;
};
window.WT_load = function(){
  let over = null; try { over = JSON.parse(localStorage.getItem(WT_KEY) || 'null'); } catch (e) {}
  return WT_merge(WT_DEFAULTS, over);
};
