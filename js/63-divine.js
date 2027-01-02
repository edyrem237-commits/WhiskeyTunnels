// The Cleric's and the Nun's magic: the Heal they share, and the yellow light it all has. What a spell costs and does
// is in data/defaults.json `spells` (a spell with a `rite` belongs to one of them), what the paths add in `pathSkills`.
const DIVINE = { gold: '#ffd95a', pale: '#fff2b0', fade: 0.2 }; // fade: seconds a light lingers after its last tick

/** The numbers of a spell as m casts it: mastery, clerical power, tome and mace in place (js/45-mastery.js). */
const spellAs = (m, id) => withMastery(m, id, () => SP[id]);
/** In someone else's game: their machine does it, yours asks. */
const divineGuest = () => typeof MP !== 'undefined' && MP.running && MP.role === 'guest';
/** Nothing else has the mouse. */
const handsFree = () =>
  state === 'play' &&
  !(invOpen || radial || memOpen || orderMenu || skillsOpen || book || buildOn || healRad || dialogue || burst);
/**
 * What the person steering m does with the spell in hand: which spell, whether the button is down, where they point
 * and at whom. Null for companions, and for anyone without a spell in hand.
 * @returns {{ id: string, held: boolean, x: number, y: number, who: any, off?: boolean } | null}
 */
function divineHand(m) {
  if (!m.c.clerical || m.ai) return null;
  if (m.netRemote) return divineHandNet(m);
  if (m !== ctrl || m.hand !== 'spell') return null;
  return {
    id: m.spell,
    held: !!mouse.l && handsFree(),
    x: mouse.wx,
    y: mouse.wy,
    who: clericalAllyHover(),
    off: !handsFree(),
  };
}
/** The party member under the cursor. */
function clericalAllyHover() {
  let best = null,
    near = 46;
  for (const p of party || []) {
    if (p.hp <= 0) continue;
    const s = toScreen(p.x, p.y),
      d = Math.hypot(mouse.sx - s.x, mouse.sy - (s.y - 16 * ZS));
    if (d < near) {
      near = d;
      best = p;
    }
  }
  return best;
}

// ---------- Heal ----------
const healReach = m => spellAs(m, 'heal').maxRange + (pathHas(m, 'longerReach') ? PSK().longerReach.range : 0);
/** Health m's Heal gives in a second. */
function healRate(m) {
  const s = spellAs(m, 'heal');
  return s.healPerSecond + s.healGrowth * (m.level - 1) + (pathHas(m, 'strongerHeal') ? PSK().strongerHeal.heal : 0);
}
/** What a second of it costs m. */
const healCost = m =>
  manaCostOf(m, spellAs(m, 'heal').manaPerSecond - (pathHas(m, 'lighterHeal') ? PSK().lighterHeal.mana : 0));
/** dt seconds of Heal from m to p. False when it can't be: out of reach, out of mana, or nothing to mend. */
function healTick(m, p, dt) {
  if (!p || p.hp <= 0 || m.hp <= 0 || !spellKnown(m, 'heal') || dist(m, p) > healReach(m)) return false;
  if (!canMend(m, p) || m.mana <= 0) return false;
  const cost = traitHealManaMul(m, p, healCost(m) * dt),
    part = Math.min(1, m.mana / Math.max(1e-6, cost)),
    give = healRate(m) * dt * part,
    got = Math.min(p.maxhp - p.hp, give);
  if (!healingNow(m)) sfx('clerical', m);
  m.mana = Math.max(0, m.mana - cost * part);
  m.lastCast = time;
  p.hp += got;
  spareHeal(m, p, give - got);
  healXp(m, got, p);
  spikeCleanse(m, p);
  practice(m, 'heal', dt * part);
  m.healing = { to: p, at: time };
  m.healSum = (m.healSum || 0) + got;
  if (m.healSum >= 1) {
    const n = Math.floor(m.healSum);
    m.healSum -= n;
    texts.push({ x: p.x, y: p.y, z: 1.35, s: '+' + fmtNum(shown(n, p)), c: DIVINE.gold, t: 0.65 });
  }
  return true;
}
/** Whom m is healing right now, or null. */
const healingNow = m => (m.healing && time - m.healing.at < DIVINE.fade && m.healing.to.hp > 0 ? m.healing.to : null);

// ---------- Melee Divinity ----------
const divinityOn = m => !!m.divinity && m.hp > 0;
/** What m's own blows are multiplied by. */
const divinityMul = m =>
  divinityOn(m) ? 1 + SP.melee_divinity.damage + (pathHas(m, 'sharperDivinity') ? PSK().sharperDivinity.bonus : 0) : 1;
/** What a second of it costs m, before what comes back (tickDivinity). */
const divinityDrain = m =>
  manaCostOf(m, spellAs(m, 'melee_divinity').manaPerSecond - (pathHas(m, 'steadyDivinity') ? PSK().steadyDivinity.drain : 0)); // prettier-ignore
function setDivinity(m, on) {
  if (!!m.divinity === on) return false;
  if (on && (!spellKnown(m, 'melee_divinity') || m.hp <= 0)) return false;
  if (on && m.mana < divinityDrain(m)) {
    if (m === ctrl) {
      say(m, 'Not enough mana', '#8c8578', 0.8);
      sfx('no_mana');
    }
    return false;
  }
  m.divinity = on;
  if (on) sfx('clerical', m);
  if (m === ctrl) say(m, SP.melee_divinity.name + (on ? ' on' : ' off'), on ? DIVINE.gold : '#b8b0a0', 0.9);
  return true;
}
function tickDivinity(m, dt) {
  if (!m.divinity) return;
  // mana still comes back while it burns, but never faster than it goes
  const drain = divinityDrain(m),
    back = Math.min(SP.manaRegen * manaRegenMul(m), drain * SP.melee_divinity.regenShare);
  m.mana = Math.max(0, m.mana - (drain - back) * dt);
  m.lastCast = time;
  if (m.mana <= 0 || m.hp <= 0) setDivinity(m, false);
}

