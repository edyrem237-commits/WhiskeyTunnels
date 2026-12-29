// Knight class ability: Execution — finisher on stunned foes below a health threshold (data: sword.knightExecution).

const KE = () => SW.knightExecution || {};

function isGalvanianKnight(m) {
  return !!m && m.team === 'party' && m.cid === 'knight' && !m.classless;
}

function executionResists(e) {
  if (!e || e.team === 'party') return false;
  const C = KE();
  if (e.boss || e.elite) return true;
  const b = e.b || {};
  if (b.sturdy) return true;
  if ((C.immuneAi || []).includes(b.ai)) return true;
  if ((C.immuneTypes || []).includes(e.type)) return true;
  return false;
}

function knightExecReach(m) {
  const w = weapon(m);
  const C = KE();
  return (w.reach || 1.65) * armReach(m) * (C.reachMul || 1);
}

function canKnightExecute(m, e) {
  if (typeof knightHasExecution === 'function' && !knightHasExecution(m)) return false;
  if (!isGalvanianKnight(m) || !e || e.hp <= 0 || e.team === 'party' || e.dummy) return false;
  if (e.stunT <= 0) return false;
  const C = KE();
  const thr = C.healthThreshold != null ? C.healthThreshold : 0.3;
  if (e.hp / e.maxhp >= thr) return false;
  if (dist(m, e) - e.r > knightExecReach(m)) return false;
  const w = weapon(m);
  if (!w || w.shape !== 'sword') return false;
  if (m.hp <= 0 || m.stunT > 0 || m.flurry || m.dash) return false;
  if (m.atk && !m.atk.execution) return false;
  if (m.knightExec) return false;
  if (!los(m.x, m.y, e.x, e.y)) return false;
  if (Math.abs((e.z || 0) - (m.z || 0)) > 0.6) return false;
  return true;
}

function knightExecPick(m) {
  let best = null,
    score = Infinity;
  for (const e of ents) {
    if (!canKnightExecute(m, e)) continue;
    let s = dist(e, m);
    if (m === ctrl && !m.ai) {
      const p = toScreenZ(e.x, e.y, e.z || 0);
      s = Math.hypot(p.x - mouse.sx, p.y - mouse.sy);
    }
    if (s < score) {
      score = s;
      best = e;
    }
  }
  return best;
}

function knightExecFig() {
  const C = KE();
  const pose = C.pose || [
    [0, 8, 18, 0.55],
    [0.25, 6, 28, 0.48],
    [0.55, 4, 8, 1.05],
    [0.78, 6, 2, 1.35],
    [1, 4, 4, 0.95],
  ];
  return {
    dir: 'thrust',
    forward: C.forward || 0.42,
    side: 0,
    wind: 1,
    strike: 1,
    recover: 1,
    damage: 0,
    reach: 1.08,
    arc: 0.35,
    knockback: 0,
    land: C.land != null ? C.land : 0.52,
    hitStop: C.hitStop || 0.11,
    pose,
    crouch: 0.28,
  };
}

function startKnightExecSwing(m, foe) {
  const C = KE();
  const w = weapon(m);
  const fig = knightExecFig();
  m.face = Math.atan2(foe.y - m.y, foe.x - m.x);
  const sp = (m.c.meleeSpeed || 1) * w.speed * attackSpeedOf(m);
  m.knightExec = { foe, resolved: false };
  m.blocking = false;
  m.parryT = 0;
  m.flurry = null;
  m.atk = {
    execution: true,
    aimed: foe,
    dir: 'thrust',
    t: 0,
    wind: (C.wind || 0.38) / sp,
    strike: (C.strike || 0.22) / sp,
    rec: (C.recover || 0.34) / sp,
    dmg: 0,
    reach: knightExecReach(m),
    face: m.face,
    hit: new Set(),
    hold: false,
    wid: weaponId(m),
    shape: w.shape,
    col: w.color,
    fig,
    pose: fig.pose,
    smear: 1.2,
    finisher: true,
    hiltGrip: true,
    freeze: 0,
  };
  m.atk.move = { fwd: Math.min(fig.forward, Math.max(0, dist(foe, m) - foe.r - m.r - 0.2)), side: 0, done: 0, foot: 1 };
  sfx('swing_sword', m);
}

