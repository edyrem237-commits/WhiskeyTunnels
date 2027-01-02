#!/usr/bin/env node
// Dump web waveLand fingerprints so Luau WaveLand can be proven the same land.
// Same functions as js/02-core.js + js/04-world.js (hash2D / fbm2D / mulberry32 / waveLand).
'use strict';

const ZOMBIE_MAP_SIZE = 144;
const WV = { treeDensity: 0.16, clearRadius: 9 };

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hash2D(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}
function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = smoothstep(x - ix),
    fy = smoothstep(y - iy);
  const a = hash2D(ix, iy, seed),
    b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed),
    d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm2D(x, y, seed, octaves = 4) {
  let val = 0,
    amp = 0.5,
    freq = 1,
    norm = 0;
  for (let o = 0; o < octaves; o++) {
    val += valueNoise2D(x * freq, y * freq, seed + o * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}
function waveLand(seed) {
  const S = ZOMBIE_MAP_SIZE;
  const rng = mulberry32(seed ^ 0x5f3759df);
  const map = new Uint8Array(S * S),
    biome = new Uint8Array(S * S),
    elev = new Float32Array(S * S),
    decks = new Map();
  const cx = S >> 1,
    cy = S >> 1;
  const numMountains = rng() < 0.35 ? 2 : 1;
  const mountains = [];
  const mAngle0 = -Math.PI * 0.65 + (rng() - 0.5) * 0.7;
  for (let mi = 0; mi < numMountains; mi++) {
    const ang = mi === 0 ? mAngle0 : mAngle0 + Math.PI * (0.65 + rng() * 0.5);
    const distR = 38 + rng() * 18;
    mountains.push({
      x: clamp(Math.round(cx + Math.cos(ang) * distR), 18, S - 19),
      y: clamp(Math.round(cy + Math.sin(ang) * distR), 18, S - 19),
      r: 16 + rng() * 6,
      peak: 3.0 + (rng() < 0.5 ? 0.5 : 0),
    });
  }
  const snowAngle = mAngle0 + (rng() - 0.5) * 0.4;
  const snowDx = Math.cos(snowAngle),
    snowDy = Math.sin(snowAngle);
  const cliffAngle = mAngle0 + Math.PI * 0.85;
  const cliffCx = clamp(Math.round(cx + Math.cos(cliffAngle) * 32), 20, S - 21);
  const cliffCy = clamp(Math.round(cy + Math.sin(cliffAngle) * 32), 20, S - 21);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const dc = Math.hypot(x - cx, y - cy);
      if (x === 0 || y === 0 || x === S - 1 || y === S - 1) {
        map[i] = 1;
        continue;
      }
      const nHill = fbm2D(x * 0.035, y * 0.035, seed + 17, 4);
      let h = 0;
      if (nHill > 0.54) h = Math.min(1.5, Math.round(((nHill - 0.54) / 0.24) * 3) * 0.5);
      const dCliff = Math.hypot(x - cliffCx, y - cliffCy);
      if (dCliff < 15 + (fbm2D(x * 0.1, y * 0.1, seed + 91, 2) - 0.5) * 6) {
        h = Math.max(h, dCliff < 11 ? 1.5 : 0);
      }
      for (const mt of mountains) {
        const dm = Math.hypot(x - mt.x, y - mt.y);
        if (dm < mt.r) {
          const t = 1 - dm / mt.r;
          const jitter = (fbm2D(x * 0.12, y * 0.12, seed + 211, 2) - 0.5) * 0.45;
          const mh = Math.max(0, Math.round((t * t * mt.peak + jitter) * 2) / 2);
          h = Math.max(h, Math.min(3.5, mh));
        }
      }
      if (dc < 13) h = 0;
      else if (dc < 17) h = Math.min(h, 0.5);
      elev[i] = h;
      const proj = ((x - cx) * snowDx + (y - cy) * snowDy) / (S * 0.5);
      const nSnow = fbm2D(x * 0.04, y * 0.04, seed + 503, 3);
      if (h >= 2.0 || proj + (nSnow - 0.5) * 0.55 > 0.22) biome[i] = 1;
      else biome[i] = 0;
    }
  }
  const m0 = mountains[0];
  let rx = clamp(m0.x + (m0.x < cx ? 6 : -6), 8, S - 9);
  let ry = clamp(m0.y + (m0.y < cy ? 6 : -6), 8, S - 9);
  const targetX = cx + (m0.x < cx ? 55 : -55);
  const targetY = cy + (m0.y < cy ? 55 : -55);
  const riverPts = [];
  const riverSet = new Set();
  const steps = S * 2;
  for (let st = 0; st < steps; st++) {
    const t = st / steps;
    const baseX = rx + (targetX - rx) * t;
    const baseY = ry + (targetY - ry) * t;
    const wiggle = (fbm2D(t * 5.5, 1.3, seed + 709, 3) - 0.5) * 26;
    const perpX = -(targetY - ry) / Math.max(1, Math.hypot(targetX - rx, targetY - ry));
    const perpY = (targetX - rx) / Math.max(1, Math.hypot(targetX - rx, targetY - ry));
    let curX = clamp(baseX + perpX * wiggle, 3, S - 4);
    let curY = clamp(baseY + perpY * wiggle, 3, S - 4);
    const dCenter = Math.hypot(curX - cx, curY - cy);
    if (dCenter < 15) {
      const push = (15 - dCenter) / Math.max(0.1, dCenter);
      curX = clamp(curX + (curX - cx) * push, 3, S - 4);
      curY = clamp(curY + (curY - cy) * push, 3, S - 4);
    }
    const ix = Math.round(curX),
      iy = Math.round(curY);
    const key = iy * S + ix;
    if (!riverSet.has(key)) {
      riverSet.add(key);
      riverPts.push({ x: ix, y: iy });
    }
  }
  let prevRiverZ = Math.max(1.5, elev[riverPts[0].y * S + riverPts[0].x]);
  let waterfallMade = false;
  const waterfalls = [];
  for (let pi = 0; pi < riverPts.length; pi++) {
    const pt = riverPts[pi];
    let z = Math.min(prevRiverZ, elev[pt.y * S + pt.x]);
    if (!waterfallMade && pi >= Math.floor(riverPts.length * 0.22) && prevRiverZ >= 1.0) {
      z = Math.max(0, prevRiverZ - 1.5);
      waterfallMade = true;
    }
    const drop = prevRiverZ - z;
    if (drop >= 0.5 && pi > 0) waterfalls.push(1);
    prevRiverZ = z;
    const rad = 1;
    for (let oy = -rad; oy <= rad; oy++) {
      for (let ox = -rad; ox <= rad; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > 1 && rng() > 0.35) continue;
        const tx = pt.x + ox,
          ty = pt.y + oy;
        if (tx <= 1 || ty <= 1 || tx >= S - 2 || ty >= S - 2) continue;
        if (Math.hypot(tx - cx, ty - cy) < 11) continue;
        const idx = ty * S + tx;
        map[idx] = 11;
        elev[idx] = z;
      }
    }
  }
  if (!waterfalls.length && riverPts.length > 10) {
    const wi = Math.floor(riverPts.length * 0.25);
    const wp = riverPts[wi];
    for (let j = 0; j < wi; j++) {
      const p = riverPts[j];
      elev[p.y * S + p.x] = Math.max(elev[p.y * S + p.x], 1.5);
    }
    elev[wp.y * S + wp.x] = 0;
  }
  let bridgePt = null,
    bestBd = 1e9;
  for (const pt of riverPts) {
    const d = Math.hypot(pt.x - cx, pt.y - cy);
    if (d < bestBd && d > 12) {
      bestBd = d;
      bridgePt = pt;
    }
  }
  if (bridgePt) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const bx = bridgePt.x + ox,
          by = bridgePt.y + oy;
        if (bx <= 1 || by <= 1 || bx >= S - 2 || by >= S - 2) continue;
        if (map[by * S + bx] === 11) decks.set(by * S + bx, true);
      }
    }
  }
  for (let y = 2; y < S - 2; y++) {
    for (let x = 2; x < S - 2; x++) {
      const i = y * S + x;
      if (map[i] !== 0) continue;
      if (Math.hypot(x - cx, y - cy) <= WV.clearRadius + 2) continue;
      if (elev[i] >= 2.5) continue;
      const nTree = fbm2D(x * 0.08, y * 0.08, seed + 997, 2);
      const dens = biome[i] === 1 ? WV.treeDensity * 0.72 : WV.treeDensity * (0.65 + nTree * 0.7);
      if (rng() < dens) map[i] = 2;
    }
  }
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) map[y * S + x] = 9;
  return { map, biome, elev, decks, cx, cy };
}

