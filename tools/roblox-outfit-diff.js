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
 * 2026-12-29 measure (mage all poses, knight T2–T5 filmed; project 16 620 cells):
 *   lossless RLE: mage 4.92 MB z, zip ~135 MB, maxErr 0 vs web
 *   pal256: zip ~93 MB, popularity q 113 (mage) / 217 (knight)
 *   pal64: zip ~79 MB, q 128 / 217
 *   half-res lossless: zip ~78 MB
 *   half-res pal256: mage-only project 60.5 MB; knight 1.7× denser → ~64 MB mix
 *   dense concat deflate: larger than interned RLE
 * Do not pack a partial class set. Re-run without --measure only if an encoding
 * fits ~60 MB zip with a small pixel tolerance.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { decodeDeflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data');
const ART = '/opt/cursor/artifacts';
const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";
const PART = 160000;
const FIGURE = 2;
const ZIP_CAP = 60 * 1000 * 1000;
const CURRENT_ZIP = 45.17 * 1000 * 1000;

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
    if (name.startsWith(p)) return { who: p, rest: name.slice(p.length), fem: p.charAt(0) === 'f' && p !== 'carpenter_' };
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

function originDiff(t1px, t1w, t1h, t1ox, t1oy, livePx, liveW, liveH, liveOx, liveOy) {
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
  let uncoveredOk = true;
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
  return { w, h, ox, oy, padL, padT, pal, idx, diffs, uncoveredOk };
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
  const map = idx;
  const mapN = sw * sh;
  if (s <= 1 && map.length === w * h) {
    for (let p = 0; p < idx.length; p++) {
      const pi = idx[p];
      if (!pi) continue;
      const o = (pi - 1) * 4;
      dest[p * 4] = pal[o];
      dest[p * 4 + 1] = pal[o + 1];
      dest[p * 4 + 2] = pal[o + 2];
      dest[p * 4 + 3] = pal[o + 3];
    }
    return dest;
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const mi = (Math.floor(j / s) * sw + Math.floor(i / s)) | 0;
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

function maxErrVsLive(dest, cell, livePx, liveW, liveH, liveOx, liveOy) {
  const { w, h, ox, oy } = cell;
  let max = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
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
      if (dest[di] !== t1px[si] || dest[di + 1] !== t1px[si + 1] || dest[di + 2] !== t1px[si + 2] || dest[di + 3] !== t1px[si + 3])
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
    const d = +(row.rest.match(/_(\d+)$/) || [, 0])[1];
    const face = (d * Math.PI) / 4;
    applyRest(me0, row.rest, face);
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    let canvas;
    try {
      canvas = snapUntrimmed(() => {
        if (me0.sliding) {
          const fillRect = ctx.fillRect;
          ctx.fillRect = (x, y, w, h) => {
            if (w === 28 && h === 4) return;
            return fillRect.call(ctx, x, y, w, h);
          };
        }
        drawEnt(me0);
      });
    } catch (e) {
      if (!String(e.message || e).includes('nothing drawn')) throw e;
      out.push({ name: row.name, empty: true });
      time = savedTime;
      continue;
    }
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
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
    out.push({
      name: row.name,
      w: cw,
      h: ch,
      ox: originX - x0,
      oy: originY - y0,
      px: text64(cut),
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
    if (/^Mask\d/.test(f) || f === 'ClothesMask.luau' || /^Diff_/.test(f) || f === 'OutfitDiffs.luau' || f === 'OutfitDiffCheck.luau')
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

function buildPopPal(cells, maxN) {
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
  const ranked = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const pal = [];
  const n = Math.min(maxN, ranked.length);
  for (let i = 0; i < n; i++) {
    const [r, g, b, a] = ranked[i][0].split(',').map(Number);
    pal.push(r, g, b, a);
  }
  return pal;
}

function remapCells(cells, palAll) {
  const cache = new Map();
  const out = [];
  let maxErr = 0;
  for (const c of cells) {
    const mapped = new Uint16Array(c.idx.length);
    for (let i = 0; i < c.idx.length; i++) {
      const pi = c.idx[i];
      if (!pi) continue;
      const o = (pi - 1) * 4;
      const key = `${c.pal[o]},${c.pal[o + 1]},${c.pal[o + 2]},${c.pal[o + 3]}`;
      let gi = cache.get(key);
      if (gi === undefined) {
        gi = nearestPal(palAll, c.pal[o], c.pal[o + 1], c.pal[o + 2], c.pal[o + 3]);
        cache.set(key, gi);
        const po = (gi - 1) * 4;
        maxErr = Math.max(
          maxErr,
          Math.abs(c.pal[o] - palAll[po]),
          Math.abs(c.pal[o + 1] - palAll[po + 1]),
          Math.abs(c.pal[o + 2] - palAll[po + 2]),
          Math.abs(c.pal[o + 3] - palAll[po + 3])
        );
      }
      mapped[i] = gi;
    }
    out.push({ ...c, pal: palAll, idx: mapped });
  }
  return { cells: out, quantErr: maxErr };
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
    return { ...c, idx, sw, sh, scale: s };
  });
}

function packJob(cells, maxPal) {
  let palAll = [];
  const palMap = new Map();
  let quantErr = 0;
  if (maxPal && maxPal > 0) {
    palAll = buildPopPal(cells, maxPal);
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
      c.pal = palAll;
    }
  }
  const intern = new Map();
  const blobs = [];
  const packed = {};
  const wide = palAll.length / 4 > 255;
  const denseParts = [];
  for (const c of cells) {
    const blob = encodeRuns(c.idx, wide);
    const hash = blob.toString('base64');
    let bi = intern.get(hash);
    if (bi === undefined) {
      intern.set(hash, (bi = blobs.length + 1));
      blobs.push(blob);
    }
    packed[c.name] = [c.padL, c.padT, c.w, c.h, c.ox, c.oy, bi, c.scale || 1];
    const dense = Buffer.alloc(c.w * c.h * (wide ? 2 : 1));
    if (wide) {
      for (let i = 0; i < c.idx.length; i++) dense.writeUInt16LE(c.idx[i], i * 2);
    } else {
      for (let i = 0; i < c.idx.length; i++) dense[i] = c.idx[i];
    }
    const head = Buffer.alloc(4);
    head.writeUInt32LE(dense.length, 0);
    denseParts.push(head, dense);
  }
  const palBuf = Buffer.from(palAll);
  const blobJoin = Buffer.concat(
    blobs.map(b => {
      const head = Buffer.alloc(4);
      head.writeUInt32LE(b.length, 0);
      return Buffer.concat([head, b]);
    })
  );
  const denseJoin = Buffer.concat(denseParts);
  const palZ = zlib.deflateRawSync(palBuf, { level: 9 });
  const blobZ = zlib.deflateRawSync(blobJoin, { level: 9 });
  const denseZ = zlib.deflateRawSync(denseJoin, { level: 9 });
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
    rleZ: palZ.length + blobZ.length,
    denseZ: palZ.length + denseZ.length,
    interned: intern.size,
    cellN: cells.length,
    quantErr,
    scale: (cells[0] && cells[0].scale) || 1,
    outCells: cells,
  };
}

function cloneCells(cells) {
  return cells.map(c => ({
    ...c,
    pal: Array.from(c.pal),
    idx: Uint16Array.from(c.idx),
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
      };
    }
  }
  const cells = [];
  let worst = 0;
  let worstName = '';
  let uncoveredFail = 0;
  for (const name of names) {
    const p = pics[name];
    const live = liveBy[name];
    if (!p || !live) continue;
    const sheet = sheets[p[0]];
    const t1 = cutCell(sheet, p[1], p[2], p[3], p[4]);
    const d = originDiff(t1, p[3], p[4], p[5], p[6], live.px, live.w, live.h, live.ox, live.oy);
    d.name = name;
    const dest = compose(t1, p[3], p[4], p[5], p[6], d);
    const err = maxErrVsLive(dest, d, live.px, live.w, live.h, live.ox, live.oy);
    if (err > worst) {
      worst = err;
      worstName = name;
    }
    d.maxErr = err;
    d.crc = crc32(dest);
    d.uncoveredOk = uncoveredMatch(t1, p[3], p[4], d, dest);
    if (!d.uncoveredOk) uncoveredFail++;
    cells.push(d);
    if ((name === 'mage_idle_2' || name === 'idle_2') && j.tier >= 4) {
      fs.mkdirSync(ART, { recursive: true });
      const tag = `${j.wears}-t${j.tier}-${name}`;
      writePreviewPpm(path.join(ART, `diff-${tag}-lossless.ppm`), d.w, d.h, dest);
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
  return { cells, worst, worstName, uncoveredFail, filmed: Object.keys(liveBy).length, liveBy };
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
      if (measureWho === 'mage') return j.wears === 'mage' && j.who === 'mage_';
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
  const check = { tol: 2, pal: 256, scale: 2, cells: {} };

  const t0 = Date.now();
  for (const j of jobs) {
    const names = picsForWho(pics, j.who);
    if (!j.bodyId || names.length === 0) continue;
    console.log(`film ${jobKey(j)} ${names.length} poses body=${j.bodyId}`);
    const r = await filmJob(lab, pics, sheets, j, names);
    const encodings = {};
    for (const palN of [0, 256, 64]) {
      encodings[palN] = packJob(cloneCells(r.cells), palN);
      encodings[palN + 's2'] = packJob(spatialDown(cloneCells(r.cells), 2), palN);
    }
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
      z64: encodings[64].zBytes,
      z0s2: encodings['0s2'].zBytes,
      z256s2: encodings['256s2'].zBytes,
      z64s2: encodings['64s2'].zBytes,
      q256s2: encodings['256s2'].quantErr,
      q64s2: encodings['64s2'].quantErr,
      pack256s2: encodings['256s2'],
      pack64s2: encodings['64s2'],
      pack0s2: encodings['0s2'],
      d256: encodings[256].denseZ,
      d64: encodings[64].denseZ,
      d0: encodings[0].denseZ,
      q256: encodings[256].quantErr,
      q64: encodings[64].quantErr,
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
      const err = maxErrVsLive(dest, c, live.px, live.w, live.h, live.ox, live.oy);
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
      `  cells ${r.cells.length} pal ${packed.palN} rle ${packed.zBytes} pal256 ${encodings[256].zBytes} q${encodings[256].quantErr} pal64 ${encodings[64].zBytes} q${encodings[64].quantErr} s2 ${encodings['0s2'].zBytes} pal256s2 ${encodings['256s2'].zBytes} q${encodings['256s2'].quantErr} pal64s2 ${encodings['64s2'].zBytes} q${encodings['64s2'].quantErr} worst ${r.worst}`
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

  const mageStats = stats.filter(s => s.job.wears === 'mage' && s.job.who === 'mage_');
  const mageRaw = mageStats.reduce((a, s) => a + s.raw, 0);
  const mageZ = mageStats.reduce((a, s) => a + (s.z || s.raw), 0);
  const mageZ256 = mageStats.reduce((a, s) => a + (s.z256 || 0), 0);
  const mageZ64 = mageStats.reduce((a, s) => a + (s.z64 || 0), 0);
  const mageD0 = mageStats.reduce((a, s) => a + (s.d0 || 0), 0);
  const mageD256 = mageStats.reduce((a, s) => a + (s.d256 || 0), 0);
  const mageD64 = mageStats.reduce((a, s) => a + (s.d64 || 0), 0);
  const mageQ256 = mageStats.reduce((a, s) => Math.max(a, s.q256 || 0), 0);
  const mageQ64 = mageStats.reduce((a, s) => Math.max(a, s.q64 || 0), 0);
  const mageCells = mageStats.reduce((a, s) => a + s.cells, 0);
  const perCell = mageCells ? mageZ / mageCells : 0;
  const perCell256 = mageCells ? mageZ256 / mageCells : 0;
  const perCell64 = mageCells ? mageZ64 / mageCells : 0;
  const mageZ0s2 = mageStats.reduce((a, s) => a + (s.z0s2 || 0), 0);
  const mageZ256s2 = mageStats.reduce((a, s) => a + (s.z256s2 || 0), 0);
  const mageZ64s2 = mageStats.reduce((a, s) => a + (s.z64s2 || 0), 0);
  const perCell0s2 = mageCells ? mageZ0s2 / mageCells : 0;
  const perCell256s2 = mageCells ? mageZ256s2 / mageCells : 0;
  const perCell64s2 = mageCells ? mageZ64s2 / mageCells : 0;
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
  const projectRaw = perCell * projectCells;
  const luauFactor = 1.37; // base64 of already-deflated bytes
  const zipFactor = 0.92; // zip barely shrinks deflate+base64
  const project = per => {
    const raw = per * projectCells;
    const luau = raw * luauFactor;
    return { raw, luau, zip: CURRENT_ZIP + luau * zipFactor };
  };
  const projectLuau = projectRaw * luauFactor;
  const projectZipAdd = projectLuau * zipFactor;
  const projectZip = CURRENT_ZIP + projectZipAdd;
  const p256 = project(perCell256);
  const p64 = project(perCell64);
  const p0s2 = project(perCell0s2);
  const p256s2 = project(perCell256s2);
  const p64s2 = project(perCell64s2);

  const measure = {
    mageRaw,
    mageZ,
    mageZ256,
    mageZ64,
    mageD0,
    mageD256,
    mageD64,
    mageQ256,
    mageQ64,
    p256,
    p64,
    mageCells,
    perCell,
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
      worst: s.worst,
      worstName: s.worstName,
      uncoveredFail: s.uncoveredFail,
    })),
  };
  fs.writeFileSync(path.join(ART, 'outfit-diff-measure.json'), JSON.stringify(measure, null, 2));
  console.log(
    `mage ${mageCells} cells, lossless zip ${(projectZip / 1e6).toFixed(2)}; pal256 zip ${(p256.zip / 1e6).toFixed(2)} q${mageQ256}; pal64 zip ${(p64.zip / 1e6).toFixed(2)} q${mageQ64}; half lossless zip ${(p0s2.zip / 1e6).toFixed(2)}; half pal256 zip ${(p256s2.zip / 1e6).toFixed(2)}; half pal64 zip ${(p64s2.zip / 1e6).toFixed(2)} MB`
  );
  console.log(`worst pixel mismatch ${worstAll} at ${worstAllName}; film ${filmMs} ms`);

  const pick =
    projectZip <= ZIP_CAP + 2e6
      ? { name: 'lossless', zip: projectZip, field: 'packed', q: 0 }
      : p256.zip <= ZIP_CAP + 2e6
        ? { name: 'pal256', zip: p256.zip, field: 'pack256', q: mageQ256 }
        : p64.zip <= ZIP_CAP + 2e6
          ? { name: 'pal64', zip: p64.zip, field: 'pack64', q: mageQ64 }
          : p0s2.zip <= ZIP_CAP + 2e6
            ? { name: 'half-lossless', zip: p0s2.zip, field: 'pack0s2', q: 0 }
            : p256s2.zip <= ZIP_CAP + 2e6
              ? { name: 'half-pal256', zip: p256s2.zip, field: 'pack256s2', q: mageStats.reduce((a, s) => Math.max(a, s.q256s2 || 0), 0) }
              : p64s2.zip <= ZIP_CAP + 2e6
                ? { name: 'half-pal64', zip: p64s2.zip, field: 'pack64s2', q: mageStats.reduce((a, s) => Math.max(a, s.q64s2 || 0), 0) }
                : null;
  measure.pick = pick;
  fs.writeFileSync(path.join(ART, 'outfit-diff-measure.json'), JSON.stringify(measure, null, 2));
  console.log(pick ? `encoding ${pick.name} projected zip ${(pick.zip / 1e6).toFixed(2)} MB q${pick.q}` : 'no encoding fits ~60 MB');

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
    console.log(`projected zip still over ~60 MB after pal256/pal64; not packing a partial set`);
    return measure;
  }

  dropOldMasks();
  dropDyeFiles();
  const index = {};
  let luauBytes = 0;
  for (const s of stats) {
    const bytes = writeJob(s.job, s[pick.field] || s.packed);
    index[s.key] = modName(s.job);
    luauBytes += bytes;
    console.log(`wrote ${modName(s.job)} ${Math.round(bytes / 1024)} KB`);
  }
  save('OutfitDiffs', `return ${luau(index)}`);
  save('OutfitDiffCheck', `return ${luau(check)}`);
  luauBytes += fs.statSync(path.join(OUT, 'OutfitDiffs.luau')).size;
  luauBytes += fs.statSync(path.join(OUT, 'OutfitDiffCheck.luau')).size;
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
