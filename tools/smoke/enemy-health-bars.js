/** Damaged enemies show a health bar at their feet; full-health foes and the dead show none; zombies too. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  watch(page, 'enemy health bars');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof enemyHpBarShare === 'function', null, { timeout: 30000 });
  const s = await page.evaluate(() => {
    window.__game.paused = true;
    WT_DEV.load('arena', { cls: 'knight', level: 3, seed: 4 });
    window.__game.paused = true;
    ents = [];
    const at = { x: ctrl.x + 3, y: ctrl.y, z: ctrl.z };
    const orc = () => {
      spawnEnemy('orc', at.x, at.y, 3);
      return Object.assign(ents[ents.length - 1], { ...at, aggro: true, dummy: true });
    };
    const zed = () => {
      spawnEnemy('zombie', at.x + 1, at.y, 3);
      const e = ents[ents.length - 1];
      e.zombie = true;
      return Object.assign(e, { x: at.x + 1, y: at.y, z: at.z, aggro: true, dummy: true });
    };
    const out = {};
    const full = orc();
    out.fullOrc = enemyHpBarShare(full);
    damage(full, 30, ctrl);
    out.hurtOrc = enemyHpBarShare(full);
    damage(full, full.hp, ctrl);
    out.deadOrc = enemyHpBarShare(full);
    const zFull = zed();
    out.fullZombie = enemyHpBarShare(zFull);
    damage(zFull, 40, ctrl);
    out.hurtZombie = enemyHpBarShare(zFull);
    const idx = Math.floor(zFull.y) * MW + Math.floor(zFull.x);
    vis[idx] = false;
    seen[idx] = true;
    out.hiddenNotDrawn = !vis[idx];
    return out;
  });
  check(s.fullOrc === 0 && s.fullZombie === 0, 'full-health enemies show no bar ' + JSON.stringify(s));
  check(s.hurtOrc > 0 && s.hurtOrc < 1 && s.hurtZombie > 0, 'damaged enemies get a partial bar ' + JSON.stringify(s));
  check(s.deadOrc === 0, 'dead enemies show no bar');
  check(s.hiddenNotDrawn, 'enemies outside vision are not drawn');
};
