// Manual musket reload for the member you control. AI companions keep the plain timer in m.reloads.
// m.loads[weapon id] exists while a musket is not cleanly loaded; no entry means loaded with a good charge.
// Two keys alternate through MUSKET_STEPS, a third dumps the charge. Tuning lives in data/defaults.json (musketLoad).
const ML = D.musketLoad;
const MUSKET_STEPS = [
  { id: 'cock', label: 'Cock', key: 'reloadA', time: ML.cockTime, gap: true },
  { id: 'pan', label: 'Prime pan', key: 'reloadB', time: ML.panTime, gap: true },
  { id: 'powder', label: 'Powder', key: 'reloadA', time: ML.barrelTime, gap: false },
  { id: 'ram', label: 'Ram ball', key: 'reloadB', time: ML.ramTime, gap: true },
  { id: 'full', label: 'Full cock', key: 'reloadA', time: ML.fullCockTime, gap: false },
];
const MUSKET_QUEUE = 0.25; // a press this late in a step that has no pause after it still counts for the next one
/**
 * step: next step to do (MUSKET_STEPS.length = loaded, but the charge is bad). act: what the hands are doing now.
 * charge: 'ok' | 'low' | 'high', set when the pan snaps shut. foul: why the charge has to be dumped, or ''.
 */
const newMusketLoad = () => ({ step: 0, act: '', t: 0, dur: 0, gap: 0, pan: 0, charge: 'ok', foul: '', queued: false });
/** The load state of the musket in o's hands, or null when it is loaded (or there is no musket in hand). */
const musketLoad = o => (o.loads && weapon(o).shape === 'musket' && o.loads[weaponId(o)]) || null;
/** Seconds the automatic (AI) reload takes, with attack speed and the Ranger's level 5 spike. */
const musketAutoReload = (m, w) =>
  (w.reload / attackSpeedOf(m)) * (spikeIs(m, 'ranger') ? SPK().musketReload || 0.6 : 1);
/** Better muskets, reload bonuses, and crouching shorten every timed step. The pan pour keeps its target time. */
const musketLoadScale = (m, w) =>
  (musketAutoReload(m, w) / ML.baseReload) * (m && m.crouch ? D.crouch.musketReload : 1);
/** Crouching widens the pan-pour sweet spot for a steadier measure. */
const musketPanTolerance = m => ML.panTolerance * (m && m.crouch ? D.crouch.panTolerance : 1);
/** Fastest possible manual reload of a musket item, for item labels. */
const musketLoadTime = w =>
  ML.panTime +
  ((ML.cockTime + ML.barrelTime + ML.ramTime + ML.fullCockTime + ML.transition * 3) * w.reload) / ML.baseReload;
/**
 * Opening Shot: a musket ball hits harder when the first enemy it meets is still unhurt. Only that first one: what
 * the ball goes on to pierce takes the plain damage.
 */
function openingShot(p, t) {
  if (p.kind !== 'bullet' || t.team !== 'enemy' || p.hits.size || t.hp < t.maxhp || t.openedBy) return false;
  // a test dummy never loses health, so remember it was shot
  if (t.dummy) t.openedBy = p.src;
  // above the damage number
  texts.push({ x: t.x, y: t.y, gz: t.z, z: 2.2, s: 'Opening shot', c: '#f0ede4', t: 0.9 });
  fxRing(t.x, t.y, 0.2, 1.2, 3.2, '#f0ede4', 0.35, t.z || 0);
  fxHitSparks(t.x, t.y, 24, Math.atan2(p.vy, p.vx), 26, t.z || 0);
  return true;
}
/** Hands are busy or wet: every reload step waits. */
const musketLoadPaused = m => m.stunT > 0 || bayonetMeleeActive(m) || !!m.bayonetAction || !!m.inWater;

