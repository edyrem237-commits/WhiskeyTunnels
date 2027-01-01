// How water on the ground looks. The puddles of water magic that touch are one pool: a noisy field over the ground is
// traced into a ragged shoreline, with damp soil round it, darker water in the middle, a bank along the edge, sky on
// the surface and slow ripples. Its last seconds it fades, thinning from the edge while motes of mana rise from it. Frozen ones turn to cracked ice. Rain puddles
// (js/22-weather.js) use `ragged` for the same uneven outline. Drawing only: nothing here changes the run.
const POOL_STEP = 0.2, // tiles between the points the field is measured at
  POOL_LEVELS = { damp: 0.05, water: 0.3 }, // where the field counts as each
  POOL_REDRAW = 0.18, // seconds between new outlines while the water grows
  POOL_TIDY = 1, // and while it only loses puddles that have already faded from sight
  POOL_FADE = 5, // seconds a puddle takes to fade
  POOL_FADE_IN = 0.25,
  POOL_MASK = 4, // the fade is worked out at a quarter of the size
  PUDDLES_MOST = 130,
  POOL_LOOK = 0.6, // how wide the water is drawn, as a share of a puddle's reach; the damp soil keeps all of it
  POOL_DRY = 1; // seconds a shallow puddle's water takes to draw in, before only its damp soil is left
const POOLS = { sign: '', n: 0, at: 0, zoom: 0, groups: [], pics: [], mask: null, blob: null }; // the outlines in use and their pictures

/** Smooth noise from -1 to 1, fixed to the ground. */
function groundNoise(x, y, k) {
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx0 = x - x0,
    fy0 = y - y0,
    u = fx0 * fx0 * (3 - 2 * fx0),
    v = fy0 * fy0 * (3 - 2 * fy0),
    a = puddleHash(x0, y0, k),
    b = puddleHash(x0 + 1, y0, k),
    c = puddleHash(x0, y0 + 1, k),
    d = puddleHash(x0 + 1, y0 + 1, k);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

/** How much of a puddle is left to see, 1 to 0, with `t` seconds to go. */
function fading(t) {
  const k = clamp(t / POOL_FADE, 0, 1);
  return k * k * (3 - 2 * k);
}
/** The same for one spot of a pool: a puddle, or a soaked tile. */
const spotLeft = s =>
  s.p
    ? fading(s.p.t) * (s.p.at === undefined ? 1 : clamp((time - s.p.at) / POOL_FADE_IN, 0, 1))
    : fading(wetTiles.get(s.i) || 0);

/** How wide a puddle's water is drawn. One with `dries` loses its water that many seconds after it fell, unless iced. */
function waterWidth(p) {
  const left = p.dries && !(p.iceUntil > time) ? clamp((p.at + p.dries - time) / POOL_DRY, 0, 1) : 1;
  return p.r * POOL_LOOK * left;
}

/** The magic goes back out of the water as it fades: motes of mana that drift up. */
function fadingMotes(dt) {
  for (const p of puddles) {
    if (p.t > POOL_FADE || p.iceUntil > time || Math.random() > dt * 1.5) continue;
    const a = Math.random() * 6.283,
      d = Math.sqrt(Math.random()) * p.r * POOL_LOOK,
      x = p.x + Math.cos(a) * d,
      y = p.y + Math.sin(a) * d,
      life = fxRand(0.9, 1.7);
    if (!seen || !seen[Math.floor(y) * MW + Math.floor(x)] || solidAt(x, y)) continue;
    fxAdd({ kind: 'mote', x, y, gz: surfaceZAt(x, y), z: 1, vx: fxRand(-0.15, 0.15), vy: fxRand(-0.15, 0.15), vz: fxRand(14, 34), sz: fxRand(2.4, 4.6), c: MOTE_COLS[Math.floor(Math.random() * 3)], cross: true, t: life, dur: life }); // prettier-ignore
  }
}
const MOTE_COLS = ['#5fb4ff', '#8fe4ff', '#e2f8ff'];

/** Traces pools on one level of the ground: `spots` are { x, y, r, w }, r for the damp soil and w for the water. */
function tracePool(spots, z) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of spots) {
    const R = p.r * 1.9 + 0.3;
    x0 = Math.min(x0, p.x - R);
    y0 = Math.min(y0, p.y - R);
    x1 = Math.max(x1, p.x + R);
    y1 = Math.max(y1, p.y + R);
  }
  // on a fixed raster, so a pool that grows keeps the shoreline it has
  const G = POOL_STEP,
    gx = Math.floor(x0 / G),
    gy = Math.floor(y0 / G),
    w = Math.ceil(x1 / G) - gx + 2,
    h = Math.ceil(y1 / G) - gy + 2,
    dry = new Float32Array(w * h).fill(1), // how far each point is from being water, 1 is bone dry
    dryDamp = new Float32Array(w * h).fill(1),
    rough = new Float32Array(w * h); // how ragged the shore is at each point, worked out once
  for (const p of spots) {
    const R = p.r * 1.5,
      reach = R * 1.35;
    for (let j = Math.floor((p.y - reach) / G) - gy; j <= Math.ceil((p.y + reach) / G) - gy; j++)
      for (let i = Math.floor((p.x - reach) / G) - gx; i <= Math.ceil((p.x + reach) / G) - gx; i++) {
        if (i < 1 || j < 1 || i >= w - 1 || j >= h - 1) continue;
        const wx = (i + gx) * G,
          wy = (j + gy) * G,
          k = j * w + i;
        if (!rough[k])
          rough[k] = (1 + 0.36 * groundNoise(wx * 1.4, wy * 1.4, 11) + 0.22 * groundNoise(wx * 3.7, wy * 3.7, 12)) ** 2;
        const q = ((wx - p.x) ** 2 + (wy - p.y) ** 2) / (R * R * rough[k]);
        if (q >= 1) continue;
        const left = 1 - (1 - q) * (1 - q);
        dryDamp[j * w + i] *= left;
        const inner = p.w > 0 ? q * (p.r / p.w) ** 2 : 1;
        if (inner < 1) dry[j * w + i] *= 1 - (1 - inner) * (1 - inner);
      }
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      if (dryDamp[j * w + i] === 1) continue;
      const tx = Math.floor((i + gx) * G),
        ty = Math.floor((j + gy) * G);
      // not over an edge, up a wall, onto open water or where nobody has been
      if (elevAt(tx, ty) !== z || !seen[ty * MW + tx] || tileAt(tx, ty) === 11 || solidAtFor(tx + 0.5, ty + 0.5, z))
        dry[j * w + i] = dryDamp[j * w + i] = 1;
    }
  const at = (field, level) => outline(field, 1 - level, w, h, gx, gy);
  return {
    z,
    damp: at(dryDamp, POOL_LEVELS.damp).fill,
    ...at(dry, POOL_LEVELS.water),
  };
}

