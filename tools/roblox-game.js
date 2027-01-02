// Converts the web game for the Roblox version (roblox/game/src/shared/data/): the numbers of the Knight, his sword, the
// zombies and the first waves, one Zombie Field, and the art, all asked from the running game so they can't drift apart.
// Party and zombies are filmed at FIGURE times the web pixels, with original colours, and stored as lossless DEFLATE.
//   node tools/roblox-game.js            everything
//   node tools/roblox-game.js field      also draws up a new field
//   node tools/roblox-game.js pics DIR   also saves the sheets as PNG to look at
//   node tools/roblox-game.js patch-numbers   tree, spell tiers, build, vision, dungeon, enemies, item sizes from defaults.json (no Playwright)
//   node tools/roblox-game.js patch-waves   Zombie Waves numbers and check.luau from the web game (Playwright)
//   node tools/roblox-game.js patch-kits    companions' level numbers, charge and combo from the web game (Playwright)
//   node tools/roblox-game.js patch-melee     meleeStyles, meleeClass, firstStrikeWind, dagger from defaults.json (no Playwright)
//   node tools/roblox-game.js squeeze    drop unused sheets and recompress (lossless, no Playwright)
//   node tools/roblox-game.js recompress rewrite sheets with the current codec (deflate; keeps packing)
//   node tools/roblox-game.js forts [DIR]    film fort pictures onto extra sheets (Playwright); optional PNG dump
//   node tools/roblox-game.js loadouts [DIR] film each class's hotbar slots (original item art) onto extra sheets
//   node tools/roblox-game.js frames [DIR]   film missing companion cut 1+4 and zombie walk 1,3,5,7 onto extra sheets
//   node tools/roblox-game.js classes [DIR]  film Ranger/Engineer/Bard at 2× (compact poses) and write Classes.luau
//   node tools/roblox-game.js foes [DIR]     film wave zombies + dungeon foes unclipped at 2×, plus furniture art
//   node tools/roblox-game.js foe-pose [DIR] extra idle/wind/strike/rec/dir cells onto new sheets (does not delete)
//   node tools/roblox-game.js looks [DIR]    feminine bodies, hair/beard overlays, armor, extra fall cells, airships
//   node tools/roblox-game.js faces [DIR]    eyes/mouth overlays (pixel-diff vs the gender default)
//   node tools/roblox-game.js clothes-diff   T2–T5 (+ subclass) difference layers vs the T1 film (Playwright)
//   node tools/roblox-game.js clothes        alias of clothes-diff
//   node tools/roblox-game.js clothes-mask   alias of clothes-diff (old recolor masks are not packed)
// Playwright is needed for a full run: npm i --no-save playwright
// Atlas.sheets may exceed 64: Panels loads coreSheets at boot and the rest on demand.
const fs = require('fs');
const path = require('path');
const { deflate, decodeDeflate } = require('./roblox-pixels.js');

const OUT = path.join(__dirname, '../roblox/game/src/shared/data');
const SEED = 7; // which Zombie Field
const WAVES = 60; // how many the test compares
const PARTY = 4; // most players
const SOUNDS = 'swing_sword swing_axe swing_mace hit_flesh block parry guard_break hurt winded jump step_grass step_snow step_stone step_wood zombie_groan zombie_attack zombie_death enemy_windup cast_fire fireball_boom flame_ignite flame_roar clerical level_up member_fall wave_start wave_clear heal_item ui_click container_open bow_shot arrow_shot ballista musket_shot musket_cock musket_snap draw_weapon build_place bard_lute bard_snare bard_protoguitar bard_fife bard_protosax bard_trumpet'.split(' '); // prettier-ignore
const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";
const FIGURE = 2; // party and zombies, in this many times the web game's pixels; Panels keeps the world size the same

