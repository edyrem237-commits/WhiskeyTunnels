// Performance overlay (F3 by default, rebindable). Shows frame, update and render times over the last second,
// a frame-time graph, what is alive, and how many problems the data check found at load.
// Render time normally counts only the script that issues draw calls; the browser rasterises the pixels later,
// and that cost shows up as "browser" (frame minus update minus render). Pressing F3 a second time turns on exact
// draw timing: the loop waits for the canvas to finish drawing (perfFlush) so render includes the pixel work.
// That wait slows the game slightly, so it is a diagnostic mode; a third press closes the overlay.
// The main loop (17-menu.js) calls perfFrame() with each frame's timings. window.__game.perf exposes the numbers.
const PERF_N = 120;
const perf = {
  on: false,
  frame: new Float32Array(PERF_N),
  upd: new Float32Array(PERF_N),
  rnd: new Float32Array(PERF_N),
  i: 0,
  sync: false,
  problems: [],
};
/** Wait for the canvas to finish drawing (exact draw timing for F3 and npm run bench). */
function perfFlush() {
  worldCtx.getImageData(0, 0, 1, 1);
  if (ctx !== worldCtx) ctx.getImageData(0, 0, 1, 1);
}
try {
  perf.problems = WT_check(D, MAPS, null);
  for (const p of perf.problems) console.warn('[data] ' + p.level + ' ' + p.path + ' ' + p.msg);
} catch (e) {
  console.warn('[data] check failed', e);
}
function perfFrame(frameMs, updMs, rndMs) {
  const i = perf.i;
  perf.frame[i] = frameMs;
  perf.upd[i] = updMs;
  perf.rnd[i] = rndMs;
  perf.i = (i + 1) % PERF_N;
  if (perf.on) drawPerf();
}
// average and worst of the last n samples
function perfStat(arr, n) {
  let s = 0,
    mx = 0;
  for (let k = 1; k <= n; k++) {
    const v = arr[(perf.i - k + PERF_N) % PERF_N];
    s += v;
    if (v > mx) mx = v;
  }
  return [s / n, mx];
}
function perfSummary() {
  const n = 60;
  const [fa, fm] = perfStat(perf.frame, n),
    [ua, um] = perfStat(perf.upd, n),
    [ra, rm] = perfStat(perf.rnd, n);
  // frames that missed a 60 Hz refresh, and the slowest 1% (shown as "1% low" FPS)
  let dropped = 0;
  const sorted = Array.from(perf.frame).sort((a, b) => b - a);
  for (const v of perf.frame) if (v > 16.7 * 1.5) dropped++;
  const low = sorted[Math.max(0, Math.floor(PERF_N / 100) - 1)] || 0;
  let zombies = 0;
  for (const e of ents || []) if (e.zombie) zombies++;
  return {
    fps: fa > 0 ? Math.round(1000 / fa) : 0,
    frameAvg: fa,
    frameMax: fm,
    updateAvg: ua,
    updateMax: um,
    renderAvg: ra,
    renderMax: rm,
    browserAvg: Math.max(0, fa - ua - ra),
    dropped,
    low1: low > 0 ? Math.round(1000 / low) : 0,
    sync: perf.sync,
    zombies,
    enemies: (ents || []).length - zombies,
    party: (party || []).length,
    projectiles: (projs || []).length,
    forts: (forts || []).length,
    draws: drawN,
    problems: perf.problems.length,
  };
}
let perfGpuName = '';
/** Whether the Windows app's canvas is on the graphics card, in Chromium's words ('' in a browser, which won't say). */
const perfCanvas = () => /** @type {any} */ (window).WT_CANVAS_GPU || '';
/**
 * What draws the game. The Windows app reports the canvas itself (WT_CANVAS_GPU, tools/desktop/main.js); a browser only
 * tells which graphics chip it uses, and that is a software one when hardware acceleration is off.
 */
