// Manual crossbow reload for the member you control. AI companions keep the timer in m.reloads.
// m.loads[weapon id] while a crossbow is not ready; no entry means loaded with a bolt seated.
const XB = { pullWork: 118, boltWork: 42, pureDownFrac: 0.08, horizMin: 3.5, aimRaise: 1.15 };
const newCrossbowLoad = (latched = false) => ({
  stage: latched ? 'bolt' : 'pull',
  progress: latched ? 1 : 0,
  bolt: 0,
  active: false,
  latched: !!latched,
  horiz: 0,
  hintPure: false,
  tick: 0,
});
const holdingCrossbow = m => !!m && m.team === 'party' && weapon(m).shape === 'crossbow';
const crossbowLoadOf = (m, wid) => (m.loads && holdingCrossbow(m) && wid === weaponId(m) && m.loads[wid]) || null;
const crossbowLoad = m => crossbowLoadOf(m, weaponId(m));
/** Seconds for an AI span, with attack speed and the Knight's level 5 spike. */
const crossbowReload = (m, w) =>
  (w.reload / attackSpeedOf(m)) * (spikeIs(m, 'knight') ? SPK().crossbowReload || 0.7 : 1);
/** Pull and bolt gestures go quicker with attack speed, the Knight spike, and crouching. */
const crossbowGestureScale = (m, w) => {
  if (!m || !w) return 1;
  const base = attackSpeedOf(m) * (spikeIs(m, 'knight') ? 1 / (SPK().crossbowReload || 0.7) : 1);
  return base * (m.crouch ? 1 / D.crouch.musketReload : 1);
};
/** Player crossbow is loaded; AI uses reloads timer. */
function crossbowReady(m, wid = weaponId(m)) {
  if (!IT[wid] || IT[wid].shape !== 'crossbow') return true;
  if (m.ai) return !(m.reloads[wid] > 0);
  return !m.loads || !m.loads[wid];
}
/** String draw amount 0..1 for art and pose. */
function crossbowDrawAmount(m, wid = weaponId(m)) {
  if (m.ai) {
    const left = m.reloads[wid] || 0;
    return left > 0 ? clamp(1 - left / crossbowReload(m, IT[wid]), 0, 0.95) : 1;
  }
  const ld = crossbowLoadOf(m, wid);
  if (!ld) return 1;
  if (ld.stage === 'bolt') return clamp(0.92 + 0.08 * clamp(ld.bolt / XB.boltWork, 0, 1), 0.92, 1);
  return clamp(ld.progress, 0, 0.95);
}
const CROSSBOW_HIP_SPREAD_DEG = 17;
const crossbowSpread = m => {
  const hip = m.aimTime === null;
  const aimRate = m.crouch ? D.crouch.spread : 1;
  const tight =
    CROSSBOW_HIP_SPREAD_DEG - (CROSSBOW_HIP_SPREAD_DEG - 2.5) * clamp(m.aimTime / (XB.aimRaise * aimRate), 0, 1);
  return (steadiness(m) * ((hip ? CROSSBOW_HIP_SPREAD_DEG : tight) * Math.PI)) / 180;
};
function crossbowSpreadCone(m) {
  const center = screenBearing(m.face),
    spread = crossbowSpread(m);
  const x = VW / 2 - aimPan.x,
    y = VH / 2 - aimPan.y - MUSKET_Z;
  const radius = Math.min(Math.hypot(VW, VH), Math.max(110, Math.hypot(mouse.sx - x, mouse.sy - y)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, center - spread, center + spread);
  ctx.closePath();
  ctx.fillStyle = m.crouch ? 'rgba(126,224,126,0.12)' : 'rgba(240,237,228,0.1)';
  ctx.fill();
  ctx.strokeStyle = m.crouch ? '#7ee07e' : 'rgba(240,237,228,0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function exitCrossbowReload(m, snap) {
  const wid = weaponId(m),
    ld = crossbowLoadOf(m, wid);
  if (!ld || !ld.active) {
    if (ld && !ld.active) return;
    if (ld) delete m.loads[wid];
    return;
  }
  ld.active = false;
  if (snap && ld.stage === 'pull' && !ld.latched) {
    ld.progress = 0;
    ld.horiz = 0;
    ld.hintPure = false;
    sfx('draw_weapon', m);
    say(m, 'String snapped back', '#8c8578', 0.65);
  } else if (ld.latched && ld.stage === 'pull') {
    ld.stage = 'bolt';
    ld.progress = 1;
  }
}
function finishCrossbowLoad(m, wid) {
  delete m.loads[wid];
  m.aimTime = null;
  sfx('draw_weapon', m);
  say(m, 'Loaded', '#f0ede4', 0.7);
}
function latchCrossbowString(m, ld) {
  if (ld.latched) return;
  ld.latched = true;
  ld.stage = 'bolt';
  ld.progress = 1;
  ld.bolt = 0;
  ld.hintPure = false;
  sfx('musket_cock', m);
  say(m, 'Latched', '#f0ede4', 0.55);
}
function tickCrossbowGesture(m, ld, dx, dy) {
  if (!ld) return;
  const w = weapon(m),
    scale = crossbowGestureScale(m, w);
  if (ld.stage === 'pull' && !ld.latched) {
    const down = dy > 0.4,
      side = Math.abs(dx);
    if (down && side < XB.horizMin) ld.hintPure = ld.hintPure || dy > 1.5;
    if (down && side >= XB.horizMin) {
      const sign = dx > 0 ? 1 : -1;
      if (!ld.horiz) ld.horiz = sign;
      else if (sign !== ld.horiz) {
        const stroke = Math.hypot(dx, Math.max(0, dy)) * scale;
        const work = stroke * (ld.hintPure ? XB.pureDownFrac : 1);
        const beat = Math.floor(ld.progress * 14);
        ld.progress = Math.min(1, ld.progress + work / XB.pullWork);
        if (Math.floor(ld.progress * 14) !== beat) sfx('amb_creak', m);
        ld.horiz = sign;
        ld.hintPure = false;
      }
    }
    if (ld.progress >= 1) latchCrossbowString(m, ld);
    return;
  }
  if (ld.stage === 'bolt' && dy > 0.35) {
    ld.bolt += dy * scale;
    if (ld.bolt >= XB.boltWork) finishCrossbowLoad(m, weaponId(m));
  }
}
function crossbowPointer(dx, dy) {
  if (!ctrl || ctrl.ai || state !== 'play') return;
  const ld = crossbowLoad(ctrl);
  if (!ld?.active) return;
  tickCrossbowGesture(ctrl, ld, dx, dy);
}
/** Toggle reload mode on R. Returns true when the key was consumed. */
function crossbowKey(k) {
  if (k !== KB.reloadA) return false;
  if (
    !ctrl ||
    dialogue ||
    buildOn ||
    invOpen ||
    skillsOpen ||
    memOpen ||
    radial ||
    orderMenu ||
    healRad ||
    book ||
    burst
  )
    return false;
  if (!holdingCrossbow(ctrl) || ctrl.hp <= 0) return false;
  const wid = weaponId(ctrl);
  if (crossbowReady(ctrl)) {
    say(ctrl, 'Already loaded', '#8c8578', 0.5);
    return true;
  }
  const ld = crossbowLoad(ctrl) || (ctrl.loads[wid] = newCrossbowLoad());
  if (ld.active) {
    exitCrossbowReload(ctrl, true);
    return true;
  }
  ld.active = true;
  ld.hintPure = false;
  ctrl.aimTime = null;
  sfx('draw_weapon', ctrl);
  say(ctrl, ld.stage === 'bolt' ? 'Push down to seat the bolt' : 'Zig-zag down to draw the string', '#f0ede4', 1.05);
  return true;
}
function crossbowInterrupted(m) {
  if (!m || m.ai) return;
  const ld = crossbowLoad(m);
  if (!ld?.active) return;
  exitCrossbowReload(m, true);
}
function syncCrossbowLoads(m) {
  if (m.ai) {
    for (const id in m.loads) {
      if (!IT[id] || IT[id].shape !== 'crossbow') continue;
      const ld = m.loads[id];
      let left = 1;
      if (ld.latched || ld.stage === 'bolt') left = (1 - clamp(ld.bolt / XB.boltWork, 0, 1)) * 0.18;
      else left = 1 - clamp(ld.progress, 0, 1);
      if (left > 1e-4) m.reloads[id] = crossbowReload(m, IT[id]) * left;
      delete m.loads[id];
    }
    return;
  }
  for (const id in m.reloads) {
    if (!IT[id] || IT[id].shape !== 'crossbow') continue;
    const w = IT[id],
      total = crossbowReload(m, w),
      left = m.reloads[id];
    if (left <= 0) {
      delete m.reloads[id];
      continue;
    }
    const frac = 1 - left / total;
    const ld = (m.loads[id] = newCrossbowLoad(frac >= 1));
    if (frac >= 1) ld.bolt = XB.boltWork * clamp((frac - 1) / 0.18, 0, 1);
    else ld.progress = clamp(frac, 0, 0.999);
    delete m.reloads[id];
  }
}
function updateCrossbowLoad(m, dt) {
  syncCrossbowLoads(m);
  if (!holdingCrossbow(m)) return;
  const wid = weaponId(m),
    ld = crossbowLoadOf(m, wid);
  if (m.ai || !ld) return;
  if (m.stunT > 0 || m.sprint || m.inWater) {
    crossbowInterrupted(m);
    return;
  }
  if (ld.active) ld.tick += dt;
}
/** Over the character while manually spanning or in active reload mode. */
function drawCrossbowReload(m) {
  if (!holdingCrossbow(m)) return;
  const w = weapon(m),
    ld = crossbowLoad(m);
  if (m.ai) {
    const left = m.reloads[weaponId(m)] || 0;
    if (!(left > 0)) return;
  } else if (!ld) return;
  const s = toScreenZ(m.x, m.y, m.z || 0),
    boost = !!m.crouch,
    col = boost ? '#7ee07e' : UI.paper,
    railW = 104,
    x0 = s.x - railW / 2,
    y0 = s.y - 88 * ZS;
  const draw = m.ai ? clamp(1 - (m.reloads[weaponId(m)] || 0) / crossbowReload(m, w), 0, 1) : crossbowDrawAmount(m);
  ctx.save();
  drawSlate(x0 - 4, y0 - 28, railW + 8, 62, col);
  ctx.fillStyle = '#2a2824';
  ctx.fillRect(x0, y0, railW, 10);
  ctx.fillStyle = boost ? '#3d5c3d' : '#4a4844';
  ctx.fillRect(x0, y0 + 14, railW, 8);
  const latchX = x0 + 18,
    nutX = x0 + railW - 18 - 46 * draw;
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(latchX, y0 + 2);
  ctx.lineTo(nutX, y0 + 18);
  ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fillRect(nutX - 2, y0 + 16, 4, 6);
  if ((!m.ai && ld?.stage === 'bolt') || draw > 0.94) {
    ctx.fillStyle = boost ? '#9ed49e' : '#cfc9bc';
    ctx.fillRect(x0 + railW * 0.42, y0 + 12, railW * 0.14, 5);
  }
  if (!m.ai && ld?.active) {
    const hint = ld.stage === 'bolt' ? 'PUSH DOWN' : ld.hintPure ? 'ZIG LEFT & RIGHT' : 'PULL DOWN IN ZIG-ZAGS';
    drawUiTag(s.x, y0 - 12, hint, { font: uiText(10, true), color: col, h: 16, accent: boost ? col : '' });
    if (ld.stage === 'pull' && !ld.latched) {
      const bw = railW - 12,
        bx = x0 + 6,
        by = y0 + 30;
      ctx.fillStyle = '#141311';
      ctx.fillRect(bx, by, bw, 8);
      ctx.fillStyle = col;
      ctx.fillRect(bx, by, bw * clamp(ld.progress, 0, 1), 8);
    } else if (ld.stage === 'bolt') {
      const bw = railW - 12,
        bx = x0 + 6,
        by = y0 + 30;
      ctx.fillStyle = '#141311';
      ctx.fillRect(bx, by, bw, 8);
      ctx.fillStyle = boost ? '#7ee07e' : col;
      ctx.fillRect(bx, by, bw * clamp(ld.bolt / XB.boltWork, 0, 1), 8);
    }
  }
  ctx.restore();
}
