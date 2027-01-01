// Class paths of the Mage, Cleric, Dark Priest, Barbarian, Engineer and Bard: what the learned skills do. The last skill
// of each path is an ability; those are in js/44-path-abilities.js. The Knight's and Ranger's paths have files of
// their own. Trees: data/skills.json. Numbers: data/defaults.json `pathSkills`. Looks: `levels.paths`.
//
// Rules every skill here keeps: a boss is never stunned, shoved or put to sleep and never killed outright, and no foe
// can be held again by a path for `holdImmunity` seconds. In co-op the host runs all of this (js/61-mp-paths.js).

/** @returns {any} */
const PSK = () => /** @type {any} */ (D).pathSkills || {};
/** Has m learned this path skill? */
const pathHas = (m, id) => !!(m && m.pathSk && m.pathSk[id] && !m.classless);
/** The abilities at the end of the paths: id -> { cid, name, color }. */
const PATH_ABILITIES = (() => {
  const out = /** @type {Record<string, { cid: string, name: string, color: string }>} */ ({}),
    classes = (window.WT_SKILLS_DEFAULT && WT_SKILLS_DEFAULT.classes) || {};
  for (const cid in classes)
    for (const n of (classSkillTree(cid) || { nodes: [] }).nodes) {
      const [path, id] = String(n.key || '').split('.');
      if (!id || !PSK()[id] || !/^Ability/.test(n.entry || '')) continue;
      const look = ((LV.paths || {})[cid] || []).find(p => p.id === path);
      out[id] = { cid, name: n.name, color: (look && look.color) || '#f0ede4' };
      ABILITY_NAME[id] = n.name;
    }
  return out;
})();
function pathSkillUnlock(m, key) {
  const id = String(key).split('.').pop() || '';
  if (!PSK()[id]) return;
  (m.pathSk ||= {})[id] = 1;
  if (PATH_ABILITIES[id] && !m.pathPick) m.pathPick = id;
}
/** The path ability m has ready: the one they put there, else the first learned. */
function pathCapstone(m) {
  if (!m || !m.pathSk || m.classless) return null;
  if (m.pathPick && pathHas(m, m.pathPick)) return m.pathPick;
  return Object.keys(PATH_ABILITIES).find(id => pathHas(m, id)) || null;
}

// ---------- foes ----------
const pathBoss = e => !!(e.boss || (e.b && e.b.ai === 'prince'));
/** Stun a foe with a path skill. Bosses shrug it off, big ones take half, and nobody is held twice in a row. */
function holdFoe(e, secs) {
  if (e.hp <= 0 || pathBoss(e) || time < (e.holdReady || 0)) return false;
  const s = e.b && e.b.sturdy ? secs / 2 : secs;
  e.holdReady = time + s + (PSK().holdImmunity || 3);
  e.stunT = Math.max(e.stunT || 0, s);
  e.st = 'stun';
  e.t = s;
  e.anim = null;
  e.aggro = true;
  foeInterrupt(e);
  return true;
}
function shoveFoe(e, from, push) {
  if (pathBoss(e)) return;
  const a = Math.atan2(e.y - from.y, e.x - from.x),
    k = e.b && (e.b.sturdy || e.b.ai === 'heavy' || e.type === 'zombie_armored') ? 0.4 : 1;
  e.kx += Math.cos(a) * push * k;
  e.ky += Math.sin(a) * push * k;
}
/** Something to look at, for everyone in the game (js/61-mp-paths.js sends it on). */
function pathFx(f) {
  fx.push(f);
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'host' && MP.pathFx.length < 40) MP.pathFx.push({ ...f });
}
const pathRing = (o, r, c, t = 0.45) => pathFx({ kind: 'ring', x: o.x, y: o.y, r, t, c });
/** Damage a path skill deals over time or around a point: no swing effects, no knockback of its own. */
const pathHurt = (e, dmg, m, col, die, from = e) =>
  damage(e, dmg, { x: from.x - 0.01, y: from.y }, { by: m, kb: 0, noZombieHit: true, col, die });

