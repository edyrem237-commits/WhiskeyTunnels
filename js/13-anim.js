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
    return { shape: 'fist', len: 0.5, col: IT[o.healPick].color };
  if (o.team === 'party') {
    if (o.hand === 'offhand') return null;
    // a dual wield swing draws the weapon that is actually swinging
    const id = dualWielding(o) && o.atk && o.atk.wid ? o.atk.wid : weaponId(o),
      w = IT[id];
    return w
      ? { shape: w.shape, len: w.reach, col: w.color, model: AN['weapon.' + id] }
      : { shape: 'fist', len: 0.5, col: o.c.color };
  }
  if (o.b.ranged) return null;
  return {
    shape: o.type === 'brute' ? 'mace' : o.type === 'grunt' ? 'axe' : 'sword',
    len: Math.min(1.4, o.b.reach),
    col: '#b8b0a0',
  };
}
function drawBlade(o, look, pose, face, handZ, alpha, side = 1) {
  const ang = face + pose.a,
    L = look.len * pose.ext * 0.85;
  const grip = (look.shape === 'musket' ? 0 : 0.9) * side; // side -1 puts the weapon in the other hand
  const hx = o.x + Math.cos(face + grip) * o.r * 0.7,
    hy = o.y + Math.sin(face + grip) * o.r * 0.7;
  const hand = toScreen(hx, hy);
  hand.y -= handZ;
  const tipW = toScreen(hx + Math.cos(ang) * L, hy + Math.sin(ang) * L);
  tipW.y -= handZ + pose.z * ZS;
  // the designer's 3D model (editor Animations tab > Weapons), laid along the same line as the placeholder
  if (
    look.model &&
    look.model.file &&
    WT_MODELS.draw(ctx, look.model, hand.x, hand.y, Math.cos(ang) * L, Math.sin(ang) * L, pose.z * ZS, alpha)
  )
    return;
  ctx.globalAlpha = alpha;
  const dx = tipW.x - hand.x,
    dy = tipW.y - hand.y,
    len = Math.hypot(dx, dy) || 1,
    nx = -dy / len,
    ny = dx / len;
  if (look.shape === 'fist') {
    ctx.fillStyle = look.col;
    ctx.fillRect(tipW.x - 4, tipW.y - 4, 8, 8);
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'book') {
    ctx.fillStyle = look.col;
    ctx.fillRect(tipW.x - 7, tipW.y - 9, 14, 18);
    ctx.fillStyle = '#f3c76a';
    ctx.fillRect(tipW.x - 5, tipW.y - 6, 2, 12);
    ctx.fillRect(tipW.x - 1, tipW.y - 3, 6, 3);
    ctx.globalAlpha = 1;
    return;
  }
  if (look.shape === 'bow') {
    ctx.beginPath();
    ctx.moveTo(hand.x + nx * 16, hand.y + ny * 16);
    ctx.quadraticCurveTo(tipW.x, tipW.y, hand.x - nx * 16, hand.y - ny * 16);
    ctx.strokeStyle = look.col;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hand.x + nx * 16, hand.y + ny * 16);
    ctx.lineTo(hand.x - nx * 16, hand.y - ny * 16);
    ctx.strokeStyle = '#e9e4d4';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  // shaft or blade
  ctx.strokeStyle = look.shape === 'sword' ? look.col : '#5b4128';
  ctx.lineWidth = (look.shape === 'sword' ? 4 : 3) * ZS;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.lineTo(tipW.x, tipW.y);
  ctx.stroke();
  if (look.shape === 'musket') {
    ctx.strokeStyle = look.col;
    ctx.lineWidth = 4 * ZS;
    ctx.beginPath();
    ctx.moveTo(hand.x + dx * 0.4, hand.y + dy * 0.4);
    ctx.lineTo(tipW.x, tipW.y);
    ctx.stroke();
  } else if (look.shape === 'sword') {
    // crossguard + point
    const gx = hand.x + dx * 0.16,
      gy = hand.y + dy * 0.16;
    ctx.strokeStyle = '#5e5850';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx + nx * 7, gy + ny * 7);
    ctx.lineTo(gx - nx * 7, gy - ny * 7);
    ctx.stroke();
  } else if (look.shape === 'axe') {
    // flat head near the tip
    const bx = hand.x + dx * 0.78,
      by = hand.y + dy * 0.78;
    poly(
      [
        { x: bx, y: by },
        { x: tipW.x, y: tipW.y },
        { x: tipW.x + nx * 13, y: tipW.y + ny * 13 },
        { x: bx + nx * 15, y: by + ny * 15 },
      ],
      look.col,
      '#000'
    );
  } else if (look.shape === 'mace') {
    // spiked head
    ctx.fillStyle = look.col;
    ctx.fillRect(tipW.x - 7, tipW.y - 7, 14, 14);
    ctx.fillStyle = '#000';
    for (const [sx, sy] of [
      [-10, 0],
      [10, 0],
      [0, -10],
      [0, 10],
    ])
      ctx.fillRect(tipW.x + sx - 2, tipW.y + sy - 2, 4, 4);
  }
  ctx.lineWidth = 1;
  ctx.globalAlpha = 1;
}
// depth: a point further up the screen than the body's centre (smaller x + y) is behind it
const behind = (o, ang, len) => Math.cos(ang) * len + Math.sin(ang) * len < -0.05;
function drawWeapon(o, h, pass) {
  const look = weaponLook(o);
  const an = o.team === 'party' ? o.atk : o.anim,
    handZ = h * 0.55;
  if (look?.shape === 'musket') {
    if ((pass === 'back') === behind(o, o.face, 1)) drawBlade(o, look, { a: 0, z: 0, ext: 1 }, o.face, MUSKET_Z, 1);
  } else if (look) {
    const pose0 = !an ? (o.blocking ? blockPose() : restPose(o)) : poseAt(an, an.t),
      face0 = an ? an.face : o.face;
    const back = behind(o, face0 + pose0.a, 1);
    if ((pass === 'back') === back) {
      if (!an) {
        const pose = o.blocking ? blockPose() : restPose(o);
        drawBlade(o, look, pose, o.face, handZ, 1);
      } else {
        // motion trail during the strike
        if (an.t > an.wind && an.t < an.wind + an.strike + 0.06)
          for (let k = 4; k >= 1; k--) {
            const tt = an.t - k * 0.025;
            if (tt > an.wind) drawBlade(o, look, poseAt(an, tt), an.face, handZ, 0.12 * (5 - k));
          }
        drawBlade(o, look, poseAt(an, an.t), an.face, handZ, 1);
      }
    }
  }
  const offId = o.team === 'party' ? dualOffId(o) : null;
  if (offId && IT[offId]) {
    // Dual Wield: the other weapon rests in the other hand (placeholder shapes / the weapon's model)
    const ow = IT[offId];
    const olook = { shape: ow.shape, len: ow.reach || 1, col: ow.color, model: AN['weapon.' + offId] };
    const opose = restPose(o);
    if ((pass === 'back') === behind(o, o.face - 0.9 + opose.a, 1))
      drawBlade(o, olook, opose, o.face, ow.shape === 'musket' ? MUSKET_Z : handZ, 1, -1);
  }
  if (o.team === 'party' && light(o) && (pass === 'back') === behind(o, o.face - 0.9, 1)) {
    // torch in the off hand
    const tx = o.x + Math.cos(o.face - 0.9) * o.r * 0.8,
      ty = o.y + Math.sin(o.face - 0.9) * o.r * 0.8,
      t = toScreen(tx, ty);
    ctx.fillStyle = '#5b4128';
    ctx.fillRect(t.x - 2, t.y - handZ - 6, 4, 14);
    ctx.fillStyle = IT[o.eq.offhand].color;
    ctx.fillRect(t.x - 4, t.y - handZ - 14 - ((time * 20) % 3), 8, 8);
  }
}
function drawProj(p) {
  const s = toScreen(p.x, p.y),
    z = p.kind === 'bullet' ? MUSKET_Z : 18;
  ctx.fillStyle = ELCOL[p.kind] || '#e9e4d4';
  if (p.kind === 'ballista') {
    const b = toScreen(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
    ctx.strokeStyle = '#7fe3ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 24);
    ctx.lineTo(s.x, s.y - 24);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(s.x - 3, s.y - 27, 6, 6);
    ctx.lineWidth = 1;
    return;
  }
  if (p.kind === 'arrow' || p.kind === 'bullet') {
    ctx.strokeStyle = p.kind === 'bullet' ? '#f3c76a' : '#e9e4d4';
    ctx.lineWidth = 2;
    const b = toScreen(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - z);
    ctx.lineTo(s.x, s.y - z);
    ctx.stroke();
    ctx.lineWidth = 1;
    return;
  }
  if (p.aoe && drawSprite('object.fx.fireball', p.x, p.y, 0, p.vx - p.vy < 0)) return;
  const k = p.kind === 'earth' ? 9 : p.aoe ? 12 : p.spell === 'firebolt' ? 4 : 6;
  ctx.fillRect(s.x - k, s.y - z - k, k * 2, k * 2);
  ctx.fillStyle = '#000';
  ctx.fillRect(s.x - 2, s.y - z - 2, 4, 4);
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
    ctx.font = 'bold 10px "Courier New",monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000';
    ctx.fillText(label, x + 4, y + 9);
    ctx.fillStyle = '#f0ead8';
    ctx.fillText(label, x + 3, y + 8);
  }
}
