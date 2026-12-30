// 256×256 Wang-style floor sheets for Roblox Texture (Panels.paintGround).
// squeezeAtlas once copied sprite-sheet pixels onto Atlas.grounds, so every
// grass tile showed outfit mosaics. These sheets are square, have no Atlas.pics,
// and wrap so StudsPerTile = 8 tiles matches the web 8×8 bake.
//   node tools/roblox-grounds.js
const fs = require('fs');
const path = require('path');
const { deflate } = require('./roblox-pixels.js');

const OUT = path.join(__dirname, '../roblox/game/src/shared/data');
const NOTE = "--!strict\n-- Written by tools/roblox-grounds.js. Don't edit by hand.\n";
const PART = 160000;
const SIZE = 256;
const N = 8; // tiles across the sheet (paintGround StudsPerTile = 8 * Config.tile)

const PALETTES = {
  grass: [
    [62, 88, 42],
    [74, 102, 48],
    [90, 118, 52],
    [52, 74, 36],
    [74, 59, 42],
  ],
  snow: [
    [210, 220, 230],
    [188, 200, 214],
    [168, 182, 198],
    [123, 138, 153],
    [232, 236, 240],
  ],
  road: [
    [92, 86, 78],
    [78, 72, 66],
    [70, 64, 58],
    [104, 98, 88],
    [60, 56, 52],
  ],
  water: [
    [48, 82, 96],
    [36, 68, 84],
    [58, 96, 108],
    [44, 56, 72],
    [72, 112, 118],
  ],
};

function hash(x, y, s) {
  let n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x, y, s) {
  const wrap = v => ((v % SIZE) + SIZE) % SIZE;
  const x0 = Math.floor(x),
    y0 = Math.floor(y);
  const fx = x - x0,
    fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  const n00 = hash(wrap(x0), wrap(y0), s);
  const n10 = hash(wrap(x0 + 1), wrap(y0), s);
  const n01 = hash(wrap(x0), wrap(y0 + 1), s);
  const n11 = hash(wrap(x0 + 1), wrap(y0 + 1), s);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function fbm(x, y, s) {
  return noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 3) * 0.3 + noise(x * 4.3, y * 4.3, s + 7) * 0.15;
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function makeGround(name) {
  const pal = PALETTES[name];
  const px = Buffer.alloc(SIZE * SIZE * 4);
  for (let v = 0; v < SIZE; v++) {
    for (let u = 0; u < SIZE; u++) {
      const tileU = u / (SIZE / N);
      const tileV = v / (SIZE / N);
      const n = fbm(u / 18, v / 18, name.length);
      const speck = hash(u, v, 19);
      let c = mix(pal[0], pal[1], n);
      c = mix(c, pal[2], Math.max(0, n - 0.45) * 1.4);
      if (speck > 0.93) c = pal[3];
      if (speck < 0.04) c = pal[4];
      // Wang-ish edge: a thin darker joint every 32 px, shared by both tiles.
      const edge = Math.min(u % 32, v % 32, 31 - (u % 32), 31 - (v % 32));
      if (edge < 1) c = mix(c, pal[3], 0.35);
      const tuft = fbm(tileU * 3.1, tileV * 3.1, 11);
      if (name === 'grass' && tuft > 0.72 && edge > 3) c = mix(c, pal[2], 0.55);
      if (name === 'water') {
        const ripple = Math.sin((u + v) * 0.2 + n * 6) * 0.5 + 0.5;
        c = mix(pal[0], pal[2], ripple * 0.65 + n * 0.35);
      }
      const i = (v * SIZE + u) * 4;
      px[i] = Math.max(0, Math.min(255, Math.round(c[0])));
      px[i + 1] = Math.max(0, Math.min(255, Math.round(c[1])));
      px[i + 2] = Math.max(0, Math.min(255, Math.round(c[2])));
      px[i + 3] = 255;
    }
  }
  return { name, w: SIZE, h: SIZE, px };
}

function makeGrounds() {
  const out = {};
  for (const name of Object.keys(PALETTES)) out[name] = makeGround(name);
  return out;
}

function writeNamedSheet(n, s) {
  const { text } = deflate(s.px, s.w, s.h);
  const parts = text.match(new RegExp(`.{1,${PART}}`, 'g'));
  fs.writeFileSync(
    path.join(OUT, `Sheet${n}.luau`),
    NOTE + `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length} }\n`
  );
  // Drop leftover parts from a previous larger sheet.
  for (const f of fs.readdirSync(OUT)) {
    const m = f.match(new RegExp(`^Sheet${n}Part(\\d+)\\.luau$`));
    if (m && +m[1] > parts.length) fs.unlinkSync(path.join(OUT, f));
  }
  parts.forEach((t, k) => {
    fs.writeFileSync(
      path.join(OUT, `Sheet${n}Part${k + 1}.luau`),
      NOTE +
        `return table.concat({\n${t
          .match(/.{1,4000}/g)
          .map(l => `\t"${l}",`)
          .join('\n')}\n})\n`
    );
  });
}

function writeGroundsAt(startIndex) {
  const grounds = makeGrounds();
  const names = Object.keys(PALETTES);
  names.forEach((name, i) => writeNamedSheet(startIndex + i, grounds[name]));
  return names.map((name, i) => [name, startIndex + i]);
}

function patchAtlas(startIndex) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const names = Object.keys(PALETTES);
  const body = names.map((n, i) => `${n} = ${startIndex + i}`).join(', ');
  if (!/grounds = \{ [^}]+ \}/.test(atlas)) throw new Error('Atlas.luau has no grounds table');
  atlas = atlas.replace(/grounds = \{ [^}]+ \}/, `grounds = { ${body} }`);
  fs.writeFileSync(atlasPath, atlas);
}

function main() {
  const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const gm = atlas.match(/grounds = \{ ([^}]+) \}/);
  let start = 13;
  if (gm) {
    const first = gm[1].split(',')[0];
    const n = +first.split('=')[1];
    if (n) start = n;
  }
  const written = writeGroundsAt(start);
  patchAtlas(start);
  console.log(
    'grounds: 256×256 ' + written.map(([name, n]) => `${name}=Sheet${n}`).join(', ') + ` (Wang ${N}×${N} tiles)`
  );
}

if (require.main === module) main();

module.exports = { SIZE, N, makeGrounds, makeGround, writeGroundsAt, PALETTES };
