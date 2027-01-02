/** Companions inside a horde keep swinging and casting, casters give ground, and a break helps more without a healer. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'companion-horde');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { cls: 'knight', seed: 5 });
    window.__game.paused = true;
    const zombie = (t = 0.1) => ({ zombie: true, t });
    const guard = {
      landing: aiGuardWorth(zombie(0.1), 1),
      early: aiGuardWorth(zombie(0.5), 1),
      crowd: aiGuardWorth(zombie(0.1), AI_GUARD.crowd),
      other: aiGuardWorth({ t: 0.5 }, 5),
    };
    window.WT_DEV.load('arena', { cls: 'mage', seed: 5 });
    window.__game.paused = true;
    ctrl.x = 35;
    ctrl.y = 15;
    ctrl.ai = true;
    autoSpendPoints(ctrl);
    const [z] = devSpawn('zombie', 1);
    Object.assign(z, { x: ctrl.x + 1.2, y: ctrl.y, dummy: true });
    let cast = false;
    for (let i = 0; i < 300; i++) {
      z.x = ctrl.x + 1.2;
      z.y = ctrl.y;
      const mana = ctrl.mana,
        shots = projs.length;
      update(1 / 60);
      if (ctrl.mana < mana || projs.length > shots || ctrl.channel) cast = true;
    }
    Object.assign(z, { x: ctrl.x + 1.2, y: ctrl.y });
    const x0 = ctrl.x,
      fled = aiCasterFlee(ctrl, 0.1, { magic: true }, {}) && ctrl.x < x0;
    const rest = cids => {
      devStartRun('waves', 5, { party: cids });
      enterFloor();
      for (const m of party) m.infection = 0.9;
      wave = 4;
      waveLedgerPaid.delete(4);
      waveLedgerPay(4);
      return +ctrl.infection.toFixed(2);
    };
    return { guard, cast, fled, without: rest('knight,barbarian'), withCleric: rest('knight,cleric') };
  });
  const show = ' ' + JSON.stringify(r);
  check(r.guard.landing && !r.guard.early && !r.guard.crowd && r.guard.other, 'guard only a zombie blow about to land' + show); // prettier-ignore
  check(r.cast, 'a mage companion casts with a zombie on top of them' + show);
  check(r.fled, 'and gives ground' + show);
  check(r.without < r.withCleric, 'with no healer a break does more against infection' + show);
  await page.close();
};
