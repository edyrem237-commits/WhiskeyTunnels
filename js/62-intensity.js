// High-intensity combat: shootable bomber kegs, horde surges, breach alarms, ripostes, armored back-expose,
// aggression meter, and drag-while-revive. Numbers: `combatIntensity` and `waves.surge` in data/defaults.json.

const CI = () => /** @type {any} */ (D).combatIntensity || {};
const WV_SURGE = () => WV.surge || {};

const WAVE_EDGE_LABEL = ['WEST EDGE', 'EAST EDGE', 'SOUTH EDGE', 'NORTH EDGE'];
let lastSpawnEdge = -1; // which edge (or lane, on a map with lanes) the last zombie came from
let waveLane = -1; // the lane most of this round comes down

/** @type {{ left: number, edge: number, t: number, bed: number, label: string } | null} */
let waveSurge = null;
/** @type {number[]} surge shares left to trigger this wave (0..1 thresholds) */
let surgePlan = [];
/** @type {{ x: number, y: number, z: number, t: number }[]} */
let waveBreaches = [];

function resetIntensity() {
  waveSurge = null;
  surgePlan = [];
  waveBreaches = [];
  lastSpawnEdge = -1;
  waveLane = -1;
}

/** Each round leans on one lane, never the same one twice running, so the party has to keep moving. */
function pickWaveLane(n) {
  if (waveLane < 0 || waveLane >= n || rnd() >= WV.laneShare) return ri(0, n - 1);
  return waveLane;
}

function intensityOnBeginWave() {
  const lanes = waveLanes().length;
  if (lanes) waveLane = waveLane < 0 ? ri(0, lanes - 1) : (waveLane + ri(1, lanes - 1)) % lanes;
  surgePlan = [];
  const S = WV_SURGE();
  if (waveScale(wave) < (S.fromWave || 4)) return;
  const n = waveScale(wave) >= (S.twiceFromWave || 10) ? 2 : 1;
  for (let i = 0; i < n; i++) surgePlan.push(0.28 + rnd() * 0.38 + i * 0.12);
  surgePlan.sort((a, b) => a - b);
}

function intensityRangedDetonate(t, src, o) {
  if (mode !== 'waves' || t.dummy) return false;
  if (t.type !== 'zombie_bomber' || t.hp <= 0 || t.kegBlown) return false;
  if (o.kegDetonated) return false;
  const by = o.by || (src && (src.team === 'party' && src.c ? src : src.src));
  if (!by || by.team !== 'party') return false;
  if (!intensityRangedSrc(src, o)) return false;
  detonateBomberKeg(t, by);
  waveKill(t);
  gainXp(enemyXp(t), t.lastBy);
  if (typeof tickWaveLedger === 'function') tickWaveLedger();
  return true;
}

function intensityRangedSrc(src, o) {
  if (o.proj === 'arrow' || o.proj === 'bullet' || o.proj === 'fire') return true;
  if (src && (src.vx || src.vy) && src.kind) {
    const k = src.kind;
    return k === 'arrow' || k === 'bullet' || k === 'fire';
  }
  if (src && src.spell === 'fireball') return true;
  return false;
}

function detonateBomberKeg(e, by) {
  if (e.kegBlown) return;
  const plant = e.st === 'wind' ? e.bombGoal || e.tf : null;
  const x = plant ? plant.x : e.x,
    y = plant ? plant.y : e.y,
    z = e.z || 0;
  e.kegBlown = true;
  e.st = 'chase';
  e.t = 0;
  e.anim = null;
  if (by) e.lastBy = by;
  waveBlast(x, y, z, e, by);
  if (typeof powderTrailRaceBack === 'function') powderTrailRaceBack(e, by);
  if (e.hp > 0) {
    e.hp = 0;
    startDeath(e, 'blast', e.face + Math.PI);
  }
  if (isMember(by)) {
    refundSwing(by);
    onPartyKill(by);
  }
}

/** Planting fuse flash vs walking keg spark (drawing hooks read bomberFuseFlash). */
function bomberFuseFlash(e) {
  if (e.type !== 'zombie_bomber') return false;
  if (e.st === 'wind' && (e.tf || e.bombGoal)) return (e.t * (WV.bomber.plantFuseHz || 4)) % 1 < 0.45;
  return false;
}

