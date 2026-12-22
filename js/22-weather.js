// Weather visuals: layered rain with wind gusts, ground splashes and ripples, puddles that build up while it rains,
// a scrolling rain-sheet texture for density, lightning flicker with a forked bolt, and windy-day streaks and leaves.
//
// How it stays cheap (zombie mode can have thousands of entities on screen):
// - Every particle lives in preallocated typed arrays (no per-frame allocation, no GC spikes).
// - Each drop is one line segment along its own velocity (a motion-blur streak), and every depth layer is a single
//   batched path, so heavy rain is about 5 stroke() calls. Splashes and ripples are batched the same way.
// - Most of the visible density comes from two pre-rendered streak tiles drawn as a skewed, scrolling sheet,
//   not from more particles.
// - Drops pick a landing point on the visible ground first and fall onto it from above, so rain covers the screen
//   evenly and every splash is where a drop actually hit.
// Simulation state (intensity, wind, gusts, wetness) is advanced in tickWeatherFx from the update loop with
// Math.random, so visuals never touch the seeded world rnd().

const RAIN_MAX = 900,
  SPLASH_MAX = 360,
  STREAK_MAX = 72,
  LEAF_MAX = 36;
const rainX = new Float32Array(RAIN_MAX), // head position (screen px)
  rainY = new Float32Array(RAIN_MAX),
  rainG = new Float32Array(RAIN_MAX), // landing screen y
  rainV = new Float32Array(RAIN_MAX), // fall speed px/s
  rainD = new Float32Array(RAIN_MAX), // depth 0 far .. 1 near
  rainW = new Float32Array(RAIN_MAX); // per-drop wind jitter
let rainN = 0;
const spX = new Float32Array(SPLASH_MAX),
  spY = new Float32Array(SPLASH_MAX),
  spAge = new Float32Array(SPLASH_MAX),
  spLife = new Float32Array(SPLASH_MAX),
  spSize = new Float32Array(SPLASH_MAX),
  spKind = new Uint8Array(SPLASH_MAX); // 0 splash, 1 ripple on water
let spN = 0;
const stX = new Float32Array(STREAK_MAX),
  stY = new Float32Array(STREAK_MAX),
  stL = new Float32Array(STREAK_MAX),
  stS = new Float32Array(STREAK_MAX),
  stAge = new Float32Array(STREAK_MAX),
  stLife = new Float32Array(STREAK_MAX);
let stN = 0;
const lfX = new Float32Array(LEAF_MAX),
  lfY = new Float32Array(LEAF_MAX),
  lfS = new Float32Array(LEAF_MAX),
  lfP = new Float32Array(LEAF_MAX),
  lfC = new Uint8Array(LEAF_MAX);
let lfN = 0;
let wxLastT = -1,
  wxCamX = 0,
  wxCamY = 0,
  wxBoltId = -1,
  wxBolt = null,
  wxSheets = null;
const RAIN_TARGET = { rainy: 0.6, thunder: 1 };
const WIND_BASE = { sunny: 0.04, rainy: 0.12, thunder: 0.3, windy: 0.7 };

/** Advance rain intensity, gusts, wind and ground wetness. Called every simulation frame. */
function tickWeatherFx(dt) {
  const w = weather,
    wt = w.type;
  const target = RAIN_TARGET[wt] || 0;
  // slow surges: a shower thickens and thins on its own instead of holding one flat density
  const surge = 0.78 + 0.22 * Math.sin(w.windPhase * 0.19 + 1.3) * Math.sin(w.windPhase * 0.071 + 0.4);
  const goal = target * surge;
  w.rain += (goal - w.rain) * Math.min(1, dt * (goal > w.rain ? 0.5 : 0.3));
  if (!target && w.rain < 0.004) w.rain = 0;
  w.ripT += dt * (0.9 + w.rain);
  w.wet = clamp(w.wet + (w.rain > 0.15 ? dt / 45 : -dt / 120), 0, 1);
  // gusts: random events with a smooth rise and fall, more often and longer on windy days
  w.gustT -= dt;
  w.gustAge += dt;
  if (w.gustT <= 0) {
    const windy = wt === 'windy';
    w.gustLen = 1.4 + Math.random() * (windy ? 3.5 : 2.5);
    w.gustT = w.gustLen + (windy ? 1.5 : 3) + Math.random() * (windy ? 4 : 8);
    w.gustAge = 0;
    w.gustPeak = 0.45 + Math.random() * 0.75;
  }
  const g = w.gustAge < w.gustLen ? Math.sin((Math.PI * w.gustAge) / w.gustLen) ** 2 * w.gustPeak : 0;
  const flutter = 0.05 * Math.sin(w.windPhase * 1.7) + 0.035 * Math.sin(w.windPhase * 4.1 + 2);
  const goalW = w.windDir * ((WIND_BASE[wt] || 0) + g * (wt === 'sunny' ? 0.15 : 0.55) + flutter);
  w.wind += (goalW - w.wind) * Math.min(1, dt * 1.8);
  w.gust = g;
}

