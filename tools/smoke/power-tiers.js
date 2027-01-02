/** The campaign's three power tiers: how many swings an ordinary enemy takes, its blows, loot, XP and the looks. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'power tiers');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('venture-chest', {});
    window.__game.paused = true;
    /** You at level `lv` with the sword found by then, on land `third` (1 to 3) of the way to the lair. */
    window.tierTest = (lv, third) => {
      const me = storyPlayer(),
        home = HEXES.get(HOME_HEX).c,
        lair = [...HEXES.values()].find(h => h.t === 'L').c,
        c = home + ((third - 0.5) / 3) * (lair - home);
      story.visits = 5;
      story.hex = [...HEXES.values()].filter(h => h.t !== '~').sort((a, b) => Math.abs(a.c - c) - Math.abs(b.c - c))[0].id; // prettier-ignore
      const add = lv - me.level;
      me.level = lv;
      applyLevelGrowth(me, Math.max(0, add));
      const tier = lootBaseTier();
      ents = [];
      spawnEnemy('orc', me.x + 1, me.y);
      const e = ents[0],
        sword = Object.values(IT).find(w => w.weaponClass === 'knight' && w.tier === tier && !w.range),
        cuts = SW.styles.blade.steps,
        swing = (sword.damage * CL.knight.meleeDamage * cuts.reduce((n, s) => n + s.damage, 0)) / cuts.length;
      const hp = CL.knight.hp + CL.knight.hpPerLevel * (lv - 1);
      return {
        lv,
        tier,
        level: e.lvl,
        swings: e.maxhp / (swing * gap(me, e)),
        number: shown(swing * gap(me, e), e),
        health: shown(e.maxhp, e),
        blows: hp / (e.b.damage * gap(e, me)),
        xp: enemyXp(e) / xpNeed(lv),
        look: Math.floor(powerLook(me)),
      };
    };
  });
  const at = (lv, third) => page.evaluate(([l, t]) => window.tierTest(l, t), [lv, third]);
  const tiers = [
    [1, 7, 1, 2],
    [8, 14, 3, 4],
    [15, 20, 5, 6],
  ];
  const digits = v => String(Math.round(v)).length;
  for (const [i, [from, to, few, many]] of tiers.entries()) {
    const a = await at(from, i + 1),
      b = await at(to, i + 1),
      say = JSON.stringify([a, b]);
    check(
      a.swings > 6 && a.swings < 10,
      `tier ${i + 1} starts with an orc taking a good while (six to ten quick cuts) ${say}`
    );
    check(b.swings > 1 && b.swings < 2.5, `and ends with one or two ${say}`);
    check(b.blows > a.blows * 1.4, 'its blows matter less at the end than at the start');
    check([a.number, b.number, a.health].every(v => digits(v) >= few && digits(v) <= many), `a swing and an orc’s health have ${few} or ${many} digits`); // prettier-ignore
    check(a.look === i + 1 && b.look === i + 1, 'and swings look like that tier');
  }
  const end = await at(7, 1),
    next = await at(8, 2),
    old = await at(8, 1),
    early = await at(7, 2);
  check(next.swings > end.swings * 2 && next.blows < end.blows / 1.3, 'a new tier is a fight again');
  check(old.swings < 1.2, 'the land of a finished tier falls in one swing');
  check(old.xp < next.xp / 5, 'and teaches next to nothing');
  check(old.tier < next.tier || old.tier <= 4, 'its chests stay at its own tier');
  check(early.swings < next.swings && early.level <= 7, 'land ahead of you waits: its jump comes with your level');

  // companions reach a new tier with you, and nothing changes outside the campaign
  const mates = await page.evaluate(() => {
    const me = storyPlayer(),
      mate = party.find(m => m !== me);
    me.level = 8;
    if (mate) mate.level = 4;
    const level = mate ? combatLevel(mate) : 8;
    window.WT_DEV.load('floor-1', { level: 12 });
    return { level, look: powerLook(ctrl), step: levelPower(9) / levelPower(8) };
  });
  check(mates.level === 8, 'a companion fights at the new tier with you');
  check(mates.look === 1 && Math.abs(mates.step - 1.44) < 0.001, 'Dungeons keeps its own curve and plain looks');

  // the look never changes who is hit
  const bolts = await page.evaluate(() => {
    const out = [];
    for (const level of [1, 12, 17]) {
      window.WT_DEV.load('arena', { cls: 'mage', level });
      window.__game.paused = true;
      window.WT_DEV.freeze(true);
      Object.assign(ctrl, { x: 20, y: 15, face: 0, mana: 99 });
      ents = [];
      for (const [x, y] of [
        [24, 15],
        [25, 15],
        [24, 16.4],
      ])
        spawnEnemy('orc', x, y);
      for (const e of ents) e.hp = e.maxhp = 500;
      castFormBolts(ctrl, 'fire_bolt', SP.fire_bolt, 'fire', 24, 15, undefined, 0);
      const look = Math.floor(projs[0].look);
      let fires = 0;
      for (let i = 0; i < 20; i++) {
        window.WT_DEV.step(1 / 60);
        render();
        fires = Math.max(fires, fx.filter(f => f.kind === 'pw_fire').length);
      }
      for (let i = 0; i < 20; i++) window.WT_DEV.step(1 / 60);
      const [a, b, side] = ents.map(e => 500 - e.hp);
      out.push({ look, first: a > 20, through: b > 0 && b < a, second: b, side, fires });
    }
    return out;
  });
  check(bolts.map(b => b.look).join() === '1,2,3', 'a Firebolt wears the look of its tier');
  check(bolts.every(b => b.first && b.side === 0), 'its bigger blast hurts only what the bolt hit ' + JSON.stringify(bolts)); // prettier-ignore
  check(
    bolts[0].second === 0 && bolts[1].through && bolts[2].through,
    'from the second tier it passes through, for less damage'
  );
  check(bolts[2].fires > 0 && !bolts[1].fires, 'only the third tier ends in a fireball');

  // a tier 1 Firebolt bursts where it lands, on a body or a wall
  const bursts = await page.evaluate(() => {
    const shards = aimAtOrc => {
      window.WT_DEV.load('arena', { cls: 'mage', level: 1 });
      window.__game.paused = true;
      window.WT_DEV.freeze(true);
      Object.assign(ctrl, { x: 20, y: 15, face: 0, mana: 99 });
      ents = [];
      fx = [];
      if (aimAtOrc) spawnEnemy('orc', 24, 15);
      castFormBolts(ctrl, 'fire_bolt', SP.fire_bolt, 'fire', 24, 15, undefined, 0);
      // with nothing to hit, let it fly on until it meets the ground or a wall
      if (!aimAtOrc) projs[0].life = 8;
      let n = 0;
      for (let i = 0; i < 480 && !n; i++) {
        window.WT_DEV.step(1 / 60);
        n = fx.filter(f => f.kind === 'flame_shard').length;
      }
      return n;
    };
    return { body: shards(true), terrain: shards(false) };
  });
  check(bursts.body > 0 && bursts.terrain > 0, 'a Firebolt bursts where it lands ' + JSON.stringify(bursts));

  // the same for shots and the other first spells: every tier looks different and hurts the same enemies
  const shots = await page.evaluate(() => {
    const out = {},
      glow = drawGlow; // every stronger look is lit, and nothing plain is
    let glows = 0;
    window.drawGlow = (...a) => (glows++, glow(...a));
    for (const [what, cls] of [
      ['bow', 'ranger'],
      ['musket', 'musketeer'],
      ['freeze', 'mage'],
      ['earth', 'mage'],
      ['smite', 'cleric'],
      ['water', 'mage'],
      ['air', 'mage'],
      ['stream', 'mage'],
    ])
      // prettier-ignore
      out[what] = [1, 12, 17].map(level => {
        window.WT_DEV.load('arena', { cls, level });
        window.__game.paused = true;
        window.WT_DEV.freeze(true);
        Object.assign(ctrl, { x: 20, y: 15, face: 0, mana: 999 });
        ents = [];
        for (const [x, y] of [[22, 15], [22.4, 17.4], [28.5, 15]]) spawnEnemy('orc', x, y); // prettier-ignore
        for (const e of ents) e.hp = e.maxhp = 1e6;
        const s = SP[what];
        glows = 0;
        if (!s) {
          const wid = Object.keys(IT).find(k => IT[k].shape === what && IT[k].tier === 1);
          ctrl.eq.weapon = wid;
          ctrl.hand = 'weapon';
          ctrl.ai = {}; // a companion's shot: no draw, no aim, no loading by hand
          startSwing(ctrl, 'left');
          ctrl.ai = null;
        } else if (s.form === 'bolt') castFormBolts(ctrl, what, s, s.element, 22, 15, undefined, 0);
        else heldCast(ctrl, what, 22, 15, 0);
        for (let i = 0; i < 90; i++) {
          window.WT_DEV.step(1 / 60);
          if (i % 6 === 0) render();
        }
        return { hit: ents.map(e => +(e.hp < 1e6)).join(''), glows };
      });
    window.drawGlow = glow;
    return out;
  });
  // spells of tier 2 and up never look weaker than their own tier, and hurt the same enemies as with the plain look
  const later = await page.evaluate(() => {
    const out = {},
      real = spellLook;
    for (const [what, cls] of [
      ['firebolt', 'mage'],
      ['firewall', 'mage'],
      ['lightning', 'mage'],
      ['fireball', 'mage'],
    ])
      // prettier-ignore
      out[what] = [7, 17].map(level => {
        const run = plain => {
          window.WT_DEV.load('arena', { cls, level });
          window.__game.paused = true;
          window.WT_DEV.freeze(true);
          window.spellLook = plain ? () => 1 : real;
          Object.assign(ctrl, { x: 20, y: 15, face: 0, mana: 999, hp: 5, spell: what, hand: 'spell' });
          ctrl.known[what] = true;
          ents = [];
          for (const [x, y] of [[23, 15], [23.4, 16.6], [28.5, 15]]) spawnEnemy('orc', x, y); // prettier-ignore
          for (const e of ents) e.hp = e.maxhp = 1e6;
          if (what === 'firewall') {
            layFire(ctrl, 0.1);
            fireLay.pts.push({ x: 23, y: 15, t: 3 });
            fireLay = null;
          } else if (what === 'firebolt') heldCast(ctrl, what, 23, 15, 0);
          else castSpell(ctrl, what, cls === 'cleric' ? 20 : 23, 15, 0);
          for (let i = 0; i < 90; i++) {
            window.WT_DEV.step(1 / 60);
            if (i % 6 === 0) render();
          }
          return ents.map(e => +(e.hp < 1e6)).join('') + (ctrl.hp > 5 ? ' healed' : '');
        };
        const strong = run(false);
        return { look: Math.floor(real(ctrl, what)), strong, plain: run(true) };
      });
    window.spellLook = real;
    window.WT_DEV.load('floor-1', { level: 12 });
    return { out, dungeon: spellLook(ctrl, 'fireball') };
  });
  for (const [what, [low, high]] of Object.entries(later.out)) {
    const own = { firebolt: 2, firewall: 2 }[what] || 3;
    check(low.look === own && high.look === 3, `${what} looks tier ${own} at level 7 and tier 3 at 17`);
    check([low, high].every(r => r.strong === r.plain && /1|healed/.test(r.strong)), `${what} does the same as with the plain look ${JSON.stringify([low, high])}`); // prettier-ignore
  }
  check(later.dungeon === 1, 'Dungeons keeps the plain look for them too');
  for (const [what, [a, b, c]] of Object.entries(shots)) {
    check(a.hit[0] === '1' && a.hit === b.hit && b.hit === c.hit, `${what} hits the same enemies in every tier ${JSON.stringify([a, b, c])}`); // prettier-ignore
    check(!a.glows && b.glows > 0 && c.glows > 0, `${what} looks plain in tier 1 and stronger after`);
  }
  await page.close();
};
