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
const BLOCK_MAX = 600; // pictures kept, about 40 kB each
const blocks = new Map(),
  blockParts = new WeakMap(); // a number for each texture that is part of a raisedBlock key
let blockPartN = 0;
/** As bake(), for shapes with many variants: the oldest pictures go once there are BLOCK_MAX. */
function bakeBlock(key, w, h, ox, oy, draw) {
  let c = blocks.get(key);
  if (c) return c;
  if (blocks.size >= BLOCK_MAX) blocks.delete(blocks.keys().next().value);
  c = bake('block', w, h, ox, oy, draw);
  BAKED.delete('block');
  blocks.set(key, c);
  return c;
}
/** prismAt() from a picture: one stamp instead of three fills, which cost a graphics chip far more. */
function stampPrism(x0, y0, x1, y1, z, h, top, left, right) {
  const w = x1 - x0,
    d = y1 - y0,
    c = bakeBlock(
      w.toFixed(3) + ',' + d.toFixed(3) + ',' + h.toFixed(2) + top + left + right,
      Math.ceil((w + d) * HW) + 4,
      Math.ceil((w + d) * HH + h) + 4,
      Math.ceil(d * HW) + 2,
      Math.ceil(h) + 2,
      () => prismAt(0, 0, w, d, 0, h, top, left, right)
    );
  ctx.drawImage(c, Math.round(sxOf(x0, y0)) - c.ox, Math.round(syOf(x0, y0) - z) - c.oy);
}
/**
 * A tile of raised ground `high` px up, painted once for all tiles that look alike: sides, top, a stone rim, its
 * texture and the shade in its corner and down its sides. One picture a frame in place of six drawings.
 */
function raisedBlock(high, top, left, right, rim, tex, corner, shaded) {
  const id = c => {
      if (!c) return 0;
      if (!blockParts.has(c)) blockParts.set(c, ++blockPartN);
      return blockParts.get(c);
    },
    key = 'raised' + high + top + left + right + (rim ? 1 : 0) + (shaded ? 1 : 0) + ',' + id(tex) + ',' + id(corner),
    up = Math.ceil(high) + 2;
  return bakeBlock(key, 2 * HW + 4, 2 * HH + up + 2, HW + 2, up, () => {
    prismAt(0, 0, 1, 1, 0, high, top, left, right);
    if (rim && high >= Z_PX / 2) prismAt(0.02, 0.02, 0.98, 0.98, Math.max(0, high - 4), 4, top, '#635d54', '#746e64');
    if (tex) stampFloor(tex, sxOf(0, 0), syOf(0, 0) - high);
    if (corner) stampFloor(corner, sxOf(0, 0), syOf(0, 0) - high);
    if (shaded) shadeBlock(0, 0, 0, high);
  });
}
/** The boards of a boardwalk tile: three across its run, each a little lighter or darker, with dark gaps. */
function drawBoards(dk, topZ, c) {
  const y = dk.boards === 'y',
    at = (a, b) => [sxOf(dk.x + (y ? b : a), dk.y + (y ? a : b)), syOf(dk.x + (y ? b : a), dk.y + (y ? a : b)) - topZ];
  for (let k = 0; k < 3; k++) {
    const n = (dk.y * 7 + dk.x * 13 + k * 5 + (y ? dk.x >> 1 : dk.y >> 1)) % 4,
      [ax, ay] = at(k / 3, 0),
      [bx, by] = at((k + 1) / 3, 0),
      [cx, cy] = at((k + 1) / 3, 1),
      [ex, ey] = at(k / 3, 1);
    if (n) quad(ax, ay, bx, by, cx, cy, ex, ey, shade(c, [1, 1.08, 1.2, 1.26][n]));
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ex, ey);
    ctx.strokeStyle = shade(c, 0.62);
    ctx.stroke();
  }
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
  o.unbuild = null;
  o.ghost = undefined; // Only previews carry a placement result (null or an error message).
  o.proj = null;
  o.held = null;
  o.pick = null;
  o.lintel = false;
  o.hide = null;
  o.cliff = 0;
  o.bridge = null;
  o.brail = false; // the deck's south or east rail, drawn as its own item so it can cover feet behind it
  o.darch = null;
  o.pbox = null;
  o.pinst = null;
  o.islandResource = null;
  o.ship = null;
  o.post = null;
  o.dress = null;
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
  if (typeof waveMapTileColor === 'function') {
    const custom = waveMapTileColor(t, x, y);
    if (custom) return custom;
  }
  const b = BIOME_PALETTE[biomeNameAt(x, y)] || BIOME_PALETTE.forest;
  // one flat colour to a kind of ground: the Wang textures (js/47-textures.js) give it its variation
  if (t === 0 || t === 10 || t === 12 || t >= T_BUILT) return b.floor[0];
  if (t === 9) return b.road[0];
  if (dungeonPal && isDungeonUnderground() && (t === 3 || t === 5 || t === 1)) {
    const pal = dungeonPaletteAt(x, y);
    if (t === 1) return pal.wallTop;
    // cold bone-limestone trim: stair treads and the lip of raised dais / pit edges read clearly
    if (dungeonStairs && dungeonStairs.has(y * MW + x)) return DUNGEON_BONE.mid;
    return pal.floor[0];
  }
  const col = FLOORC[t] || FLOORC[3];
  return col[0];
}
const floorBuckets = {},
  floorSpecial = [];
