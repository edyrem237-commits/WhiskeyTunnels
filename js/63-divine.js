// The Cleric's and the Nun's magic: the Heal they share, and the yellow light it all has. What a spell costs and does
// is in data/defaults.json `spells` (a spell with a `rite` belongs to one of them), what the paths add in `pathSkills`.
const DIVINE = { gold: '#ffd95a', pale: '#fff2b0', fade: 0.2 }; // fade: seconds a light lingers after its last tick

/** The numbers of a spell as m casts it: mastery, clerical power, tome and mace in place (js/45-mastery.js). */
const spellAs = (m, id) => withMastery(m, id, () => SP[id]);
/** Nothing else has the mouse. */
const handsFree = () =>
  state === 'play' &&
  !(invOpen || radial || memOpen || orderMenu || skillsOpen || book || buildOn || healRad || dialogue || burst);
/**
 * What the person steering m does with the spell in hand: which spell, whether the button is down, where they point
 * and at whom. Null for companions, and for anyone without a spell in hand.
 * @returns {{ id: string, held: boolean, x: number, y: number, who: any } | null}
 */
function divineHand(m) {
  if (!m.c.rite || m.ai) return null;
  if (m !== ctrl || m.hand !== 'spell') return null;
  return { id: m.spell, held: !!mouse.l && handsFree(), x: mouse.wx, y: mouse.wy, who: clericalAllyHover() };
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
/** What a second of it costs m. Nothing comes back while it burns, or it would never run out. */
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
  m.mana = Math.max(0, m.mana - divinityDrain(m) * dt);
  m.lastCast = time;
  if (m.mana <= 0 || m.hp <= 0) setDivinity(m, false);
}

