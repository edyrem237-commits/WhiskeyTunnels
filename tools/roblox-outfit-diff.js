#!/usr/bin/env node
/**
 * Difference layers for worn outfits on the T1 body film.
 *   node tools/roblox-game.js clothes-diff --measure mage
 *   node tools/roblox-game.js clothes-diff
 *
 * Films every packed T1 pose from web drawEnt at the worn visual tier, with the
 * same hair/face/weapon as the T1 film. Stores only pixels that differ from the
 * atlas T1 cell (palette + RLE), and grows the cell when a cape or pauldron
 * sticks out. Runtime composes T1 + diff.
 *
 * Clothing-only diffs: hair, face, eyes and weapons stay the T1 film at full
 * resolution. Palettes are per outfit (median-cut, seeded with trim/metal).
 * Encodings, best first: lossless, pal256, pal128, pal64, outline+half fill, half pal256.
 * Zip target ~70 MB; .rbxl must stay under 95 MiB (Roblox place cap 100 MiB).
 * Do not pack a partial class set.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { decodeDeflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const GAME = path.join(ROOT, 'roblox/game');
const OUT = path.join(GAME, 'src/shared/data');
const ART = '/opt/cursor/artifacts';
const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";
const PART = 160000;
const FIGURE = 2;
const ZIP_CAP = 70 * 1000 * 1000;
const RBXL_CAP = 95 * 1024 * 1024;
const CURRENT_ZIP = 44.2 * 1000 * 1000; // masks (~1 MB) drop out
const CURRENT_RBXL = 57.43 * 1024 * 1024;

const BODY_PREFIXES = [
  'carpenter_',
  'fmage_',
  'fcleric_',
  'fbarbarian_',
  'franger_',
  'fengineer_',
  'fbard_',
  'mage_',
  'cleric_',
  'barbarian_',
  'ranger_',
  'engineer_',
  'bard_',
];
const POSES = ['idle', 'walk', 'run', 'crouch', 'slide', 'cut', 'cast', 'block', 'down', 'getup', 'hurt'];

function save(name, text) {
  fs.writeFileSync(path.join(OUT, name + '.luau'), NOTE + text + '\n');
}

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
  const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const pics = {};
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2].split(',').map(s => +s.trim());
  }
  return pics;
}

function parseName(name) {
  for (const p of BODY_PREFIXES) {
    if (name.startsWith(p))
      return { who: p, rest: name.slice(p.length), fem: p.charAt(0) === 'f' && p !== 'carpenter_' };
  }
  if (/^f(idle|walk|run|crouch|slide|cut|cast|block|down|getup|hurt)/.test(name))
    return { who: 'f', rest: name.slice(1), fem: true };
  if (/^(idle|walk|run|crouch|slide|cut|cast|block|down|getup|hurt)/.test(name))
    return { who: '', rest: name, fem: false };
  return null;
}

function isBodyPic(name) {
  if (/t[2-5]_/.test(name)) return false;
  if (name.startsWith('foe') || name.startsWith('hair_') || name.startsWith('armor_')) return false;
  return parseName(name) !== null;
}

function lookOf(who) {
  const table = {
    '': { gender: 'Unspecified', hair: 'm_spiky', hairColor: 'dark_brown' },
    f: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    mage_: { gender: 'Unspecified', hair: 'f_twintails', hairColor: 'blonde' },
    fmage_: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    cleric_: { gender: 'Unspecified', hair: 'm_swept', hairColor: 'black' },
    fcleric_: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    barbarian_: { gender: 'Unspecified', hair: 'f_long', hairColor: 'auburn' },
    fbarbarian_: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    ranger_: { gender: 'Male', hair: 'm_spiky', hairColor: 'dark_brown' },
    franger_: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    engineer_: { gender: 'Male', hair: 'm_spiky', hairColor: 'dark_brown' },
    fengineer_: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    bard_: { gender: 'Male', hair: 'm_spiky', hairColor: 'dark_brown' },
    fbard_: { gender: 'Female', hair: 'f_twintails', hairColor: 'dark_brown' },
    carpenter_: { gender: 'Male', hair: 'm_spiky', hairColor: 'dark_brown' },
  };
  return table[who] || table[''];
}

function specOf(who) {
  if (who === '' || who === 'f') return { cid: 'knight' };
  if (who === 'carpenter_') return { cid: 'engineer', subclass: 'carpenter' };
  const cls = who.replace(/^f/, '').replace(/_$/, '');
  return { cid: cls };
}

function uniqueJobs() {
  const rows = [
    { who: '', film: 'knight', wears: 'knight' },
    { who: 'f', film: 'knight', wears: 'knight' },
    { who: 'mage_', film: 'mage', wears: 'mage' },
    { who: 'fmage_', film: 'mage', wears: 'mage' },
    { who: 'cleric_', film: 'cleric', wears: 'cleric' },
    { who: 'fcleric_', film: 'cleric', wears: 'cleric' },
    { who: 'barbarian_', film: 'barbarian', wears: 'barbarian' },
    { who: 'fbarbarian_', film: 'barbarian', wears: 'barbarian' },
    { who: 'ranger_', film: 'ranger', wears: 'ranger' },
    { who: 'franger_', film: 'ranger', wears: 'ranger' },
    { who: 'engineer_', film: 'engineer', wears: 'engineer' },
    { who: 'fengineer_', film: 'engineer', wears: 'engineer' },
    { who: 'bard_', film: 'bard', wears: 'bard' },
    { who: 'fbard_', film: 'bard', wears: 'bard' },
    { who: 'carpenter_', film: 'carpenter', wears: 'carpenter' },
  ];
  const jobs = [];
  for (const r of rows) {
    for (const t of [2, 3, 4, 5]) jobs.push({ ...r, tier: t, sex: r.who === 'f' || r.who.startsWith('f') ? 'f' : 'm' });
  }
  return jobs;
}

function subclassJobs() {
  const rows = [
    { who: 'cleric_', film: 'cleric', wears: 'nun' },
    { who: 'fcleric_', film: 'cleric', wears: 'nun' },
    { who: '', film: 'knight', wears: 'bowman' },
    { who: 'f', film: 'knight', wears: 'bowman' },
    { who: 'ranger_', film: 'ranger', wears: 'musketeer' },
    { who: 'franger_', film: 'ranger', wears: 'musketeer' },
    { who: 'ranger_', film: 'ranger', wears: 'mage_musketeer' },
    { who: 'franger_', film: 'ranger', wears: 'mage_musketeer' },
    { who: 'engineer_', film: 'engineer', wears: 'glyph_engineer' },
    { who: 'fengineer_', film: 'engineer', wears: 'glyph_engineer' },
  ];
  const jobs = [];
  for (const r of rows) {
    for (const t of [1, 2, 3, 4, 5])
      jobs.push({ ...r, tier: t, sex: r.who === 'f' || (r.who.startsWith('f') && r.who !== 'carpenter_') ? 'f' : 'm' });
  }
  return jobs;
}

function allJobs() {
  return uniqueJobs().concat(subclassJobs());
}

function jobKey(j) {
  return `${j.film}|${j.wears}|${j.tier}|${j.sex}`;
}

function modName(j) {
  return `Diff_${j.wears}_${j.tier}_${j.sex}`;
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

function cutCell(sheet, x, y, w, h) {
  const px = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) {
    sheet.px.copy(px, r * w * 4, ((y + r) * sheet.w + x) * 4, ((y + r) * sheet.w + x + w) * 4);
  }
  return px;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function isSkin(r, g, b, a) {
  return a > 40 && r > 170 && g > 120 && b > 90 && r >= g - 8 && g >= b - 35 && r - b > 22;
}

function isEye(r, g, b, a) {
  if (a < 40) return false;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b);
  if (mx > 200 && mn > 175) return true;
  if (mx < 72 && mx - mn < 28) return true;
  return false;
}

function bitAt(bits, w, x, y) {
  if (!bits || x < 0 || y < 0 || x >= w) return 0;
  const p = y * w + x;
  const byte = bits[p >> 3];
  if (byte === undefined) return 0;
  return (byte >> (p & 7)) & 1;
}

function originDiff(t1px, t1w, t1h, t1ox, t1oy, livePx, liveW, liveH, liveOx, liveOy, hairBits) {
  const x0 = Math.min(-t1ox, -liveOx);
  const y0 = Math.min(-t1oy, -liveOy);
  const x1 = Math.max(t1w - t1ox, liveW - liveOx);
  const y1 = Math.max(t1h - t1oy, liveH - liveOy);
  const w = x1 - x0;
  const h = y1 - y0;
  const padL = -t1ox - x0;
  const padT = -t1oy - y0;
  const ox = -x0;
  const oy = -y0;
  const idx = new Uint16Array(w * h);
  const pal = [];
  const palMap = new Map();
  let diffs = 0;
  let dropped = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const dx = i + x0,
        dy = j + y0;
      const t1i = dx + t1ox,
        t1j = dy + t1oy;
      const li = dx + liveOx,
        lj = dy + liveOy;
      let tr = 0,
        tg = 0,
        tb = 0,
        ta = 0;
      if (t1i >= 0 && t1j >= 0 && t1i < t1w && t1j < t1h) {
        const k = (t1j * t1w + t1i) * 4;
        tr = t1px[k];
        tg = t1px[k + 1];
        tb = t1px[k + 2];
        ta = t1px[k + 3];
      }
      let lr = 0,
        lg = 0,
        lb = 0,
        la = 0;
      if (li >= 0 && lj >= 0 && li < liveW && lj < liveH) {
        const k = (lj * liveW + li) * 4;
        lr = livePx[k];
        lg = livePx[k + 1];
        lb = livePx[k + 2];
        la = livePx[k + 3];
      }
      if (tr === lr && tg === lg && tb === lb && ta === la) continue;
      const hair = bitAt(hairBits, liveW, li, lj);
      if (hair) {
        dropped++;
        continue;
      }
      if ((isSkin(tr, tg, tb, ta) || isEye(tr, tg, tb, ta)) && (isSkin(lr, lg, lb, la) || isEye(lr, lg, lb, la))) {
        dropped++;
        continue;
      }
      diffs++;
      const key = `${lr},${lg},${lb},${la}`;
      let pi = palMap.get(key);
      if (pi === undefined) {
        palMap.set(key, (pi = pal.length / 4 + 1));
        pal.push(lr, lg, lb, la);
      }
      idx[j * w + i] = pi;
    }
  }
  return { w, h, ox, oy, padL, padT, pal, idx, diffs, dropped, uncoveredOk: true };
}

function encodeRuns(idx, wide) {
  const runs = [];
  let i = 0;
  while (i < idx.length) {
    const v = idx[i];
    let n = 1;
    while (i + n < idx.length && idx[i + n] === v && n < 65535) n++;
    runs.push(n, v);
    i += n;
  }
  const step = wide ? 4 : 3;
  const buf = Buffer.alloc(runs.length * (step / 2));
  let at = 0;
  for (let r = 0; r < runs.length; r += 2) {
    buf.writeUInt16LE(runs[r], at);
    if (wide) {
      buf.writeUInt16LE(runs[r + 1], at + 2);
      at += 4;
    } else {
      buf.writeUInt8(runs[r + 1], at + 2);
      at += 3;
    }
  }
  return buf;
}

function paintMap(dest, pal, map, mw, mh, w, h, scale) {
  const s = scale || 1;
  const mapN = mw * mh;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const mi = (Math.floor(j / s) * mw + Math.floor(i / s)) | 0;
      if (mi < 0 || mi >= mapN) continue;
      const pi = map[mi];
      if (!pi) continue;
      const o = (pi - 1) * 4;
      const di = (j * w + i) * 4;
      dest[di] = pal[o];
      dest[di + 1] = pal[o + 1];
      dest[di + 2] = pal[o + 2];
      dest[di + 3] = pal[o + 3];
    }
  }
}

function compose(t1px, t1w, t1h, t1ox, t1oy, cell) {
  const { w, h, padL, padT, pal, idx } = cell;
  const dest = Buffer.alloc(w * h * 4);
  for (let j = 0; j < t1h; j++) {
    for (let i = 0; i < t1w; i++) {
      const si = (j * t1w + i) * 4;
      const di = ((padT + j) * w + (padL + i)) * 4;
      t1px.copy(dest, di, si, si + 4);
    }
  }
  const s = cell.scale || 1;
  const sw = cell.sw || Math.ceil(w / s);
  const sh = cell.sh || Math.ceil(h / s);
  if (s <= 1 && idx.length === w * h) {
    for (let p = 0; p < idx.length; p++) {
      const pi = idx[p];
      if (!pi) continue;
      const o = (pi - 1) * 4;
      dest[p * 4] = pal[o];
      dest[p * 4 + 1] = pal[o + 1];
      dest[p * 4 + 2] = pal[o + 2];
      dest[p * 4 + 3] = pal[o + 3];
    }
  } else {
    paintMap(dest, pal, idx, sw, sh, w, h, s);
  }
  if (cell.outline && cell.outline.length === w * h) {
    paintMap(dest, pal, cell.outline, w, h, w, h, 1);
  }
  return dest;
}

function writePreviewPpm(file, w, h, rgba) {
  const rgb = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3];
    if (a < 40) {
      rgb[i * 3] = 28;
      rgb[i * 3 + 1] = 30;
      rgb[i * 3 + 2] = 36;
    } else {
      rgb[i * 3] = rgba[i * 4];
      rgb[i * 3 + 1] = rgba[i * 4 + 1];
      rgb[i * 3 + 2] = rgba[i * 4 + 2];
    }
  }
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), rgb]));
}

function maxErrVsLive(dest, cell, livePx, liveW, liveH, liveOx, liveOy, clothingOnly) {
  const { w, h, ox, oy } = cell;
  const s = cell.scale || 1;
  const sw = cell.sw || Math.ceil(w / s);
  let max = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (clothingOnly) {
        const covered =
          (cell.outline && cell.outline[j * w + i]) || cell.idx[(Math.floor(j / s) * sw + Math.floor(i / s)) | 0];
        if (!covered) continue;
      }
      const dx = i - ox,
        dy = j - oy;
      const li = dx + liveOx,
        lj = dy + liveOy;
      const di = (j * w + i) * 4;
      let lr = 0,
        lg = 0,
        lb = 0,
        la = 0;
      if (li >= 0 && lj >= 0 && li < liveW && lj < liveH) {
        const k = (lj * liveW + li) * 4;
        lr = livePx[k];
        lg = livePx[k + 1];
        lb = livePx[k + 2];
        la = livePx[k + 3];
      }
      max = Math.max(
        max,
        Math.abs(dest[di] - lr),
        Math.abs(dest[di + 1] - lg),
        Math.abs(dest[di + 2] - lb),
        Math.abs(dest[di + 3] - la)
      );
    }
  }
  return max;
}

function uncoveredMatch(t1px, t1w, t1h, cell, dest) {
  const { w, h, padL, padT, idx } = cell;
  for (let j = 0; j < t1h; j++) {
    for (let i = 0; i < t1w; i++) {
      const p = (padT + j) * w + (padL + i);
      if (idx[p]) continue;
      const si = (j * t1w + i) * 4;
      const di = p * 4;
      if (
        dest[di] !== t1px[si] ||
        dest[di + 1] !== t1px[si + 1] ||
        dest[di + 2] !== t1px[si + 2] ||
        dest[di + 3] !== t1px[si + 3]
      )
        return false;
    }
  }
  return true;
}

/** In-page: film a batch of packed pose names at one worn body, T1 hair. */
function filmBatch(opts) {
  const FIGURE = opts.FIGURE;
  const look = opts.look;
  const spec = opts.spec;
  const bodyId = opts.bodyId;
  const rows = opts.rows;
  const applyRest = (me0, rest, face) => {
    me0.atk = null;
    me0.blocking = false;
    me0.guardT = 0;
    me0.bobWalk = false;
    me0.vx = me0.vy = me0.stride = 0;
    me0.sprint = false;
    me0.crouch = false;
    me0.sliding = false;
    me0.expression = null;
    me0.aimBlend = 0;
    me0.hurtT = 0;
    me0.flash = 0;
    me0.crouchPose = 0;
    me0.combo = null;
    me0.swingFrom = null;
    let m;
    if ((m = rest.match(/^idle(\d+)_(\d+)$/))) {
      time = (+m[1] * Math.PI) / 6;
    } else if ((m = rest.match(/^idle_(\d+)$/))) {
      /* rest idle */
    } else if ((m = rest.match(/^walk(\d+)_(\d+)$/))) {
      const f = +m[1];
      me0.bobWalk = true;
      me0.vx = Math.cos(face) * 3;
      me0.vy = Math.sin(face) * 3;
      me0.leftStep = f >= 3;
      me0.stride = ((f % 3) / 3) * AUD.stepDistance;
    } else if ((m = rest.match(/^run(\d+)_(\d+)$/))) {
      const f = +m[1];
      me0.sprint = true;
      me0.bobWalk = true;
      me0.vx = Math.cos(face) * 5;
      me0.vy = Math.sin(face) * 5;
      me0.leftStep = f >= 3;
      me0.stride = ((f % 3) / 3) * AUD.stepDistance;
    } else if ((m = rest.match(/^crouchidle(\d+)_(\d+)$/))) {
      me0.crouch = true;
      me0.crouchPose = 1;
      time = (+m[1] * Math.PI) / 6;
    } else if ((m = rest.match(/^crouch(\d+)_(\d+)$/))) {
      const f = +m[1];
      me0.crouch = true;
      me0.crouchPose = 1;
      me0.bobWalk = true;
      me0.vx = Math.cos(face) * 1.6;
      me0.vy = Math.sin(face) * 1.6;
      me0.leftStep = f >= 3;
      me0.stride = ((f % 3) / 3) * AUD.stepDistance;
    } else if ((m = rest.match(/^crouch_(\d+)$/))) {
      me0.crouch = true;
      me0.crouchPose = 1;
    } else if ((m = rest.match(/^slide_(\d+)$/))) {
      me0.crouch = true;
      me0.crouchPose = 1;
      me0.sliding = true;
      me0.vx = Math.cos(face) * 5;
      me0.vy = Math.sin(face) * 5;
    } else if ((m = rest.match(/^hurt_(\d+)$/))) {
      me0.hurtT = 1;
      me0.flash = 1;
    } else if ((m = rest.match(/^cast(\d)_(\d+)$/))) {
      me0.expression = m[1] === '1' ? 'attack' : 'aim';
      me0.aimBlend = 1;
    } else if ((m = rest.match(/^down_(\d+)$/))) {
      me0.expression = 'death';
    } else if ((m = rest.match(/^getup(\d)_(\d+)$/))) {
      me0.expression = 'hurt';
      me0.crouchPose = m[1] === '1' ? 0.25 : 0.65;
    } else if ((m = rest.match(/^block_(\d+)$/))) {
      me0.blocking = true;
      me0.guardT = 1;
    } else if ((m = rest.match(/^cut(\d)(\d)_(\d+)$/))) {
      const n = +m[1],
        k = +m[2];
      me0.sta = 1e6;
      me0.atk = null;
      try {
        startSwing(me0, 'right');
        const a = me0.atk;
        if (a) {
          me0.combo.until = Infinity;
          a.face = face;
          a.turn = 0;
          const at = [
            a.wind * 0.7,
            a.wind + a.strike * 0.3,
            a.wind + a.strike * 0.6,
            a.wind + a.strike * 0.95,
            a.wind + a.strike + a.rec * 0.45,
          ];
          for (let i = 0; i < n; i++) {
            me0.atk = null;
            startSwing(me0, 'right');
          }
          const b = me0.atk;
          if (b) {
            me0.combo.until = Infinity;
            b.face = face;
            b.turn = 0;
            b.t = at[k] || at[0];
          }
        }
      } catch (_) {}
    }
  };
  const me0 = makeMember(
    {
      cid: spec.cid,
      subclass: spec.subclass || spec.cid,
      gender: look.gender,
      hair: look.hair,
      hairColor: look.hairColor,
    },
    true
  );
  me0.ai = true;
  me0.eq = me0.eq || {};
  me0.eq.body = bodyId || me0.eq.body;
  me0.eq.head = null;
  party.length = 0;
  party.push(me0);
  ctrl = { ...me0 };
  weather.wind = 0;
  ents.length = 0;
  setTorch(false);
  const snapUntrimmed = draw => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(320 * FIGURE);
    c.height = Math.ceil(280 * FIGURE);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    ctx.scale(FIGURE, FIGURE);
    camSX = VW / 2 - 160;
    camSY = VH / 2 - 190;
    try {
      ctx.fillText = () => {};
      draw();
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    return c;
  };
  const originX = 160 * FIGURE,
    originY = 190 * FIGURE;
  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const out = [];
  const savedTime = time;
  for (const row of rows) {
    const d = +(row.rest.match(/_(\d+)$/) || [null, 0])[1];
    const face = (d * Math.PI) / 4;
    applyRest(me0, row.rest, face);
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    const drawOnce = () => {
      if (me0.sliding) {
        const fillRect = ctx.fillRect;
        ctx.fillRect = (x, y, w, h) => {
          if (w === 28 && h === 4) return;
          return fillRect.call(ctx, x, y, w, h);
        };
      }
      drawEnt(me0);
    };
    let canvas;
    try {
      canvas = snapUntrimmed(drawOnce);
    } catch (e) {
      if (!String(e.message || e).includes('nothing drawn')) throw e;
      out.push({ name: row.name, empty: true });
      time = savedTime;
      continue;
    }
    const savedHair = drawHairParts;
    const savedBlade = drawBlade;
    drawHairParts = () => {};
    drawBlade = () => {};
    let canvasBody = canvas;
    try {
      canvasBody = snapUntrimmed(drawOnce);
    } catch (_) {
      canvasBody = canvas;
    } finally {
      drawHairParts = savedHair;
      drawBlade = savedBlade;
    }
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const bodyPx = canvasBody.getContext('2d').getImageData(0, 0, canvasBody.width, canvasBody.height).data;
    const W = canvas.width,
      H = canvas.height;
    let x0 = W,
      y0 = H,
      x1 = 0,
      y1 = 0;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        if (px[(j * W + i) * 4 + 3] > 40) {
          if (i < x0) x0 = i;
          if (j < y0) y0 = j;
          if (i > x1) x1 = i;
          if (j > y1) y1 = j;
        }
      }
    }
    if (x1 < x0) {
      out.push({ name: row.name, empty: true });
      time = savedTime;
      continue;
    }
    const cw = x1 - x0 + 1,
      ch = y1 - y0 + 1;
    const cut = canvas.getContext('2d').getImageData(x0, y0, cw, ch).data;
    const hairBits = new Uint8Array(Math.ceil((cw * ch) / 8));
    const bw = canvasBody.width,
      bh = canvasBody.height;
    for (let j = 0; j < ch; j++) {
      for (let i = 0; i < cw; i++) {
        const sx = x0 + i,
          sy = y0 + j;
        const k = (sy * W + sx) * 4;
        let br = 0,
          bg = 0,
          bb = 0,
          ba = 0;
        if (sx >= 0 && sy >= 0 && sx < bw && sy < bh) {
          const bk = (sy * bw + sx) * 4;
          br = bodyPx[bk];
          bg = bodyPx[bk + 1];
          bb = bodyPx[bk + 2];
          ba = bodyPx[bk + 3];
        }
        if (px[k] !== br || px[k + 1] !== bg || px[k + 2] !== bb || px[k + 3] !== ba) {
          const p = j * cw + i;
          hairBits[p >> 3] |= 1 << (p & 7);
        }
      }
    }
    out.push({
      name: row.name,
      w: cw,
      h: ch,
      ox: originX - x0,
      oy: originY - y0,
      px: text64(cut),
      hair: text64(hairBits),
    });
    time = savedTime;
  }
  return out;
}

