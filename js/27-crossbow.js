// Manual crossbow reload for the member you control. AI companions keep the timer in m.reloads.
// m.loads[weapon id] while a crossbow is not ready; no entry means loaded with a bolt seated.
const XB = { pullWork: 118, seatDist: 38, aimRaise: 1.15, pullDamp: 0.84, downFrac: 0.88 };
const newCrossbowLoad = (latched = false) => ({
  stage: latched ? 'bolt' : 'pull',
  progress: latched ? 1 : 0,
  pullVel: 0,
  active: false,
  latched: !!latched,
  boltHeld: false,
  boltSeat: 0,
  boltIdx: 0,
  boltX: 0,
  boltY: 0,
  qHover: 0,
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
const crossbowBoltFrac = ld => {
  if (!ld || ld.stage !== 'bolt') return 0;
  if (!ld.boltHeld && ld.boltSeat <= 0) return 0;
  return ld.boltHeld && ld.boltSeat < 0.05 ? 0.12 : 0.12 + 0.88 * clamp(ld.boltSeat, 0, 1);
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
  if (ld.stage === 'bolt') return clamp(0.92 + 0.08 * crossbowBoltFrac(ld), 0.92, 1);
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
/** Screen layout for the interactive reload widget while reload mode is active. */
function crossbowWidgetLayout() {
  const pw = 304,
    ph = 200,
    x0 = Math.round(VW / 2 - pw / 2),
    y0 = Math.round(clamp(VH * 0.5 - ph / 2, 72, VH - ph - 48));
  const cx = x0 + 118,
    cy = y0 + 104;
  return {
    x0,
    y0,
    pw,
    ph,
    cx,
    cy,
    prodW: 86,
    stockL: 62,
    railX: cx - 10,
    railY: cy - 6,
    railW: 20,
    railH: 58,
    latchY: cy + 46,
    quiverX: x0 + 216,
    quiverY: y0 + 58,
    quiverW: 68,
    quiverH: 96,
    bolts: [
      [x0 + 230, y0 + 72],
      [x0 + 248, y0 + 84],
      [x0 + 236, y0 + 100],
      [x0 + 254, y0 + 112],
      [x0 + 242, y0 + 128],
    ],
  };
}
function quiverBoltHit(sx, sy) {
  const L = crossbowWidgetLayout();
  for (let i = 0; i < L.bolts.length; i++) {
    const [bx, by] = L.bolts[i];
    if (Math.hypot(sx - bx, sy - by) < 16) return i;
  }
  if (sx >= L.quiverX && sx <= L.quiverX + L.quiverW && sy >= L.quiverY && sy <= L.quiverY + L.quiverH) return 2;
  return -1;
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
    ld.pullVel = 0;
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
  ld.pullVel = 0;
  ld.boltSeat = 0;
  ld.boltHeld = false;
  ld.qHover = 0;
  sfx('musket_cock', m);
  say(m, 'Latched', '#f0ede4', 0.55);
}
function tickCrossbowPull(m, ld, dx, dy) {
  const w = weapon(m),
    scale = crossbowGestureScale(m, w),
    down = dy > 0.35,
    mostlyDown = Math.abs(dx) < Math.max(6, dy * 0.65);
  if (down && mostlyDown) {
    const tension = 1 + ld.progress * 3.2;
    const want = (dy * scale * XB.downFrac) / (XB.pullWork * tension);
    ld.pullVel = ld.pullVel * XB.pullDamp + want * (1 - XB.pullDamp);
    const maxVel = 0.052 * scale;
    ld.pullVel = Math.min(ld.pullVel, maxVel);
    const beat = Math.floor(ld.progress * 14);
    ld.progress = Math.min(1, ld.progress + ld.pullVel);
    if (Math.floor(ld.progress * 14) !== beat) sfx('amb_creak', m);
  } else if (!down) ld.pullVel *= 0.75;
  if (ld.progress >= 1) latchCrossbowString(m, ld);
}
function tickCrossbowBolt(m, ld, dx, dy) {
  const scale = crossbowGestureScale(m, weapon(m));
  if (touchOn && !ld.boltHeld && dy > 0.4) {
    const L = crossbowWidgetLayout();
    ld.boltHeld = true;
    ld.boltIdx = 2;
    ld.boltX = L.bolts[2][0];
    ld.boltY = L.bolts[2][1];
  }
  if (ld.boltHeld && (Math.hypot(dx, dy) > 0.2 || dy > 0)) {
    ld.boltX += dx;
    ld.boltY += dy;
    const L = crossbowWidgetLayout();
    const inRail =
      ld.boltX >= L.railX - 8 &&
      ld.boltX <= L.railX + L.railW + 8 &&
      ld.boltY >= L.railY - 12 &&
      ld.boltY <= L.railY + L.railH + 16;
    if (inRail) {
      const push = Math.max(0, ld.boltY - L.railY + dy * scale * 0.15);
      ld.boltSeat = Math.max(ld.boltSeat, clamp(push / XB.seatDist, 0, 1));
    } else if (dy > 0.35) ld.boltSeat += (dy * scale) / (XB.seatDist * 6);
    if (ld.boltSeat >= 1) finishCrossbowLoad(m, weaponId(m));
  }
}
function tickCrossbowGesture(m, ld, dx, dy) {
  if (!ld) return;
  if (ld.stage === 'pull' && !ld.latched) {
    tickCrossbowPull(m, ld, dx, dy);
    return;
  }
  if (ld.stage === 'bolt') tickCrossbowBolt(m, ld, dx, dy);
}
function crossbowBoltFromPointer(m, ld) {
  if (!ld?.active || ld.stage !== 'bolt' || !ld.boltHeld) return;
  const L = crossbowWidgetLayout();
  ld.boltX = mouse.sx;
  ld.boltY = mouse.sy;
  const inRail =
    ld.boltX >= L.railX - 6 &&
    ld.boltX <= L.railX + L.railW + 6 &&
    ld.boltY >= L.railY - 4 &&
    ld.boltY <= L.railY + L.railH + 10;
  if (inRail) {
    const push = ld.boltY - L.railY;
    ld.boltSeat = Math.max(ld.boltSeat, clamp(push / XB.seatDist, 0, 1));
    if (ld.boltSeat >= 1) finishCrossbowLoad(m, weaponId(m));
  }
}
function crossbowHoverPick(m, ld, dt) {
  if (!ld?.active || ld.stage !== 'bolt' || ld.boltHeld) return;
  const idx = quiverBoltHit(mouse.sx, mouse.sy);
  if (idx >= 0) {
    ld.qHover += dt;
    if (ld.qHover > 0.12) {
      ld.boltHeld = true;
      ld.boltIdx = idx;
      ld.boltX = mouse.sx;
      ld.boltY = mouse.sy;
      ld.qHover = 0;
      sfx('draw_weapon', m);
    }
  } else ld.qHover = 0;
}
function crossbowPointer(dx, dy) {
  if (!ctrl || ctrl.ai || state !== 'play') return;
  const ld = crossbowLoad(ctrl);
  if (!ld?.active) return;
  tickCrossbowGesture(ctrl, ld, dx, dy);
  crossbowBoltFromPointer(ctrl, ld);
}
/** LMB on a quiver bolt while in reload mode. */
function crossbowMouseDown(sx, sy, button) {
  if (button !== 0 || !ctrl || ctrl.ai || state !== 'play') return false;
  const ld = crossbowLoad(ctrl);
  if (!ld?.active || ld.stage !== 'bolt' || ld.boltHeld) return false;
  const idx = quiverBoltHit(sx, sy);
  if (idx < 0) return false;
  ld.boltHeld = true;
  ld.boltIdx = idx;
  ld.boltX = sx;
  ld.boltY = sy;
  ld.qHover = 0;
  sfx('draw_weapon', ctrl);
  return true;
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
  ctrl.aimTime = null;
  sfx('draw_weapon', ctrl);
  say(
    ctrl,
    ld.stage === 'bolt'
      ? 'Pick a bolt from the quiver and push it into the rail'
      : 'Pull straight down to draw the string',
    '#f0ede4',
    1.05
  );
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
      if (ld.latched || ld.stage === 'bolt') left = (1 - crossbowBoltFrac(ld)) * 0.18;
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
    if (frac >= 1) ld.boltSeat = clamp((frac - 1) / 0.18, 0, 1);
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
  if (ld.active) {
    ld.tick += dt;
    crossbowHoverPick(m, ld, dt);
  }
}
function drawTopDownCrossbow(L, draw, latched, boost, col, ld) {
  const { cx, cy, prodW, stockL } = L;
  const bend = draw * 0.42;
  const limb = boost ? '#5a7a5a' : '#6d5a42';
  const wood = boost ? '#4a4038' : '#3a3430';
  const dark = '#1e1c1a';
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  // bow prod (limbs flex backward with tension)
  ctx.beginPath();
  ctx.moveTo(cx - prodW * 0.5, cy - 38 + bend * 8);
  ctx.quadraticCurveTo(cx - prodW * 0.62 - bend * 18, cy - 8, cx - prodW * 0.48, cy + 28 - bend * 6);
  ctx.strokeStyle = limb;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + prodW * 0.5, cy - 38 + bend * 8);
  ctx.quadraticCurveTo(cx + prodW * 0.62 + bend * 18, cy - 8, cx + prodW * 0.48, cy + 28 - bend * 6);
  ctx.stroke();
  // stock and rail groove
  ctx.fillStyle = wood;
  ctx.fillRect(cx - 11, cy - 18, 22, stockL);
  ctx.fillStyle = dark;
  ctx.fillRect(L.railX, L.railY, L.railW, L.railH);
  ctx.fillStyle = boost ? '#2a382a' : '#242220';
  ctx.fillRect(L.railX + 4, L.railY + 4, L.railW - 8, L.railH - 8);
  // latch / nut
  const nutY = L.latchY - draw * 34;
  ctx.fillStyle = col;
  ctx.fillRect(cx - 14, nutY, 28, 7);
  ctx.fillStyle = dark;
  ctx.fillRect(cx - 4, nutY - 2, 8, 11);
  // bowstring
  const tipL = { x: cx - prodW * 0.48, y: cy + 28 - bend * 6 };
  const tipR = { x: cx + prodW * 0.48, y: cy + 28 - bend * 6 };
  const nutX = cx;
  ctx.strokeStyle = boost ? '#b8dcb8' : '#d8d2c6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tipL.x, tipL.y);
  ctx.lineTo(nutX - 10, nutY + 2);
  ctx.lineTo(nutX + 10, nutY + 2);
  ctx.lineTo(tipR.x, tipR.y);
  ctx.stroke();
  if (latched || draw > 0.94) {
    ctx.fillStyle = boost ? '#9ed49e' : '#cfc9bc';
    const seat = ld?.boltSeat || 0;
    const by = L.railY + 8 + seat * (L.railH - 20);
    ctx.save();
    ctx.translate(L.railX + L.railW * 0.5, by);
    ctx.fillRect(-3, -16, 6, 18);
    ctx.fillStyle = '#8a4a32';
    ctx.fillRect(-2, -18, 4, 4);
    ctx.restore();
  }
  if (ld?.boltHeld) {
    ctx.save();
    ctx.translate(ld.boltX, ld.boltY);
    ctx.fillStyle = boost ? '#9ed49e' : '#cfc9bc';
    ctx.fillRect(-3, -14, 6, 20);
    ctx.fillStyle = '#8a4a32';
    ctx.fillRect(-2, -17, 4, 5);
    ctx.restore();
  }
}
function drawCrossbowQuiver(L, boost, col, ld) {
  const { quiverX, quiverY, quiverW, quiverH, bolts } = L;
  ctx.fillStyle = boost ? '#3d342c' : '#2e2824';
  ctx.beginPath();
  ctx.moveTo(quiverX + 8, quiverY);
  ctx.lineTo(quiverX + quiverW - 6, quiverY + 6);
  ctx.lineTo(quiverX + quiverW, quiverY + quiverH);
  ctx.lineTo(quiverX + 4, quiverY + quiverH - 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  bolts.forEach(([bx, by], i) => {
    if (ld?.boltHeld && ld.boltIdx === i) return;
    ctx.strokeStyle = boost ? '#9ed49e' : '#bfb9ac';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx, by - 10);
    ctx.lineTo(bx, by + 8);
    ctx.stroke();
    ctx.fillStyle = '#8a4a32';
    ctx.fillRect(bx - 2, by - 13, 4, 4);
    if (ld?.stage === 'bolt' && ld.latched && !ld.boltHeld) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 8, by - 14, 16, 22);
    }
  });
}
/** Reload widget while manually spanning; a small marker when unloaded but reload mode is off. */
function drawCrossbowReload(m) {
  if (!holdingCrossbow(m)) return;
  const w = weapon(m),
    ld = crossbowLoad(m);
  if (m.ai) {
    const left = m.reloads[weaponId(m)] || 0;
    if (!(left > 0)) return;
    const s = toScreenZ(m.x, m.y, m.z || 0),
      draw = clamp(1 - left / crossbowReload(m, w), 0, 1);
    ctx.save();
    drawSlate(s.x - 56, s.y - 72 * ZS, 112, 36, UI.paper);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(s.x - 44, s.y - 56 * ZS, 88 * draw, 6);
    ctx.restore();
    return;
  }
  if (!ld) return;
  if (!ld.active) {
    const s = toScreenZ(m.x, m.y, m.z || 0);
    drawUiTag(s.x, s.y - 64 * ZS, keyName(KB.reloadA) + ' reload', {
      font: uiText(10, true),
      color: UI.paper,
      h: 16,
    });
    return;
  }
  const boost = !!m.crouch,
    col = boost ? '#7ee07e' : UI.paper,
    draw = crossbowDrawAmount(m),
    L = crossbowWidgetLayout();
  ctx.save();
  drawSlate(L.x0, L.y0, L.pw, L.ph, col);
  drawTopDownCrossbow(L, draw, ld.latched, boost, col, ld);
  drawCrossbowQuiver(L, boost, col, ld);
  const hint =
    ld.stage === 'bolt'
      ? ld.boltHeld
        ? 'PUSH INTO RAIL'
        : 'PICK A BOLT'
      : boost
        ? 'PULL DOWN — STIRRUP'
        : 'PULL STRING DOWN';
  drawUiTag(L.x0 + L.pw / 2, L.y0 + 10, hint, { font: uiText(11, true), color: col, h: 18, accent: boost ? col : '' });
  if (ld.stage === 'pull' && !ld.latched) {
    const bx = L.x0 + 20,
      by = L.y0 + L.ph - 22,
      bw = L.pw - 40;
    ctx.fillStyle = '#141311';
    ctx.fillRect(bx, by, bw, 7);
    ctx.fillStyle = col;
    ctx.fillRect(bx, by, bw * clamp(ld.progress, 0, 1), 7);
  }
  ctx.restore();
}
