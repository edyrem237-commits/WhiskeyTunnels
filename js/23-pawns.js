// Toon pawns: party members drawn from sprite sheets pre-rendered in Blender (tools/blender/pawn_sheets.py).
// Each sheet in assets/pawns/ is one row of 8 cells, one per facing (45 degrees apart). Bodies come in two builds
// (F: longer hourglass torso, M: thick V torso) with the same faceless anime head; hair has one sheet per style,
// rendered on the build its group uses with the body and head held out, so hair behind them is already cut away.
// Cloth and hair are rendered in four greys (outline, shadow, base, highlight) and recoloured here with the class
// colour and the hair colour; each recoloured sheet is cached. Until the sheets load (or if they fail to), drawEnt
// and the portrait fall back to the old block body with the 3D box hair.
const PAWN = {
  meta: null,
  img: /** @type {Record<string, HTMLImageElement>} */ ({}),
  ready: false,
  failed: false,
  tinted: new Map(),
  waiting: new Map(), // portrait canvases drawn before the sheets loaded, redrawn once they arrive
};

function loadPawns() {
  if (typeof fetch !== 'function' || typeof Image === 'undefined') return;
  const v = typeof WT_V !== 'undefined' ? '?v=' + WT_V : '';
  fetch('assets/pawns/pawns.json' + v)
    .then(r => {
      if (!r.ok) throw new Error('pawns.json: HTTP ' + r.status);
      return r.json();
    })
    .then(meta => {
      const names = ['body_F', 'body_M', ...meta.styles.map(/** @param {string} s */ s => 'hair_' + s)];
      return Promise.all(
        names.map(
          n =>
            new Promise((res, rej) => {
              const im = new Image();
              im.onload = () => res((PAWN.img[n] = im));
              im.onerror = () => rej(new Error(n + '.png did not load'));
              im.src = 'assets/pawns/' + n + '.png' + v;
            })
        )
      ).then(() => {
        PAWN.meta = meta;
        PAWN.ready = true;
        for (const [cv, args] of PAWN.waiting) drawPortrait(cv, args[0], args[1], args[2]);
        PAWN.waiting.clear();
      });
    })
    .catch(err => {
      PAWN.failed = true;
      console.warn('Toon pawns unavailable, using block bodies:', err);
    });
}

// '#rrggbb' -> the four sRGB stops that the sheet greys map to: outline, shadow, base, highlight.
// Cloth shadows get a slight warm-cool tint; hair shadows stay plain so dark hair never turns purple.
function pawnPalette(hex, tint = true) {
  const n = parseInt(hex.slice(1), 16),
    L = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.pow(c / 255, 2.2));
  const out = f => f.map(c => Math.round(255 * Math.pow(Math.min(1, Math.max(0, c)), 1 / 2.2)));
  return [
    out(L.map(c => c * 0.32)),
    out(L.map((c, i) => c * 0.55 + (tint ? [0.05, 0.02, 0.07][i] : 0))),
    out(L),
    out(L.map(c => c * 0.4 + 0.62)),
  ];
}

// A sheet recoloured with one colour: every grey pixel is mapped onto that colour's four stops
function pawnSheet(name, hex) {
  const key = name + '|' + hex;
  let cv = PAWN.tinted.get(key);
  if (cv) return cv;
  const im = PAWN.img[name];
  cv = document.createElement('canvas');
  cv.width = im.width;
  cv.height = im.height;
  const pen = cv.getContext('2d');
  pen.drawImage(im, 0, 0);
  const data = pen.getImageData(0, 0, cv.width, cv.height),
    px = data.data,
    stops = PAWN.meta.greys,
    pal = pawnPalette(hex, !name.startsWith('hair_'));
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const r = px[i],
      g = px[i + 1],
      b = px[i + 2];
    if (Math.abs(r - g) > 3 || Math.abs(g - b) > 3) continue; // skin, belt, boots, ties keep their colours
    let j = 0;
    while (j < 2 && g > stops[j + 1]) j++;
    const t = Math.max(0, Math.min(1, (g - stops[j]) / (stops[j + 1] - stops[j])));
    for (let c = 0; c < 3; c++) px[i + c] = pal[j][c] + (pal[j + 1][c] - pal[j][c]) * t;
  }
  pen.putImageData(data, 0, 0);
  PAWN.tinted.set(key, cv);
  return cv;
}

// facing angle (radians, game x/y) -> sheet cell 0..7
function pawnDir(face) {
  return (((Math.round((face || 0) / (Math.PI / 4)) % 8) + 8) % 8) | 0;
}

