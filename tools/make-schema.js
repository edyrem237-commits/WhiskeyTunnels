// Writes data/schema.json from data/defaults.json: npm run schema
// Run it after adding or removing a key in defaults.json. It keeps the hand-written parts of the old schema
// (description, enum, minimum, maximum, pattern) for every key that still exists.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(root, 'data/defaults.json'), 'utf8'));
const file = path.join(root, 'data/schema.json');
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const KEEP = ['description', 'enum', 'minimum', 'maximum', 'pattern'];

function make(v, prev) {
  prev = prev || {};
  let s;
  if (Array.isArray(v)) s = { type: 'array', items: v.length ? make(v[0], prev.items) : {} };
  else if (v && typeof v === 'object') {
    s = { type: 'object', properties: {}, required: Object.keys(v), additionalProperties: false };
    for (const k of Object.keys(v)) s.properties[k] = make(v[k], prev.properties && prev.properties[k]);
  } else if (typeof v === 'number') {
    s = { type: 'number' };
    if (v >= 0 && !('minimum' in prev)) s.minimum = 0;
  } else if (typeof v === 'string') {
    s = { type: 'string' };
    if (/^#[0-9a-f]{3,8}$/i.test(v) && !prev.pattern) s.pattern = '^#[0-9a-fA-F]{3,8}$';
  } else s = { type: typeof v };
  for (const k of KEEP) if (k in prev) s[k] = prev[k];
  // put the description first so the file reads well
  return prev.description ? { description: prev.description, ...s } : s;
}

const schema = make(D, old);
schema.$schema = 'https://json-schema.org/draft/2020-12/schema';
schema.title = 'WhiskeyTunnels game data (data/defaults.json)';
fs.writeFileSync(file, JSON.stringify(schema, null, 2) + '\n');
console.log('wrote data/schema.json');
