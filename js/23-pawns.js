// Toon pawns: party members drawn from sprite sheets pre-rendered in Blender (tools/blender/pawn_sheets.py).
// Each sheet in assets/pawns/ is one row of 8 cells, one per facing (45 degrees apart). Bodies come in two builds
// (F: longer hourglass torso, M: thick V torso) with the same faceless anime head; hair has one sheet per style,
// rendered on the build its group uses with the body and head held out, so hair behind them is already cut away.
// Cloth and hair are rendered in four greys (outline, shadow, base, highlight) and recoloured here with the class
// colour and the hair colour; each recoloured sheet is cached. Until the sheets load (or if they fail to), drawEnt
// and the portrait fall back to the old block body with the 3D box hair.
const PAWN = {
  meta: null,
  img: /** @type {Record<string, HTMLImageElement>} */ ({}),
  ready: false,
  failed: false,
  tinted: new Map(),
  waiting: new Map(), // portrait canvases drawn before the sheets loaded, redrawn once they arrive
};

function loadPawns() {
  if (typeof fetch !== 'function' || typeof Image === 'undefined') return;
  const v = typeof WT_V !== 'undefined' ? '?v=' + WT_V : '';
  fetch('assets/pawns/pawns.json' + v)
    .then(r => {
      if (!r.ok) throw new Error('pawns.json: HTTP ' + r.status);
      return r.json();
    })
    .then(meta => {
      const names = ['body_F', 'body_M', ...meta.styles.map(/** @param {string} s */ s => 'hair_' + s)];
      return Promise.all(
        names.map(
          n =>
            new Promise((res, rej) => {
              const im = new Image();
              im.onload = () => res((PAWN.img[n] = im));
              im.onerror = () => rej(new Error(n + '.png did not load'));
              im.src = 'assets/pawns/' + n + '.png' + v;
            })
        )
      ).then(() => {
        PAWN.meta = meta;
        PAWN.ready = true;
        for (const [cv, args] of PAWN.waiting) drawPortrait(cv, args[0], args[1], args[2]);
        PAWN.waiting.clear();
      });
    })
    .catch(err => {
      PAWN.failed = true;
      console.warn('Toon pawns unavailable, using block bodies:', err);
    });
}

// '#rrggbb' -> the four sRGB stops that the sheet greys map to: outline, shadow, base, highlight.
// Cloth shadows get a slight warm-cool tint; hair shadows stay plain so dark hair never turns purple.
function pawnPalette(hex, tint = true) {
  const n = parseInt(hex.slice(1), 16),
    L = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.pow(c / 255, 2.2));
  const out = f => f.map(c => Math.round(255 * Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2)));
  return [
    out(L.map(c => c * 0.32)),
    out(L.map((c, i) => c * 0.55 + (tint ? [0.05, 0.02, 0.07][i] : 0))),
    out(L),
    out(L.map(c => c * 0.4 + 0.62)),
  ];
}

// A sheet recoloured with one colour: every grey pixel is mapped onto that colour's four stops
function pawnSheet(name, hex) {
  const key = name + '|' + hex;
  let cv = PAWN.tinted.get(key);
  if (cv) return cv;
  const im = PAWN.img[name];
  cv = document.createElement('canvas');
  cv.width = im.width;
  cv.height = im.height;
  const pen = cv.getContext('2d');
  pen.drawImage(im, 0, 0);
  const data = pen.getImageData(0, 0, cv.width, cv.height),
    px = data.data,
    stops = PAWN.meta.greys,
    pal = pawnPalette(hex, !name.startsWith('hair_'));
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const r = px[i],
      g = px[i + 1],
      b = px[i + 2];
    if (Math.abs(r - g) > 3 || Math.abs(g - b) > 3) continue; // skin, belt, boots, ties keep their colours
    let j = 0;
    while (j < 2 && g > stops[j + 1]) j++;
    const t = Math.max(0, Math.min(1, (g - stops[j]) / (stops[j + 1] - stops[j])));
    for (let c = 0; c < 3; c++) px[i + c] = pal[j][c] + (pal[j + 1][c] - pal[j][c]) * t;
  }
  pen.putImageData(data, 0, 0);
  PAWN.tinted.set(key, cv);
  return cv;
}

// facing angle (radians, game x/y) -> sheet cell 0..7
function pawnDir(face) {
  return (((Math.round((face || 0) / (Math.PI / 4)) % 8) + 8) % 8) | 0;
}

// The build a hairstyle is drawn on: female styles on F, male styles (and anything unknown) on M
function pawnBuild(hairId) {
  return HAIR_STYLES[hairId] && HAIR_STYLES[hairId].group === 'female' ? 'F' : 'M';
}

// Draw a pawn with the ground point under it at (x, y) on pen. k: facing cell. size: draw scale on top of the
// sheet's own (1 = game size). squash: vertical scale (sliding). hairId null draws no hair (helmet on).
function drawPawnAt(pen, x, y, k, cloth, hairId, hairHex, size = 1, squash = 1) {
  const m = PAWN.meta,
    [cw, ch] = m.cell,
    s = m.scale * size,
    dx = x - m.anchor[0] * s,
    dy = y - m.anchor[1] * s * squash;
  pen.drawImage(pawnSheet('body_' + pawnBuild(hairId), cloth), k * cw, 0, cw, ch, dx, dy, cw * s, ch * s * squash);
  if (hairId && PAWN.img['hair_' + hairId])
    pen.drawImage(pawnSheet('hair_' + hairId, hairHex), k * cw, 0, cw, ch, dx, dy, cw * s, ch * s * squash);
}

// A party member in game: called by drawEnt in place of the block body when the sheets are ready
function drawPawn(o, flash) {
  const s = toScreen(o.x, o.y),
    hairId = o.eq && o.eq.head ? null : hairOf(o),
    cloth = flash ? '#ffffff' : o.c.color,
    hair = flash ? '#ffffff' : hairColorOf(o);
  drawPawnAt(ctx, s.x, s.y, pawnDir(o.face), cloth, hairId, hair, 1, o.sliding ? 0.72 : 1);
}

// Height of the top of the head above the ground point, in game px (labels sit above it)
function pawnHeadTop() {
  const m = PAWN.meta;
  return (m.anchor[1] - m.headTop) * m.scale;
}

loadPawns();
