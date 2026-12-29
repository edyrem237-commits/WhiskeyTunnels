/** Galvanian Knight Duelist path: Riposte/Execution flags, Dual Wield, Sword Flurry capstone. */
const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  watch(page, 'knight duelist');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && classSkillTree, null, { timeout: 30000 });

  await page.evaluate(() => {
    __game.paused = true;
    WT_DEV.load('waves-1', { cls: 'knight', level: 20, seed: 1 });
    __game.paused = true;
    skillsOpen = true;
    skillTab = 'paths';
    normalizeSkillTab();
    for (let i = 0; i < 3; i++) {
      update(1 / 60);
      render();
    }
  });
  if (shots) {
    const shotPath = path.join(shots, 'knight-skill-tree-full.png');
    await page.screenshot({ path: shotPath });
    const art = '/opt/cursor/artifacts';
    fs.mkdirSync(art, { recursive: true });
    fs.copyFileSync(shotPath, path.join(art, 'knight-skill-tree-full.png'));
  }

  const treeMeta = await page.evaluate(() => {
    const t = classSkillTree('knight');
    return {
      soon: t.nodes.filter(nd => nd.soon).length,
      duelist: t.nodes.filter(nd => nd.key && nd.key.startsWith('duelist.')).map(nd => nd.key),
    };
  });
  check(
    treeMeta.soon === 0 && treeMeta.duelist.length === 4,
    'Duelist nodes are live on the Knight tree ' + JSON.stringify(treeMeta)
  );

  await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('gym', { cls: 'knight', level: 20, seed: 3 });
    __game.paused = true;
    ctrl.points = 14;
    const tree = classSkillTree('knight');
    for (const id of [1, 30, 31, 33, 32])
      buyTreeNode(
        ctrl,
        tree,
        tree.nodes.find(n => n.id === id)
      );
  });

  const skills = await page.evaluate(() => ({
    rip: knightHasRiposteUpgrade(ctrl),
    exe: knightHasExecution(ctrl),
    flurry: hasKnightSkill(ctrl, 'swordFlurry'),
    dw: ctrl.abilities.dualWield,
    sf: ctrl.abilities.swordFlurry,
    lockedBefore: !ctrl.abilities.swordFlurry,
  }));
  check(
    skills.rip && skills.exe && skills.flurry && skills.dw && skills.sf,
    'Duelist nodes unlock riposte, execution, dual wield and sword flurry ' + JSON.stringify(skills)
  );

  const flurry = await page.evaluate(() => {
    equipAbility(ctrl, 'swordFlurry');
    ctrl.sta = maxSta(ctrl);
    ctrl.face = 0;
    const cfg = knightFlurryCfg();
    const ok = triggerAbility(ctrl);
    const time0 = ctrl.flurry ? ctrl.flurry.timeLeft : 0;
    knightFlurryParryExtend(ctrl);
    const after = ctrl.flurry ? { left: ctrl.flurry.left, timeLeft: ctrl.flurry.timeLeft } : null;
    return { ok, cfgDuration: cfg.duration, time0, after };
  });
  check(
    flurry.ok && flurry.time0 > 1.9 && flurry.after && flurry.after.left > 10 && flurry.after.timeLeft > flurry.time0,
    'Sword Flurry runs on a timed burst and parries extend it ' + JSON.stringify(flurry)
  );

  const denied = await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 20, seed: 4 });
    __game.paused = true;
    ctrl.abilities.swordFlurry = false;
    ctrl.abilities.dualWield = false;
    return triggerAbility(ctrl);
  });
  check(!denied, 'V does nothing until Duelist abilities are unlocked');

  await page.close();
};
