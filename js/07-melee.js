// Choreographed melee styles (data: sword.styles in data/defaults.json). A weapon whose shape a style lists fights
// as a combo: each swing is the next step of the string, carries the body forward, and leans toward the enemy
// under the cursor. Bayonets keep their own thrust.

/** The style that fights with this weapon (the unarmed one for bare hands), or null. */
function meleeStyle(w) {
  const shape = w.shape || 'fist',
    fits = s => s.shapes.includes(shape) && (s.twoHanded === undefined || s.twoHanded === !!w.twoHanded);
  return Object.values(SW.styles || {}).find(fits) || null;
}
/** True while a swing is holding its wind-up for the button. */
const meleeHeld = a => !!(a && a.hold && a.t >= a.wind);
/** True while a combo step is moving the body by itself, so walking is ignored. A held wind-up can still walk. */
const meleeRooted = m => !!(m.atk && m.atk.move && !meleeHeld(m.atk) && m.atk.t < m.atk.wind + m.atk.strike);

/** The enemy the aim assist takes: under the cursor for you, the one they are facing for a companion. */
function assistTarget(m, A) {
  const fits = e =>
    e.hp > 0 &&
    e.team !== 'party' &&
    dist(e, m) - e.r <= A.range &&
    Math.abs((e.z || 0) - (m.z || 0)) <= A.height &&
    los(m.x, m.y, e.x, e.y);
  if (m !== ctrl || m.ai) {
    let best = null;
    for (const e of ents)
      if (fits(e) && Math.abs(angDiff(Math.atan2(e.y - m.y, e.x - m.x), m.face)) < 0.9)
        if (!best || dist(e, m) < dist(best, m)) best = e;
    return best;
  }
  // under the cursor means on the drawn body, or on the ground at its feet
  const ground = cursorWorld();
  let best = null,
    bd = Infinity;
  for (const e of ents) {
    if (!fits(e) || !vis[Math.floor(e.y) * MW + Math.floor(e.x)]) continue;
    const p = toScreenZ(e.x, e.y, e.z),
      half = Math.max(A.cursorPx, e.r * HW),
      dx = mouse.sx - p.x,
      dy = mouse.sy - p.y;
    const onBody = Math.abs(dx) <= half && dy <= 14 && dy >= -half * 3.2;
    if (!onBody && Math.hypot(e.x - ground.x, e.y - ground.y) > e.r + 0.35) continue;
    const d = Math.hypot(dx, dy + half);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

const knightRiposteKit = () => CI().knightRiposte || null;
const isKnightMember = m => !!(m && m.team === 'party' && (m.cid === 'knight' || m.subclass === 'knight'));

function knightRiposteStep(K) {
  return Object.assign(
    {
      dir: 'thrust',
      forward: 0.48,
      side: 0,
      wind: 0.52,
      strike: 1.15,
      recover: 0.4,
      damage: 1,
      reach: 1.12,
      arc: 0.52,
      knockback: 4.2,
      land: 0.3,
      hitStop: 0.07,
      pose: [],
      crouch: 0.26,
    },
    K
  );
}

function dressKnightRiposteAtk(m, a, K) {
  const blade = SW.styles && SW.styles.blade;
  if (!blade) return false;
  const S = knightRiposteStep(K);
  a.dir = S.dir;
  a.pose = S.pose;
  a.fig = S;
  a.arc = S.arc;
  a.smear = K.smear || blade.smear;
  a.finisher = false;
  a.knightRip = K;
  a.comboStep = { A: blade.assist, S, foot: 1 };
  return true;
}

/** Knight-only riposte: both hands on the hilt, thrust counter from combatIntensity.knightRiposte. */
function applyKnightRiposteSwing(m, a) {
  if (!a.riposte || !isKnightMember(m)) return false;
  if (typeof knightHasRiposteUpgrade === 'function' && !knightHasRiposteUpgrade(m)) return false;
  const K = knightRiposteKit();
  const w = IT[a.wid || weaponId(m)] || UN;
  if (!K || (w.shape || 'fist') !== 'sword') return false;
  m.combo = null;
  const S = knightRiposteStep(K);
  if (!dressKnightRiposteAtk(m, a, K)) return false;
  a.wind *= S.wind;
  a.strike *= S.strike;
  a.rec *= S.recover;
  a.dmg *= S.damage * (K.damageMul || 1.5);
  a.reach *= S.reach;
  a.kb = S.knockback * (K.knockbackMul || 1);
  aimSwing(m, a);
  return true;
}

/** Host snap flags for guest riposte cosmetics: 1 = riposte, 2 = knight riposte anim. */
function mpRiposteAtkFlags(a) {
  if (!a) return 0;
  return (a.riposte ? 1 : 0) | (a.knightRip ? 2 : 0);
}

function mpApplyRiposteAtkFlags(m, a, flags) {
  if (!flags) return;
  a.riposte = !!(flags & 1);
  if (flags & 2) {
    const K = knightRiposteKit();
    if (K) dressKnightRiposteAtk(m, a, K);
  }
}

function knightRiposteOpen(m) {
  return !!(isKnightMember(m) && m.riposteT > 0 && m.riposteId && m.riposteId.hp > 0 && m.riposteId.stunT > 0);
}

function announceKnightRiposte(m, a) {
  if (!a.knightRip || a.riposteAnnounced) return;
  a.riposteAnnounced = true;
  const K = a.knightRip;
  say(m, 'Riposte!', '#7fe3ff', K.hitCueSeconds || 0.85);
  sfx(K.sound || 'riposte', m, { priority: 9 });
}

/** Turn the swing just started into the next step of its weapon's style. */
function choreograph(m, a) {
  const style = meleeStyle(IT[a.wid || weaponId(m)] || UN);
  if (!style) return;
  const c = m.combo,
    n = c && time <= c.until ? (c.n + 1) % style.steps.length : 0,
    S = style.steps[n];
  m.combo = { n, until: 0, reset: style.reset, link: style.link };
  applyStep(a, style, n);
  if (typeof waveLateSwing === 'function') waveLateSwing(m, a);
  // go on from where the last step's blade, weight and knees are
  Object.assign(a, m.swingFrom);
  m.swingFrom = null;
  a.comboStep = { A: style.assist, S, foot: n % 2 ? -1 : 1 };
  aimSwing(m, a);
}
/** Give a swing the timing, power and choreography of step n. The editor's preview (js/24-characters.js) uses it too. */
function applyStep(a, style, n) {
  const S = style.steps[n];
  a.dir = S.dir;
  a.wind *= S.wind;
  if (!n && SW.firstStrikeWind) a.wind *= SW.firstStrikeWind;
  a.strike *= S.strike;
  a.rec *= S.recover;
  a.dmg *= S.damage;
  a.reach *= S.reach;
  a.arc = S.arc;
  a.kb = S.knockback;
  a.pose = S.pose;
  a.fig = S;
  a.smear = style.smear;
  a.maxTargets = S.maxTargets ?? style.maxTargets ?? 0;
  a.fullCleave = S.fullCleave ?? style.fullCleave ?? 1;
  a.finisher = n === style.steps.length - 1;
}
/** How far out a swing connects, from the swinger's middle to the enemy's edge. */
const swingReach = a => a.reach * (a.dir === 'thrust' ? 1.2 : 1);
/** Point the step: at the enemy the aim assist takes, else toward your cursor. Also run when a held wind-up is let go. */
function aimSwing(m, a) {
  const { A, S, foot } = a.comboStep,
    foe = assistTarget(m, A);
  a.aimed = foe;
  let face = m.face;
  if (foe) face = Math.atan2(foe.y - m.y, foe.x - m.x);
  else if (m === ctrl && !m.ai && !wheelMode) face = cursorAimAngle(m);
  a.turn = a.t ? 0 : angDiff(m.face, face);
  m.face = a.face = face;
  m.turnV = 0;
  // How far the step carries you. With a target it goes straight at them, a little further if needed, and stops
  // near the end of the weapon's reach (`spacing` of it, never closer than `gap` between the bodies).
  let fwd = S.forward,
    side = S.side;
  if (foe) {
    const keep = Math.max(m.r + A.gap, swingReach(a) * (A.spacing || 0));
    fwd = clamp(dist(foe, m) - foe.r - keep, 0, S.forward + A.extra);
    side = 0;
  }
  // airborne and sliding bodies keep their own momentum
  const planted = !m.sliding && (m.z || 0) <= groundZ(m) + 0.05;
  if (planted) m.vx = m.vy = 0;
  a.move = m.sliding ? null : { fwd, side, done: 0, foot };
}
/** How much of a step's ground is covered at time t, 0 to 1. The feet arrive just after the cut starts. */
function stepGlide(a, t) {
  const from = a.wind,
    to = a.wind + a.strike * Math.min(1, a.fig.land + 0.5),
    u = clamp((t - from) / (to - from), 0, 1);
  // gliding into the step and out of it
  return u ** 1.4 * (2.4 - 1.4 * u);
}
/** Carry the body along the step: it goes as the blade does, so a held wind-up stays put until you let go. */
function stepSwing(m, a) {
  const mv = a.move;
  if (!mv) return;
  const k = stepGlide(a, a.t),
    part = k - mv.done;
  if (part <= 0) return;
  mv.done = k;
  const fx0 = Math.cos(a.face),
    fy0 = Math.sin(a.face);
  let fwd = mv.fwd * part;
  // stop against an enemy in the way instead of sliding past them
  for (const e of ents) {
    if (e.hp <= 0 || e.team === m.team) continue;
    const ahead = (e.x - m.x) * fx0 + (e.y - m.y) * fy0,
      across = Math.abs((e.y - m.y) * fx0 - (e.x - m.x) * fy0),
      room = e.r + m.r + 0.08;
    if (ahead > 0 && across < room) fwd = Math.min(fwd, Math.max(0, ahead - room));
  }
  const side = mv.side * part;
  moveBody(m, fx0 * fwd - fy0 * side, fy0 * fwd + fx0 * side);
}
/** How far through the strike a swing is, 0 to 1. */
const strikeAt = (a, t = a.t) => clamp((t - a.wind) / a.strike, 0, 1);
/**
 * The blade's pose for a combo step at time t. A step's `pose` is its choreography: keyframes over the strike of
 * [when (0 to 1), angle from facing in degrees, height, reach]. The blade runs through them on one smooth curve that
 * starts wherever the last swing left it, coasts past the end, and only then comes back to rest.
 */
function comboPose(an, t) {
  const keys = an.pose,
    n = keys.length - 1,
    end = an.wind + an.strike,
    // the start of the curve, on the turn nearest the first keyframe so the blade never unwinds a circle
    from = an.from || REST,
    first = (keys[0][1] * Math.PI) / 180,
    start = [first + angDiff(from.a, first), from.z, from.ext],
    at = i => (i < 0 ? start : [(keys[i][1] * Math.PI) / 180, keys[i][2], keys[i][3]]),
    when = i => (i < 0 ? 0 : an.wind + keys[i][0] * an.strike),
    // speed through a keyframe: the average of the two sides. It starts still and leaves the last one coasting.
    speed = (i, c) => {
      if (i < 0) return 0;
      const before = (at(i)[c] - at(i - 1)[c]) / Math.max(1e-3, when(i) - when(i - 1));
      if (i === n) return before * 0.6;
      const after = (at(i + 1)[c] - at(i)[c]) / Math.max(1e-3, when(i + 1) - when(i));
      // a turning point stops there instead of swinging past it
      return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
    };
  let v;
  if (t >= end) {
    const s = t - end,
      coast = 0.05 * (1 - Math.exp(-s / 0.05)),
      rest = [at(n)[0] + angDiff(REST.a, at(n)[0]), REST.z, REST.ext],
      k = ease(clamp((s / an.rec - 0.4) / 0.6, 0, 1));
    v = at(n).map((x, c) => mixN(x + speed(n, c) * coast, rest[c], k));
  } else {
    let i = -1;
    while (i < n - 1 && when(i + 1) <= t) i++;
    const h = Math.max(1e-3, when(i + 1) - when(i)),
      u = clamp((t - when(i)) / h, 0, 1),
      u2 = u * u,
      u3 = u2 * u;
    v = at(i).map(
      (x, c) =>
        (2 * u3 - 3 * u2 + 1) * x +
        (u3 - 2 * u2 + u) * h * speed(i, c) +
        (3 * u2 - 2 * u3) * at(i + 1)[c] +
        (u3 - u2) * h * speed(i + 1, c)
    );
  }
  return { a: v[0], z: v[1], ext: v[2] };
}
/** The facing a swing is drawn with: a step that turns to a new target comes round during its wind-up. */
const swingFace = (an, t = an.t) =>
  an.fig && an.turn ? an.face + an.turn * (1 - ease(clamp(t / an.wind, 0, 1))) : an.face;
/** How far the weight is thrown into a combo step, -1 (drawn back) to 1, going on from the last step. */
function swingEffort(an) {
  const back = clamp(an.t / an.wind, 0, 1),
    rec = clamp((an.t - an.wind - an.strike) / an.rec, 0, 1);
  if (back < 1) return mixN(an.fromEffort || 0, -0.5, ease(back));
  return rec > 0 ? 1 - ease(rec) : -0.5 + 1.5 * ease(strikeAt(an));
}
/** How deep the knees are bent in a combo step. */
function swingCrouch(an) {
  if (an.t < an.wind) return (an.fromCrouch || 0) * (1 - ease(an.t / an.wind));
  const rec = clamp((an.t - an.wind - an.strike) / an.rec, 0, 1);
  return an.fig.crouch * ease(clamp(strikeAt(an) / 0.6, 0, 1)) * (1 - ease(rec));
}
/** The body a combo step draws: hips turned with the blade, and how deep the knees are bent. Drawing only. */
function swingBody(o) {
  const a = o.team === 'party' && o.atk;
  if (!a || !a.fig) return guardBody(o);
  return { twist: 0.6 * Math.sin(comboPose(a, a.t).a) + swingFace(a) - a.face, crouch: swingCrouch(a) };
}
/** The steel smear behind a combo cut: the path the outer part of the blade really took in the last instant. */
function drawBladeSmear(o, look, an, handZ, side) {
  if (!an.fig || an.t <= an.wind || an.t > an.wind + an.strike + 0.16) return;
  const from = Math.min(an.t, an.wind + an.strike);
  drawSmear(
    i => weaponRigidPose(o, look, comboPose(an, Math.max(an.wind, from - i * 0.009)), an.face, handZ, side),
    an.smear * (an.t > an.wind + an.strike ? 1 - (an.t - an.wind - an.strike) / 0.16 : 1),
    powerLook(o)
  );
}
/** A smear through the weapon's last 18 places, `rigBack(0)` being the newest. `look`: js/64-power.js. */
function drawSmear(rigBack, fade, look = 1) {
  if (look >= 2) return drawPowerSmear(rigBack, fade, look);
  const edge = [],
    inner = [];
  for (let i = 18; i >= 0; i--) {
    const rig = rigBack(i),
      // the smear thins to nothing at its tail
      depth = 0.04 + 0.55 * (1 - i / 18);
    const mix = k => proj3(rig.tip.x + (rig.hand.x - rig.tip.x) * k, rig.tip.y + (rig.hand.y - rig.tip.y) * k, rig.tip.z + (rig.hand.z - rig.tip.z) * k); // prettier-ignore
    edge.push(mix(0));
    inner.push(mix(depth));
  }
  ctx.save();
  ctx.globalAlpha = 0.42 * fade;
  poly(edge.concat(inner.reverse()), '#d9dde0');
  ctx.globalAlpha = 0.85 * fade;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(edge[0].x, edge[0].y);
  for (const p of edge) ctx.lineTo(p.x, p.y);
  ctx.stroke();
  ctx.restore();
}
/** During the strike. Returns false until the blade is on its cutting line (a feint or a circle hits nothing). */
function swingBeat(m, a) {
  if (strikeAt(a) < a.fig.land) return false;
  if (!a.landed) {
    a.landed = true;
    // dust where the front foot comes down
    if (a.move && a.move.fwd > 0.3)
      fx.push({ kind: 'puff', x: m.x + Math.cos(a.face) * 0.25, y: m.y + Math.sin(a.face) * 0.25, t: 0.22, c: '#8d8672' }); // prettier-ignore
    const look = powerLook(m);
    if (look >= 2) powerSwing(m, a, look);
  }
  return true;
}
/** A blow connected: hold the blade there for a moment so it reads. */
function swingImpact(a, m) {
  if (a.knightRip && m) announceKnightRiposte(m, a);
  if (a.riposte) a.freeze = CI().riposteHitStop || 0.07;
  else if (a.fig) a.freeze = a.fig.hitStop;
}

/**
 * You already clicked again, or hold block: the next step or the guard takes over early in the recovery, so the blade
 * never stops between them.
 */
const linksNow = (m, a) =>
  !!a.fig &&
  m.combo &&
  m === ctrl &&
  !m.ai &&
  (m.swingQueued || guardHeld(m)) &&
  a.t > a.wind + a.strike + a.rec * m.combo.link;
/** A finished combo step: open the window for the next one, and go straight on if you already clicked again. */
function chainSwing(m, a) {
  if (!a.move && !a.pose) return;
  if (!m.combo) return;
  m.combo.until = time + m.combo.reset + (m.ai ? m.combo.reset : 0);
  const again = m === ctrl && !m.ai && m.swingQueued && canBlock(m) && !m.blocking && !guardHeld(m);
  m.swingQueued = false;
  if (!again) return;
  m.swingFrom = { from: comboPose(a, a.t), fromEffort: swingEffort(a), fromCrouch: swingCrouch(a) };
  startSwing(m, mouse.dir);
  m.swingFrom = null;
}