function setMusketAct(m, ld, act, seconds) {
  ld.act = act;
  ld.t = ld.dur = seconds;
  ld.queued = false;
}
function beginMusketStep(m, ld) {
  const s = MUSKET_STEPS[ld.step];
  setMusketAct(m, ld, s.id, s.time * musketLoadScale(m, weapon(m)));
  if (s.id === 'pan') ld.pan = 0;
  m.sta = Math.max(0, m.sta - ML.stepStamina); // a token effort: never blocks a step or pauses regen
  sfx({ cock: 'musket_cock', pan: 'powder_pour', powder: 'powder_pour', ram: 'ramrod', full: 'musket_cock' }[s.id], m);
}
function finishMusketStep(m, ld) {
  const s = MUSKET_STEPS[ld.step];
  ld.act = '';
  ld.step++;
  if (s.gap) ld.gap = ML.transition * musketLoadScale(m, weapon(m));
  if (ld.step < MUSKET_STEPS.length) return;
  if (ld.charge === 'ok') delete m.loads[weaponId(m)];
  say(m, 'Loaded', '#f0ede4', 0.7);
}
/** Letting go of the pour key snaps the pan shut. You are told how the measure looks; it only matters when you fire. */
function snapMusketPan(m, ld) {
  const tol = musketPanTolerance(m);
  ld.charge = ld.pan < ML.panTime - tol ? 'low' : ld.pan > ML.panTime + tol ? 'high' : 'ok';
  sfx('musket_snap', m);
  finishMusketStep(m, ld);
  const text = { low: 'Too little powder', high: 'Too much powder', ok: 'Good measure' }[ld.charge];
  say(m, text, ld.charge === 'ok' ? '#f0ede4' : '#d98a80', 1.1);
}
/** Handle a reload or dump key press. Returns true when the key was used. */
function musketKey(k) {
  if (k !== KB.reloadA && k !== KB.reloadB && k !== KB.dumpCharge) return false;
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
  if (!holdingMusket(ctrl) || ctrl.hp <= 0) return false;
  const m = ctrl,
    ld = musketLoad(m);
  if (m.inWater && k !== KB.dumpCharge) {
    say(m, 'Too wet to reload in water', '#8fd6f5', 0.8);
    return true;
  }
  if (musketLoadPaused(m)) return true;
  if (!ld) {
    if (isMageMusketeer(m)) return runeKey(m, k); // the same keys inscribe runes on a loaded musket
    say(m, 'Already loaded', '#8c8578', 0.5);
    return true;
  }
  if (ld.act === 'dump' || ld.act === 'burst') return true;
  if (k === KB.dumpCharge) {
    if (!ld.step && !ld.act && !ld.foul) say(m, 'Nothing to dump', '#8c8578', 0.5);
    else {
      setMusketAct(m, ld, 'dump', ML.dumpTime);
      ld.gap = 0;
      sfx('powder_pour', m);
    }
    return true;
  }
  if (ld.foul) {
    say(m, 'Dump it first', '#d98a80', 0.7);
    return true;
  }
  const next = MUSKET_STEPS[ld.step];
  if (!next) {
    say(m, 'Already loaded', '#8c8578', 0.5);
    return true;
  }
  if (ld.act) {
    // Only a step that flows straight into the next one takes an early press
    const after = MUSKET_STEPS[ld.step + 1];
    if (ld.act !== 'pan' && !next.gap && ld.t <= MUSKET_QUEUE && after && k === KB[after.key]) ld.queued = true;
    return true;
  }
  if (ld.gap > 0) {
    if (k === KB[next.key]) ld.queued = true;
    return true;
  }
  if (k === KB[next.key]) beginMusketStep(m, ld);
  else if (!ld.step) say(m, keyName(KB[next.key]) + ' starts the reload', '#8c8578', 0.8);
  else {
    ld.foul = 'fumble';
    say(m, 'Fumbled the reload', '#d98a80', 1);
    sfx('ui_denied');
    partyQuip('musket_fumble', m);
  }
  return true;
}
/** The trigger is pulled. Returns true when a good shot goes off; otherwise plays what happens instead. */
function musketTrigger(m, wid) {
  const ld = m.loads[wid];
  if (!ld) return true;
  if (ld.act === 'burst') return false;
  if (ld.foul || ld.step < MUSKET_STEPS.length) {
    say(m, ld.foul ? 'Dump it first' : 'Not loaded', '#8c8578', 0.5);
    return false;
  }
  const pts = musketPoints(m),
    gz = m.z || 0;
  if (ld.charge === 'low') {
    ld.foul = 'misfire';
    m.clickAt = time;
    sfx('musket_snap', m);
    for (let i = 0; i < 7; i++)
      fxSpark(pts.lock.x, pts.lock.y, pts.lock.z, m.face + fxRand(-1.3, 1.3), fxRand(0.8, 2.4), fxRand(40, 90), {
        gz,
        bounces: 1,
        dur: fxRand(0.2, 0.4),
      });
    fxSmoke(pts.lock.x, pts.lock.y, pts.lock.z, m.face, 0.3, 30, { gz, sz: 5, dur: 0.7, alpha: 0.7 });
    say(m, 'Misfire: too little powder', '#d98a80', 1.3);
    partyQuip('musket_misfire', m);
    return false;
  }
  // Too much powder: it bursts at the breech. Looks bad and costs time, but hurts nobody and the musket survives.
  m.loads[wid] = newMusketLoad();
  setMusketAct(m, m.loads[wid], 'burst', ML.burstDelay);
  m.aimTime = null;
  m.firedAt = time;
  sfx('musket_shot', m);
  if (WT_SND.muffle) WT_SND.muffle();
  musketBurstFx(pts.lock, gz);
  m.kx -= Math.cos(m.face) * 6;
  m.ky -= Math.sin(m.face) * 6;
  say(m, 'Too much powder: it burst', '#d98a80', 1.4);
  partyQuip('musket_burst', m);
  return false;
}
function musketBurstFx(p, gz) {
  fxGlint(p.x, p.y, p.z, 46, '#ffe07a', gz, 0.18);
  fxAdd({ kind: 'concussion_ring', x: p.x, y: p.y, gz, r0: 0.2, r1: 1.7, t: 0.35, dur: 0.35 });
  for (let i = 0; i < 55; i++)
    fxSpark(p.x, p.y, p.z, fxRand(0, 6.28), fxRand(2, 8), fxRand(40, 200), { gz, dur: fxRand(0.4, 0.9) });
  for (let i = 0; i < 26; i++)
    fxSmoke(p.x, p.y, p.z, fxRand(0, 6.28), fxRand(1.5, 6), fxRand(15, 60), {
      gz,
      c: SOOT[i % SOOT.length],
      dur: fxRand(1.1, 2.1),
    });
}
/** A pinch of black powder falling from p. */
function musketGrains(p, gz, n, spread) {
  for (let i = 0; i < n; i++)
    fxSmoke(p.x, p.y, p.z + 5, fxRand(0, 6.28), spread, fxRand(-60, -20), {
      gz,
      sz: fxRand(1.2, 2.2),
      grow: 1,
      drag: 1,
      dur: fxRand(0.2, 0.4),
    });
}
/** Hand a musket over between the player's steps and the AI's timer when control changes. */
function syncMusketLoads(m) {
  const N = MUSKET_STEPS.length;
  if (m.ai) {
    for (const id in m.loads) {
      const ld = m.loads[id];
      // A bad or fouled charge has to be redone from the start
      const left = ld.foul || ld.charge !== 'ok' ? 1 : 1 - ld.step / N;
      if (IT[id] && left > 0) m.reloads[id] = musketAutoReload(m, IT[id]) * left;
      delete m.loads[id];
    }
    return;
  }
  for (const id in m.reloads) {
    if (!IT[id] || IT[id].shape !== 'musket') continue;
    if (m.reloads[id] > 0) {
      const ld = (m.loads[id] = newMusketLoad());
      ld.step = clamp(Math.floor((1 - m.reloads[id] / musketAutoReload(m, IT[id])) * N + 1e-6), 0, N - 1);
    }
    delete m.reloads[id];
  }
}
function updateMusketLoad(m, dt) {
  syncMusketLoads(m);
  const musket = holdingMusket(m);
  if (!musket) {
    // Putting the musket away mid-pour spills the powder; every other step waits until it is back in hand
    for (const id in m.loads) {
      const ld = m.loads[id];
      if (ld.act !== 'pan') continue;
      ld.act = '';
      ld.foul = 'fumble';
    }
    return;
  }
  const ld = musketLoad(m);
  if (ld) tickMusketLoad(m, ld, dt);
  poseMusketLoad(m, musketLoad(m), dt);
}
function tickMusketLoad(m, ld, dt) {
  const paused = musketLoadPaused(m);
  if (ld.act === 'pan') {
    if (paused || !keys[KB.reloadB]) snapMusketPan(m, ld);
    else {
      const beat = Math.floor(ld.pan / 0.07);
      ld.pan += dt;
      if (Math.floor(ld.pan / 0.07) !== beat) musketGrains(musketPoints(m).lock, m.z || 0, 2, 0.15);
    }
    return;
  }
  if (paused) return;
  if (ld.act) {
    const beat = Math.floor(ld.t / 0.07);
    ld.t -= dt;
    if (Math.floor(ld.t / 0.07) !== beat && (ld.act === 'powder' || ld.act === 'dump'))
      musketGrains(musketPoints(m).muzzle, m.z || 0, ld.act === 'dump' ? 5 : 2, 0.3);
    if (ld.t > 1e-9) return;
    if (ld.act === 'dump' || ld.act === 'burst') {
      if (ld.act === 'dump') say(m, 'Emptied', '#f0ede4', 0.6);
      m.loads[weaponId(m)] = newMusketLoad();
      return;
    }
    const queued = ld.queued;
    finishMusketStep(m, ld);
    ld.queued = queued;
  } else if (ld.gap > 0) ld.gap = ld.gap - dt > 1e-9 ? ld.gap - dt : 0;
  if (ld.queued && !ld.act && !ld.gap && MUSKET_STEPS[ld.step]) {
    ld.queued = false;
    // An early pour only starts if the key is still down
    if (MUSKET_STEPS[ld.step].id !== 'pan' || keys[KB.reloadB]) beginMusketStep(m, ld);
  }
}
// How the musket is held for each step (same fields as musketPose in js/13-anim.js)
const MUSKET_LOAD_POSES = {
  cock: { a: 0.3, z: 4, handZ: MUSKET_Z - 2 },
  pan: { a: 0.34, z: 3, handZ: MUSKET_Z - 1 },
  powder: { a: 0.2, z: 62, handZ: MUSKET_Z - 12 },
  ram: { a: 0.2, z: 62, handZ: MUSKET_Z - 12 },
  full: { a: 0.3, z: 4, handZ: MUSKET_Z - 2 },
  dump: { a: 0.3, z: -44, handZ: MUSKET_Z + 6 },
  burst: { a: 0.2, z: 26, handZ: MUSKET_Z },
  rune: { a: 0.12, z: 22, handZ: MUSKET_Z + 4 }, // held up before the face while a circle is drawn
};
/** Ease m.loadPose toward the pose of the current step (or the one coming up). w is how much it overrides the carry. */
function poseMusketLoad(m, ld, dt) {
  const p = (m.loadPose ||= { w: 0, a: 0, z: 0, handZ: MUSKET_Z });
  const next = ld && !ld.foul && ld.step > 0 && MUSKET_STEPS[ld.step];
  let id = ld ? ld.act || (next && next.id) : runesOf(m)?.act ? 'rune' : '';
  if (m.bayonetAction || bayonetMeleeActive(m) || (m.aimTime !== null && !ld?.act)) id = '';
  const k = 1 - Math.exp(-dt * 14);
  p.w += ((id ? 1 : 0) - p.w) * k;
  if (!id) return;
  const to = MUSKET_LOAD_POSES[id];
  if (p.w < 0.2) Object.assign(p, to);
  p.a += (to.a - p.a) * k;
  p.z += (to.z - p.z) * k;
  p.handZ += (to.handZ - p.handZ) * k;
}
/** Hammer for drawing: 1 = down, 0.5 = half cock, 0 = full cock. */
function musketHammer(o) {
  if (time - Math.max(o.firedAt ?? -9, o.clickAt ?? -9) < 0.35) return 1;
  const ld = musketLoad(o);
  if (!ld) return 0;
  return ld.foul === 'misfire' || !ld.step ? 1 : ld.step < MUSKET_STEPS.length ? 0.5 : 0;
}
/** Ramrod for drawing: 0 = in its slot, else 0..1 through the ramming. */
function musketRod(o) {
  const ld = musketLoad(o);
  return ld && ld.act === 'ram' ? clamp(1 - ld.t / ld.dur, 0.001, 1) : 0;
}
/** Short state for the hotbar. */
function musketLoadLabel(m, id) {
  const ld = m.loads[id];
  if (!ld) return '';
  if (ld.act === 'burst') return ' · burst';
  if (ld.foul) return ' · dump';
  return ld.step >= MUSKET_STEPS.length ? '' : ld.step ? ' · ' + ld.step + '/' + MUSKET_STEPS.length : ' · empty';
}
/** What the player should know about the reload right now, or nothing. */
function musketLoadNote(ld) {
  const dump = keyName(KB.dumpCharge);
  if (ctrl.inWater) return 'Wading: musket disabled in water';
  if (ld.act === 'burst') return 'Burst! Shaking it off';
  if (ld.act === 'dump') return 'Dumping powder and ball';
  if (ld.foul === 'misfire') return 'Misfire: press ' + dump + ' to dump it';
  if (ld.foul) return 'Fumbled: press ' + dump + ' to dump it';
  if (ld.charge !== 'ok' && !ld.act)
    return (ld.charge === 'low' ? 'Too little powder' : 'Too much powder') + ': press ' + dump + ' to dump it';
  if (ld.act === 'pan') return 'Let go in the green';
  if (ld.step === 1 && !ld.act) return touchOn ? 'Hold the button to pour' : 'Hold ' + keyName(KB.reloadB) + ' to pour';
  return '';
}
/** Reload strip under the character: five steps with their keys, a pour gauge, and what to do when it went wrong. */
function drawMusketLoadHud() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || buildOn || invOpen || skillsOpen || memOpen) return;
  const ld = musketLoad(ctrl);
  if (!ld || !holdingMusket(ctrl) || isMageMusketeer(ctrl)) return; // theirs is drawRuneHud
  const at = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0),
    w = touchOn ? 72 : 74, // on a phone one button does every step: only the names
    h = touchOn ? 26 : 38,
    pad = 4,
    full = MUSKET_STEPS.length * (w + pad) - pad,
    x0 = stripLeft(at.x, full),
    y = Math.round(clamp(at.y + 58, 8, VH - 200));
  const red = '#b0544c',
    bad = !!ld.foul || ld.act === 'burst';
  ctx.save();
  ctx.textAlign = 'center';
  MUSKET_STEPS.forEach((s, i) => {
    const x = x0 + i * (w + pad),
      now = i === ld.step && !bad && ld.act !== 'dump',
      done = i < ld.step;
    const o = { cur: now && !ld.gap, locked: bad || (!now && !done), accent: bad ? red : done ? UI.paper : '' };
    drawUiTile(x, y, w, h, o);
    if (now && ld.act && ld.act !== 'pan') {
      ctx.fillStyle = '#5a5a5e';
      ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(1 - ld.t / ld.dur, 0, 1), h - 4);
    }
    ctx.fillStyle = uiTileInk(o);
    ctx.font = uiText(14, true);
    if (!touchOn) ctx.fillText(keyName(KB[s.key]), x + w / 2, y + 16, w - 10);
    ctx.font = uiText(11);
    ctx.fillText(s.label, x + w / 2, y + (touchOn ? 17 : 31), w - 10);
  });
  if (ld.act === 'pan') {
    const max = ML.panTime * 1.6,
      gy = y + h + 6,
      gx = v => x0 + (full * clamp(v, 0, max)) / max;
    drawSlate(x0, gy, full, 18);
    const tol = musketPanTolerance(ctrl);
    ctx.fillStyle = '#879a5a';
    ctx.fillRect(gx(ML.panTime - tol), gy + 1, gx(2 * tol) - x0, 16);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(x0 + 2, gy + 6, Math.max(0, gx(ld.pan) - x0 - 2), 6);
    ctx.fillRect(gx(ld.pan) - 1, gy + 1, 3, 16);
  }
  const note = musketLoadNote(ld);
  if (note)
    drawUiTag(x0 + full / 2, y + h + (ld.act === 'pan' ? 38 : 16), note, {
      accent: ctrl.inWater || bad || ld.charge !== 'ok' ? red : '',
    });
  ctx.restore();
}
