/** Ranger shortbow three-path tree: unlock order, caps, shortbow-only gating, merges. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'ranger paths');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && classSkillTree, null, { timeout: 30000 });

  const tree = await page.evaluate(() => {
    const t = classSkillTree('ranger');
    return {
      n: t.nodes.length,
      links: t.links.length,
      deadeye: t.nodes.filter(nd => nd.key && nd.key.startsWith('deadeye.')).map(nd => nd.name),
      volley: t.nodes.filter(nd => nd.key && nd.key.startsWith('volley.')).length,
    };
  });
  check(
    tree.n === 13 && tree.links === 12 && tree.deadeye.length === 4 && tree.volley === 4,
    'Ranger tree is three paths with all nodes ' + JSON.stringify(tree)
  );

  await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('gym', { cls: 'ranger', level: 20, seed: 1 });
    window.__game.paused = true;
    ctrl.points = 12;
    ctrl.eq.weapon = 'shortbow';
    const tree = classSkillTree('ranger');
    for (const id of [1, 30, 31, 32, 33]) {
      const n = tree.nodes.find(nd => nd.id === id);
      buyTreeNode(ctrl, tree, n);
    }
  });

  const volley = await page.evaluate(() => {
    const tree = classSkillTree('ranger');
    for (const id of [20, 21])
      buyTreeNode(
        ctrl,
        tree,
        tree.nodes.find(nd => nd.id === id)
      );
    return {
      split: hasRangerSkill(ctrl, 'splitShot'),
      rain: hasRangerSkill(ctrl, 'arrowRain'),
      pin: hasRangerSkill(ctrl, 'pinningShot'),
      musket: (() => {
        ctrl.eq.weapon = 'ranger_flintlock';
        return hasRangerSkill(ctrl, 'splitShot') && !rangerShortbow(ctrl);
      })(),
      pinImmune: (() => {
        const e = { team: 'enemy', hp: 10, maxhp: 10, pinT: 0, pinImmuneT: 0, slowT: 0 };
        rangerApplyPin(ctrl, e);
        const t1 = e.pinT;
        rangerApplyPin(ctrl, e);
        return { t1, t2: e.pinT, immune: e.pinImmuneT };
      })(),
      hop: (() => {
        const m = ctrl;
        m.eq.weapon = 'shortbow';
        const ox = m.x,
          oy = m.y;
        rangerSafeHop(m, -Math.cos(m.face) * 2, -Math.sin(m.face) * 2);
        return { dist: Math.hypot(m.x - ox, m.y - oy), maxHop: 2.2 };
      })(),
      heartResist: rangerExecutionResists({ boss: true, team: 'enemy', b: {} }),
    };
  });

  check(
    volley.split && volley.rain && volley.musket && volley.pin,
    'Volley path unlocks and musket ignores skills ' + JSON.stringify(volley)
  );
  check(
    volley.pinImmune.t1 > 0 && volley.pinImmune.t2 === volley.pinImmune.t1,
    'Pin immunity blocks re-pin ' + JSON.stringify(volley.pinImmune)
  );
  check(volley.hop.dist <= volley.hop.maxHop, 'Kick hop never exceeds safe distance ' + JSON.stringify(volley.hop));
  check(volley.heartResist, 'Heartseeker refuses bosses');

  const rainMark = await page.evaluate(() => {
    ctrl.eq.weapon = 'shortbow';
    rangerSkillData(ctrl).rainCd = 0;
    mouse.wx = ctrl.x + 4;
    mouse.wy = ctrl.y;
    return rangerTryArrowRain(ctrl);
  });
  check(rainMark, 'Arrow Rain marks from E when capstone owned');

  await page.evaluate(() => {
    skillsOpen = true;
    skillTab = 'paths';
    skillsSetTreePane('paths');
  });
  await page.waitForTimeout(400);
  const fs = require('fs');
  const shotDir = '/opt/cursor/artifacts';
  fs.mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: shotDir + '/ranger-skill-tree.png' });

  await page.close();
};
