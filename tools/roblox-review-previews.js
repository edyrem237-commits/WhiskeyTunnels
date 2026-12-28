#!/usr/bin/env node
/**
 * Labeled review PNGs from dump-review.luau. Not Roblox Studio.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-review-'));
fs.mkdirSync(outDir, { recursive: true });

function luauBin() {
  try {
    const found = execFileSync('bash', ['-lc', 'ls ~/.rokit/tool-storage/luau-lang/luau/*/luau 2>/dev/null | tail -1'], {
      encoding: 'utf8',
    }).trim();
    if (found) return found.split('\n').pop();
  } catch (_) {}
  return path.join(process.env.HOME || '', '.rokit/bin/luau');
}

console.log('dump-review.luau…');
const dumpFile = path.join(tmp, 'dump.txt');
execFileSync('bash', ['-lc', `${JSON.stringify(luauBin())} --codegen dump-review.luau > ${JSON.stringify(dumpFile)}`], {
  cwd: path.join(root, 'roblox/game'),
  stdio: 'inherit',
});
const raw = fs.readFileSync(dumpFile, 'utf8');

const images = {};
const frames = {};
const lines = raw.split('\n');
for (let i = 0; i < lines.length; i++) {
  const img = lines[i].match(/^IMAGE (\S+) (\d+) (\d+)/);
  if (img) {
    images[img[1]] = { w: +img[2], h: +img[3], hex: (lines[i + 1] || '').trim() };
    continue;
  }
  const fr = lines[i].match(/^FRAME (\S+) (\S+) (\d+) (\d+)/);
  if (fr) {
    (frames[fr[1]] ||= []).push({ name: fr[2], w: +fr[3], h: +fr[4], hex: (lines[i + 1] || '').trim() });
  }
}

function writePpm(file, w, h, hex) {
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), Buffer.from(hex, 'hex')]));
}

const manifest = { tmp, outDir, images: {}, frames: {} };
for (const [name, im] of Object.entries(images)) {
  const file = path.join(tmp, name + '.ppm');
  writePpm(file, im.w, im.h, im.hex);
  manifest.images[name] = { file, w: im.w, h: im.h };
}
for (const [set, list] of Object.entries(frames)) {
  manifest.frames[set] = list.map((f, i) => {
    const file = path.join(tmp, `${set}-${i}.ppm`);
    writePpm(file, f.w, f.h, f.hex);
    return { name: f.name, file, w: f.w, h: f.h };
  });
}
const manFile = path.join(tmp, 'manifest.json');
fs.writeFileSync(manFile, JSON.stringify(manifest));