/** Plain data as a Luau table (never writes JavaScript `undefined`). */
function luau(v, tab = '') {
  if (v === undefined) return 'nil';
  if (Array.isArray(v))
    return v.every(x => typeof x !== 'object')
      ? `{ ${v.map(x => luau(x)).join(', ')} }`
      : `{\n${v.map(x => `${tab}\t${luau(x, tab + '\t')},\n`).join('')}${tab}}`;
  if (v && typeof v === 'object')
    return `{\n${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${tab}\t${/^[a-z]\w*$/i.test(k) ? k : `[${JSON.stringify(k)}]`} = ${luau(x, tab + '\t')},\n`)
      .join('')}${tab}}`;
  return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v);
}
// Roblox takes no script over 200,000 letters, so a sheet's text is spread over several. A multiple of 8 letters keeps each
// (colour, length) pair whole.
const PART = 160000;
const save = (name, text) => fs.writeFileSync(path.join(OUT, name + '.luau'), NOTE + text + '\n');

/** In the page: `sword(me)` is every step of a member's combo. */
function addHelpers() {
  window.comboOf = me => {
    const sword = [];
    me.ai = true; // no cursor to aim at
    ents.length = 0;
    me.combo = null;
    for (let n = 0; n < meleeStyle(weapon(me)).steps.length; n++) {
      me.atk = null;
      me.sta = 1e6;
      startSwing(me, 'right');
      const a = me.atk;
      if (!a || me.combo.n !== n) throw new Error('combo step ' + n);
      me.combo.until = Infinity;
      sword.push({
      wind: a.wind, strike: a.strike, recover: a.rec, damage: a.dmg, reach: a.reach * (a.dir === 'thrust' ? 1.2 : 1), arc: a.arc,
      knockback: a.kb, land: a.fig.land, hitStop: a.fig.hitStop, forward: a.fig.forward, side: a.fig.side, thrust: a.dir === 'thrust',
    }); // prettier-ignore
    }
    me.atk = null;
    const style = meleeStyle(weapon(me));
    return { reset: style.reset, link: style.link, assist: style.assist.range, assistExtra: style.assist.extra, assistGap: style.assist.gap, assistSpacing: style.assist.spacing, steps: sword }; // prettier-ignore
  };
}

/** In the page: the companions of a run, with what every level gives them. */
function readCompanions(seed) {
  const SPELLS = [
    'fire_bolt',
    'fireball',
    'firebolt',
    'simple_heal',
    'big_heal',
    'healing_prayer',
    'fatigue_sapping',
    'smite',
  ]; // the ones they cast by themselves
  const kits = {};
  for (let level = 1; level <= LV.maxLevel; level++) {
    WT_DEV.load('waves-1', { level, seed });
    window.__game.paused = true;
    for (const m of party.slice(1)) {
      if (!kits[m.cid]) {
        const w = weapon(m),
          cl = CL[m.cid];
        kits[m.cid] = {
          name: m.c.name, size: m.r, distance: m.rts.dist, melee: !!m.rts.allowed.melee, blockCost: m.c.blockCost,
          swingCost: actionCost(m, w.staminaCost), swingPoints: w.staminaCost, reach: w.reach,
          charge: classAbilities(m).includes('shoulderCharge') ? w.damage * (m.c.meleeDamage || 1) * ABIL.shoulderCharge.damage : 0,
          hpPerLevel: cl.hpPerLevel, staminaPerLevel: cl.staminaPerLevel, manaPerLevel: cl.manaPerLevel,
          bandages: m.inv.filter(i => i.id === 'bandage').length, potions: m.inv.filter(i => i.id === 'health_potion').length,
          levels: [], combo: comboOf(m),
        }; // prettier-ignore
        // the costs are kept as points, out of the pool a cost is a share of
        kits[m.cid].swingCost = w.staminaCost;
        delete kits[m.cid].swingPoints;
      }
      const known = {};
      for (const id of SPELLS) if (spellKnown(m, id) && ownSpells(m.c).includes(id)) known[id] = true;
      kits[m.cid].levels.push({
        hp: m.maxhp, stamina: maxSta(m), mana: m.c.mana, speed: m.c.speed, armor: armor(m), damage: m.mul.damage, haste: m.mul.attackSpeed,
        windup: m.mul.windup, blockCost: m.mul.blockCost, manaRegen: manaRegenMul(m), manaCost: 1 - (m.mul.manaCost || 0), staminaRegen: m.add.staminaRegen || 0,
        parry: m.add.parryWindow || 0, parryStun: m.add.parryStun || 0, execute: m.add.execute || 0, hpOnKill: m.add.hpOnKill || 0, staOnKill: m.add.staOnKill || 0, spells: known,
      }); // prettier-ignore
    }
  }
  const spells = {};
  for (const m of party) for (const id of SPELLS) if (ownSpells(m.c).includes(id)) withMastery(m, id, () => (spells[id] = Object.fromEntries(Object.entries(SP[id]).filter(e => typeof e[1] === 'number')))); // prettier-ignore
  return {
    kits,
    spells,
    magic: { regen: SP.manaRegen, life: SPELL_LIFE, xpPerHeal: LV.xpPerHeal, potion: IT.health_potion.heal, cleaveArc: SPK().cleaveArc, cleaveReach: SPK().cleaveReach, burnTick: 0.5, burn: 3 },
    fire: { cap: FIRE_CAP, levels: ['low', 'med', 'high', 'xhigh'].map(k => ({ spread: FIRE_LEVELS[k].spreadMul, damage: FIRE_LEVELS[k].dmgMul })), forest: { catches: BIOME_PALETTE.forest.fireMult, spreads: BIOME_PALETTE.forest.fireRate }, snow: { catches: BIOME_PALETTE.snow.fireMult, spreads: BIOME_PALETTE.snow.fireRate } },
    charge: ABIL.shoulderCharge,
    throwingAxe: ABIL.throwingAxe,
    markTarget: ABIL.markTarget,
    runes: { max: RUNES.max, aiClose: RUNES.aiClose, aiFull: RUNES.aiFull },
    sight: 9,
    stride: AI_STRIDE,
    rage: RAGE,
    blast: AI_BLAST,
    steady: AI_STEADY,
    cleric: CLERIC_AI,
    distances: Object.fromEntries(Object.entries(AI_DIST).map(([k, d]) => [k, { min: d.min, max: d.max, ahead: -d.formOffset }])),
  }; // prettier-ignore
}

/** In the page: numbers and the map. */
function readGame({ WAVES, PARTY }) {
  const me = party[0];
  const combo = comboOf(me);
  // the rules work the waves out for themselves; these are what the web game makes of them, for test.luau to compare
  const check = [];
  for (let w = 1; w <= WAVES; w++) {
    wave = w;
    check.push({
      counts: Array.from({ length: PARTY }, (_, i) => waveSize(w, i + 1)),
      alive: waveMaxAlive(),
      health: waveHp(w) * EN.zombie.hp,
      bite: waveBite(w),
      level: waveLevel(w),
      tougher: tougherWave(w),
      xp: waveXp(),
      power: levelPower(w),
      xpNeed: xpNeed(w),
    });
  }
  wave = 0;
  const rules = { ...WV };
  const foe = id => {
    const { hp, speed, size, damage, reach, windup, recover } = EN[id];
    return { hp, speed, size, damage, reach, windup, recover };
  };
  const numbers = {
    knight: {
      hp: me.maxhp, stamina: maxSta(me), speed: me.c.speed, size: me.r, armor: armor(me), blockCost: me.c.blockCost,
      hpPerLevel: me.c.hpPerLevel ?? LV.hpPerLevel, staminaPerLevel: me.c.staminaPerLevel ?? LV.staminaPerLevel,
      swingCost: actionCost(me, weapon(me).staminaCost), sprint: D.sprint.speedMultiplier, sprintCost: D.sprint.staminaPerSecond, regen: SW.staminaRegen,
    },
    combo,
    guard: { cost: SW.blockCostPerDamage, parry: SW.parryWindow, parryStun: SW.parryStun, blockStun: SW.blockStun, breakStun: SW.guardBreakStun },
    pierce: { keep: SW.pierce.keep, min: SW.pierce.min },
    zombie: foe('zombie'),
    runner: foe('zombie_runner'),
    waves: rules,
    intensity: D.combatIntensity,
    bomber: foe('zombie_bomber'),
    armored: foe('zombie_armored'),
    minVelocity: SW.minVelocity,
    recoil: SW.recoil,
    wrongGuard: SW.wrongGuardDamage,
    stunLead: SW.blockStunLead,
    water: D.water.speedMultiplier,
    jump: { cost: JUMP_STAM_COST, delay: MOVE_STAM_DELAY, up: MOVE.jumpV ** 2 / 2 / MOVE.gravity, gravity: MOVE.gravity, bhopCost: BHOP_JUMP_STAM_COST },
    crouch: {
      speed: D.crouch.speedMultiplier, regen: D.crouch.staminaRegen, slideCooldown: D.crouch.slideCooldown, spread: D.crouch.spread,
      slideCost: SLIDE_STAM_COST, slideCostPerSec: SLIDE_STAM_PER_SEC, musketRecoil: D.crouch.musketRecoil, musketReload: D.crouch.musketReload,
    },
    slide: {
      maxMult: MOVE.maxMult, accel: MOVE.slideAccel, startMult: MOVE.slideStartMult, minMult: MOVE.slideMinMult,
      maxMultSpeed: MOVE.slideMaxMult, peakWindow: MOVE.slidePeakWindow, friction: MOVE.slideFriction,
      decayFriction: MOVE.slideDecayFriction, jumpGrace: MOVE.slideJumpGrace, jumpKeep: MOVE.slideJumpKeep,
      jumpBleed: MOVE.slideJumpBleed, downhillAccel: MOVE.downhillSlideAccel,
    },
    spellSlots: SP.slots || 8,
    build: (() => {
      const kinds = ['wall', 'gate', 'barricade', 'spikes', 'platform', 'steps', 'ballista', 'brazier', 'piano'];
      const out = {
        effortSeconds: BU.effortSeconds, repairPer100Hp: D.build.repairPer100Hp,
        pathCostPerHp: BU.pathCostPerHp, pathCostMin: BU.pathCostMin,
      };
      for (const k of kinds) {
        const d = BU[k];
        if (!d) continue;
        out[k] = {
          wood: d.woodCost || d.wood || 0, iron: d.ironCost || d.iron || 0, woodHp: d.woodHp, ironHp: d.ironHp, hp: d.hp,
          buildSeconds: d.buildSeconds, floor: !!d.floor, rise: d.rise || 0, stands: !d.floor,
          blocksParty: d.blocksParty !== false && !d.floor, blocksShots: !!d.blocksShots,
          woodDamage: d.woodDamage, ironDamage: d.ironDamage, every: d.every, wear: d.wear,
          range: d.range, reload: d.reload, damage: d.damage, boltSpeed: d.boltSpeed, pierce: d.pierce, light: d.light,
        };
      }
      return out;
    })(),
    vision: {
      near: D.vision.near, ahead: D.vision.ahead, coneDegrees: D.vision.coneDegrees,
      nightNear: D.vision.nightNear, nightAhead: D.vision.nightAhead,
      fogDay: D.vision.fogDay, fogNight: D.vision.fogNight, fogTorch: D.vision.fogTorch,
    },
    bandage: { heal: IT.bandage.heal, count: 3 },
    down: { time: DOWN.time, hold: DOWN.hold, reach: DOWN.reach, hp: DOWN.hp, hitSlow: DOWN.hitSlow, low: DOWN.low },
    scaling: { base: SC.base, weakest: SC.weakHitFloor, lag: SC.companionLag, reference: SC.staminaReference, refund: SC.killRefund, lootPerLevel: PT.lootPerLevel },
    tiers: { from: PT.from, curve: PT.curve, knockback: PT.knockback },
    resources: { wood: D.resources.startWood, iron: D.resources.startIron },
    levels: {
      max: LV.maxLevel, first: LV.xpFirst, growth: LV.xpGrowth, share: LV.teamXpShare, spike: LV.spikeLevel,
      followWindow: SPK().followWindow, followWindup: SPK().followWindup, pointsPerLevel: LV.pointsPerLevel,
      spellTierLevels: LV.spellTierLevels, tree: LV.tree,
      pathPointLevels: LV.pathPointLevels, spellPointLevels: LV.spellPointLevels,
    },
  }; // prettier-ignore

  const cells = f => {
    const rows = [];
    for (let y = 0; y < MH; y++) rows.push(Array.from({ length: MW }, (_, x) => f(y * MW + x, x, y)).join(''));
    return rows;
  };
  const letter = n => String.fromCharCode(n < 26 ? 97 + n : 39 + n);
  const field = {
    size: MW,
    // one letter a tile: . grass, * snow, = road, ~ water, w water under a bridge, # the edge of the world
    ground: cells(i => (map[i] === 1 ? '#' : map[i] === 11 ? (decks.has(i) ? 'w' : '~') : map[i] === 9 ? '=' : biome[i] === 1 ? '*' : '.')),
    // height in half steps
    height: cells(i => Math.round(elev[i] * 2)),
    // trees as letters, grasses and flowers as capitals and digits after them
    plants: cells(i => (map[i] === 2 ? letter(Math.max(0, flora[i] - 1)) : flora[i] >= PLANT0 && map[i] === 0 ? letter(26 + flora[i] - PLANT0) : '.')),
    spawns: zSpawns.map(p => [p[0], p[1]]),
  }; // prettier-ignore
  resetWaveKit();
  startWaveKit((MW >> 1) + 0.5, (MH >> 1) + 0.5, null);
  const post = props.find(p => p.type === 'supply_post');
  field.supply = post ? [post.x, post.y] : [(MW >> 1) + 6, MH >> 1];
  numbers.kit = { supply: field.supply };
  const loot = (() => {
    const weapons = {};
    const items = {};
    const start = { knight: weaponId(party[0]) };
    for (const m of party.slice(1)) start[m.cid] = weaponId(m);
    for (const cls of ['knight', 'mage', 'cleric', 'barbarian']) {
      const list = weaponsByClass()[cls] || [];
      weapons[cls] = list.map(id => ({ id, tier: IT[id].tier, shape: IT[id].shape }));
      if (!start[cls] && weapons[cls][0]) start[cls] = weapons[cls][0].id;
    }
    const seen = new Set();
    for (const cls of Object.keys(weapons)) for (const w of weapons[cls]) seen.add(w.id);
    seen.add('health_potion');
    seen.add('bandage');
    for (const [id, it] of Object.entries(IT)) {
      if (it && it.type === 'armor') seen.add(id);
    }
    for (const id of seen) {
      const it = IT[id];
      const armor = it.type === 'armor';
      const row = armor
        ? { name: it.name, type: it.type, tier: it.tier || 0 }
        : {
            name: it.name,
            type: it.type,
            tier: it.tier || 0,
            damage: it.damage || 0,
            speed: it.speed || 1,
          };
      if (it.reach != null) row.reach = it.reach;
      if (it.staminaCost != null) row.staminaCost = it.staminaCost;
      if (it.shape != null) row.shape = it.shape;
      if (it.heal != null) row.heal = it.heal;
      if (it.armor != null) row.armor = it.armor;
      if (it.w != null) row.w = it.w;
      if (it.h != null) row.h = it.h;
      if (it.color != null) row.color = it.color;
      if (it.weaponClass != null) row.weaponClass = it.weaponClass;
      if (it.armorClass != null) row.armorClass = it.armorClass;
      if (it.stamina != null) row.stamina = it.stamina;
      if (it.staminaRegen != null) row.staminaRegen = it.staminaRegen;
      if (it.manaRegen != null) row.manaRegen = it.manaRegen;
      if (it.manaCost != null) row.manaCost = it.manaCost;
      if (it.value != null) row.value = it.value;
      if (armor && it.speed != null) row.speed = it.speed;
      items[id] = row;
    }
    return { weapons, items, start, potionHeal: IT.health_potion.heal, maxTier: LT.maxTier };
  })();
  return { numbers, check, field, trees: TREE_IDS, plants: PLANT_IDS, loot };
}

/** In the page: every picture as { name, w, h, x, y (the feet), px }. */
function readArt(FIGURE) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (window.addArt = (name, canvas, x, y, trim = true, k = 1) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1; // prettier-ignore
    if (trim) {
      x0 = w;
      y0 = h;
      x1 = 0;
      y1 = 0; // prettier-ignore
      for (let i = 3, k = 0; i < px.length; i += 4, k++)
        if (px[i] > 40) {
          x0 = Math.min(x0, k % w);
          x1 = Math.max(x1, k % w);
          y0 = Math.min(y0, (k / w) | 0);
          y1 = Math.max(y1, (k / w) | 0); // prettier-ignore
        }
    }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({ name, w: cw, h: ch, x: x - x0, y: y - y0, k, px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data) }); // prettier-ignore
  });
  const snap = (window.snapArt = (name, w, h, ox, oy, scale, draw) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (scale !== 1) ctx.scale(scale, scale);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    add(name, c, ox * scale, oy * scale, true, scale);
    return c;
  });
  // ---- the Knight and his companions, in every one of eight directions
  weather.wind = 0;
  const all = party.slice();
  let me = all[0];
  let who = '';
  ents.length = 0;
  setTorch(false);
  ctrl = { ...me }; // the ring marks whoever you play, so play somebody else
  const pose = (name, face) => {
    me.x = me.y = me.z = 0;
    me.face = face;
    BAKED.delete('roblox');
    let picture;
    try {
      picture = snap(who + name, 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {}; // no guard sign over the head
        // drawEnt paints a 28x4 UI.paper streak on the ground while sliding (js/12-actors.js).
        // That mark sits on the floor in the web game; baking it glues an opaque white patch to the sprite.
        if (me.sliding) {
          const fillRect = ctx.fillRect;
          ctx.fillRect = (x, y, w, h) => {
            if (w === 28 && h === 4) return;
            return fillRect.call(ctx, x, y, w, h);
          };
        }
        drawEnt(me);
      });
    } catch (e) {
      if (!String(e.message || e).includes('nothing drawn')) throw e;
      return;
    }
    if (
      /^(idle_2|crouchidle0_2|crouch0_2|slide_[0-7])$/.test(name) ||
      (who && /^(idle_2|crouchidle0_2|slide_2)$/.test(name))
    ) {
      window.animProof = window.animProof || [];
      window.animProof.push({ name: who + name, url: picture.toDataURL('image/png') });
    }
  };
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();
  for (me of all) {
    who = me.cid === 'knight' ? '' : me.cid + '_';
    me.ai = true;
    party.length = 0;
    party.push(me);
    // Five cut cells for every swinging class (Mage never swings).
    const swings = me.cid === 'mage' ? 0 : meleeStyle(weapon(me)).steps.length;
    const moments = [0, 1, 2, 3, 4];
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      me.atk = null;
      me.blocking = false;
      me.guardT = 0;
      me.bobWalk = false;
      me.stride = 0;
      pose(`idle_${d}`, face);
      for (let f = 0; f < 6; f++) {
        me.bobWalk = true;
        me.vx = Math.cos(face) * 3;
        me.vy = Math.sin(face) * 3;
        me.leftStep = f >= 3;
        me.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(`walk${f}_${d}`, face);
      }
      me.bobWalk = false;
      me.vx = me.vy = me.stride = 0;
      me.sprint = true;
      me.bobWalk = true;
      for (let f = 0; f < 6; f++) {
        me.vx = Math.cos(face) * 5;
        me.vy = Math.sin(face) * 5;
        me.leftStep = f >= 3;
        me.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(`run${f}_${d}`, face);
      }
      me.sprint = false;
      me.bobWalk = false;
      me.vx = me.vy = me.stride = 0;
      // crouch and slide: js/24-characters.js lowers the torso by crouchPose and leans more while sliding
      me.crouch = true;
      me.crouchPose = 1;
      const crouchTime = time;
      for (let f = 0; f < 4; f++) {
        time = (f * Math.PI) / 6;
        pose(`crouchidle${f}_${d}`, face);
      }
      time = crouchTime;
      pose(`crouch_${d}`, face);
      me.bobWalk = true;
      for (let f = 0; f < 6; f++) {
        me.vx = Math.cos(face) * 1.6;
        me.vy = Math.sin(face) * 1.6;
        me.leftStep = f >= 3;
        me.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(`crouch${f}_${d}`, face);
      }
      me.bobWalk = false;
      me.sliding = true;
      me.vx = Math.cos(face) * 5;
      me.vy = Math.sin(face) * 5;
      pose(`slide_${d}`, face);
      me.sliding = false;
      me.crouch = false;
      me.crouchPose = 0;
      me.vx = me.vy = me.stride = 0;
      const savedTime = time;
      for (let f = 0; f < 4; f++) {
        time = (f * Math.PI) / 6;
        pose(`idle${f}_${d}`, face);
      }
      time = savedTime;
      me.hurtT = 1;
      me.flash = 1;
      pose(`hurt_${d}`, face);
      me.hurtT = 0;
      me.flash = 0;
      me.expression = 'aim';
      me.aimBlend = 1;
      pose(`cast0_${d}`, face);
      me.expression = 'attack';
      pose(`cast1_${d}`, face);
      me.expression = 'death';
      me.aimBlend = 0;
      pose(`down_${d}`, face);
      me.expression = 'hurt';
      me.crouchPose = 0.65;
      pose(`getup0_${d}`, face);
      me.crouchPose = 0.25;
      pose(`getup1_${d}`, face);
      me.crouchPose = 0;
      me.expression = null;
      me.blocking = true;
      me.guardT = 1;
      pose(`block_${d}`, face);
      me.blocking = false;
      me.guardT = 0;
      me.combo = null;
      for (let n = 0; n < swings; n++) {
        me.face = face;
        me.sta = 1e6;
        me.atk = null;
        startSwing(me, 'right');
        const a = me.atk;
        me.combo.until = Infinity;
        a.face = face;
        a.turn = 0;
        const at = [a.wind * 0.7, a.wind + a.strike * 0.3, a.wind + a.strike * 0.6, a.wind + a.strike * 0.95, a.wind + a.strike + a.rec * 0.45]; // prettier-ignore
        moments.forEach(k => {
          a.t = at[k];
          pose(`cut${n}${k}_${d}`, face);
        });
        me.swingFrom = {
          from: comboPose(a, a.wind + a.strike),
          fromEffort: swingEffort(a),
          fromCrouch: swingCrouch(a),
        };
      }
      me.atk = null;
      me.swingFrom = null;
    }
  }
  // ---- zombies: FoeArt.frame at 2×, trimmed so large LOOKS keep their heads and relative sizes
  const FOE_LEFT = 176,
    FOE_TOP = 240,
    FOE_BOTTOM = 34;
  const frameOf = (type, color, back, act, n, variant, flip) => {
    const L = FoeArt.looks[type],
      saved = L.size;
    L.size = saved * FIGURE;
    let f;
    try {
      f = FoeArt.frame(type, color, back, act, n, '\0hires', variant, flip);
    } finally {
      L.size = saved;
    }
    const size = saved * FIGURE;
    const sw = 2 * Math.ceil(FOE_LEFT * size);
    const sh = Math.ceil((FOE_TOP + FOE_BOTTOM) * size);
    const feet = Math.round(FOE_TOP * size);
    const x0 = sw / 2 - f.ox;
    const y0 = feet - f.oy;
    if (y0 <= 0.5 || x0 <= 0.5 || x0 + f.image.width >= sw - 0.5 || y0 + f.image.height >= sh - 0.5) {
      throw new Error(`clipped foe frame ${type} ${act}${n}`);
    }
    return f;
  };
  for (const [look, type, variant] of [
    [0, 'zombie', 0],
    [1, 'zombie', 1],
    [2, 'zombie_runner', 0],
    [3, 'zombie_bomber', 0],
    [4, 'zombie_armored', 0],
  ])
    for (const back of [false, true])
      for (const flip of [false, true]) {
        // Even walk cells stay at k 0..3 so combat k 4..9 do not shift. Odds are additive `_w{n}`.
        [
          ['walk', 0],
          ['walk', 2],
          ['walk', 4],
          ['walk', 6],
          ['wind', 3],
          ['strike', 1],
          ['hurt', 0],
          ['fall', 0],
          ['fall', 2],
          ['fall', 4],
        ].forEach(([act, n], k) => {
          const f = frameOf(type, EN[type].color, back, act, n, variant, flip);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_${k}`, f.image, f.ox, f.oy, true, FIGURE);
        });
        [1, 3, 5, 7].forEach(n => {
          const f = frameOf(type, EN[type].color, back, 'walk', n, variant, flip);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_w${n}`, f.image, f.ox, f.oy, true, FIGURE);
        });
      }
  // ---- trees and plants, on grass and on snow
  for (let s = 0; s < 2; s++) {
    biome.fill(s);
    TREE_IDS.forEach((id, k) => {
      const T = TREES[id],
        b = treeBox(T);
      BAKED.delete('roblox');
      add(`tree${k}_${s}`, bake('roblox', b.half * 2, b.up + b.down, b.half, b.up - HH, () => drawTreeKind(T, 1, !!s)), b.half, b.up); // prettier-ignore
    });
    PLANT_IDS.forEach((id, k) => {
      const P = PLANTS[id],
        up = Math.ceil(P.height * Z_PX * 1.2) + 8;
      BAKED.delete('roblox');
      add(`plant${k}_${s}`, bake('roblox', HW * 2 + 24, HH * 2 + up + 6, HW + 12, up, () => drawPlantKind(P, 1, s, 0, 0)), HW + 12, up + HH); // prettier-ignore
    });
  }
  window.artMade = out;
  return out;
}

/**
 * In the page: fire, spells, blows and blessings, filmed frame by frame while the web game's own code plays them. Each is
 * filmed once for every power tier it looks different in. Large ones are kept at half size.
 */
function readEffects() {
  const out = window.artMade;
  out.length = 0;
  const films = {};
  // the middles of update() and render(), which move and draw the effects
  const cut = (f, from, to) => {
    const t = f.toString(),
      a = t.indexOf(from),
      b = t.indexOf(to, a);
    if (a < 0 || b < 0) throw new Error('the web game changed: ' + from);
    return t.slice(a, b);
  };
  const step = new Function('dt', cut(tickFx, 'for (const f of fx) {', 'for (const t of texts)'));
  const under = new Function(cut(render, "for (const f of fx)\n    if (f.kind === 'ring')", 'drawDelveGround();'));
  const above = new Function(cut(render, 'for (const f of fx) {', '// texts'));
  const X = 8,
    Y = 8;
  /** Draws with X, Y in the middle, and keeps the picture shrunk to a share `k` of its size. */
  function shot(name, k, draw) {
    BAKED.delete('roblox');
    const big = bake('roblox', 900, 800, 450, 560, () => {
      camSX += sxOf(X, Y) - 450;
      camSY += syOf(X, Y) - 560;
      draw();
    });
    let c = big;
    if (k < 1) {
      c = document.createElement('canvas');
      c.width = big.width * k;
      c.height = big.height * k;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(big, 0, 0, c.width, c.height);
    }
    // the last wisps may leave nothing to see
    const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let any = false;
    for (let i = 3; i < px.length && !any; i += 4) any = px[i] > 40;
    if (!any) return false;
    window.addArt(name, c, 450 * k, 560 * k, true, k);
    return true;
  }
  function film(name, { seconds, frames, k = 1, start }) {
    fx.length = 0;
    zones.length = 0;
    // the same dice every time, so the pictures only change when the art does
    const dice = Math.random;
    rnd = seededDice(7);
    let seed = 7;
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    start();
    let n = 0;
    for (let i = 0; i < frames; i++) {
      time = 10 + (i * seconds) / frames;
      for (let q = 0; q < 4; q++) step(seconds / frames / 4);
      if (!shot(`${name}_${n}`, k, () => (under(), above()))) break;
      n++;
    }
    Math.random = dice;
    films[name] = { frames: n, seconds: (seconds * n) / frames };
  }
  const cycle = (name, seconds, frames, k, draw) => {
    for (let i = 0; i < frames; i++) {
      time = 10 + (i * seconds) / frames;
      shot(`${name}_${i}`, k, draw);
    }
    films[name] = { frames, seconds };
  };
  map.fill(0);
  elev.fill(0);
  seen.fill(1);
  vis.fill(1);
  weather.wind = weather.rain = 0;
  // a wide glow would only show as a square round the picture
  const glow = drawGlow;
  window.drawGlow = (x, y, r, stops, alpha, add = true) => (r < 40 || !add) && glow(x, y, r, stops, alpha, add);
  const LOOKS = PT.from.map((_, i) => i + 1);
  const away = { vx: 1, vy: 0 };
  // ---- fire that burns on
  const at = () => toScreenZ(X, Y, 0);
  for (const [i, level] of ['low', 'med', 'high', 'xhigh'].entries())
    cycle(`fire${i + 1}`, 0.9, 8, i > 1 ? 0.7 : 1, () => drawFlameCluster(at().x, at().y, level, 3, 1, 0.95, 0));
  for (const [t, look] of LOOKS.entries()) {
    const tier = t + 1;
    // one blob of the stream, from the hand to the end of its flight
    for (const seed of [1, 4]) {
      const name = `stream${tier}${seed === 1 ? 'a' : 'b'}`;
      for (let i = 0; i < 6; i++) shot(`${name}_${i}`, tier > 1 ? 0.7 : 1, () => drawFlamePuff({ x: X, y: Y, z: 0, h: 0, t: 1 - (i + 0.5) / 6, dur: 1, size: 0.85, seed, look: Math.max(look, Math.min(3, SP.firebolt.tier || 1)) })); // prettier-ignore
      films[name] = { frames: 6, seconds: 0.39 };
    }
    // ---- what flies, in eight directions
    for (const [id, kind] of [
      ['fire_bolt', 'fire'],
      ['fireball', 'fire'],
      ['smite', 'clerical'],
    ])
      // prettier-ignore
      for (let d = 0; d < 8; d++) {
        const s = SP[id],
          a = (d * Math.PI) / 4;
        const p = { x: X, y: Y, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, team: 'party', kind, spell: id, form: true, life: 1, r: s.size || (s.form === 'ball' ? 0.26 : 0.16), aoe: s.form === 'ball' ? s.radius : 0, look: s.tier === 1 && look < 2 ? 1 : Math.max(look, s.tier || 1), age: 1, traveled: 3 }; // prettier-ignore
        time = 10.3;
        shot(`${id}${tier}_${d}`, 1, () => drawProj(p));
      }
    // ---- what happens once
    const hit = (kind, spell, aoe) => ({ x: X, y: Y, ...away, kind, spell, aoe, look: Math.max(look, SP[spell].tier || 1), r: 0.16, team: 'party', src: party[0], life: 0 }); // prettier-ignore
    if (tier > 1) {
      film(`fire_bolt_hit${tier}`, {
        seconds: 0.7,
        frames: 7,
        k: 0.6,
        start: () => powerImpact(hit('fire', 'fire_bolt', 0)),
      });
      film(`smite_hit${tier}`, {
        seconds: 0.7,
        frames: 7,
        k: 0.6,
        start: () => powerImpact(hit('clerical', 'smite', 0)),
      });
    }
    film(`fireball_hit${tier}`, {
      seconds: 1.2,
      frames: 11,
      k: 0.5,
      start: () => {
        const p = hit('fire', 'fireball', SP.fireball.radius);
        fx.push({ kind: 'ring', x: X, y: Y, r: p.aoe, t: 0.5, c: ELCOL.fire });
        emitFireFx(X, Y, 10);
        fxImpact('fire', X, Y, p.aoe);
        if (p.look >= 2) powerBlast(p);
      },
    });
    const holy = Math.max(look, SP.big_heal.tier || 1);
    film(`bless${tier}`, {
      seconds: 1.2,
      frames: 9,
      k: 0.6,
      start: () => {
        const r = 0.8;
        fx.push({ kind: 'ring', x: X, y: Y, r, t: 0.5, c: ELCOL.clerical });
        fxImpact('clerical', X, Y, r);
        if (holy >= 2) powerBlessing(X, Y, holy);
      },
    });
  }
  film('prayer', { seconds: 1.2, frames: 9, k: 0.5, start: () => {
    const r = SP.healing_prayer.radius;
    fx.push({ kind: 'ring', x: X, y: Y, r, t: 0.55, c: '#7ee07e' });
    fxImpact('clerical', X, Y, r);
  } }); // prettier-ignore
  film('refresh', { seconds: 0.5, frames: 5, k: 0.6, start: () => fx.push({ kind: 'ring', x: X, y: Y, r: SP.fatigue_sapping.radius, t: 0.5, c: '#f3c76a' }) }); // prettier-ignore
  film('blast', { seconds: 1.2, frames: 11, k: 0.5, start: () => {
    fx.push({ kind: 'ring', x: X, y: Y, r: WV.bomber.blastRadius, t: 0.5, c: '#ff8a3d' });
    emitFireFx(X, Y, 10);
    fxImpact('fire', X, Y, WV.bomber.blastRadius);
  } }); // prettier-ignore
  film('burn', { seconds: 0.8, frames: 6, k: 0.8, start: () => emitFireFx(X, Y, 2) });
  film('cast_fire', { seconds: 0.6, frames: 6, k: 0.8, start: () => fxCast({ x: X, y: Y, z: 0 }, 'fire', 0) });
  film('cast_clerical', { seconds: 0.6, frames: 6, k: 0.8, start: () => fxCast({ x: X, y: Y, z: 0 }, 'clerical', 0) });
  film('hit', { seconds: 0.4, frames: 5, start: () => fxHitSparks(X, Y, 20, 0, 8, 0) });
  film('block', { seconds: 0.5, frames: 6, start: () => {
    fxHitSparks(X, Y, 20, 0, 14, 0);
    fx.push({ kind: 'spark', x: X, y: Y, t: 0.2 });
  } }); // prettier-ignore
  film('parry', { seconds: 0.5, frames: 6, k: 0.8, start: () => {
    fxRing(X, Y, 0.12, 1.05, 3, '#7fe3ff', 0.32, 0);
    fxGlint(X, Y, 22, 22, '#fffdf0', 0, 0.16);
    fxHitSparks(X, Y, 20, 0, 18, 0);
    fx.push({ kind: 'spark', x: X, y: Y, t: 0.3 });
  } }); // prettier-ignore
  film('broken', { seconds: 0.5, frames: 6, k: 0.8, start: () => {
    fxRing(X, Y, 0.15, 1.1, 3.2, '#ff6b6b', 0.35, 0);
    fxHitSparks(X, Y, 20, 0, 16, 0);
    fx.push({ kind: 'spark', x: X, y: Y, t: 0.3 });
  } }); // prettier-ignore
  film('dust', { seconds: 0.4, frames: 5, start: () => fx.push({ kind: 'puff', x: X, y: Y, t: 0.4, c: '#d8d0b8' }) });
  fx.length = 0;
  window.drawGlow = glow;
  return { pics: out, films, tiers: PT.from };
}

/** In the page: the lettering, the damage numbers, the class emblems and the pictures in the belt. */
async function readScreen(noBelt) {
  const out = window.artMade;
  out.length = 0;
  await Promise.all(['48px Cormorant', '48px "Germania One"', '48px "Metal Mania"'].map(f => document.fonts.load(f)));
  const paper = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  // white, to be tinted; each stands on its line, with its pen where it starts
  const SIZE = 48,
    advance = {};
  for (const ch of Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '×·—◆') {
    const c = paper(120, 100),
      g = c.getContext('2d');
    g.font = SIZE + 'px Cormorant';
    g.fillStyle = '#fff';
    g.fillText(ch, 30, 60);
    advance[ch] = Math.round(g.measureText(ch).width * 10) / 10;
    if (ch !== ' ') window.addArt('letter_' + ch.codePointAt(0), c, 30, 60);
  }
  const numbers = {};
  for (const [kind, color] of [
    ['hit', '#fff'],
    ['fire', ELCOL.fire],
    ['hurt', '#e14b4b'],
    ['plate', NUMBER_DULL],
  ])
    // prettier-ignore
    for (let look = 0; look < NUMBER_LOOKS.length; look++) {
      const sheet = numberSheet(look, color),
        k = (NUMBER_LOOKS[look].px * 1.4) / NUMBER_BAKE,
        at = {};
      for (const ch of '0123456789,-') {
        const [x, adv] = sheet.at[ch],
          w = Math.ceil(adv) + NUMBER_PAD * 2,
          c = paper(Math.ceil(w * k), Math.ceil(sheet.back.height * k)),
          g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        for (const layer of [sheet.back, sheet.front]) g.drawImage(layer, x, 0, w, sheet.back.height, 0, 0, w * k, sheet.back.height * k); // prettier-ignore
        window.addArt(`number_${kind}${look + 1}_${ch.charCodeAt(0)}`, c, NUMBER_PAD * k, (NUMBER_PAD + NUMBER_BAKE * 0.8) * k); // prettier-ignore
        at[ch] = Math.round(adv * k * 10) / 10;
      }
      numbers[look + 1] = { size: NUMBER_LOOKS[look].px, scale: 1.4, advance: at };
    }
  for (const id of ['knight', 'mage', 'cleric', 'barbarian', 'ranger', 'engineer', 'bard']) {
    await gameArt[id].decode();
    const c = paper(64, 64),
      g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(gameArt[id], 0, 0, 64, 64);
    window.addArt('emblem_' + id, c, 0, 0, false);
  }
  // the belt's slots for the weapon and for bandages, as the web game paints them, without their words
  if (noBelt) return { pics: out }; // the belt needs a party in play
  const main = ctx,
    c = paper(VW, VH),
    b = beltWidth() / 4;
  ctx = c.getContext('2d');
  ctx.fillText = () => {};
  state = 'play';
  ctrl = window.everyone[0];
  ctrl.healPick = 'bandage';
  drawHotbar();
  for (const [name, pick, i] of [
    ['slot_weapon', null, 0],
    ['slot_bandage', 'bandage', 3],
    ['slot_potion', 'health_potion', 3],
  ]) {
    if (pick) ctrl.healPick = pick;
    if (pick) drawHotbar();
    const cut = paper(b, 58);
    cut.getContext('2d').drawImage(c, beltLeft() + i * b, beltTop() + 46, b, 58, 0, 0, b, 58);
    window.addArt(name, cut, 0, 0, false);
  }
  ctx = main;
  const snapProp = (type, open) => {
    const p = { type, x: 0, y: 0, d: PR[type] };
    time = 10;
    BAKED.delete('roblox');
    const picture = bake('roblox', 220, 200, 110, 168, () => drawContainer(p, open));
    window.addArt(`prop_${type}${open ? '_open' : ''}`, picture, 110, 168);
  };
  snapProp('supply_post', false);
  snapProp('gamble_chest', false);
  snapProp('gamble_chest', true);
  return { pics: out, letters: { size: SIZE, advance }, numbers: Object.values(numbers) };
}

/** In the page: seamless ground, looked at from straight above. The web game's floor of 8 by 8 tiles, turned back from its slant. */
function readGround() {
  const N = 8,
    SIZE = 256;
  const grounds = {};
  for (const [name, tile, b] of [
    ['grass', 0, 0],
    ['snow', 0, 1],
    ['road', 9, 0],
    ['water', 11, 0],
  ]) {
    map.fill(tile);
    biome.fill(b);
    flora.fill(0);
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 800;
    const main = ctx,
      sx = camSX,
      sy = camSY,
      x0 = 40,
      y0 = 40;
    ctx = c.getContext('2d');
    camSX = VW / 2 + (x0 - y0) * HW - 800;
    camSY = VH / 2 + (x0 + y0) * HH - 40;
    for (let y = y0 - 1; y <= y0 + N; y++)
      for (let x = x0 - 1; x <= x0 + N; x++) {
        const px = sxOf(x, y),
          py = syOf(x, y);
        ctx.fillStyle = tileColorFor(tile, x, y);
        ctx.beginPath();
        ctx.moveTo(px, py - 1);
        ctx.lineTo(px + HW + 1, py + HH);
        ctx.lineTo(px, py + 2 * HH + 1);
        ctx.lineTo(px - HW - 1, py + HH);
        ctx.fill();
        const tex = floorTex(tile, x, y);
        if (tex) stampFloor(tex, px, py);
      }
    ctx = main;
    camSX = sx;
    camSY = sy;
    const src = c.getContext('2d').getImageData(0, 0, 1600, 800).data,
      px = [];
    for (let v = 0; v < SIZE; v++)
      for (let u = 0; u < SIZE; u++) {
        const tx = ((u + 0.5) / SIZE) * N,
          ty = ((v + 0.5) / SIZE) * N,
          i = (Math.floor(40 + (tx + ty) * HH) * 1600 + Math.floor(800 + (tx - ty) * HW)) * 4;
        px.push(src[i], src[i + 1], src[i + 2], 255);
      }
    grounds[name] = { name, w: SIZE, h: SIZE, px };
  }
  return grounds;
}

/** The web game's slide floor mark is UI.paper (#f0ede4), 28×4 px. It must not land in the body sprite. */
function assertSlideHasNoGroundStreak(pics) {
  for (const p of pics) {
    if (!/(?:^|_)slide_\d$/.test(p.name)) continue;
    let run = 0,
      longest = 0;
    for (let i = 0, n = 0; i < p.px.length; i += 4, n++) {
      if (n % p.w === 0) run = 0;
      const paper = p.px[i] === 0xf0 && p.px[i + 1] === 0xed && p.px[i + 2] === 0xe4 && p.px[i + 3] > 200;
      run = paper ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    if (longest >= 20) throw new Error('slide sprite still has the UI.paper ground streak: ' + p.name);
  }
}

/** Lowest-then-left skyline packer on sheets no larger than Roblox lets a game make (1024). */
function pack(pics) {
  const MAX = 1024,
    GAP = 1;
  const sheets = [];
  const had = new Map(); // some look the same in every power tier

  const addSheet = () => {
    sheets.push({
      w: MAX,
      h: 0,
      usedW: 0,
      px: new Uint8Array(MAX * MAX * 4),
      sky: [{ x: 0, y: 0, w: MAX }],
    });
  };

  const fit = (sky, bw, bh) => {
    let best = null;
    for (let i = 0; i < sky.length; i++) {
      const x = sky[i].x;
      if (x + bw > MAX) continue;
      let y = sky[i].y,
        covered = 0;
      for (let j = i; j < sky.length && covered < bw; j++) {
        y = Math.max(y, sky[j].y);
        covered += sky[j].w;
      }
      if (covered < bw || y + bh > MAX) continue;
      if (!best || y < best.y || (y === best.y && x < best.x)) best = { x, y };
    }
    return best;
  };

  const raise = (sheet, x, y, bw, bh) => {
    const top = y + bh,
      right = x + bw,
      next = [];
    let placed = false;
    for (const s of sheet.sky) {
      const sl = s.x,
        sr = s.x + s.w;
      if (sr <= x || sl >= right) {
        next.push(s);
        continue;
      }
      if (sl < x) next.push({ x: sl, y: s.y, w: x - sl });
      if (!placed) {
        next.push({ x, y: top, w: bw });
        placed = true;
      }
      if (sr > right) next.push({ x: right, y: s.y, w: sr - right });
    }
    next.sort((a, b) => a.x - b.x);
    const sky = [];
    for (const s of next) {
      const last = sky[sky.length - 1];
      if (last && last.y === s.y && last.x + last.w === s.x) last.w += s.w;
      else sky.push(s);
    }
    sheet.sky = sky;
  };

  const crop = sheet => {
    const w = Math.max(1, sheet.usedW),
      h = Math.max(1, sheet.h);
    if (w === MAX && h === MAX) {
      sheet.w = w;
      return;
    }
    const slim = new Uint8Array(w * h * 4);
    for (let r = 0; r < h; r++) slim.set(sheet.px.subarray(r * MAX * 4, r * MAX * 4 + w * 4), r * w * 4);
    sheet.px = slim;
    sheet.w = w;
  };

  const shrink = p => {
    const max = MAX - GAP;
    if (p.w <= max && p.h <= max) return;
    const s = max / Math.max(p.w, p.h);
    const nw = Math.max(1, Math.floor(p.w * s)),
      nh = Math.max(1, Math.floor(p.h * s));
    const src = p.px;
    const dst = Buffer.alloc(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      const sy = Math.min(p.h - 1, Math.floor(((y + 0.5) * p.h) / nh));
      for (let x = 0; x < nw; x++) {
        const sx = Math.min(p.w - 1, Math.floor(((x + 0.5) * p.w) / nw));
        const from = (sy * p.w + sx) * 4;
        dst.set(src.subarray(from, from + 4), (y * nw + x) * 4);
      }
    }
    p.k = (p.k || 1) * (nw / p.w);
    p.x *= nw / p.w;
    p.y *= nh / p.h;
    p.w = nw;
    p.h = nh;
    p.px = dst;
  };

  for (const p of [...pics].sort((a, b) => b.h - a.h || b.w - a.w)) {
    shrink(p);
    const same = `${p.w} ${p.px.toString('base64')}`,
      twin = had.get(same);
    if (twin) {
      p.at = [...twin.at.slice(0, 5), p.x, p.y, ...twin.at.slice(7)];
      continue;
    }
    had.set(same, p);
    const bw = p.w + GAP,
      bh = p.h + GAP;
    let at = null,
      s = sheets[sheets.length - 1];
    if (s) at = fit(s.sky, bw, bh) || fit(s.sky, p.w, p.h);
    if (!at) {
      addSheet();
      s = sheets[sheets.length - 1];
      at = fit(s.sky, bw, bh) || fit(s.sky, p.w, p.h);
    }
    if (!at) throw new Error(`picture ${p.name} (${p.w}x${p.h}) does not fit a 1024 sheet`);
    for (let r = 0; r < p.h; r++)
      s.px.set(p.px.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((at.y + r) * MAX + at.x) * 4);
    p.at = [sheets.length, at.x, at.y, p.w, p.h, p.x, p.y];
    if (p.k !== 1) p.at.push(p.k);
    s.h = Math.max(s.h, at.y + p.h);
    s.usedW = Math.max(s.usedW, at.x + p.w);
    raise(s, at.x, at.y, Math.min(bw, MAX - at.x), Math.min(bh, MAX - at.y));
  }
  for (const s of sheets) crop(s);
  return sheets;
}

/** Companion combat numbers from js/ (no Playwright) so Companion.luau cannot drift from ABIL / RUNES / AI_STRIDE. */
function patchCompanionAbilitiesFromWebJs(text) {
  const abilities = fs.readFileSync(path.join(__dirname, '../js/44-abilities.js'), 'utf8');
  const runesSrc = fs.readFileSync(path.join(__dirname, '../js/27-runes.js'), 'utf8');
  const aiSrc = fs.readFileSync(path.join(__dirname, '../js/53-companionai.js'), 'utf8');
  const axeM = abilities.match(
    /throwingAxe:\s*Object\.assign\(\{\s*cooldown:\s*([\d.]+),\s*range:\s*([\d.]+),\s*speed:\s*([\d.]+),\s*damage:\s*([\d.]+)\s*\}/
  );
  if (!axeM) throw new Error('js/44-abilities.js ABIL.throwingAxe not found');
  // data/defaults.json `abilities` overrides the fallbacks in the code
  const setAxe = (require('../data/defaults.json').abilities || {}).throwingAxe || {};
  const axe = { cooldown: +axeM[1], range: +axeM[2], speed: +axeM[3], damage: +axeM[4], ...setAxe };
  const num = (src, key) => {
    const m = src.match(new RegExp(key + ':\\s*([\\d.]+)'));
    if (!m) throw new Error(key + ' not found in web js');
    return +m[1];
  };
  const runes = { max: num(runesSrc, 'max'), aiClose: num(runesSrc, 'aiClose'), aiFull: num(runesSrc, 'aiFull') };
  const stride = { ease: num(aiSrc, 'ease'), dodge: num(aiSrc, 'dodge') };
  const upsert = (src, key, obj) => {
    const body = luau(obj, '\t\t');
    const re = new RegExp(`\\n\\t\\t${key} = \\{[\\s\\S]*?\\n\\t\\t\\},`);
    if (re.test(src)) return src.replace(re, `\n\t\t${key} = ${body},`);
    return src.replace(/(\n\t\tcharge = \{[\s\S]*?\n\t\t\},)/, `$1\n\t\t${key} = ${body},`);
  };
  text = upsert(text, 'throwingAxe', axe);
  text = upsert(text, 'runes', runes);
  text = upsert(text, 'stride', stride);
  if (/\n\t\tsight = /.test(text)) text = text.replace(/\n\t\tsight = [^,\n]+,/, `\n\t\tsight = 9,`);
  else text = text.replace(/(\n\t\tcharge = \{[\s\S]*?\n\t\t\},)/, `$1\n\t\tsight = 9,`);
  // js/03-party.js: dist is c.aiDist || AI_CLASS_DEFAULTS[subclass||cid].dist
  const defaults = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/defaults.json'), 'utf8'));
  const aiDist = {};
  for (const c of Object.values(defaults.classes || {})) {
    if (c.aiDist) aiDist[c.id || ''] = c.aiDist;
    if (c.alternate && c.alternateStats && c.alternateStats.aiDist) aiDist[c.alternate] = c.alternateStats.aiDist;
  }
  const partySrc = fs.readFileSync(path.join(__dirname, '../js/03-party.js'), 'utf8');
  let current = null;
  for (const line of partySrc.split('\n')) {
    const id = line.match(/^\s{4}(\w+):\s*\{/);
    if (id) current = id[1];
    const d = line.match(/aiDist:\s*'(\w+)'/);
    if (d && current) aiDist[current] = d[1];
  }
  delete aiDist[''];
  text = upsert(text, 'aiDist', aiDist);
  return text;
}

/** Fill `levels.tree`, spell-tier levels, build costs/rules, and vision from `data/defaults.json` without re-filming art. */
/** Spell numbers and the rules for special spells, always rewritten from data/defaults.json. */
function patchMagic(text, D) {
  if (!D.spells) return text;
  const plain = s => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean')); // prettier-ignore
  const book = {};
  for (const id of ['stream', 'freeze', 'lightning', 'firewall', 'water', 'air', 'earth'])
    if (D.spells[id]) book[id] = plain(D.spells[id]);
  text = text.replace(/\n\tbook = \{[\s\S]*?\n\t\},/, () => `\n\tbook = ${luau(book, '\t')},`);
  for (const id of ['fire_bolt', 'fireball', 'firebolt'])
    text = text.replace(
      new RegExp(`\\n\\t\\t\\t${id} = \\{[\\s\\S]*?\\n\\t\\t\\t\\},`),
      () => `\n\t\t\t${id} = ${luau(plain(D.spells[id]), '\t\t\t')},`
    );
  const specials = {};
  for (const [id, s] of Object.entries(D.spells)) if (s && s.special && !s.archived) specials[id] = true;
  const rules = {
    specialLimits: D.spells.specialLimits,
    specialSwapRange: D.spells.specialSwapRange,
    maxRechargeBonus: D.spells.maxRechargeBonus,
    specials,
  };
  text = text.replace(/\n\tspellRules = \{[\s\S]*?\n\t\},/, '');
  return text.replace(/(\n\twaves = \{)/, (m, w) => `\n\tspellRules = ${luau(rules, '\t')},${w}`);
}

// The Cleric's and the Nun's spells (web js/63-divine.js and js/63-smite.js), for src/shared/Divine.luau.
function patchDivine(text, D) {
  const spells = {};
  for (const [id, s] of Object.entries(D.spells || {}))
    if (s && !s.archived && (id === 'heal' || s.rite))
      spells[id] = Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'desc'));
  const divine = {
    clericalPower: D.classes.cleric.alternateStats.clericalPower,
    nunMana: D.classes.cleric.alternateStats.mana - D.classes.cleric.mana,
    maxRechargeBonus: D.spells.maxRechargeBonus,
    prayer: D.prayer,
    spells,
  };
  text = text.replace(/\n\tdivine = \{[\s\S]*?\n\t\},/, '');
  return text.replace(/(\n\twaves = \{)/, (m, w) => `\n\tdivine = ${luau(divine, '\t')},${w}`);
}

function patchNumbersFromWebDefaults() {
  const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/defaults.json'), 'utf8'));
  const file = path.join(OUT, 'Numbers.luau');
  let text = fs.readFileSync(file, 'utf8');
  if (!/\n\t\ttree = \{/.test(text)) {
    const treeLuau = luau(D.levels.tree, '\t\t');
    const tiersLuau = luau(D.levels.spellTierLevels || [1, 5, 10, 15], '\t\t');
    text = text.replace(
      /(\t\tpointsPerLevel = \d+,\n)(\t\},)/,
      `$1\t\tspellTierLevels = ${tiersLuau},\n\t\ttree = ${treeLuau},\n$2`
    );
  }
  // which levels give a path point and a spell point (web js/50-skilltree.js)
  const points = `\t\tpathPointLevels = ${luau(D.levels.pathPointLevels, '\t\t')},\n\t\tspellPointLevels = ${luau(D.levels.spellPointLevels, '\t\t')},\n`;
  text = text
    .replace(/\t\tpathPointLevels = \{[^}]*\},\n/, '')
    .replace(/\t\tspellPointLevels = \{(?:[^{}]|\{[^}]*\})*\},\n/, '');
  text = text.replace(/(\n\t\tpointsPerLevel = \d+,\n)/, (m, a) => a + points);
  // the other classes' path skills (web js/44-paths.js), for src/shared/Paths.luau
  text = text.replace(/\n\tpathSkills = \{\n[\s\S]*?\n\t\},/, '');
  text = text.replace(/\n\tlevels = \{\n/, () => `\n\tpathSkills = ${luau(D.pathSkills, '\t')},\n\tlevels = {\n`);
  // each class's path columns on the Levels screen (web `levels.paths`)
  text = text.replace(/\n\tpathLooks = \{[\s\S]*?\n\t\},/, '');
  text = text.replace(/\n\tlevels = \{\n/, () => `\n\tpathLooks = ${luau(D.levels.paths, '\t')},\n\tlevels = {\n`);
  // the Ranger's path skills (web js/44-ranger.js), for src/shared/Ranger.luau
  text = text.replace(/\n\trangerSkills = \{\n[\s\S]*?\n\t\},/, '');
  text = text.replace(/\n\tlevels = \{\n/, () => `\n\trangerSkills = ${luau(D.rangerSkills, '\t')},\n\tlevels = {\n`);
  const BU = D.build || {};
  const kinds = ['wall', 'gate', 'barricade', 'spikes', 'platform', 'steps', 'ballista', 'brazier', 'piano'];
  const buildObj = {
    effortSeconds: BU.effortSeconds,
    pathCostPerHp: BU.pathCostPerHp,
    pathCostMin: BU.pathCostMin,
  };
  for (const k of kinds) {
    const d = BU[k];
    if (!d) continue;
    buildObj[k] = {
      wood: d.woodCost || d.wood || 0,
      iron: d.ironCost || d.iron || 0,
      woodHp: d.woodHp,
      ironHp: d.ironHp,
      hp: d.hp,
      buildSeconds: d.buildSeconds,
      floor: !!d.floor,
      rise: d.rise || 0,
      stands: !d.floor,
      blocksParty: d.blocksParty !== false && !d.floor,
      blocksShots: !!d.blocksShots,
      woodDamage: d.woodDamage,
      ironDamage: d.ironDamage,
      every: d.every,
      wear: d.wear,
      range: d.range,
      reload: d.reload,
      damage: d.damage,
      boltSpeed: d.boltSpeed,
      pierce: d.pierce,
      light: d.light,
    };
  }
  if (BU.effortSeconds != null && /\tbuild = \{/.test(text)) {
    text = text.replace(/\tbuild = \{[\s\S]*?\n\t\},/, `\tbuild = ${luau(buildObj, '\t')},`);
  }
  if (!/\n\tvision = \{/.test(text) && D.vision) {
    const v = {
      near: D.vision.near,
      ahead: D.vision.ahead,
      coneDegrees: D.vision.coneDegrees,
      nightNear: D.vision.nightNear,
      nightAhead: D.vision.nightAhead,
      fogDay: D.vision.fogDay,
      fogNight: D.vision.fogNight,
      fogTorch: D.vision.fogTorch,
    };
    text = text.replace(/(\n\tbandage = \{)/, `\n\tvision = ${luau(v, '\t')},$1`);
  }
  const smite = D.spells && D.spells.smite;
  if (smite) {
    for (const key of ['mana', 'damage', 'undeadDamage', 'brandTime', 'brandHeal', 'brandGap', 'brandPool', 'speed'])
      text = text.replace(/\n(\t+)smite = \{\n[\s\S]*?\n\1\},/g, block =>
        block.replace(new RegExp(`(\\n\\t+${key} = )[\\d.]+,`), (m, head) => `${head}${smite[key]},`)
      );
  }
  const cap = D.musketLoad && D.musketLoad.maxTargets;
  if (cap && !/\n\t\tmaxTargets = \d+,/.test(text))
    text = text.replace(/(\n\tmusketLoad = \{)/, `$1\n\t\tmaxTargets = ${cap},`);
  const late = D.waves && D.waves.late;
  if (late && !/\n\t\tlate = \{/.test(text))
    text = text.replace(/(\n\twaves = \{)/, `$1\n\t\tlate = ${luau(late, '\t\t')},`);
  const ENEMY_IDS = [
    'goblin',
    'grunt',
    'archer',
    'brute',
    'orc',
    'orc_archer',
    'skeleton',
    'skeleton_archer',
    'skeleton_mage',
    'troll',
    'mercenary',
    'mercenary_archer',
    'undead',
  ];
  if (D.enemies && !/\n\tgoblin = \{/.test(text)) {
    const rows = [];
    for (const id of ENEMY_IDS) {
      const e = D.enemies[id];
      if (!e) continue;
      rows.push(
        `\t${id} = ${luau(
          {
            hp: e.hp,
            speed: e.speed,
            size: e.size,
            damage: e.damage,
            reach: e.reach,
            windup: e.windup,
            recover: e.recover,
            ranged: !!e.ranged,
            undead: !!e.undead,
            xp: e.xp || 0,
            coinsMin: e.coinsMin || 0,
            coinsMax: e.coinsMax || 0,
            ai: e.ai || '',
            bolt: e.bolt || '',
            boltSpeed: e.boltSpeed || 9,
            guard: e.guard || 0,
            stamina: e.stamina || 40,
          },
          '\t'
        )},`
      );
    }
    text = text.replace(/(\trunner = \{[\s\S]*?\n\t\},)/, `$1\n${rows.join('\n')}`);
  }
  if (D.dungeon && !/\n\tdungeon = \{/.test(text)) {
    const areaOf = A => ({
      name: A.name,
      floors: A.floors,
      mix: A.mix,
      strong: A.strong,
      themes: A.themes,
      tint: A.tint,
      wet: !!A.wet,
      boss: A.boss,
      bossName: A.bossName,
      bossAi: A.bossAi,
      bossHealth: A.bossHealth,
      bossDamage: A.bossDamage,
      bossSize: A.bossSize,
      bossMoves: A.bossMoves,
      summon: A.summon,
    });
    const d = {
      reviveHealth: D.dungeon.reviveHealth,
      foesPerRoom: D.dungeon.foesPerRoom,
      foesPerMember: D.dungeon.foesPerMember,
      denFoes: D.dungeon.denFoes,
      keyBearerHealth: D.dungeon.keyBearerHealth,
      bossHealthPerMember: D.dungeon.bossHealthPerMember,
      bossXpShare: D.dungeon.bossXpShare,
      xpShare: D.dungeon.xpShare,
      trapDamage: D.dungeon.trapDamage,
      trapDelay: D.dungeon.trapDelay,
      fountainFoul: D.dungeon.fountainFoul,
      fountainGift: D.dungeon.fountainGift,
      fountainFoulDamage: D.dungeon.fountainFoulDamage,
      graveUndead: D.dungeon.graveUndead,
      graveItemChance: D.dungeon.graveItemChance,
      mimicChance: D.dungeon.mimicChance,
      trapsPerFloor: D.dungeon.trapsPerFloor,
      mines: areaOf(D.dungeon.mines),
      flooded: areaOf(D.dungeon.flooded),
      crypt: areaOf(D.dungeon.crypt),
      depths: areaOf(D.dungeon.depths),
    };
    text = text.replace(/(\n\twaves = \{)/, `\n\tdungeon = ${luau(d, '\t')},$1`);
  }
  if (D.waves && D.waves.tiers && D.waves.tiers.levelsPerRound != null && !/levelsPerRound/.test(text)) {
    text = text.replace(
      /(\ttiers = \{\n\t\trounds = )/,
      `\ttiers = {\n\t\tlevelsPerRound = ${D.waves.tiers.levelsPerRound},\n\t\trounds = `
    );
  }
  if (D.waves && D.waves.tiers && D.waves.tiers.clearLevels != null) {
    text = text.replace(/\n\t*clearLevels = [^,\n]+,/, '');
    text = text.replace(
      /(\t+)levelsPerRound = [0-9.]+,\n/,
      (m, tabs) => `${m}${tabs}clearLevels = ${D.waves.tiers.clearLevels},\n`
    );
  }
  const downBlock = text.match(/\tdown = \{[\s\S]*?\n\t\},/);
  if (downBlock && !/\thitSlow = /.test(downBlock[0])) {
    text = text.replace(/(\tdown = \{[\s\S]*?\thp = [^,\n]+,\n)/, `$1\t\thitSlow = 0.5,\n\t\tlow = 0.25,\n`);
  }
  if (D.scaling && D.scaling.levelsPerFloor != null && !/levelsPerFloor/.test(text)) {
    text = text.replace(/(\tscaling = \{)/, `$1\n\t\tlevelsPerFloor = ${D.scaling.levelsPerFloor},`);
  }
  if (D.musketLoad && !/\n\tmusketLoad = \{/.test(text)) {
    text = text.replace(/(\n\tcrouch = \{)/, `\n\tmusketLoad = ${luau(D.musketLoad, '\t')},$1`);
  }
  const extraIds = ['stream', 'freeze', 'lightning', 'firewall', 'water', 'air', 'earth'];
  if (D.spells && !/\n\tbook = \{/.test(text)) {
    const book = {};
    for (const id of extraIds) {
      const s = D.spells[id];
      if (!s) continue;
      book[id] = Object.fromEntries(
        Object.entries(s).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean')
      );
    }
    text = text.replace(/(\n\twaves = \{)/, `\n\tbook = ${luau(book, '\t')},$1`);
  }
  if (D.glyphs && !/\n\tglyphs = \{/.test(text)) {
    const G = D.glyphs;
    const glyphs = {
      minAccuracy: G.minAccuracy,
      powerMin: G.powerMin,
      powerMax: G.powerMax,
      castSlow: G.castSlow,
      light: {
        mana: G.light.mana,
        damage: G.light.damage,
        radius: G.light.radius,
        stun: G.light.stun,
        undeadMultiplier: G.light.undeadMultiplier,
      },
      dark: {
        mana: G.dark.mana,
        damage: G.dark.damage,
        drain: G.dark.drain,
        drainHits: G.dark.drainHits,
        radius: G.dark.radius,
      },
      cross_eight: {
        mana: G.cross_eight.mana,
        damage: G.cross_eight.damage,
        radius: G.cross_eight.radius,
        stun: G.cross_eight.stun,
        undeadMultiplier: G.cross_eight.undeadMultiplier,
      },
      trap: G.trap,
    };
    text = text.replace(/(\n\twaves = \{)/, `\n\tglyphs = ${luau(glyphs, '\t')},$1`);
  }
  if (D.inventory && !/\n\tinventory = \{/.test(text)) {
    text = text.replace(
      /(\n\tvision = \{)/,
      `\n\tinventory = ${luau({ width: D.inventory.width, height: D.inventory.height }, '\t')},$1`
    );
  }
  text = patchMagic(text, D);
  text = patchDivine(text, D);
  text = patchCompanionAbilitiesFromWebJs(text);
  text = patchKnightComboReach(text, D);
  text = patchLootItemFields(text, D);
  text = patchMeleeSafety(text, D);
  text = patchKnightRiposte(text, D);
  text = patchKnightSkills(text, D);
  text = patchKnightExecution(text, D);
  text = patchPerkScreen(text, D);
  text = patchMeleeCombat(text, D);
  text = patchTickets(text, D);
  text = patchPerch(text, D);
  fs.writeFileSync(file, text);
  writeSkillsFromJson();
  patchAssistSpacingFile(path.join(__dirname, '../roblox/game/src/shared/data/Classes.luau'), D);
  writeDungeonFurniture();
  writeSounds();
  require('./roblox-clothes-mask.js').generateOutfitTiers();
  console.log(
    'patched Numbers.luau from data/defaults.json (tree, build, vision, dungeon, enemies, book, glyphs, items, inventory, knight combo reach, melee safety, knightSkills, tickets)'
  );
}

/** Web #343 js/41-tickets.js: sword.tickets. Never hand-edit Numbers.luau. */
function patchTickets(text, D) {
  const T = D.sword && D.sword.tickets;
  if (!T) return text;
  const block = `\n\ttickets = ${luau(T, '\t')},`;
  if (/\n\ttickets = \{/.test(text)) {
    return text.replace(/\n\ttickets = \{[\s\S]*?\n\t\},/, block);
  }
  return text.replace(/(\n\tknight = \{)/, `${block}$1`);
}

/** Web js/06-build.js perched / shotOver and js/11-update.js climb, hold, zombie above. */
function patchPerch(text, D) {
  const P = D.build && D.build.perch;
  if (!P) return text;
  const block = `\n\tperch = ${luau(P, '\t')},`;
  if (/\n\tperch = \{/.test(text)) {
    return text.replace(/\n\tperch = \{[\s\S]*?\n\t\},/, block);
  }
  return text.replace(/(\n\twater = )/, `${block}$1`);
}

/** Web #330: sword.flinch, assist.spacing, and enemy sturdy flags. Never hand-edit Numbers.luau. */
function patchMeleeSafety(text, D) {
  const F = D.sword && D.sword.flinch;
  if (F && !/\n\tflinch = \{/.test(text)) {
    text = text.replace(/(\n\tstunLead = [^,\n]+,\n)/, `$1\tflinch = ${luau(F, '\t')},\n`);
  }
  text = patchAssistSpacingText(text, D);
  if (D.enemies) {
    for (const [id, e] of Object.entries(D.enemies)) {
      if (!e || !e.sturdy) continue;
      const block = text.match(new RegExp(`\\n\\t${id} = \\{[\\s\\S]*?\\n\\t\\},`));
      if (!block || /\tsturdy = /.test(block[0])) continue;
      const next = block[0].replace(/(\n\t\tai = [^,\n]+,\n)/, `$1\t\tsturdy = true,\n`);
      if (next !== block[0]) text = text.replace(block[0], next);
    }
  }
  return text;
}

function patchAssistSpacingText(text, D) {
  const spacing =
    (D.sword &&
      D.sword.styles &&
      D.sword.styles.blade &&
      D.sword.styles.blade.assist &&
      D.sword.styles.blade.assist.spacing) ||
    0.85;
  if (/assistSpacing = /.test(text)) return text;
  return text.replace(
    /(\t+)assistGap = ([0-9.]+),/g,
    (_, tabs, n) => `${tabs}assistGap = ${n},\n${tabs}assistSpacing = ${luau(spacing)},`
  );
}

/** Web js/07-melee.js styles + class meleeDamage/meleeSpeed, including subclass alternateStats. Never hand-edit Numbers.luau. */
function patchMeleeCombat(text, D) {
  const SW = D.sword || {};
  const styles = [];
  for (const [id, s] of Object.entries(SW.styles || {})) {
    styles.push({
      id,
      shapes: s.shapes,
      twoHanded: s.twoHanded,
      reset: s.reset,
      link: s.link,
      assist: s.assist && s.assist.range,
      assistExtra: s.assist && s.assist.extra,
      assistGap: s.assist && s.assist.gap,
      assistSpacing: s.assist && s.assist.spacing,
      steps: (s.steps || []).map(st => ({
        dir: st.dir,
        forward: st.forward,
        side: st.side,
        wind: st.wind,
        strike: st.strike,
        recover: st.recover,
        damage: st.damage,
        reach: st.reach,
        arc: st.arc,
        knockback: st.knockback,
        land: st.land,
        hitStop: st.hitStop,
        maxTargets: st.maxTargets ?? s.maxTargets ?? 0,
        fullCleave: st.fullCleave ?? s.fullCleave ?? 1,
      })),
    });
  }
  const meleeClass = {};
  for (const [id, c] of Object.entries(D.classes || {})) {
    meleeClass[id] = { meleeDamage: c.meleeDamage || 1, meleeSpeed: c.meleeSpeed || 1 };
    if (c.alternate && c.alternateStats) {
      meleeClass[c.alternate] = {
        meleeDamage: c.alternateStats.meleeDamage != null ? c.alternateStats.meleeDamage : c.meleeDamage || 1,
        meleeSpeed: c.alternateStats.meleeSpeed != null ? c.alternateStats.meleeSpeed : c.meleeSpeed || 1,
      };
    }
  }
  // js/03-party.js CLASS_EXTRA_SUBCLASSES.engineer.glyph_engineer (not in defaults.json).
  meleeClass.glyph_engineer = { meleeDamage: 0.65, meleeSpeed: 0.88 };
  if (D.items && D.items.dagger && !/\n\t\t\tdagger = \{/.test(text)) {
    const it = D.items.dagger;
    const body = luau(
      {
        name: it.name,
        type: it.type,
        tier: it.tier,
        damage: it.damage,
        speed: it.speed,
        reach: it.reach,
        staminaCost: it.staminaCost,
        shape: it.shape,
        weaponClass: it.weaponClass,
        twoHanded: !!it.twoHanded,
        w: it.w,
        h: it.h,
        color: it.color,
        value: it.value,
      },
      '\t\t\t'
    );
    text = text.replace(/(\n\t\t\ttome = \{)/, `\n\t\t\tdagger = ${body},\n\t\t\ttome = {`);
  }
  const chunk = `\tmeleeStyles = ${luau(styles, '\t')},\n` + `\tmeleeClass = ${luau(meleeClass, '\t')},\n`;
  if (/\n\tmeleeStyles = \{/.test(text)) {
    text = text.replace(/\n\tmeleeStyles = \{[\s\S]*?\n\tmeleeClass = \{[\s\S]*?\n\t\},\n/, `\n${chunk}`);
  } else {
    text = text.replace(/(\n\tmeleeSwing = \{[\s\S]*?\n\t\},\n)/, `$1${chunk}`);
  }
  if (SW.firstStrikeWind != null && !/\n\t\tfirstStrikeWind = /.test(text)) {
    text = text.replace(
      /(\n\tmeleeSwing = \{[\s\S]*?\n\t\tstrike = [^,\n]+,\n)/,
      `$1\t\tfirstStrikeWind = ${luau(SW.firstStrikeWind)},\n`
    );
  }
  return text;
}

/** Web #326/#329/#333: classPerks, perkSections, generalSkills on the U screen. Never hand-edit Numbers.luau. */
function patchPerkScreen(text, D) {
  const L = D.levels || {};
  if (!L.classPerks || /\n\t\tclassPerks = \{/.test(text)) return text;
  const chunk =
    `\t\tgeneralSkills = ${luau(L.generalSkills)},\n` +
    `\t\tperkSections = ${luau(L.perkSections, '\t\t')},\n` +
    `\t\tclassPerks = ${luau(L.classPerks, '\t\t')},\n`;
  return text.replace(/(\t\tpointsPerLevel = \d+,\n)/, `$1${chunk}`);
}

/** Web #322/#325/#327: knightSkills block from defaults.json. Never hand-edit Numbers.luau. */
function patchKnightSkills(text, D) {
  const K = D.knightSkills;
  if (K && !/\n\tknightSkills = \{/.test(text)) {
    text = text.replace(/(\n\tmeleeSwing = \{)/, `\n\tknightSkills = ${luau(K, '\t')},$1`);
  }
  return text;
}

function writeSkillsFromJson() {
  const skills = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/skills.json'), 'utf8'));
  save('Skills', 'return ' + luau(skills.classes));
}

/** Web #323: combatIntensity.knightRiposte + classes.knight.meleeDamage + skip-choreograph SW clocks. */
/** Web #324: sword.knightExecution (finisher clocks, pose, resist lists). */
function patchKnightExecution(text, D) {
  const K = D.sword && D.sword.knightExecution;
  if (K && !/\n\tknightExecution = \{/.test(text)) {
    text = text.replace(/(\n\tmeleeSwing = \{)/, `\n\tknightExecution = ${luau(K, '\t')},$1`);
  }
  return text;
}

function patchKnightRiposte(text, D) {
  const K = D.combatIntensity && D.combatIntensity.knightRiposte;
  if (K && !/\n\t\tknightRiposte = \{/.test(text)) {
    text = text.replace(/(\n\t\triposteHitStop = [^,\n]+,\n)/, `$1\t\tknightRiposte = ${luau(K, '\t\t')},\n`);
  }
  const md = D.classes && D.classes.knight && D.classes.knight.meleeDamage;
  if (typeof md === 'number' && !/\n\t\tmeleeDamage = /.test(text)) {
    text = text.replace(/(\n\tknight = \{[\s\S]*?\n\t\tsize = [^,\n]+,\n)/, `$1\t\tmeleeDamage = ${luau(md)},\n`);
  }
  // js/07-combat.js startSwing: strike is hardcoded 0.13; wind/rec from D.sword.
  if (D.sword && !/\n\tmeleeSwing = \{/.test(text)) {
    const swing = { windup: D.sword.windup, strike: 0.13, recover: D.sword.recover };
    text = text.replace(/(\n\tintensity = \{)/, `\n\tmeleeSwing = ${luau(swing, '\t')},$1`);
  }
  return text;
}

function patchAssistSpacingFile(file, D) {
  if (!fs.existsSync(file)) return;
  const next = patchAssistSpacingText(fs.readFileSync(file, 'utf8'), D);
  fs.writeFileSync(file, next);
}

/** Knight combo bake is iron_sword. Scale step.reach when that item's reach changes (web startSwing uses w.reach). */
function patchKnightComboReach(text, D) {
  const iron = D.items && D.items.iron_sword;
  if (!iron || typeof iron.reach !== 'number') return text;
  const cur = text.match(/\tiron_sword = \{[\s\S]*?\n\t\t\t\treach = ([0-9.]+),/);
  const oldReach = cur ? +cur[1] : null;
  if (!oldReach || Math.abs(iron.reach / oldReach - 1) < 1e-6) return text;
  const scale = iron.reach / oldReach;
  const combo = text.match(/\tcombo = \{[\s\S]*?\n\t\tsteps = \{[\s\S]*?\n\t\t\},/);
  if (!combo) return text;
  const next = combo[0].replace(/\n(\t+)reach = ([0-9.]+),/g, (_, tabs, n) => `\n${tabs}reach = ${luau(+n * scale)},`);
  return text.replace(combo[0], next);
}

/** Add w/h/armor/heal/color from defaults.json onto loot.items; include every clothing ladder. Never hand-edit Numbers.luau. */
function patchLootItemFields(text, D) {
  const items = (D && D.items) || {};
  const armorKeys = [
    'armorClass',
    'armor',
    'stamina',
    'staminaRegen',
    'manaRegen',
    'manaCost',
    'value',
    'w',
    'h',
    'color',
    'twoHanded',
    'heal',
    'reach',
    'staminaCost',
    'shape',
    'weaponClass',
  ];
  const field = (it, k) => (it[k] != null ? `\n\t\t\t\t${k} = ${luau(it[k])},` : '');
  const rowOf = (id, it) => {
    const armor = it.type === 'armor';
    const row = armor
      ? { name: it.name, type: it.type, tier: it.tier || 0 }
      : {
          name: it.name,
          type: it.type,
          tier: it.tier || 0,
          damage: it.damage || 0,
          speed: it.speed || 1,
        };
    let body = `\t\t\t${id} = ${luau(row, '\t\t\t').replace(/\}$/, '')}`;
    for (const k of armorKeys) {
      if (it[k] != null) body += field(it, k);
    }
    if (armor && it.speed != null) body += field(it, 'speed');
    return body + '\n\t\t\t},';
  };
  for (const [id, it] of Object.entries(items)) {
    const re = new RegExp(`\\t\\t\\t${id} = \\{[\\s\\S]*?\\n\\t\\t\\t\\},`);
    if (!re.test(text) || !it) continue;
    let body = text.match(re)[0];
    const inject = k => {
      if (it[k] == null) return;
      const line = new RegExp(`\\n\\t\\t\\t\\t${k} = [^,\\n]+,`);
      const next = `\n\t\t\t\t${k} = ${luau(it[k])},`;
      if (line.test(body)) body = body.replace(line, next);
      else body = body.replace(/\n\t\t\t\},/, `${next}\n\t\t\t},`);
    };
    for (const k of armorKeys) inject(k);
    if (it.type === 'armor') {
      inject('tier');
      if (it.speed != null) inject('speed');
      else {
        body = body.replace(/\n\t\t\t\tspeed = [^,\n]+,/, '');
        body = body.replace(/\n\t\t\t\tdamage = [^,\n]+,/, '');
      }
    }
    text = text.replace(re, body);
  }
  const missing = Object.keys(items).filter(
    id => items[id] && items[id].type === 'armor' && !new RegExp(`\\t\\t\\t${id} = \\{`).test(text)
  );
  if (missing.length) {
    const block = missing.map(id => rowOf(id, items[id])).join('\n');
    text = text.replace(/(\n\t\t\},)\n\t\tstart = \{/, `\n${block}$1\n\t\tstart = {`);
  }
  return text;
}

/** Rewrite every sheet with the current encoder (deflate). Keeps packing and pixels. */
function recompressSheets() {
  const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const sheets = +(atlas.match(/sheets = (\d+)/) || [null, 0])[1];
  for (let n = 1; n <= sheets; n++) {
    const s = loadSheetPixels(n);
    const oldParts = +(fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8').match(/parts = (\d+)/) || [
      null,
      1,
    ])[1];
    writeOneSheet(n, s);
    const nextParts = +(fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8').match(/parts = (\d+)/) || [
      null,
      1,
    ])[1];
    for (let k = nextParts + 1; k <= oldParts; k++) {
      const extra = path.join(OUT, `Sheet${n}Part${k}.luau`);
      if (fs.existsSync(extra)) fs.unlinkSync(extra);
    }
    process.stdout.write(`  recompress ${n}/${sheets}\n`);
  }
  console.log(`recompressed ${sheets} sheets with deflate`);
}

function writeSounds() {
  const bank = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/sounds.json'), 'utf8')).sounds;
  const out = {};
  for (const [id, row] of Object.entries(bank)) {
    const files = (row.files || []).map(f => path.basename(f, path.extname(f)));
    if (!files.length) continue;
    out[id] = { volume: row.volume, vary: row.pitchVar, gap: row.cooldown, files, bus: row.bus || 'sfx' };
  }
  save(
    'Sounds',
    'return ' +
      luau(out) +
      ' :: { [string]: { volume: number, vary: number, gap: number, files: { string }, bus: string } }'
  );
}

/** Furniture boxes and room themes from js/48-dungeon.js (original colours, untextured Parts in Roblox). */
function writeDungeonFurniture() {
  const src = fs.readFileSync(path.join(__dirname, '../js/48-dungeon.js'), 'utf8');
  const propsM = src.match(/const DUNGEON_PROPS = (\{[\s\S]*?\n\});/);
  const themesM = src.match(/const DUNGEON_THEMES = (\{[\s\S]*?\n\});/);
  if (!propsM || !themesM) throw new Error('DUNGEON_PROPS / DUNGEON_THEMES missing');
  const WOOD = '#6b4a2e',
    WOOD_D = '#4a3420',
    IRON = '#34343a',
    SLAB = '#77756d';
  const props = Function('WOOD', 'WOOD_D', 'IRON', 'SLAB', 'return ' + propsM[1])(WOOD, WOOD_D, IRON, SLAB);
  const themes = Function('return ' + themesM[1])();
  save('Furniture', 'return ' + luau({ props, themes }));
}

function setAtlasCore(core) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  if (/\n\tcoreSheets = /.test(atlas)) atlas = atlas.replace(/\n\tcoreSheets = \d+,/, `\n\tcoreSheets = ${core},`);
  else atlas = atlas.replace(/(\tsheets = \d+,)/, `$1\n\tcoreSheets = ${core},`);
  fs.writeFileSync(atlasPath, atlas);
}

const FOE_LOOKS = {
  goblin: 10,
  grunt: 11,
  archer: 12,
  brute: 13,
  orc: 14,
  orc_archer: 15,
  skeleton: 16,
  skeleton_archer: 17,
  skeleton_mage: 18,
  troll: 19,
  mercenary: 20,
  mercenary_archer: 21,
  undead: 22,
};

const WAVE_FOES = [
  [0, 'zombie', 0],
  [1, 'zombie', 1],
  [2, 'zombie_runner', 0],
  [3, 'zombie_bomber', 0],
  [4, 'zombie_armored', 0],
];

/** Old 108×96×2 cell: a large LOOKS.size overflows it (troll head, brute helm, undead). */
const OLD_FOE_CELL_W = 108 * FIGURE;
const OLD_FOE_CELL_H = 96 * FIGURE;

/** Fail if a filmed picture still uses the old equal cell (heads overflowed that box). */
function assertPicsUnclipped(pics, label) {
  for (const p of pics) {
    if (p.w === OLD_FOE_CELL_W && p.h === OLD_FOE_CELL_H) {
      throw new Error(`${label}: ${p.name} still uses the old ${p.w}×${p.h} clip cell`);
    }
  }
}

/**
 * In the page: FoeArt.frame at 2×, keep the trimmed sprite (original proportions and relative sizes).
 * Throws if paint reached the FoeArt scratch edge (true clip, not a tight bbox).
 */
function readFoeLooks({ FIGURE, rows }) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const FOE_LEFT = 176,
    FOE_TOP = 240,
    FOE_BOTTOM = 34;
  const add = (name, canvas, x, y) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let i = 3, n = 0; i < px.length; i += 4, n++)
      if (px[i] > 40) {
        x0 = Math.min(x0, n % w);
        x1 = Math.max(x1, n % w);
        y0 = Math.min(y0, (n / w) | 0);
        y1 = Math.max(y1, (n / w) | 0);
      }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k: FIGURE,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const frameOf = (type, color, back, act, n, variant, flip) => {
    const L = FoeArt.looks[type],
      saved = L.size;
    L.size = saved * FIGURE;
    let f;
    try {
      f = FoeArt.frame(type, color, back, act, n, '\0hires', variant, flip);
    } finally {
      L.size = saved;
    }
    const size = saved * FIGURE;
    const sw = 2 * Math.ceil(FOE_LEFT * size);
    const sh = Math.ceil((FOE_TOP + FOE_BOTTOM) * size);
    const feet = Math.round(FOE_TOP * size);
    const x0 = sw / 2 - f.ox;
    const y0 = feet - f.oy;
    if (y0 <= 0.5 || x0 <= 0.5 || x0 + f.image.width >= sw - 0.5 || y0 + f.image.height >= sh - 0.5) {
      throw new Error(`clipped foe frame ${type} ${act}${n} ${back ? 'back' : 'front'}${flip ? 'L' : 'R'}`);
    }
    return f;
  };
  const acts = [
    ['walk', 0],
    ['walk', 2],
    ['walk', 4],
    ['walk', 6],
    ['wind', 3],
    ['strike', 1],
    ['hurt', 0],
    ['fall', 0],
    ['fall', 2],
    ['fall', 4],
  ];
  const odds = [1, 3, 5, 7];
  for (const [look, type, variant] of rows) {
    if (!FoeArt.looks[type] || !EN[type]) continue;
    const color = EN[type].color;
    for (const back of [false, true])
      for (const flip of [false, true]) {
        acts.forEach(([act, n], k) => {
          const f = frameOf(type, color, back, act, n, variant, flip);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_${k}`, f.image, f.ox, f.oy);
        });
        odds.forEach(n => {
          const f = frameOf(type, color, back, 'walk', n, variant, flip);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_w${n}`, f.image, f.ox, f.oy);
        });
      }
  }
  return out;
}

/**
 * Extra FoeArt.frame cells web pick() can show that the first film skipped:
 * idle 0–3, wind 0–3, strike 0–2, rec 0–2, hurt, block, land, odd fall, and armed DIRS.
 * Walk 0–7 already exist as k 0–3 + _w1/3/5/7.
 */
function readFoePoseExtra({ FIGURE, rows }) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const FOE_LEFT = 176,
    FOE_TOP = 240,
    FOE_BOTTOM = 34;
  const add = (name, canvas, x, y) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let i = 3, n = 0; i < px.length; i += 4, n++)
      if (px[i] > 40) {
        x0 = Math.min(x0, n % w);
        x1 = Math.max(x1, n % w);
        y0 = Math.min(y0, (n / w) | 0);
        y1 = Math.max(y1, (n / w) | 0);
      }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k: FIGURE,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const frameOf = (type, color, back, act, n, variant, flip, dir) => {
    const L = FoeArt.looks[type],
      saved = L.size;
    const pads = type === 'undead' ? [1, 1.5, 2, 2.5] : [1];
    let lastErr = null;
    for (const pad of pads) {
      L.size = saved * FIGURE;
      L.scratchPad = pad;
      let f;
      try {
        f = FoeArt.frame(type, color, back, act, n, dir, variant, flip);
      } catch (e) {
        lastErr = e;
        continue;
      } finally {
        L.size = saved;
      }
      const size = saved * FIGURE;
      const sw = 2 * Math.ceil(FOE_LEFT * size * pad);
      const sh = Math.ceil((FOE_TOP + FOE_BOTTOM) * size * pad);
      const feet = Math.round(FOE_TOP * size * pad);
      const x0 = sw / 2 - f.ox;
      const y0 = feet - f.oy;
      if (y0 <= 0.5 || x0 <= 0.5 || x0 + f.image.width >= sw - 0.5 || y0 + f.image.height >= sh - 0.5) {
        lastErr = new Error(`clipped foe pose ${type} ${act}${n} ${dir} ${back ? 'back' : 'front'}${flip ? 'L' : 'R'}`);
        continue;
      }
      L.scratchPad = 1;
      return f;
    }
    L.scratchPad = 1;
    throw lastErr || new Error(`clipped foe pose ${type} ${act}${n}`);
  };
  for (const [look, type, variant] of rows) {
    if (!FoeArt.looks[type] || !EN[type]) continue;
    const L = FoeArt.looks[type];
    const color = EN[type].color;
    for (const back of [false, true])
      for (const flip of [false, true]) {
        const vf = `${back ? 1 : 0}${flip ? 1 : 0}`;
        const stamp = (act, n, dir) => {
          const f = frameOf(type, color, back, act, n, variant, flip, dir || '\0hires');
          const tag = dir && dir !== 'over' ? dir : '';
          add(`foe${look}_${vf}_${act}${n}${tag}`, f.image, f.ox, f.oy);
        };
        if (L.claws) {
          // idle/wind/strike/rec/hurt/land/odd-fall already packed.
        } else {
          // Web FoeArt DIRS. Packed now that Diff_* film layers are gone.
          for (const dir of ['left', 'right', 'thrust']) {
            for (let n = 0; n < 4; n++) stamp('wind', n, dir);
            for (let n = 0; n < 3; n++) stamp('strike', n, dir);
            for (let n = 0; n < 3; n++) stamp('rec', n, dir);
          }
        }
      }
  }
  return out;
}

/** In the page: original dungeon furniture from js/48-dungeon.js boxModel, painted at FIGURE. */
function readDungeonFurniture(FIGURE) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (name, canvas, x, y, k) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let i = 3, n = 0; i < px.length; i += 4, n++)
      if (px[i] > 40) {
        x0 = Math.min(x0, n % w);
        x1 = Math.max(x1, n % w);
        y0 = Math.min(y0, (n / w) | 0);
        y1 = Math.max(y1, (n / w) | 0);
      }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  BAKED.clear();
  for (const kind of Object.keys(DUNGEON_PROPS)) {
    const P = DUNGEON_PROPS[kind];
    const tall = Math.max(...P.boxes.map(b => b[4] + b[5]));
    const w = Math.ceil((P.w + P.d) * HW) + 4;
    const h = Math.ceil(tall + (P.w + P.d) * HH) + 4;
    const ox = Math.ceil(P.d * HW) + 2;
    const oy = Math.ceil(tall) + 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * FIGURE);
    c.height = Math.ceil(h * FIGURE);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (FIGURE !== 1) ctx.scale(FIGURE, FIGURE);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      faceSeed = 29;
      for (const [x0, y0, x1, y1, z, hh, color, pattern] of P.boxes)
        paintPrism(
          [
            [x0, y0],
            [x1, y0],
            [x1, y1],
            [x0, y1],
          ],
          z / Z_PX,
          (z + hh) / Z_PX,
          { color, pattern: pattern || 'flat' }
        );
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    add(`dprop_${kind}`, c, ox * FIGURE, oy * FIGURE, FIGURE);
  }
  return out;
}

/** In the page: timber/iron fort pictures from js/12-forts.js, same bake the web game stamps. */
function readForts(FIGURE) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (name, canvas, x, y, k) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let i = 3, n = 0; i < px.length; i += 4, n++)
      if (px[i] > 40) {
        x0 = Math.min(x0, n % w);
        x1 = Math.max(x1, n % w);
        y0 = Math.min(y0, (n / w) | 0);
        y1 = Math.max(y1, (n / w) | 0);
      }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const kinds = ['wall', 'gate', 'barricade', 'spikes', 'platform', 'steps', 'ballista', 'brazier', 'piano'];
  const shoot = (kind, mat, open, arms) => {
    BAKED.clear();
    const f = makeFort(kind, mat, 0.5, 0.5);
    f.built = true;
    f.look = 1;
    f.arms = arms || [];
    const pic = fortPicture(f, () => '', !!open);
    const name = `fort_${kind}_${mat}${open ? '_open' : ''}${arms && arms[0] && arms[0][1] ? '_ns' : ''}`;
    if (FIGURE !== 1) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(pic.width * FIGURE);
      c.height = Math.ceil(pic.height * FIGURE);
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(pic, 0, 0, c.width, c.height);
      add(name, c, pic.ox * FIGURE, pic.oy * FIGURE, FIGURE);
    } else add(name, pic, pic.ox, pic.oy, 1);
  };
  for (const kind of kinds) {
    const mats = kind === 'brazier' || kind === 'piano' ? ['wood'] : ['wood', 'iron'];
    const join = kind === 'wall' || kind === 'gate' || kind === 'barricade';
    for (const mat of mats) {
      shoot(
        kind,
        mat,
        false,
        join
          ? [
              [1, 0],
              [-1, 0],
            ]
          : []
      );
      if (kind === 'gate')
        shoot(kind, mat, true, [
          [1, 0],
          [-1, 0],
        ]);
    }
  }
  shoot('wall', 'wood', false, [
    [0, 1],
    [0, -1],
  ]);
  return out;
}

function writeNamedSheet(prefix, n, s) {
  const { text, codec } = deflate(s.px, s.w, s.h);
  const parts = text.match(new RegExp(`.{1,${PART}}`, 'g'));
  const extra = codec ? `, codec = "${codec}"` : '';
  save(prefix + n, `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length}${extra} }`);
  parts.forEach((t, k) =>
    save(
      `${prefix}${n}Part${k + 1}`,
      `return table.concat({\n${t
        .match(/.{1,4000}/g)
        .map(l => `\t"${l}",`)
        .join('\n')}\n})`
    )
  );
}

function writeOneSheet(n, s) {
  writeNamedSheet('Sheet', n, s);
}

function writePackedSheets(pics, firstSheet) {
  const packed = pack(pics);
  packed.forEach((s, i) => writeOneSheet(firstSheet + i, s));
  return packed.length;
}

function loadSheetPixels(n) {
  const meta = fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8');
  const w = +/width = (\d+)/.exec(meta)[1],
    h = +/height = (\d+)/.exec(meta)[1],
    parts = +/parts = (\d+)/.exec(meta)[1];
  let b64 = '';
  for (let k = 1; k <= parts; k++) {
    const t = fs.readFileSync(path.join(OUT, `Sheet${n}Part${k}.luau`), 'utf8');
    b64 += [...t.matchAll(/"([^"]+)"/g)].map(m => m[1]).join('');
  }
  return { w, h, px: decodeDeflate(b64, w, h) };
}

function cutCell(sheet, x, y, w, h) {
  const px = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    sheet.px.copy(px, r * w * 4, ((y + r) * sheet.w + x) * 4, ((y + r) * sheet.w + x + w) * 4);
  }
  return px;
}

/** Drop unused sheet files and recompress. Lossless; no sprite is resized or dropped. */
function squeezeAtlas() {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const core = +(atlas.match(/coreSheets = (\d+)/) || [null, 0])[1];
  const oldSheets = +(atlas.match(/sheets = (\d+)/) || [null, 0])[1];
  const pics = {};
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2].split(',').map(s => +s.trim());
  }
  const grounds = {};
  const gm = atlas.match(/grounds = \{ ([^}]+) \}/);
  if (gm) {
    for (const p of gm[1].split(',')) {
      const [k, v] = p.split('=').map(s => s.trim());
      grounds[k] = +v;
    }
  }
  const cache = new Map();
  const sheetOf = n => {
    if (!cache.has(n)) cache.set(n, loadSheetPixels(n));
    return cache.get(n);
  };
  const boot = [],
    rest = [];
  for (const [name, at] of Object.entries(pics)) {
    const key = at.slice(0, 5).join(',');
    const row = { name, at, key };
    if (at[0] <= core) boot.push(row);
    else rest.push(row);
  }
  for (const row of boot.concat(rest)) sheetOf(row.at[0]);
  for (const n of Object.values(grounds)) sheetOf(n);
  const crypto = require('crypto');
  const hashPx = px => crypto.createHash('sha1').update(px).digest('hex');
  const trimCell = (px, w, h, ox, oy) => {
    let x0 = w,
      y0 = h,
      x1 = -1,
      y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] < 8) continue;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return { px, w, h, x: ox, y: oy, x0: 0, y0: 0 };
    const nw = x1 - x0 + 1,
      nh = y1 - y0 + 1;
    if (nw === w && nh === h) return { px, w, h, x: ox, y: oy, x0: 0, y0: 0 };
    const out = Buffer.alloc(nw * nh * 4);
    for (let r = 0; r < nh; r++) px.copy(out, r * nw * 4, ((y0 + r) * w + x0) * 4, ((y0 + r) * w + x0 + nw) * 4);
    return { px: out, w: nw, h: nh, x: ox - x0, y: oy - y0, x0, y0 };
  };
  const uniqueOf = rows => {
    const out = [];
    const hadKey = new Map();
    const hadPx = new Map();
    for (const row of rows) {
      if (hadKey.has(row.key)) {
        const src = hadKey.get(row.key);
        row.same = src;
        row.trimX0 = src.trimX0;
        row.trimY0 = src.trimY0;
        continue;
      }
      const s = sheetOf(row.at[0]);
      row.px = cutCell(s, row.at[1], row.at[2], row.at[3], row.at[4]);
      const trimmed = trimCell(row.px, row.at[3], row.at[4], row.at[5], row.at[6]);
      row.px = trimmed.px;
      row.trimX0 = trimmed.x0;
      row.trimY0 = trimmed.y0;
      const h = hashPx(row.px);
      if (hadPx.has(h)) {
        const src = hadPx.get(h);
        row.same = src;
        hadKey.set(row.key, src);
        continue;
      }
      hadKey.set(row.key, row);
      hadPx.set(h, row);
      out.push({
        name: row.name,
        w: trimmed.w,
        h: trimmed.h,
        x: trimmed.x,
        y: trimmed.y,
        k: row.at[7] == null ? 1 : row.at[7],
        px: row.px,
        src: row,
        trimX0: trimmed.x0,
        trimY0: trimmed.y0,
      });
    }
    return out;
  };
  fs.readdirSync(OUT)
    .filter(f => /^Sheet\d/.test(f))
    .forEach(f => fs.unlinkSync(path.join(OUT, f)));
  const bootPics = uniqueOf(boot);
  const nBoot = writePackedSheets(bootPics, 1);
  // Ground textures stay whole 256×256 sheets: a Texture uses the entire image.
  // Never copy a packed sprite sheet (that tiled outfits onto every grass tile).
  const { makeGrounds } = require('./roblox-grounds.js');
  const freshGrounds = makeGrounds();
  const groundStart = nBoot + 1;
  const groundNames = Object.keys(grounds).length ? Object.keys(grounds) : Object.keys(freshGrounds);
  groundNames.forEach((name, i) => {
    const oldN = grounds[name];
    let s = oldN != null && cache.has(oldN) ? sheetOf(oldN) : null;
    const picsOn = oldN != null && Object.values(pics).some(at => at[0] === oldN);
    if (!s || s.w !== 256 || s.h !== 256 || picsOn) {
      s = freshGrounds[name] || freshGrounds.grass;
    }
    writeOneSheet(groundStart + i, { px: s.px, w: s.w, h: s.h });
    grounds[name] = groundStart + i;
  });
  const newCore = nBoot + groundNames.length;
  const restPics = uniqueOf(rest);
  const nRest = restPics.length ? writePackedSheets(restPics, newCore + 1) : 0;
  if (nRest) {
    for (const p of restPics) {
      if (p.at) p.at[0] += newCore;
    }
  }
  const total = newCore + nRest;
  const apply = (rows, picsPacked) => {
    const byName = new Map(picsPacked.map(p => [p.name, p]));
    for (const row of rows) {
      const from = row.same ? byName.get(row.same.name) : byName.get(row.name);
      if (!from || !from.at) throw new Error('squeeze missed ' + row.name);
      const at = [...from.at];
      const x0 = row.trimX0 || 0;
      const y0 = row.trimY0 || 0;
      at[5] = Math.round(row.at[5] - x0);
      at[6] = Math.round(row.at[6] - y0);
      row.at = at;
    }
  };
  apply(boot, bootPics);
  apply(rest, restPics);
  atlas = atlas.replace(/sheets = \d+/, `sheets = ${total}`);
  atlas = atlas.replace(/coreSheets = \d+/, `coreSheets = ${newCore}`);
  atlas = atlas.replace(
    /grounds = \{ [^}]+ \}/,
    `grounds = { ${groundNames.map(n => `${n} = ${grounds[n]}`).join(', ')} }`
  );
  atlas = atlas.replace(
    /\tpics = \{[\s\S]*?\n\t\} :: \{ \[string\]: \{ number \} \}/,
    `\tpics = {\n${[...boot, ...rest]
      .map(row => `\t\t["${row.name}"] = { ${row.at.map((v, i) => (i < 7 ? Math.round(v) : v)).join(', ')} },`)
      .join('\n')}\n\t} :: { [string]: { number } }`
  );
  fs.writeFileSync(atlasPath, atlas);
  const nAlias = emitLookAliases();
  console.log(
    `squeeze: ${Object.keys(pics).length} pics, dropped unused among ${oldSheets} sheets → ${total} (core ${core} → ${newCore}), bzip2; look aliases ${nAlias}`
  );
}

// Idle-film overlay names (`hair_{id}`) share pixels with `doll_look_hair_*`.
// Only the origin differs: feet = head + 108 art px (canvas 192−84). Menu Looks.pic
// prefers the unshifted names so custom hair sits on the head, not the chest.
function emitLookAliases() {
  const HEAD_TO_FEET = 108;
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const pics = {};
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2];
  }
  const extra = [];
  for (const [name, body] of Object.entries(pics)) {
    const m = name.match(/^doll_look_(hair|eyes|mouth|beard)_(.+)$/);
    if (!m) continue;
    const alias = `${m[1]}_${m[2]}`;
    if (pics[alias]) continue;
    const at = body.split(',').map(s => +s.trim());
    const k = at[7] == null ? 1 : at[7];
    at[6] = Math.round(at[6] + HEAD_TO_FEET * k);
    extra.push(`\t\t["${alias}"] = { ${at.join(', ')} },`);
  }
  if (!extra.length) return 0;
  atlas = atlas.replace(
    /\n\t\} :: \{ \[string\]: \{ number \} \}/,
    `\n${extra.join('\n')}\n\t} :: { [string]: { number } }`
  );
  fs.writeFileSync(atlasPath, atlas);
  return extra.length;
}

function dropAtlasPrefixes(prefixes) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  for (const prefix of prefixes) {
    atlas = atlas.replace(new RegExp(`\\t\\t\\["${prefix}[^"]+"\\] = \\{[^}]+\\},\\n`, 'g'), '');
  }
  fs.writeFileSync(atlasPath, atlas);
}

async function dumpPreviewPngs(lab, pics, dump, want) {
  fs.mkdirSync(dump, { recursive: true });
  for (const p of pics) {
    if (want && !want(p.name)) continue;
    const url = await lab.page.evaluate(
      ({ w, h, b }) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
        c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
        return c.toDataURL();
      },
      { w: p.w, h: p.h, b: p.px.toString('base64') }
    );
    fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
  }
}

