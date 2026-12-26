// Aim indicators drawn over the world: musket cone, bow reticle, clerical rings, aux cursor and elevation aim.
function drawMusketCone(m) {
  const center = screenBearing(m.face),
    spread = musketSpread(m);
  const x = VW / 2 - aimPan.x,
    y = VH / 2 - aimPan.y - MUSKET_Z;
  const radius = Math.min(Math.hypot(VW, VH), Math.max(110, Math.hypot(mouse.sx - x, mouse.sy - y)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, center - spread, center + spread);
  ctx.closePath();
  ctx.fillStyle = 'rgba(240,237,228,0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,237,228,0.85)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function drawBowReticle(m) {
  const bm = bowDrawMetrics(m.bowDraw, steadiness(m));
  const center = screenBearing(m.face) + bm.swayRad;
  const x = VW / 2 - aimPan.x,
    y = VH / 2 - aimPan.y - MUSKET_Z;
  const distPx = Math.max(100, Math.hypot(mouse.sx - x, mouse.sy - y));
  const radius = Math.min(Math.hypot(VW, VH), distPx);
  const col = bm.phase === 'sweet' ? '#7ee07e' : bm.phase === 'overhold' ? '#e14b4b' : UI.paper;
  const fillCol =
    bm.phase === 'sweet'
      ? 'rgba(126,224,126,0.12)'
      : bm.phase === 'overhold'
        ? 'rgba(225,75,75,0.14)'
        : 'rgba(240,237,228,0.09)';
  ctx.save();
  // Accuracy cone from archer toward cursor (sways on over-hold)
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, radius, center - bm.spreadRad, center + bm.spreadRad);
  ctx.closePath();
  ctx.fillStyle = fillCol;
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Chunky flat-color crosshair brackets around the swayed aim point
  const rx = x + Math.cos(center) * distPx;
  const ry = y + Math.sin(center) * distPx;
  const gap = Math.round(clamp(bm.spreadDeg * 2.1, 5, 42));
  const arm = 10;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(rx - gap - arm, ry);
  ctx.lineTo(rx - gap, ry);
  ctx.moveTo(rx + gap, ry);
  ctx.lineTo(rx + gap + arm, ry);
  ctx.moveTo(rx, ry - gap - arm);
  ctx.lineTo(rx, ry - gap);
  ctx.moveTo(rx, ry + gap);
  ctx.lineTo(rx, ry + gap + arm);
  ctx.stroke();

  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rx - gap - arm, ry);
  ctx.lineTo(rx - gap, ry);
  ctx.moveTo(rx + gap, ry);
  ctx.lineTo(rx + gap + arm, ry);
  ctx.moveTo(rx, ry - gap - arm);
  ctx.lineTo(rx, ry - gap);
  ctx.moveTo(rx, ry + gap);
  ctx.lineTo(rx, ry + gap + arm);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fillRect(rx - 2, ry - 2, 4, 4);

  // Rough-UI draw progress bar & phase label under crosshair
  const bw = 96,
    bh = 10,
    bx = Math.round(rx - bw / 2),
    by = Math.round(ry + gap + arm + 8);
  const fillFrac =
    bm.phase === 'drawing'
      ? clamp(bm.t / BOW_DRAW.fullDraw, 0, 1)
      : bm.phase === 'sweet'
        ? 1
        : clamp(1 - bm.over, 0.15, 1);
  ctx.fillStyle = '#000';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = '#141311';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = col;
  ctx.fillRect(bx, by, Math.round(bw * fillFrac), bh);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, bh);
  const lbl =
    bm.phase === 'sweet'
      ? touchWords('FULL DRAW  LMB FIRE')
      : bm.phase === 'overhold'
        ? 'OVER-HOLD SWAY (' + Math.round(bm.spreadDeg) + '°)'
        : 'DRAWING...';
  drawUiTag(rx, by + bh + 12, lbl, { font: uiText(10, true), color: col, h: 16 });
  ctx.restore();
}

/** Over your head while a crossbow is being spanned. */
function drawCrossbowReload(m) {
  const w = weapon(m),
    left = w.shape === 'crossbow' ? m.reloads[weaponId(m)] || 0 : 0;
  if (!(left > 0)) return;
  const s = toScreenZ(m.x, m.y, m.z || 0),
    bw = 70,
    bx = s.x - bw / 2,
    by = s.y - 74 * ZS;
  drawSlate(bx - 1, by - 1, bw + 2, 9, UI.paper);
  ctx.fillStyle = m.crouch ? '#7ee07e' : UI.paper;
  ctx.fillRect(bx, by, bw * clamp(1 - left / crossbowReload(m, w), 0, 1), 7);
}

