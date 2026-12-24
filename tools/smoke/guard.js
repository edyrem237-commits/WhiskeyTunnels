/** Hold block: one stance whatever way the guard points; only a caught blow moves the weapon into its direction. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'guard');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
    window.WT_DEV.load('arena', { cls: 'knight' });
    window.__game.paused = true;
    window.WT_DEV.spawn('orc', 1);
    window.WT_DEV.freeze(true);
    /** Steps the game and says where the weapon's hand and tip are from the body. */
    window.guardTest = (dir, steps) => {
      mouse.mdx = mouse.mdy = 0;
      mouse.dir = dir;
      for (let i = 0; i < steps; i++) {
        time += 1 / 60;
        update(1 / 60);
      }
      ctrl.face = 0;
      const h = 30,
        look = weaponLook(ctrl),
        rig = guardRig(ctrl, weaponRigidPose(ctrl, look, restPose(ctrl), ctrl.face, h * 0.55), h);
      return { up: rig.hand.z, drop: rig.tip.z - rig.hand.z, right: rig.hand.y - ctrl.y, amount: guardAmount(ctrl) };
    };
  });
  const at = (dir, steps) => page.evaluate(([d, n]) => window.guardTest(d, n), [dir, steps]);
  const rest = await at('left', 5);
  await page.mouse.move(600, 300);
  await page.mouse.down({ button: 'right' });
  const left = await at('left', 20),
    right = await at('right', 20);
  check(left.amount === 1 && left.up > rest.up + 0.3, 'holding right click raises the weapon overhead');
  check(
    Math.abs(left.right - right.right) < 0.05 && Math.abs(left.drop - right.drop) < 0.05,
    'pointing the guard somewhere else does not move the weapon'
  );
  const blow = (dir, guard) =>
    page.evaluate(
      ([dir, guard]) => {
        ctrl.sta = maxSta(ctrl);
        ctrl.parryT = 0;
        ctrl.blockDir = guard;
        meleeHit(ents[0], ctrl, 3, dir);
        return !!ctrl.guardHit;
      },
      [dir, guard]
    );
  check(!(await blow('left', 'right')), 'a blow that gets past the guard shows no block');
  check(await blow('left', 'left'), 'a caught blow starts its pose');
  const l = await at('left', 8);
  await at('left', 60);
  await blow('right', 'right');
  const r = await at('right', 8);
  check(l.right < -0.2 && r.right > 0.2, 'a block to the left goes to their left, and right to their right');
  check(l.drop < -0.4 && r.drop < -0.4, 'both hang the blade with the hilt high and the tip down');
  const after = await at('right', 60);
  check(Math.abs(after.right - right.right) < 0.05, 'the weapon flows back to the stance');
  await page.mouse.up({ button: 'right' });
  check((await at('right', 15)).amount === 0, 'letting go lowers the guard');
  await page.close();
};
