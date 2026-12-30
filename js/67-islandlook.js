// The Islands drawn in the burnt village's look: a shore that slopes into the water in bands, plank walks with worn
// middles, and huts, dock gear and landmarks from the prefab list. Only the picture changes, not where one can walk.
// A map has it when it carries a `look` in data/maps.json (tools/gen-fantasy-wave-maps.js).

/** @type {{ map: any, shore: Float32Array, paths: number[][], stands: number[][] } | null} */
let islandLook = null;
/** Does the map on now have this look? Reads it in the first time it is asked about. */
function islandLooks() {
  const m = waveMapNow();
  if (!m || !m.look) return false;
  if (!islandLook || islandLook.map !== map) readIslands(m.look);
  return true;
}

const ISLE = {
  sand: '#a89670',
  damp: '#94835f',
  wet: '#766848',
  path: '#8c7a58',
  foam: '#cfcfbd',
  plank: '#75603f',
  timber: '#3b2a1c',
  // the water from the shore outwards: [distance in tiles, colour]
  water: [
    [0.62, '#8d9478'],
    [1.35, '#66857d'],
    [2.4, '#4b7076'],
    [3.6, '#39606c'],
    [5.4, '#2b4f5e'],
    [99, '#213f4e'],
  ],
};
const rgbOf = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const ISLE_RGB = {};
for (const k of ['sand', 'damp', 'wet', 'path', 'foam']) ISLE_RGB[k] = rgbOf(ISLE[k]);
const ISLE_WATER = ISLE.water.map(([d, c]) => /** @type {[number, number[]]} */ ([d, rgbOf(c)]));

