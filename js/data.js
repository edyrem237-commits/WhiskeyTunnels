// Shared by the game, the editor and the CI checks (tools/check-data.js).
// The data itself lives in data/*.json. js/boot.js fetches it into these globals before any other script runs:
//   WT_DEFAULTS     data/defaults.json  every tunable number and list
//   WT_SCHEMA       data/schema.json    the shape of WT_DEFAULTS, with descriptions (regenerate: npm run schema)
//   WT_LEGEND       data/maps.json      legend: map character -> meaning
//   WT_MAPS_DEFAULT data/maps.json      maps: authored maps, one character per tile
//   WT_ANIMS_SAVED  data/anims.json     actions: the designer's exported animations, made permanent
// The editor saves overrides in this browser's localStorage under the keys below; the loaders merge them over the files.
var WT_G = typeof window !== 'undefined' ? window : globalThis;

WT_G.WT_KEY = 'wt-data-v2';
WT_G.WT_MAPS_KEY = 'wt-maps-v1';
WT_G.WT_ANIMS_KEY = 'wt-anims-v1';
WT_G.WT_PREFABS_KEY = 'wt-prefabs-v1';

/** Voxel-prism prefabs: the editor's saved prefabs if valid, else data/prefabs.json. */
function WT_loadPrefabs() {
  const base = WT_G.WT_PREFABS_DEFAULT || {};
  const over = WT_stored(WT_G.WT_PREFABS_KEY);
  const okBox = b =>
    b &&
    typeof b === 'object' &&
    typeof b.x === 'number' &&
    typeof b.y === 'number' &&
    typeof b.z === 'number' &&
    typeof b.w === 'number' &&
    typeof b.d === 'number' &&
    typeof b.h === 'number' &&
    typeof b.color === 'string';
  const ok = p => p && typeof p === 'object' && Array.isArray(p.boxes) && p.boxes.every(okBox);
  if (over && typeof over === 'object') {
    const out = {};
    for (const k of Object.keys(over)) if (ok(over[k])) out[k] = over[k];
    if (Object.keys(out).length) return out;
  }
  return JSON.parse(JSON.stringify(base));
}

/** Validate voxel-prism prefabs. Returns a list of { level, path, msg }. */
function WT_checkPrefabs(prefabs) {
  const out = [];
  if (!prefabs || typeof prefabs !== 'object') {
    out.push({ level: 'error', path: 'prefabs', msg: 'should be an object' });
    return out;
  }
  const PARTS = ['base', 'wall', 'roof', 'prop', 'chimney'];
  const SHAPES = ['box', 'wedge', 'hip', 'halfwedge', 'pyramid', 'spire', 'cylinder', 'stairs'];
  const PATTERNS = ['plaster', 'fachwerk', 'stone', 'ashlar', 'shingle', 'tile', 'planks', 'flag'];
  const BIOMES = ['forest', 'snow', 'desert', 'ash', 'any'];
  for (const [id, p] of Object.entries(prefabs)) {
    const base = 'prefabs.' + id;
    if (!p || typeof p !== 'object') {
      out.push({ level: 'error', path: base, msg: 'should be an object' });
      continue;
    }
    if (!p.name || typeof p.name !== 'string')
      out.push({ level: 'error', path: base + '.name', msg: 'should be a non-empty string' });
    if (p.biome && !BIOMES.includes(p.biome))
      out.push({ level: 'warn', path: base + '.biome', msg: 'unknown biome ' + JSON.stringify(p.biome) });
    if (!Array.isArray(p.boxes) || !p.boxes.length) {
      out.push({ level: 'error', path: base + '.boxes', msg: 'should have at least one box' });
      continue;
    }
    p.boxes.forEach((b, idx) => {
      const bp = base + '.boxes[' + idx + ']';
      for (const k of ['x', 'y', 'z', 'w', 'd', 'h'])
        if (typeof b[k] !== 'number' || !isFinite(b[k]))
          out.push({ level: 'error', path: bp + '.' + k, msg: 'should be a finite number' });
      if (b.w <= 0 || b.d <= 0 || b.h <= 0) out.push({ level: 'error', path: bp, msg: 'w, d, h must be > 0' });
      if (typeof b.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(b.color))
        out.push({ level: 'error', path: bp + '.color', msg: 'should be a #rrggbb hex color' });
      if (b.part && !PARTS.includes(b.part))
        out.push({ level: 'error', path: bp + '.part', msg: 'invalid part ' + JSON.stringify(b.part) });
      if (b.shape && !SHAPES.includes(b.shape))
        out.push({ level: 'error', path: bp + '.shape', msg: 'unknown shape ' + JSON.stringify(b.shape) });
      if (b.shape && b.shape !== 'box' && !p.structure)
        out.push({ level: 'error', path: bp + '.shape', msg: 'shapes need "structure": true on the prefab' });
      for (const k of ['pattern', 'topPattern', 'gablePattern'])
        if (b[k] && !PATTERNS.includes(b[k]))
          out.push({ level: 'error', path: bp + '.' + k, msg: 'unknown pattern ' + JSON.stringify(b[k]) });
    });
  }
  return out;
}