const floorBucket = (col, v) => {
  const k = col + Math.round(v * FOG_STEPS);
  return floorBuckets[k] || (floorBuckets[k] = []);
};
// ---------- fog of war shading ----------
// Every tile outside vision is dimmed to one level (fogDim). A tile fades between dim and lit over time, so the edge
// glides as you turn and a fast sweep never fully lights what it passes over. On screen the edge is also soft in space:
// each tile is averaged with its neighbours (fogSoft), and floor tiles on the edge are drawn in four small diamonds
// that shade evenly into the next tile (lightFloor). Things standing on a tile take its value in FOG_STEPS steps.
const FOG_STEPS = 9, // one digit: floorBucket keys end in the step
  FOG_IN = 0.35, // seconds for a tile to light up
  FOG_OUT = 0.6; // ...and to go dark again
let fogSoft = new Float32Array(0); // visFade averaged over each tile's neighbourhood, for drawing only
const torchFloor = [],
  fireFloor = [], // floor lit by fire at night
  texFloor = []; // textures to stamp over the floor in vision: canvas, sx, sy, visibility
const fogAround = new Float32Array(9); // fogSoft of a tile and its neighbours, reused by lightFloor
let fogDim = 0.26,
  fogT = 0;
const fogA = v => fogDim + (1 - fogDim) * v;
/** Stepped visibility at a tile for drawing (matches floor tiles in render). */
function fogVisTile(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return 0;
  const i = ty * MW + tx;
  if (!seen[i]) return 0;
  return Math.round(fogSoft[i] * FOG_STEPS) / FOG_STEPS;
}
/** Max fog visibility over the tiles under a world rectangle. */
function fogVisRect(x0, y0, x1, y1) {
  let lit = 0;
  const tx0 = Math.max(0, Math.floor(x0)),
    ty0 = Math.max(0, Math.floor(y0)),
    tx1 = Math.min(MW - 1, Math.ceil(x1) - 1),
    ty1 = Math.min(MH - 1, Math.ceil(y1) - 1);
  for (let ty = ty0; ty <= ty1; ty++)
    for (let tx = tx0; tx <= tx1; tx++) {
      const v = fogVisTile(tx, ty);
      if (v > lit) lit = v;
    }
  return lit;
}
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
/**
 * Average each tile's visFade with the eight around it (itself 4, sides 2, corners 1), so the edge of vision is a ramp
 * about two tiles wide centred where the hard edge was. Unexplored neighbours are left out: they are black anyway, and
 * counting them would darken the walls and corridors of a place just entered.
 */
function softenFog(x0, x1, y0, y1) {
  if (fogSoft.length !== vis.length) fogSoft = new Float32Array(vis.length);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      let sum = 0,
        weight = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= MH) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= MW) continue;
          const j = ny * MW + nx;
          if (!seen[j]) continue;
          const w = (dx ? 1 : 2) * (dy ? 1 : 2);
          sum += visFade[j] * w;
          weight += w;
        }
      }
      fogSoft[y * MW + x] = weight ? sum / weight : 0;
    }
}
/**
 * Queue the lit floor of tile (x, y), top corner at sx, sy. An even tile is one diamond. On the edge of vision it is
 * split in four, each part taking the value between this tile's centre and its neighbours' centres.
 */
