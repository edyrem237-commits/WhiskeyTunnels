const fs = require('fs');
const path = require('path');

/** The airships: a picture for every heading, flying their round, and seeing through one that hides you. */
module.exports = async ({ browser, base, check, watch }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'airships');
  await page.goto(base + 'index.html?noaudio=1');
  await page.waitForFunction(() => window.WT_DEV && typeof addAirship === 'function', null, { timeout: 30000 });
  const s = await page.evaluate(async () => {
    const out = {};
    window.__game.paused = true;
    window.WT_DEV.load('airships', { seed: 3 });
    window.__game.paused = true;
    out.files = Object.entries(AIRSHIP_ART).flatMap(([k, A]) => A.dirs.map((_, d) => k + '-' + d + '.webp'));
    out.kinds = Object.keys(AIRSHIP_KINDS).sort().join() === Object.keys(AIRSHIP_ART).sort().join();
    const small = airships.find(q => q.kind === 'small'),
      moored = airships.find(q => q.kind === 'afloat'),
      from = [moored.x, moored.y],
      dirs = new Set();
    let far = 0;
    for (let i = 0; i < 30 * 120; i++) {
      updateAirships(1 / 30);
      dirs.add(shipDir(small.face));
      far = Math.max(far, Math.hypot(small.x - 16, small.y - 29));
    }
    out.round = dirs.size === SHIP_DIRS && far < 16;
    out.moored = moored.x === from[0] && moored.y === from[1];
    airships = [];
    const over = addAirship('large', ctrl.x + 3, ctrl.y + 3),
      away = addAirship('small', ctrl.x - 9, ctrl.y + 9);
    seen.fill(1);
    render();
    for (let i = 0; i < 100 && !(over.pic && away.pic); i++) {
      await new Promise(r => setTimeout(r, 50));
      render();
    }
    for (let i = 0; i < 60; i++) render();
    out.drawn = !!over.pic && over.pic.naturalWidth >= AIRSHIP_ART.large.dirs[0].at[2];
    out.fade = over.fade < 0.4 && away.fade > 0.95;
    newMap(20, 20, 0);
    out.gone = !airships.length;
    return out;
  });
  const dir = path.join(__dirname, '..', '..', 'art', 'airships');
  check('airships: every kind has a picture for each of 16 headings', s.kinds && s.files.length === 64 && s.files.every(f => fs.existsSync(path.join(dir, f)))); // prettier-ignore
  check('airships: one flies its round through every heading, a moored one stays', s.round && s.moored);
  check('airships: drawn, and you see through the one that hides you', s.drawn && s.fade);
  check('airships: gone with the map', s.gone);
  await page.close();
};