function appendNamedPics(pics, fromSheet, dropPrefix) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  if (dropPrefix) {
    atlas = atlas.replace(new RegExp(`\\t\\t\\["${dropPrefix}[^"]+"\\] = \\{[^}]+\\},\\n`, 'g'), '');
  }
  const m = atlas.match(/sheets = (\d+)/);
  if (!m) throw new Error('Atlas.sheets missing');
  fs.readdirSync(OUT)
    .filter(f => /^Sheet(\d+)/.test(f) && +RegExp.$1 >= fromSheet)
    .forEach(f => fs.unlinkSync(path.join(OUT, f)));
  const nNew = writePackedSheets(pics, fromSheet);
  const packedEnd = fromSheet + nNew - 1;
  const oldTotal = +m[1];
  // Deleting from fromSheet onward must not keep a stale higher sheet count (gap of missing files).
  const total = fromSheet <= oldTotal ? packedEnd : Math.max(oldTotal, packedEnd);
  atlas = atlas.replace(/sheets = \d+/, `sheets = ${total}`);
  const lines = pics
    .map(p => {
      const at = [...p.at];
      at[0] = at[0] + fromSheet - 1;
      return `\t\t["${p.name}"] = { ${at.map((v, i) => (i < 7 ? Math.round(v) : v)).join(', ')} },`;
    })
    .join('\n');
  atlas = atlas.replace(/\n\t\} :: \{ \[string\]: \{ number \} \}/, `\n${lines}\n\t} :: { [string]: { number } }`);
  fs.writeFileSync(atlasPath, atlas);
  return { nNew, total, first: fromSheet };
}

