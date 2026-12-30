#!/usr/bin/env python3
"""Render Roblox menu layouts beside live web screenshots. No guide lines."""
import json, math, os, subprocess, sys, http.server, threading, socketserver
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "roblox" / "game"
OUT = Path("/opt/cursor/artifacts/menu-proof")
UI = ROOT / "ui"
WEB = Path("/tmp/web-main")
if not (WEB / "index.html").exists():
    WEB = ROOT
ART = {
    "wood": UI / "wood.webp",
    "arch": UI / "arch.webp",
    "window": UI / "window.webp",
    "frame": UI / "window-frame.webp",
    "gothic_back": UI / "themes" / "gothic-back.webp",
    "gothic_arch": UI / "themes" / "gothic-arch.webp",
    "gothic_window": UI / "themes" / "gothic-window.webp",
    "gothic_frame": UI / "themes" / "gothic-frame.webp",
    "brass_back": UI / "themes" / "brass-back.webp",
    "brass_arch": UI / "themes" / "brass-arch.webp",
    "brass_window": UI / "themes" / "brass-window.webp",
    "brass_frame": UI / "themes" / "brass-frame.webp",
    "runes_back": UI / "themes" / "runes-back.webp",
    "runes_arch": UI / "themes" / "runes-arch.webp",
    "runes_window": UI / "themes" / "runes-window.webp",
    "runes_frame": UI / "themes" / "runes-frame.webp",
    "embers_back": UI / "themes" / "embers-back.webp",
    "embers_arch": UI / "themes" / "embers-arch.webp",
    "embers_window": UI / "themes" / "embers-window.webp",
    "embers_frame": UI / "themes" / "embers-frame.webp",
    "icon_knight": UI / "knight.webp",
    "icon_mage": UI / "mage.webp",
    "icon_cleric": UI / "cleric.webp",
    "icon_barbarian": UI / "barbarian.webp",
    "icon_ranger": UI / "ranger.webp",
    "icon_engineer": UI / "engineer.webp",
    "icon_bard": UI / "bard.webp",
}

CACHE = {}
DOLLS = {}
CELLS = {}
PLANS = {}
DOLL_DIR = Path("/tmp/menu-dolls")
ART_W, ART_H = 128, 192
# Spikes, ahoge and ribbons sit above art y=0 (head crown ~23, spikes to ~-34).
# A 128×192 canvas clips them into a flat cap; pad matches the 192×256 hair cache.
ART_PAD = 48
SIZES = [(1366, 768, "laptop"), (1920, 1080, "desktop"), (2560, 1080, "wide"), (844, 390, "phone")]
IDLE_ALIAS = {
    "knight": "idle_0",
    "mage": "mage_idle_0",
    "cleric": "cleric_idle_0",
    "barbarian": "barbarian_idle_0",
    "ranger": "ranger_idle_0",
    "engineer": "engineer_idle_0",
    "bard": "bard_idle_0",
    "bowman": "idle_0",
    "nun": "cleric_idle_0",
    "musketeer": "ranger_idle_0",
    "carpenter": "engineer_idle_0",
    "glyph_engineer": "engineer_idle_0",
    "mage_musketeer": "mage_idle_0",
}


def load_art(key):
    path = ART.get(key)
    if not path or not path.exists():
        return None
    if key not in CACHE:
        CACHE[key] = Image.open(path).convert("RGBA")
    return CACHE[key]


def rgb(arr):
    if max(arr) <= 1.01:
        return tuple(int(c * 255) for c in arr)
    return tuple(int(c) for c in arr)


