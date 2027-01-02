/** Stamp atlas cells with Panels.showDoll math from a real Doll.plan TSV dump. */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { deflate, decodeDeflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data');
const ART = '/opt/cursor/artifacts';
const FIGURE = 2;
const FRAME_PAD = 80;
const FRAME_W = 128 * FIGURE + 2 * FRAME_PAD;
const FRAME_H = 192 * FIGURE + 2 * FRAME_PAD;
const NOTE = "--!strict\n-- Written by tools/roblox-doll.js from the web game. Don't edit by hand.\n";

function luau(v, tab = '') {
  if (v === undefined) return 'nil';
  if (Array.isArray(v))
    return v.every(x => typeof x !== 'object')
      ? `{ ${v.map(x => luau(x)).join(', ')} }`
      : `{\n${v.map(x => `${tab}\t${luau(x, tab + '\t')},\n`).join('')}${tab}}`;
  if (v && typeof v === 'object')
    return `{\n${Object.entries(v)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${tab}\t${/^[a-z]\w*$/i.test(k) ? k : `[${JSON.stringify(k)}]`} = ${luau(x, tab + '\t')},\n`)
      .join('')}${tab}}`;
  return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v);
}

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
  const rgba = decodeDeflate(b64, w, h);
  const rec = { w, h, rgba: Buffer.from(rgba) };
  sheetCache.set(n, rec);
  return rec;
}

function cellOf(pics, name) {
  const p = pics[name];
  if (!p) return null;
  const sheet = loadSheetRgba(p[0]);
  const [, x, y, w, h, ox, oy] = p;
  const k = p[7] || 1;
  const px = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    const src = ((y + r) * sheet.w + x) * 4;
    px.set(sheet.rgba.subarray(src, src + w * 4), r * w * 4);
  }
  return { px, w, h, ox, oy, k };
}

function cutReach(look) {
  return look >= 3 ? 1.1 + 0.3 * (look - 3) : 0.5 + 0.35 * (look - 2);
}

function fillGlow(dest, w, h, cx, cy, r, cr, cg, cb, alpha) {
  const a0 = Math.round(alpha * 255);
  if (a0 < 4 || r < 1) return;
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d >= 1) continue;
      const a = Math.round(a0 * (1 - d) * (1 - d));
      if (a < 4) continue;
      const k = (y * w + x) * 4;
      const da = dest[k + 3];
      const na = a + (da * (255 - a)) / 255;
      if (na <= 0) continue;
      const u = a / na;
      dest[k] = cr * u + dest[k] * (1 - u);
      dest[k + 1] = cg * u + dest[k + 1] * (1 - u);
      dest[k + 2] = cb * u + dest[k + 2] * (1 - u);
      dest[k + 3] = na;
    }
  }
}

function stampPlan(plan, pics, destW, destH) {
  const dest = Buffer.alloc(destW * destH * 4);
  const smearRibbon = () => {
    if (!plan.smear || plan.smear.length < 2) return;
    const fade = plan.smearFade != null ? plan.smearFade : 1;
    const look = plan.powerLook != null ? plan.powerLook : 1;
    if (look >= 2) {
      // js/64-power.js drawPowerSmear. smear pts are tip (ex,ey) + hand (ix,iy).
      const top = look >= 3;
      const out = cutReach(look);
      const rows = plan.smear;
      const n = rows.length - 1;
      const at = (g, k) => ({
        x: (g.ex + (g.ix - g.ex) * k) * FIGURE + FRAME_PAD,
        y: (g.ey + (g.iy - g.ey) * k) * FIGURE + FRAME_PAD,
      });
      const band = (from, depth, r, g, b, alpha) => {
        const poly = [];
        for (let i = 0; i <= n; i++) poly.push(at(rows[i], -from * (1 - i / n)));
        for (let i = n; i >= 0; i--) poly.push(at(rows[i], (depth - from) * (1 - i / n)));
        fillPoly(dest, destW, destH, poly, r, g, b, Math.round(alpha * fade * 255));
      };
      if (top) {
        band(out + 0.45, out + 1.25, 47, 109, 156, 0.5);
        band(out, 1.2, 140, 200, 238, 0.6);
        band(out, 0.72, 223, 242, 255, 0.85);
        band(out, 0.34, 255, 255, 255, 1);
      } else {
        band(out, out + 0.7, 125, 180, 216, 0.5);
        band(out, 0.6, 211, 233, 246, 0.8);
        band(out, 0.24, 255, 255, 255, 1);
      }
      const tip = at(rows[n], -out);
      fillGlow(
        dest,
        destW,
        destH,
        tip.x,
        tip.y,
        (top ? 58 : 30 + 14 * (look - 2)) * FIGURE,
        169,
        220,
        255,
        (top ? 0.55 : 0.4) * fade
      );
      return;
    }
    const a = Math.round(0.42 * fade * 255);
    if (a < 8) return;
    const edge = plan.smear.map(p => ({
      x: p.ex * FIGURE + FRAME_PAD,
      y: p.ey * FIGURE + FRAME_PAD,
    }));
    const inner = plan.smear.map(p => ({
      x: p.ix * FIGURE + FRAME_PAD,
      y: p.iy * FIGURE + FRAME_PAD,
    }));
    fillPoly(dest, destW, destH, edge.concat(inner.slice().reverse()), 217, 221, 224, a);
    // Web drawSmear: white stroke along the outer edge, α 0.85×fade, lineWidth 1.2 (art px × FIGURE).
    const edgeA = Math.round(0.85 * fade * 255);
    if (edgeA >= 8) strokePoly(dest, destW, destH, edge, 255, 255, 255, edgeA, 1.2 * FIGURE);
  };
  let smeared = false;
  for (const layer of plan.layers) {
    if (
      !smeared &&
      (layer.kind === 'smear' || layer.kind === 'weapon' || layer.kind === 'hand' || layer.kind === 'hand-2')
    ) {
      smearRibbon();
      smeared = true;
    }
    if (layer.kind === 'smear') continue;
    const cell = cellOf(pics, layer.pic);
    if (!cell) continue;
    const k = cell.k || 2;
    const ox = layer.ox !== '' && layer.ox != null ? Number(layer.ox) : cell.ox;
    const oy = layer.oy !== '' && layer.oy != null ? Number(layer.oy) : cell.oy;
    const cos = Math.cos(layer.angle);
    const sin = Math.sin(layer.angle);
    const sx = layer.sx || 1e-6;
    const sy = layer.sy || 1e-6;
    const alphaMul = layer.alpha != null && layer.alpha !== '' ? Number(layer.alpha) : 1;
    const tint = layer.tint;
    let minX = destW,
      minY = destH,
      maxX = 0,
      maxY = 0;
    const corners = [
      [0, 0],
      [cell.w, 0],
      [cell.w, cell.h],
      [0, cell.h],
    ];
    for (const [cx, cy] of corners) {
      const lx = ((cx - ox) / k) * sx;
      const ly = ((cy - oy) / k) * sy;
      const dx = (layer.px + lx * cos - ly * sin) * FIGURE + FRAME_PAD;
      const dy = (layer.py + lx * sin + ly * cos) * FIGURE + FRAME_PAD;
      minX = Math.min(minX, dx);
      minY = Math.min(minY, dy);
      maxX = Math.max(maxX, dx);
      maxY = Math.max(maxY, dy);
    }
    minX = Math.max(0, Math.floor(minX) - 1);
    minY = Math.max(0, Math.floor(minY) - 1);
    maxX = Math.min(destW - 1, Math.ceil(maxX) + 1);
    maxY = Math.min(destH - 1, Math.ceil(maxY) + 1);
    for (let dy = minY; dy <= maxY; dy++) {
      for (let dx = minX; dx <= maxX; dx++) {
        const rx = (dx + 0.5 - FRAME_PAD) / FIGURE - layer.px;
        const ry = (dy + 0.5 - FRAME_PAD) / FIGURE - layer.py;
        const lx = rx * cos + ry * sin;
        const ly = -rx * sin + ry * cos;
        const cx = ox + (lx / sx) * k;
        const cy = oy + (ly / sy) * k;
        if (cx < 0 || cy < 0 || cx >= cell.w || cy >= cell.h) continue;
        const ix = Math.min(cell.w - 1, Math.max(0, Math.floor(cx)));
        const iy = Math.min(cell.h - 1, Math.max(0, Math.floor(cy)));
        const i = (iy * cell.w + ix) * 4;
        const a = Math.round(cell.px[i + 3] * alphaMul);
        if (a < 8) continue;
        let r = cell.px[i],
          g = cell.px[i + 1],
          b = cell.px[i + 2];
        if (tint) {
          r *= tint[0];
          g *= tint[1];
          b *= tint[2];
        }
        const j = (dy * destW + dx) * 4;
        const da = dest[j + 3];
        const na = a + (da * (255 - a)) / 255;
        if (na <= 0) continue;
        const u = a / na;
        dest[j] = r * u + dest[j] * (1 - u);
        dest[j + 1] = g * u + dest[j + 1] * (1 - u);
        dest[j + 2] = b * u + dest[j + 2] * (1 - u);
        dest[j + 3] = na;
      }
    }
  }
  if (!smeared) smearRibbon();
  return dest;
}

function strokePoly(dest, w, h, pts, r, g, b, a, width) {
  if (!pts || pts.length < 2) return;
  const hw = Math.max(0.6, width / 2);
  for (let i = 1; i < pts.length; i++) {
    const x0 = pts[i - 1].x,
      y0 = pts[i - 1].y,
      x1 = pts[i].x,
      y1 = pts[i].y;
    const dx = x1 - x0,
      dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len,
      ny = dx / len;
    fillPoly(
      dest,
      w,
      h,
      [
        { x: x0 + nx * hw, y: y0 + ny * hw },
        { x: x1 + nx * hw, y: y1 + ny * hw },
        { x: x1 - nx * hw, y: y1 - ny * hw },
        { x: x0 - nx * hw, y: y0 - ny * hw },
      ],
      r,
      g,
      b,
      a
    );
  }
}

function fillPoly(dest, w, h, poly, r, g, b, a) {
  let minX = w,
    minY = h,
    maxX = 0,
    maxY = 0;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  minX = Math.max(0, Math.floor(minX));
  minY = Math.max(0, Math.floor(minY));
  maxX = Math.min(w - 1, Math.ceil(maxX));
  maxY = Math.min(h - 1, Math.ceil(maxY));
  const n = poly.length;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const yi = poly[i].y,
          yj = poly[j].y;
        if (yi > y !== yj > y) {
          const xint = ((poly[j].x - poly[i].x) * (y - yi)) / (yj - yi + 1e-12) + poly[i].x;
          if (x < xint) inside = !inside;
        }
      }
      if (!inside) continue;
      const k = (y * w + x) * 4;
      const da = dest[k + 3];
      const na = a + (da * (255 - a)) / 255;
      if (na <= 0) continue;
      const u = a / na;
      dest[k] = r * u + dest[k] * (1 - u);
      dest[k + 1] = g * u + dest[k + 1] * (1 - u);
      dest[k + 2] = b * u + dest[k + 2] * (1 - u);
      dest[k + 3] = na;
    }
  }
}

function parseDump(text) {
  const jobs = [];
  let cur = null;
  for (const line of text.split('\n')) {
    const p = line.split('\t');
    if (p[0] === 'JOB') {
      cur = { name: p[1], layers: [], missing: [], bodyView: 0, headView: 0, blink: false };
      jobs.push(cur);
    } else if (p[0] === 'count' && cur) {
      cur.count = +p[1];
      cur.bodyView = +p[3];
      cur.headView = +p[5];
      cur.blink = p[7] === '1';
    } else if (p[0] === 'missing' && cur) {
      cur.missing.push(p[1]);
    } else if (p[0] === 'grip' && cur) {
      cur.gripX = +p[1];
      cur.gripY = +p[2];
      cur.tipX = +p[3];
      cur.tipY = +p[4];
      cur.hand2X = p[5] === '' ? null : +p[5];
      cur.hand2Y = p[6] === '' ? null : +p[6];
      cur.span = p[7] === '' || p[7] == null ? null : +p[7];
      cur.ang = p[8] === '' || p[8] == null ? null : +p[8];
      cur.hand1X = p[9] === '' || p[9] == null ? null : +p[9];
      cur.hand1Y = p[10] === '' || p[10] == null ? null : +p[10];
    } else if (p[0] === 'powerLook' && cur) {
      cur.powerLook = +p[1];
    } else if (p[0] === 'smear' && cur) {
      cur.smearFade = +p[1];
      cur.smear = [];
      for (let i = 2; i + 3 < p.length; i += 4) {
        cur.smear.push({ ex: +p[i], ey: +p[i + 1], ix: +p[i + 2], iy: +p[i + 3] });
      }
    } else if (p[0] === 'layer' && cur) {
      const tint = p[12] && p[12].includes(',') ? p[12].split(',').map(Number) : null;
      cur.layers.push({
        kind: p[1],
        pic: p[2],
        px: +p[3],
        py: +p[4],
        angle: +p[5],
        sx: +p[6],
        sy: +p[7],
        z: +p[8],
        ox: p[9],
        oy: p[10],
        alpha: p[11] === '' || p[11] == null ? null : +p[11],
        tint,
      });
    }
  }
  return jobs;
}

function writeJobs(shots) {
  const jobs = shots.map(s => ({
    name: s.jobName,
    o: s.input,
    opts: s.opts,
    state: s.state,
  }));
  fs.writeFileSync(path.join(ROOT, 'roblox/game/DollJobs.luau'), NOTE + 'return ' + luau(jobs) + '\n');
}

function runLuau() {
  const out = execFileSync('luau', ['--codegen', 'compose-doll.luau'], {
    cwd: path.join(ROOT, 'roblox/game'),
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
  return parseDump(out);
}

function rgbaToPng(px, w, h) {
  const tmp = path.join('/tmp', `doll-stamp-${w}x${h}.png`);
  const raw = path.join('/tmp', `doll-stamp-${w}x${h}.rgba`);
  fs.writeFileSync(raw, px);
  execFileSync('python3', [
    '-c',
    `from PIL import Image; im=Image.frombytes("RGBA",(${w},${h}),open(${JSON.stringify(raw)},"rb").read()); im.save(${JSON.stringify(tmp)})`,
  ]);
  return fs.readFileSync(tmp);
}

function isPartyBodyFilm(name) {
  if (name.startsWith('doll_')) return false;
  // fidle_0 has no underscore before idle; still keep Hud portraits.
  if (/(^|_|f)idle_/.test(name) && !/crouchidle/.test(name)) return false;
  // Male walk0_0 and female fwalk0_0 (web poseBody names, not fknight_walk).
  if (/^f?(walk|run|cut|crouch|slide|block|cast|down|getup|hurt)/.test(name)) return true;
  if (/^(f)?(knight|mage|cleric|barbarian|ranger|engineer|bard|bowman|nun|musketeer|carpenter|glyph)/.test(name)) {
    return /(walk|run|cut\d|crouch|slide|block|cast|down|getup|hurt)/.test(name);
  }
  if (/^Diff_/i.test(name) || /^OutfitDiff/i.test(name)) return true;
  return false;
}

function keptFilms(pics) {
  const keep = [];
  const drop = [];
  for (const name of Object.keys(pics)) {
    if (isPartyBodyFilm(name)) drop.push(name);
    else keep.push(name);
  }
  return { keep, drop };
}

function stripPartyFilms(packFn, writeNamedSheet) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  const atlas = fs.readFileSync(atlasPath, 'utf8');
  const pics = parseAtlas();
  const coreN = +(atlas.match(/coreSheets = (\d+)/) || [0, 50])[1];
  const { keep, drop } = keptFilms(pics);
  const cell = name => {
    const c = cellOf(pics, name);
    if (!c) return null;
    return { name, w: c.w, h: c.h, x: c.ox, y: c.oy, k: c.k, px: c.px };
  };
  const wave = keep
    .filter(n => pics[n][0] <= coreN)
    .map(cell)
    .filter(Boolean);
  const rest = keep
    .filter(n => pics[n][0] > coreN)
    .map(cell)
    .filter(Boolean);
  fs.readdirSync(OUT)
    .filter(f => /^Sheet\d/.test(f))
    .forEach(f => fs.unlinkSync(path.join(OUT, f)));
  const waveSheets = packFn(wave);
  const restSheets = packFn(rest);
  waveSheets.forEach((s, i) => writeNamedSheet('Sheet', i + 1, s));
  restSheets.forEach((s, i) => writeNamedSheet('Sheet', waveSheets.length + i + 1, s));
  for (const p of rest) p.at[0] += waveSheets.length;
  const packed = wave.concat(rest);
  const picStart = atlas.indexOf('pics = {');
  const picEnd = atlas.indexOf('} :: { [string]: { number } }');
  const after = atlas.slice(picEnd);
  const lines = packed
    .map(p => `\t\t["${p.name}"] = { ${p.at.map((v, i) => (i < 7 ? Math.round(v) : v)).join(', ')} },`)
    .join('\n');
  let head = atlas.slice(0, picStart);
  head = head.replace(/sheets = \d+/, `sheets = ${waveSheets.length + restSheets.length}`);
  head = head.replace(/coreSheets = \d+/, `coreSheets = ${waveSheets.length}`);
  fs.writeFileSync(atlasPath, `${head}pics = {\n${lines}\n\t${after}`);
  sheetCache.clear();
  return {
    kept: keep.length,
    dropped: drop.length,
    sheets: waveSheets.length + restSheets.length,
    coreSheets: waveSheets.length,
    bytes: waveSheets.concat(restSheets).reduce((n, s) => n + s.px.length, 0),
    dropSample: drop.slice(0, 12),
    keepIdle: keep.filter(n => /idle/.test(n)).slice(0, 8),
  };
}

module.exports = {
  parseAtlas,
  cellOf,
  stampPlan,
  writeJobs,
  runLuau,
  rgbaToPng,
  stripPartyFilms,
  keptFilms,
  luau,
  ART,
  FIGURE,
  FRAME_PAD,
  FRAME_W,
  FRAME_H,
};
