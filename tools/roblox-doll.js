#!/usr/bin/env node
/**
 * Party dolls: export web cached() parts, compare every-frame compose to live drawBody,
 * pack doll_* cells, write GIFs labelled simulations.
 *   node tools/roblox-game.js doll
 *   node tools/roblox-doll.js
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { deflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data');
const ART = '/opt/cursor/artifacts';
const NOTE = "--!strict\n-- Written by tools/roblox-doll.js from the web game. Don't edit by hand.\n";
const PART = 160000;
const FIGURE = 2;
const FRAME_PAD = 80;
const FRAME_W = 128 * FIGURE + 2 * FRAME_PAD;
const FRAME_H = 192 * FIGURE + 2 * FRAME_PAD;
const SPECS = [
  { who: 'knight', cid: 'knight' },
  { who: 'mage', cid: 'mage' },
  { who: 'cleric', cid: 'cleric' },
  { who: 'barbarian', cid: 'barbarian' },
  { who: 'ranger', cid: 'ranger' },
  { who: 'engineer', cid: 'engineer' },
  { who: 'bard', cid: 'bard' },
  { who: 'carpenter', cid: 'engineer', subclass: 'carpenter' },
];
const GENDERS = [
  { tag: 'm', gender: 'Male', hair: 'm_spiky' },
  { tag: 'f', gender: 'Female', hair: 'f_twintails' },
];
// Web defaultHair(gender, party slot). Default party is knight, mage, cleric, barbarian.
const CLASS_HAIR = {
  knight: { m: 'm_spiky', f: 'f_twintails' },
  mage: { m: 'm_swept', f: 'f_long' },
  cleric: { m: 'm_slick', f: 'f_ponytail' },
  barbarian: { m: 'm_curtain', f: 'f_bob' },
  ranger: { m: 'm_ponytail', f: 'f_braid' },
  engineer: { m: 'm_spiky', f: 'f_twintails' },
  bard: { m: 'm_swept', f: 'f_long' },
  carpenter: { m: 'm_slick', f: 'f_ponytail' },
};
const KINDS = [
  'leg-1',
  'leg1',
  'tail',
  'coat',
  'mantle',
  'skin',
  'hair',
  'rear-tail',
  'hand',
  'weapon',
  'eyes',
  'brows',
  'mouth',
];
const VIEWS = [1, 2, 3, 5, 6, 7]; // gameplay views (skip E/W)
const QUICK = process.argv.includes('--quick');
const OUTFITS = process.argv.includes('--outfits');
const PARTY = process.argv.includes('--party');
const PARTY_WHO = { knight: true, mage: true, cleric: true, barbarian: true };

function styleIds(file, re) {
  const t = fs.readFileSync(path.join(ROOT, file), 'utf8');
  return [...t.matchAll(re)].map(m => m[1]);
}
const LOOK_IDS = {
  hair: styleIds('js/19-hair.js', /^\s+((?:m_|f_)[a-z0-9_]+):/gim),
  eyes: styleIds('js/19-face.js', /^\s+((?:m_|f_|nekomimi)[a-z0-9_]*):/gim).filter(
    (id, i, a) => a.indexOf(id) === i && (id.startsWith('m_') || id.startsWith('f_') || id === 'nekomimi')
  ),
  mouth: styleIds('js/19-face.js', /^\s+((?:m_|f_)[a-z0-9_]+):/gim).filter((id, i, a) => a.indexOf(id) === i),
  beard: styleIds('js/19-beards.js', /^\s+([a-z][a-z0-9_]+):/gim).filter(
    id => id !== 'none' && id !== 'label' && id !== 'group'
  ),
};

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

function save(name, text) {
  fs.writeFileSync(path.join(OUT, name + '.luau'), NOTE + text + '\n');
}

function writeNamedSheet(prefix, n, s) {
  const { text, codec } = deflate(s.px, s.w, s.h);
  const parts = text.match(new RegExp(`.{1,${PART}}`, 'g'));
  const extra = codec ? `, codec = "${codec}"` : '';
  save(prefix + n, `return { width = ${s.w}, height = ${s.h}, parts = ${parts.length}${extra} }`);
  parts.forEach((t, k) =>
    save(
      `${prefix}${n}Part${k + 1}`,
      `return table.concat({\n${t
        .match(/.{1,4000}/g)
        .map(l => `\t"${l}",`)
        .join('\n')}\n})`
    )
  );
}

function pack(pics) {
  const MAX = 1024,
    GAP = 1;
  const sheets = [];
  const had = new Map();
  const addSheet = () => {
    sheets.push({ w: MAX, h: 0, usedW: 0, px: new Uint8Array(MAX * MAX * 4), sky: [{ x: 0, y: 0, w: MAX }] });
  };
  const fit = (sky, bw, bh) => {
    let best = null;
    for (let i = 0; i < sky.length; i++) {
      const x = sky[i].x;
      if (x + bw > MAX) continue;
      let y = sky[i].y,
        covered = 0;
      for (let j = i; j < sky.length && covered < bw; j++) {
        y = Math.max(y, sky[j].y);
        covered += sky[j].w;
      }
      if (covered < bw || y + bh > MAX) continue;
      if (!best || y < best.y || (y === best.y && x < best.x)) best = { x, y };
    }
    return best;
  };
  const raise = (sheet, x, y, bw, bh) => {
    const top = y + bh,
      right = x + bw,
      next = [];
    let placed = false;
    for (const s of sheet.sky) {
      const sl = s.x,
        sr = s.x + s.w;
      if (sr <= x || sl >= right) {
        next.push(s);
        continue;
      }
      if (sl < x) next.push({ x: sl, y: s.y, w: x - sl });
      if (!placed) {
        next.push({ x, y: top, w: bw });
        placed = true;
      }
      if (sr > right) next.push({ x: right, y: s.y, w: sr - right });
    }
    next.sort((a, b) => a.x - b.x);
    const sky = [];
    for (const s of next) {
      const last = sky[sky.length - 1];
      if (last && last.y === s.y && last.x + last.w === s.x) last.w += s.w;
      else sky.push(s);
    }
    sheet.sky = sky;
  };
  for (const p of [...pics].sort((a, b) => b.h - a.h || b.w - a.w)) {
    const same = `${p.w} ${p.px.toString('base64')}`;
    const twin = had.get(same);
    if (twin) {
      p.at = [...twin.at.slice(0, 5), p.x, p.y, ...twin.at.slice(7)];
      continue;
    }
    had.set(same, p);
    const bw = p.w + GAP,
      bh = p.h + GAP;
    let at = null,
      s = sheets[sheets.length - 1];
    if (s) at = fit(s.sky, bw, bh) || fit(s.sky, p.w, p.h);
    if (!at) {
      addSheet();
      s = sheets[sheets.length - 1];
      at = fit(s.sky, bw, bh) || fit(s.sky, p.w, p.h);
    }
    if (!at) throw new Error(`picture ${p.name} (${p.w}x${p.h}) does not fit`);
    for (let r = 0; r < p.h; r++)
      s.px.set(p.px.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((at.y + r) * MAX + at.x) * 4);
    p.at = [sheets.length, at.x, at.y, p.w, p.h, p.x, p.y];
    if (p.k && p.k !== 1) p.at.push(p.k);
    s.h = Math.max(s.h, at.y + p.h);
    s.usedW = Math.max(s.usedW, at.x + p.w);
    raise(s, at.x, at.y, Math.min(bw, MAX - at.x), Math.min(bh, MAX - at.y));
  }
  for (const sheet of sheets) {
    const w = Math.max(1, sheet.usedW),
      h = Math.max(1, sheet.h);
    if (w !== MAX || h !== MAX) {
      const slim = new Uint8Array(w * h * 4);
      for (let r = 0; r < h; r++) slim.set(sheet.px.subarray(r * MAX * 4, r * MAX * 4 + w * 4), r * w * 4);
      sheet.px = slim;
      sheet.w = w;
    }
  }
  return sheets;
}

function cropRgba(px, w, h, pad = 16) {
  let x0 = w,
    y0 = h,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0) return { px: Buffer.alloc(4), w: 1, h: 1, x: 0, y: 0, empty: true };
  // Keep lashes / lid fills that sit a few pixels outside the iris bbox. Eyes use a tighter pad so atlas neighbours do not leak.
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad);
  y1 = Math.min(h - 1, y1 + pad);
  const cw = x1 - x0 + 1,
    ch = y1 - y0 + 1;
  const out = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) out.set(px.subarray(((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + cw) * 4), y * cw * 4);
  return { px: out, w: cw, h: ch, x: x0, y: y0, empty: false };
}

function kindOf(id) {
  const s = String(id);
  if (s.startsWith('leg-1')) return 'leg-1';
  if (s.startsWith('leg1') || s.startsWith('leg-')) return s.startsWith('leg1') ? 'leg1' : 'leg-1';
  if (s.startsWith('coat')) return 'coat';
  if (s.startsWith('mantle')) return 'mantle';
  if (s.startsWith('skin')) return 'skin';
  if (s.startsWith('hair')) return 'hair';
  if (s.startsWith('rear-tail')) return 'rear-tail';
  if (s.startsWith('tail')) return 'tail';
  if (s.startsWith('hand')) return 'hand';
  if (s.startsWith('coif')) return 'coif';
  if (s.startsWith('eyes')) return 'eyes';
  if (s.startsWith('brows')) return 'brows';
  if (s.startsWith('mouth')) return 'mouth';
  return null;
}

function pivotOf(kind) {
  if (kind === 'leg-1' || kind === 'leg1') return { x: 64, y: 148 };
  if (kind === 'coat') return { x: 64, y: 135 };
  if (kind === 'weapon' || kind === 'weapon-id') return { x: 80, y: 76 };
  if (kind === 'mantle') return { x: 64, y: 85 };
  if (kind === 'skin' || kind === 'hair' || kind === 'eyes' || kind === 'mouth' || kind === 'brows' || kind === 'beard')
    return { x: 64, y: 84 };
  if (kind === 'tail' || kind === 'rear-tail') return { x: 64, y: 32 };
  if (kind === 'hand') return { x: 64, y: 96 };
  return { x: 64, y: 192 };
}

function packedOrigin(kind, crop) {
  const piv = pivotOf(kind);
  if (kind === 'weapon' || kind === 'weapon-id') {
    return { ox: piv.x * FIGURE - crop.x, oy: piv.y * FIGURE - crop.y };
  }
  return { ox: (32 + piv.x) * FIGURE - crop.x, oy: (48 + piv.y) * FIGURE - crop.y };
}

function writeWeaponAnims() {
  const D = require(path.join(ROOT, 'data/defaults.json'));
  const deg = r => Math.round((r * 180) / Math.PI);
  const styles = {};
  for (const [name, S] of Object.entries(D.sword.styles)) {
    styles[name] = {
      shapes: S.shapes,
      twoHanded: S.twoHanded,
      smear: S.smear,
      steps: S.steps.map(st => ({ dir: st.dir, pose: st.pose, crouch: st.crouch })),
    };
  }
  const G = D.sword.guard;
  const out = {
    restDeg: { a: deg(0.75), z: 16, ext: 0.85 },
    restRad: { a: 0.75, z: 16, ext: 0.85 },
    blockDeg: { a: 11, z: 26, ext: 0.7 },
    canon: { sword: 112, dagger: 70, axe: 126, mace: 108, book: 130, bow: 104, crossbow: 104, musket: 137, staff: 128 },
    picX: 80,
    picY: 76,
    poses: {
      left: { start: { a: deg(-1.5), z: 8, ext: 0.95 }, finish: { a: deg(1.4), z: 4, ext: 1 } },
      right: { start: { a: deg(1.5), z: 8, ext: 0.95 }, finish: { a: deg(-1.4), z: 4, ext: 1 } },
      over: { start: { a: deg(0.1), z: 46, ext: 0.55 }, finish: { a: 0, z: -14, ext: 1 } },
      thrust: { start: { a: deg(0.15), z: 4, ext: 0.45 }, finish: { a: 0, z: 2, ext: 1.3 } },
    },
    styles,
    guard: {
      raise: G.raise,
      lower: G.lower,
      snap: G.snap,
      hold: G.hold,
      recover: G.recover,
      give: G.give,
      offHand: G.offHand,
      second: G.second,
      stance: G.stance,
      poses: G.poses,
    },
  };
  fs.writeFileSync(path.join(OUT, 'WeaponAnims.luau'), NOTE + 'return ' + luau(out) + '\n');
}

function isPartyBodyFilm(name) {
  if (name.startsWith('doll_')) return false;
  if (/(^|_|f)idle_/.test(name) && !/crouchidle/.test(name)) return false;
  if (/^f?(walk|run|cut|crouch|slide|block|cast|down|getup|hurt)/.test(name)) return true;
  if (/^(f)?(knight|mage|cleric|barbarian|ranger|engineer|bard|bowman|nun|musketeer|carpenter|glyph)/.test(name)) {
    return /(walk|run|cut\d|crouch|slide|block|cast|down|getup|hurt)/.test(name);
  }
  if (/^Diff_/i.test(name) || /^OutfitDiff/i.test(name)) return true;
  return false;
}

function appendDollPics(pics) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const incoming = new Set(pics.map(p => p.name));
  atlas = atlas.replace(/\t\t\["doll_[^"]+"\] = \{[^}]+\},\n/g, line => {
    const m = line.match(/\["([^"]+)"\]/);
    return m && incoming.has(m[1]) ? '' : line;
  });
  let used = 0;
  for (const m of atlas.matchAll(/\["[^"]+"\] = \{ (\d+),/g)) used = Math.max(used, +m[1]);
  const fromSheet = used + 1;
  atlas = atlas.replace(/sheets = \d+/, `sheets = ${used}`);
  fs.readdirSync(OUT)
    .filter(f => /^Sheet(\d+)/.test(f) && +RegExp.$1 >= fromSheet)
    .forEach(f => fs.unlinkSync(path.join(OUT, f)));
  const packed = pack(pics);
  packed.forEach((s, i) => writeNamedSheet('Sheet', fromSheet + i, s));
  const total = fromSheet + packed.length - 1;
  atlas = atlas.replace(/sheets = \d+/, `sheets = ${total}`);
  const lines = pics
    .map(p => {
      const at = [...p.at];
      at[0] = at[0] + fromSheet - 1;
      return `\t\t["${p.name}"] = { ${at.map((v, i) => (i < 7 ? Math.round(v) : v)).join(', ')} },`;
    })
    .join('\n');
  atlas = atlas.replace(/\n\t\} :: \{ \[string\]: \{ number \} \}/, `\n${lines}\n\t} :: { [string]: { number } }`);
  fs.writeFileSync(atlasPath, atlas);
  return { nNew: packed.length, total, first: fromSheet, bytes: packed.reduce((n, s) => n + s.px.length, 0) };
}

function aliasWeaponPics() {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const have = new Set();
  const rows = [];
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    have.add(m[1]);
    rows.push([m[1], m[2]]);
  }
  const extra = [];
  for (const [name, body] of rows) {
    const hit = name.match(/^doll_weapon_(.+)_0$/);
    if (!hit) continue;
    const alias = 'doll_weapon_' + hit[1];
    if (have.has(alias)) continue;
    extra.push(`\t\t["${alias}"] = { ${body} },`);
    have.add(alias);
  }
  if (!extra.length) return 0;
  atlas = atlas.replace(
    /\n\t\} :: \{ \[string\]: \{ number \} \}/,
    `\n${extra.join('\n')}\n\t} :: { [string]: { number } }`
  );
  fs.writeFileSync(atlasPath, atlas);
  return extra.length;
}

function aliasHeadLooks() {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const have = new Set();
  const extra = [];
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    have.add(m[1]);
    const name = m[1];
    const hit = name.match(/^(hair|eyes|mouth|beard)_(.+)_(\d+)$/);
    if (!hit) continue;
    const lookName = `doll_look_${hit[1]}_${hit[2]}_${hit[3]}`;
    if (have.has(lookName)) continue;
    const p = m[2].split(',').map(s => Number(s.trim()));
    const k = p[7] || 2;
    extra.push(
      `\t\t["${lookName}"] = { ${p[0]}, ${Math.round(p[1])}, ${Math.round(p[2])}, ${Math.round(p[3])}, ${Math.round(p[4])}, ${Math.round(p[5])}, ${Math.round(p[6] - 108 * k)}, ${k} },`
    );
    have.add(lookName);
  }
  if (!extra.length) return 0;
  atlas = atlas.replace(
    /\n\t\} :: \{ \[string\]: \{ number \} \}/,
    `\n${extra.join('\n')}\n\t} :: { [string]: { number } }`
  );
  fs.writeFileSync(atlasPath, atlas);
  return extra.length;
}

const HOOK = `if (window.__dollGot) window.__dollGot(String(id), c);
    if (window.__dollStamp) window.__dollStamp(String(id), ctx.getTransform());
    `;

async function openDoll() {
  const TYPES = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.css': 'text/css',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.glb': 'model/gltf-binary',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
  };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(ROOT, url === '/' ? 'index.html' : url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end('not found');
    }
    if (url.endsWith('/js/24-characters.js') || url === '/js/24-characters.js') {
      let body = fs.readFileSync(file, 'utf8');
      if (!body.includes('ctx.drawImage(c, -32, -48);')) {
        res.writeHead(500);
        return res.end('cached stamp not found');
      }
      body = body.replace('ctx.drawImage(c, -32, -48);', HOOK + 'ctx.drawImage(c, -32, -48);');
      body = body.replace(
        'function layer(v, k, fallback) {\n    const src = v.art[k];',
        "function layer(v, k, fallback) {\n    if (window.__skipClassHair && (k === 'backHair' || k === 'frontHair')) return fallback();\n    const src = v.art[k];"
      );
      if (body.includes("layer(v, 'mouth', () => {")) {
        body = body.replace(
          "layer(v, 'mouth', () => {",
          "cached(['mouth', mouthStyle, i, state, open].join('|'), () => layer(v, 'mouth', () => {"
        );
        body = body.replace(
          `drawCustomMouth(mouthStyle, x, state, open, ink);
    });`,
          `drawCustomMouth(mouthStyle, x, state, open, ink);
    }));`
        );
      }
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
      return res.end(body);
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', () => ok(null)));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    window['WT_STILL_MENU'] = true;
  });
  await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 30000 });
  await page.evaluate(() => {
    window.__game.paused = true;
  });
  return {
    page,
    errors,
    async close() {
      await browser.close();
      server.close();
    },
  };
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
    const edge = aa < 40 !== ba < 40;
    if (edge) outline++;
  }
  return { max, miss, outline, px: n / 4 };
}

async function run() {
  fs.mkdirSync(ART, { recursive: true });
  const lab = await openDoll();
  await lab.page.setViewportSize({ width: 1280, height: 800 });
  await lab.page.evaluate(() => {
    wavesMapId = null;
    devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
    menu.style.display = 'none';
    window.__game.paused = true;
    time = 1.6;
  });

  const captured = await lab.page.evaluate(
    async ({
      SPECS,
      GENDERS,
      CLASS_HAIR,
      VIEWS,
      FIGURE,
      QUICK,
      OUTFITS,
      PARTY,
      PARTY_WHO,
      FRAME_W,
      FRAME_H,
      FRAME_PAD,
      LOOK_IDS,
      LOOK_REPACK,
    }) => {
      const parts = {};
      const lives = {};
      window.__dollGot = (id, c) => {
        const kind = (() => {
          const s = String(id);
          if (s.startsWith('leg-1')) return 'leg-1';
          if (s.startsWith('leg1')) return 'leg1';
          if (s.startsWith('coat')) return 'coat';
          if (s.startsWith('mantle')) return 'mantle';
          if (s.startsWith('skin')) return 'skin';
          if (s.startsWith('hair')) return 'hair';
          if (s.startsWith('rear-tail')) return 'rear-tail';
          if (s.startsWith('tail')) return 'tail';
          if (s.startsWith('hand')) return 'hand';
          if (s.startsWith('coif')) return 'coif';
          if (s.startsWith('eyes')) return 'eyes';
          if (s.startsWith('brows')) return 'brows';
          if (s.startsWith('mouth')) return 'mouth';
          return null;
        })();
        if (!kind || !window.__dollKey) return;
        const lookTag = g => {
          const q = Math.round(g * 3) / 3;
          if (q === 0) return '0';
          return q.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
        };
        let key;
        if (window.__dollLook && (kind === 'hair' || kind === 'eyes' || kind === 'mouth' || kind === 'beard')) {
          const mood = window.__dollMouthMood || '';
          const suffix = kind === 'mouth' ? (mood === 'hurt' ? '_hurt' : mood === 'attack' ? '_open' : '') : '';
          key = `look_${kind}_${window.__dollLook}_${window.__dollView}${suffix}`;
        } else if (kind === 'eyes' || kind === 'brows' || kind === 'mouth') {
          const bits = String(id).split('|');
          const gtag = window.__dollGender || 'm';
          if (kind === 'eyes') {
            const look = lookTag(Number(bits[bits.length - 1]) || 0);
            const view = bits[bits.length - 2];
            const color =
              window.__dollEyeColor || (window.__dollCid === 'knight' ? 'knight' : gtag === 'f' ? 'fem' : 'male');
            key = `face_eyes_${gtag}_${view}_${look}_${color}`;
          } else if (kind === 'brows') {
            key = `face_brows_${gtag}_${window.__dollView}`;
          } else {
            const bits = String(id).split('|');
            const state = bits[3] || '';
            const isOpen = bits[4] === 'true';
            const suffix = state === 'hurt' || state === 'low health' ? '_hurt' : isOpen ? '_open' : '';
            key = `face_mouth_${gtag}_${window.__dollView}${suffix}`;
          }
        } else {
          key = window.__dollKey + '_' + kind;
        }
        if (parts[key]) return;
        const big = document.createElement('canvas');
        big.width = c.width * FIGURE;
        big.height = c.height * FIGURE;
        const g = big.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(c, 0, 0, big.width, big.height);
        parts[key] = { w: big.width, h: big.height, url: big.toDataURL('image/png') };
      };

      const byClass = {};
      for (const [id, it] of Object.entries(IT)) {
        if (it && it.type === 'armor' && it.armorClass) {
          const v = Math.max(1, Math.min(5, Math.ceil((it.tier || 1) / 2)));
          byClass[it.armorClass] = byClass[it.armorClass] || {};
          byClass[it.armorClass][v] = id;
        }
      }

      const bitmaps = {};
      const origGot = window.__dollGot;
      window.__dollGot = (id, c) => {
        origGot(id, c);
        const copy = document.createElement('canvas');
        copy.width = c.width;
        copy.height = c.height;
        copy.getContext('2d').drawImage(c, 0, 0);
        bitmaps[String(id)] = copy;
      };

      const withoutModels = fn => {
        const holdAn = {};
        if (typeof AN !== 'undefined') {
          for (const k of Object.keys(AN)) {
            if (String(k).startsWith('weapon.')) {
              holdAn[k] = AN[k];
              AN[k] = null;
            }
          }
        }
        const holdDraw = typeof WT_MODELS !== 'undefined' ? WT_MODELS.draw : null;
        if (holdDraw) WT_MODELS.draw = () => false;
        try {
          return fn();
        } finally {
          if (holdDraw) WT_MODELS.draw = holdDraw;
          for (const k of Object.keys(holdAn)) AN[k] = holdAn[k];
        }
      };
      const snapLive = (name, src) => {
        const me0 = Object.assign({}, src, { eq: src.eq, ai: false, inspectAllViews: false });
        const c = document.createElement('canvas');
        c.width = FRAME_W;
        c.height = FRAME_H;
        const sc = ctx;
        ctx = c.getContext('2d');
        ctx.clearRect(0, 0, FRAME_W, FRAME_H);
        ctx.imageSmoothingEnabled = false;
        ctx.save();
        const sc0 = Dolls.scale;
        const ZS = 44 / 32;
        const H = 30 * ZS;
        const S = FIGURE / sc0;
        const p0 = toScreen(0, 0);
        ctx.scale(S, S);
        ctx.translate((64 * FIGURE + FRAME_PAD) / S - p0.x, (192 * FIGURE + FRAME_PAD) / S - p0.y);
        const holdX = me0.x,
          holdY = me0.y;
        const faceHold = me0.face;
        const crouchHold = me0.crouchPose;
        me0.x = me0.y = me0.z = 0;
        let webGrip = null;
        let bodyViewDrawn = 2;
        let headViewDrawn = 2;
        try {
          // js/12-actors.js drawActor: hips/knees then body and steel.
          const swing = typeof swingBody === 'function' ? swingBody(me0) : { twist: 0, crouch: 0 };
          me0.face += swing.twist || 0;
          if (swing.crouch) me0.crouchPose = Math.max(crouchHold || 0, swing.crouch);
          Dolls.prepare(me0);
          if ((me0.hp || 1) > 0) drawWeapon(me0, H, 'back');
          Dolls.body(me0, H);
          if ((me0.hp || 1) > 0) drawWeapon(me0, H, 'front');
          const step = Math.PI / 4;
          const target = me0.gaze != null ? me0.gaze : faceHold;
          const delta = Math.atan2(Math.sin(target - me0.face), Math.cos(target - me0.face));
          const headAng = me0.face + Math.max(-step, Math.min(step, delta));
          bodyViewDrawn = Dolls.spriteFacing(me0.face, null, false);
          headViewDrawn = Dolls.spriteFacing(headAng, null, false);
          try {
            const look = weaponLook(me0);
            if (look) {
              const an = me0.atk;
              const pose0 = me0.bowDrawing
                ? { a: 0, z: 0, ext: 1.3 }
                : look.shape === 'musket'
                  ? musketPose(me0)
                  : look.shape === 'crossbow' && !an
                    ? { a: 0.05, z: 2, ext: 1.15 }
                    : !an
                      ? restPose(me0)
                      : poseAt(an, an.t);
              const face0 = an ? swingFace(an) : me0.face;
              const handZ = look.shape === 'musket' ? pose0.handZ || 18 : H * 0.55;
              let rig = weaponRigidPose(me0, look, pose0, face0, handZ, 1);
              if (typeof guardRig === 'function' && !pose0.stowed) rig = guardRig(me0, rig, H, 1);
              const toDest = (wx, wy, wz) => {
                const p = { x: sxOf(wx, wy), y: syOf(wx, wy) - wz * 44 };
                return {
                  x: 64 * FIGURE + FRAME_PAD + (p.x - p0.x) * S,
                  y: 192 * FIGURE + FRAME_PAD + (p.y - p0.y) * S,
                };
              };
              const hand = toDest(rig.hand.x, rig.hand.y, rig.hand.z);
              const tip = toDest(rig.tip.x, rig.tip.y, rig.tip.z);
              const toScr = p => ({
                x: 64 * FIGURE + FRAME_PAD + (p.x - p0.x) * S,
                y: 192 * FIGURE + FRAME_PAD + (p.y - p0.y) * S,
              });
              const h1 = toScr(localPt(rig, look.shape === 'bow' ? 0.09 : 0, 0, 0));
              let h2 = null;
              if (look.twoHanded) {
                const f = look.shape === 'bow' ? bowStringPoint(me0) : Weapons2D.grip2(look, rig.L);
                h2 = toScr(localPt(rig, f, 0, 0));
              }
              webGrip = {
                handX: hand.x,
                handY: hand.y,
                tipX: tip.x,
                tipY: tip.y,
                hand1X: h1.x,
                hand1Y: h1.y,
                hand2X: h2 && h2.x,
                hand2Y: h2 && h2.y,
                span: Math.hypot(tip.x - hand.x, tip.y - hand.y),
                ang: Math.atan2(tip.y - hand.y, tip.x - hand.x),
                twoHanded: !!look.twoHanded,
                shape: look.shape,
              };
            }
          } catch (_) {}
        } finally {
          me0.x = holdX;
          me0.y = holdY;
          me0.face = faceHold;
          me0.crouchPose = crouchHold;
          ctx.restore();
          ctx = sc;
        }
        return {
          name,
          url: c.toDataURL('image/png'),
          w: FRAME_W,
          h: FRAME_H,
          web: {
            bodyView: bodyViewDrawn,
            headView: headViewDrawn,
            handX: webGrip && webGrip.handX,
            handY: webGrip && webGrip.handY,
            tipX: webGrip && webGrip.tipX,
            tipY: webGrip && webGrip.tipY,
            hand1X: webGrip && webGrip.hand1X,
            hand1Y: webGrip && webGrip.hand1Y,
            hand2X: webGrip && webGrip.hand2X,
            hand2Y: webGrip && webGrip.hand2Y,
            span: webGrip && webGrip.span,
            ang: webGrip && webGrip.ang,
            twoHanded: webGrip && webGrip.twoHanded,
            shape: webGrip && webGrip.shape,
            hair: me0.hair,
            blink: (() => {
              const t = time + 0 * 0.76;
              return t > 0 && t % 3.9 < 0.12;
            })(),
            weapon: me0.eq && (me0.eq.weapon || me0.eq.hand),
            secondary: me0.eq && me0.eq.secondary,
            hand: me0.hand,
            eyeColor: window.__dollEyeColor,
          },
        };
      };

      const snapBody = (name, me0) => {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 384;
        const sc = ctx;
        ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 256, 384);
        ctx.save();
        ctx.scale(FIGURE, FIGURE);
        const holdX = me0.x,
          holdY = me0.y;
        const p0 = toScreen(0, 0);
        ctx.translate(64 - p0.x, 192 - p0.y);
        me0.x = me0.y = me0.z = 0;
        try {
          Dolls.prepare(me0);
          Dolls.body(me0, 30);
        } finally {
          me0.x = holdX;
          me0.y = holdY;
          ctx.restore();
          ctx = sc;
        }
        return { name, url: c.toDataURL('image/png'), w: 256, h: 384 };
      };

      const snapIdentityWeapon = (shape, twoHanded, draw, col, itemId) => {
        const key = itemId
          ? 'weaponid_' + itemId + (shape === 'bow' && draw != null ? '_' + Math.round(draw * 16) : '')
          : 'weaponid_' + shape + (shape === 'bow' && draw != null ? '_' + Math.round(draw * 16) : '');
        if (parts[key]) return;
        const holdDraw = CanvasRenderingContext2D.prototype.drawImage;
        let pic = null;
        CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
          if (img && img.width > 80 && img.height > 40 && typeof img.toDataURL === 'function') pic = img;
          return holdDraw.apply(this, [img, ...args]);
        };
        const c = document.createElement('canvas');
        c.width = 8;
        c.height = 8;
        const sc = ctx;
        ctx = c.getContext('2d');
        ctx.scale(FIGURE, FIGURE);
        // Picture-of capture: hypot(at.a, at.b) picks PIC_FINE. FIGURE×1.2 lands on 2.4 (half the 4.8 pack).
        ctx.scale(1.2, 1.2);
        const holdModelDraw = typeof WT_MODELS !== 'undefined' ? WT_MODELS.draw : null;
        if (holdModelDraw) WT_MODELS.draw = () => false;
        const dummy = {
          team: 'party',
          bowDraw: draw || 0,
          bowDrawing: (draw || 0) > 0.02,
          atk: null,
          face: 0,
          x: 0,
          y: 0,
          z: 0,
        };
        const slim = !!(itemId && typeof IT !== 'undefined' && IT[itemId] && IT[itemId].weaponClass === 'knight');
        const look = { shape, len: 1.35, col: col || '#cfd6de', twoHanded: !!twoHanded, slim };
        const L = Math.max(0.35, look.len * 0.9);
        const rig = {
          L,
          modelScale: 0.68,
          hand: { x: 0, y: 0, z: 0 },
          tip: { x: L, y: 0, z: 0 },
          fwd: { x: 1, y: 0, z: 0 },
          right: { x: 0, y: -1, z: 0 },
          up: { x: 0, y: 0, z: 1 },
          ang: 0,
          pitch: 0,
          stowed: false,
        };
        try {
          Weapons2D.render(look, dummy, rig, 1);
        } catch (_) {}
        CanvasRenderingContext2D.prototype.drawImage = holdDraw;
        if (holdModelDraw) WT_MODELS.draw = holdModelDraw;
        ctx = sc;
        if (!pic) return;
        const fine = pic.width / 300;
        parts[key] = {
          w: pic.width,
          h: pic.height,
          url: pic.toDataURL('image/png'),
          picX: 80 * fine,
          picY: 76 * fine,
          k: fine,
        };
      };

      const snapWeapon = (me0, key) => {
        if (parts[key + '_weapon']) return;
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 384;
        const sc = ctx;
        ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 256, 384);
        ctx.save();
        ctx.scale(FIGURE, FIGURE);
        const holdX = me0.x,
          holdY = me0.y;
        const p0 = toScreen(0, 0);
        ctx.translate(64 - p0.x, 192 - p0.y);
        me0.x = me0.y = me0.z = 0;
        const ZS = 44 / 32;
        const H = 30 * ZS;
        try {
          drawWeapon(me0, H, 'back');
          drawWeapon(me0, H, 'front');
        } catch (_) {
        } finally {
          me0.x = holdX;
          me0.y = holdY;
          ctx.restore();
          ctx = sc;
        }
        parts[key + '_weapon'] = { w: 256, h: 384, url: c.toDataURL('image/png') };
      };

      const snapHeldWeapon = me => {
        const id = me.eq && me.eq.weapon;
        const w = id && IT[id];
        if (w && w.shape) snapIdentityWeapon(w.shape, !!w.twoHanded, me.bowDraw || 0, w.color, id);
        const sid = me.eq && me.eq.secondary;
        const sw = sid && IT[sid];
        if (sw && sw.shape) snapIdentityWeapon(sw.shape, !!sw.twoHanded, 0, sw.color, sid);
      };

      const moments = [];
      const allShots = [];
      const specs = OUTFITS
        ? SPECS
        : QUICK
          ? SPECS.filter(
              s =>
                s.who === 'knight' ||
                s.who === 'mage' ||
                s.who === 'ranger' ||
                s.who === 'engineer' ||
                s.who === 'barbarian'
            )
          : PARTY
            ? SPECS.filter(s => PARTY_WHO[s.who])
            : SPECS;
      const genders = OUTFITS || !QUICK ? GENDERS : GENDERS.filter(g => g.tag === 'm');
      for (const spec of specs) {
        const cid = spec.cid;
        const who = spec.who;
        for (const g of genders) {
          const hair = (CLASS_HAIR[spec.who] && CLASS_HAIR[spec.who][g.tag]) || g.hair;
          const me0 = makeMember({ cid, subclass: spec.subclass || cid, gender: g.gender, hair }, true);
          me0.ai = false;
          me0.inspectAllViews = true;
          snapHeldWeapon(me0);
          party.length = 0;
          party.push(me0);
          ctrl = { x: 80, y: 80, z: 0, eq: {}, team: 'foe', hp: 1 };
          window.__dollCid = cid;
          window.__dollEyeColor = cid === 'knight' ? 'knight' : g.tag === 'f' ? 'fem' : 'male';
          const mouseAlongFace = face => {
            const ms = toScreen(Math.cos(face) * 4, Math.sin(face) * 4);
            mouse.sx = ms.x;
            mouse.sy = ms.y;
          };
          const ladder = byClass[who] || byClass[cid] || {};
          if (!window.__dollLadderLogged) {
            window.__dollLadderLogged = true;
            console.log('doll armor ladder', JSON.stringify(byClass));
          }
          for (let tier = 1; tier <= (QUICK || PARTY ? 1 : 5); tier++) {
            me0.eq = me0.eq || {};
            me0.eq.body =
              ladder[tier] || (outfits[who] && outfits[who].kit) || (outfits[cid] && outfits[cid].kit) || me0.eq.body;
            for (const view of VIEWS) {
              const face = (view - 1) * (Math.PI / 4);
              me0.face = face;
              me0.gaze = face;
              mouseAlongFace(face);
              me0.atk = null;
              me0.blocking = false;
              me0.bobWalk = false;
              me0.stride = 0;
              me0.sprint = false;
              me0.crouch = false;
              me0.crouchPose = 0;
              me0.sliding = false;
              me0.still = true;
              time = 1.6;
              window.__dollKey = `${who}_${g.tag}_${tier}_${view}`;
              window.__dollGender = g.tag;
              window.__dollView = view;
              Dolls.prepare(me0);
              snapBody('part', me0);
              snapWeapon(me0, window.__dollKey);
              const ZS = 44 / 32;
              const H = 30 * ZS;
              for (const look of [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1]) {
                const d = Math.asin(Math.max(-1, Math.min(1, -look)));
                me0.gaze = face + d;
                Dolls.prepare(me0);
                Dolls.body(me0, H);
              }
              me0.gaze = face;
            }
          }
          // live frames for mismatch + GIFs (T1, view 2)
          const face = (2 - 1) * (Math.PI / 4);
          me0.eq.body = ladder[1] || me0.eq.body;
          me0.face = face;
          me0.gaze = face;
          me0.ai = false;
          me0.inspectAllViews = false;
          mouseAlongFace(face);
          const shots = [];
          const fillInput = me => {
            const maxhp = me.maxhp || 100;
            const atk = me.atk;
            const input = {
              face: me.face,
              stride: me.stride || 0,
              clock: time,
              partyIndex: 0,
              hp: maxhp > 0 ? me.hp / maxhp : 0,
              sprint: !!me.sprint,
              sliding: !!me.sliding,
              crouch: me.crouch || me.crouchPose ? 1 : 0,
              blocking: !!me.blocking,
              guardT: me.guardT || 0,
              bobWalk: !!me.bobWalk,
              leftStep: !!me.leftStep,
              cid,
              still: !!me.still,
              roll: me.hp <= 0 ? Math.PI * 0.45 : 0,
              hurt: !!me.hurtT,
              winded: !!me.windedUntil || (me.c && me.sta < me.c.stamina * 0.1),
              weaponId: (me.eq && (me.eq.weapon || me.eq.hand)) || undefined,
              secondaryId: (me.eq && me.eq.secondary) || undefined,
              radius: me.r || 0.3,
              gaze: me.gaze,
              bowDraw: me.bowDraw || 0,
              bowDrawing: !!me.bowDrawing,
              aimBlend: me.aimBlend || 0,
              expression: me.expression || undefined,
              help: me.help || 0,
              fallT: me.hp <= 0 ? me.fallT || 2 : undefined,
              firedAt: me.firedAt,
              reloads: me.reloads || {},
              reloading: !!(me.reloads && me.eq && me.reloads[me.eq.weapon || me.eq.hand]),
              reloadLeft: (me.reloads && me.eq && me.reloads[me.eq.weapon || me.eq.hand]) || 0,
              loadPose: me.loadPose || undefined,
            };
            if (atk) {
              input.atk = {
                t: atk.t,
                wind: atk.wind,
                strike: atk.strike,
                rec: atk.rec,
                fig: atk.fig != null ? !!atk.fig : true,
                n: (me.combo ? me.combo.n : 0) + 1,
                dir: atk.dir,
                face: atk.face,
                turn: atk.turn,
                fromEffort: atk.fromEffort,
                fromCrouch: atk.fromCrouch,
                crouch: atk.fig && typeof atk.fig === 'object' ? atk.fig.crouch : atk.crouch,
                from: atk.from,
                keys: Array.isArray(atk.pose) ? atk.pose : undefined,
                move: atk.move && typeof atk.move.foot === 'number' ? { foot: atk.move.foot } : undefined,
              };
              input.still = false;
            }
            return input;
          };
          const gifOpts = () => ({
            className: cid,
            subclass: spec.subclass || cid,
            feminine: g.tag === 'f',
            tier: 1,
            customHair: false,
            hair,
            eyeColor: window.__dollEyeColor,
          });
          const chainSwing = (o, side, n) => {
            o.sta = 1e6;
            o.atk = null;
            o.combo = null;
            o.swingFrom = null;
            startSwing(o, side);
            for (let k = 0; k < n; k++) {
              if (!o.atk || !o.combo) break;
              o.atk.t = o.atk.wind + o.atk.strike + o.atk.rec * 0.9;
              o.swingFrom = {
                from: comboPose(o.atk, o.atk.t),
                fromEffort: swingEffort(o.atk),
                fromCrouch: swingCrouch(o.atk),
              };
              o.combo.until = Infinity;
              o.atk = null;
              startSwing(o, side);
            }
            if (o.atk) {
              o.atk.t = o.atk.wind + o.atk.strike * 0.45;
              o.atk.fig = o.atk.fig || true;
            }
          };
          const pose = (label, setup, extra) => {
            me0.atk = null;
            me0.combo = null;
            me0.swingFrom = null;
            me0.blocking = false;
            me0.guardT = 0;
            me0.bobWalk = false;
            me0.stride = 0;
            me0.sprint = false;
            me0.crouch = false;
            me0.crouchPose = 0;
            me0.sliding = false;
            me0.still = false;
            me0.hurtT = 0;
            me0.flash = 0;
            me0.hp = me0.maxhp || 100;
            me0.sta = (me0.c && me0.c.stamina) || 1e6;
            me0.windedUntil = 0;
            me0.expression = null;
            me0.aimBlend = 0;
            me0.bowDrawing = false;
            me0.bowDraw = 0;
            me0.help = 0;
            me0.reloading = false;
            me0.reloadLeft = 0;
            me0.firedAt = -1;
            me0.loadPose = null;
            me0.face = face;
            me0.gaze = face;
            time = 1.6;
            setup(me0);
            if (me0.gaze == null) me0.gaze = me0.face;
            mouseAlongFace(me0.face);
            const shot = Object.assign(snapLive(label, me0), {
              cid: who,
              gender: g.tag,
              label,
              tier: (extra && extra.tier) || 1,
              view: (extra && extra.view) || 2,
            });
            shot.input = fillInput(me0);
            shot.opts = {
              className: cid,
              subclass: spec.subclass || cid,
              feminine: g.tag === 'f',
              tier: shot.tier,
              customHair: false,
              hair,
              eyeColor: window.__dollEyeColor,
              bodyView: shot.web && shot.web.bodyView,
              headView: shot.web && shot.web.headView,
            };
            shots.push(shot);
            allShots.push(shot);
          };
          pose('stand', o => {
            o.still = true;
          });
          pose('walk', o => {
            o.bobWalk = true;
            o.leftStep = false;
            o.stride = AUD.stepDistance * 0.35;
          });
          pose('run', o => {
            o.bobWalk = true;
            o.sprint = true;
            o.leftStep = false;
            o.stride = AUD.stepDistance * 0.35;
          });
          pose('turn', o => {
            o.face = face + 0.4;
            o.still = true;
          });
          pose('crouch', o => {
            o.crouch = true;
            o.crouchPose = 1;
            o.still = true;
          });
          pose('slide', o => {
            o.crouch = true;
            o.crouchPose = 1;
            o.sliding = true;
          });
          pose('block', o => {
            o.blocking = true;
            o.guardT = 1;
            o.still = true;
          });
          pose('cast', o => {
            o.expression = 'aim';
            o.aimBlend = 1;
            o.still = true;
          });
          pose('hurt', o => {
            o.hurtT = 1;
            o.flash = 1;
            o.still = true;
          });
          pose('down', o => {
            o.hp = 0;
            o.expression = 'death';
          });
          pose('getup', o => {
            o.hp = 20;
            o.down = 0.4;
            o.crouchPose = 1;
            o.crouch = true;
            o.still = true;
          });
          pose('revive', o => {
            o.hp = 0;
            o.help = 0.5;
            o.fallT = 2;
            o.expression = 'death';
          });
          pose('walkFrac', o => {
            o.bobWalk = true;
            o.leftStep = false;
            o.stride = AUD.stepDistance * 0.12;
          });
          pose('walkToRun', o => {
            o.bobWalk = true;
            o.sprint = true;
            o.leftStep = true;
            o.stride = AUD.stepDistance * 0.6;
          });
          pose('hurtCut', o => {
            try {
              o.sta = 1e6;
              startSwing(o, 'right');
              if (o.atk) {
                o.atk.t = o.atk.wind + o.atk.strike * 0.45;
                o.atk.fig = o.atk.fig || true;
              }
            } catch (_) {}
            o.hurtT = 1;
            o.flash = 1;
          });
          pose('gaze_left', o => {
            o.still = true;
            o.gaze = o.face - Math.PI / 4;
            const ms = toScreen(Math.cos(o.gaze) * 4, Math.sin(o.gaze) * 4);
            mouse.sx = ms.x;
            mouse.sy = ms.y;
          });
          pose('gaze_right', o => {
            o.still = true;
            o.gaze = o.face + Math.PI / 4;
            const ms = toScreen(Math.cos(o.gaze) * 4, Math.sin(o.gaze) * 4);
            mouse.sx = ms.x;
            mouse.sy = ms.y;
          });
          if (!QUICK && !PARTY) {
            for (const view of VIEWS) {
              pose(
                'stand_v' + view,
                o => {
                  o.face = (view - 1) * (Math.PI / 4);
                  o.still = true;
                },
                { view }
              );
              pose(
                'walk_v' + view,
                o => {
                  o.face = (view - 1) * (Math.PI / 4);
                  o.bobWalk = true;
                  o.stride = AUD.stepDistance * 0.35;
                },
                { view }
              );
            }
          }
          if (!QUICK && !PARTY) {
            for (let tier = 2; tier <= 5; tier++) {
              if (!ladder[tier]) continue;
              me0.eq.body = ladder[tier];
              pose(
                'stand_t' + tier,
                o => {
                  o.still = true;
                },
                { tier }
              );
              pose(
                'walk_t' + tier,
                o => {
                  o.bobWalk = true;
                  o.stride = AUD.stepDistance * 0.35;
                },
                { tier }
              );
            }
            me0.eq.body = ladder[1] || me0.eq.body;
          } else if (QUICK || OUTFITS) {
            const holdBody = me0.eq.body;
            for (let tier = 2; tier <= 5; tier++) {
              if (!ladder[tier]) continue;
              me0.eq.body = ladder[tier];
              pose(
                'stand_t' + tier,
                o => {
                  o.still = true;
                },
                { tier }
              );
              pose(
                'walk_t' + tier,
                o => {
                  o.bobWalk = true;
                  o.stride = AUD.stepDistance * 0.35;
                },
                { tier }
              );
              pose(
                'atk_t' + tier,
                o => {
                  o.still = false;
                  try {
                    startSwing(o, 'right');
                    if (o.atk) {
                      o.atk.t = o.atk.wind + o.atk.strike * 0.45;
                      o.atk.fig = o.atk.fig || true;
                    }
                  } catch (_) {}
                },
                { tier }
              );
              pose(
                'block_t' + tier,
                o => {
                  o.blocking = true;
                  o.guardT = 1;
                  o.still = true;
                },
                { tier }
              );
            }
            me0.eq.body = holdBody;
          }
          for (let n = 0; n < (QUICK || PARTY ? 1 : 5); n++) {
            pose('cut' + n, o => {
              try {
                chainSwing(o, 'right', n);
              } catch (_) {}
            });
          }
          const gif = [];
          const gifWho = { knight: true, mage: true, cleric: true, barbarian: true, ranger: true, engineer: true };
          if (gifWho[who] && !(OUTFITS && g.tag !== 'm')) {
            me0.hp = me0.maxhp || 100;
            me0.sta = (me0.c && me0.c.stamina) || 1e6;
            me0.windedUntil = 0;
            me0.expression = null;
            me0.aimBlend = 0;
            me0.hurtT = 0;
            me0.flash = 0;
            me0.atk = null;
            me0.still = false;
            me0.bobWalk = true;
            me0.sprint = false;
            me0.crouchPose = 0;
            me0.sliding = false;
            me0.face = face;
            me0.gaze = face;
            for (let i = 0; i < 24; i++) {
              const u = i / 24;
              me0.leftStep = u >= 0.5;
              me0.stride = (u % 0.5) * 2 * AUD.stepDistance;
              time = 1.6 + i / 30;
              const fr = Object.assign(snapLive('gif', me0), { i, cid: who, gender: g.tag, label: 'walkGif' });
              fr.input = fillInput(me0);
              fr.opts = Object.assign(gifOpts(), {
                bodyView: fr.web && fr.web.bodyView,
                headView: fr.web && fr.web.headView,
              });
              gif.push(fr);
              allShots.push(fr);
            }
            // run, turn, attack clips
            me0.sprint = true;
            for (let i = 0; i < 12; i++) {
              const u = i / 12;
              me0.leftStep = u >= 0.5;
              me0.stride = (u % 0.5) * 2 * AUD.stepDistance;
              time = 1.6 + i / 30;
              const fr = Object.assign(snapLive('gif', me0), { i: 24 + i, cid: who, gender: g.tag, label: 'runGif' });
              fr.input = fillInput(me0);
              fr.opts = Object.assign(gifOpts(), {
                bodyView: fr.web && fr.web.bodyView,
                headView: fr.web && fr.web.headView,
              });
              gif.push(fr);
              allShots.push(fr);
            }
            me0.sprint = false;
            me0.bobWalk = false;
            me0.still = true;
            for (let i = 0; i < 8; i++) {
              me0.face = face + (i / 7) * Math.PI * 0.5;
              me0.gaze = me0.face;
              time = 1.6 + i / 30;
              const fr = Object.assign(snapLive('gif', me0), { i: 36 + i, cid: who, gender: g.tag, label: 'turnGif' });
              fr.input = fillInput(me0);
              fr.opts = Object.assign(gifOpts(), {
                bodyView: fr.web && fr.web.bodyView,
                headView: fr.web && fr.web.headView,
              });
              gif.push(fr);
              allShots.push(fr);
            }
            me0.face = face;
            me0.gaze = face;
            me0.still = false;
            try {
              me0.sta = 1e6;
              me0.atk = null;
              me0.combo = null;
              startSwing(me0, 'right');
            } catch (_) {}
            for (let i = 0; i < 16; i++) {
              if (me0.atk) {
                const tot = me0.atk.wind + me0.atk.strike + me0.atk.rec;
                me0.atk.t = (i / 15) * tot;
              }
              time = 1.6 + i / 30;
              const fr = Object.assign(snapLive('gif', me0), { i: 44 + i, cid: who, gender: g.tag, label: 'atkGif' });
              fr.input = fillInput(me0);
              fr.opts = Object.assign(gifOpts(), {
                bodyView: fr.web && fr.web.bodyView,
                headView: fr.web && fr.web.headView,
              });
              gif.push(fr);
              allShots.push(fr);
            }
            me0.atk = null;
            me0.face = face;
            me0.gaze = face;
            const pushGif = (label, i, setup, extra) => {
              setup(me0);
              time = 1.6 + i / 30;
              const fr = Object.assign(snapLive('gif', me0), {
                i,
                cid: who,
                gender: g.tag,
                label,
                tier: (extra && extra.tier) || 1,
              });
              fr.input = fillInput(me0);
              fr.opts = Object.assign(gifOpts(), extra || {}, {
                bodyView: fr.web && fr.web.bodyView,
                headView: fr.web && fr.web.headView,
              });
              gif.push(fr);
              allShots.push(fr);
            };
            me0.still = true;
            me0.bobWalk = false;
            me0.sprint = false;
            me0.stride = 0;
            me0.blocking = true;
            me0.guardT = 1;
            me0.aimBlend = 0;
            me0.bowDrawing = false;
            me0.expression = null;
            for (let i = 0; i < 12; i++) pushGif('blockGif', i, () => {});
            me0.blocking = false;
            me0.guardT = 0;
            if (who === 'ranger') {
              me0.bowDrawing = true;
              for (let i = 0; i < 16; i++) {
                pushGif('bowGif', i, o => {
                  o.bowDraw = (i / 15) * 0.55;
                  o.bowDrawing = true;
                  o.still = true;
                });
              }
              me0.bowDrawing = false;
              me0.bowDraw = 0;
            }
            if (who === 'engineer') {
              const holdGun = me0.eq.weapon;
              me0.eq.weapon = 'musket';
              me0.reloads = me0.reloads || {};
              for (let i = 0; i < 8; i++) {
                pushGif('gunGif', i, o => {
                  o.aimBlend = i / 7;
                  o.still = true;
                  o.firedAt = -1;
                  o.reloading = false;
                  o.reloadLeft = 0;
                  o.reloads = {};
                });
              }
              pushGif('gunGif', 8, o => {
                o.aimBlend = 1;
                o.firedAt = time;
                o.still = true;
                o.reloads = {};
              });
              for (let i = 0; i < 7; i++) {
                pushGif('gunGif', 9 + i, o => {
                  o.aimBlend = 0;
                  o.firedAt = -1;
                  o.reloading = false;
                  o.reloadLeft = 0;
                  o.reloads = {};
                  o.still = true;
                });
              }
              me0.reloading = false;
              me0.reloadLeft = 0;
              me0.reloads = {};
              me0.aimBlend = 0;
              me0.eq.weapon = holdGun;
            }
            if (who === 'knight') {
              const holdW = me0.eq.weapon;
              me0.eq.weapon = 'crossbow';
              for (let i = 0; i < 12; i++) {
                pushGif('crossbowGif', i, o => {
                  o.still = true;
                  o.atk = null;
                  o.aimBlend = 0;
                });
              }
              me0.eq.weapon = 'knight_claymore';
              me0.still = false;
              try {
                me0.atk = null;
                me0.combo = null;
                startSwing(me0, 'right');
              } catch (_) {}
              for (let i = 0; i < 16; i++) {
                pushGif('twohandGif', i, o => {
                  o.still = false;
                  if (o.atk) {
                    const tot = o.atk.wind + o.atk.strike + o.atk.rec;
                    o.atk.t = (i / 15) * tot;
                    o.atk.fig = o.atk.fig || true;
                  }
                });
              }
              me0.atk = null;
              me0.eq.weapon = holdW;
              const holdBody = me0.eq.body;
              me0.eq.body = ladder[5] || holdBody;
              me0.still = false;
              me0.bobWalk = true;
              me0.sprint = false;
              for (let i = 0; i < 24; i++) {
                const u = i / 24;
                pushGif(
                  't5walkGif',
                  i,
                  o => {
                    o.leftStep = u >= 0.5;
                    o.stride = (u % 0.5) * 2 * AUD.stepDistance;
                    o.bobWalk = true;
                    o.still = false;
                    o.atk = null;
                  },
                  { tier: 5 }
                );
              }
              me0.eq.body = holdBody;
              me0.bobWalk = false;
              me0.stride = 0;
              // Blends: same me0, sequential clocks, web WeakMap + compose-doll clip state.
              const stepU = (o, i, n) => {
                const u = (i % n) / n;
                o.leftStep = u >= 0.5;
                o.stride = (u % 0.5) * 2 * AUD.stepDistance;
                o.bobWalk = true;
                o.still = false;
                o.sprint = false;
              };
              me0.blocking = false;
              me0.guardT = 0;
              me0.hurtT = 0;
              me0.flash = 0;
              me0.atk = null;
              me0.combo = null;
              me0.face = face;
              me0.gaze = face;
              for (let i = 0; i < 8; i++) {
                pushGif('walkAtkGif', i, o => {
                  stepU(o, i, 8);
                  o.atk = null;
                });
              }
              try {
                me0.atk = null;
                me0.combo = null;
                startSwing(me0, 'right');
              } catch (_) {}
              for (let i = 0; i < 16; i++) {
                pushGif('walkAtkGif', 8 + i, o => {
                  stepU(o, 8 + i, 8);
                  if (o.atk) {
                    const tot = o.atk.wind + o.atk.strike + o.atk.rec;
                    o.atk.t = (i / 15) * tot;
                    o.atk.fig = o.atk.fig || true;
                  }
                });
              }
              me0.atk = null;
              me0.combo = null;
              try {
                startSwing(me0, 'right');
              } catch (_) {}
              for (let i = 0; i < 12; i++) {
                pushGif('atkWalkGif', i, o => {
                  o.bobWalk = false;
                  o.still = false;
                  o.stride = 0;
                  if (o.atk) {
                    const tot = o.atk.wind + o.atk.strike + o.atk.rec;
                    o.atk.t = (i / 11) * tot;
                    o.atk.fig = o.atk.fig || true;
                  }
                });
              }
              me0.atk = null;
              for (let i = 0; i < 12; i++) {
                pushGif('atkWalkGif', 12 + i, o => {
                  stepU(o, i, 12);
                  o.atk = null;
                });
              }
              me0.atk = null;
              me0.blocking = false;
              me0.guardT = 0;
              for (let i = 0; i < 8; i++) {
                pushGif('walkBlockGif', i, o => {
                  stepU(o, i, 8);
                  o.blocking = false;
                  o.guardT = 0;
                });
              }
              for (let i = 0; i < 12; i++) {
                pushGif('walkBlockGif', 8 + i, o => {
                  stepU(o, 8 + i, 8);
                  o.blocking = true;
                  o.guardT = Math.min(1, (i + 1) / 4);
                });
              }
              me0.blocking = false;
              me0.guardT = 0;
              for (let i = 0; i < 16; i++) {
                pushGif('walkHitGif', i, o => {
                  stepU(o, i, 16);
                  o.hurtT = i >= 6 && i < 12 ? 0.28 : 0;
                  o.flash = o.hurtT > 0 ? 0.55 : 0;
                });
              }
              me0.hurtT = 0;
              me0.flash = 0;
              for (let i = 0; i < 16; i++) {
                pushGif('walkTurnGif', i, o => {
                  stepU(o, i, 16);
                  o.face = face + (i / 15) * Math.PI * 0.5;
                  o.gaze = o.face;
                });
              }
              me0.face = face;
              me0.gaze = face;
              me0.bobWalk = false;
              me0.stride = 0;
            }
            if (who === 'mage' || who === 'cleric') {
              for (let i = 0; i < 12; i++) {
                pushGif('castGif', i, o => {
                  o.expression = 'aim';
                  o.aimBlend = 1;
                  o.still = true;
                });
              }
              me0.expression = null;
              me0.aimBlend = 0;
            }
          }
          moments.push({ cid: who, gender: g.tag, shots, gif });
        }
      }
      snapIdentityWeapon('sword', false);
      snapIdentityWeapon('dagger', false);
      snapIdentityWeapon('axe', false);
      snapIdentityWeapon('axe', true);
      snapIdentityWeapon('mace', false);
      snapIdentityWeapon('mace', true);
      snapIdentityWeapon('book', false);
      snapIdentityWeapon('staff', true);
      snapIdentityWeapon('fist', false);
      snapIdentityWeapon('crossbow', true);
      snapIdentityWeapon('musket', true);
      snapIdentityWeapon('bow', true, 0);
      snapIdentityWeapon('bow', true, 0.25);
      snapIdentityWeapon('bow', true, 0.5);
      snapIdentityWeapon('bow', true, 0.75);
      snapIdentityWeapon('bow', true, 1);
      for (const [id, it] of Object.entries(IT)) {
        if (!it || it.type !== 'weapon' || !it.shape) continue;
        if (it.shape === 'bow') {
          for (const d of QUICK ? [0] : [0, 0.25, 0.5, 0.75, 1])
            snapIdentityWeapon(it.shape, !!it.twoHanded, d, it.color, id);
        } else {
          snapIdentityWeapon(it.shape, !!it.twoHanded, 0, it.color, id);
        }
      }
      if (!QUICK && !PARTY && LOOK_REPACK) {
        const hairIds = LOOK_IDS.hair;
        const mouthIds = LOOK_IDS.mouth;
        const beardIds = LOOK_IDS.beard;
        const eyeIds = LOOK_IDS.eyes;
        const captureLooks = (kind, ids, gender, prefix) => {
          const me = makeMember({ cid: 'knight', gender, hair: prefix + 'spiky' }, true);
          me.ai = false;
          me.inspectAllViews = false;
          me.eq = me.eq || {};
          for (const id of ids) {
            if (prefix && !String(id).startsWith(prefix)) continue;
            if (kind === 'hair') me.hair = id;
            if (kind === 'eyes') me.eyes = id;
            if (kind === 'mouth') me.mouth = id;
            if (kind === 'mouth' && window.__dollMouthMood) {
              /* mood suffix is applied in __dollGot */
            }
            if (kind === 'beard') me.beard = id;
            window.__dollLook = id;
            window.__dollGender = prefix === 'f_' ? 'f' : 'm';
            for (const view of VIEWS) {
              const face = (view - 1) * (Math.PI / 4);
              me.face = face;
              me.gaze = face;
              mouse.sx = toScreen(Math.cos(face) * 4, Math.sin(face) * 4).x;
              mouse.sy = toScreen(Math.cos(face) * 4, Math.sin(face) * 4).y;
              window.__dollView = view;
              time = 1.6;
              Dolls.prepare(me);
              snapBody('look', me);
            }
          }
          window.__dollLook = null;
        };
        captureLooks('hair', hairIds, 'Male', 'm_');
        captureLooks('hair', hairIds, 'Female', 'f_');
        captureLooks('mouth', mouthIds, 'Male', '');
        captureLooks('beard', beardIds, 'Male', '');
        captureLooks('eyes', eyeIds, 'Male', '');
      }
      // Web's real open / hurt mouths (cavity + teeth), not a scaled closed line.
      const packMouthMoods = () => {
        for (const g of GENDERS) {
          const me = makeMember({ cid: 'knight', gender: g.gender, hair: CLASS_HAIR.knight[g.tag] }, true);
          me.ai = false;
          me.inspectAllViews = false;
          window.__dollKey = `knight_${g.tag}_1_2`;
          window.__dollGender = g.tag;
          window.__dollLook = null;
          window.__dollCid = 'knight';
          for (const mood of ['attack', 'hurt']) {
            me.expression = mood;
            window.__dollMouthMood = mood;
            for (const view of VIEWS) {
              const fce = (view - 1) * (Math.PI / 4);
              me.face = fce;
              me.gaze = fce;
              window.__dollView = view;
              time = 1.6;
              Dolls.prepare(me);
              snapBody('mouthmood', me);
            }
          }
          me.expression = null;
        }
        const mouthIds = LOOK_IDS.mouth;
        for (const mood of ['attack', 'hurt']) {
          window.__dollMouthMood = mood;
          const me = makeMember({ cid: 'knight', gender: 'Male', hair: 'm_spiky' }, true);
          me.ai = false;
          me.expression = mood;
          window.__dollKey = 'knight_m_1_2';
          window.__dollCid = 'knight';
          for (const id of mouthIds) {
            me.mouth = id;
            me.gender = String(id).startsWith('f_') ? 'Female' : 'Male';
            window.__dollLook = id;
            window.__dollGender = String(id).startsWith('f_') ? 'f' : 'm';
            for (const view of QUICK ? [2] : VIEWS) {
              const fce = (view - 1) * (Math.PI / 4);
              me.face = fce;
              me.gaze = fce;
              window.__dollView = view;
              time = 1.6;
              Dolls.prepare(me);
              snapBody('look', me);
            }
          }
        }
        window.__dollMouthMood = '';
        window.__dollLook = null;
      };
      packMouthMoods();
      return { parts, moments, allShots };
    },
    {
      SPECS,
      GENDERS,
      CLASS_HAIR,
      VIEWS,
      FIGURE,
      QUICK,
      OUTFITS,
      PARTY,
      PARTY_WHO,
      FRAME_W,
      FRAME_H,
      FRAME_PAD,
      LOOK_IDS,
      LOOK_REPACK: process.env.DOLL_LOOK_REPACK === '1',
    }
  );

  writeWeaponAnims();
  const compare = require('./roblox-doll-compare');
  const pics = [];
  for (const [key, im] of Object.entries(captured.parts)) {
    const buf = Buffer.from(im.url.split(',')[1], 'base64');
    const raw = decodePng(buf, im.w, im.h);
    if (!raw) continue;
    const ident = key.match(/^weaponid_(.+)$/);
    const face = key.match(/^face_(eyes|brows|mouth)_(.+)$/);
    const lookCell = key.match(/^look_(hair|eyes|mouth|beard)_(.+)_(\d+)(_open|_hurt)?$/);
    const kind = ident ? 'weapon-id' : lookCell ? lookCell[1] : face ? face[1] : key.split('_').pop();
    const crop = cropRgba(raw, im.w, im.h, kind === 'eyes' ? 6 : 16);
    if (crop.empty) continue;
    let ox, oy, k;
    if (ident && im.picX != null) {
      k = im.k || FIGURE;
      ox = im.picX - crop.x;
      oy = im.picY - crop.y;
    } else {
      const packed = packedOrigin(kind, crop);
      ox = packed.ox;
      oy = packed.oy;
      k = FIGURE;
    }
    let name = 'doll_' + key;
    if (ident) {
      const sh = ident[1];
      name = sh.startsWith('bow_') ? 'doll_weapon_' + sh : 'doll_weapon_' + sh;
    } else if (lookCell) {
      name = `doll_look_${lookCell[1]}_${lookCell[2]}_${lookCell[3]}${lookCell[4] || ''}`;
    } else if (face) {
      name = 'doll_face_' + face[1] + '_' + face[2];
    }
    pics.push({ name, w: crop.w, h: crop.h, x: ox, y: oy, k, px: crop.px });
  }
  const atlasNow = compare.parseAtlas();
  const haveDoll = Object.keys(atlasNow).some(n => n.startsWith('doll_knight_'));
  const newPics = pics.filter(p => !atlasNow[p.name]);
  // Knight identity swords: web #337 slim+longer cells replace the fat packed ones (same names).
  const REPLACE_WEAPONS = new Set(
    [
      'iron_sword',
      'steel_sword',
      'knight_arming_sword',
      'knight_longsword',
      'knight_bastard_sword',
      'knight_claymore',
      'knight_greatsword',
      'knight_flamberge',
      'knight_silver_greatsword',
      'knight_mythril_zweihander',
    ].map(id => 'doll_weapon_' + id)
  );
  const replacePics = pics.filter(p => REPLACE_WEAPONS.has(p.name));
  const toPack = [...newPics];
  for (const p of replacePics) if (!toPack.includes(p)) toPack.push(p);
  const wantPack = process.argv.includes('--pack') || !haveDoll || toPack.length > 0;
  console.log(
    `captured ${Object.keys(captured.parts).length} unique parts, ${newPics.length} new + ${replacePics.length} knight-sword replace of ${pics.length}${wantPack ? '' : ' (skip: atlas already has doll cells)'}`
  );
  const packed =
    wantPack && toPack.length
      ? appendDollPics(toPack)
      : {
          nNew: 0,
          total: +(fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8').match(/sheets = (\d+)/) || [null, 0])[1],
          first: 0,
          bytes: 0,
        };
  console.log(
    `doll sheets ${packed.nNew} first=${packed.first} total=${packed.total} rgba ${(packed.bytes / 1e6).toFixed(2)} MB`
  );
  if (wantPack) {
    const aliased = aliasHeadLooks();
    console.log(`head-space look aliases ${aliased}`);
    const weaponAlias = aliasWeaponPics();
    console.log(`weapon id aliases ${weaponAlias}`);
  }

  const jobs = (captured.allShots || []).filter(s => s.input && s.opts);
  compare.writeJobs(
    jobs.map((s, i) => ({
      jobName: `${s.cid}_${s.gender}_${s.label}_${i}`,
      input: s.input,
      opts: Object.assign({}, s.opts, {
        bodyView: s.web && s.web.bodyView,
        headView: s.web && s.web.headView,
      }),
      state: s.web ? { body: s.web.bodyView, head: s.web.headView, turn: 0, turnAt: 0 } : s.state,
    }))
  );
  console.log(`luau compose ${jobs.length} jobs`);
  const plans = compare.runLuau();
  const atlasPics = compare.parseAtlas();
  const first = plans[0];
  if (first) {
    console.log('first plan', first.name, 'layers', first.count, 'missing', first.missing.join('; '));
    for (const layer of first.layers) {
      console.log(
        `  ${layer.kind} ${layer.pic} px=${layer.px.toFixed(1)} py=${layer.py.toFixed(1)} ang=${layer.angle.toFixed(3)} sx=${layer.sx.toFixed(3)} sy=${layer.sy.toFixed(3)}`
      );
    }
  }
  const report = [];
  const planByName = new Map(plans.map(p => [p.name, p]));
  jobs.forEach((shot, i) => {
    if (i % 25 === 0) console.log(`stamp ${i + 1}/${jobs.length}`);
    const name = `${shot.cid}_${shot.gender}_${shot.label}_${i}`;
    const plan = planByName.get(name);
    const live = decodePng(Buffer.from(shot.url.split(',')[1], 'base64'), shot.w, shot.h);
    let dollPx = Buffer.alloc(shot.w * shot.h * 4);
    if (plan) {
      dollPx = compare.stampPlan(plan, atlasPics, shot.w, shot.h);
      if (shot.input && shot.input.hurt) {
        // Web flashing(): add the body to itself at 0.55 (lighter).
        for (let i = 0; i < dollPx.length; i += 4) {
          if (dollPx[i + 3] < 8) continue;
          dollPx[i] = Math.min(255, dollPx[i] + Math.floor(dollPx[i] * 0.55));
          dollPx[i + 1] = Math.min(255, dollPx[i + 1] + Math.floor(dollPx[i + 1] * 0.55));
          dollPx[i + 2] = Math.min(255, dollPx[i + 2] + Math.floor(dollPx[i + 2] * 0.55));
        }
      }
      for (const m of plan.missing)
        report.push({
          cid: shot.cid,
          gender: shot.gender,
          label: shot.label,
          missing: m,
          max: 255,
          miss: 1,
          outline: 0,
          px: 0,
          tier: shot.tier,
          view: shot.view,
        });
    }
    const png = compare.rgbaToPng(dollPx, shot.w, shot.h);
    shot.dollUrl = 'data:image/png;base64,' + png.toString('base64');
    const web = shot.web || {};
    const setupFail = [];
    if (plan && web.bodyView != null && plan.bodyView !== web.bodyView)
      setupFail.push(`bodyView web ${web.bodyView} doll ${plan.bodyView}`);
    if (plan && web.headView != null && plan.headView !== web.headView)
      setupFail.push(`headView web ${web.headView} doll ${plan.headView}`);
    if (plan && web.blink != null && !!plan.blink !== !!web.blink)
      setupFail.push(`blink web ${web.blink} doll ${plan.blink}`);
    if (web.hair && shot.opts && shot.opts.hair && web.hair !== shot.opts.hair)
      setupFail.push(`hair web ${web.hair} doll ${shot.opts.hair}`);
    if (web.weapon && shot.input && shot.input.weaponId && web.weapon !== shot.input.weaponId)
      setupFail.push(`weapon web ${web.weapon} doll ${shot.input.weaponId}`);
    if (setupFail.length) {
      report.push({
        cid: shot.cid,
        gender: shot.gender,
        label: shot.label,
        tier: shot.tier || 1,
        view: shot.view || 2,
        max: 0,
        miss: 0,
        outline: 0,
        px: 0,
        setup: setupFail.join('; '),
        skipped: true,
      });
      return;
    }
    const m = mismatch(live, dollPx);
    const artToDest = (x, y) => ({ x: x * FIGURE + FRAME_PAD, y: y * FIGURE + FRAME_PAD });
    let handErr = null,
      tipErr = null,
      hand1Err = null,
      hand2Err = null,
      spanErr = null,
      angErr = null;
    const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    if (plan && plan.gripX != null && web.handX != null) {
      const dh = artToDest(plan.gripX, plan.gripY);
      const dt = artToDest(plan.tipX, plan.tipY);
      handErr = Math.hypot(dh.x - web.handX, dh.y - web.handY);
      tipErr = Math.hypot(dt.x - web.tipX, dt.y - web.tipY);
      if (plan.hand1X != null && web.hand1X != null) {
        const d1 = artToDest(plan.hand1X, plan.hand1Y);
        hand1Err = Math.hypot(d1.x - web.hand1X, d1.y - web.hand1Y);
      }
      if (plan.hand2X != null && web.hand2X != null) {
        const d2 = artToDest(plan.hand2X, plan.hand2Y);
        hand2Err = Math.hypot(d2.x - web.hand2X, d2.y - web.hand2Y);
      }
      if (plan.span != null && web.span != null) {
        spanErr = Math.abs(plan.span * FIGURE - web.span);
      }
      if (plan.ang != null && web.ang != null) {
        angErr = Math.abs(angDiff(plan.ang, web.ang));
      }
    }
    report.push({
      cid: shot.cid,
      gender: shot.gender,
      label: shot.label,
      tier: shot.tier || 1,
      view: shot.view || 2,
      bodyView: plan && plan.bodyView,
      headView: plan && plan.headView,
      webBody: web.bodyView,
      webHead: web.headView,
      shape: web.shape,
      twoHanded: web.twoHanded,
      handErr,
      tipErr,
      hand1Err,
      hand2Err,
      spanErr,
      angErr,
      webHand: web.handX != null ? [web.handX, web.handY] : null,
      dollHand: plan && plan.gripX != null ? artToDest(plan.gripX, plan.gripY) : null,
      webTip: web.tipX != null ? [web.tipX, web.tipY] : null,
      dollTip: plan && plan.tipX != null ? artToDest(plan.tipX, plan.tipY) : null,
      ...m,
    });
  });
  report.sort((a, b) => (b.miss || 0) - (a.miss || 0) || (b.max || 0) - (a.max || 0));
  fs.writeFileSync(path.join(ART, 'doll-mismatch.json'), JSON.stringify(report, null, 2));
  const skipped = report.filter(r => r.skipped);
  if (skipped.length) {
    console.log(`setup skipped ${skipped.length} (views/hair/blink/weapon disagreed):`);
    for (const row of skipped.slice(0, 20)) console.log(`  ${row.cid} ${row.gender} ${row.label}: ${row.setup}`);
  }
  console.log('mismatch worst-first (no averages):');
  for (const row of report.slice(0, 40)) {
    console.log(
      `  ${row.cid} ${row.gender} t${row.tier || 1} v${row.view || 2} ${row.label}: max ${row.max} miss ${row.miss} outline ${row.outline}${row.missing ? ' MISSING ' + row.missing : ''}`
    );
  }
  console.log(`... ${report.length} rows total`);
  const motion = {};
  const byShape = {};
  const deg = r => (r * 180) / Math.PI;
  for (const row of report) {
    if (row.handErr == null && row.tipErr == null && row.hand2Err == null) continue;
    const action = String(row.label).replace(/Gif$/, '').replace(/\d+$/, '');
    const key = `${row.cid} ${action}`;
    const cur = motion[key] || { cid: row.cid, action, hand: 0, hand1: 0, hand2: 0, tip: 0, span: 0, ang: 0, n: 0 };
    cur.hand = Math.max(cur.hand, row.handErr || 0);
    cur.hand1 = Math.max(cur.hand1, row.hand1Err || 0);
    cur.hand2 = Math.max(cur.hand2, row.hand2Err || 0);
    cur.tip = Math.max(cur.tip, row.tipErr || 0);
    cur.span = Math.max(cur.span, row.spanErr || 0);
    cur.ang = Math.max(cur.ang, row.angErr || 0);
    cur.n += 1;
    motion[key] = cur;
    const sh = row.shape || 'unknown';
    const bucket = byShape[sh] || { shape: sh, hand1: 0, hand2: 0, span: 0, ang: 0, n: 0 };
    bucket.hand1 = Math.max(bucket.hand1, row.hand1Err || 0);
    bucket.hand2 = Math.max(bucket.hand2, row.hand2Err || 0);
    bucket.span = Math.max(bucket.span, row.spanErr || 0);
    bucket.ang = Math.max(bucket.ang, row.angErr || 0);
    bucket.n += 1;
    byShape[sh] = bucket;
  }
  const motionRows = Object.values(motion).sort((a, b) => b.tip - a.tip || b.hand - a.hand);
  const shapeRows = Object.values(byShape).sort((a, b) => a.shape.localeCompare(b.shape));
  fs.writeFileSync(
    path.join(ART, 'doll-motion.json'),
    JSON.stringify({ motion: motionRows, byShape: shapeRows }, null, 2)
  );
  console.log('worst weapon-tip / both-hands / size / angle (dest px, FIGURE=2 padded frame):');
  for (const row of motionRows) {
    console.log(
      `  ${row.cid} ${row.action}: tip ${row.tip.toFixed(1)}  grip ${row.hand.toFixed(1)}  hand1 ${row.hand1.toFixed(1)}  hand2 ${row.hand2.toFixed(1)}  span ${row.span.toFixed(1)}  ang ${deg(row.ang).toFixed(1)}deg  (${row.n})`
    );
  }
  console.log('per weapon shape (hand1 / hand2 / span px / ang deg):');
  for (const row of shapeRows) {
    console.log(
      `  ${row.shape}: hand1 ${row.hand1.toFixed(1)}  hand2 ${row.hand2.toFixed(1)}  span ${row.span.toFixed(1)}  ang ${deg(row.ang).toFixed(1)}deg  (${row.n})`
    );
  }

  const gifSets = {};
  for (const set of captured.moments) gifSets[`${set.cid}-${set.gender}`] = set;
  try {
    writeGifs(gifSets);
  } catch (e) {
    console.log('writeGifs', e && e.message);
  }
  try {
    writeOutfitSheet(captured.allShots || []);
  } catch (e) {
    console.log('writeOutfitSheet', e && e.message);
  }
  try {
    writeGrids(captured.moments);
  } catch (e) {
    console.log('writeGrids', e && e.message);
  }
  try {
    writeCloseups(report, jobs);
  } catch (e) {
    console.log('writeCloseups', e && e.message);
  }

  const beforeSheets = packed.total;
  let strip = {
    dropped: 0,
    kept: 0,
    sheets: packed.total,
    bytes: packed.bytes,
    keepIdle: [],
    dropSample: [],
  };
  if (!QUICK && !PARTY && wantPack) {
    strip = compare.stripPartyFilms(pack, writeNamedSheet);
    console.log(
      `stripped ${strip.dropped} party films, kept ${strip.kept} pics, sheets ${strip.sheets}, rgba ${(strip.bytes / 1e6).toFixed(2)} MB`
    );
    console.log('kept idle sample', strip.keepIdle.join(', '));
    console.log('dropped sample', strip.dropSample.join(', '));
  } else {
    console.log('quick run: not stripping party films');
  }

  const check = {
    parts: pics.length,
    sheets: packed.nNew,
    atlasSheets: strip.sheets,
    firstSheet: packed.first,
    worstMax: Math.max(0, ...report.filter(r => !r.missing).map(r => r.max)),
    worstMiss: Math.max(0, ...report.map(r => r.miss || 0)),
    rows: report.length,
    filmsDropped: strip.dropped,
    filmsKept: strip.kept,
  };
  fs.writeFileSync(path.join(OUT, 'DollCheck.luau'), NOTE + 'return ' + luau(check) + '\n');

  if (lab.errors.length) console.log('page errors', lab.errors.slice(0, 5));
  await lab.close();
  return check;
}