/** The gold edge round a weapon Divinity burns on, drawn under the weapon itself (js/13-anim.js). */
function drawDivinityOutline(o, look, rig, alpha) {
  if (alpha !== 1 || !divinityOn(o)) return;
  const tier = spellLook(o, 'melee_divinity'),
    top = tier >= 3,
    mid = tier >= 2,
    beat = 0.8 + 0.2 * Math.sin(time * 5),
    bloom = top ? 40 : mid ? 28 : 14;
  ctx.save();
  const pass = /** @type {[number, number, number, string][]} */ ([
    [0, 0, bloom * beat, DIVINE.gold],
    [2, 0, 0, DIVINE.gold],
    [-2, 0, 0, DIVINE.gold],
    [0, 2, 0, DIVINE.gold],
    [0, -2, 0, DIVINE.pale],
  ]);
  if (top) {
    pass.push([0, 0, 0, DIVINE.pale], [3, 0, 0, DIVINE.pale], [-3, 0, 0, DIVINE.pale], [0, 0, 12 * beat, '#fffdf0']);
    pass.push([0, -3, 0, DIVINE.gold], [0, 3, 0, DIVINE.pale]);
  } else if (mid) pass.push([0, 0, 0, DIVINE.pale], [0, 0, 8 * beat, DIVINE.gold]);
  for (const [x, y, blur, colour] of pass) {
    ctx.shadowColor = colour;
    ctx.shadowBlur = blur * ZS;
    ctx.shadowOffsetX = x * ZS;
    ctx.shadowOffsetY = y * ZS;
    renderWeaponRig(o, look, rig, 1);
  }
  ctx.restore();
}
/** The key of their own (Q): a Cleric's Melee Divinity, a Nun's queued prayers. */
function divineKey(m) {
  // a guest's host does it
  if (divineGuest()) return (mpLatchInputEdge(512), true);
  if (m.c.rite === 'nun') {
    if (stopPrayer(m, 'Prayer stopped')) return true;
    const why = startPrayer(m);
    if (why && m === ctrl) denyBarrier(m, why);
    return !why;
  }
  return setDivinity(m, !m.divinity);
}

// ---------- Divine Barrier ----------
// Straight pieces half a tile long, each from the end of the last one. Each is an entry of `forts` (kind 'barrier'), so
// enemies path round it, break it and blow it up like anything built. Nobody repairs it, and it never grows.
/** The barriers standing: { by, segs, left, end }. `end` is where the next piece would start, while it is painted. */
let barriers = /** @type {any[]} */ ([]);
const barrierOf = m => barriers.find(b => b.by === m) || null;
const barrierWait = m => m.barrierCd || 0;
/** A barrier's numbers for m. */
function barrierSpec(m) {
  const s = spellAs(m, 'divine_barrier'),
    P = PSK();
  return {
    ...s,
    health: s.health * (1 + (pathHas(m, 'thickerBarrier') ? P.thickerBarrier.health : 0)),
    duration: s.duration + (pathHas(m, 'lastingBarrier') ? P.lastingBarrier.seconds : 0),
    cooldown: s.cooldown - (pathHas(m, 'readyBarrier') ? P.readyBarrier.cooldown : 0),
  };
}
/** Why m can't raise one now, or ''. */
function barrierBlocked(m) {
  if (barrierOf(m)) return 'One barrier at a time';
  if (barrierWait(m) > 0) return SP.divine_barrier.name + ': ' + Math.ceil(barrierWait(m)) + 's';
  return canPayMana(m, spellAs(m, 'divine_barrier').mana) ? '' : 'Not enough mana';
}
/** Why no piece can stand from a to b, or ''. */
function barrierRoom(m, a, b) {
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2,
    half = SP.divine_barrier.thickness / 2;
  for (const p of [a, b, { x, y }]) {
    const tx = Math.floor(p.x),
      ty = Math.floor(p.y);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH || solid(tx, ty) || map[ty * MW + tx] === 11) return 'No room there';
    if (Math.abs(elevAt(tx, ty) - elevAt(Math.floor(a.x), Math.floor(a.y))) > 0.3) return 'No room there';
  }
  if (!los(m.x, m.y, x, y)) return 'Out of sight';
  if (ents.some(e => e.hp > 0 && segDist(e.x, e.y, a.x, a.y, b.x, b.y) < e.r + half)) return 'An enemy is in the way';
  return '';
}
/** One piece from a to b, in `forts` and on every tile it touches. */
function barrierPiece(m, a, b, hp) {
  const x = (a.x + b.x) / 2,
    y = (a.y + b.y) / 2,
    dx = b.x - a.x,
    dy = b.y - a.y,
    s = SP.divine_barrier,
    f = {
      kind: 'barrier',
      mat: 'wood',
      d: { height: 46, thickness: s.thickness, top: 1, blocksParty: false, blocksShots: true, color: DIVINE.gold },
      x,
      y,
      aim: Math.atan2(dy, dx),
      hp,
      maxhp: hp,
      grade: 1,
      look: 1,
      cd: 0,
      built: true,
      effort: 1,
      effortMax: 1,
      turn: null,
      up: null,
      owed: 0,
      // arms reach half as far as they say (fortPen), and these never join a neighbour
      arms: [
        [dx, dy],
        [-dx, -dy],
      ],
      cells: [...new Set([{ x, y }, a, b].map(fortTile))],
      by: m,
      born: time,
      field: { left: 0, idle: 0 },
    };
  addFort(f);
  return f;
}
/** Raise a piece from a to b for m: the first one pays for the barrier and starts its time. '' or why not. */
function raiseBarrier(m, a, b) {
  const S = barrierSpec(m);
  let B = barrierOf(m);
  if (B && (!B.end || B.segs.length >= S.segments)) return 'That is all of it';
  const why = (!B && barrierBlocked(m)) || barrierRoom(m, a, b);
  if (why) return why;
  // every piece is paid for
  if (!payMana(m, S.mana)) return 'Not enough mana';
  if (!B) {
    barriers.push((B = { by: m, segs: [], left: S.duration, cooldown: S.cooldown, end: a }));
    waveActed(m);
    practice(m, 'divine_barrier');
  }
  B.segs.push(barrierPiece(m, a, b, S.health));
  B.end = b;
  sfx('firewall', b);
  return '';
}
/** The barrier of someone painting: pieces follow the cursor, half a tile at a time. A plain click puts one across. */
function paintBarrier(m, H) {
  const S = spellAs(m, 'divine_barrier'),
    B = barrierOf(m),
    P = m.barrierPen,
    held = H && H.id === 'divine_barrier' && H.held;
  if (!held) {
    m.barrierPen = null;
    if (B) B.end = null; // finished: it can't be added to
    if (P && !B && !P.said) denyBarrier(m, raiseAcross(m, P.x, P.y, 1));
    return;
  }
  const at = clampToRange(m, H.x, H.y, S.range);
  if (!P) {
    const why = barrierBlocked(m);
    m.barrierPen = { x: at.x, y: at.y, said: !!why };
    if (why) denyBarrier(m, why);
    return;
  }
  if (P.said || (B && !B.end)) return;
  for (let n = 0; n < S.segments; n++) {
    const from = (barrierOf(m) || {}).end || P,
      far = Math.hypot(at.x - from.x, at.y - from.y);
    if (far < S.segment) return;
    const to = {
      x: from.x + ((at.x - from.x) / far) * S.segment,
      y: from.y + ((at.y - from.y) / far) * S.segment,
    };
    const why = raiseBarrier(m, from, to);
    if (why === 'Not enough mana') {
      P.said = true;
      denyBarrier(m, why);
    }
    if (why) return; // no room yet: it goes on from there once the cursor finds some
  }
}
function denyBarrier(m, why) {
  if (!why || m !== ctrl) return;
  say(m, why, '#8c8578', 0.8);
  sfx('ui_denied');
}
/** n pieces in a row, or as many as there is mana for, with (x, y) in the middle, across the way m looks at it. '' or why not. */
function raiseAcross(m, x, y, n) {
  n = Math.max(1, Math.min(n, Math.floor(m.mana / manaCostOf(m, spellAs(m, 'divine_barrier').mana))));
  const L = SP.divine_barrier.segment,
    a = Math.atan2(y - m.y, x - m.x) + Math.PI / 2,
    at = k => ({ x: x + Math.cos(a) * (k - n / 2) * L, y: y + Math.sin(a) * (k - n / 2) * L });
  let why = '';
  for (let k = 0; k < n && !why; k++) why = raiseBarrier(m, at(k), at(k + 1));
  const B = barrierOf(m);
  if (B) B.end = null;
  return B ? '' : why;
}
/** A barrier has gone: the wait for the next one starts now. */
function endBarrier(B) {
  barriers = barriers.filter(o => o !== B);
  for (const f of B.segs) if (forts.includes(f)) barrierShards(f);
  for (const f of B.segs) if (forts.includes(f)) removeFort(f);
  B.by.barrierCd = B.cooldown;
}
function barrierShards(f) {
  const z = fortBase(f);
  for (let i = 0; i < 6; i++)
    fxAdd({ kind: 'mote', x: f.x, y: f.y, gz: z, z: fxRand(4, 24), vx: fxRand(-1, 1), vy: fxRand(-1, 1), vz: fxRand(10, 60), sz: fxRand(3, 6), c: i % 2 ? DIVINE.pale : DIVINE.gold, t: 0.5, dur: 0.5 }); // prettier-ignore
}
/** Once a frame, whoever raised them and wherever they are. */
function tickBarriers(dt) {
  for (const B of barriers.slice()) {
    B.left -= dt;
    if (B.left <= 0 || !B.segs.some(f => forts.includes(f))) endBarrier(B);
  }
}
/** A piece is hurt: bosses break through faster, and nothing an Engineer does helps it. */
const barrierHurt = (f, dmg, e) => (e && pathBoss(e) ? dmg * SP.divine_barrier.bossDamage : dmg);

