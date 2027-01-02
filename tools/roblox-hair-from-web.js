#!/usr/bin/env node
/**
 * Capture hairstyles from web drawHairParts the same way class hair is filmed
 * for Doll.plan: full hair + rear-tail, gameplay facings, head origin (64,84).
 *
 * Layers (web is not four hair-derived flats — see report in the JSON):
 *   composite  hair_{id}_{view}           dark_brown picture, no tint
 *   fill       hair_{id}_{view}_fill      white mask × hair hex
 *   shade      hair_{id}_{view}_shade     baked rgba(24,10,15,.58), untinted
 *   hi         hair_{id}_{view}_hi        baked rgba(255,207,147,.33), untinted
 *   outline    hair_{id}_{view}_outline   baked #231410, untinted
 * Rear-tail uses the same suffixes with a rear_ prefix.
 *
 * Skip teto / miku / drill unless `--ids=` names them (#332). New styles only
 * need an id in HAIR_STYLES; this script picks them up.
 *
 *   node tools/roblox-hair-from-web.js            trial (6 styles × 3 views)
 *   node tools/roblox-hair-from-web.js --all      every style × every facing
 *   node tools/roblox-hair-from-web.js --ids=f_teto,f_miku
 *   node tools/roblox-hair-from-web.js --measure  project size, do not pack
 */
const fs = require('fs');
const path = require('path');
const doll = require('./roblox-doll.js');

const ROOT = path.join(__dirname, '..');
const ART = '/opt/cursor/artifacts';
const SKIP = /teto|miku|drill/i;
const TRIAL_STYLES = ['m_spiky', 'm_ponytail', 'm_slick', 'f_long', 'f_bob', 'f_braid'];
const TRIAL_VIEWS = [2, 3, 6];
const TRIAL_COLORS = ['dark_brown', 'blonde', 'silver'];
const ALL_VIEWS = doll.VIEWS; // [1,2,3,5,6,7]
const MODES = ['full', 'fill', 'shade', 'hi', 'outline'];
const PLACE_NOW = 86.89e6;
const PLACE_CAP = 90e6;

const idsArg = (process.argv.find(a => a.startsWith('--ids=')) || '').slice(6);
const EXPLICIT = idsArg
  ? idsArg
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
  : [];

function skipId(id) {
  if (EXPLICIT.length) return !EXPLICIT.includes(id);
  return SKIP.test(id);
}

