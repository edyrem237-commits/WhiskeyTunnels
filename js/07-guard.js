// The melee guard (data: sword.guard in data/defaults.json), after Soresu: holding block takes one stance whatever way
// the guard points, and a blow that is caught sweeps the weapon into the pose for its direction and flows back.
// Drawing only; which blows a guard stops is in meleeHit (js/07-combat.js).

/** A guard pose from the data: hand and off hand are [ahead, right, height], angles in degrees from facing. */
const guardStance = () => SW.guard.stance;
const mixN = (a, b, k) => a + (b - a) * k;
/** @param {any} a @param {any} b @param {number} k */
const mixGuard = (a, b, k) => ({
  hand: a.hand.map((v, i) => mixN(v, b.hand[i], k)),
  a: mixN(a.a, b.a, k),
  tilt: mixN(a.tilt, b.tilt, k),
  grip: mixN(a.grip, b.grip, k),
  twist: mixN(a.twist, b.twist, k),
  crouch: mixN(a.crouch, b.crouch, k),
});

/** A blow was caught: sweep from wherever the weapon is into the pose for this direction. */
function guardCaught(m, dir, hold = SW.guard.hold) {
  if (m.team !== 'party') return;
  m.guardHit = { dir, t: 0, hold, from: guardPose(m) };
}
function tickGuard(m, dt) {
  const G = SW.guard;
  // a swing takes the weapon back at once, so its wind-up shows
  const rate = m.atk ? -2 / G.lower : m.blocking ? 1 / G.raise : -1 / G.lower;
  m.guardT = clamp((m.guardT || 0) + rate * dt, 0, 1);
  if (!m.guardHit) return;
  m.guardHit.t += dt;
  if (m.guardT <= 0 || m.guardHit.t > G.snap + m.guardHit.hold + G.recover) m.guardHit = null;
}
/** How far a member is into the guard, 0 to 1. */
const guardAmount = o => (o.team === 'party' && o.hp > 0 && o.guardT ? ease(o.guardT) : 0);
/** The guard pose now, or `ago` seconds earlier in the sweep of a caught blow. */
function guardPose(o, ago = 0) {
  const G = SW.guard,
    H = o.guardHit;
  if (!H) return guardStance();
  const t = Math.max(0, H.t - ago),
    P = G.poses[H.dir];
  if (t < G.snap) return mixGuard(H.from, P, 1 - (1 - t / G.snap) ** 2);
  const held = t - G.snap,
    // the blow drives the hands in a little before the arms push back
    give = G.give * Math.sin(Math.PI * clamp(held / H.hold, 0, 1)),
    pose = mixGuard(P, guardStance(), ease(clamp((held - H.hold) / G.recover, 0, 1)));
  pose.hand[0] -= give;
  return pose;
}
/** Where a guard point [ahead, right, height] is, in world units, for a body as tall as h. */
function guardPoint(o, at, h, face, side) {
  // follow the breathing and swaying body without its resting hand positions
  const [dx, dy] = Dolls.offset(o, side, h * at[2]),
    [ax, ay] = Dolls.offset(o, side, null),
    c = Math.cos(face),
    s = Math.sin(face),
    sway = (dx - ax) / (2 * HW);
  return {
    x: o.x + c * at[0] - s * at[1] + sway,
    y: o.y + s * at[0] + c * at[1] - sway,
    z: (h * at[2] - (dy - ay)) / WU_Z,
  };
}
/** The facing under the turn the guard gives the drawn body (guardBody). */
const guardFace = o => o.face - guardBody(o).twist;
/** Blend the weapon from where it would be into the guard. `side` -1 is the second weapon, held out ahead. */
function guardRig(o, rig, h, side = 1, ago = 0) {
  const k = guardAmount(o);
  if (!k) return rig;
  const face = guardFace(o),
    P = side === 1 ? guardPose(o, ago) : { ...SW.guard.second, hand: SW.guard.offHand },
    to = guardPoint(o, P.hand, h, face, side),
    hand = { x: mixN(rig.hand.x, to.x, k), y: mixN(rig.hand.y, to.y, k), z: mixN(rig.hand.z, to.z, k) },
    ang = rig.ang + angDiff(face + (P.a * Math.PI) / 180, rig.ang) * k;
  return rigAt(hand, ang, mixN(rig.pitch, (P.tilt * Math.PI) / 180, k), rig);
}
/** Is a guard point [ahead, right] behind the body, seen from the camera? */
function guardBehind(o, ahead, right) {
  const face = guardFace(o);
  return behind(o, face + Math.atan2(right, ahead), Math.hypot(ahead, right));
}
/** The same for the weapon, judged by its middle because it is held across the body. */
function guardWeaponBehind(o, look) {
  const P = guardPose(o),
    a = (P.a * Math.PI) / 180,
    half = Math.cos((P.tilt * Math.PI) / 180) * look.len * 0.45;
  return guardBehind(o, P.hand[0] + Math.cos(a) * half, P.hand[1] + Math.sin(a) * half);
}
/** Screen point of the free hand: held out toward the enemy, then onto the hilt as a blow lands. */
function guardOffHand(o, p, h, hilt) {
  const k = guardAmount(o);
  if (!k) return p;
  const w = guardPoint(o, SW.guard.offHand, h, guardFace(o), -1),
    out = proj3(w.x, w.y, w.z),
    g = hilt ? guardPose(o).grip : 0;
  return {
    x: mixN(p.x, hilt ? mixN(out.x, hilt.x, g) : out.x, k),
    y: mixN(p.y, hilt ? mixN(out.y, hilt.y, g) : out.y, k),
  };
}
/** The body in the guard: turned side-on with bent knees. Drawing only. */
function guardBody(o) {
  const k = guardAmount(o);
  if (!k) return { twist: 0, crouch: 0 };
  const P = guardPose(o);
  return { twist: P.twist * k, crouch: P.crouch * k };
}
/** The steel smear of the weapon sweeping into a caught blow. */
function drawGuardSmear(o, rigAgo) {
  const H = o.guardHit,
    G = SW.guard;
  if (!H || !o.blocking || H.t > G.snap + 0.12) return;
  drawSmear(i => rigAgo(Math.max(0, H.t - G.snap) + i * 0.005), H.t > G.snap ? 1 - (H.t - G.snap) / 0.12 : 1);
}