// ---------- prayers ----------
// The Nun queues up to three, each once, then prays: the circle stays where she began, and whoever stands in it when
// she is done gets all of them. m.prayers holds the queue, m.pray the prayer under way.
const PRAY = D.prayer;
const isPrayer = id => !!(SP[id] && SP[id].prayer);
const prayersOf = m => m.prayers || (m.prayers = []);
/** Put a prayer in the queue, or take it out again. False when there is no room or it isn't known. */
function queuePrayer(m, id) {
  const L = prayersOf(m),
    at = L.indexOf(id);
  if (m.pray || !isPrayer(id) || !spellKnown(m, id)) return false;
  if (at >= 0) L.splice(at, 1);
  else if (L.length < PRAY.max) L.push(id);
  else {
    if (m === ctrl) say(m, PRAY.max + ' prayers at most', '#b8b0a0', 0.9);
    return false;
  }
  return true;
}
/** Seconds the prayers in `list` take m together. */
function prayerTime(m, list) {
  if (!list.length) return 0;
  const blessing = list.some(id => SP[id].buff),
    K = PSK(),
    base = blessing
      ? PRAY.buffBase - (pathHas(m, 'quickGrace') ? K.quickGrace.base : 0)
      : PRAY.restoreBase -
        (pathHas(m, 'quickRestoration') ? K.quickRestoration.base : 0) -
        (pathHas(m, 'swiftRestoration') ? K.swiftRestoration.base : 0);
  return Math.min(PRAY.cap, base * 2 ** (list.length - 1));
}
const prayerMana = (m, list) => list.reduce((sum, id) => sum + manaCostOf(m, spellAs(m, id).mana), 0);
/** '6 S · 40 MP': what the queue takes. */
const prayerCost = m =>
  +prayerTime(m, prayersOf(m)).toFixed(1) + ' S · ' + Math.round(prayerMana(m, prayersOf(m))) + ' MP';
/** How far from her the circle reaches: as far as the widest of the prayers. */
const prayerRadius = (m, list) => Math.max(...list.map(id => spellAs(m, id).radius));
/** Hits a Divine Shield from m takes. */
const shieldHits = m =>
  PRAY.shieldHits.reduce((n, [level, hits]) => (m.level >= level ? hits : n), 1) +
  (pathHas(m, 'strongerShield') ? PSK().strongerShield.hits : 0);
