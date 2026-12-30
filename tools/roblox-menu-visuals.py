#!/usr/bin/env python3
"""Web-beside-Roblox pictures for party hair, creator styles, behind, and hair colours."""
import base64
import io
import os
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
import importlib.util

spec = importlib.util.spec_from_file_location("rmp", ROOT / "tools" / "roblox-menu-proof.py")
rmp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rmp)

ART = Path("/opt/cursor/artifacts")
SIX = ["dark_brown", "blonde", "black", "auburn", "silver", "ginger"]
THREE = ["m_spiky", "m_swept", "m_ponytail"]
TWELVE = [
    "m_spiky",
    "m_swept",
    "m_slick",
    "m_curtain",
    "m_ponytail",
    "m_crest",
    "m_quiff",
    "m_brush_up",
    "m_heavy_part",
    "m_top_knot",
    "m_raven",
    "m_nape",
]


def font(size):
    for name in (
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ):
        if os.path.exists(name):
            return ImageFont.truetype(name, size)
    return ImageFont.load_default()


def b64_png(data_url):
    raw = data_url.split(",", 1)[1]
    return Image.open(io.BytesIO(base64.b64decode(raw))).convert("RGBA")


def label_bar(w, text):
    bar = Image.new("RGB", (w, 28), (22, 20, 18))
    d = ImageDraw.Draw(bar)
    d.text((8, 6), text, fill=(240, 237, 228), font=font(16))
    return bar


def side(a, b, left, right, name):
    gap = 16
    w = a.width + gap + b.width
    h = max(a.height, b.height) + 36
    canvas = Image.new("RGB", (w, h), (18, 16, 14))
    d = ImageDraw.Draw(canvas)
    d.text((8, 8), left, fill=(240, 237, 228), font=font(16))
    d.text((a.width + gap + 8, 8), right, fill=(240, 237, 228), font=font(16))
    canvas.paste(a.convert("RGB"), (0, 32))
    canvas.paste(b.convert("RGB"), (a.width + gap, 32))
    out = ART / name
    canvas.save(out)
    print("wrote", out)
    return out


def crop_arch(img, frac=(0.18, 0.08, 0.48, 0.92)):
    w, h = img.size
    x0, y0, x1, y1 = frac
    return img.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))


def roblox_bust(hair_id, color="dark_brown", box=96):
    name = f"plan_hair_{hair_id}"
    layers = rmp.PLANS.get(name)
    if layers:
        rmp.DOLLS[name] = rmp.compose_plan(layers, hair_color=color)
    tile = Image.new("RGBA", (box, box), (28, 26, 24, 255))
    if not rmp.paste_doll(tile, (0, 0, box, box), name, "", bust=True):
        return Image.new("RGBA", (box, box), (40, 36, 32, 255))
    return tile


def web_creator_hairs(page, styles, colors, size=96, zoom=1 / 34, feet=1.84):
    return page.evaluate(
        """({ styles, colors, size, zoom, feet }) => {
      const out = {};
      const face = Math.PI / 4;
      for (const hair of styles) {
        for (const color of colors) {
          const c = document.createElement('canvas');
          c.width = c.height = size;
          const look = Object.assign({}, creator.look, {
            hair, hairColor: color, gender: 'Male', cid: 'knight'
          });
          drawSlotLook(c, look, {}, zoom, feet, face);
          out[hair + '/' + color] = c.toDataURL('image/png');
        }
      }
      return out;
    }""",
        {"styles": styles, "colors": colors, "size": size, "zoom": zoom, "feet": feet},
    )


def grid(pairs, cols, cell, labels_top=None):
    pad = 8
    rows = (len(pairs) + cols - 1) // cols
    w = cols * (cell + pad) + pad
    h = rows * (cell + pad + 18) + pad + 8
    img = Image.new("RGB", (w, h), (24, 22, 20))
    d = ImageDraw.Draw(img)
    for i, im in enumerate(pairs):
        c, r = i % cols, i // cols
        x, y = pad + c * (cell + pad), pad + r * (cell + pad + 18)
        img.paste(im.convert("RGB").resize((cell, cell), Image.Resampling.NEAREST), (x, y))
        if labels_top and i < len(labels_top):
            d.text((x, y + cell + 2), labels_top[i], fill=(200, 196, 188), font=font(11))
    return img


