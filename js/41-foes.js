// Enemy archetypes (`enemies.<id>.ai` in defaults.json): skirmisher, heavy, caster, archer. Zombies are the horde and
// stay in updateZombie; an enemy without `ai` just walks up and swings. updateEnemy (js/11-update.js) calls in here.

/** Start a telegraphed move: the enemy winds up, a ring on the ground shows where it lands (when it has one). */
function foeWind(e, special, time, tele, dir) {
  e.st = 'wind';
  e.t = e.windT = time;
  e.special = special;
  e.tele = tele || null;
  if (dir) e.dir = dir;
  sfx('enemy_windup', e);
}
/** Forget a move that was interrupted (stun, parry). */
function foeInterrupt(e) {
  e.special = null;
  e.tele = null;
}
/** Everyone in the party within r of a point. */
const partyWithin = (x, y, r) => party.filter(p => p.hp > 0 && Math.hypot(p.x - x, p.y - y) < r + p.r);

/** The wind-up of a special move ran out. */
function foeSpecial(e) {
  const b = e.b,
    move = e.special,
    T = e.tele;
  foeInterrupt(e);
  e.st = 'rec';
  e.t = b.recover;
  if (move === 'charge') {
    e.st = 'charge';
    e.chargeT = 0.55;
    e.chargeHit = false;
    return;
  }
  if (demonSpecial(e, move, T)) return; // js/65-prince.js
  if (e.boss && bossSpecial(e, move)) return;
  if (!T) return;
  if (move === 'slam') {
    fx.push({ kind: 'ring', x: T.x, y: T.y, r: T.r, t: 0.4, c: '#d8c8a0' });
    for (const p of partyWithin(T.x, T.y, T.r)) meleeHit(e, p, b.damage * 1.2, 'over');
  } else {
    // a ground blast or nova: no guard stops it, so move out of the ring
    sfx('mage_bolt', e);
    fx.push({ kind: 'ring', x: T.x, y: T.y, r: T.r, t: 0.45, c: ELCOL[b.bolt] || '#ff8a3d' });
    for (const p of partyWithin(T.x, T.y, T.r)) damage(p, b.damage * (move === 'nova' ? 0.8 : 1.1), e, { kb: 5 });
  }
}
/** A heavy's rush: fast, straight, and it stops at the first body it hits. */
function foeCharge(e, dt) {
  e.chargeT -= dt;
  const sp = e.b.speed * 4 * stoneMul(e) * dt;
  moveBody(e, Math.cos(e.face) * sp, Math.sin(e.face) * sp);
  if (!e.chargeHit) {
    const hit = partyWithin(e.x, e.y, e.r + 0.3)[0];
    if (hit) {
      e.chargeHit = true;
      e.chargeT = 0;
      meleeHit(e, hit, e.b.damage * 0.7, 'thrust');
    }
  }
  if (e.chargeT <= 0 && e.st === 'charge') {
    e.st = 'rec';
    e.t = e.b.recover;
  }
}
/** Where the target will be by the time a shot arrives (from how it moved since the last look). */
function foeLead(e, tgt, dt) {
  const s = e.seenT;
  if (s && s.who === tgt && dt > 0) {
    s.vx += ((tgt.x - s.x) / dt - s.vx) * Math.min(1, dt * 8);
    s.vy += ((tgt.y - s.y) / dt - s.vy) * Math.min(1, dt * 8);
    s.x = tgt.x;
    s.y = tgt.y;
  } else e.seenT = { who: tgt, x: tgt.x, y: tgt.y, vx: 0, vy: 0 };
}
function foeAim(e, tgt) {
  const s = e.seenT;
  if (e.b.ai !== 'archer' || !s || s.who !== tgt) return { x: tgt.x, y: tgt.y };
  const t = dist(e, tgt) / (e.b.boltSpeed || 9),
    lead = 0.8; // not perfect: a sharp turn still dodges
  return { x: tgt.x + s.vx * t * lead, y: tgt.y + s.vy * t * lead };
}
/** The archetype's own move for this frame. True when it took over from the plain chase. `go`: may attack in melee. */
function foeThink(e, tgt, td, a, sp, dt, sees, go = true) {
  const b = e.b,
    ai = b.ai;
  if (!ai) return false;
  if (e.side === undefined) e.side = rnd() < 0.5 ? -1 : 1;
  e.cdA = (e.cdA || 0) - dt;
  e.cdB = (e.cdB || 0) - dt;
  if (DEMON_MINDS[ai]) return demonThink(e, tgt, td, a, sp, dt, sees);
  const walk = (ang, k = 1) => moveBody(e, Math.cos(ang) * sp * k * stoneMul(e), Math.sin(ang) * sp * k * stoneMul(e));

  if (ai === 'skirmisher') {
    // hurt badly: run once, then come back with whoever is near
    if (!e.fled && e.hp < e.maxhp * 0.25) {
      e.fled = true;
      e.fleeT = 2.2;
    }
    if (e.fleeT > 0) {
      e.fleeT -= dt;
      walk(a + Math.PI, 1.15);
      if (e.fleeT <= 0) for (const o of ents) if (o !== e && o.b.ai === 'skirmisher' && dist(o, e) < 10) o.aggro = true;
      return true;
    }
    if (e.backT > 0) {
      // hop out after a strike
      e.backT -= dt;
      e.face = a;
      walk(a + Math.PI + e.side * 0.7);
      return true;
    }
    if (sees && td < 4.5 && td > b.reach + 0.6 && (e.circT || 0) < 1.8) {
      // work round to the side or back before going in
      e.circT = (e.circT || 0) + dt;
      const behind = (tgt.face || 0) + Math.PI + e.side * 0.6,
        gx = tgt.x + Math.cos(behind) * 1.5,
        gy = tgt.y + Math.sin(behind) * 1.5;
      e.face = a;
      walk(Math.atan2(gy - e.y, gx - e.x));
      return true;
    }
    if (td > 6) e.circT = 0;
    return false;
  }

  if (ai === 'heavy') {
    if (!sees || !go) return false;
    if (e.cdA <= 0 && td < b.reach + 0.5) {
      e.cdA = 7;
      e.face = a;
      const r = 1.3 + b.size;
      foeWind(
        e,
        'slam',
        b.windup * 1.3,
        { x: e.x + Math.cos(a) * b.reach * 0.7, y: e.y + Math.sin(a) * b.reach * 0.7, r },
        'over'
      );
      e.anim = { set: 'enemy', dir: 'over', face: a, t: 0, wind: b.windup * 1.3, strike: 0.15, rec: 0.4 };
      return true;
    }
    if (e.cdB <= 0 && td > 3 && td < 6.5) {
      e.cdB = 9;
      e.face = a;
      foeWind(e, 'charge', 0.6, null, 'thrust');
      return true;
    }
    return false;
  }

  if (ai === 'caster') {
    if (sees && td < 2 && e.cdA <= 0) {
      e.cdA = 6;
      foeWind(e, 'nova', 0.8, { x: e.x, y: e.y, r: 2.2 });
      return true;
    }
    if (sees && td < b.reach && e.cdB <= 0 && e.t <= 0) {
      e.cdB = 6.5;
      e.face = a;
      foeWind(e, 'blast', 1.1, { x: tgt.x, y: tgt.y, r: 1.4 });
      return true;
    }
    return false;
  }

  if (ai === 'archer') {
    foeLead(e, tgt, dt);
    // between shots, side-step while the target is in sight
    if (sees && td >= 4 && td <= 6.5 && e.t > 0) {
      e.face = a;
      e.strafeT = (e.strafeT || 0) - dt;
      if (e.strafeT <= 0) {
        e.strafeT = 0.7 + rnd();
        e.side = -e.side;
      }
      walk(a + (e.side * Math.PI) / 2, 0.8);
      return true;
    }
  }
  return false;
}

// ---------- ground rings ----------
/** A flat ring on the floor at height z, filled by `fill` (0 to 1) so you can read how long is left. */
function groundRing(x, y, z, r, color, fill = 0, width = 2) {
  const path = rad => {
    ctx.beginPath();
    const n = rad > 4 ? 60 : 20;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2,
        s = toScreenZ(x + Math.cos(a) * rad, y + Math.sin(a) * rad, z);
      if (i) ctx.lineTo(s.x, s.y);
      else ctx.moveTo(s.x, s.y);
    }
    ctx.closePath();
  };
  ctx.save();
  if (fill > 0) {
    path(r * Math.min(1, fill));
    ctx.globalAlpha *= 0.28;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha /= 0.28;
  }
  path(r);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}