function pngReader() {
  return { PNG: null };
}

function decodePng(buf, w, h) {
  return decodePngFallback(buf, w, h);
}

function decodePngFallback(buf, w, h) {
  const tmp = path.join('/tmp', 'doll-frame.png');
  const raw = path.join('/tmp', `doll-frame-${w}x${h}.rgba`);
  fs.writeFileSync(tmp, buf);
  execFileSync('python3', [
    '-c',
    `from PIL import Image; im=Image.open(${JSON.stringify(tmp)}).convert("RGBA"); open(${JSON.stringify(raw)},"wb").write(im.tobytes())`,
  ]);
  return fs.readFileSync(raw);
}

function composeShot(shot) {
  const url = shot.dollUrl || shot.url;
  const px = decodePng(Buffer.from(url.split(',')[1], 'base64'), shot.w, shot.h);
  return { px, url, w: shot.w, h: shot.h };
}

function writeGifs(gifSets) {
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
    im = im.convert("RGBA")
    bg = Image.new("RGB", (im.width, im.height + 18), (24, 20, 18))
    bg.paste(im.convert("RGB"), (0, 18), im)
    d = ImageDraw.Draw(bg)
    d.text((4, 2), label, fill=(240, 230, 210), font=font)
    return bg

manifest = json.load(open("/tmp/doll-gifs.json"))
out = "/tmp/dollgifs"
os.makedirs(out, exist_ok=True)
os.makedirs(art, exist_ok=True)
for name, spec in manifest.items():
    frames = []
    for fr in spec["frames"]:
        live = load_url(fr["live"])
        doll = load_url(fr.get("doll") or fr["live"])
        live = live.resize((live.width*2, live.height*2), Image.NEAREST)
        doll = doll.resize((doll.width*2, doll.height*2), Image.NEAREST)
        pair = Image.new("RGB", (live.width*2 + 8, live.height + 18), (18, 16, 14))
        a = pad(live, "web live (weapon)")
        b = pad(doll, "Roblox Doll.plan + showDoll")
        pair.paste(a, (0, 0))
        pair.paste(b, (live.width + 8, 0))
        frames.append(pair)
    if frames:
        path = os.path.join(out, name)
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=33, loop=0)
        print("gif", name, len(frames), "frames")
        dest = os.path.join(art, name.replace(".gif", "-pose.gif") if os.path.exists(os.path.join(art, name)) else name)
        try:
            import shutil
            shutil.copy2(path, dest)
            print("copied", dest)
        except OSError as e:
            print("copy skipped", dest, e)