/** Begin the queued prayers. '' when she does, else why not. */
function startPrayer(m) {
  const list = prayersOf(m).filter(id => spellKnown(m, id));
  if (m.pray) return 'Already praying';
  if (m.hp <= 0 || m.stunT > 0) return 'Not now';
  if (!list.length) return touchOn ? 'Choose prayers first' : 'Choose prayers first (' + keyName(KB.ability) + ')';
  if (m.mana < prayerMana(m, list)) return 'Not enough mana';
  m.atk = null;
  m.blocking = m.sliding = m.sprint = false;
  m.pray = { list, t: 0, dur: prayerTime(m, list), x: m.x, y: m.y, z: m.z || 0, r: prayerRadius(m, list) };
  sfx('clerical', m);
  return '';
}
/** Right click: stop, yours or a guest's. */
function quitPrayer() {
  if (ctrl.pray && divineGuest()) mpLatchInputEdge(512);
  else stopPrayer(ctrl, 'Prayer stopped');
}
/** Stop praying with nothing spent. The queue stays. */
function stopPrayer(m, why = '') {
  if (!m.pray) return false;
  m.pray = null;
  if (why) say(m, why, '#e9a08a', 1);
  return true;
}
const inPrayer = (P, p) => p.hp > 0 && Math.hypot(p.x - P.x, p.y - P.y) <= P.r;
function tickPrayer(m, dt, H) {
  const P = m.pray;
  if (H && !H.held) m.prayHeld = false;
  if (!P) {
    if (H && H.held && isPrayer(H.id) && !m.prayHeld) {
      m.prayHeld = true;
      const why = startPrayer(m);
      if (why && m === ctrl) denyBarrier(m, why);
    }
    return;
  }
  // a step too far from where she knelt, a swing or a guard ends it
  if (Math.hypot(m.x - P.x, m.y - P.y) > PRAY.slack || m.atk || m.blocking || m.stunT > 0) {
    stopPrayer(m, 'Prayer stopped');
    return;
  }
  P.t += dt;
  m.lastCast = time;
  if (P.t >= P.dur) finishPrayer(m, P);
}
function finishPrayer(m, P) {
  m.pray = null;
  if (!payMana(m, prayerMana(m, P.list))) return say(m, 'Not enough mana', '#8c8578', 0.9);
  for (const p of party) if (inPrayer(P, p)) for (const id of P.list) answerPrayer(m, p, id);
  for (const id of P.list) practice(m, id);
  m.prayers = [];
  m.prayed = (m.prayed || 0) + 1;
  sfx('clerical', m);
  powerPrayerBurst(P.x, P.y, P.z, P.r, prayerLook(m, P.list));
}
/** One prayer of m's, answered for p. */
function answerPrayer(m, p, id) {
  const s = spellAs(m, id),
    more = pathHas(m, 'fullerRestoration') ? PSK().fullerRestoration.share : 0;
  if (s.restores === 'health') {
    const give = p.maxhp * (s.share + more),
      got = canMend(m, p) ? Math.min(p.maxhp - p.hp, give) : 0;
    p.hp += got;
    spareHeal(m, p, give - got);
    healXp(m, got, p);
    spikeCleanse(m, p);
    if (got >= 1) texts.push({ x: p.x, y: p.y, z: 1.35, s: '+' + fmtNum(shown(got, p)), c: DIVINE.gold, t: 0.9 });
  } else if (s.restores === 'mana') {
    // never her own, or she could pray her mana back for ever
    if (p !== m && p.c.mana > 0) p.mana = Math.min(maxMana(p), p.mana + maxMana(p) * (s.share + more));
    waveActed(m);
  } else if (s.restores === 'stamina') {
    p.sta = Math.min(maxSta(p), p.sta + maxSta(p) * (s.share + more));
    waveActed(m);
  } else {
    // praying again starts the time over; the same blessing twice is still one
    p.buffs = p.buffs || {};
    p.buffs[s.buff] = {
      v: s.buff === 'divineShield' ? shieldHits(m) : 1 + s.bonus,
      t: s.duration + (pathHas(m, 'lastingGrace') ? PSK().lastingGrace.seconds : 0),
      by: m,
    };
    if (s.buff === 'maxHealth') growHealth(p, s.bonus);
    waveActed(m);
  }
}
/** Max health grows by this share of what it is without a blessing; 0 takes the blessing back. Hurt stays as hurt. */
function growHealth(p, share) {
  const plain = p.maxhp - (p.prayHp || 0),
    part = p.hp / p.maxhp;
  p.prayHp = Math.round(plain * share);
  p.maxhp = plain + p.prayHp;
  p.hp = p.hp > 0 ? Math.max(1, part * p.maxhp) : p.hp;
}
const BLESSINGS = ['maxStamina', 'staminaGain', 'maxHealth', 'divineShield', 'maxMana'];
/** The blessings on p right now: { k, v, t }. */
const blessingsOn = p => BLESSINGS.filter(k => buffVal(p, k)).map(k => ({ k, v: p.buffs[k].v, t: p.buffs[k].t }));
function tickBlessings(p) {
  if (p.prayHp && !buffVal(p, 'maxHealth')) growHealth(p, 0);
}
/** Someone went down: no blessing outlasts that. */
function endBlessings(p) {
  stopPrayer(p);
  dropOffense(p);
  for (const k of BLESSINGS) if (p.buffs) delete p.buffs[k];
  tickBlessings(p);
}
/** An enemy's hit on p: true when a Divine Shield took it. Any other hit ends a prayer. */
function prayerHit(p, src, att) {
  if (!att || att.team !== 'enemy' || src === p) return false;
  if (buffVal(p, 'divineShield')) {
    const b = p.buffs.divineShield;
    if (--b.v <= 0) delete p.buffs.divineShield;
    sfx('block', p);
    fx.push({ kind: 'ring', x: p.x, y: p.y, r: 0.8, t: 0.3, c: DIVINE.gold });
    say(p, 'Blocked', DIVINE.gold, 0.7);
    return true;
  }
  stopPrayer(p, 'Prayer broken');
  if (p.cast && p.cast.id === 'void_circle') dropCharge(p, 'Interrupted');
  return false;
}
/** The prayer a companion with nothing to fight should stand in, or null. */
function prayerToJoin(m) {
  let best = null;
  for (const p of party)
    if (p !== m && p.pray && p.hp > 0 && dist(p, m) < PRAY.join && (!best || dist(p, m) < dist(best, m))) best = p;
  return best;
}
/** A companion out of the fight walks into the circle and stays there. True when they had that to do. */
function aiJoinPrayer(m, sp, dt) {
  const n = prayerToJoin(m);
  if (!n || nearestFoe(m, 9)) return false;
  m.blocking = false;
  const P = n.pray;
  if (Math.hypot(m.x - P.x, m.y - P.y) > Math.min(P.r - 0.5, P.r * 0.7)) aiWalkTo(m, n, sp, dt);
  else if (Math.hypot(m.x - P.x, m.y - P.y) > 0.01) m.face = Math.atan2(P.y - m.y, P.x - m.x);
  return true;
}

