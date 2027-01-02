// Zombie Waves map catalog, menu persistence, per-map tints, lights, and lightweight FX.

// An `archived` map is off the menu until the designer wants it back: still loadable from Dev Test (and ?stage=), and
// brought back by dropping the flag.
/** @type {{ id: string, label: string, blurb: string, archived?: boolean }[]} */
const WAVE_MAP_OPTIONS = [
  {
    id: '',
    label: 'Procedural',
    blurb: 'A winding river and broad biome regions, with a different landscape for each seed.',
  },
  {
    id: 'islands',
    label: 'The Islands',
    blurb: 'Islands joined by rope bridges. Zombies come off a pirate ship and out of airships, and deep water drowns.',
  },
  {
    id: 'basalt-tideway',
    archived: true,
    label: 'Basalt Tideway',
    blurb: 'Volcanic terraces and a cliff shrine with three tide approaches.',
  },
  {
    id: 'sunken-root-sanctum',
    archived: true,
    label: 'Sunken Root-Sanctum',
    blurb: 'Root-choked cloisters around a wide sunken court.',
  },
  {
    id: 'astrolabe-mesa',
    archived: true,
    label: 'Astrolabe Mesa',
    blurb: 'Storm-lit observatory rings with four distinct quadrants.',
  },
  {
    id: 'ashen-springs',
    archived: true,
    label: 'Ashen Springs',
    blurb: 'Calcified ridges, pale trees and steaming mineral pools.',
  },
  {
    id: 'mountain-ravine',
    archived: true,
    label: 'Mountain Ravine',
    blurb: 'Cliff-walled gorge opening to a basin with ledge flanks and arcane mist.',
  },
];

const WAVE_MAP_STORAGE = 'wt-waves-map';

const WAVE_VIS = {
  islands: { floor: '#a89670', road: '#75603f', water: '#213f4e', stone: '#6b665c' },
  'basalt-tide': { floor: '#2a2428', road: '#4a3c3a', water: '#0f2838', stone: '#3d3535' },
  'root-sanctum': { floor: '#2e4a32', road: '#5a6a48', water: '#2a4a40', stone: '#4a5c40' },
  astrolabe: { floor: '#4a5058', road: '#c9a84a', water: '#2a3a50', stone: '#6a7078' },
  'ashen-springs': { floor: '#4a4038', road: '#cfc6b4', water: '#2a6860', stone: '#5a5048' },
  'mountain-ravine': { floor: '#353238', road: '#5a565e', water: '#1a3040', stone: '#2a282c' },
};

/** The authored map being played, or null (the procedural field and every other mode). */
const waveMapNow = () => (mode === 'waves' && wavesMapId && MAPS[wavesMapId]) || null;
/** Where that map's zombies come from: named lanes, each with its arrival tiles. */
const waveLanes = () => waveMapNow()?.lanes || [];

function waveMapsAvailable() {
  return WAVE_MAP_OPTIONS.filter(o => !o.archived && (!o.id || (MAPS[o.id] && MAPS[o.id].kind === 'waves')));
}

function loadWavesMapChoice() {
  const raw = localStorage.getItem(WAVE_MAP_STORAGE);
  if (!raw || raw === 'procedural') return '';
  // a choice saved before the map was archived falls back to the procedural field
  return waveMapsAvailable().some(o => o.id === raw) ? raw : '';
}

function saveWavesMapChoice(id) {
  localStorage.setItem(WAVE_MAP_STORAGE, id || 'procedural');
}

function applyWavesMapChoice(id) {
  wavesMapId = id && MAPS[id] ? id : null;
  saveWavesMapChoice(wavesMapId || '');
}

let wmPalette = '',
  wmFxKind = '';
const WM_LIGHT_MAX = 24,
  wmLx = new Float32Array(WM_LIGHT_MAX),
  wmLy = new Float32Array(WM_LIGHT_MAX);
const wmLc = new Array(WM_LIGHT_MAX);
let wmLightN = 0;

const WM_MOTE_N = 48,
  WM_CRYSTAL_MAX = 64;
const wmMx = new Float32Array(WM_MOTE_N),
  wmMy = new Float32Array(WM_MOTE_N),
  wmPh = new Float32Array(WM_MOTE_N);
const wmCtx = new Float32Array(WM_CRYSTAL_MAX),
  wmCty = new Float32Array(WM_CRYSTAL_MAX),
  wmCph = new Float32Array(WM_CRYSTAL_MAX);
let wmCrystalN = 0,
  wmBasinCx = 46,
  wmBasinCy = 46;

