const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check, watch, sim, root }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'musket');
  await page.goto(base + 'index.html');
  await page.waitForFunction(() => !!window.__game && !document.getElementById('dataLoading'), null, {
    timeout: 30000,
  });
  await page.evaluate(() => {
    window.__game.setMode('dungeon');
    window.__game.startRun();
    window.__game.setDepth(1);
  });
  await sim(page, 30);
  // musket_shot has recorded files; global musket muffle (lowpass)
  const soundsFile = JSON.parse(fs.readFileSync(path.join(root, 'data/sounds.json'), 'utf8')).sounds;
  check(
    Array.isArray(soundsFile.musket_shot.files) &&
      soundsFile.musket_shot.files.includes('sounds/musket_shot-1.mp3') &&
      fs.existsSync(path.join(root, 'sounds/musket_shot-1.mp3')) &&
      soundsFile.tree_fall.files.includes('sounds/tree_fall-1.mp3') &&
      soundsFile.ui_click.files.includes('sounds/ui_click-1.mp3'),
    'musket_shot, tree_fall and ui_click play files from sounds/'
  );
  await page.mouse.click(640, 400);
  const muffleGraph = await page.evaluate(async () => {
    await WT_SND.unlock();
    for (let i = 0; i < 100 && !WT_SND.source.musket_shot; i++) await new Promise(r => setTimeout(r, 50));
    const f = WT_SND.globalLowpass;
    return {
      has: !!f,
      type: f && f.type,
      idle: f && f.frequency.value,
      q: f && f.Q.value,
      source: WT_SND.source.musket_shot,
    };
  });
  check(
    muffleGraph.has &&
      muffleGraph.type === 'lowpass' &&
      muffleGraph.idle >= 19000 &&
      Math.abs(muffleGraph.q - 0.7) < 0.01,
    'global lowpass filter sits on the master output, open (20000 Hz, Q 0.7) when idle ' + JSON.stringify(muffleGraph)
  );
  check(muffleGraph.source === 'repo', 'musket_shot sound loads from the repo file (' + muffleGraph.source + ')');
  // fire the musket through startSwing and watch the cutoff dip and recover
  const muffleShot = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const waitAudio = async (since, sec) => {
      const deadline = Date.now() + 5000;
      while (WT_SND.ctx && WT_SND.ctx.currentTime - since < sec && Date.now() < deadline) await wait(15);
    };
    const sampleDip = async since => {
      let lo = Infinity;
      const deadline = Date.now() + 5000;
      while (WT_SND.ctx && WT_SND.ctx.currentTime - since < 0.52 && Date.now() < deadline) {
        if (WT_SND.ctx.currentTime - since >= 0.06) {
          const c = WT_SND.muffleCutoff();
          if (c !== null && c < lo) lo = c;
          if (lo < 2000) return lo;
        }
        await wait(15);
      }
      if (lo === Infinity && WT_SND.ctx && WT_SND.ctx.currentTime - since <= 0.55) {
        const c = WT_SND.muffleCutoff();
        if (c !== null) lo = c;
      }
      return lo === Infinity ? WT_SND.muffleCutoff() : lo;
    };
    const before = WT_SND.muffles;
    party = [ctrl];
    ents = [];
    held = null;
    ctrl.eq.weapon = 'musket';
    ctrl.hand = 'weapon';
    delete ctrl.loads.musket;
    ctrl.sta = maxSta(ctrl);
    ctrl.atk = null;
    const t0 = WT_SND.ctx.currentTime;
    startSwing(ctrl, 'thrust');
    const fired = !!ctrl.loads.musket;
    const triggered = WT_SND.muffles - before;
    const during = await sampleDip(t0);
    await waitAudio(t0, 1.35);
    const after = WT_SND.muffleCutoff();
    return { fired, triggered, during, after };
  });
  check(
    muffleShot.fired &&
      muffleShot.triggered === 1 &&
      muffleShot.during !== null &&
      muffleShot.during < 3000 &&
      muffleShot.after > 18000,
    'firing the musket dips the global lowpass and it recovers to open ' + JSON.stringify(muffleShot)
  );
  // retrigger mid-recovery, and calls without a live filter must not throw
  const menuFight = await page.evaluate(() => {
    const before = WT_SND.muffles,
      real = update;
    // one real step of the menu's fight, with a musket muffle fired in the middle of it
    update = () => void WT_SND.muffle();
    try {
      attractStep(1 / 60, 'behind');
    } finally {
      update = real;
    }
    return WT_SND.muffles === before;
  });
  check(menuFight, "a musket in the main menu's silent fight does not muffle the sound");

  const muffleAgain = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const waitAudio = async (since, sec) => {
      const deadline = Date.now() + 5000;
      while (WT_SND.ctx && WT_SND.ctx.currentTime - since < sec && Date.now() < deadline) await wait(15);
    };
    const sampleDip = async since => {
      let lo = Infinity;
      const deadline = Date.now() + 5000;
      while (WT_SND.ctx && WT_SND.ctx.currentTime - since < 0.52 && Date.now() < deadline) {
        if (WT_SND.ctx.currentTime - since >= 0.06) {
          const c = WT_SND.muffleCutoff();
          if (c !== null && c < lo) lo = c;
          if (lo < 2000) return lo;
        }
        await wait(15);
      }
      if (lo === Infinity && WT_SND.ctx && WT_SND.ctx.currentTime - since <= 0.55) {
        const c = WT_SND.muffleCutoff();
        if (c !== null) lo = c;
      }
      return lo === Infinity ? null : lo; // null: the page stalled past the whole dip, so nothing was seen
    };
    const t1 = WT_SND.ctx.currentTime;
    WT_SND.muffle();
    await waitAudio(t1, 0.5);
    const mid = WT_SND.muffleCutoff();
    let t2 = WT_SND.ctx.currentTime;
    let ok = WT_SND.muffle();
    let redip = await sampleDip(t2);
    for (let i = 0; i < 6 && redip === null; i++) {
      await waitAudio(t2, 0.5); // mid-recovery again
      t2 = WT_SND.ctx.currentTime;
      ok = WT_SND.muffle();
      redip = await sampleDip(t2);
    }
    await waitAudio(t2, 1.35);
    const end = WT_SND.muffleCutoff();
    const saved = WT_SND.globalLowpass;
    WT_SND.globalLowpass = null;
    const none = WT_SND.muffle();
    WT_SND.globalLowpass = saved;
    return { mid, ok, redip, end, none };
  });
  check(
    muffleAgain.ok &&
      muffleAgain.redip !== null &&
      muffleAgain.redip < 3000 &&
      muffleAgain.end > 18000 &&
      muffleAgain.none === false,
    'a second musket muffle mid-recovery retriggers cleanly and a missing filter is a no-op ' +
      JSON.stringify(muffleAgain)
  );
  await page.close();
};