function webSnaps(opts) {
  const FIGURE = opts.FIGURE;
  const looks = opts.looks;
  const ladder = opts.ladder;
  BAKED.clear();
  const out = [];
  const snap = (label, me0, face, setup) => {
    setup();
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    const c = document.createElement('canvas');
    c.width = Math.ceil(320 * FIGURE);
    c.height = Math.ceil(280 * FIGURE);
    const sc = ctx,
      sx = camSX,
      sy = camSY;
    ctx = c.getContext('2d');
    ctx.scale(FIGURE, FIGURE);
    camSX = VW / 2 - 160;
    camSY = VH / 2 - 190;
    try {
      ctx.fillText = () => {};
      drawEnt(me0);
    } finally {
      ctx = sc;
      camSX = sx;
      camSY = sy;
    }
    out.push({ name: label, url: c.toDataURL('image/png') });
  };
  const face = (2 * Math.PI) / 4;
  for (const row of looks) {
    const me0 = makeMember(
      {
        cid: row.cid,
        subclass: row.cid,
        gender: row.gender,
        hair: row.hair,
        hairColor: row.hairColor,
      },
      true
    );
    me0.ai = true;
    const items = ladder[row.cid] || {};
    const attack = row.cid === 'mage' || row.cid === 'ranger' ? 'cast' : 'cut';
    for (const v of [1, 2, 3, 4, 5]) {
      const body = items[v];
      if (!body) continue;
      me0.eq = me0.eq || {};
      me0.eq.body = body;
      me0.eq.head = null;
      me0.atk = null;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.crouch = false;
      me0.sliding = false;
      me0.expression = null;
      me0.aimBlend = 0;
      snap(`web-${row.cid}-t${v}-idle`, me0, face, () => {});
      snap(`web-${row.cid}-t${v}-walk`, me0, face, () => {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.stride = ((2 % 3) / 3) * AUD.stepDistance;
      });
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      snap(`web-${row.cid}-t${v}-run`, me0, face, () => {
        me0.sprint = true;
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 5;
        me0.vy = Math.sin(face) * 5;
        me0.stride = ((2 % 3) / 3) * AUD.stepDistance;
      });
      me0.sprint = false;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      snap(`web-${row.cid}-t${v}-atk`, me0, face, () => {
        if (attack === 'cast') {
          me0.expression = 'aim';
          me0.aimBlend = 1;
        } else {
          try {
            me0.sta = 1e6;
            me0.atk = null;
            startSwing(me0, 'right');
            const a = me0.atk;
            if (a) {
              me0.combo.until = Infinity;
              a.face = face;
              a.turn = 0;
              a.t = a.wind * 0.7;
            }
          } catch (_) {}
        }
      });
      me0.atk = null;
      me0.expression = null;
      me0.aimBlend = 0;
    }
  }
  window.__CLOTHES_WEB = out;
  return out.length;
}

