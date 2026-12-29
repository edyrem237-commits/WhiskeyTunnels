#!/usr/bin/env python3
"""Render Roblox menu layouts beside web screenshots. Simulations, not Studio."""
import json, os, subprocess, sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "roblox" / "game"
OUT = Path("/opt/cursor/artifacts/menu-proof")
UI = ROOT / "ui"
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


def font(size, bold=False):
    size = max(10, int(size or 14))
    for name in (
        "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        if os.path.exists(name):
            try:
                return ImageFont.truetype(name, size)
            except OSError:
                pass
    return ImageFont.load_default()


def paste_fit(dst, img, box, crop=False):
    x, y, w, h = [int(v) for v in box]
    if w < 2 or h < 2:
        return
    im = img.copy()
    if crop:
        src_w, src_h = im.size
        scale = max(w / src_w, h / src_h)
        nw, nh = int(src_w * scale), int(src_h * scale)
        im = im.resize((nw, nh), Image.Resampling.LANCZOS)
        left = max(0, (nw - w) // 2)
        top = max(0, (nh - h) // 2)
        im = im.crop((left, top, left + w, top + h))
    else:
        im.thumbnail((w, h), Image.Resampling.LANCZOS)
        ox = x + (w - im.width) // 2
        oy = y + (h - im.height) // 2
        dst.alpha_composite(im, (ox, oy))
        return
    dst.alpha_composite(im, (x, y))


def render(pack):
    w, h = int(pack["w"]), int(pack["h"])
    img = Image.new("RGBA", (w, h), rgb(pack["backdrop"]) + (255,))
    draw = ImageDraw.Draw(img)
    paper = rgb(pack["paper"])
    face = rgb(pack["face"])
    on = rgb(pack["on"])
    ink = rgb(pack["ink"])
    slate = rgb(pack["slate"])
    frame = rgb(pack["frame"])
    textc = rgb(pack["text"])
    for n in pack["nodes"]:
        x, y, nw, nh = n["x"], n["y"], n["w"], n["h"]
        box = (x, y, nw, nh)
        kind, role = n["kind"], n.get("role") or ""
        if kind == "image":
            key = n.get("themeArt") or ""
            if role == "backdrop":
                key = pack.get("artBack") or "wood"
            elif key == "arch":
                key = pack.get("artArch") or "arch"
            elif key == "window":
                key = pack.get("artWindow") or "window"
            elif key == "frame":
                key = pack.get("artFrame") or "frame"
            art = load_art(key) if key else None
            if art:
                paste_fit(img, art, box, crop=(role == "backdrop"))
            elif role == "character":
                draw.rectangle((x, y, x + nw, y + nh), outline=paper)
        elif kind == "panel":
            if role == "dim":
                overlay = Image.new("RGBA", (int(nw), int(nh)), (0, 0, 0, 140))
                img.alpha_composite(overlay, (int(x), int(y)))
            else:
                thick = 4 if role == "dialog" else 7 if role == "card" else 8
                draw.rectangle((x, y, x + nw, y + nh), fill=slate, outline=frame, width=thick)
        elif kind == "button":
            fill = on if n.get("on") or role == "primary" else face
            tc = ink if n.get("on") or role == "primary" else paper
            if role == "warn":
                fill, tc = (168, 38, 43), (255, 255, 255)
            if role == "link":
                draw.text((x + 6, y + 4), n.get("text") or "", fill=paper, font=font(n.get("size") or 12))
            else:
                draw.rectangle((x, y, x + nw, y + nh), fill=fill, outline=frame)
                draw.text((x + 8, y + max(2, nh / 2 - 8)), n.get("text") or "", fill=tc, font=font(n.get("size") or 16))
        elif kind == "title":
            f = font(n.get("size") or 36)
            draw.text((x, y), pack["title1"] + "\n" + pack["title2"], fill=paper, font=f)
        elif kind == "label":
            col = textc if role == "body" else paper
            draw.text((x, y), n.get("text") or "", fill=col, font=font(n.get("size") or 14))
    # Roblox chrome guides
    draw.rectangle((0, 0, w, 58), outline=(255, 80, 80, 180))
    draw.rectangle((0, h - 132, min(380, w), h), outline=(80, 160, 255, 180))
    cap = ImageDraw.Draw(img)
    cap.text((8, 8), f"SIM {pack['name']} {pack['size']} {w}x{h}  Spirit Tunnels", fill=(255, 255, 255), font=font(14))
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
        timeout=60,
    )
    if r.returncode != 0:
        sys.stderr.write(r.stderr or r.stdout)
        sys.exit(1)
    return json.loads(r.stdout)


def web_shots(sizes):
    shots = {}
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        return shots
    import http.server, threading, socketserver

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=str(ROOT), **k)

        def log_message(self, *a):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), H)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/index.html"
    flows = [
        ("home", []),
                    ("modes", ["#play"]),
                    ("party-waves", ["#play", "button[data-mode='waves']"]),
                    ("party-dungeons", ["#play", "button[data-mode='dungeon']"]),
                ("creator", ["a[href='creator.html']"]),
        ("settings-theme", ["#openSet"]),
        ("news", ["#versionButton"]),
        ("credits", ["#creditsButton"]),
    ]
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for w, h, name in sizes:
                page = browser.new_page(viewport={"width": w, "height": h})
                page.goto(url, wait_until="domcontentloaded", timeout=30000)
                page.wait_for_timeout(600)
                for screen, clicks in flows:
                    for sel in clicks:
                        loc = page.locator(sel)
                        if loc.count():
                            loc.first.click(timeout=2000)
                            page.wait_for_timeout(250)
                    path = OUT / f"web-{screen}-{name}.png"
                    page.screenshot(path=str(path), full_page=False)
                    shots[(screen, name)] = path
                    page.evaluate("() => { const m=document.getElementById('menu'); if(m){ m.hidden=false; m.dataset.screen='home'; } const s=document.getElementById('settings'); if(s) s.hidden=true; }")
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(150)
                    page.evaluate("() => { const m=document.getElementById('menu'); if(m){ m.hidden=false; m.dataset.screen='home'; } }")
                page.close()
            browser.close()
    except Exception as e:
        sys.stderr.write(f"web shots: {e}\n")
    finally:
        httpd.shutdown()
    return shots


