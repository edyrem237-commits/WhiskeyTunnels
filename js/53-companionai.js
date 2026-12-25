// Shared companion AI: blast avoidance, threat-weighted targets, melee spacing helpers.
// Used by js/11-update.js and js/53-clericai.js.

const AI_BLAST = { margin: 1.12, sidestep: 1.35 };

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
  return danger;
}

/** Step out of an imminent bomber blast. True when movement was applied. */
function aiDodgeBlasts(m, sp, dt) {
  const here = blastDangerAt(m.x, m.y, m);
  if (here < 0.22) return false;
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

/** True when a flank or rear shot avoids the armored front plate. */
function armoredFlankOpen(e, m) {
  if (e.type !== 'zombie_armored') return true;
  return !plateStops(e, m);
}

/** Worth spending Smite mana on this foe (skip dying stragglers). */
function smiteWorthy(e) {
  if (!e || e.hp <= 0) return false;
  if (e.hp < 14) return false;
  if (e.type === 'zombie_armored' || e.boss || (e.b && e.b.ai === 'heavy')) return true;
  if (e.zombie && e.hp > 40) return true;
  let near = false;
  for (const p of party) if (p.hp > 0 && dist(e, p) < 3.5) near = true;
  return near || e.type === 'zombie_runner' || e.type === 'zombie_bomber';
}
