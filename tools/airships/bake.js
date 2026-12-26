// Draws the airships' 2D sprites (art/airships/) and their measurements (js/66-airshipart.js) from the models in ships.mjs:
//   npm run airships            all of them
//   npm run airships -- large   only one (small, pirate, large, or afloat: the pirate ship on the water)
// Playwright is needed: npm i --no-save playwright
const fs = require('fs');
const os = require('os');
const path = require('path');
const esbuild = require('esbuild');
const prettier = require('prettier');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..', '..'),
  dir = path.join(root, 'art', 'airships'),
  list = path.join(root, 'js', '66-airshipart.js');
const SETS = { small: ['small', false], pirate: ['pirate', false], afloat: ['pirate', true], large: ['large', false] };

async function bakeSet(id, code) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error(e.message));
  await page.addScriptTag({ content: code });
  const info = await page.evaluate(a => window['AIRSHIP'].load(...a), SETS[id]);
  info.dirs = [];
  for (let d = 0; d < 16; d++) {
    const r = await page.evaluate(q => window['AIRSHIP'].bake(q), d);
    fs.writeFileSync(path.join(dir, id + '-' + d + '.webp'), Buffer.from(r.url.split(',')[1], 'base64'));
    info.dirs[d] = { at: r.at, parts: r.parts };
  }
  await browser.close();
  return info;
}
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  const built = path.join(os.tmpdir(), 'wt-airships.js');
  esbuild.buildSync({ entryPoints: [path.join(__dirname, 'page.mjs')], bundle: true, outfile: built });
  const code = fs.readFileSync(built, 'utf8'),
    ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SETS);
  const art = fs.existsSync(list) ? new Function(fs.readFileSync(list, 'utf8') + ';return AIRSHIP_ART')() : {};
  await Promise.all(ids.map(async id => (art[id] = await bakeSet(id, code))));
  const text =
    '// Made by tools/airships/bake.js, do not edit. For each airship: its ends, half widths from stern to bow, funnels, and for\n' +
    "// each of 16 headings the picture's place round the ship's middle (x, y, w, h) and its moving parts (x, y, w, h, then where\n" +
    '// each of the 4 frames lies in the picture).\n// prettier-ignore\nconst AIRSHIP_ART = ' +
    JSON.stringify(Object.fromEntries(Object.keys(SETS).map(k => [k, art[k]]))).replace(/("(dirs|small|pirate|afloat|large)":|\{"at")/g, '\n$1') + ';\n'; // prettier-ignore
  fs.writeFileSync(list, await prettier.format(text, { ...(await prettier.resolveConfig(list)), parser: 'babel' }));
  console.log('baked', ids.join(', '));
})();
