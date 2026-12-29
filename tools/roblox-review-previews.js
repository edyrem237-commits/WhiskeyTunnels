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

def crop_content(im, tol=28):
    im = im.convert("RGB")
    w, h = im.size
    px = im.load()
    x0, y0, x1, y1 = w, h, 0, 0
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r + g + b > tol:
                x0 = min(x0, x)
                y0 = min(y0, y)
                x1 = max(x1, x)
                y1 = max(y1, y)
    if x1 < x0:
        return im
    pad = 4
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + 1 + pad), min(h, y1 + 1 + pad)))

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

note = "SIMULATION. IslandPaint + prefabs.json + plant1 films. Same iso as the web camera. Not Studio."
if "roblox-islands-dock-gameplay" in man["images"]:
    im = load(man["images"]["roblox-islands-dock-gameplay"]["file"])
    save(label(im, "Roblox Islands dock — SIMULATION (gameplay camera)", note), "roblox-islands-dock-gameplay.png")
if "roblox-islands-home-gameplay" in man["images"]:
    im = load(man["images"]["roblox-islands-home-gameplay"]["file"])
    save(label(im, "Roblox Islands home — SIMULATION (gameplay camera)", note), "roblox-islands-home-gameplay.png")
if "roblox-islands-tower-gameplay" in man["images"]:
    im = load(man["images"]["roblox-islands-tower-gameplay"]["file"])
    save(label(im, "Roblox Islands signal tower — SIMULATION (103,111)", "Upper wooden platform from prefabs.json signal_tower. Not Studio."), "roblox-islands-tower-gameplay.png")
if "roblox-islands-grass-gameplay" in man["images"]:
    im = load(man["images"]["roblox-islands-grass-gameplay"]["file"])
    save(label(im, "Roblox Islands grass — SIMULATION (look.grass)", "plant1_0 / plant1_1 on sand neighbours, hash2D 113. Not Studio."), "roblox-islands-grass-gameplay.png")
web_dock = "/opt/cursor/artifacts/web-islands-dock-gameplay.png"
web_home = "/opt/cursor/artifacts/web-islands-home-gameplay.png"
if os.path.exists(web_dock):
    save(label(load(web_dock), "Web Islands dock — gameplay camera", "Same pier as the Roblox sim. npm run dev -- islands --shot."), "web-islands-dock-gameplay.png")
if os.path.exists(web_home):
    save(label(load(web_home), "Web Islands home — gameplay camera", "Same home tiles as the Roblox sim. npm run dev -- islands --shot."), "web-islands-home-gameplay.png")

def side_by_side(left_path, right_path, title, note, dest):
    if not os.path.exists(left_path) or not os.path.exists(right_path):
        return
    a, b = load(left_path), load(right_path)
    h = max(a.height, b.height)
    c = Image.new("RGB", (a.width + b.width + 36, h + 56), (26, 28, 34))
    d = ImageDraw.Draw(c)
    d.text((16, 8), title, fill=(232, 230, 220), font=font)
    d.text((16, 28), note, fill=(154, 160, 168), font=font)
    c.paste(a, (12, 52))
    c.paste(b, (a.width + 24, 52))
    save(c, dest)

side_by_side(os.path.join(out, "roblox-islands-dock-gameplay.png") if "roblox-islands-dock-gameplay" in man["images"] else "",
             web_dock if os.path.exists(web_dock) else "",
             "Islands dock — Roblox sim (left) vs web screenshot (right)",
             "SIMULATION vs live web camera. Plank gaps, grass, prefabs. Not Studio.",
             "islands-dock-roblox-vs-web.png")
if "mage-orb-fire" in man["images"]:
    save(label(load(man["images"]["mage-orb-fire"]["file"]), "Mage film + fire orb — SIMULATION", "mage_idle_2 with orbOf fire (trail + bob). Not Studio."), "mage-orb-fire.png")