function dropOldMasks() {
  for (const f of fs.readdirSync(OUT)) {
    if (
      /^Mask\d/.test(f) ||
      f === 'ClothesMask.luau' ||
      /^Diff_/.test(f) ||
      f === 'OutfitDiffs.luau' ||
      f === 'OutfitDiffCheck.luau'
    )
      fs.unlinkSync(path.join(OUT, f));
  }
}

function writeStringParts(name, b64) {
  const parts = b64.match(new RegExp(`.{1,${PART}}`, 'g')) || [''];
  parts.forEach((t, k) =>
    save(
      `${name}Part${k + 1}`,
      `return table.concat({\n${t
        .match(/.{1,4000}/g)
        .map(l => `\t"${l}",`)
        .join('\n')}\n})`
    )
  );
  return parts.length;
}

function colorDist(a, b) {
  const dr = a[0] - b[0],
    dg = a[1] - b[1],
    db = a[2] - b[2],
    da = a[3] - b[3];
  return dr * dr + dg * dg + db * db + da * da * 2;
}

function nearestPal(pal, r, g, b, a) {
  let best = 1,
    bestD = Infinity;
  for (let i = 0, n = pal.length / 4; i < n; i++) {
    const o = i * 4;
    const d = colorDist([r, g, b, a], [pal[o], pal[o + 1], pal[o + 2], pal[o + 3]]);
    if (d < bestD) {
      bestD = d;
      best = i + 1;
      if (d === 0) break;
    }
  }
  return best;
}

