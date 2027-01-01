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
  if (j.format === 'whiskeytunnels-editor-v1') {
    // everything changed in the editor, in one file
    if (j.stats) D = W.WT_merge(D, j.stats);
    if (j.animations) anims = j.animations;
    if (j.maps) maps = j.maps.maps;
    if (j.sounds) sounds = W.WT_fitSounds(j.sounds);
    if (j.skills) skills = j.skills;
  } else if (j.format === 'whiskeytunnels-skill-drafts-v1') skills = j;
  else if (j.type === 'whiskeytunnels-animations') anims = j.actions;
  else if (j.type === 'whiskeytunnels-sounds') sounds = W.WT_fitSounds(j);
  else if (Array.isArray(j.rows)) maps = { [j.id || 'imported']: j };
  else D = W.WT_merge(D, j);
}
const out = W.WT_check(D, maps, anims).concat(W.WT_checkSounds(sounds));
// validate skill trees and drafts
if (!skills || skills.format !== 'whiskeytunnels-skill-drafts-v1' || typeof skills.classes !== 'object') {
  out.push({ level: 'error', path: 'skills', msg: 'invalid whiskeytunnels-skill-drafts-v1 file' });
} else {
  for (const [cid, cls] of Object.entries(skills.classes)) {
    if (!D.classes[cid] && !Object.values(D.classes).some(c => c.alternate === cid))
      out.push({ level: 'warn', path: 'skills.classes.' + cid, msg: 'unknown class id' });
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
// Each party has ten scenes per mission phase, with a distinct line for every speaker.
const ventureLines = new Set();
const ventureVoices = new Set(['player', 'venor', 'nun', ...T.people.map(p => p.id)]);
const castSpeakers = {
  solo: ['player'],
  venor: ['player', 'venor'],
  beatrice: ['player', 'nun'],
  both: null, // anyone in the scene may speak, in any order, but the player always has a line
};
for (const phase of ['lead', 'meet', 'done', 'failed']) {
  const types =
    phase === 'failed' ? ['escort', 'refugees', 'defend'] : ['chest', ...Object.keys(story.campaign.ventures)];
  for (const type of types) {
    const prefix = 'story.ventureTalk.byCast.' + phase + '.' + type;
    noNote('ventureTalk.byCast.' + phase + '.' + type, T.about[phase + '.' + type]);
    for (const [cast, speakers] of Object.entries(castSpeakers)) {
      const scenes = T.byCast?.[phase]?.[type]?.[cast];
      const issue = msg => out.push({ level: 'error', path: prefix + '.' + cast, msg });
      if (!Array.isArray(scenes) || scenes.length !== 10) {
        issue('expected 10 scenes');
        continue;
      }
      for (const [index, scene] of scenes.entries()) {
        if (
          !Array.isArray(scene) ||
          (speakers
            ? scene.length !== speakers.length || scene.some((l, i) => l?.speaker !== speakers[i])
            : !scene.some(l => l?.speaker === 'player') ||
              !scene.some(l => l?.speaker === 'venor' || l?.speaker === 'nun') ||
              scene.some(l => !ventureVoices.has(l?.speaker)))
        ) {
          issue('incorrect speakers in scene ' + (index + 1));
          continue;
        }
        for (const { text } of scene) {
          const normalized =
            typeof text === 'string'
              ? text
                  .normalize('NFKC')
                  .toLowerCase()
                  .replace(/[^\p{L}\p{N}]/gu, '')
              : '';
          if (!normalized || ventureLines.has(normalized))
            issue('missing or repeated dialogue in scene ' + (index + 1));
          ventureLines.add(normalized);
        }
      }
    }
  }
}
// the Credits page names every outside source we know of
if (!file) {
  const { credits, marks } = require('../data/origins.json');
  for (const [key, m] of Object.entries(marks))
    if (m.origin === 'outside' && m.source && !credits.some(c => c.source === m.source))
      out.push({
        level: 'warn',
        path: 'origins.marks.' + key,
        msg: 'no author or license in "credits" for ' + m.source,
      });
}
// every change to a line is written down with its reason (tools/dialogue.js)
if (!file) {
  const CUT_OPS = new Set([
    'place',
    'face',
    'emote',
    'pose',
    'walk',
    'say',
    'camera',
    'fade',
    'sound',
    'music',
    'fx',
    'shake',
    'spawn',
    'despawn',
    'wait',
    'sync',
  ]);
  const cutDir = path.join(__dirname, '..', 'data/cutscenes');
  const cutIdx = read('data/cutscenes/index.json');
  const sounds = read('data/sounds.json') || {};
  const soundIds = new Set(Object.keys(sounds.sounds || sounds));
  if (!cutIdx || cutIdx.format !== 'whiskeytunnels-cutscenes-index-v1' || !Array.isArray(cutIdx.scenes))
    out.push({ level: 'error', path: 'cutscenes/index', msg: 'invalid cutscenes index' });
  else {
    const listed = new Set(cutIdx.scenes);
    if (fs.existsSync(cutDir))
      for (const name of fs.readdirSync(cutDir)) {
        if (!name.endsWith('.json') || name === 'index.json') continue;
        const id = name.slice(0, -5);
        if (!listed.has(id))
          out.push({ level: 'warn', path: 'data/cutscenes/' + name, msg: 'not listed in index.json' });
      }
    for (const id of cutIdx.scenes) {
      const fp = 'data/cutscenes/' + id + '.json';
      if (!fs.existsSync(path.join(__dirname, '..', fp)))
        out.push({ level: 'error', path: fp, msg: 'missing cutscene file' });
      else {
        const raw = read(fp);
        if (!raw || raw.format !== 'whiskeytunnels-cutscene-v1' || raw.id !== id)
          out.push({ level: 'error', path: fp, msg: 'invalid cutscene format or id' });
        if (!Array.isArray(raw.steps) || !raw.steps.length)
          out.push({ level: 'error', path: fp + '.steps', msg: 'cutscene needs steps' });
        for (const st of raw.steps || []) {
          if (!st || !CUT_OPS.has(st.op))
            out.push({ level: 'error', path: fp, msg: 'unknown cutscene op ' + (st && st.op) });
          if (st && (typeof st.at !== 'number' || !Number.isFinite(st.at)))
            out.push({ level: 'error', path: fp, msg: 'cutscene step missing numeric at' });
          if (st && st.op === 'say') {
            const ev = story.events.find(e => e.id === (st.event || raw.eventId));
            const lines = (ev && ev.lines) || [];
            if (Array.isArray(st.lines)) {
              const a = st.lines[0] | 0,
                b = st.lines[1] | 0;
              if (!ev || a < 0 || b < a || !lines[a] || !lines[b])
                out.push({ level: 'error', path: fp, msg: 'say lines out of range ' + a + '..' + b });
            } else if (!ev || !lines[st.line | 0])
              out.push({ level: 'error', path: fp, msg: 'say references missing line ' + (st.line | 0) });
          }
          if (st && st.op === 'sound' && st.id && !soundIds.has(st.id))
            out.push({ level: 'warn', path: fp, msg: 'sound references unknown id ' + st.id });
        }
      }
    }
  }
}
if (!file) out.push(...require('./dialogue').checkDialogue());
for (const p of out) console.log((p.level === 'error' ? 'ERROR ' : 'warn  ') + p.path + ' ' + p.msg);
const errors = out.filter(p => p.level === 'error').length;
console.log(errors + ' errors, ' + (out.length - errors) + ' warnings');
process.exit(errors ? 1 : 0);