if "mage-orb-white" in man["images"]:
    save(label(load(man["images"]["mage-orb-white"]["file"]), "Mage film + white orb — SIMULATION", "mage_idle_2, white light, heat=0. Not Studio."), "mage-orb-white.png")
if "knight-torch" in man["images"]:
    save(label(load(man["images"]["knight-torch"]["file"]), "Knight film + torch glow — SIMULATION", "idle_2. Knight uses a torch, not an orb. Not Studio."), "knight-torch.png")
if "burst-on-ground" in man["images"]:
    save(label(load(man["images"]["burst-on-ground"]["file"]), "Firebolt burst on Islands ground — SIMULATION", "IslandPaint dock + FireFx shard/spark/scorch colours. Not Studio."), "burst-on-ground.png")
if "crossbow-widget" in man["images"]:
    save(label(load(man["images"]["crossbow-widget"]["file"]), "Crossbow reload widget — SIMULATION", "Hud.crossbow 220x200 layout (stock, rail, limbs, string nut, pull bar). Not Studio."), "crossbow-widget.png")

films = []
for k, im in man["images"].items():
    if k.startswith("film-"):
        films.append((k, im))
films.sort(key=lambda p: p[0])
# Grid: class × visual tier × pose, T1+diff compose next to web drawEnt. SIMULATION. Double size.
classes = ["knight", "mage", "cleric", "ranger"]
poses = ["idle", "walk", "run", "atk"]
cell_w, cell_h = 400, 380
cols = 10  # 5 tiers × (roblox|web)
rows = len(classes) * len(poses)
grid = Image.new("RGB", (cell_w * cols + 24, cell_h * rows + 72), (20, 22, 28))
gd = ImageDraw.Draw(grid)
gd.text((16, 10), "Clothing visual tiers — SIMULATION (T1 + difference | web drawEnt)  2×", fill=(207, 214, 196), font=font)
gd.text((16, 30), "Dir 2. Same FILM_TIME pose both sides. Pal256 clothing diffs. Not Studio.", fill=(139, 144, 152), font=font)
for ci, cls in enumerate(classes):
    for pi, pose in enumerate(poses):
        row = ci * len(poses) + pi
        for t in range(1, 6):
            col = (t - 1) * 2
            x = 12 + col * cell_w
            y = 64 + row * cell_h
            key = f"film-{cls}-t{t}-{pose}"
            if key in man["images"]:
                pic = crop_content(load(man["images"][key]["file"]))
                pic = pic.resize((pic.width * 2, pic.height * 2), Image.NEAREST)
                pic.thumbnail((cell_w - 16, cell_h - 28), Image.NEAREST)
                grid.paste(pic, (x + 4, y))
            gd.text((x, y + cell_h - 16), f"{cls} T{t} {pose} roblox", fill=(216, 212, 200), font=font)
            web = os.path.join(out, f"web-{cls}-t{t}-{pose}.png")
            if not os.path.exists(web):
                web = f"/opt/cursor/artifacts/web-{cls}-t{t}-{pose}.png"
            x2 = 12 + (col + 1) * cell_w
            if os.path.exists(web):
                wpic = crop_content(load(web))
                wpic = wpic.resize((wpic.width * 2, wpic.height * 2), Image.NEAREST)
                wpic.thumbnail((cell_w - 16, cell_h - 28), Image.NEAREST)
                grid.paste(wpic, (x2 + 4, y))
            gd.text((x2, y + cell_h - 16), f"{cls} T{t} {pose} web", fill=(180, 196, 216), font=font)
save(grid, "clothing-tiers-t1-t9.png")
if "film-mage-t1-idle" in man["images"]:
    save(label(load(man["images"]["film-mage-t1-idle"]["file"]), "Mage T1 idle — SIMULATION", "mage_idle_2 T1 film. Not Studio."), "mage-t1-idle.png")