function bomberKegSpark(e) {
  if (e.type !== 'zombie_bomber' || e.st === 'wind') return false;
  return (time * (WV.bomber.kegSparkHz || 9)) % 1 < 0.22;
}

function waveKindSurge() {
  const bias = WV_SURGE().specialBias || 2.6;
  // a surge brings more bombers and armor, but runners keep their even spacing
  if (waveScale(wave) >= WV.runner.from && runnerTurn(waveRamp(wave, WV.runner.share))) return 'zombie_runner';
  let r = rnd();
  for (const [type, k] of WAVE_KINDS) {
    if (type === 'zombie_runner' || waveScale(wave) < WV[k].from) continue;
    r -= waveRamp(wave, WV[k].share) * bias;
    if (r < 0) return type;
  }
  return 'zombie';
}

function tryStartSurge() {
  if (waveSurge || !surgePlan.length || wphase !== 'fight' || toSpawn <= 0) return;
  const spawned = waveTotal > 0 ? (waveTotal - toSpawn) / waveTotal : 0;
  if (spawned < surgePlan[0]) return;
  surgePlan.shift();
  const S = WV_SURGE();
  const share = (S.shareMin || 0.15) + rnd() * ((S.shareMax || 0.25) - (S.shareMin || 0.15));
  let left = Math.min(toSpawn, Math.max(1, Math.floor(waveTotal * share)));
  toSpawn -= left;
  const lanes = waveLanes(),
    edge = lanes.length ? ri(0, lanes.length - 1) : zSpawns.length ? -1 : ri(0, 3);
  waveSurge = {
    left,
    edge,
    t: S.seconds || 6,
    bed: S.bedMul || 1.4,
    label: lanes.length ? lanes[edge].name : edge >= 0 ? WAVE_EDGE_LABEL[edge] : 'HORDE SURGE',
  };
  spawnAcc = 0;
  sfx('wave_start', ctrl, { pitch: 0.72, vol: 0.55, priority: 8 });
}

function tickHordeSurge(dt) {
  if (!waveSurge) {
    tryStartSurge();
    return 1;
  }
  const S = waveSurge;
  S.t -= dt;
  const rate = S.left / Math.max(0.35, S.t + dt);
  let spawned = 0;
  while (S.left > 0 && ents.length < waveMaxAlive() && spawned < Math.ceil(rate * dt * 3)) {
    if (!spawnZombieEdge(S.edge >= 0 ? S.edge : null, true)) break;
    S.left--;
    spawned++;
  }
  if (S.left <= 0 || S.t <= 0) waveSurge = null;
  return waveSurge ? S.bed : 1;
}

function drawSurgeBanner() {
  if (!waveSurge || state !== 'play') return;
  const lane = waveLanes()[waveSurge.edge];
  if (lane) {
    const [x, y] = lane.spots[lane.spots.length >> 1];
    return drawEdgePointer(x, y, 'THE PUSH · ' + waveSurge.label);
  }
  drawEdgePointer(
    ctrl ? ctrl.x + (waveSurge.edge === 1 ? 40 : waveSurge.edge === 0 ? -40 : 0) : MW / 2,
    ctrl ? ctrl.y + (waveSurge.edge === 3 ? 40 : waveSurge.edge === 2 ? -40 : 0) : MH / 2,
    'THE PUSH · ' + waveSurge.label
  );
}

function markFortBreachRepair(x, y, z) {
  const t = CI().breachMarkerSeconds || 8;
  for (const f of forts) {
    if (!f.built || f.kind === 'barrier') continue;
    if (Math.hypot(f.x - x, f.y - y) < 2.2) f.breachT = time + t;
  }
}

function noteWaveBreach(x, y, z) {
  const t = CI().breachMarkerSeconds || 8;
  markFortBreachRepair(x, y, z);
  waveBreaches.push({ x, y, z: z || 0, t });
  sfx('fort_break', { x, y });
}

function tickWaveBreaches(dt) {
  for (let i = waveBreaches.length - 1; i >= 0; i--) waveBreaches[i].t -= dt;
  waveBreaches = waveBreaches.filter(b => b.t > 0);
}

