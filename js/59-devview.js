// Dev lab, looking part: see the map without fog or night, from anywhere, at any zoom, and catch motion as a strip of
// frames. None of it changes the game: what a view needs is swapped in while one picture is drawn, then put back.

let devLooking = false, // a picture is being drawn through devView
  devClearDrawn = false; // the cached ground was painted without fog
const devLit = { vis: new Uint8Array(0), seen: new Uint8Array(0), fade: new Float32Array(0) };

/** Draw through devView. */
function devLook(draw) {
  const v = devView,
    keep = { vis, seen, visFade, fogT, fogSnap, dayTime, VW, VH, renderScale, worldOnly };
  // the world map and the management map are pictures of their own
  const panel = !!dialogue && (dialogue.kind === 'map' || dialogue.kind === 'manage');
  devLooking = true;
  try {
    if (panel || !map) return draw();
    if (v.clear !== devClearDrawn) {
      groundMap = null; // repaint the ground, or known and unknown tiles would mix
      devClearDrawn = v.clear;
    }
    if (v.clear) {
      const n = map.length;
      if (devLit.vis.length !== n)
        Object.assign(devLit, { vis: new Uint8Array(n), seen: new Uint8Array(n), fade: new Float32Array(n) });
      vis = devLit.vis.fill(1);
      seen = devLit.seen.fill(1);
      visFade = devLit.fade.fill(1);
      dayTime = 60;
    }
    if (v.zoom !== 1) {
      VW /= v.zoom;
      VH /= v.zoom;
      renderScale *= v.zoom;
    }
    // the HUD is laid out for the real screen size, so a zoomed picture goes without it
    worldOnly = v.bare || v.zoom !== 1;
    if (worldOnly && uiCtx) uiCtx.clearRect(0, 0, uiCtx.canvas.width, uiCtx.canvas.height);
    draw();
  } finally {
    ({ vis, seen, visFade, fogT, fogSnap, dayTime, VW, VH, renderScale, worldOnly } = keep);
    devLooking = false;
    // the cursor's spot in the world goes by the player's camera
    if (v.cam && ctrl) {
      devView = null;
      syncCamera();
      devView = v;
    }
  }
}
/** Change how the world is shown. Everything back to the player's view gives null. */
function devSetView(o) {
  const v = Object.assign({ clear: false, bare: false, zoom: 1, cam: null }, devView, o);
  v.zoom = clamp(Number(v.zoom) || 1, 0.15, 3);
  devView = v.clear || v.bare || v.zoom !== 1 || v.cam ? v : null;
  if (!devView && devClearDrawn) {
    groundMap = null;
    devClearDrawn = false;
  }
  return devView;
}

// ---------- pictures ----------
/** Draw now, on the script's clock but without using up its random numbers. */
function devDraw() {
  const random = Math.random;
  Math.random = devReal.random;
  try {
    render();
  } finally {
    Math.random = random;
  }
}
/** The game picture with the HUD canvas over it, as a canvas. `at`: the camera goes to this target. */
function devShot(view = null, at = '') {
  const o = at && devTarget(at);
  if (at && !o) throw new Error('nothing called "' + at + '" here');
  if (o) view = { ...view, cam: { x: o.x, y: o.y } };
  const was = devView,
    c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = cv.width;
  c.height = cv.height;
  try {
    if (view) devSetView(view);
    devDraw();
    devDraw(); // the ground fills its cache over two frames
    g.drawImage(cv, 0, 0);
    if (uiCtx && !uiCtx.canvas.hidden) g.drawImage(uiCtx.canvas, 0, 0, c.width, c.height);
  } finally {
    if (view) {
      devView = was;
      if (!was && devClearDrawn) devSetView({});
    }
  }
  return c;
}
function devSheet(pics, cols, label) {
  const w = pics[0].width,
    h = pics[0].height,
    c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = cols * (w + 4) - 4;
  c.height = Math.ceil(pics.length / cols) * (h + 4) - 4;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.font = '600 13px system-ui';
  pics.forEach((p, i) => {
    const x = (i % cols) * (w + 4),
      y = Math.floor(i / cols) * (h + 4);
    g.drawImage(p, x, y);
    const text = label(i),
      tw = g.measureText(text).width;
    g.fillStyle = '#000c';
    g.fillRect(x, y, tw + 10, 19);
    g.fillStyle = '#fff';
    g.fillText(text, x + 5, y + 14);
  });
  return c;
}
/** The player's view and the clear one side by side: the first shows what a player sees, the second what is there. */
const devBoth = (at = '') =>
  devSheet([devShot({ clear: false }, at), devShot({ clear: true }, at)], 2, i =>
    i ? 'fog off, lights on' : 'player’s view'
  );
/**
 * Motion as one picture: `frames` crops around a target while `over` seconds pass.
 * @param {{ frames?: number, over?: number, at?: string, size?: number, clear?: boolean }} o
 */
function devStrip({ frames = 8, over = 1, at = '', size = 320, clear = false } = {}) {
  const pics = [],
    n = clamp(Math.round(frames), 2, 24),
    w = Math.min(size, cv.width),
    h = Math.min(Math.round(size * 0.75), cv.height),
    held = loopPaused;
  loopPaused = true;
  try {
    devInside(() => {
      for (let i = 0; i < n; i++) {
        const shot = devShot({ clear, zoom: 1, cam: null }),
          o = (at && devTarget(at)) || ctrl,
          p = toScreenZ(o.x, o.y, o.z || 0),
          c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const x = clamp(p.x * renderScale - w / 2, 0, cv.width - w),
          y = clamp(p.y * renderScale - h * 0.6, 0, cv.height - h);
        c.getContext('2d').drawImage(shot, x, y, w, h, 0, 0, w, h);
        pics.push(c);
        const steps = i < n - 1 ? Math.max(1, Math.round((over / (n - 1)) * 60)) : 0;
        for (let k = 0; k < steps; k++) devTickOnce(1 / 60);
      }
    });
  } finally {
    devReleaseTimers();
    loopPaused = held;
  }
  return devSheet(pics, Math.min(4, n), i => ((over / (n - 1)) * i).toFixed(2) + ' s');
}

// ---------- the free camera, by hand ----------
let devDrag = null;
/** Drag the picture to move, wheel to zoom, while the free camera is on. The keys go on playing the game. */
for (const type of ['mousedown', 'mousemove', 'mouseup', 'wheel'])
  addEventListener(
    type,
    e => {
      if (!devView || !devView.cam || (e.target !== cv && !devDrag)) return;
      const m = /** @type {WheelEvent} */ (e);
      if (type === 'mousedown') devDrag = { x: m.clientX, y: m.clientY };
      else if (type === 'mouseup') devDrag = null;
      else if (type === 'wheel') {
        m.preventDefault();
        devSetView({ zoom: devView.zoom * (m.deltaY < 0 ? 1.15 : 1 / 1.15) });
      } else if (devDrag) {
        const dx = (devDrag.x - m.clientX) / devView.zoom,
          dy = (devDrag.y - m.clientY) / devView.zoom,
          c = devView.cam;
        c.x = clamp(c.x + (dx / HW + dy / HH) / 2, 0, MW - 1);
        c.y = clamp(c.y + (dy / HH - dx / HW) / 2, 0, MH - 1);
        devDrag = { x: m.clientX, y: m.clientY };
      }
      e.stopPropagation();
    },
    { capture: true, passive: false }
  );
