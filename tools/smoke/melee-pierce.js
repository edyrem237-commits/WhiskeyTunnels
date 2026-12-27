/** A melee swing loses half its damage with each enemy it goes through, starting from the one it was aimed at. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'melee-pierce');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { cls: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.spawn('orc', 6);
    window.WT_DEV.freeze(true);
    /** One swing through `n` orcs, nearest last in the list. Returns each one's share of the swing, nearest first. */
    window.pierceTest = (n, aimed) => {
      const foes = ents.slice(0, n);
      foes.forEach((e, i) => {
        e.x = ctrl.x + 0.7 + (n - 1 - i) * 0.1;
        e.y = ctrl.y;
        e.hp = e.maxhp = 1e6;
        e.blocking = false;
      });
      ctrl.face = 0;
      startSwing(ctrl, 'left');
      const a = ctrl.atk;
      a.hold = false;
      a.move = null;
      a.face = 0;
      a.reach = 3;
      a.dmg = 1000; // damage lands in whole numbers
      a.aimed = aimed === undefined ? null : foes[n - 1 - aimed];
      const full = a.dmg * gap(ctrl, foes[0]);
      for (let i = 0; i < 120 && ctrl.atk === a; i++) updateSwing(ctrl, 1 / 60, foes);
      ctrl.atk = null;
      return foes.reverse().map(e => (1e6 - e.hp) / full);
    };
  });
  const swing = (n, aimed) => page.evaluate(([n, aimed]) => window.pierceTest(n, aimed), [n, aimed]);
  const near = (got, want) => got.every((v, i) => Math.abs(v / got[0] - want[i] / want[0]) < 0.01);
  const one = await swing(1),
    six = await swing(6),
    third = await swing(3, 2);
  check(one[0] > 0, 'a swing at one enemy lands ' + JSON.stringify(one));
  check(near(six, [1, 0.5, 0.25, 0.125, 0.1, 0.1]), 'each enemy further back takes half as much, down to a tenth ' + JSON.stringify(six)); // prettier-ignore
  check(near(third, [0.5, 0.25, 1]), 'the enemy aimed at takes the full blow ' + JSON.stringify(third));
  await page.close();
};