// ---------- damage ----------
/** @type {Record<string, string>} */
const COLOR_ELEMENT = { [ELCOL.water]: 'water', [ELCOL.ice]: 'water', [ELCOL.air]: 'air', [ELCOL.fire]: 'fire', [ELCOL.earth]: 'earth', [ELCOL.light]: 'light', [ELCOL.dark]: 'dark' }; // prettier-ignore
/** What m's path skills, and those of others, add to a hit on foe t. */
function pathHitMul(m, t, src, o) {
  const P = PSK();
  let k = 1;
  if (m.cid === 'mage' && src !== t) k *= elementCombo(m, t, COLOR_ELEMENT[o.col]);
  if (src === m && !o.proj && !o.noZombieHit) {
    m.pathFoe = { e: t, at: time };
    if (pathHas(m, 'relentless')) {
      const R = P.relentless,
        s = m.streak && m.streak.e === t && time - m.streak.at < R.keep ? m.streak : { e: t, n: 0, at: 0 };
      k *= 1 + R.perHit * s.n;
      m.streak = { e: t, n: Math.min(R.most, s.n + 1), at: time };
    }
  }
  if (pathHas(m, 'recklessRage') && rageOf(m) > 0) k *= 1 + P.recklessRage.deal;
  // a mark from Smite and the Ranger's mark don't add up: the stronger one counts
  if (t.judgeT > 0) k *= (1 + P.judgement.bonus) / (t.markT > 0 ? 1 + ABIL.markTarget.bonus : 1);
  if ((o.fortShot || o.proj === 'ballista' || o.axe) && pathHas(m, 'spotter') && spottedFoe(m) === t)
    k *= 1 + P.spotter.bonus;
  if (m.tunes && Object.values(m.tunes).some(s => s.t > 0 && pathHas(s.by, 'battleHymn'))) k *= 1 + P.battleHymn.power;
  return k * (1 + buffVal(m, 'beat'));
}
/** Mixed Elements: a hit with another element than the last one is a combo. */
function elementCombo(m, t, el) {
  if (!el) return 1;
  const P = PSK(),
    X = P.mixedElements,
    was = t.lastEl;
  t.lastEl = { el, at: time };
  if (!pathHas(m, 'mixedElements') || time - (t.comboAt ?? -9) < X.gap) return 1;
  const every = (m.prismT || 0) > time;
  if (!every && !(was && was.el !== el && time - was.at < X.window)) return 1;
  t.comboAt = time;
  if (pathHas(m, 'returningFlow')) m.mana = Math.min(maxMana(m), m.mana + P.returningFlow.mana);
  if (burstRoom('spark')) pathRing(t, 0.7, every ? '#f0ede4' : ELCOL[was.el], 0.3);
  return 1 + X.bonus;
}
/** What path skills leave of a hit on party member t. */
function pathGuardMul(t, src, att) {
  const P = PSK(),
    foe = att && att.team === 'enemy' ? att : src && src.src && src.src.team === 'enemy' ? src.src : null;
  let k = 1;
  if (pathHas(t, 'recklessRage') && rageOf(t) > 0) k *= 1 + P.recklessRage.take;
  if (t.shelter && t.shelter.t > time) k *= 1 - P.shelter.cut;
  if (spellZones.some(z => z.s.sanctuary && Math.hypot(t.x - z.x, t.y - z.y) <= z.r)) k *= 1 - P.sanctuary.cut;
  // a Juggernaut and a dirge both cow a foe; only the stronger counts
  let cowed = 0;
  if (foe)
    for (const m of party) {
      if (m.hp <= 0) continue;
      if (pathHas(m, 'dreadPresence') && dist(m, foe) <= P.dreadPresence.range)
        cowed = Math.max(cowed, P.dreadPresence.cut);
      if (pathHas(m, 'dirge') && dist(m, foe) <= P.dirge.range && musicOf(m)) cowed = Math.max(cowed, P.dirge.cut);
    }
  return k * (1 - cowed);
}
/** After a hit landed on t. */
function pathAfterHit(t, src, att) {
  if (t.team === 'enemy') {
    if (t.sleepT > 0 && src !== t) wakeFoe(t);
    return;
  }
  const R = PSK().rebuke,
    s = t.shelter;
  if (!s || s.t <= time || !pathHas(s.by, 'rebuke') || !att || att.team !== 'enemy' || att.hp <= 0) return;
  if (dist(att, t) > R.range || time < (att.rebukeAt || 0)) return;
  att.rebukeAt = time + R.gap;
  shoveFoe(att, t, R.push);
  pathRing(t, 0.9, '#8fb0d8', 0.3);
}
function wakeFoe(e) {
  e.sleepT = 0;
  if (e.st === 'stun') {
    e.stunT = 0;
    e.t = 0;
  }
}