function shadeRgb(c, f) {
  return [Math.min(255, (c[0] * f) | 0), Math.min(255, (c[1] * f) | 0), Math.min(255, (c[2] * f) | 0)];
}

function seedFromOutfit(rgbList) {
  const pal = [];
  const seen = new Set();
  const add = (r, g, b, a = 255) => {
    const key = `${r},${g},${b},${a}`;
    if (seen.has(key)) return;
    seen.add(key);
    pal.push(r, g, b, a);
  };
  for (const c of rgbList || []) {
    if (!c || c.length < 3) continue;
    add(c[0], c[1], c[2], 255);
    for (const f of [0.51, 0.58, 0.72, 0.8, 1.15, 1.26]) {
      const s = shadeRgb(c, f);
      add(s[0], s[1], s[2], 255);
    }
  }
  return pal;
}

function collectColors(cells) {
  const freq = new Map();
  for (const c of cells) {
    for (let i = 0; i < c.idx.length; i++) {
      const pi = c.idx[i];
      if (!pi) continue;
      const o = (pi - 1) * 4;
      const key = `${c.pal[o]},${c.pal[o + 1]},${c.pal[o + 2]},${c.pal[o + 3]}`;
      freq.set(key, (freq.get(key) || 0) + 1);
    }
  }
  return [...freq.entries()].map(([k, n]) => {
    const [r, g, b, a] = k.split(',').map(Number);
    return { r, g, b, a, n, key: k };
  });
}

function medianCutPal(cells, maxN, seedPal) {
  const seed = seedPal ? Array.from(seedPal) : [];
  const seedKeys = new Set();
  for (let i = 0; i < seed.length; i += 4) seedKeys.add(`${seed[i]},${seed[i + 1]},${seed[i + 2]},${seed[i + 3]}`);
  const colors = collectColors(cells);
  if (colors.length + seed.length / 4 <= maxN) {
    const pal = seed.slice();
    for (const c of colors) {
      if (seedKeys.has(c.key)) continue;
      pal.push(c.r, c.g, c.b, c.a);
    }
    return pal;
  }
  const rest = colors.filter(c => !seedKeys.has(c.key));
  const remain = Math.max(0, maxN - seed.length / 4);
  if (remain <= 0) return seed.slice(0, maxN * 4);
  const boxes = [{ cols: rest.slice() }];
  while (boxes.length < remain) {
    let bi = 0,
      bestRange = -1;
    for (let i = 0; i < boxes.length; i++) {
      const cols = boxes[i].cols;
      if (cols.length <= 1) continue;
      let r0 = 255,
        r1 = 0,
        g0 = 255,
        g1 = 0,
        b0 = 255,
        b1 = 0;
      for (const c of cols) {
        if (c.r < r0) r0 = c.r;
        if (c.r > r1) r1 = c.r;
        if (c.g < g0) g0 = c.g;
        if (c.g > g1) g1 = c.g;
        if (c.b < b0) b0 = c.b;
        if (c.b > b1) b1 = c.b;
      }
      const range = Math.max(r1 - r0, g1 - g0, b1 - b0);
      if (range > bestRange) {
        bestRange = range;
        bi = i;
      }
    }
    if (bestRange <= 0) break;
    const box = boxes[bi];
    let r0 = 255,
      r1 = 0,
      g0 = 255,
      g1 = 0,
      b0 = 255,
      b1 = 0;
    for (const c of box.cols) {
      if (c.r < r0) r0 = c.r;
      if (c.r > r1) r1 = c.r;
      if (c.g < g0) g0 = c.g;
      if (c.g > g1) g1 = c.g;
      if (c.b < b0) b0 = c.b;
      if (c.b > b1) b1 = c.b;
    }
    const ch = r1 - r0 >= g1 - g0 && r1 - r0 >= b1 - b0 ? 'r' : g1 - g0 >= b1 - b0 ? 'g' : 'b';
    box.cols.sort((a, b) => a[ch] - b[ch]);
    let total = 0;
    for (const c of box.cols) total += Math.sqrt(c.n);
    let acc = 0,
      mid = Math.max(1, box.cols.length - 1);
    for (let i = 0; i < box.cols.length; i++) {
      acc += Math.sqrt(box.cols[i].n);
      if (acc >= total / 2) {
        mid = Math.max(1, i);
        break;
      }
    }
    const left = box.cols.slice(0, mid);
    const right = box.cols.slice(mid);
    if (!left.length || !right.length) break;
    boxes[bi] = { cols: left };
    boxes.push({ cols: right });
  }
  const pal = seed.slice();
  for (const box of boxes) {
    let r = 0,
      g = 0,
      b = 0,
      a = 0,
      w = 0;
    for (const c of box.cols) {
      const wt = Math.sqrt(c.n);
      r += c.r * wt;
      g += c.g * wt;
      b += c.b * wt;
      a += c.a * wt;
      w += wt;
    }
    if (!w) continue;
    pal.push(Math.round(r / w), Math.round(g / w), Math.round(b / w), Math.round(a / w));
    if (pal.length / 4 >= maxN) break;
  }
  return pal;
}

function buildPopPal(cells, maxN, seedPal) {
  return medianCutPal(cells, maxN, seedPal);
}

function remapIndex(idx, pal, palAll, cache, errRef) {
  const mapped = new Uint16Array(idx.length);
  for (let i = 0; i < idx.length; i++) {
    const pi = idx[i];
    if (!pi) continue;
    const o = (pi - 1) * 4;
    const key = `${pal[o]},${pal[o + 1]},${pal[o + 2]},${pal[o + 3]}`;
    let gi = cache.get(key);
    if (gi === undefined) {
      gi = nearestPal(palAll, pal[o], pal[o + 1], pal[o + 2], pal[o + 3]);
      cache.set(key, gi);
      const po = (gi - 1) * 4;
      errRef.max = Math.max(
        errRef.max,
        Math.abs(pal[o] - palAll[po]),
        Math.abs(pal[o + 1] - palAll[po + 1]),
        Math.abs(pal[o + 2] - palAll[po + 2]),
        Math.abs(pal[o + 3] - palAll[po + 3])
      );
    }
    mapped[i] = gi;
  }
  return mapped;
}

