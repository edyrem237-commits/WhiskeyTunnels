// Cached ground: the floor and plants outside vision, painted once into square cells and copied to the screen.
//
// Most of the view lies outside the party's vision, dimmed and unchanging, so filling its thousands of floor diamonds
// and stamping its plants every frame bought nothing. The cells hold the ground as it looks at the fog level (fogDim).
// render() copies them first, then draws the tiles in vision live on top with their visibility as the opacity, which
// gives the same shade as dimming each tile on its own.
// Plants outside vision hold still, like the rest of what the party only remembers.
//
// A cell checks what its tiles hold every few frames and is repainted when something changed, so nothing that edits
// the map (fire, chopping, rebuilding, edit mode) has to tell the cache.
const GROUND_PX = 352, // cell size, screen px
  GROUND_MAX = 160, // cells kept (0.5 MB each); the least recently used go first
  GROUND_PAINTS = 2, // changed or upcoming cells painted per frame; one that is missing on screen is painted at once
  GROUND_DIM = 0.015, // fog level change (dusk, dawn) worth a repaint
  GROUND_JUMP = 0.05, // ...and one so big (a torch lit at night) that the cells catch up faster
  GROUND_CHECK = 4; // frames between checks of a cell
const groundCells = new Map();
let groundMap = null, // the map array the cells belong to
  groundTick = 0,
  groundPainting = false; // plants stand still while a cell is painted

/** Call f(x, y, i) for every tile whose floor or low plant can show in cell (gx, gy), back to front. */
function groundTiles(gx, gy, f) {
  const u0 = Math.floor((gx * GROUND_PX) / HW) - 3,
    u1 = Math.ceil(((gx + 1) * GROUND_PX) / HW) + 3,
    s0 = Math.floor((gy * GROUND_PX) / HH) - 3,
    s1 = Math.ceil(((gy + 1) * GROUND_PX) / HH) + 5; // plants below the cell reach up into it
  for (let s = s0; s <= s1; s++)
    for (let u = u0 + ((u0 + s) & 1); u <= u1; u += 2) {
      const x = (s + u) >> 1,
        y = (s - u) >> 1;
      if (x >= 0 && y >= 0 && x < MW && y < MH) f(x, y, y * MW + x);
    }
}
/** A number that changes when anything the cell shows changes. */
function groundSign(gx, gy) {
  let h = 7;
  groundTiles(gx, gy, (x, y, i) => {
    const c = !seen[i] || (elev && elev[i] > 0) ? 1 : 2 + map[i] * 1024 + flora[i] * 4 + (fortCells[i] ? 1 : 0);
    h = (Math.imul(h, 31) + c) | 0;
  });
  return h;
}
function paintGround(cell, gx, gy) {
  if (!cell.c) {
    cell.c = document.createElement('canvas');
    cell.c.width = cell.c.height = GROUND_PX;
    cell.g = cell.c.getContext('2d', { alpha: false });
  }
  const main = ctx,
    sx = camSX,
    sy = camSY,
    buckets = new Map(),
    textures = [],
    plants = [];
  groundTiles(gx, gy, (x, y, i) => {
    const t = map[i];
    if (!seen[i] || (elev && elev[i] > 0) || (solidT(t) && t < T_BUILT && t !== 2)) return;
    const col = tileColorFor(t === 2 ? 0 : t, x, y);
    if (!buckets.has(col)) buckets.set(col, []);
    buckets.get(col).push(x, y);
    const tex = floorTex(t, x, y);
    if (tex) textures.push(tex, x, y);
    const k = lowFloraAt(i, t);
    if (k !== null) plants.push(x, y, k);
    else if (tallInGround(x, y, i, t)) plants.push(x, y, flora[i] - PLANT0);
  });
  ctx = cell.g;
  camSX = gx * GROUND_PX + VW / 2;
  camSY = gy * GROUND_PX + VH / 2;
  groundPainting = true;
  try {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(0, 0, GROUND_PX, GROUND_PX);
    ctx.globalAlpha = cell.dim = fogDim;
    for (const [col, L] of buckets) {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let j = 0; j < L.length; j += 2) {
        const x = sxOf(L[j], L[j + 1]),
          y = syOf(L[j], L[j + 1]);
        ctx.moveTo(x, y);
        ctx.lineTo(x + HW, y + HH);
        ctx.lineTo(x, y + 2 * HH);
        ctx.lineTo(x - HW, y + HH);
        ctx.closePath();
      }
      ctx.fill();
    }
    for (let j = 0; j < textures.length; j += 3)
      stampFloor(textures[j], sxOf(textures[j + 1], textures[j + 2]), syOf(textures[j + 1], textures[j + 2]));
    for (let j = 0; j < plants.length; j += 3) drawLowFlora(plants[j], plants[j + 1], plants[j + 2]);
  } finally {
    ctx = main;
    camSX = sx;
    camSY = sy;
    groundPainting = false;
  }
}
/** Copy the ground outside vision to the screen, at the fog level. */
function drawGround() {
  if (groundMap !== map) {
    groundCells.clear();
    groundMap = map;
  }
  groundTick++;
  const left = camSX - VW / 2,
    top = camSY - VH / 2,
    gx0 = Math.floor(left / GROUND_PX),
    gx1 = Math.floor((left + VW) / GROUND_PX),
    gy0 = Math.floor(top / GROUND_PX),
    gy1 = Math.floor((top + VH) / GROUND_PX);
  let paints = GROUND_PAINTS;
  ctx.globalAlpha = 1;
  // the screen first, then one ring around it so walking finds its cells ready
  for (let ring = 0; ring < 2; ring++)
    for (let gy = gy0 - ring; gy <= gy1 + ring; gy++)
      for (let gx = gx0 - ring; gx <= gx1 + ring; gx++) {
        if (ring && gx >= gx0 && gx <= gx1 && gy >= gy0 && gy <= gy1) continue;
        const key = gx * 65536 + gy;
        let cell = groundCells.get(key);
        if (cell) {
          groundCells.delete(key);
          groundCells.set(key, cell);
          const off = Math.abs(cell.dim - fogDim);
          if (off > GROUND_JUMP) paints += ring ? 0 : 0.8;
          if (paints >= 1) {
            const sign = ((groundTick + gx + gy * 3) & (GROUND_CHECK - 1)) === 0 ? groundSign(gx, gy) : cell.sign;
            if (sign !== cell.sign || off > GROUND_DIM) {
              paints--;
              cell.sign = sign;
              paintGround(cell, gx, gy);
            }
          }
        } else if (!ring || paints >= 1) {
          paints--;
          cell = { c: null, g: null, dim: 0, sign: groundSign(gx, gy) };
          paintGround(cell, gx, gy);
          groundCells.set(key, cell);
          if (groundCells.size > GROUND_MAX) groundCells.delete(groundCells.keys().next().value);
        }
        if (!ring) ctx.drawImage(cell.c, Math.round(gx * GROUND_PX - left), Math.round(gy * GROUND_PX - top));
      }
}
