/** Class kits: the Crossbowman's crossbow, the Barbarian's rage and charge, the Musketeer's opening shot. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'class kits');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z };
    window.kitMember = (cid, subclass) => {
      const m = makeMember({ cid, subclass, gender: 'Female' }, false);
      Object.assign(m, at);
      party = [m];
      ctrl = m;
      ents = [];
      projs.length = 0;
      return m;
    };
    window.kitFoe = (type, dx, dy = 0) => {
      spawnEnemy(type, at.x + dx, at.y + dy, 1);
      const e = ents[ents.length - 1];
      return Object.assign(e, { x: at.x + dx, y: at.y + dy, z: at.z, aggro: true, blocking: false });
    };
    window.kitStep = (s, each) => {
      for (let t = 0; t < s; t += 1 / 60) {
        window.__game.update(1 / 60);
        if (each) each();
      }
    };
  });

  const knightSubs = await page.evaluate(() =>
    subclassOptions('knight')
      .map(o => o.id + ':' + o.name)
      .join(',')
  );
  check(
    knightSubs === 'knight:Galvanian Knight,bowman:Crossbowman',
    'party setup shows Crossbowman as the Knight alternate (' + knightSubs + ')'
  );

  const bow = await page.evaluate(() => {
    const m = window.kitMember('knight', 'bowman'),
      out = { kit: m.eq.weapon, name: m.c.name, dist: m.rts.dist, guard: canBlock(m) };
    m.loads = {};
    m.ai = true;
    m.rts.allowed.ranged = true;
    const a = window.kitFoe('troll', 4),
      hp = a.hp;
    window.kitStep(0.5);
    out.hit = hp - a.hp;
    out.left = m.reloads.crossbow;
    m.ai = false;
    ents = [];
    const left = () => m.reloads.crossbow || 0;
    m.ai = true;
    const spent = (s, set) => {
      m.reloads.crossbow = crossbowReload(m, IT.crossbow);
      Object.assign(m, { crouch: false, sprint: false, hand: 'weapon', stunT: 0, ai: true }, set);
      const was = left();
      updateWeapons(m, s);
      return +(was - left()).toFixed(3);
    };
    out.stand = spent(0.2, {});
    out.crouched = spent(0.2, { crouch: true });
    out.stowed = spent(0.2, { hand: 'offhand' });
    // a bolt goes through the plate of an armored zombie facing you, an arrow does not
    const z = window.kitFoe('zombie_armored', 3);
    z.face = Math.PI;
    const took = o => {
      const was = z.hp;
      damage(z, 50, { x: z.x - 40, y: z.y, vx: 0, src: m }, o);
      return was - z.hp;
    };
    out.arrow = took({});
    out.bolt = took({ heavy: true });
    ents = [];
    out.ladder = [1, 3, 5, 7, 9].map(t => IT[pickWeapon('knight', t)].shape).join();
    out.smith = betterWeapon('crossbow');
    return out;
  });
  check(
    bow.kit === 'crossbow' && bow.name === 'Crossbowman' && bow.dist === 'mid' && !bow.guard,
    'the Crossbowman starts with a crossbow and stands back (right-click aims, not blocks) ' + JSON.stringify(bow)
  );
  check(bow.hit === 46 && bow.left > 1.5, 'a companion Crossbowman shoots a full bolt, then spans the crossbow again');
  check(
    bow.stand === 0.2 && bow.crouched === 0.25 && bow.stowed === 0,
    'AI crossbow span goes on while held, faster crouched, and not while it is put away'
  );
  check(bow.arrow === 15 && bow.bolt === 50, 'bolts punch through zombie plate');
  check(
    bow.ladder === 'crossbow,crossbow,crossbow,crossbow,crossbow' && bow.smith === 'knight_steel_crossbow',
    'loot and the smith keep a Crossbowman on the crossbow ladder'
  );

  const barb = await page.evaluate(() => {
    const m = window.kitMember('barbarian', 'barbarian'),
      out = {};
    m.face = 0;
    const crowd = [1.2, 2, 2.8, 3.6].map((d, i) => window.kitFoe('zombie', d, i % 2 ? 0.2 : -0.2)),
      hp = crowd.map(e => e.hp),
      x = m.x;
    useClassAbility(m, 'shoulderCharge');
    for (let i = 0; i < 30; i++) updateClassAbility(m, 1 / 60);
    out.hit = crowd.filter((e, i) => e.hp < hp[i] && e.st === 'stun').length;
    out.ran = +(m.x - x).toFixed(1);
    m.x = x;
    ents = [];
    const troll = window.kitFoe('troll', 2),
      behind = window.kitFoe('zombie', 3.4);
    const bhp = behind.hp;
    m.abilityCd = {};
    useClassAbility(m, 'shoulderCharge');
    for (let i = 0; i < 30; i++) updateClassAbility(m, 1 / 60);
    out.stopped = troll.st === 'stun' && behind.hp === bhp && !m.dash;
    m.x = x;
    // a companion charges a lane of zombies, but not a lone one
    m.ai = true;
    ents = [];
    window.kitFoe('zombie', 2);
    out.lone = chargeLane(m);
    window.kitFoe('zombie', 2.8);
    window.kitFoe('zombie', 3.6);
    out.lane = chargeLane(m);
    m.ai = false;
    ents = [];
    const speed = attackSpeedOf(m);
    for (let i = 0; i < 7; i++) {
      const e = window.kitFoe('goblin', 2);
      damage(e, 9999, m);
    }
    out.rage = rageOf(m);
    out.faster = attackSpeedOf(m) > speed;
    m.dash = null;
    for (let i = 0; i < 61 * RAGE.time; i++) updateClassAbility(m, 1 / 60);
    out.after = rageOf(m);
    const k = window.kitMember('engineer', 'carpenter');
    damage(window.kitFoe('goblin', 2), 9999, k);
    out.others = rageOf(k);
    return out;
  });
  check(barb.hit === 4 && barb.ran > 3.5, 'Shoulder Charge runs through a crowd ' + JSON.stringify(barb));
  check(barb.stopped, 'a troll still stops the charge');
  check(barb.lone === null && Math.abs(barb.lane) < 0.3, 'companions charge a lane of zombies, not a single one');
  check(
    barb.rage === 5 && barb.faster && barb.after === 0 && barb.others === 0,
    'kills build rage up to five, it fades, and only the Barbarian has it'
  );

  const gun = await page.evaluate(() => {
    const m = window.kitMember('ranger', 'musketeer');
    m.ai = true;
    m.face = 0;
    const a = window.kitFoe('troll', 4),
      b = window.kitFoe('troll', 6),
      hp = a.hp,
      lost = [];
    const shoot = () => {
      const was = [a.hp, b.hp];
      m.reloads = {};
      m.bayonetFixed = false;
      m.bayonetAction = null;
      startSwing(m, 'thrust');
      for (let i = 0; i < 30 && projs.length; i++) {
        Object.assign(a, { x: m.x + 4, y: m.y });
        Object.assign(b, { x: m.x + 6, y: m.y });
        m.face = 0;
        window.__game.update(1 / 60);
      }
      lost.push([was[0] - a.hp, was[1] - b.hp]);
    };
    shoot();
    shoot();
    return { lost, hp };
  });
  check(
    JSON.stringify(gun.lost) === '[[175,100],[100,100]]',
    'the first ball at an unhurt enemy hits 75% harder, later and pierced ones as before ' + JSON.stringify(gun)
  );
  const swaps = await page.evaluate(() => {
    const fight = (type, dx, orders = {}) => {
      const lead = window.kitMember('knight');
      const m = makeMember({ cid: 'ranger', subclass: 'musketeer', gender: 'Female' }, true);
      Object.assign(m, { x: lead.x, y: lead.y + 1, z: lead.z, ai: true });
      Object.assign(m.rts.allowed, orders);
      party.push(m);
      const e = window.kitFoe(type, dx, 1);
      e.hp = e.maxhp = 1e6;
      const log = [];
      let shots = 0,
        stabs = 0,
        fired = m.firedAt,
        atk = null;
      window.kitStep(24, () => {
        lead.hp = lead.maxhp;
        m.hp = m.maxhp;
        if (m.firedAt !== fired) {
          fired = m.firedAt;
          shots++;
          log.push('shot');
        }
        if (m.atk && m.atk !== atk && m.atk.bayonet) {
          stabs++;
          if (log[log.length - 1] !== 'blade') log.push('blade');
        }
        atk = m.atk;
      });
      return { log: log.join(' '), shots, stabs };
    };
    return {
      near: fight('troll', 2.5),
      away: fight('troll', 5.5),
      noBlade: fight('troll', 2.5, { melee: false }),
      noShot: fight('troll', 2.5, { ranged: false }),
    };
  });
  const rounds = /^shot blade shot blade shot blade/;
  check(
    rounds.test(swaps.near.log) && rounds.test(swaps.away.log),
    'a companion musketeer goes back and forth between shot and bayonet ' + JSON.stringify(swaps)
  );
  check(!swaps.noBlade.stabs && swaps.noBlade.shots > 2, 'with melee off it only shoots');
  check(!swaps.noShot.shots && swaps.noShot.stabs > 5, 'with ranged off it only uses the bayonet');
  const orders = await page.evaluate(() => {
    const saved = (dist, melee) => {
      const d = JSON.parse(
        JSON.stringify(pickKeys(makeMember({ cid: 'ranger', subclass: 'musketeer' }, true), MEMBER_SAVED))
      );
      d.rts.dist = dist;
      d.rts.allowed.melee = melee;
      return restoreMember(d).rts;
    };
    return [saved('far', false), saved('mid', false)].map(r => r.dist + r.allowed.melee);
  });
  check(orders.join() === 'midtrue,midfalse', 'old musketeer saves get the new orders, chosen ones stay ' + orders);
  // Quick Nock: any arrow that hits readies the next one at once, whatever the bow's reload
  const nock = await page.evaluate(() => {
    const m = window.kitMember('ranger', 'ranger'),
      out = {};
    window.WT_DEV.setLevel(5);
    m.face = 0;
    const arrow = (draw, hits) => {
      ents = [];
      projs.length = 0;
      const e = window.kitFoe('troll', hits ? 3 : -3);
      Object.assign(m, { reloads: {}, quickNockT: draw === null ? 1 : 0, bowDraw: draw, sta: maxSta(m), face: 0 });
      startSwing(m, 'thrust');
      for (let i = 0; i < 12; i++) {
        Object.assign(e, { x: m.x + (hits ? 3 : -3), y: m.y });
        m.face = 0;
        window.__game.update(1 / 60);
      }
      const fired = projs.length;
      startSwing(m, 'thrust');
      return projs.length - fired;
    };
    const dice = rnd;
    rnd = () => 0.5;
    out.tap = arrow(0.05, true);
    out.full = arrow(1.2, true);
    out.instant = arrow(null, true);
    out.miss = arrow(1.2, false);
    rnd = dice;
    return out;
  });
  check(
    nock.tap === 1 && nock.full === 1 && nock.instant === 1 && nock.miss === 0,
    'Quick Nock: every arrow that hits readies the next at once, a miss does not ' + JSON.stringify(nock)
  );
  // Holy brand: Smite marks the living, and hitting a marked enemy heals within its limits
  const holy = await page.evaluate(() => {
    const m = window.kitMember('cleric', 'cleric'),
      ally = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, false),
      out = {};
    Object.assign(ally, { x: m.x, y: m.y + 1, z: m.z });
    party.push(ally);
    const smite = type => {
      ents = [];
      const e = window.kitFoe(type, 3);
      withMastery(m, 'smite', () => spellHit(e, SP.smite, 'clerical', { x: m.x, y: m.y, src: m }));
      return e;
    };
    out.undead = !!smite('skeleton').brand;
    const e = smite('troll');
    e.hp = e.maxhp = 1e6;
    out.living = !!e.brand;
    ally.hp = m.hp = 20;
    const hit = who => {
      const was = who.hp;
      damage(e, 5, who);
      return +(who.hp - was).toFixed(2);
    };
    out.first = hit(ally);
    out.tooSoon = hit(ally);
    out.other = hit(m);
    time += 0.7;
    out.later = hit(ally);
    e.lastBy = ally;
    time += 0.7;
    const was = ally.hp;
    damage(e, 3, e, { by: ally });
    out.burning = ally.hp - was;
    for (let i = 0; i < 40; i++) {
      time += 0.7;
      hit(ally);
    }
    out.total = +(ally.hp + m.hp - 40).toFixed(2);
    const f = smite('troll');
    for (let i = 0; i < 61 * SP.smite.brandTime; i++) tickMarks(1 / 60);
    out.gone = !f.brand;
    return out;
  });
  check(
    !holy.undead && holy.living && holy.first === 1.5 && holy.tooSoon === 0 && holy.other === 1.5 && holy.later === 1.5,
    'Holy brand: hitting a smitten living enemy heals, each member at most every 0.6 s ' + JSON.stringify(holy)
  );
  check(
    holy.burning === 0 && holy.total === 9 && holy.gone,
    'a brand gives brandPool (9) health in all, none for burning, and ends'
  );
  // a side niche used to be dug behind a cut-off room corner now and then (depth 4)
  const niches = await page.evaluate(() => {
    window.WT_DEV.load('floor-1', { seed: 2 });
    window.__game.paused = true;
    let sealed = 0,
      dug = 0;
    for (let n = 0; n < 40; n++) {
      depth = 4;
      delve.seed = n + 1; // a run repeats its floors, and a few runs have no niche on this one
      enterFloor();
      for (const r of dungeonRooms)
        if (r.alcove) {
          dug++;
          const [x, y] = r.alcove;
          if (![x, x + 1, x + 2].some(cx => map[(y + 2) * MW + cx] === 3)) sealed++;
        }
    }
    return { sealed, dug };
  });
  check(niches.dug > 0 && !niches.sealed, 'dungeon niches always open into their room ' + JSON.stringify(niches));

  const engPaths = await page.evaluate(() => {
    window.WT_DEV.freeze(false);
    const out = {};
    for (const sub of ['engineer', 'glyph_engineer', 'carpenter']) {
      const m = window.kitMember('engineer', sub);
      out[sub] = { abilities: classAbilities(m).join(), weapon: m.eq.weapon, name: m.c.name };
    }
    const base = window.kitMember('engineer', 'engineer');
    useClassAbility(base, 'swivelGun');
    const sleeper = window.kitFoe('troll', 5);
    sleeper.aggro = true;
    const full = sleeper.hp;
    keys[KB.interact] = false;
    window.kitStep(2);
    out.manualIdle = sleeper.hp === full;
    return out;
  });
  check(
    engPaths.engineer.abilities === 'swivelGun' &&
      engPaths.glyph_engineer.abilities === 'glyphTurret' &&
      engPaths.carpenter.abilities === 'quickBarricade,throwingAxe',
    'engineer subclasses have distinct abilities ' + JSON.stringify(engPaths)
  );
  check(engPaths.manualIdle, 'the swivel gun does not fire without manning ' + JSON.stringify(engPaths));

  await page.close();
};