def side_by_side(sim, web, label):
    gap = 16
    w = sim.width + gap + (web.width if web else sim.width)
    h = max(sim.height, web.height if web else sim.height) + 36
    canvas = Image.new("RGB", (w, h), (20, 18, 16))
    d = ImageDraw.Draw(canvas)
    d.text((8, 8), "Roblox layout simulation", fill=(240, 237, 228), font=font(16))
    canvas.paste(sim, (0, 32))
    if web:
        d.text((sim.width + gap + 8, 8), "Web screenshot (same size)", fill=(240, 237, 228), font=font(16))
        canvas.paste(web, (sim.width + gap, 32))
    else:
        d.text((sim.width + gap + 8, 40), "web shot missing", fill=(180, 180, 180), font=font(16))
    d.text((8, h - 18), label + "  — simulation, not Studio", fill=(170, 169, 164), font=font(12))
    return canvas


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    packs = dump_layouts()
    sizes = [(1366, 768, "laptop"), (1920, 1080, "desktop"), (2560, 1080, "wide"), (844, 390, "phone")]
    shots = web_shots(sizes)
    index = []
    for pack in packs:
        sim = render(pack)
        sim_path = OUT / f"sim-{pack['name']}-{pack['size']}.png"
        sim.save(sim_path)
        web_path = shots.get((pack["name"], pack["size"]))
        web = Image.open(web_path).convert("RGB") if web_path and web_path.exists() else None
        combo = side_by_side(sim, web, f"{pack['name']} {pack['size']} {pack['w']}x{pack['h']}")
        combo_path = OUT / f"compare-{pack['name']}-{pack['size']}.png"
        combo.save(combo_path, quality=85)
        index.append(str(combo_path))
        print("wrote", combo_path)
    # contact sheets per size
    by_size = {}
    for pack in packs:
        by_size.setdefault(pack["size"], []).append(pack)
    for size, group in by_size.items():
        thumbs = []
        for pack in group:
            im = Image.open(OUT / f"sim-{pack['name']}-{pack['size']}.png")
            im.thumbnail((480, 270), Image.Resampling.LANCZOS)
            thumbs.append((pack["name"], im))
        cols = 3
        rows = (len(thumbs) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * 500, rows * 300 + 40), (24, 20, 18))
        d = ImageDraw.Draw(sheet)
        d.text((12, 8), f"Spirit Tunnels Roblox menu — {size} (layout simulation)", fill=(240, 237, 228), font=font(20))
        for i, (name, im) in enumerate(thumbs):
            r, c = divmod(i, cols)
            sheet.paste(im, (c * 500 + 10, r * 300 + 40))
            d.text((c * 500 + 10, r * 300 + 40 + im.height + 4), name, fill=(220, 220, 210), font=font(14))
        sheet.save(OUT / f"sheet-{size}.png")
        print("wrote", OUT / f"sheet-{size}.png")
    print("count", len(index))


if __name__ == "__main__":
    main()
