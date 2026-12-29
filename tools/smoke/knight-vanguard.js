/** Galvanian Knight Vanguard path: Sweeping ender, Parry shock, Wheel strike. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'knight vanguard');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && classSkillTree, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('gym', { cls: 'knight', level: 20, seed: 2 });
    __game.paused = true;
    ctrl.points = 12;
    const tree = classSkillTree('knight');
    for (const id of [1, 20, 21, 22])
      buyTreeNode(
        ctrl,
        tree,
        tree.nodes.find(n => n.id === id)
      );
  });

  const skills = await page.evaluate(() => ({
    sweep: hasKnightSkill(ctrl, 'sweepingEnder'),
    shock: hasKnightSkill(ctrl, 'parryShock'),
    wheel: hasKnightSkill(ctrl, 'wheelStrike'),
    vAbility: ctrl.abilities.wheelStrike,
  }));
  check(
    skills.sweep && skills.shock && skills.wheel && skills.vAbility,
    'Vanguard nodes unlock skills ' + JSON.stringify(skills)
  );

  const wheel = await page.evaluate(() => {
    ctrl.sta = maxSta(ctrl);
    ctrl.eq.weapon = 'iron_sword';
    readyHand(ctrl, 'weapon');
    equipAbility(ctrl, 'wheelStrike');
    const ok = startWheelStrike(ctrl);
    for (let i = 0; i < 30; i++) updateMember(ctrl, 1 / 60);
    return { ok, spinning: !!ctrl.wheelSpin, staDrop: ctrl.sta < maxSta(ctrl) };
  });
  check(wheel.ok && wheel.spinning && wheel.staDrop, 'Wheel strike spins and spends stamina ' + JSON.stringify(wheel));

  await page.close();
};