// ---------- every frame ----------
function tickDivine(m, dt) {
  if (!m.c.clerical) return;
  const H = divineHand(m);
  if (H && H.held && H.id === 'heal') healTick(m, H.who, dt);
  // a companion out of reach of anyone lets it go out
  if (m.ai && m.divinity && !nearestFoe(m, 4)) setDivinity(m, false);
  tickDivinity(m, dt);
  if (m.barrierCd > 0) m.barrierCd = Math.max(0, m.barrierCd - dt);
  if (m.c.rite === 'cleric') paintBarrier(m, H);
  else if (m.c.rite === 'nun') {
    tickPrayer(m, dt, H);
    tickOffense(m, dt, H);
  }
}

// ---------- drawing ----------
/** Gold fire round a Cleric with Melee Divinity on. */
function drawDivinityAura(m) {
  const look = spellLook(m, 'melee_divinity'),
    top = look >= 3,
    mid = look >= 2;
  drawHolyAura(m, top ? 1 : mid ? 0.88 : 0.7, look);
  if (!vis[Math.floor(m.y) * MW + Math.floor(m.x)]) return;
  groundRing(
    m.x,
    m.y,
    m.z || 0,
    m.r + (top ? 0.3 : mid ? 0.24 : 0.18),
    DIVINE.gold,
    top ? 0.28 : mid ? 0.2 : 0.14,
    top ? 3.8 : mid ? 3 : 2.2
  );
  if (top) groundRing(m.x, m.y, m.z || 0, m.r + 0.12, DIVINE.pale, 0.18, 1.6);
}
/** The yellow light round someone the magic is on. k: how strong, 0 to 1. */
function drawHolyAura(p, k = 1, look = 1) {
  if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) return;
  const top = look >= 3,
    mid = look >= 2,
    s = toScreenZ(p.x, p.y, p.z || 0),
    beat = 0.85 + 0.15 * Math.sin(time * 4 + p.x);
  drawGlow(s.x, s.y - 20 * ZS, (top ? 58 : mid ? 52 : 46) * ZS * beat, GLOW_GOLD, (top ? 0.52 : mid ? 0.46 : 0.4) * k);
  groundRing(p.x, p.y, p.z || 0, p.r + (top ? 0.2 : 0.16), DIVINE.gold, (top ? 0.22 : 0.16) * k, top ? 2.5 : 2);
  ctx.save();
  drawRisingLights(s.x, s.y - 2, (top ? 22 : 17) * ZS, top ? 8 : mid ? 7 : 6, DIVINE.pale);
  ctx.restore();
}
/** A full shield from Divine Shield: a turning hex round the ally. */
function drawDivineShield(p, look) {
  if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) return;
  const top = look >= 3,
    mid = look >= 2,
    z = p.z || 0,
    s = toScreenZ(p.x, p.y, z),
    beat = 0.85 + 0.15 * Math.sin(time * 4 + p.y),
    pts = i => {
      const a = (i / 6) * Math.PI * 2 + time * (top ? 0.45 : 0.35),
        q = toScreenZ(p.x + Math.cos(a) * (p.r + 0.22), p.y + Math.sin(a) * (p.r + 0.22), z);
      return { x: q.x, y: q.y };
    };
  ctx.save();
  ctx.globalAlpha = (top ? 0.75 : mid ? 0.62 : 0.5) * beat;
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = (top ? 3 : mid ? 2.6 : 2.2) * ZS;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const q = pts(i);
    if (i) ctx.lineTo(q.x, q.y);
    else ctx.moveTo(q.x, q.y);
  }
  ctx.stroke();
  if (top) {
    ctx.globalAlpha = 0.35 * beat;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const q = pts(i + 3);
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    }
    ctx.stroke();
  }
  drawGlow(s.x, s.y - 16 * ZS, (top ? 44 : 36) * ZS, GLOW_GOLD, top ? 0.32 : 0.24);
  ctx.restore();
}
/** The light flowing from a healer to the one they heal. */
function drawHealStream(m, p) {
  const look = spellLook(m, 'heal'),
    top = look >= 3,
    mid = look >= 2,
    a = toScreenZ(m.x, m.y, m.z || 0),
    b = toScreenZ(p.x, p.y, p.z || 0),
    lift = (top ? 26 : mid ? 24 : 22) * ZS,
    bow = Math.min(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.16) * ZS,
    at = (k, side) => ({
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k - lift - Math.sin(k * Math.PI) * bow + side * Math.sin(k * 9 - time * 7) * Math.sin(k * Math.PI) * 7 * ZS, // prettier-ignore
    });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [side, width, colour, alpha] of /** @type {[number, number, string, number][]} */ ([
    [0, top ? 18 : mid ? 16 : 13, DIVINE.gold, top ? 0.28 : 0.22],
    [1, top ? 4 : 3, DIVINE.gold, 0.9],
    [-1, top ? 3 : 2, DIVINE.pale, 0.9],
  ])) {
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) {
      const q = at(i / 16, side);
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width * ZS;
    ctx.stroke();
  }
  ctx.restore();
  // motes carried along it, always from the healer to the healed
  const motes = top ? 9 : mid ? 8 : 7;
  for (let i = 0; i < motes; i++) {
    const k = (time * 0.9 + i / motes) % 1,
      q = at(k, i % 2 ? 1 : -1);
    drawGlow(q.x, q.y, (top ? 14 : 11) * ZS, GLOW_GOLD, 0.9 * Math.sin(k * Math.PI));
  }
  drawGlow(b.x, b.y - 10 * ZS, (top ? 38 : mid ? 30 : 22) * ZS, GLOW_GOLD, top ? 0.42 : mid ? 0.32 : 0.24);
  if (top && Math.sin(time * 2.2 + p.x) > 0.94) powerHealHalos(p.x, p.y, p.z || 0);
}
/** The reach of the Heal in your hand, and the one it would go to. */
function drawHealAim() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || ctrl.hand !== 'spell' || ctrl.spell !== 'heal' || !handsFree())
    return;
  const R = healReach(ctrl),
    p = clericalAllyHover();
  ctx.save();
  ctx.globalAlpha = 0.35;
  groundRing(ctrl.x, ctrl.y, groundZ(ctrl), R, DIVINE.gold, 0, 1.5);
  ctx.restore();
  if (!p || healingNow(ctrl) === p) return;
  const near = dist(ctrl, p) <= R,
    s = toScreenZ(p.x, p.y, p.z || 0);
  groundRing(p.x, p.y, p.z || 0, p.r + 0.16, near ? DIVINE.gold : '#c63d3d', 0, 2);
  drawUiTag(
    s.x,
    s.y - 62 * ZS,
    !near ? 'Out of reach' : canMend(ctrl, p) ? touchWords('Hold left click: heal') : 'Unhurt'
  );
}
/** One piece: a low sheet of yellow light with bright edges, which cracks and thins as its health goes. */
function drawBarrierPiece(f) {
  const look = spellLook(f.by, 'divine_barrier'),
    top = look >= 3,
    mid = look >= 2,
    [dx, dy] = f.arms[0],
    z = fortBase(f),
    part = clamp(f.hp / f.maxhp, 0, 1),
    rise = Math.min(1, (time - f.born) / 0.18 || 0),
    height = f.d.height * (top ? 1.22 : mid ? 1.1 : 1),
    H = height * ZS * (rise < 0 ? 1 : rise),
    a = toScreenZ(f.x - dx / 2, f.y - dy / 2, z),
    b = toScreenZ(f.x + dx / 2, f.y + dy / 2, z),
    B = barriers.find(o => o.segs.includes(f)),
    fading = B && B.left < 3 ? 0.55 + 0.45 * Math.abs(Math.sin(time * 6)) : 1,
    beat = 0.85 + 0.15 * Math.sin(time * 3 + f.x * 2 + f.y),
    light = (0.35 + 0.65 * part) * fading;
  if (f.flash > 0) f.flash -= 1 / 60;
  drawGlow(
    (a.x + b.x) / 2,
    (a.y + b.y) / 2 - H * 0.5,
    (top ? 52 : mid ? 46 : 40) * ZS,
    GLOW_GOLD,
    (top ? 0.62 : 0.5) * beat * light
  );
  // a point on the face: k along the piece, h up it
  const at = (k, h) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - H * h }),
    // a standing hexagon, shrunk toward the middle by `in`
    hex = shrink =>
      [[0.5, 1], [1, 0.76], [1, 0.24], [0.5, 0], [0, 0.24], [0, 0.76]].map(([k, h]) => at(0.5 + (k - 0.5) * shrink, 0.5 + (h - 0.5) * shrink)), // prettier-ignore
    path = pts => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
    };
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  const fill = ctx.createLinearGradient(0, Math.min(a.y, b.y) - H, 0, Math.max(a.y, b.y));
  fill.addColorStop(0, top ? 'rgba(255,246,210,0.42)' : 'rgba(255,242,176,0.35)');
  fill.addColorStop(1, top ? 'rgba(255,215,96,0.82)' : 'rgba(255,207,90,0.75)');
  ctx.globalAlpha = (f.flash > 0 ? 1 : 0.9) * light;
  path(hex(top ? 1.12 : 1.08));
  ctx.fillStyle = f.flash > 0 ? '#fffdf0' : fill;
  ctx.fill();
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = (top ? 3.2 : mid ? 2.8 : 2.5) * ZS;
  ctx.stroke();
  path(hex(top ? 0.72 : 0.62));
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = (top ? 2 : 1.5) * ZS;
  ctx.stroke();
  if (top) {
    path(hex(0.42));
    ctx.strokeStyle = 'rgba(255,255,240,0.55)';
    ctx.lineWidth = 1.1 * ZS;
    ctx.stroke();
  }
  // cracks: one more for every quarter of its health lost
  ctx.strokeStyle = 'rgba(110,70,10,0.8)';
  ctx.lineWidth = 1.2 * ZS;
  for (let i = 0; i < Math.floor((1 - part) * 4); i++) {
    const k = ((i * 0.37 + 0.2) % 0.6) + 0.2;
    ctx.beginPath();
    for (const [dk, h] of [
      [0, 0.82],
      [0.12, 0.6],
      [-0.08, 0.4],
      [0.05, 0.18],
    ]) {
      // prettier-ignore
      const p = at(k + dk, h);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
/** The reach of the barrier in your hand, and where a click would put it. */
function drawBarrierAim() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || ctrl.hand !== 'spell' || ctrl.spell !== 'divine_barrier') return;
  if (!handsFree()) return;
  const S = spellAs(ctrl, 'divine_barrier'),
    B = barrierOf(ctrl);
  ctx.save();
  ctx.globalAlpha = 0.35;
  groundRing(ctrl.x, ctrl.y, groundZ(ctrl), S.range, DIVINE.gold, 0, 1.5);
  ctx.restore();
  if (B && !B.end) return;
  const c = clampToRange(ctrl, mouse.wx, mouse.wy, S.range),
    why = B ? '' : barrierBlocked(ctrl),
    a = Math.atan2(c.y - ctrl.y, c.x - ctrl.x) + Math.PI / 2,
    z = targetFloorZAt(c.x, c.y),
    end = k => toScreenZ(c.x + (Math.cos(a) * S.segment * k) / 2, c.y + (Math.sin(a) * S.segment * k) / 2, z),
    s = toScreenZ(c.x, c.y, z),
    [p, q] = [end(-1), end(1)];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = why ? '#c63d3d' : DIVINE.gold;
  ctx.lineWidth = 5 * ZS;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
  ctx.stroke();
  ctx.restore();
  drawUiTag(
    s.x,
    s.y + 24,
    B ? S.segments - B.segs.length + ' left · ' + S.mana + ' MP each' : why || touchWords('Hold left click and draw')
  );
}
/** The circle of a prayer: a seal that draws itself as the prayer goes on, with light rising from it. */
function drawPrayerCircle(P, look) {
  const top = look >= 3,
    mid = look >= 2,
    part = clamp(P.t / P.dur, 0, 1),
    at = (a, r) => toScreenZ(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, P.z),
    beat = 0.85 + 0.15 * Math.sin(time * 3),
    line = (pts, colour, width, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * ZS;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    };
  groundRing(P.x, P.y, P.z, P.r, DIVINE.gold, (top ? 0.18 : 0.13) * beat, top ? 3.6 : 3);
  groundRing(P.x, P.y, P.z, P.r * 0.88, DIVINE.gold, 0, top ? 1.5 : 1.2);
  groundRing(P.x, P.y, P.z, P.r * (top ? 0.45 : 0.4), DIVINE.pale, top ? 0.14 : 0.1, top ? 1.8 : 1.5);
  if (top) groundRing(P.x, P.y, P.z, P.r * 0.2, '#fffdf0', 0.12, 1);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  // two squares turning against each other make an eight-pointed star
  for (const way of [1, -1])
    line(
      [0, 1, 2, 3, 4].map(i => at(time * 0.25 * way + (i * Math.PI) / 2, P.r * 0.88)),
      DIVINE.gold,
      top ? 2 : mid ? 1.7 : 1.5,
      top ? 0.75 : 0.65
    );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - time * 0.12;
    line([at(a, P.r * 0.4), at(a, P.r * (top ? 0.56 : 0.52))], DIVINE.pale, top ? 2.6 : 2, top ? 0.88 : 0.8);
  }
  // how far along it is, round the rim
  const n = Math.ceil(part * 48);
  if (n) line(Array.from({ length: n + 1 }, (_, i) => at(-Math.PI / 2 + (Math.min(part, i / 48) * Math.PI * 2), P.r)), DIVINE.pale, top ? 6 : 5, 0.95); // prettier-ignore
  ctx.restore();
}
/** The circles on the ground, under everyone who stands in them (js/12-render.js). */
function drawDivineGround() {
  for (const m of party) if (m.pray && m.hp > 0) drawPrayerCircle(m.pray, prayerLook(m, m.pray.list));
  drawSmiteGround();
  drawVoidGround();
}
/** The light that rises out of a prayer's circle, over them. */
function drawPrayerLight(P, look) {
  const top = look >= 3,
    mid = look >= 2,
    c = toScreenZ(P.x, P.y, P.z);
  drawGlow(c.x, c.y, P.r * (top ? 78 : mid ? 70 : 62) * ZS, GLOW_GOLD, top ? 0.3 : 0.22);
  ctx.save();
  const n = top ? 12 : mid ? 10 : 9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4,
      r = P.r * Math.sqrt((i + 0.5) / n) * 0.95,
      q = toScreenZ(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, P.z);
    drawRisingLights(q.x, q.y, (top ? 12 : 9) * ZS, top ? 3 : 2, DIVINE.pale);
  }
  ctx.restore();
}
/** Over the world, under the HUD. */
function drawDivine() {
  for (const m of party) if (m.hp > 0 && divinityOn(m)) drawDivinityAura(m);
  for (const m of party) {
    if (m.pray && m.hp > 0) drawPrayerLight(m.pray, prayerLook(m, m.pray.list));
    if (m.hp > 0 && buffVal(m, 'divineShield')) {
      const by = m.buffs.divineShield.by;
      drawDivineShield(m, by ? spellLook(by, 'divine_shield') : 1);
    }
  }
  for (const m of party) {
    const healLook = spellLook(m, 'heal');
    if (m.hp > 0 && m.pray) drawHolyAura(m, 1, prayerLook(m, m.pray.list));
    else if (m.hp > 0 && blessingsOn(m).length) drawHolyAura(m, 0.45, healLook);
    const p = m.hp > 0 && healingNow(m);
    if (!p) continue;
    drawHolyAura(m, 0.6, healLook);
    if (p === m) continue;
    drawHolyAura(p, 1, healLook);
    drawHealStream(m, p);
  }
  drawOffense();
  drawHealAim();
  drawBarrierAim();
}

