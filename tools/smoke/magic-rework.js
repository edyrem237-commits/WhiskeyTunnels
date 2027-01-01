const fs = require('fs');
const path = require('path');

/** Magic rework smoke test: Codex math, fallbacks, specials, cooldowns, wheel rules, recharge cap, saves, MP sync, AI, tuning, UI + screenshots. */
module.exports = async ({ browser, base, check, watch, shots, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'magic-rework');
  page.on('pageerror', e => failures.push('magic-rework pageerror: ' + e.message));
  await page.goto(base + 'index.html?stage=devtest&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => window.__game && window.AttackMath && window.WT_MP && window.WT_DEFAULTS.spells,
    null,
    {
      timeout: 30000,
    }
  );

  const out = await page.evaluate(() => {
    const res = [];
    const ok = (name, cond, detail) => res.push({ name, ok: !!cond, detail });
    const D = window.WT_DEFAULTS;
    const SP = D.spells;
    const step = s => {
      for (let t = 0; t < s; t += 1 / 60) window.__game.update(1 / 60);
    };

    // 1. Codex math: Rubble Revolver includes mana regen; Flamethrower & Firewall include burst/duration + cooldown
    const cat = AttackMath.buildCatalog();
    const byId = Object.fromEntries(cat.attacks.map(a => [a.id, a]));
    const earth = byId['spell:earth'];
    const flame = byId['spell:firebolt'];
    const wall = byId['spell:firewall'];
    const fb = byId['spell:fire_bolt'];
    const sm = byId['spell:smite'];
    ok(
      'Codex math accounts for mana regen on non-cooldown spells (Rubble Revolver) and models special burst/cooldown',
      earth.dummyDps.line[1].sustained < earth.dummyDps.line[1].burst &&
        flame.dummyDps.line[1].burst === 45 &&
        flame.dummyDps.line[1].sustained < 10 &&
        wall.dummyDps.line[1].burst === 24 &&
        wall.dummyDps.line[1].sustained <= 8 &&
        flame.tags.includes('special') &&
        wall.tags.includes('special'),
      {
        earth: earth.dummyDps.line[1],
        flame: flame.dummyDps.line[1],
        wall: wall.dummyDps.line[1],
      }
    );

    // 2. Fallbacks: Firebolt & Smite 0 mana; Smite starter for clerical classes & old saves; AI Smite at 0 mana
    const cleric = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Female' }, true);
    const oldClericSave = JSON.parse(JSON.stringify(pickKeys(cleric, MEMBER_SAVED)));
    delete oldClericSave.known.smite;
    oldClericSave.slots = ['simple_heal', null, null, null, null, null, null, null];
    oldClericSave.mem = [];
    oldClericSave.storyId = 'player';
    oldClericSave.hp = oldClericSave.maxhp || 85;
    oldClericSave.c = { ...cleric.c };
    oldClericSave.eq = { ...cleric.eq };
    oldClericSave.rts = { ...cleric.rts };
    oldClericSave.mul = { ...cleric.mul };
    oldClericSave.add = { ...cleric.add };
    oldClericSave.abilities = { ...cleric.abilities };
    oldClericSave.ranks = {};
    oldClericSave.inv = [];
    const restoredCleric = restoreMember(oldClericSave);
    cleric.mana = 0;
    cleric.spellCd = {};
    ok(
      'Firebolt (0 mana, 24 dmg, 1.5s cd) and Smite (starter, 0 mana, 1.2s cd, brandPool 9) work on new/old saves and AI at 0 mana',
      SP.fire_bolt.mana === 0 &&
        SP.fire_bolt.damage === 24 &&
        SP.fire_bolt.cooldown === 1.5 &&
        SP.smite.starter === true &&
        SP.smite.mana === 0 &&
        SP.smite.cooldown === 1.2 &&
        SP.smite.brandPool === 9 &&
        fb.cost.amount === 0 &&
        sm.cost.amount === 0 &&
        !!restoredCleric.known.smite &&
        restoredCleric.slots.includes('smite') &&
        aiCanCast(cleric, 'smite', 18),
      {
        fbCost: fb.cost.amount,
        smCost: sm.cost.amount,
        restoredSmite: !!restoredCleric.known.smite,
        aiSmiteAt0: aiCanCast(cleric, 'smite', 18),
      }
    );

    // 3. Specials data & Flamethrower 4s max burst, 20s cd from burst end, <= 6 targets
    window.WT_DEV.load('arena', { cls: 'mage', level: 10 });
    window.__game.paused = true;
    const m = ctrl;
    window.WT_DEV.allSpells(m);
    m.mana = m.c.mana = 500;
    m.spellCd = {};
    ents = [];
    for (let i = 0; i < 10; i++) {
      spawnEnemy('zombie', m.x + 2 + (i % 5) * 0.6, m.y + (Math.floor(i / 5) - 0.5) * 0.5, 1);
      ents[ents.length - 1].hp = ents[ents.length - 1].maxhp = 5000;
      ents[ents.length - 1].spd = 0;
    }
    const streamHits = inStream(m, 0, SP.firebolt);
    const cdBeforeEnd = (() => {
      heldCast(m, 'firebolt', m.x + 4, m.y, m.z || 0);
      step(1.0);
      const mid = spellCdLeft(m, 'firebolt');
      const stillCh = !!m.channel;
      step(3.2);
      return { mid, stillCh, afterCh: !!m.channel, cdAfter: spellCdLeft(m, 'firebolt') };
    })();
    ok(
      'Flamethrower hits <= 6 targets, holds full 4s burst, starts 20s cd when burst ends',
      streamHits.length <= 6 &&
        cdBeforeEnd.mid === 0 &&
        cdBeforeEnd.stillCh &&
        !cdBeforeEnd.afterCh &&
        cdBeforeEnd.cdAfter > 18 &&
        cdBeforeEnd.cdAfter <= 20,
      { streamHits: streamHits.length, ...cdBeforeEnd }
    );

    // 4. Firewall: 24 dmg/s, 4 mp/tile, <= 8 tiles, 1 wall at a time, 18s cd from release
    m.spellCd = {};
    m.mana = 500;
    zones = [];
    fireLay = null;
    const prevCursorWorld = window.cursorWorld;
    let fakeCursor = { x: m.x + 1, y: m.y, z: 0 };
    window.cursorWorld = () => fakeCursor;
    layFire(m, 0.016);
    for (let dx = 1.5; dx <= 11; dx += 0.5) {
      fakeCursor = { x: m.x + Math.min(dx, 7.5), y: m.y + (dx > 7.5 ? dx - 7.5 : 0), z: 0 };
      layFire(m, 0.016);
    }
    const wall1Len = fireLay ? fireLay.len : 0;
    const wall1Pts = fireLay ? fireLay.pts.length : 0;
    const wallCdDuring = spellCdLeft(m, 'firewall');
    endFirewall();
    const wallCdAfter = spellCdLeft(m, 'firewall');
    m.spellCd = {};
    fakeCursor = { x: m.x + 1, y: m.y + 2, z: 0 };
    layFire(m, 0.016);
    const wallCount = zones.filter(z => z.kind === 'fire' && z.src === m).length;
    endFirewall();
    window.cursorWorld = prevCursorWorld;
    ok(
      'Firewall caps length at 8 tiles, keeps 1 wall at a time, and starts 18s cd on release',
      wall1Len <= 8.05 &&
        wall1Pts > 5 &&
        wallCdDuring === 0 &&
        wallCdAfter > 17.5 &&
        wallCdAfter <= 18 &&
        wallCount === 1,
      { wall1Len: +wall1Len.toFixed(2), wall1Pts, wallCdDuring, wallCdAfter, wallCount }
    );

    // 5. Lightning (130, 14mp, 10s cd) & Fireball (120, 20mp, 12s cd)
    m.spellCd = {};
    m.mana = 500;
    ents = [];
    const castL = castSpell(m, 'lightning', m.x + 4, m.y, m.z || 0);
    const lCd = spellCdLeft(m, 'lightning');
    const lBlocked = castSpell(m, 'lightning', m.x + 4, m.y, m.z || 0);
    const castF = castSpell(m, 'fireball', m.x + 4, m.y, m.z || 0);
    const fCd = spellCdLeft(m, 'fireball');
    const fBlocked = castSpell(m, 'fireball', m.x + 4, m.y, m.z || 0);
    ok(
      'Lightning (130/14/10s) and Fireball (120/20/12s) apply independent cooldowns with no shared lockout',
      SP.lightning.damage === 130 &&
        SP.lightning.mana === 14 &&
        SP.lightning.cooldown === 10 &&
        SP.fireball.damage === 120 &&
        SP.fireball.mana === 20 &&
        SP.fireball.cooldown === 12 &&
        castL &&
        lCd > 9 &&
        !lBlocked &&
        castF &&
        fCd > 11 &&
        !fBlocked,
      { castL, lCd, lBlocked, castF, fCd, fBlocked }
    );

    // 6. Wheel special limits (0/1/2), out-of-combat swap, cooldown persistence, old-save trimming
    const mkMage = lv => {
      const x = makeMember({ cid: 'mage', subclass: 'mage', gender: 'Unspecified' }, false);
      setMemberLevel(x, lv);
      window.WT_DEV.allSpells(x);
      return x;
    };
    const m1 = mkMage(1),
      m5 = mkMage(5),
      m9 = mkMage(9);
    const lims = [maxWheelSpecials(m1), maxWheelSpecials(m5), maxWheelSpecials(m9)];
    const counts = [wheelSpecialCount(m1), wheelSpecialCount(m5), wheelSpecialCount(m9)];
    // Swap blocked near enemy, allowed when clear, keeps cooldown
    ents = [];
    m9.spellCd = { fireball: 9.5, lightning: 5 };
    const slotSp = m9.slots.findIndex(isSpecialSpell);
    const otherSp = m9.mem.find(isSpecialSpell);
    spawnEnemy('zombie', m9.x + 3, m9.y, 1);
    const blockedNear = placeSpell(m9, otherSp, slotSp);
    ents = [];
    const allowedFar = placeSpell(m9, otherSp, slotSp);
    const keptCd = m9.spellCd.fireball === 9.5 && m9.spellCd.lightning === 5;
    // Old save with 4 specials at lv5 trims to 1 and keeps spellCd
    const rawOld = JSON.parse(JSON.stringify(pickKeys(m5, MEMBER_SAVED)));
    rawOld.storyId = 'player';
    rawOld.hp = rawOld.maxhp || 70;
    rawOld.slots = ['fire_bolt', 'firebolt', 'firewall', 'lightning', 'fireball', 'water', 'air', 'earth'];
    rawOld.mem = [];
    rawOld.spellCd = { fireball: 7.2, firewall: 4.5 };
    rawOld.c = { ...m5.c };
    rawOld.eq = { ...m5.eq };
    rawOld.rts = { ...m5.rts };
    rawOld.mul = { ...m5.mul };
    rawOld.add = { ...m5.add };
    rawOld.abilities = { ...m5.abilities };
    rawOld.ranks = {};
    rawOld.inv = [];
    const trimmed = restoreMember(rawOld);
    ok(
      'Wheel limits specials (0/1/2 at lv1/5/9), blocks swaps near enemies, keeps cooldowns, and trims old saves',
      lims.join() === '0,1,2' &&
        counts.join() === '0,1,2' &&
        !blockedNear &&
        allowedFar &&
        keptCd &&
        wheelSpecialCount(trimmed) === 1 &&
        trimmed.mem.filter(isSpecialSpell).length === 3 &&
        Math.abs(trimmed.spellCd.fireball - 7.2) < 0.01 &&
        Math.abs(trimmed.spellCd.firewall - 4.5) < 0.01,
      {
        lims,
        counts,
        blockedNear,
        allowedFar,
        keptCd,
        trimmedWheel: wheelSpecialCount(trimmed),
        trimmedMem: trimmed.mem.filter(isSpecialSpell).length,
      }
    );

    // 7. +40% spell recharge bonus cap (real stacking + hard cap)
    const prevTune = window.tuneOf;
    const prevTunes = m9.tunes;
    const prevPathSk = m9.pathSk;
    m9.tunes = { rhythm: { id: 'snare', t: 5 } };
    m9.pathSk = { closeCasting: true };
    ents = [];
    spawnEnemy('zombie', m9.x + 1, m9.y, 1);
    const stackedBonus = spellRechargeBonus(m9);
    const expectedStacked = Math.min(0.4, tuneOf(m9, 'quick') + closeCast(m9));
    window.tuneOf = (who, k) => (k === 'quick' ? 0.55 : 0);
    const cappedBonus = spellRechargeBonus(m9);
    const cappedRate = spellRechargeRate(m9);
    window.tuneOf = prevTune;
    m9.tunes = prevTunes;
    m9.pathSk = prevPathSk;
    ents = [];
    ok(
      'Spell recharge speed bonus stacks and caps at +40%',
      stackedBonus > 0 &&
        Math.abs(stackedBonus - expectedStacked) < 1e-6 &&
        Math.abs(cappedBonus - 0.4) < 1e-6 &&
        Math.abs(cappedRate - 1.4) < 1e-6,
      {
        stackedBonus,
        expectedStacked,
        cappedBonus,
        cappedRate,
      }
    );

    // 8. MP guest receives spellCd
    m.spellCd = { fireball: 8.4, lightning: 3.1 };
    m.prayerCd = 12.2;
    party = [m];
    const packed = packPaths();
    const gM = makeMember({ cid: 'mage', subclass: 'mage', gender: 'Unspecified' }, false);
    party = [gM];
    applyPaths(packed);
    ok(
      'Multiplayer snapshot syncs active spell and prayer cooldowns to guests',
      Math.abs((gM.spellCd.fireball || 0) - 8.4) < 0.05 &&
        Math.abs((gM.spellCd.lightning || 0) - 3.1) < 0.05 &&
        Math.abs((gM.prayerCd || 0) - 12.2) < 0.05,
      { spellCd: gM.spellCd, prayerCd: gM.prayerCd }
    );
    party = [m];

    // 9. Tuning & support: Stream (10 dps, kb 7), Simple Heal (+0.15/s per level above 1), Turn Undead radius 4.5
    const cl1 = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Female' }, false);
    const cl11 = makeMember({ cid: 'cleric', subclass: 'cleric', gender: 'Female' }, false);
    setMemberLevel(cl11, 11);
    ok(
      'Stream is 10 dps / 7 kb, Simple Heal gains +0.15/s per level above 1, Turn Undead radius is 4.5 tiles',
      SP.stream.damagePerSecond === 10 &&
        SP.stream.knockback === 7 &&
        Math.abs(healRateOf(cl1, SP.simple_heal) - 2.5) < 1e-6 &&
        Math.abs(healRateOf(cl11, SP.simple_heal) - 4.0) < 1e-6 &&
        Math.abs(TURN_UNDEAD.radius * ((D.levels.spike && D.levels.spike.turnUndeadRadius) || 1.5) - 4.5) < 1e-6,
      {
        streamDps: SP.stream.damagePerSecond,
        streamKb: SP.stream.knockback,
        healLv1: healRateOf(cl1, SP.simple_heal),
        healLv11: healRateOf(cl11, SP.simple_heal),
        turnRadius: TURN_UNDEAD.radius * ((D.levels.spike && D.levels.spike.turnUndeadRadius) || 1.5),
      }
    );

    // 10. AI mage rules: no special on <5 foes; casts special on boss or 5+; never firewall
    const ai = makeMember({ cid: 'mage', subclass: 'mage', gender: 'Unspecified' }, true);
    setMemberLevel(ai, 10);
    window.WT_DEV.allSpells(ai);
    ai.x = m.x;
    ai.y = m.y;
    ai.mana = 500;
    ai.spellCd = {};
    ai.castT = 0;
    ents = [];
    party = [m, ai];
    spawnEnemy('zombie', ai.x + 4, ai.y, 1);
    updateMember(ai, 0.05);
    const aiLowSpecCd =
      spellCdLeft(ai, 'fireball') +
      spellCdLeft(ai, 'lightning') +
      spellCdLeft(ai, 'firewall') +
      (ai.channel && ai.channel.id === 'firebolt' ? 1 : 0);
    ai.channel = null;
    ai.castT = 0;
    ai.spellCd = {};
    ai.mana = 500;
    ents = [];
    for (let i = 0; i < 6; i++) {
      spawnEnemy('zombie', ai.x + 4 + (i % 3) * 0.4, ai.y + (Math.floor(i / 3) - 0.5) * 0.5, 1);
      ents[ents.length - 1].hp = ents[ents.length - 1].maxhp = 5000;
    }
    updateMember(ai, 0.05);
    const aiCrowdSpec =
      spellCdLeft(ai, 'fireball') > 0 ||
      spellCdLeft(ai, 'lightning') > 0 ||
      (ai.channel && ai.channel.id === 'firebolt');
    const aiNoWall = spellCdLeft(ai, 'firewall') === 0;
    ok(
      'AI mage saves specials for 5+ foes/boss, includes Lightning, never casts Firewall',
      aiLowSpecCd === 0 && aiCrowdSpec && aiNoWall,
      { aiLowSpecCd, aiCrowdSpec, aiNoWall, ch: ai.channel && ai.channel.id }
    );

    return res;
  });

  for (const r of out) check(r.ok, r.name + ' ' + JSON.stringify(r.detail));

  // Visual proof captures + keyboard test
  await page.evaluate(() => {
    window.WT_DEV.load('arena', { cls: 'mage', level: 10 });
    window.__game.paused = true;
    window.WT_DEV.allSpells(ctrl);
    ents = [];
    ctrl.spell = 'fireball';
    ctrl.hand = 'spell';
    ctrl.spellCd = { fireball: 8.2, firebolt: 14.5 };
    window.__game.render();
  });
  const shotPath = name => path.join(shots, name);
  await page.screenshot({ path: shotPath('magic-hud.png') });

  await page.keyboard.press('e');
  await page.waitForFunction(() => !!radial, null, { timeout: 5000 });
  await page.keyboard.press('ArrowRight');
  await page.evaluate(() => window.__game.render());
  await page.screenshot({ path: shotPath('magic-wheel.png') });

  // Keyboard selection 1 picks slot 0
  await page.keyboard.press('1');
  const kbPicked = await page.evaluate(() => !radial && ctrl.spell === ctrl.slots[0]);
  check(kbPicked, 'keyboard 1-8 selects spell directly on the wheel');

  await page.evaluate(() => {
    openSpellList();
    window.__game.render();
  });
  await page.screenshot({ path: shotPath('magic-list.png') });

  // Verify enemy-near lock banner renders cleanly
  await page.evaluate(() => {
    spawnEnemy('zombie', ctrl.x + 3, ctrl.y, 1);
    window.__game.render();
  });
  await page.screenshot({ path: shotPath('magic-list-locked.png') });

  // Codex Magic view screenshot
  await page.evaluate(() => {
    closeSpellList();
    window.codexOpen && window.codexOpen('magic');
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: shotPath('magic-codex.png') });

  await page.close();
  // Ensure shots dir exists (already created by runner)
  if (!fs.existsSync(shotPath('magic-hud.png'))) check(false, 'magic-hud screenshot was written');
};
