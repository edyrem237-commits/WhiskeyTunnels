// Themes: the look of the menus, panels and bars, chosen in Settings. The colours, fonts and pictures of each are in
// css/themes.css and index.html; the canvas reads them from there, so both always match. What only the canvas draws,
// the trim on its panels and the shape of the hotbar's slots, is here. Only the look changes, never the run.
const THEMES = {
  classic: 'Mahogany',
  gothic: 'Gothic',
  brass: 'Brass and steam',
  runes: 'Runestone',
  embers: 'Embers',
  plain: 'Barebones', // no pictures or trim
};
// ---------- shared UI kit for canvas panels (matches the menus, Settings and the keyboard map) ----------
const UI = {
  paper: '#f0ede4',
  text: '#dedbd3',
  on: '#f0ede4',
  ink: '#19191a',
  face: '#1e1e20',
  slate: '#252527',
  raised: '#303033',
  lift: '#3a3a3d',
  frame: '#343437',
  line: '#49494b',
  edge: '#565658',
  bright: '#aaa9a4',
  accent: '#f0ede4',
  hp: '#ac5854',
  sta: '#8e9f76',
  mana: '#375e82',
  backdrop: '#391a16',
  display: 'Cormorant, Georgia, serif',
  muted: '#b8b6b0',
  dim: '#6b6964',
};
const uiDisplay = px => (themeOf() === 'plain' ? Math.round(px * 0.8) : px) + 'px ' + UI.display; // plain type runs large
const uiText = (px, bold = false) => (bold ? '600 ' : '') + px + 'px system-ui';

const themeOf = () => (Object.hasOwn(THEMES, SET.theme) ? SET.theme : 'classic');
function applyTheme(id) {
  SET.theme = id;
  const theme = themeOf(),
    root = document.documentElement;
  root.dataset.theme = theme;
  const css = getComputedStyle(root);
  for (const k of Object.keys(UI)) UI[k] = css.getPropertyValue('--' + k).trim() || UI[k];
  // the canvas doesn't ask for a font by itself until it has been loaded
  document.fonts.load(uiDisplay(20)).catch(() => {});
  for (const [k, plain, own] of [
    ['arch', 'arch', 'arch'],
    ['wood', 'wood', 'back'],
  ]) {
    const image = new Image();
    // an empty picture is not drawn
    if (theme !== 'plain')
      image.src = 'ui/' + (theme === 'classic' ? plain : 'themes/' + theme + '-' + own) + '.webp?v=' + WT_V;
    gameArt[k] = image;
  }
}
applyTheme(SET.theme);

/** The choice in Settings: every theme in its own look. */
function buildThemes() {
  document.getElementById('sTheme').replaceChildren(
    ...Object.entries(THEMES).map(([id, name]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.theme = id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(id === themeOf()));
      b.append(document.createElement('i'), name, document.createElement('span'));
      b.onclick = () => {
        applyTheme(id);
        saveSettings();
        for (const o of b.parentElement.children) o.setAttribute('aria-checked', String(o === b));
      };
      return b;
    })
  );
}