function drawClericalOverlay() {
  if (!ctrl || state !== 'play' || !ctrl.c.clerical) return;
  // Simple Heal hover highlight & 2-tile range ring + active heal beam
  if (isClericSimpleHeal(ctrl)) {
    const sp = SP.simple_heal || { maxRange: 2 };
    const maxD = sp.maxRange || 2;
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pts.push(toScreenZ(ctrl.x + Math.cos(a) * maxD, ctrl.y + Math.sin(a) * maxD, groundZ(ctrl)));
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(126,224,126,0.35)';
    ctx.lineWidth = 1.5;
    poly(pts, null, 'rgba(126,224,126,0.35)');
    if (healHoverTarget) {
      const inRange = dist(ctrl, healHoverTarget) <= maxD;
      const hs = toScreenZ(healHoverTarget.x, healHoverTarget.y, healHoverTarget.z || 0);
      const col = inRange ? '#7ee07e' : '#c63d3d';
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.strokeRect(hs.x - 22, hs.y - 54 * ZS, 44, 56 * ZS);
      drawUiTag(
        hs.x,
        hs.y - 54 * ZS - 10,
        inRange ? (healBeam ? 'HEALING +2/S' : touchWords('HOLD LMB: HEAL')) : 'OUT OF RANGE',
        {
          font: uiText(10, true),
          color: col,
          h: 16,
        }
      );
    }
    if (healBeam) {
      const a = toScreenZ(healBeam.from.x, healBeam.from.y, healBeam.from.z || 0);
      const b = toScreenZ(healBeam.to.x, healBeam.to.y, healBeam.to.z || 0);
      const look = powerLook(ctrl);
      if (look >= 2) drawHealBeam(a, b, look);
      else {
        ctx.strokeStyle = '#7ee07e';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Fatigue Sapping AoE around secondary cursor (auxCursor)
  if (isClericFatigueSapping(ctrl)) {
    const sp = SP.fatigue_sapping || { maxRange: 5, radius: 2.8 };
    const maxD = sp.maxRange || 5;
    const rad = sp.radius || 2.8;
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(toScreenZ(ctrl.x + Math.cos(a) * maxD, ctrl.y + Math.sin(a) * maxD, groundZ(ctrl)));
    }
    ctx.save();
    poly(pts, null, 'rgba(240,237,228,0.3)');
    if (fatigueZone) {
      const aoePts = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        aoePts.push(
          toScreenZ(
            fatigueZone.x + Math.cos(a) * rad,
            fatigueZone.y + Math.sin(a) * rad,
            surfaceZAt(fatigueZone.x, fatigueZone.y)
          )
        );
      }
      const col = fatigueZone.inRange ? (fatigueZone.active ? UI.paper : '#7ee07e') : '#c63d3d';
      ctx.lineWidth = fatigueZone.active ? 3 : 2;
      poly(aoePts, fatigueZone.active ? 'rgba(240,237,228,0.14)' : 'rgba(126,224,126,0.08)', col);
      ctx.lineWidth = 1;
      const cs = toScreenZ(fatigueZone.x, fatigueZone.y, surfaceZAt(fatigueZone.x, fatigueZone.y));
      drawUiTag(
        cs.x,
        cs.y - 26,
        fatigueZone.inRange
          ? fatigueZone.active
            ? 'FATIGUE AOE +5 STA/S'
            : touchWords('HOLD LMB/E: AOE +STA')
          : 'CURSOR OUT OF RANGE',
        { font: uiText(10, true), color: col, h: 16 }
      );
    }
    if (fatigueBeam) {
      const a = toScreenZ(fatigueBeam.from.x, fatigueBeam.from.y, fatigueBeam.from.z || 0);
      const b = toScreenZ(fatigueBeam.to.x, fatigueBeam.to.y, surfaceZAt(fatigueBeam.to.x, fatigueBeam.to.y));
      ctx.strokeStyle = UI.paper;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - 20 * ZS);
      ctx.lineTo(b.x, b.y - 8);
      ctx.stroke();
      const look = powerLook(ctrl);
      if (look >= 2) drawRestZone(b.x, b.y, fatigueZone.r * HW * 1.3, look);
    }
    ctx.restore();
  }
  // Healing Prayer: 2.5-tile AoE ring + progress bar while holding E
  if (isClericPrayer(ctrl) && ctrl.prayerT > 0) {
    const sp = SP.healing_prayer || { holdTime: 3.5, radius: 2.5 };
    const holdTime = sp.holdTime || 3.5;
    const rad = sp.radius || 2.5;
    const frac = clamp(ctrl.prayerT / holdTime, 0, 1);
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(toScreenZ(ctrl.x + Math.cos(a) * rad, ctrl.y + Math.sin(a) * rad, groundZ(ctrl)));
    }
    ctx.save();
    poly(pts, 'rgba(126,224,126,0.12)', '#7ee07e');
    const s = toScreenZ(ctrl.x, ctrl.y, groundZ(ctrl));
    const bw = 112,
      bh = 16,
      bx = s.x - bw / 2,
      by = s.y - 68 * ZS;
    drawSlate(bx - 1, by - 1, bw + 2, bh + 2, UI.paper);
    ctx.fillStyle = '#7ee07e';
    ctx.fillRect(bx, by, Math.round(bw * frac), bh);
    ctx.fillStyle = '#e9e4d4';
    ctx.font = uiText(10, true);
    ctx.textAlign = 'center';
    ctx.fillText('PRAYER ' + ctrl.prayerT.toFixed(1) + '/' + holdTime.toFixed(1) + 'S', s.x, by - 5);
    ctx.restore();
  }
}

