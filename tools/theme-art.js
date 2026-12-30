// Draws the pictures of the interface themes into ui/themes/: for each the arch over a panel (490 x 197), the wall
// behind the menus (1440 x 900) and the window on the main menu (608 x 843), the sizes of ui/arch.webp and its kin.
// The -frame picture is that window with empty glass, for the live fight behind it (js/64-attract.js).
//   node tools/theme-art.js [theme]
// Colours come from css/themes.css. The views in the windows are the game itself, or its airship.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { open, serve } = require('./devlab-browser.js');

const out = path.join(__dirname, '..', 'ui', 'themes');
const ui = path.join(__dirname, '..', 'ui');
const VIEWS = {
  gothic: { scene: 'interior-church-repaired', zoom: 1.25, up: 0.1 },
  runes: { scene: 'village-mountain', zoom: 1.05 },
  embers: { scene: 'village-burned', zoom: 0.62 },
};

/** Classic still frame + window → iron-only live overlay; glass mask is always a path fill (runs in the page). */
async function liveMenuFramePair(page, framePath, windowPath, theme = 'classic') {
  const b64 = p => fs.readFileSync(p).toString('base64');
  const ext = path.extname(framePath).slice(1) || 'webp';
  return page.evaluate(
    async ({ frameSrc, windowSrc, theme }) => {
      const load = src =>
        new Promise((ok, no) => {
          const i = new Image();
          i.onload = () => ok(i);
          i.onerror = () => no(new Error('frame/window decode'));
          i.src = src;
        });
      const [frame, win] = await Promise.all([load(frameSrc), load(windowSrc)]);
      const w = 608,
        h = 843,
        clip = (g, img) => {
          g.clearRect(0, 0, w, h);
          g.drawImage(img, 0, 0, w, h);
          return g.getImageData(0, 0, w, h);
        };
      const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
      const fd = clip(g, frame);
      const wd = clip(g, win);
      const overlay = g.createImageData(w, h);
      /** Inner glass opening only (path fill — never from frame alpha). */
      function menuWindowGlassPath(theme) {
        if (theme === 'classic')
          return new Path2D(
            'M33 843V290Q36 250 60 211Q95 160 140 124Q210 74 304 36Q398 74 468 124Q513 160 548 211Q572 250 575 290V843Z'
          ); // prettier-ignore
        const top = theme === 'gothic' || theme === 'brass' ? 16 : 8,
          foot = 330,
          inset = 8,
          W = 608,
          l = inset,
          r = W - inset,
          m = W / 2,
          t = top + inset * 0.9,
          H = foot - top,
          p = new Path2D();
        p.moveTo(l, foot);
        if (theme === 'gothic') {
          p.lineTo(l, top + H * 0.88);
          p.bezierCurveTo(l + W * 0.01, top + H * 0.42, m - W * 0.2, top + H * 0.36, m, t);
          p.bezierCurveTo(m + W * 0.2, top + H * 0.36, r - W * 0.01, top + H * 0.42, r, top + H * 0.88);
        } else if (theme === 'brass') {
          const y = top + H * 0.42 + inset * 0.5;
          p.lineTo(l, top + H * 0.72);
          p.lineTo(l + W * 0.1, y);
          p.lineTo(m - W * 0.19 + inset * 0.6, y);
          p.arc(m, y, W * 0.19 - inset * 0.6, Math.PI, 0);
          p.lineTo(r - W * 0.1, y);
          p.lineTo(r, top + H * 0.72);
        } else if (theme === 'runes') {
          p.lineTo(l, top + H * 0.8);
          p.lineTo(m, t);
          p.lineTo(r, top + H * 0.8);
        } else {
          const jag = [0.03, -0.02, 0.05, -0.01, 0.04, 0.0, 0.05, -0.02, 0.03];
          p.lineTo(l, top + H * 0.62);
          for (let i = 0; i < 9; i++) {
            const k = (i + 0.5) / 9,
              y = t + H * 0.12 + H * 0.5 * Math.pow(Math.abs(k - 0.5) * 2, 1.8) + jag[i] * H;
            p.lineTo(l + (r - l) * k, y);
          }
          p.lineTo(r, top + H * 0.6);
        }
        p.lineTo(r, 843);
        p.lineTo(l, 843);
        p.closePath();
        return p;
      }
      const keepFrameThemed = (r, g, b, a, wr, wg, wb) => {
        if (a < 16) return false;
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b,
          sat = Math.max(r, g, b) - Math.min(r, g, b),
          d = Math.hypot(r - wr, g - wg, b - wb);
        if (l > 210 || (l > 175 && sat < 35)) return true;
        if (l < 92 || (l < 138 && sat < 52)) return true;
        if (d > 55) return true;
        return false;
      };
      if (theme === 'classic') {
        const glassPath = menuWindowGlassPath('classic'),
          envC = document.createElement('canvas');
        envC.width = w;
        envC.height = h;
        const eg = envC.getContext('2d');
        eg.lineJoin = 'round';
        eg.lineWidth = 46; // 23 px out from the glass: the iron's outer edge, no painting beyond it
        eg.strokeStyle = '#ffffff';
        eg.stroke(glassPath);
        eg.beginPath();
        eg.arc(304, 118, 64, 0, 7);
        eg.fillStyle = '#ffffff';
        eg.fill();
        const env = eg.getImageData(0, 0, w, h);
        eg.clearRect(0, 0, w, h);
        eg.fillStyle = '#ffffff';
        eg.fill(glassPath);
        const inGlass = eg.getImageData(0, 0, w, h);
        for (let i = 0; i < fd.data.length; i += 4) {
          if (fd.data[i + 3] < 16) continue;
          const inBand = env.data[i + 3] > 128,
            opening = inGlass.data[i + 3] > 128;
          if (!opening && !inBand) continue;
          overlay.data[i] = fd.data[i];
          overlay.data[i + 1] = fd.data[i + 1];
          overlay.data[i + 2] = fd.data[i + 2];
          overlay.data[i + 3] = fd.data[i + 3];
        }
        // the loose bar beside the left post left a thread of the fight between them: close it, as on the right
        for (let y = 262; y < h; y++)
          for (let x = 30; x <= 40; x++) {
            const i = (y * w + x) * 4;
            if (overlay.data[i + 3] < 250) overlay.data.set([32, 32, 30, 255], i);
          }
      } else {
        for (let i = 0; i < fd.data.length; i += 4) {
          const fa = fd.data[i + 3],
            fr = fd.data[i],
            fg = fd.data[i + 1],
            fb = fd.data[i + 2],
            wr = wd.data[i],
            wg = wd.data[i + 1],
            wb = wd.data[i + 2];
          // opaque is iron, rivet or gem (these frames have no painting): a gap there shows the fight through
          if (fa > 240 || keepFrameThemed(fr, fg, fb, fa, wr, wg, wb)) {
            overlay.data[i] = fr;
            overlay.data[i + 1] = fg;
            overlay.data[i + 2] = fb;
            overlay.data[i + 3] = fa;
          }
        }
      }
      const glassC = document.createElement('canvas');
      glassC.width = w;
      glassC.height = h;
      const gg = glassC.getContext('2d');
      gg.fillStyle = '#ffffff';
      gg.fill(menuWindowGlassPath(theme));
      const glass = gg.getImageData(0, 0, w, h);
      const encode = data => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').putImageData(data, 0, 0);
        return c.toDataURL('image/webp', 0.9);
      };
      return { overlay: encode(overlay), glass: encode(glass) };
    },
    {
      frameSrc: `data:image/${ext};base64,${b64(framePath)}`,
      windowSrc: `data:image/${path.extname(windowPath).slice(1) || 'webp'};base64,${b64(windowPath)}`,
      theme,
    }
  );
}