/** Everything below `level` as a filled path, and its edge as another, in unscrolled screen pixels. */
function outline(field, level, w, h, gx, gy) {
  const fill = new Path2D(),
    edge = new Path2D(),
    G = POOL_STEP,
    X = (i, j) => (i + gx - j - gy) * G * HW,
    Y = (i, j) => (i + gx + j + gy) * G * HH;
  for (let j = 0; j < h - 1; j++) {
    let run = -1; // start of a row of cells that are all water
    for (let i = 0; i < w; i++) {
      const k = j * w + i,
        last = i === w - 1,
        a = last ? 1 : field[k],
        b = last ? 1 : field[k + 1],
        c = last ? 1 : field[k + w + 1],
        d = last ? 1 : field[k + w],
        n = (a < level ? 1 : 0) + (b < level ? 1 : 0) + (c < level ? 1 : 0) + (d < level ? 1 : 0);
      if (n === 4) {
        if (run < 0) run = i;
        continue;
      }
      if (run >= 0) {
        fill.moveTo(X(run, j), Y(run, j));
        fill.lineTo(X(i, j), Y(i, j));
        fill.lineTo(X(i, j + 1), Y(i, j + 1));
        fill.lineTo(X(run, j + 1), Y(run, j + 1));
        fill.closePath();
        run = -1;
      }
      if (!n) continue;
      const corners = [
        [i, j, a],
        [i + 1, j, b],
        [i + 1, j + 1, c],
        [i, j + 1, d],
      ];
      let first = true,
        cut = null,
        entered = null;
      const to = (x, y) => {
        if (first) fill.moveTo(X(x, y), Y(x, y));
        else fill.lineTo(X(x, y), Y(x, y));
        first = false;
      };
      for (let q = 0; q < 4; q++) {
        const [px, py, pv] = corners[q],
          [qx, qy, qv] = corners[(q + 1) % 4];
        if (pv < level) to(px, py);
        if (pv < level === qv < level) continue;
        const f = (level - pv) / (qv - pv),
          x = px + (qx - px) * f,
          y = py + (qy - py) * f;
        to(x, y);
        // the edge goes from where the water is left to where it is entered again
        if (pv < level) cut = [x, y];
        else if (cut) {
          edge.moveTo(X(cut[0], cut[1]), Y(cut[0], cut[1]));
          edge.lineTo(X(x, y), Y(x, y));
          ((cut = null), (entered = null));
        } else entered = [x, y];
      }
      if (cut && entered) {
        edge.moveTo(X(cut[0], cut[1]), Y(cut[0], cut[1]));
        edge.lineTo(X(entered[0], entered[1]), Y(entered[0], entered[1]));
      }
      fill.closePath();
    }
  }
  return { fill, edge };
}