/** How far each tile corner lies from the shore: below 0 on land, above 0 in the water, rounded off so it can't zigzag. */
function islandShore() {
  const W = MW + 1,
    H = MH + 1,
    R = 8,
    far = new Uint8Array(MW * MH).fill(255),
    todo = [];
  // plank walks count as land only close to sand; further out they are piers over water
  for (let i = 0; i < MW * MH; i++)
    if (map[i] !== 11 && map[i] !== 9) {
      far[i] = 0;
      todo.push(i);
    }
  for (let q = 0; q < todo.length; q++) {
    const i = todo[q];
    if (far[i] === 3) continue;
    for (const n of [i - 1, i + 1, i - MW, i + MW])
      if (map[n] === 9 && far[n] === 255) {
        far[n] = far[i] + 1;
        todo.push(n);
      }
  }
  const land = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && far[y * MW + x] !== 255;
  let s = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const here = [land(x, y), land(x - 1, y), land(x, y - 1), land(x - 1, y - 1)],
        n = here.filter(Boolean).length;
      if (n && n < 4) continue; // on the shore itself: 0
      let best = R;
      for (let dy = -R; dy < R; dy++)
        for (let dx = -R; dx < R; dx++) {
          if (land(x + dx, y + dy) === !!n) continue;
          best = Math.min(best, Math.hypot(Math.max(dx, -dx - 1), Math.max(dy, -dy - 1)));
        }
      s[y * W + x] = n ? -best : best;
    }
  for (let pass = 0; pass < 3; pass++) {
    const o = s;
    s = new Float32Array(o);
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        let t = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += o[(y + dy) * W + x + dx];
        s[y * W + x] = t / 9;
      }
  }
  return s;
}
/** @param {number[]} p @param {number} x @param {number} y */
const pathDist = ([x0, y0, x1, y1], x, y) => {
  const dx = x1 - x0,
    dy = y1 - y0,
    t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(x - x0 - dx * t, y - y0 - dy * t);
};
/** Sand and water of one tile, painted per pixel so shore, foam and paths run on over the tile edges. */
function islandGround(x, y) {
  const S = islandLook.shore,
    W = MW + 1,
    a = S[y * W + x],
    b = S[y * W + x + 1],
    c = S[(y + 1) * W + x],
    d = S[(y + 1) * W + x + 1],
    cv = document.createElement('canvas'),
    w = HW * 2,
    h = HH * 2;
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d'),
    im = g.createImageData(w, h),
    D = im.data,
    near = islandLook.paths.filter(p => pathDist(p, x + 0.5, y + 0.5) < 2.2),
    stands = islandLook.stands.filter(q => q[0] < x + 1.5 && q[2] > x - 0.5 && q[1] < y + 1.5 && q[3] > y - 0.5);
  for (let ty = y - 1; ty <= y + 1; ty++)
    for (let tx = x - 1; tx <= x + 1; tx++) if (map[ty * MW + tx] === 9) stands.push([tx, ty, tx + 1, ty + 1]);
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const sx = (px + 0.5 - HW) / HW,
        sy = (py + 0.5) / HH,
        u = (sy + sx) / 2,
        v = (sy - sx) / 2;
      if (u < -0.025 || v < -0.025 || u > 1.025 || v > 1.025) continue;
      const X = x + u,
        Y = y + v,
        base = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v,
        rough = valueNoise2D(X * 0.9, Y * 0.9, 31) - 0.5,
        fine = valueNoise2D(X * 5, Y * 5, 37) - 0.5,
        s = base + rough * 0.8 + fine * 0.14,
        grain = hash2D(Math.floor(X * 22), Math.floor(Y * 22), 41);
      let col,
        k = 1;
      if (s < 0) {
        // dry sand, a damp strip, then wet sand up to the foam
        col = s < -1.05 - fine * 0.4 ? ISLE_RGB.sand : s < -0.42 ? ISLE_RGB.damp : ISLE_RGB.wet;
        if (s < -0.42) {
          let p = 9;
          for (const q of near) p = Math.min(p, pathDist(q, X, Y));
          if (p < 0.62 + rough * 0.5 + fine * 0.35) {
            col = ISLE_RGB.path;
            k = grain < 0.1 ? 0.84 : grain > 0.93 ? 1.13 : 1;
          } else {
            const wind = valueNoise2D(X * 0.32, Y * 0.32, 43); // ripples lie in some places and leave others calm
            k = grain < 0.04 ? 0.88 : grain > 0.965 ? 1.1 : 1;
            if (wind > 0.52 && s < -1.05) {
              const r = (X + Y * 0.25 + valueNoise2D(X * 0.8, Y * 0.8, 47) * 1.3) * 2.6,
                f = r - Math.floor(r);
              if (valueNoise2D(X * 1.6, Y * 1.1, 53) > 0.36) k *= f < 0.16 ? 1.1 : f < 0.34 ? 0.87 : 1;
            } else if (wind < 0.3) k *= 0.95;
          }
        } else k = grain > 0.96 ? 1.2 : 1;
      } else {
        const lap = s + (valueNoise2D(X * 2.2, Y * 2.2, 59) - 0.5) * 0.3;
        if (s < 0.09) col = ISLE_RGB.foam;
        else if (lap > 0.56 && lap < 0.63 && valueNoise2D(X * 1.3, Y * 1.3, 61) > 0.42) col = ISLE_RGB.foam;
        else {
          col = ISLE_WATER.find(q => s < q[0])[1];
          const r = valueNoise2D((X - Y) * 1.1, (X + Y) * 5, 67); // short wave lines, level on the screen
          k = r > 0.86 ? 1.17 : r < 0.12 ? 0.9 : 1;
          if (s < 1.35 && grain > 0.985) k = 0.8; // pebbles on the bottom
        }
      }
      // darker close to whatever stands here
      let by = 9;
      for (const q of stands)
        by = Math.min(by, Math.hypot(Math.max(q[0] - X, 0, X - q[2]), Math.max(q[1] - Y, 0, Y - q[3])));
      by += fine * 0.12;
      if (by < 0.12) k *= 0.62;
      else if (by < 0.3) k *= 0.82;
      const o = (py * w + px) * 4;
      D[o] = col[0] * k;
      D[o + 1] = col[1] * k;
      D[o + 2] = col[2] * k;
      D[o + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  return cv;
}
/** Boards of a plank walk, across the way it runs, each one lying over several tiles. */
function islandPlanks(x, y) {
  const deck = (a, b) => a >= 0 && b >= 0 && a < MW && b < MH && (map[b * MW + a] === 9 || !!islandPier(a, b)),
    len = (dx, dy) => {
      let n = 1;
      for (const s of [1, -1]) for (let k = 1; k < 9 && deck(x + dx * k * s, y + dy * k * s); k++) n++;
      return n;
    },
    alongX = len(1, 0) >= len(0, 1),
    edge = [!deck(x, y - 1), !deck(x + 1, y), !deck(x, y + 1), !deck(x - 1, y)],
    cv = document.createElement('canvas');
  cv.width = HW * 2;
  cv.height = HH * 2;
  const g = cv.getContext('2d');
  g.setTransform(HW, HH, -HW, HH, HW, 0);
  g.beginPath();
  g.rect(-0.02, -0.02, 1.04, 1.04);
  g.clip();
  // r runs along the walk, q across it
  const bar = (r, q, l, w) => (alongX ? g.fillRect(r, q, l, w) : g.fillRect(q, r, w, l)),
    R = alongX ? x : y,
    Q = alongX ? y : x,
    N = 4;
  for (let k = 0; k < N; k++) {
    const row = R * N + k,
      shift = Math.floor(hash2D(row, 5, 71) * 3),
      cell = Math.floor((Q + shift) / 3),
      start = cell * 3 - shift === Q,
      t = hash2D(row, cell, 73),
      c = t > 0.94 ? '#8d7a5a' : t < 0.06 ? '#574632' : ISLE.plank, // now and then a new board or a rotten one
      tone = 0.82 + hash2D(row, cell, 79) * 0.34;
    g.fillStyle = shade(c, +tone.toFixed(2));
    bar(k / N - 0.02, -0.02, 1 / N + 0.04, 1.04);
    // grain and scuffs
    for (let j = 0; j < 3; j++) {
      g.fillStyle = shade(c, +(tone * (hash2D(row, Q * 7 + j, 83) < 0.5 ? 0.86 : 1.1)).toFixed(2));
      bar((k + 0.2 + j * 0.24) / N, hash2D(row, Q * 5 + j, 89) * 0.6, 0.014, 0.25 + hash2D(row, Q * 3 + j, 97) * 0.4);
    }
    g.fillStyle = shade(ISLE.plank, 0.36);
    bar(k / N, -0.02, 0.028, 1.04);
    if (start) bar(k / N, 0, 1 / N, 0.03);
    // two nails where a board lies on a beam
    g.fillStyle = shade(ISLE.plank, 0.42);
    if (start) for (const n of [0.07, 0.16]) bar((k + 0.5) / N - 0.015, n, 0.03, 0.03);
  }
  const wear = valueNoise2D(x * 0.45, y * 0.45, 101); // where most feet go the boards are paler, elsewhere stained
  if (!edge.some(Boolean) && wear > 0.45) {
    g.fillStyle = 'rgba(196,172,128,0.10)';
    g.fillRect(-0.02, -0.02, 1.04, 1.04);
  }
  if (hash2D(x, y, 103) < 0.14) {
    g.fillStyle = 'rgba(16,12,9,0.2)';
    screenShape(g, 0.5, 0.5, [-16, 0, -6, -6, 9, -5, 17, 1, 5, 6, -9, 5]);
  }
  // an edge beam, with moss on it here and there
  edge.forEach((e, s) => {
    if (!e) return;
    const strip = (o, w, c) => {
      g.fillStyle = c;
      if (s === 0) g.fillRect(-0.02, o, 1.04, w);
      else if (s === 1) g.fillRect(1 - o - w, -0.02, w, 1.04);
      else if (s === 2) g.fillRect(-0.02, 1 - o - w, 1.04, w);
      else g.fillRect(o, -0.02, w, 1.04);
    };
    strip(-0.02, 0.16, '#5d4a31');
    strip(0.14, 0.03, '#2b2016');
    if (hash2D(x, y, 107 + s) < 0.4) {
      g.fillStyle = '#4b5a32';
      const at = hash2D(x, y, 109) * 0.6;
      if (s === 0) g.fillRect(at, 0, 0.3, 0.07);
      else if (s === 1) g.fillRect(0.93, at, 0.07, 0.3);
      else if (s === 2) g.fillRect(at, 0.93, 0.3, 0.07);
      else g.fillRect(0, at, 0.07, 0.3);
    }
  });
  return cv;
}
// the rope bridges' colours in this look
const ISLE_TONES = {
  '#a97c48': '#7d6646',
  '#8f6437': '#665035',
  '#b98d55': '#89724f',
  '#9c7040': '#745d3e',
  '#7f5830': '#594530',
  '#a8844f': '#7d6b4c',
  '#8a6636': '#6d5c40',
  '#c29a5e': '#93805c',
  '#c89c55': '#8a7655',
  '#f0d091': '#ab9871',
  '#7a5230': '#5b4630',
};
const islandTone = c => (islandLooks() && ISLE_TONES[c]) || c;
const islandPier = (x, y) => {
  const dk = deckAt(x, y);
  return dk && (!dk.rope || dk.boards) ? dk : null; // the end of a rope bridge can lie on a pier's boards
};
/** The picture of floor tile (x, y); null when the map doesn't have this look, undefined when it isn't painted yet. */
function islandFloor(t, x, y) {
  if (!islandLooks()) return null;
  const S = islandLook.shore,
    i = y * (MW + 1) + x;
  if (t === 11 && Math.min(S[i], S[i + 1], S[i + MW + 1], S[i + MW + 2]) > 5.9)
    return looseTex('water', ISLE.water[ISLE.water.length - 1][1], wangMask(x, y), hash2D(x, y, 227) < 0.5 ? 0 : 1);
  return islandTile(t, x, y);
}
// Every tile near a shore is its own picture. The oldest go when there are too many; the open sea shares a few.
const islandBaked = new Map(),
  ISLE_TILES = 3000,
  ISLE_BUDGET = 6; // ms of ground painted per frame; the rest shows its plain colour until its turn comes
let isleSpent = 0; // set back by render() every frame
function islandTile(t, x, y) {
  const i = y * MW + x;
  let c = islandBaked.get(i);
  if (c) return c;
  if (islandBaked.size >= ISLE_TILES) {
    const old = islandBaked.keys().next().value;
    islandBaked.delete(old);
    if (floorCanvas[old]) floorCanvas[old] = undefined;
  }
  if (t === 9 || islandPier(x, y)) c = islandPlanks(x, y);
  else {
    if (isleSpent > ISLE_BUDGET && !groundPainting && !devFreeze) return undefined;
    const t0 = performance.now();
    c = islandGround(x, y);
    isleSpent += performance.now() - t0;
  }
  if (c) c.keep = true;
  islandBaked.set(i, c);
  return c;
}
/** A plank walk or pier tile standing at height ez: open between its posts, with beams under the boards. */
function drawIslandWalk(x, y, ez, tex) {
  const top = ez * Z_PX,
    open = (a, b) => map[b * MW + a] !== 9 && !islandPier(a, b),
    s = open(x, y + 1),
    e = open(x + 1, y);
  if (s || e) {
    // painted once for each kind of edge: drawing the beams anew cost more than the boards
    const key = ['walkside', top, s && 1 + (x % 2), e && 1 + (y % 2)].join(),
      c = bake(key, 2 * HW + 8, 2 * HH + Math.ceil(top) + 12, HW + 4, Math.ceil(top) + 4, () =>
        walkSides(x % 2 === 0, y % 2 === 0, top, s, e)
      );
    ctx.drawImage(c, Math.round(sxOf(x, y)) - c.ox, Math.round(syOf(x, y)) - c.oy);
  }
  if (tex) stampFloor(tex, sxOf(x, y), syOf(x, y) - top);
}
/** The beams under the south (s) and east (e) edge of a walk tile, with a post under every other tile. */
function walkSides(postS, postE, top, s, e) {
  if (s) {
    prismAt(0, 0.9, 1, 0.94, 0, top - 4, '#000', '#17110c', '#17110c');
    if (postS) prismAt(0.1, 0.78, 0.3, 1, -3, top - 2, '#000', '#4a3826', '#594530');
    prismAt(0, 0.86, 1, 1, top - 8, 8, '#5d4a31', '#4a3826', '#5d4a31');
    line3(0, 1, 1, 1, top - 8);
  }
  if (e) {
    prismAt(0.9, 0, 0.94, 1, 0, top - 4, '#000', '#1d160f', '#1d160f');
    if (postE) prismAt(0.78, 0.1, 1, 0.3, -3, top - 2, '#000', '#4a3826', '#665038');
    prismAt(0.86, 0, 1, 1, top - 8, 8, '#5d4a31', '#4a3826', '#665038');
    line3(1, 1, 1, 0, top - 8);
  }
}
/**
 * Is raised walk tile (x, y) a plain part of the floor: walk of the same height on every side that shows or that it
 * reaches up over? Then it hides nothing, and is drawn with the ground (js/37-ground.js) instead of being sorted.
 */
function flatWalk(x, y) {
  const i = y * MW + x,
    ez = elev ? elev[i] : 0;
  if (map[i] !== 9 || !(ez > 0 && ez < 1) || x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || !islandLooks())
    return false;
  for (const j of [i - 1, i + 1, i - MW, i + MW, i - MW - 1]) if (map[j] !== 9 || elev[j] !== ez) return false;
  return true;
}
function line3(x0, y0, x1, y1, z) {
  ctx.strokeStyle = '#1b130d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sxOf(x0, y0), syOf(x0, y0) - z);
  ctx.lineTo(sxOf(x1, y1), syOf(x1, y1) - z);
  ctx.stroke();
  ctx.lineWidth = 1;
}
function drawIslandPier(dk) {
  drawIslandWalk(dk.x, dk.y, dk.z, islandTile(9, dk.x, dk.y));
}
/** The pieces of the map's `look`, each on whatever floor is under its middle. Called once the map is laid out. */
function furnishIslands(look) {
  for (const [id, x, y, rot = 0, tint = 0, state] of look.pieces) {
    if (!ensurePrefab(id)) continue;
    const def = PREFABS[id],
      tx = Math.floor(x + (rot % 2 ? def.d : def.w) / 2),
      ty = Math.floor(y + (rot % 2 ? def.w : def.d) / 2),
      dk = islandPier(tx, ty),
      onWalk = map[ty * MW + tx] === 9 || !!dk,
      z = dk ? dk.z : elevAt(tx, ty);
    addBuilding(id, x, y, rot, { tint, ...(state && { state }), ...(onWalk && { z, ghost: true, stand: true }) });
  }
  for (const [x, y] of look.grass)
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ])
      // prettier-ignore
      if (map[(y + dy) * MW + x + dx] === 0 && hash2D(x + dx, y + dy, 113) < 0.7) setPlant(x + dx, y + dy, 'tall_grass');
}
/** Work out what the ground is painted from, for the map that is on now. */
function readIslands(look) {
  const stands = [];
  for (const S of structures)
    for (const P of S.solids || []) {
      const xs = P.map(q => q[0]),
        ys = P.map(q => q[1]);
      stands.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
    }
  islandLook = { map, shore: islandShore(), paths: look.paths, stands };
  islandBaked.clear();
  // what the first look round shows is ready before the first frame
  const cx = Math.floor(ctrl.x),
    cy = Math.floor(ctrl.y);
  for (let d = 0; d < 15 && !devFreeze; d++)
    for (let y = cy - d; y <= cy + d; y++)
      for (let x = cx - d; x <= cx + d; x += Math.abs(y - cy) === d || !d ? 1 : 2 * d) {
        isleSpent = 0;
        if (x > 0 && y > 0 && x < MW - 1 && y < MH - 1) islandFloor(map[y * MW + x], x, y);
      }
}

