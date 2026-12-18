// Merges a file exported from the editor into data/*.json: npm run import -- path/to/export.json
//   Stats export (whiskeytunnels-data*.json)        -> data/defaults.json
//   Map export (whiskeytunnels-map-*.json)          -> data/maps.json (replaces the map with the same id)
//   Animations export (whiskeytunnels-animations*)  -> data/anims.json (adds or replaces those actions)
// Then it runs the data check. Fill any '?' tiles in an imported map before shipping it.
const fs = require('fs');
const path = require('path');
const { root, read, loadData } = require('./load-data');

const file = process.argv[2];
if (!file) {
  console.log('usage: npm run import -- path/to/export.json');
  process.exit(1);
}
const W = loadData();
const j = JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (f, v, indent) => fs.writeFileSync(path.join(root, f), JSON.stringify(v, null, indent) + '\n');

if (j.type === 'whiskeytunnels-animations') {
  const a = read('data/anims.json');
  a.actions = Object.assign(a.actions || {}, j.actions);
  write('data/anims.json', a, 1);
  console.log('merged ' + Object.keys(j.actions).length + ' animation actions into data/anims.json');
} else if (Array.isArray(j.rows)) {
  const m = read('data/maps.json');
  const id = j.id || process.argv[3];
  if (!id) {
    console.log('the map file has no id; pass one: npm run import -- file.json floor2');
    process.exit(1);
  }
  const map = Object.assign({}, m.maps[id], j, { name: j.name || id });
  map.kind = j.kind || (id === 'waves' ? 'waves' : 'dungeon');
  delete map.id;
  m.maps[id] = map;
  write('data/maps.json', m, 1);
  console.log('wrote map ' + id + ' into data/maps.json');
} else {
  write('data/defaults.json', W.WT_merge(W.WT_DEFAULTS, j), 2);
  console.log('merged the stats into data/defaults.json');
}
require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'check-data.js')], { stdio: 'inherit' });