/** Read a localStorage key as JSON, or null. */
function WT_stored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch (e) {
    return null;
  }
}

/** Overlay `over` on `base`. Keys that `base` lacks and values of the wrong type are ignored. */
function WT_merge(base, over) {
  if (!over || typeof over !== 'object') return base;
  const out = { ...base };
  for (const k of Object.keys(over)) {
    if (!(k in base)) continue;
    // Lists are values, not objects to merge key by key (a merged list came back as a plain object).
    if (Array.isArray(base[k])) {
      out[k] = Array.isArray(over[k]) ? over[k] : base[k];
      continue;
    }
    if (base[k] && typeof base[k] === 'object') {
      if (!Array.isArray(over[k])) out[k] = WT_merge(base[k], over[k]);
      continue;
    }
    out[k] = typeof over[k] === typeof base[k] ? over[k] : base[k];
  }
  return out;
}

/** The game data: defaults with the editor's saved overrides on top. @returns {WTData} */
function WT_load() {
  const over = WT_stored(WT_G.WT_KEY);
  const data = WT_merge(WT_G.WT_DEFAULTS, over);
  // Older editor saves include a full copy of the previous defaults.
  if (over && !over.scaling) {
    // saved before the number curve: untouched old values move to the new ones, edited values stay
    const was = [
      ['waves', 'maxAlive', 3000],
      ['sword', 'minVelocity', 0.4],
      ['sword', 'staminaRegen', 5],
      ['floors', 'enemyScalingPerFloor', 0.15],
    ];
    for (const [part, k, v] of was) if (over[part] && over[part][k] === v) data[part][k] = WT_G.WT_DEFAULTS[part][k];
  }
  if (data.items.tome.type === 'tool') data.items.tome.type = 'weapon';
  return data;
}

// ---------- edit mode (F2 in the game, js/35-editmode.js) ----------
// Edits are kept as a list of changes, never as a copy of the data: { path: [file, ...keys], old, new }. file is 'stats'
// (data/defaults.json) or 'story' (data/story.json). Inside a list, a key is the id of the entry.
// old null = something new, new null = a request to remove it (nothing changes until it is applied to the files).
WT_G.WT_EDITS_KEY = 'wt-edits-v1';
WT_G.WT_EDITS_FORMAT = 'whiskeytunnels-edits-v1';
const WT_copy = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const WT_same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const WT_step = (o, k) =>
  Array.isArray(o)
    ? (o.find(e => e && e.id === k) ?? (/^\d+$/.test(k) ? o[+k] : undefined))
    : o && Object.hasOwn(o, k)
      ? o[k]
      : undefined;