/** Called when the weather type changes: new prevailing wind direction. */
function rollWeatherWind() {
  weather.windDir = Math.random() < 0.5 ? -1 : 1;
}

/** Jump straight to the current weather's look (dev-test and test hooks, so a screenshot shows it at once). */
function snapWeatherFx() {
  weather.rain = RAIN_TARGET[weather.type] || 0;
  weather.wind = weather.windDir * (WIND_BASE[weather.type] || 0);
  if (weather.rain) weather.wet = Math.max(weather.wet, 0.7);
  rainN = 0;
  wxLastT = -1;
}

// The two rain sheets: far (fine and dense) and near (longer, sparser, scaled up 1.6x).
const RAIN_SHEETS = [
  { sc: 1, n: 150, len0: 10, len1: 24, alpha: 0.55, width: 1, spd: 760, par: 0.85, a: 0.42 },
  { sc: 1.6, n: 26, len0: 26, len1: 52, alpha: 0.5, width: 1.5, spd: 1350, par: 1, a: 0.3 },
];
const RAIN_SLANT_STEP = 0.04; // slant is rounded to this step; tiles are cached per step
const RAIN_SLANT_CACHE = 6; // tiles kept (gusts move between a few neighbouring steps)
let wxSheetSeeds = null;
const wxSheetCache = new Map();

/** Where the streaks of both sheets sit: x, y and length of each, fixed for the session. */
function rainSeeds() {
  if (!wxSheetSeeds)
    wxSheetSeeds = RAIN_SHEETS.map(d => {
      const P = new Float32Array(d.n * 3);
      for (let i = 0; i < d.n; i++) {
        P[i * 3] = Math.floor(Math.random() * 256) + 0.5;
        P[i * 3 + 1] = Math.random() * 256;
        P[i * 3 + 2] = d.len0 + Math.random() * (d.len1 - d.len0);
      }
      return P;
    });
  return wxSheetSeeds;
}
/**
 * A tileable streak tile for the far sheet at the given wind slant (x shift per px of fall), as a repeating pattern.
 * Streak positions are fixed per sheet; only the slant changes, so switching tiles is invisible.
 */
function rainSheet(slant) {
  const step = Math.round(slant / RAIN_SLANT_STEP),
    cache = wxSheetCache;
  let hit = cache.get(step);
  if (hit) {
    // keep recently used tiles at the end (oldest first out)
    cache.delete(step);
    cache.set(step, hit);
    return hit;
  }
  const d = RAIN_SHEETS[0],
    lean = step * RAIN_SLANT_STEP,
    T = Math.round(256 * d.sc),
    P = rainSeeds()[0];
  const c = document.createElement('canvas');
  c.width = c.height = T;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  g.scale(T / 256, T / 256);
  g.strokeStyle = 'rgba(205,222,240,' + d.alpha + ')';
  g.lineWidth = d.width;
  g.beginPath();
  for (let i = 0; i < d.n; i++) {
    const x = P[i * 3],
      y = P[i * 3 + 1],
      l = P[i * 3 + 2];
    // wrapped copies in both directions so the slanted tile has no seam
    for (let oy = -256; oy <= 0; oy += 256)
      for (let ox = -256; ox <= 256; ox += 256) {
        const x0 = x + ox + lean * y; // same x as the original, so a streak crossing an edge lines up
        g.moveTo(x0, y + oy);
        g.lineTo(x0 + lean * l, y + oy + l);
      }
  }
  g.stroke();
  hit = { lean, pat: /** @type {CanvasPattern} */ (ctx.createPattern(c, 'repeat')) };
  cache.set(step, hit);
  if (cache.size > RAIN_SLANT_CACHE) cache.delete(cache.keys().next().value);
  return hit;
}

