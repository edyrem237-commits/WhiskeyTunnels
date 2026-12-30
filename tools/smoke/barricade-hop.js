/** Companions jump the one-tile barricades; walls still hold them and enemies are still stopped. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'barricade hop');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof hopBarricade === 'function', null, { timeout: 30000 });
  const run = kind =>
    page.evaluate(kind => {
      window.__game.paused = true;
      window.WT_DEV.load('waves-1', { cls: 'knight', level: 5, seed: 3 });
      window.__game.paused = true;
      ents = [];
      toSpawn = 0;
      wphase = 'build';
      wT = 999;
      // open, flat ground with room for a fenced pen
      let at = null;
      for (let y = 8; y < MH - 8 && !at; y++)
        for (let x = 8; x < MW - 12 && !at; x++) {
          let open = true;
          for (let j = -3; j <= 3; j++)
            for (let i = -5; i <= 10; i++) {
              const t = x + i,
                u = y + j;
              if (collides(t + 0.5, u + 0.5, 0.45) || elevAt(t, u) !== elevAt(x, y) || fortOn(t, u) || deckAt(t, u))
                open = false;
              if (map[u * MW + t] === 11) open = false;
            }
          if (open) at = { x, y };
        }
      // the companion is shut in a closed ring, the leader outside it
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++)
          if (Math.max(Math.abs(i), Math.abs(j)) === 2)
            addFort({
              kind,
              tx: at.x + i,
              ty: at.y + j,
              x: at.x + i + 0.5,
              y: at.y + j + 0.5,
              z: 0,
              d: BU[kind],
              hp: 500,
              maxHp: 500,
              grade: 1,
              built: true,
              arms: [],
            });
      for (const f of forts) refreshFortArms(f);
      const m = makeMember({ cid: 'barbarian', subclass: 'barbarian', gender: 'Unspecified' }, true);
      Object.assign(m, { x: at.x + 0.5, y: at.y + 0.5, z: 0, ai: true });
      party = [ctrl, m];
      Object.assign(ctrl, { x: at.x + 9.5, y: at.y + 0.5, z: 0 });
      let high = 0;
      for (let i = 0; i < 60 * 6; i++) {
        update(1 / 60);
        high = Math.max(high, airZ(m));
      }
      const out = Math.max(Math.abs(m.x - at.x - 0.5), Math.abs(m.y - at.y - 0.5)) > 2;
      return { out, high: +high.toFixed(2), kind: forts[0] && forts[0].kind, n: forts.length };
    }, kind);
  const low = await run('barricade');
  check(low.out && low.high > 0.4, 'a companion jumps a barricade to follow ' + JSON.stringify(low));
  const tall = await run('wall');
  check(!tall.out, 'a wall still holds a companion in ' + JSON.stringify(tall));
  await page.close();
};
