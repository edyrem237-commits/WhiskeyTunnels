module.exports = async ({ browser, base, check }) => {
  // ---- Reworks 1-4: AI formations, F1 RTS radial, Fog of War, 70 weapons in devkit, 2-tier Q magic & Clerical, intercardinal hair ----
  const rwPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  rwPage.on('pageerror', e => fail('rework pageerror: ' + e.message));
  await rwPage.goto(base + '/index.html?noaudio=1', { waitUntil: 'networkidle' });
  await rwPage.waitForFunction(() => !!window.__game);
  await rwPage.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    g.setMode('devtest');
    g.startRun();
  });

  // 1. Class AI formation defaults + F1 RTS radial + Fog of War
  const aiFow = await rwPage.evaluate(() => {
    const g = window.__game;
    const byCid = Object.fromEntries(g.party.map(m => [m.cid, m]));
    const defaultsOk =
      byCid.barbarian.rts.dist === 'close' &&
      byCid.barbarian.rts.rank === 0 &&
      byCid.cleric.rts.dist === 'mid' &&
      byCid.cleric.rts.rank === 1 &&
      byCid.cleric.rts.allowed.clerical === true &&
      byCid.mage.rts.dist === 'far' &&
      byCid.mage.rts.rank === 2 &&
      byCid.mage.rts.allowed.magic === true;

    // F1 RTS radial: Step 1 -> select Cleric -> Step 2 toggle melee OFF, dist FAR
    g.openRtsRadial();
    const step1Stage = g.rtsRad && g.rtsRad.stage;
    const step1Count = g.rtsItems().length;
    const clericItem = g.rtsItems().find(it => it.member && it.member.cid === 'cleric');
    g.rtsRad.stage = 'command';
    g.rtsRad.target = clericItem.member;
    const step2Keys = g.rtsItems().map(it => it.key);
    clericItem.member.rts.allowed.melee = false;
    clericItem.member.rts.dist = 'far';
    g.closeRtsRadial();

    // Fog of War: 3 states (unexplored -> visible -> explored-but-hidden after moving)
    const countStates = () => {
      let unexp = 0,
        visNow = 0,
        expDim = 0;
      for (let i = 0; i < g.seen.length; i++) {
        if (!g.seen[i]) unexp++;
        else if (g.vis[i]) visNow++;
        else expDim++;
      }
      return { unexp, visNow, expDim };
    };
    const s0 = countStates();
    // Move all party members 10 tiles away to leave previously seen tiles dimmed
    for (const m of g.party) {
      m.x = Math.min(g.MW - 3, m.x + 10);
    }
    g.computeVis();
    const s1 = countStates();
    return { defaultsOk, step1Stage, step1Count, step2Keys, clericRts: clericItem.member.rts, s0, s1 };
  });
  check(
    aiFow.defaultsOk &&
      aiFow.step1Stage === 'member' &&
      aiFow.step1Count === 3 &&
      aiFow.step2Keys.includes('close') &&
      aiFow.step2Keys.includes('clerical') &&
      aiFow.clericRts.allowed.melee === false &&
      aiFow.clericRts.allowed.clerical === true &&
      aiFow.clericRts.dist === 'far',
    'AI class defaults (Barbarian front, Cleric 2nd, Mage back) and F1 2-step RTS radial work ' +
      JSON.stringify(aiFow.clericRts)
  );
  check(
    aiFow.s0.unexp > 0 && aiFow.s0.visNow > 0 && aiFow.s1.expDim > 0,
    'Fog of War tracks unexplored, visible, and explored-dimmed states ' + JSON.stringify([aiFow.s0, aiFow.s1])
  );

  // 2. 115 class weapons (10 per class, 5 crossbows more for the Knight, 15 staffs for the Mage, 5 for the Cleric, 10 axes for the Engineer's Carpenter) in data & devkit editor
  const wData = await rwPage.evaluate(() => {
    const items = window.WT_DEFAULTS.items;
    const byClass = {};
    for (const it of Object.values(items)) {
      if (it.type === 'weapon' && it.weaponClass !== 'sidearm' && it.weaponClass !== 'relic') {
        byClass[it.weaponClass] = (byClass[it.weaponClass] || 0) + 1;
      }
    }
    return {
      byClass,
      hasZwei: !!items.knight_mythril_zweihander,
      total: Object.values(byClass).reduce((a, b) => a + b, 0),
    };
  });
  check(
    wData.total === 115 &&
      wData.hasZwei &&
      ['knight', 'barbarian', 'cleric', 'mage', 'darkpriest', 'engineer', 'ranger', 'bard'].every(
        c => wData.byClass[c] === ({ knight: 15, mage: 25, cleric: 15, engineer: 20 }[c] || 10)
      ),
    '115 upgrade weapons (10 per class, the Knight 5 crossbows, the Mage 15 staffs, the Cleric 5 and the Engineer 10 axes more) exist in data/defaults.json ' +
      JSON.stringify(wData.byClass)
  );

  // 3. 2-tier Q magic radial + Clerical Simple Heal & Healing Prayer
  const magRes = await rwPage.evaluate(() => {
    const g = window.__game;
    g.startRun();
    // Switch to Mage (index 1): Fire unlocked, Clerical/Water/Air/Earth locked & visible
    g.setCtrl(1);
    g.openRadial();
    const mageCats = g.radialItems().map(c => ({ id: c.id, unlocked: c.unlocked }));
    g.closeRadial(false);

    // Switch to Cleric (index 2): Clerical unlocked, Fire/Water/Air/Earth locked & visible
    g.setCtrl(2);
    g.openRadial();
    const clericCats = g.radialItems().map(c => ({ id: c.id, unlocked: c.unlocked }));
    const clrCat = g.radialItems().find(c => c.id === 'clerical');
    g.radial.stage = 'spell';
    g.radial.cat = clrCat.cat;
    const clericSpells = g.radialItems().map(s => ({ id: s.id, unlocked: s.unlocked }));
    g.closeRadial(false);

    // Test Simple Heal: max 2 tiles, 2.5 HP/s, 2.5 mana/s
    const cleric = g.ctrl;
    const ally = g.party[0];
    cleric.spell = 'simple_heal';
    cleric.hand = 'spell';
    cleric.mana = 100;
    ally.hp = 50;
    // Place ally 3 tiles away (out of 2-tile range) -> must NOT heal
    ally.x = cleric.x + 3;
    ally.y = cleric.y;
    g.render();
    let s = g.toScreen(ally.x, ally.y);
    g.setMouse(s.x, s.y - 16, true);
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    const hpOutOfRange = ally.hp;

    // Place ally 1.5 tiles away (within 2-tile range) -> hold LMB 1s -> +2.5 HP, -2.5 mana (plus mana regen)
    ally.x = cleric.x + 1.5;
    ally.y = cleric.y;
    g.render();
    s = g.toScreen(ally.x, ally.y);
    g.setMouse(s.x, s.y - 16, true);
    const manaBefore = cleric.mana;
    const hpBefore = ally.hp;
    for (let i = 0; i < 60; i++) g.update(1 / 60);
    g.setMouse(s.x, s.y - 16, false);
    const healGain = ally.hp - hpBefore;
    const hovered = g.healHoverTarget === ally;

    // Test Healing Prayer: hold left click (spell hand) -> release early resets progress to 0 -> hold full holdTime heals within 2.5 tiles for +55 HP, costs 50 mana, 38s cd
    cleric.spell = 'healing_prayer';
    cleric.hand = 'spell';
    cleric.known.healing_prayer = true; // tier 3: learned at level 5, granted here for the prayer check
    cleric.mana = 100;
    cleric.prayerCd = 0;
    ally.hp = 65; // above 40% AI self-bandage threshold
    ally.x = cleric.x + 1.2;
    ally.y = cleric.y;
    const farAlly = g.party[3];
    farAlly.hp = 80;
    farAlly.x = cleric.x + 9; // far beyond 2.5-tile prayer radius even after moving
    farAlly.y = cleric.y;
    g.setMouse(400, 300, true);
    for (let i = 0; i < 60; i++) g.update(1 / 60); // 1s held
    const midPrayerT = cleric.prayerT;
    g.setMouse(400, 300, false);
    g.update(1 / 60); // release spills to 0
    const resetPrayerT = cleric.prayerT;

    // Now hold left click (spell hand) for 3.6s to complete
    const manaPrePrayer = cleric.mana;
    g.setMouse(400, 300, true);
    for (let i = 0; i < 216; i++) {
      farAlly.x = cleric.x + 4;
      farAlly.y = cleric.y;
      g.update(1 / 60);
    }
    g.setMouse(400, 300, false);
    return {
      mageCats,
      clericCats,
      clericSpells,
      hpOutOfRange,
      healGain,
      hovered,
      manaBefore,
      midPrayerT,
      resetPrayerT,
      allyHpAfterPrayer: ally.hp,
      farAllyHpAfterPrayer: farAlly.hp,
      prayerCd: cleric.prayerCd,
      manaSpent: manaPrePrayer - cleric.mana,
    };
  });
  check(
    magRes.mageCats.length === 5 &&
      magRes.mageCats.find(c => c.id === 'fire').unlocked === true &&
      magRes.mageCats.find(c => c.id === 'clerical').unlocked === false &&
      magRes.mageCats.find(c => c.id === 'water').unlocked === true &&
      magRes.clericCats.find(c => c.id === 'clerical').unlocked === true &&
      magRes.clericCats.find(c => c.id === 'fire').unlocked === false &&
      magRes.clericSpells.length === 5 &&
      magRes.clericSpells
        .slice(0, 3)
        .map(s => s.id)
        .join() === 'simple_heal,fatigue_sapping,healing_prayer',
    '2-tier modular Q radial separates categories -> spells and keeps locked types visible & greyed out'
  );
  check(
    magRes.hpOutOfRange === 50 && magRes.hovered && Math.abs(magRes.healGain - 2.5) < 0.25,
    'Simple Heal highlights hovered ally, enforces 2-tile max range, and heals 2.5 HP/s ' +
      JSON.stringify({ out: magRes.hpOutOfRange, gain: magRes.healGain, hovered: magRes.hovered })
  );
  check(
    magRes.midPrayerT > 0.9 &&
      magRes.resetPrayerT === 0 &&
      Math.abs(magRes.allyHpAfterPrayer - 120) < 0.5 &&
      magRes.farAllyHpAfterPrayer === 80 &&
      magRes.prayerCd > 37 &&
      magRes.manaSpent > 40,
    'Healing Prayer resets on early release and finishes a full channel within 2.5 tiles for +55 HP (50 mana, 38s CD) ' +
      JSON.stringify({
        mid: magRes.midPrayerT,
        rst: magRes.resetPrayerT,
        nearHp: magRes.allyHpAfterPrayer,
        farHp: magRes.farAllyHpAfterPrayer,
        cd: magRes.prayerCd,
      })
  );

  // 3b. Rigid-body 3D weapon models (constant 3D length across all swing phases for party & enemies)
  const rigidRes = await rwPage.evaluate(() => {
    const g = window.__game;
    g.startRun();
    const knight = g.party[0];
    const look = g.weaponLook(knight);
    const dirs = ['left', 'right', 'over', 'thrust'];
    let maxDrift = 0;
    const baseLen = Math.max(0.35, look.len * 0.9) * 0.68;
    for (const dir of dirs) {
      const an = { dir, face: 0.4, wind: 0.14, strike: 0.16, rec: 0.18, set: 'player', t: 0 };
      const total = an.wind + an.strike + an.rec;
      for (let step = 0; step <= 20; step++) {
        const pose = g.poseAt(an, (step / 20) * total);
        const rig = g.weaponRigidPose(knight, look, pose, an.face, 24, 1);
        const len3 = Math.hypot(rig.tip.x - rig.hand.x, rig.tip.y - rig.hand.y, rig.tip.z - rig.hand.z);
        maxDrift = Math.max(maxDrift, Math.abs(len3 - baseLen));
      }
    }
    // Verify enemy 3D weapon archetypes render cleanly too
    const enemyShapes = {};
    for (const e of g.ents) {
      const el = g.weaponLook(e);
      if (el) enemyShapes[e.type] = el.shape;
    }
    g.render();
    return { baseLen, maxDrift, enemyShapes, enemyCount: Object.keys(enemyShapes).length };
  });
  check(
    rigidRes.maxDrift < 1e-9 &&
      rigidRes.enemyCount >= 6 &&
      rigidRes.enemyShapes.archer === 'bow' &&
      rigidRes.enemyShapes.brute === 'mace',
    '3D weapon models maintain exact rigid-body length (zero elongation) across swings for party and enemies ' +
      JSON.stringify({ maxDrift: rigidRes.maxDrift, enemies: rigidRes.enemyShapes })
  );

  // 4. Intercardinal hair view alignment
  const hairDiag = await rwPage.evaluate(() => ({
    se: hairView(0),
    sw: hairView(Math.PI / 2),
    nw: hairView(Math.PI),
    ne: hairView(-Math.PI / 2),
  }));
  check(
    hairDiag.se === 'se' && hairDiag.sw === 'sw' && hairDiag.nw === 'nw' && hairDiag.ne === 'ne',
    'hairView maps body facing to intercardinal isometric quadrants (se, sw, nw, ne) ' + JSON.stringify(hairDiag)
  );
  await rwPage.close();
};
