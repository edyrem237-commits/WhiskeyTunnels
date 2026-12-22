// Campaign world map: a hexagon grid with the sea on the left and the demon's lair at the far right.
// The village gate opens it; picking a hex next to a finished one starts a venture there (startVenture in 21-story.js).
// The layout and terrain are `worldMap` in data/story.json, one character per hexagon.
const WORLD = STORY.worldMap || { rows: ['HL'], terrain: {} };
const HEX_ROOT3 = Math.sqrt(3);
const hexKey = (c, r) => c + ',' + r;
/** Every hexagon on the map: column, row and terrain character. */
const WORLD_HEXES = WORLD.rows.flatMap((row, r) =>
  [...row].flatMap((t, c) => (t === ' ' ? [] : [{ c, r, t, key: hexKey(c, r) }]))
);
const WORLD_BY_KEY = new Map(WORLD_HEXES.map(h => [h.key, h]));
const hexTerrain = h => (WORLD.terrain || {})[h.t] || {};
const hexName = h => hexTerrain(h).name || 'Land';
/** Finished hexes at the start of a campaign: only the home village. */
function homeHexes() {
  return new Map(WORLD_HEXES.filter(h => h.t === 'H').map(h => [h.key, 0]));
}
/** The up to six hexagons touching h. Odd columns sit half a hexagon higher. */
function hexNeighbors(h) {
  const d = h.c % 2 ? -1 : 0;
  return [
    [h.c, h.r - 1],
    [h.c, h.r + 1],
    [h.c - 1, h.r + d],
    [h.c - 1, h.r + d + 1],
    [h.c + 1, h.r + d],
    [h.c + 1, h.r + d + 1],
  ]
    .map(([c, r]) => WORLD_BY_KEY.get(hexKey(c, r)))
    .filter(Boolean);
}
/** Can the next venture go here? It must touch a finished hex, be unfinished, and not be blocked terrain. */
function hexOpen(h) {
  return !hexTerrain(h).blocked && !story.cleared.has(h.key) && hexNeighbors(h).some(n => story.cleared.has(n.key));
}