/** The gold edge round a weapon Divinity burns on, drawn under the weapon itself (js/13-anim.js). */
function drawDivinityOutline(o, look, rig, alpha) {
  if (alpha !== 1) return;
  const beat = 0.8 + 0.2 * Math.sin(time * 5);
  ctx.save();
  for (const [x, y, blur, colour] of /** @type {[number, number, number, string][]} */ ([
    [0, 0, 16 * beat, DIVINE.gold],
    [2, 0, 0, DIVINE.gold],
    [-2, 0, 0, DIVINE.gold],
    [0, 2, 0, DIVINE.gold],
    [0, -2, 0, DIVINE.pale],
  ])) {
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
      d: { height: 26, thickness: s.thickness, top: 1, blocksParty: false, blocksShots: false, color: DIVINE.gold },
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
  if (!B) {
    if (!payMana(m, S.mana)) return 'Not enough mana';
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
    if (raiseBarrier(m, from, to)) return; // no room yet: it goes on from there once the cursor finds some
  }
}
function denyBarrier(m, why) {
  if (!why || m !== ctrl) return;
  say(m, why, '#8c8578', 0.8);
  sfx('ui_denied');
}
/** n pieces in a row, with (x, y) in the middle, across the way m looks at it. '' or why not. */
function raiseAcross(m, x, y, n) {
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
  fxAdd({ kind: 'seal', x: P.x, y: P.y, gz: P.z, r: P.r, t: 1.6, dur: 1.6 });
  fxAdd({ kind: 'pw_beam', x: P.x, y: P.y, gz: P.z, r: 30, h: 320, t: 0.8, dur: 0.8 });
  powerMotes(P.x, P.y, P.z, 26, P.r);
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
const BLESSINGS = ['maxStamina', 'staminaGain', 'maxHealth', 'divineShield'];
/** The blessings on p right now: { k, v, t }. */
const blessingsOn = p => BLESSINGS.filter(k => buffVal(p, k)).map(k => ({ k, v: p.buffs[k].v, t: p.buffs[k].t }));
function tickBlessings(p) {
  if (p.prayHp && !buffVal(p, 'maxHealth')) growHealth(p, 0);
}
/** Someone went down: no blessing outlasts that. */
function endBlessings(p) {
  stopPrayer(p);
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
  if (!m.c.rite) return;
  const H = divineHand(m);
  if (H && H.held && H.id === 'heal') healTick(m, H.who, dt);
  tickDivinity(m, dt);
  if (m.barrierCd > 0) m.barrierCd = Math.max(0, m.barrierCd - dt);
  if (m.c.rite === 'cleric') paintBarrier(m, H);
  else tickPrayer(m, dt, H);
}

// ---------- drawing ----------
/** The yellow light round someone the magic is on. k: how strong, 0 to 1. */
function drawHolyAura(p, k = 1) {
  if (!vis[Math.floor(p.y) * MW + Math.floor(p.x)]) return;
  const s = toScreenZ(p.x, p.y, p.z || 0),
    beat = 0.85 + 0.15 * Math.sin(time * 4 + p.x);
  drawGlow(s.x, s.y - 20 * ZS, 46 * ZS * beat, GLOW_GOLD, 0.55 * k);
  groundRing(p.x, p.y, p.z || 0, p.r + 0.16, DIVINE.gold, 0.16 * k, 2);
  ctx.save();
  drawRisingLights(s.x, s.y - 2, 17 * ZS, 6, DIVINE.pale);
  ctx.restore();
}
/** The light flowing from a healer to the one they heal. */
function drawHealStream(m, p) {
  const a = toScreenZ(m.x, m.y, m.z || 0),
    b = toScreenZ(p.x, p.y, p.z || 0),
    lift = 22 * ZS,
    bow = Math.min(26, Math.hypot(b.x - a.x, b.y - a.y) * 0.16) * ZS,
    at = (k, side) => ({
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k - lift - Math.sin(k * Math.PI) * bow + side * Math.sin(k * 9 - time * 7) * Math.sin(k * Math.PI) * 7 * ZS, // prettier-ignore
    });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [side, width, colour, alpha] of /** @type {[number, number, string, number][]} */ ([
    [0, 13, DIVINE.gold, 0.22],
    [1, 3, DIVINE.gold, 0.9],
    [-1, 2, DIVINE.pale, 0.9],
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
  for (let i = 0; i < 7; i++) {
    const k = (time * 0.9 + i / 7) % 1,
      q = at(k, i % 2 ? 1 : -1);
    drawGlow(q.x, q.y, 11 * ZS, GLOW_GOLD, 0.9 * Math.sin(k * Math.PI));
  }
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
  const [dx, dy] = f.arms[0],
    z = fortBase(f),
    part = clamp(f.hp / f.maxhp, 0, 1),
    rise = Math.min(1, (time - f.born) / 0.18 || 0),
    H = f.d.height * ZS * (rise < 0 ? 1 : rise),
    a = toScreenZ(f.x - dx / 2, f.y - dy / 2, z),
    b = toScreenZ(f.x + dx / 2, f.y + dy / 2, z),
    B = barriers.find(o => o.segs.includes(f)),
    fading = B && B.left < 3 ? 0.55 + 0.45 * Math.abs(Math.sin(time * 6)) : 1,
    beat = 0.85 + 0.15 * Math.sin(time * 3 + f.x * 2 + f.y),
    light = (0.35 + 0.65 * part) * fading;
  if (f.flash > 0) f.flash -= 1 / 60;
  drawGlow((a.x + b.x) / 2, (a.y + b.y) / 2 - H * 0.5, 34 * ZS, GLOW_GOLD, 0.5 * beat * light);
  ctx.save();
  const fill = ctx.createLinearGradient(0, Math.min(a.y, b.y) - H, 0, Math.max(a.y, b.y));
  fill.addColorStop(0, 'rgba(255,242,176,0.3)');
  fill.addColorStop(1, 'rgba(255,207,90,0.75)');
  ctx.globalAlpha = (f.flash > 0 ? 1 : 0.9) * light;
  quad(a.x, a.y, b.x, b.y, b.x, b.y - H, a.x, a.y - H, f.flash > 0 ? '#fffdf0' : fill);
  ctx.lineCap = 'round';
  ctx.strokeStyle = DIVINE.pale;
  ctx.lineWidth = 2.5 * ZS;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - H);
  ctx.lineTo(b.x, b.y - H);
  ctx.stroke();
  ctx.strokeStyle = DIVINE.gold;
  ctx.lineWidth = 2 * ZS;
  for (const p of [a, b]) {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x, p.y - H - 3 * ZS);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // cracks: one more for every quarter of its health lost
  ctx.strokeStyle = 'rgba(110,70,10,0.8)';
  ctx.lineWidth = 1.2 * ZS;
  for (let i = 0; i < Math.floor((1 - part) * 4); i++) {
    const k = (i * 0.37 + 0.2) % 1,
      x = a.x + (b.x - a.x) * k,
      y = a.y + (b.y - a.y) * k;
    ctx.beginPath();
    ctx.moveTo(x, y - H);
    ctx.lineTo(x + 3 * ZS, y - H * 0.6);
    ctx.lineTo(x - 2 * ZS, y - H * 0.35);
    ctx.lineTo(x + 1 * ZS, y - H * 0.1);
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
  drawUiTag(s.x, s.y + 24, B ? S.segments - B.segs.length + ' left' : why || touchWords('Hold left click and draw'));
}
/** The circle of a prayer: a seal that draws itself as the prayer goes on, with light rising from it. */
function drawPrayerCircle(P) {
  const part = clamp(P.t / P.dur, 0, 1),
    at = (a, r) => toScreenZ(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, P.z),
    c = toScreenZ(P.x, P.y, P.z),
    beat = 0.85 + 0.15 * Math.sin(time * 3),
    line = (pts, colour, width, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * ZS;
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    };
  drawGlow(c.x, c.y, P.r * 62 * ZS, GLOW_GOLD, 0.3 * beat);
  groundRing(P.x, P.y, P.z, P.r, DIVINE.gold, 0.13 * beat, 3);
  groundRing(P.x, P.y, P.z, P.r * 0.88, DIVINE.gold, 0, 1.2);
  groundRing(P.x, P.y, P.z, P.r * 0.4, DIVINE.pale, 0.1, 1.5);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  // two squares turning against each other make an eight-pointed star
  for (const way of [1, -1])
    line(
      [0, 1, 2, 3, 4].map(i => at(time * 0.25 * way + (i * Math.PI) / 2, P.r * 0.88)),
      DIVINE.gold,
      1.5,
      0.65
    );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - time * 0.12;
    line([at(a, P.r * 0.4), at(a, P.r * 0.52)], DIVINE.pale, 2, 0.8);
  }
  // how far along it is, round the rim
  const n = Math.ceil(part * 48);
  if (n) line(Array.from({ length: n + 1 }, (_, i) => at(-Math.PI / 2 + (Math.min(part, i / 48) * Math.PI * 2), P.r)), DIVINE.pale, 5, 0.95); // prettier-ignore
  ctx.globalAlpha = 1;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      q = at(a, P.r * Math.sqrt((i + 0.5) / 9) * 0.95);
    drawRisingLights(q.x, q.y, 9 * ZS, 2, DIVINE.pale);
  }
  ctx.restore();
}
/** Over the world, under the HUD. */
function drawDivine() {
  for (const m of party) if (m.pray && m.hp > 0) drawPrayerCircle(m.pray);
  for (const m of party) {
    if (m.hp > 0 && m.pray) drawHolyAura(m);
    else if (m.hp > 0 && blessingsOn(m).length) drawHolyAura(m, 0.45);
    const p = m.hp > 0 && healingNow(m);
    if (!p) continue;
    drawHolyAura(m, 0.6);
    if (p === m) continue;
    drawHolyAura(p);
    drawHealStream(m, p);
  }
  drawHealAim();
  drawBarrierAim();
}
