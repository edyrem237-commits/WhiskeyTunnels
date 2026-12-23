// World drawing: tiles, forts, props, entities.
// ---------- render ----------
// ---- drawing primitives. prismAt and prism work on plain numbers (no temporary objects) because
// they run thousands of times a frame. poly() is kept for the rarer odd shapes.
const poly = (pts, fill, stroke) => {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
};
const up = (p, h) => ({ x: p.x, y: p.y - h });
const sxOf = (x, y) => (x - y) * HW - camSX + VW / 2,
  syOf = (x, y) => (x + y) * HH - camSY + VH / 2;
function quad(ax, ay, bx, by, cx, cy, dx, dy, fill) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.lineTo(dx, dy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function prism(x0, y0, x1, y1, h, top, left, right) {
  prismAt(x0, y0, x1, y1, 0, h, top, left, right);
}
const FLOORC = {
  15: ['#4a4128', '#3d3622'],
  0: ['#2b3523', '#2f3a26'],
  10: ['#2b3523', '#2f3a26'],
  11: ['#2a6b9e', '#245f8f'],
  12: ['#2b3523', '#2f3a26'],
  13: ['#1d1916', '#181412'],
  14: ['#221d19', '#1c1815'],
  3: ['#2b2825', '#282522'],
  9: ['#5a554d', '#524d46'],
  4: ['#f3c76a', '#f3c76a'],
  5: ['#f3c76a', '#f3c76a'],
};
// Draw list, reused every frame: records are pooled so a frame with thousands of zombies does not
// allocate thousands of objects. dpush(depth) returns a cleared record to fill in.
const drawPool = [],
  draws = [];
let drawN = 0;
function dpush(d) {
  let o = drawPool[drawN];
  if (!o) o = drawPool[drawN] = {};
  drawN++;
  o.d = d;
  o.tile = 0;
  o.deco = 0;
  o.ent = null;
  o.fort = null;
  o.ghost = undefined; // Only previews carry a placement result (null or an error message).
  o.proj = null;
  o.pick = null;
  o.lintel = false;
  o.cliff = 0;
  o.bridge = null;
  o.brail = false; // the deck's south or east rail, drawn as its own item so it can cover feet behind it
  o.darch = null;
  o.pbox = null;
  o.pinst = null;
  o.plant = 0;
  o.struct = null;
  o.v = 0;
  draws.push(o);
  return o;
}

// Unified partial translucency state for buildings (roofs & front-blocking walls), overhead bridges, and tall front-blocking cliffs.
// Rule 1: Party occlusion (any living party member inside/under/behind) -> translucent (~0.30).
// Rule 2: Cursor hover -> translucent ONLY IF at least one underlying/behind tile is currently visible in Fog of War (vis > 0).
const lastOcclusion = { prefabs: new Map(), bridges: new Map(), cliffs: new Map() };
function tileColorFor(t, x, y) {
  const b = BIOME_PALETTE[biomeNameAt(x, y)] || BIOME_PALETTE.forest;
  if (t === 0 || t === 10 || t === 12 || t >= T_BUILT) return b.floor[(x + y) & 1];
  if (t === 9) return b.road[(x + y) & 1];
  if (dungeonPal && isDungeonUnderground() && (t === 3 || t === 5 || t === 1)) {
    const pal = DUNGEON_PALETTES[dungeonPalAt(x, y)] || DUNGEON_PALETTES[0];
    if (t === 1) return pal.wallTop;
    // cold bone-limestone trim: stair treads and the lip of raised dais / pit edges read clearly
    if (dungeonStairs && dungeonStairs.has(y * MW + x)) return DUNGEON_BONE.mid;
    return pal.floor[(x + y) & 1];
  }
  const col = FLOORC[t] || FLOORC[3];
  return col[(x + y) & 1];
}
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
const prefabBoxKey = bx =>
  (bx.x0 + bx.x1) * 0.5 +
  (bx.y0 + bx.y1) * 0.5 +
  (bx.part === 'base' ? bx.z0 - 0.35 : bx.part === 'roof' ? bx.z0 + 0.55 : bx.z0 + 0.18) * 0.35;
const cliffKey = (x, y, ez) => x + y + 1 + (ez - 0.2) * 0.35;
const raisedSolidKey = (x, y, ez) => x + y + 1 + (ez + 0.1) * 0.35;
const deckKey = dk => dk.x + dk.y + 1 + (dk.z - 0.15) * 0.35;
const deckRailKey = dk => dk.x + dk.y + 1.94 + dk.z * 0.35;
const decorKey = da => da.x + da.y + 1.05 + (da.z || 0) * 0.35;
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
function resolveEntDepth(o) {
  const e = o.ent;
  const z0 = e.z || 0,
    hgt = e.r > 0.5 ? 1.9 : 1.4,
    ru = Math.max(0.6, e.r * 1.2);
  dsil.x = e.x;
  dsil.y = e.y;
  dsil.z0 = z0;
  dsil.z1 = z0 + hgt;
  dsil.u0 = e.x - e.y - ru;
  dsil.u1 = e.x - e.y + ru;
  dsil.w0 = e.x + e.y - 2 * dsil.z1 - e.r;
  dsil.w1 = e.x + e.y - 2 * z0 + e.r;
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
const floorBuckets = {},
  floorSpecial = [];
const floorBucket = (col, v) => {
  const k = col + Math.round(v * FOG_STEPS);
  return floorBuckets[k] || (floorBuckets[k] = []);
};
// ---------- fog of war shading ----------
// Every tile outside vision is dimmed to one level (fogDim). A tile fades between dim and lit in FOG_STEPS steps, so
// the edge glides as you turn, and a fast sweep never fully lights what it passes over.
const FOG_STEPS = 5,
  FOG_IN = 0.28, // seconds for a tile to light up
  FOG_OUT = 0.4; // ...and to go dark again
const torchFloor = [];
let fogDim = 0.26,
  fogT = 0;
const fogA = v => fogDim + (1 - fogDim) * v;
function setFogAlpha(nf) {
  const V = D.vision;
  fogDim = V.fogDay + ((ctrl && light(ctrl) > 0 ? V.fogTorch : V.fogNight) - V.fogDay) * nf;
}
/** Ease visFade toward vis for the tiles near the camera. Snaps on a new map or after a jump in time. */
function fadeFog(x0, x1, y0, y1) {
  const dt = time - fogT,
    snap = fogSnap || dt < 0 || dt > 0.25;
  fogT = time;
  fogSnap = false;
  if (snap) {
    for (let i = 0; i < vis.length; i++) visFade[i] = vis[i];
    return;
  }
  const up = dt / FOG_IN,
    down = dt / FOG_OUT;
  for (let y = y0; y <= y1; y++)
    for (let i = y * MW + x0, e = y * MW + x1; i <= e; i++) {
      const f = visFade[i];
      if (vis[i]) {
        if (f < 1) visFade[i] = Math.min(1, f + up);
      } else if (f > 0) visFade[i] = Math.max(0, f - down);
    }
}
/** Is the floor tile inside the light circle of someone holding a torch? */
function inTorchLight(x, y) {
  for (const m of party) {
    if (m.hp <= 0 || light(m) <= 0) continue;
    const r = visionRange(m).near,
      dx = x - Math.floor(m.x),
      dy = y - Math.floor(m.y);
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}
function render() {
  if (dialogue && dialogue.kind === 'manage') {
    ctx = worldCtx;
    beginUi();
    if (drawManage()) return;
  }
  ctx = worldCtx;
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(0, 0, VW + 2, VH + 2);
  if (!party || !party.length) {
    beginUi();
    hud();
    return;
  }
  camX = ctrl.x;
  camY = ctrl.y;
  camSX = (camX - camY) * HW;
  camSY = (camX + camY) * HH - (ctrl.z || 0) * Z_PX;
  beginWorld();
  lastOcclusion.prefabs.clear();
  lastOcclusion.bridges.clear();
  lastOcclusion.cliffs.clear();
  const R = Math.ceil(Math.max(VW, VH) / HH / 2) + 2;
  const cx = Math.floor(camX),
    cy = Math.floor(camY);
  const x0 = Math.max(0, cx - R),
    x1 = Math.min(MW - 1, cx + R),
    y0 = Math.max(0, cy - R),
    y1 = Math.min(MH - 1, cy + R);
  drawN = 0;
  draws.length = 0;
  depthVolN = 0;
  depthGrid.clear();
  // floors first. Tiles off screen are skipped (culling), and floor diamonds are grouped by colour
  // so the whole floor is a handful of fill() calls instead of one per tile.
  for (const k in floorBuckets) floorBuckets[k].length = 0;
  const nfVis = nightFactor();
  setFogAlpha(nfVis);
  fadeFog(x0, x1, y0, y1);
  torchFloor.length = 0;
  floorSpecial.length = 0;
  tickFloraWind();
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * MW + x;
      if (!seen[i]) continue;
      const sx = sxOf(x, y),
        sy = syOf(x, y); // top corner of the tile
      const t = map[i],
        solid = solidT(t) && t < T_BUILT; // structures draw themselves; their tiles are plain ground
      // species trees reach further than their tile: up into the screen from below it, and sideways with their crown
      const kind = t === 2 ? treeKindAt(i) : null,
        side = HW + 4 + (kind ? kind.crownWidth * HW : 0),
        below = kind ? kind.height * Z_PX * 1.2 : solid || flora[i] ? 130 : 4;
      if (sx < -side || sx > VW + side || sy < -2 * HH - 4 || sy > VH + below) continue;
      const v = Math.round(visFade[i] * FOG_STEPS) / FOG_STEPS;
      if (v > 0 && nfVis > 0.05 && !solid && !(elev && elev[i] > 0) && inTorchLight(x, y)) torchFloor.push(sx, sy);
      const ez = elev ? elev[i] : 0;
      if (ez > 0) {
        // Raised 0.5-step terrace / cliff tile: depth-sorted prism with flat-shaded side skirts
        const o = dpush(cliffKey(x, y, ez));
        o.cliff = ez;
        o.x = x;
        o.y = y;
        o.v = v;
        if (solid) {
          const s = dpush(raisedSolidKey(x, y, ez));
          s.tile = t;
          s.x = x;
          s.y = y;
          s.v = v;
        }
        if (flora[i] && (t === 0 || t === 2)) queueFlora(x, y, i, t, ez, v);
        continue;
      }
      if (solid) {
        const o = dpush(x + y + 1);
        o.tile = t;
        o.x = x;
        o.y = y;
        o.v = v;
        if (t === 2) {
          if (v > 0) floorBucket(tileColorFor(0, x, y), v).push(sx, sy);
          if (kind) queueFlora(x, y, i, t, 0, v);
        }
        continue;
      }
      if (v > 0) floorBucket(tileColorFor(t, x, y), v).push(sx, sy);
      if (t === 0 && flora[i]) queueFlora(x, y, i, t, 0, v);
      if (t === 15 || t === 4 || t === 5) floorSpecial.push(t, x, y, v);
      if (t === 10 || t === 12 || t === 13) {
        const o = dpush(x + y + 1);
        o.deco = t;
        o.x = x;
        o.y = y;
      }
    }
  drawGround(); // everything outside vision, from the cache; tiles in vision go on top
  for (const k in floorBuckets) {
    const B = floorBuckets[k];
    if (!B.length) continue;
    ctx.globalAlpha = (k.charCodeAt(k.length - 1) - 48) / FOG_STEPS;
    ctx.fillStyle = k.slice(0, -1);
    ctx.beginPath();
    for (let j = 0; j < B.length; j += 2) {
      const x = B[j],
        y = B[j + 1];
      ctx.moveTo(x, y);
      ctx.lineTo(x + HW, y + HH);
      ctx.lineTo(x, y + 2 * HH);
      ctx.lineTo(x - HW, y + HH);
      ctx.closePath();
    }
    ctx.fill();
  }
  // warm torchlight on the floor at night
  if (torchFloor.length) {
    ctx.globalAlpha = 0.16 * nfVis;
    ctx.fillStyle = '#ff9c40';
    ctx.beginPath();
    for (let j = 0; j < torchFloor.length; j += 2) {
      const x = torchFloor[j],
        y = torchFloor[j + 1];
      ctx.moveTo(x, y);
      ctx.lineTo(x + HW, y + HH);
      ctx.lineTo(x, y + 2 * HH);
      ctx.lineTo(x - HW, y + HH);
    }
    ctx.fill();
  }
  for (let j = 0; j < floorSpecial.length; j += 4) {
    const t = floorSpecial[j],
      x = floorSpecial[j + 1],
      y = floorSpecial[j + 2];
    ctx.globalAlpha = fogA(floorSpecial[j + 3]);
    if (t === 15) {
      ctx.strokeStyle = '#f3c76a';
      ctx.beginPath();
      ctx.moveTo(sxOf(x, y + 1), syOf(x, y + 1));
      ctx.lineTo(sxOf(x + 1, y), syOf(x + 1, y));
      ctx.stroke();
    } else
      for (let k = 0; k < 3; k++) {
        const a = x + 0.2 + k * 0.2;
        quad(
          sxOf(a, y + 0.2),
          syOf(a, y + 0.2),
          sxOf(a + 0.1, y + 0.2),
          syOf(a + 0.1, y + 0.2),
          sxOf(a + 0.1, y + 0.8),
          syOf(a + 0.1, y + 0.8),
          sxOf(a, y + 0.8),
          syOf(a, y + 0.8),
          '#000'
        );
      }
  }
  drawWeatherGround(x0, x1, y0, y1); // rain puddles and ripples
  drawFloraLow(); // short grass, flowers and tree shadows
  // Wet/damp ground overlay from Water magic (flat color, no gradient)
  if (wetTiles && wetTiles.size) {
    ctx.fillStyle = '#4ba8e1';
    for (const [idx, rem] of wetTiles) {
      if (!seen[idx]) continue;
      const wx = idx % MW,
        wy = (idx / MW) | 0;
      if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue;
      const sx = sxOf(wx, wy),
        sy = syOf(wx, wy);
      ctx.globalAlpha = 0.24 * fogA(visFade[idx]) * Math.min(1, rem / 3);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + HW, sy + HH);
      ctx.lineTo(sx, sy + 2 * HH);
      ctx.lineTo(sx - HW, sy + HH);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Water magic puddles (flat-color stepped pools)
  if (puddles && puddles.length) {
    for (const pd of puddles) {
      const ptx = Math.floor(pd.x),
        pty = Math.floor(pd.y);
      if (ptx < x0 || ptx > x1 || pty < y0 || pty > y1) continue;
      const pidx = pty * MW + ptx;
      if (!seen[pidx]) continue;
      const ps0 = toScreenZ(pd.x, pd.y, elevAt(ptx, pty));
      const rw = Math.max(8, Math.round(pd.r * HW * 0.72));
      const rh = Math.max(4, Math.round(pd.r * HH * 0.72));
      ctx.globalAlpha = 0.72 * fogA(visFade[pidx]) * Math.min(1, pd.t / 3);
      ctx.fillStyle = '#245f8f';
      ctx.fillRect(ps0.x - rw, ps0.y - rh, rw * 2, rh * 2);
      ctx.fillStyle = '#4ba8e1';
      ctx.fillRect(
        ps0.x - Math.round(rw * 0.72),
        ps0.y - Math.round(rh * 0.65),
        Math.round(rw * 1.44),
        Math.round(rh * 1.3)
      );
      ctx.fillStyle = '#8fd6f5';
      ctx.fillRect(
        ps0.x - Math.round(rw * 0.3),
        ps0.y - Math.round(rh * 0.3),
        Math.round(rw * 0.6),
        Math.max(2, Math.round(rh * 0.4))
      );
    }
  }
  // Animated waterfalls where river drops over elevation steps
  if (waterfalls && waterfalls.length) {
    const wfTick = Math.floor(time * 12);
    for (const wf of waterfalls) {
      if (wf.x < x0 - 2 || wf.x > x1 + 2 || wf.y < y0 - 2 || wf.y > y1 + 2) continue;
      const widx = wf.y * MW + wf.x;
      if (!seen[widx]) continue;
      const topS = toScreenZ(wf.x + 0.5, wf.y + 0.5, wf.zTop);
      const botS = toScreenZ(wf.x + 0.5, wf.y + 0.5, wf.zBot);
      const hPx = Math.max(18, botS.y - topS.y + 12);
      ctx.globalAlpha = 0.92 * fogA(visFade[widx]);
      ctx.fillStyle = '#3388c4';
      ctx.fillRect(topS.x - 16, topS.y, 32, hPx);
      ctx.fillStyle = '#6ec2f0';
      for (let st = 0; st < 3; st++) {
        const off = (wfTick * 6 + st * 14) % Math.max(12, hPx);
        ctx.fillRect(topS.x - 12 + st * 9, topS.y + off, 5, Math.min(12, hPx - off));
      }
      // Splashing foam at base
      ctx.fillStyle = '#d8f0ff';
      for (let fm = 0; fm < 4; fm++) {
        const jx = ((wfTick + fm * 5) % 5) * 6 - 14;
        const jy = ((wfTick + fm * 3) % 3) * 3 - 4;
        ctx.fillRect(botS.x + jx, botS.y + jy, 6, 4);
      }
    }
  }
  ctx.globalAlpha = 1;
  // glyph-in-progress and rings on the ground
  for (const f of fx)
    if (f.kind === 'ring') {
      const k = 1 - f.t / 0.5;
      ctx.strokeStyle = f.c;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, f.t * 2);
      const pts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.283;
        pts.push(
          toScreenZ(f.x + Math.cos(a) * f.r * (0.6 + 0.4 * k), f.y + Math.sin(a) * f.r * (0.6 + 0.4 * k), f.z || 0)
        );
      }
      poly(pts, null, f.c);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
    }
  for (const f of fx) if (fxIsGround(f)) fxDrawGround(f);
  for (const m of party) dpush(m.x + m.y + (m.z || 0) * 0.35).ent = m;
  if (story) queueResidents();
  const onScreen = (x, y, m) => {
    const sx = sxOf(x, y),
      sy = syOf(x, y);
    return sx > -m && sx < VW + m && sy > -m && sy < VH + m * 2;
  };
  for (const e of ents)
    if (vis[Math.floor(e.y) * MW + Math.floor(e.x)] && onScreen(e.x, e.y, 60))
      dpush(e.x + e.y + (e.z || 0) * 0.35).ent = e;
  // Sparse upper bridge / overpass decks
  if (decks && decks.size) {
    for (const dk of decks.values()) {
      if (dk.x < x0 || dk.x > x1 || dk.y < y0 || dk.y > y1) continue;
      if (!seen[dk.y * MW + dk.x]) continue;
      const o = dpush(deckKey(dk));
      o.bridge = dk;
      o.v = visFade[dk.y * MW + dk.x];
      if (dk.rail === 'y' ? !deckAt(dk.x + 1, dk.y) : !deckAt(dk.x, dk.y + 1)) {
        const r = dpush(deckRailKey(dk));
        r.bridge = dk;
        r.brail = true;
        r.v = o.v;
      }
    }
  }
  // Formal dungeon architecture: stone pillars & framed doorway archways
  if (dungeonDecor && dungeonDecor.length) {
    for (const da of dungeonDecor) {
      if (da.x < x0 - 1 || da.x > x1 + 1 || da.y < y0 - 1 || da.y > y1 + 1) continue;
      const idx = da.y * MW + da.x;
      if (!seen[idx]) continue;
      const dk = decorKey(da),
        z = da.z || 0;
      const o = dpush(dk);
      o.darch = da;
      if (da.kind === 'pillar') depthVol(da.x + 0.14, da.y + 0.14, da.x + 0.86, da.y + 0.86, z, z + da.h, dk);
      else if (da.orient === 'H') {
        depthVol(da.x, da.y + 0.35, da.x + 0.18, da.y + 0.65, z, z + 1.65, dk);
        depthVol(da.x + 0.82, da.y + 0.35, da.x + 1, da.y + 0.65, z, z + 1.65, dk);
        depthVol(da.x - 0.04, da.y + 0.28, da.x + 1.04, da.y + 0.72, z + 1.65, z + 2.07, dk);
      } else {
        depthVol(da.x + 0.35, da.y, da.x + 0.65, da.y + 0.18, z, z + 1.65, dk);
        depthVol(da.x + 0.35, da.y + 0.82, da.x + 0.65, da.y + 1, z, z + 1.65, dk);
        depthVol(da.x + 0.28, da.y - 0.04, da.x + 0.72, da.y + 1.04, z + 1.65, z + 2.07, dk);
      }
      o.x = da.x;
      o.y = da.y;
      o.v = visFade[idx];
    }
  }
  // Voxel-prism buildings & props
  if (worldPrefabs && worldPrefabs.length) {
    for (let pi = 0; pi < worldPrefabs.length; pi++) {
      const inst = worldPrefabs[pi];
      if (inst.x + inst.w < x0 || inst.x > x1 || inst.y + inst.d < y0 || inst.y > y1) continue;
      let anySeen = false,
        lit = 0;
      for (let ty = Math.max(0, Math.floor(inst.y)); ty <= Math.min(MH - 1, Math.floor(inst.y + inst.d)); ty++)
        for (let tx = Math.max(0, Math.floor(inst.x)); tx <= Math.min(MW - 1, Math.floor(inst.x + inst.w)); tx++) {
          const idx = ty * MW + tx;
          if (seen[idx]) anySeen = true;
          if (visFade[idx] > lit) lit = visFade[idx];
        }
      if (!anySeen) continue;
      const occ = checkPrefabTranslucency(inst);
      lastOcclusion.prefabs.set(inst.id + '@' + inst.x + ',' + inst.y, occ);
      for (const bx of inst.boxes) {
        const key = prefabBoxKey(bx);
        const o = dpush(key);
        depthVol(bx.x0, bx.y0, bx.x1, bx.y1, bx.z0, bx.z1, key);
        o.pbox = bx;
        o.pinst = inst;
        o.v = lit;
      }
    }
  }
  queueStructures(x0, x1, y0, y1);
  for (const f of forts)
    if (seen[Math.floor(f.y) * MW + Math.floor(f.x)] && onScreen(f.x, f.y, 90)) dpush(f.x + f.y + 0.3).fort = f;
  if (buildOn && state === 'play') {
    const g = ghostFort(),
      o = dpush(g.x + g.y + 0.3);
    o.fort = g;
    o.ghost = canPlace(g);
  }
  for (const p of projs)
    if (p.team === 'party' || vis[Math.floor(p.y) * MW + Math.floor(p.x)]) dpush(p.x + p.y).proj = p;
  for (const p of pickups) if (vis[Math.floor(p.y) * MW + Math.floor(p.x)]) dpush(p.x + p.y).pick = p;
  if (gate && !story && seen[9 * MW + 19]) dpush(19 + 9 + 1.05).lintel = true;
  for (const o of draws) if (o.ent) resolveEntDepth(o);
  draws.sort((a, b) => a.d - b.d);
  joinStrips();
  const pd = ctrl.x + ctrl.y,
    ps = toScreen(ctrl.x, ctrl.y);
  for (const o of draws) {
    if (o.cliff) {
      const tidx = o.y * MW + o.x;
      const mt = map[tidx];
      const isStone = mt === 3 || mt === 5 || mt === 1 || isDungeonUnderground();
      const bPal = BIOME_PALETTE[biomeNameAt(o.x, o.y)] || BIOME_PALETTE.forest;
      const occ = checkCliffTranslucency(o.x, o.y, o.cliff);
      if (occ) lastOcclusion.cliffs.set(o.x + ',' + o.y, true);
      ctx.globalAlpha = occ ? 0.32 : fogA(o.v);
      const st = dungeonStairs && dungeonStairs.get(tidx);
      const dPal =
        dungeonPal && isDungeonUnderground() && isStone
          ? DUNGEON_PALETTES[dungeonPalAt(o.x, o.y)] || DUNGEON_PALETTES[0]
          : null;
      const sideL = dPal ? dPal.wallL : isStone ? '#3d3934' : bPal.sideL;
      const sideR = dPal ? dPal.wallR : isStone ? '#504b44' : bPal.sideR;
      if (st) {
        // Real walkable 0.5-step stone staircase: base plinth + 3 crisp stepped stone treads + side balustrades
        if (st.zLow > 0) {
          prismAt(
            o.x,
            o.y,
            o.x + 1,
            o.y + 1,
            0,
            st.zLow * Z_PX,
            DUNGEON_BONE.edge,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
        }
        const steps = 3;
        for (let k = 0; k < steps; k++) {
          const f0 = k / steps,
            f1 = (k + 1) / steps;
          const th = ((k + 1) / steps) * 0.5 * Z_PX;
          const zBase = st.zLow * Z_PX;
          let sx0 = o.x,
            sy0 = o.y,
            sx1 = o.x + 1,
            sy1 = o.y + 1;
          if (st.dir === 'E') {
            sx0 = o.x + (1 - f1);
            sx1 = o.x + (1 - f0);
          } else if (st.dir === 'W') {
            sx0 = o.x + f0;
            sx1 = o.x + f1;
          } else if (st.dir === 'S') {
            sy0 = o.y + (1 - f1);
            sy1 = o.y + (1 - f0);
          } else {
            sy0 = o.y + f0;
            sy1 = o.y + f1;
          }
          const topCol = k === 1 ? DUNGEON_BONE.top : DUNGEON_BONE.mid;
          prismAt(sx0, sy0, sx1, sy1, zBase, th, topCol, DUNGEON_BONE.sideL, DUNGEON_BONE.sideR);
        }
        // Chunky flat-shaded stone balustrades along stair sides
        if (st.balustrade) {
          const horiz = st.dir === 'E' || st.dir === 'W';
          const bz = st.zHigh * Z_PX;
          const bh = 0.34 * Z_PX;
          if (horiz) {
            prismAt(o.x, o.y, o.x + 1, o.y + 0.14, bz, bh, DUNGEON_BONE.top, DUNGEON_BONE.sideL, DUNGEON_BONE.sideR);
            prismAt(
              o.x,
              o.y + 0.86,
              o.x + 1,
              o.y + 1,
              bz,
              bh,
              DUNGEON_BONE.top,
              DUNGEON_BONE.sideL,
              DUNGEON_BONE.sideR
            );
          } else {
            prismAt(o.x, o.y, o.x + 0.14, o.y + 1, bz, bh, DUNGEON_BONE.top, DUNGEON_BONE.sideL, DUNGEON_BONE.sideR);
            prismAt(
              o.x + 0.86,
              o.y,
              o.x + 1,
              o.y + 1,
              bz,
              bh,
              DUNGEON_BONE.top,
              DUNGEON_BONE.sideL,
              DUNGEON_BONE.sideR
            );
          }
        }
      } else {
        prismAt(o.x, o.y, o.x + 1, o.y + 1, 0, o.cliff * Z_PX, tileColorFor(mt, o.x, o.y), sideL, sideR);
        // Subtle flat-shaded stone masonry cornice trim on elevated dungeon tiers
        if (isStone && mt !== 1 && o.cliff >= 0.5) {
          prismAt(
            o.x + 0.02,
            o.y + 0.02,
            o.x + 0.98,
            o.y + 0.98,
            Math.max(0, o.cliff * Z_PX - 4),
            4,
            dPal ? DUNGEON_BONE.edge : tileColorFor(mt, o.x, o.y),
            dPal ? DUNGEON_BONE.sideL : '#635d54',
            dPal ? DUNGEON_BONE.sideR : '#746e64'
          );
        }
        // Cell-transition hatch marker on raised dungeon tile
        if (mt === 5) {
          const hz = o.cliff * Z_PX;
          prismAt(o.x + 0.16, o.y + 0.16, o.x + 0.84, o.y + 0.84, hz, 3, '#1f1c18', '#000', '#000');
          prismAt(o.x + 0.24, o.y + 0.24, o.x + 0.76, o.y + 0.76, hz + 3, 2, '#f3c76a', '#8c6e2f', '#a6843b');
        }
      }
      ctx.globalAlpha = 1;
    } else if (o.darch) {
      const da = o.darch;
      const bz = (da.z || 0) * Z_PX;
      if (da.kind === 'pillar') {
        const ps = toScreenZ(da.x + 0.5, da.y + 0.5, da.z || 0);
        const fade = o.d > pd + 0.4 && o.d < pd + 5 && Math.abs(ps.x - toScreen(ctrl.x, ctrl.y).x) < 70;
        ctx.globalAlpha = fade ? 0.32 : fogA(o.v);
        // Plinth, carved shaft, and capital
        prismAt(
          da.x + 0.16,
          da.y + 0.16,
          da.x + 0.84,
          da.y + 0.84,
          bz,
          0.26 * Z_PX,
          DUNGEON_BONE.mid,
          DUNGEON_BONE.sideL,
          DUNGEON_BONE.sideR
        );
        prismAt(
          da.x + 0.26,
          da.y + 0.26,
          da.x + 0.74,
          da.y + 0.74,
          bz + 0.26 * Z_PX,
          (da.h - 0.52) * Z_PX,
          DUNGEON_BONE.top,
          DUNGEON_BONE.sideL,
          DUNGEON_BONE.sideR
        );
        prismAt(
          da.x + 0.14,
          da.y + 0.14,
          da.x + 0.86,
          da.y + 0.86,
          bz + (da.h - 0.26) * Z_PX,
          0.26 * Z_PX,
          DUNGEON_BONE.top,
          DUNGEON_BONE.sideL,
          DUNGEON_BONE.sideR
        );
        ctx.globalAlpha = 1;
      } else if (da.kind === 'archway') {
        const nearParty = party.some(m => m.hp > 0 && Math.hypot(m.x - (da.x + 0.5), m.y - (da.y + 0.5)) < 1.8);
        ctx.globalAlpha = nearParty ? 0.3 : fogA(o.v);
        const jh = 1.65 * Z_PX;
        const lh = 0.42 * Z_PX;
        if (da.orient === 'H') {
          prismAt(
            da.x,
            da.y + 0.35,
            da.x + 0.18,
            da.y + 0.65,
            bz,
            jh,
            DUNGEON_BONE.mid,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
          prismAt(
            da.x + 0.82,
            da.y + 0.35,
            da.x + 1,
            da.y + 0.65,
            bz,
            jh,
            DUNGEON_BONE.mid,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
          prismAt(
            da.x - 0.04,
            da.y + 0.28,
            da.x + 1.04,
            da.y + 0.72,
            bz + jh,
            lh,
            DUNGEON_BONE.top,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
        } else {
          prismAt(
            da.x + 0.35,
            da.y,
            da.x + 0.65,
            da.y + 0.18,
            bz,
            jh,
            DUNGEON_BONE.mid,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
          prismAt(
            da.x + 0.35,
            da.y + 0.82,
            da.x + 0.65,
            da.y + 1,
            bz,
            jh,
            DUNGEON_BONE.mid,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
          prismAt(
            da.x + 0.28,
            da.y - 0.04,
            da.x + 0.72,
            da.y + 1.04,
            bz + jh,
            lh,
            DUNGEON_BONE.top,
            DUNGEON_BONE.sideL,
            DUNGEON_BONE.sideR
          );
        }
        ctx.globalAlpha = 1;
      }
    } else if (o.bridge) {
      const dk = o.bridge;
      const occ = checkBridgeTranslucency(dk);
      lastOcclusion.bridges.set(dk.x + ',' + dk.y, occ);
      ctx.globalAlpha = occ ? 0.3 : fogA(o.v);
      const c = dk.color || '#8a6a3a';
      const th = (dk.thick || 0.22) * Z_PX;
      const topZ = dk.z * Z_PX;
      if (o.brail) {
        if (dk.rail === 'y')
          prismAt(
            dk.x + 0.88,
            dk.y,
            dk.x + 1,
            dk.y + 1,
            topZ,
            0.25 * Z_PX,
            shade(c, 0.9),
            shade(c, 0.5),
            shade(c, 0.68)
          );
        else
          prismAt(
            dk.x,
            dk.y + 0.88,
            dk.x + 1,
            dk.y + 1,
            topZ,
            0.25 * Z_PX,
            shade(c, 0.9),
            shade(c, 0.5),
            shade(c, 0.68)
          );
        ctx.globalAlpha = 1;
        continue;
      }
      prismAt(dk.x, dk.y, dk.x + 1, dk.y + 1, topZ - th, th, shade(c, 1.15), shade(c, 0.58), shade(c, 0.8));
      // Subtle support edge rail on north/south border of bridge deck
      if (!deckAt(dk.x, dk.y - 1) && dk.rail !== 'y')
        prismAt(dk.x, dk.y, dk.x + 1, dk.y + 0.12, topZ, 0.25 * Z_PX, shade(c, 0.9), shade(c, 0.5), shade(c, 0.68));
      if (dk.rail === 'y') {
        // a bridge that runs north to south has its rails on the east and west edges
        if (!deckAt(dk.x - 1, dk.y))
          prismAt(dk.x, dk.y, dk.x + 0.12, dk.y + 1, topZ, 0.25 * Z_PX, shade(c, 0.9), shade(c, 0.5), shade(c, 0.68));
      }
      ctx.globalAlpha = 1;
    } else if (o.pbox) {
      const bx = o.pbox,
        inst = o.pinst;
      const occ = !!lastOcclusion.prefabs.get(inst.id + '@' + inst.x + ',' + inst.y);
      const isFrontWall = bx.part === 'wall' && (bx.y1 >= inst.y + inst.d - 0.5 || bx.x1 >= inst.x + inst.w - 0.5);
      const fade = occ && (bx.part === 'roof' || isFrontWall);
      ctx.globalAlpha = fade ? 0.28 : fogA(o.v);
      prismAt(
        bx.x0,
        bx.y0,
        bx.x1,
        bx.y1,
        bx.z0 * Z_PX,
        bx.h * Z_PX,
        shade(bx.color, 1.14),
        shade(bx.color, 0.62),
        shade(bx.color, 0.84)
      );
      ctx.globalAlpha = 1;
    } else if (o.tile) {
      const s = toScreen(o.x + 0.5, o.y + 0.5);
      let alpha = fogA(o.v);
      const kind = o.tile === 2 ? treeKindAt(o.y * MW + o.x) : null,
        reach = kind ? (kind.height * Z_PX) / HH : 6,
        wide = kind ? kind.crownWidth * 0.5 * ROUND_PX + 30 : 120;
      if (o.d > pd + 0.5 && o.d < pd + reach && Math.abs(s.x - ps.x) < wide && s.y > ps.y - 10) alpha = 0.25; // cutaway
      ctx.globalAlpha = alpha;
      if (o.tile === 1) {
        const wez = elevAt(o.x, o.y);
        const wPal =
          dungeonPal && isDungeonUnderground() ? DUNGEON_PALETTES[dungeonPalAt(o.x, o.y)] || DUNGEON_PALETTES[0] : null;
        if (wPal) {
          // dungeon walls take the bleak palette of the room (or hallway) they border, with a bone cap line
          prismAt(o.x, o.y, o.x + 1, o.y + 1, wez * Z_PX, WALLH, wPal.wallTop, wPal.wallL, wPal.wallR);
          prismAt(
            o.x + 0.04,
            o.y + 0.04,
            o.x + 0.96,
            o.y + 0.96,
            wez * Z_PX + WALLH,
            2,
            DUNGEON_BONE.edge,
            wPal.wallL,
            wPal.wallR
          );
        } else if (wez > 0) {
          prismAt(o.x, o.y, o.x + 1, o.y + 1, wez * Z_PX, WALLH, '#5e5850', '#3a3631', '#4a453e');
        } else {
          stamp(
            bake('wall', 100, 160, 50, 110, () => prism(0, 0, 1, 1, WALLH, '#5e5850', '#3a3631', '#4a453e')),
            o.x,
            o.y
          );
        }
      } else if (o.tile === 7)
        stamp(
          bake('keepwall', 100, 160, 50, 110, () => prism(0, 0, 1, 1, WALLH * 1.6, '#8a8378', '#55504a', '#6b655d')),
          o.x,
          o.y
        );
      else if (o.tile === 8) drawTower(o.x, o.y);
      else if (o.tile === 6) drawProp(propAt(o.x, o.y));
      else if (kind) {
        const ez = elevAt(o.x, o.y);
        if (ez) ctx.translate(0, -ez * Z_PX);
        drawFloraTree(o.x, o.y);
        if (ez) ctx.translate(0, ez * Z_PX);
      } else if (!drawSprite('object.tree', o.x + 0.5, o.y + 0.5, 0, false)) {
        const bn = biomeNameAt(o.x, o.y);
        const th = ((o.x * 73856093) ^ (o.y * 19349663)) >>> 0;
        const szIdx = th % 3; // 0 = small, 1 = medium, 2 = tall
        const colIdx = (th >>> 3) % 4;
        const barkIdx = (th >>> 6) % 3;
        const treeCols = {
          forest: [
            ['#3f5a2c', '#2a3d1d', '#334a24'],
            ['#4e6e2e', '#324a1c', '#3f5c24'],
            ['#2d4a2b', '#1d321c', '#243d22'],
            ['#7a682a', '#524419', '#645420'],
          ],
          snow: [
            ['#e6eef2', '#243c32', '#2d4a3e'],
            ['#cfdce3', '#1f3630', '#29453e'],
            ['#dce6eb', '#304842', '#3c5952'],
            ['#b8cbd4', '#26383a', '#31494b'],
          ],
          desert: [
            ['#588c4f', '#365c30', '#4a7a42'],
            ['#6c9648', '#44632b', '#577d38'],
            ['#4b7a44', '#2e4d29', '#3c6336'],
            ['#7a8f45', '#4f5e2a', '#647636'],
          ],
          ash: [
            ['#4a3b32', '#2a221d', '#362b25'],
            ['#3d332d', '#211b18', '#2d2521'],
            ['#574337', '#33261f', '#44332a'],
            ['#473c36', '#29221f', '#382f2a'],
          ],
        };
        const barks = [
          ['#5b4128', '#3d2c1b', '#4a3521'],
          ['#4f3a28', '#332418', '#402e1f'],
          ['#694c31', '#45311e', '#563e27'],
        ];
        const tc = (treeCols[bn] || treeCols.forest)[colIdx];
        const bk = barks[barkIdx];
        const trunkH = (szIdx === 0 ? 11 : szIdx === 1 ? 16 : 22) * ZS;
        const canH = (szIdx === 0 ? 28 : szIdx === 1 ? 44 : 60) * ZS;
        const pad = szIdx === 0 ? 0.22 : szIdx === 1 ? 0.15 : 0.12;
        const ez = elevAt(o.x, o.y);
        if (ez) ctx.translate(0, -ez * Z_PX);
        stamp(
          bake('tree_' + bn + '_' + szIdx + '_' + colIdx + '_' + barkIdx, 108, 190, 54, 140, () => {
            prism(0.4, 0.4, 0.6, 0.6, trunkH, bk[0], bk[1], bk[2]);
            prismAt(pad, pad, 1 - pad, 1 - pad, trunkH, canH, tc[0], tc[1], tc[2]);
            if (szIdx === 2) {
              prismAt(0.24, 0.24, 0.76, 0.76, trunkH + canH * 0.75, canH * 0.42, shade(tc[0], 1.08), tc[1], tc[2]);
            }
          }),
          o.x,
          o.y
        );
        if (ez) ctx.translate(0, ez * Z_PX);
      }
      ctx.globalAlpha = 1;
    } else if (o.struct) {
      drawStructStrip(o);
    } else if (o.plant) {
      ctx.globalAlpha = fogA(o.v);
      drawPlant(o.x, o.y, o.plant - PLANT0, o.half, o.ez);
      ctx.globalAlpha = 1;
    } else if (o.deco) drawDeco(o.deco, o.x, o.y);
    else if (o.fort) drawFort(o.fort, o.ghost);
    else if (o.ent) o.ent.zombie ? drawZombie(o.ent) : o.ent.npc ? drawResident(o.ent) : drawEnt(o.ent);
    else if (o.lintel) drawLintel();
    else if (o.pick) drawPickup(o.pick);
    else drawProj(o.proj);
  }
  drawLabels();
  drawDowned();
  drawAbilities();
  drawStoryWorld();
  // fx
  for (const f of fx) {
    // effects sit on the floor they happen on (or the shooter's own height when given as gz)
    const s = toScreenZ(f.x, f.y, f.gz != null ? f.gz : surfaceZAt(f.x, f.y));
    if (FX_NEW.has(f.kind)) {
      if (!fxIsGround(f) && f.kind !== 'wisp' && f.kind !== 'delayed_crackle') fxDraw(f, s);
      continue;
    }
    if (f.kind === 'spark') {
      const k = Math.max(0, f.t / (f.dur || 0.25));
      const u = 1 - k;
      const seed = f.x * 17.3 + f.y * 31.1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = seed + (i / 6) * Math.PI * 2;
        const r0 = 3 + u * 6;
        const r1 = r0 + (7 + (i % 2) * 5) * k;
        ctx.strokeStyle = '#241512';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(a) * r0, s.y - 20 + Math.sin(a) * r0);
        ctx.lineTo(s.x + Math.cos(a) * r1, s.y - 20 + Math.sin(a) * r1);
        ctx.stroke();
        ctx.strokeStyle = i % 2 ? '#ffe07a' : '#fffdf0';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      const fs = 8 * k;
      poly(
        [
          { x: s.x, y: s.y - 20 - fs },
          { x: s.x + fs * 0.28, y: s.y - 20 - fs * 0.28 },
          { x: s.x + fs, y: s.y - 20 },
          { x: s.x + fs * 0.28, y: s.y - 20 + fs * 0.28 },
          { x: s.x, y: s.y - 20 + fs },
          { x: s.x - fs * 0.28, y: s.y - 20 + fs * 0.28 },
          { x: s.x - fs, y: s.y - 20 },
          { x: s.x - fs * 0.28, y: s.y - 20 - fs * 0.28 },
        ],
        '#fffdf0'
      );
      ctx.restore();
    }
    if (f.kind === 'puff') {
      const k = Math.max(0, f.t / (f.dur || 0.4));
      const u = 1 - k;
      const seed = f.x * 13.7 + f.y * 19.3;
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, k * 1.15);
      for (let i = 0; i < 4; i++) {
        const a = seed + (i / 4) * Math.PI * 2;
        const d = u * 16 + (i % 2) * 3;
        const px = s.x + Math.cos(a) * d;
        const py = s.y - 10 + Math.sin(a) * d * 0.6 - u * 8;
        const sz = (5 + (i % 2) * 2.5) * (0.65 + u * 0.75);
        drawSmokeBlob(px, py, sz, seed + i * 1.3, f.c || '#b8b0a0', '#241512');
      }
      ctx.restore();
    }
    if (f.kind === 'muzzle') {
      const k = Math.max(0, f.t / (f.dur || 0.09));
      const sz = 11 + (1 - k) * 9;
      const my = s.y - f.z;
      const outer = [],
        inner = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = (i % 2 === 0 ? sz : sz * 0.42) * (0.85 + 0.2 * Math.sin(i * 2.3 + f.x));
        outer.push({ x: s.x + Math.cos(a) * r, y: my + Math.sin(a) * r });
        inner.push({ x: s.x + Math.cos(a) * r * 0.56, y: my + Math.sin(a) * r * 0.56 });
      }
      ctx.save();
      ctx.globalAlpha = k;
      poly(outer, '#ff8a3d', '#241512');
      poly(inner, '#fffdf0');
      ctx.restore();
    }
    if (f.kind === 'smoke' || f.kind === 'dark_smoke') {
      const k = Math.max(0, f.t / (f.dur || 0.7));
      const grow = f.kind === 'dark_smoke' ? 2.2 - 1.1 * k : 1.85 - 0.85 * k;
      const sz = (f.size || 8) * grow * 0.58;
      ctx.save();
      ctx.globalAlpha = Math.min(0.9, k * 0.95);
      drawSmokeBlob(s.x, s.y - (f.z || 0), sz, f.x * 7 + f.y * 5 + (1 - k) * 0.8, f.c || '#2b2623', '#241512');
      ctx.restore();
    }
    if (f.kind === 'blaze') {
      const k = Math.max(0, f.t / (f.dur || 0.35));
      const sz = Math.max(4, Math.round((f.size || 10) * (0.6 + 0.7 * k)));
      const by = s.y - (f.z || 0);
      ctx.save();
      ctx.globalAlpha = Math.min(0.95, k * 1.1);
      ctx.fillStyle = '#ff6e24';
      ctx.strokeStyle = '#c7331a';
      ctx.lineWidth = 1.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x - sz * 0.42, by);
      ctx.quadraticCurveTo(s.x - sz * 0.65, by - sz * 0.65, s.x, by - sz * 1.48);
      ctx.quadraticCurveTo(s.x + sz * 0.65, by - sz * 0.65, s.x + sz * 0.42, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe680';
      ctx.beginPath();
      ctx.moveTo(s.x - sz * 0.28, by - 0.5);
      ctx.quadraticCurveTo(s.x - sz * 0.38, by - sz * 0.48, s.x, by - sz * 1.02);
      ctx.quadraticCurveTo(s.x + sz * 0.38, by - sz * 0.48, s.x + sz * 0.28, by - 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fffdf0';
      ctx.beginPath();
      ctx.moveTo(s.x - sz * 0.14, by - 1);
      ctx.quadraticCurveTo(s.x - sz * 0.2, by - sz * 0.32, s.x, by - sz * 0.65);
      ctx.quadraticCurveTo(s.x + sz * 0.2, by - sz * 0.32, s.x + sz * 0.14, by - 1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    if (f.kind === 'splash') {
      const k = Math.max(0, f.t / (f.dur || 0.4));
      const sz = Math.max(3, (f.size || 5) * (0.55 + 0.5 * k));
      const sy = s.y - (f.z || 0);
      ctx.save();
      ctx.globalAlpha = Math.min(0.95, k * 1.1);
      ctx.fillStyle = f.c || '#4ba8e1';
      ctx.strokeStyle = '#241512';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(s.x, sy - sz * 1.15);
      ctx.quadraticCurveTo(s.x + sz * 0.8, sy - sz * 0.1, s.x, sy + sz * 0.55);
      ctx.quadraticCurveTo(s.x - sz * 0.8, sy - sz * 0.1, s.x, sy - sz * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d8f0ff';
      ctx.beginPath();
      ctx.arc(s.x - sz * 0.18, sy - sz * 0.2, Math.max(1, sz * 0.24), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (f.kind === 'gust') {
      const k = 1 - Math.max(0, f.t / (f.dur || 0.42));
      const alpha = Math.max(0, 1 - k);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      for (let band = 0; band < 3; band++) {
        const distNow = 0.6 + (f.range || 4.2) * (k * 0.85 + band * 0.12);
        const halfArc = 0.42 + band * 0.12;
        const pts = [];
        for (let seg = -3; seg <= 3; seg++) {
          const ang = f.angle + (seg / 3) * halfArc;
          const p = toScreenZ(f.x + Math.cos(ang) * distNow, f.y + Math.sin(ang) * distNow, surfaceZAt(f.x, f.y));
          pts.push({ x: p.x, y: p.y - 16 * ZS });
        }
        ctx.strokeStyle = band === 0 ? '#ffffff' : band === 1 ? '#cfd6de' : '#9aa6b2';
        ctx.lineWidth = band === 0 ? 4 : 3;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (f.kind === 'slash') {
      const k = Math.max(0, f.t / (f.dur || 0.18));
      const r = (f.reach || 1.2) * 0.92;
      const zOff = 18 * ZS + (f.z || 0) * Z_PX;
      ctx.save();
      ctx.globalAlpha = Math.min(0.95, k * 1.15);
      if (f.dir === 'thrust') {
        const a = toScreen(f.x + Math.cos(f.face) * 0.25, f.y + Math.sin(f.face) * 0.25);
        const b = toScreen(f.x + Math.cos(f.face) * (r * 1.28), f.y + Math.sin(f.face) * (r * 1.28));
        const dx = b.x - a.x,
          dy = b.y - a.y,
          len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len,
          ny = dx / len,
          hw = f.shape === 'dagger' ? 3.5 : 6;
        poly(
          [
            { x: a.x + nx * hw * 0.85, y: a.y - zOff + ny * hw * 0.85 },
            { x: b.x, y: b.y - zOff },
            { x: a.x - nx * hw * 0.85, y: a.y - zOff - ny * hw * 0.85 },
            { x: a.x - (dx / len) * 6, y: a.y - zOff - (dy / len) * 6 },
          ],
          f.c || '#e9e4d4',
          '#241512'
        );
        poly(
          [
            { x: a.x + nx * hw * 0.35, y: a.y - zOff + ny * hw * 0.35 },
            { x: b.x, y: b.y - zOff },
            { x: a.x - nx * hw * 0.35, y: a.y - zOff - ny * hw * 0.35 },
          ],
          '#ffffff'
        );
        const cx = b.x - (dx / len) * 10,
          cy = b.y - zOff - (dy / len) * 10;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx + nx * 8, cy + ny * 8);
        ctx.quadraticCurveTo(b.x - (dx / len) * 3, b.y - zOff - (dy / len) * 3, cx - nx * 8, cy - ny * 8);
        ctx.stroke();
      } else {
        const arc = f.shape === 'dagger' ? 0.72 : 1.08;
        const thick = (f.shape === 'dagger' ? 0.16 : 0.25) * Math.max(0.55, k);
        const outer = [],
          inner = [];
        const segs = 10;
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          const ang = f.face + (u * 2 - 1) * arc;
          const taper = Math.sin(u * Math.PI);
          const pOut = toScreen(f.x + Math.cos(ang) * (r * 1.06), f.y + Math.sin(ang) * (r * 1.06));
          const pIn = toScreen(
            f.x + Math.cos(ang) * (r * (1.06 - thick * taper)),
            f.y + Math.sin(ang) * (r * (1.06 - thick * taper))
          );
          outer.push({ x: pOut.x, y: pOut.y - zOff });
          inner.push({ x: pIn.x, y: pIn.y - zOff });
        }
        poly(outer.concat(inner.reverse()), f.c || '#e9e4d4', '#241512');
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(outer[0].x, outer[0].y);
        for (let i = 1; i < outer.length; i++) ctx.lineTo(outer[i].x, outer[i].y);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (f.kind === 'tracer') {
      const k = Math.max(0, f.t / (f.dur || 0.14));
      const a = f.z0 != null ? toScreenZ(f.x0, f.y0, f.z0) : toScreen(f.x0, f.y0),
        b = f.z1 != null ? toScreenZ(f.x1, f.y1, f.z1) : toScreen(f.x1, f.y1);
      const w = f.w || 2.5;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = Math.min(0.45, k * 0.55);
      ctx.strokeStyle = f.c || '#e9e4d4';
      ctx.lineWidth = w * 2.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = Math.min(0.95, k * 1.15);
      ctx.strokeStyle = f.c || '#e9e4d4';
      ctx.lineWidth = w * 1.1;
      ctx.stroke();
      ctx.strokeStyle = '#fffdf0';
      ctx.lineWidth = Math.max(1, w * 0.45);
      ctx.stroke();
      ctx.restore();
    }
  }
  // texts
  ctx.textAlign = 'center';
  ctx.font = uiText(13, true);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = '#19191a';
  for (const t of texts) {
    const s = toScreenZ(t.x, t.y, t.gz != null ? t.gz : surfaceZAt(t.x, t.y));
    const yy = s.y - t.z * 30;
    ctx.globalAlpha = Math.min(1, t.t * 2);
    ctx.strokeText(t.s, s.x, yy);
    ctx.fillStyle = t.c;
    ctx.fillText(t.s, s.x, yy);
  }
  ctx.lineWidth = 1;
  ctx.globalAlpha = 1;
  // glyph stroke
  if (burst)
    burst.pts.forEach((p, i) => {
      if (p.res) return;
      const until = p.at - time;
      drawUiTile(p.sx - 13, p.sy - 13, 26, 26, { on: i === burst.idx });
      ctx.fillStyle = uiTileInk({ on: i === burst.idx });
      ctx.textAlign = 'center';
      ctx.font = uiDisplay(19);
      ctx.fillText(String(i + 1), p.sx, p.sy + 6);
      const r = 13 + Math.max(0, until) * 45;
      ctx.strokeStyle = UI.paper;
      ctx.lineWidth = 2;
      ctx.strokeRect(p.sx - r, p.sy - r, r * 2, r * 2);
      ctx.lineWidth = 1;
    });
  // Night: one even tint over the whole view (the fog of war does the rest)
  if (nfVis > 0) {
    ctx.fillStyle = 'rgba(4,6,16,' + ((light(ctrl) > 0 ? 0.2 : 0.34) * nfVis).toFixed(3) + ')';
    ctx.fillRect(0, 0, VW, VH);
  }
  drawWeatherOverlay();
  devBayLabels();
  drawFireTiles();
  drawZones();
  drawSpellWorld();
  drawSpellPreview();
  drawClericalOverlay();
  drawAuxCursor();
  if (ctrl.aimTime !== null && state === 'play') drawMusketCone(ctrl);
  if (ctrl.bowDrawing && ctrl.bowDraw !== null && state === 'play') drawBowReticle(ctrl);
  if (state === 'play') drawElevationAim(ctrl);
  if (typeof drawOrigins === 'function') drawOrigins();
  beginUi();
  hud();
  drawBayonetHud();
  drawMusketLoadHud();
  drawDevBar();
  drawGatePointer();
  drawResidentPointers();
  drawBook();
  drawInventory();
  if (!buildOn) drawHotbar();
  drawRadial();
  drawRtsRadial();
  drawHealRadial();
  drawMemory();
  drawSkills();
  drawDialogue();
  if (typeof drawOriginLine === 'function') drawOriginLine();
}
function drawMusketCone(m) {
  const center = screenBearing(m.face),
    spread = musketSpread(m);
  const x = VW / 2,
    y = VH / 2 - MUSKET_Z;
  const radius = Math.min(Math.hypot(VW, VH), Math.max(110, Math.hypot(mouse.sx - x, mouse.sy - y)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, center - spread, center + spread);
  ctx.closePath();
  ctx.fillStyle = 'rgba(240,237,228,0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,237,228,0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function drawBowReticle(m) {
  const bm = bowDrawMetrics(m.bowDraw, steadiness(m));
  const center = screenBearing(m.face) + bm.swayRad;
  const x = VW / 2,
    y = VH / 2 - MUSKET_Z;
  const distPx = Math.max(100, Math.hypot(mouse.sx - x, mouse.sy - y));
  const radius = Math.min(Math.hypot(VW, VH), distPx);
  const col = bm.phase === 'sweet' ? '#7ee07e' : bm.phase === 'overhold' ? '#e14b4b' : UI.paper;
  const fillCol =
    bm.phase === 'sweet'
      ? 'rgba(126,224,126,0.12)'
      : bm.phase === 'overhold'
        ? 'rgba(225,75,75,0.14)'
        : 'rgba(240,237,228,0.09)';
  ctx.save();
  // Accuracy cone from archer toward cursor (sways on over-hold)
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, center - bm.spreadRad, center + bm.spreadRad);
  ctx.closePath();
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Chunky flat-color crosshair brackets around the swayed aim point
  const rx = x + Math.cos(center) * distPx;
  const ry = y + Math.sin(center) * distPx;
  const gap = Math.round(clamp(bm.spreadDeg * 2.1, 5, 42));
  const arm = 10;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(rx - gap - arm, ry);
  ctx.lineTo(rx - gap, ry);
  ctx.moveTo(rx + gap, ry);
  ctx.lineTo(rx + gap + arm, ry);
  ctx.moveTo(rx, ry - gap - arm);
  ctx.lineTo(rx, ry - gap);
  ctx.moveTo(rx, ry + gap);
  ctx.lineTo(rx, ry + gap + arm);
  ctx.stroke();

  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rx - gap - arm, ry);
  ctx.lineTo(rx - gap, ry);
  ctx.moveTo(rx + gap, ry);
  ctx.lineTo(rx + gap + arm, ry);
  ctx.moveTo(rx, ry - gap - arm);
  ctx.lineTo(rx, ry - gap);
  ctx.moveTo(rx, ry + gap);
  ctx.lineTo(rx, ry + gap + arm);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fillRect(rx - 2, ry - 2, 4, 4);

  // Rough-UI draw progress bar & phase label under crosshair
  const bw = 96,
    bh = 10,
    bx = Math.round(rx - bw / 2),
    by = Math.round(ry + gap + arm + 8);
  const fillFrac =
    bm.phase === 'drawing'
      ? clamp(bm.t / BOW_DRAW.fullDraw, 0, 1)
      : bm.phase === 'sweet'
        ? 1
        : clamp(1 - bm.over, 0.15, 1);
  ctx.fillStyle = '#000';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = '#141311';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = col;
  ctx.fillRect(bx, by, Math.round(bw * fillFrac), bh);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, bh);
  const lbl =
    bm.phase === 'sweet'
      ? 'FULL DRAW  LMB FIRE'
      : bm.phase === 'overhold'
        ? 'OVER-HOLD SWAY (' + Math.round(bm.spreadDeg) + '°)'
        : 'DRAWING...';
  drawUiTag(rx, by + bh + 12, lbl, { font: uiText(10, true), color: col, h: 16 });
  ctx.restore();
}
function drawDeco(t, x, y) {
  const T = treeKindAt(y * MW + x),
    w = T ? Math.max(0.09, T.trunkWidth * 0.6) : 0.12; // stumps are as wide as the tree was
  if (t === 13) {
    prismAt(x + 0.5 - w, y + 0.5 - w, x + 0.5 + w, y + 0.5 + w, 0, 5 * ZS, '#2e2824', '#161311', '#221d19');
    return;
  } // charred stump from forest fire
  if (drawSprite(t === 12 ? 'object.stump' : 'object.sapling', x + 0.5, y + 0.5, 0, false)) return;
  if (t === 12) {
    prismAt(x + 0.5 - w, y + 0.5 - w, x + 0.5 + w, y + 0.5 + w, 0, 6 * ZS, '#a0723c', '#5b4128', '#7a5530');
    return;
  } // stump
  const s = saplings.get(y * MW + x),
    k = s ? (wavesMode() ? 0.5 : clamp(1 - (s.at - time) / RS.saplingGrowSeconds, 0.2, 1)) : 0.5; // sapling
  prismAt(x + 0.47, y + 0.47, x + 0.53, y + 0.53, 0, 8 * ZS, '#5b4128', '#3d2c1b', '#4a3521');
  prismAt(
    x + 0.5 - 0.16 * k,
    y + 0.5 - 0.16 * k,
    x + 0.5 + 0.16 * k,
    y + 0.5 + 0.16 * k,
    8 * ZS,
    14 * ZS * k + 4,
    '#6fae4a',
    '#3f5a2c',
    '#4f7a34'
  );
}
// a rotated box. Sides are painted back to front
function boxPrism(cs, z, h, top, left, right) {
  const S = cs.map(c => up(toScreen(c.x, c.y), z));
  const sides = [0, 1, 2, 3]
    .map(i => ({ i, j: (i + 1) % 4, d: cs[i].x + cs[i].y + cs[(i + 1) % 4].x + cs[(i + 1) % 4].y }))
    .sort((a, b) => a.d - b.d);
  for (const sd of sides) {
    const a = S[sd.i],
      b = S[sd.j];
    const lit = cs[sd.j].x - cs[sd.i].x - (cs[sd.j].y - cs[sd.i].y) < 0;
    poly([a, b, up(b, h), up(a, h)], lit ? right : left, '#000');
  }
  poly(
    S.map(p => up(p, h)),
    top,
    '#000'
  );
}
function drawFort(f, ghost) {
  const iron = f.mat === 'iron',
    base = iron ? '#8fa3b8' : '#8a6a3a',
    c = f.flash > 0 ? '#ffffff' : base,
    h = f.d.height * ZS;
  const isBp = ghost === undefined && !f.built;
  if (f.flash > 0) f.flash -= 1 / 60;
  if (ghost === undefined && !isBp && drawSprite('object.build.' + f.kind, f.x, f.y, f.d.manaCost ? f.cd : 0, false))
    return;
  if (ghost !== undefined) ctx.globalAlpha = 0.55;
  else if (isBp) ctx.globalAlpha = 0.42;
  const cs = fortCorners(f);
  if (f.kind === 'plank') {
    boxPrism(cs, 0, Math.max(3, h), shade(c, 1.12), shade(c, 0.55), shade(c, 0.78));
    // Plank board seams (or iron rivets)
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    for (const off of [-0.18, 0.18]) {
      const a = toScreen(f.x - f.ca * 0.48 - f.sa * off, f.y - f.sa * 0.48 + f.ca * off);
      const b = toScreen(f.x + f.ca * 0.48 - f.sa * off, f.y + f.sa * 0.48 + f.ca * off);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - Math.max(3, h));
      ctx.lineTo(b.x, b.y - Math.max(3, h));
      ctx.stroke();
    }
  } else if (f.kind === 'palisade') {
    // Tall thin 1x2 row of pointed timber or iron stakes
    boxPrism(cs, 0, h * 0.85, shade(c, 1.1), shade(c, 0.52), shade(c, 0.76));
    for (let k = -0.4; k <= 0.41; k += 0.2) {
      const px = f.x + f.ca * k * f.len,
        py = f.y + f.sa * k * f.len;
      prismAt(
        px - 0.07,
        py - 0.07,
        px + 0.07,
        py + 0.07,
        h * 0.85,
        h * 0.22,
        shade(c, 1.28),
        shade(c, 0.48),
        shade(c, 0.7)
      );
    }
  } else if (f.kind === 'gate') {
    // 1x2 gate frame connecting to palisades (openable for party, blocks zombies)
    boxPrism(cs, 0, h * 0.78, shade(c, 1.16), shade(c, 0.56), shade(c, 0.82));
    for (const end of [-0.46, 0.46]) {
      const px = f.x + f.ca * end * f.len,
        py = f.y + f.sa * end * f.len;
      prismAt(px - 0.1, py - 0.1, px + 0.1, py + 0.1, 0, h * 1.06, shade(c, 1.25), shade(c, 0.48), shade(c, 0.7));
    }
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = iron ? '#cfd6de' : '#f3c76a';
    ctx.fillRect(m.x - 5, m.y - h * 0.52, 10, 6);
  } else if (f.kind === 'barricade') {
    boxPrism(cs, 0, h * 0.6, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
    for (const k of [-0.35, 0, 0.35]) {
      const px = f.x + f.ca * k * f.len,
        py = f.y + f.sa * k * f.len;
      prismAt(
        px - 0.05,
        py - 0.05,
        px + 0.05,
        py + 0.05,
        h * 0.6,
        h * 0.8,
        shade(c, 1.3),
        shade(c, 0.5),
        shade(c, 0.7)
      );
    }
  } else if (f.kind === 'door') {
    boxPrism(cs, 0, h, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = iron ? '#cfd6de' : '#000';
    ctx.fillRect(m.x - 4, m.y - h * 0.55, 8, 6);
  } else if (f.kind === 'ballista') {
    const bc = f.flash > 0 ? '#ffffff' : '#5e5850';
    boxPrism(cs, 0, h * 0.35, shade(bc, 1.2), shade(bc, 0.6), shade(bc, 0.85));
    prismAt(f.x - 0.1, f.y - 0.1, f.x + 0.1, f.y + 0.1, h * 0.35, h * 0.4, '#8fa3b8', '#55504a', '#6b655d');
    const z = h * 0.75,
      a = f.aim,
      P = (u, v) => {
        const q = toScreen(f.x + Math.cos(a) * u - Math.sin(a) * v, f.y + Math.sin(a) * u + Math.cos(a) * v);
        q.y -= z;
        return q;
      };
    const tip = P(0.55, 0),
      tail = P(-0.35, 0),
      l = P(-0.05, 0.45),
      r = P(-0.05, -0.45);
    ctx.strokeStyle = '#7a5530';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tail.x, tail.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.strokeStyle = f.d.color || '#7fe3ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(P(0.2, 0).x, P(0.2, 0).y);
    ctx.lineTo(r.x, r.y);
    ctx.stroke();
    ctx.lineWidth = 1;
    if (f.cd > f.d.reload - 0.15) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(tip.x - 4, tip.y - 4, 8, 8);
    }
  } else boxPrism(cs, 0, h, shade(c, 1.1), shade(c, 0.5), shade(c, 0.75));

  // Auto-connect links (within 1.1 tiles) for palisades, gates, and doors
  if (f.links && f.links.length) {
    ctx.strokeStyle = ghost !== undefined ? '#7ee07e' : shade(c, 0.9);
    ctx.lineWidth = ghost !== undefined ? 3 : 5;
    for (const lk of f.links) {
      const pa = toScreen(lk.ax, lk.ay),
        pb = toScreen(lk.bx, lk.by);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y - h * 0.55);
      ctx.lineTo(pb.x, pb.y - h * 0.55);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
  ctx.globalAlpha = 1;

  if (ghost !== undefined) {
    if (f.d.range) {
      const pts = [];
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * 6.283;
        pts.push(toScreen(f.x + Math.cos(a) * f.d.range, f.y + Math.sin(a) * f.d.range));
      }
      ctx.lineWidth = 2;
      poly(pts, null, '#7fe3ff');
    }
    ctx.strokeStyle = ghost ? '#e14b4b' : f.links && f.links.length ? '#7ee07e' : UI.paper;
    ctx.lineWidth = 3;
    poly(
      cs.map(p => toScreen(p.x, p.y)),
      null,
      ctx.strokeStyle
    );
    ctx.lineWidth = 1;
    const m = toScreen(f.x, f.y);
    const linkNote = f.links && f.links.length ? ' [LINKED]' : '';
    const txt =
      ghost ||
      (f.d.manaCost
        ? f.d.name + ' -' + costText(costOf(f))
        : f.d.name + ' ' + f.mat + ' -' + f.d[f.mat + 'Cost'] + linkNote);
    drawUiTag(m.x, m.y - h - 25, txt, { color: ghost ? '#e3b3ad' : UI.paper, edge: ghost ? '#e14b4b' : UI.edge });
  } else if (isBp) {
    // Blueprint wireframe outline & retained 5s build effort progress bar
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = buildChannelFort === f ? '#7ee07e' : UI.paper;
    ctx.lineWidth = 2;
    poly(
      cs.map(p => toScreen(p.x, p.y)),
      null,
      ctx.strokeStyle
    );
    ctx.setLineDash([]);
    const m = toScreen(f.x, f.y);
    const bw = 64,
      bh = 8,
      bx = m.x - bw / 2,
      by = m.y - Math.max(18, h) - 18;
    const frac = clamp((f.effort || 0) / Math.max(0.1, f.effortMax || 5), 0, 1);
    drawSlate(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = buildChannelFort === f ? '#7ee07e' : UI.paper;
    ctx.fillRect(bx, by, Math.round(bw * frac), bh);
    ctx.font = uiText(10, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e9e4d4';
    ctx.fillText(
      (buildChannelFort === f ? 'BUILDING ' : 'EFFORT ') + (f.effort || 0).toFixed(1) + '/' + (f.effortMax || 5) + 'S',
      m.x,
      by - 4
    );
    ctx.restore();
  } else if (f.hp < f.maxhp) {
    const m = toScreen(f.x, f.y);
    ctx.fillStyle = '#000';
    ctx.fillRect(m.x - 16, m.y - h - 10, 32, 5);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(m.x - 16, m.y - h - 10, (32 * f.hp) / f.maxhp, 5);
  }
}
/** How far a wading body is drawn below its feet's height, in px. h: the body's drawn height. */
const sinkPx = (o, h) => Math.round((o.sink || 0) * D.water.sink * h);
let waterY = null; // screen y of the surface around the body being drawn, in its own shifted space; null when dry
/** Hide what is under the surface: everything below a curved waterline. Pair with unclipWater. */
function clipToWater(o, h) {
  if (waterY === null) return;
  const x = toScreen(o.x, o.y).x;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 200, waterY - h - 300, 400, h + 300);
  ctx.ellipse(x, waterY, o.r * HW * 1.1, o.r * HH * 1.1, 0, 0, Math.PI);
  ctx.clip();
}
function unclipWater() {
  if (waterY !== null) ctx.restore();
}
/** Rings on the surface around a wading body; two flat ones that keep widening. */
function drawWaterRings(o) {
  const s = toScreenZ(o.x, o.y, groundZ(o));
  ctx.strokeStyle = '#8fd6f5';
  ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    const p = (time * 0.7 + k * 0.5) % 1,
      r = o.r * (1.1 + p * 0.9);
    ctx.globalAlpha = 0.75 * (1 - p) * o.sink;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, r * HW, r * HH, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}
// cheap draw for crowds: one box, a head, a hit flash
function drawZombie(o) {
  const zLift = (o.z || 0) * Z_PX;
  if (zLift) ctx.translate(0, -zLift);
  const r = o.r * 0.8,
    sunk = o.sink > 0 ? Math.round(sinkPx(o, 22 * ZS) / 5) * 5 : 0, // in steps, so few looks get baked
    h = 22 * ZS - sunk, // a box in water is just a shorter box
    c = o.flash > 0 ? '#ffffff' : o.b.color;
  if (AN['enemy.zombie.walk'] && AN['enemy.zombie.walk'].sheet && entSprite(o)) return;
  const oct = ((Math.round(o.face / (Math.PI / 4)) % 8) + 8) % 8,
    fa = (oct * Math.PI) / 4;
  stamp(
    bake('z' + c + r + oct + (sunk && '~' + sunk), 80, 90, 40, 70, () => {
      prismAt(-r, -r, r, r, 0, h, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
      const hx = Math.cos(fa) * 0.08,
        hy = Math.sin(fa) * 0.08;
      prismAt(
        hx - r * 0.6,
        hy - r * 0.6,
        hx + r * 0.6,
        hy + r * 0.6,
        h,
        7 * ZS,
        shade(c, 1.3),
        shade(c, 0.6),
        shade(c, 0.9)
      );
    }),
    o.x,
    o.y
  );
  if (o.st === 'wind') {
    const s = toScreen(o.x, o.y);
    ctx.fillStyle = '#e14b4b';
    ctx.fillRect(s.x - 3, s.y - h - 22, 6, 10);
  }
  if (zLift) ctx.translate(0, zLift);
}
// keep entrance: tall towers with lit braziers, a lintel over the gate, and labels
function drawTower(x, y) {
  const H = WALLH * 2.3;
  prism(x - 0.05, y - 0.05, x + 1.05, y + 1.05, H, '#9a9387', '#5e5850', '#7a7369');
  prismAt(x - 0.1, y - 0.1, x + 1.1, y + 1.1, H, 8 * ZS, '#a8a194', '#5e5850', '#7a7369');
  const c = toScreen(x + 0.5, y + 0.5),
    f = Math.floor(time * 12) % 3;
  ctx.fillStyle = '#5b4128';
  ctx.fillRect(c.x - 7, c.y - H - 14 * ZS, 14, 8);
  ctx.fillStyle = '#ff8a3d';
  ctx.fillRect(c.x - 6 + f, c.y - H - 26 * ZS - f * 2, 12, 12);
  ctx.fillStyle = '#f3c76a';
  ctx.fillRect(c.x - 3, c.y - H - 22 * ZS - f, 6, 6);
}
function drawLintel() {
  prismAt(19, 9, 21, 10, WALLH * 1.6, 10 * ZS, '#a8a194', '#5e5850', '#7a7369');
}
function drawProp(p) {
  if (!p) return;
  const x = p.x,
    y = p.y,
    c = p.d.color,
    open = invOpen && openProp === p;
  if (drawSprite('object.' + p.type, x + 0.5, y + 0.5, 0, false)) {
    /* your sprite */
  } else if (p.type === 'chest') {
    prism(x + 0.15, y + 0.25, x + 0.85, y + 0.75, 14 * ZS, shade(c, 1.2), shade(c, 0.6), shade(c, 0.8));
    prismAt(
      x + 0.12,
      y + 0.22,
      x + 0.88,
      y + 0.78,
      14 * ZS,
      open ? 2 : 6 * ZS,
      open ? '#000' : shade(c, 1.35),
      '#3d2c1b',
      '#4a3521'
    );
  } else if (p.d.shop) {
    drawTraderProp(p, c);
  } else if (p.type === 'crate') {
    prism(x + 0.18, y + 0.18, x + 0.82, y + 0.82, 22 * ZS, shade(c, 1.2), shade(c, 0.6), shade(c, 0.8));
    const a = toScreen(x + 0.82, y + 0.18),
      b = toScreen(x + 0.82, y + 0.82);
    ctx.strokeStyle = '#3d2c1b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y - 22 * ZS);
    ctx.moveTo(a.x, a.y - 22 * ZS);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.lineWidth = 1;
  } else {
    prism(x + 0.25, y + 0.25, x + 0.75, y + 0.75, 26 * ZS, shade(c, 1.3), shade(c, 0.6), shade(c, 0.8));
    prismAt(x + 0.24, y + 0.24, x + 0.76, y + 0.76, 8 * ZS, 3, '#2b2825', '#2b2825', '#2b2825');
    prismAt(x + 0.24, y + 0.24, x + 0.76, y + 0.76, 19 * ZS, 3, '#2b2825', '#2b2825', '#2b2825');
  }
  if (ctrl && nearProp(ctrl) === p && !invOpen) {
    const s = toScreen(x + 0.5, y + 0.5);
    drawUiTag(
      s.x,
      s.y - (p.d.shop ? 92 : 58) * ZS + 10,
      keyName(KB.interact) + (p.d.shop ? ': TRADE' : ': OPEN ' + p.d.name.toUpperCase()),
      { edge: UI.paper }
    );
  } else if (p.d.shop && !invOpen) {
    const s = toScreen(x + 0.5, y + 0.5);
    drawUiTag(s.x, s.y - 92 * ZS + 10, p.d.name.toUpperCase(), { accent: '#c9a24a', edge: UI.paper });
  }
}
/** Placeholder trader: a rug of goods, a pack and a standing figure (the designer's sprite replaces it). */
function drawTraderProp(p, c) {
  const x = p.x,
    y = p.y;
  prismAt(x - 0.1, y - 0.05, x + 1.1, y + 1.05, 0, 2, shade(c, 1.25), shade(c, 0.55), shade(c, 0.75));
  prism(x + 0.05, y + 0.6, x + 0.4, y + 0.95, 18 * ZS, '#8a6a3a', '#4a3521', '#5b4128');
  prismAt(x + 0.08, y + 0.08, x + 0.3, y + 0.3, 2, 9 * ZS, '#8fa3b8', '#55606e', '#6b7785');
  prismAt(x + 0.75, y + 0.1, x + 0.95, y + 0.3, 2, 7 * ZS, '#c63d3d', '#7a2424', '#9a2e2e');
  if (p.npc) return; // a person stands here already (js/32-residents.js)
  prism(x + 0.5, y + 0.45, x + 0.78, y + 0.73, 46 * ZS, shade(c, 1.4), shade(c, 0.7), shade(c, 0.95));
  const s = toScreen(x + 0.64, y + 0.59);
  ctx.fillStyle = '#d8c4a8';
  ctx.beginPath();
  ctx.arc(s.x, s.y - 54 * ZS, 7 * ZS, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(c, 0.6);
  ctx.fillRect(s.x - 9 * ZS, s.y - 60 * ZS, 18 * ZS, 4 * ZS);
}
/** Coins (a small gold stack) or an item (a little bundle in its colour) lying on the floor. */
function drawPickup(p) {
  const s = toScreen(p.x, p.y),
    lift = (p.z || 0) * Z_PX + 4 + Math.abs(Math.sin(time * 4 + p.x)) * 3;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - (p.z || 0) * Z_PX, 7, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.item) {
    const it = IT[p.item];
    ctx.fillStyle = (it && it.color) || '#cfd6de';
    ctx.fillRect(s.x - 6, s.y - lift - 10, 12, 10);
    ctx.strokeStyle = '#1c1c1e';
    ctx.strokeRect(s.x - 5.5, s.y - lift - 9.5, 11, 9);
    return;
  }
  const n = Math.min(4, 1 + Math.floor(p.coins / 4));
  for (let k = 0; k < n; k++) {
    const yy = s.y - lift - k * 2.5;
    ctx.fillStyle = '#8a6a2a';
    ctx.beginPath();
    ctx.ellipse(s.x, yy + 1, 5.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e3c26a';
    ctx.beginPath();
    ctx.ellipse(s.x, yy, 5.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
/** World marker: a charcoal tag with ivory type and a pointer, optionally with a colour strip. */
function label(wx, wy, z, text, accent = '') {
  const s = toScreen(wx, wy),
    y = s.y - z;
  drawUiTag(s.x, y - 8, text, { font: uiText(13, true), accent, edge: UI.paper, h: 24 });
  ctx.fillStyle = UI.paper;
  ctx.beginPath();
  ctx.moveTo(s.x - 7, y + 4);
  ctx.lineTo(s.x + 7, y + 4);
  ctx.lineTo(s.x, y + 13);
  ctx.fill();
}
function drawLabels() {
  if (!gate) return;
  if (gate.label) {
    if (seen[Math.floor(gate.y) * MW + Math.floor(gate.x)])
      label(gate.x, gate.y, WALLH * 2.2 + Math.sin(time * 4) * 4, gate.label);
    return;
  }
  const bob = Math.sin(time * 4) * 4;
  label(20, 10, WALLH * 2.9 + bob, 'KEEP ENTRANCE');
  if (seen[3 * MW + 19]) label(20, 3.5, 40 * ZS + bob, 'WAY DOWN');
}
// points to the keep gate from the edge of the screen when it is off-screen
function drawGatePointer() {
  if (gate) drawEdgePointer(gate.x, gate.y, gate.label || 'KEEP');
}
/** An arrow with a name and distance at the edge of the screen, while the spot itself is out of view. */
function drawEdgePointer(x, y, name) {
  if (!ctrl || state !== 'play') return;
  const s = toScreen(x, y + 0.5),
    m = 60;
  const d = Math.round(Math.hypot(x - ctrl.x, y - ctrl.y));
  if (s.x > m && s.x < VW - m && s.y > m && s.y < VH - m) return;
  const cx = VW / 2,
    cy = VH / 2,
    a = Math.atan2(s.y - cy, s.x - cx);
  const k = Math.min((VW / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
  const px = cx + Math.cos(a) * k,
    py = cy + Math.sin(a) * k;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(a);
  ctx.fillStyle = UI.paper;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-8, -14);
  ctx.lineTo(-8, 14);
  ctx.fill();
  ctx.restore();
  const text = name + ' ' + d + ' TILES';
  ctx.font = uiText(12, true);
  const half = ctx.measureText(text).width / 2 + 16; // keep the whole tag on screen
  drawUiTag(clamp(px, half, VW - half), py + 28, text);
}
function prismAt(x0, y0, x1, y1, z, h, top, left, right) {
  const ax = sxOf(x0, y0),
    ay = syOf(x0, y0) - z,
    bx = sxOf(x1, y0),
    by = syOf(x1, y0) - z,
    cx = sxOf(x1, y1),
    cy = syOf(x1, y1) - z,
    dx = sxOf(x0, y1),
    dy = syOf(x0, y1) - z;
  quad(dx, dy, cx, cy, cx, cy - h, dx, dy - h, left); // south face
  quad(bx, by, cx, cy, cx, cy - h, bx, by - h, right); // east face
  quad(ax, ay - h, bx, by - h, cx, cy - h, dx, dy - h, top);
}
const SHADES = new Map(); // shade() is called per body per frame; the strings are cached
function shade(hex, f) {
  const k = hex + f;
  let v = SHADES.get(k);
  if (v === undefined) {
    v = shadeRaw(hex, f);
    SHADES.set(k, v);
  }
  return v;
}
// Baked sprites: the iso projection is the same everywhere on screen, so a shape drawn once at the
// origin can be stamped with drawImage. Used for zombies, trees and wall tiles (the big crowds).
const BAKED = new Map();
function bake(key, w, h, ox, oy, draw) {
  let c = BAKED.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const sc = ctx,
    sx = camSX,
    sy = camSY;
  ctx = c.getContext('2d');
  camSX = VW / 2 - ox;
  camSY = VH / 2 - oy; // toScreen(0, 0) lands on (ox, oy)
  try {
    draw();
  } finally {
    ctx = sc;
    camSX = sx;
    camSY = sy;
  }
  c.ox = ox;
  c.oy = oy;
  BAKED.set(key, c);
  return c;
}
function stamp(c, wx, wy) {
  ctx.drawImage(c, Math.round(sxOf(wx, wy) - c.ox), Math.round(syOf(wx, wy) - c.oy));
}
function shadeRaw(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) * f) | 0,
    g = Math.min(255, ((n >> 8) & 255) * f) | 0,
    b = Math.min(255, (n & 255) * f) | 0;
  return `rgb(${r},${g},${b})`;
}
function drawEnt(o) {
  const col = o.team === 'party' ? o.c.color : o.b.color,
    r = o.r,
    baseH = (o.team === 'party' ? 30 : o.type === 'brute' ? 34 : 24) * ZS,
    h = baseH; // crouching and sliding lower the body in js/24-characters.js
  const flash = o.flash > 0 || o.hurtT > 0;
  const gZ = groundZ(o);
  const sunk = sinkPx(o, h); // wading: the body is drawn this much lower and hidden below the surface
  if (sunk) drawWaterRings(o);
  // shadow (stays anchored on the supporting floor/terrace/bridge while jumping/bobbing); none on water
  else
    poly(
      [
        toScreenZ(o.x - r, o.y - r, gZ),
        toScreenZ(o.x + r, o.y - r, gZ),
        toScreenZ(o.x + r, o.y + r, gZ),
        toScreenZ(o.x - r, o.y + r, gZ),
      ],
      'rgba(0,0,0,.45)'
    );
  if (o.sliding) {
    const ss = toScreenZ(o.x, o.y, gZ);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(ss.x - 14, ss.y - 2, 28, 4);
  }
  const c = flash ? '#ffffff' : col;
  // walk bob + vertical Z elevation/jump height (1.0 world Z = Z_PX = 44 px, 0.5 step = 22 px)
  const bob = bobOf(o) + (o.z || 0) * Z_PX - sunk;
  if (bob) ctx.translate(0, -bob);
  if (sunk) waterY = toScreen(o.x, o.y).y - sunk + bobOf(o);
  clipToWater(o, h);
  const spr = entSprite(o); // your sprite sheet, if this action has one
  unclipWater();
  if (!spr) {
    if (o.team === 'party') Dolls.prepare(o);
    drawWeapon(o, h, 'back'); // anything held behind the body is drawn first, so the body hides it
    if (o.team === 'party') {
      clipToWater(o, h);
      Dolls.body(o, h);
      unclipWater();
    } else
      prismAt(
        o.x - r * 0.8,
        o.y - r * 0.8,
        o.x + r * 0.8,
        o.y + r * 0.8,
        sunk,
        h - sunk,
        shade(c, 1.15),
        shade(c, 0.6),
        shade(c, 0.8)
      );
  }
  if (!spr && o.team !== 'party') {
    if (o.type.startsWith('skeleton')) {
      prismAt(
        o.x - r * 0.45,
        o.y - r * 0.45,
        o.x + r * 0.45,
        o.y + r * 0.45,
        h,
        9 * ZS,
        '#f0ead8',
        '#8c8578',
        '#b8b0a0'
      );
      if (o.type === 'skeleton_mage')
        prismAt(
          o.x - r * 0.3,
          o.y - r * 0.3,
          o.x + r * 0.3,
          o.y + r * 0.3,
          h + 9 * ZS,
          8 * ZS,
          ELCOL[o.b.bolt] || '#e9e4d4',
          '#3a3631',
          '#5e5850'
        );
    }
  }
  // weapon, animated through wind-up, strike and recovery
  if (!spr) drawWeapon(o, h, 'front');
  if (bob) ctx.translate(0, bob);
  waterY = null;
  const s = toScreenZ(o.x, o.y, o.z); // feet, at the entity's own height
  // labels: enemy wind-up direction, guard direction, stun
  ctx.textAlign = 'center';
  ctx.font = uiText(15, true);
  const ty = s.y - h - (o.team === 'party' ? 16 : 8) - bobOf(o) + sunk; // labels follow the bobbing head
  if (o.st === 'wind' && o.team === 'enemy') {
    const k = 1 - Math.max(0, o.t) / (o.special ? o.windT : o.b.windup);
    if (o.tele) groundRing(o.tele.x, o.tele.y, o.z, o.tele.r, '#e14b4b', k);
    // how far the wind-up has got, under the direction
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 12, ty + 7, 24, 4);
    ctx.fillStyle = '#f0ede4';
    ctx.fillRect(s.x - 11, ty + 8, 22 * clamp(k, 0, 1), 2);
  }
  if (o.st === 'wind' && (!o.b.ranged || (o.special && !o.tele))) {
    ctx.fillStyle = '#e14b4b';
    ctx.fillRect(s.x - 11, ty - 15, 22, 20);
    ctx.fillStyle = '#000';
    ctx.fillText(DIRSYM[o.dir], s.x, ty);
  } else if (o.st === 'wind') {
    ctx.fillStyle = '#e14b4b';
    ctx.fillText('!', s.x, ty);
  }
  if (o.blocking) {
    ctx.fillStyle = '#9fb0c8';
    ctx.fillText('[' + DIRSYM[o.blockDir] + ']', s.x + 24, ty + 4);
  }
  if (o.stunT > 0 || o.st === 'stun') {
    ctx.fillStyle = UI.paper;
    ctx.font = uiText(11, true);
    ctx.fillText('STUN', s.x, ty - 14);
  }
  // hp tick for enemies
  if (o.team === 'enemy' && o.hp < o.maxhp) {
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 15, s.y + 6, 30, 5);
    ctx.fillStyle = '#c63d3d';
    ctx.fillRect(s.x - 15, s.y + 6, 30 * Math.max(0, o.hp / o.maxhp), 5);
  }
  // stamina tick for enemies that have blocked (empty = the next block breaks their guard)
  if (o.team === 'enemy' && o.maxSta > 0 && o.sta < o.maxSta) {
    const y = s.y + (o.hp < o.maxhp ? 12 : 6);
    ctx.fillStyle = '#000';
    ctx.fillRect(s.x - 15, y, 30, 3);
    ctx.fillStyle = '#cac09f'; // same colour as the party stamina meter
    ctx.fillRect(s.x - 15, y, 30 * Math.max(0, o.sta / o.maxSta), 3);
  }
  if (o === ctrl) {
    const f1 = toScreenZ(o.x + Math.cos(o.face) * (r + 0.55), o.y + Math.sin(o.face) * (r + 0.55), gZ),
      f2 = toScreenZ(o.x + Math.cos(o.face + 0.35) * (r + 0.25), o.y + Math.sin(o.face + 0.35) * (r + 0.25), gZ),
      f3 = toScreenZ(o.x + Math.cos(o.face - 0.35) * (r + 0.25), o.y + Math.sin(o.face - 0.35) * (r + 0.25), gZ);
    poly([f1, f2, f3], UI.paper);
  }
  if (o === ctrl) {
    ctx.strokeStyle = UI.paper;
    ctx.lineWidth = 2;
    poly(
      [
        toScreenZ(o.x - r - 0.15, o.y - r - 0.15, gZ),
        toScreenZ(o.x + r + 0.15, o.y - r - 0.15, gZ),
        toScreenZ(o.x + r + 0.15, o.y + r + 0.15, gZ),
        toScreenZ(o.x - r - 0.15, o.y + r + 0.15, gZ),
      ],
      null,
      UI.paper
    );
    ctx.lineWidth = 1;
  }
}

function drawClericalOverlay() {
  if (!ctrl || state !== 'play' || !ctrl.c.clerical) return;
  // Simple Heal hover highlight & 2-tile range ring + active heal beam
  if (isClericSimpleHeal(ctrl)) {
    const sp = SP.simple_heal || { maxRange: 2 };
    const maxD = sp.maxRange || 2;
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pts.push(toScreenZ(ctrl.x + Math.cos(a) * maxD, ctrl.y + Math.sin(a) * maxD, groundZ(ctrl)));
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(126,224,126,0.35)';
    ctx.lineWidth = 1.5;
    poly(pts, null, 'rgba(126,224,126,0.35)');
    if (healHoverTarget) {
      const inRange = dist(ctrl, healHoverTarget) <= maxD;
      const hs = toScreenZ(healHoverTarget.x, healHoverTarget.y, healHoverTarget.z || 0);
      const col = inRange ? '#7ee07e' : '#c63d3d';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.strokeRect(hs.x - 22, hs.y - 54 * ZS, 44, 56 * ZS);
      drawUiTag(hs.x, hs.y - 54 * ZS - 10, inRange ? (healBeam ? 'HEALING +2/S' : 'HOLD LMB: HEAL') : 'OUT OF RANGE', {
        font: uiText(10, true),
        color: col,
        h: 16,
      });
    }
    if (healBeam) {
      const a = toScreenZ(healBeam.from.x, healBeam.from.y, healBeam.from.z || 0);
      const b = toScreenZ(healBeam.to.x, healBeam.to.y, healBeam.to.z || 0);
      ctx.strokeStyle = '#7ee07e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Fatigue Sapping AoE around secondary cursor (auxCursor)
  if (isClericFatigueSapping(ctrl)) {
    const sp = SP.fatigue_sapping || { maxRange: 5, radius: 2.8 };
    const maxD = sp.maxRange || 5;
    const rad = sp.radius || 2.8;
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(toScreenZ(ctrl.x + Math.cos(a) * maxD, ctrl.y + Math.sin(a) * maxD, groundZ(ctrl)));
    }
    ctx.save();
    poly(pts, null, 'rgba(240,237,228,0.3)');
    if (fatigueZone) {
      const aoePts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        aoePts.push(
          toScreenZ(
            fatigueZone.x + Math.cos(a) * rad,
            fatigueZone.y + Math.sin(a) * rad,
            surfaceZAt(fatigueZone.x, fatigueZone.y)
          )
        );
      }
      const col = fatigueZone.inRange ? (fatigueZone.active ? UI.paper : '#7ee07e') : '#c63d3d';
      ctx.lineWidth = fatigueZone.active ? 3 : 2;
      poly(aoePts, fatigueZone.active ? 'rgba(240,237,228,0.14)' : 'rgba(126,224,126,0.08)', col);
      ctx.lineWidth = 1;
      const cs = toScreenZ(fatigueZone.x, fatigueZone.y, surfaceZAt(fatigueZone.x, fatigueZone.y));
      drawUiTag(
        cs.x,
        cs.y - 26,
        fatigueZone.inRange
          ? fatigueZone.active
            ? 'FATIGUE AOE +5 STA/S'
            : 'HOLD LMB/E: AOE +STA'
          : 'CURSOR OUT OF RANGE',
        { font: uiText(10, true), color: col, h: 16 }
      );
    }
    if (fatigueBeam) {
      const a = toScreenZ(fatigueBeam.from.x, fatigueBeam.from.y, fatigueBeam.from.z || 0);
      const b = toScreenZ(fatigueBeam.to.x, fatigueBeam.to.y, surfaceZAt(fatigueBeam.to.x, fatigueBeam.to.y));
      ctx.strokeStyle = UI.paper;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 20 * ZS);
      ctx.lineTo(b.x, b.y - 8);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Healing Prayer: 2.5-tile AoE ring + progress bar while holding E
  if (isClericPrayer(ctrl) && ctrl.prayerT > 0) {
    const sp = SP.healing_prayer || { holdTime: 3.5, radius: 2.5 };
    const holdTime = sp.holdTime || 3.5;
    const rad = sp.radius || 2.5;
    const frac = clamp(ctrl.prayerT / holdTime, 0, 1);
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(toScreenZ(ctrl.x + Math.cos(a) * rad, ctrl.y + Math.sin(a) * rad, groundZ(ctrl)));
    }
    ctx.save();
    poly(pts, 'rgba(126,224,126,0.12)', '#7ee07e');
    const s = toScreenZ(ctrl.x, ctrl.y, groundZ(ctrl));
    const bw = 112,
      bh = 16,
      bx = s.x - bw / 2,
      by = s.y - 68 * ZS;
    drawSlate(bx - 1, by - 1, bw + 2, bh + 2, UI.paper);
    ctx.fillStyle = '#7ee07e';
    ctx.fillRect(bx, by, Math.round(bw * frac), bh);
    ctx.fillStyle = '#e9e4d4';
    ctx.font = uiText(10, true);
    ctx.textAlign = 'center';
    ctx.fillText('PRAYER ' + ctrl.prayerT.toFixed(1) + '/' + holdTime.toFixed(1) + 'S', s.x, by - 5);
    ctx.restore();
  }
}

function drawAuxCursor() {
  if (!auxCursor.active || state !== 'play') return;
  const s = toScreenZ(auxCursor.x, auxCursor.y, elevAt(Math.floor(auxCursor.x), Math.floor(auxCursor.y)));
  const col = book ? UI.paper : '#7ee07e';
  ctx.save();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 4;
  ctx.strokeRect(s.x - 14, s.y - 14, 28, 28);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.strokeRect(s.x - 14, s.y - 14, 28, 28);
  ctx.fillStyle = col;
  ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
  drawUiTag(s.x, s.y + 27, book ? 'GLYPH CURSOR' : 'AOE CURSOR', { font: uiText(10, true), color: col, h: 16 });
  ctx.restore();
}

// Rough-UI 3D elevation-aware aim indicator for bow, musket and aimed spells: a pixelated line from the launch
// height to the aim point (PROJECTILE_TARGET_Z_OFFSET above the floor under the cursor), a vertical drop line and a
// diamond marker on that floor tile, so the player sees both the tile and the height the shot will hit.
function drawElevationAim(m) {
  if (!m || m.hp <= 0) return;
  const shape = weapon(m).shape;
  const bow = shape === 'bow' && m.bowDrawing && m.bowDraw !== null;
  const musket = shape === 'musket' && m.aimTime !== null;
  const sp0 = SP[curSpell()];
  const spell = aiming && canAimSpell(m) && sp0 && !sp0.manaPerTile && (!sp0.form || PROJECTILE_FORMS[sp0.form]);
  if (!bow && !musket && !spell) return;
  const c = cursorWorld();
  const aim = aimProjectile3D(m, c.x, c.y, 1, { floorZ: c.z });
  const col = bow
    ? bowDrawMetrics(m.bowDraw).phase === 'sweet'
      ? '#7ee07e'
      : UI.paper
    : musket
      ? UI.paper
      : ELCOL[spellEl(curSpell())] || '#ff8a3d';
  const a = toScreenZ(m.x, m.y, aim.z0);
  const b = toScreenZ(c.x, c.y, aim.targetZ);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.floor(len / 6));
  ctx.save();
  // dashed pixel line along the true 3D path (sampled so a clearance arc shows)
  for (let i = 0; i < n; i += 2) {
    const f0 = i / n,
      f1 = Math.min(1, (i + 1) / n);
    const zA = aim.z0 + (aim.targetZ - aim.z0) * f0 + aim.arc * 4 * f0 * (1 - f0);
    const zB = aim.z0 + (aim.targetZ - aim.z0) * f1 + aim.arc * 4 * f1 * (1 - f1);
    const p0 = toScreenZ(m.x + (c.x - m.x) * f0, m.y + (c.y - m.y) * f0, zA);
    const p1 = toScreenZ(m.x + (c.x - m.x) * f1, m.y + (c.y - m.y) * f1, zB);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // drop line from aim height down to the target floor + diamond on the floor tile
  const g = toScreenZ(c.x, c.y, aim.floorZ);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(g.x, g.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const d = 7;
  ctx.beginPath();
  ctx.moveTo(g.x, g.y - d / 2);
  ctx.lineTo(g.x + d, g.y);
  ctx.lineTo(g.x, g.y + d / 2);
  ctx.lineTo(g.x - d, g.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.stroke();
  // aim point marker at target height
  ctx.fillStyle = '#000';
  ctx.fillRect(b.x - 4, b.y - 4, 8, 8);
  ctx.fillStyle = col;
  ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
  if (Math.abs(aim.floorZ - (m.z || 0)) > 0.05) {
    const dz = aim.floorZ - (m.z || 0);
    ctx.font = uiText(11, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    ctx.fillText((dz > 0 ? '+' : '') + dz.toFixed(1) + ' Z', g.x + 1, g.y + 17);
    ctx.fillStyle = col;
    ctx.fillText((dz > 0 ? '+' : '') + dz.toFixed(1) + ' Z', g.x, g.y + 16);
  }
  ctx.restore();
}
