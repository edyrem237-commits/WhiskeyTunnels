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

  // Legacy opening:false events live in their own group at the end of the list
  await page.fill('#search', '');
  await page.evaluate(() => document.getElementById('search').dispatchEvent(new Event('input')));
  const groups = await page.$$eval('#list h3', list => list.map(h => h.textContent));
  check(
    groups.includes('Older campaign (pre-opening saves only)') &&
      groups.at(-1) === 'Older campaign (pre-opening saves only)' &&
      (await page.locator('#list [data-key="events/arrive_sword/lines"]').count()) === 1,
    'legacy pre-opening events are grouped separately at the end: ' + groups.join(', ')
  );

  // Normalized landed story edit auto-clears on reload, and outdated edit shows the banner + restore button
  const story = JSON.parse(await page.evaluate(() => fetch('data/story.json').then(r => r.text())));
  const agrees = story.events.find(e => e.id === 'venor_agrees').lines;
  const landed = agrees.map(l => ({
    speaker: l.speaker,
    text: l.text
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/\u2026/g, '...'),
  }));
  const spotted = story.events.find(e => e.id === 'venor_spotted').lines;
  await page.evaluate(
    ({ landed, spotted }) => {
      localStorage.setItem(
        'wt-edits-v1',
        JSON.stringify({
          edits: [
            {
              path: ['story', 'events', 'venor_agrees', 'lines'],
              old: [{ speaker: 'venor', text: 'old' }],
              new: landed,
            },
            {
              path: ['story', 'events', 'venor_spotted', 'lines'],
              old: [{ speaker: 'venor', text: 'Outdated original.' }],
              new: [{ speaker: 'venor', text: 'Stale draft.' }],
            },
          ],
        })
      );
      localStorage.removeItem('wt-dialogue-v1');
    },
    { landed, spotted }
  );
  await page.reload();
  await page.waitForSelector('#scene textarea');
  const statusText = await page.textContent('#status');
  check(
    statusText.startsWith('1 scene(s) rewritten') && statusText.includes('1 outdated'),
    'normalized landed edit cleared, outdated draft flagged: ' + statusText
  );
  await page.fill('#search', 'venor spotted');
  await page.click('#list [data-key="events/venor_spotted/lines"]');
  check(await page.locator('.outdated-banner').isVisible(), 'outdated draft shows warning banner');
  await page.click('.outdated-banner button');
  const restored = await page.locator('#scene textarea').first().inputValue();
  check(restored === spotted[0].text, 'restore button loads current game text: ' + restored);
  await page.close();
};
