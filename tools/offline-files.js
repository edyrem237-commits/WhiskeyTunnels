// The files a device keeps to play without internet, for sw.js. The deploy writes them to offline.json:
//   node tools/offline-files.js > offline.json
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const PAGES = ['index.html', 'export.html', 'manifest.webmanifest'];
const FOLDERS = ['art', 'css', 'data', 'js', 'models', 'sounds', 'ui'];
const SKIP = /^data\/dialogue\/|^js\/editor\/|^js\/52-creator\.js$|^css\/(editor|creator|dialogue)\.css$|\.(txt|md)$/;

function offlineFiles() {
  const out = PAGES.slice();
  const walk = dir => {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = dir + '/' + e.name;
      if (e.isDirectory()) walk(file);
      else if (!e.name.startsWith('.') && !SKIP.test(file)) out.push(file);
    }
  };
  for (const dir of FOLDERS) if (fs.existsSync(path.join(root, dir))) walk(dir);
  return out;
}
module.exports = { offlineFiles };
if (require.main === module) console.log(JSON.stringify(offlineFiles()));