/** Puddles and soaked ground of water magic, in the floor pass. */
function drawPuddles(x0, x1, y0, y1) {
  if (!puddles.length && !wetTiles.size) return;
  const shown = (x, y) => x >= x0 - 2 && x <= x1 + 2 && y >= y0 - 2 && y <= y1 + 2;
  let sum = 0,
    n = 0;
  for (const p of puddles)
    if (shown(p.x, p.y)) {
      n++;
      sum += p.x * 3.1 + p.y * 7.7 + p.r * 13 + waterWidth(p) * 11 + (p.iceUntil > time ? 5.3 : 0);
    }
  for (const i of wetTiles.keys())
    if (shown(i % MW, (i / MW) | 0)) {
      n++;
      sum += i * 0.37;
    }
  const sign = n + '|' + sum.toFixed(2) + '|' + HW + '|' + MW,
    now = time;
  if (
    sign !== POOLS.sign &&
    (now - POOLS.at > (n < POOLS.n ? POOL_TIDY : POOL_REDRAW) ||
      now < POOLS.at ||
      HW !== POOLS.zoom ||
      !POOLS.groups.length)
  ) {
    POOLS.sign = sign;
    POOLS.n = n;
    POOLS.at = now;
    POOLS.zoom = HW;
    const by = new Map(); // pools by height, water apart from ice
    const add = (x, y, r, w, ice, from) => {
      const z = elevAt(Math.floor(x), Math.floor(y)),
        key = z * 2 + (ice ? 1 : 0);
      if (!by.has(key)) by.set(key, { z, ice, spots: [] });
      by.get(key).spots.push({ x, y, r, w, ...from });
    };
    for (const p of puddles) if (shown(p.x, p.y)) add(p.x, p.y, p.r, waterWidth(p), p.iceUntil > time, { p });
    for (const i of wetTiles.keys())
      if (shown(i % MW, (i / MW) | 0)) add((i % MW) + 0.5, ((i / MW) | 0) + 0.5, 0.7, 0, false, { i });
    POOLS.groups = [...by.values()]
      .sort((a, b) => (a.ice ? 1 : 0) - (b.ice ? 1 : 0))
      .map(g => ({ ...tracePool(g.spots, g.z), ice: g.ice, spots: g.spots }));
    POOLS.groups.forEach(paintPool);
  }
  if (n) for (const g of POOLS.groups) drawWaterPool(g);
}

/** The still part of a pool, painted once for each new outline: soil, water and edge. */
function paintPool(g, n) {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of g.spots) {
    const x = (p.x - p.y) * HW,
      y = (p.x + p.y) * HH,
      R = p.r * 2.1 + 0.2;
    x0 = Math.min(x0, x - R * HW * 1.42);
    x1 = Math.max(x1, x + R * HW * 1.42);
    y0 = Math.min(y0, y - R * HH * 1.42);
    y1 = Math.max(y1, y + R * HH * 1.42);
  }
  g.x = Math.floor(x0);
  g.y = Math.floor(y0);
  const pair = (POOLS.pics[n] = POOLS.pics[n] || [0, 1].map(() => document.createElement('canvas'))),
    pic = pair[0],
    c = pic.getContext('2d');
  pic.width = Math.ceil(x1 - g.x); // also wipes it
  pic.height = Math.ceil(y1 - g.y);
  g.pic = pic;
  g.shown = pair[1]; // the same with the fade taken out of it
  g.fadedAt = -1;
  c.translate(-g.x, -g.y);
  c.lineCap = 'round';
  const paint = (path, col, alpha) => {
    c.globalAlpha = alpha;
    c.fillStyle = col;
    c.fill(path);
  };
  const rim = (col, alpha, width, dy) => {
    c.translate(0, dy);
    c.globalAlpha = alpha;
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke(g.edge);
    c.translate(0, -dy);
  };
  paint(g.damp, '#0c1410', 0.4);
  // a thin film on the ground: the soil shows through, and there is no depth or bank shadow
  paint(g.fill, g.ice ? '#6f9db8' : '#5aa0c4', g.ice ? 0.55 : 0.36);
  c.clip(g.fill);
  rim('#cfeeff', 0.28, 1.2 * ZS, 0);
}

