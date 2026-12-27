// Floor in full light is copied in strips from ready-made pictures (js/37-ground.js), and weapons, legs and faces are
// stamped from pictures too. The floor has to look the same as when every tile is drawn on its own, also after the map
// changes under it.
module.exports = async ({ browser, base, check, failures }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => failures.push('lit ground pageerror: ' + e.message));
  await page.goto(base + 'index.html?dev=waves-1&seed=5&noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state === 'play', null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    const g = window.__game;
    g.paused = true;
    SET.renderScale = 22;
    applyRenderScale();
    for (let i = 0; i < 40; i++) {
      ents.length = 0;
      g.update(0.05);
    }
    // only the floor: everything after it stays out of the picture
    const kept = window.litFloor,
      picture = () => {
        ents.length = 0;
        for (let i = 0; i < 12; i++) g.render();
        const strips = litRuns.length / 3;
        return { strips, px: worldCtx.getImageData(0, 0, VW, VH).data };
      },
      /** Share of the picture that differs clearly between the strips and tile by tile. */
      compare = () => {
        const a = picture();
        window.litFloor = () => false;
        const b = picture();
        window.litFloor = kept;
        let off = 0;
        for (let i = 0; i < a.px.length; i += 4)
          if (
            Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) >
            30
          )
            off++;
        return { strips: a.strips, without: b.strips, off: +((off / (a.px.length / 4)) * 100).toFixed(2), px: a.px };
      },
      before = compare();
    // turn a lit tile into water: the strips have to follow
    const x = Math.floor(ctrl.x) + 2,
      y = Math.floor(ctrl.y),
      at = toScreen(x + 0.5, y + 0.5),
      dot = px => [...px.slice((Math.round(at.y) * VW + Math.round(at.x)) * 4).slice(0, 3)].join();
    map[y * MW + x] = 11;
    const after = compare(),
      changed = dot(before.px) !== dot(after.px);
    delete before.px;
    delete after.px;
    return { before, after, changed };
  });
  check(r.before.strips > 3 && !r.before.without, 'floor in full light is copied in strips ' + JSON.stringify(r));
  check(r.before.off < 0.3 && r.after.off < 0.3, 'and looks the same as tile by tile ' + JSON.stringify(r));
  check(r.changed, 'a changed tile shows in the lit floor ' + JSON.stringify(r));
  await page.close();
};