if "film-mage-t5-idle" in man["images"]:
    save(label(load(man["images"]["film-mage-t5-idle"]["file"]), "Mage T5 idle — SIMULATION", "T1 + pal256 clothing diff of mage_idle_2. Hair stays T1. Not Studio."), "mage-t5-idle-dye.png")
if "film-knight-t5-idle" in man["images"]:
    save(label(load(man["images"]["film-knight-t5-idle"]["file"]), "Knight T5 idle — SIMULATION", "T1 + pal256 clothing diff of idle_2. Hair stays T1. Not Studio."), "knight-t5-idle-dye.png")

def head_crop(im):
    im = crop_content(im)
    w, h = im.size
    top = 0
    bot = max(int(h * 0.62), 48)
    return im.crop((0, top, w, min(h, bot)))

def zoom4(im):
    im = crop_content(im)
    return im.resize((im.width * 4, im.height * 4), Image.NEAREST)

# 4× close-ups: idle/walk/run/atk × T1–T5 × knight/mage/cleric/ranger beside the web. SIMULATION.
for cls in classes:
    sheet_w, sheet_h = 520, 560
    sheet = Image.new("RGB", (sheet_w * 10 + 24, sheet_h * 4 + 72), (20, 22, 28))
    sd = ImageDraw.Draw(sheet)
    sd.text((16, 10), f"{cls} 4× close-up — SIMULATION (Roblox T1+diff | web drawEnt)", fill=(207, 214, 196), font=font)
    sd.text((16, 30), "Idle / walk / run / attack. Same pose, time, tilt. Not Studio.", fill=(139, 144, 152), font=font)
    for pi, pose in enumerate(poses):
        for t in range(1, 6):
            col = (t - 1) * 2
            x = 12 + col * sheet_w
            y = 64 + pi * sheet_h
            key = f"film-{cls}-t{t}-{pose}"
            if key in man["images"]:
                pic = zoom4(load(man["images"][key]["file"]))
                head = pic.crop((0, 0, pic.width, min(pic.height, int(pic.height * 0.7))))
                head.thumbnail((sheet_w - 16, sheet_h - 28), Image.NEAREST)
                sheet.paste(head, (x + 4, y))
            sd.text((x, y + sheet_h - 16), f"{cls} T{t} {pose} roblox 4x", fill=(216, 212, 200), font=font)
            web = os.path.join(out, f"web-{cls}-t{t}-{pose}.png")
            if not os.path.exists(web):
                web = f"/opt/cursor/artifacts/web-{cls}-t{t}-{pose}.png"
            x2 = 12 + (col + 1) * sheet_w
            if os.path.exists(web):
                wpic = zoom4(load(web))
                whead = wpic.crop((0, 0, wpic.width, min(wpic.height, int(wpic.height * 0.7))))
                whead.thumbnail((sheet_w - 16, sheet_h - 28), Image.NEAREST)
                sheet.paste(whead, (x2 + 4, y))
            sd.text((x2, y + sheet_h - 16), f"{cls} T{t} {pose} web 4x", fill=(180, 196, 216), font=font)
    save(sheet, f"zoom-{cls}-all-tiers-4x.png")

for cls in classes:
    for pose in poses:
        for t in range(1, 6):
            key = f"film-{cls}-t{t}-{pose}"
            web = os.path.join(out, f"web-{cls}-t{t}-{pose}.png")
            if not os.path.exists(web):
                web = f"/opt/cursor/artifacts/web-{cls}-t{t}-{pose}.png"
            if key not in man["images"] or not os.path.exists(web):
                continue
            a = zoom4(load(man["images"][key]["file"]))
            b = zoom4(load(web))
            a = a.crop((0, 0, a.width, min(a.height, int(a.height * 0.7))))
            b = b.crop((0, 0, b.width, min(b.height, int(b.height * 0.7))))
            h = max(a.height, b.height)
            c = Image.new("RGB", (a.width + b.width + 36, h + 56), (26, 28, 34))
            d = ImageDraw.Draw(c)
            d.text((16, 8), f"{cls} T{t} {pose} 4× — SIMULATION  roblox | web", fill=(232, 230, 220), font=font)
            d.text((16, 28), "Same FILM_TIME pose. T1 hair/face. Not Studio.", fill=(154, 160, 168), font=font)
            c.paste(a, (12, 52))
            c.paste(b, (a.width + 24, 52))
            save(c, f"zoom-{cls}-t{t}-{pose}-pair.png")

