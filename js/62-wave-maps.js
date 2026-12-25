// Zombie Waves map catalog, menu persistence, and lightweight authored-map ambience FX.

/** @type {{ id: string, label: string, blurb: string }[]} */
const WAVE_MAP_OPTIONS = [
  { id: '', label: 'Procedural', blurb: 'Random hills, rivers, snow and deserts — the classic endless field.' },
  {
    id: 'salt-mirror-cistern',
    label: 'Salt-Mirror Cistern',
    blurb: 'Flooded mirror-salt courtyard with dry islands and stone causeways.',
  },
  {
    id: 'basalt-tideway',
    label: 'Basalt Tideway',
    blurb: 'Volcanic terraces and a cliff shrine with three tide approaches.',
  },
  {
    id: 'sunken-root-sanctum',
    label: 'Sunken Root-Sanctum',
    blurb: 'Root-choked cloisters around a wide sunken court.',
  },
  { id: 'astrolabe-mesa', label: 'Astrolabe Mesa', blurb: 'Storm-lit observatory rings with four distinct quadrants.' },
  { id: 'ashen-springs', label: 'Ashen Springs', blurb: 'Calcified ridges, pale trees and steaming mineral pools.' },
  {
    id: 'mountain-ravine',
    label: 'Mountain Ravine',
    blurb: 'Cliff-walled gorge opening to a basin with ledge flanks and arcane mist.',
  },
];

const WAVE_MAP_STORAGE = 'wt-waves-map';

function waveMapsAvailable() {
  return WAVE_MAP_OPTIONS.filter(o => !o.id || (MAPS[o.id] && MAPS[o.id].kind === 'waves'));
}

function loadWavesMapChoice() {
  const raw = localStorage.getItem(WAVE_MAP_STORAGE);
  if (!raw || raw === 'procedural') return '';
  return MAPS[raw] && MAPS[raw].kind === 'waves' ? raw : '';
}

function saveWavesMapChoice(id) {
  localStorage.setItem(WAVE_MAP_STORAGE, id || 'procedural');
}

function applyWavesMapChoice(id) {
  wavesMapId = id && MAPS[id] ? id : null;
  saveWavesMapChoice(wavesMapId || '');
}

// ---------- mountain ravine FX (preallocated, no per-frame allocations) ----------
const WM_MOTE_N = 36,
  WM_CRYSTAL_MAX = 32;
let wmFxKind = '';
const wmMx = new Float32Array(WM_MOTE_N),
  wmMy = new Float32Array(WM_MOTE_N),
  wmPh = new Float32Array(WM_MOTE_N),
  wmSp = new Float32Array(WM_MOTE_N);
const wmCtx = new Float32Array(WM_CRYSTAL_MAX),
  wmCty = new Float32Array(WM_CRYSTAL_MAX),
  wmCph = new Float32Array(WM_CRYSTAL_MAX);
let wmCrystalN = 0,
  wmBasinCx = 46,
  wmBasinCy = 46;

function setWaveMapFx(kind) {
  wmFxKind = kind || '';
  wmCrystalN = 0;
  if (wmFxKind !== 'mountain-ravine' || !map || !map.length) return;
  wmBasinCx = MW >> 1;
  wmBasinCy = MH >> 1;
  let ci = 0;
  for (let y = 2; y < MH - 2 && ci < WM_CRYSTAL_MAX; y++)
    for (let x = 2; x < MW - 2 && ci < WM_CRYSTAL_MAX; x++) {
      const i = y * MW + x;
      if (map[i] !== 1) continue;
      const open = map[i - 1] !== 1 || map[i + 1] !== 1 || map[i - MW] !== 1 || map[i + MW] !== 1;
      if (!open) continue;
      if ((x * 17 + y * 31) % 5 > 1) continue;
      wmCtx[ci] = x + 0.5;
      wmCty[ci] = y + 0.5;
      wmCph[ci] = (x * 0.13 + y * 0.09) % 6.28;
      ci++;
    }
  wmCrystalN = ci;
  for (let n = 0; n < WM_MOTE_N; n++) {
    wmPh[n] = n * 0.91;
    wmSp[n] = 0.35 + (n % 7) * 0.08;
    const a = (n / WM_MOTE_N) * 6.28,
      r = 4 + (n % 9);
    wmMx[n] = wmBasinCx + Math.cos(a) * r;
    wmMy[n] = wmBasinCy + Math.sin(a) * r * 0.7;
  }
}