function appendFortPics(pics, oldSheets) {
  // After loadout slots on sheet 47; never overwrite those.
  return appendNamedPics(pics, oldSheets || 48, 'fort_');
}

/** Film the web hotbar's four slots for Knight, Mage, Cleric and Barbarian (original item art, native 160×58). */
function readLoadouts() {
  const out = [];
  menu.style.display = 'none';
  const paper = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const hold = party.slice();
  const w = beltWidth(),
    left = beltLeft(),
    top = beltTop(),
    b = w / 4;
  const main = ctx;
  for (const m of hold) {
    ctrl = m;
    const sheet = paper(VW, VH);
    ctx = sheet.getContext('2d');
    ctx.fillText = () => {};
    drawHotbar();
    const cls = m.cid || (m.c && m.c.id) || 'knight';
    for (let i = 0; i < 4; i++) {
      const cut = paper(Math.round(b), 58);
      cut.getContext('2d').drawImage(sheet, left + i * b, top + 46, b, 58, 0, 0, cut.width, 58);
      const px = new Uint8Array(cut.getContext('2d').getImageData(0, 0, cut.width, 58).data.buffer);
      let bin = '';
      for (let n = 0; n < px.length; n += 8192) {
        bin += String.fromCharCode.apply(null, px.subarray(n, n + 8192));
      }
      out.push({
        name: `slot_${cls}_${i}`,
        w: cut.width,
        h: 58,
        x: 0,
        y: 0,
        k: 1,
        px: btoa(bin),
      });
    }
  }
  ctx = main;
  return out;
}

