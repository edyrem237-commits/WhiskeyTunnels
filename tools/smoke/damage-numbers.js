/** Damage numbers: the look goes by digits, size by share of health and chain, crowds add up, burning makes no chain. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'damage numbers');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  const s = await page.evaluate(async () => {
    await document.fonts.ready;
    const out = {};
    window.__game.paused = true;
    const load = (scene, level) => {
      window.WT_DEV.load(scene, { cls: 'knight', level, seed: 7 });
      window.__game.paused = true;
      ents = [];
      texts = [];
    };
    const foe = () => {
      spawnEnemy('orc', ctrl.x + 3, ctrl.y);
      ents[ents.length - 1].dummy = true;
      return ents[ents.length - 1];
    };
    const wait = seconds => {
      for (let i = 0; i < seconds * 60; i++) update(1 / 60);
    };
    load('arena', 3);
    out.looks = [7, 64, 482, 3950, 27400, 384000, 5e7].map(numberLook);
    const e = foe();
    const sizes = [];
    for (let i = 0; i < 4; i++) {
      damage(e, 5, ctrl);
      sizes.push(numberSize(ctrl.dmgText));
      wait(0.3);
    }
    out.chain = ctrl.dmgText.chain;
    out.tags = texts.filter(t => t.tag).length;
    out.grows = sizes.every((v, i) => !i || v > sizes[i - 1]);
    damage(e, 3, e, { by: ctrl, noZombieHit: true });
    out.burn = [ctrl.dmgText.chain, ctrl.dmgText.tag, ctrl.hitChain];
    wait(2);
    damage(e, 5, ctrl);
    out.broken = ctrl.dmgText.chain;
    wait(2);
    damage(e, e.maxhp * 0.9, ctrl);
    out.heavy = numberSize(ctrl.dmgText) / NUMBER_LOOKS[numberLook(ctrl.dmgText.v)].px;
    // zombie waves: a crowd's total decides the look
    load('waves-1', 4);
    for (let i = 0; i < 12; i++) damage(foe(), 60, ctrl);
    const crowd = texts.filter(t => t.num);
    out.crowd = [crowd.length, crowd[0].n, numberLook(crowd[0].v) > numberLook(crowd[0].v / 12)];
    render();
    out.drawn = NUMBER_PICTURES.size > 0 && document.fonts.check('20px "Metal Mania"');
    return out;
  });
  check(s.looks.join() === '0,1,2,3,4,5,5', 'every digit count has its own look ' + s.looks);
  check(s.chain === 4 && s.tags === 1 && s.grows, 'hits in a row make a growing chain ' + JSON.stringify(s));
  check(s.burn.join() === '1,false,4' && s.broken === 1, 'burning adds no link, a pause ends the chain');
  check(s.heavy > 1.25, 'a hit that takes most of the health is larger ' + s.heavy);
  check(s.crowd.join() === '1,12,true' && s.drawn, 'a crowd adds up to one number in the bigger look ' + s.crowd);
  await page.close();
};
