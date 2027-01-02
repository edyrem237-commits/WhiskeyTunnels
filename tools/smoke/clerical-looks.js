/** Clerical spell looks follow campaign power tiers (1, 8, 15); Dungeons stay plain; numbers unchanged. */
const path = require('path');
module.exports = async ({ browser, base, check, watch, sim, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'clerical looks');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const at = { x: ctrl.x, y: ctrl.y, z: ctrl.z };
    window.holy = (subclass, level = 1) => {
      const m = makeMember({ cid: 'cleric', subclass, gender: 'Female' }, false),
        mate = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
      for (const t of forts.slice()) removeFort(t);
      barriers = [];
      angels = [];
      voidScars.length = 0;
      fx = [];
      party = [m, mate];
      ctrl = m;
      ents = [];
      setMemberLevel(m, level);
      setMemberLevel(mate, level);
      Object.assign(m, at, { hand: 'spell', mana: 999, hp: m.maxhp, divinity: false, cast: null, pray: null });
      Object.assign(mate, at, { x: at.x + 2.5, hp: Math.max(1, Math.round(mate.maxhp * 0.6)) });
      return { m, mate };
    };
    window.step = s => {
      for (let t = 0; t < s - 1e-6; t += 1 / 60) window.__game.update(1 / 60);
    };
    window.point = (x, y) => {
      const s = toScreenZ(x, y, at.z || 0);
      mouse.sx = s.x;
      mouse.sy = s.y;
      mouse.wx = x;
      mouse.wy = y;
    };
    window.plantOrc = (m, dx, dy = 0) => {
      spawnEnemy('orc', m.x + dx, m.y + dy);
      const e = ents[ents.length - 1];
      e.st = 'stun';
      e.t = 1e9;
      e.face = Math.atan2(m.y - e.y, m.x - e.x);
      return e;
    };
    window.drawClericalShot = (spellId, subclass, level) => {
      const { m, mate } = window.holy(subclass, level);
      fx = [];
      texts.length = 0;
      angels = [];
      for (const t of forts.slice()) removeFort(t);
      barriers = [];
      Object.assign(mate, { x: m.x - 9, y: m.y - 4, atk: null, ai: null, st: 'stun', t: 1e9 });
      m.atk = null;
      m.divinity = false;
      computeVis();
      const foe = window.plantOrc(m, 3.2);
      if (spellId === 'heal') {
        m.spell = 'heal';
        m.healing = { to: mate, at: time };
      } else if (spellId === 'melee_divinity') {
        const wid = Object.keys(IT).find(k => IT[k].shape === 'mace' && IT[k].tier === 1);
        m.eq.weapon = wid;
        m.hand = 'weapon';
        setDivinity(m, true);
        m.face = Math.atan2(foe.y - m.y, foe.x - m.x);
        startSwing(m, m.face);
        for (let i = 0; i < 14; i++) window.__game.update(1 / 60);
      } else if (spellId === 'divine_barrier') {
        m.face = Math.atan2(foe.y - m.y, foe.x - m.x);
        const perp = m.face + Math.PI / 2,
          L = SP.divine_barrier.segment,
          mid = { x: m.x + Math.cos(m.face) * 2.2, y: m.y + Math.sin(m.face) * 2.2 };
        for (let k = -2; k <= 2; k++) {
          const cx = mid.x + Math.cos(perp) * k * L * 0.5,
            cy = mid.y + Math.sin(perp) * k * L * 0.5,
            a = { x: cx - (Math.cos(perp) * L) / 2, y: cy - (Math.sin(perp) * L) / 2 },
            b = { x: cx + (Math.cos(perp) * L) / 2, y: cy + (Math.sin(perp) * L) / 2 },
            f = barrierPiece(m, a, b, 150);
          f.born = time - 1;
          f.hp = f.maxhp;
        }
        m.hand = 'weapon';
        m.spell = 'heal';
      } else if (spellId === 'divine_smite') {
        m.spell = 'divine_smite';
        m.cast = { id: 'divine_smite', t: 1.45, x: foe.x, y: foe.y };
        drawSmiteGround();
        const z = targetFloorZAt(foe.x, foe.y);
        powerSmiteStrike(m, { x: foe.x, y: foe.y }, z, SP.divine_smite.radius, spellLook(m, 'divine_smite'));
        m.cast = null;
        m.spell = 'heal';
      } else if (spellId === 'angel_summon') {
        angels = [
          {
            x: m.x + 3.8,
            y: m.y + 0.6,
            z: 0,
            dx: 1,
            dy: 0,
            left: level >= 15 ? 0 : 3.2,
            sweep: level >= 15 ? 0.2 : -1,
            by: m,
          },
        ];
      } else if (spellId === 'prayer') {
        m.pray = { list: ['restore_health', 'divine_shield'], t: 1.35, dur: 2, x: m.x, y: m.y, z: 0, r: 3.2 };
        mate.x = m.x - 1.2;
        foe.x = m.x + 2;
        foe.y = m.y + 0.8;
        mate.buffs = { divineShield: { v: 2, t: 12, by: m } };
      } else if (spellId === 'void_circle') {
        m.cast = { id: 'void_circle', t: 1, x: m.x + 4, y: m.y };
      }
      computeVis();
      window.__game.render();
    };
  });

  const looks = await page.evaluate(() => {
    const clericSpells = ['heal', 'melee_divinity', 'divine_barrier', 'restore_health', 'divine_shield'];
    const nunSpells = ['heal', 'divine_smite', 'angel_summon', 'void_circle', 'restore_health', 'divine_shield'];
    const tier = (sub, spells, level) => {
      const { m } = window.holy(sub, level);
      return Object.fromEntries(spells.map(id => [id, spellKnown(m, id) ? Math.floor(spellLook(m, id)) : 0]));
    };
    const out = {
      c1: tier('cleric', clericSpells, 1),
      c8: tier('cleric', clericSpells, 8),
      c15: tier('cleric', clericSpells, 15),
      n1: tier('nun', nunSpells, 1),
      n15: tier('nun', nunSpells, 15),
    };
    out.barrier = [1, 8, 15].map(l => tier('cleric', ['divine_barrier'], l).divine_barrier);
    window.WT_DEV.load('floor-1', { cls: 'cleric', level: 15 });
    window.__game.paused = true;
    out.dungeon = Math.floor(spellLook(ctrl, 'heal'));
    return out;
  });
  check(
    looks.c1.heal === 1 && looks.c8.heal === 2 && looks.c15.heal === 3,
    'Heal looks follow tiers ' + JSON.stringify(looks.c1)
  );
  check(looks.n1.divine_smite === 1 && looks.n15.divine_smite === 3, 'Smite tiers');
  check(looks.dungeon === 1, 'Dungeons keep plain clerical looks');
  check(looks.barrier.join() === '1,2,3', 'Barrier look follows tiers ' + JSON.stringify(looks.barrier));

  const numbers = await page.evaluate(() => {
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
    const real = spellLook,
      run = (level, plain, fn) => {
        const { m, mate } = window.holy('nun', level);
        ents = [];
        spawnEnemy('orc', m.x + 4, m.y);
        const foe = ents[ents.length - 1];
        foe.hp = foe.maxhp = 1e6;
        window.spellLook = plain ? () => 1 : real;
        const mana = m.mana,
          hp = foe.hp,
          mateHp = mate.hp;
        fn(m, mate, foe);
        window.spellLook = real;
        return {
          foe: +(foe.hp < hp),
          mana: Math.round((mana - m.mana) * 10) / 10,
          mate: Math.round((mate.hp - mateHp) * 10) / 10,
        };
      };
    const smiteOnce = (m, foe) => {
      m.spell = 'divine_smite';
      m.castLatch = false;
      window.point(foe.x, foe.y);
      mouse.l = true;
      window.step(1.6);
      mouse.l = false;
      window.step(0.1);
    };
    const smiteTier = run(15, false, (m, _mate, foe) => smiteOnce(m, foe));
    const smitePlain = run(15, true, (m, _mate, foe) => smiteOnce(m, foe));
    const heal15 = run(15, false, (m, mate) => {
      m.spell = 'heal';
      window.point(mate.x, mate.y);
      mouse.l = true;
      window.step(1);
      mouse.l = false;
      window.step(0.05);
    });
    return { smiteTier, smitePlain, heal15 };
  });
  check(numbers.smiteTier.foe && numbers.smitePlain.foe, 'Smite still lands');
  check(
    numbers.smiteTier.foe === numbers.smitePlain.foe && numbers.smiteTier.mana === numbers.smitePlain.mana,
    'tiered Smite looks do not change cost or damage ' + JSON.stringify([numbers.smiteTier, numbers.smitePlain])
  );
  check(numbers.heal15.mate > 0 && numbers.heal15.mana > 0, 'Heal still restores and spends mana');

  await page.evaluate(() => {
    window.WT_DEV.load('arena', { party: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.freeze(true);
  });
  const shotsPlan = [
    ['heal', 'cleric', [1, 8, 15]],
    ['melee_divinity', 'cleric', [1, 8, 15]],
    ['divine_barrier', 'cleric', [1, 8, 15]],
    ['divine_smite', 'nun', [1, 8, 15]],
    ['angel_summon', 'nun', [1, 8, 15]],
    ['prayer', 'nun', [1, 8, 15]],
    ['void_circle', 'nun', [15]],
  ];
  for (const [spellId, subclass, levels] of shotsPlan) {
    for (const level of levels) {
      await page.evaluate(([id, sub, lv]) => window.drawClericalShot(id, sub, lv), [spellId, subclass, level]);
      await sim(page, 1);
      await page.screenshot({ path: path.join(shots, `${spellId}-lv${level}.png`) });
    }
  }

  await page.close();
};