function lightFloor(col, x, y, sx, sy) {
  const i = y * MW + x,
    v = fogSoft[i];
  let even = true;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy;
    for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx,
        j = ny * MW + nx,
        n = nx >= 0 && ny >= 0 && nx < MW && ny < MH ? (seen[j] ? fogSoft[j] : 0) : v;
      fogAround[(dy + 1) * 3 + dx + 1] = n;
      if (Math.abs(n - v) > 0.5 / FOG_STEPS) even = false;
    }
  }
  if (even) {
    if (v * FOG_STEPS >= 0.5) floorBucket(col, v).push(sx, sy, 1);
    return;
  }
  // quarters: each sits a quarter of the way from this tile's centre to the centres on its two sides
  for (let b = 0; b < 2; b++)
    for (let a = 0; a < 2; a++) {
      const nx = a ? 5 : 3,
        ny = b ? 7 : 1,
        s = (v * 9 + (fogAround[nx] + fogAround[ny]) * 3 + fogAround[ny + (a ? 1 : -1)]) / 16;
      if (s * FOG_STEPS >= 0.5) floorBucket(col, s).push(sx + ((a - b) * HW) / 2, sy + ((a + b) * HH) / 2, 0.5);
    }
}
/** Is the floor tile inside the light circle of someone holding a torch? */
function inTorchLight(x, y) {
  for (const m of party) {
    if (m.hp <= 0 || light(m) <= 0 || orbOf(m) === 'white') continue;
    const r = visionRange(m).near,
      dx = x - Math.floor(m.x),
      dy = y - Math.floor(m.y);
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}
/** Tint the floor diamonds listed as screen points (top corners). */
function glowFloor(list, color, alpha) {
  if (!list.length) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let j = 0; j < list.length; j += 2) {
    const x = list[j],
      y = list[j + 1];
    ctx.moveTo(x, y);
    ctx.lineTo(x + HW, y + HH);
    ctx.lineTo(x, y + 2 * HH);
    ctx.lineTo(x - HW, y + HH);
  }
  ctx.fill();
}
let worldOnly = false; // render() stops short of the HUD (the picture that zooms into the local map)
function render() {
  if (devView && !devLooking) return devLook(render);
  isleSpent = 0;
  if (dialogue && dialogue.kind === 'manage') {
    ctx = worldCtx;
    beginUi();
    if (drawManage()) return;
  }
  // the world map covers the whole screen, so nothing under it needs drawing
  if (dialogue && dialogue.kind === 'map') {
    ctx = worldCtx;
    beginUi();
    drawWorldMap();
    if (typeof drawOriginLine === 'function') drawOriginLine();
    return;
  }
  ctx = worldCtx;
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(0, 0, VW + 2, VH + 2);
  if (!party || (!party.length && !lastFallHere())) {
    beginUi();
    hud();
    return;
  }
  syncCamera();
  beginWorld();
  lastOcclusion.prefabs.clear();
  lastOcclusion.bridges.clear();
  lastOcclusion.cliffs.clear();
  const cz = typeof cutsceneZoom === 'function' ? cutsceneZoom() : 1;
  const zInv = cz < 1 ? 1 / cz : 1;
  const padX = VW * (zInv - 1) * 0.5,
    padY = VH * (zInv - 1) * 0.5;
  const R = Math.ceil((Math.max(VW, VH) * zInv) / HH / 2) + 2;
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
  softenFog(x0, x1, y0, y1);
  torchFloor.length = 0;
  fireFloor.length = 0;
  texFloor.length = 0;
  floorSpecial.length = 0;
  tickFloraWind();
  drawGround(); // everything outside vision, from the cache; tiles in vision go on top
  startLitGround();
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
      if (sx < -side - padX || sx > VW + side + padX || sy < -2 * HH - 4 - padY || sy > VH + below + padY) continue;
      const v = Math.round(fogSoft[i] * FOG_STEPS) / FOG_STEPS;
      if (v > 0 && nfVis > 0.05 && !solid && !(elev && elev[i] > 0)) {
        if (fireGlow.has(i)) fireFloor.push(sx, sy);
        else if (inTorchLight(x, y)) torchFloor.push(sx, sy);
      }
      const ez = elev ? elev[i] : 0;
      if (ez > 0 && t === 9 && !flora[i] && flatWalk(x, y)) {
        const tex = v > 0 && !litFloor(x, y, ez) && floorTex(t, x, y);
        if (tex) texFloor.push(tex, sx, sy - ez * Z_PX, v);
        continue;
      }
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
        const under = underProp(x, y),
          lit = (under || t === 2) && litFloor(x, y, 0);
        if (under && !lit) lightFloor(under, x, y, sx, sy);
        if (t === 2) {
          if (!lit) lightFloor(tileColorFor(0, x, y), x, y, sx, sy);
          if (v > 0 && !lit) {
            const tex = floorTex(t, x, y);
            if (tex) texFloor.push(tex, sx, sy, v);
          }
          if (kind) queueFlora(x, y, i, t, 0, v);
        }
        continue;
      }
      const lit = litFloor(x, y, 0);
      if (!lit) lightFloor(tileColorFor(t, x, y), x, y, sx, sy);
      if (v > 0 && !lit) {
        const tex = floorTex(t, x, y),
          corner = cornerAt(x, y);
        if (tex) texFloor.push(tex, sx, sy, v);
        if (corner) texFloor.push(corner, sx, sy, v);
      }
      if (t === 0 && flora[i]) queueFlora(x, y, i, t, 0, v);
      if (t === 15 || t === 4 || t === 5) floorSpecial.push(t, x, y, v);
      if (t === 10 || t === 12 || t === 13) {
        const o = dpush(x + y + 1);
        o.deco = t;
        o.x = x;
        o.y = y;
      }
    }
  drawLitGround(); // whatever is in full light, from the cache too; the soft edge of vision goes on top
  for (const k in floorBuckets) {
    const B = floorBuckets[k];
    if (!B.length) continue;
    ctx.globalAlpha = (k.charCodeAt(k.length - 1) - 48) / FOG_STEPS;
    ctx.fillStyle = k.slice(0, -1);
    ctx.beginPath();
    for (let j = 0; j < B.length; j += 3) {
      const x = B[j],
        y = B[j + 1],
        w = HW * B[j + 2],
        h = HH * B[j + 2];
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + 2 * h);
      ctx.lineTo(x - w, y + h);
      ctx.closePath();
    }
    ctx.fill();
  }
  for (let j = 0; j < texFloor.length; j += 4) {
    ctx.globalAlpha = texFloor[j + 3];
    stampFloor(texFloor[j], texFloor[j + 1], texFloor[j + 2]);
  }
  // warm torchlight and firelight on the floor at night
  if (!softLight()) {
    glowFloor(torchFloor, '#ff9c40', 0.16 * nfVis);
    glowFloor(fireFloor, '#ff7a26', 0.24 * nfVis);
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
  drawPuddles(x0, x1, y0, y1);
  drawShipShadows();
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
  if (typeof drawPowderTrail === 'function') drawPowderTrail();
  drawDelveGround();
  drawVoid();
  drawGlyphGround();
  drawDivineGround();
  for (const m of party) dpush(m.x + m.y + (m.z || 0) * 0.35).ent = m;
  if (story) {
    queueResidents();
    queueSearch();
  }
  const onScreen = (x, y, m) => {
    const sx = sxOf(x, y),
      sy = syOf(x, y);
    return sx > -m && sx < VW + m && sy > -m && sy < VH + m * 2;
  };
  for (const e of ents)
    if (e.drop) {
      if (!overShip(e) && dropSeen(e)) dpush(e.x + e.y + 0.1).ent = e;
    } else if (vis[Math.floor(e.y) * MW + Math.floor(e.x)] && onScreen(e.x, e.y, 60))
      dpush(e.x + e.y + (e.z || 0) * 0.35).ent = e;
  // Sparse upper bridge / overpass decks
  if (decks && decks.size) {
    for (const dk of decks.values()) {
      if (dk.x < x0 || dk.x > x1 || dk.y < y0 || dk.y > y1) continue;
      if (!seen[dk.y * MW + dk.x]) continue;
      const o = dpush(deckKey(dk));
      o.bridge = dk;
      o.v = fogSoft[dk.y * MW + dk.x];
      if (dk.rail === '') continue;
      if (dk.rope || (dk.rail === 'y' ? !deckAt(dk.x + 1, dk.y) : !deckAt(dk.x, dk.y + 1))) {
        const r = dpush(deckRailKey(dk));
        r.bridge = dk;
        r.brail = true;
        r.v = o.v;
      }
    }
  }
  for (const post of ropePosts) {
    const i = post.dk.y * MW + post.dk.x;
    if (!seen[i] || !onScreen(post.x, post.y, 120)) continue;
    const o = dpush(Math.floor(post.x) + Math.floor(post.y) + 2 + post.dk.z * 0.35);
    o.post = post;
    o.v = fogSoft[i];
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
      const P = DUNGEON_PROPS[da.kind];
      if (P) {
        const top = z + (P.tall || (P.solid ? 1 : 0.2));
        depthVol(da.x + 0.08, da.y + 0.1, da.x + P.w - 0.08, da.y + P.d - 0.1, z, top, dk);
      } else if (da.kind === 'pillar') depthVol(da.x + 0.14, da.y + 0.14, da.x + 0.86, da.y + 0.86, z, z + da.h, dk);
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
      o.v = fogSoft[idx];
    }
  }
  // Voxel-prism buildings & props
  if (worldPrefabs && worldPrefabs.length) {
    for (let pi = 0; pi < worldPrefabs.length; pi++) {
      const inst = worldPrefabs[pi];
      if (inst.x + inst.w < x0 || inst.x > x1 || inst.y + inst.d < y0 || inst.y > y1) continue;
      let anySeen = false;
      outer: for (let ty = Math.max(0, Math.floor(inst.y)); ty <= Math.min(MH - 1, Math.floor(inst.y + inst.d)); ty++)
        for (let tx = Math.max(0, Math.floor(inst.x)); tx <= Math.min(MW - 1, Math.floor(inst.x + inst.w)); tx++)
          if (seen[ty * MW + tx]) {
            anySeen = true;
            break outer;
          }
      if (!anySeen) continue;
      const occ = checkPrefabTranslucency(inst);
      lastOcclusion.prefabs.set(inst.id + '@' + inst.x + ',' + inst.y, occ);
      for (const bx of inst.boxes) {
        if (flatBox(bx) || (inst.z <= 0 && !bx.tex)) {
          const key = prefabBoxKey(bx),
            o = dpush(key);
          if (!flatBox(bx)) depthVol(bx.x0, bx.y0, bx.x1, bx.y1, bx.z0, bx.z1, key);
          o.pbox = bx;
          o.pinst = inst;
          o.v = fogVisRect(bx.x0, bx.y0, bx.x1, bx.y1);
          continue;
        }
        for (const p of boxOnTiles(bx)) {
          const key = pieceKey(p),
            o = dpush(key);
          depthVol(p.x0, p.y0, p.x1, p.y1, p.z0, p.z1, key);
          o.pbox = p;
          o.pinst = inst;
          o.v = fogVisTile(p.tx, p.ty);
        }
      }
    }
  }
  queueStructures(x0, x1, y0, y1);
  for (const f of forts)
    if (seen[Math.floor(f.y) * MW + Math.floor(f.x)] && onScreen(f.x, f.y, 90)) dpush(f.x + f.y + 0.3).fort = f;
  if (buildOn && state === 'play') {
    const removing = buildLine && buildLine.remove;
    if (removing) for (const t of plannedTiles()) dpush(t.x + t.y + 1.31).unbuild = t;
    else
      for (const g of plannedForts().forts) {
        const o = dpush(g.x + g.y + 0.31);
        o.fort = g;
        o.ghost = g.why;
      }
  }
  for (const p of projs)
    if (p.team === 'party' || vis[Math.floor(p.y) * MW + Math.floor(p.x)]) dpush(p.x + p.y).proj = p;
  FLOOR_VIEW.near = pickups.length && ctrl && ctrl.hp > 0 ? (invOpen ? floorItemAtMouse() : nearFloorItem(ctrl)) : null;
  for (const p of pickups)
    if (vis[Math.floor(p.y) * MW + Math.floor(p.x)] && onScreen(p.x, p.y, 60)) dpush(p.x + p.y + p.z * 0.35).pick = p;
  queueIslandResources();
  queueHeld();
  for (const s of airships) if (!s.z) dpush(s.x + s.y).ship = s;
  if (gate && !story && seen[9 * MW + 19]) dpush(19 + 9 + 1.05).lintel = true;
  for (const o of draws)
    if (o.ent) o.ent.drop || resolveEntDepth(o, o.ent);
    else if (o.pick) resolveEntDepth(o, o.pick, 0.15, 0.2);
  draws.sort((a, b) => a.d - b.d);
  joinStrips();
  const pd = ctrl.x + ctrl.y,
    ps = toScreen(ctrl.x, ctrl.y);
  for (const o of draws) {
    if (o.islandResource) {
      drawIslandResource(o.islandResource);
      continue;
    }
    if (o.cliff) {
      const tidx = o.y * MW + o.x;
      const mt = map[tidx];
      const isStone = mt === 3 || mt === 5 || mt === 1 || (isDungeonUnderground() && mt !== 11);
      const bPal = BIOME_PALETTE[biomeNameAt(o.x, o.y)] || BIOME_PALETTE.forest;
      const occ = checkCliffTranslucency(o.x, o.y, o.cliff);
      if (occ) lastOcclusion.cliffs.set(o.x + ',' + o.y, true);
      ctx.globalAlpha = occ ? 0.32 : fogA(o.v);
      const st = dungeonStairs && dungeonStairs.get(tidx);
      const dPal = dungeonPal && isDungeonUnderground() && isStone ? dungeonPaletteAt(o.x, o.y) : null;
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
      } else if (mt === 9 && islandLooks()) {
        drawIslandWalk(o.x, o.y, o.cliff, floorTex(mt, o.x, o.y));
      } else {
        if (dPal) {
          stonePrism(o.x, o.y, 0, 0, 1, 1, 0, o.cliff * Z_PX, dPal.wallR, tileColorFor(mt, o.x, o.y));
          // Subtle flat-shaded stone masonry cornice trim on elevated dungeon tiers
          if (mt !== 1 && o.cliff >= 0.5)
            prismAt(
              o.x + 0.02,
              o.y + 0.02,
              o.x + 0.98,
              o.y + 0.98,
              Math.max(0, o.cliff * Z_PX - 4),
              4,
              DUNGEON_BONE.edge,
              DUNGEON_BONE.sideL,
              DUNGEON_BONE.sideR
            );
        }
        // raised tops are flagged too: in bone stone underground, where the cornice covers them
        const own = floorTex(mt, o.x, o.y),
          tex = dPal && mt !== 1 ? flagTex(DUNGEON_BONE.edge, wangMask(o.x, o.y), 0, '') : own,
          corner = cornerAt(o.x, o.y),
          high = o.cliff * Z_PX;
        if (!dPal) {
          const shaded = elevAt(o.x + 1, o.y) < o.cliff || elevAt(o.x, o.y + 1) < o.cliff,
            block = raisedBlock(
              high,
              tileColorFor(mt, o.x, o.y),
              sideL,
              sideR,
              isStone && mt !== 1,
              tex,
              corner,
              shaded
            );
          ctx.drawImage(block, Math.round(sxOf(o.x, o.y)) - block.ox, Math.round(syOf(o.x, o.y)) - block.oy);
        } else {
          if (tex) stampFloor(tex, sxOf(o.x, o.y), syOf(o.x, o.y) - high);
          if (corner) stampFloor(corner, sxOf(o.x, o.y), syOf(o.x, o.y) - high);
        }
        // Cell-transition hatch marker on raised dungeon tile
        if (mt === 5) {
          const hz = o.cliff * Z_PX;
          prismAt(o.x + 0.16, o.y + 0.16, o.x + 0.84, o.y + 0.84, hz, 3, '#1f1c18', '#000', '#000');
          prismAt(o.x + 0.24, o.y + 0.24, o.x + 0.76, o.y + 0.76, hz + 3, 2, '#f3c76a', '#8c6e2f', '#a6843b');
          drawSeal(o.x, o.y, hz);
        }
      }
      ctx.globalAlpha = 1;
    } else if (o.darch) {
      const da = o.darch;
      const bz = (da.z || 0) * Z_PX;
      if (DUNGEON_PROPS[da.kind]) {
        // out in the village wreckage is part of the scenery, like the buildings, so it never looks see-through
        ctx.globalAlpha = story && depth === 0 ? Math.max(0.9, fogA(o.v)) : fogA(o.v);
        if (softLight() && !(story && depth === 0))
          contactShadow(
            da.x + DUNGEON_PROPS[da.kind].w / 2,
            da.y + DUNGEON_PROPS[da.kind].d / 2,
            da.z || 0,
            Math.min(DUNGEON_PROPS[da.kind].w, DUNGEON_PROPS[da.kind].d) / 2
          );
        drawDungeonProp(da);
      } else if (da.kind === 'pillar') {
        const ps = toScreenZ(da.x + 0.5, da.y + 0.5, da.z || 0);
        const fade = o.d > pd + 0.4 && o.d < pd + 5 && Math.abs(ps.x - toScreen(ctrl.x, ctrl.y).x) < 70;
        ctx.globalAlpha = fade ? 0.32 : fogA(o.v);
        if (softLight()) contactShadow(da.x + 0.5, da.y + 0.5, da.z || 0, 0.5);
        // Plinth, carved shaft, and capital
        const block = (i, z, h) =>
          stonePrism(da.x, da.y, i, i, 1 - i, 1 - i, z, h, DUNGEON_BONE.mid, DUNGEON_BONE.top, 'ashlar');
        block(0.16, bz, 0.26 * Z_PX);
        block(0.26, bz + 0.26 * Z_PX, (da.h - 0.52) * Z_PX);
        block(0.14, bz + (da.h - 0.26) * Z_PX, 0.26 * Z_PX);
        ctx.globalAlpha = 1;
      } else if (da.kind === 'archway') {
        const nearParty = party.some(m => m.hp > 0 && Math.hypot(m.x - (da.x + 0.5), m.y - (da.y + 0.5)) < 1.8);
        ctx.globalAlpha = nearParty ? 0.3 : fogA(o.v);
        const jh = 1.65 * Z_PX;
        const lh = 0.42 * Z_PX;
        const block = (x0, y0, x1, y1, z, h) =>
          stonePrism(da.x, da.y, x0, y0, x1, y1, z, h, DUNGEON_BONE.mid, DUNGEON_BONE.top, 'ashlar');
        if (da.orient === 'H') {
          block(0, 0.35, 0.18, 0.65, bz, jh);
          block(0.82, 0.35, 1, 0.65, bz, jh);
          block(-0.04, 0.28, 1.04, 0.72, bz + jh, lh);
        } else {
          block(0.35, 0, 0.65, 0.18, bz, jh);
          block(0.35, 0.82, 0.65, 1, bz, jh);
          block(0.28, -0.04, 0.72, 1.04, bz + jh, lh);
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
      if (dk.rope) {
        if (o.brail) drawRopeRail(dk, true);
        else {
          if (dk.boards && islandLooks()) drawIslandPier(dk);
          drawRopeDeck(dk);
        }
        ctx.globalAlpha = 1;
        continue;
      }
      if (islandLooks()) {
        if (!o.brail) drawIslandPier(dk);
        ctx.globalAlpha = 1;
        continue;
      }
      if (o.brail) {
        if (dk.rail === 'y')
          stampPrism(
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
          stampPrism(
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
      stampPrism(dk.x, dk.y, dk.x + 1, dk.y + 1, topZ - th, th, shade(c, 1.15), shade(c, 0.58), shade(c, 0.8));
      if (dk.boards) drawBoards(dk, topZ, c);
      // Subtle support edge rail on north/south border of bridge deck
      if (!deckAt(dk.x, dk.y - 1) && dk.rail !== 'y' && dk.rail !== '')
        stampPrism(dk.x, dk.y, dk.x + 1, dk.y + 0.12, topZ, 0.25 * Z_PX, shade(c, 0.9), shade(c, 0.5), shade(c, 0.68));
      if (dk.rail === 'y') {
        // a bridge that runs north to south has its rails on the east and west edges
        if (!deckAt(dk.x - 1, dk.y))
          stampPrism(
            dk.x,
            dk.y,
            dk.x + 0.12,
            dk.y + 1,
            topZ,
            0.25 * Z_PX,
            shade(c, 0.9),
            shade(c, 0.5),
            shade(c, 0.68)
          );
      }
      ctx.globalAlpha = 1;
    } else if (o.pbox) {
      const bx = o.pbox,
        inst = o.pinst;
      const occ = !!lastOcclusion.prefabs.get(inst.id + '@' + inst.x + ',' + inst.y);
      const whole = bx.whole || bx;
      const isFrontWall =
        whole.part === 'wall' && (whole.y1 >= inst.y + inst.d - 0.5 || whole.x1 >= inst.x + inst.w - 0.5);
      const fade = occ && (bx.part === 'roof' || isFrontWall);
      ctx.globalAlpha = fade ? 0.28 : fogA(o.v);
      if (bx.whole || bx.tex) texturedBox(bx);
      else
        stampPrism(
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
        const wPal = dungeonPal && isDungeonUnderground() ? dungeonPaletteAt(o.x, o.y) : null;
        if (wPal) {
          // dungeon walls take the bleak palette of the room (or hallway) they border, with a bone cap line
          stonePrism(o.x, o.y, 0, 0, 1, 1, wez * Z_PX, WALLH, wPal.wallR, wPal.wallTop);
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
          drawSecretCrack(o.x, o.y);
        } else if (wez > 0) {
          prismAt(o.x, o.y, o.x + 1, o.y + 1, wez * Z_PX, WALLH, '#5e5850', '#3a3631', '#4a453e');
          shadeBlock(o.x, o.y, wez * Z_PX, WALLH);
        } else {
          stamp(
            bake('wall', 100, 160, 50, 110, () => prism(0, 0, 1, 1, WALLH, '#5e5850', '#3a3631', '#4a453e')),
            o.x,
            o.y
          );
          shadeBlock(o.x, o.y, 0, WALLH);
        }
      } else if (o.tile === 7)
        stamp(
          bake('keepwall', 100, 160, 50, 110, () => prism(0, 0, 1, 1, WALLH * 1.6, '#8a8378', '#55504a', '#6b655d')),
          o.x,
          o.y
        );
      else if (o.tile === 8) drawTower(o.x, o.y);
      else if (o.tile === 6) {
        const ez = elevAt(o.x, o.y);
        if (ez) ctx.translate(0, -ez * Z_PX);
        if (softLight()) contactShadow(o.x + 0.5, o.y + 0.5, 0, 0.42);
        drawProp(propAt(o.x, o.y));
        if (ez) ctx.translate(0, ez * Z_PX);
      } else if (kind) {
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
    } else if (o.post) {
      ctx.globalAlpha = fogA(o.v);
      drawRopePost(o.post);
      ctx.globalAlpha = 1;
    } else if (o.ship) {
      drawAirship(o.ship);
    } else if (o.struct) {
      drawStructStrip(o);
    } else if (o.plant) {
      ctx.globalAlpha = fogA(o.v);
      drawPlant(o.x, o.y, o.plant - PLANT0, o.half, o.ez);
      ctx.globalAlpha = 1;
    } else if (o.deco) drawDeco(o.deco, o.x, o.y);
    else if (o.fort) drawFort(o.fort, o.ghost);
    else if (o.unbuild) drawUnbuild(o.unbuild);
    else if (o.ent)
      o.ent.drop
        ? drawLeaving(o.ent)
        : o.ent.zombie
          ? drawZombie(o.ent)
          : o.ent.npc
            ? drawResident(o.ent)
            : drawEnt(o.ent);
    else if (o.lintel) drawLintel();
    else if (o.hide) drawHiding(o.hide);
    else if (o.pick) drawPickup(o.pick);
    else if (o.held) drawHeld(o.held);
    else drawProj(o.proj);
  }
  drawLabels();
  drawFloorItemTag();
  drawDowned();
  drawAbilities();
  drawTunes();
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
        const arc = f.arc || (f.shape === 'dagger' ? 0.72 : 1.08);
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
    if (t.life) {
      drawNumber(t, s.x, yy); // js/54-numbers.js
      continue;
    }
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
  drawFlyingAirships();
  // Soft light and dark, or one even tint at night (the fog of war does the rest)
  if (softLight()) drawLight(x0, x1, y0, y1);
  else if (nfVis > 0) {
    ctx.fillStyle = 'rgba(4,6,16,' + ((light(ctrl) > 0 ? 0.2 : 0.34) * nfVis).toFixed(3) + ')';
    ctx.fillRect(0, 0, VW, VH);
  }
  if (typeof drawWaveMapFx === 'function') drawWaveMapFx(x0, x1, y0, y1);
  drawWeatherOverlay();
  devBayLabels();
  drawFireTiles();
  drawZones();
  drawSpellWorld();
  drawSpellPreview();
  drawDivine();
  drawDelveTags();
  if (ctrl.aimTime !== null && state === 'play') {
    if (weapon(ctrl).shape === 'crossbow') crossbowSpreadCone(ctrl);
    else drawMusketCone(ctrl);
  }
  if (ctrl.bowDrawing && ctrl.bowDraw !== null && state === 'play') drawBowReticle(ctrl);
  if (state === 'play') drawCrossbowReload(ctrl);
  if (state === 'play') drawElevationAim(ctrl);
  if (typeof drawProjectileDebug === 'function' && PROJ_DEBUG.on) drawProjectileDebug(x0, x1, y0, y1);
  if (typeof drawOrigins === 'function') drawOrigins();
  if (worldOnly) return;
  if (!cutscene) {
    if (!dialogue) idleOverview();
    drawOrderMarks();
    drawQuips(); // over the night and weather tint, under the HUD
    drawWaveLastHighlights();
    if (typeof drawPowderTrailBright === 'function') drawPowderTrailBright();
  }
  beginUi();
  if (!cutscene) {
    hud();
    drawSpellHud();
    drawBayonetHud();
    drawMusketLoadHud();
    drawRuneHud();
    drawDivineHud();
    drawDevBar();
    drawQuestHud(); // first: the pointers keep out from under it
    drawGatePointer();
    drawGamblePointer();
    drawSurgeBanner();
    drawWaveBreaches();
    drawResidentPointers();
    drawQuestPointer();
    drawBook();
    drawInventory();
    if (!buildOn) drawHotbar();
    drawRadial();
    drawOrders();
    drawHealRadial();
    drawSpellList();
    drawPrayerBook();
    drawScores();
    drawSkills();
  }
  if (typeof drawProjectileDebugLegend === 'function' && PROJ_DEBUG.on) drawProjectileDebugLegend();
  if (typeof cutsceneLetterbox === 'function') cutsceneLetterbox(ctx);
  drawDialogue(); // over the bars, which would cut off the bottom of the box
  if (typeof cutsceneDrawSkipHud === 'function') cutsceneDrawSkipHud();
  if (typeof cutscenePreviewDrawEndCard === 'function') cutscenePreviewDrawEndCard();
  if (!cutscene && typeof drawOriginLine === 'function') drawOriginLine();
}

function drawProjDebugPoly(pts, stroke, fill, dashed) {
  if (!pts || pts.length < 3) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = dashed ? 1.2 : 1.7;
  ctx.stroke();
  ctx.restore();
}

function drawProjDebugCircle(cx, cy, r, z, stroke, fill, dashed) {
  const pts = [];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(toScreenZ(cx + Math.cos(a) * r, cy + Math.sin(a) * r, z));
  }
  drawProjDebugPoly(pts, stroke, fill, dashed);
}

function drawProjectileDebug(x0, x1, y0, y1) {
  const seenRefs = new Set();
  const minX = Math.max(0, x0),
    maxX = Math.min(MW - 1, x1),
    minY = Math.max(0, y0),
    maxY = Math.min(MH - 1, y1);
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      const shapes = projectileBlockerShapesInTile(tx, ty, { includePassThrough: true });
      for (const s of shapes) {
        if (s.ref !== undefined) {
          if (seenRefs.has(s.ref)) continue;
          seenRefs.add(s.ref);
        }
        const zDraw = s.kind === 'cliff' ? s.z1 : Math.max(s.z0 || 0, 0);
        let stroke = '#ff5a4f',
          fill = 'rgba(255,90,79,0.16)',
          dashed = false;
        if (s.passThrough) {
          stroke = 'rgba(165,176,192,0.55)';
          fill = null;
          dashed = true;
        } else if (s.kind === 'tree') {
          stroke = '#4ef2b8';
          fill = 'rgba(78,242,184,0.22)';
        } else if (s.kind === 'prefab') {
          stroke = '#d96bff';
          fill = 'rgba(217,107,255,0.18)';
        } else if (s.kind === 'cliff') {
          stroke = '#ffaa3b';
          fill = null;
        } else if (s.kind === 'fort') {
          stroke = '#5cc8ff';
          fill = 'rgba(92,200,255,0.18)';
        }
        if (s.shape === 'circle') {
          drawProjDebugCircle(s.cx, s.cy, s.r, zDraw, stroke, fill, dashed);
        } else if (s.shape === 'aabb') {
          if (s.kind === 'cliff' && !s.isDeck) {
            const ez = s.z1;
            const edges = [
              [0, -1, s.x0, s.y0, s.x1, s.y0],
              [0, 1, s.x0, s.y1, s.x1, s.y1],
              [-1, 0, s.x0, s.y0, s.x0, s.y1],
              [1, 0, s.x1, s.y0, s.x1, s.y1],
            ];
            ctx.save();
            ctx.strokeStyle = stroke;
            ctx.lineWidth = 1.6;
            for (const [dx, dy, ax, ay, bx, by] of edges) {
              if (elevAt(tx + dx, ty + dy) < ez - 0.05) {
                const a = toScreenZ(ax, ay, ez),
                  b = toScreenZ(bx, by, ez);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.stroke();
              }
            }
            ctx.restore();
          } else {
            const pts = [
              toScreenZ(s.x0, s.y0, zDraw),
              toScreenZ(s.x1, s.y0, zDraw),
              toScreenZ(s.x1, s.y1, zDraw),
              toScreenZ(s.x0, s.y1, zDraw),
            ];
            drawProjDebugPoly(pts, stroke, fill, dashed);
            if (!s.passThrough && s.kind === 'wall') {
              ctx.save();
              ctx.fillStyle = '#ffd166';
              const corners = [
                [s.x0, s.y0, -1, -1],
                [s.x1, s.y0, 1, -1],
                [s.x1, s.y1, 1, 1],
                [s.x0, s.y1, -1, 1],
              ];
              for (const [cx, cy, dx, dy] of corners) {
                if (!projectileTileBlocks(tileAt(tx + dx, ty)) && !projectileTileBlocks(tileAt(tx, ty + dy))) {
                  const sc = toScreenZ(cx, cy, zDraw);
                  ctx.fillRect(sc.x - 2, sc.y - 2, 4, 4);
                }
              }
              ctx.restore();
            }
          }
        } else if (s.shape === 'capsule') {
          drawProjDebugCircle(s.fx, s.fy, s.r, zDraw, stroke, fill, dashed);
          for (const [adx, ady] of s.arms || []) {
            const bx = s.fx + adx * 0.5,
              by = s.fy + ady * 0.5;
            const al = Math.hypot(bx - s.fx, by - s.fy);
            if (al < 1e-6) continue;
            const px = (-(by - s.fy) / al) * s.r,
              py = ((bx - s.fx) / al) * s.r;
            drawProjDebugPoly(
              [
                toScreenZ(s.fx + px, s.fy + py, zDraw),
                toScreenZ(bx + px, by + py, zDraw),
                toScreenZ(bx - px, by - py, zDraw),
                toScreenZ(s.fx - px, s.fy - py, zDraw),
              ],
              stroke,
              fill,
              dashed
            );
          }
        } else if (s.shape === 'poly' && s.edges) {
          const pts = [
            toScreenZ(s.x0, s.y0, zDraw),
            toScreenZ(s.x1, s.y0, zDraw),
            toScreenZ(s.x1, s.y1, zDraw),
            toScreenZ(s.x0, s.y1, zDraw),
          ];
          drawProjDebugPoly(pts, stroke, fill, dashed);
        }
      }
    }
  }

  ctx.save();
  ctx.font = uiText(10, true);
  ctx.textAlign = 'center';
  for (const tr of PROJ_DEBUG.traces) {
    if (!tr.pts || tr.pts.length < 2) continue;
    const alpha = clamp(tr.ttl / 2, 0.25, 0.95);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = tr.team === 'enemy' ? '#ff6b8b' : '#7ef9ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const p0 = toScreenZ(tr.pts[0][0], tr.pts[0][1], tr.pts[0][2]);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < tr.pts.length; i++) {
      const pi = toScreenZ(tr.pts[i][0], tr.pts[i][1], tr.pts[i][2]);
      ctx.lineTo(pi.x, pi.y);
    }
    ctx.stroke();
    for (const sl of tr.slips) {
      const sa = toScreenZ(sl[0], sl[1], sl[4]),
        sb = toScreenZ(sl[2], sl[3], sl[4]);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y - 4);
      ctx.lineTo(sa.x + 4, sa.y);
      ctx.lineTo(sa.x, sa.y + 4);
      ctx.lineTo(sa.x - 4, sa.y);
      ctx.closePath();
      ctx.fill();
    }
    if (tr.stop) {
      const last = tr.pts[tr.pts.length - 1];
      const sp = toScreenZ(last[0], last[1], last[2]);
      ctx.strokeStyle = tr.stop === 'enemy' ? '#7eff8a' : '#ffdf6b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sp.x - 4, sp.y - 4);
      ctx.lineTo(sp.x + 4, sp.y + 4);
      ctx.moveTo(sp.x + 4, sp.y - 4);
      ctx.lineTo(sp.x - 4, sp.y + 4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(12,16,22,0.78)';
      const lbl = tr.stop;
      const lw = ctx.measureText(lbl).width + 6;
      ctx.fillRect(sp.x - lw / 2, sp.y - 18, lw, 12);
      ctx.fillStyle = '#fff';
      ctx.fillText(lbl, sp.x, sp.y - 9);
    }
  }
  ctx.restore();

  for (const p of projs) {
    const z = p.z != null ? p.z : (p.src && p.src.z) || 0;
    drawProjDebugCircle(p.x, p.y, projectileWorldRadius(p), z, '#ffffff', null, false);
    drawProjDebugCircle(p.x, p.y, projectileEnemyRadius(p), z, p.team === 'enemy' ? '#ff6b8b' : '#7eff8a', null, true);
  }
}

function drawProjectileDebugLegend() {
  const rows = [
    ['Wall', '#ff5a4f'],
    ['Tree base', '#4ef2b8'],
    ['Tall prop', '#d96bff'],
    ['Cliff', '#ffaa3b'],
    ['Fort', '#5cc8ff'],
    ['Pass-through', 'rgba(165,176,192,0.7)'],
    ['Corner slip', '#ffd166'],
  ];
  const w = 128,
    h = 22 + rows.length * 14;
  const x = VW - w - 12,
    y = 118;
  ctx.save();
  ctx.fillStyle = 'rgba(12,16,22,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(126,249,255,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.font = uiText(10, true);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7ef9ff';
  ctx.fillText('PROJ DEBUG [F4]', x + 8, y + 14);
  rows.forEach(([label, col], i) => {
    const ry = y + 27 + i * 14;
    ctx.fillStyle = col;
    ctx.fillRect(x + 8, ry - 7, 8, 8);
    ctx.fillStyle = '#e9edf3';
    ctx.fillText(label, x + 22, ry);
  });
  ctx.restore();
}
