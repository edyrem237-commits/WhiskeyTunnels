/** Galvanian Knight Warden path: three-path tree, Cover, Arrow Parry, Last Stand, save refund. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'knight warden');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && classSkillTree, null, { timeout: 30000 });

  const tree = await page.evaluate(() => {
    const t = classSkillTree('knight');
    return {
      n: t.nodes.length,
      links: t.links.length,
      warden: t.nodes.filter(nd => nd.key && nd.key.startsWith('warden.')).map(nd => nd.name),
      soon: t.nodes.filter(nd => nd.soon).length,
      duelistKeys: t.nodes.filter(nd => nd.key && nd.key.startsWith('duelist.')).length,
    };
  });
  check(
    tree.n === 11 && tree.links === 10 && tree.warden.length === 3 && tree.soon === 0 && tree.duelistKeys === 4,
    'Knight tree is three paths with all branches defined ' + JSON.stringify(tree)
  );

  await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('gym', { cls: 'knight', level: 20, seed: 1 });
    window.__game.paused = true;
    ctrl.points = 10;
    const tree = classSkillTree('knight');
    for (const id of [1, 10, 11, 12]) {
      const n = tree.nodes.find(nd => nd.id === id);
      buyTreeNode(ctrl, tree, n);
    }
  });

  const skills = await page.evaluate(() => ({
    cover: hasKnightSkill(ctrl, 'cover'),
    arrow: hasKnightSkill(ctrl, 'arrowParry'),
    last: hasKnightSkill(ctrl, 'lastStand'),
    ready: knightSkillData(ctrl).lastStand,
  }));
  check(
    skills.cover && skills.arrow && skills.last && skills.ready > 0,
    'Warden nodes unlock passives ' + JSON.stringify(skills)
  );

  const last = await page.evaluate(() => {
    ctrl.hp = 5;
    const kill = 20;
    const dealt = knightTryLastStand(ctrl, kill);
    ctrl.hp -= dealt;
    return { dealt, hp: ctrl.hp, spent: knightSkillData(ctrl).lastStand };
  });
  check(
    last.dealt === 4 && last.hp === 1 && last.spent === 0,
    'Last Stand turns a killing blow to 1 HP ' + JSON.stringify(last)
  );

  const mig = await page.evaluate(() => {
    const m = makeMember({ cid: 'knight', subclass: 'knight', gender: 'Unspecified' }, false);
    m.level = 12;
    m.points = 1;
    m.ranks['node:14'] = 1;
    m.ranks['node:27'] = 1;
    m.mul.swordDamage = 0.25;
    migrateKnightSkillTree(m);
    return { pts: m.points, mig: m.knightTreeMig, old: m.ranks['node:14'], mul: m.mul.swordDamage };
  });
  check(
    mig.pts === 3 && mig.mig === 2 && !mig.old && mig.mul === 0,
    'Old Knight tree ranks refund points once ' + JSON.stringify(mig)
  );

  await page.close();
};