// The build a hairstyle is drawn on: female styles on F, male styles (and anything unknown) on M
function pawnBuild(hairId) {
  return HAIR_STYLES[hairId] && HAIR_STYLES[hairId].group === 'female' ? 'F' : 'M';
}

// ---------- arms and boots ----------
// The sheets hold only the torso and head; arms, hands and boots are drawn here so they can follow the weapon,
// block, cast and walk. Sizes are the Blender model's (units of the sheet script, side > 0 = the pawn's right).
const PAWN_RIG = {
  F: {
    shoulder: [0, 1.2, -0.75],
    hand: [0.2, 1.8, -3.75],
    arm: [0.28, 0.22],
    handR: 0.27,
    boot: [0.3, 0.32],
    bootR: 0.42,
  },
  M: {
    shoulder: [0, 1.75, -0.75],
    hand: [0.2, 2.0, -4.05],
    arm: [0.42, 0.32],
    handR: 0.34,
    boot: [0.3, 0.38],
    bootR: 0.46,
  },
};
// drawEnt scales the body height it hands to the weapon code by this, so held weapons sit at the pawn's belt
const PAWN_HAND_H = 1.5;
const PAWN_SKIN = '#f6dcc8',
  PAWN_BOOT = '#3a2a2a';
// Blender unit -> game tiles (horizontal) and px above the ground (vertical), at game size
const pawnBl = () => PAWN.meta.pxu * PAWN.meta.scale;
const pawnTiles = b => (b * pawnBl() * Math.SQRT1_2) / HW;
const pawnZ = bz => (bz - PAWN.meta.footZ) * PAWN.meta.zsquash * pawnBl() * 0.866;

// local point (tiles from the pawn's ground point; z in px) from forward / right offsets in Blender units
function pawnLocal(face, f, r, bz) {
  const c = Math.cos(face),
    s = Math.sin(face);
  return { x: pawnTiles(c * f - s * r), y: pawnTiles(s * f + c * r), z: pawnZ(bz) };
}

// Where each hand should be, as local points, following js/13-anim.js: the main hand holds the weapon at its rig
// pose (swing, block, rest, musket aim); the other hand holds the torch or off weapon, steadies two-handed weapons
// and muskets, or reaches forward while casting. A free hand hangs and swings with the walk.
function pawnHands(o, h) {
  const out = { r: null, l: null };
  const rel = p => ({ x: p.x - o.x, y: p.y - o.y, z: p.z * WU_Z });
  const look = weaponLook(o),
    an = o.atk,
    handZ = h * 0.55;
  let rig = null;
  if (look && look.shape === 'musket') {
    const mp = musketPose(o);
    rig = weaponRigidPose(o, look, mp, o.face, mp.handZ * PAWN_HAND_H, 1);
  } else if (look) {
    const pose = !an ? (o.blocking ? blockPose() : restPose(o)) : poseAt(an, an.t);
    rig = weaponRigidPose(o, look, pose, an ? an.face : o.face, handZ, 1);
  }
  if (rig) {
    out.r = rel(rig.hand);
    if (look.shape === 'musket' || look.twoHanded) {
      const f = look.shape === 'musket' ? 0.45 * rig.L : 0.2;
      out.l = rel({ x: rig.hand.x + rig.fwd.x * f, y: rig.hand.y + rig.fwd.y * f, z: rig.hand.z + rig.fwd.z * f });
    }
  }
  const offId = dualOffId(o);
  if (!out.l && offId && IT[offId]) {
    const ow = IT[offId];
    const r2 = weaponRigidPose(o, { shape: ow.shape, len: ow.reach || 1 }, restPose(o), o.face, handZ, -1);
    out.l = rel(r2.hand);
  } else if (!out.l && light(o)) {
    out.l = { x: Math.cos(o.face - 0.9) * o.r * 0.8, y: Math.sin(o.face - 0.9) * o.r * 0.8, z: handZ };
  }
  if (!out.l && o === ctrl && typeof aiming !== 'undefined' && aiming) {
    out.l = { x: Math.cos(o.face - 0.25) * o.r * 1.1, y: Math.sin(o.face - 0.25) * o.r * 1.1, z: handZ + 14 * ZS };
  }
  return out;
}