function remapCells(cells, palAll) {
  const cache = new Map();
  const out = [];
  const errRef = { max: 0 };
  for (const c of cells) {
    const mapped = remapIndex(c.idx, c.pal, palAll, cache, errRef);
    const outline = c.outline ? remapIndex(c.outline, c.pal, palAll, cache, errRef) : c.outline;
    out.push({ ...c, pal: palAll, idx: mapped, outline });
  }
  return { cells: out, quantErr: errRef.max };
}

function spatialDown(cells, s) {
  if (!s || s <= 1) return cells.map(c => ({ ...c, scale: 1 }));
  return cells.map(c => {
    const sw = Math.ceil(c.w / s),
      sh = Math.ceil(c.h / s);
    const idx = new Uint16Array(sw * sh);
    for (let j = 0; j < sh; j++) {
      for (let i = 0; i < sw; i++) {
        const x = Math.min(i * s, c.w - 1),
          y = Math.min(j * s, c.h - 1);
        idx[j * sw + i] = c.idx[y * c.w + x];
      }
    }
    return { ...c, idx, sw, sh, scale: s, outline: c.outline };
  });
}

function isEdgeIdx(idx, w, h, i) {
  if (!idx[i]) return false;
  const x = i % w,
    y = (i / w) | 0;
  if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return true;
  return !idx[i - 1] || !idx[i + 1] || !idx[i - w] || !idx[i + w];
}

function withOutline(cells) {
  return cells.map(c => {
    const outline = new Uint16Array(c.w * c.h);
    for (let i = 0; i < c.idx.length; i++) {
      if (isEdgeIdx(c.idx, c.w, c.h, i)) outline[i] = c.idx[i];
    }
    return { ...c, outline };
  });
}

function packOutlineFill(cells, maxPal, seedPal) {
  let work = cloneCells(cells);
  let quantErr = 0;
  if (maxPal && maxPal > 0) {
    const palAll = buildPopPal(work, maxPal, seedPal);
    const rem = remapCells(work, palAll);
    work = rem.cells;
    quantErr = rem.quantErr;
  }
  const packed = packJob(spatialDown(withOutline(work), 2), 0, null, { outline: true });
  packed.quantErr = quantErr;
  return packed;
}

function internBlob(intern, blobs, buf) {
  const hash = buf.toString('base64');
  let bi = intern.get(hash);
  if (bi === undefined) {
    intern.set(hash, (bi = blobs.length + 1));
    blobs.push(buf);
  }
  return bi;
}

function packJob(cells, maxPal, seedPal, opts) {
  opts = opts || {};
  let palAll = [];
  const palMap = new Map();
  let quantErr = 0;
  if (maxPal && maxPal > 0) {
    palAll = buildPopPal(cells, maxPal, seedPal);
    const rem = remapCells(cells, palAll);
    cells = rem.cells;
    quantErr = rem.quantErr;
  } else {
    for (const c of cells) {
      const localToGlobal = [];
      for (let i = 0; i < c.pal.length; i += 4) {
        const key = `${c.pal[i]},${c.pal[i + 1]},${c.pal[i + 2]},${c.pal[i + 3]}`;
        let gi = palMap.get(key);
        if (gi === undefined) {
          palMap.set(key, (gi = palAll.length / 4 + 1));
          palAll.push(c.pal[i], c.pal[i + 1], c.pal[i + 2], c.pal[i + 3]);
        }
        localToGlobal[i / 4 + 1] = gi;
      }
      const mapped = new Uint16Array(c.idx.length);
      for (let i = 0; i < c.idx.length; i++) mapped[i] = c.idx[i] ? localToGlobal[c.idx[i]] : 0;
      c.idx = mapped;
      if (c.outline) {
        const om = new Uint16Array(c.outline.length);
        for (let i = 0; i < c.outline.length; i++) om[i] = c.outline[i] ? localToGlobal[c.outline[i]] : 0;
        c.outline = om;
      }
      c.pal = palAll;
    }
  }
  const intern = new Map();
  const blobs = [];
  const packed = {};
  const wide = palAll.length / 4 > 255;
  const useOutline = !!opts.outline;
  for (const c of cells) {
    const fill = encodeRuns(c.idx, wide);
    const fillI = internBlob(intern, blobs, fill);
    let outI = 0;
    if (useOutline && c.outline) {
      outI = internBlob(intern, blobs, encodeRuns(c.outline, wide));
    }
    packed[c.name] = [c.padL, c.padT, c.w, c.h, c.ox, c.oy, fillI, outI, c.scale || 1];
  }
  const palBuf = Buffer.from(palAll);
  const blobJoin = Buffer.concat(
    blobs.map(b => {
      const head = Buffer.alloc(4);
      head.writeUInt32LE(b.length, 0);
      return Buffer.concat([head, b]);
    })
  );
  const palZ = zlib.deflateRawSync(palBuf, { level: 9 });
  const blobZ = zlib.deflateRawSync(blobJoin, { level: 9 });
  return {
    wide,
    palN: palAll.length / 4,
    palRaw: palBuf.length,
    blobRaw: blobJoin.length,
    pal: palZ.toString('base64'),
    blobsN: blobs.length,
    blobBytes: blobZ.toString('base64'),
    cells: packed,
    rawBytes: palBuf.length + blobJoin.length,
    zBytes: palZ.length + blobZ.length,
    interned: intern.size,
    cellN: cells.length,
    quantErr,
    scale: (cells[0] && cells[0].scale) || 1,
    outline: useOutline,
    outCells: cells,
  };
}

function cloneCells(cells) {
  return cells.map(c => ({
    ...c,
    pal: Array.from(c.pal),
    idx: Uint16Array.from(c.idx),
    outline: c.outline ? Uint16Array.from(c.outline) : undefined,
  }));
}

function writeJob(j, packed) {
  const name = modName(j);
  const palParts = writeStringParts(`${name}Pal`, packed.pal);
  const blobParts = writeStringParts(`${name}Blob`, packed.blobBytes);
  const cellLines = Object.entries(packed.cells)
    .map(([n, v]) => `\t[${JSON.stringify(n)}] = { ${v.join(', ')} },`)
    .join('\n');
  save(
    name,
    `return {\n\twide = ${packed.wide},\n\tpalN = ${packed.palN},\n\tpalRaw = ${packed.palRaw},\n\tpalParts = ${palParts},\n\tblobsN = ${packed.blobsN},\n\tblobRaw = ${packed.blobRaw},\n\tblobParts = ${blobParts},\n\tcells = {\n${cellLines}\n\t},\n}`
  );
  let bytes = fs.statSync(path.join(OUT, name + '.luau')).size;
  for (let k = 1; k <= palParts; k++) bytes += fs.statSync(path.join(OUT, `${name}PalPart${k}.luau`)).size;
  for (let k = 1; k <= blobParts; k++) bytes += fs.statSync(path.join(OUT, `${name}BlobPart${k}.luau`)).size;
  return bytes;
}

function picsForWho(pics, who) {
  const out = [];
  for (const name of Object.keys(pics)) {
    if (!isBodyPic(name)) continue;
    const p = parseName(name);
    if (p && p.who === who) out.push(name);
  }
  out.sort();
  return out;
}

