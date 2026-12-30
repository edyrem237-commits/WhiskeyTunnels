// Zombie Waves: highlight the last few enemies in each wave group (own wave or carry leftovers).

const waveLastData = () => WV.lastFew || { percent: 10, outline: '#5ce8ff' };

/** Max living enemies still highlighted (percent of that wave's total, rounded up). */
function waveLastCap(total) {
  const pct = waveLastData().percent;
  return Math.max(1, Math.ceil((total * pct) / 100));
}

function waveLastInMode() {
  return mode === 'waves' || (mode === 'devtest' && MAPS.devtest && MAPS.devtest.waves);
}

/** Unspawned and living counts for one wave quota (current wave or a carried source wave). */
function waveLastStats(w, total, own) {
  let unspawned = 0,
    alive = 0;
  if (own) {
    unspawned = toSpawn;
    alive = waveOwnAlive();
  } else {
    for (const b of waveCarryBatches) if (b.w === w && b.total === total) unspawned += b.n;
    for (const e of ents)
      if (e.zombie && e.hp > 0 && e.waveCarry && e.waveCarryWave === w && e.waveCarryTotal === total) alive++;
  }
  return { unspawned, alive };
}

/** True once every enemy for this quota has spawned and only the last fraction remain. */
function waveLastGroupActive(w, total, own) {
  if (!waveLastInMode() || wphase !== 'fight' || !total) return false;
  const { unspawned, alive } = waveLastStats(w, total, own);
  if (unspawned > 0 || alive <= 0) return false;
  return alive <= waveLastCap(total);
}

function enemyWaveLastGroup(e) {
  if (!e.zombie || e.hp <= 0 || !waveLastInMode() || wphase !== 'fight') return null;
  if (e.waveCarry) return { w: e.waveCarryWave, total: e.waveCarryTotal, own: false };
  return { w: wave, total: waveTotal, own: true };
}

function enemyWaveLastMarked(e) {
  const g = enemyWaveLastGroup(e);
  return g ? waveLastGroupActive(g.w, g.total, g.own) : false;
}

function waveLastScreenMargin() {
  return typeof touchInUse === 'function' && touchInUse() ? 72 : 60;
}

/** Small edge arrow for an off-screen highlighted zombie; stays clear of HUD and touch controls. */
function drawWaveLastEdgeArrow(sx, sy) {
  const m = waveLastScreenMargin();
  if (sx > m && sx < VW - m && sy > m && sy < VH - m) return false;
  const cx = VW / 2,
    cy = VH / 2,
    a = Math.atan2(sy - cy, sx - cx);
  const cos = Math.abs(Math.cos(a)) || 1e-6,
    sin = Math.abs(Math.sin(a)) || 1e-6;
  let k = Math.min((VW / 2 - m) / cos, (VH / 2 - m) / sin);
  let px = cx + Math.cos(a) * k,
    py = cy + Math.sin(a) * k;
  const touchLift = typeof touchInUse === 'function' && touchInUse() ? 140 : 120;
  py = Math.min(py, VH - touchLift);
  if (typeof questHudBottom === 'number') py = Math.max(py, (px > VW - 362 ? questHudBottom : 0) + 12);
  const color = waveLastData().outline;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(a);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-5, -8);
  ctx.lineTo(-5, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return true;
}

function drawWaveLastOutline(e) {
  const s = toScreenZ(e.x, e.y, groundZ(e));
  const tall = (FoeArt.has(e.type) ? FoeArt.height(e.type) : 72) * ((e.b && e.b.big) || 1);
  const halfW = Math.max(14, 13 * ZS * (e.r || 0.35));
  const color = waveLastData().outline;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y - tall * 0.42, halfW, tall * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Drawn over scenery so the glow reads through trees, walls and fog. */
function drawWaveLastHighlights() {
  if (!waveLastInMode() || wphase !== 'fight' || state !== 'play' || !party?.length) return;
  const marked = ents.filter(enemyWaveLastMarked);
  if (!marked.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  for (const e of marked) {
    const s = toScreenZ(e.x, e.y, groundZ(e));
    if (!drawWaveLastEdgeArrow(s.x, s.y)) drawWaveLastOutline(e);
  }
  ctx.restore();
}