// Walk phase: distance walked since the last frame drives a stride; the swing fades in and out with movement
function pawnWalk(o) {
  const d = o.pawnLx == null ? 0 : Math.hypot(o.x - o.pawnLx, o.y - o.pawnLy);
  o.pawnLx = o.x;
  o.pawnLy = o.y;
  const moving = d > 0.0005 && !o.sliding && !(o.z > 0.05);
  o.pawnPhase = ((o.pawnPhase || 0) + (d / AUD.stepDistance) * Math.PI) % (2 * Math.PI);
  o.pawnAmp = Math.max(0, Math.min(1, (o.pawnAmp || 0) + (moving ? 0.25 : -0.12)));
  return { phase: o.pawnPhase, amp: o.pawnAmp };
}

// Pose for drawPawnAt: hands { r, l } (local points or null) and walk { phase, amp }
function pawnPose(o, h) {
  return { hands: pawnHands(o, h), walk: pawnWalk(o) };
}

// two-bone arm: the elbow bends out and back when the hand is closer than the arm's length
function pawnElbow(sh, hd, len, out, back) {
  const v = { x: hd.x - sh.x, y: hd.y - sh.y, z: (hd.z - sh.z) / WU_Z };
  const d = Math.hypot(v.x, v.y, v.z) || 1e-6;
  const mid = { x: sh.x + v.x / 2, y: sh.y + v.y / 2, z: sh.z + (hd.z - sh.z) / 2 };
  if (d >= len) return mid;
  let b = { x: out.x * 0.35 + back.x * 0.6, y: out.y * 0.35 + back.y * 0.6, z: -0.25 };
  const k = (b.x * v.x + b.y * v.y + b.z * v.z) / (d * d);
  b = { x: b.x - v.x * k, y: b.y - v.y * k, z: b.z - v.z * k };
  const bl = Math.hypot(b.x, b.y, b.z) || 1;
  const off = Math.sqrt(Math.max(0, (len / 2) ** 2 - (d / 2) ** 2)) / bl;
  return { x: mid.x + b.x * off, y: mid.y + b.y * off, z: mid.z + b.z * off * WU_Z };
}