const solidT = t => t === 1 || t === 2 || t === 6 || t === 7 || t === 8 || t === 16 || t === 17;

function fingerprint(seed) {
  const S = ZOMBIE_MAP_SIZE;
  const { map, biome, elev, decks, cx, cy } = waveLand(seed);
  const zSpawns = [];
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const r = 26 + (k % 3) * 12;
    const sx = clamp(Math.round(cx + Math.cos(a) * r), 4, S - 5);
    const sy = clamp(Math.round(cy + Math.sin(a) * r), 4, S - 5);
    const idx = sy * S + sx;
    if (!solidT(map[idx]) && map[idx] !== 11 && elev[idx] <= 1.5) zSpawns.push([sx, sy]);
  }
  if (!zSpawns.length) zSpawns.push([cx + 22, cy], [cx - 22, cy], [cx, cy + 22], [cx, cy - 22]);
  let mapSum = 0,
    biomeSum = 0,
    elevSum = 0,
    deckN = 0;
  for (let i = 0; i < map.length; i++) {
    mapSum = (mapSum + map[i] * (i + 1)) | 0;
    biomeSum += biome[i];
    elevSum += elev[i];
  }
  deckN = decks.size;
  const cells = [];
  for (const [x, y] of [
    [1, 1],
    [72, 72],
    [40, 40],
    [100, 20],
    [20, 100],
    [130, 130],
  ]) {
    const i = y * S + x;
    cells.push({ x, y, t: map[i], b: biome[i], e: +elev[i], d: decks.has(i) ? 1 : 0 });
  }
  const rng = mulberry32(seed ^ 0x5f3759df);
  const rolls = [rng(), rng(), rng(), rng(), rng()];
  return {
    seed,
    mapSum,
    biomeSum,
    elevSum: Math.round(elevSum * 1e6) / 1e6,
    deckN,
    spawnN: zSpawns.length,
    spawns: zSpawns.slice(0, 8),
    lastSpawn: zSpawns[zSpawns.length - 1],
    cells,
    rolls,
    hash0: hash2D(10, 20, seed),
    fbm: fbm2D(1.2, 3.4, seed + 17, 4),
  };
}

const seeds = process.argv
  .slice(2)
  .map(Number)
  .filter(n => Number.isFinite(n));
const list = seeds.length ? seeds : [7, 1, 42, 99, 12345, 481516, 999999, 2024, 314159, 65536];
const out = list.map(fingerprint);
if (require.main === module) {
  process.stdout.write(JSON.stringify(out, null, 0));
}
module.exports = { fingerprint, waveLand, hash2D, fbm2D, mulberry32 };