function spawnDrop(i, scatter) {
  const d = Math.random() ** 1.5; // more far drops than near ones
  const v = (820 + 1000 * d) * (0.88 + Math.random() * 0.24);
  const gx = -60 + Math.random() * (VW + 120),
    gy = -10 + Math.random() * (VH + 30);
  const h = 160 + Math.random() * 260; // fall height in screen px above the landing point
  const p = scatter ? Math.random() : 0;
  const wj = (Math.random() - 0.5) * 0.14;
  const lean = weather.wind + wj;
  rainX[i] = gx - lean * h * (1 - p);
  rainY[i] = gy - h * (1 - p);
  rainG[i] = gy;
  rainV[i] = v;
  rainD[i] = d;
  rainW[i] = wj;
}

function addSplash(x, y, kind, size) {
  if (spN >= SPLASH_MAX) return;
  const i = spN++;
  spX[i] = x;
  spY[i] = y;
  spAge[i] = 0;
  spKind[i] = kind;
  spSize[i] = size;
  spLife[i] = kind ? 0.55 + Math.random() * 0.35 : 0.2 + Math.random() * 0.14;
}

function landDrop(i) {
  const d = rainD[i];
  if (d < 0.18 || Math.random() > 0.8) return; // the faintest, farthest drops vanish into the ground
  const x = rainX[i],
    y = rainG[i];
  const wp = screenToWorld(x, y);
  const tx = Math.floor(wp.x),
    ty = Math.floor(wp.y);
  if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) return;
  const idx = ty * MW + tx;
  if (!seen[idx]) return; // no splashes on unexplored fog
  const t = map[idx];
  if (t === 11) addSplash(x, y, 1, 0.7 + d * 0.9);
  else addSplash(x, y, 0, 0.6 + d * 0.8);
}

