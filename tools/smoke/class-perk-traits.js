/** Class perk trait rework: unique ids, migration refund, core trait behavior. */

module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + 'index.html?stage=devtest&noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof allClassPerkIds === 'function', null, { timeout: 30000 });

  const ids = await page.evaluate(() => {
    const list = allClassPerkIds();
    const byClass = {};
    for (const cid of Object.keys(LV.classPerks || {})) {
      if (cid === 'ranger') continue;
      byClass[cid] = classPerks({ cid }).map(p => p.id);
    }
    const dup = list.filter((id, i) => list.indexOf(id) !== i);
    return { list, byClass, dup, n: list.length };
  });
  check(ids.dup.length === 0, 'class perk ids are unique across classes ' + JSON.stringify(ids.dup));
  check(
    Object.values(ids.byClass).every(arr => arr.length >= 3 && arr.length <= 4),
    'each class has 3–4 class perks ' + JSON.stringify(ids.byClass)
  );

  const mig = await page.evaluate(() => {
    const keep = party;
    const m = makeMember({ cid: 'mage', subclass: 'mage', gender: 'm' }, true);
    m.level = 6;
    m.points = 0;
    m.ranks[traitRankKey('arcane_tap')] = 3;
    m.ranks[traitRankKey('deep_channel')] = 1;
    m.perkSplitMig = 1;
    party = [m];
    migrateClassPerkReworkParty();
    const out = { pts: m.points, mig: m.perkSplitMig, old: m.ranks[traitRankKey('arcane_tap')] };
    party = keep;
    return out;
  });
  check(
    mig.pts === 9 && mig.mig === 2 && !mig.old,
    'class perk rework migration refunds obsolete traits once ' + JSON.stringify(mig)
  );

  const barb = await page.evaluate(() => {
    WT_DEV.load('gym', { cls: 'barbarian', level: 8, seed: 4 });
    window.__game.paused = true;
    const pk = classPerks(ctrl).find(p => p.id === 'line_breaker');
    ctrl.points = pk.max;
    ctrl.add.chargeDist = 0;
    while ((ctrl.ranks[traitRankKey(pk.id)] || 0) < pk.max) buyClassPerk(ctrl, pk);
    return { chargeDist: ctrl.add.chargeDist, rageTime: traitAdd(ctrl, 'rageTime') };
  });
  check(barb.chargeDist > 0.8, 'Barbarian Line Breaker raises charge distance ' + JSON.stringify(barb));

  await page.close();
};