function perfGpu() {
  if (perfGpuName) return perfGpuName;
  let name = '';
  const gl = document.createElement('canvas').getContext('webgl');
  if (gl) {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  const canvas = perfCanvas();
  const off = !name || /swiftshader|llvmpipe|basic render|software/i.test(name) || (canvas && !/^enabled/.test(canvas));
  // "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x...) Direct3D11 ...)" -> the middle part, without its ids
  const chip = (name.split(', ')[1] || name || 'none').replace(/ \(0x.*| Direct3D.*/, '');
  return (perfGpuName = (off ? 'NOT USED: ' : 'graphics: ') + chip.slice(0, 38));
}
function drawPerf() {
  const s = perfSummary(),
    f = v => v.toFixed(1);
  const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : 'n/a';
  const lines = [
    s.fps + ' FPS (1% low ' + s.low1 + ')  frame ' + f(s.frameAvg) + ' ms (worst ' + f(s.frameMax) + ')',
    'update ' + f(s.updateAvg) + ' ms (worst ' + f(s.updateMax) + ')',
    'render ' + f(s.renderAvg) + ' ms (worst ' + f(s.renderMax) + ')' + (s.sync ? ' exact' : ' script only'),
    'browser ' + f(s.browserAvg) + ' ms   dropped ' + s.dropped + '/' + PERF_N + (s.sync ? '' : '   F3 again: exact'),
    'zombies ' + s.zombies + '  enemies ' + s.enemies + '  party ' + s.party,
    'shots ' + s.projectiles + '  forts ' + s.forts + '  draws ' + s.draws,
    'heap ' + mem + '  ' + VW + 'x' + VH + ' at ' + Math.round(renderScale * 100) + '%  build ' + WT_V.slice(0, 8),
    perfGpu(),
    'canvas: ' + (perfCanvas() || 'not reported'),
    s.problems ? 'DATA PROBLEMS: ' + s.problems + ' (see console)' : 'data check: ok',
  ];
  const W = 370,
    GH = 48,
    H = lines.length * 16 + GH + 18,
    x0 = VW - W - 8,
    y0 = 84; // below the wave and resource readouts
  ctx.save();
  ctx.fillStyle = 'rgba(36,36,38,0.94)';
  ctx.fillRect(x0, y0, W, H);
  ctx.strokeStyle = '#565658';
  ctx.lineWidth = 2;
  ctx.strokeRect(x0, y0, W, H);
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((t, k) => {
    ctx.fillStyle = k === lines.length - 1 && s.problems ? '#e14b4b' : '#e9e4d4';
    ctx.fillText(t, x0 + 8, y0 + 6 + k * 16);
  });
  // frame-time graph: one bar per frame, red above 16.7 ms (60 FPS), the line marks 16.7 ms
  const gy = y0 + H - GH - 6,
    bw = (W - 16) / PERF_N,
    scale = GH / 33.3;
  for (let k = 0; k < PERF_N; k++) {
    const v = perf.frame[(perf.i + k) % PERF_N];
    ctx.fillStyle = v > 16.7 ? '#e14b4b' : '#7fbf5a';
    const h = Math.min(GH, v * scale);
    ctx.fillRect(x0 + 8 + k * bw, gy + GH - h, Math.max(1, bw - 0.5), h);
  }
  ctx.fillStyle = '#f0ede4';
  ctx.fillRect(x0 + 8, gy + GH - 16.7 * scale, W - 16, 1);
  ctx.restore();
}

// ---------- render scale ----------
// Auto watches how far apart frames really are. When a stretch of them runs slow it draws the world one step smaller;
// when that did not help (without a graphics card, enlarging costs more than it saves), it goes back and stays there. After a
// long smooth stretch it tries one step larger, waiting longer each time that turns out to be too much.
const AUTO_WINDOW = 45, // frames judged together
  AUTO_SLOW = 19.5, // ms between frames, on average, that counts as slow (about 51 FPS)
  AUTO_SMOOTH = 17.5; // ...and as smooth
const autoScale = { step: 0, n: 0, sum: 0, smooth: 0, wait: 8000, from: 0, hold: 0, raised: false };
addEventListener('resize', () => (autoScale.hold = 0));
/** Use the player's setting. */
function applyRenderScale() {
  const fixed = RENDER_STEPS.indexOf(+SET.renderScale);
  Object.assign(autoScale, {
    step: Math.max(0, fixed),
    n: 0,
    sum: 0,
    smooth: 0,
    wait: 8000,
    from: 0,
    hold: 0,
    raised: false,
  });
  setRenderScale(RENDER_STEPS[autoScale.step] / 22);
}
/** Called by the main loop with the time since the last frame. */
function tickRenderScale(ms) {
  const A = autoScale;
  if (SET.renderScale !== 'auto') return;
  // a hidden tab, a load or a menu says nothing about drawing speed
  if (ms > 250 || state !== 'play' || settingsOpen()) {
    A.n = A.sum = 0;
    return;
  }
  A.sum += ms;
  if (++A.n < AUTO_WINDOW) return;
  const avg = A.sum / A.n,
    span = A.sum;
  A.n = A.sum = 0;
  A.hold = Math.max(0, A.hold - span);
  const go = step => {
    A.step = step;
    A.smooth = 0;
    setRenderScale(RENDER_STEPS[step] / 22);
  };
  if (A.from) {
    // judge the last step down
    const helped = avg < A.from * 0.96;
    A.from = 0;
    if (!helped) {
      A.hold = Infinity; // until the window changes size
      return go(A.step - 1);
    }
  }
  if (avg > AUTO_SLOW) {
    A.smooth = 0;
    if (A.raised) A.wait = Math.min(120000, A.wait * 2);
    A.raised = false;
    if (A.hold || A.step === RENDER_STEPS.length - 1) return;
    A.from = avg;
    go(A.step + 1);
  } else if (avg < AUTO_SMOOTH && A.step > 0) {
    A.smooth += span;
    if (A.smooth < A.wait) return;
    A.raised = true;
    go(A.step - 1);
  } else A.smooth = 0;
}
