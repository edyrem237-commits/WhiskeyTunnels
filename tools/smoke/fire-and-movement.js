module.exports = async ({ browser, base, check }) => {
  // ---- New feature checks: Ctrl+W guard, menu appearance picker, fire spread + water extinguish, Fatigue Sapping + no C clerical, Movement overhaul (slide/jump/bhop/5x cap) ----
  const fPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await fPage.goto(base + '/index.html', { waitUntil: 'networkidle' });
  await fPage.waitForSelector('#play');
  await fPage.click('#play');
  await fPage.click('#modes button[data-mode="dungeon"]');
  await fPage.click('#slots [role=tab][data-half=looks]');
  await fPage.waitForSelector('#slots .slot .look-grid');

  // 1. Appearance picker: every choice is visible on the card, hover previews, leave reverts, click picks
  await fPage.locator('#slots .slot .look-tile canvas').first().waitFor();
  const menuUi = await fPage.evaluate(() => {
    const slot = document.querySelector('#slots .slot');
    const portrait = slot.querySelector('.portrait');
    const canvas = portrait.querySelector('canvas');
    const grid = slot.querySelector('.look-grid');
    const portRect = portrait.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    const hover = el => el.dispatchEvent(new MouseEvent('mouseenter'));
    const leave = el => el.dispatchEvent(new MouseEvent('mouseleave'));
    const me = partySlots[0];
    const orig = me.hair;
    const alt = [...grid.children].find(b => b.dataset.id !== orig);
    hover(alt);
    const hoverRendered = canvas.dataset.hairRendered;
    const hoverCommitted = me.hair;
    leave(grid);
    const leaveRendered = canvas.dataset.hairRendered;
    alt.click();
    const picked = me.hair === alt.dataset.id && alt.getAttribute('aria-pressed') === 'true';
    const colors = [...slot.querySelectorAll('.look-color')];
    colors.find(b => b.dataset.id === 'violet').click();
    const colorPicked = me.hairColor === 'violet';
    const tab = id => slot.querySelector('.look-tabs [data-tab="' + id + '"]').click();
    const tile = id => grid.querySelector('[data-id="' + id + '"]');
    tab('eyes');
    tile('m_sharp').click();
    const eyesPicked = me.eyes === 'm_sharp';
    tab('acc');
    for (const id of ['monocle', 'nose_ring', 'ear_cuff', 'lip_ring']) tile(id).click();
    const capped = me.faceAcc.join();
    tile('nose_ring').click();
    const removed = me.faceAcc.join();
    tile('none').click();
    return {
      guardOnMenu: window.__game.shouldGuardUnload(),
      canvasW: canvas.width,
      overlaps: gridRect.left < portRect.right && gridRect.right > portRect.left,
      orig,
      altHair: alt.dataset.id,
      hoverRendered,
      hoverCommitted,
      leaveRendered,
      picked,
      allColors: colors.length === HAIR_COLOR_IDS.length,
      colorPicked,
      eyesPicked,
      capped,
      removed,
      cleared: me.faceAcc.length === 0,
    };
  });
  check(
    menuUi.guardOnMenu === false &&
      menuUi.canvasW >= 200 &&
      menuUi.overlaps === false &&
      menuUi.hoverRendered === menuUi.altHair &&
      menuUi.hoverCommitted === menuUi.orig &&
      menuUi.leaveRendered === menuUi.orig &&
      menuUi.picked &&
      menuUi.allColors &&
      menuUi.colorPicked &&
      menuUi.eyesPicked &&
      menuUi.capped === 'monocle,nose_ring,ear_cuff' &&
      menuUi.removed === 'monocle,ear_cuff' &&
      menuUi.cleared,
    'appearance picker shows every choice beside the portrait, hover previews & reverts, click picks, extras cap at 3 ' +
      JSON.stringify(menuUi)
  );

  // Randomize stays inside the selected gender's sets
  const rolls = await fPage.evaluate(() => {
    const bad = [];
    const me = { ...partySlots[0] };
    for (const gender of ['Female', 'Male'])
      for (let i = 0; i < 200; i++) {
        me.gender = gender;
        randomizeLook(me);
        const g = gender.toLowerCase();
        const ok =
          hairIdsFor(g).includes(me.hair) &&
          EYE_STYLES[me.eyes].group === g &&
          MOUTH_STYLES[me.mouth].group === g &&
          (g === 'male' || (me.beard === 'none' && me.mustache === 'none'));
        if (!ok) bad.push(gender + ' ' + me.hair + ' ' + me.eyes + ' ' + me.mouth);
      }
    const before = JSON.stringify(partySlots[0]);
    document.querySelector('#slots .slot [name=randomize]').click();
    const changed = JSON.stringify(partySlots[0]) !== before;
    const card = document.querySelector('#slots .slot');
    card.querySelector('[data-tab=hair]').click();
    card.querySelector('[data-lock=hairColor]').click();
    const color = partySlots[0].hairColor;
    let held = true;
    for (let i = 0; i < 40; i++) {
      card.querySelector('[name=randomize]').click();
      held = held && partySlots[0].hairColor === color;
    }
    return { bad: bad.slice(0, 3), changed, held };
  });
  check(
    rolls.bad.length === 0 && rolls.changed && rolls.held,
    'Randomize changes the look, keeps locked parts and stays within the selected gender ' + JSON.stringify(rolls)
  );

  // Start a Dungeon forest run (4 party members: Knight, Mage, Cleric, Barbarian)
  await fPage.click('#go');
  await fPage.waitForFunction(() => window.__game.state === 'play');
  await fPage.evaluate(() => {
    window.__game.paused = true;
  });

  // 2. Ctrl+W guard (keydown preventDefault + active-play beforeunload guard)
  const ctrlWRes = await fPage.evaluate(() => {
    const g = window.__game;
    const guardPlay = g.shouldGuardUnload();
    const ev = new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', ctrlKey: true, cancelable: true });
    window.dispatchEvent(ev);
    const upActive = !!keys[KB.up];
    const slideActive = crouchHeld();
    keys[KB.up] = false;
    keys.control = false;
    return { guardPlay, prevented: ev.defaultPrevented, upActive, slideActive };
  });
  check(
    ctrlWRes.guardPlay && ctrlWRes.prevented && ctrlWRes.upActive && !ctrlWRes.slideActive,
    'Ctrl+W is guarded in active play (beforeunload + keydown preventDefault, W stays active, Ctrl does not crouch) ' +
      JSON.stringify(ctrlWRes)
  );

  // 3. Spreadable forest fire + charred stumps + Water magic negation
  const fireWaterRes = await fPage.evaluate(() => {
    const g = window.__game;
    // Build a dense 7x7 tree patch in the forest so spread is deterministic and clear
    const bx = 6,
      by = 16;
    for (let y = by; y < by + 7; y++) for (let x = bx; x < bx + 7; x++) g.map[y * g.MW + x] = 2;
    g.setWeather('sunny');
    g.weather.wet = 0;
    g.fireTiles.clear();
    g.wetTiles.clear();
    // every spread roll succeeds here: left to chance, about 1 run in 60 never spread at all
    const dice = rnd;
    rnd = () => 0.05;
    g.igniteTile(bx + 3, by + 3);
    const initialFires = g.fireTiles.size;
    // Simulate 14 seconds so slower fire spreads across adjacent trees and burns the first tree to a charred stump (13)
    for (let i = 0; i < 280; i++) g.update(0.05);
    const spreadFires = g.fireTiles.size;
    let charredStumps = 0;
    for (let y = by; y < by + 7; y++) for (let x = bx; x < bx + 7; x++) if (g.map[y * g.MW + x] === 13) charredStumps++;
    // Now douse with Water magic and verify fires are extinguished & wet tiles refuse immediate re-ignition
    const putOut = g.douseFire(bx + 3.5, by + 3.5, 4.5, 14);
    const afterDouse = g.fireTiles.size;
    const wetCount = g.wetTiles.size;
    // Try to ignite a wet tree tile right after dousing
    g.map[by * g.MW + bx] = 2;
    const reignited = g.igniteTile(bx, by);
    rnd = dice;
    return { initialFires, spreadFires, charredStumps, putOut, afterDouse, wetCount, reignited };
  });
  check(
    fireWaterRes.initialFires === 1 &&
      fireWaterRes.spreadFires > 3 &&
      fireWaterRes.charredStumps >= 1 &&
      fireWaterRes.putOut > 0 &&
      fireWaterRes.afterDouse < fireWaterRes.spreadFires &&
      fireWaterRes.wetCount > 10 &&
      fireWaterRes.reignited === false,
    'forest fire spreads across trees, burns them to charred stumps, and Water magic extinguishes & wets tiles ' +
      JSON.stringify(fireWaterRes)
  );

  // 3b. Fire intensity tiers (low, med, high, xhigh), rain spread suppression, and river blocking
  const fireOverhaulRes = await fPage.evaluate(() => {
    const g = window.__game;
    const savedMap = g.map.slice();
    const tiers = Object.keys(g.FIRE_LEVELS || {});
    const hasTiers = ['low', 'med', 'high', 'xhigh'].every(t => tiers.includes(t));

    // Verify all 4 intensity tiers render cleanly
    g.fireTiles.clear();
    g.wetTiles.clear();
    const ox = 8,
      oy = 18;
    ['low', 'med', 'high', 'xhigh'].forEach((tier, k) => {
      const tx = ox + k,
        ty = oy;
      g.map[ty * g.MW + tx] = 2;
      g.seen[ty * g.MW + tx] = 1;
      g.vis[ty * g.MW + tx] = 1;
      g.fireTiles.set(ty * g.MW + tx, {
        x: tx,
        y: ty,
        life: 6,
        maxLife: 6,
        spreadT: 99,
        isTree: true,
        intensity: tier,
      });
    });
    g.render();

    // Helper: run an 8s tree-patch spread test under given weather
    const runSpread = wt => {
      const bx = 6,
        by = 16;
      for (let y = by; y < by + 7; y++) for (let x = bx; x < bx + 7; x++) g.map[y * g.MW + x] = 2;
      g.fireTiles.clear();
      g.wetTiles.clear();
      g.setWeather(wt);
      if (wt === 'sunny') g.weather.wet = 0;
      g.igniteTile(bx + 3, by + 3, true);
      // every tile that ever burned: a fire that spread may have burnt out again by the end
      const lit = new Set();
      for (let i = 0; i < 280; i++) {
        g.update(0.05);
        for (const k of g.fireTiles.keys()) lit.add(k);
      }
      return lit.size;
    };
    // the same dice in both weathers, over several fires: other things roll them too, so one dry fire can still die out
    const dice = rnd;
    const spreadOver = wt => {
      let n = 0;
      for (const seed of [1, 2, 3, 4]) {
        rnd = seededDice(seed);
        n += runSpread(wt);
      }
      return n;
    };
    const dryFires = spreadOver('sunny');
    const rainFires = spreadOver('thunder');
    rnd = dice;

    // River blocking: vertical river + diagonal bend separating burning trees from dry bank
    g.setWeather('sunny');
    g.weather.wet = 0;
    g.fireTiles.clear();
    g.wetTiles.clear();
    const rx = 20,
      ry = 16;
    for (let y = ry; y < ry + 7; y++) {
      for (let x = rx; x < rx + 7; x++) g.map[y * g.MW + x] = 2;
      g.map[y * g.MW + rx + 3] = 11; // 1-tile vertical river
    }
    // Add diagonal river step near bottom to test diagonal corner blocking
    g.map[(ry + 5) * g.MW + rx + 2] = 11;
    g.map[(ry + 6) * g.MW + rx + 4] = 11;
    // Ignite west bank (including AoE radius overlapping east bank)
    g.igniteArea(rx + 1.5, ry + 3.5, 2.8, null, 1.2);
    for (let i = 0; i < 200; i++) g.update(0.05);
    let eastBankLit = 0;
    for (let y = ry; y < ry + 7; y++) {
      for (let x = rx + 4; x < rx + 7; x++) {
        const idx = y * g.MW + x;
        if (g.map[idx] === 11) continue;
        if (g.fireTiles.has(idx) || g.map[idx] === 13 || g.map[idx] === 14) eastBankLit++;
      }
    }
    g.map.set(savedMap);
    g.fireTiles.clear();
    g.wetTiles.clear();
    g.setWeather('sunny');
    g.weather.wet = 0;
    return { hasTiers, dryFires, rainFires, eastBankLit };
  });
  check(
    fireOverhaulRes.hasTiers &&
      fireOverhaulRes.rainFires < fireOverhaulRes.dryFires &&
      fireOverhaulRes.rainFires <= Math.max(2, Math.floor(fireOverhaulRes.dryFires * 0.5)) &&
      fireOverhaulRes.eastBankLit === 0,
    'fire supports low/med/high/xhigh tiers, spreads far less in rain, and never crosses rivers ' +
      JSON.stringify(fireOverhaulRes)
  );

  // 4. Cleric Fatigue Sapping (5-tile range, +5 sta/s, -7 mana/s) + removal of C clerical button/ability
  const clericRes = await fPage.evaluate(() => {
    const g = window.__game;
    const noClericalFn = typeof g.clerical === 'undefined' && typeof window.clerical === 'undefined';
    const noClericalKey = !('clerical' in KB);
    g.setCtrl(2); // Cleric
    const cleric = g.ctrl;
    const ally = g.party[0];
    cleric.mana = 100;
    // Pressing 'c' does nothing (no mana spent, no clerical ability)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC' }));
    const manaAfterC = cleric.mana;
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'c', code: 'KeyC' }));

    // Test Fatigue Sapping within 5 tiles (place ally 4.2 tiles away: > 2 tiles Simple Heal, <= 5 tiles Fatigue Sapping)
    g.ents.length = 0; // isolate stamina measurement from AI melee swings
    cleric.spell = 'fatigue_sapping';
    cleric.hand = 'spell';
    cleric.x = 20;
    cleric.y = 20;
    ally.x = 24.2;
    ally.y = 20;
    ally.sta = 10;
    ally.staT = 5; // pause passive stamina regen so we measure pure Fatigue Sapping (+5/s)
    cleric.mana = cleric.c.mana; // start at full mana so net drain (-7/s + 4/s regen = -3/s) is exact
    const manaBeforeSap = cleric.mana;
    // Overhauled Fatigue Sapping uses the secondary world cursor (auxCursor) for AoE stamina assist
    g.setAuxCursor(ally.x, ally.y);
    g.setMouse(400, 300, true);
    for (let i = 0; i < 40; i++) {
      ally.x = 24.2;
      ally.y = 20;
      g.update(0.05);
    }
    const staAfter = ally.sta;
    const manaAfter = cleric.mana;
    // Move auxCursor out of 5-tile range (6.2 tiles away) and verify out-of-range gating
    g.setAuxCursor(cleric.x + 6.2, cleric.y);
    g.update(0.05);
    const farOutOfRange = !!(g.fatigueZone && !g.fatigueZone.inRange);
    g.setMouse(0, 0, false);
    return { noClericalFn, noClericalKey, manaAfterC, manaBeforeSap, staAfter, manaAfter, farOutOfRange };
  });
  check(
    clericRes.noClericalFn &&
      clericRes.noClericalKey &&
      clericRes.manaAfterC === 100 &&
      clericRes.staAfter >= 19.5 &&
      clericRes.manaAfter < clericRes.manaBeforeSap - 4 &&
      clericRes.farOutOfRange,
    'C clerical button/ability is completely removed and Fatigue Sapping AoE restores +5 sta/s for -7 mana/s up to 5 tiles ' +
      JSON.stringify(clericRes)
  );

  // 5. Movement: sprint + Ctrl slides, Space jump reaches >= 1.0 block up & traverses 1-block obstacle, a slide jump is only a little faster than sprinting, capped at 5x base speed
  const moveRes = await fPage.evaluate(() => {
    const g = window.__game;
    g.setCtrl(0); // Knight
    const m = g.ctrl;
    const baseSp = m.c.speed;
    // Clear an open horizontal strip & place a 1-block wall at (24, 24) to test 1-block traversal
    for (let y = 21; y <= 27; y++) for (let x = 15; x <= 32; x++) g.map[y * g.MW + x] = 0;
    g.map[24 * g.MW + 24] = 1; // 1-block obstacle
    m.x = 18;
    m.y = 24.5;
    m.vx = 0;
    m.vy = 0;
    m.z = 0;
    m.vz = 0;
    m.sta = 100;
    m.face = 0;
    // Sprint right, then hold Ctrl for 0.20s (inside the 0.25s peak window) -> should gain momentum above sprint speed
    g.setKey(KB.right, true);
    g.setKey(KB.sprint, true);
    for (let i = 0; i < 4; i++) g.update(0.05);
    const sprintSpeed = Math.hypot(m.vx, m.vy);
    g.setKey(KB.slide, true);
    for (let i = 0; i < 4; i++) g.update(0.05);
    const slideSpeed = Math.hypot(m.vx, m.vy);
    const wasSliding = m.sliding;
    // Jump out of the slide -> vertical apex >= 1.0, and the speed settles just above sprint speed in the air
    m.jumpBufT = g.MOVE.jumpBuf;
    let maxZ = 0;
    let hopSpeed = 0;
    for (let i = 0; i < 20; i++) {
      g.update(0.025);
      if (m.z > maxZ) maxZ = m.z;
      if (i === 15) hopSpeed = Math.hypot(m.vx, m.vy);
    }
    g.setKey(KB.sprint, false);
    const bhopChain = m.bhopChain;
    // Test 1-block obstacle traversal: jump right onto/over tile (24, 24)
    g.setKey(KB.slide, false);
    g.setKey(KB.right, true);
    m.x = 23.0;
    m.y = 24.5;
    m.z = 0;
    m.vz = 0;
    m.vx = baseSp * 1.5;
    m.vy = 0;
    m.jumpBufT = g.MOVE.jumpBuf;
    let landedOnBlock = false;
    for (let i = 0; i < 30; i++) {
      g.update(0.025);
      if (Math.floor(m.x) === 24 && Math.floor(m.y) === 24 && m.z >= 0.85) landedOnBlock = true;
    }
    // Test strict 5x max velocity cap even after repeated massive velocity injection
    m.vx = baseSp * 20;
    m.vy = baseSp * 20;
    g.update(0.025);
    const cappedSpeed = Math.hypot(m.vx, m.vy);
    g.setKey(KB.right, false);
    g.setKey(KB.slide, false);
    return {
      baseSp,
      sprintSpeed,
      slideSpeed,
      wasSliding,
      maxZ,
      hopSpeed,
      bhopChain,
      landedOnBlock,
      cappedSpeed,
      maxAllowed: baseSp * 5,
    };
  });
  check(
    moveRes.wasSliding &&
      moveRes.slideSpeed > moveRes.sprintSpeed * 1.25 &&
      moveRes.maxZ >= 1.0 &&
      moveRes.hopSpeed > moveRes.sprintSpeed * 1.05 &&
      moveRes.hopSpeed < moveRes.sprintSpeed * 1.4 &&
      moveRes.bhopChain >= 1 &&
      moveRes.landedOnBlock &&
      moveRes.cappedSpeed <= moveRes.maxAllowed + 1e-6,
    'movement: sprint + Ctrl slides, Space jumps >=1 block & traverses 1-block obstacle, slide jump is a little faster than sprinting, capped at 5x speed ' +
      JSON.stringify(moveRes)
  );

  await fPage.close();
};
