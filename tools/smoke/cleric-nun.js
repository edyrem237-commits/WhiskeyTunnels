/** The Cleric and the Nun: what was archived, Heal, Melee Divinity, Divine Barrier, prayers, paths and companions. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'cleric and nun');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z };
    /** You as `subclass` at `level`, and a Knight companion beside you. */
    window.holy = (subclass, level = 1) => {
      const m = makeMember({ cid: 'cleric', subclass, gender: 'Female' }, false),
        mate = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
      for (const t of forts.slice()) removeFort(t);
      Object.assign(m, at);
      Object.assign(mate, at, { x: at.x + 3 });
      party = [m, mate];
      ctrl = m;
      ents = [];
      projs.length = 0;
      mouse.l = false;
      for (const k in keys) keys[k] = false;
      setMemberLevel(m, level);
      return { m, mate };
    };
    window.foe = (type, dx, dy = 0) => {
      spawnEnemy(type, at.x + dx, at.y + dy, 1);
      return Object.assign(ents[ents.length - 1], { x: at.x + dx, y: at.y + dy, z: at.z, aggro: true });
    };
    window.step = (s, each) => {
      for (let t = 0; t < s - 1e-6; t += 1 / 60) {
        window.__game.update(1 / 60);
        if (each) each();
      }
    };
    /** Point at a spot in the world. */
    window.point = (x, y) => {
      const s = toScreenZ(x, y, at.z || 0);
      mouse.sx = s.x;
      mouse.sy = s.y;
      mouse.wx = x;
      mouse.wy = y;
    };
  });

  const old = await page.evaluate(() => {
    const ids = ['simple_heal', 'big_heal', 'healing_prayer', 'fatigue_sapping', 'smite'],
      shelf = MAGIC_CATEGORIES.flatMap(c => c.spells),
      kit = sub => {
        const { m } = window.holy(sub, 20);
        return {
          known: Object.keys(m.known),
          list: spellListRows(m).map(r => r.cat.id),
          turn: !!m.abilities.turnUndead,
          paths: classPaths(m).map(p => p.id),
          ward: clericWard(m),
          points: spellPointsFor(m.cid, 0, 20),
        };
      };
    return {
      data: ids.every(id => SP[id] && SP[id].archived && SP[id].name) && D.abilities.turnUndead.archived,
      shelf: ids.some(id => shelf.includes(id) || SPELLS.includes(id)),
      paths: LV.paths.cleric.filter(p => p.archived).map(p => p.id),
      cleric: kit('cleric'),
      nun: kit('nun'),
    };
  });
  const gone = k =>
    k.known.length &&
    !k.known.some(id => ['simple_heal', 'big_heal', 'healing_prayer', 'fatigue_sapping', 'smite'].includes(id)) &&
    k.list.join() === 'clerical' &&
    !k.turn &&
    !k.paths.some(id => ['mender', 'exorcist', 'guardian'].includes(id)) &&
    k.ward > 0 &&
    !k.points;
  check(
    'the old clerical spells, Turn Undead and paths are archived, and both know clerical magic only',
    old.data && !old.shelf && old.paths.join() === 'mender,exorcist,guardian' && gone(old.cleric) && gone(old.nun),
    JSON.stringify(old)
  );

  const save = await page.evaluate(() => {
    const out = {};
    for (const sub of ['cleric', 'nun']) {
      const { m } = window.holy(sub, 9),
        d = JSON.parse(JSON.stringify(pickKeys(m, MEMBER_SAVED)));
      Object.assign(d, {
        pointsMig: 1,
        points: 0,
        pathPts: 0,
        storyId: 'player',
        ranks: { 'node:10': 1, 'node:20': 1, 'node:30': 1, 'trait:avenging_light': 2, 'trait:triage': 1, hp: 2 },
        pathSk: { overflowingGrace: 1, judgement: 1, shelter: 1 },
        abilities: { turnUndead: true },
        activeAbility: 'turnUndead',
        known: { simple_heal: true, smite: true, water: true },
        slots: ['simple_heal', 'smite', 'water', null, null, null, null, null],
        mem: ['big_heal'],
        spell: 'smite',
        casts: { simple_heal: 7 },
      });
      const r = restoreMember(d),
        again = refundLevelPoints(r);
      out[sub] = {
        known: Object.keys(r.known).sort().join(),
        slots: r.slots.filter(Boolean).sort().join(),
        spell: !!SP[r.spell] && !SP[r.spell].archived,
        pts: r.points + r.pathPts,
        ranks: Object.keys(r.ranks).length,
        sk: Object.keys(r.pathSk || {}).length,
        turn: !!r.abilities.turnUndead || r.activeAbility === 'turnUndead',
        casts: r.casts.heal,
        refunded: r.refunded,
        again,
        want: Object.keys(m.known).sort().join(),
      };
    }
    return out;
  });
  check(
    'an old save drops the archived spells and elements and gets every spent point back, once',
    Object.values(save).every(
      s => s.known === s.want && s.slots === s.want && s.spell && s.pts === 8 && !s.ranks && !s.sk && !s.turn && s.casts === 7 && s.refunded && !s.again // prettier-ignore
    ),
    JSON.stringify(save)
  );

  const heal = await page.evaluate(() => {
    const run = (sub, level, away = 3) => {
      const { m, mate } = window.holy(sub, level);
      mate.x = m.x + away;
      Object.assign(m, { hand: 'spell', spell: 'heal', mana: 60 });
      mate.ai = false;
      mate.maxhp = mate.hp = 500;
      mate.hp = 50;
      window.__game.draw?.();
      const s = toScreen(mate.x, mate.y);
      mouse.sx = s.x;
      mouse.sy = s.y - 16 * ZS;
      mouse.l = true;
      const hp = mate.hp,
        regen = SP.manaRegen;
      SP.manaRegen = 0;
      const mana = m.mana;
      window.step(1);
      SP.manaRegen = regen;
      const out = { hp: +(mate.hp - hp).toFixed(2), mana: +(mana - m.mana).toFixed(2), beam: healingNow(m) === mate };
      mouse.l = false;
      window.step(0.4);
      out.after = !!healingNow(m);
      return out;
    };
    return { one: run('cleric', 1), nine: run('cleric', 9), nun: run('nun', 1), far: run('cleric', 1, 5.6) };
  });
  check(
    'Heal: 2.5 health a second for 2.5 mana, more with levels and clerical power, within 5 tiles, lit while held',
    Math.abs(heal.one.hp - 2.5) < 0.1 &&
      Math.abs(heal.one.mana - 2.5) < 0.1 &&
      Math.abs(heal.nine.hp - 3.7) < 0.12 &&
      Math.abs(heal.nun.hp - 3.75) < 0.12 &&
      heal.one.beam &&
      !heal.one.after &&
      heal.far.hp === 0 &&
      heal.far.mana === 0,
    JSON.stringify(heal)
  );

  const div = await page.evaluate(() => {
    const { m } = window.holy('cleric'),
      blow = on => {
        m.divinity = on;
        ents = [];
        const e = window.foe('troll', 1);
        e.blocking = false;
        e.hp = e.maxhp = 1000;
        meleeHit(m, e, 40, 'right');
        m.divinity = false;
        return 1000 - e.hp;
      },
      out = { plain: blow(false), lit: blow(true) };
    ents = [];
    m.hand = 'weapon';
    m.mana = 30;
    out.on = triggerAbility(m) && m.divinity;
    window.step(2);
    out.spent = +(30 - m.mana).toFixed(2);
    out.off = triggerAbility(m) && !m.divinity;
    m.mana = 4;
    triggerAbility(m);
    window.step(1.6);
    out.dry = !m.divinity;
    const arrow = window.foe('troll', 1);
    arrow.hp = 1000;
    m.divinity = true;
    damage(arrow, 40, m, { proj: 'arrow' });
    out.shot = 1000 - arrow.hp;
    return out;
  });
  check(
    'Melee Divinity: 15% more from melee blows only, 3 mana a second, out when the mana is',
    Math.abs(div.lit / div.plain - 1.15) < 0.03 && div.shot === div.plain && div.on && Math.abs(div.spent - 6) < 0.1 && div.off && div.dry, // prettier-ignore
    JSON.stringify(div)
  );

  const wall = await page.evaluate(() => {
    const { m } = window.holy('cleric'),
      out = {};
    Object.assign(m, { hand: 'spell', spell: 'divine_barrier' });
    const mana = m.mana,
      x = m.x - 2.6,
      y = m.y - 2;
    window.point(x, y);
    mouse.l = true;
    window.step(0.05);
    for (let i = 0; i <= 40; i++) {
      window.point(x + Math.min(1.6, i * 0.1), y + Math.max(0, i - 16) * 0.1);
      window.step(0.02);
    }
    const B = barrierOf(m);
    out.segs = B.segs.length;
    out.long = B.segs.every(f => Math.abs(Math.hypot(...f.arms[0]) - 0.5) < 1e-6);
    const ends = f => [
      [f.x - f.arms[0][0] / 2, f.y - f.arms[0][1] / 2],
      [f.x + f.arms[0][0] / 2, f.y + f.arms[0][1] / 2],
    ];
    out.snap = B.segs.every((f, i) => !i || Math.hypot(ends(f)[0][0] - ends(B.segs[i - 1])[1][0], ends(f)[0][1] - ends(B.segs[i - 1])[1][1]) < 1e-6); // prettier-ignore
    out.mana = +(mana - m.mana).toFixed(1);
    out.hp = B.segs[0].hp;
    mouse.l = false;
    window.step(0.1);
    // no second one, and none added to the first
    window.point(m.x + 2, m.y + 1);
    mouse.l = true;
    window.step(0.1);
    mouse.l = false;
    window.step(0.1);
    out.single = barriers.length === 1 && B.segs.length === out.segs;
    // the party walks through, an enemy does not
    const f = B.segs[0],
      side = { x: -f.arms[0][1] * 2, y: f.arms[0][0] * 2 },
      cross = o => {
        Object.assign(o, { x: f.x + side.x * 0.8, y: f.y + side.y * 0.8, z: 0 });
        for (let i = 0; i < 60; i++) moveBody(o, -side.x * 0.03, -side.y * 0.03);
        return (o.x - f.x) * side.x + (o.y - f.y) * side.y < 0;
      };
    out.party = cross(party[1]);
    const e = window.foe('zombie', 5, 5);
    out.foe = cross(e);
    // repairs, blasts and bosses
    f.hp = 100;
    repairFort(f, 50);
    out.repair = f.hp;
    fortHit(f, 10, e);
    out.plain = 100 - f.hp;
    fortHit(f, 10, Object.assign(window.foe('troll', 6, 6), { boss: true }));
    out.boss = 90 - f.hp;
    f.hp = 100;
    waveBlast(f.x, f.y, 0, e, null);
    out.blast = f.hp < 100;
    fortHit(B.segs[1], 1e4, e);
    out.broken = !forts.includes(B.segs[1]) && B.segs.some(s => forts.includes(s));
    ents = [];
    window.step(B.left + 0.05);
    out.gone = !barriers.length && !forts.some(s => s.kind === 'barrier');
    out.wait = Math.ceil(barrierWait(m));
    m.mana = 100;
    out.cd = raiseAcross(m, m.x + 2, m.y, 2);
    m.barrierCd = 0;
    window.foe('zombie', 2);
    out.onFoe = raiseAcross(m, m.x + 2, m.y, 2);
    ents = [];
    out.again = raiseAcross(m, m.x + 2, m.y, 6) === '' && barrierOf(m).segs.length;
    return out;
  });
  check(
    'Divine Barrier: up to six half tiles end to end for 25 mana, 150 health each, one at a time',
    wall.segs === 6 && wall.long && wall.snap && wall.mana > 20 && wall.mana <= 25 && wall.hp === 150 && wall.single && wall.again === 6, // prettier-ignore
    JSON.stringify(wall)
  );
  check(
    'Divine Barrier: the party passes and enemies do not; no repairs, blasts and bosses hurt it, then a 20 s wait',
    wall.party && !wall.foe && wall.repair === 100 && wall.plain === 10 && wall.boss === 30 && wall.blast && wall.broken && wall.gone && wall.wait === 20 && /20s/.test(wall.cd) && /enemy/.test(wall.onFoe), // prettier-ignore
    JSON.stringify(wall)
  );
};
