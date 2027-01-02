#!/usr/bin/env node
/**
 * Simulated knight contact sheet from dump-doll-contact.luau. Not Roblox Studio.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
fs.mkdirSync(outDir, { recursive: true });

function luauBin() {
  try {
    const found = execFileSync(
      'bash',
      ['-lc', 'ls ~/.rokit/tool-storage/luau-lang/luau/*/luau 2>/dev/null | tail -1'],
      {
        encoding: 'utf8',
      }
    ).trim();
    if (found) return found.split('\n').pop();
  } catch (_) {}
  return path.join(process.env.HOME || '', '.rokit/bin/luau');
}

const dumpFile = path.join(os.tmpdir(), 'wt-doll-contact.txt');
execFileSync(
  'bash',
  ['-lc', `${JSON.stringify(luauBin())} --codegen dump-doll-contact.luau > ${JSON.stringify(dumpFile)}`],
  {
    cwd: path.join(root, 'roblox/game'),
    stdio: 'inherit',
  }
);
const lines = fs.readFileSync(dumpFile, 'utf8').split('\n');
let w = 0,
  h = 0,
  hex = '';
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^IMAGE doll-contact (\d+) (\d+)/);
  if (m) {
    w = +m[1];
    h = +m[2];
    hex = (lines[i + 1] || '').trim();
    break;
  }
}
if (!w || !hex) {
  console.error('no IMAGE doll-contact in dump');
  process.exit(1);
}
const ppm = path.join(os.tmpdir(), 'wt-doll-contact.ppm');
fs.writeFileSync(ppm, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), Buffer.from(hex, 'hex')]));

const py = `
from PIL import Image, ImageDraw, ImageFont
im = Image.open(${JSON.stringify(ppm)}).convert("RGB")
font = ImageFont.load_default()
pad = 56
c = Image.new("RGB", (im.width, im.height + pad), (22, 24, 30))
c.paste(im, (0, pad))
d = ImageDraw.Draw(c)
d.text((12, 8), "SIMULATION — Roblox Doll.plan knight (not Studio)", fill=(232, 230, 220), font=font)
d.text((12, 28), "Row1 idle 8 dirs (S SW W NW N NE E SE). Row2 walk. Row3 S swing x5, N swing x2, N crouch.", fill=(154, 160, 168), font=font)
out = ${JSON.stringify(path.join(outDir, 'roblox-doll-contact.png'))}
c.save(out)
print("wrote", out)
`;
const pyFile = path.join(os.tmpdir(), 'wt-doll-contact.py');
fs.writeFileSync(pyFile, py);
execFileSync('python3', [pyFile], { stdio: 'inherit' });
