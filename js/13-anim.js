// Weapon poses and sprite sheets (from WT_loadAnims in js/data.js and data/anims.json), projectiles.
// ---------- weapon animation ----------
// A pose is: horizontal angle offset from facing, tip height above the hand (px), and reach multiplier.
const REST = { a: 0.75, z: 16, ext: 0.85 };
const POSES = {
  left: { start: { a: -1.5, z: 8, ext: 0.95 }, end: { a: 1.4, z: 4, ext: 1 } },
  right: { start: { a: 1.5, z: 8, ext: 0.95 }, end: { a: -1.4, z: 4, ext: 1 } },
  over: { start: { a: 0.1, z: 46, ext: 0.55 }, end: { a: 0, z: -14, ext: 1 } },
  thrust: { start: { a: 0.15, z: 4, ext: 0.45 }, end: { a: 0, z: 2, ext: 1.3 } },
};
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const lerpP = (p, q, k) => ({ a: p.a + (q.a - p.a) * k, z: p.z + (q.z - p.z) * k, ext: p.ext + (q.ext - p.ext) * k });
// Poses come from data/anims.json / the editor's Animations tab: keyframes over the action's time (0..1), angle in degrees
const AN = window.WT_loadAnims ? WT_loadAnims(D) : {};
const EASE = { ease, linear: t => t };
function keysAt(keys, u) {
  if (!keys || !keys.length) return REST;
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= u) i++;
  const k0 = keys[i],
    k1 = keys[Math.min(i + 1, keys.length - 1)];
  const span = k1.t - k0.t,
    f = span > 0 ? (EASE[k1.ease] || ease)(clamp((u - k0.t) / span, 0, 1)) : 0;
  return {
    a: ((k0.a + (k1.a - k0.a) * f) * Math.PI) / 180,
    z: k0.z + (k1.z - k0.z) * f,
    ext: k0.ext + (k1.ext - k0.ext) * f,
  };
}
const animKeys = id => (AN[id] && AN[id].kind === 'pose' ? [...AN[id].keys].sort((a, b) => a.t - b.t) : null);
const restPose = o => keysAt(animKeys((o.team === 'party' ? 'player' : 'enemy') + '.rest'), 0);
const blockPose = () => keysAt(animKeys('player.block'), 0) || { a: 0.2, z: 26, ext: 0.7 };
function poseAt(an, t) {
  const keys = animKeys((an.set || 'player') + '.swing_' + an.dir);
  if (keys) return keysAt(keys, clamp(t / (an.wind + an.strike + an.rec), 0, 1));
  const P = POSES[an.dir] || POSES.right;
  if (t < an.wind) return lerpP(REST, P.start, ease(t / an.wind));
  if (t < an.wind + an.strike) return lerpP(P.start, P.end, ease((t - an.wind) / an.strike));
  return lerpP(P.end, REST, ease(Math.min(1, (t - an.wind - an.strike) / an.rec)));
}
// sprite sheets (your art). An action with a sheet replaces the placeholder block for that thing
const SPRIMG = {};
function spriteAnim(id) {
  const A = AN[id];
  if (!A || A.kind !== 'sprite' || !A.sheet) return null;
  let c = SPRIMG[id];
  if (!c || c.src !== A.sheet) {
    const img = new Image();
    img.src = A.sheet;
    c = SPRIMG[id] = { img, src: A.sheet };
  }
  return c.img.complete && c.img.naturalWidth ? { A, img: c.img } : null;
}
function drawSprite(id, wx, wy, t0, flip, alpha) {
  const S = spriteAnim(id);
  if (!S) return false;
  const { A, img } = S,
    cols = Math.max(1, A.cols | 0),
    rows = Math.max(1, A.rows | 0),
    fw = img.naturalWidth / cols,
    fh = img.naturalHeight / rows;
  const order = String(A.order || '')
      .split(',')
      .map(x => parseInt(x))
      .filter(x => x >= 0),
    n = order.length || Math.max(1, Math.min(A.count | 0 || cols * rows, cols * rows));
  let f = Math.floor((time - (t0 || 0)) * (A.fps || 8));
  f = A.loop ? f % n : Math.min(f, n - 1);
  const idx = order.length ? order[f] : f;
  const sx = (idx % cols) * fw,
    sy = Math.floor(idx / cols) * fh,
    p = toScreen(wx, wy),
    sc = (A.scale || 1) * ZS,
    w = fw * sc,
    h = fh * sc;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(p.x, p.y);
  if (flip) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, sy, fw, fh, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
const faceFlip = o => {
  const a = toScreen(o.x, o.y),
    b = toScreen(o.x + Math.cos(o.face), o.y + Math.sin(o.face));
  return b.x < a.x;
};
function entSprite(o) {
  const moving = Math.hypot(o.x - (o.lx ?? o.x), o.y - (o.ly ?? o.y)) > 0.001;
  o.lx = o.x;
  o.ly = o.y;
  let st, base;
  if (o.team === 'party') {
    base = 'player.' + o.cid + '.';
    st = o.atk ? 'attack' : o === ctrl && aiming ? 'cast' : o.hurtT > 0 ? 'hurt' : moving ? 'walk' : 'idle';
  } else {
    base = 'enemy.' + o.type + '.';
    st = o.st === 'wind' || o.anim ? 'attack' : 'walk';
  }
  if (o.sprSt !== st) {
    o.sprSt = st;
    o.sprT = time;
  }
  return (
    drawSprite(base + st, o.x, o.y, o.sprT, faceFlip(o)) ||
    drawSprite(base + (o.team === 'party' ? 'idle' : 'walk'), o.x, o.y, 0, faceFlip(o))
  );
}
function weaponLook(o) {
  if (o.team === 'party' && o.hand === 'heal' && o.healPick && IT[o.healPick])
    return { shape: 'fist', len: 0.5, col: IT[o.healPick].color, twoHanded: false };
  if (o.team === 'party') {
    if (o.hand === 'offhand' || o.hand === 'spell') return null;
    // a dual wield swing draws the weapon that is actually swinging
    const id = dualWielding(o) && o.atk && o.atk.wid ? o.atk.wid : weaponId(o),
      w = IT[id];
    return w
      ? {
          shape: w.shape,
          len: w.reach,
          col: w.color,
          twoHanded: !!w.twoHanded,
          model: AN['weapon.' + id],
          glow: w.glow || null,
        }
      : { shape: 'fist', len: 0.5, col: o.c.color, twoHanded: false };
  }
  // Enemies also carry rigid 3D weapon models matching their archetype
  if (o.type === 'archer' || o.type === 'skeleton_archer')
    return { shape: 'bow', len: 0.95, col: '#bf9259', twoHanded: true };
  if (o.type === 'skeleton_mage') return { shape: 'book', len: 0.72, col: '#7a5530', twoHanded: false };
  if (o.type === 'zombie') return { shape: 'fist', len: 0.5, col: '#6b7d5e', twoHanded: false };
  return {
    shape: o.type === 'brute' ? 'mace' : o.type === 'grunt' ? 'axe' : 'sword',
    len: Math.min(1.4, o.b.reach),
    col: o.type === 'brute' ? '#9fb0c8' : '#b8b0a0',
    twoHanded: o.type === 'brute',
  };
}

// ---------- rigid-body 3D weapon kinematics & flat-shaded 3D models ----------
// Vertical scale: 1 world unit of Z equals HW screen pixels.
const WU_Z = HW;

// Compute a rigid-body 3D weapon transform: constant 3D length L (never elongated by pose.ext!).
// pose.ext translates the hand/arm forward or back along the swing axis; pose.z pitches the rigid weapon in 3D.
function weaponRigidPose(o, look, pose, face, handZ, side = 1) {
  const ang = face + pose.a;
  const L = Math.max(0.35, look.len * 0.9);
  // Match the approved medium-scale preview. Scale model coordinates about the grip,
  // including procedural details and support-hand sockets, independently of combat reach.
  const modelScale = o.team === 'party' ? Dolls.weaponScale() : 1;
  const length = L * modelScale;
  const grip = (look.shape === 'musket' ? 0 : 0.9) * side;
  const armSlide = ((pose.ext || 0.85) - 0.85) * 0.42;
  const [dx, dy] = o.team === 'party' ? Dolls.offset(o, side, handZ, false, pose.stowed) : [0, 0];
  const hx = o.x + dx / (2 * HW) + Math.cos(face + grip) * o.r * 0.7 + Math.cos(ang) * armSlide;
  const hy = o.y - dx / (2 * HW) + Math.sin(face + grip) * o.r * 0.7 + Math.sin(ang) * armSlide;
  const hz = (handZ - dy) / WU_Z;
  const pitch = clamp(Math.atan2(((pose.z || 0) * ZS) / WU_Z, 0.85), -1.25, 1.25);
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    ca = Math.cos(ang),
    sa = Math.sin(ang);
  // Orthonormal 3D basis: fwd (grip->tip), right (horizontal perp), up (perp to both)
  const fwd = { x: ca * cp, y: sa * cp, z: sp };
  const right = { x: sa, y: -ca, z: 0 };
  const up = { x: -ca * sp, y: -sa * sp, z: cp };
  const hand = { x: hx, y: hy, z: hz };
  const tip = { x: hx + fwd.x * length, y: hy + fwd.y * length, z: hz + fwd.z * length };
  return { hand, tip, fwd, right, up, L, modelScale, ang, pitch, stowed: !!pose.stowed };
}

function proj3(wx, wy, wz) {
  return { x: sxOf(wx, wy), y: syOf(wx, wy) - wz * WU_Z };
}

function localPt(rig, f, r, u) {
  const { modelScale } = rig;
  return proj3(
    rig.hand.x + modelScale * (rig.fwd.x * f + rig.right.x * r + rig.up.x * u),
    rig.hand.y + modelScale * (rig.fwd.y * f + rig.right.y * r + rig.up.y * u),
    rig.hand.z + modelScale * (rig.fwd.z * f + rig.right.z * r + rig.up.z * u)
  );
}

// Flat-shaded hard-edged 3D prism in weapon-local coordinates (f along length, r width, u thickness/height).
// Backface-culled in screen space and sorted back-to-front by centroid depth.
const BOX_FACES = [
  { idx: [0, 1, 2, 3], shade: 0.72 }, // -u bottom
  { idx: [4, 7, 6, 5], shade: 1.18 }, // +u top
  { idx: [0, 4, 5, 1], shade: 0.85 }, // -r left
  { idx: [3, 2, 6, 7], shade: 1.0 }, // +r right
  { idx: [0, 3, 7, 4], shade: 0.65 }, // -f butt
  { idx: [1, 5, 6, 2], shade: 1.08 }, // +f front
];

function drawBox3D(rig, f0, f1, r0, r1, u0, u1, col) {
  const pts = [
    localPt(rig, f0, r0, u0),
    localPt(rig, f1, r0, u0),
    localPt(rig, f1, r1, u0),
    localPt(rig, f0, r1, u0),
    localPt(rig, f0, r0, u1),
    localPt(rig, f1, r0, u1),
    localPt(rig, f1, r1, u1),
    localPt(rig, f0, r1, u1),
  ];
  // Compute isometric camera depth (x + y - z*0.3) per face so closer faces paint over farther ones
  const visFaces = [];
  for (const face of BOX_FACES) {
    const a = pts[face.idx[0]],
      b = pts[face.idx[1]],
      c = pts[face.idx[2]],
      d = pts[face.idx[3]];
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross <= 0) continue; // backface culled
    visFaces.push({ pts: [a, b, c, d], shade: face.shade });
  }
  for (const vf of visFaces) {
    ctx.beginPath();
    ctx.moveTo(vf.pts[0].x, vf.pts[0].y);
    ctx.lineTo(vf.pts[1].x, vf.pts[1].y);
    ctx.lineTo(vf.pts[2].x, vf.pts[2].y);
    ctx.lineTo(vf.pts[3].x, vf.pts[3].y);
    ctx.closePath();
    ctx.fillStyle = shade(col, vf.shade);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

// Tapered 3D blade tip (4-sided pyramid from base quad at f0 to point at f1)
function drawTip3D(rig, f0, f1, hw, hu, col) {
  const b0 = localPt(rig, f0, -hw, -hu),
    b1 = localPt(rig, f0, hw, -hu),
    b2 = localPt(rig, f0, hw, hu),
    b3 = localPt(rig, f0, -hw, hu),
    tip = localPt(rig, f1, 0, 0);
  const tris = [
    { a: b0, b: b1, c: tip, sh: 0.72 },
    { a: b1, b: b2, c: tip, sh: 1.02 },
    { a: b2, b: b3, c: tip, sh: 1.2 },
    { a: b3, b: b0, c: tip, sh: 0.85 },
  ];
  for (const { a, b, c, sh } of tris) {
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross <= 0) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fillStyle = shade(col, sh);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

// Designer prototype. The stock, barrel and lock are flat color layers on one screen-space card.
function drawFlatMusket(o, rig, alpha) {
  const grip = localPt(rig, 0, 0, 0);
  const muzzle = localPt(rig, rig.L, 0, 0);
  const dx = muzzle.x - grip.x,
    dy = muzzle.y - grip.y;
  const size = Math.hypot(dx, dy);
  if (size < 0.1) return;
  ctx.save();
  ctx.translate(grip.x, grip.y);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalAlpha = alpha;
  const layer = (points, color) =>
    poly(
      points.map(([x, y]) => ({ x, y })),
      color
    );
  layer(
    [
      [-size * 0.24, -2],
      [-size * 0.23, 2.5],
      [-size * 0.09, 3],
      [size * 0.55, 1.7],
      [size * 0.53, -1.7],
      [-size * 0.04, -1.7],
    ],
    '#542e22'
  );
  layer(
    [
      [-size * 0.22, 1],
      [-size * 0.08, 0.8],
      [size * 0.51, -0.5],
      [size * 0.51, 1.6],
      [-size * 0.1, 2.7],
    ],
    '#a86239'
  );
  ctx.fillStyle = '#21282b';
  ctx.fillRect(size * 0.16, -2.8, size * 0.84, 3.3);
  ctx.fillStyle = '#adb9b5';
  ctx.fillRect(size * 0.18, -2.35, size * 0.8, 1);
  ctx.fillStyle = '#bd8a54';
  ctx.fillRect(-0.5, -2.1, 4.5, 2.9);
  ctx.fillRect(size * 0.53, -2.8, 1.6, 3.4);
  const shotAge = time - o.firedAt;
  if (shotAge >= 0 && shotAge < 0.08 && !rig.stowed) {
    ctx.globalAlpha *= 1 - shotAge / 0.08;
    layer(
      [
        [size, -1],
        [size + 4, -4],
        [size + 3, -1],
        [size + 9, 0],
        [size + 3, 1],
        [size + 4, 4],
        [size, 1],
      ],
      '#f6c987'
    );
  }
  ctx.restore();
}

function drawBlade(o, look, pose, face, handZ, alpha, side = 1) {
  const rig = weaponRigidPose(o, look, pose, face, handZ, side);
  if (o.previewMotion && look.shape === 'musket') drawFlatMusket(o, rig, alpha);
  else renderWeaponRig(o, look, rig, alpha);
  if (alpha !== 1 || o.team !== 'party' || pose.stowed) return;
  Dolls.hand(o, localPt(rig, look.shape === 'bow' ? 0.09 : 0, 0, 0), side);
  if (look.twoHanded && !dualOffId(o)) {
    const f =
      look.shape === 'bow' ? bowStringPoint(o) : look.shape === 'musket' ? rig.L * 0.36 : Math.min(0.14, rig.L * 0.14);
    Dolls.hand(o, localPt(rig, f, 0, 0), -side);
  }
}
function bowStringPoint(o) {
  return -0.02 - (o.bowDrawing ? 0.38 * clamp(o.bowDraw / BOW_DRAW.fullDraw, 0, 1) : 0);
}
function renderWeaponRig(o, look, rig, alpha) {
  const L = rig.L;
  const handS = proj3(rig.hand.x, rig.hand.y, rig.hand.z);
  // Designer's imported 3D .glb model (editor Animations tab > Weapons) uses the exact rigid 3D vector
  if (
    look.model &&
    look.model.file &&
    WT_MODELS.draw(
      ctx,
      look.model,
      handS.x,
      handS.y,
      rig.tip.x - rig.hand.x,
      rig.tip.y - rig.hand.y,
      (rig.tip.z - rig.hand.z) * WU_Z,
      alpha
    )
  )
    return;
  ctx.globalAlpha = alpha;
  const heavy = !!look.twoHanded || L > 1.35;
  if (look.shape === 'fist') {
    drawBox3D(rig, 0, L * 0.45, -0.08, 0.08, -0.08, 0.08, look.col);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'book') {
    // 3D bound tome with cream pages and gold clasp
    drawBox3D(rig, 0.04, 0.34, -0.14, 0.14, -0.06, 0.06, look.col);
    drawBox3D(rig, 0.07, 0.32, -0.11, 0.12, -0.04, 0.04, '#e9e4d4');
    drawBox3D(rig, 0.16, 0.24, 0.11, 0.15, -0.03, 0.03, '#f3c76a');
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'bow') {
    // Rigid 3D bow riser + angled upper & lower limbs + taut string
    const span = L * 0.52;
    drawBox3D(rig, 0.06, 0.14, -0.04, 0.04, -0.12, 0.12, '#5b4128');
    drawBox3D(rig, 0.02, 0.12, -0.035, 0.035, 0.1, span, look.col);
    drawBox3D(rig, 0.02, 0.12, -0.035, 0.035, -span, -0.1, look.col);
    const topTip = localPt(rig, -0.02, 0, span);
    const botTip = localPt(rig, -0.02, 0, -span);
    ctx.strokeStyle = '#e9e4d4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(topTip.x, topTip.y);
    const nock = localPt(rig, bowStringPoint(o), 0, 0);
    ctx.lineTo(nock.x, nock.y);
    ctx.lineTo(botTip.x, botTip.y);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'musket') {
    // Rigid 3D musket: buttplate, wooden stock, lockplate, long metal barrel
    drawBox3D(rig, -0.22 * L, -0.17 * L, -0.045, 0.045, -0.08, 0.05, '#4a453e');
    drawBox3D(rig, -0.17 * L, 0.5 * L, -0.042, 0.042, -0.065, 0.04, '#5b4128');
    drawBox3D(rig, 0.08 * L, 0.24 * L, -0.05, 0.05, -0.03, 0.05, '#5e5850');
    drawBox3D(rig, 0.18 * L, L, -0.032, 0.032, 0.015, 0.075, look.col);
    const seat = o.team === 'party' ? bayonetSeat(o) : 0;
    if (seat > 0.001 && !rig.stowed) {
      // Placeholder steel bayonet under the barrel, sliding forward onto the muzzle as it is fixed
      const slide = (1 - seat) * 0.55;
      const b0 = 0.8 * L - slide,
        b1 = L - slide;
      drawBox3D(rig, b0, b0 + 0.1, -0.04, 0.04, -0.075, 0.02, '#5e5850'); // socket collar
      drawBox3D(rig, b1 - 0.02, b1 + 0.06, -0.03, 0.03, -0.07, -0.02, '#5e5850');
      drawBox3D(rig, b1 + 0.06, b1 + 0.42, -0.022, 0.022, -0.058, -0.032, '#cfd6de');
      drawTip3D(rig, b1 + 0.42, b1 + 0.56, 0.022, 0.013, '#e3e8ee');
    }
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'dagger') {
    // Rigid 3D dagger: compact pommel, short grip, narrow crossguard, short tapered blade
    const dL = L * 0.62;
    drawBox3D(rig, -0.06 * dL, 0, -0.035, 0.035, -0.035, 0.035, '#5e5850');
    drawBox3D(rig, 0, 0.24 * dL, -0.026, 0.026, -0.026, 0.026, '#5b4128');
    drawBox3D(rig, 0.23 * dL, 0.3 * dL, -0.09, 0.09, -0.03, 0.03, '#5e5850');
    drawBox3D(rig, 0.3 * dL, 0.78 * dL, -0.036, 0.036, -0.016, 0.016, look.col);
    drawTip3D(rig, 0.78 * dL, dL, 0.036, 0.016, look.col);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'staff') {
    // Rigid 3D staff: long wooden shaft, metal collar, glowing crystal head
    drawBox3D(rig, -0.12 * L, 0.88 * L, -0.03, 0.03, -0.03, 0.03, look.col);
    drawBox3D(rig, 0.84 * L, 0.9 * L, -0.05, 0.05, -0.05, 0.05, '#5e5850');
    drawBox3D(rig, 0.9 * L, L, -0.07, 0.07, -0.07, 0.07, look.glow || '#7fe3ff');
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'sword') {
    // Rigid 3D sword: pommel, leather grip, crossguard, flat blade prism + tapered 3D point
    if (look.glow) {
      ctx.shadowColor = look.glow;
      ctx.shadowBlur = 14;
    }
    const bw = heavy ? 0.068 : 0.05;
    const bu = heavy ? 0.028 : 0.022;
    const gw = heavy ? 0.18 : 0.13;
    drawBox3D(rig, -0.08 * L, -0.01 * L, -0.045, 0.045, -0.045, 0.045, '#5e5850');
    drawBox3D(rig, -0.01 * L, 0.18 * L, -0.032, 0.032, -0.032, 0.032, '#5b4128');
    drawBox3D(rig, 0.17 * L, 0.23 * L, -gw, gw, -0.038, 0.038, '#5e5850');
    drawBox3D(rig, 0.23 * L, 0.85 * L, -bw, bw, -bu, bu, look.col);
    drawTip3D(rig, 0.85 * L, L, bw, bu, look.col);
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'axe') {
    // Rigid 3D axe: wooden haft, butt cap, steel collar, heavy 3D axe head
    const hw = heavy ? 0.04 : 0.032;
    const headSpan = heavy ? 0.24 : 0.18;
    drawBox3D(rig, -0.08 * L, -0.03 * L, -hw * 1.2, hw * 1.2, -hw * 1.2, hw * 1.2, '#4a453e');
    drawBox3D(rig, -0.03 * L, 0.96 * L, -hw, hw, -hw, hw, '#5b4128');
    drawBox3D(rig, 0.72 * L, 0.95 * L, -hw * 1.35, hw * 1.35, -hw * 1.35, hw * 1.35, '#5e5850');
    drawBox3D(rig, 0.68 * L, 0.98 * L, hw * 0.5, headSpan, -0.025, 0.025, look.col);
    if (heavy) drawBox3D(rig, 0.74 * L, 0.94 * L, -headSpan * 0.65, -hw * 0.5, -0.022, 0.022, look.col);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'mace') {
    // Rigid 3D mace / warhammer: shaft, collar, heavy 3D head cube + 4 flanges
    const hw = heavy ? 0.038 : 0.03;
    const hs = heavy ? 0.12 : 0.095;
    drawBox3D(rig, -0.06 * L, 0.76 * L, -hw, hw, -hw, hw, '#5b4128');
    drawBox3D(rig, 0.74 * L, L, -hs, hs, -hs, hs, look.col);
    drawBox3D(rig, 0.8 * L, 0.95 * L, -hs * 1.45, hs * 1.45, -0.026, 0.026, '#4a453e');
    drawBox3D(rig, 0.8 * L, 0.95 * L, -0.026, 0.026, -hs * 1.45, hs * 1.45, '#4a453e');
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
    return;
  }
  ctx.lineWidth = 1;
  ctx.globalAlpha = 1;
}
// Musket carry poses (placeholder kinematics):
//  - low ready: barrel angled down and slightly across the body, held at chest height
//  - aimed (aimBlend -> 1): shouldered, level, pointed along the facing
//  - fixing / removing the bayonet: muzzle tilted up and forward while the blade slides on / off
//  - bayonet thrust: lunges forward along the facing during the melee animation
function musketPose(o) {
  const party = o.team === 'party';
  const aim = party ? clamp(o.aimBlend || 0, 0, 1) : 0;
  let a = 0.42 * (1 - aim);
  let z = -15 * (1 - aim);
  let handZ = MUSKET_Z - 6 * (1 - aim);
  let ext = 1;
  if (party && o.bayonetAction) {
    const p = bayonetProgress(o);
    // tilt peaks mid-animation
    const tilt = Math.sin(Math.PI * (o.bayonetAction === 'fixing' ? p : 1 - p));
    a = 0.42 * (1 - tilt) - 0.12 * tilt;
    z = -15 + 33 * tilt;
    handZ = MUSKET_Z - 6 + 8 * tilt;
  } else if (party && o.bayonetFixed) {
    // Bayonet fixed: carried level and forward, ready to thrust
    a = 0.1;
    z = -3;
    handZ = MUSKET_Z - 2;
  }
  if (party && o.bayonetMeleeT > 0) {
    const dur = o.bayonetMeleeDur || 0.45;
    const t = clamp(1 - o.bayonetMeleeT / dur, 0, 1);
    const lunge = t < 0.25 ? t / 0.25 : t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
    ext = 1 + 0.9 * lunge;
    a = 0;
    z = 0;
    handZ = MUSKET_Z;
  }
  if (party && !o.bayonetAction && !o.bayonetFixed && !o.bayonetMeleeT) {
    const recoil = clamp(1 - (time - (o.firedAt ?? -1)) / 0.2, 0, 1);
    if (recoil > 0) {
      ext -= recoil * 0.36;
      z += recoil * 7;
    } else if (o.reloads?.[weaponId(o)] > 0 && !aim) {
      z = 18 + 4 * Math.sin(time * 5);
      a = 0.28;
    }
  }
  return { a, z, ext, handZ };
}
// depth: a point further up the screen than the body's centre (smaller x + y) is behind it
const behind = (o, ang, len) => Math.cos(ang) * len + Math.sin(ang) * len < -0.05;
function drawWeapon(o, h, pass) {
  const look = weaponLook(o);
  const partyMember = o.team === 'party';
  if (partyMember && o.hp <= 0) return;
  if (partyMember) {
    const back = Math.cos(o.face) + Math.sin(o.face) < 0;
    if (!dualWielding(o) && (pass === 'front') === back) {
      for (const slot of ['weapon', 'secondary']) {
        const id = o.eq[slot],
          w = IT[id];
        if (!w || o.hand === slot) continue;
        const side = slot === 'secondary' ? -1 : 1;
        const pose = { a: 0, z: 42, ext: 0.85, stowed: true };
        drawBlade(
          o,
          { shape: w.shape, len: w.reach, col: w.color, model: AN['weapon.' + id], twoHanded: w.twoHanded },
          pose,
          side > 0 ? -0.785 : 2.356,
          h * 0.25,
          1,
          side
        );
      }
    }
    if (!light(o) && !dualOffId(o) && !look?.twoHanded) {
      for (const side of look ? [-1] : [1, -1]) {
        const ang = o.face + side * 1.35;
        if ((pass === 'back') !== behind(o, ang, 1)) continue;
        const [dx, dy] = Dolls.offset(o, side, h * 0.52, true),
          p = toScreen(o.x, o.y);
        Dolls.hand(
          o,
          { x: p.x + dx + Math.cos(ang + Math.PI / 4) * 13, y: p.y + dy - h * 0.52 + Math.sin(ang + Math.PI / 4) * 6 },
          side
        );
      }
    }
  }
  const an = o.team === 'party' ? o.atk : o.anim,
    handZ = h * 0.55;
  const otherId = partyMember ? dualOffId(o) : null;
  const swingingOff = !!otherId && an?.wid === otherId;
  const side = swingingOff ? -1 : 1;
  if (look?.shape === 'musket') {
    const mp = musketPose(o);
    const gripZ = mp.handZ + (o.previewMotion ? o.aimBlend * 8 : 0);
    if ((pass === 'back') === behind(o, o.face + mp.a, 1)) drawBlade(o, look, mp, o.face, gripZ, 1, side);
  } else if (look) {
    const pose0 = o.bowDrawing
        ? { a: 0, z: 0, ext: 1.3 }
        : !an
          ? o.blocking
            ? blockPose()
            : restPose(o)
          : poseAt(an, an.t),
      face0 = an ? an.face : o.face;
    const back = behind(o, face0 + pose0.a, 1);
    if ((pass === 'back') === back) {
      if (!an) {
        const pose = pose0;
        drawBlade(o, look, pose, o.face, handZ, 1);
      } else {
        // motion trail during the strike
        if (an.t > an.wind && an.t < an.wind + an.strike + 0.06)
          for (let k = 4; k >= 1; k--) {
            const tt = an.t - k * 0.025;
            if (tt > an.wind) drawBlade(o, look, poseAt(an, tt), an.face, handZ, 0.12 * (5 - k), side);
          }
        drawBlade(o, look, pose0, an.face, handZ, 1, side);
      }
    }
  }
  const offId = swingingOff ? weaponId(o) : otherId;
  if (offId && IT[offId]) {
    // Dual Wield: the other weapon rests in the other hand (placeholder shapes / the weapon's model)
    const ow = IT[offId];
    const olook = { shape: ow.shape, len: ow.reach || 1, col: ow.color, model: AN['weapon.' + offId] };
    const opose = { ...restPose(o) };
    opose.a *= -side;
    if ((pass === 'back') === behind(o, o.face + opose.a, 1))
      drawBlade(o, olook, opose, o.face, ow.shape === 'musket' ? MUSKET_Z : handZ, 1, -side);
  }
  if (o.team === 'party' && light(o) && (pass === 'back') === behind(o, o.face - 0.9, 1)) {
    // torch in the off hand
    const tx = o.x + Math.cos(o.face - 0.9) * o.r * 0.8,
      ty = o.y + Math.sin(o.face - 0.9) * o.r * 0.8,
      t = toScreen(tx, ty);
    const [dx, dy] = Dolls.offset(o, -1, handZ);
    t.x += dx;
    t.y += dy;
    ctx.fillStyle = '#5b4128';
    ctx.fillRect(t.x - 2, t.y - handZ - 6, 4, 14);
    ctx.fillStyle = IT[o.eq.offhand].color;
    ctx.fillRect(t.x - 4, t.y - handZ - 14 - ((time * 20) % 3), 8, 8);
    Dolls.hand(o, { x: t.x, y: t.y - handZ }, -1);
  }
}
function drawProj(p) {
  // True 3D elevation: every projectile and its tracer are projected through toScreenZ at their own z.
  const hz = p.z != null ? p.z : (p.src && p.src.z) || 0;
  const pz = hz + (p.aim3d ? 0 : 18 / Z_PX);
  const s = toScreenZ(p.x, p.y, pz);
  ctx.fillStyle = ELCOL[p.kind] || '#e9e4d4';
  // Tracer: frame-start (px, py, pz) -> current (x, y, z), both endpoints at true elevation.
  if (p.px != null && p.py != null && p.kind !== 'ballista') {
    const tpz = (p.pz != null ? p.pz : hz) + (p.aim3d ? 0 : 18 / Z_PX);
    const a = toScreenZ(p.px, p.py, tpz);
    if (Math.hypot(s.x - a.x, s.y - a.y) > 2) {
      ctx.save();
      ctx.strokeStyle =
        p.kind === 'bullet'
          ? 'rgba(255,240,168,0.85)'
          : p.kind === 'arrow'
            ? 'rgba(233,228,212,0.7)'
            : ELCOL[p.kind] || '#e9e4d4';
      ctx.globalAlpha = p.kind === 'arrow' || p.kind === 'bullet' ? 0.8 : 0.55;
      ctx.lineWidth = p.kind === 'bullet' ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.restore();
    }
  }
  if (p.kind === 'ballista') {
    const b = toScreenZ(p.x - p.vx * 0.05, p.y - p.vy * 0.05, pz);
    ctx.strokeStyle = '#7fe3ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    ctx.lineWidth = 1;
    return;
  }
  if (p.kind === 'arrow' || p.kind === 'bullet') {
    ctx.strokeStyle = p.kind === 'bullet' ? '#f3c76a' : '#e9e4d4';
    ctx.lineWidth = 2;
    const back = p.kind === 'bullet' ? 0.5 : 0.45;
    const sp = Math.hypot(p.vx, p.vy) || 1;
    // Body tilts with the 3D flight slope so it lines up with the tracer (dz per tile = slope per second / speed).
    const moved3d = p.aim3d && p.pz != null && p.px != null ? Math.hypot(p.x - p.px, p.y - p.py) : 0;
    const slope = moved3d > 0.02 ? ((p.z || 0) - p.pz) / moved3d : 0;
    const b = toScreenZ(p.x - (p.vx / sp) * back, p.y - (p.vy / sp) * back, pz - slope * back);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.lineWidth = 1;
    return;
  }
  if (p.aoe && !p.aim3d && drawSprite('object.fx.fireball', p.x, p.y, 0, p.vx - p.vy < 0)) return;
  const k = p.form
    ? Math.max(3, Math.round(p.r * 28))
    : p.kind === 'earth'
      ? 9
      : p.aoe
        ? 12
        : p.spell === 'firebolt'
          ? 4
          : 6;
  ctx.fillRect(s.x - k, s.y - k, k * 2, k * 2);
  ctx.fillStyle = '#000';
  ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
}
function bar(x, y, w, v, max, col, label) {
  if (max <= 0) return;
  ctx.fillStyle = '#000';
  ctx.fillRect(x - 2, y - 2, w + 4, 14);
  ctx.fillStyle = '#1b1a17';
  ctx.fillRect(x, y, w, 10);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, Math.round(w * clamp(v / max, 0, 1)), 10);
  ctx.fillStyle = '#000';
  for (let k = 16; k < w; k += 16) ctx.fillRect(x + k, y, 2, 10);
  if (label) {
    ctx.font = uiText(10, true);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000';
    ctx.fillText(label, x + 4, y + 9);
    ctx.fillStyle = '#f0ead8';
    ctx.fillText(label, x + 3, y + 8);
  }
}