`;
  const clips = {
    walkGif: 'walk',
    runGif: 'run',
    turnGif: 'turn',
    atkGif: 'attack',
    blockGif: 'block',
    bowGif: 'bow',
    gunGif: 'gun',
    castGif: 'cast',
    crossbowGif: 'crossbow',
    twohandGif: 'twohand',
    t5walkGif: 't5walk',
    walkAtkGif: 'walkatk',
    atkWalkGif: 'atkwalk',
    walkBlockGif: 'walkblock',
    walkHitGif: 'walkhit',
    walkTurnGif: 'walkturn',
  };
  const manifest = {};
  for (const [key, set] of Object.entries(gifSets)) {
    if (!set.gif || !set.gif.length) continue;
    const by = {};
    for (const fr of set.gif) {
      const clip = clips[fr.label] || 'walk';
      (by[clip] = by[clip] || []).push({ live: fr.url, doll: fr.dollUrl || fr.url });
    }
    for (const [clip, frames] of Object.entries(by)) {
      manifest[`doll-${key}-${clip}.gif`] = { frames };
    }
    const want = set.shots.filter(s =>
      ['stand', 'walk', 'run', 'cut0', 'cast', 'crouch', 'block', 'slide', 'getup', 'down'].includes(s.label)
    );
    if (want.length) {
      manifest[`doll-${key}-moments.gif`] = {
        frames: want.map(s => ({ live: s.url, doll: s.dollUrl || s.url })),
      };
    }
  }
  fs.writeFileSync('/tmp/doll-gifs.json', JSON.stringify(manifest));
  fs.writeFileSync('/tmp/doll-gifs.py', py);
  execFileSync('python3', ['/tmp/doll-gifs.py'], { stdio: 'inherit' });
}

function writeOutfitSheet(shots) {
  const want = /^(stand|walk|atk|block)_t([2-5])$/;
  const rows = shots.filter(s => want.test(s.label) && s.url && s.dollUrl);
  if (!rows.length) {
    console.log('outfit sheet: no T2–T5 stand/walk/atk/block shots');
    return;
  }
  const py = `