/** A soft round spot, solid out to two thirds. */
function poolBlob() {
  if (POOLS.blob) return POOLS.blob;
  const pic = (POOLS.blob = document.createElement('canvas')),
    c = pic.getContext('2d');
  pic.width = pic.height = 64;
  const shade = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, '#000');
  shade.addColorStop(0.66, '#000');
  shade.addColorStop(1, '#0000');
  c.fillStyle = shade;
  c.fillRect(0, 0, 64, 64);
  return pic;
}

/** Thins the pool's picture where its puddles are fading, so it goes evenly and from the edge inwards. */
function fadePool(g) {
  if (time >= g.fadedAt && time - g.fadedAt < 0.05 && g.fadedAt >= 0) return;
  let changed = g.fadedAt < 0;
  g.fadedAt = time;
  for (const p of g.spots) {
    const left = spotLeft(p);
    if (left !== p.left) changed = true;
    p.left = left;
  }
  if (!changed) return;
  const mask = (POOLS.mask = POOLS.mask || document.createElement('canvas')),
    c = mask.getContext('2d'),
    { pic, shown } = g;
  mask.width = Math.ceil(pic.width / POOL_MASK); // also wipes it
  mask.height = Math.ceil(pic.height / POOL_MASK);
  c.scale(1 / POOL_MASK, 1 / POOL_MASK);
  c.translate(-g.x, -g.y);
  for (const p of g.spots) {
    if (p.left <= 0.004) continue;
    const w = p.r * (1.5 + p.left) * HW * 1.42,
      h = w * (HH / HW);
    c.globalAlpha = p.left;
    c.drawImage(poolBlob(), (p.x - p.y) * HW - w, (p.x + p.y) * HH - h, w * 2, h * 2);
  }
  shown.width = pic.width;
  shown.height = pic.height;
  const s = shown.getContext('2d');
  s.drawImage(pic, 0, 0);
  s.globalCompositeOperation = 'destination-in';
  s.drawImage(mask, 0, 0, mask.width * POOL_MASK, mask.height * POOL_MASK);
}

function drawWaterPool(g) {
  fadePool(g);
  const day = 1 - 0.65 * nightFactor();
  ctx.save();
  ctx.translate(VW / 2 - camSX, VH / 2 - camSY - g.z * Z_PX);
  ctx.lineCap = 'round';
  ctx.drawImage(g.shown, g.x, g.y);
  if (g.ice) drawIceTop(g, day);
  else drawWaterTop(g, day);
  // out of sight it is as dark as the ground round it
  const dim = new Map(); // darkness in steps -> tiles
  for (const [i, spots] of poolTiles(g)) {
    const dark = 1 - fogA(visFade[i]);
    if (dark < 0.04) continue;
    let left = 0;
    for (const p of spots) left = Math.max(left, p.left);
    const step = Math.round(dark * left * 12);
    if (!step) continue;
    if (!dim.has(step)) dim.set(step, []);
    dim.get(step).push(i);
  }
  if (dim.size) ctx.clip(g.fill);
  ctx.fillStyle = '#060807';
  for (const [step, tiles] of dim) {
    ctx.globalAlpha = step / 12;
    ctx.beginPath();
    for (const i of tiles) {
      const x = ((i % MW) - ((i / MW) | 0)) * HW,
        y = ((i % MW) + ((i / MW) | 0)) * HH;
      ctx.moveTo(x, y);
      ctx.lineTo(x + HW, y + HH);
      ctx.lineTo(x, y + 2 * HH);
      ctx.lineTo(x - HW, y + HH);
    }
    ctx.fill();
  }
  ctx.restore();
}