function writeDataUrl(file, url) {
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
}

/** Runs in the page. Returns { arch, back, window } as data URLs. */
async function draw({ theme, view, up }) {
  document.documentElement.dataset.theme = theme;
  const css = getComputedStyle(document.documentElement),
    C = k => css.getPropertyValue('--' + k).trim();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const load = async src => {
    const i = new Image();
    i.src = src;
    await i.decode();
    return i;
  };
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  };
  const mix = (a, b, t) => {
    const n = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)),
      [p, q] = [n(a), n(b)];
    return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); // prettier-ignore
  };
  const shade = (c, t) => mix(c, t < 0 ? '#000000' : '#ffffff', Math.abs(t));

  // ---------- the arch's outline, inside a box w wide, its feet at y = foot and its peak at y = top ----------
  function outline(w, top, foot, inset) {
    const p = new Path2D(),
      l = inset,
      r = w - inset,
      m = w / 2,
      t = top + inset * 0.9,
      H = foot - top;
    p.moveTo(l, foot);
    if (theme === 'gothic') {
      p.lineTo(l, top + H * 0.88);
      p.bezierCurveTo(l + w * 0.01, top + H * 0.42, m - w * 0.2, top + H * 0.36, m, t);
      p.bezierCurveTo(m + w * 0.2, top + H * 0.36, r - w * 0.01, top + H * 0.42, r, top + H * 0.88);
    } else if (theme === 'brass') {
      const y = top + H * 0.42 + inset * 0.5;
      p.lineTo(l, top + H * 0.72);
      p.lineTo(l + w * 0.1, y);
      p.lineTo(m - w * 0.19 + inset * 0.6, y);
      p.arc(m, y, w * 0.19 - inset * 0.6, Math.PI, 0);
      p.lineTo(r - w * 0.1, y);
      p.lineTo(r, top + H * 0.72);
    } else if (theme === 'runes') {
      p.lineTo(l, top + H * 0.8);
      p.lineTo(m, t);
      p.lineTo(r, top + H * 0.8);
    } else {
      const jag = [0.03, -0.02, 0.05, -0.01, 0.04, 0.0, 0.05, -0.02, 0.03];
      p.lineTo(l, top + H * 0.62);
      for (let i = 0; i < 9; i++) {
        const k = (i + 0.5) / 9,
          y = t + H * 0.12 + H * 0.5 * Math.pow(Math.abs(k - 0.5) * 2, 1.8) + jag[i] * H;
        p.lineTo(l + (r - l) * k, y);
      }
      p.lineTo(r, top + H * 0.6);
    }
    p.lineTo(r, foot);
    return p;
  }
  const gem = (g, x, y, r, c) => {
    g.fillStyle = shade(C('face'), -0.3);
    g.beginPath();
    for (const [dx, dy] of [[0, -1.7], [1.2, 0], [0, 1.7], [-1.2, 0]]) g.lineTo(x + dx * r * 1.5, y + dy * r * 1.5); // prettier-ignore
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    for (const [dx, dy] of [[0, -1.5], [1, 0], [0, 1.5], [-1, 0]]) g.lineTo(x + dx * r, y + dy * r); // prettier-ignore
    g.fill();
    g.fillStyle = shade(c, 0.35);
    g.beginPath();
    for (const [dx, dy] of [
      [0, -1.5],
      [0, 0],
      [-1, 0],
    ])
      g.lineTo(x + dx * r, y + dy * r);
    g.fill();
  };
  const cog = (g, x, y, r, teeth, c, hole = 0.5) => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = ((i + 0.5) / (teeth * 4)) * Math.PI * 2,
        q = i % 4 < 2 ? r : r * 0.86;
      g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
    g.closePath();
    g.moveTo(x + r * hole, y);
    g.arc(x, y, r * hole, 0, Math.PI * 2, true);
    g.fill();
  };
  const rivet = (g, x, y, r) => {
    g.fillStyle = '#0007';
    g.beginPath();
    g.arc(x + r * 0.3, y + r * 0.4, r * 1.1, 0, 7);
    g.fill();
    g.fillStyle = C('accent');
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    g.fillStyle = '#ffe7ad';
    g.beginPath();
    g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 7);
    g.fill();
  };
  /** Straight cuts like old carved letters: made up strokes, no real words. */
  const rune = (g, x, y, s, a, c) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.strokeStyle = c;
    g.lineWidth = s * 0.17;
    g.beginPath();
    g.moveTo(0, -s / 2);
    g.lineTo(0, s / 2);
    for (let i = 0; i < 2; i++) {
      const k = (Math.floor(rnd() * 3) - 1.4) * s * 0.3,
        side = rnd() < 0.5 ? -1 : 1;
      g.moveTo(0, k);
      g.lineTo(side * s * 0.32, k + (rnd() < 0.5 ? -1 : 1) * s * 0.26);
    }
    g.stroke();
    g.restore();
  };
  /** A rose window: petals of coloured glass around a stone. */
  const rose = (g, x, y, r, glass) => {
    g.fillStyle = shade(C('frame'), -0.45);
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      g.fillStyle = glass[i % glass.length];
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.29, r * 0.19, a, 0, 7);
      g.fill();
    }
    g.fillStyle = C('accent');
    g.beginPath();
    g.arc(x, y, r * 0.24, 0, 7);
    g.fill();
    g.strokeStyle = shade(C('frame'), 0.25);
    g.lineWidth = r * 0.09;
    for (const q of [r, r * 0.3]) {
      g.beginPath();
      g.arc(x, y, q, 0, 7);
      g.stroke();
    }
  };
  const GLASS = ['#8e1f33', '#3f2c74', '#b98a3c', '#2b4d78'];

  /** The frame around an outline: thick, lit from above, with a dark line on both sides. */
  function frame(g, w, top, foot, thick) {
    const base = C('frame');
    g.lineJoin = theme === 'gothic' ? 'round' : 'miter';
    for (const [inset, width, c] of [
      [thick * 0.5, thick, shade(base, -0.6)],
      [thick * 0.45, thick * 0.72, base],
      [thick * 0.3, thick * 0.18, shade(base, 0.28)],
      [thick * 0.85, thick * 0.12, C('edge')],
    ]) {
      g.strokeStyle = c;
      g.lineWidth = width;
      g.stroke(outline(w, top, foot, inset));
    }
  }

  // ---------- the arch over a panel ----------
  function arch() {
    const g = sheet(490, 197),
      top = theme === 'gothic' ? 14 : theme === 'brass' ? 10 : 6;
    g.save();
    g.translate(12, 0);
    const w = 466;
    g.fillStyle = C('slate');
    g.fill(outline(w, top, 200, 3));
    g.save();
    g.clip(outline(w, top, 200, 3));
    const m = w / 2;
    if (theme === 'gothic') {
      // blind tracery: two lancets and the rose
      g.strokeStyle = C('line');
      g.lineWidth = 3;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(m + s * 200, 200);
        g.quadraticCurveTo(m + s * 185, 128, m + s * 116, 112);
        g.quadraticCurveTo(m + s * 60, 132, m + s * 44, 200);
        g.stroke();
        g.beginPath();
        g.moveTo(m + s * 180, 200);
        g.quadraticCurveTo(m + s * 165, 146, m + s * 116, 130);
        g.quadraticCurveTo(m + s * 74, 146, m + s * 62, 200);
        g.stroke();
        gem(g, m + s * 116, 160, 6, GLASS[1]);
      }
      g.fillStyle = C('slate');
      g.fillRect(0, 178, w, 22);
      rose(g, m, 106, 32, GLASS);
    } else if (theme === 'brass') {
      cog(g, m, 90, 62, 16, shade(C('frame'), -0.25), 0.66);
      g.fillStyle = shade(C('face'), -0.2);
      g.beginPath();
      g.arc(m, 90, 40, 0, 7);
      g.fill();
      g.strokeStyle = C('accent');
      g.lineWidth = 3;
      g.stroke();
      g.lineWidth = 2;
      g.beginPath();
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * (0.8 + (i / 8) * 1.4);
        g.moveTo(m + Math.cos(a) * 34, 90 + Math.sin(a) * 34);
        g.lineTo(m + Math.cos(a) * (i % 2 ? 29 : 25), 90 + Math.sin(a) * (i % 2 ? 29 : 25));
      }
      g.stroke();
      g.strokeStyle = C('paper');
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(m, 90);
      g.lineTo(m + 19, 71);
      g.stroke();
      rivet(g, m, 90, 5);
      for (const s of [-1, 1]) {
        cog(g, m + s * 122, 138, 26, 11, C('line'), 0.45);
        cog(g, m + s * 163, 156, 17, 8, shade(C('frame'), -0.2), 0.4);
      }
    } else if (theme === 'runes') {
      g.strokeStyle = C('line');
      g.lineWidth = 2.5;
      for (const r of [40, 33]) {
        g.beginPath();
        g.arc(m, 104, r, 0, 7);
        g.stroke();
      }
      rune(g, m, 104, 40, 0, C('accent'));
    } else {
      const glow = g.createRadialGradient(m, 70, 4, m, 90, 190);
      glow.addColorStop(0, C('accent') + '88');
      glow.addColorStop(1, C('accent') + '00');
      g.fillStyle = glow;
      g.fillRect(0, 0, w, 178);
      g.strokeStyle = shade(C('face'), -0.35);
      g.lineWidth = 11;
      g.beginPath();
      g.moveTo(m, 30);
      g.lineTo(m, 128);
      g.moveTo(40, 128);
      g.lineTo(w - 40, 128);
      g.moveTo(m - 92, 128);
      g.lineTo(m, 66);
      g.lineTo(m + 92, 128);
      g.stroke();
      g.strokeStyle = C('accent') + 'aa';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(40, 134);
      g.lineTo(w - 40, 134);
      g.stroke();
    }
    g.restore();
    frame(g, w, top, 200, 18);
    if (theme === 'gothic') {
      // leaves climbing the outside, and the flower on top
      g.fillStyle = shade(C('frame'), 0.18);
      for (const s of [-1, 1])
        for (const [dx, y] of [
          [62, 56],
          [104, 73],
          [145, 91],
          [183, 116],
        ]) {
          // prettier-ignore
          g.beginPath();
          g.ellipse(m + s * dx, y, 9, 5, s * -0.7, 0, 7);
          g.fill();
        }
      gem(g, m, 14, 8, C('accent'));
    } else if (theme === 'brass') {
      for (const s of [-1, 1]) for (const dx of [112, 150, 180]) rivet(g, m + s * dx, 98, 4); // prettier-ignore
      rivet(g, m, 16, 5);
    } else if (theme === 'runes') {
      // the beams cross at the top, with letters cut along them
      g.strokeStyle = C('frame');
      g.lineWidth = 13;
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(m - 40, 40);
      g.lineTo(m + 13, 4);
      g.moveTo(m + 40, 40);
      g.lineTo(m - 13, 4);
      g.stroke();
      const a = Math.atan2(150, m);
      for (const s of [-1, 1])
        for (let i = 1; i < 7; i++) rune(g, m + s * i * 31, 18 + i * 31 * 0.665, 12, s * a, C('accent'));
      gem(g, m, 24, 7, C('accent'));
    } else {
      gem(g, m, 34, 7, C('accent'));
    }
    g.restore();
    // the pillars' heads
    if (theme !== 'embers')
      for (const x of [6, 460]) {
        g.fillStyle = shade(C('frame'), 0.14);
        g.fillRect(x, 170, 24, 17);
        g.fillStyle = shade(C('frame'), 0.4);
        g.fillRect(x, 170, 24, 2);
        g.fillStyle = shade(C('frame'), -0.5);
        g.fillRect(x + 3, 187, 18, 5);
        if (theme === 'brass') rivet(g, x + 12, 179, 4);
        if (theme === 'gothic') gem(g, x + 12, 179, 3.5, C('accent'));
      }
    return g.canvas;
  }

  // ---------- the wall behind the menus ----------
  function back() {
    const g = sheet(1440, 900),
      base = C('backdrop');
    g.fillStyle = base;
    g.fillRect(0, 0, 1440, 900);
    const grain = (x, y, w, h, n, a) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = (rnd() < 0.5 ? '#000000' : '#ffffff') + a;
        g.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2);
      }
    };
    if (theme === 'gothic' || theme === 'runes') {
      const row = theme === 'gothic' ? 60 : 90;
      for (let j = 0; j * row < 900; j++)
        for (let x = -rnd() * 120; x < 1440;) {
          const w = row * (1.3 + rnd() * 1.3),
            y = j * row,
            c = mix(base, C('lift'), 0.12 + rnd() * 0.3);
          g.fillStyle = c;
          g.fillRect(x + 2, y + 2, w - 4, row - 4);
          g.fillStyle = shade(c, 0.07);
          g.fillRect(x + 2, y + 2, w - 4, 3);
          g.fillStyle = shade(c, -0.35);
          g.fillRect(x + 2, y + row - 6, w - 4, 4);
          x += w;
        }
      grain(0, 0, 1440, 900, 9000, '0a');
    }
    if (theme === 'gothic') {
      // pointed niches cut into the wall, and red light falling through glass
      for (let x = 120; x < 1440; x += 300) {
        g.fillStyle = '#06030699';
        g.beginPath();
        g.moveTo(x - 85, 900);
        g.lineTo(x - 85, 360);
        g.quadraticCurveTo(x - 75, 200, x, 110);
        g.quadraticCurveTo(x + 75, 200, x + 85, 360);
        g.lineTo(x + 85, 900);
        g.fill();
        g.strokeStyle = C('line');
        g.lineWidth = 5;
        g.stroke();
      }
      for (const [x, c] of [
        [150, '#a01b36'],
        [760, '#4a2f86'],
        [1300, '#a01b36'],
      ]) {
        // prettier-ignore
        const l = g.createRadialGradient(x, 520, 20, x, 520, 460);
        l.addColorStop(0, c + '66');
        l.addColorStop(1, c + '00');
        g.fillStyle = l;
        g.fillRect(0, 0, 1440, 900);
      }
    } else if (theme === 'runes') {
      g.strokeStyle = C('accent') + '3a';
      g.lineWidth = 4;
      for (const r of [390, 330]) {
        g.beginPath();
        g.arc(720, 450, r, 0, 7);
        g.stroke();
      }
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        rune(g, 720 + Math.cos(a) * 360, 450 + Math.sin(a) * 360, 38, a + Math.PI / 2, C('accent') + '66');
      }
      const frost = g.createLinearGradient(0, 900, 0, 560);
      frost.addColorStop(0, '#cfe9f238');
      frost.addColorStop(1, '#cfe9f200');
      g.fillStyle = frost;
      g.fillRect(0, 560, 1440, 340);
    } else if (theme === 'brass') {
      for (let j = 0; j < 5; j++)
        for (let i = -1; i < 7; i++) {
          const x = i * 240 + (j % 2) * 120,
            y = j * 180,
            c = mix(base, C('lift'), 0.15 + rnd() * 0.35),
            s = g.createLinearGradient(x, y, x + 240, y + 180);
          s.addColorStop(0, shade(c, 0.06));
          s.addColorStop(1, shade(c, -0.3));
          g.fillStyle = s;
          g.fillRect(x + 1, y + 1, 238, 178);
          for (const [dx, dy] of [[14, 14], [226, 14], [14, 166], [226, 166], [120, 14], [120, 166]]) rivet(g, x + dx, y + dy, 4); // prettier-ignore
        }
      for (const [x, y, r, n] of [
        [1330, 150, 210, 26],
        [90, 800, 250, 30],
        [1130, 330, 90, 14],
      ]) {
        // prettier-ignore
        g.globalAlpha = 0.55;
        cog(g, x, y, r, n, shade(C('frame'), -0.25), 0.72);
        cog(g, x, y, r * 0.42, 12, shade(C('frame'), -0.1), 0.4);
        g.fillStyle = shade(C('frame'), -0.25);
        for (let k = 0; k < 5; k++) {
          g.save();
          g.translate(x, y);
          g.rotate((k / 5) * Math.PI * 2);
          g.fillRect(r * 0.36, -r * 0.05, r * 0.4, r * 0.1);
          g.restore();
        }
        g.globalAlpha = 1;
      }
      for (const y of [452, 480]) {
        const p = g.createLinearGradient(0, y, 0, y + 20);
        p.addColorStop(0, shade(C('frame'), -0.4));
        p.addColorStop(0.35, C('edge'));
        p.addColorStop(1, shade(C('frame'), -0.6));
        g.fillStyle = p;
        g.fillRect(0, y, 1440, 20);
      }
      grain(0, 0, 1440, 900, 5000, '0c');
    } else {
      // burnt boards, still glowing in the gaps
      for (let x = 0; x < 1440;) {
        const w = 70 + rnd() * 70,
          c = mix(base, C('frame'), 0.25 + rnd() * 0.5);
        g.fillStyle = c;
        g.fillRect(x, 0, w - 4, 900);
        for (let i = 0; i < 34; i++) {
          g.fillStyle = shade(c, -0.2 - rnd() * 0.5);
          g.fillRect(x + rnd() * w * 0.9, rnd() * 900, 1 + rnd() * 3, 40 + rnd() * 200);
        }
        // scales of char
        g.strokeStyle = '#00000066';
        g.lineWidth = 2;
        for (let y = rnd() * 30; y < 900; y += 26 + rnd() * 44) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + w * 0.4, y + rnd() * 12 - 6);
          g.lineTo(x + w - 4, y + rnd() * 12 - 6);
          g.stroke();
        }
        const glow = g.createLinearGradient(0, 900, 0, 250);
        glow.addColorStop(0, C('accent'));
        glow.addColorStop(0.5, '#a5330f');
        glow.addColorStop(1, '#a5330f00');
        g.fillStyle = glow;
        g.fillRect(x + w - 4, 0, 3, 900);
        x += w;
      }
      const heat = g.createLinearGradient(0, 900, 0, 480);
      heat.addColorStop(0, C('accent') + '55');
      heat.addColorStop(1, C('accent') + '00');
      g.fillStyle = heat;
      g.fillRect(0, 480, 1440, 420);
      for (let i = 0; i < 90; i++) {
        const y = 900 * Math.sqrt(rnd());
        g.fillStyle = (rnd() < 0.4 ? '#ffd08a' : C('accent')) + 'cc';
        g.fillRect(rnd() * 1440, y, 1 + rnd() * 3, 1 + rnd() * 3);
      }
    }
    const v = g.createRadialGradient(720, 430, 300, 720, 450, 900);
    v.addColorStop(0, '#0000');
    v.addColorStop(1, '#000b');
    g.fillStyle = v;
    g.fillRect(0, 0, 1440, 900);
    return g.canvas;
  }

  // ---------- the window on the main menu ----------
  async function windowArt(glass = true) {
    const g = sheet(608, 843),
      top = theme === 'gothic' || theme === 'brass' ? 16 : 8,
      line = foot => {
        // the arch takes the upper part, the sides go straight down
        const p = new Path2D(outline(608, top, 330, 8));
        p.lineTo(600, foot);
        p.lineTo(8, foot);
        p.closePath();
        return p;
      };
    g.save();
    g.clip(line(843));
    if (!glass) {
      // left open
    } else if (view) {
      const i = await load(view),
        k = Math.max(608 / i.width, 843 / i.height);
      g.drawImage(i, (608 - i.width * k) / 2, i.height * k * (up || 0), i.width * k, i.height * k);
    } else {
      const sky = g.createLinearGradient(0, 0, 0, 843);
      for (const [at, c] of [[0, '#1c3a44'], [0.45, '#5f7f74'], [0.75, '#d9a45c'], [1, '#a8602f']]) sky.addColorStop(+at, String(c)); // prettier-ignore
      g.fillStyle = sky;
      g.fillRect(0, 0, 608, 843);
      const cloud = (x, y, s, c) => {
        g.fillStyle = c;
        g.beginPath();
        for (const [dx, dy, r] of [[-1.2, 0, 0.5], [-0.5, -0.3, 0.7], [0.3, -0.2, 0.8], [1.1, 0, 0.5]]) g.ellipse(x + dx * s, y + dy * s, r * s, r * s * 0.55, 0, 0, 7); // prettier-ignore
        g.fill();
      };
      cloud(130, 260, 70, '#e9cf9a55');
      cloud(500, 360, 90, '#e9cf9a44');
      for (const [file, x, y, w] of [
        ['pirate-3', 470, 200, 150],
        ['large-13', 310, 470, 560],
      ]) {
        // prettier-ignore
        const s = await load('art/airships/' + file + '.webp'),
          [kind, dir] = String(file).split('-'),
          D = AIRSHIP_ART[kind].dirs[dir],
          [ox, oy, sw, sh] = D.at,
          k = +w / sw;
        g.drawImage(s, 0, 0, sw, sh, +x - w / 2, +y - (sh * k) / 2, sw * k, sh * k);
        for (const p of D.parts)
          g.drawImage(s, p[4], p[5], p[2], p[3], +x - w / 2 + (p[0] - ox) * k, +y - (sh * k) / 2 + (p[1] - oy) * k, p[2] * k, p[3] * k); // prettier-ignore
      }
      for (let i = 0; i < 9; i++) cloud(i * 80 - 10, 790 + (i % 3) * 22, 95, ['#f0d3a0', '#dcae72', '#c98f55'][i % 3]);
    }
    if (theme === 'gothic') {
      // glass in the top, tracery over the view
      const tint = g.createLinearGradient(0, 0, 0, 843);
      tint.addColorStop(0, '#5b1030cc');
      tint.addColorStop(0.4, '#5b103033');
      tint.addColorStop(1, '#2a0d3066');
      g.fillStyle = tint;
      g.fillRect(0, 0, 608, 843);
    }
    if (theme === 'embers') {
      const heat = g.createLinearGradient(0, 843, 0, 200);
      heat.addColorStop(0, '#ff6a1f77');
      heat.addColorStop(0.6, '#8a2a0c44');
      heat.addColorStop(1, '#1a0a0699');
      g.fillStyle = heat;
      g.fillRect(0, 0, 608, 843);
      for (let i = 0; i < 70; i++) {
        g.fillStyle = (rnd() < 0.4 ? '#ffd08a' : C('accent')) + 'dd';
        g.fillRect(rnd() * 608, 120 + rnd() * 720, 2 + rnd() * 3, 2 + rnd() * 3);
      }
    }
    // the bars
    const bars = new Path2D();
    if (theme === 'gothic') {
      for (const x of [206, 402]) {
        bars.moveTo(x, 843);
        bars.lineTo(x, 330);
      }
      for (const [l, r] of [
        [8, 206],
        [206, 402],
        [402, 600],
      ]) {
        // prettier-ignore
        bars.moveTo(l, 400);
        bars.quadraticCurveTo(l + 8, 310, (l + r) / 2, 262);
        bars.quadraticCurveTo(r - 8, 310, r, 400);
      }
    } else if (theme === 'brass') {
      bars.moveTo(304, 843);
      bars.lineTo(304, 640);
      bars.moveTo(8, 640);
      bars.lineTo(600, 640);
    } else if (theme === 'runes') {
      bars.moveTo(8, 275);
      bars.lineTo(600, 275);
    } else {
      // a roof beam that came through the fire, and its braces
      bars.moveTo(8, 250);
      bars.lineTo(600, 262);
      bars.moveTo(150, 252);
      bars.lineTo(304, 90);
      bars.lineTo(458, 258);
    }
    for (const [w, c] of [
      [15, shade(C('frame'), -0.6)],
      [10, C('frame')],
      [2, shade(C('frame'), 0.3)],
    ]) {
      // prettier-ignore
      g.lineWidth = +w;
      g.strokeStyle = String(c);
      g.stroke(bars);
    }
    if (theme === 'gothic') rose(g, 304, 190, 66, GLASS);
    if (theme === 'runes') for (let i = 1; i < 12; i++) rune(g, 10 + i * 49, 275, 11, 0, C('accent'));
    if (theme === 'brass') for (const x of [40, 172, 304, 436, 568]) rivet(g, x, 640, 6);
    g.restore();
    // the frame: the arch's own, carried down the sides
    g.lineJoin = theme === 'gothic' ? 'round' : 'miter';
    for (const [w, c] of [
      [30, shade(C('frame'), -0.6)],
      [21, C('frame')],
      [4, shade(C('frame'), 0.3)],
    ]) {
      // prettier-ignore
      g.lineWidth = +w;
      g.strokeStyle = String(c);
      const p = new Path2D(outline(608, top, 330, 16));
      p.lineTo(592, 860);
      p.moveTo(16, 330);
      p.lineTo(16, 860);
      g.stroke(p);
    }
    if (theme === 'brass') for (const x of [16, 592]) for (let y = 300; y < 843; y += 70) rivet(g, x, y, 6);
    if (theme === 'runes')
      for (const x of [16, 592]) for (let y = 320; y < 843; y += 46) rune(g, x, y, 15, 0, C('accent'));
    if (theme === 'gothic') for (const x of [16, 592]) gem(g, x, 330, 8, C('accent'));
    if (theme !== 'brass') gem(g, 304, { gothic: 26, runes: 30, embers: 62 }[theme], 10, C('accent'));
    return g.canvas;
  }
  const url = c => c.toDataURL('image/webp', 0.86);
  return {
    arch: url(arch()),
    back: url(back()),
    window: url(await windowArt()),
    frame: url(await windowArt(false)),
  };
}