import json, os, io, base64, re
from PIL import Image, ImageDraw, ImageFont
art = ${JSON.stringify(ART)}
font = ImageFont.load_default()
shots = json.load(open("/tmp/doll-outfits.json"))
def load(url, size):
    im = Image.open(io.BytesIO(base64.b64decode(url.split(",",1)[1]))).convert("RGBA")
    return im.resize(size, Image.NEAREST)
poses = ["stand", "walk", "atk", "block"]
classes = []
seen = []
for s in shots:
    k = (s["cid"], s["gender"])
    if k not in seen:
        seen.append(k)
        classes.append(k)
dw, dh = 96, 144
pair_w = dw * 2 + 6
tier_w = pair_w + 10
row_h = dh + 14
head = 28
label_w = 88
im = Image.new("RGB", (label_w + tier_w * 4 + 8, head + 18 + row_h * len(classes) * 4), (20, 16, 14))
d = ImageDraw.Draw(im)
d.text((8, 4), "T2-T5 outfits  web | Roblox    columns T2 T3 T4 T5    rows class/gender x stand walk attack block", fill=(240,230,210), font=font)
for ti, tier in enumerate([2,3,4,5]):
    d.text((label_w + ti * tier_w, 16), "T" + str(tier) + " web|Roblox", fill=(200,190,170), font=font)
