/** Engineer, Glyph Engineer and Carpenter kits, manual vs automated guns, and older saves. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'engineer');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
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
    out.stands = !!f && f.field.manual && forts.length === 1;
    const sleeper = window.engFoe('troll', 4);
    sleeper.aggro = false;
    keys[KB.interact] = false;
    window.engStep(2);
    out.quiet = f && f.field.left === ABIL.swivelGun.shots && sleeper.hp === sleeper.maxhp;
    sleeper.aggro = true;
    window.engStep(3);
    out.stillQuiet = sleeper.hp === sleeper.maxhp;
    keys[KB.interact] = true;
    m.x = f.x - 0.5;
    m.y = f.y;
    window.engStep(3);
    out.hurt = sleeper.hp < sleeper.maxhp && sleeper.lastBy === m;
    keys[KB.interact] = false;
    const cd = m.abilityCd.swivelGun;
    fieldPress = time;
    fieldRelease();
    out.back = !turretOf(m) && m.abilityCd.swivelGun < cd && m.abilityCd.swivelGun > ABIL.swivelGun.back;
    m.abilityCd.swivelGun = 0;
    triggerAbility(m);
    out.one = forts.length;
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
  check(
    eng.kit === 'eng_hammer' && eng.name === 'Engineer' && eng.list === 'swivelGun',
    'the Engineer has a hammer and the swivel gun ' + JSON.stringify(eng)
  );
  check(eng.used && eng.stands && eng.quiet, 'without manning it, the swivel gun leaves enemies alone');
  check(eng.stillQuiet && eng.hurt, 'holding interact beside it fires into the fight');
  check(eng.back && eng.one === 1, 'picked up it comes back sooner and there is only one');
  check(eng.mana === 0 && eng.iron === 1 && eng.fast === 1.5, 'ballista mana waiver, less iron, overdrive at level 5');

  const glyph = await page.evaluate(() => {
    const m = window.engMember('glyph_engineer'),
      out = { list: classAbilities(m).join(), name: m.c.name };
    useClassAbility(m, 'swivelGun');
    out.deniedSwivel = forts.length;
    useClassAbility(m, 'glyphTurret');
    const f = turretOf(m);
    const sleeper = window.engFoe('troll', 4);
    sleeper.aggro = true;
    const hp = sleeper.hp;
    window.engStep(4);
    out.auto = sleeper.hp < hp;
    out.glyph = !!(f && f.field.glyph);
    const iron = costOf(makeFort('wall', 'iron', m.x, m.y, 0, false)).iron;
    out.iron = iron;
    return out;
  });
  check(glyph.list === 'glyphTurret' && glyph.name === 'Glyph Engineer', 'glyph engineer kit ' + JSON.stringify(glyph));
  check(
    glyph.deniedSwivel === 0 && glyph.auto && glyph.glyph,
    'glyph turret auto-fires and cannot place the swivel gun'
  );
  check(glyph.iron === 2, 'glyph engineer pays full iron without the engineer discount');

  const carp = await page.evaluate(() => {
    const m = window.engMember('carpenter'),
      out = { kit: m.eq.weapon, hp: m.maxhp, name: m.c.name, first: activeAbility(m) };
    window.WT_DEV.freeze(false);
    Object.assign(mouse, { wx: m.x + 5, wy: m.y });
    out.used = useClassAbility(m, 'quickBarricade');
    out.tiles = forts.length;
    out.spiked = forts.every(f => f.field.spikes);
    const e = window.engFoe('zombie', 3);
    const hp = e.hp;
    Object.assign(e, { x: forts[0].x, y: forts[0].y, aggro: true, zombie: true, stunT: 2 });
    res.wood = 20;
    window.engStep(2, () => Object.assign(e, { x: forts[0].x, y: forts[0].y }));
    out.spikeHit = e.hp < hp;
    const wall = makeFort('wall', 'wood', m.x + 2, m.y, 0, false);
    addFort(wall);
    wall.hp = wall.maxhp * 0.5;
    wall.owed = -1;
    res.wood = 10;
    const before = wall.hp;
    workOn(wall, m, 0.2);
    out.repairGain = wall.hp - before;
    removeFort(wall);
    return out;
  });
  check(
    carp.kit === 'one_handed_axe' && carp.hp === 90 && carp.name === 'Carpenter' && carp.first === 'quickBarricade',
    'the Carpenter keeps axe and health ' + JSON.stringify(carp)
  );
  check(carp.used && carp.tiles === 3 && carp.spiked && carp.spikeHit, 'spiked barricades hurt on contact');

  const opts = await page.evaluate(() => subclassOptions('engineer').map(o => o.id));
  check(opts.join() === 'engineer,carpenter,glyph_engineer', 'party setup lists all three engineer paths ' + opts);

  const ai = await page.evaluate(() => {
    window.WT_DEV.freeze(true);
    const out = {};
    for (const sub of ['engineer', 'glyph_engineer', 'carpenter']) {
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
  check(
    ai.engineer.join() === '0,1' && ai.glyph_engineer.join() === '0,1' && ai.carpenter.join() === '0,3',
    'companions deploy guns and barricades for three or more ' + JSON.stringify(ai)
  );

  const old = await page.evaluate(() => {
    const s = {
      party: [{ cid: 'carpenter', subclass: 'carpenter', level: 7 }],
      story: {
        bench: { a: { cid: 'carpenter' } },
        opening: { teachers: { carpenter: true }, seen: ['deferred/carpenter'] },
      },
    };
    carpentersToEngineers(s);
    return JSON.stringify(s);
  });
  check(
    !/"cid":"carpenter"|teachers":\{"carp|deferred\/carp/.test(old) && /"level":7/.test(old),
    'older saves keep their Carpenters ' + old
  );
  await page.close();
};
