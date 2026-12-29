#!/usr/bin/env node
/**
 * Clothing masks + OutfitTiers for the Roblox recolor path.
 *   node tools/roblox-game.js clothes-mask
 *
 * Playwright replays every packed T1 body pose with sentinel outfitPalette
 * colours, then stamps a 1-bit clothing mask onto Mask{n} (RGBA R>128 = cloth).
 * Skin, hair, eyes and weapons stay off the mask so Dye cannot recolor them.
 */
const fs = require('fs');
const path = require('path');
const { deflate } = require('./roblox-pixels.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'roblox/game/src/shared/data');
const NOTE = "--!strict\n-- Written by tools/roblox-game.js from the web game. Don't edit by hand.\n";
const PART = 160000;
const FIGURE = 2;
const ART = '/opt/cursor/artifacts';

const BODY =
  /^(carpenter_|fmage_|fcleric_|fbarbarian_|franger_|fengineer_|fbard_|mage_|cleric_|barbarian_|ranger_|engineer_|bard_|f)?(idle|walk|run|crouch|slide|cut|cast|block|down|getup|hurt)/;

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

function hexRgb(h) {
  const n = parseInt(String(h).replace('#', ''), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

function extractOutfitTiers() {
  const src = fs.readFileSync(path.join(ROOT, 'js/24-clothes.js'), 'utf8');
  const start = src.indexOf('const OUTFIT_TIERS = ');
  if (start < 0) throw new Error('OUTFIT_TIERS not found');
  const i = src.indexOf('{', start);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) return new Function('return ' + src.slice(i, j + 1))();
    }
  }
  throw new Error('OUTFIT_TIERS unclosed');
}

function generateOutfitTiers() {
  const raw = extractOutfitTiers();
  const CHANNELS = ['cloth', 'mantle', 'trim', 'metal', 'boots', 'glove', 'cuff', 'accent'];
  const out = {};
  for (const [outfit, list] of Object.entries(raw)) {
    out[outfit] = list.map(row => {
      const pal = {};
      for (const ch of CHANNELS) pal[ch] = hexRgb(row[ch]);
      pal.hem = row.hem;
      return pal;
    });
  }
  save('OutfitTiers', `-- from js/24-clothes.js OUTFIT_TIERS.\nreturn ${luau(out)}`);
  return Object.keys(out);
}

function parseAtlas() {
  const atlas = fs.readFileSync(path.join(OUT, 'Atlas.luau'), 'utf8');
  const pics = {};
  for (const m of atlas.matchAll(/\["([^"]+)"\] = \{ ([^}]+) \}/g)) {
    pics[m[1]] = m[2].split(',').map(s => +s.trim());
  }
  return pics;
}

