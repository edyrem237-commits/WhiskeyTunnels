// The demon prince and his two demons at the lair, and the void magic they use. The designer's fight (2026-12-26): red
// and blue fight you together while he watches; then he steps in; at a third of his health he draws on the leyline and
// his own orcs run from him. Killing him wins the campaign. Numbers: `demons` in data/defaults.json, looks: js/59-foeart.js.
const DM = D.demons;
/** Void magic about to burst out of the ground: pools `{ r }` and leyline cracks `{ len, a, w }`. */
let voidBursts = [];

// ---------- setting the scene ----------
/** On the lair's map, as long as he lives: the prince beyond the chest, his demons in front of him, all in `story.venture`. */
function placeDemons(goal, path, spawnNear) {
  voidBursts = [];
  const from = path[Math.max(0, path.length - 12)],
    a = Math.atan2(goal[1] - from.y, goal[0] - from.x),
    at = (type, along, side) =>
      spawnNear(
        type,
        goal[0] + Math.cos(a) * along - Math.sin(a) * side,
        goal[1] + Math.sin(a) * along + Math.cos(a) * side,
        0,
        1.5
      ) || spawnNear(type, goal[0], goal[1], 1, 5);
  const lord = at('demon_prince', 3.5, 0),
    pair = [at('demon_red', 0.5, -3), at('demon_blue', 0.5, 3)].filter(Boolean);
  if (!lord) return null;
  for (const e of [lord, ...pair]) {
    e.boss = true;
    e.maxhp = e.hp = e.maxhp * (1 + DM.healthPerMember * (party.length - 1));
    e.face = a + Math.PI;
  }
  lord.warded = true;
  return { stage: 'waiting', lord, pair, orcs: [], t: 0 };
}
/** Per frame at the lair, from updateVenture. */
function updatePrince(v, dt) {
  const P = v.prince,
    { lord, pair } = P;
  P.t += dt;
  if (P.stage === 'waiting') {
    // two demons and their master let you come close; a shot from afar starts it as well
    if (!pair.some(e => e.aggro) && !party.some(m => m.hp > 0 && dist(m, lord) < DM.noticeRange && los(m.x, m.y, lord.x, lord.y))) return; // prettier-ignore
    P.stage = 'pair';
    for (const e of pair) e.aggro = true;
    banner('THE PRINCE IS WATCHING', '#b98cff');
    sfx('horde_near', lord);
    if (inParty('venor')) storyTrigger('princeMet');
  } else if (P.stage === 'pair') {
    const left = pair.filter(e => e.hp > 0);
    if (left.length === 1 && pair.length > 1 && !left[0].angry) demonRage(left[0]);
    if (left.length) return;
    P.stage = 'stepping';
    P.t = 0;
  } else if (P.stage === 'stepping') {
    if (P.t < DM.stepInDelay) return;
    P.stage = 'prince';
    lord.warded = false;
    lord.aggro = true;
    lord.cdA = 1.5;
    lord.cdB = 5;
    banner('THE DEMON PRINCE', '#b98cff');
    joltCamera(1);
    sfx('fort_break', lord);
    fx.push({ kind: 'ring', x: lord.x, y: lord.y, z: lord.z, r: 4, t: 0.5, c: ELCOL.void });
    // the orcs that kept their distance until now
    for (const [type, n] of /** @type {[string, number][]} */ (WT_splitList(DM.orcs)))
      for (let k = 0; k < n; k++) {
        const e = EN[type] && spawnAt(type, lord.x, lord.y, 5, 9, 1);
        if (!e) continue;
        e.aggro = true;
        P.orcs.push(e);
      }
  } else if (P.stage === 'prince') {
    if (lord.hp > 0 && lord.st === 'stun') {
      // he can't be held in a stun
      lord.t = Math.min(lord.t, 0.5);
      lord.stunT = Math.min(lord.stunT, 0.5);
    }
    if (lord.leyline && !P.fled) {
      P.fled = true;
      for (const e of P.orcs) if (e.hp > 0) Object.assign(e, { flees: lord, fleeT: 4 });
      const orc = P.orcs.find(e => e.hp > 0);
      if (orc) say(orc, 'They run from him', '#e9e4d4', 2);
    }
    if (lord.hp > 0) return;
    P.stage = 'over';
    voidBursts = [];
    for (const e of P.orcs) if (e.hp > 0) Object.assign(e, { flees: lord, fleeT: 4 });
    joltCamera(1);
    v.done = true;
    spawnExitBlock({ x: Math.floor(lord.x), y: Math.floor(lord.y) }, 'THE DEMON PRINCE IS DEAD');
    if (inParty('venor')) storyTrigger('princeDead');
  }
}
const princeGoalText = P =>
  P.stage === 'waiting'
    ? 'Go to the end of the trail'
    : P.stage === 'pair'
      ? 'Kill the two demons'
      : 'Kill the demon prince';

