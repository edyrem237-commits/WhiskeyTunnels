// Shared companion AI: blast avoidance, threat-weighted targets, melee spacing helpers.
// Used by js/11-update.js and js/53-clericai.js.

const AI_BLAST = { margin: 1.12, sidestep: 1.35, start: 0.22, stop: 0.12, commit: 0.35 };
// Steadiness: a new target must score this much better than the one they face, and not right after the last change.
const AI_STEADY = { better: 0.7, hold: 0.5, turn: 12 }; // share, seconds, radians per second
const AI_STRIDE = { ease: 9, dodge: 20 }; // how fast a companion's pace follows what they mean to do, per second

/**
 * Companions pick a step afresh each frame: forward, back, sideways. Their pace eases toward it, so they start, stop
 * and turn about like a body with some weight. They also wait at the edge of a blast instead of walking back into it.
 */
function aiStride(m, x0, y0, dt) {
  let dx = m.x - x0,
    dy = m.y - y0;
  // knocked about, or put somewhere: leave it be
  if (Math.abs(m.kx) + Math.abs(m.ky) > 0.02 || Math.hypot(dx, dy) > 1) return void (m.pace = null);
  const dodging = m.dodgedAt === time;
  if (!dodging && (dx || dy)) {
    const there = blastDangerAt(m.x, m.y, m);
    if (there > AI_BLAST.stop && there > blastDangerAt(x0, y0, m)) dx = dy = 0;
  }
  const P = m.pace || (m.pace = { x: 0, y: 0 }),
    k = 1 - Math.exp(-(dodging ? AI_STRIDE.dodge : AI_STRIDE.ease) * dt);
  P.x += (dx / dt - P.x) * k;
  P.y += (dy / dt - P.y) * k;
  if (!dx && !dy && Math.hypot(P.x, P.y) < 0.25) P.x = P.y = 0;
  m.x = x0;
  m.y = y0;
  if (P.x || P.y) moveBody(m, P.x * dt, P.y * dt);
}

/** The foe to go on with: the one m already faces, unless `best` (scoring bd) is clearly the more pressing one. */
function keepFoe(m, best, bd, kept, maxD, better = AI_STEADY.better) {
  const cur = m.foeT;
  if (best === cur) return best;
  // a little past the limit is still in range for the one they are on
  if (cur && kept < maxD * 1.1 && (bd > kept * better || time < (m.foeAt || 0) + AI_STEADY.hold)) return cur;
  m.foeAt = time;
  return (m.foeT = best);
}

/**
 * Companions pick a facing afresh each frame and may change their mind. The AI and its shots use that facing as is
 * (faceWant); what is left on m.face between frames, and drawn, turns toward it at AI_STEADY.turn.
 */
function aiFaceBegin(m) {
  const shown = m.faceShown;
  if (m.faceWant === undefined || shown === undefined) return m.face;
  if (m.face === shown) m.face = m.faceWant; // otherwise something else turned them: that is what they want now
  return shown;
}
function aiFaceEnd(m, from, dt) {
  m.faceWant = m.face;
  // a blow or a shot goes where they face
  if (!m.atk && m.firedAt !== time) {
    const d = angDiff(m.face, from),
      step = AI_STEADY.turn * dt;
    if (Math.abs(d) > step) m.face = from + Math.sign(d) * step;
  }
  m.faceShown = m.face;
}

/** How dangerous standing at (x,y) is from bomber blasts (lit fuses, death fuses, flashing bombers). 0–1. */
function blastDangerAt(x, y, who) {
  if (mode !== 'waves' || !WV || !WV.bomber) return 0;
  const R = WV.bomber.blastRadius * AI_BLAST.margin,
    pad = (who && who.r) || 0.35;
  let danger = 0;
  for (const f of waveFuses) {
    const d = Math.hypot(f.x - x, f.y - y) - pad;
    if (d < R) {
      const fuse = Math.max(0, f.t);
      const t = WV.bomber.deathFuse || 0.3;
      danger = Math.max(danger, (1 - d / R) * (0.55 + 0.45 * (1 - fuse / t)));
    }
  }
  for (const e of ents) {
    if (e.hp <= 0 || e.type !== 'zombie_bomber') continue;
    const d = Math.hypot(e.x - x, e.y - y) - pad - (e.r || 0.35);
    if (d < R) danger = Math.max(danger, (1 - d / R) * (e.flash > 0 ? 0.95 : 0.65));
  }
  if (typeof powderTrailDangerAt === 'function') danger = Math.max(danger, powderTrailDangerAt(x, y, who));
  return danger;
}

/** Step out of an imminent bomber blast. True when movement was applied. */
function aiDodgeBlasts(m, sp, dt) {
  const here = blastDangerAt(m.x, m.y, m);
  const D = m.dodge && time < m.dodge.until ? m.dodge : null;
  if (here < (D ? AI_BLAST.stop : AI_BLAST.start)) return false;
  // see a sidestep through before choosing another way
  if (D && blastDangerAt(m.x + Math.cos(D.a) * 0.5, m.y + Math.sin(D.a) * 0.5, m) <= here) {
    m.face = D.a;
    m.dodgedAt = time;
    moveBody(m, Math.cos(D.a) * sp * dt, Math.sin(D.a) * sp * dt);
    return true;
  }
  let bx = 0,
    by = 0,
    w = 0;
  const note = (x, y, weight) => {
    const d = blastDangerAt(x, y, m);
    if (d <= here * 0.92) {
      bx += (x - m.x) * weight;
      by += (y - m.y) * weight;
      w += weight;
    }
  };
  const R = (WV.bomber.blastRadius || 2.3) * AI_BLAST.sidestep;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    note(m.x + Math.cos(ang) * R, m.y + Math.sin(ang) * R, 1);
  }
  if (!w) {
    if (ctrl) {
      bx = m.x - ctrl.x;
      by = m.y - ctrl.y;
      w = Math.hypot(bx, by) || 1;
    } else return false;
  }
  const len = Math.hypot(bx, by) || 1;
  const a = Math.atan2(by / len, bx / len);
  m.dodge = { a, until: time + AI_BLAST.commit };
  m.dodgedAt = time;
  m.face = a;
  moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
  return true;
}