/** The value at a path, or null when there is none. */
function WT_editGet(files, path) {
  let o = files;
  for (const k of path) o = WT_step(o, k);
  return o ?? null;
}
/** Put a value at a path. Lists are refilled in place, so whoever holds one sees the new content. False if the path is gone. */
function WT_editSet(files, path, value) {
  const at = WT_editGet(files, path.slice(0, -1)),
    k = path[path.length - 1];
  // in a list, only a numbered list of lines can be replaced (one version of a venture's talk)
  if (!at || typeof at !== 'object' || (Array.isArray(at) && !Array.isArray(at[k]))) return false;
  if (value === null) delete at[k];
  else if (Array.isArray(at[k]) && Array.isArray(value)) at[k].splice(0, at[k].length, ...WT_copy(value));
  else at[k] = WT_copy(value);
  return true;
}
/** How a person looks: the fields edit mode may set, and what each may hold. */
const WT_LOOK = {
  name: v => typeof v === 'string' && !!v.trim() && v.length <= 60,
  gender: v => ['Unspecified', 'Female', 'Male', 'Nonbinary'].includes(v),
  hair: v => /^[mf]_[a-z0-9_]+$/.test(v),
  hairColor: v => /^([a-z_]+|#[0-9a-f]{6})$/.test(v),
  eyeColor: v => /^([a-z_]+|#[0-9a-f]{6})$/.test(v),
  color: v => /^#[0-9a-f]{6}$/.test(v),
  wears: v => /^[a-z]+$/.test(v),
  size: v => typeof v === 'number' && v >= 0.5 && v <= 1.5,
};
function WT_lookOk(path, v) {
  const f = path[path.length - 1],
    n = path.length;
  const who =
    (path[1] === 'player' && n === 3) ||
    (path[1] === 'companions' && n === 4) ||
    (path[1] === 'residents' && path[3] === 'people' && n === 6) ||
    (path[1] === 'town' && path[2] === 'newcomerLooks' && n === 5);
  return who && Object.hasOwn(WT_LOOK, f) && WT_LOOK[f](v);
}
// ---------- who made what (data/origins.json, js/39-origins.js) ----------
const WT_ORIGINS = ['yours', 'design', 'ai', 'outside'];
/** A short key for a line of words, so a mark stays with the exact text and drops when the text changes. */
function WT_hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
/** A mark set in edit mode: { origin, source?, note? }. A source is a web link. */
const WT_markOk = m =>
  !!m &&
  WT_ORIGINS.includes(m.origin) &&
  (m.source === undefined || /^https?:\/\/\S+$/.test(m.source)) &&
  (m.note === undefined || typeof m.note === 'string');
/** Is this a change edit mode can make? Keeps a damaged or hand-written list from breaking the game. */
function WT_editOk(e) {
  if (!e || !Array.isArray(e.path) || !e.path.every(k => typeof k === 'string')) return false;
  const [file, a] = e.path,
    v = e.new;
  if (file === 'origins') return e.path.length === 3 && a === 'marks' && WT_markOk(v);
  if (file === 'stats') {
    if (a !== 'items' || !/^[a-z][a-z0-9_]*$/.test(e.path[2] || '')) return false;
    if (e.path.length === 3)
      return v === null || (typeof v === 'object' && v.type === 'weapon' && typeof v.name === 'string');
    return e.path.length === 4 && ['string', 'boolean', 'number'].includes(typeof v) && typeof v === typeof e.old;
  }
  if (file !== 'story') return false;
  if (!Array.isArray(v)) return WT_lookOk(e.path, v);
  const spoken = () => v.every(l => l && typeof l.speaker === 'string' && typeof l.text === 'string');
  if (a === 'events') return ['lines', 'rainLines'].includes(e.path[3]) && spoken();
  if (a === 'ventureTalk') {
    if (e.path[2] !== 'byCast') return e.path.length === 5 && spoken();
    const [, , , phase, type, cast, index] = e.path;
    return (
      e.path.length === 7 &&
      /^(lead|meet|done|failed)$/.test(phase) &&
      /^(chest|hunt|rescue|hold|escort|refugees|defend|repair)$/.test(type) &&
      /^(solo|venor|beatrice|both)$/.test(cast) &&
      /^[0-9]$/.test(index) &&
      spoken()
    );
  }
  return (a === 'residents' || a === 'town') && v.every(l => typeof l === 'string');
}
/** The saved edits and notes of this browser. */
function WT_loadEdits() {
  const s = WT_stored(WT_G.WT_EDITS_KEY) || {};
  return {
    edits: (Array.isArray(s.edits) ? s.edits : []).filter(WT_editOk),
    notes: (Array.isArray(s.notes) ? s.notes : []).filter(
      n =>
        n &&
        typeof n.id === 'string' &&
        typeof n.text === 'string' &&
        (n.pics === undefined || (Array.isArray(n.pics) && n.pics.every(p => p && typeof p.id === 'string')))
    ),
  };
}

/** The authored maps: the editor's saved maps if there are any valid ones, else data/maps.json. */
function WT_loadMaps() {
  const over = WT_stored(WT_G.WT_MAPS_KEY);
  const ok = m => m && Array.isArray(m.rows) && m.rows.length && m.rows.every(r => typeof r === 'string');
  if (over && typeof over === 'object') {
    const out = {};
    for (const k of Object.keys(over)) if (ok(over[k])) out[k] = over[k];
    // maps saved before the dev-test stage existed don't have it
    if (!out.devtest && WT_G.WT_MAPS_DEFAULT.devtest)
      out.devtest = JSON.parse(JSON.stringify(WT_G.WT_MAPS_DEFAULT.devtest));
    if (Object.keys(out).length) return out;
  }
  return JSON.parse(JSON.stringify(WT_G.WT_MAPS_DEFAULT));
}

// Animations. Three kinds:
//   pose   - keyframes for a held weapon over the action's time (t 0..1). a = angle from facing (degrees), z = height (px), ext = reach (x weapon length), ease = 'ease' | 'linear'.
//   sprite - a sprite sheet (the designer's art): cols x rows frames, played in "order" at fps. When a sprite has a sheet, the game draws it instead of the placeholder block.
//   model  - the designer's 3D model of a held weapon (category weapon, one per weapon item): a .glb file (data URL from the editor, or a
//            path such as models/weapon.iron_sword.glb once imported). The game draws it in 3D from the hand along the weapon's line in every
//            pose, so all swing animations use it. axis = the model's length axis ('auto' = its longest side), flip = the tip is at the
//            low end of that axis, grip = where the hand holds it (0 = butt end, 1 = tip), roll = turn about its length (degrees),
//            scale = its length against the weapon's reach.
// Every action has a label and a category (player, enemy, object). Built-in actions are created from the game data, so new classes and enemies appear on their own.
function WT_animDefaults(D) {
  const A = {},
    deg = r => Math.round((r * 180) / Math.PI);
  const rest = { a: deg(0.75), z: 16, ext: 0.85 };
  const swing = {
    left: [
      { a: deg(-1.5), z: 8, ext: 0.95 },
      { a: deg(1.4), z: 4, ext: 1 },
    ],
    right: [
      { a: deg(1.5), z: 8, ext: 0.95 },
      { a: deg(-1.4), z: 4, ext: 1 },
    ],
    over: [
      { a: deg(0.1), z: 46, ext: 0.55 },
      { a: 0, z: -14, ext: 1 },
    ],
    thrust: [
      { a: deg(0.15), z: 4, ext: 0.45 },
      { a: 0, z: 2, ext: 1.3 },
    ],
  };
  const DIRN = { left: 'Swing left', right: 'Swing right', over: 'Overhead swing', thrust: 'Thrust' };
  const poseAction = (cat, label, s, e) => ({
    cat,
    label,
    kind: 'pose',
    keys: [
      Object.assign({ t: 0, ease: 'ease' }, rest),
      Object.assign({ t: 0.31, ease: 'ease' }, s),
      Object.assign({ t: 0.57, ease: 'ease' }, e),
      Object.assign({ t: 1, ease: 'ease' }, rest),
    ],
  });
  const still = (cat, label, p) => ({ cat, label, kind: 'pose', keys: [Object.assign({ t: 0, ease: 'linear' }, p)] });
  const sprite = (cat, label) => ({
    cat,
    label,
    kind: 'sprite',
    sheet: '',
    cols: 1,
    rows: 1,
    count: 1,
    order: '',
    fps: 8,
    loop: true,
    scale: 1,
  });
  A['player.rest'] = still('player', 'Weapon at rest (all classes)', rest);
  A['player.block'] = still('player', 'Weapon while blocking (enemies drawn as boxes)', { a: 11, z: 26, ext: 0.7 });
  for (const d of Object.keys(swing))
    A['player.swing_' + d] = poseAction('player', DIRN[d] + ' (all classes)', swing[d][0], swing[d][1]);
  for (const [id, c] of Object.entries(D.classes || {}))
    for (const [k, n] of [
      ['idle', 'idle'],
      ['walk', 'walk'],
      ['attack', 'attack'],
      ['cast', 'casting'],
      ['hurt', 'hurt'],
    ])
      A['player.' + id + '.' + k] = sprite('player', c.name + ': ' + n);
  A['enemy.rest'] = still('enemy', 'Weapon at rest (all enemies)', rest);
  for (const d of Object.keys(swing))
    A['enemy.swing_' + d] = poseAction('enemy', DIRN[d] + ' (all enemies)', swing[d][0], swing[d][1]);
  for (const [id, e] of Object.entries(D.enemies || {}))
    for (const [k, n] of [
      ['walk', 'walk'],
      ['attack', 'attack'],
      ['death', 'death'],
    ])
      A['enemy.' + id + '.' + k] = sprite('enemy', e.name + ': ' + n);
  for (const [id, p] of Object.entries(D.props || {})) A['object.' + id] = sprite('object', p.name + ' (container)');
  for (const [id, p] of Object.entries(D.build || {}))
    if (p && typeof p === 'object') A['object.build.' + id] = sprite('object', p.name + ' (fortification)');
  for (const [id, it] of Object.entries(D.items || {}))
    if (it && it.type === 'weapon')
      A['weapon.' + id] = {
        cat: 'weapon',
        label: it.name,
        kind: 'model',
        file: '',
        axis: 'auto',
        flip: false,
        grip: 0.12,
        roll: 0,
        scale: 1,
      };
  A['object.tree'] = sprite('object', 'Tree');
  for (const [id, t] of Object.entries(D.trees || {})) A['object.tree.' + id] = sprite('object', t.name + ' (tree)');
  for (const [id, p] of Object.entries(D.plants || {})) A['object.plant.' + id] = sprite('object', p.name + ' (plant)');
  A['object.sapling'] = sprite('object', 'Sapling');
  A['object.stump'] = sprite('object', 'Stump');
  A['object.fx.firewall'] = sprite('object', 'Firewall flame');
  A['object.fx.fireball'] = sprite('object', 'Fireball');
  return A;
}
/** Built-in animations, then data/anims.json, then the editor's saved edits. */
function WT_loadAnims(D) {
  const A = WT_animDefaults(D);
  const apply = src => {
    for (const [k, v] of Object.entries(src || {}))
      if (A[k] && v && v.kind === A[k].kind) A[k] = Object.assign({}, A[k], v, { cat: A[k].cat, label: A[k].label });
  };
  apply(WT_G.WT_ANIMS_SAVED);
  apply(WT_stored(WT_G.WT_ANIMS_KEY));
  return A;
}

// ---------- checking ----------
// WT_checkSchema checks a value against the small part of JSON Schema that data/schema.json uses:
// type, properties, required, additionalProperties, items, enum, minimum, maximum, pattern.
function WT_checkSchema(v, s, path, out) {
  const t = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
  if (s.type && !(s.type === t || (s.type === 'integer' && t === 'number'))) {
    out.push({ level: 'error', path, msg: 'should be ' + s.type + ', is ' + t });
    return out;
  }
  if (t === 'number') {
    if (!isFinite(v)) out.push({ level: 'error', path, msg: 'is not a finite number' });
    if (s.type === 'integer' && !Number.isInteger(v))
      out.push({ level: 'error', path, msg: 'should be a whole number' });
    if (s.minimum !== undefined && v < s.minimum) out.push({ level: 'warn', path, msg: v + ' is below ' + s.minimum });
    if (s.maximum !== undefined && v > s.maximum) out.push({ level: 'warn', path, msg: v + ' is above ' + s.maximum });
  }
  if (s.enum && !s.enum.includes(v))
    out.push({ level: 'error', path, msg: JSON.stringify(v) + ' should be one of ' + s.enum.join(', ') });
  if (t === 'string' && s.pattern && !new RegExp(s.pattern).test(v))
    out.push({ level: 'error', path, msg: JSON.stringify(v) + ' does not match ' + s.pattern });
  if (t === 'array' && s.items) v.forEach((x, i) => WT_checkSchema(x, s.items, path + '[' + i + ']', out));
  if (t === 'object') {
    const P = s.properties || {};
    for (const k of s.required || [])
      if (!(k in v)) out.push({ level: 'error', path: path + '.' + k, msg: 'is missing' });
    for (const k of Object.keys(v)) {
      if (P[k]) WT_checkSchema(v[k], P[k], path + '.' + k, out);
      else if (s.additionalProperties && typeof s.additionalProperties === 'object')
        WT_checkSchema(v[k], s.additionalProperties, path + '.' + k, out);
      else if (s.additionalProperties === false)
        out.push({ level: 'warn', path: path + '.' + k, msg: 'is not a known key (typo? or run npm run schema)' });
    }
  }
  return out;
}

/** "id x3, other" -> [['id', 3], ['other', 1]]. Unparseable parts come back with n = 0. */
function WT_splitList(str) {
  const out = [];
  for (const part of String(str || '').split(',')) {
    if (!part.trim()) continue;
    const mm = part.trim().match(/^([a-z0-9_]+)(?:\s*x\s*(\d+))?$/i);
    out.push(mm ? [mm[1], +mm[2] || 1] : [part.trim(), 0]);
  }
  return out;
}

/**
 * Check the game data, maps and animations for mistakes: wrong types, unknown keys, and references to
 * items, enemies, forms or map characters that don't exist. Returns a list of { level, path, msg }.
 */
function WT_check(D, maps, anims) {
  const out = [];
  if (WT_G.WT_SCHEMA) WT_checkSchema(D, WT_G.WT_SCHEMA, 'data', out);
  const ref = (path, id, table, what) => {
    if (!table || !(id in table))
      out.push({ level: 'error', path, msg: JSON.stringify(id) + ' is not a known ' + what });
  };
  const list = (path, str, table, what) => {
    for (const [id, n] of WT_splitList(str)) {
      if (!n) out.push({ level: 'error', path, msg: JSON.stringify(id) + ' should look like "id" or "id x3"' });
      else ref(path, id, table, what);
    }
  };
  for (const [id, c] of Object.entries(D.classes || {})) {
    list('data.classes.' + id + '.items', c.items, D.items, 'item');
    if ('alternateItems' in c) list('data.classes.' + id + '.alternateItems', c.alternateItems, D.items, 'item');
  }
  if (D.loot) list('data.loot.table', D.loot.table, D.items, 'item');
  for (const [id, A] of Object.entries(D.dungeon || {})) {
    if (!A || typeof A !== 'object') continue;
    for (const k of ['mix', 'summon', 'strong', 'boss']) list('data.dungeon.' + id + '.' + k, A[k], D.enemies, 'enemy');
  }
  if (maps) {
    const legend = WT_G.WT_LEGEND || {};
    for (const [id, m] of Object.entries(maps)) {
      const p = 'maps.' + id;
      if (!m || !Array.isArray(m.rows) || !m.rows.length) {
        out.push({ level: 'error', path: p + '.rows', msg: 'should be a list of strings' });
        continue;
      }
      const w = m.rows[0].length;
      let starts = 0,
        spawns = 0;
      m.rows.forEach((r, y) => {
        if (typeof r !== 'string')
          return out.push({ level: 'error', path: p + '.rows[' + y + ']', msg: 'is not a string' });
        if (r.length !== w)
          out.push({ level: 'warn', path: p + '.rows[' + y + ']', msg: 'is ' + r.length + ' wide, row 0 is ' + w });
        for (let x = 0; x < r.length; x++) {
          const ch = r[x];
          if (!(ch in legend))
            out.push({
              level: 'error',
              path: p + '.rows[' + y + '][' + x + ']',
              msg: JSON.stringify(ch) + ' is not in the legend',
            });
          if (ch === '@') starts++;
          if (ch === 'Z') spawns++;
          if (ch === '?')
            out.push({
              level: 'warn',
              path: p + '.rows[' + y + '][' + x + ']',
              msg: 'is still marked for Claude to finish',
            });
        }
      });
      if (starts > 1)
        out.push({ level: 'warn', path: p, msg: 'has ' + starts + ' party starts (@); the last one is used' });
      if ((m.kind === 'waves' || m.kind === 'devtest') && !spawns)
        out.push({ level: 'error', path: p, msg: 'has no zombie spawn points (Z)' });
    }
  }
  if (anims) {
    const base = WT_animDefaults(D);
    for (const [k, v] of Object.entries(anims)) {
      if (!base[k]) out.push({ level: 'warn', path: 'anims.' + k, msg: 'is not a known action, so it is ignored' });
      else if (!v || v.kind !== base[k].kind)
        out.push({ level: 'error', path: 'anims.' + k, msg: 'should be a ' + base[k].kind + ' action' });
    }
  }
  return out;
}

WT_G.WT_stored = WT_stored;
WT_G.WT_merge = WT_merge;
WT_G.WT_load = WT_load;
WT_G.WT_loadMaps = WT_loadMaps;
WT_G.WT_copy = WT_copy;
WT_G.WT_same = WT_same;
WT_G.WT_editGet = WT_editGet;
WT_G.WT_editSet = WT_editSet;
WT_G.WT_hash = WT_hash;
WT_G.WT_editOk = WT_editOk;
WT_G.WT_loadEdits = WT_loadEdits;
WT_G.WT_animDefaults = WT_animDefaults;
WT_G.WT_loadAnims = WT_loadAnims;
WT_G.WT_checkSchema = WT_checkSchema;
WT_G.WT_splitList = WT_splitList;
WT_G.WT_loadPrefabs = WT_loadPrefabs;
WT_G.WT_checkPrefabs = WT_checkPrefabs;
WT_G.WT_check = WT_check;
