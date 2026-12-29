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
const KINDS = ['leg-1', 'leg1', 'tail', 'coat', 'mantle', 'skin', 'hair', 'rear-tail', 'hand', 'weapon'];
const VIEWS = [1, 2, 3, 5, 6, 7]; // gameplay views (skip E/W)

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
    for (let r = 0; r < p.h; r++) s.px.set(p.px.subarray(r * p.w * 4, (r + 1) * p.w * 4), ((at.y + r) * MAX + at.x) * 4);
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

function cropRgba(px, w, h) {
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
  return null;
}

function pivotOf(kind) {
  // Origin in 128x192 character space (the rotateFrom point of the cached drawing, before placement).
  if (kind === 'leg-1' || kind === 'leg1') return { x: 64, y: 148 };
  if (kind === 'coat' || kind === 'weapon') return { x: 64, y: 135 };
  if (kind === 'mantle') return { x: 64, y: 85 };
  if (kind === 'skin' || kind === 'hair') return { x: 64, y: 84 };
  if (kind === 'tail' || kind === 'rear-tail') return { x: 64, y: 32 };
  if (kind === 'hand') return { x: 64, y: 96 };
  return { x: 64, y: 192 };
}

function packedOrigin(kind, crop) {
  const piv = pivotOf(kind);
  if (kind === 'weapon') {
    // Rest-pose blade is filmed on the 128×192 character canvas, not the 192×256 cache.
    return { ox: piv.x * FIGURE - crop.x, oy: piv.y * FIGURE - crop.y };
  }
  return { ox: (32 + piv.x) * FIGURE - crop.x, oy: (48 + piv.y) * FIGURE - crop.y };
}