/** Zombies or foes crowding within `radius` of m. */
function foesAround(m, radius) {
  let n = 0;
  for (const e of ents) if (e.hp > 0 && e.team !== m.team && dist(e, m) < radius) n++;
  return n;
}

/** Companion target priority: lower is more important to fight now. */
function foePriority(m, e) {
  let score = e.markT > 0 ? Math.min(dist(e, m), 0.12) : dist(e, m);
  const anchor = ctrl || m;
  let nearAlly = dist(e, anchor);
  for (const p of party) if (p !== m && p.hp > 0) nearAlly = Math.min(nearAlly, dist(e, p));
  if (e.type === 'zombie_bomber') score *= 0.38;
  else if (e.type === 'zombie_runner') score *= 0.55;
  else if (e.type === 'zombie_armored') score *= 0.88;
  if (nearAlly < 2.8) score *= 0.72;
  if (dist(e, anchor) > 11 && nearAlly > 7) score += 6;
  const w = weapon(m);
  if (!w.range && e.type === 'zombie_armored' && plateStops(e, m)) score += 4.5;
  return score;
}

/**
 * The target a companion was told to go for (`m.rts.target`, js/54-orders.js): `score`, lower first, and how much
 * better another must score to take over. Null leaves it to foePriority.
 */
const TARGET_PICK = {
  near: { score: (m, e) => dist(e, m), better: AI_STEADY.better },
  strong: { score: (m, e) => 1 / e.hp, better: 0.9 },
  weak: { score: (m, e) => e.hp, better: 0.9 },
};
/** Whom m goes for first. Until told otherwise Venor picks the toughest, everyone else the biggest threat. */
const targetOf = m => (m.rts && m.rts.target) || (m.storyId === 'venor' ? 'strong' : 'threat');
const targetPick = m => TARGET_PICK[targetOf(m)] || null;

/** nearestFoe for a companion with a target order: the best by it among the foes within maxD that they may fight. */
function pickedFoe(m, maxD, pick, fits) {
  const clear = e => !weapon(m).range || los(m.x, m.y, e.x, e.y);
  let best = null,
    bd = Infinity,
    open = false;
  for (const e of ents) {
    if (dist(e, m) >= maxD || !fits(e)) continue;
    // a shooter goes for one they have a shot at before one behind a wall
    const sees = clear(e),
      score = pick.score(m, e);
    if (sees === open ? score < bd : sees) {
      best = e;
      bd = score;
      open = sees;
    }
  }
  const cur = m.foeT,
    stays = cur && ents.includes(cur) && fits(cur) && dist(cur, m) < maxD * 1.1 && (!open || clear(cur));
  return keepFoe(m, best, bd, stays ? pick.score(m, cur) : Infinity, Infinity, pick.better);
}

/** True when a flank or rear shot avoids the armored front plate. */
function armoredFlankOpen(e, m) {
  if (e.type !== 'zombie_armored') return true;
  return !plateStops(e, m);
}

// A zombie's blow is quick to read and there are many: guarding at every wind-up left no time to swing. Guard only
// when it is about to land, and never with three or more winding up (then cutting them down is the better guard).
const AI_GUARD = { lead: 0.2, crowd: 3 };
const aiGuardWorth = (e, winding) => !e.zombie || (e.t < AI_GUARD.lead && winding < AI_GUARD.crowd);
// A companion who fights only with spells gets away from enemies that come close, and casts on the way. With nowhere
// better to go they stand and cast. `tether` keeps them from running off from you.
const AI_FLEE = { near: 3.5, step: 1.2, dirs: 12, tether: 7, gain: 0.25 };
/** Steps m (a caster) away from close enemies. True when it moved them. */
function aiCasterFlee(m, step, allow, rts) {
  if (!m.c.spells || allow.melee || !allow.magic || rts.dist === 'close' || focusOf(m) || holding(m)) return false;
  const near = ents.filter(e => e.hp > 0 && dist(e, m) < AI_FLEE.near + AI_FLEE.step);
  if (!near.some(e => dist(e, m) < AI_FLEE.near)) return false;
  const room = (x, y) => {
    let d = AI_FLEE.near;
    for (const e of near) d = Math.min(d, Math.hypot(e.x - x, e.y - y));
    return d - Math.max(0, Math.hypot(ctrl.x - x, ctrl.y - y) - AI_FLEE.tether);
  };
  let best = null,
    score = room(m.x, m.y) + AI_FLEE.gain;
  for (let i = 0; i < AI_FLEE.dirs; i++) {
    const a = (i / AI_FLEE.dirs) * Math.PI * 2,
      x = m.x + Math.cos(a) * AI_FLEE.step,
      y = m.y + Math.sin(a) * AI_FLEE.step;
    if (solid(Math.floor(x), Math.floor(y))) continue;
    const s = room(x, y);
    if (s > score) {
      score = s;
      best = a;
    }
  }
  if (best === null) return false;
  moveBody(m, Math.cos(best) * step, Math.sin(best) * step);
  return true;
}