// ---------- what you have on, above the belt ----------
const PRAYER_SHORT = {
  maxStamina: 'Stamina',
  staminaGain: 'Breath',
  maxHealth: 'Health',
  divineShield: 'Shield',
  maxMana: 'Mana',
};
/** The strip of a Cleric or a Nun: Divinity and the barrier, or the three places of the queue and how far it is. */
function drawDivineHud() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || buildOn || invOpen || skillsOpen || memOpen || dialogue) return;
  const w = touchOn ? 190 : 330,
    h = 28,
    x = Math.round(beltLeft() + (beltWidth() - w) / 2),
    y = beltTop() - h - 8,
    cells = divineCells(ctrl),
    on = blessingsOn(ctrl);
  ctx.save();
  if (cells.length) {
    const cw = (w - 6) / cells.length;
    drawSlate(x, y, w, h);
    ctx.textAlign = 'center';
    cells.forEach((c, i) => {
      const cx = x + 3 + i * cw;
      ctx.fillStyle = UI.lift;
      ctx.fillRect(cx + 2, y + 4, cw - 4, h - 8);
      if (c.part) {
        ctx.fillStyle = UI.line;
        ctx.fillRect(cx + 2, y + 4, (cw - 4) * clamp(c.part, 0, 1), h - 8);
      }
      if (c.on) {
        ctx.fillStyle = UI.paper;
        ctx.fillRect(cx + 2, y + h - 6, cw - 4, 2);
      }
      ctx.font = uiText(touchOn ? 10 : 12, c.on);
      ctx.fillStyle = c.on ? UI.paper : UI.muted;
      if (c.id) drawSpellIcon(c.id, cx + 13, y + h / 2, 18);
      const pic = c.id ? 20 : 0;
      ctx.fillText(c.text, cx + pic + (cw - pic) / 2, y + 18, cw - pic - 8);
    });
  }
  const P = ctrl.pray,
    note = P
      ? 'Praying   ' + Math.ceil(P.dur - P.t) + 's'
      : offenseNote(ctrl)
        ? offenseNote(ctrl)
        : cells.length && prayersOf(ctrl).length
          ? prayerCost(ctrl) + (touchOn ? '' : '   ' + keyName(KB.ultimate) + ': pray')
          : '';
  let ty = y + (cells.length || isMageMusketeer(ctrl) ? -14 : 14);
  if (note) {
    drawUiTag(x + w / 2, ty, note, {});
    ty -= 24;
  }
  if (on.length)
    drawUiTag(x + w / 2, ty, on.map(b => PRAYER_SHORT[b.k] + (b.k === 'divineShield' ? ' ×' + b.v : '') + ' ' + Math.ceil(b.t) + 's').join('   '), {}); // prettier-ignore
  ctx.restore();
}
/** What stands in the strip: { text, on, part }. Nothing while there is nothing to tell. */
function divineCells(m) {
  if (m.c.rite === 'nun') {
    const P = m.pray,
      L = P ? P.list : prayersOf(m);
    if (!L.length && !(m.hand === 'spell' && isPrayer(m.spell))) return [];
    return Array.from({ length: PRAY.max }, (_, i) => ({
      id: L[i] || '',
      text: L[i] ? SP[L[i]].name : '·',
      on: !!L[i],
      part: P && L[i] ? P.t / P.dur : 0,
    }));
  }
  if (m.c.rite !== 'cleric') return [];
  const B = barrierOf(m),
    wait = barrierWait(m);
  if (!m.divinity && !B && !wait) return [];
  return [
    { id: 'melee_divinity', text: m.divinity ? 'Divinity on' : 'Divinity off', on: !!m.divinity, part: 0 },
    B
      ? { id: 'divine_barrier', text: 'Barrier ' + Math.ceil(B.left) + 's', on: true, part: B.left / barrierSpec(m).duration }
      : { id: 'divine_barrier', text: wait ? 'Barrier in ' + Math.ceil(wait) + 's' : 'Barrier ready', on: false, part: wait ? 1 - wait / barrierSpec(m).cooldown : 0 }, // prettier-ignore
  ];
}
/** The Codex preview: show one of these spells at work (js/73-codex-preview.js). */
function showDivine(m, id, x, y) {
  if (id === 'heal') {
    if (m.hp > m.maxhp * 0.9) m.hp = m.maxhp * 0.4;
    healTick(m, m, 1);
  } else if (isOffense(id)) {
    m.spellCd = {};
    if (id === 'angel_summon') summonAngel(m, x, y);
    else m.cast = { id, t: 0, x, y, foe: ents.find(e => e.hp > 0 && e.team === 'enemy'), ai: true };
  } else if (isPrayer(id)) {
    if (!m.pray) m.prayers = [id];
    startPrayer(m);
  } else if (id === 'melee_divinity') {
    setDivinity(m, true);
    startSwing(m, 'right');
  } else {
    const c = clampToRange(m, x, y, 2.5);
    if (!barrierOf(m)) m.barrierCd = 0;
    raiseAcross(m, c.x, c.y, SP.divine_barrier.segments);
  }
}

