const fs = require('fs');
const path = require('path');

module.exports = async ({ browser, base, check }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base + '/index.html?noattract=1', { waitUntil: 'networkidle' });
  await page.click('#play');
  await page.click('#modes button[data-mode="story"]');
  await page.fill('#slots input[name=name]', 'Cut');
  await page.click('#go');
  await page.waitForFunction(() => window.__game.state === 'play');
  const played = await page.evaluate(() => {
    let first = null;
    for (let i = 0; i < 6000 && (cutscene || dialogue); i++) {
      if (dialogue?.lines?.length && !first) first = dialogue.lines[0].speaker;
      if (dialogue) dialogueKey(' ');
      else cutsceneTick(1 / 25);
    }
    return { first, done: !!story?.done?.venor_agrees, watched: !!story?.scenesWatched?.venor_agrees, hadCut: true };
  });
  check(played.first === 'player' && played.done, 'venor_agrees cutscene finishes with story event done');
  check(played.watched, 'venor_agrees marks scene watched');

  await page.evaluate(() => {
    cutscene = null;
    dialogue = null;
    playCutscene('venor_agrees', () => {}, { replay: true });
  });
  await page.waitForTimeout(200);
  let skipOk = await page.evaluate(() => {
    keys.escape = true;
    for (let i = 0; i < 80; i++) cutsceneTrySkip(0.02);
    keys.escape = false;
    return !cutscene;
  });
  check(skipOk, 'hold Esc skips an active cutscene');

  await page.evaluate(() => showMenu());
  await page.waitForFunction(() => window.__game.state === 'menu');
  const scenesBtn = await page.locator('#scenesButton').isVisible();
  check(scenesBtn, 'Scenes menu entry appears after watching venor_agrees');

  const ed = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await ed.goto(base + 'editor.html');
  await ed.waitForSelector('#forms *', { timeout: 15000 });
  await ed.click('nav button[data-tab="cutscenes"]');
  await ed.waitForSelector('#cutItems button', { timeout: 15000 });
  const hasVenor = await ed.locator('#cutItems button').filter({ hasText: 'Venor' }).count();
  check(hasVenor > 0, 'editor Cutscenes tab lists venor_agrees');
  const idx = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data/cutscenes/index.json'), 'utf8'));
  check(idx.scenes.includes('venor_agrees'), 'cutscenes index lists venor_agrees');
};