function drawAuxCursor() {
  if (!auxCursor.active || state !== 'play') return;
  const s = toScreenZ(auxCursor.x, auxCursor.y, elevAt(Math.floor(auxCursor.x), Math.floor(auxCursor.y)));
  const col = '#7ee07e';
  ctx.save();
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 4;
  ctx.strokeRect(s.x - 14, s.y - 14, 28, 28);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.strokeRect(s.x - 14, s.y - 14, 28, 28);
  ctx.fillStyle = col;
  ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
  drawUiTag(s.x, s.y + 27, 'AOE CURSOR', { font: uiText(10, true), color: col, h: 16 });
  ctx.restore();
}

// Rough-UI 3D elevation-aware aim indicator for bow, musket and aimed spells: a pixelated line from the launch
// height to the aim point (PROJECTILE_TARGET_Z_OFFSET above the floor under the cursor), a vertical drop line and a
// diamond marker on that floor tile, so the player sees both the tile and the height the shot will hit.
function drawElevationAim(m) {
  if (!m || m.hp <= 0) return;
  const shape = weapon(m).shape;
  const bow = shape === 'bow' && m.bowDrawing && m.bowDraw !== null;
  const musket = shape === 'musket' && m.aimTime !== null;
  const sp0 = SP[curSpell()];
  const spell =
    aiming &&
    canAimSpell(m) &&
    sp0 &&
    !sp0.manaPerTile &&
    (!sp0.form || PROJECTILE_FORMS[sp0.form] || (sp0.form === 'orbit' && rockCount(m) > 0));
  if (!bow && !musket && !spell) return;
  const c = cursorWorld();
  const aim = aimProjectile3D(m, c.x, c.y, 1, { floorZ: c.z });
  const col = bow
    ? bowDrawMetrics(m.bowDraw).phase === 'sweet'
      ? '#7ee07e'
      : UI.paper
    : musket
      ? UI.paper
      : ELCOL[spellEl(curSpell())] || '#ff8a3d';
  const a = toScreenZ(m.x, m.y, aim.z0);
  const b = toScreenZ(c.x, c.y, aim.targetZ);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const n = Math.max(1, Math.floor(len / 6));
  ctx.save();
  // dashed pixel line along the true 3D path (sampled so a clearance arc shows)
  for (let i = 0; i < n; i += 2) {
    const f0 = i / n,
      f1 = Math.min(1, (i + 1) / n);
    const zA = aim.z0 + (aim.targetZ - aim.z0) * f0 + aim.arc * 4 * f0 * (1 - f0);
    const zB = aim.z0 + (aim.targetZ - aim.z0) * f1 + aim.arc * 4 * f1 * (1 - f1);
    const p0 = toScreenZ(m.x + (c.x - m.x) * f0, m.y + (c.y - m.y) * f0, zA);
    const p1 = toScreenZ(m.x + (c.x - m.x) * f1, m.y + (c.y - m.y) * f1, zB);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // drop line from aim height down to the target floor + diamond on the floor tile
  const g = toScreenZ(c.x, c.y, aim.floorZ);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(g.x, g.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const d = 7;
  ctx.beginPath();
  ctx.moveTo(g.x, g.y - d / 2);
  ctx.lineTo(g.x + d, g.y);
  ctx.lineTo(g.x, g.y + d / 2);
  ctx.lineTo(g.x - d, g.y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.stroke();
  // aim point marker at target height
  ctx.fillStyle = '#000';
  ctx.fillRect(b.x - 4, b.y - 4, 8, 8);
  ctx.fillStyle = col;
  ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
  if (Math.abs(aim.floorZ - (m.z || 0)) > 0.05) {
    const dz = aim.floorZ - (m.z || 0);
    ctx.font = uiText(11, true);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    ctx.fillText((dz > 0 ? '+' : '') + dz.toFixed(1) + ' Z', g.x + 1, g.y + 17);
    ctx.fillStyle = col;
    ctx.fillText((dz > 0 ? '+' : '') + dz.toFixed(1) + ' Z', g.x, g.y + 16);
  }
  ctx.restore();
}
