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
// how high the hands hang, as a share of the body's height
const GRIP_Z = 0.55;
const animKeys = id => (AN[id] && AN[id].kind === 'pose' ? [...AN[id].keys].sort((a, b) => a.t - b.t) : null);
const restPose = o => keysAt(animKeys((o.team === 'party' ? 'player' : 'enemy') + '.rest'), 0);
/** A crossbow is carried level, and points down while it is being spanned. */
const crossbowPose = o => {
  const draw = crossbowDrawAmount(o),
    spanning = draw < 0.98 && time - (o.firedAt ?? -9) > 0.25;
  const active = crossbowLoad(o)?.active;
  return spanning || active ? { a: 0.35, z: -34, ext: 0.75 } : { a: 0.05, z: 2, ext: 1.15 };
};
const blockPose = () => keysAt(animKeys('player.block'), 0) || { a: 0.2, z: 26, ext: 0.7 };
function poseAt(an, t) {
  if (an.fig) return comboPose(an, t); // a combo step brings its own choreography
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
    if (
      o.hand === 'offhand' ||
      o.hand === 'spell' ||
      o.hand === 'instrument' ||
      voidWound(o) !== null ||
      smiteWound(o) !== null ||
      smiteSwing(o) !== null
    )
      return null;
    // a dual wield swing draws the weapon that is actually swinging
    const id = dualWielding(o) && o.atk && o.atk.wid ? o.atk.wid : weaponId(o),
      w = IT[id];
    return w
      ? {
          shape: w.shape,
          len: w.reach,
          col: w.color,
          slim: w.weaponClass === 'knight',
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
  if (o.zombie) return { shape: 'fist', len: 0.5, col: '#6b7d5e', twoHanded: false };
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
  const grip = (look.shape === 'musket' ? 0 : look.shape === 'crossbow' ? 0.35 : 0.9) * side;
  const armSlide = ((pose.ext || 0.85) - 0.85) * 0.42;
  const [dx, dy] = o.team === 'party' ? Dolls.offset(o, side, handZ, false, pose.stowed) : [0, 0];
  const hx = o.x + dx / (2 * HW) + Math.cos(face + grip) * o.r * 0.7 + Math.cos(ang) * armSlide;
  const hy = o.y - dx / (2 * HW) + Math.sin(face + grip) * o.r * 0.7 + Math.sin(ang) * armSlide;
  const hz = (handZ - dy) / WU_Z;
  const pitch = clamp(Math.atan2(((pose.z || 0) * ZS) / WU_Z, 0.85), -1.25, 1.25);
  return rigAt({ x: hx, y: hy, z: hz }, ang, pitch, { L, modelScale, stowed: !!pose.stowed });
}
/** The rig of a weapon held at `hand` and pointing along `ang`, tipped up by `pitch`. */
function rigAt(hand, ang, pitch, { L, modelScale, stowed }) {
  const length = L * modelScale,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    ca = Math.cos(ang),
    sa = Math.sin(ang);
  // Orthonormal 3D basis: fwd (grip->tip), right (horizontal perp), up (perp to both)
  const fwd = { x: ca * cp, y: sa * cp, z: sp };
  const right = { x: sa, y: -ca, z: 0 };
  const up = { x: -ca * sp, y: -sa * sp, z: cp };
  const tip = { x: hand.x + fwd.x * length, y: hand.y + fwd.y * length, z: hand.z + fwd.z * length };
  return { hand, tip, fwd, right, up, L, modelScale, ang, pitch, stowed };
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

function drawBlade(o, look, pose, face, handZ, alpha, side = 1) {
  let rig = weaponRigidPose(o, look, pose, face, handZ, side);
  if (alpha === 1 && !pose.stowed) rig = guardRig(o, rig, handZ / GRIP_Z, side);
  if (o.divinity && o.team === 'party' && !pose.stowed) drawDivinityOutline(o, look, rig, alpha);
  renderWeaponRig(o, look, rig, alpha);
  if (alpha !== 1 || o.team !== 'party' || pose.stowed) return;
  Dolls.hand(o, localPt(rig, look.shape === 'bow' ? 0.09 : 0, 0, 0), side);
  if (look.twoHanded && !dualOffId(o)) {
    const f = look.shape === 'bow' ? bowStringPoint(o) : Weapons2D.grip2(look, rig.L);
    Dolls.hand(o, localPt(rig, f, 0, 0), -side);
  } else if (o.atk && o.atk.knightRip && strikeAt(o.atk) < 0.92) {
    const g2 = o.atk.knightRip.grip2 ?? 0.12;
    Dolls.hand(o, localPt(rig, g2, 0, 0), -side);
  }
}
function bowStringPoint(o) {
  return -0.02 - (o.bowDrawing ? 0.38 * clamp(o.bowDraw / BOW_DRAW.fullDraw, 0, 1) : 0);
}
function renderWeaponRig(o, look, rig, alpha) {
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
  // the layered 2D anime weapon sprite (js/25-weapons2d.js), or the designer's PNG side view
  if (Weapons2D.render(look, o, rig, alpha)) {
    ctx.globalAlpha = 1;
    return;
  }
  ctx.globalAlpha = alpha;
  if (look.shape === 'fist') {
    drawBox3D(rig, 0, rig.L * 0.45, -0.08, 0.08, -0.08, 0.08, look.col);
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
//  - manual reload: level at the lock, muzzle up for powder and ramrod, muzzle down to dump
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
  // Manual reload: ease from the carry into the pose of the current step (js/27-musket.js)
  const lp = party && o.loadPose;
  if (lp && lp.w > 0.01) {
    a += (lp.a - a) * lp.w;
    z += (lp.z - z) * lp.w;
    handZ += (lp.handZ - handZ) * lp.w;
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
        clipToWater(o, h); // a stowed tip hangs below the surface
        drawBlade(
          o,
          { shape: w.shape, len: w.reach, col: w.color, model: AN['weapon.' + id], twoHanded: w.twoHanded },
          pose,
          side > 0 ? -0.785 : 2.356,
          h * 0.25,
          1,
          side
        );
        unclipWater();
      }
    }
    if (o.hand === 'instrument') return drawInstrument(o, h, pass);
    if (!drawVoidHands(o, pass) && !torchLit(o) && !dualOffId(o) && !look?.twoHanded) {
      const punching = look?.shape === 'fist' && o.atk?.fig?.offHand;
      for (const side of look ? [punching ? 1 : -1] : [1, -1]) {
        const ang = o.face + side * 1.35,
          guarding = side === -1 && guardAmount(o) > 0.5,
          [ahead, right] = SW.guard.offHand;
        if ((pass === 'back') !== (guarding ? guardBehind(o, ahead, right) : behind(o, ang, 1))) continue;
        const [dx, dy] = Dolls.offset(o, side, h * 0.52, true),
          p = toScreen(o.x, o.y);
        let hp = {
          x: p.x + dx + Math.cos(ang + Math.PI / 4) * 13,
          y: p.y + dy - h * 0.52 + Math.sin(ang + Math.PI / 4) * 6,
        };
        if (side === -1 && look && guardAmount(o)) {
          const rig = guardRig(o, weaponRigidPose(o, look, restPose(o), o.face, h * GRIP_Z), h);
          hp = guardOffHand(o, hp, h, localPt(rig, -0.13, 0, 0));
        }
        Dolls.hand(o, hp, side);
        if (side === 1 && o.hand === 'spell' && o === ctrl && aiming)
          fxPalmOrb(hp.x, hp.y, ELCOL[spellEl(curSpell())] || '#fff');
      }
    }
  }
  const an = o.team === 'party' ? o.atk : o.anim,
    handZ = h * GRIP_Z;
  const otherId = partyMember ? dualOffId(o) : null;
  const swingingOff = !!otherId && an?.wid === otherId;
  const leftFist = !!(partyMember && look?.shape === 'fist' && an?.fig?.offHand); // a punch with the other hand
  const side = swingingOff || leftFist ? -1 : 1;
  if (look?.shape === 'musket') {
    const mp = musketPose(o);
    const gripZ = mp.handZ + (o.previewMotion ? o.aimBlend * 8 : 0);
    if ((pass === 'back') === behind(o, o.face + mp.a, 1)) {
      const rig = partyMember && o.runes ? weaponRigidPose(o, look, mp, o.face, gripZ, side) : null;
      if (rig) drawRuneCircles(o, rig, 'far');
      drawBlade(o, look, mp, o.face, gripZ, 1, side);
      if (rig) drawRuneCircles(o, rig, 'near');
    }
  } else if (look) {
    const pose0 = o.bowDrawing
        ? { a: 0, z: 0, ext: 1.3 }
        : look.shape === 'crossbow' && !an
          ? crossbowPose(o)
          : !an
            ? o.blocking && !partyMember
              ? blockPose()
              : restPose(o)
            : poseAt(an, an.t),
      face0 = an ? swingFace(an) : o.face;
    const back = guardAmount(o) > 0.5 ? guardWeaponBehind(o, look) : behind(o, face0 + pose0.a, 1);
    if ((pass === 'back') === back) {
      if (!an) {
        if (partyMember && o.guardHit)
          drawGuardSmear(o, ago => guardRig(o, weaponRigidPose(o, look, pose0, o.face, handZ), h, 1, ago));
        drawBlade(o, look, pose0, o.face, handZ, 1);
      } else {
        // motion trail during the strike
        drawBladeSmear(o, look, an, handZ, side);
        if (!an.fig && an.t > an.wind && an.t < an.wind + an.strike + 0.06)
          for (let k = 4; k >= 1; k--) {
            const tt = an.t - k * 0.025;
            if (tt > an.wind) drawBlade(o, look, poseAt(an, tt), an.face, handZ, 0.12 * (5 - k), side);
          }
        drawBlade(o, look, pose0, face0, handZ, 1, side);
        if (typeof drawKnightHiltGrip === 'function') drawKnightHiltGrip(o, handZ, side, pass);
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
  if (o.team === 'party' && torchLit(o) && (pass === 'back') === behind(o, o.face - 0.9, 1)) {
    // torch in the off hand
    const tx = o.x + Math.cos(o.face - 0.9) * o.r * 0.8,
      ty = o.y + Math.sin(o.face - 0.9) * o.r * 0.8,
      t = toScreen(tx, ty);
    const [dx, dy] = Dolls.offset(o, -1, handZ);
    t.x += dx;
    t.y += dy;
    Object.assign(t, guardOffHand(o, { x: t.x, y: t.y - handZ }, h, null));
    t.y += handZ;
    const bx = t.x,
      by = t.y - handZ - 6;
    ctx.save();
    ctx.fillStyle = '#5b4128';
    ctx.strokeStyle = '#241512';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bx - 1.8, by + 13);
    ctx.lineTo(bx + 1.8, by + 13);
    ctx.lineTo(bx + 2.8, by);
    ctx.lineTo(bx - 2.8, by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const flick = 0.88 + 0.16 * Math.sin(time * 14);
    const sway = Math.sin(time * 11) * 1.4;
    ctx.fillStyle = '#e14b4b';
    ctx.beginPath();
    ctx.moveTo(bx - 4.5, by + 1);
    ctx.quadraticCurveTo(bx - 5.5, by - 7 * flick, bx + sway, by - 13 * flick);
    ctx.quadraticCurveTo(bx + 5.5, by - 7 * flick, bx + 4.5, by + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath();
    ctx.moveTo(bx - 2.8, by + 0.5);
    ctx.quadraticCurveTo(bx - 3.2, by - 5 * flick, bx + sway * 0.7, by - 9.5 * flick);
    ctx.quadraticCurveTo(bx + 3.2, by - 5 * flick, bx + 2.8, by + 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff6c0';
    ctx.beginPath();
    ctx.moveTo(bx - 1.4, by);
    ctx.quadraticCurveTo(bx, by - 5.5 * flick, bx + 1.4, by);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    Dolls.hand(o, { x: t.x, y: t.y - handZ }, -1);
  }
}
const orbAt = new WeakMap(); // member -> where their ball of light has drifted to
/** The ball of light that follows a mage (js/03-party.js orbOf): it trails behind, bobs and never fights. */
function drawOrb(o, h) {
  const kind = orbOf(o);
  if (!kind) return orbAt.delete(o);
  const tx = o.x - Math.cos(o.face) * 0.35 - 0.45,
    ty = o.y - Math.sin(o.face) * 0.35 + 0.45; // behind, and off to the left of the screen
  let p = orbAt.get(o);
  if (!p || Math.hypot(p.x - tx, p.y - ty) > 4) orbAt.set(o, (p = { x: tx, y: ty, t: time }));
  const k = 1 - Math.exp(-clamp(time - p.t, 0, 0.1) / 0.18);
  p.x += (tx - p.x) * k;
  p.y += (ty - p.y) * k;
  p.t = time;
  const s = toScreenZ(p.x, p.y, o.z || 0),
    x = s.x,
    y = s.y - h * 1.25 + Math.sin(time * 2.6 + o.x) * 3 * ZS,
    fire = kind === 'fire',
    R = (6 + Math.sin(time * (fire ? 13 : 3)) * (fire ? 0.6 : 0.3)) * ZS;
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, R * 3.2);
  g.addColorStop(0, fire ? 'rgba(255,150,50,.6)' : 'rgba(230,240,255,.65)');
  g.addColorStop(1, fire ? 'rgba(255,90,20,0)' : 'rgba(190,215,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - R * 3.2, y - R * 3.2, R * 6.4, R * 6.4);
  if (fire)
    // tongues of flame licking up off the ball
    for (const [dx, tall, speed, col] of /** @type {[number, number, number, string][]} */ ([
      [-0.55, 1.7, 11, '#e14b4b'],
      [0.5, 1.5, 14, '#e14b4b'],
      [0, 2.3, 9, '#ff8a3d'],
    ])) {
      const sway = Math.sin(time * speed + dx * 5) * R * 0.35;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x + dx * R - R * 0.55, y);
      ctx.quadraticCurveTo(x + dx * R - R * 0.4, y - R, x + dx * R + sway, y - R * tall);
      ctx.quadraticCurveTo(x + dx * R + R * 0.6, y - R * 0.8, x + dx * R + R * 0.55, y);
      ctx.fill();
    }
  for (const [r, col] of /** @type {[number, string][]} */ (
    fire
      ? [
          [1, '#ff8a3d'],
          [0.68, '#ffc15a'],
          [0.36, '#fff6c0'],
        ]
      : [
          [1, '#cfe0ff'],
          [0.7, '#eef5ff'],
          [0.4, '#ffffff'],
        ]
  )) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, R * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawProj(p) {
  // True 3D elevation: every projectile and its tracer are projected through toScreenZ at their own z.
  const hz = p.z != null ? p.z : (p.src && p.src.z) || 0;
  const pz = hz + (p.aim3d ? 0 : 18 / Z_PX);
  const s = toScreenZ(p.x, p.y, pz);
  if (p.look >= 2 && p.kind !== 'fire') return drawPowerShot(s, p);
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
    const b = toScreenZ(p.x - p.vx * 0.055, p.y - p.vy * 0.055, pz);
    const dx = s.x - b.x,
      dy = s.y - b.y,
      len = Math.hypot(dx, dy) || 1;
    const ux = dx / len,
      uy = dy / len,
      nx = -uy,
      ny = ux;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(127,227,255,0.45)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.strokeStyle = '#7fe3ff';
    ctx.lineWidth = 3;
    ctx.stroke();
    poly(
      [
        { x: s.x + ux * 5, y: s.y + uy * 5 },
        { x: s.x - ux * 5 + nx * 4, y: s.y - uy * 5 + ny * 4 },
        { x: s.x - ux * 2, y: s.y - uy * 2 },
        { x: s.x - ux * 5 - nx * 4, y: s.y - uy * 5 - ny * 4 },
      ],
      '#fffdf0',
      '#241512'
    );
    poly(
      [
        { x: b.x + ux * 4, y: b.y + uy * 4 },
        { x: b.x - ux * 3 + nx * 3.5, y: b.y - uy * 3 + ny * 3.5 },
        { x: b.x - ux * 3 - nx * 3.5, y: b.y - uy * 3 - ny * 3.5 },
      ],
      '#7fe3ff',
      '#241512'
    );
    ctx.restore();
    return;
  }
  if (p.kind === 'arrow' || p.kind === 'bullet') {
    const back = p.kind === 'bullet' ? 0.52 : 0.48;
    const sp = Math.hypot(p.vx, p.vy) || 1;
    // Body tilts with the 3D flight slope so it lines up with the tracer (dz per tile = slope per second / speed).
    const moved3d = p.aim3d && p.pz != null && p.px != null ? Math.hypot(p.x - p.px, p.y - p.py) : 0;
    const slope = moved3d > 0.02 ? ((p.z || 0) - p.pz) / moved3d : 0;
    const b = toScreenZ(p.x - (p.vx / sp) * back, p.y - (p.vy / sp) * back, pz - slope * back);
    const dx = s.x - b.x,
      dy = s.y - b.y,
      len = Math.hypot(dx, dy) || 1;
    const ux = dx / len,
      uy = dy / len,
      nx = -uy,
      ny = ux;
    ctx.save();
    if (p.kind === 'bullet') {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(44,40,37,0.45)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(b.x - ux * 8, b.y - uy * 8);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      poly(
        [
          { x: b.x, y: b.y },
          { x: s.x - ux * 3 + nx * 2.4, y: s.y - uy * 3 + ny * 2.4 },
          { x: s.x + ux * 2, y: s.y + uy * 2 },
          { x: s.x - ux * 3 - nx * 2.4, y: s.y - uy * 3 - ny * 2.4 },
        ],
        '#ff9a3c'
      );
      ctx.fillStyle = '#fffdf0';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#241512';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.strokeStyle = '#8c6239';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      poly(
        [
          { x: s.x + ux * 3.5, y: s.y + uy * 3.5 },
          { x: s.x - ux * 3.5 + nx * 2.6, y: s.y - uy * 3.5 + ny * 2.6 },
          { x: s.x - ux * 3.5 - nx * 2.6, y: s.y - uy * 3.5 - ny * 2.6 },
        ],
        '#e2e6ec',
        '#241512'
      );
      ctx.strokeStyle = '#f0ede4';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(b.x + ux * 3, b.y + uy * 3);
      ctx.lineTo(b.x - ux * 2 + nx * 3.2, b.y - uy * 2 + ny * 3.2);
      ctx.moveTo(b.x + ux * 3, b.y + uy * 3);
      ctx.lineTo(b.x - ux * 2 - nx * 3.2, b.y - uy * 2 - ny * 3.2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  if (p.spell === 'earth') return drawStone(s.x, s.y, 7 * ZS, time * 9);
  if (p.aoe && !p.aim3d && !(p.look >= 2) && !p.big && drawSprite('object.fx.fireball', p.x, p.y, 0, p.vx - p.vy < 0))
    return;
  const k = p.form
    ? Math.max(3, Math.round(p.r * 28))
    : p.kind === 'earth'
      ? 9
      : p.aoe
        ? 12
        : p.spell === 'firebolt'
          ? 4
          : 6;
  fxOrb(s, k * (p.big || 1), p);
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