function applyAuthoredWaveScene(m) {
  islandGather = m.gathering ? { piles: [], wreck: null, clear: -1 } : null;
  if (m.look) furnishIslands(m.look);
  wmPalette = m.palette || wavesMapId || '';
  if (m.weather) {
    weather.type = m.weather;
    weather.timer = 1e9;
    weather.wet = m.weather === 'rainy' ? 0.3 : 0;
    snapWeatherFx();
    updateWeatherAudio();
  }
  if (m.dayTime != null) {
    dayTime = m.dayTime;
    computeVis();
  }
  setWaveMapFx(m.fx || wmPalette);
  wmLightN = 0;
  for (const L of m.lights || []) {
    if (wmLightN >= WM_LIGHT_MAX) break;
    wmLx[wmLightN] = L.x + 0.5;
    wmLy[wmLightN] = L.y + 0.5;
    wmLc[wmLightN] = L.c || '#ffaa66';
    wmLightN++;
  }
}

function waveMapTileColor(t, x, y) {
  const pal = wmPalette && WAVE_VIS[wmPalette];
  if (!pal || !wavesMapId) return '';
  if (t === 11) return deepTile(y * MW + x) ? pal.deep || pal.water : pal.water;
  if (t === 9 || t === 5) return pal.road;
  if (t === 3 || t === 1) return pal.stone;
  if (t === 0 || t === 10 || t === 12 || t >= T_BUILT) return pal.floor;
  return '';
}

function setWaveMapFx(kind) {
  wmFxKind = kind || '';
  wmCrystalN = 0;
  if (!wmFxKind) {
    wmPalette = '';
    wmLightN = 0;
    return;
  }
  wmBasinCx = ctrl ? ctrl.x : MW >> 1;
  wmBasinCy = ctrl ? ctrl.y : MH >> 1;
  if (!map || !map.length) return;
  let ci = 0;
  for (let y = 2; y < MH - 2 && ci < WM_CRYSTAL_MAX; y++)
    for (let x = 2; x < MW - 2 && ci < WM_CRYSTAL_MAX; x++) {
      const i = y * MW + x;
      // only on walls whose face you can see: those with open ground in front
      if (map[i] !== 1 || (map[i + 1] === 1 && map[i + MW] === 1)) continue;
      if ((x * 17 + y * 31 + wmFxKind.length) % 5) continue;
      wmCtx[ci] = x + 0.5;
      wmCty[ci] = y + 0.5;
      wmCph[ci] = (x * 0.13 + y * 0.09) % 6.28;
      ci++;
    }
  wmCrystalN = ci;
  for (let n = 0; n < WM_MOTE_N; n++) {
    wmPh[n] = n * 0.91;
    const a = (n / WM_MOTE_N) * 6.28,
      r = 5 + (n % 11);
    wmMx[n] = wmBasinCx + Math.cos(a) * r;
    wmMy[n] = wmBasinCy + Math.sin(a) * r * 0.65;
  }
}

function tickWaveMapFx(dt) {
  if (!wmFxKind || state !== 'play') return;
  const t = time;
  for (let n = 0; n < WM_MOTE_N; n++) {
    wmMx[n] += Math.sin(t * 0.45 + wmPh[n]) * dt * 2.4;
    wmMy[n] += Math.cos(t * 0.38 + wmPh[n] * 1.1) * dt * 1.8;
    if (wmMx[n] < wmBasinCx - 22) wmMx[n] = wmBasinCx + 20;
    if (wmMx[n] > wmBasinCx + 22) wmMx[n] = wmBasinCx - 20;
    if (wmMy[n] < wmBasinCy - 16) wmMy[n] = wmBasinCy + 14;
    if (wmMy[n] > wmBasinCy + 16) wmMy[n] = wmBasinCy - 14;
  }
}

function drawWaveGlows(x0, x1, y0, y1, t) {
  for (let i = 0; i < wmLightN; i++) {
    const tx = wmLx[i],
      ty = wmLy[i];
    if (tx < x0 || tx > x1 + 1 || ty < y0 || ty > y1 + 1) continue;
    const ti = (ty | 0) * MW + (tx | 0);
    if (!seen[ti] || fogSoft[ti] < 0.08) continue;
    const s = toScreenZ(tx, ty, surfaceZAt(tx, ty) + 0.2);
    const pulse = 0.08 + 0.05 * Math.sin(t * 2.5 + i);
    ctx.globalAlpha = pulse * fogSoft[ti];
    const col = wmLc[i];
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 16, 0, 6.28);
    ctx.fill();
  }
}

