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
};
