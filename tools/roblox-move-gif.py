#!/usr/bin/env python3
"""Render gif-sim.luau as a two-panel follow-cam GIF (simulation, not Studio)."""
from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image, ImageDraw

W, H = 760, 560
PANEL_H = 248
SCALE = 42
TRAIL = 18


def parse(rows: list[str]) -> list[dict]:
    out = []
    for ln in rows:
        t, ox, oy, nx, ny, nz, ax, ay, rx, ry, wx = map(float, ln.split(","))
        out.append(
            dict(t=t, oldX=ox, oldY=oy, newX=nx, newY=ny, z=nz, authX=ax, authY=ay, rx=rx, ry=ry, wall=wx)
        )
    return out


def to_px(x: float, y: float, cx: float, cy: float, top: int) -> tuple[int, int]:
    px = int(W / 2 + (x - cx) * SCALE)
    py = int(PANEL_H / 2 + 12 + (y - cy) * SCALE) + top
    return px, py


def trail_pts(frames: list[dict], i: int, keyx: str, keyy: str, cx: float, cy: float, top: int):
    pts = []
    for j in range(max(0, i - TRAIL), i + 1):
        pts.append(to_px(frames[j][keyx], frames[j][keyy], cx, cy, top))
    return pts


def dot(d: ImageDraw.ImageDraw, p: tuple[int, int], r: int, fill, outline=(36, 24, 18), lift: int = 0):
    x, y = p[0], p[1] - lift
    d.ellipse((x - r, y - r, x + r, y + r), fill=fill, outline=outline)


def panel(img: Image.Image, top: int, title: str, frames: list[dict], i: int, kind: str):
    layer = Image.new("RGB", (W, PANEL_H), (32, 22, 18))
    d = ImageDraw.Draw(layer)
    local_top = 0
    f = frames[i]
    if kind == "old":
        cx, cy = f["oldX"], f["oldY"]
    else:
        cx, cy = f["newX"], f["newY"]

    # ground ticks
    x0, x1 = int(cx - 8), int(cx + 8)
    y0, y1 = int(cy - 5), int(cy + 5)
    for gx in range(x0, x1 + 1):
        a = to_px(gx, y0, cx, cy, local_top)
        b = to_px(gx, y1, cx, cy, local_top)
        d.line((a, b), fill=(52, 38, 32))
    for gy in range(y0, y1 + 1):
        a = to_px(x0, gy, cx, cy, local_top)
        b = to_px(x1, gy, cx, cy, local_top)
        d.line((a, b), fill=(52, 38, 32))

    # wall as a thin north-south bar
    wa = to_px(f["wall"] - 0.45, 72.2, cx, cy, local_top)
    wb = to_px(f["wall"] + 0.45, 80.0, cx, cy, local_top)
    box = [min(wa[0], wb[0]), min(wa[1], wb[1]), max(wa[0], wb[0]), max(wa[1], wb[1])]
    d.rectangle(box, fill=(86, 58, 44), outline=(28, 18, 14))

    you_fill = (220, 96, 72) if kind == "old" else (236, 204, 96)
    if kind == "old":
        pts = trail_pts(frames, i, "oldX", "oldY", cx, cy, local_top)
        if len(pts) > 1:
            d.line(pts, fill=(180, 70, 54), width=3)
        srv = to_px(f["authX"], f["authY"], cx, cy, local_top)
        you = to_px(f["oldX"], f["oldY"], cx, cy, local_top)
        dot(d, srv, 7, (110, 150, 196))
        d.text((srv[0] + 10, srv[1] - 8), "server", fill=(170, 196, 220))
        dot(d, you, 9, you_fill)
        d.text((you[0] + 10, you[1] - 18), "you (SNAP)", fill=(236, 228, 214))
    else:
        pts = trail_pts(frames, i, "newX", "newY", cx, cy, local_top)
        if len(pts) > 1:
            d.line(pts, fill=(210, 176, 72), width=3)
        p2 = to_px(f["rx"], f["ry"], cx, cy, local_top)
        srv = to_px(f["authX"], f["authY"], cx, cy, local_top)
        you = to_px(f["newX"], f["newY"], cx, cy, local_top)
        lift = int(f["z"] * 18)
        if lift:
            dot(d, you, 5, (70, 54, 40), outline=(70, 54, 40), lift=0)
        dot(d, p2, 7, (120, 188, 112))
        d.text((p2[0] + 10, p2[1] - 8), "p2 interp", fill=(170, 214, 160))
        dot(d, srv, 6, (90, 120, 160))
        d.text((srv[0] + 10, srv[1] + 6), "server", fill=(150, 170, 196))
        dot(d, you, 9, you_fill, lift=lift)
        d.text((you[0] + 10, you[1] - 18 - lift), "you (predict)", fill=(236, 228, 214))

    d.rectangle((0, 0, W, 26), fill=(16, 10, 8))
    d.text((12, 7), title, fill=(236, 228, 214))
    d.text((W - 228, 7), f"t={f['t']:.2f}s   +200 ms ping", fill=(180, 168, 150))
    img.paste(layer, (0, top))


def main() -> None:
    src = Path(sys.argv[1])
    dest = Path(sys.argv[2])
    rows = [ln.strip() for ln in src.read_text().splitlines() if ln[:1].isdigit()]
    frames = parse(rows)
    if len(frames) < 10:
        raise SystemExit(f"no dump rows in {src}")
    out: list[Image.Image] = []
    for i in range(0, len(frames), 3):
        img = Image.new("RGB", (W, H), (16, 10, 8))
        d = ImageDraw.Draw(img)
        d.text((12, 8), "Spirit Tunnels movement  |  simulation (not Roblox Studio)", fill=(236, 228, 214))
        panel(img, 32, "0e3953d: constant walk + SNAP tug  (rubber-band)", frames, i, "old")
        panel(img, 32 + PANEL_H + 8, "now: predict + replay, draw every frame", frames, i, "new")
        d.text(
            (12, H - 22),
            "Walk, turn, slide along the wall, jump. Gold/red = you. Blue = delayed server. Green = other player.",
            fill=(160, 148, 132),
        )
        out.append(img)
    out[0].save(dest, save_all=True, append_images=out[1:], duration=50, loop=0, optimize=True)
    print(f"wrote {dest} ({len(out)} frames)")


if __name__ == "__main__":
    main()