// ---------- how they fight ----------
function demonRage(e) {
  e.angry = true;
  e.b = { ...e.b, speed: e.b.speed * 1.2, windup: e.b.windup * 0.85, recover: e.b.recover * 0.8 };
  say(e, 'Enraged', '#b98cff', 1.6);
  fx.push({ kind: 'ring', x: e.x, y: e.y, z: e.z, r: 1.8, t: 0.5, c: ELCOL.void });
}
/** A step through the void: gone here, there within `far` of (x, y). False when there is no room. */
function voidStep(e, x, y, near, far) {
  for (let k = 0; k < 24; k++) {
    const a = rnd() * Math.PI * 2,
      d = near + rnd() * (far - near),
      nx = x + Math.cos(a) * d,
      ny = y + Math.sin(a) * d,
      z = elevAt(Math.floor(nx), Math.floor(ny));
    if (nx < 1 || ny < 1 || nx >= MW - 1 || ny >= MH - 1 || collides(nx, ny, e.r, z) || !los(x, y, nx, ny)) continue;
    fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.5, c: ELCOL.void });
    Object.assign(e, { x: nx, y: ny, z, kx: 0, ky: 0 });
    fx.push({ kind: 'puff', x: nx, y: ny, t: 0.5, c: ELCOL.void });
    fx.push({ kind: 'ring', x: nx, y: ny, z, r: 1.2, t: 0.4, c: ELCOL.void });
    sfx('mage_bolt', e);
    return true;
  }
  return false;
}
const DEMON_MINDS = {
  /** Red: rushes in, a combo of quick cuts you can parry, then a breath in which to hit back. */
  duelist(e, tgt, td, a, walk, sees) {
    const R = DM.red;
    if (!sees) return false;
    e.face = a;
    if (e.st0 === 'stun') e.combo = 0; // a parry ends the combo
    e.st0 = '';
    const close = td - tgt.r < e.b.reach - 0.1;
    if (e.combo > 0 && td - tgt.r < e.b.reach + 1.2) {
      if (!close) return (walk(a, 1.6), true);
      e.combo--;
      if (!e.combo) e.cdA = e.angry ? R.rest * 0.6 : R.rest;
      e.dir = DIRS[ri(0, 3)];
      const wind = e.fresh ? e.b.windup : e.b.windup * R.followUp;
      e.fresh = false;
      foeWind(e, 'cut', wind, null, e.dir);
      e.anim = { set: 'enemy', dir: e.dir, face: a, t: 0, wind, strike: 0.1, rec: 0.2 };
      return true;
    }
    e.combo = 0;
    if (e.cdA > 0) {
      // circles just out of reach
      walk(a + (td < 2.6 ? Math.PI - e.side * 0.9 : e.side * 1.3), 0.8);
      return true;
    }
    if (e.cdB <= 0 && td > 3 && td < 7) {
      e.cdB = 6;
      foeWind(e, 'charge', 0.5, null, 'thrust');
      return true;
    }
    if (close) {
      e.combo = R.cuts + (e.angry ? 1 : 0);
      e.fresh = true;
      return true;
    }
    walk(a);
    return true;
  },
  /** Blue: keeps away, throws void bolts that slow, and opens pools of void under your feet. */
  voidcaster(e, tgt, td, a, walk, sees) {
    const B = DM.blue;
    if (!sees) return false;
    e.face = a;
    if (td < 2.6 && e.cdB <= 0) {
      e.cdB = B.stepEvery;
      if (voidStep(e, tgt.x, tgt.y, 5, 7.5)) return true;
    }
    if (e.cdA <= 0 && td < e.b.reach) {
      e.cdA = e.angry ? B.poolEvery * 0.7 : B.poolEvery;
      foeWind(e, 'pools', 0.8);
      return true;
    }
    if (e.t <= 0 && td < e.b.reach) {
      e.t = 0;
      foeWind(e, 'bolts', e.b.windup);
      return true;
    }
    if (td < 5)
      walk(a + Math.PI, 0.5); // slower than you: once you are close, it is caught until its next step
    else if (td > 7.5) return false;
    else walk(a + e.side * 1.5, 0.6);
    return true;
  },
  /** The prince: slow, wide, crushing swings no guard stops. Stay away and he is suddenly beside you. */
  prince(e, tgt, td, a, walk, sees, dt) {
    const L = DM.prince;
    if (!e.leyline && e.hp < e.maxhp * L.leylineAt) {
      e.leyline = true;
      demonRage(e);
      e.cdC = L.leylineEvery;
      foeWind(e, 'leyline', 1.6);
      say(e, 'He draws on the leyline', '#b98cff', 2.5);
      return true;
    }
    if (e.leyline && (e.cdC -= dt) <= 0) {
      e.cdC = L.leylineEvery;
      foeWind(e, 'leyline', 0.9);
      return true;
    }
    // whoever hangs back is who he goes to
    const far = party.filter(m => m.hp > 0).reduce((m, o) => (!m || dist(o, e) > dist(m, e) ? o : m), null);
    if (e.cdB <= 0 && far && dist(far, e) > L.stepRange) {
      e.cdB = L.stepEvery;
      if (voidStep(e, far.x, far.y, 1.6, 2.4)) {
        e.face = Math.atan2(far.y - e.y, far.x - e.x);
        e.cdA = 0;
        princeSwing(e, far, e.face);
        return true;
      }
    }
    if (!sees) return false;
    e.face = a;
    if (td < L.swingRange) {
      if (e.cdA <= 0) princeSwing(e, tgt, a);
      return true;
    }
    walk(a);
    return true;
  },
};
function princeSwing(e, tgt, a) {
  const L = DM.prince,
    round = partyWithin(e.x, e.y, 2.6).length > 1 && rnd() < 0.5, // surrounded: the blade goes all the way round
    wind = e.b.windup * (round ? 1.25 : 1),
    out = round ? 0 : L.swingRadius * 0.75,
    r = round ? L.sweepRadius : L.swingRadius;
  e.cdA = 0.3;
  foeWind(e, round ? 'sweep' : 'cleave', wind, { x: e.x + Math.cos(a) * out, y: e.y + Math.sin(a) * out, r }, round ? 'left' : 'over'); // prettier-ignore
  e.anim = { set: 'enemy', dir: e.dir, face: a, t: 0, wind, strike: 0.15, rec: 0.4 };
}
/** This demon's own move for the frame, from foeThink (js/41-foes.js). */
function demonThink(e, tgt, td, a, sp, dt, sees) {
  const walk = (ang, k = 1) => moveBody(e, Math.cos(ang) * sp * k * stoneMul(e), Math.sin(ang) * sp * k * stoneMul(e));
  return DEMON_MINDS[e.b.ai](e, tgt, td, a, walk, sees, dt);
}
/** The wind-up of a demon's move ran out. False when it is not one of these. */
function demonSpecial(e, move, T) {
  const b = e.b;
  if (move === 'cut') {
    const tgt = e.target;
    if (tgt && tgt.hp > 0 && dist(tgt, e) < b.reach + tgt.r + 0.3) meleeHit(e, tgt, b.damage, e.dir, 1.5);
    if (e.st === 'stun') e.combo = 0;
    else e.t = e.combo > 0 ? 0.1 : b.recover;
  } else if (move === 'cleave' || move === 'sweep') {
    fx.push({ kind: 'ring', x: T.x, y: T.y, z: e.z, r: T.r, t: 0.45, c: ELCOL.void });
    sfx('fort_hit', e);
    joltCamera(0.5);
    for (const p of partyWithin(T.x, T.y, T.r - 0.2)) damage(p, b.damage * (move === 'sweep' ? 0.85 : 1.1), e, { kb: 7, col: ELCOL.void }); // prettier-ignore
  } else if (move === 'bolts') {
    const n = e.angry ? 5 : 3,
      tgt = e.target;
    if (tgt) e.face = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    sfx('mage_bolt', e);
    for (let k = 0; k < n; k++) {
      const a = e.face + (k - (n - 1) / 2) * 0.22,
        sp = b.boltSpeed || 8,
        p = { x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, team: 'enemy', kind: 'void', dmg: b.damage, life: 1.4, r: 0.14, src: e }; // prettier-ignore
      applyAim3D(p, aimProjectile3D(e, e.x + Math.cos(a) * 7, e.y + Math.sin(a) * 7, sp, { hintZ: tgt ? tgt.z || 0 : e.z, angle: a })); // prettier-ignore
      placeProjectileSpawn(e, a, PROJ.spawnForward, p);
      projs.push(p);
    }
  } else if (move === 'pools') {
    for (const m of party)
      if (m.hp > 0) voidBursts.push({ x: m.x, y: m.y, z: m.z || 0, r: DM.blue.poolRadius, t: 1.1, of: 1.1, dmg: b.damage * 1.3, slow: true, by: e }); // prettier-ignore
  } else if (move === 'leyline') {
    // one crack under each of you, the rest wherever they fall, one after another
    const near = party.filter(m => m.hp > 0),
      n = Math.max(DM.prince.cracks, near.length);
    joltCamera(0.7);
    sfx('fort_break', e);
    for (let k = 0; k < n; k++) {
      const m = near[k],
        x = m ? m.x : e.x + (rnd() - 0.5) * 10,
        y = m ? m.y : e.y + (rnd() - 0.5) * 10;
      voidBursts.push({ x, y, z: m ? m.z || 0 : e.z, a: rnd() * Math.PI, len: 16, w: DM.prince.crackWidth, wait: k * 0.25, t: 1.2, of: 1.2, dmg: b.damage * 0.8, by: e }); // prettier-ignore
    }
  } else return false;
  return true;
}
/** Runs from the prince, and is gone once it is well away. */
function foeFlees(e, dt) {
  const from = e.flees,
    a = Math.atan2(e.y - from.y, e.x - from.x);
  e.fleeT -= dt;
  e.st = 'chase';
  e.anim = null;
  e.face = a;
  moveBody(e, Math.cos(a) * e.b.speed * 1.5 * stoneMul(e) * dt, Math.sin(a) * e.b.speed * 1.5 * stoneMul(e) * dt);
}

