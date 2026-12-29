// The dialogue writing page (dialogue.html): it lists every line, keeps rewrites, and saves a file the import takes.
const fs = require('fs');
const { scenesAt } = require('../dialogue');

module.exports = async ({ browser, base, check, watch, shots }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'dialogue-page');
  await page.goto(base + 'dialogue.html');
  await page.waitForSelector('#scene textarea');

  const want = scenesAt();
  const count = Number((await page.textContent('#status')).split(' ')[0]);
  check(count === Object.keys(want).length, 'every scene is on the page: ' + count + ' of ' + Object.keys(want).length);
  for (const key of Object.keys(want).filter(k => k.startsWith('code/'))) {
    await page.fill('#search', '');
    await page.evaluate(() => document.getElementById('search').dispatchEvent(new Event('input')));
    const name = key.slice(5).replace(/_/g, ' ');
    await page.fill('#search', name);
    await page.click(`#list [data-key="${key}"]`);
    const got = await page.$$eval('#scene textarea', list => list.map(t => t.value));
    check(JSON.stringify(got) === JSON.stringify(want[key]), 'the lines written in code are all read: ' + key);
  }

  await page.fill('#search', '');
  const never = await page.$$eval('#list button.old', list => list.map(b => b.dataset.key.split('/')[1]));
  const expected =
    'arrive_bow,arrive_sword,arrive_tome,take_bow,take_later,take_sword,take_tome,venor_fleeing,venor_spotted';
  check(never.sort().join() === expected, 'scenes new games never show are marked: ' + never);
  await page.click('#list [data-key="events/venor_burned_village/lines"]');
  check(
    (await page.textContent('#scene .when')).includes('not seen'),
    'and a scene with a condition says when it plays'
  );

  await page.fill('#search', 'venor agrees');
  await page.click('#list [data-key="events/venor_agrees/lines"]');
  const first = page.locator('#scene textarea').first();
  await first.fill('A rewritten line.');
  await page.fill('#why', 'Trying the page.');
  await page.screenshot({ path: shots + '/dialogue-page.png' });
  await page.fill('#search', 'CHURCH LESSONS');
  await page.click('#list [data-key="code/CHURCH_LESSONS"]');
  await page.locator('#scene textarea').first().fill('A rewritten lesson.');

  await page.reload();
  await page.waitForSelector('#scene textarea');
  check(
    (await page.textContent('#status')).startsWith('2 scene(s) rewritten'),
    'rewrites are still there after a reload'
  );
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  const file = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  check(file.format === 'whiskeytunnels-edits-v1' && file.edits.length === 1, 'the file holds the story rewrite');
  check(file.edits[0].new[0].text === 'A rewritten line.', 'with its new words');
  check(
    file.notes.some(n => n.text.includes('A rewritten lesson.')) &&
      file.notes.some(n => n.text.includes('Trying the page.')),
    'and notes for a line written in code and the reason'
  );
  await page.close();
};
