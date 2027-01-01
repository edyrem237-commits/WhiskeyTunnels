// The Nun's offense: Divine Smite, Angel Summon and Void Circle. Numbers are in data/defaults.json `spells`.
// All three take their button from divineHand (js/63-divine.js), so companions, touch, controller and guests share it.
const OFFENSE = ['divine_smite', 'angel_summon', 'void_circle'];
/** The angels on their way: they are light, not bodies, so nothing can target or hurt them. */
let angels = /** @type {any[]} */ ([]);
const isOffense = id => OFFENSE.includes(id);
const smiteFoes = () => ents.filter(e => e.hp > 0 && e.team === 'enemy');
/** Why m can't begin `id`, or ''. */
function offenseBlocked(m, id) {
  if (m.pray) return 'Praying';
  const cd = spellCdLeft(m, id);
  if (cd > 0) return SP[id].name + ': ' + Math.ceil(cd) + 's';
  return canPayMana(m, spellAs(m, id).mana) ? '' : 'Not enough mana';
}
/** Pay and start the cooldown, at the moment the spell takes effect. */
function offensePay(m, id) {
  const s = spellAs(m, id);
  if (!payMana(m, s.mana)) return false;
  if (s.cooldown) (m.spellCd = m.spellCd || {})[id] = s.cooldown;
  m.lastCast = time;
  practice(m, id);
  waveActed(m);
  return true;
}
/** Where a Smite aimed at (x, y) would land. */
const smiteAt = (m, x, y) => clampToRange(m, x, y, spellAs(m, 'divine_smite').range);

function smiteStrike(m, x, y) {
  const s = spellAs(m, 'divine_smite'),
    c = smiteAt(m, x, y),
    z = targetFloorZAt(c.x, c.y);
  if (!offensePay(m, 'divine_smite')) return;
  for (const e of smiteFoes())
    if (Math.hypot(e.x - c.x, e.y - c.y) <= s.radius + e.r && los(c.x, c.y, e.x, e.y)) damage(e, s.damage, m, { by: m }); // prettier-ignore
  sfx('cast_lightning', c);
  fxAdd({ kind: 'pw_beam', x: c.x, y: c.y, gz: z, r: s.radius * 26, h: 620, c: '#ffffff', t: 0.5, dur: 0.5 });
  fxRing(c.x, c.y, 0.2, s.radius, 5, '#ffffff', 0.45, z);
  fxRing(c.x, c.y, 0.1, s.radius * 0.7, 3, DIVINE.gold, 0.6, z);
}

function summonAngel(m, x, y) {
  const s = spellAs(m, 'angel_summon'),
    a = Math.atan2(y - m.y, x - m.x);
  if (!offensePay(m, 'angel_summon')) return false;
  m.face = a;
  angels.push({ x: m.x, y: m.y, z: m.z || 0, dx: Math.cos(a), dy: Math.sin(a), left: s.distance, sweep: -1, by: m });
  sfx('clerical', m);
  return true;
}
function angelSweep(A) {
  const s = spellAs(A.by, 'angel_summon');
  for (const e of smiteFoes()) {
    const dx = e.x - A.x,
      dy = e.y - A.y,
      far = Math.hypot(dx, dy);
    // everything in front of it and beside it, once
    if (far > s.reach + e.r || dx * A.dx + dy * A.dy < -0.3 || !los(A.x, A.y, e.x, e.y)) continue;
    damage(e, s.damage, A.by, { by: A.by });
    if (e.hp > 0) shoveFoe(e, { x: e.x - A.dx, y: e.y - A.dy }, s.push);
  }
  sfx('block', A);
}
function tickAngels(dt) {
  for (const A of angels.slice()) {
    const s = SP.angel_summon;
    if (A.left > 0) {
      const step = Math.min(A.left, s.speed * dt),
        x = A.x + A.dx * step,
        y = A.y + A.dy * step;
      // a wall ends its walk, and it sweeps from where it stands
      if (solid(Math.floor(x), Math.floor(y))) A.left = 0;
      else {
        A.x = x;
        A.y = y;
        A.left -= step;
      }
    } else if (A.sweep < 0) {
      A.sweep = 0;
      angelSweep(A);
    } else if ((A.sweep += dt) > s.fade) angels.splice(angels.indexOf(A), 1);
  }
}

