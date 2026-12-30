#!/usr/bin/env python3
"""Web-beside-Roblox pictures for party hair, creator styles, behind, and hair colours."""
import base64
import io
import math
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
    trial = f"plan_trial_{hair_id}_{color}"
    name = trial if trial in rmp.PLANS else f"plan_hair_{hair_id}"
    layers = rmp.PLANS.get(name)
    if layers:
        rmp.DOLLS[name] = rmp.compose_plan(layers, hair_color=color)
    tile = Image.new("RGBA", (box, box), (28, 26, 24, 255))
    if not rmp.paste_doll(tile, (0, 0, box, box), name, "", bust=True):
        return Image.new("RGBA", (box, box), (40, 36, 32, 255))
    return tile


def web_creator_hairs(page, styles, colors, size=96, zoom=1 / 34, feet=1.84, face=None):
    return page.evaluate(
        """({ styles, colors, size, zoom, feet, face }) => {
      const out = {};
      const dir = face == null ? Math.PI / 4 : face;
      for (const hair of styles) {
        for (const color of colors) {
          const c = document.createElement('canvas');
          c.width = c.height = size;
          const look = Object.assign({}, creator.look, {
            hair, hairColor: color,
            gender: hair.startsWith('f_') ? 'Female' : 'Male',
            cid: 'mage'
          });
          drawSlotLook(c, look, {}, zoom, feet, dir);
          out[hair + '/' + color] = c.toDataURL('image/png');
        }
      }
      return out;
    }""",
        {"styles": styles, "colors": colors, "size": size, "zoom": zoom, "feet": feet, "face": face},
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
            styles = list(dict.fromkeys(TWELVE + THREE + ["f_long", "f_bob", "f_braid"]))
            web_hairs = web_creator_hairs(page, styles, SIX, size=120)
            web_hairs.update(
                web_creator_hairs(
                    page,
                    ["m_spiky", "m_ponytail", "m_slick", "f_long", "f_bob", "f_braid", "f_twintails", "f_ponytail", "m_crest", "m_top_knot", "m_nape"],
                    ["dark_brown", "blonde", "silver"],
                    size=160,
                    zoom=1 / 73,
                    feet=0.91,
                )
            )
            for tag, ang in (("s", math.pi * 0.5), ("se", math.pi / 4), ("n", math.pi)):
                got = web_creator_hairs(
                    page,
                    ["m_spiky", "m_ponytail", "m_slick", "f_long", "f_bob", "f_braid", "f_twintails", "f_ponytail", "m_crest", "m_top_knot", "m_nape"],
                    ["dark_brown"],
                    size=160,
                    zoom=1 / 73,
                    feet=0.91,
                    face=ang,
                )
                for k, v in got.items():
                    web_hairs[f"{k}/{tag}"] = v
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

    # Trial styles: web drawSlotLook beside Doll.plan layered hair, nothing cropped.
    trial = ["m_spiky", "m_ponytail", "m_slick", "f_long", "f_bob", "f_braid"]
    tcolors = ["dark_brown", "blonde", "silver"]
    if not web_hairs:
        try:
            from playwright.sync_api import sync_playwright as _sp
            import http.server as _hs, threading as _th, socketserver as _ss

            class H2(_hs.SimpleHTTPRequestHandler):
                def __init__(self, *a, **k):
                    super().__init__(*a, directory=str(ROOT), **k)

                def log_message(self, *a):
                    pass

            httpd2 = _ss.TCPServer(("127.0.0.1", 0), H2)
            port2 = httpd2.server_address[1]
            _th.Thread(target=httpd2.serve_forever, daemon=True).start()
            with _sp() as p:
                browser = p.chromium.launch(args=["--no-sandbox"])
                page = browser.new_page(viewport={"width": 800, "height": 600})
                page.goto(f"http://127.0.0.1:{port2}/creator.html", wait_until="domcontentloaded", timeout=20000)
                page.wait_for_timeout(800)
                web_hairs = web_creator_hairs(page, trial, tcolors, size=160, zoom=1 / 73, feet=0.91)
                browser.close()
            httpd2.shutdown()
        except Exception as e:
            sys.stderr.write(f"trial web: {e}\n")
    cell = 160
    pad = 8
    cols = 6
    W = cols * (cell + pad) + pad
    H = 2 * 6 * (cell + 20) + 40
    trial_img = Image.new("RGB", (W, H), (18, 16, 14))
    d = ImageDraw.Draw(trial_img)
    d.text((8, 6), "Trial styles — web (left trio) vs Roblox Doll.plan layers (right trio) per row", fill=(240, 237, 228), font=font(14))
    y = 28
    for hid in trial:
        x = pad
        for col in tcolors:
            key = hid + "/" + col
            if key in web_hairs:
                im = b64_png(web_hairs[key]).resize((cell, cell), Image.Resampling.NEAREST)
            else:
                im = Image.new("RGB", (cell, cell), (40, 36, 32))
            trial_img.paste(im.convert("RGB"), (x, y))
            d.text((x + 4, y + 4), "web " + col, fill=(255, 255, 255), font=font(11))
            x += cell + pad
        for col in tcolors:
            name = f"plan_trial_{hid}_{col}"
            layers = rmp.PLANS.get(name)
            tile = Image.new("RGBA", (cell, cell), (28, 26, 24, 255))
            if layers:
                rmp.DOLLS[name] = rmp.compose_plan(layers, hair_color=col)
                rmp.paste_doll(tile, (0, 0, cell, cell), name, "mage")
            trial_img.paste(tile.convert("RGB"), (x, y))
            d.text((x + 4, y + 4), "rbx " + col, fill=(255, 255, 255), font=font(11))
            x += cell + pad
        d.text((pad, y + cell + 2), hid, fill=(200, 196, 188), font=font(12))
        y += cell + 20
    trial_img = trial_img.crop((0, 0, W, y + 8))
    trial_img.save(ART / "hair_trial_web_vs_roblox.png")
    print("wrote", ART / "hair_trial_web_vs_roblox.png")

    # 6 styles × 3 facings (south / 3-quarter / north), dark_brown, full head.
    faces = [("s", math.pi * 0.5, "south"), ("se", math.pi / 4, "3/4"), ("n", math.pi, "north")]
    face_web = {k: v for k, v in web_hairs.items() if k.endswith("/s") or k.endswith("/se") or k.endswith("/n")}
    cell = 140
    pad = 8
    cols = 6
    W = cols * (cell + pad) + pad
    y = 28
    H = 6 * (cell + 22) + 40
    face_img = Image.new("RGB", (W, H), (18, 16, 14))
    d = ImageDraw.Draw(face_img)
    d.text((8, 6), "Trial facings — each row: web S / 3/4 / N then Roblox S / 3/4 / N (full spikes)", fill=(240, 237, 228), font=font(14))
    for hid in trial:
        x = pad
        for tag, _ang, lab in faces:
            key = f"{hid}/dark_brown/{tag}"
            if key in face_web:
                im = b64_png(face_web[key]).resize((cell, cell), Image.Resampling.NEAREST)
            else:
                im = Image.new("RGB", (cell, cell), (40, 36, 32))
            face_img.paste(im.convert("RGB"), (x, y))
            d.text((x + 4, y + 4), "web " + lab, fill=(255, 255, 255), font=font(11))
            x += cell + pad
        for tag, _ang, lab in faces:
            name = f"plan_trial_face_{hid}_{tag}"
            layers = rmp.PLANS.get(name)
            tile = Image.new("RGBA", (cell, cell), (28, 26, 24, 255))
            if layers:
                rmp.DOLLS[name] = rmp.compose_plan(layers, hair_color="dark_brown")
                rmp.paste_doll(tile, (0, 0, cell, cell), name, "")
            face_img.paste(tile.convert("RGB"), (x, y))
            d.text((x + 4, y + 4), "rbx " + lab, fill=(255, 255, 255), font=font(11))
            x += cell + pad
        d.text((pad, y + cell + 2), hid, fill=(200, 196, 188), font=font(12))
        y += cell + 22
    face_img = face_img.crop((0, 0, W, y + 8))
    face_img.save(ART / "hair_trial_facings_web_vs_roblox.png")
    print("wrote", ART / "hair_trial_facings_web_vs_roblox.png")

    def top_of_head(img, size=220):
        """Full-size crop of the crown; pad so spikes are not cut."""
        if img is None:
            return Image.new("RGB", (size, size), (24, 22, 20))
        im = img.convert("RGBA")
        a = im.split()[-1]
        bbox = a.getbbox() or (0, 0, im.width, im.height)
        top = max(0, bbox[1] - 8)
        head = im.crop((bbox[0], top, bbox[2], min(im.height, top + int((bbox[2] - bbox[0]) * 0.72))))
        canvas = Image.new("RGB", (size, size), (24, 22, 20))
        head = head.resize((size, int(head.height * size / max(1, head.width))), Image.Resampling.NEAREST)
        canvas.paste(head.convert("RGB"), (0, max(0, (size - head.height) // 2)))
        return canvas

    def rbx_full(name, color="dark_brown", who=""):
        layers = rmp.PLANS.get(name)
        if layers:
            return rmp.compose_plan(layers, hair_color=color)
        return rmp.DOLLS.get(name)

    # Full-size top-of-head: web beside Roblox, spiky, match / party / creator.
    spiky_web = None
    key = "m_spiky/dark_brown"
    if key in web_hairs:
        spiky_web = b64_png(web_hairs[key])
    spiky_match = rbx_full("plan_match_knight") or rbx_full("plan_trial_m_spiky_dark_brown", "dark_brown")
    spiky_party = rbx_full("plan_knight") or spiky_match
    spiky_creator = rbx_full("plan_trial_m_spiky_dark_brown", "dark_brown") or spiky_match
    if spiky_web is not None and spiky_match is not None:
        crops = Image.new("RGB", (220 * 2 + 24, 220 * 3 + 80), (18, 16, 14))
        d = ImageDraw.Draw(crops)
        rows = [
            ("match", spiky_web, spiky_match),
            ("party", spiky_web, spiky_party),
            ("creator", spiky_web, spiky_creator),
        ]
        for i, (lab, webim, rbxim) in enumerate(rows):
            y = 28 + i * (220 + 24)
            d.text((8, y - 20), f"spiky {lab} — web left, Roblox right (full-size crown)", fill=(240, 237, 228), font=font(14))
            crops.paste(top_of_head(webim), (8, y))
            crops.paste(top_of_head(rbxim), (8 + 220 + 8, y))
        crops.save(ART / "spiky_top_web_vs_roblox.png")
        print("wrote", ART / "spiky_top_web_vs_roblox.png")

    # Every trial female + extra, from behind (north).
    behind_ids = trial + ["f_twintails", "f_ponytail", "m_crest", "m_top_knot", "m_nape"]
    cell = 130
    pad = 8
    W = 4 * (cell + pad) + pad
    rows_n = (len(behind_ids) + 1) // 2
    behind_img = Image.new("RGB", (W, rows_n * (cell + 22) + 40), (18, 16, 14))
    d = ImageDraw.Draw(behind_img)
    d.text((8, 6), "From behind — web left, Roblox right (no leftover class long hair)", fill=(240, 237, 228), font=font(14))
    y = 28
    x = pad
    n = 0
    for hid in behind_ids:
        keyn = f"{hid}/dark_brown/n"
        if keyn in web_hairs:
            wim = b64_png(web_hairs[keyn]).resize((cell, cell), Image.Resampling.NEAREST)
        else:
            wim = Image.new("RGB", (cell, cell), (40, 36, 32))
        name = f"plan_trial_face_{hid}_n"
        tile = Image.new("RGBA", (cell, cell), (28, 26, 24, 255))
        layers = rmp.PLANS.get(name)
        if layers:
            rmp.DOLLS[name] = rmp.compose_plan(layers, hair_color="dark_brown")
            rmp.paste_doll(tile, (0, 0, cell, cell), name, "")
        behind_img.paste(wim.convert("RGB"), (x, y))
        behind_img.paste(tile.convert("RGB"), (x + cell + pad, y))
        d.text((x + 4, y + cell + 2), hid, fill=(200, 196, 188), font=font(11))
        n += 1
        if n % 2 == 0:
            x = pad
            y += cell + 22
        else:
            x = pad + 2 * (cell + pad)
    behind_img = behind_img.crop((0, 0, W, y + cell + 24 if n % 2 else y + 8))
    behind_img.save(ART / "hair_behind_web_vs_roblox.png")
    print("wrote", ART / "hair_behind_web_vs_roblox.png")

    match = rmp.DOLLS.get("plan_match_knight")
    if match:
        # Keep a generous top margin so spikes are not cropped.
        boxed = Image.new("RGBA", (match.width + 40, match.height + 40), (24, 22, 20, 255))
        boxed.paste(match, (20, 20), match)
        boxed.save(ART / "inmatch_knight_now.png")
        print("wrote", ART / "inmatch_knight_now.png")
        old_p = ART / "inmatch_knight_0dd38c60.png"
        if old_p.exists():
            old = Image.open(old_p).convert("RGBA")
            side(old.convert("RGB"), boxed.convert("RGB"), "In-match knight 0dd38c60", "In-match knight now (default hair)", "inmatch_knight_0dd38c60_vs_now.png")
    print("ok")


if __name__ == "__main__":
    main()
