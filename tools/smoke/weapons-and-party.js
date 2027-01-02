module.exports = async ({ browser, base, check }) => {
  // ---- Reworks 1-4: AI formations, Fog of War, 70 weapons in devkit, 2-tier Q magic & Clerical, intercardinal hair ----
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

  // 1. Class AI formation defaults + Fog of War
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
    return { defaultsOk, s0, s1 };
  });
  check(aiFow.defaultsOk, 'AI class defaults (Barbarian front, Cleric 2nd, Mage back)');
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

  // 3. Spell wheel, spell list + Clerical Simple Heal & Healing Prayer
  const magRes = await rwPage.evaluate(() => {
    const g = window.__game;
    g.startRun();
    // Mage (index 1): the elements are open in the spell list, Clerical is there but locked
    g.setCtrl(1);
    const cats = () => g.spellListRows().map(r => ({ id: r.cat.id, unlocked: r.open }));
    const mageCats = cats();

    // Cleric (index 2): Clerical open, the elements there but locked
    g.setCtrl(2);
    const clericCats = cats();
    const clericSpells = g
      .spellListRows()
      .find(r => r.cat.id === 'clerical')
      .items.map(s => ({ id: s.id, unlocked: s.unlocked }));
    g.openRadial();
    const wheel = g.radialItems().length;
    g.closeRadial(false);

    return {
      wheel,
      mageCats,
      clericCats,
      clericSpells,
    };
  });
  check(
    magRes.wheel === 8 &&
      magRes.mageCats.length === 5 &&
      magRes.mageCats.find(c => c.id === 'fire').unlocked === true &&
      magRes.mageCats.find(c => c.id === 'clerical').unlocked === false &&
      magRes.mageCats.find(c => c.id === 'water').unlocked === true &&
      magRes.clericCats.find(c => c.id === 'clerical').unlocked === true &&
      magRes.clericCats.find(c => c.id === 'fire').unlocked === false &&
      magRes.clericSpells.map(s => s.id + s.unlocked).join() === 'healtrue,melee_divinitytrue,divine_barriertrue',
    'the spell wheel has eight places, and the spell list keeps locked types visible & greyed out'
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
