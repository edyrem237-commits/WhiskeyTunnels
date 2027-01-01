/** Tornado and Tidal Wave: who they move, what they do to them, and that nothing is left hanging. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'tornado and tidal wave');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.addScriptTag({
    content: `window.stormSetup = () => {
      window.__game.paused = true;
      window.WT_DEV.load('arena', { party: 'mage' });
      window.__game.paused = true;
      window.WT_DEV.freeze(true);
      const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z };
      const m = makeMember({ cid: 'mage', gender: 'Female' }, false);
      Object.assign(m, at, { level: 10 });
      m.eq.weapon = 'tome';
      m.known.tornado = m.known.tidal_wave = true;
      m.mana = m.c.mana;
      party = [m];
      ctrl = m;
      ents = [];
      puddles = [];
      wetTiles.clear();
      fireTiles.clear();
      resetSpellWorld();
      return {
        m,
        at,
        step: s => { for (let t = 0; t < s; t += 1 / 60) window.__game.update(1 / 60); },
        foe: (dx, dy = 0, type = 'orc') => {
          spawnEnemy(type, at.x + dx, at.y + dy, 1);
          const e = ents[ents.length - 1];
          return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, hp: 9000, maxhp: 9000, aggro: true, spd: 0 });
        },
      };
    };`,
  });

  const t = await page.evaluate(() => {
    const { m, at, step, foe } = stormSetup(),
      r = {};
    const crowd = [];
    for (let i = 0; i < 10; i++) crowd.push(foe(3 + (i % 5) * 0.2, i > 4 ? 0.3 : -0.3));
    const boss = foe(3, 2.2, 'troll'),
      mana = m.mana;
    r.cast = castSpell(m, 'tornado', at.x + 3.5, at.y, at.z);
    r.mana = mana - m.mana;
    r.cd = spellCdLeft(m, 'tornado');
    r.again = castSpell(m, 'tornado', at.x + 3.5, at.y, at.z);
    step(2);
    r.caught = crowd.filter(e => e.spun).length;
    r.lifted = crowd.filter(e => e.lift > 10).length;
    r.bossUp = !!boss.spun || boss.lift > 0;
    r.bossPulled = boss.y - at.y < 2.1;
    r.party = [m.x - at.x, m.y - at.y];
    const dead = crowd.find(e => e.spun);
    dead.hp = 0;
    step(0.1);
    r.deadOut = !tornadoes[0].held.some(h => h.e === dead);
    r.packed = packTornadoes()[0][5].length;
    step(4);
    r.over = tornadoes.length;
    r.stuck = crowd.filter(e => e.spun || e.lift > 0).length;
    r.hurt = Math.max(...crowd.map(e => 9000 - e.hp));
    r.bossHurt = 9000 - boss.hp;
    r.inWalls = crowd.filter(e => e.hp > 0 && solidAt(e.x, e.y)).length;
    // over a fire it turns into a fire tornado
    m.spellCd = {};
    m.mana = m.c.mana;
    ents = [];
    const lone = foe(3);
    zones.push({ kind: 'fire', t: 9, dur: 9, dps: 0, src: m, pts: [{ x: at.x + 2, y: at.y, z: at.z }] });
    castSpell(m, 'tornado', at.x + 3, at.y, at.z);
    step(2.6);
    r.onFire = tornadoes[0].fire;
    r.burning = lone.burn > 0;
    zones.length = 0;
    return r;
  });
  check('Tornado costs 24 mana and waits 18 s', t.cast && !t.again && t.mana === 24 && t.cd === 18, JSON.stringify(t));
  check('it carries off 8 at most and leaves bosses down', t.caught === 8 && t.lifted === 8 && !t.bossUp && t.bossPulled && !t.bossHurt, JSON.stringify(t)); // prettier-ignore
  check('the party is not pulled', !t.party[0] && !t.party[1], JSON.stringify(t.party));
  check('the dead drop out and everyone lands', t.deadOut && !t.over && !t.stuck && !t.inWalls, JSON.stringify(t));
  check('spinning hurts about 8 a second', t.hurt >= 24 && t.hurt <= 60, String(t.hurt));
  check('fire makes a fire tornado', t.onFire && t.burning, JSON.stringify(t));
};
