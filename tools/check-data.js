// Checks data/*.json for mistakes: npm run data
// Also checks a file exported from the editor before it is merged: node tools/check-data.js path/to/export.json
// Exits with an error code when there are errors (warnings are printed but pass).
const fs = require('fs');
const path = require('path');
const { loadData, read } = require('./load-data');

const W = loadData();
let D = W.WT_DEFAULTS,
  maps = W.WT_MAPS_DEFAULT,
  anims = W.WT_ANIMS_SAVED,
  sounds = W.WT_SOUNDS_DEFAULT,
  skills = W.WT_SKILLS_DEFAULT;
const file = process.argv[2];
if (file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (j.format === 'whiskeytunnels-skill-drafts-v1') skills = j;
  else if (j.type === 'whiskeytunnels-animations') anims = j.actions;
  else if (j.type === 'whiskeytunnels-sounds') sounds = W.WT_merge(sounds, j);
  else if (Array.isArray(j.rows)) maps = { [j.id || 'imported']: j };
  else D = j;
}
const out = W.WT_check(D, maps, anims).concat(W.WT_checkSounds(sounds));
// validate skill trees and drafts
if (!skills || skills.format !== 'whiskeytunnels-skill-drafts-v1' || typeof skills.classes !== 'object') {
  out.push({ level: 'error', path: 'skills', msg: 'invalid whiskeytunnels-skill-drafts-v1 file' });
} else {
  for (const [cid, cls] of Object.entries(skills.classes)) {
    if (!D.classes[cid]) out.push({ level: 'warn', path: 'skills.classes.' + cid, msg: 'unknown class id' });
    for (const board of ['tree', 'skills']) {
      const b = cls && cls[board];
      if (!b || !Array.isArray(b.nodes) || !Array.isArray(b.links)) {
        out.push({ level: 'error', path: 'skills.classes.' + cid + '.' + board, msg: 'missing nodes or links array' });
        continue;
      }
      const ids = new Set(b.nodes.map(n => n.id));
      for (const e of b.links) {
        if (!ids.has(e.from) || !ids.has(e.to))
          out.push({
            level: 'error',
            path: 'skills.classes.' + cid + '.' + board + '.links',
            msg: 'link ' + e.from + ' -> ' + e.to + ' references a missing node',
          });
      }
    }
  }
}
// voxel prefabs (data/prefabs.json)
const prefabsFile = read('data/prefabs.json');
if (!prefabsFile || prefabsFile.format !== 'whiskeytunnels-prefabs-v1' || typeof prefabsFile.prefabs !== 'object') {
  out.push({ level: 'error', path: 'prefabs', msg: 'invalid whiskeytunnels-prefabs-v1 file' });
} else {
  out.push(...W.WT_checkPrefabs(prefabsFile.prefabs));
  for (const [mid, m] of Object.entries(W.WT_MAPS_DEFAULT || {})) {
    for (const inst of m.prefabs || []) {
      if (!prefabsFile.prefabs[inst.id])
        out.push({
          level: 'error',
          path: 'maps.' + mid + '.prefabs',
          msg: 'unknown prefab ' + JSON.stringify(inst.id),
        });
    }
    for (const br of m.bridges || []) {
      if (typeof br.x !== 'number' || typeof br.y !== 'number' || typeof br.z !== 'number')
        out.push({ level: 'error', path: 'maps.' + mid + '.bridges', msg: 'bridge must have numeric x, y, z' });
    }
  }
}
// sound files named in data/sounds.json must exist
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
// every dialogue carries a note for the designer and agents (see data/story.json 'notes')
const story = read('data/story.json');
const noNote = (p, note) => {
  if (!note) out.push({ level: 'error', path: 'story.' + p, msg: 'dialogue without a note' });
};
for (const e of story.events) if (e.lines || e.rainLines) noNote('events.' + e.id, e.note);
for (const [g, G] of Object.entries(story.residents))
  for (const p of G.people || []) if (p.talk?.length) noNote('residents.' + g + '.' + p.id, p.note);
noNote('town.newcomerTalk', story.town.newcomerNote);
noNote('quips', story.quips.note);
const T = story.ventureTalk;
for (const phase of ['lead', 'mark', 'meet', 'done', 'failed']) {
  for (const key of Object.keys(T[phase] || {})) noNote('ventureTalk.' + phase + '.' + key, T.about[phase + '.' + key]);
  for (const key of Object.keys(T.beatrice[phase] || {}))
    noNote('ventureTalk.beatrice.' + phase + '.' + key, T.about['beatrice.' + phase + '.' + key]);
}
for (const p of out) console.log((p.level === 'error' ? 'ERROR ' : 'warn  ') + p.path + ' ' + p.msg);
const errors = out.filter(p => p.level === 'error').length;
console.log(errors + ' errors, ' + (out.length - errors) + ' warnings');
process.exit(errors ? 1 : 0);