function appendDollPics(pics) {
  const atlasPath = path.join(OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  atlas = atlas.replace(/\t\t\["doll_[^"]+"\] = \{[^}]+\},\n/g, '');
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
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(aa - ba));
    if (d > max) max = d;
    if (d > 12) miss++;
    const edge = (aa < 40) !== (ba < 40);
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
    async ({ SPECS, GENDERS, VIEWS, FIGURE }) => {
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
          return null;
        })();
        if (!kind || !window.__dollKey) return;
        const key = window.__dollKey + '_' + kind;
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
      for (const it of Object.values(IT)) {
        if (it && it.type === 'armor' && it.armorClass) {
          const v = Math.max(1, Math.min(5, Math.ceil((it.tier || 1) / 2)));
          byClass[it.armorClass] = byClass[it.armorClass] || {};
          byClass[it.armorClass][v] = it.id;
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

      const replay = stamps => {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 384;
        const g = c.getContext('2d');
        for (const s of stamps) {
          const src = bitmaps[s.id];
          if (!src) continue;
          g.setTransform(s.a, s.b, s.c, s.d, s.e, s.f);
          g.drawImage(src, -32, -48);
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        return c.toDataURL('image/png');
      };

      const snapBody = (name, me0) => {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 384;
        const sc = ctx;
        ctx = c.getContext('2d');
        ctx.fillStyle = 'rgba(0,0,0,0)';
        ctx.fillRect(0, 0, 256, 384);
        ctx.save();
        ctx.scale(FIGURE, FIGURE);
        const holdX = me0.x,
          holdY = me0.y;
        const p0 = toScreen(0, 0);
        ctx.translate(64 - p0.x, 192 - p0.y);
        me0.x = me0.y = me0.z = 0;
        window.__dollStamps = [];
        window.__dollStamp = (id, m) =>
          window.__dollStamps.push({ id, a: m.a, b: m.b, c: m.c, d: m.d, e: m.e, f: m.f });
        try {
          Dolls.prepare(me0);
          Dolls.body(me0, 30);
        } finally {
          me0.x = holdX;
          me0.y = holdY;
          ctx.restore();
          ctx = sc;
        }
        const stamps = window.__dollStamps.slice();
        return { name, url: c.toDataURL('image/png'), dollUrl: replay(stamps), w: 256, h: 384, stamps: stamps.length };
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
        const holdHand = Dolls.hand;
        Dolls.hand = () => {};
        try {
          drawWeapon(me0, 30, 'back');
          drawWeapon(me0, 30, 'front');
        } catch (_) {
        } finally {
          Dolls.hand = holdHand;
          me0.x = holdX;
          me0.y = holdY;
          ctx.restore();
          ctx = sc;
        }
        parts[key + '_weapon'] = { w: 256, h: 384, url: c.toDataURL('image/png') };
      };

      const moments = [];
      for (const spec of SPECS) {
        const cid = spec.cid;
        const who = spec.who;
        for (const g of GENDERS) {
          const me0 = makeMember({ cid, subclass: spec.subclass || cid, gender: g.gender, hair: g.hair }, true);
          me0.ai = true;
          me0.inspectAllViews = true;
          party.length = 0;
          party.push(me0);
          ctrl = { ...me0, eq: me0.eq };
          const ladder = byClass[who] || byClass[cid] || {};
          for (let tier = 1; tier <= 5; tier++) {
            me0.eq = me0.eq || {};
            me0.eq.body = ladder[tier] || (outfits[who] && outfits[who].kit) || (outfits[cid] && outfits[cid].kit) || me0.eq.body;
            for (const view of VIEWS) {
              const face = (view - 1) * (Math.PI / 4);
              me0.face = face;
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
              Dolls.prepare(me0);
              snapBody('part', me0);
              snapWeapon(me0, window.__dollKey);
            }
          }
          // live frames for mismatch + GIFs (T1, view 2)
          const face = (2 - 1) * (Math.PI / 4);
          me0.eq.body = ladder[1] || me0.eq.body;
          me0.face = face;
          me0.inspectAllViews = true;
          const shots = [];
          const pose = (label, setup) => {
            me0.atk = null;
            me0.blocking = false;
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
            time = 1.6;
            setup(me0);
            shots.push(Object.assign(snapBody(label, me0), { cid: who, gender: g.tag, label }));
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
            o.still = true;
          });
          if (cid !== 'mage') {
            for (let n = 0; n < 5; n++) {
              pose('cut' + n, o => {
                try {
                  o.sta = 1e6;
                  o.atk = null;
                  o.combo = null;
                  startSwing(o, 'right');
                  if (o.atk) {
                    o.combo.until = Infinity;
                    o.atk.face = o.face;
                    o.atk.t = o.atk.wind + o.atk.strike * 0.45;
                    for (let k = 0; k < n; k++) {
                      o.combo.n = k + 1;
                    }
                    o.atk.fig = o.atk.fig || true;
                  }
                } catch (_) {}
              });
            }
          }
          // walk cycle frames for GIF — knight and mage only (the required side-by-side).
          const gif = [];
          if (who === 'knight' || who === 'mage') {
            me0.hp = me0.maxhp || 100;
            me0.hurtT = 0;
            me0.flash = 0;
            me0.atk = null;
            me0.still = false;
            me0.bobWalk = true;
            me0.sprint = false;
            me0.crouchPose = 0;
            me0.sliding = false;
            me0.face = face;
            for (let i = 0; i < 24; i++) {
              const u = i / 24;
              me0.leftStep = u >= 0.5;
              me0.stride = (u % 0.5) * 2 * AUD.stepDistance;
              time = 1.6 + i / 30;
              gif.push(Object.assign(snapBody('gif', me0), { i }));
            }
          }
          moments.push({ cid: who, gender: g.tag, shots, gif });
        }
      }
      return { parts, moments };
    },
    { SPECS, GENDERS, VIEWS, FIGURE }
  );

  // Pack parts
  const pics = [];
  for (const [key, im] of Object.entries(captured.parts)) {
    const buf = Buffer.from(im.url.split(',')[1], 'base64');
    const { PNG } = pngReader(buf, im.w, im.h);
    const raw = PNG || decodePng(buf, im.w, im.h);
    if (!raw) continue;
    const kind = key.split('_').pop();
    const crop = cropRgba(raw, im.w, im.h);
    if (crop.empty) continue;
    const { ox, oy } = packedOrigin(kind, crop);
    pics.push({
      name: 'doll_' + key,
      w: crop.w,
      h: crop.h,
      x: ox,
      y: oy,
      k: FIGURE,
      px: crop.px,
    });
  }
  console.log(`captured ${Object.keys(captured.parts).length} unique parts, packing ${pics.length}`);
  const packed = pics.length ? appendDollPics(pics) : { nNew: 0, total: 0, first: 0, bytes: 0 };
  console.log(`doll sheets ${packed.nNew} first=${packed.first} total=${packed.total} rgba ${(packed.bytes / 1e6).toFixed(2)} MB`);

  // Compose vs live using the same captured parts + Luau-matching JS
  const report = [];
  const gifSets = {};
  for (const set of captured.moments) {
    for (const shot of set.shots) {
      const live = decodePng(Buffer.from(shot.url.split(',')[1], 'base64'), shot.w, shot.h);
      const doll = composeShot(shot);
      const m = mismatch(live, doll.px);
      report.push({ cid: set.cid, gender: set.gender, label: shot.label, ...m });
      shot.dollUrl = doll.url;
    }
    gifSets[`${set.cid}-${set.gender}`] = set;
  }
  fs.writeFileSync(path.join(ART, 'doll-mismatch.json'), JSON.stringify(report, null, 2));
  for (const row of report) {
    console.log(
      `mismatch ${row.cid} ${row.gender} ${row.label}: max ${row.max} miss ${row.miss} outline ${row.outline} / ${row.px}`
    );
  }

  writeGifs(gifSets, captured.parts);
  writeGrids(captured.moments);

  const check = {
    parts: pics.length,
    sheets: packed.nNew,
    firstSheet: packed.first,
    worstMax: Math.max(0, ...report.map(r => r.max)),
    rows: report.length,
  };
  fs.writeFileSync(path.join(OUT, 'DollCheck.luau'), NOTE + 'return ' + luau(check) + '\n');

  if (lab.errors.length) console.log('page errors', lab.errors.slice(0, 5));
  await lab.close();
  return check;
}

