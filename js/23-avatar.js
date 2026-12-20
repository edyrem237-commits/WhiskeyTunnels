// A1 character: low-poly 3D geometry in body-local coordinates (right, forward, up).
// A shared joint layout drives both shapes. Morphs are cosmetic, independent of collision and combat stats.
/** @type {[string, string, number, number][]} */
const AVATAR_SLIDERS = [
  ['height', 'Height', 85, 115],
  ['build', 'Build', 80, 120],
  ['head', 'Head size', 85, 120],
  ['shoulders', 'Shoulder width', 85, 120],
  ['arms', 'Arm length', 85, 115],
  ['legs', 'Leg length', 85, 115],
  ['eyes', 'Eye size', 80, 120],
  ['hairVolume', 'Hair volume', 80, 125],
];
const AVATAR_SKIN = ['#f4d2b3', '#dca67e', '#bd805e', '#8e563e', '#654130'];
const AVATAR_EYES = ['#754b35', '#567a9b', '#66844b', '#a07732', '#40474e'];
function avatarAppearance(src) {
  /** @type {Record<string, any>} */
  const a = {};
  for (const [key, , min, max] of AVATAR_SLIDERS) {
    const n = Number(src?.[key] ?? 100);
    a[key] = Number.isFinite(n) ? clamp(n, min, max) : 100;
  }
  a.skin = AVATAR_SKIN.includes(src?.skin) ? src.skin : AVATAR_SKIN[0];
  a.eyeColor = AVATAR_EYES.includes(src?.eyeColor) ? src.eyeColor : AVATAR_EYES[0];
  return a;
}
const avAdd = (a, b) => a.map((v, i) => v + b[i]);
const avSub = (a, b) => a.map((v, i) => v - b[i]);
const avMul = (a, k) => a.map(v => v * k);
const avDot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const avCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const avUnit = a => avMul(a, 1 / (Math.hypot(...a) || 1));
const avMix = (a, b, t) => avAdd(avMul(a, 1 - t), avMul(b, t));
function avatarDimensions(o) {
  const a = avatarAppearance(o.appearance),
    fem = o.gender === 'Female',
    build = a.build / 100,
    hip = 0.46 + (a.legs - 100) * 0.0024;
  return {
    a,
    fem,
    hip,
    shoulder: hip + 0.255,
    head: hip + 0.275,
    width: build,
    shoulders: ((fem ? 0.143 : 0.155) * build * a.shoulders) / 100,
    arm: a.arms / 100,
    scale: (1.22 * a.height) / 100,
    crouch: o.sliding ? 0.75 : 1,
  };
}
// Two-bone arm chain. Reach is limited by the same cosmetic dimensions used for the mesh.
function avatarArmTarget(d, s, target) {
  const shoulder = [s * d.shoulders, 0, d.shoulder - 0.01],
    v = avSub(target, shoulder);
  const distance = Math.hypot(...v),
    max = 0.29 * d.arm;
  return distance > max ? avAdd(shoulder, avMul(v, max / distance)) : target;
}
function avatarElbow(d, s, hand) {
  const shoulder = [s * d.shoulders, 0, d.shoulder - 0.01],
    axis = avUnit(avSub(hand, shoulder));
  const span = Math.hypot(...avSub(hand, shoulder)),
    bend = Math.sqrt(Math.max(0, (0.15 * d.arm) ** 2 - (span * 0.5) ** 2));
  const preference = [s, 0.1, -0.65];
  const perpendicular = avUnit(avSub(preference, avMul(axis, avDot(preference, axis))));
  return avAdd(avMix(shoulder, hand, 0.5), avMul(perpendicular, bend));
}
// The grip is shared by body and existing weapon transforms. No independent floating weapon offsets.
function avatarGripLocal(o, look, pose, side = 1) {
  const d = avatarDimensions(o),
    handSide = -side,
    ext = clamp((pose.ext || 0.85) - 0.85, -0.5, 1.1);
  const a = pose.a || 0,
    advance = 0.13 + ext * 0.1,
    high = clamp((pose.z || 0) / 120, -0.14, 0.28);
  let hand;
  if (look.shape === 'musket')
    hand = [handSide * d.shoulders * 0.56, 0.13 + ext * 0.1, d.shoulder - 0.13 + (pose.z || 0) * 0.0025];
  else if (look.shape === 'bow') hand = [handSide * d.shoulders * 0.6, advance + 0.07, d.shoulder - 0.075 + high];
  else
    hand = [
      handSide * d.shoulders + Math.sin(a) * 0.13 * d.arm,
      Math.cos(a) * advance * d.arm,
      d.shoulder - 0.205 * d.arm + high + ext * 0.04,
    ];
  return avatarArmTarget(d, handSide, hand);
}
function avatarTorchLocal(o) {
  const d = avatarDimensions(o);
  return avatarArmTarget(d, 1, [d.shoulders + 0.005, 0.1, d.shoulder - 0.14]);
}
function avatarWorldPoint(o, p, face = o.face) {
  const d = avatarDimensions(o),
    c = Math.cos(face),
    s = Math.sin(face);
  return {
    x: o.x + (p[1] * c - p[0] * s) * d.scale,
    y: o.y + (p[1] * s + p[0] * c) * d.scale,
    z: p[2] * d.scale * d.crouch,
  };
}
function avatarGripWorld(o, look, pose, face, side) {
  return avatarWorldPoint(o, avatarGripLocal(o, look, pose, side), face);
}
function avFace(mesh, points, color, unlit = false) {
  mesh.push({ points, color, unlit });
}
// Elliptical rings with outward-facing polygons. A model remains real 3D at every view angle.
function avRings(mesh, rings, color, n = 8) {
  const verts = rings.map(([x, y, z, rx, ry]) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i * Math.PI * 2) / n;
      return [x + rx * Math.cos(a), y + ry * Math.sin(a), z];
    })
  );
  for (let j = 0; j < verts.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      avFace(mesh, [verts[j][i], verts[j][k], verts[j + 1][k], verts[j + 1][i]], color);
    }
  avFace(mesh, [...verts[0]].reverse(), color);
  avFace(mesh, verts[verts.length - 1], color);
}
// A polygonal cylinder aligned to a bone, used for limbs, hair locks and joint-connected surfaces.
function avBone(mesh, a, b, r0, r1, color, n = 6, oval = 1) {
  const axis = avUnit(avSub(b, a)),
    u = avUnit(avCross(Math.abs(axis[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1], axis)),
    v = avCross(axis, u);
  const ring = (p, r) =>
    Array.from({ length: n }, (_, i) =>
      avAdd(
        p,
        avAdd(avMul(u, r * Math.cos((i * 2 * Math.PI) / n)), avMul(v, r * oval * Math.sin((i * 2 * Math.PI) / n)))
      )
    );
  const A = ring(a, r0),
    B = ring(b, r1);
  for (let i = 0; i < n; i++) {
    const k = (i + 1) % n;
    avFace(mesh, [A[i], A[k], B[k], B[i]], color);
  }
  avFace(mesh, [...A].reverse(), color);
  avFace(mesh, B, color);
}
function avLimb(mesh, a, b, c, r0, r1, r2, color) {
  avBone(mesh, a, b, r0, r1, color);
  avBone(mesh, b, c, r1, r2, color);
}
// Face texture-like polygons lie on the front of the 3D head, with a shallow curve around the cheeks.
function avFaceFeatures(mesh, d, headZ, col, flash) {
  if (flash) return;
  const h = d.a.head / 100,
    eyes = d.a.eyes / 100,
    z = headZ + 0.126 * h;
  // Draw the eyes as actual curved decal polygons, not tiny cubes. Explicit layers avoid coplanar occlusion.
  const patch = (pts, color, layer = 0) => {
    const pp = pts.map(([x, y]) => [x * h, (0.112 - 1.3 * x * x + layer * 0.0017) * h, z + y * h]);
    if (avCross(avSub(pp[1], pp[0]), avSub(pp[2], pp[0]))[1] < 0) pp.reverse();
    avFace(mesh, pp, color, true);
  };
  const ellipse = (x, y, rx, ry, n = 10) =>
    Array.from({ length: n }, (_, i) => [
      x + rx * Math.cos((i * 2 * Math.PI) / n),
      y + ry * Math.sin((i * 2 * Math.PI) / n),
    ]);
  for (const s of [-1, 1]) {
    const x = s * 0.05,
      ew = 0.034 * eyes,
      eh = (d.fem ? 0.039 : 0.035) * eyes;
    patch(
      [
        [x - ew, -eh * 0.28],
        [x - ew * 0.86, eh * 0.3],
        [x - ew * 0.42, eh * 0.55],
        [x + ew * 0.38, eh * 0.52],
        [x + ew, eh * 0.16],
        [x + ew * 0.8, -eh * 0.38],
        [x, -eh * 0.48],
        [x - ew * 0.66, -eh * 0.41],
      ],
      '#35262b',
      0
    );
    patch(
      [
        [x - ew * 0.83, -eh * 0.24],
        [x - ew * 0.7, eh * 0.24],
        [x - ew * 0.35, eh * 0.4],
        [x + ew * 0.36, eh * 0.38],
        [x + ew * 0.82, eh * 0.13],
        [x + ew * 0.65, -eh * 0.31],
        [x, -eh * 0.38],
      ],
      '#fff9ea',
      1
    );
    patch(ellipse(x, -eh * 0.015, ew * 0.48, eh * 0.42, 10), d.a.eyeColor, 2);
    patch(ellipse(x, eh * 0.03, ew * 0.25, eh * 0.26, 8), '#282128', 3);
    patch(ellipse(x - ew * 0.18, eh * 0.21, ew * 0.13, eh * 0.12, 6), '#fffdf5', 4);
    patch(
      [
        [x - ew * 0.9, eh * 0.79],
        [x - ew * 0.2, eh * 0.97],
        [x + ew * 0.82, eh * 0.71],
        [x + ew * 0.77, eh * 0.6],
        [x - ew * 0.2, eh * 0.8],
      ],
      '#513932',
      1
    );
  }
  patch(
    [
      [-0.017, -0.045],
      [-0.007, -0.048],
      [0.016, -0.044],
      [0.005, -0.052],
    ],
    '#9a5f55',
    0
  );
  patch(
    [
      [-0.009, -0.019],
      [0, -0.014],
      [0.009, -0.021],
    ],
    shade(col, 0.84),
    0
  );
}
// Volumetric hairstyles: cap, directional swept locks, and individually tapered 3D tails.
function avatarHairMesh(mesh, o, d, z, color) {
  const id = hairOf(o),
    h = d.a.head / 100,
    v = 0.92 + (0.08 * d.a.hairVolume) / 100 + Math.max(0, d.a.hairVolume / 100 - 1) * 0.5;
  const P = (x, y, k) => [x * h * v, y * h * v, z + k * h * v];
  const lock = (a, b, c, r0, r1) => {
    avBone(mesh, P(...a), P(...b), r0 * h * v, r1 * h * v, color, 4);
    avBone(mesh, P(...b), P(...c), r1 * h * v, 0.002, color, 4);
  };
  const top = id === 'm_slick' ? 0.225 : 0.25;
  // Cap with the forehead open: back and side locks extend down, front ends at the fringe.
  const ring = (k, rx, ry) =>
    Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI * 2) / 10;
      return P(rx * Math.cos(a), ry * Math.sin(a), k);
    });
  const base = ring(0.138, 0.128, 0.11).map((p, i) => {
    const a = (i * Math.PI * 2) / 10;
    p[2] = z + (Math.sin(a) > 0.38 ? 0.186 : 0.105) * h * v;
    return p;
  });
  const mid = ring(0.21, 0.136, 0.112),
    crown = ring(top, 0.071, 0.062);
  for (let i = 0; i < 10; i++) {
    const k = (i + 1) % 10;
    avFace(mesh, [base[i], base[k], mid[k], mid[i]], color);
    avFace(mesh, [mid[i], mid[k], crown[k], crown[i]], color);
  }
  avFace(mesh, crown, color);
  const swept = id === 'm_swept' || id === 'm_slick';
  const curtain = id === 'm_curtain';
  for (let i = 0; i < 5; i++) {
    const x = -0.103 + i * 0.052;
    if (id === 'm_slick') lock([x, 0.055, 0.22], [x + 0.025, 0.006, 0.266], [x + 0.035, -0.085, 0.19], 0.042, 0.035);
    else {
      const end = curtain ? (i === 2 ? 0.192 : 0.159) : 0.166 + Math.abs(i - 2) * 0.004;
      lock(
        [x * 0.63, 0.038, 0.226],
        [x + (swept ? 0.034 : 0), 0.093, 0.216],
        [x + (swept ? 0.045 : (i - 2) * 0.012), 0.113, end],
        0.04,
        0.024
      );
    }
  }
  for (const s of [-1, 1]) {
    lock([s * 0.082, 0, 0.218], [s * 0.132, 0.015, 0.158], [s * 0.126, 0.039, 0.065], 0.041, 0.027);
    lock([s * 0.08, -0.035, 0.228], [s * 0.124, -0.08, 0.144], [s * 0.122, -0.11, 0.076], 0.044, 0.027);
  }
  if (id === 'm_spiky' || id === 'm_swept' || id === 'm_ponytail' || id === 'f_bob') {
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.07;
      lock([a, 0, 0.205], [a - 0.015, -0.035, 0.253], [a - 0.05, -0.07, 0.265 + (i % 2) * 0.02], 0.044, 0.024);
    }
  }
  if (id === 'f_bob')
    for (const s of [-1, 1])
      lock([s * 0.1, -0.04, 0.15], [s * 0.132, -0.05, 0.08], [s * 0.12, -0.04, 0.015], 0.044, 0.035);
  if (id === 'f_long')
    for (const x of [-0.11, -0.052, 0.052, 0.11])
      lock([x, -0.07, 0.158], [x * 1.1, -0.1, -0.05], [x * 1.3, -0.105, -0.29], 0.052, 0.038);
  if (id === 'f_twintails')
    for (const s of [-1, 1])
      lock([s * 0.11, -0.055, 0.14], [s * 0.22, -0.1, 0.02], [s * 0.18, -0.13, -0.29], 0.061, 0.045);
  if (id === 'f_ponytail' || id === 'm_ponytail')
    lock([0, -0.095, 0.195], [0, -0.22, 0.12], [0.026, -0.205, id === 'f_ponytail' ? -0.28 : -0.075], 0.063, 0.046);
  if (id === 'f_braid') {
    for (let i = 0; i < 5; i++) {
      const k = 0.1 - i * 0.064;
      lock([0.107, -0.07, k + 0.045], [0.16 + (i % 2) * 0.013, -0.1, k], [0.14, -0.1, k - 0.07], 0.042, 0.034);
    }
  }
}
// Neutral tunic with the class colour mixed in; each class remains legible without losing the reference palette.
function avatarCloth(color) {
  const n = parseInt(color?.slice(1), 16) || 0x8a8176;
  const base = [55, 56, 65];
  return (
    '#' +
    base
      .map((v, i) =>
        Math.round(v * 0.62 + ((n >> (16 - i * 8)) & 255) * 0.38)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
}
function avatarMesh(o, color, weaponState = null) {
  const d = avatarDimensions(o),
    m = [],
    b = d.width,
    hip = d.hip,
    sh = d.shoulder,
    head = d.head,
    h = d.a.head / 100;
  const flash = o.flash > 0 || o.hurtT > 0,
    skin = flash ? '#ffffff' : d.a.skin;
  const shirt = flash ? '#ffffff' : avatarCloth(color),
    pants = flash ? '#ffffff' : '#34353d',
    shoes = flash ? '#ffffff' : '#25272b';
  const stride = o.bobWalk ? o.avatarWalk || 0 : 0,
    moving = o.bobWalk ? 1 : 0;
  avRings(
    m,
    [
      [0, 0, hip - 0.04, 0.105 * b, 0.068 * b],
      [0, 0, hip + 0.03, 0.116 * b, 0.073 * b],
      [0, 0, hip + 0.075, 0.094 * b, 0.059 * b],
    ],
    pants
  );
  avRings(
    m,
    [
      [0, 0, hip + 0.04, 0.118 * b, 0.073 * b],
      [0, 0, hip + 0.1, (d.fem ? 0.086 : 0.104) * b, 0.06 * b],
      [0, 0, sh - 0.055, d.shoulders * 0.88, 0.075 * b],
      [0, 0, sh + 0.015, d.shoulders, 0.063 * b],
      [0, 0, sh + 0.045, 0.058 * b, 0.046 * b],
    ],
    shirt
  );
  avRings(
    m,
    [
      [0, 0, sh + 0.035, 0.043 * b, 0.042 * b],
      [0, 0, head + 0.025, 0.041 * b, 0.04 * b],
    ],
    skin
  );
  for (const s of [-1, 1]) {
    const step = Math.sin(stride) * s * moving,
      lift = Math.max(0, Math.cos(stride) * s) * 0.055 * moving;
    const p = [s * 0.065 * b, 0, hip],
      knee = [s * 0.075 * b, step * 0.065, hip * 0.5 + lift * 0.45],
      ankle = [s * 0.084 * b, step * 0.14, 0.075 + lift];
    if (o.sliding) {
      knee[1] = 0.1 * s;
      ankle[1] = 0.17 * s;
    }
    avLimb(m, p, knee, ankle, 0.066 * b, 0.049 * b, 0.04 * b, pants);
    avRings(
      m,
      [
        [ankle[0], ankle[1] + 0.027, ankle[2] - 0.074, 0.048 * b, 0.077 * b],
        [ankle[0], ankle[1] + 0.027, ankle[2] - 0.025, 0.048 * b, 0.078 * b],
        [ankle[0], ankle[1], ankle[2] + 0.014, 0.035 * b, 0.042 * b],
      ],
      shoes
    );
    const shoulder = [s * d.shoulders, 0, sh - 0.01];
    let hand = [s * (d.shoulders + 0.032), -step * 0.06, sh - 0.3 * d.arm];
    if (weaponState) {
      const { look, pose } = weaponState;
      if (s === -1) hand = avatarGripLocal(o, look, pose, 1);
      else if (look.twoHanded || ['musket', 'bow'].includes(look.shape)) {
        const main = avatarGripLocal(o, look, pose, 1);
        hand =
          look.shape === 'bow'
            ? [d.shoulders * 0.52, o.bowDrawing ? -0.04 : 0.11, main[2] + 0.025]
            : [main[0] + 0.09, main[1] + 0.15, main[2] + 0.025];
      } else if (weaponState.off) hand = avatarGripLocal(o, weaponState.off, weaponState.offPose, -1);
      else if (o.blocking || (o === ctrl && aiming)) hand = [s * d.shoulders * 0.55, 0.13, sh - 0.085];
    }
    if (o === ctrl && aiming && s === 1) hand = [0.1, 0.17, sh + 0.01];
    if (s === 1 && o.team === 'party' && light(o) && !weaponState?.off && !(o === ctrl && aiming))
      hand = avatarTorchLocal(o);
    hand = avatarArmTarget(d, s, hand);
    const elbow = avatarElbow(d, s, hand);
    avLimb(m, shoulder, elbow, hand, 0.051 * b, 0.037 * b, 0.029 * b, shirt);
    avBone(m, avAdd(hand, [0, 0, 0.011]), avAdd(hand, [0, 0.019, -0.026]), 0.033 * b, 0.03 * b, skin, 6, 0.9);
  }
  avRings(
    m,
    [
      [0, 0.018, head + 0.025 * h, 0.057 * h, 0.059 * h],
      [0, 0.008, head + 0.059 * h, 0.104 * h, 0.087 * h],
      [0, 0, head + 0.13 * h, 0.122 * h, 0.099 * h],
      [0, -0.004, head + 0.19 * h, 0.116 * h, 0.097 * h],
      [0, -0.014, head + 0.229 * h, 0.071 * h, 0.063 * h],
    ],
    skin,
    12
  );
  avFaceFeatures(m, d, head, skin, flash);
  if (!o.eq?.head) avatarHairMesh(m, o, d, head, flash ? '#ffffff' : hairColorOf(o));
  return m;
}
function paintAvatar(pen, mesh, view, project, width) {
  const polys = [];
  const lightDir = avUnit([-0.55, 0.45, 1]);
  for (const f of mesh) {
    const n = avUnit(avCross(avSub(f.points[1], f.points[0]), avSub(f.points[2], f.points[0])));
    if (avDot(n, view) <= 0.000001) continue;
    const depth = f.points.reduce((s, p) => s + avDot(p, view), 0) / f.points.length;
    const p = f.points.map(project);
    const l = avDot(n, lightDir);
    const tint = f.unlit ? f.color : shade(f.color, l > 0.45 ? 1.13 : l > -0.12 ? 0.91 : 0.66);
    polys.push({ p, depth, tint, detail: f.unlit });
  }
  // All opaque polygons are painter-sorted, then a silhouette-only outline pass.
  polys.sort((a, b) => a.depth - b.depth);
  const path = p => {
    pen.beginPath();
    pen.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length; i++) pen.lineTo(p[i].x, p[i].y);
    pen.closePath();
  };
  pen.save();
  pen.lineJoin = 'round';
  pen.strokeStyle = '#211e23';
  pen.lineWidth = width;
  for (const f of polys)
    if (!f.detail) {
      path(f.p);
      pen.stroke();
    }
  pen.lineWidth = 0.35;
  for (const f of polys) {
    path(f.p);
    pen.fillStyle = f.tint;
    pen.fill();
    if (!f.detail) {
      pen.strokeStyle = f.tint;
      pen.stroke();
    }
  }
  pen.restore();
}
// Cache one complete pose per party member; stationary characters don't rebuild hundreds of polygons every frame.
const AVATAR_CACHE = new WeakMap();
function drawAvatar(o, color) {
  const state = avatarWeaponState(o),
    face = state?.face ?? o.face,
    d = avatarDimensions(o),
    c = Math.cos(face),
    s = Math.sin(face);
  const key = JSON.stringify([
    o.appearance,
    o.gender,
    hairOf(o),
    hairColorOf(o),
    !!o.eq?.head,
    color,
    face,
    state?.look.shape,
    state?.look.twoHanded,
    state?.pose,
    state?.off?.shape,
    state?.offPose,
    o.bobWalk ? o.avatarWalk : 0,
    !!o.bobWalk,
    !!o.sliding,
    o.flash > 0 || o.hurtT > 0,
    !!o.blocking,
    !!o.bowDrawing,
    o === ctrl && aiming,
    !!light(o),
  ]);
  let cached = AVATAR_CACHE.get(o);
  if (!cached || cached.key !== key) {
    const canvas = cached?.canvas || document.createElement('canvas');
    canvas.width = 150;
    canvas.height = 140;
    const pen = canvas.getContext('2d');
    const view = [(c - s) * d.scale, (c + s) * d.scale, d.scale * d.crouch];
    const project = p => {
      const x = (p[1] * c - p[0] * s) * d.scale,
        y = (p[1] * s + p[0] * c) * d.scale;
      return { x: 75 + (x - y) * HW, y: 110 + (x + y) * HH - p[2] * d.scale * d.crouch * WU_Z };
    };
    paintAvatar(pen, avatarMesh(o, color, state), view, project, 1.15);
    cached = { canvas, key };
    AVATAR_CACHE.set(o, cached);
  }
  const p = toScreen(o.x, o.y);
  ctx.drawImage(cached.canvas, p.x - 75, p.y - 110);
}
function drawAvatarPreview(canvas, color, o, angle = 0.43) {
  const w = canvas.width,
    h = canvas.height,
    pen = canvas.getContext('2d');
  pen.clearRect(0, 0, w, h);
  const s = Math.sin(angle),
    c = Math.cos(angle),
    d = avatarDimensions(o),
    scale = (Math.min(w * 0.77, h * 0.77) * d.a.height) / 100;
  const view = [-s, c, 0.36],
    project = ([x, y, z]) => ({
      x: w / 2 + (x * c + y * s) * scale,
      y: h * 0.88 - z * scale + (y * c - x * s) * scale * 0.36,
    });
  pen.fillStyle = 'rgba(0,0,0,.4)';
  pen.beginPath();
  pen.ellipse(w * 0.5, h * 0.88, w * 0.22, h * 0.045, 0, 0, Math.PI * 2);
  pen.fill();
  paintAvatar(pen, avatarMesh(o, color), view, project, 2);
}
