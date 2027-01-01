// What hides what: see-through buildings, bridges and cliffs, and depth sorting of characters (used by js/12-render.js).
function prefabScreenBounds(inst) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const bx of inst.boxes) {
    const corners = [
      toScreenZ(bx.x0, bx.y0, bx.z0),
      toScreenZ(bx.x1, bx.y0, bx.z0),
      toScreenZ(bx.x1, bx.y1, bx.z0),
      toScreenZ(bx.x0, bx.y1, bx.z0),
      toScreenZ(bx.x0, bx.y0, bx.z1),
      toScreenZ(bx.x1, bx.y0, bx.z1),
      toScreenZ(bx.x1, bx.y1, bx.z1),
      toScreenZ(bx.x0, bx.y1, bx.z1),
    ];
    for (const p of corners) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  return { minX, minY, maxX, maxY };
}
function checkPrefabTranslucency(inst) {
  if (!inst.enterable && inst.category !== 'building') {
    // Props with a canopy or lintel (market stalls, wells, gates): fade the roof over anyone under it.
    for (const bx of inst.boxes) {
      if (bx.part !== 'roof') continue;
      for (const m of party)
        if (
          m.hp > 0 &&
          (m.z || 0) + 1 < bx.z0 &&
          m.x > bx.x0 - 0.3 &&
          m.x < bx.x1 + 0.3 &&
          m.y > bx.y0 - 0.3 &&
          m.y < bx.y1 + 0.3
        )
          return true;
    }
    return false;
  }
  // Rule 1: Any living party member inside or immediately behind front wall
  for (const m of party) {
    if (m.hp <= 0) continue;
    if (
      m.x >= inst.x - 0.35 &&
      m.x <= inst.x + inst.w + 0.35 &&
      m.y >= inst.y - 0.35 &&
      m.y <= inst.y + inst.d + 0.35
    ) {
      return true;
    }
  }
  // Rule 2: Cursor hovering over building AND at least one interior tile is currently visible through Fog of War
  const sb = prefabScreenBounds(inst);
  const hovered = mouse.sx >= sb.minX && mouse.sx <= sb.maxX && mouse.sy >= sb.minY && mouse.sy <= sb.maxY;
  if (!hovered) return false;
  const x0 = Math.max(0, Math.floor(inst.x)),
    x1 = Math.min(MW - 1, Math.floor(inst.x + inst.w - 0.01));
  const y0 = Math.max(0, Math.floor(inst.y)),
    y1 = Math.min(MH - 1, Math.floor(inst.y + inst.d - 0.01));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (vis[ty * MW + tx] > 0) return true;
  return false;
}
function checkBridgeTranslucency(dk) {
  // Rule 1: Any living party member walking underneath the bridge deck
  for (const m of party) {
    if (m.hp <= 0) continue;
    if ((m.z || 0) < dk.z - 0.5 && Math.hypot(m.x - (dk.x + 0.5), m.y - (dk.y + 0.5)) < 1.8) return true;
  }
  // Rule 2: Cursor hovering over the bridge deck AND underlying tile is visible through Fog of War
  const top = toScreenZ(dk.x + 0.5, dk.y + 0.5, dk.z);
  const hovered = Math.abs(mouse.sx - top.x) <= HW && Math.abs(mouse.sy - top.y) <= HH * 1.5;
  if (!hovered) return false;
  return vis[dk.y * MW + dk.x] > 0;
}
function checkCliffTranslucency(tx, ty, ez) {
  if (ez < 1.0) return false;
  const depth = tx + ty + 1;
  const cs = toScreenZ(tx + 0.5, ty + 0.5, ez * 0.5);
  // Rule 1: Any living party member occluded behind this raised cliff
  for (const m of party) {
    if (m.hp <= 0) continue;
    if ((m.z || 0) >= ez - 0.45) continue;
    if (m.x + m.y >= depth - 0.1 || m.x + m.y < depth - 4.5) continue;
    const ms = toScreenZ(m.x, m.y, m.z || 0);
    if (Math.abs(ms.x - cs.x) < HW * 1.4 && ms.y <= cs.y + HH && ms.y >= cs.y - ez * Z_PX - 40) return true;
  }
  // Rule 2: Cursor hovering over cliff face AND tile behind it (tx-1, ty-1) is visible in Fog of War
  const hovered = Math.abs(mouse.sx - cs.x) <= HW && mouse.sy >= cs.y - ez * Z_PX - HH && mouse.sy <= cs.y + HH;
  if (!hovered) return false;
  for (const [bx, by] of [
    [tx - 1, ty],
    [tx, ty - 1],
    [tx - 1, ty - 1],
  ]) {
    if (bx >= 0 && by >= 0 && bx < MW && by < MH && elevAt(bx, by) < ez - 0.5 && vis[by * MW + bx] > 0) return true;
  }
  return false;
}
// Character depth fix-up. Every draw has one sort key, which is exact for a 1x1 tile but not for a
// big prefab box: a house floor, a long wall or a roof sorts by its centre, so a character at the
// back of a house sorted before its floor and vanished under it. After everything is pushed, each
// character's key is clamped between the volumes it stands in front of (or on) and the ones it is
// behind, judged from their 3D boxes, for the volumes whose silhouette overlaps it on screen.
// Volumes are prefab boxes, dungeon pillars and archways (indexed per frame in a coarse grid) and
// raised terrain and wall tiles (looked up around the character).
const DEPTH_CELL = 4,
  depthVols = [],
  depthGrid = new Map();
