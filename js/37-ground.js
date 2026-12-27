// Cached ground: the floor and plants outside vision, painted once into square cells and copied to the screen.
//
// Most of the view lies outside the party's vision, dimmed and unchanging, so filling its thousands of floor diamonds
// and stamping its plants every frame bought nothing. The cells hold the ground as it looks at the fog level (fogDim).
// render() copies them first, then draws the tiles in vision live on top with their visibility as the opacity, which
// gives the same shade as dimming each tile on its own.
// The edge of the explored ground fades into the dark over about a tile and a half instead of ending in hard diamonds.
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
/** How much of the ground around tile (x, y) is explored, 0..1 (itself 4, sides 2, corners 1; off the map counts). */
function knownAround(x, y) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return 1;
  if (!seen[y * MW + x]) return 0;
  let sum = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || seen[ny * MW + nx]) sum += (dx ? 1 : 2) * (dy ? 1 : 2);
    }
  return sum / 16;
}
const knownNear = new Float32Array(9);
/**
 * Call f(dx, dy, size, shade) for the parts of tile (x, y), in tiles of screen offset from its top corner: the whole
 * tile well inside explored ground, else four quarters that each fade by how close they are to the unexplored.
 */
function frontierParts(x, y, f) {
  let inside = true;
  for (let k = 0; k < 9; k++) {
    const e = (knownNear[k] = knownAround(x + (k % 3) - 1, y + ((k / 3) | 0) - 1));
    if (e < 1) inside = false;
  }
  if (inside) return f(0, 0, 1, 1);
  for (let b = 0; b < 2; b++)
    for (let a = 0; a < 2; a++) {
      const nx = a ? 5 : 3,
        ny = b ? 7 : 1,
        s = (knownNear[4] * 9 + (knownNear[nx] + knownNear[ny]) * 3 + knownNear[ny + (a ? 1 : -1)]) / 16;
      // in eighths, so the parts share a handful of fills
      f((a - b) / 2, (a + b) / 2, 0.5, Math.round(clamp((s - 0.4) / 0.6, 0, 1) * 8) / 8);
    }
}
/** A number that changes when anything the cell shows changes. */
function groundSign(gx, gy) {
  let h = 7;
  groundTiles(gx, gy, (x, y, i) => {
    let c = 1;
    if (seen[i] && (!(elev && elev[i] > 0) || flatWalk(x, y)))
      c = 2 + map[i] * 1024 + flora[i] * 4 + (fortCells[i] ? 1 : 0) + Math.round(knownAround(x, y) * 16) * 1048576;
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
    walks = [],
    plants = [];
  groundTiles(gx, gy, (x, y, i) => {
    const t = map[i],
      under = underProp(x, y);
    if (seen[i] && flatWalk(x, y)) {
      const tex = floorTex(t, x, y);
      if (tex) walks.push(tex, x, y, elev[i] * Z_PX);
    }
    if (!seen[i] || (elev && elev[i] > 0) || (solidT(t) && t < T_BUILT && t !== 2 && !under)) return;
    const col = under || tileColorFor(t === 2 ? 0 : t, x, y);
    const tex = floorTex(t, x, y);
    let least = 1;
    frontierParts(x, y, (dx, dy, size, shade) => {
      least = Math.min(least, shade);
      if (!shade) return;
      let at = buckets.get(shade);
      if (!at) buckets.set(shade, (at = new Map()));
      if (!at.has(col)) at.set(col, []);
      at.get(col).push(x, y, dx, dy, size);
    });
    const corner = cornerAt(x, y);
    if (tex && least > 0) textures.push(tex, x, y, least);
    if (corner && least > 0) textures.push(corner, x, y, least);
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
    if (walks.length) {
      if (!cell.walk) {
        cell.walk = document.createElement('canvas');
        cell.walk.width = cell.walk.height = GROUND_PX;
      }
      ctx = cell.walk.getContext('2d');
      ctx.clearRect(0, 0, GROUND_PX, GROUND_PX);
      for (let j = 0; j < walks.length; j += 4)
        stampFloor(walks[j], sxOf(walks[j + 1], walks[j + 2]), syOf(walks[j + 1], walks[j + 2]) - walks[j + 3]);
      ctx = cell.g;
    } else cell.walk = null;
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(0, 0, GROUND_PX, GROUND_PX);
    cell.dim = fogDim;
    for (const [shade, at] of buckets) {
      ctx.globalAlpha = fogDim * shade;
      for (const [col, L] of at) {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let j = 0; j < L.length; j += 5) {
          const x = sxOf(L[j], L[j + 1]) + L[j + 2] * HW,
            y = syOf(L[j], L[j + 1]) + L[j + 3] * HH,
            w = L[j + 4] * HW,
            h = L[j + 4] * HH;
          ctx.moveTo(x, y);
          ctx.lineTo(x + w, y + h);
          ctx.lineTo(x, y + 2 * h);
          ctx.lineTo(x - w, y + h);
          ctx.closePath();
        }
        ctx.fill();
      }
    }
    for (let j = 0; j < textures.length; j += 4) {
      ctx.globalAlpha = fogDim * textures[j + 3];
      stampFloor(textures[j], sxOf(textures[j + 1], textures[j + 2]), syOf(textures[j + 1], textures[j + 2]));
    }
    ctx.globalAlpha = fogDim;
    if (cell.walk) ctx.drawImage(cell.walk, 0, 0);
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
          cell = { c: null, g: null, walk: null, dim: 0, sign: groundSign(gx, gy) };
          paintGround(cell, gx, gy);
          groundCells.set(key, cell);
          if (groundCells.size > GROUND_MAX) groundCells.delete(groundCells.keys().next().value);
        }
        if (!ring) ctx.drawImage(cell.c, Math.round(gx * GROUND_PX - left), Math.round(gy * GROUND_PX - top));
      }
}