by = {}
for s in shots:
    m = re.match(r"^(stand|walk|atk|block)_t([2-5])$", s["label"])
    if not m: continue
    by[(s["cid"], s["gender"], int(m.group(2)), m.group(1))] = s
ri = 0
for cid, gender in classes:
    for pose in poses:
        y = head + 18 + ri * row_h
        d.text((4, y + dh // 2 - 6), f"{cid[:5]} {gender}", fill=(210,200,180), font=font)
        d.text((4, y + dh // 2 + 6), pose, fill=(180,170,150), font=font)
        for ti, tier in enumerate([2,3,4,5]):
            s = by.get((cid, gender, tier, pose))
            x = label_w + ti * tier_w
            if not s: continue
            live = load(s["url"], (dw, dh))
            doll = load(s.get("doll") or s["url"], (dw, dh))
            im.paste(live.convert("RGB"), (x, y), live)
            im.paste(doll.convert("RGB"), (x + dw + 4, y), doll)
        ri += 1
path = os.path.join(art, "doll-t2-t5-outfits.png")
im.save(path)
print("outfit sheet", path, "rows", ri)
`;
  fs.writeFileSync(
    '/tmp/doll-outfits.json',
    JSON.stringify(
      rows.map(s => ({
        cid: s.cid,
        gender: s.gender,
        label: s.label,
        url: s.url,
        doll: s.dollUrl,
      }))
    )
  );
  fs.writeFileSync('/tmp/doll-outfits.py', py);
  execFileSync('python3', ['/tmp/doll-outfits.py'], { stdio: 'inherit' });
}

function writeGrids(moments) {
  const py = `
import json, os, io, base64
from PIL import Image, ImageDraw, ImageFont
art = ${JSON.stringify(ART)}
font = ImageFont.load_default()
sets = json.load(open(os.path.join(art, "doll-grids.json")))
def load(url):
    return Image.open(io.BytesIO(base64.b64decode(url.split(",",1)[1]))).convert("RGBA")
for name, shots in sets.items():
    if not shots: continue
    w, h = shots[0]["w"], shots[0]["h"]
    pair_w = w * 2 + 8
    cols = min(4, max(1, len(shots)))
    rows = (len(shots) + cols - 1) // cols
    im = Image.new("RGB", (cols * (pair_w+8) + 8, rows * (h+28) + 28), (22, 18, 16))
    d = ImageDraw.Draw(im)
    d.text((8, 4), name + " — web | Doll.plan, whole figure", fill=(240,230,210), font=font)
    for i, s in enumerate(shots):
        r, c = divmod(i, cols)
        live = load(s["url"]).resize((w, h), Image.NEAREST)
        doll = load(s.get("doll") or s["url"]).resize((w, h), Image.NEAREST)
        x, y = 8 + c*(pair_w+8), 24 + r*(h+28)
        im.paste(live.convert("RGB"), (x, y), live)
        im.paste(doll.convert("RGB"), (x + w + 8, y), doll)
        d.text((x, y+h+2), s["label"], fill=(220,210,190), font=font)
    im.save(os.path.join(art, name + ".png"))
    print("grid", name)
`;
  const grids = {};
  for (const set of moments) {
    grids[`doll-${set.cid}-${set.gender}-moments`] = set.shots.map(s => ({
      url: s.url,
      doll: s.dollUrl || s.url,
      label: s.label,
      w: s.w || FRAME_W,
      h: s.h || FRAME_H,
    }));
  }
  fs.writeFileSync(path.join(ART, 'doll-grids.json'), JSON.stringify(grids));
  fs.writeFileSync('/tmp/doll-grids.py', py);
  execFileSync('python3', ['/tmp/doll-grids.py'], { stdio: 'inherit' });
}

function writeCloseups(report, jobs) {
  const py = `
import json, os, io, base64
from PIL import Image, ImageDraw, ImageFont
art = ${JSON.stringify(ART)}
font = ImageFont.load_default()
data = json.load(open(os.path.join(art, "doll-closeups.json")))
def load(url):
    return Image.open(io.BytesIO(base64.b64decode(url.split(",",1)[1]))).convert("RGBA")

def sheet(rows, path, title, cols=2):
    if not rows: return
    live0 = load(rows[0]["live"])
    w, h = live0.width * 2, live0.height * 2
    pair_w = w * 2 + 12
    rows_n = (len(rows) + cols - 1) // cols
    im = Image.new("RGB", (cols * (pair_w + 8) + 8, rows_n * (h + 28) + 32), (20, 16, 14))
    d = ImageDraw.Draw(im)
    d.text((8, 4), title, fill=(240,230,210), font=font)
    for i, s in enumerate(rows):
        live = load(s["live"]).resize((w, h), Image.NEAREST)
        doll = load(s["doll"]).resize((w, h), Image.NEAREST)
        r, c = divmod(i, cols)
        x, y = 8 + c * (pair_w + 8), 24 + r * (h + 28)
        im.paste(live.convert("RGB"), (x, y), live)
        im.paste(doll.convert("RGB"), (x + w + 8, y), doll)
        d.text((x, y + h + 2), s["label"], fill=(220,210,190), font=font)
    im.save(os.path.join(art, path))
    print("sheet", path, len(rows))

sheet(data.get("classes") or [], "doll-4x-classes.png", "4x web | Doll.plan — every class, whole figure", 2)
sheet(data.get("worst") or [], "doll-4x-closeups.png", "4x web vs Doll.plan (worst miss first)", 2)
`;
  const classes = [];
  const seen = new Set();
  for (const s of jobs) {
    if (s.label !== 'stand' || (s.tier && s.tier !== 1)) continue;
    const k = s.cid + '_' + s.gender;
    if (seen.has(k) || !s.dollUrl) continue;
    seen.add(k);
    classes.push({ live: s.url, doll: s.dollUrl, label: `${s.cid} ${s.gender} stand` });
  }
  const worst = [];
  for (const r of report.filter(x => !x.missing && !x.skipped).slice(0, 8)) {
    const shot = jobs.find(s => s.cid === r.cid && s.gender === r.gender && s.label === r.label && s.dollUrl);
    if (!shot) continue;
    worst.push({ live: shot.url, doll: shot.dollUrl, label: `${r.cid} ${r.gender} ${r.label} miss ${r.miss}` });
  }
  fs.writeFileSync(path.join(ART, 'doll-closeups.json'), JSON.stringify({ classes, worst }));
  fs.writeFileSync('/tmp/doll-closeups.py', py);
  try {
    execFileSync('python3', ['/tmp/doll-closeups.py'], { stdio: 'inherit' });
  } catch (_) {}
}

module.exports = {
  run,
  pack,
  cropRgba,
  packedOrigin,
  writeNamedSheet,
  decodePng,
  openDoll,
  FIGURE,
  VIEWS,
  LOOK_IDS,
  OUT,
  ART,
  NOTE,
};

if (require.main === module) {
  if (process.argv.includes('--strip-only')) {
    const compare = require('./roblox-doll-compare');
    const strip = compare.stripPartyFilms(pack, writeNamedSheet);
    console.log(
      `stripped ${strip.dropped} party films, kept ${strip.kept} pics, sheets ${strip.sheets}, rgba ${(strip.bytes / 1e6).toFixed(2)} MB`
    );
    console.log('kept idle sample', strip.keepIdle.join(', '));
    console.log('dropped sample', strip.dropSample.join(', '));
    process.exit(0);
  }
  run()
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}