// Resources are non-solid and use authored landing sites beside the rope walks.
let islandGather = null;
const islandGatherConfig = () => wavesMapId === 'islands' && waveMapNow()?.gathering;
function rotateIslandWreck() {
  const cfg = islandGatherConfig();
  if (!cfg || !islandGather || MP.role === 'guest') return;
  const [x, y] = cfg.wreckSites[(wave - 1) % cfg.wreckSites.length];
  islandGather.wreck = { x, y, progress: 0, done: false };
}
function washIslandPiles(clearedWave) {
  const w = clearedWave ?? wave;
  const cfg = islandGatherConfig();
  if (!cfg || !islandGather || MP.role === 'guest' || islandGather.clear === w) return;
  islandGather.clear = w;
  const nSites = cfg.pileSites.length;
  islandGather.piles = Array.from({ length: Math.min(cfg.piles, nSites) }, (_, i) => {
    const idx = ((((w - 1) * cfg.piles + i) % nSites) + nSites) % nSites;
    const [x, y] = cfg.pileSites[idx];
    return { x, y, hits: cfg.hits };
  });
}
function chopIslandPile(x, y) {
  const cfg = islandGatherConfig();
  if (!cfg || !islandGather || MP.role === 'guest') return false;
  const pile = islandGather.piles.find(p => p.x === x && p.y === y);
  if (!pile) return false;
  sfx('chop', pile);
  if (--pile.hits <= 0) {
    res.wood += cfg.woodPerPile;
    say(pile, '+' + cfg.woodPerPile + ' wood', UI.paper);
    islandGather.piles = islandGather.piles.filter(p => p !== pile);
  }
  return true;
}
function nearIslandWreck(m) {
  const cfg = islandGatherConfig(),
    w = islandGather?.wreck;
  return cfg && w && !w.done && m && m.hp > 0 && Math.hypot(m.x - w.x - 0.5, m.y - w.y - 0.5) <= cfg.salvageRange;
}
function tickIslandSalvage(dt) {
  const cfg = islandGatherConfig();
  if (!cfg || !islandGather?.wreck || MP.role === 'guest') return;
  if (
    !party.some(
      m =>
        nearIslandWreck(m) &&
        (m.netRemote ? m.netIn?.flags & 16 : m === ctrl && !invOpen && keys[KB.interact] && !nearDowned(m))
    )
  )
    return;
  const w = islandGather.wreck;
  w.progress = Math.min(cfg.salvageSeconds, w.progress + dt);
  if (w.progress < cfg.salvageSeconds) return;
  w.done = true;
  res.iron += cfg.wreckIron;
  res.wood += cfg.wreckWood;
  say(w, '+' + cfg.wreckIron + ' iron, +' + cfg.wreckWood + ' wood', UI.paper);
}
function queueIslandResources() {
  if (!islandGatherConfig() || !islandGather) return;
  function queue(p) {
    if (vis[p.y * MW + p.x]) dpush(p.x + p.y + 1).islandResource = p;
  }
  for (const p of islandGather.piles) queue(p);
  if (islandGather.wreck) queue(islandGather.wreck);
}
function drawIslandResource(p) {
  const z = elev[p.y * MW + p.x] * Z_PX;
  const board = (x, y, w, d, h, lift = 0) =>
    prismAt(p.x + x, p.y + y, p.x + x + w, p.y + y + d, z + lift * Z_PX, h * Z_PX, '#997556', '#604831', '#443426');
  if (p === islandGather.wreck) {
    board(-0.18, 0.08, 1.36, 0.7, 0.1);
    for (let i = 0; i < 3; i++) board(i * 0.45, 0.05, 0.09, 0.8, 0.2 + i * 0.08);
    board(-0.12, 0.05, 1.26, 0.12, 0.17, 0.18);
    if (nearIslandWreck(ctrl))
      label(
        p.x + 0.5,
        p.y + 0.5,
        z + 30 * ZS,
        'HOLD ' +
          keyName(KB.interact) +
          ' · SALVAGE ' +
          Math.floor((100 * p.progress) / islandGatherConfig().salvageSeconds) +
          '%'
      );
  } else {
    for (let i = 0; i < 3; i++) board(-0.1 + i * 0.06, 0.08 + i * 0.23, 1.12, 0.2, 0.17);
    board(0.28, 0.06, 0.2, 0.85, 0.18, 0.16);
    if (ctrl && Math.hypot(ctrl.x - p.x - 0.5, ctrl.y - p.y - 0.5) < 2)
      label(p.x + 0.5, p.y + 0.5, z + 26 * ZS, 'CHOP DRIFTWOOD');
  }
}