// ---------- kills ----------
/** m made a kill. */
function pathOnKill(m, victim) {
  if (pathHas(m, 'zealousKills') && divinityOn(m)) m.mana = Math.min(maxMana(m), m.mana + PSK().zealousKills.mana);
  if (!pathHas(m, 'shockingKill')) return;
  const S = PSK().shockingKill;
  let n = 0;
  for (const e of enemiesNear(victim.x, victim.y, S.radius)) if (holdFoe(e, S.stun)) n++;
  if (n) pathRing(victim, S.radius, '#e08a4a', 0.35);
}
/** A foe died, whoever did it: an infection moves on. */
function pathFoeDies(e) {
  const pl = e.plague;
  if (!pl) return;
  e.plague = null;
  const C = PSK().contagion;
  let n = 0;
  for (const o of enemiesNear(e.x, e.y, C.spread)) {
    if (o === e || o.plague || n >= C.targets) continue;
    plagueFoe(o, pl.by);
    n++;
  }
  if (n) pathRing(e, C.spread, '#9ab85a');
}

// ---------- the Dark Priest's infection and drain ----------
function plagueFoe(e, by) {
  const P = PSK();
  e.plague = { t: P.contagion.seconds, tick: 0.5, by };
  e.infection = 1; // what Wither Touch looks for
  if (pathHas(by, 'wasting')) e.slowT = Math.max(e.slowT || 0, P.wasting.seconds);
}
/** A Dark Burst landed on these foes. */
function pathDarkHit(m, hit) {
  const L = PSK().lingeringDrain;
  if (pathHas(m, 'contagion')) for (const e of hit) if (e.hp > 0) plagueFoe(e, m);
  if (pathHas(m, 'lingeringDrain'))
    for (const e of hit.filter(e => e.hp > 0).slice(0, L.targets)) e.leak = { t: L.seconds, tick: 0.5, by: m };
}
/** Health for a caster from their own drain, with what they can't use handed on (Inkblood). */
function drainHeal(m, hp) {
  if (m.hp <= 0) return;
  const got = Math.min(hp, m.maxhp - m.hp);
  m.hp += got;
  spareHeal(m, m, hp - got);
}

// ---------- healing ----------
let healLeaps = false;
/** m gave patient hp health back. */
function pathOnHeal(m, patient, hp) {
  if (!m || !m.pathSk || !patient || !(hp > 0)) return;
  const P = PSK();
  if (pathHas(m, 'shelter')) patient.shelter = { t: time + P.shelter.seconds, by: m };
  if (healLeaps || !pathHas(m, 'leapingLight')) return;
  const J = P.leapingLight,
    next = alliesNear(patient.x, patient.y, J.range)
      .filter(p => p !== patient && p.hp < p.maxhp)
      .reduce((a, p) => (!a || p.hp / p.maxhp < a.hp / a.maxhp ? p : a), null);
  if (!next) return;
  const h = Math.min(hp * J.share, next.maxhp - next.hp);
  next.hp += h;
  healLeaps = true;
  healXp(m, h, next);
  healLeaps = false;
  if (time < (m.leapAt || 0)) return;
  m.leapAt = time + 0.5;
  pathTracer(patient, next, ELCOL.clerical, 3);
}
const pathTracer = (a, b, c, w = 4) =>
  pathFx({ kind: 'tracer', x: a.x, y: a.y, x0: a.x, y0: a.y, x1: b.x, y1: b.y, w, c, t: 0.45, dur: 0.45 });
