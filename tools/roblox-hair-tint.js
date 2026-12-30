#!/usr/bin/env node
// Light-neutral packed hair + Color3 0–1 tints (the web hair hex).
// --lift rewrites hair/beard/rear-tail cells in place (0 extra atlas cells).
// Web comparison against live drawHairParts is tools/roblox-menu-visuals.py.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { decodeDeflate, deflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data');
const ART = process.env.HAIR_TINT_OUT || path.join(ROOT, 'roblox/proofs');
const HAIR_COLORS = {
  black: '#1d1b1a',
  dark_brown: '#3b2718',
  brown: '#6b4423',
  auburn: '#8e3b22',
  ginger: '#c4622d',
  blonde: '#d9b45a',
  silver: '#bdb8ad',
};
const SIX = ['dark_brown', 'blonde', 'black', 'auburn', 'silver', 'ginger'];
const BAKED = HAIR_COLORS.dark_brown;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function loadSheetPixels(n) {
  const meta = fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8');
  const w = +/width = (\d+)/.exec(meta)[1],
    h = +/height = (\d+)/.exec(meta)[1],
    parts = +/parts = (\d+)/.exec(meta)[1];
  let b64 = '';
  for (let k = 1; k <= parts; k++) {
    const t = fs.readFileSync(path.join(OUT, `Sheet${n}Part${k}.luau`), 'utf8');
    b64 += [...t.matchAll(/"([^"]+)"/g)].map(m => m[1]).join('');
  }
  return { w, h, px: decodeDeflate(b64, w, h) };
}

function atlasPic(name) {
  const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const re = new RegExp(`\\["${name}"\\] = \\{ ([^}]+) \\}`);
  const m = atlas.match(re);
  if (!m) return null;
  return m[1].split(',').map(s => +s.trim());
}

function cutCell(sheet, x, y, w, h) {
  const px = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    sheet.px.copy(px, r * w * 4, ((y + r) * sheet.w + x) * 4, ((y + r) * sheet.w + x + w) * 4);
  }
  return px;
}

function tintPacked(src, w, h, _baked, target) {
  const [tr, tg, tb] = hexRgb(target);
  const out = Buffer.from(src);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (src[o + 3] < 8) continue;
    out[o] = Math.min(255, Math.round((src[o] * tr) / 255));
    out[o + 1] = Math.min(255, Math.round((src[o + 1] * tg) / 255));
    out[o + 2] = Math.min(255, Math.round((src[o + 2] * tb) / 255));
  }
  return out;
}

function isTintHair(name) {
  return (
    name.startsWith('hair_') ||
    name.startsWith('doll_look_hair_') ||
    name.startsWith('beard_') ||
    name.includes('_beard_') ||
    name.endsWith('_hair') ||
    /_hair_\d+$/.test(name) ||
    name.endsWith('_rear-tail') ||
    name.includes('_rear-tail')
  );
}

function liftNeutral(src, baked) {
  const [br, bg, bb] = hexRgb(baked);
  const out = Buffer.from(src);
  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] < 8) continue;
    out[i] = Math.min(255, Math.round((src[i] * 255) / Math.max(1, br)));
    out[i + 1] = Math.min(255, Math.round((src[i + 1] * 255) / Math.max(1, bg)));
    out[i + 2] = Math.min(255, Math.round((src[i + 2] * 255) / Math.max(1, bb)));
  }
  return out;
}

function atlasPics() {
  const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const pics = {};
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2].split(',').map(s => +s.trim());
  }
  return pics;
}

function cellMedianR(px, w, h) {
  const rs = [];
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (px[o + 3] < 32) continue;
    rs.push(px[o]);
  }
  if (!rs.length) return 0;
  rs.sort((a, b) => a - b);
  return rs[(rs.length * 0.6) | 0];
}

function writeOneSheet(n, s, oldParts) {
  const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";
  const PART = 160000;
  const { text } = deflate(s.px, s.w, s.h);
  const parts = text.match(new RegExp(`.{1,${PART}}`, 'g')) || [text];
  const save = (name, body) => fs.writeFileSync(path.join(OUT, name + '.luau'), NOTE + body + '\n');
  save(`Sheet${n}`, `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length} }`);
  parts.forEach((t, k) => {
    const lines = t.match(/.{1,4000}/g) || [t];
    save(`Sheet${n}Part${k + 1}`, `return table.concat({\n${lines.map(l => `\t"${l}",`).join('\n')}\n})`);
  });
  for (let k = parts.length + 1; k <= oldParts; k++) {
    const extra = path.join(OUT, `Sheet${n}Part${k}.luau`);
    if (fs.existsSync(extra)) fs.unlinkSync(extra);
  }
  return { before: oldParts, after: parts.length, bytes: Buffer.byteLength(text, 'utf8') };
}

