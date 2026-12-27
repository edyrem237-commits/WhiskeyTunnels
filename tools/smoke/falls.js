/** Downed party members: lifting them with real keys (also under blows), and every stage of the fall gets drawn. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'falls');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 7, party: 'knight,mage' });
    window.__game.paused = true;
    ents = [];
    ctrl.maxhp = ctrl.hp = 1e6;
    const m = party[1];
    m.x = ctrl.x + 0.7;
    m.y = ctrl.y;
    window.hairWas = hairOf(m) + hairColorOf(m);
    damage(m, m.maxhp * 50, ctrl, { kb: 3 });
  });
  await page.keyboard.down('f');
  const held = await page.evaluate(() => {
    const d = downed[0],
      step = (n, hit) => {
        for (let i = 0; i < n && downed.length; i++) {
          if (hit && i % 6 === 0) damage(ctrl, 5, { x: ctrl.x - 1, y: ctrl.y }, { kb: 0 });
          ents = [];
          update(1 / 30);
          if (i % 5 === 0) render();
        }
      };
    step(45);
    const calm = d.p,
      kneels = ctrl.lifting && ctrl.crouchPose > 0.8;
    step(60, true);
    const hurt = d.p - calm;
    return { calm, hurt, kneels };
  });
  check(held.calm > 1.4 && held.kneels, 'holding F lifts, kneeling beside them ' + JSON.stringify(held));
  check(held.hurt > 0.9 && held.hurt < 1.4, 'steady blows slow a revive without stopping it: ' + held.hurt);
  await page.keyboard.up('f');
  const rest = await page.evaluate(() => {
    const d = downed[0],
      before = d.p;
    for (let i = 0; i < 30; i++) ((ents = []), update(1 / 30));
    const drains = d.p < before && !ctrl.lifting && hairOf(d.m) + hairColorOf(d.m) === window.hairWas,
      m = d.m,
      out = { drains, own: nearDowned(m) === null };
    const drawn = () => {
      const kinds = [];
      drawN = 0;
      MemberFalls.queue();
      for (let i = 0; i < drawN; i++) kinds.push(draws[i]?.held?.fallen || drawPool[i].held.fallen);
      return kinds.length;
    };
    out.body = drawn();
    d.t = 0.01;
    ents = [];
    update(1 / 30);
    out.last = fx.filter(f => f.kind === 'memberfall' && f.m === m && f.down).length;
    for (let i = 0; i < 40; i++) ((ents = []), update(1 / 30), render());
    out.after = drawn();
    for (let i = 0; i < 200; i++) ((ents = []), update(1 / 30));
    out.gone = !fx.some(f => f.kind === 'memberfall') && m.fallPose === null;
    // the last one standing: seen falling before the screen asks anything
    ctrl.hp = 1;
    damage(ctrl, 1e9, { x: ctrl.x - 1, y: ctrl.y }, { kb: 3 });
    out.state = state;
    out.waits = fallShowing() && waveReviveKey('n') && state === 'wave_revive';
    for (let i = 0; i < 90; i++) (update(1 / 30), i % 5 || render());
    out.asks = !fallShowing() && waveReviveKey('n') && state === 'dead';
    return out;
  });
  check(rest.drains && rest.own, 'letting go drains it, hair stays, and nobody is offered their own body');
  check(rest.body === 1 && rest.last === 1 && rest.after === 1 && rest.gone, 'body stays, dies, fades ' + JSON.stringify(rest)); // prettier-ignore
  check(rest.waits && rest.asks, 'the end screen waits for the last fall ' + JSON.stringify(rest));
  await page.close();
};