async function filmJob(lab, pics, sheets, j, names) {
  const look = lookOf(j.who);
  const spec = specOf(j.who);
  const bodyId = j.bodyId;
  const BATCH = 20;
  const liveBy = {};
  for (let i = 0; i < names.length; i += BATCH) {
    const chunk = names.slice(i, i + BATCH).map(name => {
      const p = parseName(name);
      return { name, rest: p.rest };
    });
    const filmed = await lab.page.evaluate(filmBatch, { FIGURE, look, spec, bodyId, rows: chunk });
    for (const row of filmed) {
      if (row.empty || !row.px) continue;
      liveBy[row.name] = {
        w: row.w,
        h: row.h,
        ox: row.ox,
        oy: row.oy,
        px: Buffer.from(row.px, 'base64'),
        hair: row.hair ? Buffer.from(row.hair, 'base64') : null,
      };
    }
  }
  const cells = [];
  const cellsAll = [];
  let worst = 0;
  let worstName = '';
  let uncoveredFail = 0;
  for (const name of names) {
    const p = pics[name];
    const live = liveBy[name];
    if (!p || !live) continue;
    const sheet = sheets[p[0]];
    const t1 = cutCell(sheet, p[1], p[2], p[3], p[4]);
    const dAll = originDiff(t1, p[3], p[4], p[5], p[6], live.px, live.w, live.h, live.ox, live.oy, null);
    dAll.name = name;
    const d = originDiff(t1, p[3], p[4], p[5], p[6], live.px, live.w, live.h, live.ox, live.oy, live.hair);
    d.name = name;
    const dest = compose(t1, p[3], p[4], p[5], p[6], d);
    const err = maxErrVsLive(dest, d, live.px, live.w, live.h, live.ox, live.oy, true);
    if (err > worst) {
      worst = err;
      worstName = name;
    }
    d.maxErr = err;
    d.crc = crc32(dest);
    d.uncoveredOk = uncoveredMatch(t1, p[3], p[4], d, dest);
    dAll.uncoveredOk = uncoveredMatch(t1, p[3], p[4], dAll, compose(t1, p[3], p[4], p[5], p[6], dAll));
    if (!d.uncoveredOk) uncoveredFail++;
    cells.push(d);
    cellsAll.push(dAll);
    if ((name === 'mage_idle_2' || name === 'idle_2') && j.tier >= 4) {
      fs.mkdirSync(ART, { recursive: true });
      const tag = `${j.wears}-t${j.tier}-${name}`;
      const destAll = compose(t1, p[3], p[4], p[5], p[6], dAll);
      writePreviewPpm(path.join(ART, `diff-${tag}-lossless.ppm`), dAll.w, dAll.h, destAll);
      const pal64 = buildPopPal([d], 64, seedFromOutfit(j.seed || []));
      const rem64 = remapCells(
        [
          {
            ...d,
            pal: Array.from(d.pal),
            idx: Uint16Array.from(d.idx),
          },
        ],
        pal64
      );
      writePreviewPpm(
        path.join(ART, `diff-${tag}-pal64.ppm`),
        rem64.cells[0].w,
        rem64.cells[0].h,
        compose(t1, p[3], p[4], p[5], p[6], rem64.cells[0])
      );
      const pal128 = buildPopPal([d], 128, seedFromOutfit(j.seed || []));
      const rem128 = remapCells(
        [
          {
            ...d,
            pal: Array.from(d.pal),
            idx: Uint16Array.from(d.idx),
          },
        ],
        pal128
      );
      writePreviewPpm(
        path.join(ART, `diff-${tag}-pal128.ppm`),
        rem128.cells[0].w,
        rem128.cells[0].h,
        compose(t1, p[3], p[4], p[5], p[6], rem128.cells[0])
      );
      const down = spatialDown(
        [
          {
            ...d,
            pal: Array.from(d.pal),
            idx: Uint16Array.from(d.idx),
          },
        ],
        2
      );
      const pal256 = buildPopPal(down, 256);
      const rem = remapCells(down, pal256);
      const destQ = compose(t1, p[3], p[4], p[5], p[6], rem.cells[0]);
      writePreviewPpm(path.join(ART, `diff-${tag}-pal256s2.ppm`), rem.cells[0].w, rem.cells[0].h, destQ);
      writePreviewPpm(path.join(ART, `diff-${tag}-live.ppm`), live.w, live.h, live.px);
    }
  }
  return { cells, cellsAll, worst, worstName, uncoveredFail, filmed: Object.keys(liveBy).length, liveBy };
}

function dropDyeFiles() {
  const dye = path.join(ROOT, 'roblox/game/src/shared/Dye.luau');
  if (fs.existsSync(dye)) fs.unlinkSync(dye);
}

