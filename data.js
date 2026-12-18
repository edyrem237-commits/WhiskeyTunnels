// WhiskeyTunnels demo data. Every tunable number lives here.
// The editor (editor.html) saves overrides to this browser's localStorage; the game merges them over these defaults.
window.WT_DEFAULTS = {
  player: { hp: 100, speed: 150, potions: 1, potionHeal: 40, staminaRegen: 32, inkRegen: 5 },
  sword: {
    cutDamage: 14, thrustDamage: 13, cutRange: 46, thrustRange: 58,
    cutStamina: 12, thrustStamina: 14, parryStamina: 6, riposteMultiplier: 2,
    gatewardenParryWindow: 0.26, gatewardenBlock: 0.75,
    tempestParryWindow: 0.15, tempestMomentumPerHit: 0.18, tempestBlock: 0.45,
  },
  bow: { minDamage: 7, maxDamage: 30, drawTime: 0.85, minArrowSpeed: 420, maxArrowSpeed: 840 },
  glyphs: {
    boltDamage: 6, boltDamagePerPower: 18,
    wardAmount: 20, wardPerPower: 22, wardDuration: 7,
    flameDamage: 14, flameDamagePerPower: 16, flameRadius: 50, flameRadiusPerPower: 30,
    stormDamage: 12, stormDamagePerPower: 12, stormJumps: 3,
    inscribeCost: 20, inscribeCharges: 5, starfallCost: 25,
  },
  enemyScalingPerFloor: 0.15,
  enemies: {
    goblin:  { name: 'Goblin', hp: 20, speed: 125, size: 9, damage: 6, reach: 24, windup: 0.38, recover: 0.45, color: '#6fae4a' },
    duelist: { name: 'Skeleton duelist', hp: 38, speed: 90, size: 10, damage: 12, reach: 46, windup: 0.55, recover: 0.6, color: '#d8d0b8' },
    knight:  { name: 'Knight', hp: 64, speed: 62, size: 13, damage: 22, reach: 36, windup: 0.85, recover: 0.8, color: '#8fa3b8' },
    archer:  { name: 'Archer', hp: 18, speed: 85, size: 9, damage: 9, reach: 260, windup: 0.6, recover: 1.3, color: '#c58a4a' },
  },
};
window.WT_KEY = 'wt-data';
window.WT_merge = function merge(base, over){
  if (!over || typeof over !== 'object') return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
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
