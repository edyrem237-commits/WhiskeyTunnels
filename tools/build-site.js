// Makes one edition of the website from a copy of the repository (docs/handoff/editions.md). The deploy runs:
//   node tools/build-site.js public <folder with the released commit> site
//   node tools/build-site.js home . site/lalulelilo
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const STAMPED = ['index.html', 'editor.html', 'creator.html', 'export.html', 'js/boot.js', 'js/edition.js', 'sw.js'];

/** @param {'home' | 'public'} edition @param {string} from @param {string} to @param {string} build */
function buildSite(edition, from, to, build) {
  from = path.resolve(from);
  to = path.resolve(to);
  const list = require(path.join(from, 'tools/offline-files.js')).offlineFiles();
  // a release from before the editions goes out whole, as it was
  const split = fs.existsSync(path.join(from, 'js/edition.js'));
  if (edition === 'home' && !split) throw new Error('js/edition.js is missing');
  if (edition === 'public' && split)
    for (const f of [...list, 'sw.js']) fs.cpSync(path.join(from, f), path.join(to, f), { recursive: true });
  else
    for (const e of fs.readdirSync(from))
      if (!e.startsWith('.') && !['node_modules', 'roblox', 'smoke-shots', 'site'].includes(e))
        fs.cpSync(path.join(from, e), path.join(to, e), { recursive: true });
  for (const f of STAMPED) {
    const file = path.join(to, f);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, text.replaceAll('__BUILD__', build).replaceAll('__EDITION__', edition));
  }
  if (edition === 'home') {
    // its own app next to the public one on a Home Screen
    const file = path.join(to, 'manifest.webmanifest'),
      app = JSON.parse(fs.readFileSync(file, 'utf8'));
    Object.assign(app, { name: 'Whiskey Tunnels Home', short_name: 'Tunnels Home', id: 'whiskeytunnels-home' });
    fs.writeFileSync(file, JSON.stringify(app, null, 2));
  }
  fs.writeFileSync(path.join(to, 'offline.json'), JSON.stringify(list));
}
module.exports = { buildSite };
if (require.main === module) {
  const [edition, from, to] = process.argv.slice(2);
  if ((edition !== 'home' && edition !== 'public') || !from || !to)
    throw new Error('node tools/build-site.js home|public <from> <to>');
  const build = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: from, encoding: 'utf8' }).slice(0, 8);
  buildSite(edition, from, to, build);
  console.log(edition + ' edition: build ' + build + ' in ' + to);
}
