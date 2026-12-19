// Merges a file exported from the editor into data/*.json: npm run import -- path/to/export.json
//   Stats export (whiskeytunnels-data*.json)        -> data/defaults.json
//   Map export (whiskeytunnels-map-*.json)          -> data/maps.json (replaces the map with the same id)
//   Animations export (whiskeytunnels-animations*)  -> data/anims.json (adds or replaces those actions); 3D weapon
//                                                      models in it are written to models/<action id>.glb
//   Sounds export (whiskeytunnels-sounds*)          -> sounds/<id>-<n>.<ext> files and data/sounds.json (settings,
//   Skills export (whiskeytunnels-skills*.json)     -> data/skills.json (merges class boards and notes)
//                                                      and "files" for every sound that has the designer's audio)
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

if (j.format === 'whiskeytunnels-prefabs-v1' && j.prefabs && typeof j.prefabs === 'object') {
  const cur = read('data/prefabs.json');
  cur.prefabs = Object.assign(cur.prefabs || {}, j.prefabs);
  write('data/prefabs.json', cur, 2);
  console.log('merged ' + Object.keys(j.prefabs).length + ' prefab(s) into data/prefabs.json');
} else if (j.format === 'whiskeytunnels-skill-drafts-v1') {
  const cur = read('data/skills.json');
  cur.classes = Object.assign(cur.classes || {}, j.classes || {});
  write('data/skills.json', cur, 2);
  console.log('merged ' + Object.keys(j.classes || {}).length + ' class skill draft(s) into data/skills.json');
} else if (j.type === 'whiskeytunnels-sounds') {
  const s = read('data/sounds.json');
  s.mix = W.WT_merge(s.mix, j.mix);
  for (const [id, o] of Object.entries(j.sounds || {}))
    if (s.sounds[id]) s.sounds[id] = W.WT_merge(s.sounds[id], o);
    else console.log('skipped settings for unknown sound ' + id);
  const dir = path.join(root, 'sounds');
  fs.mkdirSync(dir, { recursive: true });
  const EXT = {
    'audio/wav': 'wav',
    'audio/x-wav': 'wav',
    'audio/wave': 'wav',
    'audio/mpeg': 'mp3',
    'audio/mp3': 'mp3',
    'audio/ogg': 'ogg',
  };
  let n = 0;
  for (const [id, list] of Object.entries(j.files || {})) {
    if (!s.sounds[id]) {
      console.log('skipped files for unknown sound ' + id);
      continue;
    }
    // replace this sound's old files
    for (const f of fs.readdirSync(dir)) if (f.startsWith(id + '-')) fs.unlinkSync(path.join(dir, f));
    s.sounds[id].files = list.map((f, i) => {
      const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(f.data);
      if (!m) throw new Error(id + ': file ' + f.name + ' is not a data URL');
      const ext =
        EXT[m[1]] ||
        path
          .extname(f.name || '')
          .slice(1)
          .toLowerCase() ||
        'wav';
      if (!['wav', 'mp3', 'ogg'].includes(ext)) throw new Error(id + ': ' + f.name + ' is not wav, mp3 or ogg');
      const name = 'sounds/' + id + '-' + (i + 1) + '.' + ext;
      fs.writeFileSync(path.join(root, name), m[2] ? Buffer.from(m[3], 'base64') : decodeURIComponent(m[3]));
      n++;
      return name;
    });
  }
  write('data/sounds.json', s, 1);
  console.log('wrote ' + n + ' sound file(s) into sounds/ and merged the settings into data/sounds.json');
} else if (j.type === 'whiskeytunnels-animations') {
  const a = read('data/anims.json');
  for (const [id, v] of Object.entries(j.actions || {})) {
    if (!v || v.kind !== 'model' || !String(v.file || '').startsWith('data:')) continue;
    const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(v.file);
    if (!m) throw new Error(id + ': the model is not a data URL');
    fs.mkdirSync(path.join(root, 'models'), { recursive: true });
    const name = 'models/' + id + '.glb';
    fs.writeFileSync(path.join(root, name), m[2] ? Buffer.from(m[3], 'base64') : decodeURIComponent(m[3]));
    v.file = name;
    console.log('wrote ' + name);
  }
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
// format what was written the way the repo's checks expect (Prettier is a dev dependency: npm ci)
try {
  require('child_process').execFileSync(
    process.execPath,
    [require.resolve('prettier/bin/prettier.cjs'), '--write', 'data'],
    {
      cwd: root,
      stdio: 'ignore',
    }
  );
} catch (e) {
  console.log('could not run Prettier (npm ci first?); run npm run fix before committing');
}
require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'check-data.js')], { stdio: 'inherit' });