def main():
    ART.mkdir(parents=True, exist_ok=True)
    rmp.dump_dolls()
    packs = rmp.dump_layouts()
    party = next(p for p in packs if p["name"] == "party-waves" and p["size"] == "desktop")
    behind = next(p for p in packs if p["name"] == "home-behind" and p["size"] == "desktop")
    looks = next((p for p in packs if p["name"] == "party-looks" and p["size"] == "desktop"), None)
    creator_pack = next((p for p in packs if p["name"] == "creator" and p["size"] == "desktop"), None)

    roblox_party = rmp.render(party)
    roblox_behind = rmp.render(behind)
    roblox_looks = rmp.render(looks) if looks else None
    roblox_creator = rmp.render(creator_pack) if creator_pack else None
    roblox_party.save(ART / "party_waves_roblox_desktop.png")
    roblox_behind.save(ART / "home_behind_roblox_desktop.png")

    web_party = web_behind = web_creator = None
    web_hairs = {}
    try:
        from playwright.sync_api import sync_playwright
        import http.server, threading, socketserver

        class H(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *a, **k):
                super().__init__(*a, directory=str(ROOT), **k)

            def log_message(self, *a):
                pass

        httpd = socketserver.TCPServer(("127.0.0.1", 0), H)
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{port}/"
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            page = browser.new_page(viewport={"width": 1920, "height": 1080})
            page.goto(base + "index.html", wait_until="domcontentloaded", timeout=25000)
            page.wait_for_function("() => { const b=document.getElementById('play'); return b && b.onclick; }", timeout=20000)
            page.wait_for_timeout(3500)
            page.evaluate("() => { SET.menuFight = 'behind'; }")
            page.wait_for_timeout(1200)
            web_behind = Image.open(io.BytesIO(page.screenshot(type="png", full_page=False))).convert("RGB")
            page.evaluate("() => { SET.menuFight = 'window'; }")
            page.locator("#play").first.click()
            page.wait_for_timeout(400)
            page.locator("button[data-mode='waves']").first.click()
            page.wait_for_timeout(600)
            web_party = Image.open(io.BytesIO(page.screenshot(type="png", full_page=False))).convert("RGB")
            page.goto(base + "creator.html", wait_until="domcontentloaded", timeout=20000)
            page.wait_for_timeout(1200)
            web_creator = Image.open(io.BytesIO(page.screenshot(type="png", full_page=False))).convert("RGB")
            styles = list(dict.fromkeys(TWELVE + THREE))
            web_hairs = web_creator_hairs(page, styles, SIX, size=120)
            browser.close()
        httpd.shutdown()
    except Exception as e:
        sys.stderr.write(f"web visuals: {e}\n")

    if web_party:
        side(roblox_party, web_party, "Roblox party", "Web party (same size)", "party_knight_roblox_vs_web.png")
        side(
            crop_arch(roblox_party),
            crop_arch(web_party),
            "Roblox knight (arch crop)",
            "Web knight (arch crop)",
            "party_knight_arch_closeup.png",
        )
    else:
        roblox_party.save(ART / "party_knight_roblox_only.png")

    if web_behind:
        side(roblox_behind, web_behind, "Roblox behind the whole menu", "Web behind (same size)", "home_fight_behind_the_whole_menu.png")
    else:
        roblox_behind.save(ART / "home_behind_roblox_only.png")

    if web_creator and roblox_creator:
        side(roblox_creator, web_creator, "Roblox creator", "Web creator (same size)", "creator_roblox_vs_web.png")
    if roblox_looks:
        roblox_looks.save(ART / "party_looks_roblox_desktop.png")

    # 12-style close-up: web drawSlotLook beside Roblox overlay bust.
    cells_w, cells_r, labels = [], [], []
    for hid in TWELVE:
        key = hid + "/dark_brown"
        if key in web_hairs:
            cells_w.append(b64_png(web_hairs[key]))
        else:
            cells_w.append(Image.new("RGB", (120, 120), (40, 36, 32)))
        cells_r.append(roblox_bust(hid, "dark_brown", 120))
        labels.append(hid.replace("m_", "").replace("_", " "))
    web_row = grid(cells_w, 6, 120, labels)
    rbx_row = grid(cells_r, 6, 120, labels)
    twelve = Image.new("RGB", (max(web_row.width, rbx_row.width), web_row.height + rbx_row.height + 56), (18, 16, 14))
    d = ImageDraw.Draw(twelve)
    d.text((8, 8), "Web hair tiles (drawSlotLook, 12 styles)", fill=(240, 237, 228), font=font(16))
    twelve.paste(web_row, (0, 32))
    d.text((8, 36 + web_row.height), "Roblox in-match Doll.plan (same 12 styles)", fill=(240, 237, 228), font=font(16))
    twelve.paste(rbx_row, (0, 60 + web_row.height))
    twelve.save(ART / "creator_hair_12_web_vs_roblox.png")
    print("wrote", ART / "creator_hair_12_web_vs_roblox.png")

    # 6 colours × 3 styles vs web-rendered hair.
    cell = 100
    cols = 6
    rows = 3
    pad = 10
    block_w = cols * (cell + pad) + pad
    block_h = rows * (cell + pad) + pad
    web_block = Image.new("RGB", (block_w, block_h), (24, 22, 20))
    rbx_block = Image.new("RGB", (block_w, block_h), (24, 22, 20))
    for r, hid in enumerate(THREE):
        for c, col in enumerate(SIX):
            x, y = pad + c * (cell + pad), pad + r * (cell + pad)
            key = hid + "/" + col
            if key in web_hairs:
                web_block.paste(b64_png(web_hairs[key]).resize((cell, cell), Image.Resampling.NEAREST), (x, y))
            rbx_block.paste(roblox_bust(hid, col, cell), (x, y))
    combo = Image.new("RGB", (block_w, block_h * 2 + 72), (18, 16, 14))
    d = ImageDraw.Draw(combo)
    d.text((8, 8), "Web drawHairParts — 3 styles × 6 colours", fill=(240, 237, 228), font=font(16))
    combo.paste(web_block, (0, 32))
    d.text((8, 40 + block_h), "Roblox in-match hair × Color3 0–1 (same 3×6)", fill=(240, 237, 228), font=font(16))
    combo.paste(rbx_block, (0, 64 + block_h))
    combo.save(ART / "hair_color_6x3_web_vs_roblox.png")
    print("wrote", ART / "hair_color_6x3_web_vs_roblox.png")
    print("ok")


if __name__ == "__main__":
    main()