function tickWaveMapFx(dt) {
  if (wmFxKind !== 'mountain-ravine' || state !== 'play') return;
  const t = time;
  for (let n = 0; n < WM_MOTE_N; n++) {
    wmMx[n] += Math.sin(t * 0.45 + wmPh[n]) * dt * 2.2;
    wmMy[n] += Math.cos(t * 0.38 + wmPh[n] * 1.1) * dt * 1.6;
    wmMx[n] += dt * wmSp[n] * 0.15;
    if (wmMx[n] < wmBasinCx - 20) wmMx[n] = wmBasinCx + 18;
    if (wmMx[n] > wmBasinCx + 20) wmMx[n] = wmBasinCx - 18;
    if (wmMy[n] < wmBasinCy - 14) wmMy[n] = wmBasinCy + 12;
    if (wmMy[n] > wmBasinCy + 14) wmMy[n] = wmBasinCy - 12;
  }
}

/** Drifting motes and rune-vein crystals along cliff tiles (world space, respects fog). */
function drawWaveMapFx(x0, x1, y0, y1) {
  if (wmFxKind !== 'mountain-ravine') return;
  const t = time;
  // Glowing rune veins on cliff faces
  for (let c = 0; c < wmCrystalN; c++) {
    const tx = wmCtx[c],
      ty = wmCty[c];
    if (tx < x0 || tx > x1 + 1 || ty < y0 || ty > y1 + 1) continue;
    const ti = (ty | 0) * MW + (tx | 0);
    if (!seen[ti] || fogSoft[ti] < 0.08) continue;
    const ez = (elev && elev[ti]) || 1;
    const s = toScreenZ(tx, ty, ez + 0.45);
    const pulse = 0.1 + 0.07 * Math.sin(t * 2.1 + wmCph[c]);
    ctx.globalAlpha = pulse * fogSoft[ti];
    ctx.fillStyle = '#5fa89a';
    ctx.fillRect(s.x - 1, s.y - 5, 2, 6);
    ctx.fillStyle = '#8cc4b8';
    ctx.fillRect(s.x - 2, s.y - 2, 4, 2);
  }
  // Arcane motes over the basin
  ctx.strokeStyle = '#8ec6d8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  let drew = false;
  for (let n = 0; n < WM_MOTE_N; n++) {
    const tx = wmMx[n],
      ty = wmMy[n];
    if (tx < x0 || tx > x1 + 1 || ty < y0 || ty > y1 + 1) continue;
    const ti = (ty | 0) * MW + (tx | 0);
    if (!seen[ti] || fogSoft[ti] < 0.12) continue;
    const s = toScreenZ(tx, ty, surfaceZAt(tx, ty) + 0.9);
    const flick = 0.12 + 0.1 * Math.sin(t * 3 + wmPh[n]);
    ctx.globalAlpha = flick * fogSoft[ti];
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + 2, s.y - 3);
    drew = true;
  }
  if (drew) ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  // Subtle mist streaks along west/east cliff columns
  ctx.strokeStyle = 'rgba(170,200,210,0.14)';
  ctx.beginPath();
  for (let y = y0; y <= y1; y++) {
    for (const x of [10, MW - 11]) {
      if (map[y * MW + x] !== 1 || !seen[y * MW + x]) continue;
      const s0 = toScreenZ(x + 0.5, y + 0.2, (elev && elev[y * MW + x]) || 1.2);
      const s1 = toScreenZ(x + 0.5, y + 0.8, (elev && elev[y * MW + x]) || 1.2);
      if (((y + t * 4) | 0) % 3 !== 0) continue;
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y - 6);
    }
  }
  ctx.stroke();
}