// Draw a pawn with the ground point under it at (x, y) on pen. face: facing angle. size: draw scale on top of the
// sheet's own (1 = game size). squash: vertical scale (sliding). hairId also picks the build; showHair false hides
// the hair (helmet on). pose: from pawnPose; left out, the arms hang at rest.
function drawPawnAt(pen, x, y, face, cloth, hairId, hairHex, size = 1, squash = 1, pose = null, showHair = true) {
  const m = PAWN.meta,
    [cw, ch] = m.cell,
    k = pawnDir(face),
    snap = (k * Math.PI) / 4,
    s = m.scale * size,
    dx = x - m.anchor[0] * s,
    dy = y - m.anchor[1] * s * squash,
    build = pawnBuild(hairId),
    R = PAWN_RIG[build],
    walk = (pose && pose.walk) || { phase: 0, amp: 0 },
    hands = (pose && pose.hands) || { r: null, l: null };
  const scr = p => ({ x: x + (p.x - p.y) * HW * size, y: y + (p.x + p.y) * HH * size - p.z * size * squash });
  const isBehind = p => p.x + p.y < -0.01;
  const clothPal = pawnPalette(cloth).map(c => `rgb(${c[0]},${c[1]},${c[2]})`);
  const skinPal = pawnPalette(PAWN_SKIN, false).map(c => `rgb(${c[0]},${c[1]},${c[2]})`);
  const bootPal = pawnPalette(PAWN_BOOT, false).map(c => `rgb(${c[0]},${c[1]},${c[2]})`);
  const swing = Math.sin(walk.phase) * walk.amp;
  const bl = pawnBl() * size; // px per Blender unit
  // arms: shoulder, elbow, hand (local points), and whether the arm sits behind the torso
  const arms = [1, -1].map(side => {
    const sh = pawnLocal(snap, R.shoulder[0], R.shoulder[1] * side, R.shoulder[2]);
    const rest = pawnLocal(snap, R.hand[0] - side * swing * 0.9, R.hand[1] * side, R.hand[2]);
    const len = Math.hypot(rest.x - sh.x, rest.y - sh.y, (rest.z - sh.z) / WU_Z) * 1.04;
    const hd = (side > 0 ? hands.r : hands.l) || rest;
    const outV = { x: -Math.sin(snap) * side, y: Math.cos(snap) * side },
      backV = { x: -Math.cos(snap), y: -Math.sin(snap) };
    const el = pawnElbow(sh, hd, len, outV, backV);
    return { sh, el, hd, behind: isBehind({ x: (sh.x + hd.x) / 2, y: (sh.y + hd.y) / 2 }) };
  });
  function drawArm(a) {
    const p0 = scr(a.sh),
      p1 = scr(a.el),
      p2 = scr(a.hd);
    const w0 = R.arm[0] * 2 * bl,
      w1 = R.arm[1] * 2 * bl;
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    for (const [col, extra] of /** @type {[string, number][]} */ ([
      [clothPal[0], 2 * size],
      [clothPal[2], 0],
    ])) {
      pen.strokeStyle = col;
      pen.lineWidth = w0 + extra;
      pen.beginPath();
      pen.moveTo(p0.x, p0.y);
      pen.lineTo(p1.x, p1.y);
      pen.stroke();
      pen.lineWidth = w1 + extra;
      pen.beginPath();
      pen.moveTo(p1.x, p1.y);
      pen.lineTo(p2.x, p2.y);
      pen.stroke();
    }
    // shadow band along the underside
    pen.strokeStyle = clothPal[1];
    pen.lineWidth = w1 * 0.45;
    pen.beginPath();
    pen.moveTo(p0.x, p0.y + w0 * 0.3);
    pen.lineTo(p1.x, p1.y + w1 * 0.3);
    pen.lineTo(p2.x, p2.y + w1 * 0.25);
    pen.stroke();
    pen.fillStyle = skinPal[0];
    pen.beginPath();
    pen.arc(p2.x, p2.y, R.handR * bl + size, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = skinPal[2];
    pen.beginPath();
    pen.arc(p2.x, p2.y, R.handR * bl, 0, Math.PI * 2);
    pen.fill();
  }
  function drawBoots() {
    const feet = [1, -1]
      .map(side => {
        const step = side * swing;
        const lift = Math.max(0, Math.cos(walk.phase) * side) * walk.amp * 0.45;
        const c = pawnLocal(snap, R.boot[0] + step * 0.55, R.boot[1] * side, m.footZ + R.bootR * 0.55 + lift);
        const toe = pawnLocal(snap, R.boot[0] + step * 0.55 + R.bootR * 1.4, R.boot[1] * side, 0);
        return { c, toe };
      })
      .sort((a, b) => a.c.x + a.c.y - (b.c.x + b.c.y));
    for (const f of feet) {
      const p = scr(f.c),
        t = scr({ x: f.toe.x, y: f.toe.y, z: f.c.z });
      const ang = Math.atan2(t.y - p.y, t.x - p.x),
        rx = Math.max(R.bootR * 0.9 * bl, Math.hypot(t.x - p.x, t.y - p.y)),
        ry = R.bootR * 0.75 * bl;
      for (const [col, e] of /** @type {[string, number][]} */ ([
        [bootPal[0], size],
        [bootPal[2], 0],
      ])) {
        pen.fillStyle = col;
        pen.beginPath();
        pen.ellipse(p.x, p.y, rx + e, ry + e, ang, 0, Math.PI * 2);
        pen.fill();
      }
    }
  }
  const towardViewer = Math.cos(snap) + Math.sin(snap) > 0.01;
  for (const a of arms) if (a.behind) drawArm(a);
  drawBoots();
  pen.drawImage(pawnSheet('body_' + build, cloth), k * cw, 0, cw, ch, dx, dy, cw * s, ch * s * squash);
  const hair = () => {
    if (showHair && hairId && PAWN.img['hair_' + hairId])
      pen.drawImage(pawnSheet('hair_' + hairId, hairHex), k * cw, 0, cw, ch, dx, dy, cw * s, ch * s * squash);
  };
  // hair hanging behind a pawn that faces the viewer goes under the near arm; otherwise it falls over it
  if (towardViewer) hair();
  for (const a of arms) if (!a.behind) drawArm(a);
  if (!towardViewer) hair();
}

// A party member in game: called by drawEnt in place of the block body when the sheets are ready
function drawPawn(o, flash, h) {
  const s = toScreen(o.x, o.y),
    hairId = hairOf(o),
    cloth = flash ? '#ffffff' : o.c.color,
    hair = flash ? '#ffffff' : hairColorOf(o);
  drawPawnAt(ctx, s.x, s.y, o.face, cloth, hairId, hair, 1, o.sliding ? 0.72 : 1, pawnPose(o, h), !(o.eq && o.eq.head));
}

// Height of the top of the head above the ground point, in game px (labels sit above it)
function pawnHeadTop() {
  const m = PAWN.meta;
  return (m.anchor[1] - m.headTop) * m.scale;
}

loadPawns();