function liftHairCells() {
  const pics = atlasPics();
  const names = Object.keys(pics).filter(isTintHair);
  const bySheet = new Map();
  for (const name of names) {
    const p = pics[name];
    const n = p[0];
    if (!bySheet.has(n)) bySheet.set(n, []);
    bySheet.get(n).push({ name, p });
  }
  let cells = 0,
    sheets = 0,
    skipped = 0,
    bytesDelta = 0;
  const sample = pics['hair_m_spiky_2'] || pics['doll_look_hair_m_spiky_2'];
  if (sample) {
    const sh = loadSheetPixels(sample[0]);
    const cell = cutCell(sh, sample[1], sample[2], sample[3], sample[4]);
    if (cellMedianR(cell, sample[3], sample[4]) > 160) {
      console.log(JSON.stringify({ lift: 'already light-neutral', cells: names.length }));
      return { cells: 0, already: true };
    }
  }
  for (const [n, list] of bySheet) {
    const meta = fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8');
    const oldParts = +/parts = (\d+)/.exec(meta)[1];
    const before = fs.statSync(path.join(OUT, `Sheet${n}Part1.luau`)).size;
    const sheet = loadSheetPixels(n);
    for (const { p } of list) {
      const [, x, y, w, h] = p;
      const src = cutCell(sheet, x, y, w, h);
      const lifted = liftNeutral(src, BAKED);
      for (let r = 0; r < h; r++) {
        lifted.copy(sheet.px, ((y + r) * sheet.w + x) * 4, r * w * 4, (r + 1) * w * 4);
      }
      cells++;
    }
    writeOneSheet(n, sheet, oldParts);
    const after = fs.statSync(path.join(OUT, `Sheet${n}Part1.luau`)).size;
    bytesDelta += after - before;
    sheets++;
  }
  const out = { lift: 'light-neutral', cells, sheets, skipped, extraAtlasCells: 0, part1BytesDelta: bytesDelta };
  console.log(JSON.stringify(out));
  return out;
}

// Approximate web drawHairParts on the packed silhouette: solid fill, then
// lower-lock shadow and upper highlight (the clip planes), keep the dark edge.
function webApprox(src, w, h, target) {
  const [tr, tg, tb] = hexRgb(target);
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const a = src[o + 3];
      if (a < 8) continue;
      let r = tr,
        g = tg,
        b = tb;
      const fy = y / h;
      if (fy > 0.48) {
        r = Math.round(r * 0.42 + 24 * 0.58);
        g = Math.round(g * 0.42 + 10 * 0.58);
        b = Math.round(b * 0.42 + 15 * 0.58);
      } else if (fy < 0.28) {
        r = Math.round(r * 0.67 + 255 * 0.33);
        g = Math.round(g * 0.67 + 207 * 0.33);
        b = Math.round(b * 0.67 + 147 * 0.33);
      }
      const edge = src[o] + src[o + 1] + src[o + 2] < 90 && a > 200;
      if (edge) {
        r = 0x23;
        g = 0x14;
        b = 0x10;
      }
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = a;
    }
  }
  return out;
}

function meanErr(a, b, w, h) {
  let s = 0,
    n = 0;
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (a[o + 3] < 8 && b[o + 3] < 8) continue;
    n++;
    s += Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2]);
  }
  return n ? s / (n * 3) : 0;
}

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function writePng(file, w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(file, png);
}

function blit(dst, dw, dx, dy, src, w, h, scale) {
  const s = scale || 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const so = (y * w + x) * 4;
      for (let yy = 0; yy < s; yy++) {
        for (let xx = 0; xx < s; xx++) {
          const d = ((dy + y * s + yy) * dw + (dx + x * s + xx)) * 4;
          dst[d] = src[so];
          dst[d + 1] = src[so + 1];
          dst[d + 2] = src[so + 2];
          dst[d + 3] = src[so + 3] || 255;
        }
      }
    }
  }
}

function fillRect(dst, dw, x, y, w, h, r, g, b) {
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      const d = ((y + yy) * dw + (x + xx)) * 4;
      dst[d] = r;
      dst[d + 1] = g;
      dst[d + 2] = b;
      dst[d + 3] = 255;
    }
  }
}

