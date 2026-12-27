// Cached ground: the floor and plants outside vision, painted once into square cells and copied to the screen.
//
// Most of the view lies outside the party's vision, dimmed and unchanging, so filling its thousands of floor diamonds
// and stamping its plants every frame bought nothing. The cells hold the ground as it looks at the fog level (fogDim).
// render() copies them first, then draws the tiles in vision live on top with their visibility as the opacity, which
// gives the same shade as dimming each tile on its own.
// The edge of the explored ground fades into the dark over about a tile and a half instead of ending in hard diamonds.
// Plants outside vision hold still, like the rest of what the party only remembers.
//
// Floor well inside vision is as unchanging as the dark, so a cell also keeps its floor at full strength (cell.lit) and
// drawLitGround() copies it in strips. Only the tiles on the soft edge of vision are drawn one by one.
//
// A cell checks what its tiles hold every few frames and is repainted when something changed, so nothing that edits
// the map (fire, chopping, rebuilding, edit mode) has to tell the cache.
const GROUND_PX = 352, // cell size, screen px
  GROUND_MAX = 120, // cells kept (0.5 MB each, twice that once seen lit); the least recently used go first
  GROUND_PAINTS = 2, // changed or upcoming cells painted per frame; one that is missing on screen is painted at once
  GROUND_DIM = 0.015, // fog level change (dusk, dawn) worth a repaint
  GROUND_JUMP = 0.05, // ...and one so big (a torch lit at night) that the cells catch up faster
  GROUND_LIT = 1, // lit pictures painted per frame; until a cell has one its lit tiles are drawn one by one
  GROUND_LIT_WAIT = 40, // frames before newly explored tiles are added to a lit picture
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
let floorSignNow = 0; // set by groundSign(): the same number without what is explored, for the lit picture
/** A number that changes when anything the cell shows changes. */
function groundSign(gx, gy) {
  let h = 7,
    floor = 7;
  groundTiles(gx, gy, (x, y, i) => {
    const high = elev && elev[i] > 0;
    // raised tiles are drawn elsewhere, but shade the floor beside them
    let c = high && !flatWalk(x, y) ? 1 + Math.round(elev[i] * 2) * 8388608 : 2 + map[i] * 1024 + flora[i] * 4;
    if (fortCells[i]) c++;
    if (scorched.has(i)) c += 33554432;
    if (deckMask && deckMask[i]) c += 67108864;
    floor = (Math.imul(floor, 31) + c) | 0;
    h = (Math.imul(h, 31) + (seen[i] ? c + Math.round(knownAround(x, y) * 16) * 1048576 : 1)) | 0;
  });
  floorSignNow = floor;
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
/** Paint the cell's floor as it looks in full light, without the plants, which move. Flat plank walks are part of it. */
function paintLit(cell, gx, gy) {
  if (!cell.lit) {
    cell.lit = document.createElement('canvas');
    cell.lit.width = cell.lit.height = GROUND_PX;
  }
  cell.litSign = cell.floor;
  cell.litTick = groundTick;
  cell.litFull.clear();
  const main = ctx,
    sx = camSX,
    sy = camSY,
    floors = new Map(),
    textures = [],
    walks = [];
  camSX = gx * GROUND_PX + VW / 2;
  camSY = gy * GROUND_PX + VH / 2;
  groundPainting = true;
  try {
    // row by row across the map, the order render() stamps the tiles in
    const tiles = [];
    groundTiles(gx, gy, (x, y, i) => tiles.push(i));
    tiles.sort((a, b) => a - b);
    for (const i of tiles) {
      const x = i % MW,
        y = (i / MW) | 0,
        t = map[i],
        solid = solidT(t) && t < T_BUILT,
        under = solid && t !== 2 ? underProp(x, y) : null;
      if (seen[i] && allKnown(x, y)) cell.litFull.add(i);
      if (seen[i] && flatWalk(x, y)) {
        const tex = floorTex(t, x, y);
        if (tex) walks.push(tex, sxOf(x, y), syOf(x, y) - elev[i] * Z_PX);
      }
      if (!seen[i] || (elev && elev[i] > 0) || (solid && t !== 2 && !under)) continue;
      const col = under || tileColorFor(t === 2 ? 0 : t, x, y);
      if (!floors.has(col)) floors.set(col, []);
      floors.get(col).push(sxOf(x, y), syOf(x, y));
      if (under) continue;
      const tex = floorTex(t, x, y),
        corner = t === 2 ? null : cornerAt(x, y);
      if (tex) textures.push(tex, sxOf(x, y), syOf(x, y));
      if (corner) textures.push(corner, sxOf(x, y), syOf(x, y));
    }
    ctx = cell.lit.getContext('2d', { alpha: false });
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(0, 0, GROUND_PX, GROUND_PX);
    for (const [col, L] of floors) {
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let j = 0; j < L.length; j += 2) {
        ctx.moveTo(L[j], L[j + 1]);
        ctx.lineTo(L[j] + HW, L[j + 1] + HH);
        ctx.lineTo(L[j], L[j + 1] + 2 * HH);
        ctx.lineTo(L[j] - HW, L[j + 1] + HH);
        ctx.closePath();
      }
      ctx.fill();
    }
    for (let j = 0; j < textures.length; j += 3) stampFloor(textures[j], textures[j + 1], textures[j + 2]);
    for (let j = 0; j < walks.length; j += 3) stampFloor(walks[j], walks[j + 1], walks[j + 2]);
  } finally {
    ctx = main;
    camSX = sx;
    camSY = sy;
    groundPainting = false;
  }
}
let litLeft = 0; // lit pictures that may still be painted in this frame
/** Does the lit picture of cell (gx, gy) hold tile i and all around it? If not it is painted, now or in a later frame. */
function inLitCell(gx, gy, i) {
  const cell = groundCells.get(gx * 65536 + gy);
  if (!cell) return false;
  const stale = !cell.lit || cell.litSign !== cell.floor;
  if (!stale && cell.litFull.has(i)) return true;
  // walking uncovers a few tiles at a time: they are drawn one by one until there is a batch of them to add
  if (litLeft <= 0 || (!stale && groundTick - cell.litTick < GROUND_LIT_WAIT)) return false;
  litLeft--;
  paintLit(cell, gx, gy);
  return cell.litFull.has(i);
}
/** Are all the tiles around (x, y) explored? */
function allKnown(x, y) {
  if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) return false;
  for (let j = (y - 1) * MW + x - 1, r = 0; r < 3; r++, j += MW)
    if (!seen[j] || !seen[j + 1] || !seen[j + 2]) return false;
  return true;
}
const litRuns = []; // strips of floor in full light this frame: row on screen (x + y on the ground), first and last column (x - y)
let litRow = new Int32Array(0); // by row: where its open strip starts in litRuns, plus one
/** Is every tile around (x, y) in full light, so that its whole rectangle on screen is lit floor? */
function fullyLit(x, y) {
  if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) return false;
  for (let j = (y - 1) * MW + x - 1, r = 0; r < 3; r++, j += MW)
    for (let k = j; k < j + 3; k++) if (!seen[k] || fogSoft[k] < 1 - 0.5 / FOG_STEPS) return false;
  return true;
}
/** Can tile i, at (col, row) on screen, be copied from the lit pictures of the cells its rectangle touches? */
function litReady(col, row, i) {
  const sx = col * HW,
    sy = row * HH,
    gx1 = Math.floor((sx + HW - 1) / GROUND_PX),
    gy1 = Math.floor((sy + 2 * HH - 1) / GROUND_PX);
  for (let gy = Math.floor(sy / GROUND_PX); gy <= gy1; gy++)
    for (let gx = Math.floor((sx - HW) / GROUND_PX); gx <= gx1; gx++) if (!inLitCell(gx, gy, i)) return false;
  return true;
}
/** Take the floor of tile (x, y), at height ez, into the strips drawLitGround() copies. False: draw it on its own. */
function litFloor(x, y, ez) {
  const row = x + y - (ez * Z_PX) / HH,
    col = x - y;
  if (row < 0 || row % 1 || !fullyLit(x, y) || !litReady(col, row, y * MW + x)) return false;
  const at = litRow[row] - 1;
  // render() goes through the map row by row, so the next tile of a strip is always the one to its left
  if (at >= 0 && litRuns[at + 1] === col + 2) litRuns[at + 1] = col;
  else {
    litRow[row] = litRuns.length + 1;
    litRuns.push(row, col, col);
  }
  return true;
}
/** Forget the last frame's strips. Call after drawGround() and before the tiles. */
function startLitGround() {
  litLeft = GROUND_LIT;
  litRuns.length = 0;
  if (litRow.length < MW + MH) litRow = new Int32Array(MW + MH);
  else litRow.fill(0);
}
/** Copy the strips of floor in full light to the screen. */
function drawLitGround() {
  ctx.globalAlpha = 1;
  for (let j = 0; j < litRuns.length; j += 3) {
    const top = litRuns[j] * HH,
      bottom = top + 2 * HH,
      left = (litRuns[j + 1] - 1) * HW,
      right = (litRuns[j + 2] + 1) * HW;
    for (let gy = Math.floor(top / GROUND_PX); gy * GROUND_PX < bottom; gy++)
      for (let gx = Math.floor(left / GROUND_PX); gx * GROUND_PX < right; gx++) {
        const cell = groundCells.get(gx * 65536 + gy),
          x = Math.max(left, gx * GROUND_PX),
          y = Math.max(top, gy * GROUND_PX),
          w = Math.min(right, (gx + 1) * GROUND_PX) - x,
          h = Math.min(bottom, (gy + 1) * GROUND_PX) - y;
        ctx.drawImage(
          cell.lit,
          x - gx * GROUND_PX,
          y - gy * GROUND_PX,
          w,
          h,
          Math.round(x - camSX + VW / 2),
          Math.round(y - camSY + VH / 2),
          w,
          h
        );
      }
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
            if (sign !== cell.sign) cell.floor = floorSignNow;
            if (sign !== cell.sign || off > GROUND_DIM) {
              paints--;
              cell.sign = sign;
              paintGround(cell, gx, gy);
            }
          }
        } else if (!ring || paints >= 1) {
          paints--;
          cell = {
            c: null,
            g: null,
            walk: null,
            dim: 0,
            sign: groundSign(gx, gy),
            floor: floorSignNow,
            lit: null,
            litSign: 0,
            litTick: 0,
            litFull: new Set(),
          };
          paintGround(cell, gx, gy);
          groundCells.set(key, cell);
          if (groundCells.size > GROUND_MAX) groundCells.delete(groundCells.keys().next().value);
        }
        if (!ring) ctx.drawImage(cell.c, Math.round(gx * GROUND_PX - left), Math.round(gy * GROUND_PX - top));
      }
}
