#!/usr/bin/env python3
"""Draw Roblox spell-wheel / list layout from dump-spell-radial.luau JSON."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
ART = Path("/opt/cursor/artifacts")
FACE = (30, 30, 32, 255)
SLATE = (37, 37, 39, 255)
PAPER = (240, 237, 228, 255)
INK = (25, 25, 26, 255)
EDGE = (86, 86, 88, 255)
MUTED = (184, 182, 176, 255)
DIM = (107, 105, 100, 255)
FRAME = (52, 52, 55, 255)
LINE = (73, 73, 75, 255)
SHADE = (0, 0, 0, 122)


def hex_rgb(h: str) -> tuple[int, int, int]:
    h = (h or "#b8b6b0").lstrip("#")
    n = int(h, 16) if h else 0xB8B6B0
    return n >> 16, (n >> 8) & 255, n & 255


def font(size: int):
    for name in ("DejaVuSans.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def fit(draw: ImageDraw.ImageDraw, text: str, font, max_w: float):
    if draw.textlength(text, font=font) <= max_w:
        return text
    t = text
    while len(t) > 1 and draw.textlength(t + "…", font=font) > max_w:
        t = t[:-1]
    return t + "…"


def tile(draw: ImageDraw.ImageDraw, x, y, w, h, name, sub, color, unlocked, on, fonts):
    fill = PAPER if on and unlocked else FACE
    ink = INK if on and unlocked else (DIM if not unlocked else PAPER)
    draw.rectangle([x, y, x + w - 1, y + h - 1], fill=fill, outline=PAPER if on else EDGE)
    if color:
        acc = hex_rgb(color) if unlocked else (58, 58, 61)
        draw.rectangle([x, y, x + 3, y + h - 1], fill=acc)
    cx = x + w / 2 + 2
    max_w = w - 16
    draw.text((cx, y + h / 2 - (8 if sub else 3)), fit(draw, name, fonts["name"], max_w), fill=ink, font=fonts["name"], anchor="mm")
    if sub:
        draw.text((cx, y + h / 2 + 12), fit(draw, sub, fonts["sub"], max_w), fill=DIM if not unlocked else (INK if on else MUTED), font=fonts["sub"], anchor="mm")


def hub(draw, cx, cy, w, h, title, sub, fonts):
    x, y = cx - w / 2, cy - h / 2
    draw.polygon([(x, y + h), (x, y), (cx, y - 12), (x + w, y), (x + w, y + h)], fill=SLATE, outline=PAPER)
    draw.rectangle([x + 1, y + 1, x + 4, y + h - 2], fill=FRAME)
    draw.rectangle([x + w - 5, y + 1, x + w - 2, y + h - 2], fill=FRAME)
    draw.text((cx, cy + (1 if sub else 6)), title, fill=PAPER, font=fonts["hub"], anchor="mm")
    if sub:
        draw.text((cx, cy + 15), sub, fill=MUTED, font=fonts["sub"], anchor="mm")


def draw_wheel(data: dict) -> Image.Image:
    img = Image.new("RGBA", (data["vw"], data["vh"]), (16, 12, 14, 255))
    d = ImageDraw.Draw(img, "RGBA")
    d.rectangle([0, 0, data["vw"], data["vh"]], fill=SHADE)
    fonts = {"name": font(16), "sub": font(10), "hub": font(17), "hint": font(12), "title": font(24)}
    tw, th = data["tw"], data["th"]
    for t in data["tiles"]:
        on = t["i"] == data["hover"] + 1
        tile(d, t["x"] - tw / 2, t["y"] - th / 2, tw, th, t["name"], t["sub"], t["color"], t["unlocked"], on, fonts)
    hv = data["tiles"][data["hover"]]
    hub(d, data["cx"], data["cy"], data["hubW"], data["hubH"], hv["name"], "", fonts)
    d.text(
        (data["cx"], data["cy"] + data["ry"] + 48),
        "Click: ready   right click: change   centre: all spells   E: close",
        fill=MUTED,
        font=fonts["hint"],
        anchor="mm",
    )
    return img


def draw_list(data: dict) -> Image.Image:
    L = data["list"]
    img = Image.new("RGBA", (data["vw"], data["vh"]), (16, 12, 14, 255))
    d = ImageDraw.Draw(img, "RGBA")
    d.rectangle([0, 0, data["vw"], data["vh"]], fill=(0, 0, 0, 128))
    fonts = {"name": font(16), "sub": font(10), "hub": font(16), "hint": font(12), "title": font(24), "head": font(17)}
    x, y, w, h = L["x"], L["y"], L["w"], L["h"]
    d.rectangle([x, y, x + w, y + h], fill=SLATE, outline=EDGE)
    d.rectangle([x, y, x + 7, y + h], fill=FRAME)
    d.rectangle([x + w - 7, y, x + w, y + h], fill=FRAME)
    d.text((x + 20, y + 32), "Spell list", fill=PAPER, font=fonts["title"], anchor="ls")
    d.text((x + w - 20, y + 32), "Wandering Mage", fill=MUTED, font=fonts["hint"], anchor="rs")
    d.rectangle([x + 20, y + 44, x + w - 20, y + 45], fill=LINE)
    d.rectangle([x + 408 - 14, y + 56, x + 408 - 13, y + h - 40], fill=LINE)
    for hd in L["heads"]:
        col = hex_rgb(hd["color"]) if hd["open"] else (58, 58, 61)
        d.rectangle([hd["x"], hd["y"] + 3, hd["x"] + 4, hd["y"] + 16], fill=col)
        d.text((hd["x"] + 12, hd["y"] + 15), hd["name"], fill=PAPER if hd["open"] else DIM, font=fonts["head"], anchor="ls")
    for c in L["cells"]:
        on = c["slot"] == 1
        tile(d, c["x"], c["y"], c["w"], c["h"], c["name"], c["sub"], c["color"], c["unlocked"], on and c["slot"] >= 0, fonts)
    hub(d, L["hubX"], L["hubY"], 112, 40, "Your wheel", f"{L['count']} OF {L['n']}", fonts)
    d.text((x + 20, y + h - 14), "Click or drag a spell onto the wheel   right click a place: clear it   dot: on the wheel", fill=PAPER, font=fonts["hint"], anchor="ls")
    return img


def main() -> int:
    ART.mkdir(parents=True, exist_ok=True)
    raw = subprocess.check_output(["luau", "dump-spell-radial.luau"], cwd=ROOT / "roblox/game", text=True)
    data = json.loads(raw.strip().splitlines()[-1])
    wheel = draw_wheel(data)
    listed = draw_list(data)
    both = Image.new("RGBA", (data["vw"] * 2, data["vh"]), (12, 10, 12, 255))
    both.paste(wheel, (0, 0))
    both.paste(listed, (data["vw"], 0))
    wheel_path = ART / "spell_radial_wheel.png"
    list_path = ART / "spell_radial_list.png"
    both_path = ART / "spell_radial_web_layout.png"
    wheel.save(wheel_path)
    listed.save(list_path)
    both.save(both_path)
    print(wheel_path)
    print(list_path)
    print(both_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
