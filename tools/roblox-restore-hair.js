#!/usr/bin/env node
// Restore packed hair/beard/rear-tail cells from git commit 0dd38c60 (pre-lift).
// Also writes HairGold.luau checksums for the luau pixel-identity test.
const fs = require('fs');
const path = require('path');
const { decodeDeflate, deflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const NEW = path.join(ROOT, 'roblox/game/src/shared/data');
const OLD = process.env.HAIR_GOLD_SRC || '/tmp/wt-0dd/roblox/game/src/shared/data';
const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";
const GOLD_NOTE =
  '--!strict\n-- Checksums of default class-film hair at 0dd38c60. Written by tools/roblox-restore-hair.js.\n';

function isHairName(name) {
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

function isClassHair(name) {
  return name.startsWith('doll_') && (name.endsWith('_hair') || name.includes('_rear-tail'));
}

function loadSheet(dir, n) {
  const meta = fs.readFileSync(path.join(dir, `Sheet${n}.luau`), 'utf8');
  const w = +/width = (\d+)/.exec(meta)[1],
    h = +/height = (\d+)/.exec(meta)[1],
    parts = +/parts = (\d+)/.exec(meta)[1];
  let b64 = '';
  for (let k = 1; k <= parts; k++) {
    const t = fs.readFileSync(path.join(dir, `Sheet${n}Part${k}.luau`), 'utf8');
    b64 += [...t.matchAll(/"([^"]+)"/g)].map(m => m[1]).join('');
  }
  return { w, h, parts, px: decodeDeflate(b64, w, h) };
}

function atlasPics(dir) {
  const atlas = fs.readFileSync(path.join(dir, 'Atlas.luau'), 'utf8');
  const pics = {};
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2].split(',').map(s => +s.trim());
  }
  return pics;
}

function writeOneSheet(n, s, oldParts) {
  const PART = 160000;
  const { text } = deflate(s.px, s.w, s.h);
  const parts = text.match(new RegExp(`.{1,${PART}}`, 'g')) || [text];
  const save = (name, body) => fs.writeFileSync(path.join(NEW, name + '.luau'), NOTE + body + '\n');
  save(`Sheet${n}`, `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length} }`);
  parts.forEach((t, k) => {
    const lines = t.match(/.{1,4000}/g) || [t];
    save(`Sheet${n}Part${k + 1}`, `return table.concat({\n${lines.map(l => `\t"${l}",`).join('\n')}\n})`);
  });
  for (let k = parts.length + 1; k <= oldParts; k++) {
    const extra = path.join(NEW, `Sheet${n}Part${k}.luau`);
    if (fs.existsSync(extra)) fs.unlinkSync(extra);
  }
}

function cut(sheet, x, y, w, h) {
  const px = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    sheet.px.copy(px, r * w * 4, ((y + r) * sheet.w + x) * 4, ((y + r) * sheet.w + x + w) * 4);
  }
  return px;
}

function paste(sheet, x, y, w, h, cell) {
  for (let r = 0; r < h; r++) {
    cell.copy(sheet.px, ((y + r) * sheet.w + x) * 4, r * w * 4, (r + 1) * w * 4);
  }
}

function checksum(cell, w, h) {
  let n = 0,
    sr = 0,
    sg = 0,
    sb = 0,
    sa = 0;
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const a = cell[o + 3];
    if (a < 8) continue;
    n++;
    sr += cell[o];
    sg += cell[o + 1];
    sb += cell[o + 2];
    sa += a;
  }
  return `${w}x${h}:${n}:${sr}:${sg}:${sb}:${sa}`;
}

const oldPics = atlasPics(OLD);
const newPics = atlasPics(NEW);
const names = Object.keys(newPics).filter(isHairName);
const bySheet = new Map();
let skipped = 0,
  copied = 0,
  gold = {};
const oldSheets = new Map();
const newSheets = new Map();

function oldSheet(n) {
  if (!oldSheets.has(n)) {
    const p = path.join(OLD, `Sheet${n}.luau`);
    if (!fs.existsSync(p)) return null;
    oldSheets.set(n, loadSheet(OLD, n));
  }
  return oldSheets.get(n);
}
function newSheet(n) {
  if (!newSheets.has(n)) newSheets.set(n, loadSheet(NEW, n));
  return newSheets.get(n);
}

for (const name of names) {
  const np = newPics[name];
  const op = oldPics[name];
  if (!op) {
    skipped++;
    continue;
  }
  if (op[3] !== np[3] || op[4] !== np[4]) {
    skipped++;
    continue;
  }
  const src = oldSheet(op[0]);
  if (!src) {
    skipped++;
    continue;
  }
  const cell = cut(src, op[1], op[2], op[3], op[4]);
  if (isClassHair(name)) gold[name] = checksum(cell, op[3], op[4]);
  const n = np[0];
  if (!bySheet.has(n)) bySheet.set(n, []);
  bySheet.get(n).push({ name, np, cell });
}

for (const [n, list] of bySheet) {
  const meta = fs.readFileSync(path.join(NEW, `Sheet${n}.luau`), 'utf8');
  const oldParts = +/parts = (\d+)/.exec(meta)[1];
  const cur = newSheet(n);
  for (const { np, cell } of list) {
    const [, x, y, w, h] = np;
    if (x + w > cur.w || y + h > cur.h) {
      skipped++;
      continue;
    }
    paste(cur, x, y, w, h, cell);
    copied++;
  }
  writeOneSheet(n, cur, oldParts);
}

const keys = Object.keys(gold).sort();
const body =
  GOLD_NOTE +
  'return {\n' +
  keys.map(k => `\t["${k}"] = "${gold[k]}",`).join('\n') +
  '\n}\n';
fs.writeFileSync(path.join(NEW, 'HairGold.luau'), body);

console.log(
  JSON.stringify({
    copied,
    skipped,
    sheets: bySheet.size,
    gold: keys.length,
    src: OLD,
  })
);
