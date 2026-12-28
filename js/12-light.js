// Soft lighting, soft shading and ambient occlusion (Settings > Graphics > Soft lighting, SET.softLight).
//
// Light: every torch, fire and fire spell spreads over the tiles it can reach, fading with distance. The tiles are
// smoothed into a small picture (LIGHT_PX screen px to a pixel) that is enlarged once over the world: dark where
// nothing shines, clear and slightly warm near a light. It only changes how the world looks; what the party can see is
// decided in js/05-physics.js. The picture is written pixel by pixel and drawn with plain opacity, because blend modes
// are slow in some browsers.
// Shading and occlusion are painted into the wall, building and floor images when those are made, so they cost next to
// nothing per frame.
const LIGHT_PX = 8,
  LIGHT_EASE = 0.12, // seconds for a tile to follow its light
  LIGHT_KEEP = 0.4, // seconds a light's reach is remembered before the walls round it are checked again
  LIGHT_NIGHT = 0.52, // how dark unlit ground gets at night
  LIGHT_DUNGEON = 0.42, // ...and under the ground
  LIGHT_WARM = 0.17, // strength of the warm tint right by a fire
  LIGHT_SELF = 0.5; // the controlled member can always make out what is close by
const softLight = () => SET.softLight !== false;
let lightMap = null, // the map array the light values belong to
  lightClear = new Float32Array(0), // per tile, 0 dark to 1 clear
  lightHeat = new Float32Array(0), // per tile, warm tint
  clearGoal = new Float32Array(0),
  heatGoal = new Float32Array(0),
  lightT = 0,
  lightCv = null,
  lightCtx = null,
  lightMid = null,
  litU0 = 0, // the lit tiles span these screen columns (x - y) and rows (x + y)
  litU1 = 0,
  litS0 = 0,
  litS1 = 0,
  lightImg = null;
const lightReach = new Map(); // place and radius of a light -> {until, tiles}
const FIRE_THINGS = { church_candles: 3.5, church_cookfire: 5, manor_hearth: 5.5, opening_fire: 5 };

/** Darkness of unlit ground right now, 0 in daylight. */
const lightDark = () => (isDungeonUnderground() ? LIGHT_DUNGEON : LIGHT_NIGHT * nightFactor());

