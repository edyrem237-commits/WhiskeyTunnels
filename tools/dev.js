// Look at and play any part of the game from the command line (the Dev lab: js/52-devlab.js, 59-devplay.js,
// 59-devview.js). Prints a short text report; takes a picture only when asked.
//   npm run dev -- --list                                     scenes, playthroughs and moments
//   npm run dev -- village-burned --class ranger --level 10   load a scene
//   npm run dev -- --to sword-taken                           play up to a moment
//   npm run dev -- --to camp --do "walk quest; talk"          then go on with these steps
//   npm run dev -- --play first-venture                       a whole playthrough
//   npm run dev -- arena --do "cheat WT_DEV.spawn('troll', 1, true); look troll; click" --strip 8 --over 0.8
//   npm run dev -- --replay bug.json.gz                       play a bug file (F8 in the game) again, all of it
//   npm run dev -- --replay bug.json.gz --until -2 --strip 8  stop 2 s before its end and show the next second
//   npm run dev -- --replay bug.json.gz --end                 the end as it was saved, not played. Also --saw: its picture
// Pictures (all go to --out, or the OS temp folder, and the path is printed):
//   --shot        the player's view          --both        player's view and fog off, side by side
//   --clear       fog off, lights on         --strip <n>   n frames of the next --over <seconds> (default 1), around --at
//   --bare        without the HUD            --zoom <n>    0.3 shows a large part of the map (no HUD)
//   --at <target> put the camera on something
// Text: --log <n> events to list (default 12), --screen every word on the screen, --state the run as JSON, --quiet
// Scene: --class, --party a,b, --level, --seed, --time day|night|seconds, --weather, --god, --freeze, --talk
// Other: --eval <js run in the page>, --step <seconds>, --size WxH (default 1280x800). Steps for --do: js/59-devplay.js.
// Exits with code 1 when a step fails or the page has an error.
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { open } = require('./devlab-browser');

const SWITCHES = [
  'list',
  'state',
  'god',
  'freeze',
  'talk',
  'shot',
  'both',
  'clear',
  'bare',
  'screen',
  'quiet',
  'end',
  'saw',
];

/** Set the page up like the player's, then play the file. False when the replay stops matching it. */
async function replay(lab, bug, flags) {
  await lab.page.evaluate(kept => {
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
  }, bug.settings);
  await lab.reload();
  const here = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  if (/^\w{8}$/.test(bug.build) && !here.startsWith(bug.build))
    console.log(`made with build ${bug.build}, not this one: git checkout it if the replay stops matching`);
  const r = await lab.page.evaluate(
    ([bug, how]) => window.WT_DEV.replay(bug, how),
    [bug, { end: !!flags.end, until: flags.until === undefined ? undefined : +flags.until }]
  );
  console.log(
    `replay: ${r.played.toFixed(1)} of ${r.seconds.toFixed(1)} s, ` +
      (r.matches ? 'the same as it was' + (r.note ? ' (' + r.note + ')' : '') : r.note)
  );
  for (const e of bug.errors) console.log(`error in the player's browser (${e.times}x, last ${e.last}): ${e.error}`);
  return r.matches;
}

(async () => {
  const args = process.argv.slice(2),
    flags = {};
  let scene = '';
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) scene = a;
    else if (SWITCHES.includes(a.slice(2))) flags[a.slice(2)] = true;
    else flags[a.slice(2)] = args[++i];
  }
  const packed = flags.replay && fs.readFileSync(flags.replay),
    bug = packed && JSON.parse(String(packed[0] === 0x1f ? zlib.gunzipSync(packed) : packed));
  if (bug) flags.size = bug.window.slice(0, 2).join('x');
  const [width, height] = String(flags.size || '1280x800')
    .split('x')
    .map(Number);
  const lab = await open({ width, height });
  let ok = true;
  try {
    if (flags.list) {
      const all = await lab.page.evaluate(() => ({
        scenes: window.WT_DEV.scenes(),
        plays: window.WT_DEV.plays(),
        moments: window.WT_DEV.moments(),
      }));
      const groups = {};
      for (const s of all.scenes) (groups[s.group] = groups[s.group] || []).push(s.id);
      for (const [g, ids] of Object.entries(groups)) console.log(g + ': ' + ids.join(' '));
      for (const p of all.plays)
        console.log(`play ${p.id}: ` + all.moments.filter(m => m.play === p.id).map(m => m.moment).join(' > ')); // prettier-ignore
      return;
    }
    if (bug) {
      ok = await replay(lab, bug, flags);
      if (flags.saw) {
        const saw = path.join(os.tmpdir(), 'whiskeytunnels-shots', 'dev', 'saw.jpg');
        fs.mkdirSync(path.dirname(saw), { recursive: true });
        fs.writeFileSync(saw, Buffer.from(bug.picture.split(',')[1], 'base64'));
        console.log('what the player saw: ' + saw);
      }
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
    if (!bug)
      ok = await lab.page.evaluate(
        ([scene, opts, f]) => {
          const D = window.WT_DEV;
          if (f.to) return D.goNow(f.to, f.do);
          if (f.play) return D.play('play ' + f.play + '\n' + (f.do || ''));
          D.load(scene || 'gym', opts);
          return f.do ? D.play(f.do) : true;
        },
        [scene, opts, flags]
      );
    if (flags.eval) console.log('eval:', JSON.stringify(await lab.page.evaluate(flags.eval)));
    if (bug && flags.do) ok = (await lab.page.evaluate(s => window.WT_DEV.play(s), flags.do)) && ok;
    if (flags.step || !(flags.do || flags.to || flags.play || bug))
      await lab.page.evaluate(s => window.WT_DEV.step(s), +flags.step || 0.2);
    if (!flags.quiet)
      console.log(
        await lab.page.evaluate(o => window.WT_DEV.report(o), { log: +(flags.log ?? 12), screen: !!flags.screen })
      );
    if (flags.state) console.log(JSON.stringify(await lab.page.evaluate(() => window.WT_DEV.state()), null, 1));
    const asked = ['shot', 'both', 'clear', 'bare', 'zoom', 'strip', 'out'].some(k => flags[k]);
    if (asked) {
      const url = await lab.page.evaluate(f => {
        const D = window.WT_DEV,
          view = { clear: !!f.clear, bare: !!f.bare, zoom: +f.zoom || 1 };
        const c = f.strip
          ? D.strip({ frames: +f.strip, over: +f.over || 1, at: f.at, clear: !!f.clear })
          : f.both
            ? D.both(f.at)
            : D.shot(view, f.at);
        return c.toDataURL('image/png');
      }, flags);
      const name = (bug && 'replay') || flags.to || flags.play || scene || 'gym',
        out = path.resolve(flags.out || path.join(os.tmpdir(), 'whiskeytunnels-shots', 'dev', name + '.png'));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
      console.log('saved ' + out);
    }
  } finally {
    await lab.close();
    if (lab.errors.length) console.log('page errors:\n' + lab.errors.join('\n'));
    if (lab.errors.length || !ok) process.exitCode = 1;
  }
})().catch(e => {
  console.error(e.message || e);
  process.exit(1);
});