/** Film only the missing companion cut cells (1, 4) and the odd zombie walk frames. */
function readMissingFrames(FIGURE) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (name, canvas, x, y, trim = true, k = 1) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = 0,
      y0 = 0,
      x1 = w - 1,
      y1 = h - 1;
    if (trim) {
      x0 = w;
      y0 = h;
      x1 = 0;
      y1 = 0;
      for (let i = 3, n = 0; i < px.length; i += 4, n++)
        if (px[i] > 40) {
          x0 = Math.min(x0, n % w);
          x1 = Math.max(x1, n % w);
          y0 = Math.min(y0, (n / w) | 0);
          y1 = Math.max(y1, (n / w) | 0);
        }
    }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const snap = (name, w, h, ox, oy, scale, draw) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (scale !== 1) ctx.scale(scale, scale);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    add(name, c, ox * scale, oy * scale, true, scale);
    return c;
  };
  weather.wind = 0;
  const all = party.slice();
  let me = all[0];
  ents.length = 0;
  setTorch(false);
  ctrl = { ...all[0] };
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();
  for (me of all) {
    if (me.cid === 'knight' || me.cid === 'mage') continue;
    const who = me.cid + '_';
    me.ai = true;
    party.length = 0;
    party.push(me);
    const swings = meleeStyle(weapon(me)).steps.length;
    const moments = [1, 4];
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      me.atk = null;
      me.blocking = false;
      me.guardT = 0;
      me.bobWalk = false;
      me.vx = me.vy = me.stride = 0;
      me.combo = null;
      for (let n = 0; n < swings; n++) {
        me.x = me.y = me.z = 0;
        me.face = face;
        me.sta = 1e6;
        me.atk = null;
        startSwing(me, 'right');
        const a = me.atk;
        if (!a) throw new Error('no swing for ' + who + n);
        me.combo.until = Infinity;
        a.face = face;
        a.turn = 0;
        const at = [
          a.wind * 0.7,
          a.wind + a.strike * 0.3,
          a.wind + a.strike * 0.6,
          a.wind + a.strike * 0.95,
          a.wind + a.strike + a.rec * 0.45,
        ];
        moments.forEach(k => {
          a.t = at[k];
          me.x = me.y = me.z = 0;
          me.face = face;
          BAKED.delete('roblox');
          snap(who + `cut${n}${k}_${d}`, 320, 280, 160, 190, FIGURE, () => {
            ctx.fillText = () => {};
            drawEnt(me);
          });
        });
        me.swingFrom = {
          from: comboPose(a, a.wind + a.strike),
          fromEffort: swingEffort(a),
          fromCrouch: swingCrouch(a),
        };
      }
      me.atk = null;
      me.swingFrom = null;
    }
  }
  const FOE_LEFT = 176,
    FOE_TOP = 240,
    FOE_BOTTOM = 34;
  const frameOf = (type, color, back, act, n, variant, flip) => {
    const L = FoeArt.looks[type],
      saved = L.size;
    L.size = saved * FIGURE;
    let f;
    try {
      f = FoeArt.frame(type, color, back, act, n, '\0hires', variant, flip);
    } finally {
      L.size = saved;
    }
    const size = saved * FIGURE;
    const sw = 2 * Math.ceil(FOE_LEFT * size);
    const sh = Math.ceil((FOE_TOP + FOE_BOTTOM) * size);
    const feet = Math.round(FOE_TOP * size);
    const x0 = sw / 2 - f.ox;
    const y0 = feet - f.oy;
    if (y0 <= 0.5 || x0 <= 0.5 || x0 + f.image.width >= sw - 0.5 || y0 + f.image.height >= sh - 0.5) {
      throw new Error(`clipped foe frame ${type} ${act}${n}`);
    }
    return f;
  };
  for (const [look, type, variant] of [
    [0, 'zombie', 0],
    [1, 'zombie', 1],
    [2, 'zombie_runner', 0],
    [3, 'zombie_bomber', 0],
    [4, 'zombie_armored', 0],
  ])
    for (const back of [false, true])
      for (const flip of [false, true])
        [1, 3, 5, 7].forEach(n => {
          const f = frameOf(type, EN[type].color, back, 'walk', n, variant, flip);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_w${n}`, f.image, f.ox, f.oy, true, FIGURE);
        });
  return out;
}

const CLOTHES_FROM_SHEET = 112;
const CLOTHES_DRAWING = ['knight', 'mage', 'cleric', 'barbarian', 'ranger', 'engineer', 'bard', 'carpenter'];
const CLOTHES_PREVIEW = ['knight', 'mage', 'cleric', 'ranger'];

function dropTierFilmLines() {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  atlas = atlas.replace(/\t\t\["[^"]*t[2-5]_[^"]+"\] = \{[^}]+\},\n/g, '');
  fs.writeFileSync(atlasPath, atlas);
}

function readClothesArt(opts) {
  const FIGURE = opts.FIGURE,
    classList = opts.classList;
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (name, canvas, x, y, trim = true, k = 1) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = 0,
      y0 = 0,
      x1 = w - 1,
      y1 = h - 1;
    if (trim) {
      x0 = w;
      y0 = h;
      x1 = 0;
      y1 = 0;
      for (let i = 3, n = 0; i < px.length; i += 4, n++)
        if (px[i] > 40) {
          x0 = Math.min(x0, n % w);
          x1 = Math.max(x1, n % w);
          y0 = Math.min(y0, (n / w) | 0);
          y1 = Math.max(y1, (n / w) | 0);
        }
    }
    if (x1 < x0) return;
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const snap = (name, w, h, ox, oy, scale, draw) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (scale !== 1) ctx.scale(scale, scale);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    add(name, c, ox * scale, oy * scale, true, scale);
    return c;
  };
  weather.wind = 0;
  ents.length = 0;
  setTorch(false);
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();
  const byClass = {};
  for (const [id, it] of Object.entries(IT)) {
    if (it && it.type === 'armor' && it.armorClass && it.tier) {
      const v = Math.max(1, Math.min(5, Math.ceil(it.tier / 2)));
      (byClass[it.armorClass] ||= {})[v] = id;
    }
  }
  const SUB = {
    carpenter: { cid: 'engineer', subclass: 'carpenter' },
    nun: { cid: 'cleric', subclass: 'nun' },
    musketeer: { cid: 'ranger', subclass: 'musketeer' },
    mage_musketeer: { cid: 'ranger', subclass: 'mage_musketeer' },
    glyph_engineer: { cid: 'engineer', subclass: 'glyph_engineer' },
    bowman: { cid: 'knight', subclass: 'bowman' },
    darkpriest: { cid: 'cleric', subclass: 'darkpriest' },
  };
  const poseBody = (me0, who, name, face) => {
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    try {
      snap(who + name, 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        if (me0.sliding) {
          const fillRect = ctx.fillRect;
          ctx.fillRect = (x, y, w, h) => {
            if (w === 28 && h === 4) return;
            return fillRect.call(ctx, x, y, w, h);
          };
        }
        drawEnt(me0);
      });
    } catch (e) {
      if (!String(e.message || e).includes('nothing drawn')) throw e;
    }
  };
  const atkName = cid => (cid === 'mage' || cid === 'ranger' || cid === 'mage_musketeer' ? 'cast0_2' : 'cut00_2');
  const filmClass = (cid, tiers, compact) => {
    const spec = SUB[cid] || { cid, subclass: null };
    const me0 = makeMember({ ...spec, gender: 'Male', hair: 'm_spiky' }, true);
    me0.ai = true;
    party.length = 0;
    party.push(me0);
    ctrl = { ...me0 };
    const who =
      spec.cid === 'knight' && !spec.subclass
        ? ''
        : cid === 'carpenter'
          ? 'carpenter_'
          : spec.cid === 'knight'
            ? ''
            : spec.cid + '_';
    const ladder = byClass[cid] || byClass[spec.subclass || spec.cid] || {};
    const wantTiers = tiers || [2, 3, 4, 5];
    for (const v of wantTiers) {
      const body = ladder[v];
      if (!body) continue;
      me0.eq = me0.eq || {};
      me0.eq.body = body;
      me0.atk = null;
      me0.blocking = false;
      me0.guardT = 0;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.sprint = false;
      me0.crouch = false;
      me0.sliding = false;
      me0.expression = null;
      me0.aimBlend = 0;
      const tag = compact ? `t${v}_` : `t${v}_`;
      for (let d = 0; d < 8; d++) {
        const face = (d * Math.PI) / 4;
        poseBody(me0, who, `${tag}idle_${d}`, face);
      }
      for (const d of [0, 2, 4, 6]) {
        const face = (d * Math.PI) / 4;
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.stride = ((2 % 3) / 3) * AUD.stepDistance;
        poseBody(me0, who, `${tag}walk2_${d}`, face);
      }
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      const face2 = (2 * Math.PI) / 4;
      me0.crouch = true;
      me0.crouchPose = 1;
      poseBody(me0, who, `${tag}crouch_2`, face2);
      me0.sliding = true;
      me0.vx = Math.cos(face2) * 5;
      me0.vy = Math.sin(face2) * 5;
      poseBody(me0, who, `${tag}slide_2`, face2);
      me0.sliding = false;
      me0.crouch = false;
      me0.crouchPose = 0;
      me0.vx = me0.vy = me0.stride = 0;
      const attack = atkName(spec.cid);
      if (attack.startsWith('cast')) {
        me0.expression = 'aim';
        me0.aimBlend = 1;
        poseBody(me0, who, `${tag}${attack}`, face2);
        me0.expression = null;
        me0.aimBlend = 0;
      } else {
        try {
          me0.face = face2;
          me0.sta = 1e6;
          me0.atk = null;
          startSwing(me0, 'right');
          const a = me0.atk;
          if (a) {
            me0.combo.until = Infinity;
            a.face = face2;
            a.turn = 0;
            a.t = a.wind * 0.7;
            poseBody(me0, who, `${tag}${attack}`, face2);
          }
        } catch (e) {
          if (!String(e.message || e).includes('nothing drawn')) throw e;
        }
        me0.atk = null;
        me0.swingFrom = null;
      }
    }
  };
  window.__CLOTHES_WEB = [];
  const saveWeb = (label, canvas) => {
    window.__CLOTHES_WEB.push({ name: label, url: canvas.toDataURL('image/png') });
  };
  const webSnap = (label, me0, face, setup) => {
    setup();
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    const c = document.createElement('canvas');
    c.width = Math.ceil(320 * FIGURE);
    c.height = Math.ceil(280 * FIGURE);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    ctx.scale(FIGURE, FIGURE);
    camSX = VW / 2 - 160;
    camSY = VH / 2 - 190;
    try {
      ctx.fillText = () => {};
      drawEnt(me0);
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    saveWeb(label, c);
  };
  for (const cid of classList) {
    filmClass(cid, [2, 3, 4, 5], true);
  }
  // Web comparison snaps for the review grid (T1–T5 idle/walk/attack), even if not packed.
  for (const cid of ['knight', 'mage', 'cleric', 'ranger']) {
    const spec = SUB[cid] || { cid, subclass: null };
    const me0 = makeMember({ ...spec, gender: 'Male', hair: 'm_spiky' }, true);
    me0.ai = true;
    const ladder = byClass[cid] || {};
    const attack = atkName(spec.cid);
    const face = (2 * Math.PI) / 4;
    for (let v = 1; v <= 5; v++) {
      const body = ladder[v];
      if (!body) continue;
      me0.eq = me0.eq || {};
      me0.eq.body = body;
      me0.atk = null;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.crouch = false;
      me0.sliding = false;
      me0.expression = null;
      me0.aimBlend = 0;
      webSnap(`web-${cid}-t${v}-idle`, me0, face, () => {});
      webSnap(`web-${cid}-t${v}-walk`, me0, face, () => {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.stride = ((2 % 3) / 3) * AUD.stepDistance;
      });
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      webSnap(`web-${cid}-t${v}-atk`, me0, face, () => {
        if (attack.startsWith('cast')) {
          me0.expression = 'aim';
          me0.aimBlend = 1;
        } else {
          try {
            me0.sta = 1e6;
            me0.atk = null;
            startSwing(me0, 'right');
            const a = me0.atk;
            if (a) {
              me0.combo.until = Infinity;
              a.face = face;
              a.turn = 0;
              a.t = a.wind * 0.7;
            }
          } catch (_) {}
        }
      });
      me0.atk = null;
      me0.expression = null;
      me0.aimBlend = 0;
    }
  }
  window.__CLOTHES = out;
  return out.length;
}

if (process.argv[2] === 'sounds') {
  writeSounds();
  console.log('wrote Sounds.luau with bus from data/sounds.json');
  return;
}

if (process.argv[2] === 'doll') {
  require('./roblox-doll.js')
    .run()
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
  return;
}

if (process.argv[2] === 'clothes' || process.argv[2] === 'clothes-mask' || process.argv[2] === 'clothes-diff') {
  require('./roblox-outfit-diff.js')
    .run()
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
  return;
}

/** Menu class numbers, kits, look lists and hair colours from the web data. Fail the Roblox check if they drift. */
function writeMenuStats() {
  const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/defaults.json'), 'utf8'));
  const hairSrc = fs.readFileSync(path.join(__dirname, '../js/19-hair.js'), 'utf8');
  const faceSrc = fs.readFileSync(path.join(__dirname, '../js/19-face.js'), 'utf8');
  const beardSrc = fs.readFileSync(path.join(__dirname, '../js/19-beards.js'), 'utf8');
  const keysOf = (src, name) => {
    const m = src.match(new RegExp(`const ${name} = \\{([\\s\\S]*?)\\n\\};`));
    if (!m) return [];
    return [...m[1].matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map(x => x[1]);
  };
  const hairColors = {};
  const hairBlock = hairSrc.match(/const HAIR_COLORS = \{([\s\S]*?)\n\};/);
  if (hairBlock) {
    for (const row of hairBlock[1].matchAll(/^\s{2}([A-Za-z0-9_]+):\s*'([^']+)'/gm)) hairColors[row[1]] = row[2];
  }
  const OFF = { darkpriest: true };
  const base = D.scaling.base;
  const open = Object.keys(D.classes).filter(id => !OFF[id]);
  const shown = {};
  const kits = {};
  const kitName = raw => {
    const out = [];
    for (const part of String(raw || '').split(',')) {
      const trimmed = part.trim();
      const m = trimmed.match(/^(.*?)\s+[x×](\d+)$/);
      const id = (m ? m[1] : trimmed).trim();
      const n = m ? Number(m[2]) : 1;
      const name = (D.items[id] && D.items[id].name) || id.replace(/_/g, ' ');
      out.push(n > 1 ? `${name}  ×  ${n}` : name);
    }
    return out;
  };
  for (const id of open) {
    const c = D.classes[id];
    const health = Math.round(c.hp * base);
    shown[id] = {
      health,
      stamina: Math.round(c.stamina),
      mana: Math.round(c.mana || 0),
      ink: Math.round(c.ink || 0),
      healthBar: Math.max(150 * base, health),
      staminaBar: 150,
    };
    kits[id] = {
      name: c.name,
      blurb: c.blurb,
      items: kitName(c.items),
    };
  }
  const body =
    NOTE +
    `return ${luau({
      base,
      open,
      shown,
      kits,
      hairColors,
      brows: keysOf(faceSrc, 'BROW_STYLES'),
      mustache: keysOf(beardSrc, 'MUSTACHE_STYLES'),
      marks: keysOf(faceSrc, 'BLEMISH_STYLES'),
      extras: keysOf(faceSrc, 'FACE_ACC_STYLES'),
    })}\n`;
  fs.writeFileSync(path.join(__dirname, '../roblox/game/src/shared/MenuStats.luau'), body);
  console.log('MenuStats', open.join(','), 'knight health', shown.knight.health);
}

if (process.argv[2] === 'patch-melee') {
  const D = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/defaults.json'), 'utf8'));
  const file = path.join(OUT, 'Numbers.luau');
  let text = fs.readFileSync(file, 'utf8');
  text = patchMeleeCombat(text, D);
  fs.writeFileSync(file, text);
  console.log('patched meleeStyles, meleeClass, dagger from defaults.json');
  process.exit(0);
}

if (process.argv[2] === 'patch-numbers') {
  patchNumbersFromWebDefaults();
  writeMenuStats();
  process.exit(0);
}

if (process.argv[2] === 'menu') {
  writeMenuStats();
  process.exit(0);
}

// Films only the damage numbers and class emblems the atlas is missing, onto new sheets.
if (process.argv[2] === 'screen-missing') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.evaluate(addHelpers);
    // readArt's opening defines window.addArt; run that part alone
    const head = readArt.toString();
    const addArt = head.slice(head.indexOf('const out'), head.indexOf('const snap'));
    await lab.page.evaluate(`(() => {${addArt}\nwindow.artMade = out;})()`);
    const screen = await lab.page.evaluate(readScreen, true);
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const pics = screen.pics.filter(p => /^(number|emblem)_/.test(p.name) && !atlas.includes(`["${p.name}"]`));
    for (const p of pics) p.px = Buffer.from(p.px, 'base64');
    if (pics.length) {
      const first = +atlas.match(/sheets = (\d+)/)[1] + 1;
      const info = appendNamedPics(pics, first);
      console.log(`screen-missing: ${pics.length} pictures on ${info.nNew} sheet(s) from ${first}`);
    }
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'squeeze') {
  squeezeAtlas();
  process.exit(0);
}

if (process.argv[2] === 'look-aliases') {
  console.log('look aliases', emitLookAliases());
  process.exit(0);
}

if (process.argv[2] === 'drop-unused') {
  const prefixes = process.argv.slice(3);
  dropAtlasPrefixes(prefixes.length ? prefixes : ['hair_']);
  squeezeAtlas();
  process.exit(0);
}

if (process.argv[2] === 'recompress') {
  recompressSheets();
  process.exit(0);
}

if (process.argv[2] === 'looks') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(addHelpers);
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
      menu.style.display = 'none';
    });
    const nPics = await lab.page.evaluate(readLooksArt, FIGURE);
    const pics = [];
    for (let i = 0; i < nPics; i += 20) {
      const chunk = await lab.page.evaluate(({ a, b }) => window.__LOOKS.slice(a, b), {
        a: i,
        b: Math.min(nPics, i + 20),
      });
      for (const p of chunk) {
        p.px = Buffer.from(p.px, 'base64');
        pics.push(p);
      }
    }
    const ships = await lab.page.evaluate(async FIGURE => {
      const out = [];
      const text64 = bytes => {
        let t = '';
        for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return btoa(t);
      };
      const kinds = ['small', 'large', 'afloat', 'pirate'];
      // js/66-airshipart.js `at` w,h — crop the filmed hull, not the propeller strip under it.
      const ART = {
        small: { 0: [491, 527], 4: [491, 527], 8: [491, 538], 12: [491, 538] },
        pirate: { 0: [967, 788], 4: [967, 788], 8: [967, 746], 12: [967, 746] },
        afloat: { 0: [967, 788], 4: [967, 788], 8: [967, 746], 12: [967, 746] },
        large: { 0: [1303, 1107], 4: [1303, 1107], 8: [1303, 991], 12: [1303, 991] },
      };
      for (const kind of kinds) {
        for (const d of [0, 4, 8, 12]) {
          const img = new Image();
          img.src = 'art/airships/' + kind + '-' + d + '.webp?v=' + (window.WT_V || 1);
          try {
            await img.decode();
          } catch {
            continue;
          }
          const cap = 1000;
          const art = (ART[kind] && ART[kind][d]) || [img.naturalWidth, img.naturalHeight];
          const srcW = Math.min(img.naturalWidth, art[0]);
          const srcH = Math.min(img.naturalHeight, art[1]);
          const s = Math.min(FIGURE, cap / srcW, cap / srcH);
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.ceil(srcW * s));
          c.height = Math.max(1, Math.ceil(srcH * s));
          const g = c.getContext('2d');
          g.imageSmoothingEnabled = true;
          g.imageSmoothingQuality = 'high';
          g.drawImage(img, 0, 0, srcW, srcH, 0, 0, c.width, c.height);
          const px = g.getImageData(0, 0, c.width, c.height).data;
          let x0 = c.width,
            y0 = c.height,
            x1 = 0,
            y1 = 0;
          for (let i = 3, n = 0; i < px.length; i += 4, n++)
            if (px[i] > 40) {
              x0 = Math.min(x0, n % c.width);
              x1 = Math.max(x1, n % c.width);
              y0 = Math.min(y0, (n / c.width) | 0);
              y1 = Math.max(y1, (n / c.width) | 0);
            }
          if (x1 < x0) continue;
          const cw = x1 - x0 + 1,
            ch = y1 - y0 + 1;
          out.push({
            name: `ship_${kind}_${d}`,
            w: cw,
            h: ch,
            x: cw / 2,
            y: ch * 0.82,
            k: s,
            px: text64(g.getImageData(x0, y0, cw, ch).data),
          });
        }
      }
      return out;
    }, FIGURE);
    for (const p of ships) {
      p.px = Buffer.from(p.px, 'base64');
      pics.push(p);
    }
    const dump = process.argv[3] || '/tmp/roblox-looks';
    fs.mkdirSync(dump, { recursive: true });
    const want = new Set([
      'fidle_0',
      'fidle_2',
      'fmage_idle_0',
      'fcleric_idle_0',
      'doll_look_hair_f_twintails_0',
      'doll_look_hair_m_spiky_0',
      'armor_0',
      'armor_2',
      'ship_small_4',
      'foe0_00_f1',
    ]);
    await dumpPreviewPngs(
      lab,
      pics,
      dump,
      n => want.has(n) || n.startsWith('fidle_') || n.startsWith('doll_look_hair_f_twintails') || n.startsWith('ship_')
    );
    dropAtlasPrefixes([
      'hair_',
      'beard_',
      'eyes_',
      'mouth_',
      'armor_',
      'ship_',
      'fidle',
      'fmage_',
      'fcleric_',
      'fbarbarian_',
      'franger_',
      'fengineer_',
      'fbard_',
    ]);
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const fromSheet = +(atlas.match(/sheets = (\d+)/) || [null, 0])[1] + 1;
    const info = appendNamedPics(pics, fromSheet);
    console.log(
      `looks: ${pics.length} pictures on ${info.nNew} sheet(s) from ${fromSheet}, Atlas.sheets=${info.total}`
    );
    if (lab.errors.length) console.log(lab.errors.slice(0, 8));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'faces') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(addHelpers);
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
      menu.style.display = 'none';
    });
    const nPics = await lab.page.evaluate(readFaceArt, FIGURE);
    const pics = [];
    for (let i = 0; i < nPics; i += 20) {
      const chunk = await lab.page.evaluate(({ a, b }) => window.__FACES.slice(a, b), {
        a: i,
        b: Math.min(nPics, i + 20),
      });
      for (const p of chunk) {
        p.px = Buffer.from(p.px, 'base64');
        pics.push(p);
      }
    }
    const dump = process.argv[3] || '/tmp/roblox-faces';
    fs.mkdirSync(dump, { recursive: true });
    await dumpPreviewPngs(lab, pics, dump, n =>
      /^(eyes|mouth)_(m_default|f_default|m_sharp|f_doe|m_grin|f_smile)_0$/.test(n)
    );
    dropAtlasPrefixes(['eyes_', 'mouth_']);
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const fromSheet = +(atlas.match(/sheets = (\d+)/) || [null, 0])[1] + 1;
    const info = appendNamedPics(pics, fromSheet);
    console.log(
      `faces: ${pics.length} pictures on ${info.nNew} sheet(s) from ${fromSheet}, Atlas.sheets=${info.total}`
    );
    if (lab.errors.length) console.log(lab.errors.slice(0, 8));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'carpenter') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(addHelpers);
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, { party: 'knight,engineer' });
      menu.style.display = 'none';
      const m = party.find(p => p.cid === 'engineer');
      if (m) {
        m.subclass = 'carpenter';
        m.eq.weapon = 'one_handed_axe';
      }
    });
    const pics = (await lab.page.evaluate(readExtraClassArt, FIGURE)).filter(p => p.name.startsWith('carpenter_'));
    for (const p of pics) p.px = Buffer.from(p.px, 'base64');
    const dump = process.argv[3] || '/tmp/roblox-carpenter';
    fs.mkdirSync(dump, { recursive: true });
    const preview = pics.filter(p => /carpenter_idle_2|carpenter_walk2_2|carpenter_cut02_2/.test(p.name));
    for (const p of preview) {
      const url = await lab.page.evaluate(
        ({ w, h, b }) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
          c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
          return c.toDataURL();
        },
        { w: p.w, h: p.h, b: p.px.toString('base64') }
      );
      fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const fromSheet = +(atlas.match(/sheets = (\d+)/) || [null, 0])[1] + 1;
    const info = appendNamedPics(pics, fromSheet);
    console.log(
      `carpenter: ${pics.length} pictures on ${info.nNew} sheet(s) from ${fromSheet}, Atlas.sheets=${info.total}`
    );
    if (lab.errors.length) console.log(lab.errors.slice(0, 8));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

/** Eyes and mouth overlays: pixel-diff vs that gender's default so the idle body keeps a visible face. */
function readFaceArt(FIGURE) {
  const out = [];
  const snap = (name, w, h, ox, oy, scale, draw) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (scale !== 1) ctx.scale(scale, scale);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    return c;
  };
  const pixelsOf = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const diffHair = (full, bald) => {
    const a = pixelsOf(full),
      b = pixelsOf(bald),
      c = document.createElement('canvas');
    c.width = full.width;
    c.height = full.height;
    const outPx = c.getContext('2d').createImageData(c.width, c.height);
    for (let i = 0; i < a.data.length; i += 4) {
      const da =
        Math.abs(a.data[i] - b.data[i]) +
        Math.abs(a.data[i + 1] - b.data[i + 1]) +
        Math.abs(a.data[i + 2] - b.data[i + 2]) +
        Math.abs(a.data[i + 3] - b.data[i + 3]);
      if (da > 12 && a.data[i + 3] > 20) {
        outPx.data[i] = a.data[i];
        outPx.data[i + 1] = a.data[i + 1];
        outPx.data[i + 2] = a.data[i + 2];
        outPx.data[i + 3] = a.data[i + 3];
      }
    }
    c.getContext('2d').putImageData(outPx, 0, 0);
    return c;
  };
  weather.wind = 0;
  ents.length = 0;
  setTorch(false);
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();
  // time=0 is inside the blink window (t % 3.9 < 0.12), so every eye style would match.
  time = 1.6;
  const me0 = party[0] || ctrl;
  me0.ai = true;
  party.length = 0;
  party.push(me0);
  ctrl = { ...me0 };
  me0.cid = 'knight';
  me0.subclass = null;
  me0.eq = me0.eq || {};
  me0.eq.head = null;
  me0.eq.body = null;
  me0.atk = null;
  me0.blocking = false;
  me0.guardT = 0;
  me0.bobWalk = false;
  me0.vx = me0.vy = me0.stride = 0;
  me0.sprint = false;
  me0.crouch = false;
  me0.sliding = false;
  me0.beard = 'none';
  me0.mustache = 'none';
  me0.x = me0.y = me0.z = 0;
  me0.talkUntil = time + 60;
  const DIRS = [0, 2, 4, 6];
  const addFace = (name, canvas, x, y, k) => {
    // snap/add already ran for _tmp only; layer must be added here
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let i = 3, n = 0; i < px.length; i += 4, n++)
      if (px[i] > 20) {
        x0 = Math.min(x0, n % w);
        x1 = Math.max(x1, n % w);
        y0 = Math.min(y0, (n / w) | 0);
        y1 = Math.max(y1, (n / w) | 0);
      }
    if (x1 < x0) return;
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    const text64 = bytes => {
      let t = '';
      for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(t);
    };
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  for (const eid of EYE_IDS) {
    const group = (EYE_STYLES[eid] && EYE_STYLES[eid].group) || 'male';
    const fem = group === 'female';
    const def = fem ? 'f_default' : 'm_default';
    if (eid === def) continue;
    me0.gender = fem ? 'Female' : 'Male';
    me0.hair = fem ? 'f_twintails' : 'm_spiky';
    me0.mouth = fem ? 'f_default' : 'm_default';
    for (const d of DIRS) {
      const face = (d * Math.PI) / 4;
      me0.face = face;
      me0.eyes = eid;
      BAKED.delete('roblox');
      const full = snap('_tmp_full', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.eyes = def;
      BAKED.delete('roblox');
      const base = snap('_tmp_base', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.eyes = eid;
      addFace(`eyes_${eid}_${d}`, diffHair(full, base), 160 * FIGURE, 190 * FIGURE, FIGURE);
    }
  }
  for (const mid of MOUTH_IDS) {
    const group = (MOUTH_STYLES[mid] && MOUTH_STYLES[mid].group) || 'male';
    const fem = group === 'female';
    const def = fem ? 'f_default' : 'm_default';
    if (mid === def) continue;
    me0.gender = fem ? 'Female' : 'Male';
    me0.hair = fem ? 'f_twintails' : 'm_spiky';
    me0.eyes = fem ? 'f_default' : 'm_default';
    for (const d of DIRS) {
      const face = (d * Math.PI) / 4;
      me0.face = face;
      me0.mouth = mid;
      BAKED.delete('roblox');
      const full = snap('_tmp_full', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.mouth = def;
      BAKED.delete('roblox');
      const base = snap('_tmp_base', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.mouth = mid;
      addFace(`mouth_${mid}_${d}`, diffHair(full, base), 160 * FIGURE, 190 * FIGURE, FIGURE);
    }
  }
  window.__FACES = out;
  return out.length;
}

/** Feminine bodies, hair/face/beard overlays, armor plates, extra foe fall cells, airship stills. */
function readLooksArt(FIGURE) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (name, canvas, x, y, trim = true, k = 1) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = 0,
      y0 = 0,
      x1 = w - 1,
      y1 = h - 1;
    if (trim) {
      x0 = w;
      y0 = h;
      x1 = 0;
      y1 = 0;
      for (let i = 3, n = 0; i < px.length; i += 4, n++)
        if (px[i] > 40) {
          x0 = Math.min(x0, n % w);
          x1 = Math.max(x1, n % w);
          y0 = Math.min(y0, (n / w) | 0);
          y1 = Math.max(y1, (n / w) | 0);
        }
    }
    if (x1 < x0) return;
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const snap = (name, w, h, ox, oy, scale, draw) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (scale !== 1) ctx.scale(scale, scale);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    if (!String(name).startsWith('_tmp')) add(name, c, ox * scale, oy * scale, true, scale);
    return c;
  };
  const pixelsOf = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const diffHair = (full, bald) => {
    const a = pixelsOf(full),
      b = pixelsOf(bald),
      c = document.createElement('canvas');
    c.width = full.width;
    c.height = full.height;
    const out = c.getContext('2d').createImageData(c.width, c.height);
    for (let i = 0; i < a.data.length; i += 4) {
      const da =
        Math.abs(a.data[i] - b.data[i]) +
        Math.abs(a.data[i + 1] - b.data[i + 1]) +
        Math.abs(a.data[i + 2] - b.data[i + 2]) +
        Math.abs(a.data[i + 3] - b.data[i + 3]);
      if (da > 24 && a.data[i + 3] > 40) {
        out.data[i] = a.data[i];
        out.data[i + 1] = a.data[i + 1];
        out.data[i + 2] = a.data[i + 2];
        out.data[i + 3] = a.data[i + 3];
      }
    }
    c.getContext('2d').putImageData(out, 0, 0);
    return c;
  };
  weather.wind = 0;
  ents.length = 0;
  setTorch(false);
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();
  const CLASSES = ['knight', 'mage', 'cleric', 'barbarian', 'ranger', 'engineer', 'bard'];
  const me0 = party[0] || ctrl;
  me0.ai = true;
  party.length = 0;
  party.push(me0);
  ctrl = { ...me0 };
  const poseBody = (who, name, face) => {
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    try {
      snap(who + name, 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
    } catch (e) {
      if (!String(e.message || e).includes('nothing drawn')) throw e;
    }
  };
  for (const cid of CLASSES) {
    me0.cid = cid;
    me0.subclass = null;
    me0.gender = 'Female';
    me0.hair = 'f_twintails';
    me0.beard = 'none';
    me0.mustache = 'none';
    me0.mouth = 'f_default';
    me0.eyes = 'f_default';
    me0.eq = me0.eq || {};
    me0.eq.head = null;
    me0.eq.body = null;
    me0.atk = null;
    me0.blocking = false;
    me0.guardT = 0;
    me0.bobWalk = false;
    me0.vx = me0.vy = me0.stride = 0;
    me0.sprint = false;
    me0.crouch = false;
    me0.sliding = false;
    const who = cid === 'knight' ? 'f' : 'f' + cid + '_';
    const compact = cid === 'knight';
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      poseBody(who, `idle_${d}`, face);
      if (!compact) continue;
      for (const f of [0, 2, 4]) {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        poseBody(who, `walk${f}_${d}`, face);
      }
      me0.sprint = true;
      for (const f of [0, 2, 4]) {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 5;
        me0.vy = Math.sin(face) * 5;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        poseBody(who, `run${f}_${d}`, face);
      }
      me0.sprint = false;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
    }
  }
  // Hair / beard / face overlays: pixel-diff of the idle knight so the body stays on its own film.
  me0.cid = 'knight';
  me0.subclass = null;
  me0.eq.head = null;
  me0.eq.body = null;
  me0.atk = null;
  me0.vx = me0.vy = me0.stride = 0;
  me0.bobWalk = false;
  const DIRS = [0, 2, 4, 6];
  const hairIds = HAIR_IDS;
  const savedHair = drawHairParts;
  for (const hid of hairIds) {
    const group = HAIR_STYLES[hid].group;
    me0.gender = group === 'female' ? 'Female' : 'Male';
    me0.hair = hid;
    me0.beard = 'none';
    me0.mustache = 'none';
    for (const d of DIRS) {
      const face = (d * Math.PI) / 4;
      me0.face = face;
      BAKED.delete('roblox');
      const full = snap('_tmp_full', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      // eq.head skips hair and changes the body cache key, so the bald snap is not the cached haired parts.
      me0.eq.head = 'helm';
      BAKED.delete('roblox');
      const bald = snap('_tmp_bald', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.eq.head = null;
      const hair = diffHair(full, bald);
      add(`hair_${hid}_${d}`, hair, 160 * FIGURE, 190 * FIGURE, true, FIGURE);
    }
  }
  drawHairParts = savedHair;
  for (const bid of BEARD_IDS) {
    if (bid === 'none') continue;
    me0.gender = 'Male';
    me0.hair = 'm_spiky';
    me0.beard = bid;
    me0.mustache = 'none';
    for (const d of DIRS) {
      const face = (d * Math.PI) / 4;
      me0.face = face;
      BAKED.delete('roblox');
      const full = snap('_tmp_full', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.beard = 'none';
      BAKED.delete('roblox');
      const bald = snap('_tmp_bald', 320, 280, 160, 190, FIGURE, () => {
        ctx.fillText = () => {};
        drawEnt(me0);
      });
      me0.beard = bid;
      const layer = diffHair(full, bald);
      add(`beard_${bid}_${d}`, layer, 160 * FIGURE, 190 * FIGURE, true, FIGURE);
    }
  }
  me0.beard = 'none';
  // Armor overlay: eq.body kit on idle knight, pixel-diff vs unequipped.
  me0.gender = 'Male';
  me0.hair = 'm_spiky';
  for (let d = 0; d < 8; d++) {
    const face = (d * Math.PI) / 4;
    me0.face = face;
    me0.eq.body = null;
    BAKED.delete('roblox');
    const plain = snap('_tmp_plain', 320, 280, 160, 190, FIGURE, () => {
      ctx.fillText = () => {};
      drawEnt(me0);
    });
    me0.eq.body = 'plate';
    BAKED.delete('roblox');
    const geared = snap('_tmp_gear', 320, 280, 160, 190, FIGURE, () => {
      ctx.fillText = () => {};
      drawEnt(me0);
    });
    me0.eq.body = null;
    add(`armor_${d}`, diffHair(geared, plain), 160 * FIGURE, 190 * FIGURE, true, FIGURE);
  }
  // Extra foe fall cells n=1 and n=3 (web CLAWS.fall has 5; atlas already has 0,2,4 as k 7,8,9).
  const FOE_LEFT = 176,
    FOE_TOP = 240,
    FOE_BOTTOM = 34;
  const frameOf = (type, color, back, act, n, variant, flip) => {
    const L = FoeArt.looks[type],
      saved = L.size;
    L.size = saved * FIGURE;
    let f;
    try {
      f = FoeArt.frame(type, color, back, act, n, '\0hires', variant, flip);
    } finally {
      L.size = saved;
    }
    const size = saved * FIGURE;
    const sw = 2 * Math.ceil(FOE_LEFT * size);
    const sh = Math.ceil((FOE_TOP + FOE_BOTTOM) * size);
    const feet = Math.round(FOE_TOP * size);
    const x0 = sw / 2 - f.ox;
    const y0 = feet - f.oy;
    if (y0 <= 0.5 || x0 <= 0.5 || x0 + f.image.width >= sw - 0.5 || y0 + f.image.height >= sh - 0.5) {
      throw new Error(`clipped foe frame ${type} ${act}${n}`);
    }
    return f;
  };
  for (const [look, type, variant] of [
    [0, 'zombie', 0],
    [1, 'zombie', 1],
    [2, 'zombie_runner', 0],
    [3, 'zombie_bomber', 0],
    [4, 'zombie_armored', 0],
  ])
    for (const back of [false, true])
      for (const flip of [false, true])
        for (const n of [1, 3]) {
          const f = frameOf(type, EN[type].color, back, 'fall', n, variant, flip);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_f${n}`, f.image, f.ox, f.oy, true, FIGURE);
        }
  window.__LOOKS = out;
  return out.length;
}

