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
  const from = a.wind,
    to = a.wind + a.strike * 0.8,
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
/** A finished combo step: open the window for the next one, and go straight on if you already clicked again. */
function chainSwing(m, a) {
  if (!a.move && !a.pose) return;
  if (!m.combo) return;
  m.combo.until = time + m.combo.reset + (m.ai ? m.combo.reset : 0);
  const again = m === ctrl && !m.ai && m.swingQueued && canBlock(m) && !m.blocking;
  m.swingQueued = false;
  if (again) startSwing(m, mouse.dir);
}
