/** The Splitting, Storm and Mercy staffs, and their limits: one hit per enemy, four sparks, a small fading shield. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'magic staffs');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
  const out = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'mage' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z },
      step = s => {
        for (let t = 0; t < s; t += 1 / 60) window.__game.update(1 / 60);
      };
    const make = (cid, weapon, subclass) => {
      const m = makeMember({ cid, subclass, gender: 'Female' }, false);
      Object.assign(m, at);
      m.eq.weapon = weapon;
      m.mana = m.ink = 1000;
      m.known = Object.fromEntries(Object.keys(SP).map(id => [id, true]));
      return m;
    };
    const solo = (...a) => {
      const m = make(...a);
      party = [m];
      ctrl = m;
      ents = [];
      projs.length = 0;
      resetSpellWorld();
      fireTiles.clear();
      return m;
    };
    const foe = (dx, dy = 0) => {
      spawnEnemy('troll', at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, hp: 9000, maxhp: 9000, aggro: true, spd: 0 });
    };
    const lost = e => 9000 - e.hp;
    const r = {};
    // split: one enemy up close is hit by one part, a row of three by one each
    const stone = (weapon, spots) => {
      const m = solo('mage', weapon),
        list = spots.map(p => foe(...p));
      m.rocks = [{ slot: 0, t: 1, from: at, seed: 0 }];
      shootRock(m, 'earth', at.x + 4, at.y, at.z);
      r.shots = projs.length;
      step(1);
      return list.map(lost);
    };
    r.plainStone = stone('tome', [[1.2]]);
    r.nearStone = stone('mage_split_staff', [[1.2]]);
    const side = Math.sin((FOCUS.split.angle * Math.PI) / 180) * 4;
    r.rowStone = stone('mage_split_staff', [
      [4, 0],
      [3.85, side],
      [3.85, -side],
    ]);
    const ball = weapon => {
      const m = solo('mage', weapon),
        e = foe(3);
      const lit = [],
        was = igniteArea;
      igniteArea = (...a) => void lit.push(a);
      castSpell(m, 'fireball', e.x, e.y, at.z);
      const sent = projs.length;
      let hits = 0,
        hp = e.hp;
      for (let t = 0; t < 1.2; t += 1 / 60) {
        window.__game.update(1 / 60);
        e.burn = 0;
        if (e.hp < hp) hits++;
        hp = e.hp;
      }
      igniteArea = was;
      return { sent, hits, lit: lit.length, dmg: lost(e) };
    };
    r.ball = ball('mage_split_staff');
    r.ballTome = ball('tome');
    // storm: nothing without water; soaked enemies share a spark, four at most, out of a crowd
    const gust = (weapon, wet, n) => {
      const m = solo('mage', weapon),
        list = Array.from({ length: n }, (_, i) => foe(2 + i * 0.9));
      if (wet) for (const e of list) spellHit(e, { damage: 0, knockback: 0 }, 'water', m);
      const s = { ...SP.air };
      blowGust(m, s, 0);
      const blown = list.filter((_, i) => i < 3).map(lost);
      const total = list.map(lost).reduce((a, b) => a + b, 0);
      return { blown, total, hit: list.filter(e => lost(e) > SP.air.damage * 1.5).length };
    };
    r.dry = gust('mage_storm_staff', false, 8);
    r.wet = gust('mage_storm_staff', true, 8);
    r.wetTome = gust('tome', true, 8);
    const d = solo('mage', 'mage_storm_staff'),
      drying = foe(2);
    spellHit(drying, { damage: 0, knockback: 0 }, 'water', d);
    const wasSoaked = soaked(drying);
    drying.x += 0;
    step(FOCUS.storm.soak + 0.2);
    r.dries = [wasSoaked, drying.soakedUntil > time];
    // mercy
    const nun = solo('cleric', 'cleric_mercy_staff', 'nun'),
      pal = make('knight', 'iron_sword');
    pal.x += 2;
    party.push(pal);
    const xp = nun.xp;
    castSpell(nun, 'big_heal', pal.x, pal.y, pal.z);
    r.cap = [shieldOf(pal), pal.maxhp * 0.15];
    r.xp = nun.xp - xp;
    const mana = nun.mana;
    nun.spellCd = {};
    castSpell(nun, 'big_heal', pal.x, pal.y, pal.z);
    r.wasted = mana - nun.mana;
    const full = pal.hp,
      e = foe(3);
    damage(pal, 5, e);
    r.took = [full - pal.hp, shieldOf(pal) < r.cap[0]];
    damage(pal, 60, e);
    r.broke = [pal.hp < full, shieldOf(pal)];
    pal.hp = pal.maxhp;
    ents = [];
    finishPrayer(nun, SP.healing_prayer);
    r.prayer = shieldOf(pal);
    step(5);
    r.late = shieldOf(pal) > 0;
    step(1.2);
    r.gone = shieldOf(pal);
    nun.eq.weapon = 'tome';
    finishPrayer(nun, SP.healing_prayer);
    r.tome = shieldOf(pal);
    // who finds what
    const finds = (cid, weapon, subclass) => {
      const m = solo(cid, weapon, subclass);
      const ids = Array.from({ length: 300 }, () => pickWeapon(weaponKit(m), 6));
      return [...new Set(ids.map(id => IT[id].twist || IT[id].shape))].sort().join();
    };
    r.finds = [finds('mage', 'tome'), finds('cleric', 'morning_star'), finds('cleric', 'tome', 'nun')];
    solo('knight', 'iron_sword');
    r.others = [...new Set(Array.from({ length: 100 }, () => IT[pickWeapon('cleric', 6)].shape))].join();
    r.smith = betterWeapon('mage_storm_staff');
    return r;
  });
  const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;
  check(
    near(out.nearStone[0], out.plainStone[0] * 0.45 * 1.05),
    'a split stone hits one enemy once ' + JSON.stringify(out)
  );
  check(out.shots === 3 && out.rowStone.every(v => v === out.nearStone[0]), 'and a row of three once each');
  check(out.ball.sent === 3 && out.ball.hits === 1 && out.ballTome.hits === 1, 'three fireballs burn an enemy once');
  check(out.ball.lit === 1, 'only the middle fireball lights the ground');
  check(out.dry.total === out.wetTome.total, 'wind sparks need soaked enemies and the storm staff');
  check(out.wet.hit === 4, 'a spark stops after four enemies');
  check(out.dries[0] && !out.dries[1], 'a soaked enemy dries');
  check(near(out.cap[0], out.cap[1], 0.01) && out.xp === 0, 'spare healing makes a capped shield and no XP');
  check(out.wasted === 0, 'a full shield costs no more mana');
  check(out.took[0] === 0 && out.took[1] && out.broke[0] && out.broke[1] === 0, 'the shield takes hits, then breaks');
  check(
    out.prayer > 0 && out.late && out.gone === 0 && out.tome === 0,
    'it fades in six seconds, and a tome makes none'
  );
  check(
    out.finds[0] === 'book,echo,split,storm' && out.finds[1] === 'mace,mercy' && out.finds[2] === 'book,mercy',
    'casters find their own staffs'
  );
  check(
    out.others === 'mace' && out.smith === 'mage_iron_storm_staff',
    'others find none, and the smith keeps the kind'
  );
  await page.close();
};