// ---------- void out of the ground ----------
function inBurst(b, p) {
  const dx = p.x - b.x,
    dy = p.y - b.y;
  if (!b.len) return Math.hypot(dx, dy) < b.r + p.r * 0.5;
  const along = dx * Math.cos(b.a) + dy * Math.sin(b.a),
    off = dy * Math.cos(b.a) - dx * Math.sin(b.a);
  return Math.abs(along) < b.len / 2 && Math.abs(off) < b.w + p.r * 0.5;
}
function updateVoid(dt) {
  if (ents.some(e => e.flees && e.fleeT <= 0)) ents = ents.filter(e => !(e.flees && e.fleeT <= 0));
  if (!voidBursts.length) return;
  for (const b of voidBursts) {
    if (b.wait > 0) {
      b.wait -= dt;
      continue;
    }
    const was = b.t;
    b.t -= dt;
    if (was <= 0 || b.t > 0) continue;
    sfx('fort_hit', b);
    for (const p of party) {
      if (p.hp <= 0 || !inBurst(b, p) || airZ(p) > 0.35) continue; // a jump clears it
      damage(p, b.dmg, b.by, { kb: 2, col: ELCOL.void });
      if (b.slow) p.slowT = Math.max(p.slowT || 0, DM.slowSeconds);
    }
  }
  keepIf(voidBursts, b => b.t > -0.35);
}
/** The warning on the ground, then the void standing up out of it for a moment. */
function drawVoid() {
  for (const b of voidBursts) {
    if (b.wait > 0) continue;
    const k = clamp(1 - b.t / b.of, 0, 1),
      gone = b.t < 0 ? 1 + b.t / 0.35 : 1;
    ctx.save();
    if (!b.len) {
      groundRing(b.x, b.y, b.z, b.r, ELCOL.void, k, 2.5);
      if (b.t < 0) for (let i = 0; i < 7; i++) voidFlame(b.x + Math.cos(i * 0.9) * b.r * 0.65, b.y + Math.sin(i * 0.9) * b.r * 0.65, b.z, gone, i); // prettier-ignore
      ctx.restore();
      continue;
    }
    // a crack over the ground, following its height, that widens until it bursts
    const n = b.len * 2,
      left = [],
      right = [],
      core = [],
      cx = Math.cos(b.a),
      cy = Math.sin(b.a);
    for (let i = 0; i <= n; i++) {
      const s = i / 2 - b.len / 2,
        x = b.x + cx * s,
        y = b.y + cy * s;
      if (x < 1 || y < 1 || x >= MW - 1 || y >= MH - 1) continue;
      const z = elevAt(Math.floor(x), Math.floor(y)),
        jag = Math.sin(i * 2.3 + b.x * 5) * 0.14;
      left.push(toScreenZ(x - cy * b.w, y + cx * b.w, z));
      right.unshift(toScreenZ(x + cy * b.w, y - cx * b.w, z));
      core.push(toScreenZ(x - cy * jag, y + cx * jag, z));
    }
    if (core.length > 1) {
      ctx.globalAlpha = (b.t < 0 ? 0.5 * gone : 0.12 + 0.2 * k) || 0;
      poly([...left, ...right], ELCOL.void);
      ctx.globalAlpha = gone;
      for (const [c, w] of /** @type {[string, number][]} */ ([
        ['#1c0f2e', 7 + k * 4],
        [ELCOL.void, 3 + k * 3],
        ['#ecdcff', k * 2],
      ])) {
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (const p of core) ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      if (b.t < 0)
        for (let i = 0; i <= b.len; i++) {
          const x = b.x + cx * (i - b.len / 2),
            y = b.y + cy * (i - b.len / 2);
          if (x > 1 && y > 1 && x < MW - 1 && y < MH - 1)
            voidFlame(x, y, elevAt(Math.floor(x), Math.floor(y)), gone, i);
        }
    }
    ctx.restore();
  }
  // the ward round the prince while he only watches
  const P = story && story.venture && story.venture.prince,
    e = P && P.lord;
  if (e && e.warded && e.hp > 0 && P.stage !== 'waiting' && vis[Math.floor(e.y) * MW + Math.floor(e.x)])
    groundRing(e.x, e.y, e.z || 0, e.r + 0.5 + Math.sin(time * 3) * 0.05, ELCOL.void, 1, 2);
}
/** One tongue of void, `k` from 1 (just burst) to 0. */
function voidFlame(x, y, z, k, i) {
  const s = toScreenZ(x, y, z),
    h = (34 + ((i * 37) % 22)) * k,
    w = 9;
  ctx.globalAlpha = clamp(k, 0, 1) * 0.9;
  poly([{ x: s.x - w, y: s.y }, { x: s.x - 2, y: s.y - h }, { x: s.x + w, y: s.y }, { x: s.x, y: s.y + 4 }], '#5a2aa0'); // prettier-ignore
  poly(
    [
      { x: s.x - w * 0.5, y: s.y },
      { x: s.x - 1, y: s.y - h * 0.65 },
      { x: s.x + w * 0.5, y: s.y },
    ],
    '#d9b8ff'
  );
}

// ---------- health bars ----------
/** A named boss's health across the top of the screen; ticks at the shares of health where something changes. */
function drawBossBar(e, x, y, w, ticks, color = '#b8372f') {
  drawSlate(x, y, w, 42);
  ctx.textAlign = 'center';
  ctx.font = uiDisplay(20);
  ctx.fillStyle = UI.paper;
  ctx.fillText(e.b.name + (e.angry ? ' (enraged)' : ''), x + w / 2, y + 20, w - 20);
  ctx.fillStyle = '#1a1a1c';
  ctx.fillRect(x + 12, y + 27, w - 24, 8);
  ctx.fillStyle = color;
  ctx.fillRect(x + 12, y + 27, (w - 24) * clamp(e.hp / e.maxhp, 0, 1), 8);
  ctx.fillStyle = '#1a1a1c';
  for (const k of ticks) ctx.fillRect(x + 12 + (w - 24) * k, y + 27, 2, 8);
  ctx.textAlign = 'left';
}
const bossBarWidth = () => Math.min(520, VW - 640 > 240 ? VW - 640 : 300);
function drawPrinceHud() {
  const P = story && depth > 0 && state === 'play' && story.venture && story.venture.prince;
  if (!P) return;
  const w = bossBarWidth(),
    x = Math.round(VW / 2 - w / 2),
    y = bannerT > 0 ? 130 : 64; // under a banner
  if (P.stage === 'prince' && P.lord.hp > 0) return drawBossBar(P.lord, x, y, w, [DM.prince.leylineAt], '#8a4fd8');
  if (P.stage !== 'pair') return;
  const half = (w - 8) / 2;
  P.pair.forEach((e, k) => e.hp > 0 && drawBossBar(e, x + k * (half + 8), y, half, [], e.b.color));
}