function drawWaveBreaches() {
  for (const b of waveBreaches) {
    const s = toScreenZ(b.x, b.y, b.z),
      pulse = 0.55 + 0.45 * Math.sin(time * 6);
    ctx.save();
    ctx.strokeStyle = 'rgba(228,75,75,' + (0.35 * pulse * clamp(b.t / 2, 0, 1)).toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 8 * ZS, (14 + pulse * 6) * ZS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    if (b.t > 2 && ctrl && Math.hypot(ctrl.x - b.x, ctrl.y - b.y) < 12) label(b.x, b.y, 38 * ZS, 'BREACH', '#e14b4b');
  }
}

function breachDangerNear(f, tiles) {
  const r = CI().breachRepairDanger || 4;
  return ents.some(e => e.hp > 0 && e.zombie && Math.hypot(e.x - f.x, e.y - f.y) < r);
}

function fortBreachScore(f) {
  if (!(f.breachT > time)) return 0;
  return (f.breachT - time) * 2;
}

function markRiposte(def, att) {
  if (def.team !== 'party' || att.team !== 'enemy' || def.hp <= 0) return;
  const W = CI().riposteWindow ?? 0.55;
  def.riposteT = W;
  def.riposteId = att;
}

function riposteActive(m, foe) {
  return !!(m.riposteT > 0 && m.riposteId && foe && foe === m.riposteId && foe.hp > 0 && foe.stunT > 0);
}

function consumeRiposte(m) {
  m.riposteT = 0;
  m.riposteId = null;
}

function tickRiposteWindows(dt) {
  for (const m of party) {
    if (!(m.riposteT > 0)) continue;
    m.riposteT = Math.max(0, m.riposteT - dt);
    if (m.riposteT <= 0) m.riposteId = null;
  }
}

function drawRiposteWindowCue() {
  if (!ctrl || ctrl.ai || !knightRiposteOpen(ctrl)) return;
  const pulse = 0.7 + 0.3 * Math.sin(time * 7);
  drawUiTag(VW / 2, VH * (touchOn ? 0.62 : 0.68), 'RIPOSTE WINDOW', {
    accent: '#7fe3ff',
    color: UI.paper,
    h: 24,
    font: uiDisplay(13),
  });
  ctx.save();
  ctx.globalAlpha = 0.35 * pulse;
  ctx.strokeStyle = '#7fe3ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(VW / 2, VH * (touchOn ? 0.62 : 0.68) - 28, 18 + pulse * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function exposeArmoredBack(e, toward) {
  if (e.type !== 'zombie_armored' || e.hp <= 0 || !toward) return;
  const a = Math.atan2(toward.y - e.y, toward.x - e.x);
  e.face = a + Math.PI;
  e.backExposeT = Math.max(e.backExposeT || 0, CI().backExposeSeconds ?? 1);
  e.stunT = Math.max(e.stunT || 0, 0.15);
}

function tickArmoredExpose(e, dt) {
  if (e.backExposeT > 0) e.backExposeT = Math.max(0, e.backExposeT - dt);
}

function intensityMoveMul(m) {
  let k = 1;
  if (m.aggrBurstT > 0) k *= CI().burstSpeed || 1.1;
  const d = ctrl && nearDowned(ctrl);
  if (m === ctrl && d && reviving(m, d)) k *= CI().dragReviveSpeed ?? 0.38;
  return k;
}

function gainAggression(m, finisher) {
  if (!m || m.team !== 'party' || m.hp <= 0) return;
  const C = CI();
  const add = finisher ? C.finisherGain || 0.22 : C.killGain || 0.12;
  m.aggr = clamp((m.aggr || 0) + add, 0, 1);
  if (m.aggr >= 1 && !(m.aggrBurstT > 0)) triggerAggressionBurst(m);
}

function triggerAggressionBurst(m) {
  m.aggr = 0;
  m.aggrBurstT = CI().burstSeconds || 2.4;
  m.sta = Math.min(maxSta(m), m.sta + maxSta(m) * (CI().burstSta || 0.18));
  if (m === ctrl) say(m, 'Aggression', '#e3c26a', 0.55);
}

