const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

/** Play for a moment like a person does, press F8, and see the file play out the same in a fresh page. */
module.exports = async ({ browser, base, check, watch, root }) => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  watch(page, 'recorder');
  await page.goto(base + 'index.html?noaudio=1&noattract=1');
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 90000 });
  await page.evaluate(() => window.WT_DEV.load('floor-3', { cls: 'mage' }));
  await page.mouse.move(700, 300);
  for (const k of ['w', 'd', 'Tab', 'Tab', ' ', 's', 'a', '2', 'e']) {
    await page.keyboard.down(k);
    await page.mouse.move(300 + k.charCodeAt(0) * 3, 250);
    await page.waitForTimeout(150);
    await page.mouse.click(300 + k.charCodeAt(0) * 3, 300);
    await page.keyboard.up(k);
  }
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('F8')]);
  const file = path.join(os.tmpdir(), 'whiskeytunnels-test', 'recorder-test.json.gz');
  await download.saveAs(file);
  const size = fs.statSync(file).size;
  check(size > 1e4 && size < 1e6, 'F8 downloads a small bug file (' + Math.round(size / 1024) + ' KB)');

  // the same walk, so the same place, dice and enemies, in another page
  const dev = (...args) => {
    try {
      return execFileSync(process.execPath, [path.join(root, 'tools/dev.js'), '--replay', file, ...args], { encoding: 'utf8' }); // prettier-ignore
    } catch (e) {
      return 'FAILED ' + e.stdout + e.stderr;
    }
  };
  const all = dev('--shot'),
    where = await page.evaluate(() => ctrl.x.toFixed(1) + ',' + ctrl.y.toFixed(1));
  check(/the same as it was/.test(all) && all.includes('dungeon floor 3'), 'the replay matches: ' + all.split('\n')[0]);
  // it stops on the last frame before that, and a slow machine draws few
  const part = dev('--until', '0.5'),
    [, played, total] = (part.match(/replay: ([\d.]+) of ([\d.]+) s/) || []).map(Number);
  check(played <= 0.5 && total > 1, 'a replay can stop part of the way: ' + part.split('\n')[0]);
  const end = dev('--end', '--shot');
  check(/not played/.test(end) && !/FAILED|error/i.test(end), 'the end can be shown without playing, near ' + where + ' ' + end.slice(0, 200)); // prettier-ignore

  // nothing in play may be left out of a copy, except what is known to come back by itself
  const lost = await page.evaluate(() => {
    window.__game.paused = true;
    const fixed = new Set(recCopy().left),
      out = {};
    for (const s of [
      'campaign-start',
      'village-burned',
      'village-stage-4',
      'venture-hold',
      'venture-escort',
      'interior-church-repaired',
      'relic-sword',
      'waves-10',
      'gym',
      'world-map',
    ]) {
      window.WT_DEV.load(s, { cls: 'mage' });
      window.WT_DEV.step(1);
      dialogue = null;
      for (const l of recCopy().left) if (!fixed.has(l) && !l.endsWith('.paint')) out[l] = s;
    }
    return out;
  });
  check(!Object.keys(lost).length, 'a bug file holds everything in play. A function kept in the run needs madeBy (js/02-core.js) ' + JSON.stringify(lost)); // prettier-ignore
  await page.close();
};