let depthVolN = 0;
function depthVol(x0, y0, x1, y1, z0, z1, key) {
  let v = depthVols[depthVolN];
  if (!v) v = depthVols[depthVolN] = {};
  depthVolN++;
  v.x0 = x0;
  v.y0 = y0;
  v.x1 = x1;
  v.y1 = y1;
  v.z0 = z0;
  v.z1 = z1;
  v.key = key;
  // A tall box can hide what stands behind it, so its cells reach back by twice its height.
  const back = 2 * Math.max(0, z1) + 1;
  const cx0 = Math.floor((x0 - back) / DEPTH_CELL),
    cx1 = Math.floor((x1 + 1) / DEPTH_CELL),
    cy0 = Math.floor((y0 - back) / DEPTH_CELL),
    cy1 = Math.floor((y1 + 1) / DEPTH_CELL);
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const k = cy * 4096 + cx;
      let a = depthGrid.get(k);
      if (!a) depthGrid.set(k, (a = []));
      a.push(v);
    }
}
// Rugs and other sheets lying on the ground: drawn under everything that stands on them, and never in front of a
// character. Sorted by their centre, a big rug painted over the chairs and feet on its far half.
const flatBox = bx => bx.part !== 'base' && bx.part !== 'roof' && bx.z1 <= 0.1;
const prefabBoxKey = bx =>
  flatBox(bx)
    ? bx.x0 + bx.y0 - 1 + bx.z0
    : (bx.x0 + bx.x1) * 0.5 +
      (bx.y0 + bx.y1) * 0.5 +
      (bx.part === 'base' ? bx.z0 - 0.35 : bx.part === 'roof' ? bx.z0 + 0.55 : bx.z0 + 0.18) * 0.35;
const cliffKey = (x, y, ez) => x + y + 1 + (ez - 0.2) * 0.35;
const BOX_PIECES = new WeakMap(); // only for drawing, so kept off the box and out of saved bug files
/**
 * Raised ground is drawn in the same pass as what stands on it, a tile at a time, so a long box sorted by its centre went
 * under the tiles beneath its front half (a tent lost its hem to the grass). Cut it along the tiles instead, and keep
 * each piece above its own tile. Pieces are remembered until the box changes (burning lowers it).
 */