function isBodyPic(name) {
  if (name.includes('t2_') || name.includes('t3_') || name.includes('t4_') || name.includes('t5_')) return false;
  return BODY.test(name) && !name.startsWith('foe') && !name.startsWith('hair_') && !name.startsWith('armor_');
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

function sheetSize(n) {
  const meta = fs.readFileSync(path.join(OUT, `Sheet${n}.luau`), 'utf8');
  return { w: +/width = (\d+)/.exec(meta)[1], h: +/height = (\d+)/.exec(meta)[1] };
}

function dropOldMasks() {
  for (const f of fs.readdirSync(OUT)) {
    if (/^Mask\d/.test(f) || f === 'ClothesMask.luau') fs.unlinkSync(path.join(OUT, f));
  }
}

/** In-page: sentinel classClothes, stamp clothing bits onto sheet-sized masks. */
function stampClothesMasks(opts) {
  const FIGURE = opts.FIGURE;
  const atlas = opts.atlas;
  const sheets = opts.sheets;
  const SENT = {
    cloth: '#ff00aa',
    mantle: '#00ff66',
    trim: '#0066ff',
    metal: '#ffee00',
    boots: '#00eeff',
    glove: '#ff8800',
    cuff: '#ff00ff',
    accent: '#88ff00',
  };
  const orig = outfitPalette;
  outfitPalette = function (wears, tier) {
    const p = orig(wears, tier);
    return Object.assign({}, p, SENT);
  };
  const lut = new Uint8Array(32768);
  const hex = h => {
    const n = parseInt(h.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  for (const col of Object.values(SENT)) {
    const [r0, g0, b0] = hex(col);
    for (let f = 0.25; f <= 1.32; f += 0.005) {
      const r = Math.min(255, (r0 * f) | 0);
      const g = Math.min(255, (g0 * f) | 0);
      const b = Math.min(255, (b0 * f) | 0);
      for (let dr = -1; dr <= 1; dr++)
        for (let dg = -1; dg <= 1; dg++)
          for (let db = -1; db <= 1; db++) {
            const qr = Math.max(0, Math.min(31, (r >> 3) + dr));
            const qg = Math.max(0, Math.min(31, (g >> 3) + dg));
            const qb = Math.max(0, Math.min(31, (b >> 3) + db));
            lut[qr * 1024 + qg * 32 + qb] = 1;
          }
    }
  }
  const masks = {};
  const sizes = {};
  for (const s of sheets) {
    masks[s.n] = new Uint8Array(s.w * s.h);
    sizes[s.n] = [s.w, s.h];
  }
  let stamped = 0,
    missing = 0;
  const done = {};
  const stamp = (name, canvas) => {
    const p = atlas[name];
    if (!p) {
      missing++;
      return;
    }
    done[name] = true;
    const sheet = p[0],
      x = p[1],
      y = p[2],
      w = p[3],
      h = p[4],
      ox = p[5],
      oy = p[6];
    const mask = masks[sheet];
    const wh = sizes[sheet];
    if (!mask || !wh) return;
    const sw = wh[0];
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const originX = 160 * FIGURE,
      originY = 190 * FIGURE;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const sx = (originX + i - ox) | 0;
        const sy = (originY + j - oy) | 0;
        if (sx < 0 || sy < 0 || sx >= canvas.width || sy >= canvas.height) continue;
        const k = (sy * canvas.width + sx) * 4;
        if (px[k + 3] <= 40) continue;
        if (lut[((px[k] >> 3) * 1024 + (px[k + 1] >> 3) * 32 + (px[k + 2] >> 3)) | 0]) {
          mask[(y + j) * sw + (x + i)] = 1;
        }
      }
    }
    stamped++;
  };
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
  const pose = (me0, who, name, face) => {
    me0.x = me0.y = me0.z = 0;
    me0.face = face;
    BAKED.delete('roblox');
    let picture;
    try {
      picture = snapUntrimmed(() => {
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
      return;
    }
    stamp(who + name, picture);
  };
  const kitBody = (cid, subclass) => {
    const wears = subclass || cid;
    for (const [id, it] of Object.entries(IT)) {
      if (it && it.type === 'armor' && it.armorClass === wears && (it.tier || 1) <= 1) return id;
    }
    return null;
  };
  const prep = (cid, subclass, gender) => {
    const spec = subclass ? { cid, subclass } : { cid, subclass: null };
    const me0 = makeMember(
      { ...spec, gender, hair: gender === 'Female' ? 'f_twintails' : 'm_spiky' },
      true
    );
    me0.ai = true;
    me0.eq = me0.eq || {};
    me0.eq.body = kitBody(cid, subclass) || me0.eq.body;
    me0.eq.head = null;
    party.length = 0;
    party.push(me0);
    ctrl = { ...me0 };
    return me0;
  };
  const resetPose = me0 => {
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
  };
  const filmFull = (me0, who) => {
    const swings = me0.cid === 'mage' ? 0 : meleeStyle(weapon(me0)).steps.length;
    const moments = [0, 1, 2, 3, 4];
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      resetPose(me0);
      pose(me0, who, `idle_${d}`, face);
      for (let f = 0; f < 6; f++) {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.leftStep = f >= 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `walk${f}_${d}`, face);
      }
      me0.bobWalk = false;
      me0.sprint = true;
      me0.bobWalk = true;
      for (let f = 0; f < 6; f++) {
        me0.vx = Math.cos(face) * 5;
        me0.vy = Math.sin(face) * 5;
        me0.leftStep = f >= 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `run${f}_${d}`, face);
      }
      me0.sprint = false;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.crouch = true;
      me0.crouchPose = 1;
      const crouchTime = time;
      for (let f = 0; f < 4; f++) {
        time = (f * Math.PI) / 6;
        pose(me0, who, `crouchidle${f}_${d}`, face);
      }
      time = crouchTime;
      pose(me0, who, `crouch_${d}`, face);
      me0.bobWalk = true;
      for (let f = 0; f < 6; f++) {
        me0.vx = Math.cos(face) * 1.6;
        me0.vy = Math.sin(face) * 1.6;
        me0.leftStep = f >= 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `crouch${f}_${d}`, face);
      }
      me0.bobWalk = false;
      me0.sliding = true;
      me0.vx = Math.cos(face) * 5;
      me0.vy = Math.sin(face) * 5;
      pose(me0, who, `slide_${d}`, face);
      me0.sliding = false;
      me0.crouch = false;
      me0.crouchPose = 0;
      me0.vx = me0.vy = me0.stride = 0;
      const savedTime = time;
      for (let f = 0; f < 4; f++) {
        time = (f * Math.PI) / 6;
        pose(me0, who, `idle${f}_${d}`, face);
      }
      time = savedTime;
      me0.hurtT = 1;
      me0.flash = 1;
      pose(me0, who, `hurt_${d}`, face);
      me0.hurtT = 0;
      me0.flash = 0;
      me0.expression = 'aim';
      me0.aimBlend = 1;
      pose(me0, who, `cast0_${d}`, face);
      me0.expression = 'attack';
      pose(me0, who, `cast1_${d}`, face);
      me0.expression = 'death';
      me0.aimBlend = 0;
      pose(me0, who, `down_${d}`, face);
      me0.expression = 'hurt';
      me0.crouchPose = 0.65;
      pose(me0, who, `getup0_${d}`, face);
      me0.crouchPose = 0.25;
      pose(me0, who, `getup1_${d}`, face);
      me0.crouchPose = 0;
      me0.expression = null;
      me0.blocking = true;
      me0.guardT = 1;
      pose(me0, who, `block_${d}`, face);
      me0.blocking = false;
      me0.guardT = 0;
      me0.combo = null;
      for (let n = 0; n < swings; n++) {
        me0.face = face;
        me0.sta = 1e6;
        me0.atk = null;
        startSwing(me0, 'right');
        const a = me0.atk;
        if (!a) continue;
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
        moments.forEach(k => {
          a.t = at[k];
          pose(me0, who, `cut${n}${k}_${d}`, face);
        });
        me0.swingFrom = {
          from: comboPose(a, a.wind + a.strike),
          fromEffort: swingEffort(a),
          fromCrouch: swingCrouch(a),
        };
      }
      me0.atk = null;
      me0.swingFrom = null;
    }
  };
  const filmExtra = (me0, who) => {
    const shape = weapon(me0).shape;
    const swings = shape === 'bow' || shape === 'musket' || shape === 'crossbow' ? 0 : 1;
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      resetPose(me0);
      pose(me0, who, `idle_${d}`, face);
      for (let f = 0; f < 6; f++) {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.leftStep = f >= 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `walk${f}_${d}`, face);
      }
      me0.bobWalk = false;
      me0.sprint = true;
      me0.bobWalk = true;
      for (const f of [0, 2, 4]) {
        me0.vx = Math.cos(face) * 5;
        me0.vy = Math.sin(face) * 5;
        me0.leftStep = f >= 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `run${f}_${d}`, face);
      }
      me0.sprint = false;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.crouch = true;
      me0.crouchPose = 1;
      pose(me0, who, `crouch_${d}`, face);
      me0.sliding = true;
      me0.vx = Math.cos(face) * 5;
      me0.vy = Math.sin(face) * 5;
      pose(me0, who, `slide_${d}`, face);
      me0.sliding = false;
      me0.crouch = false;
      me0.crouchPose = 0;
      me0.vx = me0.vy = me0.stride = 0;
      me0.expression = 'aim';
      me0.aimBlend = 1;
      pose(me0, who, `cast0_${d}`, face);
      me0.expression = 'death';
      me0.aimBlend = 0;
      pose(me0, who, `down_${d}`, face);
      me0.expression = 'hurt';
      me0.crouchPose = 0.65;
      pose(me0, who, `getup0_${d}`, face);
      me0.crouchPose = 0;
      me0.expression = null;
      me0.blocking = true;
      me0.guardT = 1;
      pose(me0, who, `block_${d}`, face);
      me0.blocking = false;
      me0.guardT = 0;
      if (swings) {
        me0.face = face;
        me0.sta = 1e6;
        me0.atk = null;
        try {
          startSwing(me0, 'right');
          const a = me0.atk;
          if (a) {
            me0.combo.until = Infinity;
            a.face = face;
            a.turn = 0;
            a.t = a.wind * 0.7;
            pose(me0, who, `cut00_${d}`, face);
            a.t = a.wind + a.strike * 0.6;
            pose(me0, who, `cut02_${d}`, face);
            a.t = a.wind + a.strike + a.rec * 0.45;
            pose(me0, who, `cut04_${d}`, face);
          }
        } catch (_) {}
        me0.atk = null;
      }
    }
  };
  const filmFemKnight = (me0, who) => {
    for (let d = 0; d < 8; d++) {
      const face = (d * Math.PI) / 4;
      resetPose(me0);
      pose(me0, who, `idle_${d}`, face);
      for (const f of [0, 2, 4]) {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `walk${f}_${d}`, face);
      }
      me0.sprint = true;
      for (const f of [0, 2, 4]) {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 5;
        me0.vy = Math.sin(face) * 5;
        me0.stride = ((f % 3) / 3) * AUD.stepDistance;
        pose(me0, who, `run${f}_${d}`, face);
      }
      me0.sprint = false;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.crouch = true;
      me0.crouchPose = 1;
      pose(me0, who, `crouch_${d}`, face);
      me0.sliding = true;
      me0.vx = Math.cos(face) * 5;
      me0.vy = Math.sin(face) * 5;
      pose(me0, who, `slide_${d}`, face);
      me0.sliding = false;
      me0.crouch = false;
      me0.crouchPose = 0;
    }
  };
  const filmFemIdle = (me0, who) => {
    resetPose(me0);
    for (let d = 0; d < 8; d++) pose(me0, who, `idle_${d}`, (d * Math.PI) / 4);
  };

  weather.wind = 0;
  ents.length = 0;
  setTorch(false);
  elev.fill(0);
  decks.clear();
  map.fill(0);
  syncDeckMask();

  filmFull(prep('knight', null, 'Male'), '');
  filmFull(prep('mage', null, 'Male'), 'mage_');
  filmFull(prep('cleric', null, 'Male'), 'cleric_');
  filmFull(prep('barbarian', null, 'Male'), 'barbarian_');
  filmExtra(prep('ranger', null, 'Male'), 'ranger_');
  filmExtra(prep('engineer', null, 'Male'), 'engineer_');
  filmExtra(prep('bard', null, 'Male'), 'bard_');
  filmExtra(prep('engineer', 'carpenter', 'Male'), 'carpenter_');
  filmFemKnight(prep('knight', null, 'Female'), 'f');
  filmFemIdle(prep('mage', null, 'Female'), 'fmage_');
  filmFemIdle(prep('cleric', null, 'Female'), 'fcleric_');
  filmFemIdle(prep('barbarian', null, 'Female'), 'fbarbarian_');
  filmFemIdle(prep('ranger', null, 'Female'), 'franger_');
  filmFemIdle(prep('engineer', null, 'Female'), 'fengineer_');
  filmFemIdle(prep('bard', null, 'Female'), 'fbard_');

  const parseName = name => {
    const PREFIXES = [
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
    for (const p of PREFIXES) {
      if (name.startsWith(p)) return { who: p, rest: name.slice(p.length), fem: p.charAt(0) === 'f' && p !== 'carpenter_' };
    }
    if (/^f(idle|walk|run|crouch|slide|cut|cast|block|down|getup|hurt)/.test(name))
      return { who: 'f', rest: name.slice(1), fem: true };
    if (/^(idle|walk|run|crouch|slide|cut|cast|block|down|getup|hurt)/.test(name))
      return { who: '', rest: name, fem: false };
    return null;
  };
  const filmOf = who => {
    if (who === '' || who === 'f') return { cid: 'knight' };
    if (who === 'carpenter_') return { cid: 'engineer', subclass: 'carpenter' };
    const cls = who.replace(/^f/, '').replace(/_$/, '');
    return { cid: cls };
  };
  const applyRest = (me0, rest, face) => {
    resetPose(me0);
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
  const leftover = Object.keys(atlas).filter(n => !done[n]);
  const byWho = {};
  for (const name of leftover) {
    const parsed = parseName(name);
    if (!parsed) continue;
    (byWho[parsed.who] ||= []).push({ name, parsed });
  }
  for (const [who, rows] of Object.entries(byWho)) {
    const spec = filmOf(who);
    const me0 = prep(spec.cid, spec.subclass || null, rows[0].parsed.fem ? 'Female' : 'Male');
    const savedTime = time;
    for (const row of rows) {
      const d = +(row.parsed.rest.match(/_(\d+)$/) || [, 0])[1];
      const face = (d * Math.PI) / 4;
      applyRest(me0, row.parsed.rest, face);
      pose(me0, who, row.parsed.rest, face);
      time = savedTime;
      resetPose(me0);
    }
  }

  outfitPalette = orig;

  const text64 = bytes => {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(t);
  };
  const out = [];
  for (const s of sheets) {
    const m = masks[s.n];
    let nOn = 0;
    for (let i = 0; i < m.length; i++) if (m[i]) nOn++;
    if (nOn === 0) continue;
    out.push({ n: s.n, w: s.w, h: s.h, on: nOn, bits: text64(m) });
  }
  window.__MASK_META = { stamped, missing, sheets: out.length };
  window.__MASKS_OUT = out;
  return { stamped, missing, sheets: out.length };
}

function webSnaps(FIGURE) {
  BAKED.clear();
  const out = [];
  const byClass = {};
  for (const [id, it] of Object.entries(IT)) {
    if (it && it.type === 'armor' && it.armorClass && it.tier) {
      const v = Math.max(1, Math.min(5, Math.ceil(it.tier / 2)));
      (byClass[it.armorClass] ||= {})[v] = id;
    }
  }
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
  for (const cid of ['knight', 'mage', 'cleric', 'ranger']) {
    const me0 = makeMember({ cid, gender: 'Male', hair: 'm_spiky' }, true);
    me0.ai = true;
    const ladder = byClass[cid] || {};
    const attack = cid === 'mage' || cid === 'ranger' ? 'cast' : 'cut';
    for (const v of [1, 2, 3, 4, 5]) {
      const body = ladder[v];
      if (!body) continue;
      me0.eq = me0.eq || {};
      me0.eq.body = body;
      me0.atk = null;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      me0.crouch = false;
      me0.sliding = false;
      me0.expression = null;
      me0.aimBlend = 0;
      snap(`web-${cid}-t${v}-idle`, me0, face, () => {});
      snap(`web-${cid}-t${v}-walk`, me0, face, () => {
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 3;
        me0.vy = Math.sin(face) * 3;
        me0.stride = ((2 % 3) / 3) * AUD.stepDistance;
      });
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      snap(`web-${cid}-t${v}-run`, me0, face, () => {
        me0.sprint = true;
        me0.bobWalk = true;
        me0.vx = Math.cos(face) * 5;
        me0.vy = Math.sin(face) * 5;
        me0.stride = ((2 % 3) / 3) * AUD.stepDistance;
      });
      me0.sprint = false;
      me0.bobWalk = false;
      me0.vx = me0.vy = me0.stride = 0;
      snap(`web-${cid}-t${v}-atk`, me0, face, () => {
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

function measureDetails(FIGURE) {
  BAKED.clear();
  const byClass = {};
  for (const [id, it] of Object.entries(IT)) {
    if (it && it.type === 'armor' && it.armorClass && it.tier) {
      const v = Math.max(1, Math.min(5, Math.ceil(it.tier / 2)));
      (byClass[it.armorClass] ||= {})[v] = id;
    }
  }
  const draw = (me0, face) => {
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
    return c.getContext('2d').getImageData(0, 0, c.width, c.height);
  };
  const face = (2 * Math.PI) / 4;
  const poses = [
    ['idle', m => {}],
    [
      'walk',
      m => {
        m.bobWalk = true;
        m.vx = Math.cos(face) * 3;
        m.vy = Math.sin(face) * 3;
        m.stride = ((2 % 3) / 3) * AUD.stepDistance;
      },
    ],
    [
      'run',
      m => {
        m.sprint = true;
        m.bobWalk = true;
        m.vx = Math.cos(face) * 5;
        m.vy = Math.sin(face) * 5;
        m.stride = ((2 % 3) / 3) * AUD.stepDistance;
      },
    ],
  ];
  const report = [];
  for (const cid of ['knight', 'mage', 'cleric', 'ranger']) {
    const me0 = makeMember({ cid, gender: 'Male', hair: 'm_spiky' }, true);
    me0.ai = true;
    const ladder = byClass[cid] || {};
    const t1 = ladder[1],
      t5 = ladder[5];
    if (!t1 || !t5) continue;
    for (const [pose, setup] of poses) {
      me0.eq.body = t1;
      me0.atk = null;
      me0.bobWalk = false;
      me0.sprint = false;
      me0.vx = me0.vy = me0.stride = 0;
      setup(me0);
      const a = draw(me0, face);
      me0.eq.body = t5;
      me0.atk = null;
      me0.bobWalk = false;
      me0.sprint = false;
      me0.vx = me0.vy = me0.stride = 0;
      setup(me0);
      const b = draw(me0, face);
      let extra = 0,
        total = 0;
      for (let i = 3; i < b.data.length; i += 4) {
        if (b.data[i] <= 40) continue;
        total++;
        const dr = Math.abs(b.data[i - 3] - a.data[i - 3]);
        const dg = Math.abs(b.data[i - 2] - a.data[i - 2]);
        const db = Math.abs(b.data[i - 1] - a.data[i - 1]);
        const da = Math.abs(b.data[i] - a.data[i]);
        if (da > 40 || dr + dg + db > 80) extra++;
      }
      report.push({ cid, pose, extra, total, pct: total ? Math.round((1000 * extra) / total) / 10 : 0 });
    }
  }
  return report;
}

async function run() {
  const outfits = generateOutfitTiers();
  console.log('OutfitTiers', outfits.join(','));

  const pics = parseAtlas();
  const body = Object.entries(pics).filter(([n]) => isBodyPic(n));
  const used = new Set(body.map(([, p]) => p[0]));
  const sheets = [...used].sort((a, b) => a - b).map(n => ({ n, ...sheetSize(n) }));
  const atlas = {};
  for (const [name, p] of body) atlas[name] = p.slice(0, 7);
  console.log(`body pics ${body.length} on ${sheets.length} sheets`);

  dropOldMasks();

  const { open } = require('./devlab-browser.js');
  const lab = await open({ width: 1280, height: 800 });
  await lab.page.setViewportSize({ width: 1280, height: 800 });
  await lab.page.evaluate(() => {
    wavesMapId = null;
    devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
    menu.style.display = 'none';
  });
  fs.mkdirSync(ART, { recursive: true });
  const nWeb = await lab.page.evaluate(webSnaps, FIGURE);
  const web = await lab.page.evaluate(() => window.__CLOTHES_WEB || []);
  for (const s of web) {
    fs.writeFileSync(path.join(ART, s.name + '.png'), Buffer.from(s.url.split(',')[1], 'base64'));
  }
  console.log('web snaps', nWeb);

  const detail = await lab.page.evaluate(measureDetails, FIGURE);
  console.log('detail remainder (T5 vs T1 pixels that differ, geometry+palette):');
  for (const r of detail) console.log(`  ${r.cid} ${r.pose}: ${r.extra}/${r.total} (${r.pct}%)`);

  const meta = await lab.page.evaluate(stampClothesMasks, { FIGURE, atlas, sheets });
  console.log('stamped', meta);

  const packed = [];
  for (let i = 0; ; i++) {
    const row = await lab.page.evaluate(i => (window.__MASKS_OUT || [])[i] || null, i);
    if (!row) break;
    packed.push(row);
  }
  fs.writeFileSync(path.join(ART, 'clothes-detail-measure.json'), JSON.stringify({ detail, meta }, null, 2));

  if (lab.errors.length) console.log(lab.errors.slice(0, 8));
  await lab.close();

  const maskNs = [];
  let maskBytes = 0;
  for (const row of packed) {
    const bits = Buffer.from(row.bits, 'base64');
    const px = Buffer.alloc(row.w * row.h * 4);
    for (let i = 0; i < row.w * row.h; i++) {
      if (bits[i]) {
        px[i * 4] = 255;
        px[i * 4 + 3] = 255;
      }
    }
    writeNamedSheet('Mask', row.n, { px, w: row.w, h: row.h });
    maskNs.push(row.n);
    maskBytes += fs.statSync(path.join(OUT, `Mask${row.n}.luau`)).size;
    for (let k = 1; ; k++) {
      const p = path.join(OUT, `Mask${row.n}Part${k}.luau`);
      if (!fs.existsSync(p)) break;
      maskBytes += fs.statSync(p).size;
    }
  }
  save('ClothesMask', `return { sheets = ${luau(maskNs)} }`);
  console.log(
    `ClothesMask ${maskNs.length} sheets, ${Math.round(maskBytes / 1024)} KB luau, stamped ${meta.stamped} cells`
  );
  console.log(
    'detail layer: not packed (T2 hem/strap, T3 vest/pauldrons, T4 gild/shoulder+3/hem+2, T5 cape/shoulder+5/hem+4 are geometry, not a complete all-pose clothing-only layer under ~60 MB zip)'
  );
}

module.exports = { run, generateOutfitTiers };

if (require.main === module) {
  run().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