/** How much of a member's health m's spare healing may shield. */
const shieldShare = m =>
  Math.max(
    twistOf(m) === 'mercy' ? FOCUS.mercy.share : 0,
    pathHas(m, 'overflowingGrace') ? PSK().overflowingGrace.share : 0
  );
/** Spare healing as ink. Returns true when the caster had room for it. */
function spareInk(m, spare) {
  if (!pathHas(m, 'inkblood') || !(m.ink < m.c.ink)) return false;
  m.ink = Math.min(m.c.ink, m.ink + spare * PSK().inkblood.ink);
  return true;
}

// ---------- casting ----------
const foeClose = (m, r) => ents.some(e => e.hp > 0 && dist(e, m) <= r + (e.r || 0.3));
/** Close Casting: how much faster m's spells charge and recharge right now, 0 for not. */
const closeCast = m =>
  pathHas(m, 'closeCasting') && foeClose(m, PSK().closeCasting.range) ? PSK().closeCasting.speed : 0;
/** What m's path skills change about a spell they are casting: { far, fast, long } multipliers, or null. */
function pathCastMods(m) {
  if (!m || !m.pathSk || m.cid !== 'mage') return null;
  const P = PSK(),
    far = pathHas(m, 'stillFocus') && (m.stillT || 0) >= P.stillFocus.after ? 1 + P.stillFocus.range : 1,
    fast = 1 / (1 + closeCast(m)),
    long = pathHas(m, 'lastingHold') ? 1 + P.lastingHold.last : 1;
  return far === 1 && fast === 1 && long === 1 ? null : { far, fast, long };
}
const PATH_FAST_KEYS = ['charge', 'interval', 'gather'],
  PATH_LONG_KEYS = ['slowTime', 'duration'];
/** m paid for a cast: a Prismatic Cast that was waiting goes into it. */
function pathOnCast(m) {
  if (!(m.prismReady > time)) return;
  m.prismReady = 0;
  m.prismT = time + PSK().prismaticCast.window;
}
/** Spell Guard: what a block still costs in stamina once mana has paid. */
function pathBlockCost(m, cost) {
  if (!pathHas(m, 'spellGuard') || !(m.mana > 0)) return cost;
  const k = PSK().spellGuard.manaPerStamina,
    paid = Math.min(m.mana, cost * k);
  m.mana -= paid;
  return cost - paid / k;
}
/** Quick Script: the glyph an undrawn page stamps, or null. */
function quickGlyph(m, page) {
  if (!pathHas(m, 'quickScript') || time < (m.quickGlyphAt || 0)) return null;
  const Q = PSK().quickScript;
  m.quickGlyphAt = time + Q.gap;
  return { el: m.lastGlyph || 'dark', scale: Q.power, accPct: Math.round(Q.power * 100), cx: page.x, cy: page.y, trap: glyphTrapMode }; // prettier-ignore
}
const trapsAllowed = m => GL.trap.max + (pathHas(m, 'sparePage') ? PSK().sparePage.traps : 0);

// ---------- the Engineer ----------
/** The foe m last hit by hand, while that is fresh. */
function spottedFoe(m) {
  const f = m && m.pathFoe;
  return f && f.e.hp > 0 && time - f.at < PSK().spotter.keep ? f.e : null;
}
/** The foe a gun should take before any other, or null. */
function gunFocus(f) {
  const e = pathHas(f.by, 'spotter') ? spottedFoe(f.by) : null;
  return e && Math.hypot(e.x - f.x, e.y - f.y) < f.d.range && los(f.x, f.y, e.x, e.y) ? e : null;
}
const barraging = f => !!f.by && (f.by.barrageT || 0) > time && dist(f, f.by) <= PSK().barrage.range;
/** How much faster than usual a gun fires because of an Engineer's path. */
function pathGunRate(f) {
  const O = PSK().oiledGears;
  let k = party.some(m => m.hp > 0 && pathHas(m, 'oiledGears') && dist(m, f) <= O.range) ? 1 + O.speed : 1;
  if (barraging(f)) k += PSK().barrage.speed;
  return k;
}
/** What is left of a hit on a build. */
const pathFortMul = f => ((f.safeT || 0) > time ? 0 : pathHas(f.by, 'reinforced') ? 1 - PSK().reinforced.cut : 1);
/** Foe e struck build f by hand. */
function pathFortStruck(f, e) {
  if (f && pathHas(f.by, 'spikedWalls') && e.hp > 0)
    damage(e, PSK().spikedWalls.damage * fortSkill(), { x: f.x, y: f.y }, { by: f.by, kb: 1, die: 'impale' });
}