function resolveKnightExecution(m, a) {
  if (!m.knightExec || m.knightExec.resolved) return;
  const C = KE();
  m.knightExec.resolved = true;
  const foe = m.knightExec.foe;
  m.knightExec.foe = null;
  if (!foe || foe.hp <= 0) return;
  if (foe.stunT <= 0 || foe.hp / foe.maxhp >= (C.healthThreshold != null ? C.healthThreshold : 0.3)) return;
  const w = weapon(m);
  a.freeze = C.hitStop || 0.11;
  if (executionResists(foe)) {
    const share = C.heavyHitShare != null ? C.heavyHitShare : 0.45;
    const dmg = Math.max(
      1,
      Math.round(
        w.damage * (m.c.meleeDamage || 1) * (1 + (m.mul ? m.mul.damage + (m.mul.swordDamage || 0) : 0)) * share
      )
    );
    damage(foe, dmg, m, { kb: C.heavyKnockback || 4, die: 'sword', knightFinisher: true });
    if (m === ctrl) say(m, 'Execution!', '#f0ede4', 0.7);
  } else {
    damage(foe, foe.hp, m, { kb: 0, die: 'sword', knightFinisher: true });
    const restore = C.staminaRestore != null ? C.staminaRestore : 0.35;
    m.sta = Math.min(maxSta(m), m.sta + maxSta(m) * restore);
    gainAggression(m, true);
    if (m === ctrl) say(m, 'Execution!', '#f0ede4', 0.9);
    sfx('enemy_death', foe);
  }
}

function endKnightExecution(m) {
  m.knightExec = null;
}

function triggerKnightExecution(m) {
  if (typeof knightHasExecution === 'function' && !knightHasExecution(m)) return false;
  if (!isGalvanianKnight(m)) return false;
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') return false;
  if (m.knightExec || (m.atk && m.atk.execution)) return false;
  const foe = knightExecPick(m);
  if (!foe) {
    if (m === ctrl) {
      say(m, 'No execution target', '#8c8578', 0.8);
      sfx('ui_denied');
    }
    return false;
  }
  startKnightExecSwing(m, foe);
  return true;
}

function updateKnightExecution(m, dt) {
  if (!m.knightExec) return;
  const a = m.atk;
  if (!a || !a.execution) {
    endKnightExecution(m);
    return;
  }
  if (a.execResolved) return;
  if (a.t >= a.wind + a.strike * (a.fig ? a.fig.land : 0.5) && !m.knightExec.resolved) resolveKnightExecution(m, a);
}

function drawKnightExecutionPrompts() {
  if (state !== 'play' || !ctrl || !isGalvanianKnight(ctrl) || ctrl.knightExec) return;
  const foe = knightExecPick(ctrl);
  if (!foe || !vis[Math.floor(foe.y) * MW + Math.floor(foe.x)]) return;
  const key = touchOn ? 'EXECUTE' : keyName(KB.execution);
  label(foe.x, foe.y, 78 * ZS, '[' + key + '] EXECUTION', '#e14b4b');
}

/** Bare hands on the hilt during the finisher (no mailed gauntlets on the Knight). */
function drawKnightHiltGrip(o, handZ, side, pass) {
  if (!o.atk || !o.atk.hiltGrip || o.atk.t < o.atk.wind * 0.2) return;
  const back = (pass === 'back') === behind(o, o.face, 1);
  if (!back) return;
  const skin = '#d4a88c';
  const u = clamp(o.atk.t / (o.atk.wind + o.atk.strike + o.atk.rec), 0, 1);
  const grip = u < 0.55 ? -0.12 + u * 0.5 : 0.16 - (u - 0.55) * 0.3;
  const t = toScreen(o.x + Math.cos(o.face + grip) * o.r * 0.35, o.y + Math.sin(o.face + grip) * o.r * 0.35);
  const [dx, dy] = Dolls.offset(o, -side, handZ - 4);
  ctx.fillStyle = skin;
  ctx.strokeStyle = shade(skin, 0.65);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(t.x + dx, t.y + dy - handZ * 0.15, 5.5, 6.5, o.face, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