/** Call f(x, y, radius, clear, heat) for everything that shines near the camera. */
function eachLight(f) {
  const near = (x, y) => Math.abs(x - camX) < 34 && Math.abs(y - camY) < 34;
  f(ctrl.x, ctrl.y, 5, LIGHT_SELF, 0);
  for (const m of party)
    if (m.hp > 0 && light(m) > 0 && near(m.x, m.y))
      f(m.x, m.y, visionRange(m).near + 3.5, 1, orbOf(m) === 'white' ? 0 : 0.8); // white light casts no warm tint
  for (const l of fireLights()) f(l.x, l.y, l.r + 2.5, 1, 1);
  for (const t of fireTiles.values()) if (near(t.x, t.y)) f(t.x + 0.5, t.y + 0.5, 4, 0.9, 0.9);
  for (const v of villageFires) if (near(v.x, v.y)) f(v.x, v.y, 5.5, 0.9, 1);
  for (const o of dungeonDecor || [])
    if (o.kind === 'brazier' && near(o.x, o.y) && seen[o.y * MW + o.x]) f(o.x + 0.5, o.y + 0.5, 6, 1, 1);
  for (const S of worldPrefabs || [])
    if (FIRE_THINGS[S.id] && near(S.x, S.y)) f(S.x + S.w / 2, S.y + S.d / 2, FIRE_THINGS[S.id], 0.9, 0.9);
  for (const S of structures)
    if (FIRE_THINGS[S.id] && near(S.x, S.y)) f(S.x + S.w / 2, S.y + S.d / 2, FIRE_THINGS[S.id], 0.9, 0.9);
}
/** The tiles a light at (x, y) reaches: everything within `r` that no wall hides from it. */
function lightTiles(x, y, r) {
  const px = Math.floor(x),
    py = Math.floor(y),
    R = Math.ceil(r),
    key = (py * MW + px) * 32 + R,
    had = lightReach.get(key);
  if (had && had.until > time && had.until <= time + 2 * LIGHT_KEEP) return had.tiles;
  const tiles = [],
    // a fire in a bowl or a hearth shines from over the top of what holds it
    z = elevAt(px, py) + (opaqueT(tileAt(px, py)) ? 1.15 : 0.85);
  for (let ty = Math.max(0, py - R); ty <= Math.min(MH - 1, py + R); ty++)
    for (let tx = Math.max(0, px - R); tx <= Math.min(MW - 1, px + R); tx++) {
      if ((tx - px) ** 2 + (ty - py) ** 2 > R * R) continue;
      // a wall is lit on the side that faces the light
      const wall = opaqueT(tileAt(tx, ty)) ? 0.45 : 0,
        ax = tx + 0.5 + Math.sign(x - tx - 0.5) * wall,
        ay = ty + 0.5 + Math.sign(y - ty - 0.5) * wall;
      if (losZ(x, y, z, ax, ay, elevAt(tx, ty) + 0.55)) tiles.push(ty * MW + tx);
    }
  if (lightReach.size > 300) lightReach.clear();
  // spread the re-checks, so a field of fires does not do them all in one frame
  lightReach.set(key, { until: time + LIGHT_KEEP * (1 + hash2D(px, py, 71)), tiles });
  return tiles;
}
/** Work out the light on every tile near the camera. False when there is nothing to draw. */
function spreadLight(x0, x1, y0, y1, dark) {
  if (lightMap !== map) {
    lightMap = map;
    lightReach.clear();
    lightT = -1; // a new place starts lit instead of easing in
    [lightClear, lightHeat, clearGoal, heatGoal] = [0, 0, 0, 0].map(() => new Float32Array(MW * MH));
  }
  for (let y = y0; y <= y1; y++) {
    clearGoal.fill(0, y * MW + x0, y * MW + x1 + 1);
    heatGoal.fill(0, y * MW + x0, y * MW + x1 + 1);
  }
  eachLight((x, y, r, clear, heat) => {
    if (!dark && !heat) return;
    const flicker = heat ? 1 + 0.03 * Math.sin(time * 11 + x * 7) + 0.02 * Math.sin(time * 23 + y * 3) : 1,
      r2 = r * r;
    for (const i of lightTiles(x, y, r)) {
      const tx = i % MW,
        d2 = ((tx + 0.5 - x) ** 2 + ((i - tx) / MW + 0.5 - y) ** 2) / r2;
      if (d2 >= 1) continue;
      const v = (1 - d2) * (1 - d2) * flicker;
      // lights add up like real ones do, without ever passing full
      clearGoal[i] += (1 - clearGoal[i]) * Math.min(1, v * clear);
      if (heat) heatGoal[i] += (1 - heatGoal[i]) * Math.min(1, v * heat);
    }
  });
  const dt = time - lightT,
    k = dt < 0 || dt > 0.25 ? 1 : 1 - Math.exp(-dt / LIGHT_EASE);
  lightT = time;
  litU0 = litS0 = Infinity;
  litU1 = litS1 = -Infinity;
  for (let y = y0; y <= y1; y++)
    for (let i = y * MW + x0, e = y * MW + x1; i <= e; i++) {
      lightClear[i] += (clearGoal[i] - lightClear[i]) * k;
      const h = (lightHeat[i] += (heatGoal[i] - lightHeat[i]) * k);
      if (lightClear[i] * dark < 0.003 && h < 0.015) continue;
      const x = i - y * MW;
      if (x - y < litU0) litU0 = x - y;
      if (x - y > litU1) litU1 = x - y;
      if (x + y < litS0) litS0 = x + y;
      if (x + y > litS1) litS1 = x + y;
    }
  return dark > 0 || litU1 >= litU0;
}
/** Lay the light over the world. Replaces the even night tint and the flat glow of torches and fire. */
function drawLight(x0, x1, y0, y1) {
  const dark = lightDark();
  if (!spreadLight(x0, x1, y0, y1, dark)) return;
  const w = Math.ceil(VW / LIGHT_PX) + 1,
    h = Math.ceil(VH / LIGHT_PX) + 1;
  if (!lightCv || lightCv.width !== w || lightCv.height !== h) {
    lightCv = document.createElement('canvas');
    lightCv.width = w;
    lightCv.height = h;
    // kept off the graphics card: it is rewritten every frame
    lightCtx = lightCv.getContext('2d', { willReadFrequently: true });
    lightImg = lightCtx.createImageData(w, h);
    lightMid = document.createElement('canvas');
    lightMid.width = w * 2;
    lightMid.height = h * 2;
  }
  const px = lightImg.data,
    lift = groundZ(ctrl) * Z_PX, // the light lies on the floor the party stands on
    u0 = camSX - VW / 2,
    s0 = camSY - VH / 2 + lift,
    warm = LIGHT_WARM * (dark ? 1 : 0.75);
  // The picture covers only the lit part of the view; the rest is one even shade, which is much cheaper to lay down.
  // On a scaled-down world the two would show a seam, so there it covers everything.
  let i0 = 0,
    i1 = w,
    j0 = 0,
    j1 = h;
  if (renderScale === 1) {
    const at = (v, max) => clamp(Math.round(v / LIGHT_PX), 0, max);
    i0 = at((litU0 - 1.5) * HW - u0, w);
    i1 = at((litU1 + 1.5) * HW - u0, w);
    j0 = at((litS0 - 0.5) * HH - s0, h);
    j1 = at((litS1 + 2.5) * HH - s0, h);
    if (i1 <= i0 || j1 <= j0) i0 = i1 = j0 = j1 = 0;
  }
  // one pixel more all round, because enlarging blends in the pixel past the edge
  const a0 = Math.max(0, i0 - 1),
    a1 = Math.min(w, i1 + 1),
    b0 = Math.max(0, j0 - 1),
    b1 = Math.min(h, j1 + 1);
  for (let j = b0; j < b1; j++) {
    const s = (s0 + j * LIGHT_PX) / HH;
    let p = (j * w + a0) * 4;
    for (let i = a0; i < a1; i++, p += 4) {
      const u = (u0 + i * LIGHT_PX) / HW,
        // measured from tile centres
        fx = (s + u) / 2 - 0.5,
        fy = (s - u) / 2 - 0.5,
        tx = Math.floor(fx),
        ty = Math.floor(fy);
      let clear = 0,
        heat = 0;
      if (tx >= x0 && ty >= y0 && tx < x1 && ty < y1) {
        const at = ty * MW + tx,
          a = fx - tx,
          b = fy - ty,
          n = (1 - a) * (1 - b),
          e = a * (1 - b),
          so = (1 - a) * b,
          se = a * b;
        clear = lightClear[at] * n + lightClear[at + 1] * e + lightClear[at + MW] * so + lightClear[at + MW + 1] * se;
        heat = lightHeat[at] * n + lightHeat[at + 1] * e + lightHeat[at + MW] * so + lightHeat[at + MW + 1] * se;
      }
      // night blue and firelight orange, mixed by how much of each there is
      const cold = dark * (1 - clear),
        hot = warm * heat,
        sum = cold + hot;
      px[p + 3] = sum * 255;
      if (!sum) continue;
      px[p] = (4 * cold + 255 * hot) / sum;
      px[p + 1] = (5 * cold + 132 * hot) / sum;
      px[p + 2] = (13 * cold + 44 * hot) / sum;
    }
  }
  const X0 = i0 * LIGHT_PX - LIGHT_PX / 2,
    X1 = i1 * LIGHT_PX - LIGHT_PX / 2,
    Y0 = j0 * LIGHT_PX - LIGHT_PX / 2,
    Y1 = j1 * LIGHT_PX - LIGHT_PX / 2;
  ctx.globalAlpha = 1;
  if (dark) {
    ctx.fillStyle = 'rgba(4,5,13,' + dark.toFixed(3) + ')';
    if (i1 <= i0) ctx.fillRect(0, 0, VW, VH);
    else {
      if (Y0 > 0) ctx.fillRect(0, 0, VW, Y0);
      if (Y1 < VH) ctx.fillRect(0, Y1, VW, VH - Y1);
      if (X0 > 0) ctx.fillRect(0, Y0, X0, Y1 - Y0);
      if (X1 < VW) ctx.fillRect(X1, Y0, VW - X1, Y1 - Y0);
    }
  }
  if (i1 <= i0) return;
  lightCtx.putImageData(lightImg, 0, 0, a0, b0, a1 - a0, b1 - b0);
  // Enlarged smoothly to pixels of LIGHT_PX / 2 first, and from there to the screen without smoothing: a smooth
  // enlargement over the whole view is the dearest single thing in a frame when there is no graphics card.
  const mid = lightMid.getContext('2d'),
    mw = (i1 - i0) * 2,
    mh = (j1 - j0) * 2;
  mid.globalCompositeOperation = 'copy';
  mid.drawImage(lightCv, i0, j0, i1 - i0, j1 - j0, 0, 0, mw, mh);
  // pixel (0, 0) holds the light at the corner of the view, so its centre goes there
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(lightMid, 0, 0, mw, mh, X0, Y0, X1 - X0, Y1 - Y0);
  ctx.imageSmoothingEnabled = true;
}

