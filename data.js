// WhiskeyTunnels demo data. Every tunable value lives here.
// Names and descriptions of classes come from the Game Notes doc. All numbers and kits are PLACEHOLDERS to tune in the editor.
// The editor (editor.html) saves overrides to this browser's localStorage; the game merges them over these defaults.
window.WT_DEFAULTS = {
  classes: {
    knight:     { name: 'Galvanian Knight', blurb: 'Stoic yet noble, the knight hails from their country to rid the realm of filth - proving to Galvania of their innocence.', color: '#c9c4b4', hp: 120, stamina: 110, mana: 20, ink: 0, speed: 3.2, swordDamage: 16, sword: true, spells: false, glyphs: false, clerical: false },
    mage:       { name: 'Wandering Mage', blurb: "Wizened and in search of knowledge, the wizard desires the tomes of the dungeon - finally introducing the cure to their family's petrification.", color: '#4f86c6', hp: 70, stamina: 70, mana: 120, ink: 80, speed: 3.0, swordDamage: 7, sword: true, spells: true, glyphs: true, clerical: false },
    cleric:     { name: 'Adolescent Cleric', blurb: "Empathetic and idealistic, the cleric wishes to ail the dungeon's explorers - showing their adeptness as an apprentice.", color: '#e8d9b0', hp: 85, stamina: 80, mana: 110, ink: 0, speed: 3.1, swordDamage: 9, sword: true, spells: false, glyphs: false, clerical: true },
    darkpriest: { name: 'Dark Priest', blurb: 'Scheming and corrupt, the dark priest must find their old mentor and kill him - lest he furthers dark rumors and hexes.', color: '#7a2f2f', hp: 80, stamina: 75, mana: 100, ink: 70, speed: 3.0, swordDamage: 8, sword: true, spells: false, glyphs: true, clerical: true },
    barbarian:  { name: 'Barbarian', blurb: "Raw and hardy, the barbarian has to rip and tear through the dungeon - displaying that his bloodlust hasn't been lost.", color: '#b5652d', hp: 140, stamina: 130, mana: 0, ink: 0, speed: 3.4, swordDamage: 20, sword: true, spells: false, glyphs: false, clerical: false },
    carpenter:  { name: 'Carpenter', blurb: 'Oblivious and scared, the carpenter simply wishes to find his way home.', color: '#8a6a3a', hp: 90, stamina: 90, mana: 0, ink: 0, speed: 3.1, swordDamage: 11, sword: true, spells: false, glyphs: false, clerical: false },
  },
  sword: {
    staminaCost: 14, minVelocity: 0.4, staminaRegen: 30, reach: 1.35, windup: 0.16, recover: 0.22,
    blockCostPerDamage: 1.1, wrongGuardDamage: 0.5, parryWindow: 0.22, parryStun: 1.2,
  },
  forms: {
    attack:  { name: 'Attack form', damage: 1.3, speed: 1.2, blockCost: 1.4, maxStamina: 1.0 },
    defense: { name: 'Defense form', damage: 0.7, speed: 0.9, blockCost: 0.6, maxStamina: 1.3 },
  },
  spells: {
    manaRegen: 4,
    water: { mana: 14, damage: 10, slow: 0.5, slowTime: 2.5, speed: 9 },
    air:   { mana: 12, damage: 6, knockback: 7, speed: 12 },
    fire:  { mana: 16, damage: 16, burnTime: 3, speed: 10 },
    earth: { mana: 20, damage: 22, stun: 0.8, speed: 7 },
  },
  glyphs: {
    inkRegen: 3,
    light: { mana: 8, ink: 15, damage: 16, radius: 2.2, stun: 0.6, undeadMultiplier: 2 },
    dark:  { mana: 8, ink: 15, damage: 14, drain: 0.5, speed: 10 },
    burst: { mana: 10, ink: 25, damagePerHit: 9, radius: 2.6 },
  },
  clerical: { mana: 22, heal: 30, radius: 3.5, undeadDamage: 25 },
  enemies: {
    grunt:  { name: 'Grunt', hp: 22, speed: 2.6, size: 0.3, damage: 7, reach: 1.1, windup: 0.45, recover: 0.5, guard: 0.1, undead: false, ranged: false, color: '#6fae4a' },
    undead: { name: 'Undead', hp: 34, speed: 2.0, size: 0.32, damage: 11, reach: 1.25, windup: 0.55, recover: 0.6, guard: 0.2, undead: true, ranged: false, color: '#d8d0b8' },
    brute:  { name: 'Brute', hp: 70, speed: 1.5, size: 0.42, damage: 22, reach: 1.35, windup: 0.85, recover: 0.8, guard: 0.4, undead: false, ranged: false, color: '#8fa3b8' },
    archer: { name: 'Archer', hp: 18, speed: 2.0, size: 0.3, damage: 9, reach: 8, windup: 0.6, recover: 1.3, guard: 0, undead: false, ranged: true, color: '#c58a4a' },
  },
  floors: { enemyScalingPerFloor: 0.15, maxEnemiesPerRoom: 3, forestEnemies: 4 },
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
