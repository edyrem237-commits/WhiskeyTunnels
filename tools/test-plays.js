// Plays the playthroughs of js/59-devplays.js with real key presses: node tools/test-plays.js [name ...]
// One that can't finish prints its report, which says at which step it stopped and what happened before that.
const { open } = require('./devlab-browser');

(async () => {
  const lab = await open();
  let failed = 0,
    n = 0;
  try {
    const names = process.argv.slice(2);
    if (!names.length) names.push(...(await lab.page.evaluate(() => window.WT_DEV.plays().map(p => p.id))));
    for (const name of names) {
      const r = await lab.page.evaluate(
        name => ({ ok: window.WT_DEV.play(name), report: window.WT_DEV.report({ log: 8 }) }),
        name
      );
      n++;
      if (r.ok) console.log('ok   ' + name);
      else {
        failed++;
        console.log('FAIL ' + name + '\n' + r.report);
      }
    }
    for (const e of lab.errors) console.log('FAIL page error: ' + e);
  } finally {
    await lab.close();
  }
  console.log('checks: ' + n);
  process.exit(failed || lab.errors.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL ' + (e.stack || e));
  process.exit(1);
});