function tickAggression(m, dt) {
  if (!m || m.team !== 'party') return;
  if (m.aggrBurstT > 0) m.aggrBurstT = Math.max(0, m.aggrBurstT - dt);
  if (!(m.aggr > 0)) return;
  let near = false;
  for (const e of ents) {
    if (e.hp <= 0 || !e.zombie) continue;
    for (const p of party) {
      if (p.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < (CI().combatRange || 14)) near = true;
    }
  }
  if (!near) m.aggr = Math.max(0, m.aggr - (CI().decay || 0.38) * dt);
}

function drawAggressionMeter() {
  if (!ctrl || ctrl.hp <= 0 || ctrl.ai) return;
  const v = ctrl.aggr || 0,
    burst = ctrl.aggrBurstT > 0;
  if (v < 0.04 && !burst) return;
  const w = 96,
    h = 6,
    x = VW - w - 16,
    y = VH - (VW < 990 ? 228 : 132);
  drawSlate(x - 2, y - 2, w + 4, h + 4, burst ? '#c9a24a' : UI.edge);
  ctx.fillStyle = burst ? '#e3c26a' : '#b83a3a';
  ctx.fillRect(x, y, (w * (burst ? 1 : v)) | 0, h);
}

function syncDownedDrag() {
  for (const d of downed) {
    const by = ctrl && reviving(ctrl, d) ? ctrl : party.find(r => reviving(r, d));
    if (!by) continue;
    const reach = DOWN.reach * 0.88,
      dx = d.m.x - by.x,
      dy = d.m.y - by.y,
      dd = Math.hypot(dx, dy);
    if (dd > reach) {
      d.m.x = by.x + (dx / dd) * reach;
      d.m.y = by.y + (dy / dd) * reach;
    }
    d.m.face = by.face;
    d.m.z = by.z || 0;
  }
}

function intensitySnapExtra() {
  return {
    br: waveBreaches.map(b => [b.x, b.y, b.t]),
    pt: typeof powderTrailSnap === 'function' ? powderTrailSnap() : null,
    sg: waveSurge ? [waveSurge.left, waveSurge.edge, waveSurge.t] : null,
    dn: downed.map(d => [d.m.cid, d.m.subclass || '', d.m.x, d.m.y, d.m.z || 0, d.p]),
    ag: party.map(m => [m.aggr || 0, m.aggrBurstT || 0]),
    rp: party.map(m => [m.riposteT || 0, m.riposteId && ents.includes(m.riposteId) ? ents.indexOf(m.riposteId) : -1]),
  };
}

function applyIntensitySnap(x) {
  if (!x) return;
  if (x.br) waveBreaches = x.br.map(r => ({ x: r[0], y: r[1], z: 0, t: r[2] }));
  if (typeof applyPowderTrailSnap === 'function') applyPowderTrailSnap(x.pt);
  if (x.sg && x.sg.length)
    waveSurge = { left: x.sg[0], edge: x.sg[1], t: x.sg[2], bed: WV_SURGE().bedMul || 1.4, label: 'SURGE' };
  else if (x.sg === null) waveSurge = null;
  if (x.dn && downed.length) {
    for (const row of x.dn) {
      const d = downed.find(dd => dd.m.cid === row[0] && (dd.m.subclass || '') === row[1]);
      if (d) {
        d.m.x = row[2];
        d.m.y = row[3];
        d.m.z = row[4];
        d.p = row[5];
      }
    }
  }
  if (x.ag && party)
    for (let i = 0; i < x.ag.length && i < party.length; i++) {
      party[i].aggr = x.ag[i][0];
      party[i].aggrBurstT = x.ag[i][1];
    }
  if (x.rp && party && MP && MP.role === 'guest')
    for (let i = 0; i < x.rp.length && i < party.length; i++) {
      party[i].riposteT = x.rp[i][0];
      const idx = x.rp[i][1];
      party[i].riposteId = idx >= 0 && ents[idx] ? ents[idx] : null;
    }
}

function tickIntensity(dt) {
  tickWaveBreaches(dt);
  if (!MP || MP.role !== 'guest') tickRiposteWindows(dt);
  for (const m of party) tickAggression(m, dt);
  for (const e of ents) tickArmoredExpose(e, dt);
  syncDownedDrag();
  if (typeof tickPowderTrail === 'function') tickPowderTrail(dt);
}