function drawRain(dt, dcx, dcy, nf) {
  const r = weather.rain,
    wind = weather.wind;
  const dim = 1 - 0.55 * nf;
  // overcast: the world darkens and cools as the rain gets heavier
  if (r > 0.01) {
    ctx.fillStyle = 'rgba(16,26,40,' + (0.2 * r * (1 - 0.6 * nf)).toFixed(3) + ')';
    ctx.fillRect(0, 0, VW, VH);
  }
  // rain sheets: slanted along the wind, scrolling at two speeds, world-anchored so they slide with the camera.
  // Each sheet is one repeating-pattern fill of a tile whose streaks are already drawn at the current slant
  // (rainSheet caches one tile per slant step), so the fill is a plain, unskewed, whole-pixel copy, the browser's
  // fastest full-screen path. Skewing the canvas instead made every pixel resample and cost about 13 ms a frame.
  // The near sheet has so few streaks that stroking them as one path beats a second full-screen fill.
  if (r > 0.02) {
    const at = (s, lean, T) => {
      // scrolling down the streaks' slant: x moves with y by the slant, as the skewed sheets did
      const { spd, par } = RAIN_SHEETS[s],
        ry = camSY * par - time * spd;
      return [Math.round((((-(camSX * par) - lean * ry) % T) + T) % T) - T, Math.round(((-ry % T) + T) % T) - T];
    };
    const far = rainSheet(wind),
      [fx, fy] = at(0, far.lean, 256);
    ctx.save();
    ctx.globalAlpha = RAIN_SHEETS[0].a * r * dim;
    ctx.translate(fx, fy);
    ctx.fillStyle = far.pat;
    ctx.fillRect(0, 0, VW + 256, VH + 256);
    ctx.restore();
    const N = RAIN_SHEETS[1],
      T = Math.round(256 * N.sc),
      lean = wind * (0.9 + 0.1 * N.sc),
      [nx, ny] = at(1, lean, T),
      P = rainSeeds()[1];
    ctx.globalAlpha = N.a * N.alpha * r * dim;
    ctx.strokeStyle = 'rgb(205,222,240)';
    ctx.lineWidth = N.width * N.sc;
    ctx.beginPath();
    for (let i = 0; i < N.n; i++) {
      const y0 = P[i * 3 + 1] * N.sc,
        l = P[i * 3 + 2] * N.sc,
        x0 = P[i * 3] * N.sc + lean * y0;
      for (let y = ny + y0; y < VH; y += T)
        for (let x = nx + (x0 % T); x < VW + T; x += T) {
          ctx.moveTo(x, y);
          ctx.lineTo(x + lean * l, y + l);
        }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // drops: keep the pool at the target size, move, land, respawn
  const want = Math.min(RAIN_MAX, Math.round(RAIN_MAX * r * Math.min(1.3, (VW * VH) / (1600 * 900))));
  const fresh = rainN === 0;
  while (rainN < want) spawnDrop(rainN++, fresh || Math.random() < 0.5);
  for (let i = 0; i < rainN; i++) {
    const par = 0.85 + 0.15 * rainD[i];
    rainX[i] -= dcx * par;
    rainY[i] -= dcy * par;
    rainG[i] -= dcy * par;
    const v = rainV[i];
    rainY[i] += v * dt;
    rainX[i] += (wind + rainW[i]) * v * dt;
    if (rainY[i] >= rainG[i]) {
      landDrop(i);
      if (rainN > want) {
        // thinning out: retire this drop by swapping the last live one into its slot
        const j = --rainN;
        rainX[i] = rainX[j];
        rainY[i] = rainY[j];
        rainG[i] = rainG[j];
        rainV[i] = rainV[j];
        rainD[i] = rainD[j];
        rainW[i] = rainW[j];
        i--;
      } else spawnDrop(i, false);
    }
  }
  if (rainN) {
    // three depth layers, one batched path each: far drops thin, pale and short; near drops brighter and longer
    const LAYERS = [
      { d0: 0, d1: 0.34, lw: 1, col: '#8aa3bd', a: 0.42, blur: 0.016 },
      { d0: 0.34, d1: 0.7, lw: 1, col: '#a9c1d8', a: 0.6, blur: 0.02 },
      { d0: 0.7, d1: 1.01, lw: 2, col: '#cfe0f0', a: 0.75, blur: 0.024 },
    ];
    ctx.lineCap = 'butt';
    for (const { d0, d1, lw, col, a, blur } of LAYERS) {
      ctx.globalAlpha = a * dim * Math.min(1, 0.4 + r);
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < rainN; i++) {
        const d = rainD[i];
        if (d < d0 || d >= d1) continue;
        const v = rainV[i],
          bl = blur * (0.8 + d * 0.6);
        const x = rainX[i],
          y = rainY[i];
        ctx.moveTo(x, y);
        ctx.lineTo(x - (wind + rainW[i]) * v * bl, y - v * bl);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawSplashes(dt, dcx, dcy, nf) {
  if (!spN) return;
  const dim = 1 - 0.5 * nf;
  for (let i = 0; i < spN; i++) {
    spX[i] -= dcx;
    spY[i] -= dcy;
    spAge[i] += dt;
    if (spAge[i] >= spLife[i]) {
      const j = --spN;
      spX[i] = spX[j];
      spY[i] = spY[j];
      spAge[i] = spAge[j];
      spLife[i] = spLife[j];
      spSize[i] = spSize[j];
      spKind[i] = spKind[j];
      i--;
    }
  }
  // rings, bucketed by age so each bucket is one path with one alpha
  ctx.strokeStyle = '#d6e6f4';
  ctx.lineWidth = 1;
  for (let b = 0; b < 3; b++) {
    ctx.globalAlpha = (0.62 - b * 0.2) * dim;
    ctx.beginPath();
    for (let i = 0; i < spN; i++) {
      const p = spAge[i] / spLife[i];
      if (Math.min(2, Math.floor(p * 3)) !== b) continue;
      const rx = (spKind[i] ? 3 + p * 11 : 1.5 + p * 5.5) * spSize[i];
      ctx.moveTo(spX[i] + rx, spY[i]);
      ctx.ellipse(spX[i], spY[i], rx, rx * 0.5, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
  // crown droplets: a few pixels thrown up and out in the first half of a splash
  ctx.fillStyle = '#e4eef8';
  ctx.globalAlpha = 0.8 * dim;
  ctx.beginPath();
  for (let i = 0; i < spN; i++) {
    if (spKind[i]) continue;
    const p = spAge[i] / spLife[i];
    if (p > 0.6) continue;
    const s = spSize[i],
      up = Math.sin(p * Math.PI * 1.6) * 6 * s,
      out = (2 + p * 7) * s;
    ctx.rect(spX[i] - out, spY[i] - up, 1.5, 1.5);
    ctx.rect(spX[i] + out, spY[i] - up * 0.8, 1.5, 1.5);
    if (s > 1.1) ctx.rect(spX[i] - 0.7, spY[i] - up * 1.4, 1.5, 1.5);
  }
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawWind(dt, dcx, dcy, nf) {
  const wind = weather.wind;
  const strength = clamp((Math.abs(wind) - 0.22) / 0.7, 0, 1);
  const leafy = weather.type === 'windy' || weather.type === 'thunder';
  const dir = wind < 0 ? -1 : 1;
  const wantSt = Math.round(STREAK_MAX * strength);
  const wantLf = leafy ? Math.round(LEAF_MAX * Math.min(1, strength * 1.3)) : 0;
  while (stN < wantSt) {
    const i = stN++;
    stX[i] = Math.random() * VW;
    stY[i] = Math.random() * VH;
    stL[i] = 50 + Math.random() * 120;
    stS[i] = 0.7 + Math.random() * 0.6;
    stAge[i] = 0;
    stLife[i] = 0.6 + Math.random() * 1.2;
  }
  while (lfN < wantLf) {
    const i = lfN++;
    lfX[i] = dir > 0 ? -10 - Math.random() * 80 : VW + 10 + Math.random() * 80;
    if (Math.random() < 0.5) lfX[i] = Math.random() * VW;
    lfY[i] = Math.random() * VH;
    lfS[i] = 0.6 + Math.random() * 0.8;
    lfP[i] = Math.random() * 6.28;
    lfC[i] = Math.floor(Math.random() * 3);
  }
  const dim = 1 - 0.5 * nf;
  if (stN) {
    for (let i = 0; i < stN; i++) {
      stX[i] += wind * 1500 * stS[i] * dt - dcx;
      stY[i] += Math.sin(time * 1.3 + i) * 12 * dt - dcy;
      stAge[i] += dt;
      if (stAge[i] >= stLife[i] || stX[i] < -200 || stX[i] > VW + 200) {
        if (stN > wantSt) {
          const j = --stN;
          stX[i] = stX[j];
          stY[i] = stY[j];
          stL[i] = stL[j];
          stS[i] = stS[j];
          stAge[i] = stAge[j];
          stLife[i] = stLife[j];
          i--;
          continue;
        }
        stX[i] = Math.random() * VW;
        stY[i] = Math.random() * VH;
        stAge[i] = 0;
        stLife[i] = 0.6 + Math.random() * 1.2;
      }
    }
    ctx.strokeStyle = '#dfe5ec';
    ctx.lineWidth = 2;
    for (let b = 0; b < 2; b++) {
      ctx.globalAlpha = (b ? 0.28 : 0.55) * dim * (0.6 + 0.4 * strength);
      ctx.beginPath();
      for (let i = 0; i < stN; i++) {
        const env = Math.sin((Math.PI * stAge[i]) / stLife[i]);
        if (env > 0.5 !== !b) continue;
        const l = stL[i] * (0.5 + 0.5 * strength) * dir;
        const bend = Math.sin(time * 2 + i * 1.7) * 4;
        ctx.moveTo(stX[i], stY[i]);
        ctx.quadraticCurveTo(stX[i] - l * 0.5, stY[i] + bend, stX[i] - l, stY[i] + bend * 0.3);
      }
      ctx.stroke();
    }
  }
  if (lfN) {
    const COLS = ['#8aa36b', '#a98a4a', '#6f8a4e'];
    for (let i = 0; i < lfN; i++) {
      lfX[i] += (wind * 520 * lfS[i] + Math.sin(time * 2.3 + lfP[i]) * 30) * dt - dcx;
      lfY[i] += (Math.sin(time * 3.1 + lfP[i] * 2) * 50 + 14) * dt - dcy;
      const off = lfX[i] < -120 || lfX[i] > VW + 120 || lfY[i] < -60 || lfY[i] > VH + 60;
      if (off) {
        if (lfN > wantLf) {
          const j = --lfN;
          lfX[i] = lfX[j];
          lfY[i] = lfY[j];
          lfS[i] = lfS[j];
          lfP[i] = lfP[j];
          lfC[i] = lfC[j];
          i--;
          continue;
        }
        lfX[i] = dir > 0 ? -20 - Math.random() * 60 : VW + 20 + Math.random() * 60;
        lfY[i] = Math.random() * VH;
      }
    }
    ctx.globalAlpha = 0.9 * dim;
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = COLS[c];
      ctx.beginPath();
      for (let i = 0; i < lfN; i++) {
        if (lfC[i] !== c) continue;
        // tumbling: the leaf's visible width flips with its spin
        const sw = Math.abs(Math.cos(time * 7 * lfS[i] + lfP[i])) * 6 + 1;
        ctx.rect(lfX[i] - sw / 2, lfY[i] - 2, sw, 4);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function makeBolt() {
  // forked bolt from above the screen to a random visible ground point (stored in world space)
  const gx = VW * (0.15 + Math.random() * 0.7),
    gy = VH * (0.35 + Math.random() * 0.5);
  const wp = screenToWorld(gx, gy);
  const pts = [];
  const top = -40;
  let x = gx + (Math.random() - 0.5) * 160;
  const n = 10;
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const y = top + (gy - top) * t;
    pts.push(k === n ? gx : x, y);
    x += (gx - x) * (1 / (n - k + 1)) + (Math.random() - 0.5) * 46;
  }
  const forks = [];
  for (let f = 0; f < 2; f++) {
    const k = 2 + Math.floor(Math.random() * 6);
    let fx = pts[k * 2],
      fy = pts[k * 2 + 1];
    const side = Math.random() < 0.5 ? -1 : 1;
    const fp = [fx, fy];
    for (let s = 0; s < 4; s++) {
      fx += side * (12 + Math.random() * 22);
      fy += 18 + Math.random() * 22;
      fp.push(fx, fy);
    }
    forks.push(fp);
  }
  return { wx: wp.x, wy: wp.y, gx, gy, pts, forks };
}

function drawLightning(nf) {
  if (weather.boltId !== wxBoltId) {
    wxBoltId = weather.boltId;
    wxBolt = weather.flashT > 0.2 ? makeBolt() : null;
  }
  const f = weather.flashT;
  if (f <= 0) return;
  const p = 1 - f / 0.34; // 0 at the strike, 1 when the flash has gone
  // double flicker: bright, dip, bright again, then fade out
  const env = p < 0.1 ? 1 : p < 0.2 ? 0.2 : p < 0.34 ? 0.85 : Math.max(0, (1 - p) / 0.66) * 0.5;
  ctx.fillStyle = 'rgba(232,242,255,' + (0.5 * env * (1 - 0.3 * nf)).toFixed(3) + ')';
  ctx.fillRect(0, 0, VW, VH);
  if (wxBolt && p < 0.42 && env > 0.3) {
    const s = toScreen(wxBolt.wx, wxBolt.wy);
    const ox = s.x - wxBolt.gx,
      oy = s.y - wxBolt.gy;
    const path = pts => {
      ctx.moveTo(pts[0] + ox, pts[1] + oy);
      for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k] + ox, pts[k + 1] + oy);
    };
    ctx.lineJoin = 'miter';
    for (const { w, col, a } of [
      { w: 7, col: '#9fd0ff', a: 0.45 },
      { w: 2.5, col: '#ffffff', a: 1 },
    ]) {
      ctx.globalAlpha = a * env;
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      path(wxBolt.pts);
      ctx.stroke();
      ctx.lineWidth = w * 0.55;
      ctx.beginPath();
      for (const fp of wxBolt.forks) path(fp);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/** Screen-space weather pass, drawn over the world (after night shading). */
function drawWeatherOverlay() {
  if (interior) return; // under a roof
  if (state !== 'play' || isDungeonUnderground()) {
    wxLastT = -1;
    rainN = spN = stN = lfN = 0;
    return;
  }
  let dt = wxLastT < 0 ? 0 : time - wxLastT;
  wxLastT = time;
  dt = clamp(dt, 0, 0.05);
  let dcx = camSX - wxCamX,
    dcy = camSY - wxCamY;
  wxCamX = camSX;
  wxCamY = camSY;
  if (Math.abs(dcx) + Math.abs(dcy) > 400) {
    // teleport or map change: start fresh instead of smearing every particle
    dcx = dcy = 0;
    rainN = spN = stN = lfN = 0;
  }
  const nf = nightFactor();
  ctx.save();
  if (weather.rain > 0 || rainN) drawRain(dt, dcx, dcy, nf);
  drawSplashes(dt, dcx, dcy, nf);
  drawWind(dt, dcx, dcy, nf);
  drawLightning(nf);
  ctx.restore();
}

// Reused every frame by drawWeatherGround (no per-frame array).
const wxPuddleBuf = [];

// Hash for per-tile puddle placement (stable per tile, no stored state).
const puddleHash = (x, y, k) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Puddles and their ripples, drawn in the floor pass (under characters and walls) while the ground is wet. */
function drawWeatherGround(x0, x1, y0, y1) {
  if (interior) return;
  const wet = weather.wet || 0;
  if (wet < 0.02 || isDungeonUnderground()) return;
  const r = weather.rain;
  const nf = nightFactor();
  ctx.save();
  const P = wxPuddleBuf;
  P.length = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * MW + x;
      if (!vis[i] || (elev && elev[i] > 0)) continue;
      const t = map[i];
      if (t !== 0 && t !== 3 && t !== 9 && t !== 14) continue;
      if (biome && biome[i] === 1) continue; // snow
      const h = puddleHash(x, y, 1);
      if (h > 0.06) continue;
      const cx = x + 0.3 + puddleHash(x, y, 2) * 0.4,
        cy = y + 0.3 + puddleHash(x, y, 3) * 0.4;
      const sx = sxOf(cx, cy),
        sy = syOf(cx, cy);
      if (sx < -HW || sx > VW + HW || sy < -HH || sy > VH + HH) continue;
      // puddles grow in as the ground soaks, the biggest first
      const grow = clamp(wet * 1.6 - h * 8, 0, 1);
      if (grow <= 0) continue;
      P.push(sx, sy, HW * (0.3 + puddleHash(x, y, 4) * 0.45) * grow, puddleHash(x, y, 5));
    }
  if (P.length) {
    ctx.globalAlpha = 0.5 * Math.min(1, wet * 1.5);
    ctx.fillStyle = '#34485c';
    ctx.beginPath();
    for (let k = 0; k < P.length; k += 4) {
      ctx.moveTo(P[k] + P[k + 2], P[k + 1]);
      ctx.ellipse(P[k], P[k + 1], P[k + 2], P[k + 2] * 0.5, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    // sky glint on the far rim
    ctx.globalAlpha = 0.35 * Math.min(1, wet * 1.5) * (1 - 0.7 * nf);
    ctx.strokeStyle = '#a9c4dc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < P.length; k += 4) {
      const rx = P[k + 2] * 0.8;
      ctx.moveTo(P[k] - rx * 0.6, P[k + 1] - rx * 0.32);
      ctx.lineTo(P[k] + rx * 0.2, P[k + 1] - rx * 0.42);
    }
    ctx.stroke();
    if (r > 0.05) {
      // ripples: each puddle runs two offset ring cycles, faster in heavier rain
      ctx.strokeStyle = '#c6d9ea';
      ctx.globalAlpha = 0.5 * Math.min(1, r * 1.4) * (1 - 0.5 * nf);
      ctx.beginPath();
      for (let k = 0; k < P.length; k += 4) {
        for (let c = 0; c < 2; c++) {
          const cyc = weather.ripT + P[k + 3] * 7 + c * 0.5;
          const ph = cyc % 1;
          if (ph > 0.85) continue;
          const rr = P[k + 2] * 0.7 * ph + 1;
          // each ring lands at a new spot inside the puddle
          const jx = (puddleHash(Math.floor(cyc), Math.floor(P[k + 3] * 1e6), 6 + c) - 0.5) * P[k + 2] * 0.6;
          ctx.moveTo(P[k] + jx + rr, P[k + 1]);
          ctx.ellipse(P[k] + jx, P[k + 1], rr, rr * 0.5, 0, 0, Math.PI * 2);
        }
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}
