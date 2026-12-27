// Converts the web game for the Roblox version (roblox/game/src/shared/data/): the numbers of the Knight, his sword, the
// zombies and the first waves, one Zombie Field, and the art, all asked from the running game so they can't drift apart.
//   node tools/roblox-game.js            everything
//   node tools/roblox-game.js field      also draws up a new field
//   node tools/roblox-game.js pics DIR   also saves the sheets as PNG to look at
// Playwright is needed: npm i --no-save playwright
const fs = require('fs');
const path = require('path');
const { open } = require('./devlab-browser.js');
const { runs } = require('./roblox-pixels.js');

const OUT = path.join(__dirname, '../roblox/game/src/shared/data');
const SEED = 7; // which Zombie Field
const WAVES = 60; // how many the test compares
const PARTY = 4; // most players
const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";

/** Plain data as a Luau table. */
function luau(v, tab = '') {
  if (Array.isArray(v))
    return v.every(x => typeof x !== 'object')
      ? `{ ${v.map(x => luau(x)).join(', ')} }`
      : `{\n${v.map(x => `${tab}\t${luau(x, tab + '\t')},\n`).join('')}${tab}}`;
  if (v && typeof v === 'object')
    return `{\n${Object.entries(v)
      .map(([k, x]) => `${tab}\t${/^[a-z]\w*$/i.test(k) ? k : `["${k}"]`} = ${luau(x, tab + '\t')},\n`)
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
    return { reset: style.reset, link: style.link, assist: style.assist.range, assistExtra: style.assist.extra, assistGap: style.assist.gap, steps: sword }; // prettier-ignore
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
  delete rules.points; // no shop or chest yet
  delete rules.gamble;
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
    jump: { cost: JUMP_STAM_COST, delay: MOVE_STAM_DELAY, up: MOVE.jumpV ** 2 / 2 / MOVE.gravity, gravity: MOVE.gravity },
    bandage: { heal: IT.bandage.heal, count: 3 },
    down: { time: DOWN.time, hold: DOWN.hold, reach: DOWN.reach, hp: DOWN.hp },
    scaling: { base: SC.base, weakest: SC.weakHitFloor, lag: SC.companionLag, reference: SC.staminaReference, refund: SC.killRefund },
    tiers: { from: PT.from, curve: PT.curve, knockback: PT.knockback },
    levels: { max: LV.maxLevel, first: LV.xpFirst, growth: LV.xpGrowth, share: LV.teamXpShare, spike: LV.spikeLevel, followWindow: SPK().followWindow, followWindup: SPK().followWindup },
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
  return { numbers, check, field, trees: TREE_IDS, plants: PLANT_IDS };
}

/** In the page: every picture as { name, w, h, x, y (the feet), px }. */
function readArt() {
  const out = [];
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  function add(name, canvas, x, y, trim = true) {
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
    out.push({ name, w: cw, h: ch, x: x - x0, y: y - y0, px: text64(canvas.getContext('2d').getImageData(x0, y0, cw, ch).data) }); // prettier-ignore
  }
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
    const picture = bake('roblox', 320, 280, 160, 190, () => {
      ctx.fillText = () => {}; // no guard sign over the head
      drawEnt(me);
    });
    add(who + name, picture, 160, 190);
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
    // companions make do with fewer pictures: three a swing, and none for the Mage, who never swings
    const swings = me.cid === 'mage' ? 0 : meleeStyle(weapon(me)).steps.length;
    const moments = me.cid === 'knight' ? [0, 1, 2, 3, 4] : [0, 2, 3];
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
  // ---- zombies: equal cells, so the crowd never changes a panel's size
  const cell = document.createElement('canvas');
  cell.width = 108;
  cell.height = 96;
  const pen = cell.getContext('2d');
  for (const [look, type, variant] of [[0, 'zombie', 0], [1, 'zombie', 1], [2, 'zombie_runner', 0], [3, 'zombie_bomber', 0], [4, 'zombie_armored', 0]]) // prettier-ignore
    for (const back of [false, true])
      for (const flip of [false, true])
        [['walk', 0], ['walk', 2], ['walk', 4], ['walk', 6], ['wind', 3], ['strike', 1], ['hurt', 0]].forEach(([act, n], k) => {
          pen.clearRect(0, 0, 108, 96);
          const f = FoeArt.frame(type, EN[type].color, back, act, n, '', variant, flip);
          pen.drawImage(f.image, 54 - f.ox, 86 - f.oy);
          add(`foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_${k}`, cell, 54, 86, false);
        }); // prettier-ignore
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
  return out;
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

/** Lay pictures out in rows on sheets no larger than Roblox lets a game make (1024). */
function pack(pics) {
  const sheets = [];
  let x = 0, y = 0, tall = 0; // prettier-ignore
  for (const p of [...pics].sort((a, b) => b.h - a.h || b.w - a.w)) {
    if (x + p.w + 1 > 1024) [x, y, tall] = [0, y + tall + 1, 0];
    if (!sheets.length || y + p.h > 1024) {
      sheets.push({ w: 1024, h: 0, px: new Uint8Array(1024 * 1024 * 4) });
      [x, y, tall] = [0, 0, 0];
    }
    const s = sheets[sheets.length - 1];
    for (let r = 0; r < p.h; r++) s.px.set(p.px.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((y + r) * 1024 + x) * 4);
    p.at = [sheets.length, x, y, p.w, p.h, p.x, p.y];
    s.h = Math.max(s.h, y + p.h);
    x += p.w + 1;
    tall = Math.max(tall, p.h);
  }
  return sheets;
}

(async () => {
  const lab = await open();
  await lab.page.evaluate(addHelpers);
  const companions = await lab.page.evaluate(readCompanions, SEED);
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
  Object.assign(game.numbers, { companions });
  await lab.page.evaluate(() => {
    party.length = 0;
    party.push(...window.everyone);
  });
  const pics = await lab.page.evaluate(readArt);
  for (const p of pics) p.px = Buffer.from(p.px, 'base64');
  const grounds = await lab.page.evaluate(readGround);
  save('Numbers', 'return ' + luau(game.numbers));
  fs.writeFileSync(path.join(OUT, '../../../check.luau'), NOTE + 'return ' + luau(game.check) + '\n');
  // the web game makes another field every time, so the one the Roblox version is played on is kept
  if (process.argv.includes('field')) save('Field', 'return ' + luau(game.field));

  const sheets = pack(pics);
  fs.readdirSync(OUT).filter(f => /^Sheet\d/.test(f)).forEach(f => fs.unlinkSync(path.join(OUT, f))); // prettier-ignore
  const all = [...sheets, ...Object.values(grounds)];
  all.forEach((s, i) => {
    const { palette, text } = runs(s.px, s.w, s.h, s.name ? 24 : 160);
    const parts = text.match(new RegExp(`.{1,${PART}}`, 'g'));
    save('Sheet' + (i + 1), `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length}, palette = { ${palette.join(', ')} } }`); // prettier-ignore
    parts.forEach((t, k) => save(`Sheet${i + 1}Part${k + 1}`, `return table.concat({\n${t.match(/.{1,4000}/g).map(l => `\t"${l}",`).join('\n')}\n})`)); // prettier-ignore
  });
  save(
    'Atlas',
    `-- where each picture is: sheet, left, top, width, height, and where its feet stand inside it\nreturn {\n\tsheets = ${all.length},\n\tgrounds = { ${Object.keys(
      grounds
    )
      .map((g, i) => `${g} = ${sheets.length + i + 1}`)
      .join(', ')} },\n\ttrees = ${game.trees.length},\n\tpics = {\n${pics.map(p => `\t\t["${p.name}"] = { ${p.at.map(Math.round).join(', ')} },`).join('\n')}\n\t} :: { [string]: { number } },\n}` // prettier-ignore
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
  await lab.close();
  const kb = fs.readdirSync(OUT).map(f => `${f} ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)} KB`);
  console.log(kb.join('\n'));
})();