// ---------- the Bard ----------
/** Is m's own music in the air? */
const musicOf = m => !!m.playing || !!(m.tunes && Object.values(m.tunes).some(t => t.t > 0 && t.by === m));
/** An accent went off, on the beat or not. */
function pathAccent(m, onBeat) {
  const P = PSK();
  if (pathHas(m, 'draggingBeat'))
    for (const e of enemiesNear(m.x, m.y, D.bard.accent.range)) e.slowT = Math.max(e.slowT || 0, P.draggingBeat.slow);
  if (onBeat && pathHas(m, 'drivingBeat'))
    for (const o of hearers(m)) addBuff(o, 'beat', P.drivingBeat.power, P.drivingBeat.seconds, m);
}
/** `had` is making way for another tune: with Fading Note it lingers. */
function fadeTune(m, had) {
  if (had && had.t > 0 && pathHas(had.by, 'fadingNote'))
    m.tunes.linger = { id: had.id, t: Math.min(had.t, PSK().fadingNote.seconds), by: had.by };
}

// ---------- every frame ----------
function updatePaths(m, dt) {
  if (!m.pathSk) return;
  const P = PSK();
  for (const id in PATH_ABILITIES) if (m.abilityCd[id] > 0) m.abilityCd[id] = Math.max(0, m.abilityCd[id] - dt);
  if (pathHas(m, 'stillFocus')) {
    const w = m.stoodAt;
    m.stillT = w && Math.hypot(w.x - m.x, w.y - m.y) < 0.6 * dt ? (m.stillT || 0) + dt : 0;
    m.stoodAt = { x: m.x, y: m.y };
  }
  if (pathHas(m, 'unstoppable') && rageOf(m) > 0) m.stunT = 0;
  if (pathHas(m, 'oiledGears') && m.abilityCd.throwingAxe > 0) m.abilityCd.throwingAxe -= dt * P.oiledGears.speed;
  if (m.cid !== 'engineer' || !forts.length) return;
  if (pathHas(m, 'quickHands'))
    for (const f of forts)
      if (f.field && f.kind !== 'barrier' && f.hp < f.maxhp && dist(f, m) <= P.quickHands.range)
        f.hp = Math.min(f.maxhp, f.hp + f.maxhp * P.quickHands.mend * dt);
  if (pathHas(m, 'workshop'))
    for (const p of party)
      if (p.hp > 0 && forts.some(f => f.built && f.by === m && dist(f, p) <= P.workshop.range))
        p.sta = Math.min(maxSta(p), p.sta + P.workshop.stamina * dt);
}
/** Once a frame: what path skills left on foes, and shock traps. */
function tickPathWorld(dt) {
  const P = PSK();
  for (const e of ents) {
    if (e.judgeT > 0) e.judgeT -= dt;
    if (e.sleepT > 0) e.sleepT -= dt;
    const pl = e.plague,
      lk = e.leak;
    if (pl) {
      if ((pl.t -= dt) <= 0) e.plague = e.infection = null;
      else if ((pl.tick -= dt) <= 0) {
        pl.tick += 0.5;
        pathHurt(e, P.contagion.damage / 2, pl.by, '#9ab85a', 'dark');
      }
    }
    if (lk) {
      if ((lk.t -= dt) <= 0 || e.hp <= 0) e.leak = null;
      else if ((lk.tick -= dt) <= 0) {
        lk.tick += 0.5;
        pathHurt(e, P.lingeringDrain.damage / 2, lk.by, ELCOL.dark, 'dark');
        drainHeal(lk.by, (P.lingeringDrain.damage / 2) * P.lingeringDrain.heal);
      }
    }
  }
  updateShockTraps(dt);
}

