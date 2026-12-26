/** Companion AI: bomber blast dodge, threat targeting, Cleric triage. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'companion ai');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && typeof blastDangerAt === 'function', null, {
    timeout: 30000,
  });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 3 });
    window.__game.paused = true;
    window.step = (n, each) => {
      for (let i = 0; i < n; i++) {
        if (each) each();
        update(1 / 60);
      }
    };
    window.fresh = () => {
      ents = [];
      waveFuses = [];
      downed = [];
      party = [ctrl];
      ctrl.x = (MW >> 1) + 0.5;
      ctrl.y = (MH >> 1) + 0.5;
      ctrl.hp = ctrl.maxhp;
      ctrl.ai = false;
      toSpawn = 0;
      wphase = 'build';
      wT = 999;
    };
  });

  let s = await page.evaluate(() => {
    fresh();
    const cleric = makeMember({ cid: 'cleric', subclass: 'nun', gender: 'Unspecified' }, true);
    Object.assign(cleric, { x: ctrl.x + 1, y: ctrl.y, hp: cleric.maxhp, mana: cleric.c.mana, castT: 0, z: 0 });
    cleric.ai = true;
    party.push(cleric);
    waveFuses.push({ x: cleric.x, y: cleric.y, z: 0, t: 0.05, by: null, e: null });
    const x0 = cleric.x;
    const y0 = cleric.y;
    for (let i = 0; i < 30; i++) updateMember(cleric, 1 / 60);
    return {
      moved: Math.hypot(cleric.x - x0, cleric.y - y0) > 0.35,
      danger: blastDangerAt(cleric.x, cleric.y, cleric),
    };
  });
  check(s.moved && s.danger > 0.2, 'cleric sidesteps an imminent bomber blast ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    const helper = makeMember({ cid: 'barbarian', subclass: 'barbarian', gender: 'Unspecified' }, true);
    Object.assign(helper, { x: ctrl.x + 2, y: ctrl.y, z: 0, ai: true });
    party.push(helper);
    spawnEnemy('zombie', ctrl.x + 11, ctrl.y, waveHp(1));
    const far = ents[ents.length - 1];
    far.aggro = true;
    spawnEnemy('zombie_runner', ctrl.x + 1.5, ctrl.y, waveHp(1));
    const runner = ents[ents.length - 1];
    runner.aggro = true;
    const pick = nearestFoe(helper, 12);
    return { pick: pick && pick.type, far: !!far, runner: !!runner };
  });
  check(s.pick === 'zombie_runner', 'melee companion prefers the runner on the party over a distant zombie');

  s = await page.evaluate(() => {
    fresh();
    const nun = makeMember({ cid: 'cleric', subclass: 'nun', gender: 'Unspecified' }, true);
    const ally = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    Object.assign(nun, {
      x: ctrl.x,
      y: ctrl.y,
      hp: nun.maxhp,
      mana: nun.c.mana,
      castT: 0,
      healT: null,
      z: 0,
      ai: true,
    });
    Object.assign(ally, { x: ctrl.x + 1.2, y: ctrl.y, hp: ally.maxhp * 0.22, z: 0 });
    party = [ctrl, ally, nun];
    ctrl.ai = false;
    spawnEnemy('zombie', ctrl.x + 4, ctrl.y, waveHp(1));
    const foe = ents[ents.length - 1];
    foe.aggro = true;
    ents = [foe];
    const mana0 = nun.mana;
    const hp0 = ally.hp;
    const before = projs.length;
    const allow = { melee: true, ranged: false, clerical: true, magic: false };
    for (let i = 0; i < 45; i++) aiCleric(nun, 3, 1 / 60, foe, allow, false);
    return {
      healed: ally.hp > hp0,
      smite: projs.length > before,
      mana: mana0 - nun.mana,
    };
  });
  check(
    s.healed && !s.smite && s.mana > 0,
    'cleric heals a critical ally instead of casting Smite ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => document.querySelectorAll('#sizes button').length);
  check(s === 7, 'party size buttons go up to seven (' + s + ')');
};
