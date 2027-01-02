// Zombie Waves: highlight the last few enemies in each wave group (own wave or carry leftovers).

const waveLastData = () => WV.lastFew || { percent: 10, outline: '#ff3838' };

let waveLastBuf = null,
  waveLastBufCtx = null;

function waveLastBufFor(w, h) {
  w = Math.max(8, Math.ceil(w));
  h = Math.max(8, Math.ceil(h));
  if (!waveLastBuf || waveLastBuf.width < w || waveLastBuf.height < h) {
    waveLastBuf = document.createElement('canvas');
    waveLastBuf.width = w;
    waveLastBuf.height = h;
    waveLastBufCtx = waveLastBuf.getContext('2d');
  }
  return { c: waveLastBuf, g: waveLastBufCtx, w, h };
}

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

function waveLastColor() {
  return waveLastData().outline || '#ff3838';
}

function waveLastPrepareCtx(c) {
  c.shadowBlur = 0;
  c.shadowColor = 'transparent';
  c.globalCompositeOperation = 'source-over';
  c.lineWidth = 1;
}

/** Draw `drawBody` at screen feet `sx, sy`, tint to red on a buffer, stamp on the world (never source-in on the scene). */
function waveLastSilhouetteAt(sx, sy, padW, padH, drawBody) {
  const w = Math.ceil(padW * 2 + 10);
  const h = Math.ceil(padH * 2 + 10);
  const { c, g } = waveLastBufFor(w, h);
  const cx = padW + 5;
  const cy = padH + 5;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  waveLastPrepareCtx(g);
  const was = ctx;
  ctx = g;
  g.translate(cx - sx, cy - sy);
  if (drawBody()) {
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = waveLastColor();
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    ctx = was;
    was.save();
    waveLastPrepareCtx(was);
    was.globalAlpha = 0.94;
    was.drawImage(c, sx - cx, sy - cy);
    was.restore();
    return true;
  }
  ctx = was;
  return false;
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
  const color = waveLastColor();
  ctx.save();
  waveLastPrepareCtx(ctx);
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

/** Red flat silhouette at the zombie's feet — buffered tint, no scene-wide composite. */
function drawWaveLastSilhouette(e) {
  const zLift = (e.z || 0) * Z_PX + (e.lift || 0) * ZS;
  const sunk = e.sink > 0 ? sinkPx(e, 22 * ZS) : 0;
  const tall = FoeArt.has(e.type) ? FoeArt.height(e.type) : 72 * ((e.b && e.b.big) || 1);
  const halfW = Math.max(16, 14 * ZS * (e.r || 0.35));
  const padH = tall * 0.55;
  const s = toScreenZ(e.x, e.y, groundZ(e));
  const footY = s.y - padH * 0.15;
  return waveLastSilhouetteAt(s.x, footY, halfW, padH, () => {
    ctx.save();
    waveLastPrepareCtx(ctx);
    if (zLift) ctx.translate(0, -zLift);
    let clipped = false;
    if (sunk) {
      ctx.translate(0, sunk);
      waterY = toScreen(e.x, e.y).y - sunk;
      clipToWater(e, 22 * ZS);
      clipped = true;
    }
    let drew = false;
    if (AN['enemy.zombie.walk'] && AN['enemy.zombie.walk'].sheet && entSprite(e)) drew = true;
    else if (FoeArt.has(e.type)) drew = FoeArt.draw(e);
    else {
      const r = e.r * 0.8,
        sunkPx = sunk ? Math.round(sinkPx(e, 22 * ZS) / 2) * 2 : 0,
        h = 22 * ZS - sunkPx,
        c = e.b.color,
        oct = ((Math.round(e.face / (Math.PI / 4)) % 8) + 8) % 8,
        fa = (oct * Math.PI) / 4;
      stamp(
        bake('z' + c + r + oct + (sunkPx && '~' + sunkPx), 80, 90, 40, 70, () => {
          prismAt(-r, -r, r, r, 0, h, shade(c, 1.15), shade(c, 0.55), shade(c, 0.8));
          const hx = Math.cos(fa) * 0.08,
            hy = Math.sin(fa) * 0.08;
          prismAt(
            hx - r * 0.6,
            hy - r * 0.6,
            hx + r * 0.6,
            hy + r * 0.6,
            h,
            7 * ZS,
            shade(c, 1.3),
            shade(c, 0.6),
            shade(c, 0.9)
          );
        }),
        e.x,
        e.y
      );
      drew = true;
    }
    if (clipped) {
      unclipWater();
      waterY = null;
    }
    ctx.restore();
    return drew;
  });
}

/** After drawWaveLastHighlights: canvas state must be default (smoke / regression guard). */
function waveLastCanvasState() {
  const snap = c =>
    c
      ? {
          gco: c.globalCompositeOperation,
          alpha: c.globalAlpha,
          blur: c.shadowBlur,
        }
      : null;
  return {
    world: snap(worldCtx),
    ui: snap(uiCtx),
    active: ctx === worldCtx ? 'world' : ctx === uiCtx ? 'ui' : 'other',
  };
}

/** Drawn over scenery and night tint so markers read through trees, walls and fog. */
function drawWaveLastHighlights() {
  if (!waveLastInMode() || wphase !== 'fight' || state !== 'play' || !party?.length) return;
  const marked = ents.filter(enemyWaveLastMarked);
  if (!marked.length) return;
  ctx.save();
  waveLastPrepareCtx(ctx);
  for (const e of marked) {
    const s = toScreenZ(e.x, e.y, groundZ(e));
    if (!drawWaveLastEdgeArrow(s.x, s.y)) drawWaveLastSilhouette(e);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;
  ctx.restore();
}
