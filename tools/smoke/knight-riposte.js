/** Knight riposte: bonus damage and knockback, window cue, timings, other classes, co-op snap. */
module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && D.combatIntensity, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 20, seed: 11 });
    window.__game.paused = true;
    const tree = classSkillTree('knight');
    ctrl.pathPts = 4;
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 1)
    );
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 30)
    );
    window.fresh = () => {
      ents = [];
      party = [ctrl];
      ctrl.x = (MW >> 1) + 0.5;
      ctrl.y = (MH >> 1) + 0.5;
      ctrl.hp = ctrl.maxhp;
      ctrl.atk = null;
      ctrl.face = 0;
    };
    window.foe = (dx = 4) => {
      spawnEnemy('zombie', ctrl.x + dx, ctrl.y, waveHp(1));
      const z = ents[ents.length - 1];
      z.stunT = 1;
      z.aggro = true;
      z.x = ctrl.x + 2;
      z.y = ctrl.y;
      return z;
    };
  });

  let s = await page.evaluate(() => {
    const C = D.combatIntensity;
    fresh();
    const z = foe();
    const w = weapon(ctrl);
    const base = w.damage * (ctrl.c.meleeDamage || 1) * (1 + (ctrl.mul ? ctrl.mul.damage : 0)) * dualDamageOf(ctrl);
    markRiposte(ctrl, z);
    startSwing(ctrl, 'right');
    const a = ctrl.atk;
    const ripKnight = !!(a && a.knightRip);
    const ripDmg = a && a.dmg;
    const ripKb = a && a.kb;
    const kx0 = z.kx || 0;
    if (a) meleeHit(ctrl, z, ripDmg, a.dir, ripKb);
    return {
      ripKnight,
      dmgMul: ripDmg / base,
      kb: ripKb,
      kx: z.kx - kx0,
      wind0: a && a.wind,
      ripWindup: C.riposteWindup,
    };
  });
  check(
    s.ripKnight && s.dmgMul > 1.48 && s.dmgMul < 1.52 && s.kb >= 6.5 && s.kx > 0.02,
    'knight riposte deals 1.5x damage and stronger knockback ' + JSON.stringify(s)
  );
  check(s.wind0 > 0 && s.wind0 < 0.35, 'riposte keeps the short global wind-up ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    fresh();
    markRiposte(ctrl, foe());
    const open = knightRiposteOpen(ctrl);
    let drew = false;
    const was = drawUiTag;
    drawUiTag = (x, y, label, o) => {
      if (label === 'RIPOSTE WINDOW') drew = true;
      return was(x, y, label, o);
    };
    drawRiposteWindowCue();
    drawUiTag = was;
    tickRiposteWindows(0.65);
    return { open, drew, after: knightRiposteOpen(ctrl) };
  });
  check(s.open && s.drew && !s.after, 'window cue while riposte window is open ' + JSON.stringify(s));

  s = await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'barbarian', level: 5, seed: 11 });
    fresh();
    const z = foe();
    const windRip = (SW.windup / attackSpeedOf(ctrl)) * D.combatIntensity.riposteWindup;
    ctrl.riposteT = 0.5;
    ctrl.riposteId = z;
    z.stunT = 1;
    startSwing(ctrl, 'right');
    return {
      knightRip: !!(ctrl.atk && ctrl.atk.knightRip),
      rip: !!(ctrl.atk && ctrl.atk.riposte),
      wind: ctrl.atk && ctrl.atk.wind,
      windRip,
    };
  });
  check(
    s.rip && !s.knightRip && Math.abs(s.wind - s.windRip) < 0.06,
    'barbarian riposte unchanged ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 20, seed: 11 });
    window.__game.paused = true;
    const tree = classSkillTree('knight');
    ctrl.pathPts = 4;
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 1)
    );
    buyTreeNode(
      ctrl,
      tree,
      tree.nodes.find(n => n.id === 30)
    );
    fresh();
    markRiposte(ctrl, foe());
    const snapCue = buildHostSnap();
    const ripOpen = snapCue.intensity && snapCue.intensity.rp && snapCue.intensity.rp[0][0] > 0;
    const guest = { role: typeof MP !== 'undefined' && MP ? MP.role : 'host' };
    if (typeof MP !== 'undefined' && MP) MP.role = 'guest';
    applyIntensitySnap(snapCue.intensity);
    const guestCueT = party[0].riposteT;
    if (typeof MP !== 'undefined' && MP) MP.role = guest.role;
    startSwing(ctrl, 'right');
    const snapAtk = buildHostSnap();
    if (typeof MP !== 'undefined' && MP) MP.role = 'guest';
    const row = snapAtk.party[0];
    const m = party[0];
    unpackMember(m, row);
    if (typeof MP !== 'undefined' && MP) MP.role = guest.role;
    return {
      ripOpen,
      guestCueT,
      flags: row[17],
      guestFig: !!(m.atk && m.atk.fig && m.atk.knightRip),
    };
  });
  check(
    s.ripOpen && s.guestCueT > 0 && s.flags >= 2 && s.guestFig,
    'co-op snap carries riposte cue and counter anim ' + JSON.stringify(s)
  );

  s = await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 12 });
    window.__game.paused = true;
    fresh();
    const z = foe();
    markRiposte(ctrl, z);
    startSwing(ctrl, 'right');
    return { knightRip: !!(ctrl.atk && ctrl.atk.knightRip) };
  });
  check(!s.knightRip, 'knight without Duelist riposte uses the generic riposte swing ' + JSON.stringify(s));

  await page.close();
};