def collect(prefix):
    keys = sorted(k for k in man["images"] if k.startswith(prefix))
    return [crop_content(load(man["images"][k]["file"])) for k in keys]

def pad(frames, note):
    if not frames:
        return []
    w = max(f.width for f in frames) + 16
    h = max(f.height for f in frames) + 36
    outf = []
    for f in frames:
        c = Image.new("RGB", (w, h), (20, 22, 28))
        d = ImageDraw.Draw(c)
        c.paste(f, ((w - f.width) // 2, 8))
        d.text((8, h - 18), note, fill=(180, 186, 192), font=font)
        outf.append(c)
    return outf

def save_gif(frames, dest, duration=140):
    if not frames:
        return
    frames[0].save(os.path.join(out, dest), save_all=True, append_images=frames[1:], duration=duration, loop=0)

mage_gif = []
for pose, n in (("idle", 4), ("walk", 6), ("run", 6), ("atk", 2)):
    for i in range(n):
        k = f"gif-mage-{pose}-{i}"
        if k in man["images"]:
            fr = crop_content(load(man["images"][k]["file"]))
            mage_gif.append(fr.resize((fr.width * 2, fr.height * 2), Image.NEAREST))
knight_gif = []
for pose, n in (("idle", 4), ("walk", 6), ("run", 6), ("atk", 5)):
    for i in range(n):
        k = f"gif-knight-{pose}-{i}"
        if k in man["images"]:
            fr = crop_content(load(man["images"][k]["file"]))
            knight_gif.append(fr.resize((fr.width * 2, fr.height * 2), Image.NEAREST))
save_gif(pad(mage_gif, "T5 mage OutfitDiff — SIMULATION, not Studio"), "clothing-t5-mage.gif")
save_gif(pad(knight_gif, "T5 knight OutfitDiff — SIMULATION, not Studio"), "clothing-t5-knight.gif")

def web_still(cls, pose):
    p = os.path.join(out, f"web-{cls}-t5-{pose}.png")
    if not os.path.exists(p):
        p = f"/opt/cursor/artifacts/web-{cls}-t5-{pose}.png"
    return crop_content(load(p)) if os.path.exists(p) else None

# One strip: Roblox dye (left) next to web still of the same pose (right). SIMULATION.
strip = []
for cls, frames, poses in [("mage", mage_gif, ["idle"]*4+["walk"]*6+["run"]*6+["atk"]*2),
                           ("knight", knight_gif, ["idle"]*4+["walk"]*6+["run"]*6+["atk"]*5)]:
    webs = {p: web_still(cls, p) for p in ("idle", "walk", "run", "atk")}
    for fr, pose in zip(frames, poses):
        wpic = webs.get(pose)
        if wpic is None:
            wpic = Image.new("RGB", fr.size, (20, 22, 28))
        h = max(fr.height, wpic.height)
        cw = max(fr.width, 80) + max(wpic.width, 80) + 40
        c = Image.new("RGB", (cw, h + 40), (20, 22, 28))
        d = ImageDraw.Draw(c)
        c.paste(fr, (8, 24))
        c.paste(wpic, (fr.width + 24, 24))
        d.text((8, 4), f"T5 {cls} {pose}  roblox | web  — SIMULATION, not Studio", fill=(207, 214, 196), font=font)
        strip.append(c)
save_gif(strip, "clothing-t5-mage-knight-vs-web.gif", 160)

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
