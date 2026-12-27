#!/usr/bin/env node
/**
 * Render labeled GIFs from filmed atlas cells (dump-anim.luau).
 * Not captured in Roblox Studio.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const frameDir = path.join(outDir, 'anim-frames');

function luauBin() {
  const found = execFileSync('bash', ['-lc', 'ls ~/.rokit/tool-storage/luau-lang/luau/*/luau 2>/dev/null | tail -1'], {
    encoding: 'utf8',
  }).trim();
  if (found) return found.split('\n').pop();
  return path.join(process.env.HOME || '', '.rokit/bin/luau');
}

const raw = execFileSync(luauBin(), ['--codegen', 'dump-anim.luau'], {
  cwd: path.join(root, 'roblox/game'),
  encoding: 'utf8',
  maxBuffer: 40e6,
});

const frames = [];
const lines = raw.split('\n');
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^FRAME (\S+) (\d+) (\S+) (\d+) (\d+)/);
  if (!m) continue;
  const hex = (lines[i + 1] || '').trim();
  frames.push({
    folder: m[1],
    i: Number(m[2]),
    name: m[3],
    w: Number(m[4]),
    h: Number(m[5]),
    hex,
  });
}
if (frames.length < 10) throw new Error(`too few frames (${frames.length})`);

function writePpm(file, w, h, rgb) {
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), rgb]));
}

const byFolder = {};
for (const f of frames) {
  (byFolder[f.folder] ||= []).push(f);
  const dir = path.join(frameDir, f.folder);
  fs.mkdirSync(dir, { recursive: true });
  writePpm(path.join(dir, `${String(f.i).padStart(2, '0')}.ppm`), f.w, f.h, Buffer.from(f.hex, 'hex'));
}

function padTo(src, tw, th) {
  const out = Buffer.alloc(tw * th * 3, 40);
  for (let y = 0; y < src.h; y++) {
    const dy = th - src.h + y;
    if (dy < 0) continue;
    src.rgb.copy(out, (dy * tw + Math.floor((tw - src.w) / 2)) * 3, y * src.w * 3, (y + 1) * src.w * 3);
  }
  return out;
}

function loadRgb(f) {
  return { ...f, rgb: Buffer.from(f.hex, 'hex') };
}

function strip(list, cellW, cellH, labelH) {
  const n = list.length;
  const w = cellW * n;
  const h = cellH + labelH;
  const buf = Buffer.alloc(w * h * 3, 32);
  list.forEach((f, i) => {
    const rgb = padTo(loadRgb(f), cellW, cellH);
    for (let y = 0; y < cellH; y++) {
      rgb.copy(buf, ((y + labelH) * w + i * cellW) * 3, y * cellW * 3, (y + 1) * cellW * 3);
    }
  });
  return { w, h, buf };
}

const labels = {
  'knight-walk': 'Knight walk 2x — atlas, not Studio',
  'knight-cut': 'Knight 5-cut 2x — atlas, not Studio',
  'cleric-cut': 'Cleric 5-cut 2x — atlas, not Studio',
  'barbarian-cut': 'Barbarian 5-cut 2x — atlas, not Studio',
  'zombie-walk': 'Zombie walk 8 phases 2x — atlas, not Studio',
};

const maxH = Math.max(...frames.map(f => f.h));
const maxW = Math.max(...frames.map(f => f.w));
const strips = [];
for (const [folder, list] of Object.entries(byFolder)) {
  const s = strip(list, maxW, maxH, 8);
  const ppm = path.join(frameDir, `${folder}-strip.ppm`);
  writePpm(ppm, s.w, s.h, s.buf);
  strips.push({ folder, ppm, w: s.w, h: s.h, label: labels[folder] || folder });
}

function ffmpegGif(folder, fps) {
  const gif = path.join(outDir, `${folder}.gif`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-framerate',
      String(fps),
      '-i',
      path.join(frameDir, folder, '%02d.ppm'),
      '-vf',
      `scale=iw*2:ih*2:flags=neighbor,drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:text='${labels[folder]}':fontcolor=white:fontsize=16:x=8:y=8:box=1:boxcolor=black@0.55:boxborderw=4`,
      '-gifflags',
      '+transdiff',
      gif,
    ],
    { stdio: 'pipe' }
  );
  return gif;
}

const gifs = [
  ffmpegGif('knight-cut', 8),
  ffmpegGif('cleric-cut', 8),
  ffmpegGif('barbarian-cut', 8),
  ffmpegGif('zombie-walk', 8),
  ffmpegGif('knight-walk', 8),
];

const preview = path.join(outDir, 'anim-preview-strip.png');
const k = strips.find(s => s.folder === 'knight-cut');
const c = strips.find(s => s.folder === 'cleric-cut');
const b = strips.find(s => s.folder === 'barbarian-cut');
const z = strips.find(s => s.folder === 'zombie-walk');
execFileSync(
  'ffmpeg',
  [
    '-y',
    '-i',
    k.ppm,
    '-i',
    c.ppm,
    '-i',
    b.ppm,
    '-i',
    z.ppm,
    '-filter_complex',
    '[0]scale=1080:-1:flags=neighbor[a];[1]scale=1080:-1:flags=neighbor[b];[2]scale=1080:-1:flags=neighbor[c];[3]scale=1080:-1:flags=neighbor[d];[a][b][c][d]vstack=inputs=4',
    preview,
  ],
  { stdio: 'pipe' }
);

console.log(gifs.join('\n'));
console.log(preview);
console.log(`ok ${frames.length} atlas frames`);