/** Per-map ambience drawn in world space (preallocated; no filters). */
function drawWaveMapFx(x0, x1, y0, y1) {
  if (!wmFxKind) return;
  const t = time;
  drawWaveGlows(x0, x1, y0, y1, t);

  if (wmFxKind === 'basalt-tide') {
    ctx.strokeStyle = 'rgba(180,230,255,0.18)';
    ctx.beginPath();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (map[y * MW + x] !== 11 || !seen[y * MW + x]) continue;
        const n = map[(y - 1) * MW + x];
        if (n !== 11 && n !== 1 && n !== 3) {
          const s = toScreenZ(x + 0.5, y + 0.3, 0.2);
          ctx.moveTo(s.x - 5, s.y);
          ctx.lineTo(s.x + 5, s.y - 2);
        }
      }
    ctx.stroke();
  }

  if (wmFxKind === 'astrolabe') {
    const cx = wmBasinCx,
      cy = wmBasinCy;
    ctx.strokeStyle = 'rgba(120,255,220,0.14)';
    ctx.beginPath();
    for (let ring = 12; ring <= 28; ring += 7) {
      for (let a = 0; a < 360; a += 14) {
        const x = cx + Math.cos((a * Math.PI) / 180 + t * 0.15) * ring,
          y = cy + Math.sin((a * Math.PI) / 180 + t * 0.12) * ring * 0.85;
        if (x < x0 || x > x1 + 1 || y < y0 || y > y1 + 1) continue;
        const s = toScreenZ(x, y, surfaceZAt(x, y) + 0.15);
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + 4, s.y - 2);
      }
    }
    ctx.stroke();
  }

  if (wmFxKind === 'root-sanctum') {
    ctx.fillStyle = 'rgba(200,230,140,0.06)';
    for (let i = 0; i < 6; i++) {
      const x = wmBasinCx + Math.sin(t * 0.2 + i * 1.7) * 14,
        y = wmBasinCy - 12;
      const s = toScreenZ(x, y, 2);
      ctx.fillRect(s.x - 30, s.y - 80, 18, 90);
    }
  }

  if (wmFxKind === 'ashen-springs') {
    ctx.fillStyle = 'rgba(80,200,180,0.08)';
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * MW + x;
        if (map[i] !== 11 || !seen[i]) continue;
        const s = toScreenZ(x + 0.5, y + 0.5, elev ? elev[i] : 0);
        ctx.fillRect(s.x - 8, s.y - 4, 16, 6);
      }
    ctx.strokeStyle = 'rgba(255,120,60,0.22)';
    ctx.beginPath();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * MW + x;
        if (map[i] !== 9 || !seen[i]) continue;
        if ((x * 3 + y) % 5 > 1) continue;
        const s = toScreenZ(x + 0.5, y + 0.5, elev ? elev[i] : 0);
        ctx.moveTo(s.x - 2, s.y);
        ctx.lineTo(s.x + 2, s.y - 4);
      }
    ctx.stroke();
  }

  const crystalA = wmFxKind === 'mountain-ravine' ? 1 : 0.55;
  for (let c = 0; c < wmCrystalN; c++) {
    const tx = wmCtx[c],
      ty = wmCty[c];
    if (tx < x0 || tx > x1 + 1 || ty < y0 || ty > y1 + 1) continue;
    const ti = (ty | 0) * MW + (tx | 0);
    if (!seen[ti] || fogSoft[ti] < 0.06) continue;
    const ez = (elev && elev[ti]) || 1.8;
    const s = toScreenZ(tx, ty, ez + 0.6);
    const hue = wmFxKind === 'mountain-ravine' ? (c % 2 ? '#66ffee' : '#c088ff') : '#5fa89a';
    const pulse = (0.1 + 0.08 * Math.sin(t * 2.1 + wmCph[c])) * crystalA;
    ctx.globalAlpha = pulse * fogSoft[ti];
    ctx.fillStyle = hue;
    ctx.fillRect(s.x - 1, s.y - 8, 2, 10);
    ctx.fillStyle = '#b8e8e0';
    ctx.fillRect(s.x - 2, s.y - 3, 4, 2);
  }

  ctx.strokeStyle = wmFxKind === 'mountain-ravine' ? '#aaeeff' : '#8ec6d8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  let drew = false;
  for (let n = 0; n < WM_MOTE_N; n++) {
    const tx = wmMx[n],
      ty = wmMy[n];
    if (tx < x0 || tx > x1 + 1 || ty < y0 || ty > y1 + 1) continue;
    const ti = (ty | 0) * MW + (tx | 0);
    if (!seen[ti] || fogSoft[ti] < 0.1) continue;
    const s = toScreenZ(tx, ty, surfaceZAt(tx, ty) + 0.9);
    ctx.globalAlpha = (0.1 + 0.09 * Math.sin(t * 3 + wmPh[n])) * fogSoft[ti];
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + 2, s.y - 3);
    drew = true;
  }
  if (drew) ctx.stroke();

  if (wmFxKind === 'mountain-ravine') {
    ctx.strokeStyle = 'rgba(180,210,230,0.16)';
    ctx.beginPath();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (map[y * MW + x] !== 1 || map[y * MW + x + 1] === 1 || !seen[y * MW + x]) continue;
        if (((y + t * 5) | 0) % 4 > 1) continue;
        const ez = elev ? elev[y * MW + x] : 2;
        const a = toScreenZ(x + 0.5, y + 0.1, ez),
          b = toScreenZ(x + 0.5, y + 0.9, ez);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y - 10);
      }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
}
