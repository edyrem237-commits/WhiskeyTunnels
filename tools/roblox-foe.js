#!/usr/bin/env node
/**
 * Web FoeArt.frame vs Roblox atlas cell, same facing / view / clock / pose,
 * whole figure in the FoeArt scratch (LEFT 176, TOP 240, BOTTOM 34).
 *   node tools/roblox-foe.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { decodeDeflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data');
const ART = '/opt/cursor/artifacts';
const FIGURE = 2;
const FOE_LEFT = 176;
const FOE_TOP = 240;
const FOE_BOTTOM = 34;
const BOW = { 12: true, 15: true, 17: true, 21: true };
const DIRS = ['left', 'right', 'over', 'thrust'];
const SUBJECTS = [
  { look: 0, type: 'zombie', label: 'zombie' },
  { look: 2, type: 'zombie_runner', label: 'runner' },
  { look: 10, type: 'goblin', label: 'goblin' },
  { look: 19, type: 'troll', label: 'troll' },
];

function parseAtlas() {
  const text = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const pics = {};
  for (const m of text.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2].split(',').map(s => Number(s.trim()));
  }
  return pics;
}

const sheetCache = new Map();
function loadSheetRgba(n) {
  if (sheetCache.has(n)) return sheetCache.get(n);
  const head = fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8');
  const w = +/width = (\d+)/.exec(head)[1];
  const h = +/height = (\d+)/.exec(head)[1];
  const parts = +/parts = (\d+)/.exec(head)[1];
  let b64 = '';
  for (let k = 1; k <= parts; k++) {
    const t = fs.readFileSync(path.join(OUT, `Sheet${n}Part${k}.luau`), 'utf8');
    for (const m of t.matchAll(/"([^"]+)"/g)) b64 += m[1];
  }
  const rec = { w, h, rgba: Buffer.from(decodeDeflate(b64, w, h)) };
  sheetCache.set(n, rec);
  return rec;
}

function cellOf(pics, name) {
  const p = pics[name];
  if (!p) return null;
  const sheet = loadSheetRgba(p[0]);
  const [, x, y, w, h, ox, oy] = p;
  const px = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    const src = ((y + r) * sheet.w + x) * 4;
    px.set(sheet.rgba.subarray(src, src + w * 4), r * w * 4);
  }
  return { px, w, h, ox, oy, k: p[7] || 1, name };
}

function ownPace(look) {
  return (look >= 0 && look <= 4) || BOW[look] || look === 18;
}

function dirTag(dir) {
  if (!dir || dir === 'over') return '';
  return dir;
}

function pickName(pics, names) {
  for (const name of names) if (pics[name]) return name;
  return names[names.length - 1];
}

function cellName(pics, look, back, flip, act, n, side) {
  const dir = ownPace(look) ? '' : DIRS[side || 0];
  const base = `foe${look}_${back ? 1 : 0}${flip ? 1 : 0}_`;
  const d = dirTag(dir);
  if (act === 'fall') {
    if (n % 2 === 1)
      return pickName(pics, [
        `${base}fall${n}`,
        `${base}f${n}`,
        `${base}${7 + Math.floor(n / 2)}`,
        `${base}6`,
        `${base}0`,
      ]);
    return pickName(pics, [`${base}fall${n}`, `${base}${7 + Math.floor(n / 2)}`, `${base}6`, `${base}0`]);
  }
  if (act === 'hurt') return pickName(pics, [`${base}hurt0`, `${base}6`, `${base}0`]);
  if (act === 'wind') return pickName(pics, [`${base}wind${n}${d}`, `${base}wind${n}`, `${base}4`, `${base}0`]);
  if (act === 'strike') return pickName(pics, [`${base}strike${n}${d}`, `${base}strike${n}`, `${base}5`, `${base}0`]);
  if (act === 'rec') return pickName(pics, [`${base}rec${n}${d}`, `${base}rec${n}`, `${base}5`, `${base}0`]);
  if (act === 'block') return pickName(pics, [`${base}block0`, `${base}0`]);
  if (act === 'idle') return pickName(pics, [`${base}idle${n}`, `${base}0`]);
  if (n % 2 === 1)
    return pickName(pics, [`${base}walk${n}`, `${base}w${n}`, `${base}${Math.floor(n / 2)}`, `${base}0`]);
  return pickName(pics, [`${base}walk${n}`, `${base}${Math.floor(n / 2)}`, `${base}0`]);
}

function stampCell(cell, destW, destH, feetX, feetY) {
  const dest = Buffer.alloc(destW * destH * 4);
  const x0 = Math.round(feetX - cell.ox);
  const y0 = Math.round(feetY - cell.oy);
  for (let r = 0; r < cell.h; r++) {
    const dy = y0 + r;
    if (dy < 0 || dy >= destH) continue;
    for (let c = 0; c < cell.w; c++) {
      const dx = x0 + c;
      if (dx < 0 || dx >= destW) continue;
      const i = (r * cell.w + c) * 4;
      const a = cell.px[i + 3];
      if (a < 8) continue;
      const j = (dy * destW + dx) * 4;
      dest[j] = cell.px[i];
      dest[j + 1] = cell.px[i + 1];
      dest[j + 2] = cell.px[i + 2];
      dest[j + 3] = a;
    }
  }
  return dest;
}

function mismatch(a, b) {
  let max = 0,
    miss = 0,
    outline = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 4) {
    const aa = a[i + 3],
      ba = b[i + 3];
    if (aa < 8 && ba < 8) continue;
    const d = Math.max(
      Math.abs(a[i] - b[i]),
      Math.abs(a[i + 1] - b[i + 1]),
      Math.abs(a[i + 2] - b[i + 2]),
      Math.abs(aa - ba)
    );
    if (d > max) max = d;
    if (d > 12) miss++;
    if (aa < 40 !== ba < 40) outline++;
  }
  return { max, miss, outline, px: n / 4 };
}

function rgbaToPng(px, w, h) {
  const tmp = path.join('/tmp', `foe-stamp-${w}x${h}.png`);
  const raw = path.join('/tmp', `foe-stamp-${w}x${h}.rgba`);
  fs.writeFileSync(raw, px);
  execFileSync('python3', [
    '-c',
    `from PIL import Image; im=Image.frombytes("RGBA",(${w},${h}),open(${JSON.stringify(raw)},"rb").read()); im.save(${JSON.stringify(tmp)})`,
  ]);
  return fs.readFileSync(tmp);
}

function pngToRgba(buf, w, h) {
  const tmp = path.join('/tmp', 'foe-web.png');
  const raw = path.join('/tmp', `foe-web-${w}x${h}.rgba`);
  fs.writeFileSync(tmp, buf);
  execFileSync('python3', [
    '-c',
    `from PIL import Image; im=Image.open(${JSON.stringify(tmp)}).convert("RGBA"); open(${JSON.stringify(raw)},"wb").write(im.tobytes())`,
  ]);
  return fs.readFileSync(raw);
}

function jobsOf() {
  const jobs = [];
  const views = [
    { vf: '00', back: false, flip: false, face: 0 },
    { vf: '01', back: false, flip: true, face: Math.PI },
    { vf: '10', back: true, flip: false, face: -Math.PI / 2 },
    { vf: '11', back: true, flip: true, face: (Math.PI * 3) / 4 },
  ];
  for (const sub of SUBJECTS) {
    for (const v of views) {
      const poses = [
        { label: 'walk0', act: 'walk', n: 0, state: 0, walked: 0, still: 0 },
        { label: 'walk1', act: 'walk', n: 1, state: 0, walked: 0.125, still: 0 },
        { label: 'walk4', act: 'walk', n: 4, state: 0, walked: 0.5, still: 0 },
        { label: 'idle0', act: 'idle', n: 0, state: 0, walked: 0, still: 9, clock: 0 },
        { label: 'wind0', act: 'wind', n: 0, state: 1 },
        { label: 'wind3', act: 'wind', n: 3, state: 1 },
        { label: 'strike1', act: 'strike', n: 1, state: 2 },
        { label: 'rec1', act: 'rec', n: 1, state: 2, recN: 4 },
        { label: 'hurt0', act: 'hurt', n: 0, state: 3 },
      ];
      for (const p of poses) {
        jobs.push({
          id: `${sub.label}-${v.vf}-${p.label}`,
          look: sub.look,
          type: sub.type,
          label: p.label,
          act: p.act,
          n: p.n,
          back: v.back,
          flip: v.flip,
          face: v.face,
          state: p.state,
          walked: p.walked || 0,
          still: p.still,
          clock: p.clock || 0,
          side: 2,
          netN: p.recN != null ? p.recN : p.n,
          gif: false,
        });
      }
    }
    // 30 fps clip: 16 walk + 4 wind + 3 strike + 3 rec + 4 idle = 30
    const clip = [];
    for (let i = 0; i < 16; i++)
      clip.push({ act: 'walk', n: i % 8, state: 0, walked: (i % 8) / 8, still: 0, clock: 0, netN: 0 });
    for (let n = 0; n < 4; n++) clip.push({ act: 'wind', n, state: 1, walked: 0, still: 9, clock: 0, netN: n });
    for (let n = 0; n < 3; n++) clip.push({ act: 'strike', n, state: 2, walked: 0, still: 9, clock: 0, netN: n });
    for (let n = 0; n < 3; n++) clip.push({ act: 'rec', n, state: 2, walked: 0, still: 9, clock: 0, netN: 3 + n });
    for (let n = 0; n < 4; n++) clip.push({ act: 'idle', n, state: 0, walked: 0, still: 9, clock: n / 2, netN: 0 });
    clip.forEach((p, i) => {
      jobs.push({
        id: `${sub.label}-gif-${i}`,
        look: sub.look,
        type: sub.type,
        label: `gif${i}`,
        act: p.act,
        n: p.n,
        back: false,
        flip: false,
        face: 0,
        state: p.state,
        walked: p.walked,
        still: p.still,
        clock: p.clock,
        side: 2,
        netN: p.netN,
        gif: true,
        gifI: i,
      });
    });
  }
  return jobs;
}

async function captureWeb(jobs) {
  const { open } = require('./devlab-browser.js');
  const lab = await open({ width: 1280, height: 800 });
  lab.page.setDefaultTimeout(180000);
  await lab.page.setViewportSize({ width: 1280, height: 800 });
  await lab.page.evaluate(() => {
    wavesMapId = null;
    devStartRun('waves', 7, {});
    menu.style.display = 'none';
    window.__game.paused = true;
  });
  const slim = jobs.map(j => ({
    id: j.id,
    type: j.type,
    back: j.back,
    flip: j.flip,
    act: j.act,
    n: j.n,
    dir: ownPace(j.look) ? '' : 'over',
  }));
  const shots = await lab.page.evaluate(
    ({ FIGURE, FOE_LEFT, FOE_TOP, FOE_BOTTOM, slim }) => {
      const out = [];
      for (const j of slim) {
        const L = FoeArt.looks[j.type];
        const color = EN[j.type].color;
        const saved = L.size;
        L.size = saved * FIGURE;
        let f;
        try {
          f = FoeArt.frame(j.type, color, j.back, j.act, j.n, j.dir || '\0hires', 0, j.flip);
        } finally {
          L.size = saved;
        }
        const size = saved * FIGURE;
        const w = 2 * Math.ceil(FOE_LEFT * size);
        const h = Math.ceil((FOE_TOP + FOE_BOTTOM) * size);
        const feet = Math.round(FOE_TOP * size);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(f.image, Math.round(w / 2 - f.ox), Math.round(feet - f.oy));
        out.push({
          id: j.id,
          w,
          h,
          feet,
          size: saved,
          url: c.toDataURL(),
        });
      }
      return out;
    },
    { FIGURE, FOE_LEFT, FOE_TOP, FOE_BOTTOM, slim }
  );
  if (lab.errors.length) console.log('page errors', lab.errors.slice(0, 8));
  await lab.close();
  const by = {};
  for (const s of shots) by[s.id] = s;
  return by;
}

function writeGifs(clips) {
  fs.mkdirSync(ART, { recursive: true });
  const manifest = {};
  for (const [name, frames] of Object.entries(clips)) {
    manifest[name] = { frames };
  }
  fs.writeFileSync(path.join(ART, 'foe-gifs.json'), JSON.stringify(manifest));
  const py = `
import json, os, io, base64
from PIL import Image, ImageDraw, ImageFont
art = ${JSON.stringify(ART)}
os.makedirs(art, exist_ok=True)
font = ImageFont.load_default()

def load_url(url):
    raw = base64.b64decode(url.split(",",1)[1])
    return Image.open(io.BytesIO(raw)).convert("RGBA")

def pad(im, label):
    bg = Image.new("RGB", (im.width, im.height + 18), (24, 20, 18))
    bg.paste(im.convert("RGB"), (0, 18), im)
    d = ImageDraw.Draw(bg)
    d.text((4, 2), label, fill=(240, 230, 210), font=font)
    return bg

manifest = json.load(open(os.path.join(art, "foe-gifs.json")))
for name, spec in manifest.items():
    frames = []
    for fr in spec["frames"]:
        live = load_url(fr["web"])
        rob = load_url(fr["roblox"])
        live = live.resize((live.width*2, live.height*2), Image.NEAREST)
        rob = rob.resize((rob.width*2, rob.height*2), Image.NEAREST)
        a = pad(live, "web FoeArt.frame")
        b = pad(rob, "Roblox atlas cell")
        pair = Image.new("RGB", (a.width*2 + 8, a.height), (18, 16, 14))
        pair.paste(a, (0, 0))
        pair.paste(b, (a.width + 8, 0))
        frames.append(pair)
    if frames:
        frames[0].save(os.path.join(art, name), save_all=True, append_images=frames[1:], duration=33, loop=0)
        print("gif", name, len(frames), "frames")
`;
  fs.writeFileSync('/tmp/foe-gifs.py', py);
  execFileSync('python3', ['/tmp/foe-gifs.py'], { stdio: 'inherit' });
}

async function run() {
  fs.mkdirSync(ART, { recursive: true });
  const pics = parseAtlas();
  const jobs = jobsOf();
  console.log(`jobs ${jobs.length}`);
  const web = await captureWeb(jobs);
  const report = [];
  const clips = {};
  for (const j of jobs) {
    const shot = web[j.id];
    if (!shot) {
      report.push({ id: j.id, missing: 'web', max: 255, miss: 1, outline: 0, pic: '' });
      continue;
    }
    const name = cellName(pics, j.look, j.back, j.flip, j.act, j.n, j.side);
    const cell = cellOf(pics, name);
    const webBuf = Buffer.from(shot.url.split(',')[1], 'base64');
    const webPx = pngToRgba(webBuf, shot.w, shot.h);
    if (!cell) {
      report.push({ id: j.id, missing: name, max: 255, miss: 1, outline: 0, pic: name });
      continue;
    }
    const robPx = stampCell(cell, shot.w, shot.h, shot.w / 2, shot.feet);
    const m = mismatch(webPx, robPx);
    const row = { id: j.id, pic: name, max: m.max, miss: m.miss, outline: m.outline, gif: j.gif };
    if (!j.gif) report.push(row);
    if (j.gif) {
      const sub = SUBJECTS.find(s => s.look === j.look);
      const file = `foe-${sub.label}.gif`;
      const robPng = rgbaToPng(robPx, shot.w, shot.h);
      const robUrl = 'data:image/png;base64,' + robPng.toString('base64');
      (clips[file] = clips[file] || []).push({ web: shot.url, roblox: robUrl, i: j.gifI });
    }
  }
  report.sort((a, b) => b.miss - a.miss || b.max - a.max);
  console.log('mismatch worst-first (no averages):');
  for (const row of report.slice(0, 40)) {
    console.log(
      `  ${row.id}: max ${row.max} miss ${row.miss} outline ${row.outline} ${row.pic}${row.missing ? ' MISSING ' + row.missing : ''}`
    );
  }
  console.log(`... ${report.length} compare rows`);
  const worst = report.filter(r => !r.missing);
  console.log(
    `worst max ${Math.max(0, ...worst.map(r => r.max))} miss ${Math.max(0, ...worst.map(r => r.miss))} missing ${report.filter(r => r.missing).length}`
  );
  fs.writeFileSync(path.join(ART, 'foe-mismatch.json'), JSON.stringify(report, null, 2));
  for (const file of Object.keys(clips)) clips[file].sort((a, b) => a.i - b.i);
  writeGifs(clips);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
