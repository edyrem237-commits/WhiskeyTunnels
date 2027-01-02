/** Petrify and Stone Moon: stages and immunity, the cone and walls, the orbit, the fling, companions and co-op. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'stone spells');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'mage' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z },
      step = s => {
        for (let t = 0; t < s; t += 1 / 60) window.__game.update(1 / 60);
      };
    const setup = () => {
      const m = makeMember({ cid: 'mage', gender: 'Female' }, false);
      Object.assign(m, at, { level: 12 });
      m.eq.weapon = 'tome';
      for (const id of ['petrify', 'stone_moon']) m.known[id] = true;
      m.mana = m.c.mana = 200;
      party = [m];
      ctrl = m;
      ents = [];
      fireTiles.clear();
      resetSpellWorld();
      return m;
    };
    const foe = (dx, dy = 0, type = 'troll') => {
      spawnEnemy(type, at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, hp: 9000, maxhp: 9000, aggro: true });
    };
    const out = {};
    let m = setup();
    const cast = () => {
      m.spellCd = {};
      return castSpell(m, 'petrify', at.x + 3, at.y, at.z);
    };
    const near = foe(2.5, 0, 'zombie'),
      far = foe(6, 0, 'zombie'),
      behind = foe(-2, 0, 'zombie');
    const mana = m.mana;
    cast();
    out.cone = [near.stone || 0, far.stone || 0, behind.stone || 0];
    out.mana = mana - m.mana;
    out.mul = [stoneMul(near)];
    cast();
    out.mul.push(stoneMul(near));
    cast();
    out.frozen = [near.stone, near.stoneT, near.st];
    step(3.2);
    out.thawed = [near.stone, near.stoneRest > time];
    near.x = at.x + 2.5;
    near.y = at.y;
    cast();
    out.immune = near.stone;
    step(4.1);
    near.x = at.x + 2.5;
    near.y = at.y;
    cast();
    out.again = near.stone;
    step(4.1);
    out.faded = near.stone;
    const heavy = foe(2, 0.4, 'troll');
    heavy.boss = true;
    cast();
    out.heavySlow = stoneMul(heavy);
    cast();
    cast();
    out.heavyFreeze = heavy.stoneT;
    // a wall stops the cone
    m = setup();
    const tx = Math.floor(at.x + 1.5),
      ty = Math.floor(at.y),
      was = map[ty * MW + tx];
    const walled = foe(2.6, 0, 'zombie');
    map[ty * MW + tx] = 1;
    cast();
    out.walled = walled.stone || 0;
    map[ty * MW + tx] = was;

    // Stone Moon: hold, let go, orbit, fling
    m = setup();
    m.level = 4;
    out.lowSlot = maxWheelSpecials(m);
    m.level = 12;
    const before = m.mana;
    startChannel(m, 'stone_moon', { auto: true, left: 2, at: { x: at.x + 3, y: at.y, z: at.z } });
    step(2.1);
    out.orbit = [m.moon && m.moon.n, Math.round(before - m.mana), spellCdLeft(m, 'stone_moon') > 14];
    const t = foe(1.6, 0, 'troll');
    let touches = 0,
      last = t.hp;
    for (let i = 0; i < 120; i++) {
      t.x = m.x + 1.6;
      t.y = m.y;
      t.kx = t.ky = 0;
      step(1 / 60);
      if (t.hp < last) touches++;
      last = t.hp;
    }
    out.touches = touches;
    ents = [];
    m.x += 1;
    const c = moonChunk(m, 0);
    out.follows = Math.abs(Math.hypot(c.x - m.x, c.y - m.y) - SP.stone_moon.orbit) < 0.01;
    m.x = at.x;
    step(m.moon.until - time + 0.02);
    out.flung = [m.moon, stoneShots.length];
    // one flies into a body, and all are gone in the end
    const shot = stoneShots[0];
    const victim = foe(shot.x - at.x + shot.vx * 0.15, shot.y - at.y + shot.vy * 0.15);
    step(0.3);
    out.flungHit = 9000 - victim.hp;
    step(2);
    out.left = stoneShots.length;
    // right click while gathering drops it without an orbit or a cooldown
    m = setup();
    startChannel(m, 'stone_moon', { auto: true, left: 2, at: { x: at.x + 3, y: at.y } });
    step(0.8);
    cancelHeld(m);
    out.dropped = [m.moonRocks, !!m.moon, spellCdLeft(m, 'stone_moon')];

    // a companion casts it through the same door
    m = setup();
    heldCast(m, 'stone_moon', at.x + 2, at.y, at.z);
    step(1.6);
    out.companion = m.moon && m.moon.n;

    // a guest's casts, played by the host, and what the guest is sent
    m = setup();
    m.netIn = { mx: 0, my: 0, flags: 0, ax: at.x + 3, ay: at.y, az: at.z, stone: { s: 'petrify', h: 0, n: 0 } };
    const g = foe(2.5, 0, 'zombie');
    stoneHandNet(m);
    m.netIn.stone = { s: 'petrify', h: 0, n: 1 };
    stoneHandNet(m);
    out.guestPetrify = g.stone;
    ents = [];
    m.netIn.stone = { s: 'stone_moon', h: 1, n: 1 };
    stoneHandNet(m);
    step(1.6);
    m.netIn.stone = { s: 'stone_moon', h: 0, n: 2 };
    stoneHandNet(m);
    out.guestMoon = m.moon && m.moon.n;
    const snap = JSON.parse(JSON.stringify(packStone()));
    m.moon = null;
    applyStone(snap);
    out.snap = m.moon && m.moon.n;
    out.enemySnap = packEnemy(Object.assign(foe(2), { stone: 2 }))[13];
    out.tree = ['petrify', 'stone_moon'].map(id => {
      const n = skillTreeFor('mage').nodes.find(q => q.spell === id);
      return n && [spellTier(id), spellLevel(id)];
    });
    return out;
  });
  const j = JSON.stringify;
  check('Petrify hits only in its cone, for its mana', j(r.cone) === '[1,0,0]' && r.mana === 18, j(r));
  check('Petrify slows 30% then 60%', Math.abs(r.mul[0] - 0.7) < 1e-6 && Math.abs(r.mul[1] - 0.4) < 1e-6, j(r.mul));
  check('the third stage freezes, then gives immunity', r.frozen[0] === 3 && r.frozen[2] === 'stun' && r.thawed[0] === 0 && r.thawed[1] && !r.immune && r.again === 1, j(r)); // prettier-ignore
  check('stages fade, and bosses are slowed and held less', r.faded === 0 && r.heavySlow === 0.85 && r.heavyFreeze === 1.2, j(r)); // prettier-ignore
  check('a wall stops Petrify', r.walled === 0, j(r.walled));
  check('Stone Moon gathers four, then circles with a cooldown', j(r.orbit) === '[4,24,true]' && r.lowSlot === 0, j(r));
  check('circling stones touch with a per-enemy pause and follow the caster', r.touches >= 2 && r.touches <= 3 && r.follows, j(r.touches)); // prettier-ignore
  check('then they fly off, hit and are gone', r.flung[0] === null && r.flung[1] === 4 && r.flungHit >= 60 && r.left === 0, j(r)); // prettier-ignore
  check('dropping a gathering moon costs no cooldown', j(r.dropped) === '[0,false,0]', j(r.dropped));
  check('companions and guests cast them, and they are in the snapshot', r.companion === 4 && r.guestPetrify === 1 && r.guestMoon === 4 && r.snap === 4 && r.enemySnap === 2, j(r)); // prettier-ignore
  check('both are in the skill tree at their tiers', j(r.tree) === '[[2,5],[3,10]]', j(r.tree));
  await page.close();
};