/** The tiles a pool can lie on, each with the spots that reach it. */
function poolTiles(g) {
  if (g.tiles) return g.tiles;
  g.tiles = new Map();
  for (const p of g.spots)
    for (let y = Math.floor(p.y - 1); y <= p.y + 1; y++)
      for (let x = Math.floor(p.x - 1); x <= p.x + 1; x++) {
        if (x < 0 || y < 0 || x >= MW || y >= MH) continue;
        const i = y * MW + x,
          at = g.tiles.get(i);
        if (at) at.push(p);
        else g.tiles.set(i, [p]);
      }
  return g.tiles;
}

/** One number from 0 to 1 for a puddle, always the same for it. */
const spotSeed = (p, k) => puddleHash(Math.round(p.x * 10), Math.round(p.y * 10), k);

/**
 * Sky on the water: broken bands of light that drift, and rings that spread now and then. Everything of one kind is
 * one path: drawing inside a clip costs by the call.
 */
function drawWaterTop(g, day) {
  const each = fn => {
    ctx.beginPath();
    for (const p of g.spots)
      if (p.w > 0 && p.left > 0.05) fn(p, spotSeed(p, 21), (p.x - p.y) * HW, (p.x + p.y) * HH, p.w * p.left * HW);
  };
  // bands in two sets, one brightening while the other fades
  ctx.fillStyle = '#a9dbf5';
  for (let set = 0; set < 2; set++) {
    each((p, h, x, y, r) => {
      if (h * 2 >= 1 !== (set === 1)) return;
      const q = (h * 7) % 1,
        bx = x + (q - 0.5) * r + Math.sin(time * 0.6 + h * 20) * 3 * ZS,
        by = y - r * 0.16 + (((h * 31) % 1) - 0.5) * r * 0.4,
        w = r * (0.3 + q * 0.35);
      ctx.moveTo(bx + w, by);
      ctx.ellipse(bx, by, w, Math.max(1, r * 0.055), 0, 0, 6.283);
      ctx.moveTo(bx + r * 0.47, by + r * 0.12);
      ctx.ellipse(bx + r * 0.25, by + r * 0.12, r * 0.22, Math.max(0.8, r * 0.035), 0, 0, 6.283);
    });
    ctx.globalAlpha = (0.2 + 0.12 * Math.sin(time * 1.3 + set * 3.14)) * day;
    ctx.fill();
  }
  // small hard glints
  each((p, h, x, y, r) => {
    const w = 6 * ZS * Math.sin(time * 1.9 + h * 60);
    if (h > 0.55 && w > 0) ctx.rect(x + (((h * 7) % 1) - 0.5) * r - w / 2, y - r * 0.2, w, 1.3 * ZS);
  });
  ctx.globalAlpha = 0.6 * day;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // rings
  each((p, h, x, y, r) => {
    const cycle = time * 0.35 + h * 9,
      ph = cycle % 1;
    if (puddleHash(Math.floor(cycle), Math.round(p.x * 10), 22) > 0.3) return;
    const w = r * ph * 0.9 + 1;
    ctx.moveTo(x + (h - 0.5) * r + w, y);
    ctx.ellipse(x + (h - 0.5) * r, y, w, w / 2, 0, 0, 6.283);
  });
  ctx.globalAlpha = 0.24 * day;
  ctx.strokeStyle = '#d3effc';
  ctx.lineWidth = 1.1 * ZS;
  ctx.stroke();
}

/** A few thin cracks on frozen water. */
function drawIceTop(g, day) {
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const p of g.spots) {
    if (spotSeed(p, 32) > 0.3 || p.left < 0.5) continue;
    const r = p.w * HW;
    let a = spotSeed(p, 33) * 6.283,
      x = (p.x - p.y) * HW,
      y = (p.x + p.y) * HH;
    ctx.moveTo(x, y);
    for (let i = 0; i < 3; i++) {
      a += (spotSeed(p, 34 + i) - 0.5) * 1.3;
      x += Math.cos(a) * r * 0.38;
      y += Math.sin(a) * r * 0.19;
      ctx.lineTo(x, y);
    }
  }
  ctx.globalAlpha = 0.6 * day;
  ctx.strokeStyle = '#d9eef8';
  ctx.lineWidth = 1.1 * ZS;
  ctx.stroke();
}

/** Adds an uneven round outline to the path, for a puddle that stands alone. */
function ragged(x, y, r, seed) {
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.283,
      s = seed * 6.283,
      k = r * (1 + 0.24 * Math.sin(a * 2 + s) + 0.14 * Math.sin(a * 3 + s * 3) + 0.08 * Math.sin(a * 5 + s * 7)),
      px = x + Math.cos(a) * k,
      py = y + Math.sin(a) * k * 0.5;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
