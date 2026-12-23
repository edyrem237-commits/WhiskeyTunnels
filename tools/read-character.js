// Unpacks a file saved by creator.html: prints the comment and the look, and writes the pictures next to each other.
//   node tools/read-character.js <file> [folder]
const fs = require('fs');
const os = require('os');
const path = require('path');

const [file, folder] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node tools/read-character.js <file> [folder]');
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
if (data.whiskeytunnelsCharacter !== 1) {
  console.error('Not a Whiskey Tunnels character file.');
  process.exit(1);
}
const out = folder || fs.mkdtempSync(path.join(os.tmpdir(), 'wt-character-'));
fs.mkdirSync(out, { recursive: true });

console.log((data.summary || []).join('\n'));
console.log('\nLook data: ' + JSON.stringify(data.character));
console.log('Made: ' + data.madeAt + ', build ' + data.build);

const pictures = data.pictures || {};
const named = [
  ['sheet', pictures.sheet],
  ...(pictures.references || []).map((src, i) => ['reference-' + (i + 1), src]),
];
for (const [name, src] of named) {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(src || '');
  if (!m) continue;
  const to = path.join(out, name + (m[1] === 'png' ? '.png' : '.jpg'));
  fs.writeFileSync(to, Buffer.from(m[2], 'base64'));
  console.log('Picture: ' + to);
}
