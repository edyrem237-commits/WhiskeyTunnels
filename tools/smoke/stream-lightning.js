/** Stream, Lightning and Freeze: the jet goes through three zombies, lays water, and the current runs along that water. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'stream and lightning');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const out = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'mage' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z },
      step = s => {
        for (let t = 0; t < s; t += 1 / 60) window.__game.update(1 / 60);
      };
    const setup = weapon => {
      const m = makeMember({ cid: 'mage', gender: 'Female' }, false);
      Object.assign(m, at);
      m.eq.weapon = weapon || 'tome';
      for (const id of ['stream', 'freeze', 'lightning']) m.known[id] = true;
      m.mana = m.c.mana;
      party = [m];
      ctrl = m;
      ents = [];
      puddles = [];
      wetTiles.clear();
      fireTiles.clear();
      resetSpellWorld();
      return m;
    };
    const foe = (dx, dy = 0, type = 'troll') => {
      spawnEnemy(type, at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, hp: 9000, maxhp: 9000, aggro: true, spd: 0 });
    };
    const lost = e => 9000 - e.hp;
    const r = {};
    let m = setup();
    r.starts = startingSpells(m.c).join();
    r.places = [spellEl('stream'), spellEl('lightning')];
    // the jet: four in a row, three of them wet and shoved
    let row = [2, 3.5, 5, 6.5].map(d => foe(d));
    const mana = m.mana;
    castSpell(m, 'stream', at.x + 8, at.y, at.z);
    step(0.5);
    r.shoved = row.map(e => e.kx); // frozen enemies drop a shove on their next frame
    r.wet = row.map(e => e.soakedUntil > time);
    step(1.2);
    r.hurt = row.map(lost);
    r.spent = mana - m.mana;
    // the full length of the trail, with nobody in the way
    const trail = () => {
      castSpell(m, 'stream', at.x + 9, at.y, at.z);
      step(1.6);
      return Math.max(...puddles.map(p => p.x)) - at.x;
    };
    // it comes down at the cursor, and floods the ground there
    m = setup();
    castSpell(m, 'stream', at.x + 4, at.y, at.z);
    step(1.6);
    r.short = Math.max(...puddles.map(p => p.x)) - at.x;
    r.wide = Math.max(...puddles.map(p => Math.abs(p.y - at.y)));
    // fading: motes rise, then nothing is left
    for (const p of puddles) p.t = 3;
    fx = [];
    step(1);
    window.__game.render();
    r.motes = fx.filter(f => f.kind === 'mote').length;
    step(2.2);
    window.__game.render();
    r.dried = puddles.length;
    // it puts out fire
    m = setup();
    igniteTile(Math.floor(at.x + 4), Math.floor(at.y), true, m, 0);
    r.lit = fireTiles.size;
    r.reach = trail();
    r.stillLit = fireTiles.has(Math.floor(at.y) * MW + Math.floor(at.x + 4));
    r.puddles = puddles.length;
    // lightning at the near end shocks everyone along the trail, one after another, and nobody beside it
    row = [2, 4, 6, 8].map(d => foe(d));
    const beside = foe(5, 2.5),
      hp = m.hp;
    m.x = at.x + 1; // standing in the water
    castSpell(m, 'lightning', at.x + 2, at.y, at.z);
    r.first = row.map(lost);
    window.__game.render(); // the bolt draws
    step(0.8);
    r.all = row.map(lost);
    r.beside = lost(beside);
    r.selfHurt = hp - m.hp;
    // dry ground: only the one it strikes. A gap in the water stops it.
    m = setup();
    row = [2, 4].map(d => foe(d));
    castSpell(m, 'lightning', at.x + 2, at.y, at.z);
    step(0.8);
    r.dry = row.map(lost);
    m = setup();
    row = [2, 6].map(d => foe(d));
    addPuddle(at.x + 2, at.y, 0.6, 20);
    addPuddle(at.x + 6, at.y, 0.6, 20);
    castSpell(m, 'lightning', at.x + 2, at.y, at.z);
    step(0.8);
    r.gap = row.map(lost);
    // the storm staff carries it on to a soaked enemy on dry ground
    const leap = weapon => {
      m = setup(weapon);
      addPuddle(at.x + 2, at.y, 0.6, 20);
      row = [foe(2), foe(4.6), foe(2, 2.8)];
      row[1].soakedUntil = time + 5;
      castSpell(m, 'lightning', at.x + 2, at.y, at.z);
      step(0.8);
      return row.map(e => lost(e) > 0);
    };
    r.staff = leap('mage_storm_staff');
    r.tome = leap('tome');
    // Freeze: on dry ground it only slows; in water it freezes everyone in the pool, and nobody beside it
    m = setup();
    row = [foe(3)];
    castSpell(m, 'freeze', at.x + 3, at.y, at.z);
    step(0.5);
    r.slowed = [row[0].slowT > 0, row[0].frozenT > 0];
    const pool = burn => {
      m = setup();
      for (let d = 2; d < 8; d += 0.7) addPuddle(at.x + d, at.y, 0.6, 20);
      row = [foe(2.5, 0, 'zombie'), foe(7), foe(5, 2.5)]; // a troll is heavy
      castSpell(m, 'freeze', at.x + 2.5, at.y, at.z);
      step(0.7);
      const froze = row.map(e => e.frozenT > 0);
      let t = 0.7;
      while (row[0].frozenT > 0 && t < 10) {
        if (burn) row[0].burn = 1;
        step(1 / 60);
        t += 1 / 60;
      }
      return { froze, t, other: row[1].frozenT > 0, party: !!m.frozenT };
    };
    r.pool = pool();
    window.__game.render();
    r.burning = pool(true);
    // the one that just thawed gets a rest before it can be frozen again
    m.mana = m.c.mana;
    m.spellCd = {};
    castSpell(m, 'freeze', at.x + 2.5, at.y, at.z);
    step(0.7);
    r.again = row[0].frozenT > 0;
    // ground ice outlasts the enemies' freeze, and the one you control slides on it
    const slide = iced => {
      m = setup();
      for (let d = -1; d < 5; d += 0.5) addPuddle(at.x + d, at.y, 0.9, 30);
      if (iced) for (const p of puddles) p.iceUntil = time + 8;
      Object.assign(m, { vx: 3, vy: 0 });
      step(1);
      return m.x - at.x;
    };
    r.slide = [slide(false), slide(true)];
    m = setup();
    for (let d = 2; d < 5; d += 0.7) addPuddle(at.x + d, at.y, 0.6, 20);
    castSpell(m, 'freeze', at.x + 2.5, at.y, at.z);
    step(5);
    r.iceStays = puddles.some(p => p.iceUntil > time);
    // a whip's water dries from view, and the spot stays wet
    m = setup();
    addPuddle(at.x + 2, at.y, 0.8, 16);
    puddles[0].dries = 5;
    const fresh = waterWidth(puddles[0]);
    step(6);
    r.whipDries = [fresh > 0, waterWidth(puddles[0]), isWetAt(at.x + 2, at.y)];
    return r;
  });
  const say = JSON.stringify(out);
  check(
    out.starts === 'fire_bolt' && out.places.join() === 'water,air',
    'a mage starts with one spell; Stream is Water, Lightning is Air ' + say
  );
  check(out.wet.join() === 'true,true,true,false', 'the jet goes through three enemies and stops ' + say);
  check(out.hurt[0] > 0 && out.hurt[0] < 25 && out.hurt[3] === 0, 'it hurts them only a little');
  check(out.shoved.some(v => v > 0) && out.shoved[3] === 0 && out.spent > 1, 'it shoves them back and costs mana');
  check(
    out.reach > 8 && out.puddles >= 10 && out.lit > 0 && !out.stillLit,
    'it leaves water all along and douses fire'
  );
  check(out.short > 3.5 && out.short < 5.3 && out.wide > 0.4, 'it comes down at the cursor and spreads there ' + say);
  check(out.motes > 3 && out.dried === 0, 'the water fades away with motes of mana');
  check(out.first[0] > 0 && out.first[3] === 0 && out.all.every(v => v > 0), 'the current runs along the whole trail');
  check(out.beside === 0 && out.selfHurt === 0, 'and spares whoever is out of it, and the party');
  check(out.dry[0] > 0 && out.dry[1] === 0 && out.gap[0] > 0 && out.gap[1] === 0, 'it needs water that touches');
  check(out.staff.join() === 'true,true,false' && out.tome.join() === 'true,false,false', 'the storm staff leaps on');
  check(out.slowed.join() === 'true,false', 'Freeze only slows on dry ground');
  check(out.pool.froze.join() === 'true,true,false' && !out.pool.party, 'and freezes everyone standing in the pool');
  check(out.pool.t > 3 && out.pool.t < 4.2 && out.burning.t < 2, 'they thaw by themselves, and much faster on fire');
  check(!out.pool.other && !out.again, 'a heavy is out sooner, and nobody is frozen twice in a row');
  check(out.slide[1] > out.slide[0] * 2 && out.iceStays, 'ground ice stays, and you slide on it ' + say);
  check(out.whipDries.join() === 'true,0,true', "a whip's water dries from view but still counts " + say);
  await page.close();
};