// ---------- Void Circle ----------
/** One straight step of a dash, stopping where she could not walk. */
function circleStep(b, dx, dy) {
  const gz = groundZ(b),
    x = b.x + dx,
    y = b.y + dy;
  if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1 || blocked(b, x, y, gz)) return false;
  b.x = x;
  b.y = y;
  const to = groundZ(b);
  if (Math.abs(to - (b.z || 0)) <= MOVE.walkStep) b.z = to;
  return true;
}
/** What a dash from m along angle a would meet: how far it gets, and who is in the way. */
function voidPlan(m, a) {
  const s = spellAs(m, 'void_circle'),
    b = { x: m.x, y: m.y, z: m.z || 0, r: m.r, team: m.team },
    hit = new Set();
  let far = 0;
  while (far < s.distance - 1e-6 && circleStep(b, Math.cos(a) * 0.1, Math.sin(a) * 0.1)) {
    far += 0.1;
    for (const e of smiteFoes()) if (Math.hypot(e.x - b.x, e.y - b.y) <= s.width + e.r) hit.add(e);
  }
  return { far, clear: far >= s.distance - 0.15, hit: [...hit] };
}
/** A companion's rule: the whole way is open, and it is worth it. */
const voidWorth = (m, a) => {
  const P = voidPlan(m, a);
  return P.clear && (P.hit.length >= 3 || P.hit.some(pathBoss));
};
function startDash(m, x, y) {
  const s = spellAs(m, 'void_circle'),
    a = Math.atan2(y - m.y, x - m.x);
  if (!offensePay(m, 'void_circle')) return;
  m.face = a;
  m.atk = null;
  m.blocking = m.sliding = m.sprint = false;
  m.voidDash = { left: s.distance, dx: Math.cos(a), dy: Math.sin(a), hit: new Set() };
  sfx('cast_lightning', m);
}
function tickDash(m, dt) {
  const D = m.voidDash,
    s = spellAs(m, 'void_circle');
  let go = Math.min(D.left, s.speed * dt);
  while (go > 1e-6) {
    const step = Math.min(0.1, go);
    if (!circleStep(m, D.dx * step, D.dy * step)) {
      D.left = 0;
      break;
    }
    go -= step;
    D.left -= step;
    for (const e of smiteFoes()) {
      if (D.hit.has(e) || Math.hypot(e.x - m.x, e.y - m.y) > s.width + e.r) continue;
      D.hit.add(e);
      voidTouch(m, e, s);
    }
  }
  fxAdd({ kind: 'mote', x: m.x, y: m.y, gz: m.z || 0, z: 18, vx: 0, vy: 0, vz: 20, sz: 9, c: '#7b3fb5', t: 0.35, dur: 0.35 }); // prettier-ignore
  if (D.left <= 1e-6) m.voidDash = null;
}
/** Bosses take the number; anything else that walks into it is gone. A keg goes with it, unlit. */
function voidTouch(m, e, s) {
  if (pathBoss(e)) return damage(e, s.bossDamage, m, { by: m });
  if (e.zombie) {
    e.kegBlown = true;
    return damage(e, e.maxhp * 50, m, { by: m, heavy: true });
  }
  damage(e, s.bossDamage, m, { by: m, heavy: true });
}