/** Compact 2× poses for Ranger, Engineer and Bard. Walk/run/idle keep faces; skip breath/hurt/crouch-walk to stay ≤64 sheets. */
function readExtraClassArt(FIGURE) {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const add = (name, canvas, x, y, trim = true, k = 1) => {
    const { width: w, height: h } = canvas;
    const px = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = 0,
      y0 = 0,
      x1 = w - 1,
      y1 = h - 1;
    if (trim) {
      x0 = w;
      y0 = h;
      x1 = 0;
      y1 = 0;
      for (let i = 3, n = 0; i < px.length; i += 4, n++)
        if (px[i] > 40) {
          x0 = Math.min(x0, n % w);
          x1 = Math.max(x1, n % w);
          y0 = Math.min(y0, (n / w) | 0);
          y1 = Math.max(y1, (n / w) | 0);
        }
    }
    if (x1 < x0) throw new Error('nothing drawn: ' + name);
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    out.push({
      name,
      w: cw,
      h: ch,
      x: x - x0,
      y: y - y0,
      k,
      px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data),
    });
  };
  const snap = (name, w, h, ox, oy, scale, draw) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    if (scale !== 1) ctx.scale(scale, scale);
    camSX = VW / 2 - ox;
    camSY = VH / 2 - oy;
    try {
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    add(name, c, ox * scale, oy * scale, true, scale);
    return c;
  };
  weather.wind = 0;
  const all = party.slice();
  let me = all[0];
  ents.length = 0;
  setTorch(false);
  ctrl = { ...all[0] };
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();
  for (me of all) {
    if (me.cid === 'knight' || me.cid === 'mage' || me.cid === 'cleric' || me.cid === 'barbarian') continue;
    const who = me.subclass === 'carpenter' ? 'carpenter_' : me.cid + '_';
    me.ai = true;
    party.length = 0;
    party.push(me);
    const shape = weapon(me).shape;
    const swings = shape === 'bow' || shape === 'musket' || shape === 'crossbow' ? 0 : 1;
    const pose = (name, face) => {
      me.x = me.y = me.z = 0;
      me.face = face;
      BAKED.delete('roblox');
      try {
        snap(who + name, 320, 280, 160, 190, FIGURE, () => {
          ctx.fillText = () => {};
          if (me.sliding) {
            const fillRect = ctx.fillRect;
            ctx.fillRect = (x, y, w, h) => {
              if (w === 28 && h === 4) return;
              return fillRect.call(ctx, x, y, w, h);
            };
          }
          drawEnt(me);
        });
      } catch (e) {
        if (!String(e.message || e).includes('nothing drawn')) throw e;
      }
    };
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      me.atk = null;
      me.blocking = false;
      me.guardT = 0;
      me.bobWalk = false;
      me.vx = me.vy = me.stride = 0;
      pose(`idle_${d}`, face);
      for (let f = 0; f < 6; f++) {
        me.bobWalk = true;
        me.vx = Math.cos(face) * 3;
        me.vy = Math.sin(face) * 3;
        me.leftStep = f >= 3;
        me.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(`walk${f}_${d}`, face);
      }
      me.bobWalk = false;
      me.sprint = true;
      me.bobWalk = true;
      for (const f of [0, 2, 4]) {
        me.vx = Math.cos(face) * 5;
        me.vy = Math.sin(face) * 5;
        me.leftStep = f >= 3;
        me.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(`run${f}_${d}`, face);
      }
      me.sprint = false;
      me.bobWalk = false;
      me.vx = me.vy = me.stride = 0;
      me.crouch = true;
      me.crouchPose = 1;
      pose(`crouch_${d}`, face);
      me.sliding = true;
      me.vx = Math.cos(face) * 5;
      me.vy = Math.sin(face) * 5;
      pose(`slide_${d}`, face);
      me.sliding = false;
      me.crouch = false;
      me.crouchPose = 0;
      me.vx = me.vy = me.stride = 0;
      me.expression = 'aim';
      me.aimBlend = 1;
      pose(`cast0_${d}`, face);
      me.expression = 'death';
      me.aimBlend = 0;
      pose(`down_${d}`, face);
      me.expression = 'hurt';
      me.crouchPose = 0.65;
      pose(`getup0_${d}`, face);
      me.crouchPose = 0;
      me.expression = null;
      me.blocking = true;
      me.guardT = 1;
      pose(`block_${d}`, face);
      me.blocking = false;
      me.guardT = 0;
      me.combo = null;
      for (let n = 0; n < swings; n++) {
        me.face = face;
        me.sta = 1e6;
        me.atk = null;
        startSwing(me, 'right');
        const a = me.atk;
        if (!a) continue;
        me.combo.until = Infinity;
        a.face = face;
        a.turn = 0;
        const at = [
          a.wind * 0.7,
          a.wind + a.strike * 0.3,
          a.wind + a.strike * 0.6,
          a.wind + a.strike * 0.95,
          a.wind + a.strike + a.rec * 0.45,
        ];
        for (let k = 0; k < 5; k++) {
          a.t = at[k];
          pose(`cut${n}${k}_${d}`, face);
        }
        me.swingFrom = {
          from: comboPose(a, a.wind + a.strike),
          fromEffort: swingEffort(a),
          fromCrouch: swingCrouch(a),
        };
      }
      me.atk = null;
      me.swingFrom = null;
    }
  }
  return out;
}

