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
  const paths = await page.evaluate(() => {
    const before = {},
      after = {},
      learn = (m, ...keys) => keys.forEach(k => ((m.pathSk = m.pathSk || {})[k] = 1)),
      look = (m, o) => {
        o.heal = [healRate(m), healReach(m), healCost(m)];
        if (m.c.rite === 'cleric')
          o.cleric = [divinityMul(Object.assign(m, { divinity: true })), divinityDrain(m), barrierSpec(m).health, barrierSpec(m).duration, barrierSpec(m).cooldown]; // prettier-ignore
        else o.nun = [prayerTime(m, ['restore_health']), prayerTime(m, ['bless_health']), shieldHits(m)];
      },
      c = window.holy('cleric', 1).m;
    look(c, before);
    learn(c, 'sharperDivinity', 'steadyDivinity', 'thickerBarrier', 'lastingBarrier', 'readyBarrier', 'strongerHeal', 'longerReach', 'lighterHeal'); // prettier-ignore
    look(c, after);
    const n = window.holy('nun', 1).m;
    look(n, before);
    learn(n, 'quickRestoration', 'swiftRestoration', 'quickGrace', 'strongerShield');
    look(n, after);
    return {
      before,
      after,
      ids: [classPaths(c), classPaths(n)].map(L => L.map(p => p.id).join()),
      tree: [skillTreeFor('cleric', 'cleric'), skillTreeFor('cleric', 'nun')].map(t => t.nodes.length),
    };
  });
  check(
    'paths: Zeal, Bulwark and Mercy; Mercy, Supplication and Grace; three upgrades each, and every one counts',
    paths.ids.join(' ') === 'zeal,bulwark,mercy mercy,supplication,grace' &&
      paths.tree.join() === '10,10' &&
      paths.after.cleric[0] > paths.before.cleric[0] &&
      paths.after.cleric[1] < paths.before.cleric[1] &&
      paths.after.cleric[2] > paths.before.cleric[2] &&
      paths.after.cleric[3] === 19 &&
      paths.after.cleric[4] === 16 &&
      paths.after.nun[0] < paths.before.nun[0] &&
      paths.after.nun[1] === 7 &&
      paths.after.nun[2] === 2,
    JSON.stringify(paths)
  );

  const ai = await page.evaluate(() => {
    const out = {},
      scene = (sub, level = 5) => {
        const { m, mate } = window.holy(sub, level);
        ctrl = mate;
        mate.ai = false;
        m.ai = true;
        m.rts.dist = 'close';
        m.mana = m.c.mana;
        m.x = mate.x + 1.5;
        return { m, mate };
      };
    {
      const { m, mate } = scene('cleric');
      mate.hp = mate.maxhp * 0.4;
      window.step(1);
      out.heal = mate.hp > mate.maxhp * 0.4 && m.mana < m.c.mana;
    }
    {
      const { m, mate } = scene('cleric');
      const e = window.foe('troll', 0, 0);
      Object.assign(e, { x: m.x + 1, y: m.y, hp: 1e5, maxhp: 1e5 });
      window.step(0.3, () => (mate.hp = mate.maxhp));
      out.lit = !!m.divinity;
      ents = [];
      window.step(0.2);
      out.unlit = !m.divinity;
    }
    {
      const { m } = scene('cleric');
      for (let i = 0; i < 5; i++) Object.assign(window.foe('zombie', 0), { x: m.x - 6, y: m.y + (i - 2) * 0.5 });
      window.step(0.6);
      out.barrier = !!barrierOf(m) && barrierOf(m).segs.length;
      ents = [];
    }
    {
      const { m, mate } = scene('nun');
      mate.hp = mate.maxhp * 0.99;
      m.hp = m.maxhp * 0.5;
      allowsHeal(m, false);
      window.step(1.2);
      out.pray = !!m.pray && m.pray.list.join();
      window.step(4);
      out.better = m.hp > m.maxhp * 0.8;
      // and your own order
      const row = orderRows(m).find(r => r.id === 'prayShield');
      m.mana = m.c.mana;
      row.run();
      window.step(9.5);
      out.ordered = blessingsOn(mate)
        .map(b => b.k)
        .join();
    }
    function allowsHeal(m, v) {
      m.rts.allowed.heal = v;
    }
    return out;
  });
  check(
    'companions: a Cleric heals, lights Divinity in a fight and blocks a crowd; a Nun prays when it is quiet',
    ai.heal && ai.lit && ai.unlit && ai.barrier >= 1 && ai.pray === 'restore_health' && ai.better && ai.ordered === 'divineShield', // prettier-ignore
    JSON.stringify(ai)
  );

  const net = await page.evaluate(() => {
    // a guest's hands on the host's side, then the host's snapshot back on the guest's
    const { m } = window.holy('nun', 1),
      out = {};
    m.netRemote = true;
    ctrl = party[1];
    m.netIn = { mx: 0, my: 0, ax: m.x, ay: m.y, az: 0, flags: 0, div: { s: 'restore_health', h: 1, p: -1, q: ['restore_health', 'smite', 'x'], n: 0 } }; // prettier-ignore
    window.step(0.2);
    out.pray = m.pray && m.pray.list.join();
    const snap = JSON.parse(JSON.stringify(packDivine()));
    m.pray = null;
    applyDivine(snap);
    out.seen = m.pray && m.pray.dur === 3;
    window.step(3.2);
    out.done = [m.prayed, m.prayers.join()];
    window.step(0.2);
    out.once = !m.pray; // the old queue isn't prayed again
    const c = window.holy('cleric', 1).m;
    c.netRemote = true;
    ctrl = party[1];
    c.hand = 'weapon';
    c.netIn = { mx: 0, my: 0, ax: c.x + 2, ay: c.y - 0.8, az: 0, flags: 0, div: { s: 'divine_barrier', h: 1, p: -1, q: [], n: 0 } }; // prettier-ignore
    window.step(0.1);
    c.netIn.ay = c.y + 0.8;
    window.step(0.1);
    c.netIn.div.h = 0;
    c.divinity = true;
    c.mana = 50;
    window.step(0.1);
    const B = barrierOf(c),
      was = B.segs.map(f => [f.x, f.y, f.hp]),
      S = JSON.parse(JSON.stringify(packDivine()));
    c.divinity = false;
    applyDivine(S);
    out.barrier = [was.length, JSON.stringify(barrierOf(c).segs.map(f => [f.x, f.y, f.hp])) === JSON.stringify(was), forts.filter(f => f.kind === 'barrier').length, c.divinity]; // prettier-ignore
    applyDivine({ m: [], b: [] });
    out.cleared = !forts.some(f => f.kind === 'barrier');
    return out;
  });
  check(
    'co-op: a guest prays and raises a barrier on the host, and sees both come back',
    net.pray === 'restore_health' && net.seen && net.done.join() === '1,' && net.once && net.barrier.join() === '3,true,3,true' && net.cleared, // prettier-ignore
    JSON.stringify(net)
  );

  // the wheel with real clicks: two prayers queued, then the middle begins them
  await page.evaluate(() => {
    const { m } = window.holy('nun', 1);
    m.mana = m.c.mana;
    Object.assign(mouse, { sx: 640, sy: 360 });
    window.__game.paused = false;
    openRadial();
  });
  for (const id of ['restore_health', 'restore_stamina', '']) {
    const at = await page.evaluate(i => {
      const s = radialLayout().find(t => t.id === i);
      return s && i ? { x: s.x, y: s.y } : { x: radial.cx, y: radial.cy };
    }, id);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
  }
  const wheel = await page.evaluate(() => {
    const out = { list: ctrl.pray && ctrl.pray.list.join(), closed: !radial };
    window.__game.paused = true;
    return out;
  });
  check(
    'the spell wheel queues prayers click by click and its middle begins them',
    wheel.list === 'restore_health,restore_stamina' && wheel.closed,
    JSON.stringify(wheel)
  );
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
    m.mana = 2;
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
    'Melee Divinity: 15% more from melee blows only, 3 mana a second with half coming back, out when the mana is',
    Math.abs(div.lit / div.plain - 1.15) < 0.03 && div.shot === div.plain && div.on && Math.abs(div.spent - 3) < 0.1 && div.off && div.dry, // prettier-ignore
    JSON.stringify(div)
  );

  const wall = await page.evaluate(() => {
    const { m } = window.holy('cleric'),
      out = {};
    Object.assign(m, { hand: 'spell', spell: 'divine_barrier' });
    const mana = (m.mana = m.c.mana = 300),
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
    // the enemy's shots stop at it, the party's do not
    const shot = team =>
      !!sweepProjectileWorld(f.x + side.x * 0.5, f.y + side.y * 0.5, 0.6, f.x - side.x * 0.5, f.y - side.y * 0.5, 0.6, { team, kind: 'arrow' }); // prettier-ignore
    out.shots = [shot('enemy'), shot('party')];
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
    m.mana = 100;
    out.short = raiseAcross(m, m.x - 2, m.y, 6) === '' && [barrierOf(m).segs.length, m.mana];
    barriers.slice().forEach(endBarrier);
    m.barrierCd = 0;
    m.mana = 200;
    out.again = raiseAcross(m, m.x + 2, m.y, 6) === '' && barrierOf(m).segs.length;
    return out;
  });
  check(
    'Divine Barrier: up to six half tiles end to end at 25 mana a piece, 150 health each, one at a time',
    wall.segs === 6 && wall.long && wall.snap && wall.mana > 140 && wall.mana <= 150 && wall.hp === 150 && wall.single && wall.again === 6 && wall.short.join() === '4,0', // prettier-ignore
    JSON.stringify(wall)
  );
  const siege = await page.evaluate(() => {
    const { m } = window.holy('cleric');
    party = [m];
    m.hp = m.maxhp = 1e5;
    raiseAcross(m, m.x + 1.5, m.y, 6);
    const B = barrierOf(m);
    for (const t of ['zombie', 'skeleton', 'brute']) window.foe(t, 3, 0);
    window.WT_DEV.freeze(false);
    window.step(6);
    window.WT_DEV.freeze(true);
    return Math.round(B.segs.reduce((n, f) => n + Math.max(0, f.hp), 0));
  });
  check(siege < 890, 'Divine Barrier: enemies strike it to get through ' + siege);

  const pray = await page.evaluate(() => {
    const out = {},
      go = (level, ids, s, each) => {
        const { m, mate } = window.holy('nun', level);
        m.mana = m.c.mana = 200;
        for (const id of ids) queuePrayer(m, id);
        out.why = startPrayer(m);
        const P = m.pray;
        if (each) each(m, mate);
        if (s) window.step(s);
        return { m, mate, P };
      },
      time = ids => {
        const { m } = window.holy('nun');
        return prayerTime(m, ids);
      };
    out.times = [
      ['restore_health'],
      ['restore_health', 'restore_stamina'],
      ['divine_shield'],
      ['restore_health', 'bless_health'],
      ['bless_stamina', 'bless_breath', 'bless_health'],
    ].map(time);
    // the queue: three at most, a second click takes one out
    {
      const { m } = window.holy('nun');
      const all = ['restore_health', 'restore_stamina', 'bless_breath', 'bless_health'].map(id => queuePrayer(m, id));
      queuePrayer(m, 'restore_stamina');
      out.queue = [all.join(), m.prayers.join()];
    }
    // restoration: 35% of health, 60% of stamina, to everyone inside; the companion walks in by itself
    {
      const r = go(1, ['restore_health', 'restore_stamina'], 0, (m, mate) => {
        mate.hp = mate.maxhp * 0.5;
        mate.sta = 0;
        mate.staT = 99;
        m.hp = m.maxhp * 0.5;
        mate.x += 4;
      });
      const far = !inPrayer(r.P, r.mate);
      window.step(6.1);
      out.restore = [far, +(r.mate.hp / r.mate.maxhp).toFixed(2), +(r.m.hp / r.m.maxhp).toFixed(2), +(r.mate.sta / maxSta(r.mate)).toFixed(2), r.m.pray, r.m.prayers.length]; // prettier-ignore
      out.cost = Math.round(200 - r.m.mana);
    }
    // blessings: bigger, never stacked, back to plain after 25 s
    {
      const { m, mate } = window.holy('nun', 1),
        max = mate.maxhp,
        sta = maxSta(mate);
      mate.hp = max / 2;
      m.mana = m.c.mana = 400;
      const all = () => {
        for (const id of ['bless_stamina', 'bless_health']) queuePrayer(m, id);
        startPrayer(m);
        mate.x = m.x + 1;
        window.step(16.1);
      };
      all();
      out.bless = [
        +(mate.maxhp / max).toFixed(2),
        +(mate.hp / mate.maxhp).toFixed(2),
        +(maxSta(mate) / sta).toFixed(2),
      ];
      const left = mate.buffs.maxHealth.t;
      all();
      out.again = [
        +(mate.maxhp / max).toFixed(2),
        +(maxSta(mate) / sta).toFixed(2),
        mate.buffs.maxHealth.t >= left - 0.2,
      ];
      window.step(25.2);
      out.over = [mate.maxhp === max, maxSta(mate) === sta, +(mate.hp / mate.maxhp).toFixed(1)];
    }
    // Divine Shield: 1, 2 and 3 hits
    out.shield = [1, 8, 15].map(level => {
      const { mate } = go(level, ['divine_shield'], 8.1, (m, t) => (t.x = m.x + 1)),
        e = window.foe('zombie', 6, 6);
      let n = 0;
      for (; n < 9; n++) {
        const had = mate.hp;
        damage(mate, 20, e);
        if (mate.hp < had) break;
      }
      return n;
    });
    // a hit on the Nun breaks it for nothing
    {
      const { m } = go(1, ['restore_health'], 1),
        mana = m.mana;
      damage(m, 5, window.foe('zombie', 6, 6));
      ents = [];
      window.step(3);
      out.broken = [m.pray, m.mana >= mana, m.prayers.join()];
    }
    // the button: a prayer in hand and left click
    {
      const { m } = window.holy('nun');
      queuePrayer(m, 'restore_stamina');
      Object.assign(m, { hand: 'spell', spell: 'restore_stamina' });
      mouse.l = true;
      window.step(0.1);
      mouse.l = false;
      out.click = !!m.pray;
      m.x += 1;
      window.step(0.1);
      out.walked = !m.pray;
    }
    return out;
  });
  check(
    'prayers: 3 s or 8 s doubled for each more, 30 s at most; three in the queue',
    pray.times.join() === '3,6,8,16,30' && pray.queue[0] === 'true,true,true,false' && pray.queue[1] === 'restore_health,bless_breath', // prettier-ignore
    JSON.stringify(pray)
  );
  check(
    'prayers: health and stamina for everyone in the circle, and a companion walks into it',
    pray.restore.join() === 'true,0.85,0.85,0.6,,0' && pray.cost > 0 && pray.cost <= 40,
    JSON.stringify(pray)
  );
  check(
    'prayers: blessings last 25 s, refresh without stacking and leave nothing behind',
    pray.bless.join() === '1.15,0.5,1.2' && pray.again.join() === '1.15,1.2,true' && pray.over.join() === 'true,true,0.5', // prettier-ignore
    JSON.stringify(pray)
  );
  check(
    'prayers: Divine Shield takes 1, 2 and 3 hits; a hit on the Nun breaks the prayer and costs nothing',
    pray.shield.join() === '1,2,3' && pray.broken.join() === ',true,restore_health' && pray.click && pray.walked,
    JSON.stringify(pray)
  );
  check(
    'Divine Barrier: the party passes and enemies do not; no repairs, blasts and bosses hurt it, then a 20 s wait',
    wall.shots.join() === 'true,false' && wall.party && !wall.foe && wall.repair === 100 && wall.plain === 10 && wall.boss === 30 && wall.blast && wall.broken && wall.gone && wall.wait === 20 && /20s/.test(wall.cd) && /enemy/.test(wall.onFoe), // prettier-ignore
    JSON.stringify(wall)
  );

  const attack = await page.evaluate(() => {
    const out = {},
      tank = (dx, dy = 0, type = 'zombie') => Object.assign(window.foe(type, dx, dy), { hp: 5000, maxhp: 5000, stunT: 99 }), // prettier-ignore
      lost = e => 5000 - e.hp;
    const nun = level => {
      angels = [];
      const { m } = window.holy('nun', level);
      m.hand = 'spell';
      m.spellCd = {};
      return m;
    };
    const cast = (m, id, x, y, secs) => {
      m.spell = id;
      window.point(x, y);
      mouse.l = true;
      window.step(secs);
    };
    const up = () => {
      mouse.l = false;
      window.step(0.05);
    };
    let m = nun(1);
    out.levels = [1, 4, 5, 14, 15].map(l => (setMemberLevel(m, l), ['divine_smite', 'angel_summon', 'void_circle'].filter(id => spellKnown(m, id)).length)); // prettier-ignore
    // Smite: let go early costs nothing, held it lands once
    m = nun(1);
    let a = tank(4),
      b = tank(4, 3),
      mana = m.mana;
    cast(m, 'divine_smite', a.x, a.y, 1);
    up();
    out.early = [lost(a), Math.round(mana - m.mana)];
    cast(m, 'divine_smite', a.x, a.y, 1.6);
    out.smite = [lost(a) > 0, lost(b), !m.cast, mana - m.mana > 10];
    up();
    // Angel: walks out, sweeps once, shoves, and leaves
    m = nun(5);
    a = tank(6);
    mana = m.mana;
    cast(m, 'angel_summon', a.x, a.y, 0.05);
    up();
    const body = angels.length === 1 && !ents.includes(angels[0]) && !party.includes(angels[0]);
    const screen = ctx;
    for (const t of [0.3, 0.2, 0.3]) {
      window.step(t);
      for (const A of angels) drawAngel(A);
    }
    out.drawn = ctx === screen && angelSheet.width > 0;
    const first = lost(a);
    window.step(0.8);
    out.angel = [body, first > 0, lost(a) === first, a.x > m.x + 6, angels.length, spellCdLeft(m, 'angel_summon') > 10];
    // Void Circle: early is nothing, a hit stops it, wound up it dashes and kills
    m = nun(15);
    a = tank(2);
    b = tank(4, 0, 'troll');
    mana = m.mana;
    const from = m.x;
    cast(m, 'void_circle', m.x + 5, m.y, 1);
    up();
    out.short = [m.x === from, !m.voidDash, Math.round(mana - m.mana)];
    cast(m, 'void_circle', m.x + 5, m.y, 1);
    damage(m, 5, b);
    out.hit = [!m.cast, Math.round(mana - m.mana), !spellCdLeft(m, 'void_circle')];
    up();
    cast(m, 'void_circle', m.x + 5, m.y, 2.2);
    mouse.l = false;
    window.step(0.05);
    const hp = m.hp;
    damage(m, 50, b);
    const safe = m.hp === hp;
    window.step(1);
    out.dash = [safe, +(m.x - from).toFixed(1), a.hp <= 0, lost(b), spellCdLeft(m, 'void_circle') > 50];
    // Smite's picture: her hands call it, and it leaves a crater that fades
    m = nun(15);
    const paint = () => (drawSmiteGround(), drawWeapon(m, 0, 'front'), drawOffense());
    smiteScars.length = 0;
    cast(m, 'divine_smite', m.x + 3, m.y, 0.75);
    paint();
    out.seal = [smiteWound(m) > 0.4 && smiteWound(m) < 0.6, drawVoidHands(m, 'back')];
    window.step(1);
    mouse.l = false;
    paint();
    out.seal.push(smiteScars.length === 1, smiteWound(m) === null, smiteSwing(m) !== null);
    window.step(SMITE.scar + 0.2);
    paint();
    out.seal.push(!smiteScars.length, smiteSwing(m) === null);
    up();
    // its picture: both gloves round the sphere, and a dash leaves a trench that fades
    m = nun(15);
    const draw = () => (drawVoidGround(), drawWeapon(m, 0, 'front'), drawOffense());
    out.look = [!drawVoidHands(m, 'back')];
    cast(m, 'void_circle', m.x + 5, m.y, 1);
    draw();
    out.look.push(drawVoidHands(m, 'back'), voidWound(m) > 0.4 && voidWound(m) < 0.6, weaponLook(m) === null);
    window.step(1.2);
    mouse.l = false;
    voidScars.length = 0;
    for (let i = 0; i < 40; i++) (window.step(1 / 60), draw());
    const S = voidScars[0];
    out.look.push(voidScars.length === 1 && S.len > 6 && S.end > 0, voidWound(m) === null);
    window.step(VOID.scar + 1.2);
    draw();
    out.look.push(!voidScars.length);
    up();
    // a wall stops the dash
    m = nun(15);
    const wx = Math.floor(m.x) + 3,
      wy = Math.floor(m.y),
      was = map[wy * MW + wx];
    map[wy * MW + wx] = 1;
    startDash(m, m.x + 5, m.y);
    window.step(1);
    out.wall = m.x < wx;
    map[wy * MW + wx] = was;
    // a companion dashes for three, not for one, and going down drops a charge
    m = nun(15);
    tank(3);
    const one = voidWorth(m, 0);
    tank(4);
    tank(5);
    out.ai = [one, voidWorth(m, 0)];
    cast(m, 'divine_smite', m.x + 3, m.y, 0.5);
    endBlessings(m);
    out.down = !m.cast;
    up();
    return out;
  });
  const mana = await page.evaluate(() => {
    const { m, mate } = window.holy('nun', 1),
      mage = makeMember({ cid: 'mage', subclass: 'mage', gender: 'Male' }, true);
    Object.assign(mage, { x: m.x + 1, y: m.y, z: m.z, mana: 0 });
    party.push(mage);
    m.mana = 60;
    answerPrayer(m, mage, 'restore_mana');
    answerPrayer(m, m, 'restore_mana');
    answerPrayer(m, mate, 'restore_mana');
    const out = [spellKnown(m, 'restore_mana'), +(mage.mana / mage.c.mana).toFixed(2), m.mana, mate.mana];
    const top = mage.c.mana;
    answerPrayer(m, mage, 'bless_mana');
    answerPrayer(m, mage, 'bless_mana');
    out.push(+(maxMana(mage) / top).toFixed(2), mage.c.mana === top);
    mage.mana = maxMana(mage);
    endBlessings(mage);
    window.step(0.1);
    out.push(mage.mana === top, prayerTime(m, ['restore_mana']), prayerTime(m, ['bless_mana']));
    return out.join();
  });
  check('mana prayers: others get 35% back, never the Nun; +20% max does not stack or stay', mana === 'true,0.35,60,0,1.2,true,true,3,8', mana); // prettier-ignore
  check(
    'Nun offense: Smite at level 1, the Angel at 5, the Void Circle at 15',
    attack.levels.join() === '1,1,2,2,3',
    JSON.stringify(attack)
  );
  check(
    'Divine Smite: letting go early spends nothing; held, the beam hits what is under it',
    attack.early.join() === '0,0' && attack.smite.join() === 'true,0,true,true',
    JSON.stringify(attack)
  );
  check(
    'Angel Summon: no body, one sweep that shoves, then gone',
    attack.angel.join() === 'true,true,true,true,0,true' && attack.drawn,
    JSON.stringify(attack)
  );
  check(
    'Void Circle: short or interrupted costs nothing; the dash kills zombies, hurts bosses once and nothing hurts her',
    attack.short.join() === 'true,true,0' && attack.hit.join() === 'true,0,true' && attack.dash[0] && attack.dash[1] > 7 && attack.dash[2] && attack.dash[3] > 0 && attack.dash[4], // prettier-ignore
    JSON.stringify(attack)
  );
  check(
    'Divine Smite: her hand calls it down, and the crater fades',
    attack.seal.every(Boolean),
    JSON.stringify(attack)
  );
  check(
    'Void Circle is held in her hand, and its dash tears a trench that fades',
    attack.look.every(Boolean),
    JSON.stringify(attack)
  );
  check(
    'Nun offense: walls stop the dash, companions dash only for a crowd, going down drops the charge',
    attack.wall && attack.ai.join() === 'false,true' && attack.down,
    JSON.stringify(attack)
  );
};