const liftInfo = liftHairCells();

const pic = atlasPic('hair_m_spiky_2') || atlasPic('hair_m_spiky_0');
if (!pic) {
  console.error('hair_m_spiky not in atlas');
  process.exit(1);
}
const [sheetN, sx, sy, cw, ch] = pic;
const sheet = loadSheetPixels(sheetN);
const cell = cutCell(sheet, sx, sy, cw, ch);
const scale = 3;
const pad = 12;
const labelH = 22;
const colW = cw * scale + pad;
const rowH = ch * scale + pad + labelH;
const gridW = colW * SIX.length + pad;
const gridH = rowH + pad + 28;
const grid = Buffer.alloc(gridW * gridH * 4);
fillRect(grid, gridW, 0, 0, gridW, gridH, 36, 32, 30);

const report = [];
for (let i = 0; i < SIX.length; i++) {
  const id = SIX[i];
  const tinted = tintPacked(cell, cw, ch, BAKED, HAIR_COLORS[id]);
  report.push({
    id,
    tint: HAIR_COLORS[id],
    channels: hexRgb(HAIR_COLORS[id]).map(v => +(v / 255).toFixed(3)),
  });
  const x = pad + i * colW;
  blit(grid, gridW, x, pad + 24, tinted, cw, ch, scale);
}

fs.mkdirSync(ART, { recursive: true });
const outFile = path.join(ART, 'hair-tint-six.png');
writePng(outFile, gridW, gridH, grid);

const bytes = cw * ch * 4;
const styles = 150;
const facings = 4;
console.log(
  JSON.stringify(
    {
      cell: `hair_m_spiky_2 ${cw}×${ch}`,
      packedBytes: bytes,
      approach: 'light-neutral packed cell × Color3 0–1 (web hair hex)',
      lift: liftInfo,
      extraAtlasCells: 0,
      extraImages: 0,
      six: report,
      out: outFile,
    },
    null,
    2
  )
);

// Party vs match hair cells: overlay `hair_m_spiky_2` is the match custom-hair
// cell (73×69, tall spikes). Class film `doll_knight_m_1_2_hair` is 200×176 and
// is what made the party head look large and the hair flat.
function stampCell(name, canvas, cwArt, chArt, feetX, feetY, zoom) {
  const p = atlasPic(name);
  if (!p) return null;
  const [n, x, y, w, h, ox, oy, k] = p;
  const sh = loadSheetPixels(n);
  const src = cutCell(sh, x, y, w, h);
  const dw = w / k,
    dh = h / k;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const so = (row * w + col) * 4;
      if (src[so + 3] < 8) continue;
      const dx = Math.round(feetX + ((col - ox) / k) * zoom);
      const dy = Math.round(feetY + ((row - oy) / k) * zoom);
      if (dx < 0 || dy < 0 || dx >= cwArt || dy >= chArt) continue;
      const d = (dy * cwArt + dx) * 4;
      canvas[d] = src[so];
      canvas[d + 1] = src[so + 1];
      canvas[d + 2] = src[so + 2];
      canvas[d + 3] = src[so + 3];
    }
  }
  return { name, w, h, ox, oy, k, dw, dh };
}

const zoom = 2;
const artW = 128 * zoom,
  artH = 192 * zoom;
const pairW = artW * 2 + 36,
  pairH = artH + 48;
const pair = Buffer.alloc(pairW * pairH * 4);
fillRect(pair, pairW, 0, 0, pairW, pairH, 28, 26, 24);
fillRect(pair, pairW, 12, 28, artW, artH, 48, 52, 58);
fillRect(pair, pairW, 24 + artW, 28, artW, artH, 48, 52, 58);
const feetY = artH * 0.91;
const overlayInfo = stampCell('hair_m_spiky_2', pair, pairW, pairH, 12 + artW * 0.5, 28 + feetY, zoom);
const filmInfo = stampCell('doll_knight_m_1_2_hair', pair, pairW, pairH, 24 + artW + artW * 0.5, 28 + feetY, zoom);
const pairFile = path.join(ART, 'hair-cells-party-vs-film.png');
writePng(pairFile, pairW, pairH, pair);
console.log(
  JSON.stringify(
    {
      overlay: overlayInfo,
      film: filmInfo,
      partyNow: 'hair_m_spiky_2 (same overlay cell the match uses for chosen hair)',
      oldParty: 'doll_knight_m_1_2_hair (class film, 200×176 bbox)',
      out: pairFile,
    },
    null,
    2
  )
);