function openWorldMap() {
  freezeInput();
  const open = WORLD_HEXES.filter(hexOpen);
  // start on the open hex furthest along
  const sel = open.reduce((a, b) => (!a || b.c > a.c ? b : a), null);
  dialogue = { kind: 'map', open: new Set(open), sel };
}
function closeWorldMap(go) {
  const d = dialogue;
  if (go && !d.sel) return;
  dialogue = null;
  sfx('ui_click');
  if (go) startVenture(d.sel);
}
function worldMapLayout() {
  const rows = WORLD.rows.length,
    cols = Math.max(...WORLD.rows.map(r => r.length));
  const top = 74,
    bottom = 92;
  const R = Math.min((VW - 64) / (1.5 * (cols - 1) + 2), (VH - top - bottom - 24) / (HEX_ROOT3 * (rows + 0.5)));
  const w = R * (1.5 * (cols - 1) + 2),
    h = R * HEX_ROOT3 * (rows + 0.5);
  const x = (VW - w) / 2,
    y = top + (VH - top - bottom - h) / 2;
  const by = VH - 62;
  return {
    R,
    x,
    y,
    w,
    h,
    at: hx => ({
      x: x + R + hx.c * 1.5 * R,
      y: y + HEX_ROOT3 * R * (hx.r + (hx.c % 2 ? 0.5 : 1)),
    }),
    go: { x: VW - 32 - 390, y: by, w: 210, h: 40 },
    stay: { x: VW - 32 - 170, y: by, w: 170, h: 40 },
  };
}
const overRect = r => mouse.sx >= r.x && mouse.sx < r.x + r.w && mouse.sy >= r.y && mouse.sy < r.y + r.h;
function hexUnderMouse(L) {
  let best = null,
    bd = L.R * 0.9;
  for (const h of WORLD_HEXES) {
    const p = L.at(h),
      d = Math.hypot(p.x - mouse.sx, p.y - mouse.sy);
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  return best;
}
function worldMapClick() {
  const L = worldMapLayout();
  if (overRect(L.go)) return closeWorldMap(true);
  if (overRect(L.stay)) return closeWorldMap(false);
  const h = hexUnderMouse(L);
  if (!h || !dialogue.open.has(h)) return;
  if (dialogue.sel === h) return closeWorldMap(true);
  dialogue.sel = h;
  sfx('ui_click');
}
function worldMapKey(k) {
  if (k === 'escape' || k === KB.settings || k === 'n') closeWorldMap(false);
  else if (k === KB.interact || k === 'enter' || k === ' ') closeWorldMap(true);
  else {
    const dx = (k === 'arrowright' || k === KB.right ? 1 : 0) - (k === 'arrowleft' || k === KB.left ? 1 : 0),
      dy = (k === 'arrowdown' || k === KB.down ? 1 : 0) - (k === 'arrowup' || k === KB.up ? 1 : 0);
    if ((dx || dy) && dialogue.sel) moveHexSelection(dx, dy);
  }
  return true;
}
/** Move the selection to the nearest open hex in that direction (sideways distance counts double). */
function moveHexSelection(dx, dy) {
  const L = worldMapLayout(),
    from = L.at(dialogue.sel);
  let best = null,
    bd = Infinity;
  for (const h of dialogue.open) {
    const p = L.at(h),
      along = (p.x - from.x) * dx + (p.y - from.y) * dy,
      side = Math.abs((p.x - from.x) * dy) + Math.abs((p.y - from.y) * dx);
    if (along > 1 && along + side * 2 < bd) {
      bd = along + side * 2;
      best = h;
    }
  }
  if (best) dialogue.sel = best;
}

function hexPath(x, y, R) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.cos((i * Math.PI) / 3) * R, y + Math.sin((i * Math.PI) / 3) * R);
  ctx.closePath();
}
function fillPoly(color, pts) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}
// Flat placeholder shapes for each terrain; u is a tenth of the hexagon's radius.
function drawHexIcon(t, x, y, u) {
  const poly = (color, ...pts) =>
    fillPoly(
      color,
      pts.map(([px, py]) => [x + px * u, y + py * u])
    );
  if (t === '~') {
    poly('#3a62a0', [-5, -2], [1, -4], [1, -3.2], [-5, -1.2]);
    poly('#3a62a0', [-1, 3], [5, 1], [5, 1.8], [-1, 3.8]);
  } else if (t === 'F') {
    for (const [px, py] of [
      [-3.5, 1],
      [3.2, 0],
      [0, 4.5],
    ])
      poly('#4f9a5c', [px - 2.6, py + 1.5], [px, py - 5], [px + 2.6, py + 1.5]);
  } else if (t === 'M') {
    poly('#c98a62', [-7, 5], [0.5, -6], [1.5, 5]);
    poly('#5b3d2b', [0.5, -6], [7, 5], [1.5, 5]);
  } else if (t === 'H') {
    poly('#19191a', [-4, 4.5], [-4, -0.5], [4, -0.5], [4, 4.5]);
    poly('#19191a', [-5.5, -0.5], [0, -5.5], [5.5, -0.5]);
    poly('#f0d46a', [-1.2, 4.5], [-1.2, 1], [1.2, 1], [1.2, 4.5]);
  } else if (t === 'L') {
    poly('#0d0708', [-5, 5], [-5, -5], [-2.5, -1.5], [0, -6], [2.5, -1.5], [5, -5], [5, 5]);
    poly('#e14b4b', [-1.6, 5], [-1.6, 1.5], [0, -0.5], [1.6, 1.5], [1.6, 5]);
  }
}
function drawWorldMap() {
  const L = worldMapLayout(),
    P = STORY.prompts || {},
    d = dialogue;
  const hover = hexUnderMouse(L);
  woodBackdrop();
  drawSlate(16, 46, VW - 32, VH - 128);
  ctx.strokeStyle = '#343437';
  ctx.lineWidth = 7;
  ctx.strokeRect(19.5, 49.5, VW - 39, VH - 135);
  for (const h of WORLD_HEXES) {
    const p = L.at(h),
      T = hexTerrain(h),
      water = !!T.blocked,
      open = d.open.has(h),
      done = story.cleared.has(h.key);
    // hexes that can't be picked yet stay dim; the lair is always visible as the goal
    ctx.globalAlpha = water || open || done || h.t === 'L' ? 1 : 0.55;
    hexPath(p.x, p.y, L.R * (water ? 1.01 : 0.97));
    ctx.fillStyle = T.color || '#4a4136';
    ctx.fill();
    if (!water) {
      ctx.strokeStyle = '#a3182a';
      ctx.lineWidth = Math.max(1.5, L.R * 0.07);
      ctx.stroke();
    }
    drawHexIcon(h.t, p.x, p.y, L.R / 10);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'center';
  for (const h of WORLD_HEXES) {
    const p = L.at(h),
      n = story.cleared.get(h.key);
    if (n) {
      // the number of the venture that finished this hex
      ctx.fillStyle = '#19191ad9';
      ctx.fillRect(p.x - L.R * 0.42, p.y - L.R * 0.36, L.R * 0.84, L.R * 0.72);
      ctx.fillStyle = UI.paper;
      ctx.font = uiDisplay(Math.round(L.R * 0.72));
      ctx.fillText(String(n), p.x, p.y + L.R * 0.23);
    }
    if (d.open.has(h)) {
      hexPath(p.x, p.y, L.R * 0.9);
      if (h === d.sel || h === hover) {
        ctx.fillStyle = h === d.sel ? 'rgba(240,237,228,.32)' : 'rgba(240,237,228,.16)';
        ctx.fill();
      }
      ctx.strokeStyle = UI.paper;
      ctx.lineWidth = h === d.sel ? 4 : 1.5;
      ctx.stroke();
    }
  }
  ctx.lineWidth = 1;
  // title, goal, and what the pointer or selection is on
  ctx.textAlign = 'left';
  ctx.font = uiDisplay(26);
  const title = String(P.mapTitle || 'World map').toUpperCase();
  drawUiTile(32, 28, ctx.measureText(title).width + 30, 36, { cur: true });
  ctx.fillStyle = UI.paper;
  ctx.fillText(title, 47, 54);
  const show = hover || d.sel;
  let line = 'No hexagon left to venture to';
  if (show) {
    const n = story.cleared.get(show.key);
    const status =
      n > 0
        ? 'finished on venture ' + n
        : d.open.has(show)
          ? 'open'
          : n === 0
            ? 'you are here'
            : hexTerrain(show).blocked
              ? "can't be entered"
              : 'finish a neighbouring hexagon first';
    line = hexName(show) + '  ·  ' + status;
  }
  ctx.fillStyle = UI.paper;
  ctx.font = uiText(16, true);
  ctx.fillText(line, 32, VH - 46);
  ctx.fillStyle = UI.muted;
  ctx.font = uiText(12);
  ctx.fillText('Click a lit hexagon or use the move keys. Ventures so far: ' + story.ventures, 32, VH - 26);
  /** @type {[{x: number, y: number, w: number, h: number}, string, boolean][]} */
  const buttons = [
    [L.go, 'VENTURE ' + (story.ventures + 1) + '  [' + keyName(KB.interact) + ']', !d.sel],
    [L.stay, 'STAY  [ESC]', false],
  ];
  ctx.textAlign = 'center';
  for (const [r, text, locked] of buttons) {
    const on = !locked && overRect(r);
    drawUiTile(r.x, r.y, r.w, r.h, { on, locked, cur: r === L.go });
    ctx.fillStyle = uiTileInk({ on, locked });
    ctx.font = uiDisplay(20);
    ctx.fillText(text, r.x + r.w / 2, r.y + 27);
  }
  ctx.textAlign = 'left';
}