const py = `
import json, os
from PIL import Image, ImageDraw, ImageFont

man = json.load(open(${JSON.stringify(manFile)}))
out = man["outDir"]
font = ImageFont.load_default()

def load(p):
    return Image.open(p).convert("RGB")

def label(im, title, note):
    pad = 52
    c = Image.new("RGB", (im.width, im.height + pad), (26, 28, 34))
    c.paste(im, (0, pad))
    d = ImageDraw.Draw(c)
    d.text((16, 8), title, fill=(232, 230, 220), font=font)
    d.text((16, 28), note, fill=(154, 160, 168), font=font)
    return c

def save(im, name):
    path = os.path.join(out, name)
    im.save(path)
    print("wrote", path)

note = "IslandPaint islandGround + prefabs.json boxes. Gameplay iso, not overhead. Not Studio."
if "roblox-islands-dock-gameplay" in man["images"]:
    im = load(man["images"]["roblox-islands-dock-gameplay"]["file"])
    save(label(im, "Roblox Islands dock — gameplay camera (World sim)", note), "roblox-islands-dock-gameplay.png")
if "roblox-islands-home-gameplay" in man["images"]:
    im = load(man["images"]["roblox-islands-home-gameplay"]["file"])
    save(label(im, "Roblox Islands home — gameplay camera (World sim)", note), "roblox-islands-home-gameplay.png")
web_dock = "/opt/cursor/artifacts/web-islands-dock-gameplay.png"
web_home = "/opt/cursor/artifacts/web-islands-home-gameplay.png"
if os.path.exists(web_dock):
    save(label(load(web_dock), "Web Islands dock — gameplay camera", "Same pier as the Roblox sim. npm run dev -- islands --shot."), "web-islands-dock-gameplay.png")
if os.path.exists(web_home):
    save(label(load(web_home), "Web Islands home — gameplay camera", "Same home tiles as the Roblox sim. npm run dev -- islands --shot."), "web-islands-home-gameplay.png")

def sheet(list, title, note, file, cols=4):
    if not list:
        return
    cell_w = max(f["w"] for f in list) + 16
    cell_h = max(f["h"] for f in list) + 28
    rows = (len(list) + cols - 1) // cols
    c = Image.new("RGB", (cell_w * cols + 24, cell_h * rows + 64), (20, 22, 28))
    d = ImageDraw.Draw(c)
    d.text((16, 10), title, fill=(207, 214, 196), font=font)
    d.text((16, 30), note, fill=(139, 144, 152), font=font)
    for i, f in enumerate(list):
        col, row = i % cols, i // cols
        x, y = 12 + col * cell_w, 60 + row * cell_h
        pic = load(f["file"])
        c.paste(pic, (x + max(0, (cell_w - 16 - f["w"]) // 2), y))
        d.text((x, y + cell_h - 16), f["name"], fill=(216, 212, 200), font=font)
    save(c, file)

sheet(man["frames"].get("hair-body", []),
      "Hair: body film only (actual resulting characters)",
      "Default hair is already on idle/crouch/slide. No second overlay. Not Studio.",
      "hair-body-film-actual.png", 4)

body = man["frames"].get("hair-body", [])
custom = [f for f in body if f["name"] in ("idle_2", "crouch_2")] + man["frames"].get("hair-custom", [])
sheet(custom,
      "Chosen style still overlays (idle hair cell vs body)",
      "hair_m_long is NOT on the body film. Default spiky is on-film and must not overlay. Not Studio.",
      "hair-custom-overlay-vs-body.png", 3)

hulls = []
fulls = []
for k, lst in man["frames"].items():
    if k.startswith("ship-hull-") and lst:
        hulls.append(lst[0])
    if k.startswith("ship-full-") and lst:
        fulls.append(lst[0])
hulls.sort(key=lambda f: f["name"])
fulls.sort(key=lambda f: f["name"])
sheet(hulls, "Airship hull crop (art x p[8], strip removed)", "Packed cell is the full webp. Crop is hull only. Not Studio.", "airship-hull-crop-all-headings.png", 4)
sheet(fulls, "Airship packed cell BEFORE crop (includes propeller strip)", "min(1, art.w/packed[4]) kept this whole cell. Not Studio.", "airship-packed-full-cell.png", 4)

char = (man["frames"].get("char-idle") or [None])[0]
if char and hulls:
    kinds = ["small", "pirate", "afloat", "large"]
    row_h = 280
    c = Image.new("RGB", (1100, 80 + len(kinds) * row_h), (20, 22, 28))
    d = ImageDraw.Draw(c)
    d.text((16, 10), "Airship size vs character (same web-pixel scale)", fill=(207, 214, 196), font=font)
    d.text((16, 30), "Heading 4. idle_2 next to hull crop, not the packed strip. Not Studio.", fill=(139, 144, 152), font=font)
    char_im = load(char["file"])
    for i, kind in enumerate(kinds):
        y = 70 + i * row_h
        d.text((16, y), kind, fill=(232, 230, 220), font=font)
        c.paste(char_im, (16, y + 20))
        hull = next((f for f in hulls if f["name"] == "ship_%s_4" % kind), None)
        if hull:
            ship = load(hull["file"])
            scale = min(1.0, (row_h - 40) / hull["h"], 820 / hull["w"])
            nw, nh = max(1, int(hull["w"] * scale)), max(1, int(hull["h"] * scale))
            c.paste(ship.resize((nw, nh), Image.NEAREST), (200, y + 20))
    save(c, "airship-size-vs-character.png")
print("ok")
`;
fs.writeFileSync(path.join(tmp, 'compose.py'), py);
execFileSync('python3', [path.join(tmp, 'compose.py')], { stdio: 'inherit' });
console.log('tmp', tmp);
