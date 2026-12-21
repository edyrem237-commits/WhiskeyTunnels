// Editor: Animations tab (pose keyframes, sprite sheets, 3D weapon models, orbit preview).
// ---------- animations ----------
let anims = WT_loadAnims(data),
  anDef = WT_animDefaults(data),
  anSel = Object.keys(anims)[0],
  anKey = 0,
  anPlay = true,
  anT0 = performance.now(),
  anDirty = false,
  anScrub = null;
const anStrip = a => {
  const o = Object.assign({}, a);
  delete o.cat;
  delete o.label;
  return JSON.stringify(o);
};
const anChanged = id => anStrip(anims[id]) !== anStrip(anDef[id]);
function anStatus(d) {
  anDirty = d;
  $('anStatus').textContent = d ? 'Unsaved animation changes' : 'Animations saved';
  $('anStatus').style.color = d ? '#f3c76a' : '#8c8578';
}
function anEdits() {
  const out = {};
  for (const id of Object.keys(anims))
    if (anChanged(id)) {
      const o = Object.assign({}, anims[id]);
      delete o.cat;
      delete o.label;
      out[id] = o;
    }
  return out;
}
function animUI() {
  anList();
  anPanel();
}
function anList() {
  const box = $('anItems');
  box.innerHTML = '';
  const f = $('anFilter').value.toLowerCase();
  for (const cat of ['player', 'enemy', 'weapon', 'object']) {
    const ids = Object.keys(anims).filter(
      id => anims[id].cat === cat && (!f || anims[id].label.toLowerCase().includes(f))
    );
    if (!ids.length) continue;
    const h = document.createElement('h3');
    h.textContent =
      cat === 'player' ? 'Player' : cat === 'enemy' ? 'Enemies' : cat === 'weapon' ? 'Weapons (3D models)' : 'Objects';
    box.append(h);
    for (const id of ids) {
      const A = anims[id],
        b = document.createElement('button');
      b.className = id === anSel ? 'on' : '';
      const t = document.createElement('span');
      t.textContent = A.label + (anChanged(id) ? ' *' : '');
      const tag = document.createElement('i');
      tag.textContent =
        A.kind === 'pose' ? 'POSE' : A.kind === 'model' ? (A.file ? '3D' : 'MODEL') : A.sheet ? 'SHEET' : 'SPRITE';
      if (A.sheet || A.file) tag.className = 'sheet';
      b.append(t, tag);
      b.onclick = () => {
        anSel = id;
        anKey = 0;
        animUI();
      };
      box.append(b);
    }
  }
}
$('anFilter').oninput = anList;
const anPreviewLen = () => +($('anLen') ? $('anLen').value : 1.2) || 1.2;
function anNow() {
  if (anScrub !== null) return anScrub;
  const len = anPreviewLen();
  return (((performance.now() - anT0) / 1000) % len) / len;
}
function anPanel() {
  const A = anims[anSel],
    E = $('anEdit');
  E.innerHTML = '';
  const h = document.createElement('h2');
  h.textContent = A.label;
  const sm = document.createElement('small');
  sm.style.color = '#8c8578';
  sm.textContent =
    anSel + ' / ' + (A.kind === 'pose' ? 'pose keyframes' : A.kind === 'model' ? '3D weapon model' : 'sprite sheet');
  E.append(h, sm);
  if (A.kind === 'pose') posePanel(E, A);
  else if (A.kind === 'model') modelPanel(E, A);
  else spritePanel(E, A);
}
function rowEl() {
  const r = document.createElement('div');
  r.className = 'row2';
  return r;
}
function lab(text, el) {
  const l = document.createElement('label');
  l.append(document.createTextNode(text), el);
  return l;
}
function num(v, min, max, step, on) {
  const i = document.createElement('input');
  i.type = 'range';
  i.min = min;
  i.max = max;
  i.step = step;
  i.value = v;
  const o = document.createElement('b');
  o.textContent = v;
  i.oninput = () => {
    o.textContent = i.value;
    on(+i.value);
  };
  const w = document.createElement('span');
  w.append(i, o);
  return w;
}
function posePanel(E, A) {
  const pv = document.createElement('canvas');
  pv.width = 520;
  pv.height = 320;
  pv.id = 'anPv';
  pv.style.cursor = 'grab';
  const tl = document.createElement('canvas');
  tl.width = 640;
  tl.height = 70;
  tl.id = 'anTl';
  tl.style.cursor = 'pointer';
  const r1 = rowEl();
  const play = document.createElement('button');
  play.textContent = anPlay ? 'Pause' : 'Play';
  play.onclick = () => {
    anPlay = !anPlay;
    anScrub = anPlay ? null : anNow();
    anT0 = performance.now();
    anPanel();
  };
  const len = document.createElement('input');
  len.type = 'number';
  len.id = 'anLen';
  len.min = '0.2';
  len.step = '0.1';
  len.value = '1.2';
  const add = document.createElement('button');
  add.textContent = 'Add key here';
  add.onclick = () => {
    const u = anScrub ?? anNow();
    const keys = sorted(A);
    const p = poseAtU(keys, u);
    A.keys.push({ t: +u.toFixed(3), a: Math.round(p.a), z: Math.round(p.z), ext: +p.ext.toFixed(2), ease: 'ease' });
    anKey = A.keys.length - 1;
    changed();
    anPanel();
  };
  const del = document.createElement('button');
  del.className = 'warn';
  del.textContent = 'Delete key';
  del.onclick = () => {
    if (A.keys.length <= 1) return;
    A.keys.splice(anKey, 1);
    anKey = 0;
    changed();
    anPanel();
  };
  r1.append(play, lab('Preview length (s)', len), add, del);
  const r0 = rowEl();
  const iso = document.createElement('button');
  iso.textContent = 'Snap to isometric';
  iso.onclick = () => {
    anCam.chosen = false;
    camTo(CAM_ISO.yaw, CAM_ISO.pitch, false);
  };
  const per = document.createElement('input');
  per.type = 'checkbox';
  per.id = 'anPersp';
  per.checked = anCam.persp;
  per.onchange = () => {
    anCam.persp = per.checked;
    anCam.chosen = true;
  };
  r0.append(iso, lab('Perspective ', per));
  const cn = document.createElement('span');
  cn.className = 'note';
  cn.textContent =
    'Drag the preview to orbit, wheel to zoom, click a face of the cube to look from that side. The game always uses the isometric view.';
  r0.append(cn);
  camHook(pv);
  E.append(pv, r0, r1, tl);
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent =
    A.keys.length > 1
      ? 'Click a marker to select it, drag it to move it in time. Click empty timeline to scrub (pauses). In the game the whole action is stretched to the swing time; the strike (when it can hit) is the middle band.'
      : 'A held pose: one key.';
  E.append(note);
  const k = A.keys[anKey];
  if (k) {
    const r2 = rowEl();
    r2.append(
      lab(
        'Time',
        num(k.t, 0, 1, 0.01, v => {
          k.t = v;
          changed();
        })
      ),
      lab(
        'Angle °',
        num(k.a, -180, 180, 1, v => {
          k.a = v;
          changed();
        })
      )
    );
    const r3 = rowEl();
    const ez = document.createElement('select');
    for (const e of ['ease', 'linear']) {
      const o = document.createElement('option');
      o.value = e;
      o.textContent = e === 'ease' ? 'Ease in/out' : 'Linear';
      ez.append(o);
    }
    ez.value = k.ease || 'ease';
    ez.onchange = () => {
      k.ease = ez.value;
      changed();
    };
    r3.append(
      lab(
        'Height px',
        num(k.z, -40, 80, 1, v => {
          k.z = v;
          changed();
        })
      ),
      lab(
        'Reach',
        num(k.ext, 0.2, 1.8, 0.01, v => {
          k.ext = v;
          changed();
        })
      ),
      lab('Ease into this key', ez)
    );
    const kh = document.createElement('b');
    kh.style.color = '#f3c76a';
    kh.textContent = 'Key ' + (anKey + 1) + ' of ' + A.keys.length;
    E.append(kh, r2, r3);
  }
  let drag = null;
  tl.onmousedown = e => {
    const x = e.offsetX,
      keys = A.keys;
    let hit = -1;
    keys.forEach((kk, i) => {
      if (Math.abs(20 + kk.t * 600 - x) < 8) hit = i;
    });
    if (hit >= 0) {
      anKey = hit;
      drag = hit;
    } else {
      anPlay = false;
      anScrub = clamp01((x - 20) / 600);
    }
  };
  tl.onmousemove = e => {
    if (drag !== null && e.buttons) {
      A.keys[drag].t = +clamp01((e.offsetX - 20) / 600).toFixed(3);
      anStatus(true);
    } else if (!anPlay && e.buttons) anScrub = clamp01((e.offsetX - 20) / 600);
  };
  const endDrag = () => {
    if (drag !== null) {
      drag = null;
      window.removeEventListener('mouseup', endDrag);
      anList();
      anPanel();
    }
  };
  tl.addEventListener('mousedown', () => {
    if (drag !== null) window.addEventListener('mouseup', endDrag);
  });
}
const clamp01 = v => Math.max(0, Math.min(1, v));
const sorted = A => [...A.keys].sort((a, b) => a.t - b.t);
const easeF = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
function poseAtU(keys, u) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= u) i++;
  const a = keys[i],
    b = keys[Math.min(i + 1, keys.length - 1)],
    sp = b.t - a.t,
    f = sp > 0 ? (b.ease === 'linear' ? x => x : easeF)(clamp01((u - a.t) / sp)) : 0;
  return { a: a.a + (b.a - a.a) * f, z: a.z + (b.z - a.z) * f, ext: a.ext + (b.ext - a.ext) * f };
}
function changed() {
  anStatus(true);
  anList();
}
// iso preview: a placeholder body and a blade, facing screen-right, like in the game
// Preview camera. Isometric = yaw 45, pitch 30 with no perspective, which matches the game exactly.
// You can orbit, zoom and switch perspective here; nothing about the camera is saved.
const CAM_ISO = { yaw: Math.PI / 4, pitch: Math.PI / 6 };
const anCam = { yaw: CAM_ISO.yaw, pitch: CAM_ISO.pitch, zoom: 1, persp: false, to: null };
const PXW = 44 * Math.SQRT2 * Math.cos(Math.PI / 6); // game pixels of height per world unit
function camTo(yaw, pitch, persp) {
  let d = yaw - anCam.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  anCam.to = { yaw: anCam.yaw + d, pitch, zoom: 1 };
  if (persp !== undefined) anCam.persp = persp;
  syncPersp();
}
function syncPersp() {
  const c = $('anPersp');
  if (c) c.checked = anCam.persp;
}
function camProj(W, H, cx, cy, scale) {
  // returns world (x, y, z in world units) -> {x, y, d}
  const cy_ = Math.cos(anCam.yaw),
    sy = Math.sin(anCam.yaw),
    cp = Math.cos(anCam.pitch),
    sp = Math.sin(anCam.pitch),
    D = 7;
  return (x, y, z) => {
    const r = x * sy - y * cy_,
      toward = x * cy_ + y * sy; // right, horizontal distance toward the camera
    const sx = r,
      syv = toward * sp - z * cp,
      depth = toward * cp + z * sp; // screen x, screen y (down), depth toward camera
    const f = anCam.persp ? D / Math.max(0.5, D - depth) : 1;
    return { x: cx + sx * scale * f, y: cy + syv * scale * f, d: depth };
  };
}
function camHook(pv) {
  let drag = null;
  pv.onmousedown = e => {
    drag = { x: e.clientX, y: e.clientY, moved: false };
    anCam.to = null;
    pv.style.cursor = 'grabbing';
  };
  const mv = e => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.moved) return;
    if (!anCam.chosen) anCam.persp = true;
    anCam.yaw -= dx * 0.01;
    anCam.pitch = Math.max(-0.2, Math.min(1.55, anCam.pitch + dy * 0.01));
    syncPersp();
  };
  const upF = e => {
    if (!drag) return;
    const was = drag;
    drag = null;
    pv.style.cursor = 'grab';
    if (!was.moved) {
      const r = pv.getBoundingClientRect();
      cubeClick(e.clientX - r.left, e.clientY - r.top);
    }
    removeEventListener('mousemove', mv);
    removeEventListener('mouseup', upF);
  };
  pv.addEventListener('mousedown', () => {
    addEventListener('mousemove', mv);
    addEventListener('mouseup', upF);
  });
  pv.onwheel = e => {
    e.preventDefault();
    anCam.zoom = Math.max(0.4, Math.min(3, anCam.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
  };
}
// view cube: the world axes, like Blender's. In the isometric view you see TOP, +X and +Y
const CUBE = [
  { n: [0, 0, 1], l: 'TOP', yaw: null, pitch: 1.55 },
  { n: [0, 0, -1], l: 'BOTTOM', yaw: null, pitch: -0.2 },
  { n: [1, 0, 0], l: '+X' },
  { n: [-1, 0, 0], l: '-X' },
  { n: [0, 1, 0], l: '+Y' },
  { n: [0, -1, 0], l: '-Y' },
];
let cubeHits = [];
function cubeFaces(n) {
  // 4 corners of the face with normal n on a cube of half size 1
  const ax = [1, 0, 0],
    ay = [0, 1, 0],
    az = [0, 0, 1];
  const basis = [ax, ay, az],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k = basis.findIndex(v => Math.abs(dot(v, n)) > 0.9),
    sgn = Math.sign(dot(basis[k], n)),
    o = basis.filter((_, i) => i !== k);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]) => [0, 1, 2].map(i => basis[k][i] * sgn + o[0][i] * u + o[1][i] * v));
}
function drawCube(c, W) {
  const pr = (() => {
    const save = anCam.persp;
    anCam.persp = false;
    const f = camProj(0, 0, W - 46, 46, 15);
    anCam.persp = save;
    return f;
  })();
  cubeHits = [];
  const faces = CUBE.map(F => {
    const pts = cubeFaces(F.n).map(q => pr(q[0], q[1], q[2]));
    return { F, pts, d: pts.reduce((s, q) => s + q.d, 0) / 4 };
  }).sort((a, b) => a.d - b.d);
  for (const f of faces) {
    const camDir = [
      Math.cos(anCam.yaw) * Math.cos(anCam.pitch),
      Math.sin(anCam.yaw) * Math.cos(anCam.pitch),
      Math.sin(anCam.pitch),
    ];
    const facing = f.F.n[0] * camDir[0] + f.F.n[1] * camDir[1] + f.F.n[2] * camDir[2];
    if (facing <= 0.02) continue;
    c.beginPath();
    f.pts.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
    c.closePath();
    c.fillStyle = f.F.l === 'TOP' ? '#6a4f1f' : '#2b2825';
    c.globalAlpha = 0.55 + 0.45 * facing;
    c.fill();
    c.globalAlpha = 1;
    c.strokeStyle = '#e9e4d4';
    c.lineWidth = 1;
    c.stroke();
    const mx = f.pts.reduce((s, q) => s + q.x, 0) / 4,
      my = f.pts.reduce((s, q) => s + q.y, 0) / 4;
    if (facing > 0.35) {
      c.fillStyle = '#e9e4d4';
      c.font = 'bold 8px "Courier New",monospace';
      c.textAlign = 'center';
      c.fillText(f.F.l, mx, my + 3);
      c.textAlign = 'left';
    }
    cubeHits.push({ F: f.F, pts: f.pts });
  }
  c.fillStyle = '#8c8578';
  c.font = '10px "Courier New",monospace';
  c.textAlign = 'center';
  c.fillText(anCam.persp ? 'PERSP' : 'ORTHO', W - 46, 96);
  c.textAlign = 'left';
}
function cubeClick(x, y) {
  const inPoly = pts => {
    let ins = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i],
        b = pts[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) ins = !ins;
    }
    return ins;
  };
  for (let i = cubeHits.length - 1; i >= 0; i--) {
    const h = cubeHits[i];
    if (inPoly(h.pts)) {
      const n = h.F.n;
      if (h.F.yaw === null) camTo(anCam.yaw, h.F.pitch);
      else camTo(Math.atan2(n[1], n[0]), 0);
      return;
    }
  }
}
function shadeC(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = v => Math.max(0, Math.min(255, Math.round(v * f)));
  return 'rgb(' + ch((n >> 16) & 255) + ',' + ch((n >> 8) & 255) + ',' + ch(n & 255) + ')';
}
function drawPosePreview() {
  const cv = $('anPv'),
    A = anims[anSel];
  if (!cv || !A || A.kind !== 'pose') return;
  if (anCam.to) {
    const t = anCam.to,
      k = 0.2;
    anCam.yaw += (t.yaw - anCam.yaw) * k;
    anCam.pitch += (t.pitch - anCam.pitch) * k;
    anCam.zoom += (t.zoom - anCam.zoom) * k;
    if (Math.abs(t.yaw - anCam.yaw) + Math.abs(t.pitch - anCam.pitch) + Math.abs(t.zoom - anCam.zoom) < 0.002) {
      anCam.yaw = t.yaw;
      anCam.pitch = t.pitch;
      anCam.zoom = t.zoom;
      anCam.to = null;
    }
  }
  const c = cv.getContext('2d'),
    W = cv.width,
    H = cv.height,
    ZS = 44 / 32;
  c.fillStyle = '#0a0908';
  c.fillRect(0, 0, W, H);
  const S3 = camProj(W, H, W / 2, H / 2 + 40, 44 * Math.SQRT2 * anCam.zoom),
    Z = px => px / PXW; // heights in game px -> world units
  const items = []; // painter's sort by depth
  const quad = (pts, fill) => {
    const q = pts.map(p => S3(p[0], p[1], p[2]));
    items.push({
      d: q.reduce((s, v) => s + v.d, 0) / q.length,
      draw() {
        c.beginPath();
        q.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      },
    });
  };
  // floor (drawn first, always under everything)
  for (let y = -2; y <= 1; y++)
    for (let x = -2; x <= 1; x++) {
      const q = [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ].map(p => S3(p[0], p[1], 0));
      c.beginPath();
      q.forEach((v, i) => (i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)));
      c.closePath();
      c.fillStyle = (x + y) & 1 ? '#2b2825' : '#282522';
      c.fill();
    }
  const camDir = [
    Math.cos(anCam.yaw) * Math.cos(anCam.pitch),
    Math.sin(anCam.yaw) * Math.cos(anCam.pitch),
    Math.sin(anCam.pitch),
  ];
  const box = (x0, y0, x1, y1, z0, z1, col) => {
    // axis-aligned box, faces shaded by direction, back faces skipped
    const sh = (n, f) => {
      const lit = 0.55 + 0.45 * Math.max(0, n[0] * -0.3 + n[1] * 0.5 + n[2] * 0.8);
      return shadeC(col, lit * f);
    };
    /** @type {[number[], number[][]][]} */
    const F = [
      [
        [0, 0, 1],
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
      ],
      [
        [1, 0, 0],
        [
          [x1, y0, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x1, y0, z1],
        ],
      ],
      [
        [-1, 0, 0],
        [
          [x0, y0, z0],
          [x0, y1, z0],
          [x0, y1, z1],
          [x0, y0, z1],
        ],
      ],
      [
        [0, 1, 0],
        [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1],
        ],
      ],
      [
        [0, -1, 0],
        [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y0, z1],
          [x0, y0, z1],
        ],
      ],
      [
        [0, 0, -1],
        [
          [x0, y0, z0],
          [x1, y0, z0],
          [x1, y1, z0],
          [x0, y1, z0],
        ],
      ],
    ];
    for (const [n, pts] of F) if (n[0] * camDir[0] + n[1] * camDir[1] + n[2] * camDir[2] > 0) quad(pts, sh(n, 1));
  };
  const u = anNow(),
    keys = sorted(A),
    p = poseAtU(keys, u),
    face = -Math.PI / 4,
    ang = face + (p.a * Math.PI) / 180,
    r = 0.3,
    h = 30 * ZS,
    L = 1.35 * p.ext * 0.85;
  box(-r * 0.8, -r * 0.8, r * 0.8, r * 0.8, 0, Z(h), '#d4cfc0');
  box(-r * 0.5, -r * 0.5, r * 0.5, r * 0.5, Z(h), Z(h + 10 * ZS), '#e9e4d4');
  const hx = Math.cos(face + 0.9) * r * 0.7,
    hy = Math.sin(face + 0.9) * r * 0.7,
    hz = Z(h * 0.55);
  const tx = hx + Math.cos(ang) * L,
    ty = hy + Math.sin(ang) * L,
    tz = hz + Z(p.z * ZS);
  const hand = S3(hx, hy, hz),
    tip = S3(tx, ty, tz),
    mid = S3((hx + tx) / 2, (hy + ty) / 2, (hz + tz) / 2);
  items.push({
    d: mid.d + 0.05,
    draw() {
      c.strokeStyle = '#cfd6de';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(hand.x, hand.y);
      c.lineTo(tip.x, tip.y);
      c.stroke();
      c.fillStyle = '#f3c76a';
      c.fillRect(tip.x - 3, tip.y - 3, 6, 6);
    },
  });
  items.sort((a, b) => a.d - b.d).forEach(it => it.draw());
  const f1 = S3(Math.cos(face) * 0.9, Math.sin(face) * 0.9, 0);
  c.fillStyle = '#f3c76a';
  c.fillRect(f1.x - 3, f1.y - 3, 6, 6);
  c.fillStyle = '#8c8578';
  c.font = '12px "Courier New",monospace';
  c.fillText('yellow dot = facing', 10, 18);
  c.fillText('t ' + u.toFixed(2), 10, 34);
  const isIso =
    !anCam.persp &&
    Math.abs(Math.atan2(Math.sin(anCam.yaw - CAM_ISO.yaw), Math.cos(anCam.yaw - CAM_ISO.yaw))) < 0.01 &&
    Math.abs(anCam.pitch - CAM_ISO.pitch) < 0.01;
  c.fillText(isIso ? 'ISOMETRIC (game view)' : 'preview only', 10, 50);
  drawCube(c, W);
  // timeline
  const tl = $('anTl');
  if (!tl) return;
  const t = tl.getContext('2d');
  t.fillStyle = '#0a0908';
  t.fillRect(0, 0, tl.width, tl.height);
  if (A.keys.length > 1 && anSel.includes('swing')) {
    for (const [a, b, col, txt] of /** @type {[number, number, string, string][]} */ ([
      [0, 0.31, '#1b1a17', 'WIND-UP'],
      [0.31, 0.57, '#3a1f1f', 'STRIKE'],
      [0.57, 1, '#1b1a17', 'RECOVER'],
    ])) {
      t.fillStyle = col;
      t.fillRect(20 + a * 600, 10, (b - a) * 600, 40);
      t.fillStyle = '#5e5850';
      t.font = '10px "Courier New",monospace';
      t.fillText(txt, 24 + a * 600, 22);
    }
  } else {
    t.fillStyle = '#1b1a17';
    t.fillRect(20, 10, 600, 40);
  }
  t.strokeStyle = '#4a453e';
  t.strokeRect(20.5, 10.5, 600, 40);
  A.keys.forEach((k, i) => {
    const x = 20 + k.t * 600;
    t.fillStyle = i === anKey ? '#f3c76a' : '#e9e4d4';
    t.fillRect(x - 6, 22, 12, 22);
    t.fillStyle = '#000';
    t.font = 'bold 10px "Courier New",monospace';
    t.fillText(String(i + 1), x - 3, 37);
  });
  t.fillStyle = '#e14b4b';
  t.fillRect(20 + u * 600 - 1, 6, 2, 50);
  t.fillStyle = '#8c8578';
  t.font = '10px "Courier New",monospace';
  t.fillText('0', 16, 66);
  t.fillText('1', 616, 66);
}
function spritePanel(E, A) {
  const pv = document.createElement('canvas');
  pv.width = 300;
  pv.height = 240;
  pv.id = 'anSp';
  const r1 = rowEl();
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/*';
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    const url = await new Promise(res => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.readAsDataURL(f);
    });
    A.sheet = url;
    changed();
    anPanel();
  };
  const clr = document.createElement('button');
  clr.className = 'warn';
  clr.textContent = 'Remove sheet';
  clr.onclick = () => {
    A.sheet = '';
    changed();
    anPanel();
  };
  r1.append(lab('Sprite sheet', file), clr);
  const field = (k, min, step, w) => {
    const i = document.createElement('input');
    i.type = typeof A[k] === 'number' ? 'number' : 'text';
    if (min !== undefined) {
      i.min = min;
      i.step = step;
    }
    i.value = A[k];
    if (w) i.style.width = w;
    i.oninput = () => {
      A[k] = i.type === 'number' ? +i.value : i.value;
      changed();
    };
    return i;
  };
  const loop = document.createElement('input');
  loop.type = 'checkbox';
  loop.checked = A.loop;
  loop.onchange = () => {
    A.loop = loop.checked;
    changed();
  };
  const r2 = rowEl();
  r2.append(
    lab('Columns', field('cols', 1, 1)),
    lab('Rows', field('rows', 1, 1)),
    lab('Frames', field('count', 1, 1)),
    lab('FPS', field('fps', 1, 1)),
    lab('Scale', field('scale', 0.1, 0.1)),
    lab('Loop', loop)
  );
  const r3 = rowEl();
  r3.append(lab('Frame order (blank = in order, e.g. 0,1,2,1)', field('order', undefined, undefined, '260px')));
  E.append(r1, r2, r3, pv);
  const strip = document.createElement('div');
  strip.id = 'anStrip';
  strip.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px';
  E.append(strip);
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = A.sheet
    ? 'Click a frame below to add it to the order. Sheets are saved in this browser (keep them small); exporting includes them.'
    : 'No sheet yet: the game keeps the placeholder shape for this one.';
  E.append(note);
  if (A.sheet) {
    const img = new Image();
    img.onload = () => {
      const cols = Math.max(1, A.cols | 0),
        rows = Math.max(1, A.rows | 0),
        fw = img.width / cols,
        fh = img.height / rows,
        n = Math.min(A.count || cols * rows, cols * rows);
      for (let i = 0; i < n; i++) {
        const c = document.createElement('canvas');
        c.width = 56;
        c.height = 56;
        c.style.cssText = 'margin:0;cursor:pointer;width:56px;height:56px';
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        const k = Math.min(56 / fw, 56 / fh);
        g.drawImage(
          img,
          (i % cols) * fw,
          Math.floor(i / cols) * fh,
          fw,
          fh,
          (56 - fw * k) / 2,
          (56 - fh * k) / 2,
          fw * k,
          fh * k
        );
        g.fillStyle = '#f3c76a';
        g.font = 'bold 10px monospace';
        g.fillText(String(i), 2, 10);
        c.onclick = () => {
          A.order = (A.order ? A.order + ',' : '') + i;
          changed();
          anPanel();
        };
        strip.append(c);
      }
    };
    img.src = A.sheet;
  }
}
// ---------- 3D weapon models ----------
function modelPanel(E, A) {
  const r1 = rowEl();
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.glb,.gltf,model/gltf-binary,model/gltf+json';
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    A.file = await new Promise(res => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.readAsDataURL(f);
    });
    changed();
    anPanel();
  };
  const clr = document.createElement('button');
  clr.className = 'warn';
  clr.textContent = 'Remove model';
  clr.onclick = () => {
    A.file = '';
    changed();
    anPanel();
  };
  r1.append(lab('Model (.glb, or .gltf with everything embedded)', file), clr);
  const png = document.createElement('input');
  png.type = 'file';
  png.accept = 'image/png,image/webp';
  png.onchange = async () => {
    const f = png.files[0];
    if (!f) return;
    A.png = await new Promise(res => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.readAsDataURL(f);
    });
    changed();
    anPanel();
  };
  const clrPng = document.createElement('button');
  clrPng.className = 'warn';
  clrPng.textContent = 'Remove 2D sprite';
  clrPng.onclick = () => {
    A.png = '';
    changed();
    anPanel();
  };
  const r1b = rowEl();
  r1b.append(lab('2D sprite (transparent side view: grip 25% from the left, point to the right)', png), clrPng);
  const axis = document.createElement('select');
  for (const [v, t] of [
    ['auto', 'auto (longest side)'],
    ['x', 'X'],
    ['y', 'Y'],
    ['z', 'Z'],
  ]) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t;
    axis.append(o);
  }
  axis.value = A.axis;
  axis.onchange = () => {
    A.axis = axis.value;
    changed();
  };
  const flip = document.createElement('input');
  flip.type = 'checkbox';
  flip.checked = A.flip;
  flip.onchange = () => {
    A.flip = flip.checked;
    changed();
  };
  const r2 = rowEl();
  r2.append(lab('Length axis', axis), lab('Tip at the low end (flip)', flip));
  const r3 = rowEl();
  r3.append(
    lab(
      'Grip (0 butt, 1 tip)',
      num(A.grip, 0, 0.9, 0.01, v => {
        A.grip = v;
        changed();
      })
    ),
    lab(
      'Roll (degrees)',
      num(A.roll, -180, 180, 5, v => {
        A.roll = v;
        changed();
      })
    ),
    lab(
      'Length x reach',
      num(A.scale, 0.3, 2.5, 0.05, v => {
        A.scale = v;
        changed();
      })
    )
  );
  const pv = document.createElement('canvas');
  pv.width = 420;
  pv.height = 300;
  pv.id = 'anModel';
  const info = document.createElement('p');
  info.className = 'note';
  info.id = 'anModelInfo';
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent =
    'The game draws the model from the hand along the weapon line in every pose (rest, block, all four swings), lit and seen from the isometric camera. Preview: the right swing on a loop, and the inventory picture. Point the tip with Length axis and flip, set where the hand holds it with Grip, turn the edge with Roll. Keep files small (low poly, small textures): they are saved in this browser, and exporting includes them.';
  E.append(r1, r1b, r2, r3, pv, info, note);
}
function drawModelPreview() {
  const cv = /** @type {HTMLCanvasElement} */ ($('anModel')),
    A = anims[anSel];
  if (!cv || !A || A.kind !== 'model') return;
  const c = cv.getContext('2d'),
    inf = WT_MODELS.info(A);
  $('anModelInfo').textContent = inf.msg;
  $('anModelInfo').style.color = inf.state === 'error' ? '#e14b4b' : '#8c8578';
  c.fillStyle = '#0a0908';
  c.fillRect(0, 0, cv.width, cv.height);
  // ground diamond and a placeholder body at the centre, as in the game (44 x 22 px half tiles), shown at 2x
  c.save();
  c.translate(170, 150);
  c.scale(2, 2);
  const cx = 0,
    cy = 40,
    S = (x, y) => ({ x: cx + (x - y) * 44, y: cy + (x + y) * 22 });
  c.fillStyle = '#2b2825';
  c.beginPath();
  for (const [x, y] of [
    [-0.7, -0.7],
    [0.7, -0.7],
    [0.7, 0.7],
    [-0.7, 0.7],
  ]) {
    const p = S(x, y);
    c.lineTo(p.x, p.y);
  }
  c.fill();
  c.fillStyle = '#4a453e';
  c.fillRect(cx - 10, cy - 46, 20, 46);
  const it = data.items[anSel.replace(/^weapon\./, '')],
    reach = it && it.reach ? it.reach : 1.2,
    sw = anims['player.swing_right'],
    u = (performance.now() / 1600) % 1,
    p =
      sw && sw.kind === 'pose'
        ? poseAtU(
            [...sw.keys].sort((a, b) => a.t - b.t),
            u
          )
        : { a: 40, z: 16, ext: 0.85 },
    face = -Math.PI / 4,
    ang = face + (p.a * Math.PI) / 180,
    Lw = reach * p.ext * 0.85,
    hand = S(Math.cos(face + 0.9) * 0.25, Math.sin(face + 0.9) * 0.25);
  hand.y -= 46 * 0.55;
  const ok = A.file && WT_MODELS.draw(c, A, hand.x, hand.y, Math.cos(ang) * Lw, Math.sin(ang) * Lw, p.z * (44 / 32));
  if (!ok) {
    const t = S(Math.cos(face + 0.9) * 0.25 + Math.cos(ang) * Lw, Math.sin(face + 0.9) * 0.25 + Math.sin(ang) * Lw);
    c.strokeStyle = '#8c8578';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(hand.x, hand.y);
    c.lineTo(t.x, t.y - 46 * 0.55 - p.z * (44 / 32));
    c.stroke();
    c.lineWidth = 1;
  }
  c.restore();
  // inventory picture
  c.strokeStyle = '#4a453e';
  c.strokeRect(340, 20, 60, 150);
  const ic = A.file ? WT_MODELS.icon(A) : null;
  if (ic) {
    const k = 142 / (ic.height * 0.8);
    c.drawImage(ic, 370 - (ic.width * k) / 2, 95 - (ic.height * k) / 2, ic.width * k, ic.height * k);
  }
  c.fillStyle = '#8c8578';
  c.font = '12px "Courier New",monospace';
  c.fillText('swing right (game view, 2x)', 10, 18);
  c.fillText('inventory', 336, 186);
}
const spImg = {};
function drawSpritePreview() {
  const cv = $('anSp'),
    A = anims[anSel];
  if (!cv || !A || A.kind !== 'sprite') return;
  const c = cv.getContext('2d');
  c.fillStyle = '#0a0908';
  c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#2b2825';
  c.beginPath();
  c.moveTo(150, 170);
  c.lineTo(194, 192);
  c.lineTo(150, 214);
  c.lineTo(106, 192);
  c.fill();
  if (!A.sheet) {
    c.fillStyle = '#4a453e';
    c.font = '12px "Courier New",monospace';
    c.fillText('no sheet: placeholder in game', 40, 120);
    return;
  }
  let img = spImg[A.sheet];
  if (!img) {
    img = spImg[A.sheet] = new Image();
    img.src = A.sheet;
  }
  if (!img.complete) return;
  const cols = Math.max(1, A.cols | 0),
    rows = Math.max(1, A.rows | 0),
    fw = img.width / cols,
    fh = img.height / rows;
  const order = String(A.order || '')
      .split(',')
      .map(x => parseInt(x))
      .filter(x => x >= 0),
    n = order.length || Math.max(1, Math.min(A.count || cols * rows, cols * rows));
  let f = Math.floor((performance.now() / 1000) * (A.fps || 8));
  f = A.loop ? f % n : Math.min(f % (n + 8), n - 1);
  const idx = order.length ? order[f] : f;
  const sc = ((A.scale || 1) * 44) / 32;
  c.imageSmoothingEnabled = false;
  c.drawImage(
    img,
    (idx % cols) * fw,
    Math.floor(idx / cols) * fh,
    fw,
    fh,
    150 - (fw * sc) / 2,
    192 - fh * sc,
    fw * sc,
    fh * sc
  );
  c.fillStyle = '#8c8578';
  c.font = '12px "Courier New",monospace';
  c.fillText('frame ' + idx, 10, 18);
}
(function anLoop() {
  if (!$('anims').hidden) {
    drawPosePreview();
    drawSpritePreview();
    drawModelPreview();
  }
  requestAnimationFrame(anLoop);
})();
$('anSave').onclick = () => {
  try {
    localStorage.setItem(WT_ANIMS_KEY, JSON.stringify(anEdits()));
    anStatus(false);
  } catch (e) {
    alert("Could not save: the sprite sheets are too big for this browser's storage. Export instead.");
  }
};
$('anExport').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ type: 'whiskeytunnels-animations', actions: anEdits() }, null, 1)], {
      type: 'application/json',
    })
  );
  a.download = 'whiskeytunnels-animations.json';
  a.click();
};
$('anImport').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const j = JSON.parse(await f.text()),
      src = j.actions || j;
    let n = 0;
    for (const [id, v] of Object.entries(src))
      if (anims[id] && v && v.kind === anims[id].kind) {
        anims[id] = Object.assign({}, anims[id], v, { cat: anims[id].cat, label: anims[id].label });
        n++;
      }
    anStatus(true);
    animUI();
    alert('Imported ' + n + ' animations.');
  } catch (err) {
    alert('That file is not an animations file.');
  }
  e.target.value = '';
};
$('anResetOne').onclick = () => {
  anims[anSel] = JSON.parse(JSON.stringify(anDef[anSel]));
  anKey = 0;
  anStatus(true);
  animUI();
};