// ---------- the button ----------
/** Drop whatever is being charged: nothing is spent. */
function dropCharge(m, why = '') {
  if (!m.cast) return;
  m.cast = null;
  if (why) say(m, why, '#e9a08a', 1);
}
const dropOffense = m => {
  m.cast = null;
  m.voidDash = null;
};
function tickOffense(m, dt, H) {
  if (m.voidDash) return tickDash(m, dt);
  const C = m.cast,
    held = !!(H && H.held && !H.off);
  if (!C) {
    if (H && !H.held) m.castLatch = false;
    if (!held || !isOffense(H.id) || m.castLatch) return;
    m.castLatch = true; // one cast a press
    const why = offenseBlocked(m, H.id);
    if (why) return m === ctrl && denyBarrier(m, why);
    if (H.id === 'angel_summon') return void summonAngel(m, H.x, H.y);
    m.cast = { id: H.id, t: 0, x: H.x, y: H.y };
    sfx('clerical', m);
    return;
  }
  // a swing, a guard, a stun, another spell in hand or a menu over the game ends it
  if (m.atk || m.blocking || m.stunT > 0 || m.hp <= 0) return dropCharge(m, 'Interrupted');
  if (!C.ai && (!H || H.off || H.id !== C.id)) return dropCharge(m);
  const s = spellAs(m, C.id);
  if (C.ai ? C.foe && C.foe.hp > 0 : held) {
    C.x = C.ai ? C.foe.x : H.x;
    C.y = C.ai ? C.foe.y : H.y;
    C.t += dt;
    m.face = Math.atan2(C.y - m.y, C.x - m.x);
    m.lastCast = time;
    if (C.id === 'divine_smite' && C.t >= s.charge) {
      m.cast = null;
      smiteStrike(m, C.x, C.y);
    } else if (C.ai && C.id === 'void_circle' && C.t >= s.charge) {
      m.cast = null;
      if (voidWorth(m, m.face)) startDash(m, C.x, C.y);
    }
    return;
  }
  // let go: a Void Circle that is wound up goes, anything else is called off
  m.cast = null;
  m.castLatch = false;
  if (C.id === 'void_circle' && C.t >= s.charge && !C.ai) startDash(m, H.x, H.y);
}

// ---------- companions ----------
/** A Nun companion's attack, if one is worth it. True while she stands to it. */
function aiOffense(m, dt) {
  if (m.voidDash) return true;
  if (m.cast) return true;
  m.castT = (m.castT || 0) - dt;
  if (m.castT > 0 || m.pray || !allows(m, 'offense')) return false;
  m.castT = 0.5;
  const ready = id => spellKnown(m, id) && !offenseBlocked(m, id),
    foes = smiteFoes().filter(e => dist(e, m) < 10 && los(m.x, m.y, e.x, e.y));
  if (!foes.length) return false;
  const charge = (id, foe) => {
    m.cast = { id, t: 0, x: foe.x, y: foe.y, foe, ai: true };
    return true;
  };
  if (ready('void_circle') && !foes.some(e => dist(e, m) < 1.5)) {
    const at = foes.find(e => voidWorth(m, Math.atan2(e.y - m.y, e.x - m.x)));
    if (at) return charge('void_circle', at);
  }
  const near = foes.reduce((a, b) => (dist(a, m) < dist(b, m) ? a : b));
  if (ready('angel_summon') && dist(near, m) < SP.angel_summon.distance + 1) summonAngel(m, near.x, near.y);
  if (ready('divine_smite') && m.mana >= CLERIC_AI.manaReserve + manaCostOf(m, SP.divine_smite.mana)) {
    const crowd = e => foes.filter(o => dist(o, e) <= SP.divine_smite.radius).length;
    return charge(
      'divine_smite',
      foes.reduce((a, b) => (crowd(b) > crowd(a) ? b : a))
    );
  }
  return false;
}