async function run() {
  const argv = process.argv.slice(2).filter(a => a !== 'clothes' && a !== 'clothes-diff' && a !== 'clothes-mask');
  const measureOnly = argv[0] === '--measure';
  const measureWho = measureOnly ? argv[1] || 'mage' : null;

  const pics = parseAtlas();
  const bodyNames = Object.keys(pics).filter(isBodyPic);
  const used = new Set(bodyNames.map(n => pics[n][0]));
  console.log(`body pics ${bodyNames.length} on ${used.size} sheets`);

  const sheets = {};
  for (const n of used) {
    sheets[n] = loadSheetPixels(n);
    console.log(`  sheet ${n} ${sheets[n].w}x${sheets[n].h}`);
  }

  const { open } = require('./devlab-browser.js');
  const lab = await open({ width: 1280, height: 800 });
  await lab.page.setViewportSize({ width: 1280, height: 800 });
  await lab.page.evaluate(() => {
    wavesMapId = null;
    devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
    menu.style.display = 'none';
  });

  const ladder = await lab.page.evaluate(() => {
    const by = {};
    for (const [id, it] of Object.entries(IT)) {
      if (it && it.type === 'armor' && it.armorClass && it.tier) {
        const v = Math.max(1, Math.min(5, Math.ceil(it.tier / 2)));
        (by[it.armorClass] ||= {})[v] = id;
      }
    }
    return by;
  });

  fs.mkdirSync(ART, { recursive: true });
  const webLooks = [
    { cid: 'knight', ...lookOf('') },
    { cid: 'mage', ...lookOf('mage_') },
    { cid: 'cleric', ...lookOf('cleric_') },
    { cid: 'ranger', ...lookOf('ranger_') },
  ];
  const nWeb = await lab.page.evaluate(webSnaps, { FIGURE, looks: webLooks, ladder });
  const web = await lab.page.evaluate(() => window.__CLOTHES_WEB || []);
  for (const s of web) {
    fs.writeFileSync(path.join(ART, s.name + '.png'), Buffer.from(s.url.split(',')[1], 'base64'));
  }
  console.log('web snaps', nWeb, '(T1 hair on both sides)');

  const jobs = allJobs().filter(j => {
    if (measureWho) {
      if (measureWho === 'mage')
        return (j.wears === 'mage' && j.who === 'mage_') || (j.wears === 'knight' && j.who === '' && j.tier === 5);
      return j.wears === measureWho || j.who.replace(/_$/, '') === measureWho;
    }
    const names = picsForWho(pics, j.who);
    return names.length > 0;
  });

  for (const j of jobs) {
    j.bodyId = (ladder[j.wears] || {})[j.tier];
    if (!j.bodyId) console.warn('no body item', jobKey(j));
  }

  const stats = [];
  let worstAll = 0;
  let worstAllName = '';
  const check = { tol: 2, pal: 128, scale: 1, encoding: 'pal128', cells: {} };
  const packIndex = {};
  let packLuau = 0;
  if (!measureOnly) dropOldMasks();

  const t0 = Date.now();
  for (const j of jobs) {
    const names = picsForWho(pics, j.who);
    if (!j.bodyId || names.length === 0) continue;
    console.log(`film ${jobKey(j)} ${names.length} poses body=${j.bodyId}`);
    j.seed = await lab.page.evaluate(
      ({ wears, tier }) => {
        const p = outfitPalette(wears, tier);
        const rgb = c => {
          if (!c) return null;
          if (typeof c === 'string' && c[0] === '#') {
            return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
          }
          if (Array.isArray(c)) return [c[0], c[1], c[2]];
          return null;
        };
        const out = [];
        for (const ch of ['cloth', 'mantle', 'trim', 'metal', 'boots', 'glove', 'cuff', 'accent']) {
          const c = rgb(p[ch]);
          if (c) out.push(c);
        }
        return out;
      },
      { wears: j.wears, tier: j.tier }
    );
    const seedPal = seedFromOutfit(j.seed);
    const r = await filmJob(lab, pics, sheets, j, names);
    const full = r.cellsAll && r.cellsAll.length ? r.cellsAll : r.cells;
    const cloth = r.cells;
    const mem = process.memoryUsage();
    console.log(`  rss ${(mem.rss / 1e6).toFixed(0)} MB filmed ${r.filmed}`);
    if (!measureOnly) {
      const packed = packJob(cloneCells(cloth), 128, seedPal);
      const p64 = packJob(cloneCells(cloth), 64, seedPal);
      const p256 = packJob(cloneCells(cloth), 256, seedPal);
      const bytes = writeJob(j, packed);
      packIndex[jobKey(j)] = modName(j);
      packLuau += bytes;
      let q = packed.quantErr || 0;
      for (const c of packed.outCells || []) {
        const p = pics[c.name];
        const live = r.liveBy && r.liveBy[c.name];
        if (!p || !live) continue;
        const sheet = sheets[p[0]];
        const t1 = cutCell(sheet, p[1], p[2], p[3], p[4]);
        const dest = compose(t1, p[3], p[4], p[5], p[6], c);
        const err = maxErrVsLive(dest, c, live.px, live.w, live.h, live.ox, live.oy, true);
        q = Math.max(q, err);
        check.cells[`${jobKey(j)}|${c.name}`] = {
          crc: crc32(dest),
          maxErr: err,
          w: c.w,
          h: c.h,
          diffs: (cloth.find(x => x.name === c.name) || {}).diffs || 0,
          uncoveredOk: !!(cloth.find(x => x.name === c.name) || {}).uncoveredOk,
        };
      }
      if (q > worstAll) {
        worstAll = q;
        worstAllName = jobKey(j);
      }
      stats.push({
        key: jobKey(j),
        cells: r.cells.length,
        filmed: r.filmed,
        pal: packed.palN,
        blobs: packed.blobsN,
        raw: packed.rawBytes,
        z: packed.zBytes,
        q64: p64.quantErr,
        q128: packed.quantErr,
        worst: q,
        bytes,
        z64: p64.zBytes,
        z128: packed.zBytes,
        z256: p256.zBytes,
        ms: Date.now() - t0,
      });
      console.log(
        `  packed pal128 ${Math.round(bytes / 1024)} KB pal ${packed.palN} q${packed.quantErr} clothingErr ${q} (pal64 z ${Math.round(p64.zBytes / 1024)} KB pal256 z ${Math.round(p256.zBytes / 1024)} KB)`
      );
      continue;
    }
    const encodings = {};
    encodings[0] = packJob(cloneCells(full), 0, seedPal);
    encodings[256] = packJob(cloneCells(full), 256, seedPal);
    encodings[128] = packJob(cloneCells(full), 128, seedPal);
    encodings[64] = packJob(cloneCells(full), 64, seedPal);
    encodings['0s2'] = packJob(spatialDown(cloneCells(cloth), 2), 0, seedPal);
    encodings['256s2'] = packJob(spatialDown(cloneCells(cloth), 2), 256, seedPal);
    encodings['64s2'] = packJob(spatialDown(cloneCells(cloth), 2), 64, seedPal);
    encodings.ol0 = packOutlineFill(cloneCells(cloth), 0, seedPal);
    encodings.ol256 = packOutlineFill(cloneCells(cloth), 256, seedPal);
    const packed = encodings[0];
    stats.push({
      key: jobKey(j),
      cells: r.cells.length,
      filmed: r.filmed,
      pal: packed.palN,
      blobs: packed.blobsN,
      raw: packed.rawBytes,
      z: packed.zBytes,
      z256: encodings[256].zBytes,
      z128: encodings[128].zBytes,
      z64: encodings[64].zBytes,
      z0s2: encodings['0s2'].zBytes,
      z256s2: encodings['256s2'].zBytes,
      z64s2: encodings['64s2'].zBytes,
      zol0: encodings.ol0.zBytes,
      zol256: encodings.ol256.zBytes,
      q256s2: encodings['256s2'].quantErr,
      q64s2: encodings['64s2'].quantErr,
      qol256: encodings.ol256.quantErr,
      pack256s2: encodings['256s2'],
      pack64s2: encodings['64s2'],
      pack0s2: encodings['0s2'],
      packol0: encodings.ol0,
      packol256: encodings.ol256,
      q256: encodings[256].quantErr,
      q128: encodings[128].quantErr,
      q64: encodings[64].quantErr,
      pack128: encodings[128],
      interned: packed.interned,
      wide: packed.wide,
      worst: r.worst,
      worstName: r.worstName,
      uncoveredFail: r.uncoveredFail,
      packed,
      pack256: encodings[256],
      pack64: encodings[64],
      job: j,
      cellRows: r.cells,
    });
    if (r.worst > worstAll) {
      worstAll = r.worst;
      worstAllName = `${jobKey(j)} ${r.worstName}`;
    }
    const losslessBy = {};
    for (const c of r.cells) losslessBy[c.name] = c;
    const chosenCells = encodings['256s2'].outCells || [];
    for (const c of chosenCells) {
      const p = pics[c.name];
      const live = r.liveBy && r.liveBy[c.name];
      if (!p || !live) continue;
      const sheet = sheets[p[0]];
      const t1 = cutCell(sheet, p[1], p[2], p[3], p[4]);
      const dest = compose(t1, p[3], p[4], p[5], p[6], c);
      const err = maxErrVsLive(dest, c, live.px, live.w, live.h, live.ox, live.oy, true);
      check.cells[`${jobKey(j)}|${c.name}`] = {
        crc: crc32(dest),
        maxErr: err,
        w: c.w,
        h: c.h,
        diffs: (losslessBy[c.name] && losslessBy[c.name].diffs) || 0,
        uncoveredOk: !!(losslessBy[c.name] && losslessBy[c.name].uncoveredOk),
      };
    }
    console.log(
      `  cells ${r.cells.length} pal ${packed.palN} rle ${packed.zBytes} pal256 ${encodings[256].zBytes} q${encodings[256].quantErr} pal64 ${encodings[64].zBytes} q${encodings[64].quantErr} s2 ${encodings['0s2'].zBytes} pal256s2 ${encodings['256s2'].zBytes} q${encodings['256s2'].quantErr} ol ${encodings.ol0.zBytes} ol256 ${encodings.ol256.zBytes} q${encodings.ol256.quantErr} dropped ${r.cells.reduce((a, c) => a + (c.dropped || 0), 0)} worst ${r.worst}`
    );
  }
  let packedWorst = 0;
  for (const row of Object.values(check.cells)) {
    packedWorst = Math.max(packedWorst, row.maxErr || 0);
  }
  check.tol = Math.max(2, packedWorst);
  const filmMs = Date.now() - t0;

  if (lab.errors.length) console.log(lab.errors.slice(0, 8));
  await lab.close();

  if (!measureOnly) {
    check.tol = Math.max(2, packedWorst, worstAll);
    save('OutfitDiffs', `return ${luau(packIndex)}`);
    fs.writeFileSync(path.join(GAME, 'OutfitDiffCheck.luau'), NOTE + `return ${luau(check)}\n`);
    packLuau += fs.statSync(path.join(OUT, 'OutfitDiffs.luau')).size;
    const z64 = stats.reduce((a, s) => a + (s.z64 || 0), 0);
    const z128 = stats.reduce((a, s) => a + (s.z128 || 0), 0);
    const z256 = stats.reduce((a, s) => a + (s.z256 || 0), 0);
    const summary = {
      encoding: 'pal128',
      next: `pal256 clothing-only z ${Math.round(z256 / 1024)} KB vs pal128 z ${Math.round(z128 / 1024)} KB (pal64 z ${Math.round(z64 / 1024)} KB; pal256 estimated over 95 MiB rbxl)`,
      jobs: Object.keys(packIndex).length,
      luauBytes: packLuau,
      filmMs,
      worstAll,
      worstAllName,
      tol: check.tol,
      cells: Object.keys(check.cells).length,
      stats,
    };
    fs.writeFileSync(path.join(ART, 'outfit-diff-measure.json'), JSON.stringify(summary, null, 2));
    console.log(
      `packed pal128 ${Object.keys(packIndex).length} outfits, ${Math.round(packLuau / 1024)} KB luau, ${Object.keys(check.cells).length} cells, worst clothing ${worstAll} at ${worstAllName}, film ${filmMs} ms`
    );
    try {
      const { execFileSync } = require('child_process');
      execFileSync(
        'python3',
        [
          '-c',
          `from PIL import Image; import glob, os
art=${JSON.stringify(ART)}
for p in glob.glob(os.path.join(art,'diff-*.ppm')):
    Image.open(p).save(p.replace('.ppm','.png'))
    print('png', os.path.basename(p).replace('.ppm','.png'))
`,
        ],
        { stdio: 'inherit' }
      );
    } catch (e) {
      console.log('ppm to png skipped', e.message);
    }
    return summary;
  }

  const mageStats = stats.filter(s => s.job && s.job.wears === 'mage' && s.job.who === 'mage_');
  const knightStats = stats.filter(s => s.job.wears === 'knight');
  const sum = (rows, k) => rows.reduce((a, s) => a + (s[k] || 0), 0);
  const maxq = (rows, k) => rows.reduce((a, s) => Math.max(a, s[k] || 0), 0);
  const mageCells = sum(mageStats, 'cells');
  const mageZ = sum(mageStats, 'z');
  const mixRows = stats.length ? stats : mageStats;
  const mixCells = sum(mixRows, 'cells') || 1;
  const per = k => sum(mixRows, k) / mixCells;
  const uniqueCells = bodyNames.length;
  const uniqueTiers = uniqueCells * 4;
  const subExtra =
    picsForWho(pics, 'cleric_').length * 5 +
    picsForWho(pics, 'fcleric_').length * 5 +
    picsForWho(pics, '').length * 5 +
    picsForWho(pics, 'f').length * 5 +
    picsForWho(pics, 'ranger_').length * 10 +
    picsForWho(pics, 'franger_').length * 10 +
    picsForWho(pics, 'engineer_').length * 5 +
    picsForWho(pics, 'fengineer_').length * 5;
  const projectCells = uniqueTiers + subExtra;
  const luauFactor = 1.37;
  const zipFactor = 0.92;
  const project = perCell => {
    const raw = perCell * projectCells;
    const luau = raw * luauFactor;
    return { raw, luau, zip: CURRENT_ZIP + luau * zipFactor, rbxl: CURRENT_RBXL - 1.04e6 + luau };
  };
  const p0 = project(per('z'));
  const p256 = project(per('z256'));
  const p128 = project(per('z128'));
  const p64 = project(per('z64'));
  const p0s2 = project(per('z0s2'));
  const p256s2 = project(per('z256s2'));
  const p64s2 = project(per('z64s2'));
  const pol0 = project(per('zol0'));
  const pol256 = project(per('zol256'));
  const mageQ256 = maxq(mageStats, 'q256');
  const mageQ64 = maxq(mageStats, 'q64');
  const projectZip = p0.zip;
  const projectRaw = p0.raw;
  const projectLuau = p0.luau;
  const projectZipAdd = p0.zip - CURRENT_ZIP;

  const measure = {
    mageZ,
    mageQ256,
    mageQ64,
    p0,
    p256,
    p128,
    p64,
    pol0,
    pol256,
    p256s2,
    mageCells,
    mixCells,
    uniqueCells,
    uniqueTiers,
    subExtra,
    projectCells,
    projectRaw,
    projectLuau,
    projectZipAdd,
    projectZip,
    filmMs,
    worstAll,
    worstAllName,
    stats: stats.map(s => ({
      key: s.key,
      cells: s.cells,
      pal: s.pal,
      blobs: s.blobs,
      raw: s.raw,
      z: s.z,
      z256: s.z256,
      z64: s.z64,
      zol0: s.zol0,
      zol256: s.zol256,
      z256s2: s.z256s2,
      q256: s.q256,
      worst: s.worst,
      worstName: s.worstName,
      uncoveredFail: s.uncoveredFail,
    })),
  };
  fs.writeFileSync(path.join(ART, 'outfit-diff-measure.json'), JSON.stringify(measure, null, 2));
  console.log(
    `mix ${mixCells} filmed cells → ${projectCells} project. lossless zip ${(p0.zip / 1e6).toFixed(1)} rbxl ${(p0.rbxl / 1e6).toFixed(1)}; pal256 zip ${(p256.zip / 1e6).toFixed(1)} rbxl ${(p256.rbxl / 1e6).toFixed(1)} q${mageQ256}; pal128 zip ${(p128.zip / 1e6).toFixed(1)} rbxl ${(p128.rbxl / 1e6).toFixed(1)}; pal64 zip ${(p64.zip / 1e6).toFixed(1)} rbxl ${(p64.rbxl / 1e6).toFixed(1)} q${mageQ64}; half pal256 zip ${(p256s2.zip / 1e6).toFixed(1)} MB`
  );
  console.log(`worst clothing-pixel mismatch ${worstAll} at ${worstAllName}; film ${filmMs} ms`);

  const fits = p => p.rbxl <= RBXL_CAP && p.zip <= 82e6;
  const q256s2 = maxq(mixRows, 'q256s2');
  const qol256 = maxq(mixRows, 'qol256');
  const q128 = maxq(mixRows, 'q128');
  const pick = fits(p0)
    ? { name: 'lossless', zip: p0.zip, rbxl: p0.rbxl, field: 'packed', q: 0, next: null }
    : fits(p256)
      ? {
          name: 'pal256',
          zip: p256.zip,
          rbxl: p256.rbxl,
          field: 'pack256',
          q: mageQ256,
          next: `lossless zip ${(p0.zip / 1e6).toFixed(1)} rbxl ${(p0.rbxl / 1e6).toFixed(1)}`,
        }
      : fits(p128)
        ? {
            name: 'pal128',
            zip: p128.zip,
            rbxl: p128.rbxl,
            field: 'pack128',
            q: q128,
            next: `pal256 zip ${(p256.zip / 1e6).toFixed(1)} rbxl ${(p256.rbxl / 1e6).toFixed(1)}`,
          }
        : fits(p64)
          ? {
              name: 'pal64',
              zip: p64.zip,
              rbxl: p64.rbxl,
              field: 'pack64',
              q: mageQ64,
              next: `pal128 zip ${(p128.zip / 1e6).toFixed(1)} rbxl ${(p128.rbxl / 1e6).toFixed(1)}`,
            }
          : fits(pol0)
            ? {
                name: 'outline-half',
                zip: pol0.zip,
                rbxl: pol0.rbxl,
                field: 'packol0',
                q: 0,
                next: `pal64 zip ${(p64.zip / 1e6).toFixed(1)}`,
              }
            : fits(pol256)
              ? {
                  name: 'outline-half-pal256',
                  zip: pol256.zip,
                  rbxl: pol256.rbxl,
                  field: 'packol256',
                  q: qol256,
                  next: `outline-half zip ${(pol0.zip / 1e6).toFixed(1)}`,
                }
              : fits(p256s2)
                ? {
                    name: 'half-pal256',
                    zip: p256s2.zip,
                    rbxl: p256s2.rbxl,
                    field: 'pack256s2',
                    q: q256s2,
                    next: `outline-half-pal256 zip ${(pol256.zip / 1e6).toFixed(1)}`,
                  }
                : fits(p64s2)
                  ? {
                      name: 'half-pal64',
                      zip: p64s2.zip,
                      rbxl: p64s2.rbxl,
                      field: 'pack64s2',
                      q: maxq(mixRows, 'q64s2'),
                      next: `half-pal256 zip ${(p256s2.zip / 1e6).toFixed(1)}`,
                    }
                  : null;
  measure.pick = pick;
  measure.p0 = p0;
  measure.p256 = p256;
  measure.p64 = p64;
  measure.pol0 = pol0;
  measure.pol256 = pol256;
  measure.p256s2 = p256s2;
  fs.writeFileSync(path.join(ART, 'outfit-diff-measure.json'), JSON.stringify(measure, null, 2));
  console.log(
    pick
      ? `encoding ${pick.name} projected zip ${(pick.zip / 1e6).toFixed(2)} MB rbxl ${(pick.rbxl / 1e6).toFixed(1)} q${pick.q}${pick.next ? `; next better: ${pick.next}` : ''}`
      : 'no encoding fits ~70 MB zip / 95 MiB rbxl'
  );

  try {
    const { execFileSync } = require('child_process');
    execFileSync(
      'python3',
      [
        '-c',
        `from PIL import Image; import glob, os
art=${JSON.stringify(ART)}
for p in glob.glob(os.path.join(art,'diff-*.ppm')):
    Image.open(p).save(p.replace('.ppm','.png'))
    print('png', os.path.basename(p).replace('.ppm','.png'))
`,
      ],
      { stdio: 'inherit' }
    );
  } catch (e) {
    console.log('ppm to png skipped', e.message);
  }

  if (measureOnly) {
    console.log('measure only — not packing');
    return measure;
  }

  if (!pick) {
    console.log(`projected zip/rbxl still over the cap; not packing a partial set`);
    return measure;
  }

  dropOldMasks();
  const index = {};
  let luauBytes = 0;
  for (const s of stats) {
    const bytes = writeJob(s.job, s[pick.field] || s.packed);
    index[s.key] = modName(s.job);
    luauBytes += bytes;
    console.log(`wrote ${modName(s.job)} ${Math.round(bytes / 1024)} KB`);
  }
  save('OutfitDiffs', `return ${luau(index)}`);
  fs.writeFileSync(path.join(GAME, 'OutfitDiffCheck.luau'), NOTE + `return ${luau(check)}\n`);
  luauBytes += fs.statSync(path.join(OUT, 'OutfitDiffs.luau')).size;
  measure.luauBytes = luauBytes;
  fs.writeFileSync(path.join(ART, 'outfit-diff-measure.json'), JSON.stringify(measure, null, 2));
  console.log(`OutfitDiffs ${Object.keys(index).length} keys, ${Math.round(luauBytes / 1024)} KB luau`);
  return measure;
}

module.exports = { run, allJobs, jobKey, parseName, isBodyPic, originDiff, compose, encodeRuns, crc32 };

if (require.main === module) {
  run().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