def font(size, bold=False, serif=False):
    size = max(9, int(size or 14))
    # Proof of the live menu: Garamond≈Cormorant headings, Gotham≈system-ui body.
    names = [
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    ]
    if serif:
        names = [
            "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        ] + names
    if bold:
        names[0:0] = (
            [
                "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
            ]
            if serif
            else [
                "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
                "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            ]
        )
    for name in names:
        if os.path.exists(name):
            try:
                return ImageFont.truetype(name, size)
            except OSError:
                pass
    return ImageFont.load_default()


def paste_clip(dst, im, ox, oy, box):
    x, y, w, h = [int(v) for v in box]
    nw, nh = im.size
    ix1, iy1 = max(x, ox), max(y, oy)
    ix2, iy2 = min(x + w, ox + nw), min(y + h, oy + nh)
    if ix2 <= ix1 or iy2 <= iy1:
        return
    piece = im.crop((ix1 - ox, iy1 - oy, ix2 - ox, iy2 - oy))
    dst.alpha_composite(piece, (ix1, iy1))


def paste_fit(dst, img, box, crop=False):
    x, y, w, h = [int(v) for v in box]
    if w < 2 or h < 2:
        return
    im = img.copy()
    if crop:
        src_w, src_h = im.size
        scale = max(w / src_w, h / src_h)
        nw, nh = max(1, int(src_w * scale)), max(1, int(src_h * scale))
        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
        left = max(0, (nw - w) // 2)
        top = max(0, (nh - h) // 2)
        im = im.crop((left, top, left + w, top + h))
        dst.alpha_composite(im, (x, y))
        return
    src_w, src_h = im.size
    scale = min(w / src_w, h / src_h)
    nw, nh = max(1, int(src_w * scale)), max(1, int(src_h * scale))
    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = x + (w - im.width) // 2
    oy = y + (h - im.height) // 2
    dst.alpha_composite(im, (ox, oy))


def text_size(draw, text, fnt):
    box = draw.textbbox((0, 0), text, font=fnt)
    return box[2] - box[0], box[3] - box[1]


def draw_centered(draw, box, text, fill, size, align="center", serif=False, wrap=False, top=False):
    x, y, w, h = box
    if not text:
        return
    fnt = font(size, bold=not wrap, serif=serif)
    raw = str(text).split("\n")
    lines = []
    for line in raw:
        if wrap and w > 16:
            words = line.split(" ")
            cur = ""
            for word in words:
                trial = (cur + " " + word).strip()
                tw, _ = text_size(draw, trial, fnt)
                if cur and tw > w - 10:
                    lines.append(cur)
                    cur = word
                else:
                    cur = trial
            if cur:
                lines.append(cur)
        else:
            lines.append(line)
    heights = []
    widths = []
    for line in lines:
        tw, th = text_size(draw, line, fnt)
        widths.append(tw)
        heights.append(th)
    total_h = sum(heights) + max(0, len(lines) - 1) * 4
    cy = y + 2 if top else y + (h - total_h) / 2
    for i, line in enumerate(lines):
        tw = widths[i]
        if align == "left":
            tx = x + 8
        elif align == "right":
            tx = x + w - tw - 8
        else:
            tx = x + (w - tw) / 2
        draw.text((tx, cy), line, fill=fill, font=fnt)
        cy += heights[i] + (4 if top else 2)


MAP_CACHE = {}
GROUND_COL = {
    "#": (56, 51, 46),
    "*": (71, 107, 61),
    ".": (140, 128, 82),
    "~": (56, 97, 133),
    "w": (46, 82, 122),
    "=": (107, 97, 77),
}


def paint_map(dst, box, who, attract=False, seed=7):
    x, y, w, h = [int(v) for v in box]
    if w < 4 or h < 4:
        return
    seed = int(seed or 7)
    key = (who or "field", w, h, bool(attract), seed)
    cells = MAP_CACHE.get(key)
    if cells is None:
        script = GAME / "dump-map-preview.luau"
        if attract:
            src = [
                "--!strict",
                'local IslandDock = require("./src/shared/IslandDock")',
                'local MapPreview = require("./src/shared/MapPreview")',
                f"local cols = math.max(32, math.min(140, math.floor({w} / 4)))",
                f"local rows = math.max(24, math.min(110, math.floor({h} / 4)))",
                "local cells = IslandDock.preview(cols, rows)",
                'print(string.format("GRID %d %d", cols, rows))',
                "for _, c in cells do",
                '  print(string.format("%d %d %.3f %.3f %.3f", c.x, c.y, c.r, c.g, c.b))',
                "end",
                "",
            ]
        else:
            src = [
                "--!strict",
                'local MapPreview = require("./src/shared/MapPreview")',
                f'local cols, rows = MapPreview.gridSize({w}, {h}, false)',
                f'local cells = MapPreview.raster("{who or "field"}", cols, rows, {seed}, false)',
                'print(string.format("GRID %d %d", cols, rows))',
                "for _, c in cells do",
                '  print(string.format("%d %d %.3f %.3f %.3f", c.x, c.y, c.r, c.g, c.b))',
                "end",
                "",
            ]
        script.write_text("\n".join(src))
        env = os.environ.copy()
        env["PATH"] = "/tmp/luau:" + env.get("PATH", "")
        r = subprocess.run(
            ["luau", "--codegen", "dump-map-preview.luau"],
            cwd=GAME,
            capture_output=True,
            text=True,
            env=env,
            timeout=30,
        )
        cells = []
        cols, rows = 1, 1
        if r.returncode == 0:
            for line in r.stdout.splitlines():
                p = line.split()
                if p[:1] == ["GRID"] and len(p) == 3:
                    cols, rows = int(p[1]), int(p[2])
                elif len(p) == 5:
                    cells.append((int(p[0]), int(p[1]), float(p[2]), float(p[3]), float(p[4])))
        MAP_CACHE[key] = (cells, cols, rows)
    else:
        cells, cols, rows = MAP_CACHE[key]
    if not cells:
        overlay = Image.new("RGBA", (w, h), (40, 48, 32, 255))
        dst.alpha_composite(overlay, (x, y))
        return
    tile = Image.new("RGBA", (w, h), (16, 20, 23, 255))
    td = ImageDraw.Draw(tile)
    cw, ch = w / max(1, cols), h / max(1, rows)
    for cx, cy, cr, cg, cb in cells:
        td.rectangle(
            ((cx - 1) * cw, (cy - 1) * ch, cx * cw + 1, cy * ch + 1),
            fill=(int(cr * 255), int(cg * 255), int(cb * 255), 255),
        )
    dst.alpha_composite(tile, (x, y))


def load_doll(name):
    if not name:
        return None
    if name in DOLLS:
        return DOLLS[name]
    path = DOLL_DIR / f"{name}.png"
    if path.exists():
        DOLLS[name] = Image.open(path).convert("RGBA")
        return DOLLS[name]
    return None


# js/01-config.js HW=44; js/24-characters.js Dolls.scale = 40*ZS/172.
BODY_SCALE = 40 * (44 / 32) / 172
PORTRAIT_ZOOM = 73
PORTRAIT_FEET = 0.91
HAIR_ZOOM = 34
HAIR_FEET = 1.84


def paste_doll(dst, box, pic_name, who="", bust=False, clip_box=None, party=False):
    img = None
    # Prefer a dumped Doll.plan over idle-film `pic` (those still hold a baked sword).
    if pic_name and str(pic_name).startswith("plan_"):
        img = load_doll(pic_name)
    if who:
        img = img or load_doll("plan_" + who)
    img = (
        img
        or load_doll(pic_name)
        or load_doll(IDLE_ALIAS.get(who or "", ""))
        or load_doll("idle_0")
    )
    if img is None:
        return False
    x, y, w, h = [int(v) for v in box]
    if w < 2 or h < 2:
        return False
    src_w, src_h = img.size
    if bust:
        # Same as MenuDoll.bust: web hair-tile zoom 1/34, feet 1.84.
        scale = min(w, h) / HAIR_ZOOM * BODY_SCALE
        nw, nh = max(1, int(src_w * scale)), max(1, int(src_h * scale))
        im = img.resize((nw, nh), Image.Resampling.NEAREST)
        ox = int(x + w * 0.5 - 64 * scale)
        oy = int(y + h * HAIR_FEET - src_h * scale)
        paste_clip(dst, im, ox, oy, clip_box or box)
        return True
    # Party cards: 80% of the previous 1/78 figure (zoom 97.5). Creator: 1/73, 0.91.
    zoom = 97.5 if party else PORTRAIT_ZOOM
    feet = 0.92 if party else PORTRAIT_FEET
    scale = h / zoom * BODY_SCALE
    nw, nh = max(1, int(src_w * scale)), max(1, int(src_h * scale))
    im = img.resize((nw, nh), Image.Resampling.NEAREST)
    ox = int(x + w * 0.5 - 64 * scale)
    # Composed dolls pad above y=0; feet stay at the bottom of the image.
    oy = int(y + h * feet - src_h * scale)
    paste_clip(dst, im, ox, oy, clip_box or box)
    return True


HAIR_HEX = {
    "black": (0x1D, 0x1B, 0x1A),
    "dark_brown": (0x3B, 0x27, 0x18),
    "brown": (0x6B, 0x44, 0x23),
    "auburn": (0x8E, 0x3B, 0x22),
    "ginger": (0xC4, 0x62, 0x2D),
    "blonde": (0xD9, 0xB4, 0x5A),
    "silver": (0xBD, 0xB8, 0xAD),
}


def tint_rgba(im, rgb):
    tr, tg, tb = rgb
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 8:
                continue
            px[x, y] = ((r * tr) // 255, (g * tg) // 255, (b * tb) // 255, a)
    return im


def compose_plan(layers, hair_color="dark_brown"):
    canvas = Image.new("RGBA", (ART_W, ART_H + ART_PAD), (0, 0, 0, 0))
    feet_x, feet_y, scale = 64, ART_H + ART_PAD, 1
    hair_rgb = HAIR_HEX.get(hair_color) or HAIR_HEX["dark_brown"]
    for L in layers:
        cell = CELLS.get(L["pic"])
        if not cell:
            continue
        im, k = cell["im"], cell["k"] or 1
        w, h = cell["w"], cell["h"]
        ox, oy = cell["ox"], cell["oy"]
        if L.get("ox") is not None:
            ox = L["ox"]
        if L.get("oy") is not None:
            oy = L["oy"]
        sx, sy = L["sx"], L["sy"]
        dw = max(1, int(round(w / k * scale * abs(sx))))
        dh = max(1, int(round(h / k * scale * abs(sy))))
        part = im.resize((dw, dh), Image.Resampling.NEAREST)
        kind = L.get("kind") or ""
        if kind in ("hair_fill", "rear-tail_fill", "tail_fill"):
            part = tint_rgba(part, hair_rgb)
        elif kind in (
            "hair_shade",
            "hair_hi",
            "hair_outline",
            "rear-tail_shade",
            "rear-tail_hi",
            "rear-tail_outline",
            "tail_shade",
            "tail_hi",
            "tail_outline",
        ):
            pass
        elif kind in ("hair", "rear-tail", "tail", "beard") and hair_color not in ("dark_brown", "", "default"):
            part = tint_rgba(part, hair_rgb)
        if sx < 0:
            part = part.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if sy < 0:
            part = part.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        ax = ox / max(1, w) * part.width
        ay = oy / max(1, h) * part.height
        dest_x = feet_x + (L["px"] - 64) * scale
        dest_y = feet_y + (L["py"] - ART_H) * scale
        deg = math.degrees(L["angle"])
        pad = int(math.hypot(part.width, part.height)) + 2
        big = Image.new("RGBA", (part.width + 2 * pad, part.height + 2 * pad))
        big.paste(part, (pad, pad), part)
        cx, cy = pad + ax, pad + ay
        rot = big.rotate(-deg, resample=Image.Resampling.NEAREST, center=(cx, cy))
        canvas.alpha_composite(rot, (int(round(dest_x - cx)), int(round(dest_y - cy))))
    return canvas


def dump_dolls():
    DOLL_DIR.mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    env["PATH"] = "/tmp/luau:" + env.get("PATH", "")
    r = subprocess.run(
        ["luau", "--codegen", "menu-dolls.luau"],
        cwd=GAME,
        capture_output=True,
        text=True,
        env=env,
        timeout=300,
    )
    if r.returncode != 0:
        sys.stderr.write(r.stderr or r.stdout or "menu-dolls failed\n")
        return
    lines = (r.stdout or "").splitlines()
    plans = {}
    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("CELL "):
            parts = line.split()
            name = parts[1]
            w, h = int(parts[2]), int(parts[3])
            ox, oy, k = float(parts[4]), float(parts[5]), float(parts[6])
            i += 1
            hexdata = lines[i] if i < len(lines) else ""
            data = bytes.fromhex(hexdata)
            im = Image.frombytes("RGBA", (w, h), data)
            CELLS[name] = {"im": im, "w": w, "h": h, "ox": ox, "oy": oy, "k": k}
            DOLLS[name] = im
            im.save(DOLL_DIR / f"{name}.png")
            print("cell", name, w, h, "k", k)
        elif line.startswith("PLAN "):
            name = line.split()[1]
            layers = []
            i += 1
            while i < len(lines) and lines[i] != "END":
                if lines[i].startswith("layer\t"):
                    cols = lines[i].split("\t")
                    layer = {
                        "kind": cols[1],
                        "pic": cols[2],
                        "px": float(cols[3]),
                        "py": float(cols[4]),
                        "angle": float(cols[5]),
                        "sx": float(cols[6]),
                        "sy": float(cols[7]),
                    }
                    if len(cols) > 10 and cols[9] != "":
                        layer["ox"] = float(cols[9])
                    if len(cols) > 11 and cols[10] != "":
                        layer["oy"] = float(cols[10])
                    layers.append(layer)
                i += 1
            plans[name] = layers
            PLANS[name] = layers
        i += 1
    for name, layers in plans.items():
        color = "dark_brown"
        for cid in HAIR_HEX:
            if name.endswith("_" + cid):
                color = cid
                break
        im = compose_plan(layers, color)
        im.save(DOLL_DIR / f"{name}.png")
        DOLLS[name] = im
        print("plan", name, "layers", len(layers), color)


def render(pack):
    w, h = int(pack["w"]), int(pack["h"])
    behind = str(pack.get("name") or "") == "home-behind"
    img = Image.new("RGBA", (w, h), rgb(pack["backdrop"]) + (255 if not behind else 0,))
    draw = ImageDraw.Draw(img)
    paper = rgb(pack["paper"])
    face = rgb(pack["face"])
    on = rgb(pack["on"])
    ink = rgb(pack["ink"])
    slate = rgb(pack["slate"])
    frame = rgb(pack["frame"])
    textc = rgb(pack["text"])
    edge = tuple(max(0, c - 20) for c in frame)
    look_pane = None
    for n in pack["nodes"]:
        if n.get("role") == "lookPane" or n.get("id") in ("lookPane", "partyBody"):
            look_pane = (n["x"], n["y"], n["w"], n["h"])
            break

    def in_look_pane(n):
        if not look_pane:
            return True
        px, py, pw, ph = look_pane
        return n["y"] + 2 >= py and n["y"] < py + ph

    def intersect(a, b):
        ax, ay, aw, ah = a
        bx, by, bw, bh = b
        x1, y1 = max(ax, bx), max(ay, by)
        x2, y2 = min(ax + aw, bx + bw), min(ay + ah, by + bh)
        if x2 <= x1 or y2 <= y1:
            return None
        return (x1, y1, x2 - x1, y2 - y1)

    def pane_child(n):
        if not look_pane:
            return False
        px, py, pw, ph = look_pane
        nid = n.get("id") or ""
        role = n.get("role") or ""
        if nid in (
            "mapPick",
            "mapArt",
            "start",
            "waitingBar",
            "exitMenu",
            "reset",
            "closeSet",
            "settings",
            "back",
        ) or role in ("primary", "attract", "window", "frame", "backdrop"):
            return False
        if n["x"] + n["w"] <= px or n["x"] >= px + pw:
            return False
        return n["y"] + 2 >= py

    def skip_below_pane(n):
        if not look_pane or not pane_child(n):
            return False
        px, py, pw, ph = look_pane
        hit = intersect((n["x"], n["y"], n["w"], n["h"]), (px, py, pw, ph))
        return hit is None or hit[3] < 4

    for n in pack["nodes"]:
        x, y, nw, nh = n["x"], n["y"], n["w"], n["h"]
        box = (x, y, nw, nh)
        kind, role = n["kind"], n.get("role") or ""
        if skip_below_pane(n):
            continue
        if look_pane and pane_child(n):
            clipped = intersect(box, look_pane)
            if not clipped:
                continue
            x, y, nw, nh = clipped
            box = clipped
        align = n.get("align") or ""
        if kind == "image":
            key = n.get("themeArt") or ""
            if role == "backdrop":
                if behind or n.get("fill") == 0:
                    key = ""
                else:
                    key = pack.get("artBack") or "wood"
            elif key == "arch":
                key = pack.get("artArch") or "arch"
            elif key == "window":
                key = pack.get("artWindow") or "window"
            elif key == "frame":
                key = pack.get("artFrame") or "frame"
            if role == "themeThumb":
                who = n.get("who") or ""
                key = "window" if who in ("", "classic") else f"{who}_window"
                if who == "plain":
                    key = ""
            art = load_art(key) if key else None
            if art:
                paste_fit(img, art, box, crop=(role == "backdrop" or role == "themeThumb"))
            if role == "character":
                paste_doll(
                    img,
                    box,
                    n.get("pic") or "",
                    n.get("who") or "",
                    clip_box=look_pane if pane_child(n) else (0, 0, w, h),
                    party=n.get("id") == "portraitArt",
                )
            elif role == "bust":
                paste_doll(img, box, n.get("pic") or "", n.get("who") or "", bust=True)
            elif role == "fade":
                ix, iy, iw, ih = int(x), int(y), int(nw), int(nh)
                if iw > 4 and ih > 4:
                    grad = Image.new("L", (iw, 1))
                    gp = grad.load()
                    for gx in range(iw):
                        t = gx / max(1, iw - 1)
                        a = 0 if t >= 0.62 else int(255 * 0.85 * (1 - t / 0.62))
                        gp[gx, 0] = a
                    grad = grad.resize((iw, ih), Image.Resampling.NEAREST)
                    layer = Image.new("RGBA", (iw, ih), rgb(pack["backdrop"]) + (255,))
                    layer.putalpha(grad)
                    img.paste(layer, (ix, iy), layer)
            elif role == "attract":
                ix, iy, iw, ih = int(x), int(y), int(nw), int(nh)
                under = img.crop((ix, iy, ix + iw, iy + ih)).convert("RGBA")
                paint_map(img, box, "islands", attract=True)
                party = ["plan_attract_1", "plan_attract_2", "plan_attract_3", "plan_attract_4"]
                spots = [(0.42, 0.58), (0.55, 0.52), (0.36, 0.70), (0.64, 0.66)]
                # Web ATTRACT_ZOOM: ~12.5 iso-widths across the window, person ~2.2 tiles.
                tile = min(nw, nh) / 12.5
                scale = tile * 2.2 / ART_H
                dw = max(8, 128 * scale)
                dh = max(12, 192 * scale)
                for i, name in enumerate(party):
                    sx, sy = spots[i]
                    dx = x + nw * sx - dw / 2
                    dy = y + nh * sy - dh
                    paste_doll(img, (dx, dy, dw, dh), name, clip_box=(x, y, nw, nh))
                foes = [im for name, im in DOLLS.items() if name.startswith("foe")]
                spots = [
                    (0.28, 0.48), (0.70, 0.44), (0.22, 0.66), (0.78, 0.62),
                    (0.48, 0.40), (0.58, 0.78), (0.34, 0.36), (0.62, 0.34),
                    (0.18, 0.54), (0.82, 0.52), (0.40, 0.74), (0.72, 0.70),
                ]
                if foes:
                    zw = max(8, 48 * scale)
                    zh = zw * 1.4
                    for i, (sx, sy) in enumerate(spots):
                        zimg = foes[i % len(foes)]
                        zim = zimg.resize((int(zw), int(zh)), Image.Resampling.NEAREST)
                        paste_clip(img, zim, int(x + nw * sx - zw / 2), int(y + nh * sy - zh), (x, y, nw, nh))
                # Web fight-in-the-window masks to window.webp. Behind is the whole page.
                if not behind and iw < w * 0.9:
                    win_art = load_art(pack.get("artWindow") or "window")
                    if win_art is not None and iw > 4 and ih > 4:
                        mask = win_art.resize((iw, ih), Image.Resampling.NEAREST).split()[-1]
                        over = img.crop((ix, iy, ix + iw, iy + ih)).convert("RGBA")
                        img.paste(Image.composite(over, under, mask), (ix, iy))
            elif role == "mapPreview":
                paint_map(img, box, n.get("who") or "field", seed=n.get("seed") or 7)
            elif role == "class" or (n.get("id") or "").startswith("class_"):
                pass
        elif kind == "panel":
            if role == "dim":
                overlay = Image.new("RGBA", (max(1, int(nw)), max(1, int(nh))), (11, 8, 8, 207))
                img.alpha_composite(overlay, (int(x), int(y)))
            elif role == "line":
                draw.rectangle((x, y, x + nw, y + nh), fill=edge)
            elif role == "sill":
                draw.rectangle((x, y, x + nw, y + nh), fill=frame, outline=edge)
            elif role in ("bar", "slider"):
                draw.rectangle((x, y, x + nw, y + nh), fill=face)
                frac = float(n.get("fill") or 1)
                draw.rectangle((x, y, x + max(2, nw * frac), y + nh), fill=on)
            else:
                thick = 4 if role == "dialog" else 7 if role == "card" else 8
                panel_box = box
                if look_pane and pane_child(n):
                    panel_box = intersect(box, look_pane)
                if panel_box:
                    px0, py0, pw0, ph0 = panel_box
                    draw.rectangle((px0, py0, px0 + pw0, py0 + ph0), fill=slate, outline=frame, width=thick)
                art_key = n.get("themeArt") or ""
                if art_key == "arch":
                    cap = load_art(pack.get("artArch") or "arch")
                    if cap:
                        cw, ch = nw * 1.08, nw * (197 / 490)
                        nid = str(n.get("id") or "")
                        if nid in ("portrait", "creatorPortrait"):
                            cap_box = (x - nw * 0.04, y, cw, ch)
                        else:
                            cap_box = (x - nw * 0.04, y - ch * 0.32, cw, ch)
                        if look_pane and pane_child(n):
                            cap_box = intersect(cap_box, look_pane) or (0, 0, 0, 0)
                        if cap_box[2] > 2 and cap_box[3] > 2:
                            paste_fit(img, cap, cap_box, crop=False)
        elif kind == "button":
            fill = on if n.get("on") or role == "primary" else face
            tc = ink if n.get("on") or role == "primary" else paper
            if role == "warn":
                fill, tc = (168, 38, 43), (255, 255, 255)
            if role == "link":
                draw_centered(draw, box, n.get("text") or "", paper, n.get("size") or 12, "center")
            else:
                ghost = role == "class" and not n.get("on")
                if not ghost:
                    draw.rectangle((x, y, x + nw, y + nh), fill=fill, outline=edge)
                al = align or ("left" if role in ("class", "roster") else "center")
                label = n.get("text") or ""
                pad_x = 16 if n.get("id") == "mapPick" else 8
                serif_btn = role not in ("keycap", "link")
                if role == "class":
                    cid = (n.get("id") or "").replace("class_", "")
                    icon = load_art("icon_" + cid)
                    if icon:
                        ih = min(28, nh - 8)
                        paste_fit(img, icon, (x + 6, y + (nh - ih) / 2, ih, ih))
                        pad_x = 40
                if role == "roster":
                    pad_x = min(52, nh + 4)
                    if "\n" in label:
                        lines = label.split("\n")
                        clipped = []
                        fnt = font(n.get("size") or 14, bold=True)
                        for line in lines:
                            t = line
                            while t and text_size(draw, t, fnt)[0] > nw - pad_x - 10:
                                t = t[:-1]
                            if t != line and t:
                                t = t[:-1] + "…"
                            clipped.append(t)
                        label = "\n".join(clipped)
                if role == "lookHead":
                    if not in_look_pane(n):
                        continue
                    coded = n.get("looks") or ""
                    hair = ""
                    if coded:
                        parts = coded.split(",")
                        hair = parts[1] if len(parts) > 1 else coded
                    img_name = f"plan_hair_{hair}" if hair else ""
                    clip = look_pane
                    pasted = paste_doll(
                        img, box, img_name, n.get("who") or "knight", bust=True, clip_box=clip
                    )
                    if not pasted:
                        paste_doll(img, box, n.get("pic") or "", n.get("who") or "knight", bust=True, clip_box=clip)
                    label = ""
                if role == "lookTile":
                    pic = n.get("pic") or ""
                    cell = CELLS.get(pic) if pic else None
                    if cell:
                        paste_fit(img, cell["im"], (x + 2, y + 2, nw - 4, nh - 4))
                    elif n.get("who"):
                        draw_centered(draw, box, n.get("who") or "", tc, 10, "center")
                    label = ""
                if role == "swatch":
                    hexcol = n.get("pic") or ""
                    if hexcol.startswith("#") and len(hexcol) >= 7:
                        fill = (int(hexcol[1:3], 16), int(hexcol[3:5], 16), int(hexcol[5:7], 16))
                        draw.rectangle((x, y, x + nw, y + nh), fill=fill, outline=edge)
                    label = ""
                if al == "left":
                    draw_centered(draw, (x + pad_x - 8, y, nw - pad_x, nh), label, tc, n.get("size") or 16, "left", serif=serif_btn)
                else:
                    draw_centered(draw, box, label, tc, n.get("size") or 16, al, serif=serif_btn)
        elif kind == "title":
            draw_centered(
                draw,
                box,
                pack["title1"] + "\n" + pack["title2"],
                paper,
                n.get("size") or 36,
                "center",
                serif=True,
            )
        elif kind == "label":
            if str(n.get("id") or "").startswith("swatchLab") and not in_look_pane(n):
                continue
            col = textc if role == "body" else paper
            al = align or ("center" if role == "center" else "left")
            nid = str(n.get("id") or "")
            if nid == "kit" or nid.startswith("swatchLab"):
                draw_centered(
                    draw,
                    box,
                    n.get("text") or "",
                    col,
                    n.get("size") or 14,
                    al,
                    wrap=nid.startswith("swatchLab"),
                    serif=nid.startswith("swatchLab"),
                    top=True,
                )
            elif role == "body":
                draw_centered(draw, box, n.get("text") or "", col, n.get("size") or 16, al, wrap=True)
            elif role == "roster":
                draw.rectangle((x, y, x + nw, y + nh), fill=face, outline=edge)
                pad_x = min(52, nh + 4)
                label = n.get("text") or ""
                if "\n" in label:
                    lines = label.split("\n")
                    clipped_lines = []
                    fnt = font(n.get("size") or 14, bold=True)
                    for line in lines:
                        t = line
                        while t and text_size(draw, t, fnt)[0] > nw - pad_x - 10:
                            t = t[:-1]
                        if t != line and t:
                            t = t[:-1] + "…"
                        clipped_lines.append(t)
                    label = "\n".join(clipped_lines)
                draw_centered(
                    draw,
                    (x + pad_x - 8, y, nw - pad_x, nh),
                    label,
                    paper,
                    n.get("size") or 14,
                    "left",
                    serif=True,
                )
            else:
                draw_centered(draw, box, n.get("text") or "", col, n.get("size") or 14, al, serif=True)
        elif kind == "input":
            draw.rectangle((x, y, x + nw, y + nh), fill=face, outline=edge)
            draw_centered(
                draw,
                (x + 4, y, nw - 8, nh),
                n.get("text") or "Search",
                textc,
                n.get("size") or 14,
                "left",
            )
    return img.convert("RGB")


def dump_layouts():
    env = os.environ.copy()
    env["PATH"] = "/tmp/luau:" + env.get("PATH", "")
    r = subprocess.run(
        ["luau", "--codegen", "menu-dump.luau"],
        cwd=GAME,
        capture_output=True,
        text=True,
        env=env,
        timeout=90,
    )
    if r.returncode != 0:
        sys.stderr.write(r.stderr or r.stdout)
        sys.exit(1)
    return json.loads(r.stdout)


def reset_menu(page):
    page.evaluate(
        """() => {
      window.WT_STILL_MENU = true;
      const m = document.getElementById('menu');
      if (m) { m.style.display = ''; m.hidden = false; m.dataset.screen = 'home'; }
      const s = document.getElementById('settings');
      if (s) { s.hidden = true; s.style.display = 'none'; }
      document.querySelectorAll('dialog').forEach(d => { try { d.close(); } catch (e) {} });
      const back = document.getElementById('menuBack');
      if (back) back.hidden = true;
      const modes = document.getElementById('modes');
      if (modes) modes.hidden = true;
      const party = document.getElementById('partySetup');
      if (party) party.hidden = true;
    }"""
    )


def web_shots():
    shots = {}
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.stderr.write("playwright missing\n")
        return shots

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(WEB), **k)

        def log_message(self, *a):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), H)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}/"

    def ready(page):
        page.wait_for_function(
            "() => { const b=document.getElementById('play'); return b && b.onclick; }",
            timeout=20000,
        )
        page.wait_for_timeout(300)

    def shot(page, screen, name):
        out = OUT / f"web-{screen}-{name}.png"
        page.screenshot(path=str(out), full_page=False)
        shots[(screen, name)] = out
        print("web", screen, name, out)

    def click(page, sel, timeout=8000):
        page.locator(sel).first.click(timeout=timeout)
        page.wait_for_timeout(350)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            for w, h, name in SIZES:
                page = browser.new_page(viewport={"width": w, "height": h})
                try:
                    page.goto(base + "index.html", wait_until="domcontentloaded", timeout=25000)
                    ready(page)
                    page.wait_for_timeout(4500)
                    shot(page, "home", name)
                    try:
                        page.evaluate("() => { SET.menuFight = 'behind'; }")
                        page.wait_for_timeout(900)
                        shot(page, "home-behind", name)
                        page.evaluate("() => { SET.menuFight = 'window'; }")
                        page.wait_for_timeout(200)
                    except Exception as e:
                        sys.stderr.write(f"web behind {name}: {e}\n")
                    page.evaluate("() => { window.WT_STILL_MENU = true; }")
                    click(page, "#play")
                    shot(page, "modes", name)
                    click(page, "button[data-mode='waves']")
                    shot(page, "party-waves", name)
                    try:
                        click(page, "#wavesMapOpen")
                        shot(page, "maps", name)
                        page.keyboard.press("Escape")
                        page.wait_for_timeout(200)
                    except Exception as e:
                        sys.stderr.write(f"web maps {name}: {e}\n")
                    click(page, "#menuBack")
                    click(page, "button[data-mode='dungeon']")
                    shot(page, "party-dungeons", name)
                    click(page, "#menuBack")
                    click(page, "#menuBack")
                    click(page, "#openSet")
                    shot(page, "settings-theme", name)
                    nav = page.locator("#settings nav button")
                    if nav.count() >= 5:
                        nav.nth(1).click()
                        page.wait_for_timeout(300)
                        shot(page, "settings-facing", name)
                        nav.nth(2).click()
                        page.wait_for_timeout(300)
                        shot(page, "settings-sound", name)
                        nav.nth(3).click()
                        page.wait_for_timeout(300)
                        shot(page, "settings-touch", name)
                        nav.nth(4).click()
                        page.wait_for_timeout(300)
                        shot(page, "settings-keys", name)
                    if nav.count() >= 6:
                        nav.nth(5).click()
                        page.wait_for_timeout(300)
                        shot(page, "settings-guide", name)
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(200)
                    click(page, "#versionButton")
                    shot(page, "news", name)
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(200)
                    click(page, "#creditsButton")
                    shot(page, "credits", name)
                    page.goto(base + "creator.html", wait_until="domcontentloaded", timeout=20000)
                    page.wait_for_timeout(800)
                    shot(page, "creator", name)
                except Exception as e:
                    sys.stderr.write(f"web tour {name}: {e}\n")
                page.close()
            browser.close()
    except Exception as e:
        sys.stderr.write(f"web shots: {e}\n")
    finally:
        httpd.shutdown()
    return shots


def side_by_side(sim, web, label):
    gap = 24
    ww = web.width if web else sim.width
    wh = web.height if web else sim.height
    w = sim.width + gap + ww
    h = max(sim.height, wh) + 40
    canvas = Image.new("RGB", (w, h), (18, 16, 14))
    d = ImageDraw.Draw(canvas)
    d.text((8, 10), "Roblox (layout as painted)", fill=(240, 237, 228), font=font(18))
    canvas.paste(sim, (0, 36))
    if web:
        d.text((sim.width + gap + 8, 10), "Web (same size)", fill=(240, 237, 228), font=font(18))
        canvas.paste(web, (sim.width + gap, 36))
    else:
        d.text((sim.width + gap + 8, 40), "web shot missing", fill=(180, 180, 180), font=font(18))
    d.text((8, h - 22), label, fill=(170, 169, 164), font=font(13))
    return canvas


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    if "--skip-dolls" in sys.argv:
        for path in DOLL_DIR.glob("*.png"):
            im = Image.open(path).convert("RGBA")
            DOLLS[path.stem] = im
            CELLS[path.stem] = {"im": im, "w": im.width, "h": im.height, "ox": im.width / 2, "oy": im.height, "k": 1}
    else:
        dump_dolls()
    packs = dump_layouts()
    shots = {}
    if "--skip-web" not in sys.argv:
        shots = web_shots()
    else:
        for pack in packs:
            path = OUT / f"web-{pack['name']}-{pack['size']}.png"
            if path.exists():
                shots[(pack["name"], pack["size"])] = path
    for pack in packs:
        sim = render(pack)
        sim_path = OUT / f"sim-{pack['name']}-{pack['size']}.png"
        sim.save(sim_path)
        web_path = shots.get((pack["name"], pack["size"]))
        web = Image.open(web_path).convert("RGB") if web_path and Path(web_path).exists() else None
        combo = side_by_side(sim, web, f"{pack['name']} {pack['size']} {pack['w']}x{pack['h']}")
        combo_path = OUT / f"compare-{pack['name']}-{pack['size']}.png"
        combo.save(combo_path)
        print("wrote", combo_path)
    print("count", len(packs))


if __name__ == "__main__":
    main()