function boxOnTiles(bx) {
  const had = BOX_PIECES.get(bx);
  if (had && had.z0 === bx.z0 && had.h === bx.h && had.color === bx.color) return had.out;
  const out = [];
  for (let ty = Math.floor(bx.y0 + 1e-6); ty < bx.y1 - 1e-6; ty++)
    for (let tx = Math.floor(bx.x0 + 1e-6); tx < bx.x1 - 1e-6; tx++)
      out.push({
        ...bx,
        whole: bx,
        tx,
        ty,
        x0: Math.max(bx.x0, tx),
        y0: Math.max(bx.y0, ty),
        x1: Math.min(bx.x1, tx + 1),
        y1: Math.min(bx.y1, ty + 1),
        cutE: bx.x1 > tx + 1 + 1e-6,
        cutS: bx.y1 > ty + 1 + 1e-6,
      });
  BOX_PIECES.set(bx, { z0: bx.z0, h: bx.h, color: bx.color, out });
  return out;
}
function pieceKey(p) {
  const key = prefabBoxKey(p),
    ez = elevAt(p.tx, p.ty);
  if (ez <= 0 || p.z0 < ez - 0.05) return key;
  // floorboards and bedding go under everything else on the tile
  const wide = (p.x1 - p.x0) * (p.y1 - p.y0) > 0.25;
  if (wide && !p.solid && p.z1 <= ez + 0.13) return cliffKey(p.tx, p.ty, ez) + 0.001 + (p.z1 - ez) * 0.005;
  // squeezed in just above the tile, still in their own order
  const over = key - cliffKey(p.tx, p.ty, ez) - 0.01;
  return over >= 0 ? key : key - over + over * 0.004;
}
const raisedSolidKey = (x, y, ez) => x + y + 1 + (ez + 0.1) * 0.35;
const deckKey = dk => dk.x + dk.y + 1 + (dk.z - 0.15) * 0.35;
const deckRailKey = dk => dk.x + dk.y + 1.94 + dk.z * 0.35;
// a piece two tiles deep on raised floor goes over all the tiles it stands on, not just the first
const decorKey = da => da.x + da.y + 1.05 + (da.z || 0) * 0.35 + (da.z > 0 && da.d > 1 ? (da.w || 1) + da.d - 2 : 0);
// The character's screen silhouette in iso units: u = x - y across, w = x + y - 2z down the screen.
const dsil = { u0: 0, u1: 0, w0: 0, w1: 0, x: 0, y: 0, z0: 0, z1: 0, lo: 0, hi: 0 };
function silOverlaps(v) {
  const bu0 = v.x0 - v.y1,
    bu1 = v.x1 - v.y0;
  const u0 = Math.max(dsil.u0, bu0),
    u1 = Math.min(dsil.u1, bu1);
  if (u0 > u1) return false;
  // The box outline is convex, so test a few columns across the shared width.
  for (let i = 0; i <= 4; i++) {
    const u = u0 + ((u1 - u0) * i) / 4;
    const sMin = Math.max(2 * v.x0 - u, 2 * v.y0 + u),
      sMax = Math.min(2 * v.x1 - u, 2 * v.y1 + u);
    if (sMin > sMax) continue;
    if (sMin - 2 * v.z1 < dsil.w1 && sMax - 2 * v.z0 > dsil.w0) return true;
  }
  return false;
}
// +1: the character is in front of (or on top of) the volume; -1: behind or under it; 0: unknown.
function depthRel(v) {
  // Feet at or above the top: nothing of the volume can cover the character. A thin floor (a house
  // base, a collapsed roof) counts as underfoot when the character stands on its footprint.
  const onIt = dsil.x > v.x0 && dsil.x < v.x1 && dsil.y > v.y0 && dsil.y < v.y1;
  if (dsil.z0 >= v.z1 - (onIt ? 0.25 : 0.01)) return 1;
  if (dsil.z1 <= v.z0 + 0.05) return -1;
  if (dsil.x >= v.x1 || dsil.y >= v.y1) return 1;
  if (dsil.x <= v.x0 || dsil.y <= v.y0) return -1;
  return 0;
}
function depthConsider(v) {
  if (!silOverlaps(v)) return;
  const r = depthRel(v);
  if (r > 0) {
    if (v.key > dsil.lo) dsil.lo = v.key;
  } else if (r < 0 && v.key < dsil.hi) dsil.hi = v.key;
}
const tileVol = { x0: 0, y0: 0, x1: 0, y1: 0, z0: 0, z1: 0, key: 0 };
function depthTile(x, y, z0, z1, key, inX = 0, inY = 0) {
  tileVol.x0 = x + inX;
  tileVol.y0 = y + inY;
  tileVol.x1 = x + 1;
  tileVol.y1 = y + 1;
  tileVol.z0 = z0;
  tileVol.z1 = z1;
  tileVol.key = key;
  depthConsider(tileVol);
}
/** `e` is a body, or something lying on the floor with its reach `r` and height given. */
function resolveEntDepth(o, e, r = e.r, hgt = r > 0.5 ? 1.9 : 1.4) {
  const z0 = e.z || 0,
    ru = Math.max(0.6, r * 1.2);
  dsil.x = e.x;
  dsil.y = e.y;
  dsil.z0 = z0;
  dsil.z1 = z0 + hgt;
  dsil.u0 = e.x - e.y - ru;
  dsil.u1 = e.x - e.y + ru;
  dsil.w0 = e.x + e.y - 2 * dsil.z1 - r;
  dsil.w1 = e.x + e.y - 2 * z0 + r;
  dsil.lo = -Infinity;
  dsil.hi = Infinity;
  const cell = depthGrid.get(Math.floor(e.y / DEPTH_CELL) * 4096 + Math.floor(e.x / DEPTH_CELL));
  if (cell) for (const v of cell) depthConsider(v);
  depthStructs();
  const fx = Math.floor(e.x),
    fy = Math.floor(e.y);
  for (let ty = Math.max(0, fy - 3); ty <= Math.min(MH - 1, fy + 3); ty++)
    for (let tx = Math.max(0, fx - 3); tx <= Math.min(MW - 1, fx + 3); tx++) {
      const i = ty * MW + tx;
      if (!seen[i]) continue;
      const t = map[i],
        ez = elev ? elev[i] : 0;
      if (ez > 0) {
        depthTile(tx, ty, 0, ez, cliffKey(tx, ty, ez));
        if (solidT(t)) depthTile(tx, ty, ez, ez + WALLH / Z_PX, raisedSolidKey(tx, ty, ez));
      } else if (t === 1 || t === 7) depthTile(tx, ty, 0, ((t === 7 ? 1.6 : 1) * WALLH) / Z_PX, tx + ty + 1);
      if (forts.length && fortCells[i]) for (const f of fortCells[i]) depthFort(f);
      // Bridge decks: a body on a deck draws over it, one walking under it draws before it.
      const dk = decks && decks.size ? deckAt(tx, ty) : null;
      if (dk) {
        depthTile(tx, ty, dk.z - (dk.thick || 0.22), dk.z, deckKey(dk));
        if (dk.rail === 'y' ? !deckAt(tx + 1, ty) : !deckAt(tx, ty + 1)) {
          if (dk.rail === 'y') depthTile(tx, ty, dk.z, dk.z + 0.25, deckRailKey(dk), 0.88, 0);
          else depthTile(tx, ty, dk.z, dk.z + 0.25, deckRailKey(dk), 0, 0.88);
        }
      }
    }
  // Front constraints win a conflict: what a character stands on must never cover it.
  const tie = 0.001 + 0.0001 * (o.d - Math.floor(o.d));
  if (o.d <= dsil.lo) o.d = dsil.lo + tie;
  else if (o.d >= dsil.hi && dsil.hi > dsil.lo) o.d = dsil.hi - tie;
}