// ---------- drawing ----------
/** What to show on a foe, as bits a snapshot can carry: 1 judged, 2 infected, 4 asleep, 8 leaking. */
const pathMarks = e =>
  (e.judgeT > 0 ? 1 : 0) | (e.plague ? 2 : 0) | (e.sleepT > 0 && e.stunT > 0 ? 4 : 0) | (e.leak ? 8 : 0);
/** And on a member: 1 a Prismatic Cast waiting, 2 sheltered, 4 a barrage. */
const pathGlow = m =>
  (m.prismReady > time ? 1 : 0) | (m.shelter && m.shelter.t > time ? 2 : 0) | (m.barrageT > time ? 4 : 0);
function drawPaths() {
  const guest = typeof MP !== 'undefined' && MP.running && MP.role === 'guest';
  for (const e of ents) {
    const bits = guest ? e.pathMark || 0 : pathMarks(e);
    if (!bits || e.hp <= 0 || !vis[Math.floor(e.y) * MW + Math.floor(e.x)]) continue;
    if (bits & 1) groundRing(e.x, e.y, e.z || 0, e.r + 0.3, '#e3c26a', 0.1, 2);
    if (bits & 2) groundRing(e.x, e.y, e.z || 0, e.r + 0.18 + 0.05 * Math.sin(time * 5), '#9ab85a', 0.18, 2);
    if (bits & 8) groundRing(e.x, e.y, e.z || 0, e.r + 0.08, ELCOL.dark, 0.1, 1);
    if (bits & 4) {
      const s = toScreenZ(e.x, e.y, e.z || 0);
      ctx.save();
      ctx.font = 'bold 13px system-ui';
      ctx.textAlign = 'center';
      for (let i = 0; i < 2; i++) {
        const k = (time * 0.6 + i / 2) % 1;
        ctx.globalAlpha = Math.sin(k * Math.PI);
        ctx.fillStyle = '#241512';
        ctx.fillText('z', s.x + 9 + k * 8, s.y - (64 + k * 26) * ZS + 1);
        ctx.fillStyle = '#cfe0f4';
        ctx.fillText('z', s.x + 8 + k * 8, s.y - (64 + k * 26) * ZS);
      }
      ctx.restore();
    }
  }
  for (const m of party) {
    const bits = guest ? m.pathGlow || 0 : pathGlow(m);
    if (!bits || m.hp <= 0) continue;
    if (bits & 1)
      ['fire', 'water', 'air', 'earth'].forEach((el, i) => {
        const a = time * 2.4 + i * 1.571,
          s = toScreenZ(m.x + Math.cos(a) * 0.6, m.y + Math.sin(a) * 0.6, (m.z || 0) + 0.7);
        ctx.fillStyle = '#241512';
        ctx.fillRect(s.x - 4, s.y - 4, 8, 8);
        ctx.fillStyle = ELCOL[el];
        ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
      });
    if (bits & 2) groundRing(m.x, m.y, m.z || 0, m.r + 0.15, '#8fb0d8', 0.1, 2);
    if (bits & 4) groundRing(m.x, m.y, m.z || 0, m.r + 0.25, '#e08a4a', 0.12, 2);
  }
  for (const t of shockTraps) {
    const z = targetFloorZAt(t.x, t.y),
      live = t.armT <= 0;
    groundRing(t.x, t.y, z, PSK().shockTrap.trigger * 0.6, live ? '#7fe3ff' : '#8c8578', live ? 0.16 : 0.05, 2);
    if (live) groundRing(t.x, t.y, z, 0.16 + 0.12 * ((time * 1.6) % 1), '#fffdf0', 0.3, 2);
  }
}