/** Live Islands menu fight, scaled to the window glass (608 x 843). */
async function captureAttractView(page) {
  return page.evaluate(async () => {
    const load = async () => {
      SET.menuFight = 'window';
      attractSyncWindow();
      for (let i = 0; i < 120; i++) attractStep(1 / 30, 'window');
    };
    await load();
    const c = document.createElement('canvas');
    c.width = 608;
    c.height = 843;
    const g = c.getContext('2d');
    g.drawImage(attractPane, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  });
}

/** Glass view plus the carved frame (ui/window-frame.webp). */
async function compositeClassicWindow(page, viewUrl) {
  return page.evaluate(async viewUrl => {
    const decode = async src => {
      const i = new Image();
      i.src = src;
      await i.decode();
      return i;
    };
    const view = await decode(viewUrl);
    const frame = await decode('ui/window-frame.webp');
    const c = document.createElement('canvas');
    c.width = 608;
    c.height = 843;
    const g = c.getContext('2d');
    g.drawImage(view, 0, 0, 608, 843);
    g.drawImage(frame, 0, 0, 608, 843);
    return c.toDataURL('image/webp', 0.86);
  }, viewUrl);
}

/** Runs in the page: the usual window (ui/window.webp, not drawn here) with its glass cut out. */
async function openWindow() {
  const i = new Image();
  i.src = 'ui/window.webp';
  await i.decode();
  const c = document.createElement('canvas');
  c.width = 608;
  c.height = 843;
  const g = c.getContext('2d'),
    glass = new Path2D('M33 843V290Q36 250 60 211Q95 160 140 124Q210 74 304 36Q398 74 468 124Q513 160 548 211Q572 250 575 290V843Z'), // prettier-ignore
    bars = new Path2D(
      'M45 258V843M133 350V843M485 350V843M572 258V843' +
        'M133 350V285Q136 246 180 220Q240 190 304 174Q368 190 440 220Q482 246 485 285V350' +
        'M84 174Q128 220 133 285M526 174Q490 220 485 285'
    );
  g.lineWidth = 10;
  g.stroke(bars);
  g.beginPath();
  g.arc(304, 118, 59, 0, 7);
  g.fill();
  const all = new Path2D('M0 0H608V843H0Z');
  all.addPath(glass);
  g.fill(all, 'evenodd');
  g.globalCompositeOperation = 'source-in';
  g.drawImage(i, 0, 0, 608, 843);
  return c.toDataURL('image/webp', 0.9);
}

(async () => {
  const lab = await open({ width: 900, height: 1240 });
  fs.mkdirSync(out, { recursive: true });
  for (const theme of process.argv[2] ? [process.argv[2]] : ['gothic', 'brass', 'runes', 'embers']) {
    const v = VIEWS[theme];
    const view = v
      ? await lab.page.evaluate(v => {
          // nothing written in the picture
          drawUiTag = () => ({ x: 0, y: 0, w: 0, h: 0 });
          drawStoryWorld = () => {};
          window.WT_DEV.load(v.scene, {});
          window.WT_DEV.step(0.2);
          return window.WT_DEV.shot({ clear: true, bare: true, zoom: v.zoom }).toDataURL('image/png');
        }, v)
      : null;
    const art = await lab.page.evaluate(draw, { theme, view, up: v && v.up });
    for (const [k, url] of Object.entries(art))
      fs.writeFileSync(
        path.join(out, theme + '-' + (k === 'glass' ? 'window-glass' : k) + '.webp'),
        Buffer.from(url.split(',')[1], 'base64')
      );
    const frameFile = path.join(out, theme + '-frame.webp'),
      windowFile = path.join(out, theme + '-window.webp');
    const live = await liveMenuFramePair(lab.page, frameFile, windowFile, theme);
    writeDataUrl(path.join(out, theme + '-frame-overlay.webp'), live.overlay);
    writeDataUrl(path.join(out, theme + '-window-glass.webp'), live.glass);
  }
  let classicProcessed = false;
  if (!process.argv[2]) {
    const { server, base } = await serve();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => lab.errors.push('classic window: ' + e.message));
    await page.goto(base + 'index.html?noaudio=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.WT_DEV && recRun.names, null, { timeout: 60000 });
    const view = await captureAttractView(page);
    const classic = await compositeClassicWindow(page, view);
    fs.writeFileSync(path.join(ui, 'window.webp'), Buffer.from(classic.split(',')[1], 'base64'));
    const frameUrl = await page.evaluate(openWindow);
    fs.writeFileSync(path.join(ui, 'window-frame.webp'), Buffer.from(frameUrl.split(',')[1], 'base64'));
    const pair = await liveMenuFramePair(
      page,
      path.join(ui, 'window-frame.webp'),
      path.join(ui, 'window.webp'),
      'classic'
    );
    writeDataUrl(path.join(ui, 'window-frame-overlay.webp'), pair.overlay);
    writeDataUrl(path.join(ui, 'window-glass.webp'), pair.glass);
    await browser.close();
    server.close();
    classicProcessed = true;
  }
  if (!classicProcessed) {
    const url = await lab.page.evaluate(openWindow);
    fs.writeFileSync(path.join(ui, 'window-frame.webp'), Buffer.from(url.split(',')[1], 'base64'));
    const pair = await liveMenuFramePair(
      lab.page,
      path.join(ui, 'window-frame.webp'),
      path.join(ui, 'window.webp'),
      'classic'
    );
    writeDataUrl(path.join(ui, 'window-frame-overlay.webp'), pair.overlay);
    writeDataUrl(path.join(ui, 'window-glass.webp'), pair.glass);
  }
  await lab.close();
  if (lab.errors.length) {
    console.log(lab.errors.join('\n'));
    process.exitCode = 1;
  }
})();
