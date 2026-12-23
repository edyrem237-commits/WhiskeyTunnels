// Look at any part of the game from the command line (the Dev lab, js/52-devlab.js):
//   npm run dev -- --list
//   npm run dev -- village-burned --class ranger --level 10 --time night --weather rainy --out shot.png
//   npm run dev -- arena --eval "WT_DEV.spawn('troll', 1, true)" --step 2 --state
// Flags: --class, --party a,b, --level, --seed, --time day|night|seconds, --weather, --god, --freeze, --talk,
// --eval <js run in the page>, --step <seconds simulated afterwards>, --state (print the run as JSON),
// --size WxH (default 1280x800), --out <png> (default: the OS temp folder). Page errors exit with code 1.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { open } = require('./devlab-browser');

(async () => {
  const args = process.argv.slice(2),
    flags = {};
  let scene = 'gym';
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) scene = a;
    else if (['--list', '--state', '--god', '--freeze', '--talk'].includes(a)) flags[a.slice(2)] = true;
    else flags[a.slice(2)] = args[++i];
  }
  const [width, height] = String(flags.size || '1280x800')
    .split('x')
    .map(Number);
  const lab = await open({ width, height });
  try {
    if (flags.list) {
      for (const s of await lab.page.evaluate(() => window.WT_DEV.scenes()))
        console.log(s.id.padEnd(28) + s.group + ': ' + s.label);
      return;
    }
    const opts = {
      cls: flags.class,
      party: flags.party,
      level: +flags.level || undefined,
      seed: +flags.seed || undefined,
      time: flags.time,
      weather: flags.weather,
      god: flags.god,
      freeze: flags.freeze,
      talk: flags.talk,
    };
    let state = await lab.page.evaluate(([id, o]) => window.WT_DEV.load(id, o), [scene, opts]);
    if (flags.eval) console.log('eval:', JSON.stringify(await lab.page.evaluate(flags.eval)));
    state = await lab.page.evaluate(seconds => {
      window.WT_DEV.step(seconds);
      window.__game.render();
      window.__game.render();
      return window.WT_DEV.state();
    }, +flags.step || 0.2);
    if (flags.state) console.log(JSON.stringify(state, null, 1));
    const out = path.resolve(flags.out || path.join(os.tmpdir(), 'whiskeytunnels-shots', 'dev', scene + '.png'));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await lab.page.screenshot({ path: out });
    console.log('saved ' + out);
  } finally {
    await lab.close();
    if (lab.errors.length) {
      console.log('page errors:\n' + lab.errors.join('\n'));
      process.exitCode = 1;
    }
  }
})().catch(e => {
  console.error(e.message || e);
  process.exit(1);
});