function readExtraClassKits(seed) {
  const EXTRA = ['ranger', 'engineer', 'bard'];
  const partyWant = 'knight,' + EXTRA.join(',');
  const kits = {};
  for (let level = 1; level <= LV.maxLevel; level++) {
    WT_DEV.load('waves-1', { level, seed, party: partyWant });
    window.__game.paused = true;
    for (const m of party) {
      if (!EXTRA.includes(m.cid)) continue;
      if (!kits[m.cid]) {
        const w = weapon(m),
          cl = CL[m.cid];
        let combo = {
          reset: 0.5,
          link: 0.1,
          assist: 3,
          assistExtra: 1.1,
          assistGap: 0.25,
          assistSpacing: 0.85,
          steps: [],
        };
        try {
          if (w.shape !== 'bow' && w.shape !== 'musket' && w.shape !== 'crossbow') combo = comboOf(m);
        } catch (e) {}
        kits[m.cid] = {
          name: m.c.name,
          size: m.r,
          distance: m.rts.dist,
          melee: !!m.rts.allowed.melee && w.shape !== 'bow',
          blockCost: m.c.blockCost,
          swingCost: w.staminaCost || 6,
          reach: w.reach || 1,
          charge: 0,
          hpPerLevel: cl.hpPerLevel,
          staminaPerLevel: cl.staminaPerLevel,
          manaPerLevel: cl.manaPerLevel,
          bandages: m.inv.filter(i => i.id === 'bandage').length,
          potions: m.inv.filter(i => i.id === 'health_potion').length,
          levels: [],
          combo,
        };
      }
      kits[m.cid].levels.push({
        hp: m.maxhp,
        stamina: maxSta(m),
        mana: m.c.mana,
        speed: m.c.speed,
        armor: armor(m),
        damage: m.mul.damage,
        haste: m.mul.attackSpeed,
        windup: m.mul.windup,
        blockCost: m.mul.blockCost,
        manaRegen: typeof manaRegenMul === 'function' ? manaRegenMul(m) : 1,
        manaCost: 1 - (m.mul.manaCost || 0),
        staminaRegen: m.add.staminaRegen || 0,
        parry: m.add.parryWindow || 0,
        parryStun: m.add.parryStun || 0,
        execute: m.add.execute || 0,
        hpOnKill: m.add.hpOnKill || 0,
        staOnKill: m.add.staOnKill || 0,
        spells: {},
      });
    }
  }
  const weapons = {};
  const items = {};
  const start = {};
  const by = weaponsByClass();
  for (const cls of EXTRA) {
    const list = by[cls] || [];
    weapons[cls] = list.map(id => ({ id, tier: IT[id].tier, shape: IT[id].shape }));
    start[cls] = list[0] && list[0];
    if (typeof start[cls] !== 'string') start[cls] = (weapons[cls][0] && weapons[cls][0].id) || null;
  }
  start.ranger = 'shortbow';
  start.engineer = 'eng_hammer';
  start.bard = 'bard_short_blade';
  const seen = new Set();
  for (const cls of EXTRA) for (const w of weapons[cls] || []) seen.add(w.id);
  seen.add('shortbow');
  seen.add('eng_hammer');
  seen.add('bard_short_blade');
  seen.add('one_handed_axe');
  seen.add('musket');
  for (const id of seen) {
    const it = IT[id];
    if (!it) continue;
    const row = {
      name: it.name,
      type: it.type,
      tier: it.tier || 0,
      damage: it.damage || 0,
      speed: it.speed || 1,
    };
    if (it.reach != null) row.reach = it.reach;
    if (it.staminaCost != null) row.staminaCost = it.staminaCost;
    if (it.shape != null) row.shape = it.shape;
    if (it.range != null) row.range = it.range;
    if (it.projectileSpeed != null) row.projectileSpeed = it.projectileSpeed;
    if (it.reload != null) row.reload = it.reload;
    if (it.maxTargets != null) row.maxTargets = it.maxTargets;
    if (it.weaponClass != null) row.weaponClass = it.weaponClass;
    if (it.heal != null) row.heal = it.heal;
    if (it.armor != null) row.armor = it.armor;
    if (it.w != null) row.w = it.w;
    if (it.h != null) row.h = it.h;
    if (it.color != null) row.color = it.color;
    items[id] = row;
  }
  const clothes = {};
  for (const id of ['ranger', 'engineer', 'bard', 'carpenter']) {
    const o = outfits[id];
    if (o) clothes[id] = { cloth: o.cloth, mantle: o.mantle, trim: o.trim, boots: o.boots, glove: o.glove, hem: o.hem };
  }
  return {
    kits,
    weapons,
    items,
    start,
    clothes,
    bow: BOW_DRAW,
    engineer: {
      swivelGun: ABIL.swivelGun,
      glyphTurret: ABIL.glyphTurret,
      quickBarricade: ABIL.quickBarricade,
      works: WORKS,
    },
    bard: D.bard,
    names: { ranger: CL.ranger.name, engineer: CL.engineer.name, bard: CL.bard.name },
  };
}