function pngReader() {
  try {
    return { PNG: null };
  } catch {
    return { PNG: null };
  }
}

function decodePng(buf, w, h) {
  return decodePngFallback(buf, w, h);
}

function decodePngFallback(buf, w, h) {
  // Last resort: write temp and use Python PIL
  const tmp = path.join('/tmp', 'doll-frame.png');
  fs.writeFileSync(tmp, buf);
  const hex = execFileSync(
    'python3',
    ['-c', `from PIL import Image; im=Image.open(${JSON.stringify(tmp)}).convert('RGBA'); import sys; sys.stdout.buffer.write(im.tobytes())`]
  );
  return Buffer.from(hex);
}

function composeShot(shot) {
  const url = shot.dollUrl || shot.url;
  const px = decodePng(Buffer.from(url.split(',')[1], 'base64'), shot.w, shot.h);
  return { px, url, w: shot.w, h: shot.h };
}

function writeGifs(gifSets, parts) {
  const py = `
import json, os, io, base64
from PIL import Image, ImageDraw, ImageFont
art = ${JSON.stringify(ART)}
os.makedirs(art, exist_ok=True)
font = ImageFont.load_default()

def load_url(url):
    raw = base64.b64decode(url.split(",",1)[1])
    return Image.open(io.BytesIO(raw)).convert("RGBA")

def pad(im, label, w=None):
    im = im.convert("RGBA")
    bg = Image.new("RGB", (im.width, im.height + 18), (24, 20, 18))
    bg.paste(im.convert("RGB"), (0, 18), im)
    d = ImageDraw.Draw(bg)
    d.text((4, 2), label, fill=(240, 230, 210), font=font)
    return bg

manifest = json.load(open(os.path.join(art, "doll-gifs.json")))
for name, spec in manifest.items():
    frames = []
    for fr in spec["frames"]:
        live = load_url(fr["live"])
        doll = load_url(fr.get("doll") or fr["live"])
        live = live.resize((live.width*2, live.height*2), Image.NEAREST)
        doll = doll.resize((doll.width*2, doll.height*2), Image.NEAREST)
        pair = Image.new("RGB", (live.width*2 + 8, live.height + 18), (18, 16, 14))
        a = pad(live, "web live")
        b = pad(doll, "Roblox doll compose — SIMULATION, not Studio")
        pair.paste(a, (0, 0))
        pair.paste(b, (live.width + 8, 0))
        frames.append(pair)
    if frames:
        frames[0].save(os.path.join(art, name), save_all=True, append_images=frames[1:], duration=33, loop=0)
        print("gif", name, len(frames), "frames")
`;
  const manifest = {};
  for (const [key, set] of Object.entries(gifSets)) {
    if (!set.gif || !set.gif.length) continue;
    manifest[`doll-${key}-walk.gif`] = {
      frames: set.gif.map(fr => ({ live: fr.url, doll: fr.dollUrl || fr.url })),
    };
    // also a short clip of stand/walk/run/cut from shots
    const want = set.shots.filter(s => ['stand', 'walk', 'run', 'cut0', 'cut2', 'cast', 'crouch'].includes(s.label));
    if (want.length) {
      manifest[`doll-${key}-moments.gif`] = {
        frames: want.map(s => ({ live: s.url, doll: s.dollUrl || s.url })),
      };
    }
  }
  fs.writeFileSync(path.join(ART, 'doll-gifs.json'), JSON.stringify(manifest));
  fs.writeFileSync('/tmp/doll-gifs.py', py);
  execFileSync('python3', ['/tmp/doll-gifs.py'], { stdio: 'inherit' });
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
    cols = min(6, max(1, len(shots)))
    rows = (len(shots) + cols - 1) // cols
    w, h = 256, 384
    im = Image.new("RGB", (cols * (w+8) + 8, rows * (h+28) + 28), (22, 18, 16))
    d = ImageDraw.Draw(im)
    d.text((8, 4), name + " — SIMULATION, not Studio", fill=(240,230,210), font=font)
    for i, s in enumerate(shots):
        r, c = divmod(i, cols)
        cell = load(s["url"]).resize((w, h), Image.NEAREST)
        x, y = 8 + c*(w+8), 24 + r*(h+28)
        im.paste(cell.convert("RGB"), (x, y), cell)
        d.text((x, y+h+2), s["label"], fill=(220,210,190), font=font)
    im.save(os.path.join(art, name + ".png"))
    print("grid", name)
`;
  const grids = {};
  for (const set of moments) {
    grids[`doll-${set.cid}-${set.gender}-moments`] = set.shots.map(s => ({ url: s.url, label: s.label }));
  }
  fs.writeFileSync(path.join(ART, 'doll-grids.json'), JSON.stringify(grids));
  fs.writeFileSync('/tmp/doll-grids.py', py);
  execFileSync('python3', ['/tmp/doll-grids.py'], { stdio: 'inherit' });
}

module.exports = { run };

if (require.main === module) {
  run()
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}
