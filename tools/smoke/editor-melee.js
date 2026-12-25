const fs = require('fs');
const os = require('os');
const path = require('path');

// The Animations tab's combos and guard poses: edited on the timeline, drawn by the game, saved, undone and exported.
module.exports = async ({ browser, base, check, watch, shots }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }),
    ed = await ctx.newPage();
  watch(ed, 'editor melee');
  await ed.goto(base + 'editor.html#anims');
  await ed.waitForFunction(() => typeof studioNow !== 'undefined' && studioNow && scene, null, { timeout: 30000 });
  // stop at 40% of the strike and look at the picture
  const look = () =>
    ed.evaluate(() => {
      stage.playing = false;
      scene.draw(studioNow, document.getElementById('anStage'));
      const [first] = studioNow.combo('iron_sword', data.sword.styles.blade, 'knight');
      stage.t = first.a.wind + first.a.strike * 0.4;
      scene.draw(studioNow, document.getElementById('anStage'));
      return document.getElementById('anStage').toDataURL();
    });
  check(
    (await ed.$$('#anItems details:first-child button')).length === 10,
    'the ten melee combos are on the Animations tab'
  );
  const before = await look();
  // drag a middle keyframe, then type an angle
  const box = await ed.locator('#anTl').boundingBox();
  // the third keyframe, wherever the shipped combo has it
  const [key, was, hits] = await ed.evaluate(() => {
    const [s] = studioNow.combo('iron_sword', data.sword.styles.blade, 'knight');
    const { steps } = data.sword.styles.blade;
    const at = steps[0].pose[2][0];
    return [(16 + ((s.a.wind + at * s.a.strike) / s.end) * (1040 - 32)) / 1040, at, steps.length];
  });
  const y = box.y + (box.height * 42) / 96;
  await ed.mouse.move(box.x + box.width * key, y);
  await ed.mouse.down();
  await ed.mouse.move(box.x + box.width * key + 60, y, { steps: 4 });
  await ed.mouse.up();
  await ed.locator('.knobs input[type=number]').nth(1).fill('77');
  const pose = await ed.evaluate(() => data.sword.styles.blade.steps[0].pose[2]);
  check(pose[0] > was && pose[0] < 1 && pose[1] === 77, 'a keyframe moves by dragging and by typing ' + pose);
  check((await look()) !== before, 'the character in the preview follows the edit');
  await ed.screenshot({ path: path.join(shots, 'editor-combo.png') });
  // hits can be copied, moved and deleted; Ctrl+Z brings them back
  await ed.click('text=Copy hit');
  await ed.waitForTimeout(400);
  await ed.click('text=Delete hit');
  await ed.waitForTimeout(400);
  await ed.keyboard.press('Control+z');
  check(
    await ed.evaluate(n => data.sword.styles.blade.steps.length === n + 1, hits),
    'Ctrl+Z on a combo undoes a deleted hit'
  );
  await ed.keyboard.press('Control+z');
  await ed.click('#anItems >> text=Caught on the left');
  await ed.click('#anHold');
  await ed.locator('.knobs input[type=number]').nth(3).fill('-20');
  await ed.waitForTimeout(100);
  await ed.screenshot({ path: path.join(shots, 'editor-guard.png') });
  // every combo and pose draws, in every view
  const drawn = await ed.evaluate(() => {
    const cv = document.getElementById('anStage');
    let n = 0;
    for (const [id] of [...comboEntries(), ...guardEntries()]) {
      anSel = id;
      animUI();
      for (const dir of [1, 2, 3, 5, 6, 7]) {
        stage.dir = dir;
        for (let i = 0; i < 5; i++) {
          stage.t = (scene.len * i) / 5;
          scene.draw(studioNow, document.getElementById('anStage') || cv);
          n++;
        }
      }
    }
    return n;
  });
  check(drawn === 450, 'every combo and guard pose draws from every side');
  await ed.keyboard.press('Control+s');
  const kept = await ed.evaluate(() => localStorage.getItem('wt-data-v2'));
  check(
    kept.length < 9000 && JSON.parse(kept).saved === 2,
    'Save keeps only what changed (' + kept.length + ' characters)'
  );
  const [dl] = await Promise.all([ed.waitForEvent('download'), ed.click('#export')]);
  const file = path.join(os.tmpdir(), 'wt-editor-export-' + process.pid + '.json');
  await dl.saveAs(file);
  const out = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(
    out.stats.sword.styles.blade.steps[0].pose[2][1] === 77 && out.stats.sword.guard.poses.left.a === -20 && !out.maps,
    'Export writes one file with only the changes'
  );
  // the game takes them, and another browser gets them by importing the file
  const game = await ctx.newPage();
  watch(game, 'game with an edited combo');
  await game.goto(base + 'index.html?dev=arena&class=knight');
  await game.waitForFunction(() => typeof ctrl !== 'undefined' && ctrl && ctrl.c && time > 0); // the very first frame can step time slightly backwards, which counts as a stun
  check(
    await game.evaluate(() => {
      startSwing(ctrl, 'left');
      return ctrl.atk.pose[2][1] === 77 && SW.guard.poses.left.a === -20;
    }),
    'the game swings the edited combo'
  );
  await ctx.close();
  const other = await browser.newPage();
  watch(other, 'editor import');
  await other.goto(base + 'editor.html');
  await other.waitForSelector('#forms section');
  await other.setInputFiles('#import', file);
  await other.waitForSelector('.toast');
  check(
    await other.evaluate(() => data.sword.styles.blade.steps[0].pose[2][1] === 77 && unsaved().join() === 'stats'),
    'Import takes the exported file back'
  );
  await other.close({ runBeforeUnload: false });
  fs.unlinkSync(file);
};
