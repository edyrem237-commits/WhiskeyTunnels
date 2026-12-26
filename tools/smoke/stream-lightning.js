/** Stream and Lightning: the jet goes through three zombies, lays water, and the current runs along that water. */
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
    const foe = (dx, dy = 0) => {
      spawnEnemy('troll', at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, hp: 9000, maxhp: 9000, aggro: true, spd: 0 });
    };
    const lost = e => 9000 - e.hp;
    const r = {};
    let m = setup();
    r.starts = !!m.known.stream && !!m.known.lightning;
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
    return r;
  });
  const say = JSON.stringify(out);
  check(out.starts && out.places.join() === 'water,air', 'a mage starts with Stream and Lightning ' + say);
  check(out.wet.join() === 'true,true,true,false', 'the jet goes through three enemies and stops ' + say);
  check(out.hurt[0] > 0 && out.hurt[0] < 25 && out.hurt[3] === 0, 'it hurts them only a little');
  check(out.shoved.some(v => v > 0) && out.shoved[3] === 0 && out.spent > 1, 'it shoves them back and costs mana');
  check(
    out.reach > 8 && out.puddles >= 10 && out.lit > 0 && !out.stillLit,
    'it leaves water all along and douses fire'
  );
  check(out.first[0] > 0 && out.first[3] === 0 && out.all.every(v => v > 0), 'the current runs along the whole trail');
  check(out.beside === 0 && out.selfHurt === 0, 'and spares whoever is out of it, and the party');
  check(out.dry[0] > 0 && out.dry[1] === 0 && out.gap[0] > 0 && out.gap[1] === 0, 'it needs water that touches');
  check(out.staff.join() === 'true,true,false' && out.tome.join() === 'true,false,false', 'the storm staff leaps on');
  await page.close();
};
