// Builds the website from a copy of the repository, for the deploy.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const STAMPED = [
  'index.html',
  'editor.html',
  'creator.html',
  'export.html',
  'dialogue.html',
  'js/boot.js',
  'js/edition.js',
  'sw.js',
];

/** The titles of a copy's version notes (js/17-menu.js). */
function noteTitles(from) {
  const code = fs.readFileSync(path.join(from, 'js/17-menu.js'), 'utf8');
  return vm.runInNewContext(/const versionNotes = (\[[\s\S]*?\n\]);/.exec(code)[1]).map(n => n[0]);
}

/**
 * @param {'home' | 'public'} edition @param {string} from @param {string} to @param {string} build
 * @param {{ notes: string[], date: string }} [released] the released build
 */
function buildSite(edition, from, to, build, released) {
  from = path.resolve(from);
  to = path.resolve(to);
  const list = require(path.join(from, 'tools/offline-files.js')).offlineFiles();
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
    const file = path.join(to, 'manifest.webmanifest'),
      app = JSON.parse(fs.readFileSync(file, 'utf8'));
    Object.assign(app, { name: 'Whiskey Tunnels Home', short_name: 'Tunnels Home', id: 'whiskeytunnels-home' });
    fs.writeFileSync(file, JSON.stringify(app, null, 2));
    if (!released) throw new Error('the released build is missing');
    fs.writeFileSync(path.join(to, 'public.json'), JSON.stringify(released));
    list.push('public.json');
  }
  if (
    edition === 'home' &&
    fs.existsSync(path.join(from, 'dialogue.html')) &&
    fs.existsSync(path.join(from, 'tools/dialogue.js'))
  ) {
    const out = path.join(to, 'data/dialogue/code-scenes.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(require('./dialogue.js').codeScenesIn(from)));
  }
  if (fs.existsSync(path.join(from, 'tools/minify.js'))) {
    require('./minify.js').minifyScripts(path.join(to, 'js'));
  }
  fs.writeFileSync(path.join(to, 'offline.json'), JSON.stringify(list));
}
module.exports = { buildSite, noteTitles };
if (require.main === module) {
  const [edition, from, to, release] = process.argv.slice(2);
  if ((edition !== 'home' && edition !== 'public') || !from || !to || (edition === 'home' && !release))
    throw new Error(
      'node tools/build-site.js public <from> <to>, or home <from> <to> <folder with the released commit>'
    );
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const build = git(from, 'rev-parse', 'HEAD').slice(0, 8);
  const released = release && { notes: noteTitles(release), date: git(release, 'show', '-s', '--format=%cI', 'HEAD') };
  buildSite(edition, from, to, build, released || undefined);
  console.log(edition + ' edition: build ' + build + ' in ' + to);
}
