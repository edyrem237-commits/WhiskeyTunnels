// Choreographed melee styles (data: sword.styles in data/defaults.json). A weapon whose shape a style lists fights
// as a combo: each swing is the next step of the string, carries the body forward, and leans toward the enemy
// under the cursor. Weapons with no style keep the plain held swing of js/07-combat.js.

/** The style that fights with a weapon of this shape, or null. */
function meleeStyle(shape) {
  return Object.values(SW.styles || {}).find(s => s.shapes.includes(shape)) || null;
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

/** Turn the swing just started into the next step of its weapon's style. */
function choreograph(m, a) {
  const style = meleeStyle(a.shape);
  if (!style) return;
  const c = m.combo,
    n = c && time <= c.until ? (c.n + 1) % style.steps.length : 0,
    S = style.steps[n];
  m.combo = { n, until: 0, reset: style.reset };
  a.dir = S.dir;
  a.wind *= S.wind;
  a.strike *= S.strike;
  a.rec *= S.recover;
  a.dmg *= S.damage;
  a.reach *= S.reach;
  a.arc = S.arc;
  a.kb = S.knockback;
  a.pose = S.pose;
  a.fig = S;
  a.comboStep = { A: style.assist, S, foot: n % 2 ? -1 : 1 };
  aimSwing(m, a);
}
/** Point the step: at the enemy the aim assist takes, else toward your cursor. Also run when a held wind-up is let go. */
function aimSwing(m, a) {
  const { A, S, foot } = a.comboStep,
    foe = assistTarget(m, A);
  let face = m.face;
  if (foe) face = Math.atan2(foe.y - m.y, foe.x - m.x);
  else if (m === ctrl && !m.ai && !wheelMode) face = cursorAimAngle(m);
  m.face = a.face = face;
  m.turnV = 0;
  // How far the step carries you. With a target it goes straight at them, a little further if needed, and stops
  // at striking distance.
  let fwd = S.forward,
    side = S.side;
  if (foe) {
    fwd = clamp(dist(foe, m) - foe.r - m.r - A.gap, 0, S.forward + A.extra);
    side = 0;
  }
  // airborne and sliding bodies keep their own momentum
  const planted = !m.sliding && (m.z || 0) <= groundZ(m) + 0.05;
  if (planted) m.vx = m.vy = 0;
  a.move = m.sliding ? null : { fwd, side, done: 0, foot };
}
/** Carry the body along the step: it goes as the blade does, so a held wind-up stays put until you let go. */
function stepSwing(m, a) {
  const mv = a.move;
  if (!mv) return;
  // the feet arrive just after the cut starts
  const from = a.wind,
    to = a.wind + a.strike * Math.min(1, a.fig.land + 0.5),
    u = clamp((a.t - from) / (to - from), 0, 1),
    k = 1 - (1 - u) * (1 - u),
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
 * [when (0 to 1), angle from facing in degrees, height, reach]. The wind-up leads into the first.
 */
function comboPose(an, t) {
  const at = k => ({ a: (k[1] * Math.PI) / 180, z: k[2], ext: k[3] }),
    keys = an.pose,
    end = keys[keys.length - 1];
  if (t < an.wind) return lerpP(REST, at(keys[0]), ease(t / an.wind));
  // hold the finish for a beat before coming back to guard: that is what makes a cut read
  if (t >= an.wind + an.strike)
    return lerpP(at(end), REST, ease(clamp(((t - an.wind - an.strike) / an.rec - 0.55) / 0.45, 0, 1)));
  const u = strikeAt(an, t);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= u) i++;
  return lerpP(at(keys[i]), at(keys[i + 1]), clamp((u - keys[i][0]) / (keys[i + 1][0] - keys[i][0]), 0, 1));
}
/** The body a combo step draws: hips turned with the blade, and how deep the knees are bent. Drawing only. */
function swingBody(o) {
  const a = o.team === 'party' && o.atk;
  if (!a || !a.fig) return guardBody(o);
  const ang = comboPose(a, a.t).a,
    // down into the cut, held with the finish, up again in recovery
    down = clamp(strikeAt(a) / 0.6, 0, 1) * (1 - clamp(((a.t - a.wind - a.strike) / a.rec - 0.55) / 0.45, 0, 1));
  return { twist: clamp(Math.atan2(Math.sin(ang), Math.cos(ang)) * 0.45, -0.85, 0.85), crouch: down * a.fig.crouch };
}
/** The steel smear behind a combo cut: the path the outer part of the blade really took in the last instant. */
function drawBladeSmear(o, look, an, handZ, side) {
  if (!an.fig || an.t <= an.wind || an.t > an.wind + an.strike + 0.1) return;
  const from = Math.min(an.t, an.wind + an.strike);
  drawSmear(
    i => weaponRigidPose(o, look, comboPose(an, Math.max(an.wind, from - i * 0.009)), an.face, handZ, side),
    an.t > an.wind + an.strike ? 1 - (an.t - an.wind - an.strike) / 0.1 : 1
  );
}
/** A smear through the weapon's last 18 places, `rigBack(0)` being the newest. */
function drawSmear(rigBack, fade) {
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
    if (a.fig.shake && m === ctrl) joltCamera(a.fig.shake);
  }
  return true;
}
/** A blow connected: hold the blade there for a moment so it reads. */
function swingImpact(a) {
  if (a.fig) a.freeze = a.fig.hitStop;
}

/** A finished combo step: open the window for the next one, and go straight on if you already clicked again. */
function chainSwing(m, a) {
  if (!a.move && !a.pose) return;
  if (!m.combo) return;
  m.combo.until = time + m.combo.reset + (m.ai ? m.combo.reset : 0);
  const again = m === ctrl && !m.ai && m.swingQueued && canBlock(m) && !m.blocking;
  m.swingQueued = false;
  if (again) startSwing(m, mouse.dir);
}
