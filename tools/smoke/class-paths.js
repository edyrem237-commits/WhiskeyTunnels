/** The paths of the Mage, Cleric, Dark Priest, Barbarian, Engineer and Bard: every skill, the ability key, bosses, co-op. */
module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  watch(page, 'class paths');
  await page.goto(base + 'index.html?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && window.__game && ctrl, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    /** A fresh level 20 member alone in the gym, with these path skills and nothing else. */
    window.T = (cls, ids = [], subclass) => {
      WT_DEV.load('gym', { cls, level: 20, seed: 3 });
      window.__game.paused = true;
      skillsOpen = false;
      ents.length = 0;
      party.splice(0, party.length, ctrl);
      if (subclass) ctrl.subclass = subclass;
      for (const id of ids) pathSkillUnlock(ctrl, 'x.' + id);
      ctrl.mana = ctrl.c.mana;
      mouse.wx = ctrl.x + 3;
      mouse.wy = ctrl.y;
      return ctrl;
    };
    window.foe = (dx = 1.2, dy = 0, type = 'zombie') => {
      spawnEnemy(type, ctrl.x + dx, ctrl.y + dy);
      const e = ents[ents.length - 1];
      e.maxhp = e.hp = 5000;
      e.aggro = true;
      return e;
    };
    window.hurt = (e, dmg, src, o) => {
      const was = e.hp;
      damage(e, dmg, src, { kb: 0, ...o });
      return was - e.hp;
    };
    window.step = (secs, fn = () => {}) => {
      for (let t = 0; t < secs; t += 0.05) {
        time += 0.05;
        fn(0.05);
      }
    };
    /** a hit with a path skill against the same hit without */
    window.ratio = (a, b) => +(a / b).toFixed(2);
  });
  const run = async (name, fn, ok) => {
    let got;
    try {
      got = await page.evaluate(fn);
    } catch (e) {
      got = String(e).slice(0, 300);
    }
    check(ok(got), name + ' ' + JSON.stringify(got));
  };
  const all = r => typeof r === 'object' && Object.values(r).every(Boolean);

  await run(
    'every class has three paths of three, at levels 3, 10 and 18, ending in an ability',
    () =>
      CLASS_IDS.filter(c => !['knight', 'ranger'].includes(c)).every(cid => {
        const tree = classSkillTree(cid),
          skills = tree.nodes.filter(n => !n.free),
          per = LV.paths[cid].map(p => skills.filter(n => n.key.startsWith(p.id + '.')));
        return (
          skills.length === 9 &&
          per.every(
            s =>
              s.map(n => n.level).join() === '3,10,18' &&
              PATH_ABILITIES[s[2].key.split('.')[1]] &&
              s.every(n => PSK()[n.key.split('.')[1]] && SKILL_ICON_LINES[n.icon])
          )
        );
      }) && Object.keys(PATH_ABILITIES).every(id => PATH_USE[id] && PSK()[id].cooldown > 0),
    r => r === true
  );
  await run(
    'points buy path skills in order, a level-down takes them back and a companion spends all of theirs',
    () => {
      const m = T('mage'),
        tree = classSkillTree('mage'),
        node = id => tree.nodes.find(n => n.id === id);
      const early = buyTreeNode(m, tree, node(12)),
        bought = [10, 11, 12].every(id => spendPoint(m, 'skill', id)),
        cap = pathCapstone(m);
      setMemberLevel(m, 1);
      const gone = !pathCapstone(m) && !Object.keys(m.pathSk || {}).length;
      const c = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Female' }, true);
      setMemberLevel(c, 20);
      return {
        inOrder: !early && bought,
        cap: cap === 'prismaticCast',
        gone,
        companion: c.pathPts === 0 && c.points === 0 && Object.keys(c.pathSk).length === 8,
      };
    },
    all
  );

  // ---------- Mage ----------
  await run(
    'Elementalist: a second element hits harder, pays mana, and a Prismatic Cast makes every hit a combo',
    () => {
      const m = T('mage', ['mixedElements', 'returningFlow', 'prismaticCast']),
        e = foe();
      const hit = c => hurt(e, 100, { x: 0, y: 0, src: m }, { col: ELCOL[c] });
      const plain = hit('fire');
      time += 1;
      const same = hit('fire');
      time += 1;
      m.mana = 10;
      const combo = hit('water'),
        mana = m.mana;
      time += 1;
      m.abilityCd = {};
      triggerPathAbility(m);
      const ready = m.prismReady > time;
      payMana(m, 1);
      const every = hit('water');
      return {
        same: same === plain,
        combo: ratio(combo, plain) === 1.25,
        mana: mana === 14,
        ready,
        spent: !(m.prismReady > time),
        every: ratio(every, plain) === 1.25,
      };
    },
    all
  );
  await run(
    'Battlemage: mana pays for a block with a spell in hand, spells recharge faster up close, Force Pulse shoves',
    () => {
      const m = T('mage', ['spellGuard', 'closeCasting', 'forcePulse']);
      m.hand = 'spell';
      const may = canBlock(m),
        e = foe(1);
      m.blocking = true;
      m.blockDir = 'over';
      m.sta = 50;
      meleeHit(e, m, 10, 'over');
      const paid = m.mana < m.c.mana && m.sta > 49;
      m.blocking = false;
      m.spellCd = { fire_bolt: 1 };
      tickBuffs(m, 0.5);
      const near = m.spellCd.fire_bolt;
      e.x += 9;
      m.spellCd.fire_bolt = 1;
      tickBuffs(m, 0.5);
      const far = m.spellCd.fire_bolt;
      e.x = m.x + 1.5;
      e.kx = 0;
      e.stunT = 0;
      const hp = e.hp;
      triggerPathAbility(m);
      return {
        may,
        paid,
        fast: near < far,
        shoved: e.kx > 5,
        hurt: e.hp < hp,
        stunned: e.stunT > 0,
        rests: m.abilityCd.forcePulse > 10,
      };
    },
    all
  );
  await run(
    'Sage: standing still reaches farther, slows and walls last, a Slow Field slows whoever is in it',
    () => {
      const m = T('mage', ['stillFocus', 'lastingHold', 'slowField']);
      const range = () => withMastery(m, 'fire_bolt', () => SP.fire_bolt.speed);
      const moving = range();
      step(1, dt => updatePaths(m, dt));
      const still = range(),
        wall = withMastery(m, 'firewall', () => SP.firewall.duration) / SP.firewall.duration,
        slow = withMastery(m, 'freeze', () => SP.freeze.slowTime) / SP.freeze.slowTime,
        ice = withMastery(m, 'freeze', () => SP.freeze.freeze) === SP.freeze.freeze;
      const e = foe(3);
      triggerPathAbility(m);
      updateSpellWorld(0.05);
      return { range: ratio(still, moving) === 1.25, wall: wall === 1.5, slow: slow === 1.5, ice, field: e.slowT > 0, one: spellZones.length === 1 }; // prettier-ignore
    },
    all
  );

  // ---------- Cleric ----------
  await run(
    'Mender: spare healing shields, heals jump on, and someone down is lifted from afar',
    () => {
      const m = T('cleric', ['overflowingGrace', 'leapingLight', 'distantRevival']);
      const mk = x => {
        const p = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
        Object.assign(p, { x: m.x + x, y: m.y, z: m.z });
        party.push(p);
        return p;
      };
      const a = mk(1),
        b = mk(2);
      spareHeal(m, a, 1000);
      const shield = shieldOf(a) / a.maxhp;
      a.hp = a.maxhp - 40;
      b.hp = b.maxhp - 40;
      const was = b.hp;
      supportAllies([a], { heal: 20, name: 'x' }, m);
      const jumped = +(b.hp - was).toFixed(1);
      b.x = m.x + 7;
      memberDown(b);
      const down = downed.length === 1;
      triggerPathAbility(m);
      return { shield: Math.abs(shield - 0.2) < 0.01, jumped: jumped === 7, down, up: downed.length === 0 && b.hp > 0 };
    },
    all
  );
  await run(
    'Exorcist: Smite marks the undead, Turn Undead (still on Q) leaves holy ground, the beam runs through a line',
    () => {
      const m = T('cleric', ['judgement', 'consecration', 'judgementBeam']),
        e = foe(2),
        far = foe(5);
      const before = hurt(e, 100, { x: 0, y: 0 });
      spellHit(e, SP.smite, 'clerical', { x: m.x, y: m.y, src: m });
      const marked = hurt(e, 100, { x: 0, y: 0, src: m }) / hurt(e, 100, { x: 0, y: 0 });
      triggerAbility(m);
      const holy = spellZones.length === 1 && spellZones[0].s.undeadOnly;
      const hp = [e.hp, far.hp];
      triggerPathAbility(m);
      return { before: before > 0, marked: marked > 1.15, holy, line: e.hp < hp[0] - 50 && far.hp < hp[1] - 50 };
    },
    all
  );
  await run(
    'Guardian: the healed take less, their attackers are shoved, and a sanctuary shields',
    () => {
      const m = T('cleric', ['shelter', 'rebuke', 'sanctuary']),
        e = foe(1);
      m.hp = m.maxhp = 5000;
      const plain = hurt(m, 200, e);
      healXp(m, 1, m);
      e.kx = 0;
      const sheltered = hurt(m, 200, e),
        shoved = e.kx > 3;
      time += 9;
      triggerPathAbility(m);
      const zone = hurt(m, 200, e);
      m.hp -= 100;
      const was = m.hp;
      updateSpellWorld(0.05);
      return { less: sheltered < plain, shoved, zone: ratio(zone, plain) < 0.7, heals: m.hp > was };
    },
    all
  );

  // ---------- Dark Priest ----------
  await run(
    'Plague: dark glyphs infect and slow, the dead pass it on, an outbreak bursts',
    () => {
      const m = T('darkpriest', ['contagion', 'wasting', 'outbreak']),
        e = foe(2),
        near = foe(3.5, 0.5),
        out = foe(3.5, -1.5);
      castDark(m, e.x, e.y, 1, 0.5);
      const sick = !!e.plague && e.slowT > 0 && !near.plague;
      const hp = e.hp;
      tickPathWorld(0.6);
      const ticks = e.hp < hp;
      e.hp = 1;
      hurt(e, 50, m);
      const spread = !!near.plague;
      out.plague = null;
      const was = [near.hp, out.hp];
      triggerPathAbility(m);
      return { sick, ticks, spread, burst: near.hp < was[0], caught: out.hp < was[1] && !!out.plague };
    },
    all
  );
  await run(
    'Siphon: spare health becomes ink, the drain lingers, a harvest feeds',
    () => {
      const m = T('darkpriest', ['inkblood', 'lingeringDrain', 'harvest']),
        e = foe(2);
      m.ink = 0;
      castDark(m, e.x, e.y, 1, 0.5);
      const ink = m.ink > 0;
      m.hp = 20;
      const hp = e.hp;
      step(1.2, dt => tickPathWorld(dt));
      const leaks = e.hp < hp && m.hp > 20;
      const was = m.hp;
      triggerPathAbility(m);
      return { ink, leaks, harvest: m.hp > was };
    },
    all
  );
  await run(
    'Scribe: an undrawn page stamps a glyph, a fourth trap stays, and all go off at once',
    () => {
      const m = T('darkpriest', ['quickScript', 'sparePage', 'closingWord']),
        e = foe(3);
      m.ink = m.c.ink;
      openBook();
      Object.assign(book, { x: e.x, y: e.y });
      const hp = e.hp,
        stamped = closeBook(true) && e.hp < hp;
      for (let i = 0; i < 6; i++) setTrap(m, { el: 'dark', x: e.x + i * 0.1, y: e.y, scale: 1, scale2: 0, drain: 0 });
      const set = traps.length,
        was = e.hp;
      triggerPathAbility(m);
      return { stamped, set: set === GL.trap.max + 1, gone: traps.length === 0, hurt: e.hp < was };
    },
    all
  );

  // ---------- Barbarian ----------
  await run(
    'Berserker: hits in a row grow, Rage cuts both ways, a Death Blow finishes the weak',
    () => {
      const m = T('barbarian', ['relentless', 'recklessRage', 'deathBlow']),
        e = foe(1.2);
      m.hp = m.maxhp = 5000;
      const first = hurt(e, 200, m);
      for (let i = 0; i < 7; i++) hurt(e, 1, m);
      const seventh = hurt(e, 200, m);
      const calm = hurt(m, 200, e);
      Object.assign(m, { rage: 1, rageT: 6 });
      const raging = hurt(e, 200, m),
        taken = hurt(m, 200, e);
      e.hp = e.maxhp * 0.29;
      triggerPathAbility(m);
      return {
        grows: ratio(seventh, first) === 1.24,
        rage: raging > seventh * 1.1,
        taken: taken > calm,
        dead: e.hp <= 0,
      };
    },
    all
  );
  await run(
    'Warbreaker: the charge knocks down for longer, kills stagger the crowd, a stomp stuns',
    () => {
      const m = T('barbarian', ['bowlOver', 'shockingKill', 'groundStomp']),
        e = foe(0.6);
      m.dash = { t: 0.3, x: 1, y: 0, sp: 1, hit: new Set() };
      updateDash(m, 0.05);
      const floored = +e.stunT.toFixed(1) === 1.5;
      m.dash = null;
      const a = foe(0, 2),
        b = foe(1, 2);
      a.hp = 1;
      hurt(a, 50, m);
      const staggered = b.stunT > 0,
        c = foe(-2);
      triggerPathAbility(m);
      return { floored, staggered, stomped: c.stunT > 0 && c.hp < 5000 };
    },
    all
  );
  await run(
    'Juggernaut: no stagger in Rage, foes close by hit weaker, a roar braces everyone',
    () => {
      const m = T('barbarian', ['unstoppable', 'dreadPresence', 'rallyingRoar']),
        e = foe(1),
        far = foe(6);
      m.hp = m.maxhp = 5000;
      m.stunT = 1;
      updatePaths(m, 0.05);
      const calm = m.stunT > 0;
      Object.assign(m, { rage: 1, rageT: 6 });
      updatePaths(m, 0.05);
      const steady = m.stunT === 0,
        near = hurt(m, 200, e),
        away = hurt(m, 200, far);
      m.sta = 0;
      triggerPathAbility(m);
      return {
        calm,
        steady,
        weaker: near < away,
        ward: buffVal(m, 'ward') > 0,
        sta: m.sta > 0,
        rage: rageOf(m) === RAGE.max,
      };
    },
    all
  );

  // ---------- Engineer, Carpenter, Glyph Engineer ----------
  await run(
    'Gunner: guns fire faster near you, take your target and hurt it more; a barrage works for all three engineers',
    () => {
      const out = {};
      for (const sub of ['engineer', 'glyph_engineer', 'carpenter']) {
        const m = T('engineer', ['oiledGears', 'spotter', 'barrage'], sub),
          near = foe(3),
          mine = foe(5, 1);
        hurt(mine, 1, m);
        if (sub === 'carpenter') {
          m.abilityCd.throwingAxe = 2;
          updatePaths(m, 1);
          out.axe = m.abilityCd.throwingAxe < 2;
          const was = projs.length;
          triggerPathAbility(m);
          out.volley = projs.length - was === PSK().barrage.shots;
          continue;
        }
        useClassAbility(m, sub === 'engineer' ? 'swivelGun' : 'glyphTurret');
        const f = fieldPieceOf(m);
        out[sub + ' rate'] = pathGunRate(f) === 1.25;
        out[sub + ' target'] = turretTarget(f) === mine && near.hp > 0;
        const left = f.field.left;
        triggerPathAbility(m);
        out[sub + ' barrage'] = pathGunRate(f) === 2.75;
        f.cd = 0;
        updateFieldGun(f, 0.05);
        out[sub + ' free'] = f.field.left === left;
        out[sub + ' harder'] =
          hurt(mine, 100, { x: 0, y: 0, src: m }, { fortShot: true }) > hurt(near, 100, { x: 0, y: 0, src: m }, { fortShot: true }); // prettier-ignore
      }
      return out;
    },
    all
  );
  await run(
    'Fortifier: builds take less, foes that strike them bleed, Hold Fast keeps them whole',
    () => {
      const m = T('engineer', ['reinforced', 'spikedWalls', 'holdFast'], 'carpenter'),
        e = foe(2);
      setBarricade(m);
      const f = forts.find(f => f.by === m),
        hp = f.hp;
      fortHit(f, 20);
      const less = hp - f.hp === 15,
        was = e.hp;
      pathFortStruck(f, e);
      const bled = e.hp < was;
      triggerPathAbility(m);
      const safe = f.hp;
      fortHit(f, 50);
      return { less, bled, held: f.hp === safe };
    },
    all
  );
  await run(
    'Tinkerer: field pieces mend, builds give stamina, a shock trap stuns',
    () => {
      const m = T('engineer', ['quickHands', 'workshop', 'shockTrap']);
      useClassAbility(m, 'swivelGun');
      const f = fieldPieceOf(m);
      f.hp = 10;
      m.sta = 0;
      updatePaths(m, 1);
      const mends = f.hp > 10,
        sta = m.sta > 0,
        e = foe(1.2);
      triggerPathAbility(m);
      const set = shockTraps.length === 1;
      step(1, updateShockTraps);
      return { mends, sta, set, sprung: shockTraps.length === 0 && e.stunT > 0 && e.hp < 5000 };
    },
    all
  );

  // ---------- Bard ----------
  await run(
    'Warsong: music and a beat add damage, a crescendo blasts',
    () => {
      const m = T('bard', ['battleHymn', 'drivingBeat', 'crescendo']),
        e = foe(1.5);
      const plain = hurt(e, 200, m);
      giveTune(m, 'song', 'lute', 9, m);
      const sung = hurt(e, 200, m);
      pathAccent(m, true);
      const driven = hurt(e, 200, m);
      const hp = e.hp;
      triggerPathAbility(m);
      return { sung: ratio(sung, plain) === 1.06, driven: ratio(driven, sung) === 1.1, blast: e.hp < hp && e.kx > 0 };
    },
    all
  );
  await run(
    'Lullaby: accents slow, music weakens foes, sleepers wake when hurt',
    () => {
      const m = T('bard', ['draggingBeat', 'dirge', 'sleepSong']),
        e = foe(1.5);
      m.hp = m.maxhp = 5000;
      pathAccent(m, false);
      const slow = e.slowT > 0,
        quiet = hurt(m, 200, e);
      giveTune(m, 'song', 'trumpet', 9, m);
      const cowed = hurt(m, 200, e);
      triggerPathAbility(m);
      const asleep = e.sleepT > 3 && e.stunT > 3;
      hurt(e, 5, m);
      return { slow, cowed: cowed < quiet, asleep, woke: !(e.sleepT > 0) && !(e.stunT > 0) };
    },
    all
  );
  await run(
    'Troubadour: full speed while playing, the old song lingers, an encore reaches everyone',
    () => {
      const m = T('bard', ['lightFeet', 'fadingNote', 'grandEncore']);
      Object.assign(m, { instrument: 'lute', hand: 'instrument', playing: { id: 'lute', t: 0 } });
      const walk = playingWalk(m);
      m.playing = null;
      giveTune(m, 'song', 'lute', 20, m);
      giveTune(m, 'song', 'trumpet', 20, m);
      const both = tuneOf(m, 'guard') > 0 && tuneOf(m, 'reach') > 0;
      const p = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
      Object.assign(p, { x: m.x + 25, y: m.y });
      party.push(p);
      m.lastSong = 'protoguitar';
      triggerPathAbility(m);
      return { walk: walk >= 1, both, encore: tuneOf(p, 'power') > 0 };
    },
    all
  );

  // ---------- rules ----------
  await run(
    'a boss is never stunned, put to sleep, shoved or finished off, and nobody is held twice in a row',
    () => {
      const m = T('barbarian', ['groundStomp', 'deathBlow', 'shockingKill']),
        boss = foe(1.2);
      boss.boss = true;
      boss.hp = boss.maxhp * 0.05;
      const held = holdFoe(boss, 4);
      shoveFoe(boss, m, 20);
      const still = !boss.kx;
      m.pathPick = 'deathBlow';
      triggerPathAbility(m);
      const alive = boss.hp > 0,
        e = foe(2),
        once = holdFoe(e, 1);
      time += 2;
      return { held: !held, still, alive, stun: !(boss.stunT > 0), once, again: !holdFoe(e, 1) };
    },
    all
  );
  await run(
    'a companion uses their path ability by themselves',
    () => {
      const m = T('barbarian', ['groundStomp']);
      m.ai = true;
      for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) foe(x, y); // prettier-ignore
      m.pathThink = 0;
      aiPathAbility(m);
      const used = m.abilityCd.groundStomp > 0;
      m.ai = false;
      return { used };
    },
    all
  );

  // ---------- keys, controller, co-op ----------
  await page.evaluate(() => T('barbarian', ['groundStomp']) && foe(1));
  await page.keyboard.press('y');
  check(await page.evaluate(() => ctrl.abilityCd.groundStomp > 0), 'the path key uses it');
  check(
    await page.evaluate(() => {
      const keys = Object.entries(KB_DEFAULT).filter(([a]) => !KB_CONTEXT[a]);
      return keys.filter(([, k]) => k === KB_DEFAULT.pathAbility).length === 1;
    }),
    'nothing else sits on the path key'
  );
  await run(
    'a controller walks, attacks and uses the path ability, and picks on the levels screen',
    () => {
      T('barbarian', ['groundStomp']);
      const pad = {
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
      const tap = i => {
        pad.buttons[i].pressed = true;
        updateGamepad(0.02);
        pad.buttons[i].pressed = false;
        updateGamepad(0.02);
      };
      tap(3);
      const used = ctrl.abilityCd.groundStomp > 0;
      pad.axes = [1, 0, 0, 0];
      updateGamepad(0.02);
      const walks = !!inputDir();
      pad.axes = [0, 0, 0, 0];
      pad.buttons[7].pressed = true;
      updateGamepad(0.02);
      const fires = mouse.l;
      pad.buttons[7].pressed = false;
      updateGamepad(0.02);
      const lets = !mouse.l && !inputDir();
      tap(12);
      const open = skillsOpen,
        was = skillsTarget(skillLayout()).id;
      tap(13);
      const moved = skillsTarget(skillLayout()).id !== was;
      ctrl.points = 1;
      tap(0);
      const took = ctrl.points === 0;
      tap(1);
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] });
      updateGamepad(0.02);
      return { used, walks, fires, lets, open, moved, took, closed: !skillsOpen };
    },
    all
  );
  await run(
    'co-op: the host decides, a snapshot shows guests zones, traps, marks, cooldowns and points, and a guest’s point is spent by the host',
    () => {
      const m = T('mage', ['slowField']),
        e = foe(2),
        sent = [];
      Object.assign(MP, { running: true, role: 'host', transport: { send: (to, msg) => sent.push(msg), broadcast() {}, close() {} } }); // prettier-ignore
      triggerPathAbility(m);
      e.judgeT = 3;
      shockTraps.push({ x: m.x, y: m.y, by: m, armT: 0, t: 9 });
      const snap = JSON.parse(JSON.stringify(packPaths()));
      const again = packPaths();
      // the host spends for a guest, with the usual checks
      MP.slotOfPeer.set('g', 0);
      setMemberLevel(m, 1);
      setMemberLevel(m, 3);
      mpSpend('g', { kind: 'skill', id: 12 });
      const refused = !pathHas(m, 'prismaticCast');
      mpSpend('g', { kind: 'skill', id: 10 });
      const bought = pathHas(m, 'mixedElements') && m.pathPts === 0;
      MP.slotOfPeer.delete('g');
      // and now as a guest
      MP.role = 'guest';
      spellZones = [];
      shockTraps = [];
      fx.length = 0;
      Object.assign(e, { judgeT: 0, pathMark: 0 });
      applyPaths(snap);
      const seen = spellZones.length === 1 && shockTraps.length === 1 && e.pathMark === 1 && fx.length > 0;
      const cd = m.abilityCd.slowField > 0 && m.level === 20;
      m.abilityCd.slowField = 0;
      const zones = spellZones.length,
        did = triggerPathAbility(m);
      spendPoint(m, 'perk', 'kindling');
      const asks = sent.length === 1 && sent[0].t === 'spend' && m.ranks['trait:kindling'] === undefined;
      drawPaths();
      drawSpellWorld();
      Object.assign(MP, { running: false, role: null, transport: null });
      return {
        small: !again.know && !again.fx,
        refused,
        bought,
        seen,
        cd,
        quiet: !did && spellZones.length === zones,
        asks,
      };
    },
    all
  );

  // pictures: every new class on the levels screen
  for (const cls of ['mage', 'cleric', 'darkpriest', 'barbarian', 'engineer', 'bard']) {
    const fits = await page.evaluate(cls => {
      T(cls);
      skillsOpen = true;
      skillTab = 'paths';
      resetSkillsNav();
      window.__game.paused = false;
      const L = skillLayout(),
        over = L.rows.some((a, i) => L.rows.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)); // prettier-ignore
      return !over && L.heads.length >= 3 && L.rows.filter(r => r.kind === 'skill').length >= 9;
    }, cls);
    check(fits, cls + ': paths laid out with no two rows overlapping');
    await page.waitForTimeout(150);
    await page.screenshot({ path: shots + '/paths-' + cls + '.png' });
    await page.evaluate(() => {
      window.__game.paused = true;
      skillsOpen = false;
    });
  }
};