if (process.argv[2] === 'classes') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(addHelpers);
    const extra = await lab.page.evaluate(readExtraClassKits, SEED);
    save('Classes', `return ${luau(extra)}`);
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, { party: 'knight,ranger,engineer,bard' });
      menu.style.display = 'none';
    });
    const pics = await lab.page.evaluate(readExtraClassArt, FIGURE);
    const slots = await lab.page.evaluate(readLoadouts);
    const all = pics.concat(slots.filter(p => /slot_(ranger|engineer|bard)_/.test(p.name)));
    for (const p of all) p.px = Buffer.from(p.px, 'base64');
    const dump = process.argv[3] || '/tmp/roblox-classes';
    fs.mkdirSync(dump, { recursive: true });
    const preview = all.filter(p =>
      /^(ranger_idle_2|engineer_idle_2|bard_idle_2|ranger_walk2_2|engineer_cut02_2|bard_block_2|slot_ranger_0|slot_engineer_0|slot_bard_0)$/.test(
        p.name
      )
    );
    for (const p of preview) {
      const url = await lab.page.evaluate(
        ({ w, h, b }) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
          c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
          return c.toDataURL();
        },
        { w: p.w, h: p.h, b: p.px.toString('base64') }
      );
      fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    const info = appendNamedPics(all, 55, '(?:(?:ranger|engineer|bard)_|slot_(?:ranger|engineer|bard)_)');
    const atlasPath = path.join(OUT, 'Atlas.luau');
    let atlas = fs.readFileSync(atlasPath, 'utf8');
    atlas = atlas.replace(/sheets = \d+/, `sheets = ${54 + info.nNew}`);
    fs.writeFileSync(atlasPath, atlas);
    console.log(`classes: ${all.length} pictures on ${info.nNew} sheet(s) from 55, Atlas.sheets=${54 + info.nNew}`);
    console.log(
      all
        .map(p => p.name)
        .slice(0, 16)
        .join(', ') + (all.length > 16 ? '…' : '')
    );
    if (lab.errors.length) console.log(lab.errors.slice(0, 8));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'frames') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, {});
      menu.style.display = 'none';
    });
    const pics = await lab.page.evaluate(readMissingFrames, FIGURE);
    for (const p of pics) p.px = Buffer.from(p.px, 'base64');
    const dump = process.argv[3] || '/tmp/roblox-frames';
    fs.mkdirSync(dump, { recursive: true });
    const preview = pics.filter(p => /^(cleric_cut0[14]_2|barbarian_cut0[14]_2|foe0_00_w[1357])$/.test(p.name));
    for (const p of preview) {
      const url = await lab.page.evaluate(
        ({ w, h, b }) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
          c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
          return c.toDataURL();
        },
        { w: p.w, h: p.h, b: p.px.toString('base64') }
      );
      fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const m = atlas.match(/sheets = (\d+)/);
    const fromSheet = (+m[1] || 47) + 1;
    const info = appendNamedPics(pics, fromSheet);
    console.log(
      `frames: ${pics.length} pictures on ${info.nNew} sheet(s) from ${fromSheet}, Atlas.sheets=${info.total}`
    );
    console.log(
      pics
        .map(p => p.name)
        .slice(0, 12)
        .join(', ') + (pics.length > 12 ? '…' : '')
    );
    if (lab.errors.length) console.log(lab.errors.slice(0, 5));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'loadouts') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, {});
      menu.style.display = 'none';
    });
    const pics = await lab.page.evaluate(readLoadouts);
    for (const p of pics) p.px = Buffer.from(p.px, 'base64');
    const dump = process.argv[3] || '/tmp/loadout-slots';
    fs.mkdirSync(dump, { recursive: true });
    for (const p of pics) {
      const url = await lab.page.evaluate(
        ({ w, h, b }) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
          c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
          return c.toDataURL();
        },
        { w: p.w, h: p.h, b: p.px.toString('base64') }
      );
      fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    const info = appendNamedPics(pics, 47, 'slot_(knight|mage|cleric|barbarian)_');
    console.log(`loadouts: ${pics.length} pictures on ${info.nNew} sheet(s), Atlas.sheets=${info.total}`);
    console.log(pics.map(p => p.name).join(', '));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'forts') {
  (async () => {
    patchNumbersFromWebDefaults();
    const { open } = require('./devlab-browser.js');
    const lab = await open();
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, {});
    });
    const pics = await lab.page.evaluate(readForts, FIGURE);
    for (const p of pics) p.px = Buffer.from(p.px, 'base64');
    const dump = process.argv[3];
    if (dump) {
      fs.mkdirSync(dump, { recursive: true });
      for (const p of pics) {
        const url = await lab.page.evaluate(
          ({ w, h, b }) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
            c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
            return c.toDataURL();
          },
          { w: p.w, h: p.h, b: p.px.toString('base64') }
        );
        fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
      }
    }
    const atlas0 = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const fromSheet = +(atlas0.match(/sheets = (\d+)/) || [null, 0])[1] + 1;
    const info = appendNamedPics(pics, fromSheet, 'fort_');
    console.log(`forts: ${pics.length} pictures on sheets ${info.first}–${info.total}, Atlas.sheets=${info.total}`);
    if (lab.errors.length) console.log(lab.errors.slice(0, 5));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'foe-pose') {
  (async () => {
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    lab.page.setDefaultTimeout(180000);
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, {});
      menu.style.display = 'none';
    });
    const dump = process.argv[3] || '/tmp/roblox-foe-pose';
    fs.mkdirSync(dump, { recursive: true });
    const rows = [...WAVE_FOES, ...Object.entries(FOE_LOOKS).map(([type, look]) => [look, type, 0])];
    const wantType = process.env.FOE_POSE_TYPE || '';
    const pics = [];
    for (const row of rows) {
      const [look, type] = row;
      if (wantType && type !== wantType) continue;
      if (!(await lab.page.evaluate(t => !!(FoeArt.looks[t] && EN[t]), type))) {
        console.log(`foe-pose: skip ${type}`);
        continue;
      }
      const batch = await lab.page.evaluate(readFoePoseExtra, { FIGURE, rows: [row] });
      for (const p of batch) p.px = Buffer.from(p.px, 'base64');
      pics.push(...batch);
      console.log(`foe-pose: ${type} look ${look} ${batch.length} pics`);
    }
    const preview = pics.filter(p =>
      /foe0_00_idle0$|foe0_00_wind0$|foe2_00_strike1$|foe10_00_wind3left$|foe19_00_wind3$/.test(p.name)
    );
    for (const p of preview) {
      const url = await lab.page.evaluate(
        ({ w, h, b }) => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
          c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
          return c.toDataURL();
        },
        { w: p.w, h: p.h, b: p.px.toString('base64') }
      );
      fs.writeFileSync(path.join(dump, p.name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
    }
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const m = atlas.match(/sheets = (\d+)/);
    const have = new Set([...atlas.matchAll(/\["([^"]+)"\]/g)].map(x => x[1]));
    const fresh = pics.filter(p => !have.has(p.name));
    const fromSheet = (+m[1] || 111) + 1;
    const info = fresh.length ? appendNamedPics(fresh, fromSheet) : { nNew: 0, total: +m[1] || 0, first: fromSheet };
    console.log(
      `foe-pose: ${pics.length} captured, ${fresh.length} new on sheets ${fromSheet}–${info.total}, Atlas.sheets=${info.total}`
    );
    if (lab.errors.length) console.log(lab.errors.slice(0, 8));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

if (process.argv[2] === 'foes') {
  (async () => {
    patchNumbersFromWebDefaults();
    const { open } = require('./devlab-browser.js');
    const lab = await open({ width: 1280, height: 800 });
    lab.page.setDefaultTimeout(180000);
    await lab.page.setViewportSize({ width: 1280, height: 800 });
    await lab.page.evaluate(() => {
      wavesMapId = null;
      devStartRun('waves', 7, {});
      menu.style.display = 'none';
    });
    const dump = process.argv[3] || '/tmp/roblox-foes';
    fs.mkdirSync(dump, { recursive: true });
    const atlas0 = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    // Party/HUD/ground stay on 1..62. Unclipped foes always replace from 63, even if a
    // previous foes run inflated coreSheets.
    const core = Math.min(62, +(atlas0.match(/coreSheets = (\d+)/) || [null, 62])[1]);
    let fromSheet = core + 1;
    let totalPics = 0;
    const filmRows = async (rows, label) => {
      for (const row of rows) {
        const [look, type] = row;
        if (!(await lab.page.evaluate(t => !!(FoeArt.looks[t] && EN[t]), type))) {
          console.log(`foes: skip ${type} (no FoeArt/EN)`);
          continue;
        }
        const pics = await lab.page.evaluate(readFoeLooks, { FIGURE, rows: [row] });
        for (const p of pics) p.px = Buffer.from(p.px, 'base64');
        assertPicsUnclipped(pics, `${label} ${type}`);
        await dumpPreviewPngs(lab, pics, dump, name => /_00_0$/.test(name) || /_00_5$/.test(name));
        const info = appendNamedPics(pics, fromSheet, `foe${look}_`);
        totalPics += pics.length;
        fromSheet = info.total + 1;
        console.log(`foes: ${label} ${type} look ${look} ${pics.length} pics, sheets ${info.first}–${info.total}`);
      }
    };
    await filmRows(WAVE_FOES, 'wave');
    const zombieCore = fromSheet - 1;
    setAtlasCore(zombieCore);
    dropAtlasPrefixes([...Object.values(FOE_LOOKS).map(n => `foe${n}_`), 'dprop_']);
    const dungeonRows = Object.entries(FOE_LOOKS).map(([type, look]) => [look, type, 0]);
    await filmRows(dungeonRows, 'dungeon');
    const furn = await lab.page.evaluate(readDungeonFurniture, FIGURE);
    for (const p of furn) p.px = Buffer.from(p.px, 'base64');
    assertPicsUnclipped(furn, 'furniture');
    await dumpPreviewPngs(lab, furn, dump);
    const furnInfo = appendNamedPics(furn, fromSheet, 'dprop_');
    totalPics += furn.length;
    console.log(`foes: furniture ${furn.length} pics, sheets ${furnInfo.first}–${furnInfo.total}`);
    const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
    const total = +(atlas.match(/sheets = (\d+)/) || [null, zombieCore])[1];
    console.log(`foes: ${totalPics} pictures, Atlas.sheets=${total} coreSheets=${zombieCore}`);
    if (lab.errors.length) console.log(lab.errors.slice(0, 8));
    await lab.close();
  })().catch(err => {
    console.error(err);
    process.exit(1);
  });
  return;
}

/** Rewrite only the companions' level numbers, charge and combo in Numbers.luau. Their spell lists stay as they are. */
function patchKits(text, kits) {
  const from = text.indexOf('\n\t\tkits = {', text.indexOf('\n\tcompanions = {'));
  const to = text.indexOf('\n\t\t},', from);
  let body = text.slice(from, to);
  for (const [cid, kit] of Object.entries(kits)) {
    const re = new RegExp(`\\n\\t\\t\\t${cid} = \\{[\\s\\S]*?\\n\\t\\t\\t\\},`);
    if (!re.test(body)) continue;
    body = body.replace(re, block => {
      let level = -1;
      let out = block.replace(/\n\t{4}charge = [^,]+,/, `\n\t\t\t\tcharge = ${luau(kit.charge)},`);
      out = out.replace(/\n\t{4}levels = \{[\s\S]*?\n\t{4}\},/, levels =>
        levels.replace(/\n\t{5}\{[\s\S]*?\n\t{5}\},/g, one => {
          const web = kit.levels[++level];
          return one.replace(/\n(\t{6})(\w+) = [^{\n]+,/g, (line, tab, key) =>
            typeof web[key] === 'number' ? `\n${tab}${key} = ${luau(web[key])},` : line
          );
        })
      );
      return out.replace(/\n\t{4}combo = \{[\s\S]*?\n\t{4}\},/, `\n\t\t\t\tcombo = ${luau(kit.combo, '\t\t\t\t')},`);
    });
  }
  return text.slice(0, from) + body + text.slice(to);
}

(async () => {
  const { open } = require('./devlab-browser.js');
  const lab = await open();
  await lab.page.evaluate(addHelpers);
  const companions = await lab.page.evaluate(readCompanions, SEED);
  if (process.argv[2] === 'patch-kits') {
    const file = path.join(OUT, 'Numbers.luau');
    fs.writeFileSync(file, patchKits(fs.readFileSync(file, 'utf8'), companions.kits));
    await lab.close();
    return;
  }
  await lab.reload(); // so the map comes out as it does on a first visit
  await lab.page.evaluate(addHelpers);
  await lab.page.evaluate(seed => {
    wavesMapId = null;
    devStartRun('waves', seed, {});
    window.everyone = party.slice();
    party.length = 1;
    if (!party[0].c.name.includes('Knight')) throw new Error('not the Knight');
  }, SEED); // prettier-ignore
  const game = await lab.page.evaluate(readGame, { WAVES, PARTY });
  Object.assign(game.numbers, { companions, loot: game.loot });
  delete game.loot;
  if (process.argv[2] === 'patch-waves') {
    // only the Zombie Waves numbers and the first 60 waves: no art, map, skills or sounds
    const file = path.join(OUT, 'Numbers.luau');
    const block = /\n\twaves = \{\n[\s\S]*?\n\t\},/;
    const text = fs.readFileSync(file, 'utf8');
    if (!block.test(text)) throw new Error('no waves block in Numbers.luau');
    fs.writeFileSync(
      file,
      text.replace(block, () => `\n\twaves = ${luau(game.numbers.waves, '\t')},`)
    );
    fs.writeFileSync(path.join(OUT, '../../../check.luau'), NOTE + 'return ' + luau(game.check) + '\n');
    await lab.close();
    return;
  }
  await lab.page.evaluate(() => {
    party.length = 0;
    party.push(...window.everyone);
  });
  const pics = await lab.page.evaluate(readArt, FIGURE);
  const proof = await lab.page.evaluate(() => window.animProof || []);
  const proofDir = process.env.ROBLOX_ANIM_PROOF;
  if (proofDir && proof.length) {
    fs.mkdirSync(proofDir, { recursive: true });
    for (const frame of proof) {
      fs.writeFileSync(path.join(proofDir, frame.name + '.png'), Buffer.from(frame.url.split(',')[1], 'base64'));
    }
  }
  const effects = await lab.page.evaluate(readEffects);
  pics.push(...effects.pics);
  const screen = await lab.page.evaluate(readScreen);
  for (const p of screen.pics) p.px = Buffer.from(p.px, 'base64');
  for (const p of pics) p.px = Buffer.from(p.px, 'base64');
  assertSlideHasNoGroundStreak(pics);
  const grounds = await lab.page.evaluate(readGround);
  save('Numbers', 'return ' + luau(game.numbers));
  const skills = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/skills.json'), 'utf8'));
  save('Skills', 'return ' + luau(skills.classes));
  fs.writeFileSync(path.join(OUT, '../../../check.luau'), NOTE + 'return ' + luau(game.check) + '\n');
  // the web game makes another field every time, so the one the Roblox version is played on is kept
  if (process.argv.includes('field')) save('Field', 'return ' + luau(game.field));

  writeSounds();

  pics.push(...screen.pics);
  const sheets = pack(pics);
  fs.readdirSync(OUT).filter(f => /^Sheet\d/.test(f)).forEach(f => fs.unlinkSync(path.join(OUT, f))); // prettier-ignore
  const all = [...sheets, ...Object.values(grounds)];
  all.forEach((s, i) => writeOneSheet(i + 1, s));
  save(
    'Atlas',
    `-- where each picture is: sheet, left, top, width, height, and where its feet stand inside it\nreturn {\n\tsheets = ${all.length},\n\tgrounds = { ${Object.keys(
      grounds
    )
      .map((g, i) => `${g} = ${sheets.length + i + 1}`)
      .join(', ')} },\n\ttrees = ${game.trees.length},\n\tpics = {\n${pics.map(p => `\t\t["${p.name}"] = { ${p.at.map((v, i) => (i < 7 ? Math.round(v) : v)).join(', ')} },`).join('\n')}\n\t} :: { [string]: { number } },\n\t-- the moving ones: how many pictures, and how long they last\n\tfilms = ${luau(effects.films, '\t')} :: { [string]: { frames: number, seconds: number } },\n\ttiers = ${luau(effects.tiers)},\n\tletters = ${luau(screen.letters, '\t')},\n\tnumbers = ${luau(screen.numbers, '\t')} :: { { size: number, scale: number, advance: { [string]: number } } },\n}` // prettier-ignore
  );
  if (process.argv[2] === 'pics')
    for (const [i, s] of all.entries()) {
      const url = await lab.page.evaluate(({ w, h, b }) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const bytes = Uint8ClampedArray.from(atob(b), ch => ch.charCodeAt(0));
        c.getContext('2d').putImageData(new ImageData(bytes, w, h), 0, 0);
        return c.toDataURL();
      }, { w: s.w, h: s.h, b: Buffer.from(Uint8Array.from(s.px).subarray(0, s.w * s.h * 4)).toString('base64') }); // prettier-ignore
      fs.writeFileSync(path.join(process.argv[3], `sheet${i + 1}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
  if (lab.errors.length) console.log(lab.errors.slice(0, 3));
  require('./check-roblox-data.js');
  await lab.close();
  const kb = fs.readdirSync(OUT).map(f => `${f} ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)} KB`);
  console.log(kb.join('\n'));
})();
