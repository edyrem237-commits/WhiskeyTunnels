/** Smoke test for class rebalance: data-driven stats/DPS, Barbarian Sapper feel & no-build, Smite zombie brand, musket <= 3 pierce, companion parity, and co-op sync. */
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => failures.push('class-rebalance pageerror: ' + e.message));
  await page.goto(base + 'index.html?stage=devtest&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.WT_MP && window.WT_DEFAULTS.abilities);

  const res = await page.evaluate(() => {
    const D = window.WT_DEFAULTS;
    const SW = D.sword;
    const out = [];
    const ok = (name, cond, detail) => out.push({ name, ok: !!cond, detail });

    const chainDps = (cls, w, st) => {
      const sp = (cls.meleeSpeed || 1) * w.speed;
      let dmg = 0,
        t = 0;
      for (let i = 0; i < st.steps.length; i++) {
        const s = st.steps[i];
        const wind = (SW.windup / sp) * s.wind * (i === 0 ? SW.firstStrikeWind : 1);
        const strike = (0.13 / Math.sqrt(sp)) * s.strike;
        const rec = (SW.recover / sp) * s.recover;
        const hs = (s.hitStop || 0) * 0.8;
        dmg += w.damage * (cls.meleeDamage || 1) * s.damage;
        t += wind + strike + rec * st.link + hs;
      }
      return { avgHit: dmg / st.steps.length, avgTime: t / st.steps.length, dps: dmg / t };
    };

    // 1. All numbers live in data
    ok(
      'abilities, rage, works, glyphEngineerStats, smite.brandZombies, and musketLoad.maxTargets live in data',
      D.abilities &&
        D.abilities.swivelGun &&
        D.abilities.glyphTurret &&
        D.abilities.rage &&
        D.abilities.works &&
        D.classes.engineer.glyphEngineerStats &&
        D.spells.smite.brandZombies === true &&
        D.musketLoad.maxTargets === 3,
      { hasAbilities: !!D.abilities, musketCap: D.musketLoad.maxTargets }
    );

    // 2. DPS targets
    const kn = chainDps(D.classes.knight, D.items.iron_sword, SW.styles.blade);
    const ba = chainDps(D.classes.barbarian, D.items.two_handed_axe, SW.styles.greataxe);
    const ca = chainDps(D.classes.engineer.alternateStats, D.items.one_handed_axe, SW.styles.axe);
    const en = chainDps(D.classes.engineer, D.items.eng_hammer, SW.styles.mace);
    const gl = chainDps(D.classes.engineer.glyphEngineerStats, D.items.eng_hammer, SW.styles.mace);
    const swShot = D.items.eng_hammer.damage * D.classes.engineer.meleeDamage * D.abilities.swivelGun.damage;
    const swAvg =
      (D.abilities.swivelGun.shots * swShot +
        (D.abilities.swivelGun.cooldown - D.abilities.swivelGun.shots * D.abilities.swivelGun.reload) * en.dps) /
      D.abilities.swivelGun.cooldown;
    const glBolt =
      D.items.eng_hammer.damage * D.classes.engineer.glyphEngineerStats.meleeDamage * D.abilities.glyphTurret.damage;
    const glAvg = gl.dps + (D.abilities.glyphTurret.bolts * glBolt) / D.abilities.glyphTurret.cooldown;

    ok('Knight stays ~30-31 DPS (best single-target melee)', kn.dps >= 29 && kn.dps <= 32, +kn.dps.toFixed(1));
    ok(
      'Barbarian is ~28 DPS, ~56 dmg every ~2.0s, speed 3.0, 6 full cleave',
      ba.dps >= 26 &&
        ba.dps <= 30 &&
        ba.avgHit >= 53 &&
        ba.avgHit <= 59 &&
        ba.avgTime >= 1.8 &&
        ba.avgTime <= 2.2 &&
        D.classes.barbarian.speed === 3 &&
        SW.styles.greataxe.maxTargets === 6 &&
        SW.styles.greataxe.fullCleave === 6,
      {
        dps: +ba.dps.toFixed(1),
        hit: +ba.avgHit.toFixed(1),
        t: +ba.avgTime.toFixed(2),
        speed: D.classes.barbarian.speed,
      }
    );
    ok('Carpenter is ~20 DPS', ca.dps >= 18 && ca.dps <= 22, +ca.dps.toFixed(1));
    ok('Engineer (with Swivel Gun avg) is ~22 DPS', swAvg >= 20 && swAvg <= 24, {
      melee: +en.dps.toFixed(1),
      avg: +swAvg.toFixed(1),
    });
    ok('Glyph Engineer (with Glyph Turret avg) is ~22 DPS', glAvg >= 20 && glAvg <= 24, {
      melee: +gl.dps.toFixed(1),
      avg: +glAvg.toFixed(1),
    });

    // 3. Smite per-zombie damage (Cleric 12, Nun 16)
    const cleric = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Female' }, false);
    const nun = makeMember({ cid: 'cleric', subclass: 'nun', gender: 'Female' }, false);
    const clSmite = D.spells.smite.damage + D.spells.smite.undeadDamage;
    const nuSmite = D.spells.smite.damage + D.spells.smite.undeadDamage * (nun.c.clericalPower || 1);
    ok('Cleric Smite hits zombie for 12, Nun for 16', clSmite === 12 && nuSmite === 16, { clSmite, nuSmite });

    // 4. Smite brands zombies (respecting brandGap & brandPool) and skips skeletons
    ents.length = 0;
    const ally = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
    ally.hp = 20;
    party = [cleric, ally];
    ctrl = cleric;
    spawnEnemy('zombie', cleric.x + 2, cleric.y, 1);
    const z = ents[0];
    z.hp = z.maxhp = 10000;
    withMastery(cleric, 'smite', () => spellHit(z, SP.smite, 'clerical', { x: cleric.x, y: cleric.y, src: cleric }));
    const zBranded = !!z.brand;
    const hp0 = ally.hp;
    damage(z, 5, ally);
    const firstHeal = +(ally.hp - hp0).toFixed(2);
    damage(z, 5, ally);
    const tooSoon = +(ally.hp - hp0 - firstHeal).toFixed(2);
    spawnEnemy('skeleton', cleric.x + 3, cleric.y, 1);
    const sk = ents[1];
    sk.hp = sk.maxhp = 10000;
    withMastery(cleric, 'smite', () => spellHit(sk, SP.smite, 'clerical', { x: cleric.x, y: cleric.y, src: cleric }));
    ok(
      'Smite brands zombies with 0.6s gap and skips non-zombie skeletons',
      zBranded && firstHeal === SP.smite.brandHeal && tooSoon === 0 && !sk.brand,
      { zBranded, firstHeal, tooSoon, skBranded: !!sk.brand }
    );

    // 5. Barbarian has no building role (player, companion AI, and order menu)
    const barb = makeMember({ cid: 'barbarian', subclass: 'barbarian', gender: 'Male' }, true);
    const prevMode = mode;
    mode = 'waves';
    party = [cleric, barb];
    ctrl = cleric;
    const plan = makeFort('wall', 'wood', Math.floor(barb.x) + 1, Math.floor(barb.y), 0, false);
    addFort(plan);
    const aiBuilt = aiBuild(barb, 3, 0.5);
    const manualBuilt = workOn(plan, barb, 0.5);
    const barbOrders = orderRows(barb).map(r => r.id);
    removeFort(plan);
    mode = prevMode;
    ok(
      'Barbarian has no building role (workOn, aiBuild, orders)',
      barb.c.canBuild === false && !aiBuilt && !manualBuilt && !barbOrders.includes('build'),
      { canBuild: barb.c.canBuild, aiBuilt, manualBuilt, hasOrder: barbOrders.includes('build') }
    );

    // 6. Musket pierce capped at 3 targets even with level-5 spike
    const musk = makeMember({ cid: 'ranger', subclass: 'musketeer', gender: 'Male' }, true);
    musk.level = 5;
    musk.ai = true;
    party = [musk];
    ctrl = musk;
    ents.length = 0;
    projs.length = 0;
    for (let i = 0; i < 5; i++) {
      spawnEnemy('zombie', musk.x + 2 + i * 0.9, musk.y, 1);
      ents[i].hp = ents[i].maxhp = 10000;
    }
    musk.face = 0;
    musk.reloads = {};
    startSwing(musk, 'thrust');
    const shot = projs[0];
    ok('Musket pierce capped at 3 targets total (pierce <= 2)', !!shot && shot.pierce === 2, shot && shot.pierce);

    // 7. Co-op host-authoritative cleave hit and zombie brand heal sync to guest
    const hostKnight = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, false);
    const hostCleric = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Female' }, true);
    hostKnight.hp = 40;
    party = [hostKnight, hostCleric];
    ctrl = hostKnight;
    ents.length = 0;
    spawnEnemy('zombie', hostKnight.x + 1, hostKnight.y, 1);
    const cz = ents[0];
    cz.hp = cz.maxhp = 1000;
    withMastery(hostCleric, 'smite', () =>
      spellHit(cz, SP.smite, 'clerical', { x: hostCleric.x, y: hostCleric.y, src: hostCleric })
    );
    damage(cz, 20, hostKnight);
    mpLeaveLobby();
    MP.role = 'host';
    MP.running = true;
    const snap = buildHostSnap();
    const expectedZhp = cz.hp;
    const expectedKh = hostKnight.hp;
    MP.role = 'guest';
    hostKnight.hp = 10;
    cz.hp = 999;
    applyGuestSnap(snap);
    mpLeaveLobby();
    ok(
      'Co-op host snapshot syncs authoritative zombie HP and brand-healed ally HP',
      cz.hp === expectedZhp && hostKnight.hp === expectedKh,
      { zHp: cz.hp, expectedZhp, kHp: hostKnight.hp, expectedKh }
    );

    return out;
  });

  for (const r of res) check(r.ok, 'class-rebalance: ' + r.name + (r.ok ? '' : ' ' + JSON.stringify(r.detail)));
  await page.close();
};
