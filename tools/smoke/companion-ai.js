/** Companion AI: bomber blast dodge, threat targeting, Cleric triage. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'companion ai');
  await page.goto(base + 'index.html?noaudio=1');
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

  s = await page.evaluate(() => {
    fresh();
    const mage = makeMember({ cid: 'mage', subclass: 'mage', gender: 'Unspecified' }, true);
    Object.assign(mage, { x: ctrl.x, y: ctrl.y + 0.5, z: 0, ai: true });
    party.push(mage);
    // two foes on opposite sides, taking turns at being the nearer one
    const foes = [-3, 3].map(d => {
      spawnEnemy('zombie', ctrl.x + d, ctrl.y, waveHp(1));
      return Object.assign(ents[ents.length - 1], { aggro: true });
    });
    let flips = 0,
      most = 0,
      targets = 0,
      was = null,
      side = 0,
      face = mage.face;
    for (let i = 0; i < 120; i++) {
      Object.assign(mage, { x: ctrl.x, y: ctrl.y + 0.5, castT: 9 });
      foes.forEach((e, k) => (e.x = ctrl.x + (k ? 1 : -1) * ((i + k) % 2 ? 3 : 3.2)));
      sense.fill(1);
      time += 1 / 60;
      const foe = nearestFoe(mage, 9);
      if (foe !== was) targets++;
      was = foe;
      updateMember(mage, 1 / 60);
      most = Math.max(most, Math.abs(angDiff(mage.face, face)));
      face = mage.face;
      const now = Math.sign(Math.cos(face));
      if (side && now !== side) flips++;
      side = now;
    }
    // a much nearer one still takes over
    foes[was === foes[0] ? 1 : 0].x = ctrl.x + (was === foes[0] ? 1 : -1);
    sense.fill(1);
    return { targets, flips, most, switches: nearestFoe(mage, 9) !== was };
  });
  check(
    s.targets === 1 && s.flips <= 1 && s.most < 0.25 && s.switches,
    'a companion between two foes keeps facing one, turns smoothly, and still takes a much nearer one ' +
      JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    mode = 'waves';
    storyPick = false;
    buildMenu();
    for (let add; (add = document.getElementById('partyAdd'));) add.click();
    return document.querySelectorAll('#roster [data-member]').length;
  });
  check(s === 7, 'a party can grow to seven (' + s + ')');

  s = await page.evaluate(() => {
    fresh();
    const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    Object.assign(m, { x: ctrl.x + 1, y: ctrl.y, z: 0, ai: true });
    party.push(m);
    const x0 = m.x;
    const step = dir => {
      const from = m.x;
      time += 1 / 60;
      m.x += (dir * 3) / 60;
      aiStride(m, from, m.y, 1 / 60);
    };
    // an AI that means to go one way and then the other every few frames
    let swing = 0;
    for (let i = 0; i < 90; i++) {
      step(i % 6 < 3 ? 1 : -1);
      swing = Math.max(swing, Math.abs(m.x - x0));
    }
    const at = m.x;
    for (let i = 0; i < 30; i++) step(1);
    return { swing, walked: m.x - at };
  });
  check(s.swing < 0.2 && s.walked > 1, 'a companion eases into a walk and does not jitter ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    Object.assign(m, { x: ctrl.x, y: ctrl.y, z: 0, ai: true });
    party.push(m);
    const foes = [
      [1.5, 60],
      [3, 200],
      [4.5, 10],
    ].map(([d, hp]) => {
      spawnEnemy('zombie', m.x + d, m.y, waveHp(1));
      return Object.assign(ents[ents.length - 1], { hp, maxhp: hp, aggro: true });
    });
    sense.fill(1);
    const got = {};
    for (const t of ['near', 'strong', 'weak']) {
      Object.assign(m, { foeT: null });
      m.rts.target = t;
      got[t] = foes.indexOf(nearestFoe(m, 9));
    }
    // a change of order takes hold without waiting for the old target to die
    m.rts.target = 'strong';
    time += 1;
    got.turned = foes.indexOf(nearestFoe(m, 9));
    got.row = orderRows(m).find(r => r.id === 'target').text;
    got.venor = targetOf(makeCompanion('venor'));
    return got;
  });
  check(
    s.near === 0 && s.strong === 1 && s.weak === 2 && s.turned === 1 && s.row === 'Highest HP' && s.venor === 'strong',
    'a companion goes for the target they were told to ' + JSON.stringify(s)
  );
};