// ---------- co-op (js/61-mp-netcode.js) ----------
/** What a guest's hands do, sent with their keys: spell, button, whom they point at, the queue, prayers they saw end. */
function packDivineInput() {
  const H = ctrl && divineHand(ctrl);
  if (!ctrl || !ctrl.c.clerical) return null;
  return {
    s: H ? H.id : '',
    h: H && H.held ? 1 : 0,
    p: H && H.who ? party.indexOf(H.who) : -1,
    o: H && H.off ? 1 : 0,
    q: prayersOf(ctrl).slice(0, PRAY.max),
    n: ctrl.prayed || 0,
  };
}
/** The host's reading of it, checked like anything else a guest sends. */
function divineHandNet(m) {
  const I = m.netIn,
    V = I && I.div;
  if (!V) return null;
  // a queue from before the last prayer ended is an old one
  if (m.c.rite === 'nun' && !m.pray && V.n === (m.prayed || 0) && Array.isArray(V.q))
    m.prayers = [...new Set(V.q)].filter(id => isPrayer(id) && spellKnown(m, id)).slice(0, PRAY.max);
  if (typeof V.s !== 'string' || !SP[V.s] || !spellKnown(m, V.s)) return null;
  return { id: V.s, held: !!V.h && Number.isFinite(I.ax), x: I.ax, y: I.ay, who: party[V.p] || null, off: !!V.o };
}
const r2 = v => +v.toFixed(2);
/** Everyone's magic for the guests: one row a member, and the barriers with the time they have left. */
function packDivine() {
  return {
    m: party.map(m => {
      const to = healingNow(m),
        P = m.pray,
        on = blessingsOn(m).map(b => [b.k, b.v, r2(b.t)]);
      if (!to && !P && !on.length && !m.c.rite) return 0;
      return [
        to ? party.indexOf(to) : -1,
        m.divinity ? 1 : 0,
        r2(m.barrierCd || 0),
        P ? [P.list, r2(P.t), P.dur, r2(P.x), r2(P.y), r2(P.z), P.r] : 0,
        m.prayed || 0,
        on,
        m.cast ? [m.cast.id, r2(m.cast.t), r2(m.cast.x), r2(m.cast.y)] : 0,
        m.voidDash ? 1 : 0,
        m.spellCd || 0,
      ];
    }),
    g: angels.map(A => [r2(A.x), r2(A.y), r2(A.z), r2(A.dx), r2(A.dy), r2(A.sweep), party.indexOf(A.by), r2(A.left)]),
    b: barriers.map(B => [
      party.indexOf(B.by),
      r2(B.left),
      B.segs.filter(f => forts.includes(f)).map(f => [f.x, f.y, f.arms[0][0], f.arms[0][1], Math.round(f.hp), f.maxhp]),
    ]),
  };
}
function applyDivine(s) {
  if (!s) return;
  party.forEach((m, i) => {
    const [to, lit, cd, P, prayed, on, C, dash, cds] = s.m[i] || [-1, 0, 0, 0, m.prayed || 0, []];
    m.cast = C ? { id: C[0], t: C[1], x: C[2], y: C[3] } : null;
    m.voidDash = dash ? { left: 0 } : null;
    if (cds) m.spellCd = { ...cds };
    m.healing = party[to] ? { to: party[to], at: time } : null;
    m.divinity = !!lit;
    m.barrierCd = cd;
    m.pray = P ? { list: P[0], t: P[1], dur: P[2], x: P[3], y: P[4], z: P[5], r: P[6] } : null;
    if (prayed > (m.prayed || 0)) m.prayers = []; // answered: the places are free again
    m.prayed = prayed;
    m.buffs = m.buffs || {};
    for (const k of BLESSINGS) delete m.buffs[k];
    for (const [k, v, t] of on) m.buffs[k] = { v, t, by: null };
  });
  angels = (s.g || []).map(([x, y, z, dx, dy, sweep, by, left]) => ({ x, y, z, dx, dy, sweep, left, by: party[by] }));
  const was = barriers;
  for (const B of was) for (const f of B.segs) if (forts.includes(f)) removeFort(f);
  barriers = (s.b || [])
    .filter(([by]) => party[by])
    .map(([by, left, segs]) => ({
      by: party[by],
      left,
      end: null,
      cooldown: 0,
      segs: segs.map(([x, y, dx, dy, hp, max]) => {
        const f = barrierPiece(party[by], { x: x - dx / 2, y: y - dy / 2 }, { x: x + dx / 2, y: y + dy / 2 }, max);
        f.hp = hp;
        f.born = -9;
        return f;
      }),
    }));
}