// ---------- shading and occlusion, painted once ----------
/** Darken a wall face towards the ground it stands on: `h` its height in tiles, painted in face units. */
function shadeFace(w, h, z0) {
  if (!softLight()) return;
  const reach = Math.min(1.3, h + z0);
  if (z0 >= reach) return;
  const g = ctx.createLinearGradient(0, -z0, 0, reach - z0);
  g.addColorStop(0, 'rgba(8,8,16,.42)');
  g.addColorStop(0.35, 'rgba(8,8,16,.17)');
  g.addColorStop(1, 'rgba(8,8,16,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
/** The same for the two visible sides of a full tile block `h` px high whose base is at tile (x, y), `z` px up. */
function shadeBlock(x, y, z, h) {
  if (!softLight() || h < 6) return;
  h = Math.round(h);
  const c = bake('softsides' + h, 2 * HW, 2 * HH + h, HW, h, () => {
    const top = Math.min(h, 1.3 * Z_PX);
    for (const side of [-1, 1]) {
      ctx.save();
      // along the bottom edge, and straight up
      ctx.setTransform(side, -HH / HW, 0, -1, HW, h + 2 * HH);
      const g = ctx.createLinearGradient(0, 0, 0, top);
      g.addColorStop(0, 'rgba(8,8,16,.42)');
      g.addColorStop(0.35, 'rgba(8,8,16,.17)');
      g.addColorStop(1, 'rgba(8,8,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, HW, h);
      ctx.restore();
    }
  });
  ctx.drawImage(c, Math.round(sxOf(x, y)) - HW, Math.round(syOf(x, y) - z) - h);
}
/** Does what stands on tile (x, y) rise above height z and so keep light off the floor beside it? */
function risesAbove(x, y, z) {
  if (x < 0 || y < 0 || x >= MW || y >= MH) return false;
  const t = map[y * MW + x];
  return t === 1 || t === 7 || t === 8 || t === T_BUILT || t === T_RUIN || elevAt(x, y) > z + 0.2;
}
/** Shade for the floor of tile (x, y) where it meets walls, buildings and higher ground, or null. */
function cornerShade(x, y) {
  if (!softLight() || solidT(map[y * MW + x]) || islandLooks()) return null; // that look paints its own (islandGround)
  const z = elevAt(x, y);
  let mask = 0;
  for (let s = 0; s < 8; s++) if (risesAbove(x + AROUND[s][0], y + AROUND[s][1], z)) mask |= 1 << s;
  // a corner only counts when neither side next to it is already dark
  for (let c = 4; c < 8; c++) if (mask & ((1 << (c - 4)) | (1 << ((c - 3) & 3)))) mask &= ~(1 << c);
  if (!mask) return null;
  return floorBake('corner' + mask, g => {
    const REACH = 0.62,
      fill = grad => {
        grad.addColorStop(0, 'rgba(4,4,10,.5)');
        grad.addColorStop(0.4, 'rgba(4,4,10,.2)');
        grad.addColorStop(1, 'rgba(4,4,10,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 1, 1);
      };
    if (mask & 1) fill(g.createLinearGradient(0, 0, 0, REACH));
    if (mask & 2) fill(g.createLinearGradient(1, 0, 1 - REACH, 0));
    if (mask & 4) fill(g.createLinearGradient(0, 1, 0, 1 - REACH));
    if (mask & 8) fill(g.createLinearGradient(0, 0, REACH, 0));
    for (let c = 4; c < 8; c++) {
      if (!(mask & (1 << c))) continue;
      const cx = c === 4 || c === 5 ? 1 : 0,
        cy = c === 5 || c === 6 ? 1 : 0;
      fill(g.createRadialGradient(cx, cy, 0, cx, cy, REACH));
    }
  });
}
/** The ground colour under a prop, taken from open floor beside it, or null. Without it a prop stands on a black tile. */
function underProp(x, y) {
  if (!softLight() || map[y * MW + x] !== 6) return null;
  for (let s = 0; s < 8; s++) {
    const nx = x + AROUND[s][0],
      ny = y + AROUND[s][1];
    if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
    const t = map[ny * MW + nx];
    if (t !== 11 && !solidT(t)) return tileColorFor(t, nx, ny);
  }
  return null;
}
/** A soft shadow on the floor under something `r` tiles in radius standing at (x, y, z). */
function contactShadow(x, y, z, r) {
  const c = bake('contact', 128, 64, 64, 32, () => {
    ctx.setTransform(1, 0, 0, 0.5, 64, 32);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
    g.addColorStop(0, 'rgba(0,0,0,.62)');
    g.addColorStop(0.45, 'rgba(0,0,0,.42)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-64, -64, 128, 128);
  });
  const s = toScreenZ(x, y, z),
    w = r * 2 * HW * 1.75;
  ctx.drawImage(c, s.x - w / 2, s.y - w / 4, w, w / 2);
}
/** Turn soft lighting on or off: everything with shading painted in is made again. */
function setSoftLight(on) {
  SET.softLight = on;
  BAKED.clear();
  STRUCT_BAKES.clear();
  blocks.clear();
  structPx = 0;
  groundCells.clear();
  floorFor = null;
  lightMap = null;
}
