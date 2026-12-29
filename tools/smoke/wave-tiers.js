/** Zombie Waves scaling: crowds, zombie health and bites, levels past 20, buildings that grow with them, chest tiers. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
  watch(page, 'wave tiers');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.WT_DEFAULTS, null, { timeout: 30000 });
  // a Knight alone, who kills everything and takes up the chest's weapon of each wave
  const rows = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 1, seed: 3 });
    window.__game.paused = true;
    const m = ctrl,
      steps = SW.styles.blade.steps,
      cut = steps.reduce((n, s) => n + s.damage, 0) / steps.length,
      out = {};
    party = [m];
    godmode = false;
    let tier = 1;
    for (let w = 1; w <= 46; w++) {
      wave = w;
      waveTotal = waveSize(w, 1);
      ents = [];
      spawnEnemy('zombie', m.x + 1, m.y, waveHp(w));
      const z = ents[0],
        sword = Object.values(IT).find(i => i.weaponClass === 'knight' && i.tier === tier && !i.range);
      m.hp = m.maxhp;
      damage(m, z.b.damage, z, {});
      out[w] = {
        n: waveTotal,
        level: m.level,
        foe: z.lvl,
        cuts: z.maxhp / (sword.damage * m.c.meleeDamage * cut * gap(m, z)),
        bites: m.maxhp / (m.maxhp - m.hp),
        price: chestPrice(),
        chest: tier,
        hp: m.maxhp,
        swings: maxSta(m) / actionCost(m, 10),
        look: Math.floor(powerLook(m)),
        fire: Math.floor(spellLook(m, 'fire_bolt')),
      };
      m.hp = m.maxhp;
      const each = enemyXp(z);
      for (let i = 0; i < waveTotal; i++) addXp(m, each);
      addXp(m, waveClearXp(w));
      tier = Math.max(tier, chestTier(0));
    }
    return out;
  });
  const r = w => rows[w],
    show = (...ws) => JSON.stringify(ws.map(r));
  check([4, 11, 18, 25].every(w => r(w).n < r(w + 6).n / 1.9), 'a stretch opens with a small crowd and ends with a huge one'); // prettier-ignore
  check(r(24).n === 3000 && r(31).n === 3000, 'never over 3,000');
  check([4, 11, 18].every(w => r(w).cuts > 1.5 && r(w).cuts < 3 && r(w + 6).cuts < 1), 'each power tier opens on a couple of cuts and ends on one ' + show(4, 10, 11, 17, 18, 24)); // prettier-ignore
  check([4, 11, 25].every(w => r(w + 6).bites > r(w).bites) && r(39).bites < r(25).bites, 'bites get weaker within a stretch and stronger over them ' + show(25, 31, 39)); // prettier-ignore
  check(r(32).cuts < r(39).cuts && r(39).cuts * 1.4 < r(46).cuts, 'zombies outgrow the party in the end ' + show(32, 39, 46)); // prettier-ignore
  // two levels a wave: the party runs a little ahead of the zombies' tiers
  check(r(11).level === 11 && r(18).level === 18 && r(11).foe === 8, 'levels run ahead of the waves ' + show(11, 18));
  check(
    [4, 11, 18, 46].map(w => r(w).look + '' + r(w).fire).join() === '11,22,33,33',
    'attacks and spells look their tier'
  );
  check(r(31).level > 24 && r(46).level > r(39).level && r(46).level < 36, 'levels go on past 20, slower and slower');
  check(r(46).hp > r(24).hp && r(24).hp > 2 * r(4).hp && r(24).swings > 1.4 * r(4).swings, 'levels give health and more swings ' + show(4, 24, 46)); // prettier-ignore
  check([4, 11, 18, 40].map(w => r(w).price).join() === '100,300,600,600' && r(24).chest === 10, 'the chest follows the tier'); // prettier-ignore

  const s = await page.evaluate(() => {
    const at = lv => {
      window.WT_DEV.load('waves-1', { cls: 'knight', level: lv, seed: 3 });
      window.__game.paused = true;
    };
    at(7);
    const f = makeFort('wall', 'wood', ctrl.x + 2, ctrl.y),
      spikes = makeFort('spikes', 'wood', ctrl.x + 3, ctrl.y);
    addFort(f);
    addFort(spikes);
    f.hp /= 2;
    const was = { hp: f.maxhp, look: f.look, price: repairPrice(), base: f.d.woodHp };
    wave = 11;
    const behind = waveLevel(11); // nobody is level 8 yet
    party.forEach(m => (m.xp = 0));
    addXp(ctrl, xpNeed(7));
    const now = { hp: f.maxhp, part: f.hp / f.maxhp, look: f.look, price: repairPrice(), level: ctrl.level };
    // what a tougher wave does to a wall
    ents = [];
    spawnEnemy('zombie', f.x + 0.7, f.y, waveHp(11));
    const might = ents[0].might;
    at(26);
    const late = makeFort('wall', 'iron', ctrl.x + 2, ctrl.y);
    const out = { was, behind, now, might, late: late.maxhp / late.d.ironHp, lv: ctrl.level };
    window.WT_DEV.load('floor-1', { level: 12 });
    out.dungeon = [levelCap(), levelPower(5) / levelPower(4), powerLook(ctrl), staGrown(ctrl)];
    return out;
  });
  check(s.was.hp > s.was.base && s.now.hp > s.was.hp && Math.abs(s.now.part - 0.5) < 1e-6, 'a level-up strengthens what stands ' + JSON.stringify(s)); // prettier-ignore
  check(s.was.look === 1 && s.now.look === 2 && s.now.price === s.was.price, 'buildings look the new tier and cost the same to repair'); // prettier-ignore
  check(s.behind === 7 && s.might === 1.5, 'zombies never fight at a tier nobody has reached, but bite harder');
  check(s.lv === 26 && s.late > 6, 'past level 20 walls keep growing ' + s.late);
  check(s.dungeon[0] === 20 && Math.abs(s.dungeon[1] - 1.44) < 1e-9 && s.dungeon[2] === 1 && s.dungeon[3] === 0, 'Dungeons are unchanged ' + JSON.stringify(s.dungeon)); // prettier-ignore
  await page.close();
};
