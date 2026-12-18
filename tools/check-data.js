// Checks data/*.json for mistakes: npm run data
// Also checks a file exported from the editor before it is merged: node tools/check-data.js path/to/export.json
// Exits with an error code when there are errors (warnings are printed but pass).
const fs = require('fs');
const { loadData } = require('./load-data');

const W = loadData();
let D = W.WT_DEFAULTS,
  maps = W.WT_MAPS_DEFAULT,
  anims = W.WT_ANIMS_SAVED,
  sounds = W.WT_SOUNDS_DEFAULT;
const file = process.argv[2];
if (file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (j.type === 'whiskeytunnels-animations') anims = j.actions;
  else if (j.type === 'whiskeytunnels-sounds') sounds = W.WT_merge(sounds, j);
  else if (Array.isArray(j.rows)) maps = { [j.id || 'imported']: j };
  else D = j;
}
const out = W.WT_check(D, maps, anims).concat(W.WT_checkSounds(sounds));
// sound files named in data/sounds.json must exist
const path = require('path');
for (const [id, s] of Object.entries(W.WT_SOUNDS_DEFAULT.sounds))
  for (const f of s.files || [])
    if (!fs.existsSync(path.join(__dirname, '..', f)))
      out.push({ level: 'error', path: 'sounds.' + id + '.files', msg: f + ' does not exist' });
// 3D model files named in data/anims.json must exist
for (const [id, a] of Object.entries(W.WT_ANIMS_SAVED || {}))
  if (
    a &&
    a.kind === 'model' &&
    a.file &&
    !a.file.startsWith('data:') &&
    !fs.existsSync(path.join(__dirname, '..', a.file))
  )
    out.push({ level: 'error', path: 'anims.' + id + '.file', msg: a.file + ' does not exist' });
for (const p of out) console.log((p.level === 'error' ? 'ERROR ' : 'warn  ') + p.path + ' ' + p.msg);
const errors = out.filter(p => p.level === 'error').length;
console.log(errors + ' errors, ' + (out.length - errors) + ' warnings');
process.exit(errors ? 1 : 0);
