// Manual crossbow reload for the member you control. AI companions keep the timer in m.reloads.
// m.loads[weapon id] while a crossbow is not ready; no entry means loaded with a bolt seated.
const XB = { pullWork: 118, aimRaise: 1.15, pullDamp: 0.84, downFrac: 0.88 };
const newCrossbowLoad = () => ({
  progress: 0,
  pullVel: 0,
  active: false,
  tick: 0,
});
const holdingCrossbow = m => !!m && m.team === 'party' && weapon(m).shape === 'crossbow';
const crossbowLoadOf = (m, wid) => (m.loads && holdingCrossbow(m) && wid === weaponId(m) && m.loads[wid]) || null;
const crossbowLoad = m => crossbowLoadOf(m, weaponId(m));
/** Seconds for an AI span, with attack speed and the Knight's level 5 spike. */
const crossbowReload = (m, w) =>
  (w.reload / attackSpeedOf(m)) * (spikeIs(m, 'knight') ? SPK().crossbowReload || 0.7 : 1);
/** Drawstring pull goes quicker with attack speed, the Knight spike, and crouching. */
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
  const pw = 220,
    ph = 200,
    x0 = Math.round(VW / 2 - pw / 2),
    y0 = Math.round(clamp(VH * 0.5 - ph / 2, 72, VH - ph - 48));
  const cx = x0 + pw / 2,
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
  };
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
  if (snap && ld.progress < 1) {
    ld.progress = 0;
    ld.pullVel = 0;
    sfx('draw_weapon', m);
    say(m, 'String snapped back', '#8c8578', 0.65);
  }
}
function finishCrossbowLoad(m, wid) {
  delete m.loads[wid];
  m.aimTime = null;
  sfx('musket_cock', m);
  say(m, 'Loaded', '#f0ede4', 0.7);
}
function latchCrossbowString(m, ld) {
  ld.progress = 1;
  ld.pullVel = 0;
  finishCrossbowLoad(m, weaponId(m));
}
function tickCrossbowGesture(m, ld, dx, dy) {
  if (!ld || ld.progress >= 1) return;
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
    prayerBook ||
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
  say(ctrl, 'Pull straight down to draw the string', '#f0ede4', 1.05);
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
      const left = 1 - clamp(ld.progress, 0, 1);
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
    const ld = (m.loads[id] = newCrossbowLoad());
    ld.progress = clamp(frac, 0, 0.999);
    delete m.reloads[id];
  }
}
function updateCrossbowLoad(m, dt) {
  syncCrossbowLoads(m);
  if (!holdingCrossbow(m)) return;
  const ld = crossbowLoadOf(m, weaponId(m));
  if (m.ai || !ld) return;
  if (m.stunT > 0 || m.sprint || m.inWater) {
    crossbowInterrupted(m);
    return;
  }
  if (ld.active) ld.tick += dt;
}
function drawTopDownCrossbow(L, draw, boost, col, loaded) {
  const { cx, cy, prodW, stockL } = L;
  const bend = draw * 0.42;
  const limb = boost ? '#5a7a5a' : '#6d5a42';
  const wood = boost ? '#4a4038' : '#3a3430';
  const dark = '#1e1c1a';
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - prodW * 0.5, cy - 38 + bend * 8);
  ctx.quadraticCurveTo(cx - prodW * 0.62 - bend * 18, cy - 8, cx - prodW * 0.48, cy + 28 - bend * 6);
  ctx.strokeStyle = limb;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + prodW * 0.5, cy - 38 + bend * 8);
  ctx.quadraticCurveTo(cx + prodW * 0.62 + bend * 18, cy - 8, cx + prodW * 0.48, cy + 28 - bend * 6);
  ctx.stroke();
  ctx.fillStyle = wood;
  ctx.fillRect(cx - 11, cy - 18, 22, stockL);
  ctx.fillStyle = dark;
  ctx.fillRect(L.railX, L.railY, L.railW, L.railH);
  ctx.fillStyle = boost ? '#2a382a' : '#242220';
  ctx.fillRect(L.railX + 4, L.railY + 4, L.railW - 8, L.railH - 8);
  const nutY = L.latchY - draw * 34;
  ctx.fillStyle = col;
  ctx.fillRect(cx - 14, nutY, 28, 7);
  ctx.fillStyle = dark;
  ctx.fillRect(cx - 4, nutY - 2, 8, 11);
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
  if (loaded || draw > 0.94) {
    ctx.fillStyle = boost ? '#9ed49e' : '#cfc9bc';
    const by = L.railY + 12;
    ctx.save();
    ctx.translate(L.railX + L.railW * 0.5, by);
    ctx.fillRect(-3, -16, 6, 18);
    ctx.fillStyle = '#8a4a32';
    ctx.fillRect(-2, -18, 4, 4);
    ctx.restore();
  }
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
  drawTopDownCrossbow(L, draw, boost, col, false);
  const hint = boost ? 'PULL DOWN — STIRRUP' : 'PULL STRING DOWN';
  drawUiTag(L.x0 + L.pw / 2, L.y0 + 10, hint, { font: uiText(11, true), color: col, h: 18, accent: boost ? col : '' });
  const bx = L.x0 + 20,
    by = L.y0 + L.ph - 22,
    bw = L.pw - 40;
  ctx.fillStyle = '#141311';
  ctx.fillRect(bx, by, bw, 7);
  ctx.fillStyle = col;
  ctx.fillRect(bx, by, bw * clamp(ld.progress, 0, 1), 7);
  ctx.restore();
}
