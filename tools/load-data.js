// Loads data/*.json and js/data.js into this Node process the same way js/boot.js does in the browser.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));

function loadData() {
  const maps = read('data/maps.json');
  globalThis.WT_DEFAULTS = read('data/defaults.json');
  globalThis.WT_SCHEMA = read('data/schema.json');
  globalThis.WT_LEGEND = maps.legend;
  globalThis.WT_MAPS_DEFAULT = maps.maps;
  globalThis.WT_ANIMS_SAVED = read('data/anims.json').actions || {};
  globalThis.WT_SOUNDS_DEFAULT = read('data/sounds.json');
  globalThis.WT_SKILLS_DEFAULT = read('data/skills.json');
  globalThis.WT_PREFABS_DEFAULT = (read('data/prefabs.json') || {}).prefabs || {};
  globalThis.WT_STORY_DEFAULT = read('data/story.json') || {};
  globalThis.WT_VILLAGE_DEFAULT = read('data/village.json') || {};
  const cutIdx = read('data/cutscenes/index.json');
  const cutscenes = {};
  for (const id of cutIdx.scenes || []) cutscenes[id] = read('data/cutscenes/' + id + '.json');
  globalThis.WT_CUTSCENES_DEFAULT = cutscenes;
  globalThis.localStorage = { getItem: () => null };
  require(path.join(root, 'js/data.js'));
  require(path.join(root, 'js/sound.js'));
  return globalThis;
}
module.exports = { root, read, loadData };