/** The theme's trim over a panel's edge. Runs for every panel in every frame: a few shapes at most. */
function drawTrim(x, y, w, h) {
  const theme = themeOf();
  if (theme === 'classic' || theme === 'plain' || h < 24 || w < 60) return;
  const r = x + w,
    b = y + h;
  ctx.fillStyle = UI.accent;
  ctx.strokeStyle = UI.edge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (theme === 'gothic') {
    // a second line inside that breaks into a pointed cusp at every corner, and a red stone at the top
    const c = Math.min(9, h / 4),
      i = 3.5;
    ctx.strokeStyle = UI.line;
    ctx.moveTo(x + i + c, y + i);
    ctx.lineTo(r - i - c, y + i);
    ctx.quadraticCurveTo(r - i - c, y + i + c, r - i, y + i + c);
    ctx.lineTo(r - i, b - i - c);
    ctx.quadraticCurveTo(r - i - c, b - i - c, r - i - c, b - i);
    ctx.lineTo(x + i + c, b - i);
    ctx.quadraticCurveTo(x + i + c, b - i - c, x + i, b - i - c);
    ctx.lineTo(x + i, y + i + c);
    ctx.quadraticCurveTo(x + i + c, y + i + c, x + i + c, y + i);
    ctx.stroke();
    if (h >= 50) trimGem(x + w / 2, y, 5);
  } else if (theme === 'brass') {
    // a brass strip along the top and a rivet in every corner
    ctx.fillStyle = UI.frame;
    ctx.fillRect(x, y, w, 3);
    ctx.fillStyle = UI.accent;
    for (const [px, py] of [
      [x + 5, y + 7],
      [r - 5, y + 7],
      [x + 5, b - 5],
      [r - 5, b - 5],
    ]) {
      ctx.moveTo(px + 2.4, py);
      ctx.arc(px, py, 2.4, 0, 7);
    }
    ctx.fill();
  } else if (theme === 'runes') {
    // the corners are angled stone clasps
    const c = Math.min(11, h / 3);
    for (const [px, py, sx, sy] of [
      [x, y, 1, 1],
      [r, y, -1, 1],
      [x, b, 1, -1],
      [r, b, -1, -1],
    ]) {
      ctx.moveTo(px, py + sy * c);
      ctx.lineTo(px, py);
      ctx.lineTo(px + sx * c, py);
      ctx.lineTo(px + sx * (c - 3), py + sy * 3);
      ctx.lineTo(px + sx * 3, py + sy * (c - 3));
    }
    ctx.fill();
  } else {
    // a glowing lower edge, brightest in the middle, over a char line
    const g = ctx.createLinearGradient(x, 0, r, 0);
    g.addColorStop(0, UI.accent + '00');
    g.addColorStop(0.5, UI.accent);
    g.addColorStop(1, UI.accent + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x, b - 2, w, 2);
    ctx.globalAlpha *= 0.18;
    ctx.fillRect(x, b - 8, w, 6);
    ctx.globalAlpha /= 0.18;
  }
}
function trimGem(x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
}
/** The outline of a hotbar slot from its left foot to its right one: `b` wide, its peak at (x + b / 2, t). */
function slotPath(x, t, b) {
  const l = x + 3,
    r = x + b - 3,
    mid = x + b / 2,
    theme = themeOf();
  ctx.beginPath();
  ctx.moveTo(l, t + 54);
  if (theme === 'gothic') {
    // a flat shoulder and a sharp ogee point
    ctx.lineTo(l, t + 12);
    ctx.quadraticCurveTo(mid - b * 0.12, t + 11, mid, t - 1);
    ctx.quadraticCurveTo(mid + b * 0.12, t + 11, r, t + 12);
  } else if (theme === 'plain') {
    ctx.lineTo(l, t + 2);
    ctx.lineTo(r, t + 2);
  } else if (theme === 'brass') {
    ctx.lineTo(l, t + 13);
    ctx.lineTo(l + 10, t + 4);
    ctx.lineTo(r - 10, t + 4);
    ctx.lineTo(r, t + 13);
  } else if (theme === 'runes') {
    ctx.lineTo(l, t + 14);
    ctx.lineTo(mid, t);
    ctx.lineTo(r, t + 14);
  } else if (theme === 'embers') {
    // burnt off unevenly
    ctx.lineTo(l, t + 6);
    for (const [k, d] of [[0.14, 9], [0.27, 4], [0.38, 8], [0.5, 2], [0.63, 7], [0.76, 3], [0.88, 8]]) ctx.lineTo(x + b * k, t + d); // prettier-ignore
    ctx.lineTo(r, t + 5);
  } else {
    ctx.lineTo(l, t + 13);
    ctx.quadraticCurveTo(x + b * 0.23, t + 3, mid, t);
    ctx.quadraticCurveTo(x + b * 0.77, t + 3, r, t + 13);
  }
  ctx.lineTo(r, t + 54);
  ctx.closePath();
}