function styleIds() {
  const seen = new Set();
  const fromLooks = [];
  const looks = fs.readFileSync(path.join(ROOT, 'roblox/game/src/shared/Looks.luau'), 'utf8');
  const block = looks.split('Looks.HAIR = {')[1] || '';
  for (const m of block.matchAll(/\["((?:m_|f_)[^"]+)"\]/g)) fromLooks.push(m[1]);
  const ids = fromLooks.length ? fromLooks : doll.LOOK_IDS.hair || [];
  return ids.filter(id => {
    if (skipId(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function partName(id, view, mode, rear) {
  if (mode === 'full') return rear ? `hair_${id}_${view}_rear` : `hair_${id}_${view}`;
  const bit = mode === 'highlight' ? 'hi' : mode;
  return rear ? `hair_${id}_${view}_rear_${bit}` : `hair_${id}_${view}_${bit}`;
}

const HAIR_SHEET0 = 159;

function resetHairSheets(fromSheet) {
  const atlasPath = path.join(doll.OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  atlas = atlas.replace(/\t\t\["hair_[mf]_[^"]+"\] = \{[^}]+\},\n/g, '');
  atlas = atlas.replace(/sheets = \d+/, `sheets = ${fromSheet - 1}`);
  fs.writeFileSync(atlasPath, atlas);
  for (const f of fs.readdirSync(doll.OUT)) {
    const m = f.match(/^Sheet(\d+)/);
    if (m && +m[1] >= fromSheet) fs.unlinkSync(path.join(doll.OUT, f));
  }
}

function replaceAtlasPics(pics) {
  resetHairSheets(HAIR_SHEET0);
  const atlasPath = path.join(doll.OUT, 'Atlas.luau');
  let atlas = fs.readFileSync(atlasPath, 'utf8');
  const incoming = new Set(pics.map(p => p.name));
  atlas = atlas.replace(/\t\t\["[^"]+"\] = \{[^}]+\},\n/g, line => {
    const m = line.match(/\["([^"]+)"\]/);
    return m && incoming.has(m[1]) ? '' : line;
  });
  let used = 0;
  for (const m of atlas.matchAll(/\["[^"]+"\] = \{ (\d+),/g)) used = Math.max(used, +m[1]);
  const fromSheet = Math.max(HAIR_SHEET0, used + 1);
  const packed = doll.pack(pics);
  packed.forEach((s, i) => doll.writeNamedSheet('Sheet', fromSheet + i, s));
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
  const luauBytes = packed.reduce((n, s) => {
    const prefix = `Sheet${fromSheet + packed.indexOf(s)}`;
    // packed.indexOf is O(n^2); use loop index instead below
    return n + s.px.length;
  }, 0);
  let disk = 0;
  packed.forEach((_, i) => {
    const n = fromSheet + i;
    for (const f of fs.readdirSync(doll.OUT).filter(x => x === `Sheet${n}.luau` || x.startsWith(`Sheet${n}Part`))) {
      disk += fs.statSync(path.join(doll.OUT, f)).size;
    }
  });
  return {
    nSheets: packed.length,
    total,
    first: fromSheet,
    rgba: packed.reduce((n, s) => n + s.px.length, 0),
    luauDisk: disk,
    nPics: pics.length,
  };
}

async function capture(styles, views) {
  const lab = await doll.openDoll();
  await lab.page.setViewportSize({ width: 1280, height: 800 });
  await lab.page.evaluate(() => {
    wavesMapId = null;
    devStartRun('waves', 7, { party: 'knight,mage,cleric,barbarian' });
    menu.style.display = 'none';
    window.__game.paused = true;
    time = 1.6;
  });

  const captured = await lab.page.evaluate(
    async ({ styles, views, FIGURE, MODES }) => {
      const parts = {};
      window.__dollGot = (id, c) => {
        const s = String(id);
        const rear = s.startsWith('rear-tail') || (s.startsWith('tail') && !s.startsWith('rear-tail'));
        const hair = s.startsWith('hair');
        if (!hair && !rear) return;
        if (!window.__dollHairKey) return;
        const key = window.__dollHairKey + (rear ? '|rear' : '|hair');
        if (parts[key]) return;
        const big = document.createElement('canvas');
        big.width = c.width * FIGURE;
        big.height = c.height * FIGURE;
        const g = big.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(c, 0, 0, big.width, big.height);
        parts[key] = { w: big.width, h: big.height, url: big.toDataURL('image/png'), rear };
      };

      window.__skipClassHair = true;

      const orig = drawHairParts;
      drawHairParts = function (plist, cx, top, u, mirror, col, skewY = 0, shiftX = 0) {
        const mode = window.__hairMode || 'full';
        if (mode === 'full') return orig(plist, cx, top, u, mirror, col, skewY, shiftX);
        if (!plist) return;
        for (const part of plist) {
          hairPath(part, cx, top, u, mirror, skewY, shiftX);
          if (part.line) {
            if (mode === 'fill') {
              ctx.strokeStyle = 'rgb(140,140,140)';
              ctx.lineWidth = Math.max(1.5, u * 0.12);
              ctx.stroke();
            }
            continue;
          }
          ctx.closePath();
          if (mode === 'fill') {
            ctx.fillStyle = part.tie ? 'rgb(166,166,166)' : '#ffffff';
            ctx.fill();
            // Inner strands: web stroke shade(hex, 0.55). Grey 140/255 ≈ 0.55 so
            // ImageColor3 × fill hex matches shade(hex, 0.55).
            if (!part.tie) {
              ctx.strokeStyle = 'rgb(140,140,140)';
              ctx.lineWidth = Math.max(1.2, u * 0.08);
              ctx.stroke();
            }
            continue;
          }
          if (mode === 'outline') {
            ctx.strokeStyle = '#231410';
            ctx.lineWidth = Math.max(1.5, u * (part.tie ? 0.07 : 0.115));
            ctx.lineJoin = 'round';
            ctx.stroke();
            continue;
          }
          if (part.tie) continue;
          ctx.save();
          ctx.clip();
          ctx.translate(cx, top);
          ctx.scale(mirror ? -u : u, u);
          if (mode === 'shade') {
            ctx.fillStyle = 'rgba(24,10,15,.58)';
            ctx.beginPath();
            ctx.moveTo(-2, 0.55);
            ctx.lineTo(-0.55, 0.38);
            ctx.lineTo(0.13, 0.67);
            ctx.lineTo(0.65, 0.24);
            ctx.lineTo(2, -0.15);
            ctx.lineTo(2, 4);
            ctx.lineTo(-2, 4);
            ctx.fill();
          } else if (mode === 'hi') {
            ctx.fillStyle = 'rgba(255,207,147,.33)';
            ctx.beginPath();
            ctx.moveTo(-1.95, 0.31);
            ctx.lineTo(-0.45, -0.44);
            ctx.lineTo(0.4, -0.45);
            ctx.lineTo(0.98, -0.32);
            ctx.lineTo(0.12, -0.16);
            ctx.lineTo(-0.52, -0.15);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.lineWidth = 1;
      };

      const webShots = [];
      const snapBody = me0 => {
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
      };

      const webDoll = (me0, color) => {
        const hold = me0.hairColor;
        me0.hairColor = color;
        const c = document.createElement('canvas');
        c.width = 220;
        c.height = 280;
        const sc = ctx;
        ctx = c.getContext('2d');
        ctx.fillStyle = '#1a1814';
        ctx.fillRect(0, 0, 220, 280);
        ctx.save();
        ctx.translate(110, 250);
        ctx.scale(1.6, 1.6);
        const p0 = toScreen(0, 0);
        ctx.translate(-p0.x, -p0.y);
        me0.x = me0.y = me0.z = 0;
        try {
          Dolls.prepare(me0);
          Dolls.body(me0, 30);
        } finally {
          ctx.restore();
          ctx = sc;
          me0.hairColor = hold;
        }
        return c.toDataURL('image/png');
      };

      for (const hid of styles) {
        const female = String(hid).startsWith('f_');
        const me = makeMember({ cid: 'mage', gender: female ? 'Female' : 'Male', hair: hid }, true);
        me.ai = false;
        me.inspectAllViews = false;
        me.eq = me.eq || {};
        me.eq.head = null;
        me.hair = hid;
        me.hairColor = 'dark_brown';
        for (const view of views) {
          const face = (view - 1) * (Math.PI / 4);
          me.face = face;
          me.gaze = face;
          mouse.sx = toScreen(Math.cos(face) * 4, Math.sin(face) * 4).x;
          mouse.sy = toScreen(Math.cos(face) * 4, Math.sin(face) * 4).y;
          window.__dollView = view;
          time = 1.6;
          for (const mode of MODES) {
            window.__hairMode = mode;
            window.__dollHairKey = `${hid}|${view}|${mode}`;
            me.c = { color: '#layer' + mode + view };
            snapBody(me);
          }
          window.__hairMode = 'full';
          window.__dollHairKey = null;
          const colors = {};
          for (const col of ['dark_brown', 'blonde', 'silver']) {
            colors[col] = webDoll(me, col);
          }
          webShots.push({ id: hid, view, colors });
        }
      }
      drawHairParts = orig;
      window.__skipClassHair = false;
      return { parts, webShots };
    },
    { styles, views, FIGURE: doll.FIGURE, MODES }
  );

  await lab.close();
  return captured;
}

function toPics(parts) {
  const pics = [];
  for (const [key, im] of Object.entries(parts)) {
    const buf = Buffer.from(im.url.split(',')[1], 'base64');
    const raw = doll.decodePng(buf, im.w, im.h);
    if (!raw) continue;
    const crop = doll.cropRgba(raw, im.w, im.h, 16);
    if (crop.empty) continue;
    const bits = key.split('|');
    const id = bits[0];
    const view = +bits[1];
    const mode = bits[2];
    const rear = bits[3] === 'rear';
    const kind = rear ? 'rear-tail' : 'hair';
    const packed = doll.packedOrigin(kind, crop);
    pics.push({
      name: partName(id, view, mode, rear),
      px: crop.px,
      w: crop.w,
      h: crop.h,
      x: packed.ox,
      y: packed.oy,
      k: doll.FIGURE,
    });
  }
  return pics;
}

function project(luauDisk, nPics, allStyles, trialStyles, nTrialCombos) {
  const perPic = luauDisk / Math.max(1, nPics);
  const layersPerFacing = nPics / Math.max(1, nTrialCombos);
  const add = bytes => PLACE_NOW + bytes;
  const all6 = allStyles.length * 6 * layersPerFacing * perPic;
  const all3 = allStyles.length * 3 * layersPerFacing * perPic;
  const few2 = allStyles.length * 2 * layersPerFacing * perPic;
  return {
    perPic,
    trialLuauDisk: luauDisk,
    allStyles: allStyles.length,
    trialStyles: trialStyles.length,
    placeNow: PLACE_NOW,
    proj: {
      allStyles6views: add(all6),
      allStyles3views: add(all3),
      allStyles2views: add(few2),
    },
  };
}

function writeCompare(webShots, pics) {
  fs.mkdirSync(ART, { recursive: true });
  const py = path.join('/tmp', 'hair-trial-compare.py');
  const cells = {};
  for (const p of pics) {
    const raw = path.join('/tmp', p.name + '.rgba');
    fs.writeFileSync(raw, p.px);
    cells[p.name] = { w: p.w, h: p.h, x: p.x, y: p.y, raw };
  }
  fs.writeFileSync(
    py,
    `
from PIL import Image, ImageDraw, ImageFont
import json, os
ART = ${JSON.stringify(ART)}
cells = json.loads(${JSON.stringify(JSON.stringify(cells))})
web = json.loads(${JSON.stringify(JSON.stringify(webShots))})
HAIR = {"dark_brown": (0x3B,0x27,0x18), "blonde": (0xD9,0xB4,0x5A), "silver": (0xBD,0xB8,0xAD)}

def load_cell(name):
    info = cells.get(name)
    if not info: return None
    im = Image.frombytes("RGBA", (info["w"], info["h"]), open(info["raw"], "rb").read())
    return im, info

def tint(im, rgb):
    px = im.load()
    tr,tg,tb = rgb
    w,h = im.size
    for y in range(h):
        for x in range(w):
            r,g,b,a = px[x,y]
            if a < 8: continue
            px[x,y] = ((r*tr)//255, (g*tg)//255, (b*tb)//255, a)
    return im

def compose(id, view, color):
    canvas = Image.new("RGBA", (220, 280), (0,0,0,0))
    def stamp(name, do_tint):
        got = load_cell(name)
        if not got: return
        im, info = got
        if do_tint: im = tint(im.copy(), HAIR[color])
        # origin at packed ox,oy; head pivot ~ (64,84)*k in 128x192*k space, scaled into 220x280
        k = 2
        ox, oy = info["x"], info["y"]
        scale = 1.6 / k
        dw, dh = max(1, int(im.width * scale)), max(1, int(im.height * scale))
        part = im.resize((dw, dh), Image.NEAREST)
        # packedOrigin: ox = (32+64)*k - crop.x  → dest so pivot lands at (110, 84*1.6)
        px = 110 - ox * scale
        py = 84*1.6 - oy * scale
        canvas.alpha_composite(part, (int(px), int(py)))
    if color == "dark_brown":
        stamp(f"hair_{id}_{view}", False)
        stamp(f"hair_{id}_{view}_rear", False)
    else:
        stamp(f"hair_{id}_{view}_fill", True)
        stamp(f"hair_{id}_{view}_rear_fill", True)
        stamp(f"hair_{id}_{view}_shade", False)
        stamp(f"hair_{id}_{view}_rear_shade", False)
        stamp(f"hair_{id}_{view}_hi", False)
        stamp(f"hair_{id}_{view}_rear_hi", False)
        stamp(f"hair_{id}_{view}_outline", False)
        stamp(f"hair_{id}_{view}_rear_outline", False)
    return canvas

def b64(url):
    import base64, io
    raw = url.split(",",1)[1]
    return Image.open(io.BytesIO(base64.b64decode(raw))).convert("RGBA")

try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 14)
except Exception:
    font = ImageFont.load_default()

# Facing 2 grid: 6 styles × 3 colors, web | rbx
colors = ["dark_brown","blonde","silver"]
rows = [s for s in web if s["view"]==2]
cellw, cellh, gap, label = 220, 280, 8, 22
cols = 6
W = cols * (cellw + gap) + gap
H = label + len(rows) * (cellh + label + gap) + gap
out = Image.new("RGB", (W, H), (18,16,14))
d = ImageDraw.Draw(out)
d.text((8,4), "web vs Roblox drawHairParts layers  (facing 2)", fill=(240,237,228), font=font)
y = label
rmse = []
for shot in rows:
    x = gap
    d.text((x, y), shot["id"], fill=(240,237,228), font=font)
    y += label
    for col in colors:
        webim = b64(shot["colors"][col])
        rbx = compose(shot["id"], 2, col)
        out.paste(webim.convert("RGB"), (x, y))
        d.text((x+4, y+4), "web "+col, fill=(255,255,255), font=font)
        out.paste(rbx.convert("RGB"), (x+cellw+gap, y))
        d.text((x+cellw+gap+4, y+4), "rbx "+col, fill=(255,255,255), font=font)
        # RMSE on overlap
        a = webim.resize((220,280), Image.NEAREST).convert("RGBA")
        b = rbx
        pa, pb = a.load(), b.load()
        n=s=0
        for yy in range(280):
            for xx in range(220):
                ra,ga,ba,aa = pa[xx,yy]; rb,gb,bb,ab = pb[xx,yy]
                if aa<8 and ab<8: continue
                n += 1
                s += (ra-rb)**2 + (ga-gb)**2 + (ba-bb)**2
        val = (s/max(1,n*3))**0.5
        rmse.append({"id": shot["id"], "color": col, "rmse": val})
        x += 2*(cellw+gap)
    y += cellh + gap
out.save(os.path.join(ART, "hair_trial_web_vs_roblox.png"))
json.dump({"rmse": rmse, "mean": sum(r["rmse"] for r in rmse)/max(1,len(rmse))}, open(os.path.join(ART, "hair-trial-rmse.json"), "w"), indent=2)
print("wrote hair_trial_web_vs_roblox.png mean RMSE", sum(r["rmse"] for r in rmse)/max(1,len(rmse)))
`
  );
  require('child_process').execFileSync('python3', [py], { stdio: 'inherit' });
}

async function main() {
  const wantAll = process.argv.includes('--all');
  const measureOnly = process.argv.includes('--measure');
  const allStyles = styleIds();
  const styles = EXPLICIT.length
    ? EXPLICIT.filter(id => allStyles.includes(id) || true)
    : wantAll
      ? allStyles
      : TRIAL_STYLES.filter(id => allStyles.includes(id) || true);
  const views = EXPLICIT.length || wantAll ? ALL_VIEWS : TRIAL_VIEWS;
  console.log(`hair-from-web styles ${styles.length}/${allStyles.length} views ${views.join(',')} skip ${SKIP}`);
  const BATCH = 10;
  let parts = {};
  let webShots = [];
  for (let i = 0; i < styles.length; i += BATCH) {
    const chunk = styles.slice(i, i + BATCH);
    console.log(`capture ${i + 1}-${Math.min(i + BATCH, styles.length)} / ${styles.length}`);
    const captured = await capture(chunk, views);
    Object.assign(parts, captured.parts);
    webShots = webShots.concat(captured.webShots || []);
  }
  const pics = toPics(parts);
  const captured = { parts, webShots };
  const rgba = pics.reduce((n, p) => n + p.px.length, 0);
  fs.mkdirSync(ART, { recursive: true });
  try {
    writeCompare(
      captured.webShots.filter(s => TRIAL_STYLES.includes(s.id)),
      pics.filter(p => TRIAL_STYLES.some(id => p.name.includes(id)))
    );
  } catch (e) {
    console.warn('compare failed', e && e.message);
  }

  if (measureOnly) {
    const fake = { luauDisk: rgba * 0.02, nPics: pics.length };
    const sizes = project(fake.luauDisk, pics.length, allStyles, TRIAL_STYLES, styles.length * views.length);
    fs.writeFileSync(
      path.join(ART, 'hair-trial-size.json'),
      JSON.stringify({ pics: pics.length, rgba, sizes }, null, 2)
    );
    console.log(JSON.stringify(sizes, null, 2));
    return;
  }
  const packed = replaceAtlasPics(pics);
  const sizes = project(packed.luauDisk, packed.nPics, allStyles, TRIAL_STYLES, styles.length * views.length);
  const report = {
    webColors: {
      fill: 'hair hex (or shade(hex,0.65) ties; shade(hex,0.55) inner lines)',
      shade: 'fixed rgba(24,10,15,.58) clip — not hair-derived',
      highlight: 'fixed rgba(255,207,147,.33) peach clip — not hair-derived',
      outline: 'fixed #231410',
      approach:
        'outline/shade/highlight baked untinted; fill is a light mask × hair hex 0–1; default dark_brown uses the composite picture',
    },
    styles: styles,
    views,
    colors: TRIAL_COLORS,
    pics: pics.length,
    rgba,
    allStyles: allStyles.length,
    sizes,
    packed,
  };
  fs.writeFileSync(path.join(ART, 'hair-trial-size.json'), JSON.stringify(report, null, 2));
  console.log('packed', packed);
  console.log('projected all styles 6 views MiB', (sizes.proj.allStyles6views / 1e6).toFixed(2));
  console.log('projected all styles 3 views MiB', (sizes.proj.allStyles3views / 1e6).toFixed(2));
  console.log('projected all styles 2 views MiB', (sizes.proj.allStyles2views / 1e6).toFixed(2));
  if (!wantAll && sizes.proj.allStyles6views > PLACE_CAP) {
    console.log('STOP: full set 6 facings projected over 90 MB; not packing all styles');
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
