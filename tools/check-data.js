// Checks data/*.json for mistakes: npm run data
// Also checks a file exported from the editor before it is merged: node tools/check-data.js path/to/export.json
// Exits with an error code when there are errors (warnings are printed but pass).
const fs = require('fs');
const { loadData } = require('./load-data');

const W = loadData();
let D = W.WT_DEFAULTS,
  maps = W.WT_MAPS_DEFAULT,
  anims = W.WT_ANIMS_SAVED;
const file = process.argv[2];
if (file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (j.type === 'whiskeytunnels-animations') anims = j.actions;
  else if (Array.isArray(j.rows)) maps = { [j.id || 'imported']: j };
  else D = j;
}
const out = W.WT_check(D, maps, anims);
for (const p of out) console.log((p.level === 'error' ? 'ERROR ' : 'warn  ') + p.path + ' ' + p.msg);
const errors = out.filter(p => p.level === 'error').length;
console.log(errors + ' errors, ' + (out.length - errors) + ' warnings');
process.exit(errors ? 1 : 0);