// ---------- drawing ----------
/** The target of a Smite being charged, on the ground under everyone. */
function drawSmiteGround() {
  for (const m of party) {
    const C = m.cast;
    if (!C || C.id !== 'divine_smite' || m.hp <= 0) continue;
    const s = spellAs(m, 'divine_smite'),
      c = smiteAt(m, C.x, C.y),
      z = targetFloorZAt(c.x, c.y),
      part = clamp(C.t / s.charge, 0, 1);
    groundRing(c.x, c.y, z, s.radius, DIVINE.gold, 0.1 + 0.12 * part, 3);
    groundRing(c.x, c.y, z, s.radius * part, '#ffffff', 0.12, 2);
  }
}
/** An armored cleric of gold light, with a glaive. */
function drawAngel(A) {
  const s = toScreenZ(A.x, A.y, A.z),
    k = ZS,
    out = A.sweep < 0 ? 0 : clamp(A.sweep / 0.25, 0, 1),
    face = (A.dx - A.dy < 0 ? -1 : 1) * 1,
    poly = (pts, fill) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.stroke();
    };
  drawGlow(s.x, s.y - 24 * k, 52 * k, GLOW_GOLD, 0.5);
  ctx.save();
  ctx.translate(s.x, s.y - 3 * Math.sin(time * 8) * k);
  ctx.scale(face, 1);
  ctx.globalAlpha = A.sweep < 0 ? 0.6 : 0.6 * (1 - clamp((A.sweep - 0.25) / 0.2, 0, 1));
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = 1.5 * k;
  poly(
    [
      [-11, 0],
      [-7, -24],
      [7, -24],
      [11, 0],
    ],
    DIVINE.gold
  ); // robe
  poly(
    [
      [-9, -24],
      [-12, -36],
      [12, -36],
      [9, -24],
    ],
    DIVINE.gold
  ); // breastplate
  poly(
    [
      [-16, -36],
      [-8, -40],
      [-8, -32],
    ],
    DIVINE.pale
  ); // shoulders
  poly(
    [
      [16, -36],
      [8, -40],
      [8, -32],
    ],
    DIVINE.pale
  );
  poly(
    [
      [-6, -38],
      [-6, -48],
      [0, -52],
      [6, -48],
      [6, -38],
    ],
    DIVINE.pale
  ); // helm
  // the glaive: held up on the way, brought round in one sweep
  ctx.translate(6 * k, -28 * k);
  ctx.rotate(-0.9 + out * 2.9);
  ctx.beginPath();
  ctx.moveTo(-4 * k, 12 * k);
  ctx.lineTo(8 * k, -30 * k);
  ctx.lineWidth = 3 * k;
  ctx.strokeStyle = DIVINE.gold;
  ctx.stroke();
  ctx.lineWidth = 1.5 * k;
  poly(
    [
      [6, -28],
      [16, -40],
      [12, -52],
      [7, -40],
    ],
    DIVINE.pale
  );
  ctx.restore();
  if (out > 0 && A.sweep < 0.3) groundRing(A.x, A.y, A.z, SP.angel_summon.reach * out, DIVINE.pale, 0.08, 3);
}
/** The Void Circle: purple inside, gold round it, spinning faster as it winds up. */
function drawVoidCircle(m, wound) {
  const s = toScreenZ(m.x, m.y, m.z || 0),
    y = s.y - 20 * ZS,
    r = (14 + 20 * wound) * ZS,
    spin = time * (4 + 10 * wound);
  ctx.save();
  const fill = ctx.createRadialGradient(s.x, y, 0, s.x, y, r);
  fill.addColorStop(0, 'rgba(38,8,62,0.85)');
  fill.addColorStop(1, 'rgba(150,80,210,0.5)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(s.x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = (wound >= 1 ? 3.5 : 2) * ZS;
  ctx.stroke();
  ctx.lineWidth = 1.5 * ZS;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(s.x, y, r, r * 0.32, spin * 0.3 + (i * Math.PI) / 3, spin + i, spin + i + 3.6);
    ctx.stroke();
  }
  ctx.restore();
}
function drawOffense() {
  for (const A of angels) if (vis[Math.floor(A.y) * MW + Math.floor(A.x)]) drawAngel(A);
  for (const m of party) {
    if (m.hp <= 0) continue;
    if (m.voidDash) drawVoidCircle(m, 1);
    else if (m.cast) {
      drawHolyAura(m);
      if (m.cast.id === 'void_circle') drawVoidCircle(m, clamp(m.cast.t / spellAs(m, 'void_circle').charge, 0, 1));
    }
  }
}
/** What the HUD says about a charge. */
function offenseNote(m) {
  const C = m.cast;
  if (!C) return '';
  const part = C.t / spellAs(m, C.id).charge;
  if (C.id === 'void_circle' && part >= 1) return 'Void Circle ready: let go to dash';
  return SP[C.id].name + '   ' + Math.round(clamp(part, 0, 1) * 100) + '%';
}
