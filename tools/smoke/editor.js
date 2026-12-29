const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check, watch, shots, root }) => {
  // ---- editor ----
  const ed = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(ed, 'editor');
  await ed.goto(base + 'editor.html');
  await ed.waitForSelector('#forms *', { timeout: 15000 });
  for (const tab of ['gallery', 'maps', 'anims', 'cutscenes', 'sounds', 'changes', 'stats']) {
    await ed.click('nav button[data-tab="' + tab + '"]');
    await ed.waitForTimeout(150);
  }
  await ed.click('[data-tab="characters"]');
  await ed.waitForSelector('#charprimary');
  const character = await ed.evaluate(() => {
    const { dolls, draw } = characterFrame.contentWindow.characterStudio;
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 760;
    const settings = {
      dir: 2,
      cid: 'knight',
      action: 'idle',
      expression: 'auto',
      primary: 'iron_sword',
      secondary: 'dagger',
    };
    const all = dolls.directions.every((_, i) => dolls.facing(((i - 1) * Math.PI) / 4, null) === i);
    const first = draw(canvas, settings, 1);
    const design = dolls.empty();
    design.views[2].primary = [9, -6];
    dolls.load(JSON.parse(JSON.stringify(design)));
    const next = draw(canvas, settings, 1);
    const moved =
      Math.abs(next.points.primary[0] - first.points.primary[0] - first.scale * 9) < 0.01 &&
      Math.abs(next.points.primary[1] - first.points.primary[1] + first.scale * 6) < 0.01;
    for (const action of ['aim', 'reload', 'bayonet', 'fire', 'block', 'thrust', 'dual wield', 'holster'])
      draw(
        canvas,
        {
          ...settings,
          action,
          primary: ['aim', 'reload', 'bayonet', 'fire'].includes(action) ? 'musket' : 'iron_sword',
        },
        1.2
      );
    dolls.load(dolls.empty());
    const turntableViews = new Set();
    for (let frame = 0; frame < 48; frame++) {
      const result = draw(canvas, { ...settings, action: '360° turntable' }, frame / 16);
      turntableViews.add(result.caption);
    }
    const sixViews = [...turntableViews].sort().join() === 'N,NE,NW,S,SE,SW';
    const noSideView = [0, 4].every(index => {
      const angle = ((index - 1) * Math.PI) / 4;
      return ![0, 4].includes(dolls.spriteFacing(angle, index));
    });
    return (
      all &&
      moved &&
      sixViews &&
      noSideView &&
      dolls.facing(Math.PI * 0.14, 1) === 1 &&
      dolls.facing(Math.PI * 0.16, 1) === 2
    );
  });
  check(
    character,
    'Character Designer renders combat, eight authoring slots, a six-view turntable and JSON grip offsets'
  );
  const png = await ed.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 192;
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#346332';
    pen.fillRect(42, 95, 44, 60);
    return canvas.toDataURL();
  });
  await ed.setInputFiles('#charPNG', {
    name: 'coat.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png.split(',')[1], 'base64'),
  });
  await ed.waitForFunction(() => document.getElementById('charInfo').textContent.includes('custom PNG'));
  await ed.click('#charSave');
  check(
    await ed.evaluate(src => {
      const { dolls } = characterFrame.contentWindow.characterStudio;
      const stored = JSON.parse(localStorage.getItem(dolls.key));
      localStorage.removeItem(dolls.key);
      return stored.views[2].art.clothing === src && !stored.views[1].art.clothing;
    }, png),
    'Character Designer saves a PNG only for the selected layer and direction'
  );
  await ed.click('#charSheet summary');
  await ed.waitForFunction(() => document.getElementById('charSheetStatus').textContent); // the toggle event comes later
  const lineup = await ed.locator('#charSheetStatus').textContent();
  await ed.selectOption('#charSheetMode', 'hair');
  const hairCount = await ed.locator('#charSheetStatus').textContent();
  await ed.selectOption('#charSheetMode', 'turnaround');
  const turnCount = await ed.locator('#charSheetStatus').textContent();
  const reference = () => ed.locator('#charSheetCanvas').evaluate(canvas => canvas.toDataURL());
  const beforeRefresh = await reference();
  await ed.selectOption('#charcid', 'ranger');
  await ed.click('#charSheetRefresh');
  const afterRefresh = await reference();
  const [sheetPNG] = await Promise.all([ed.waitForEvent('download'), ed.click('#charSheetPNG')]);
  check(
    lineup === '16 views' &&
      hairCount === '150 views' &&
      turnCount === '6 views' &&
      beforeRefresh !== afterRefresh &&
      sheetPNG.suggestedFilename() === 'whiskeytunnels-character-turnaround.png' &&
      (await sheetPNG.failure()) === null,
    'Character creation sheet shows the lineup, hairstyles and current turnaround, refreshes and downloads PNG'
  );
  await ed.screenshot({ path: path.join(shots, 'character-designer.png') });
  await ed.click('[data-tab="sounds"]');
  await ed.click('#sndList .snd button.go'); // preview the first sound
  await ed.waitForTimeout(400);
  check((await ed.$$('#sndList .snd')).length > 40, 'editor Sounds tab lists the sounds');
  await ed.screenshot({ path: path.join(shots, '5-editor-sounds.png') });
  await ed.click('nav button[data-tab="stats"]');
  await ed.click('#check');
  const report = await ed.textContent('#problems');
  check(/No problems found/.test(report), 'editor Check finds no problems: ' + report.slice(0, 120));
  await ed.screenshot({ path: path.join(shots, '4-editor.png') });

  // Author two class-specific boards, then test cross-tab notes and a real JSON download.
  await ed.click('[data-tab="skills"]');
  await ed.selectOption('#draftClass', 'ranger');
  const board = ed.locator('#draftCanvas');
  await board.click({ position: { x: 100, y: 110 } });
  await ed.fill('#draftName', 'Scout');
  await ed.fill('#draftEntry', 'Spot hidden paths');
  await board.click({ position: { x: 260, y: 220 } });
  await ed.fill('#draftName', 'Tracker');
  await ed.fill('#draftLevel', '3');
  await board.locator('button').first().click();
  await ed.click('#draftConnect');
  await board.locator('button').last().click();
  check((await ed.locator('#draftLines line').count()) === 1, 'tree dots can be connected');
  await ed.selectOption('#draftBoard', 'skills');
  await board.click({ position: { x: 140, y: 140 } });
  await ed.fill('#draftEntry', 'Active tracking skill');
  await ed.selectOption('#draftClass', 'knight');
  check((await board.locator('button').count()) === 0, 'drafts are isolated by class');
  await ed.selectOption('#draftClass', 'ranger');
  const [god] = await Promise.all([ed.context().waitForEvent('page'), ed.click('#draftRun')]);
  watch(god, 'godmode');
  await god.waitForSelector('#godClass:not(:empty)');
  await god.click('#levelNext');
  await god.fill('#levelNote', 'Level two');
  await god.click('#floorNext');
  await god.fill('#floorNote', 'First floor');
  await god.click('#floorNext');
  await god.click('#floorBack');
  await god.click('#levelBack');
  await god.click('#levelNext');
  check(
    (await god.inputValue('#levelNote')) === 'Level two' && (await god.inputValue('#floorNote')) === 'First floor',
    'level and floor notes survive navigation'
  );
  await god.keyboard.press('u');
  check(
    await god.evaluate(() => {
      const hp = ctrl.hp;
      damage(ctrl, 9999, ctrl);
      return (
        skillsOpen &&
        godmode &&
        ctrl.cid === 'ranger' &&
        ctrl.level === 2 &&
        ctrl.points === 1 &&
        depth === 1 &&
        ctrl.hp === hp
      );
    }),
    'U opens skills on an invulnerable Ranger at the selected level and floor'
  );
  const [file] = await Promise.all([ed.waitForEvent('download'), ed.click('#draftExport')]);
  const draft = JSON.parse(fs.readFileSync(await file.path(), 'utf8')).classes.ranger;
  check(
    draft.tree.nodes[1].level === 3 &&
      draft.tree.links[0].from === 1 &&
      draft.tree.links[0].to === 2 &&
      draft.skills.nodes[0].entry === 'Active tracking skill' &&
      draft.notes.levels[2] === 'Level two' &&
      draft.notes.floors[1] === 'First floor',
    'skill export includes nodes, links, class skills and Godmode notes'
  );
  await god.close();

  // --- New feature checks: Galvanian Knight skill tree + Sword Flurry, musket smoke/recoil/audio, universal Ctrl+Z ---
  // 1. Editor universal Ctrl+Z / Ctrl+Y across Stats, Sounds, and Skills (plus preloaded Knight tree)
  await ed.click('nav button[data-tab="skills"]');
  await ed.selectOption('#draftClass', 'knight');
  await ed.selectOption('#draftBoard', 'tree');
  check((await board.locator('button').count()) === 25, 'Galvanian Knight tree loads 25 nodes from data/skills.json');
  check((await ed.locator('#draftLines line').count()) === 24, 'Galvanian Knight tree loads 24 unlock links');
  await board.click({ position: { x: 180, y: 120 } });
  check((await board.locator('button').count()) === 26, 'placing a skill dot adds a node');
  await ed.keyboard.press('Control+z');
  check(
    (await board.locator('button').count()) === 25,
    'Ctrl+Z undoes placing a skill dot even when Name auto-focused'
  );
  await ed.keyboard.press('Control+y');
  check((await board.locator('button').count()) === 26, 'Ctrl+Y redoes placing the skill dot');
  await ed.keyboard.press('Control+z');

  // Stats tab Ctrl+Z / Ctrl+Y
  await ed.click('nav button[data-tab="stats"]');
  const firstNum = ed.locator('#forms input[type="number"]').first();
  const origStat = await firstNum.inputValue();
  const changedStat = String(Number(origStat) + 1);
  await firstNum.fill(changedStat);
  await firstNum.blur();
  await ed.waitForTimeout(420);
  await ed.keyboard.press('Control+z');
  check((await firstNum.inputValue()) === origStat, 'Ctrl+Z undoes a Stats tab edit');
  await ed.keyboard.press('Control+y');
  check((await firstNum.inputValue()) === changedStat, 'Ctrl+Y redoes a Stats tab edit');
  await ed.keyboard.press('Control+z');

  // Sounds tab Ctrl+Z / Ctrl+Y + musket_shot presence
  await ed.click('nav button[data-tab="sounds"]');
  check(
    await ed.evaluate(() =>
      Boolean(
        WT_SOUNDS_DEFAULT.sounds.musket_shot &&
        WT_synth(WT_SOUNDS_DEFAULT.sounds.musket_shot.synth, 22050, 1, false).length > 0
      )
    ),
    'musket_shot sound exists and synthesizes cleanly'
  );
  const sndNum = ed.locator('#sndList input[type="number"]').first();
  const origSnd = await sndNum.inputValue();
  const changedSnd = String(Math.round((Number(origSnd) + 0.1) * 100) / 100);
  await sndNum.fill(changedSnd);
  await sndNum.blur();
  await ed.waitForTimeout(420);
  await ed.keyboard.press('Control+z');
  check((await sndNum.inputValue()) === origSnd, 'Ctrl+Z undoes a Sounds tab edit');
  await ed.keyboard.press('Control+y');
  check((await sndNum.inputValue()) === changedSnd, 'Ctrl+Y redoes a Sounds tab edit');
  await ed.keyboard.press('Control+z');

  // 2. Galvanian Knight skill tree, Sword Flurry (V), Godmode notes Ctrl+Z, and Musket smoke + recoil
  await ed.click('nav button[data-tab="skills"]');
  await ed.selectOption('#draftClass', 'knight');
  const [godKnight] = await Promise.all([ed.context().waitForEvent('page'), ed.click('#draftRun')]);
  watch(godKnight, 'godmode-knight');
  await godKnight.waitForSelector('#godClass:not(:empty)');
  // Test Godmode notes Ctrl+Z / Ctrl+Y
  await godKnight.fill('#levelNote', 'Knight note undo test');
  await godKnight.locator('#levelNote').blur();
  await godKnight.waitForTimeout(420);
  await godKnight.keyboard.press('Control+z');
  check((await godKnight.inputValue('#levelNote')) === '', 'Ctrl+Z undoes a Godmode note edit');
  await godKnight.keyboard.press('Control+y');
  check((await godKnight.inputValue('#levelNote')) === 'Knight note undo test', 'Ctrl+Y redoes a Godmode note edit');

  // Polished data/skills.json: the 25-node Knight tree to level 20, keeps the designer's nodes, no dev-note parentheticals
  const skillsFile = JSON.parse(fs.readFileSync(path.join(root, 'data/skills.json'), 'utf8')).classes.knight.tree;
  check(
    skillsFile.nodes.length === 25 &&
      skillsFile.nodes.some(n => n.id === 20) &&
      skillsFile.links.some(e => e.from === 11 && e.to === 20) &&
      skillsFile.nextId === 41 &&
      skillsFile.nodes.every(n => n.entry && !/\(\s*(add\b|press v\b)/i.test(n.entry)) &&
      skillsFile.nodes.every(n => n.level >= 1 && n.level <= 20) &&
      skillsFile.nodes.some(n => n.level === 20) &&
      skillsFile.nodes.find(n => n.id === 1).name === 'Knightly Training' &&
      skillsFile.nodes.find(n => n.id === 2).level === 2 &&
      skillsFile.nodes.find(n => n.id === 14).level === 3 &&
      skillsFile.nodes.find(n => n.id === 11).entry === '+5% Damage',
    'data/skills.json has the 25-node Knight tree to level 20 incl. Node 20 and link 11 -> 20, with no dev-note parentheticals'
  );

  // Level up Knight to level 4 (3 skill points) and check level gates on Node 2 (LV 2) and Node 14 (LV 3)
  await godKnight.keyboard.press('u');
  const levelGate = await godKnight.evaluate(() => {
    const tree = classSkillTree('knight');
    const n1 = tree.nodes.find(n => n.id === 1);
    const n2 = tree.nodes.find(n => n.id === 2);
    ctrl.points = 5;
    const buy1 = buyTreeNode(ctrl, tree, n1);
    const early2 = buyTreeNode(ctrl, tree, n2); // level 1 < 2
    return { buy1, early2, level: ctrl.level };
  });
  await godKnight.click('#levelNext');
  await godKnight.click('#levelNext');
  await godKnight.click('#levelNext');
  const knightTreeResult = await godKnight.evaluate(() => {
    const tree = classSkillTree('knight');
    const n2 = tree.nodes.find(n => n.id === 2);
    const n11 = tree.nodes.find(n => n.id === 11);
    const n12 = tree.nodes.find(n => n.id === 12);
    const n14 = tree.nodes.find(n => n.id === 14);
    const n20 = tree.nodes.find(n => n.id === 20);
    ctrl.points = 5;
    const staBefore = maxSta(ctrl);
    const earlyBuy14 = buyTreeNode(ctrl, tree, n14);
    const buy2 = buyTreeNode(ctrl, tree, n2);
    const early20 = buyTreeNode(ctrl, tree, n20); // needs Node 11
    const parryBefore = ctrl.add.parryWindow;
    const buyGuard = buyTreeNode(ctrl, tree, n12);
    const parryGain = ctrl.add.parryWindow - parryBefore;
    const dmgBefore = ctrl.mul.damage;
    const buy11 = buyTreeNode(ctrl, tree, n11);
    const dmgGain = ctrl.mul.damage - dmgBefore;
    ctrl.level = 2;
    const lowLevel14 = buyTreeNode(ctrl, tree, n14); // level 2 < 3
    ctrl.level = 4;
    const buy14 = buyTreeNode(ctrl, tree, n14);
    const activeAfter14 = activeAbility(ctrl);
    const buy20 = buyTreeNode(ctrl, tree, n20);
    const staAfter = maxSta(ctrl);
    return {
      earlyBuy14,
      buy2,
      early20,
      buyGuard,
      parryGain,
      buy11,
      dmgGain,
      lowLevel14,
      buy14,
      activeAfter14,
      buy20,
      staRegenBonus: ctrl.add.staminaRegen,
      swordDmgBonus: ctrl.mul.swordDamage,
      atkSpeedBonus: ctrl.mul.attackSpeed,
      staMul: ctrl.mul.stamina,
      staIncreased: staAfter > staBefore,
      unlockedFlurry: ctrl.abilities.swordFlurry,
      unlockedDual: ctrl.abilities.dualWield,
      activeBoth: activeAbility(ctrl),
      dbg: [lowLevel14, ctrl.level, ctrl.points],
    };
  });
  check(
    levelGate.buy1 && !levelGate.early2 && levelGate.level === 1,
    'Node 2 (level 2) cannot be learned at character level 1'
  );
  check(
    !knightTreeResult.earlyBuy14 &&
      knightTreeResult.buy2 &&
      !knightTreeResult.early20 &&
      knightTreeResult.buyGuard &&
      Math.abs(knightTreeResult.parryGain - 0.05) < 1e-6 &&
      knightTreeResult.buy11 &&
      Math.abs(knightTreeResult.dmgGain - 0.05) < 1e-6 &&
      !knightTreeResult.lowLevel14 &&
      knightTreeResult.buy14 &&
      knightTreeResult.buy20 &&
      knightTreeResult.staRegenBonus === 5 &&
      Math.abs(knightTreeResult.swordDmgBonus - 0.25) < 1e-6 &&
      Math.abs(knightTreeResult.atkSpeedBonus - 0.25) < 1e-6 &&
      Math.abs(knightTreeResult.staMul - 0.15) < 1e-6 &&
      knightTreeResult.staIncreased &&
      knightTreeResult.unlockedFlurry &&
      knightTreeResult.unlockedDual &&
      knightTreeResult.activeAfter14 === 'swordFlurry' &&
      knightTreeResult.activeBoth === 'swordFlurry',
    'Galvanian Knight skill tree enforces unlock order and level gates, applies stats (Guard +0.05s parry window, Node 11 +5% damage), and unlocks Sword Flurry + Dual Wield ' +
      JSON.stringify(knightTreeResult)
  );
  await godKnight.keyboard.press('u');

  // Trigger Sword Flurry on V with sword equipped, verify 15 thrusts within 1s, 35% damage, 17s cooldown, and sword-only rule
  const flurryResult = await godKnight.evaluate(() => {
    ctrl.face = 0;
    ctrl.sta = maxSta(ctrl);
    startSwing(ctrl, 'thrust');
    // the first step of the sword combo has its own share of a plain swing's damage
    const normalDmg = ctrl.atk ? ctrl.atk.dmg / ctrl.atk.fig.damage : 0;
    ctrl.atk = null;
    const triggered = triggerAbility(ctrl);
    const firstDmg = ctrl.atk ? ctrl.atk.dmg : 0;
    const firstDir = ctrl.atk ? ctrl.atk.dir : null;
    const cdStart = ctrl.abilityCd.swordFlurry;
    let thrusts = triggered ? 1 : 0;
    let lastAtk = ctrl.atk;
    for (let i = 0; i < 60; i++) {
      updateMember(ctrl, 1 / 60);
      if (ctrl.atk && ctrl.atk !== lastAtk && ctrl.atk.flurry) {
        thrusts++;
        lastAtk = ctrl.atk;
      }
    }
    const cdBlocked = triggerAbility(ctrl);
    // Test sword-only restriction by switching to musket
    ctrl.abilityCd.swordFlurry = 0;
    ctrl.eq.secondary = 'musket';
    readyHand(ctrl, 'secondary');
    const musketFlurry = triggerAbility(ctrl);
    readyHand(ctrl, 'weapon');
    return { triggered, firstDmg, normalDmg, firstDir, cdStart, thrusts, cdBlocked, musketFlurry };
  });
  check(
    flurryResult.triggered &&
      flurryResult.firstDir === 'thrust' &&
      flurryResult.firstDmg > 0 &&
      Math.abs(flurryResult.firstDmg / flurryResult.normalDmg - 0.35) < 0.02 &&
      flurryResult.cdStart === 17 &&
      flurryResult.thrusts === 15 &&
      !flurryResult.cdBlocked &&
      !flurryResult.musketFlurry,
    'Sword Flurry executes 15 sword-only thrusts at 35% damage in 1s with 17s cooldown ' + JSON.stringify(flurryResult)
  );

  // Dual Wield on V: switch the equipped V ability, toggle on/off, +35% attack speed, -25% damage, both hands
  const dualResult = await godKnight.evaluate(() => {
    ctrl.eq.secondary = 'one_handed_axe';
    readyHand(ctrl, 'weapon');
    ctrl.sta = maxSta(ctrl);
    delete ctrl.reloads.one_handed_axe;
    const tree = classSkillTree('knight');
    const n20 = tree.nodes.find(n => n.id === 20);
    // click the learned Dual Wield node in the L panel to equip it
    skillsOpen = true;
    const node = skillNodes().find(n => n.node.id === 20);
    mouse.sx = node.x + 5;
    mouse.sy = node.y + 5;
    skillClick(0);
    skillsOpen = false;
    const equipped = activeAbility(ctrl);
    ctrl.flurry = null;
    ctrl.atk = null;
    ctrl.sta = maxSta(ctrl);
    startSwing(ctrl, 'thrust');
    const baseDur = ctrl.atk.wind + ctrl.atk.strike + ctrl.atk.rec;
    const baseDmg = ctrl.atk.dmg;
    ctrl.atk = null;
    const onToggle = triggerAbility(ctrl);
    const on = ctrl.dualWieldOn;
    ctrl.sta = maxSta(ctrl);
    const offId = dualOffId(ctrl);
    startSwing(ctrl, 'thrust');
    const dualDur = ctrl.atk.wind + ctrl.atk.strike + ctrl.atk.rec;
    const dualDmg = ctrl.atk.dmg;
    const firstWid = ctrl.atk.wid;
    ctrl.atk = null;
    ctrl.sta = maxSta(ctrl);
    startSwing(ctrl, 'thrust');
    const secondWid = ctrl.atk.wid;
    ctrl.atk = null;
    // Speed stacks additively with Node 14 (+25%): 1 + 0.25 + 0.35
    const speedMul = attackSpeedOf(ctrl);
    const offToggle = triggerAbility(ctrl);
    const off = ctrl.dualWieldOn;
    const offAfter = dualOffId(ctrl);
    // switch back to Sword Flurry via its node; Dual Wield stays off
    triggerAbility(ctrl);
    equipAbility(ctrl, 'swordFlurry');
    const backToFlurry = activeAbility(ctrl);
    const dualOffAfterSwitch = ctrl.dualWieldOn;
    // missing secondary is handled gracefully
    equipAbility(ctrl, 'dualWield');
    ctrl.eq.secondary = null;
    triggerAbility(ctrl);
    const missingOff = dualOffId(ctrl);
    startSwing(ctrl, 'thrust');
    const missingSwing = !!ctrl.atk;
    ctrl.atk = null;
    triggerAbility(ctrl);
    return {
      equipped,
      onToggle,
      on,
      offId,
      baseDur,
      dualDur,
      baseDmg,
      dualDmg,
      firstWid,
      secondWid,
      speedMul,
      offToggle,
      off,
      offAfter,
      backToFlurry,
      dualOffAfterSwitch,
      missingOff,
      missingSwing,
      endOff: ctrl.dualWieldOn,
      n20: n20.id,
    };
  });
  check(
    dualResult.equipped === 'dualWield' &&
      dualResult.onToggle &&
      dualResult.on &&
      dualResult.offId === 'one_handed_axe' &&
      dualResult.dualDur < dualResult.baseDur &&
      Math.abs(dualResult.dualDmg / dualResult.baseDmg - 0.75) < 0.02 &&
      dualResult.firstWid === 'iron_sword' &&
      dualResult.secondWid === 'one_handed_axe' &&
      Math.abs(dualResult.speedMul - 1.6) < 1e-6 &&
      dualResult.offToggle &&
      !dualResult.off &&
      dualResult.offAfter === null &&
      dualResult.backToFlurry === 'swordFlurry' &&
      !dualResult.dualOffAfterSwitch &&
      dualResult.missingOff === null &&
      dualResult.missingSwing &&
      !dualResult.endOff,
    'Dual Wield toggles on V, swings 35% quicker for 25% less damage, alternates hands, and switches with Sword Flurry ' +
      JSON.stringify(dualResult)
  );

  // Test musket firing smoke FX and collision-safe recoil pushback
  const musketResult = await godKnight.evaluate(() => {
    ctrl.eq.secondary = 'musket';
    readyHand(ctrl, 'secondary');
    delete ctrl.loads.musket;
    ctrl.sta = maxSta(ctrl);
    ctrl.face = 0;
    ctrl.aimTime = 0.5;
    fx.length = 0;
    const x0 = ctrl.x,
      y0 = ctrl.y;
    startSwing(ctrl, 'thrust');
    const hasMuzzle = fx.some(f => f.kind === 'muzzle');
    const smokeCount = fx.filter(f => f.kind === 'smoke').length;
    const sparkCount = fx.filter(f => f.kind === 'spark_streak').length;
    const sootCount = fx.filter(f => f.kind === 'bp_smoke').length;
    for (let i = 0; i < 20; i++) updateMember(ctrl, 1 / 60);
    const dx = ctrl.x - x0,
      dy = ctrl.y - y0;
    const pushedBack = dx * Math.cos(0) + dy * Math.sin(0) < -0.1;
    const safePos = !collides(ctrl.x, ctrl.y, ctrl.r);
    return { hasMuzzle, smokeCount, sparkCount, sootCount, pushedBack, safePos };
  });
  check(
    musketResult.hasMuzzle &&
      musketResult.smokeCount >= 6 &&
      musketResult.sparkCount >= 60 &&
      musketResult.sootCount >= 20 &&
      musketResult.pushedBack &&
      musketResult.safePos,
    'Musket shot spawns muzzle flash + smoke FX and applies collision-safe recoil pushback'
  );

  // 4. Walk bobbing synced to footsteps, and the 10 placeholder anime hairstyles
  const bobIdle = await godKnight.evaluate(() => {
    window.__game.paused = true;
    ents = [];
    party = [ctrl];
    for (const k in keys) keys[k] = false;
    ctrl.bob = 0;
    for (let i = 0; i < 30; i++) updateMember(ctrl, 1 / 60);
    return { bob: ctrl.bob || 0, stride: ctrl.stride };
  });
  check(bobIdle.bob === 0, 'walk bob is 0 while standing still ' + JSON.stringify(bobIdle));
  const bobWalk = await godKnight.evaluate(() => {
    const samples = [];
    const stepBobs = [];
    const orig = WT_SND.play.bind(WT_SND);
    WT_SND.play = (id, ...a) => {
      if (String(id).startsWith('step_')) stepBobs.push(ctrl.bob || 0);
      return orig(id, ...a);
    };
    keys.d = true;
    for (let i = 0; i < 150; i++) {
      updateMember(ctrl, 1 / 60);
      samples.push({ stride: ctrl.stride, bob: ctrl.bob || 0 });
    }
    keys.d = false;
    WT_SND.play = orig;
    const peak = Math.max(...samples.map(s => s.bob));
    // the bob follows sin(pi * stride / stepDistance): 0 at a footstep, highest half-way between steps
    const worst = Math.max(
      ...samples.map(s => Math.abs(s.bob - BOB.height * ZS * Math.sin((Math.PI * s.stride) / AUD.stepDistance)))
    );
    const mid = samples.filter(s => Math.abs(s.stride / AUD.stepDistance - 0.5) < 0.06).map(s => s.bob);
    const settle = [];
    for (let i = 0; i < 40; i++) {
      updateMember(ctrl, 1 / 60);
      settle.push(ctrl.bob || 0);
    }
    const monotone = settle.every((v, i) => i === 0 || v <= settle[i - 1] + 1e-9);
    return { peak, worst, stepBobs, midMin: Math.min(...mid), settleEnd: settle[settle.length - 1], monotone };
  });
  check(
    bobWalk.peak > 5 && bobWalk.worst < 0.01 && bobWalk.midMin > bobWalk.peak * 0.95,
    'walk bob rises while walking and follows the footstep stride phase (peak mid-stride) ' + JSON.stringify(bobWalk)
  );
  check(
    bobWalk.stepBobs.length >= 3 && bobWalk.stepBobs.every(b => b < bobWalk.peak * 0.2),
    'each footstep sound lands at the bottom of a bob ' + JSON.stringify(bobWalk.stepBobs)
  );
  check(
    bobWalk.settleEnd === 0 && bobWalk.monotone,
    'walk bob eases smoothly back to 0 after stopping ' + JSON.stringify([bobWalk.monotone, bobWalk.settleEnd])
  );
  // footsteps follow the ground, and greenery at the feet or head adds a rustle
  const steps = await godKnight.evaluate(() => {
    const x = Math.floor(ctrl.x),
      y = Math.floor(ctrl.y),
      keep = [];
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const i = (y + dy) * MW + x + dx;
        keep.push([i, map[i], flora[i]]);
        map[i] = 0;
        flora[i] = 0;
      }
    const sounds = () => rustleSounds(ctrl).join(),
      at = [ctrl.x, ctrl.y];
    ctrl.x = x + 0.7; // near the east edge, beside the tree planted there
    ctrl.y = y + 0.5;
    ctrl.crouch = false;
    const bare = sounds();
    setPlant(x, y, 'tall_grass');
    const tall = sounds();
    ctrl.crouch = true;
    const low = sounds();
    setPlant(x, y, 'wheat');
    const wheat = sounds();
    flora[y * MW + x] = 0;
    setTree(x + 1, y, 'birch');
    const overHead = sounds();
    ctrl.crouch = false;
    const birch = sounds();
    setTree(x + 1, y, 'spruce');
    const spruce = sounds();
    map[y * MW + x] = 14;
    const ash = groundStepSound(ctrl);
    for (const [i, t, f] of keep) {
      map[i] = t;
      flora[i] = f;
    }
    [ctrl.x, ctrl.y] = at;
    const missing = ['step_dirt', 'step_ash', 'step_rubble']
      .concat(
        ['grass', 'tall', 'wheat', 'flowers', 'leaves', 'needles'].flatMap(k => [
          'rustle_' + k,
          'rustle_' + k + '_crouch',
        ])
      )
      .filter(id => !WT_SND.defs.sounds[id]);
    return { bare, tall, low, wheat, overHead, birch, spruce, ash, missing };
  });
  check(
    steps.bare === '' &&
      steps.tall === 'rustle_tall' &&
      steps.low === 'rustle_tall_crouch' &&
      steps.wheat === 'rustle_wheat_crouch' &&
      steps.overHead === '' &&
      steps.birch === 'rustle_leaves' &&
      steps.spruce === 'rustle_needles' &&
      steps.ash === 'step_ash' &&
      !steps.missing.length,
    'footsteps and rustles follow the ground, plants and low leaves ' + JSON.stringify(steps)
  );
  const bobAI = await godKnight.evaluate(() => {
    const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    m.stride = 0;
    m.bob = 0;
    updateWalkBob(m, 1 / 60, AUD.stepDistance / 2, 0);
    const mid = m.bob;
    updateWalkBob(m, 1 / 60, AUD.stepDistance / 2, 0);
    const land = m.bob;
    return { mid, land };
  });
  check(
    bobAI.mid > 5 && bobAI.land < 0.01,
    'AI party members bob on their own stride at the same cadence ' + JSON.stringify(bobAI)
  );

  const hairReg = await godKnight.evaluate(() => {
    const male = hairIdsFor('male'),
      female = hairIdsFor('female');
    const errors = [];
    const faces = [
      0,
      Math.PI / 4,
      Math.PI / 2,
      (3 * Math.PI) / 4,
      Math.PI,
      -Math.PI / 4,
      -Math.PI / 2,
      (-3 * Math.PI) / 4,
    ];
    const views = new Set();
    for (const f of faces) views.add(hairView(f));
    // render every style in every direction, bobbed and flashing, on the real canvas
    for (const id of HAIR_IDS) {
      for (const f of faces) {
        const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified', hair: id }, true);
        m.x = ctrl.x;
        m.y = ctrl.y;
        m.face = f;
        m.bob = 5;
        try {
          drawEnt(m);
          m.hurtT = 1;
          drawEnt(m);
        } catch (e) {
          errors.push(id + ' ' + f.toFixed(2) + ': ' + e.message);
        }
      }
    }
    render();
    // cycling visits every style of the gender group and wraps
    const c = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Female' }, true);
    const seenF = new Set();
    for (let i = 0; i < female.length; i++) seenF.add(cycleHair(c, 1));
    const wrapped = cycleHair(c, 1) === [...seenF][0];
    const all = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, true);
    const seenAll = new Set();
    for (let i = 0; i < HAIR_IDS.length; i++) seenAll.add(cycleHair(all, 1));
    // defaults are deterministic and follow gender
    const defaults = partySlots.map((s, i) => defaultHair(s.gender, i));
    const helmet = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Male' }, true);
    helmet.eq.head = 'x';
    let helmetOk = true;
    try {
      drawEnt(helmet);
    } catch {
      helmetOk = false;
    }
    return {
      male,
      female,
      total: HAIR_IDS.length,
      errors,
      views: [...views].sort(),
      femaleCycle: [...seenF],
      wrapped,
      allCycle: seenAll.size,
      defaults,
      colors: HAIR_COLOR_IDS.length,
      purple: Object.values(HAIR_COLORS).some(h => {
        const n = parseInt(h.slice(1), 16),
          r = n >> 16,
          g = (n >> 8) & 255,
          b = n & 255;
        return b > g + 40 && r > g + 40;
      }),
      helmetOk,
      godOptions: document.querySelectorAll('#godHair option').length,
    };
  });
  check(
    hairReg.male.length === 75 &&
      hairReg.female.length === 75 &&
      hairReg.total === 150 &&
      ['m_spiky', 'm_swept', 'm_slick', 'm_curtain', 'm_ponytail'].every(id => hairReg.male.includes(id)) &&
      ['f_twintails', 'f_long', 'f_ponytail', 'f_bob', 'f_braid'].every(id => hairReg.female.includes(id)),
    'hairstyle registry has 75 male and 75 female styles'
  );
  check(
    hairReg.errors.length === 0 && hairReg.views.join() === 'ne,nw,se,sw' && hairReg.helmetOk,
    'every hairstyle renders in all 4 intercardinal views (se, sw, ne, nw; bobbed and flashing) ' +
      JSON.stringify([hairReg.errors, hairReg.views])
  );
  check(
    hairReg.femaleCycle.length === 75 &&
      hairReg.femaleCycle.every(id => hairReg.female.includes(id)) &&
      hairReg.wrapped &&
      hairReg.allCycle === 150 &&
      hairReg.godOptions === 150,
    'hairstyles can be assigned and cycled (gender group or all styles) ' +
      JSON.stringify([hairReg.femaleCycle, hairReg.allCycle, hairReg.godOptions])
  );
  check(
    hairReg.defaults.every(id => hairReg.male.includes(id) || hairReg.female.includes(id)) &&
      hairReg.colors === 30 &&
      hairReg.purple,
    'party defaults pick valid hairstyles and the expanded palette includes purple ' + JSON.stringify(hairReg.defaults)
  );

  await godKnight.close();
};
