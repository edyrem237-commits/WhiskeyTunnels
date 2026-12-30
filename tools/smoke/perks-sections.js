/** Class perks, general perks and skill tree tabs; Knight traits; one-time refund; co-op migration. */

module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + 'index.html?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof classPerks === 'function', null, { timeout: 30000 });

  const ui = await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 10, seed: 1 });
    window.__game.paused = true;
    skillsOpen = true;
    skillTab = 'class';
    const L = skillLayout();
    const tabs = skillsTabsLayout(L).map(t => ({
      id: t.id,
      title: perkSectionTab(t.id).title,
      desc: perkSectionTab(t.id).desc,
    }));
    const classNodes = skillNodes();
    const classOk =
      classNodes.length >= 3 &&
      classNodes.every(n => n.perk && n.perk.id && !/^(hp|stamina|armor|damage)/i.test(n.perk.id));
    skillTab = 'general';
    const genNodes = skillNodes();
    const genOk = genNodes.length >= 4 && genNodes.every(n => n.sk && n.sk.id.startsWith('gen_'));
    skillTab = 'tree';
    skillsSetTreePane('paths');
    const pathsTab = skillTabIds('knight').includes('tree') && classSkillTree('knight');
    return { tabs, classOk, genOk, pathsTab, classDesc: perkSection('class').desc };
  });
  check(
    ui.tabs.length >= 3 && ui.tabs.every(t => t.title && t.desc) && ui.classOk && ui.genOk && ui.pathsTab,
    'three labelled sections with descriptions; class perks are not plain stat rows ' + JSON.stringify(ui)
  );

  const knight = await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 10, seed: 2 });
    window.__game.paused = true;
    ctrl.points = 20;
    ctrl.mul.blockCost = 0;
    ctrl.add.parryWindow = 0;
    ctrl.add.followWindow = 0;
    const pk = classPerks(ctrl);
    for (const p of pk) while ((ctrl.ranks[traitRankKey(p.id)] || 0) < p.max && buyClassPerk(ctrl, p));
    const parryBase = SW.parryWindow;
    ctrl.parryT = 0;
    ctrl.blocking = true;
    const bc = (ctrl.c.blockCost || 1) * (1 - Math.min(0.7, ctrl.mul.blockCost || 0));
    return {
      blockCostMul: ctrl.mul.blockCost,
      parryExtra: ctrl.add.parryWindow,
      followExtra: ctrl.add.followWindow,
      parryTotal: parryBase + ctrl.add.parryWindow,
      blockCostFactor: bc,
    };
  });
  check(
    knight.blockCostMul > 0.15 && knight.parryExtra > 0.05 && knight.followExtra > 0.1,
    'Knight class traits raise block savings, parry window and follow-through ' + JSON.stringify(knight)
  );

  const mig = await page.evaluate(() => {
    const keep = party;
    party = [
      makeMember({ cid: 'ranger', subclass: 'ranger', gender: 'm' }, false),
      makeMember({ cid: 'barbarian', subclass: 'barbarian', gender: 'm' }, true),
    ];
    for (const m of party) {
      m.level = 8;
      m.points = 0;
      m.ranks.hp = 3;
      m.ranks.stamina = 2;
      m.perkSplitMig = 0;
    }
    migratePerkSplitParty();
    const out = {
      pts: party.map(m => m.points),
      mig: party.map(m => m.perkSplitMig),
      ranks: party.map(m => m.ranks.hp),
    };
    party = keep;
    return out;
  });
  check(
    mig.pts[0] === 12 && mig.pts[1] === 12 && mig.mig.every(v => v === 3) && mig.ranks.every(v => !v),
    'perk split migration refunds once for every party member (co-op safe) ' + JSON.stringify(mig)
  );

  const uKey = await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'knight', level: 5, seed: 3 });
    window.__game.paused = true;
    ctrl.treePts = 9;
    skillTab = 'tree';
    skillsOpen = false;
    dispatchEvent(new KeyboardEvent('keydown', { key: KB.skills }));
    dispatchEvent(new KeyboardEvent('keyup', { key: KB.skills }));
    return { open: skillsOpen, tab: skillTab, frozen: typeof treeOpen === 'function' && treeOpen() };
  });
  check(
    uKey.open && uKey.tab === 'class' && !uKey.frozen,
    'U opens class perks, not the dot-tree freeze ' + JSON.stringify(uKey)
  );

  await page.evaluate(() => {
    skillsOpen = true;
    skillTab = 'class';
  });
  await page.screenshot({ path: '/opt/cursor/artifacts/perks-class-section.png' });

  await page.close();
};
