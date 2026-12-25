/** The Engineer's turret, the Carpenter's barricade, their building bonuses, and older saves. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'engineer');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    const at = { x: Math.floor(ctrl.x) + 0.5, y: Math.floor(ctrl.y) + 0.5, z: ctrl.z };
    window.engMember = (subclass, level = 1) => {
      for (const f of forts.slice()) removeFort(f);
      const m = makeMember({ cid: 'engineer', subclass, gender: 'Female' }, false);
      Object.assign(m, at, { face: 0 });
      party = [m];
      ctrl = m;
      ents = [];
      projs.length = 0;
      setMemberLevel(m, level);
      return m;
    };
    window.engFoe = (type, dx, dy = 0) => {
      spawnEnemy(type, at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, aggro: true });
    };
    window.engStep = (s, each) => {
      for (let t = 0; t < s; t += 1 / 60) {
        window.__game.update(1 / 60);
        if (each) each();
      }
    };
  });

  const eng = await page.evaluate(() => {
    const m = window.engMember('engineer'),
      out = { kit: m.eq.weapon, name: m.c.name, list: classAbilities(m).join() };
    window.WT_DEV.freeze(true);
    out.used = triggerAbility(m);
    const f = turretOf(m);
    out.stands = !!f && forts.length === 1;
    const sleeper = window.engFoe('troll', 4);
    sleeper.aggro = false;
    window.engStep(2);
    out.quiet = f.field.left === ABIL.fieldTurret.bolts && sleeper.hp === sleeper.maxhp;
    sleeper.aggro = true;
    window.engStep(3);
    out.left = f.field.left;
    out.hurt = sleeper.hp < sleeper.maxhp && sleeper.lastBy === m;
    const cd = m.abilityCd.fieldTurret;
    fieldPress = time;
    fieldRelease();
    out.back = !turretOf(m) && m.abilityCd.fieldTurret < cd && m.abilityCd.fieldTurret > ABIL.fieldTurret.back;
    m.abilityCd.fieldTurret = 0;
    triggerAbility(m);
    m.abilityCd.fieldTurret = 0;
    triggerAbility(m);
    out.one = forts.length;
    window.engStep(ABIL.fieldTurret.bolts * ABIL.fieldTurret.reload + 2);
    out.spent = forts.length;
    const bal = makeFort('ballista', 'wood', m.x, m.y, 0, false);
    out.mana = costOf(bal).mana || 0;
    out.iron = costOf(makeFort('wall', 'iron', m.x, m.y, 0, false)).iron;
    const e5 = window.engMember('engineer', 5);
    triggerAbility(e5);
    keys[KB.interact] = true;
    tickOverdrive(e5);
    out.fast = overdrive(turretOf(e5));
    keys[KB.interact] = false;
    return out;
  });
  check(eng.kit === 'eng_hammer' && eng.name === 'Engineer' && eng.list === 'fieldTurret', 'the Engineer has a hammer and a turret ' + JSON.stringify(eng)); // prettier-ignore
  check(eng.used && eng.stands && eng.quiet, 'a turret leaves enemies alone who have not noticed anyone');
  check(eng.left < 10 && eng.hurt, 'then it shoots them in the name of its Engineer');
  check(eng.back && eng.one === 1 && eng.spent === 0, 'picked up it comes back sooner, there is only one, and it folds when empty'); // prettier-ignore
  check(eng.mana === 0 && eng.iron === 1 && eng.fast === 1.5, 'no mana for a ballista, less iron, and overdrive at level 5'); // prettier-ignore

  const carp = await page.evaluate(() => {
    const m = window.engMember('carpenter'),
      out = { kit: m.eq.weapon, hp: m.maxhp, name: m.c.name, first: activeAbility(m) };
    window.WT_DEV.freeze(false);
    Object.assign(mouse, { wx: m.x + 5, wy: m.y });
    out.used = useClassAbility(m, 'quickBarricade');
    out.tiles = forts.length;
    out.ownWay = !blocked(m, forts[0].x, forts[0].y);
    const e = window.engFoe('orc', 4);
    out.theirs = blocked(e, forts[0].x, forts[0].y);
    window.__game.update(1 / 60);
    let hit = false;
    const near = () => (hit = hit || forts.some(f => f.hp < f.maxhp));
    m.hp = m.maxhp = 9999;
    window.engStep(6, near);
    out.broken = hit || forts.length < 3;
    ents = [];
    window.engStep(8);
    out.gone = forts.length;
    equipAbility(m, 'throwingAxe');
    out.axe = activeAbility(m);
    out.mana = costOf(makeFort('ballista', 'wood', m.x, m.y, 0, false)).mana;
    const f = makeFort('wall', 'wood', m.x + 2, m.y, 0, false);
    addFort(f);
    while (!f.built) workOn(f, m, 0.2);
    out.tough = f.hp === BU.wall.woodHp * 1.5;
    removeFort(f);
    return out;
  });
  check(carp.kit === 'one_handed_axe' && carp.hp === 90 && carp.name === 'Carpenter' && carp.first === 'quickBarricade', 'the Carpenter keeps axe and health ' + JSON.stringify(carp)); // prettier-ignore
  check(carp.used && carp.tiles === 3 && carp.ownWay && carp.theirs, 'three tiles that only stop enemies');
  check(carp.broken && carp.gone === 0, 'an orc breaks the barricade, and the rest falls apart by itself');
  check(carp.axe === 'throwingAxe' && carp.mana > 0 && carp.tough, 'the axe can go on the key, and wood is tougher');

  const ai = await page.evaluate(() => {
    window.WT_DEV.freeze(true);
    const out = {};
    for (const sub of ['engineer', 'carpenter']) {
      const m = window.engMember(sub);
      m.ai = true;
      const back = makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'Female' }, true);
      Object.assign(back, { x: m.x - 2, y: m.y, z: m.z });
      party.push(back);
      window.engFoe('goblin', 4);
      updateClassAbility(m, 1 / 60);
      const alone = forts.length;
      window.engFoe('goblin', 4, 1);
      window.engFoe('goblin', 4, -1);
      updateClassAbility(m, 1 / 60);
      out[sub] = [alone, forts.length];
    }
    return out;
  });
  check(ai.engineer.join() === '0,1' && ai.carpenter.join() === '0,3', 'companions set them down for three or more ' + JSON.stringify(ai)); // prettier-ignore

  const old = await page.evaluate(() => {
    const s = {
      party: [{ cid: 'carpenter', subclass: 'carpenter', level: 7 }],
      story: { bench: { a: { cid: 'carpenter' } }, opening: { teachers: { carpenter: true }, seen: ['deferred/carpenter'] } },
    }; // prettier-ignore
    carpentersToEngineers(s);
    return JSON.stringify(s);
  });
  check(!/"cid":"carpenter"|teachers":\{"carp|deferred\/carp/.test(old) && /"level":7/.test(old), 'older saves keep their Carpenters ' + old); // prettier-ignore
  await page.close();
};
