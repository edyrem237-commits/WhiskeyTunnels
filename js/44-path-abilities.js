// The ability at the end of each class path (js/44-paths.js): what it does, and when a companion uses it.
// Numbers: data/defaults.json `pathSkills`. Key: the path key (Y). A Cleric's Turn Undead stays on Q.

/** @type {{ x: number, y: number, by: any, armT: number, t: number }[]} */
let shockTraps = [];

/** Where m is aiming: the cursor, a guest's cursor, or what a companion looks at. */
function pathAim(m) {
  if (m === ctrl) return { x: mouse.wx, y: mouse.wy };
  if (m.netRemote && m.netIn) return { x: m.netIn.ax, y: m.netIn.ay };
  return m.gazeAt || { x: m.x + Math.cos(m.face), y: m.y + Math.sin(m.face) };
}
const swingPower = m => weapon(m).damage * (m.c.meleeDamage || 1) * (1 + m.mul.damage + rageOf(m) * RAGE.damage);
/** A blast around m: every foe in reach is hurt and shoved, lesser ones stunned. */
function pathBlast(m, r, damageEach, push, stun, die, col) {
  for (const e of enemiesNear(m.x, m.y, r)) {
    if (!los(m.x, m.y, e.x, e.y)) continue;
    shoveFoe(e, m, push);
    if (stun) holdFoe(e, stun);
    damage(e, damageEach, { x: m.x, y: m.y, src: m }, { by: m, kb: 0, col, die });
  }
  pathRing(m, r, col);
  pathRing(m, r * 0.6, col, 0.32);
  if (m === ctrl) joltCamera(3);
}
/** A circle that stays: js/20-spells.js runs it like any other lingering spell. */
function pathZone(m, at, r, seconds, el, s) {
  spellZones.push({ x: at.x, y: at.y, r, t: seconds, dur: seconds, tick: 0, s, el, src: m });
  pathRing(at, r, ELCOL[el]);
}

/**
 * `use(m, A)` does it and returns true, or says why not. `want(m, A)` is a companion's judgement; it may turn them to
 * their target (gazeAt) first.
 * @type {Record<string, { use: (m: any, A: any) => true | string, want: (m: any, A: any) => boolean, sound: string }>}
 */
const PATH_USE = {
  prismaticCast: {
    sound: 'clerical',
    use(m, A) {
      m.prismReady = time + A.ready;
      return true;
    },
    want: m => fightNear(m, 8).length > 1,
  },
  forcePulse: {
    sound: 'cast_air',
    use(m, A) {
      pathBlast(m, A.radius, A.damage, A.push, A.stun, 'arcane', ELCOL.air);
      return true;
    },
    want: (m, A) => fightNear(m, A.radius * 0.75).length > 1,
  },
  slowField: {
    sound: 'cast_air',
    use(m, A) {
      const long = pathHas(m, 'lastingHold') ? 1 + PSK().lastingHold.last : 1,
        at = clampToRange(m, pathAim(m).x, pathAim(m).y, A.range);
      pathZone(m, at, A.radius, A.duration * long, 'air', { slowTime: 1 });
      return true;
    },
    want: (m, A) => aimAtCrowd(m, A.range, A.radius, 3),
  },
  distantRevival: {
    sound: 'level_up',
    use(m, A) {
      const at = pathAim(m),
        d = downed
          .filter(d => d.m !== m && dist(d.m, m) <= A.range)
          .reduce((a, d) => (!a || dist(d.m, at) < dist(a.m, at) ? d : a), null);
      if (!d) return 'Nobody down in reach';
      pathTracer(m, d.m, ELCOL.clerical, 6);
      pathRing(d.m, 1.1, ELCOL.clerical);
      addTally(m, 'revives');
      waveActed(m);
      getUp(d, A.health);
      return true;
    },
    want: (m, A) => downed.some(d => dist(d.m, m) <= A.range),
  },
  judgementBeam: {
    sound: 'clerical',
    use(m, A) {
      const at = pathAim(m),
        a = Math.atan2(at.y - m.y, at.x - m.x),
        end = beamEnd(m, a, A.range),
        s = { damage: A.damage, undeadDamage: A.undeadDamage, range: A.range, width: A.width, knockback: 0 };
      m.face = a;
      castBeam(m, s, 'clerical', a);
      pathTracer(m, end, '#e3c26a', 16);
      pathTracer(m, end, '#fffdf0', 6);
      pathRing(end, 0.9, '#e3c26a');
      return true;
    },
    want(m, A) {
      const e = fightNear(m, A.range * 0.8).find(e => isUndead(e) || e.b.sturdy || pathBoss(e));
      if (e) m.gazeAt = { x: e.x, y: e.y };
      return !!e;
    },
  },
  sanctuary: {
    sound: 'clerical',
    use(m, A) {
      pathZone(m, m, A.radius, A.duration, 'clerical', { sanctuary: true, healPerSecond: A.heal });
      return true;
    },
    want: (m, A) =>
      alliesNear(m.x, m.y, A.radius).filter(p => p.hp < p.maxhp * 0.6).length > 1 && fightNear(m, 7).length > 0,
  },
  outbreak: {
    sound: 'glyph_dark',
    use(m, A) {
      const sick = enemiesNear(m.x, m.y, A.range).filter(e => e.plague);
      if (!sick.length) return 'Nobody infected in reach';
      // each foe is caught by one burst at most, however thick the crowd
      const caught = new Set(sick);
      for (const e of sick)
        for (const o of enemiesNear(e.x, e.y, A.radius))
          if (!caught.has(o)) {
            caught.add(o);
            plagueFoe(o, m);
          }
      for (const e of sick.slice(0, 12)) pathRing(e, A.radius, '#9ab85a');
      for (const e of caught) pathHurt(e, A.damage, m, '#9ab85a', 'dark');
      return true;
    },
    want: (m, A) => enemiesNear(m.x, m.y, A.range).filter(e => e.plague).length > 2,
  },
  harvest: {
    sound: 'glyph_dark',
    use(m, A) {
      const near = enemiesNear(m.x, m.y, A.radius).slice(0, A.targets);
      if (!near.length) return 'No foe in reach';
      for (const e of near) {
        pathTracer(e, m, ELCOL.dark, 3);
        pathHurt(e, A.damage, m, ELCOL.dark, 'dark');
      }
      drainHeal(m, A.heal * near.length);
      m.ink = Math.min(m.c.ink, m.ink + A.ink * near.length);
      pathRing(m, A.radius, ELCOL.dark);
      return true;
    },
    want: (m, A) => fightNear(m, A.radius).length > (m.hp < m.maxhp * 0.6 ? 0 : 2),
  },
  closingWord: {
    sound: 'glyph_light',
    use(m, A) {
      const mine = traps.filter(t => t.by === m);
      if (!mine.length) return 'No traps set';
      keepIf(traps, t => t.by !== m);
      for (const t of mine) {
        slamGlyph(m, { ...t, scale: t.scale * A.power, scale2: t.scale2 * A.power });
        pathRing(t, glyphRadius(t.el, t.chain), ELCOL[t.el]);
      }
      return true;
    },
    want: m => traps.some(t => t.by === m && glyphHits(t.x, t.y, glyphRadius(t.el, t.chain)).length > 1),
  },
  deathBlow: {
    sound: 'swing_axe',
    use(m, A) {
      const at = pathAim(m),
        e = enemiesNear(m.x, m.y, A.range)
          .filter(e => los(m.x, m.y, e.x, e.y))
          .reduce((a, e) => (!a || dist(e, at) < dist(a, at) ? e : a), null);
      if (!e) return 'No foe in reach';
      m.face = Math.atan2(e.y - m.y, e.x - m.x);
      const ends = !rangerExecutionResists(e) && e.hp < e.maxhp * A.finish,
        hit = swingPower(m) * A.damage;
      // enough to kill through any difference in level
      damage(e, ends ? Math.max(hit, (e.hp + 1) / Math.max(0.05, gap(m, e))) : hit, m, {
        kb: 6,
        heavy: true,
        noZombieHit: true,
        col: '#ff6b6b',
        die: 'axe',
      });
      pathRing(e, 1.1, '#d9665c', 0.35);
      if (m === ctrl) joltCamera(4);
      return true;
    },
    want(m, A) {
      const e = fightNear(m, A.range).find(e => e.b.sturdy || pathBoss(e) || e.hp < e.maxhp * A.finish);
      if (e) m.gazeAt = { x: e.x, y: e.y };
      return !!e;
    },
  },
  groundStomp: {
    sound: 'fort_break',
    use(m, A) {
      pathBlast(m, A.radius, swingPower(m) * A.damage, A.push, A.stun, 'fists', '#e08a4a');
      return true;
    },
    want: (m, A) => fightNear(m, A.radius * 0.8).length > 2,
  },
  rallyingRoar: {
    sound: 'enemy_windup',
    use(m, A) {
      for (const p of alliesNear(m.x, m.y, A.range)) {
        addBuff(p, 'ward', A.ward, A.seconds, m);
        p.sta = Math.min(maxSta(p), p.sta + maxSta(p) * A.stamina);
        pathRing(p, 0.7, '#8fb0d8');
      }
      const had = rageOf(m);
      if (had < RAGE.max) {
        m.rage = RAGE.max - 1;
        m.rageT = 1;
        feedRage(m);
      }
      pathRing(m, A.range, '#e14b4b');
      return true;
    },
    want: (m, A) => fightNear(m, 5).length > 2 || (fightNear(m, 5).length > 0 && m.hp < m.maxhp / 2),
  },
  barrage: {
    sound: 'ballista',
    use(m, A) {
      const guns = forts.some(
        f => f.by === m && f.built && (f.kind === 'turret' || f.kind === 'ballista') && dist(f, m) <= A.range
      );
      if (guns) {
        m.barrageT = time + A.seconds;
        pathRing(m, 2, '#e08a4a');
      } else handVolley(m, A);
      return true;
    },
    want(m, A) {
      const near = fightNear(m, 8);
      if (near.length < 3 && !near.some(e => e.b.sturdy || pathBoss(e))) return false;
      m.gazeAt = { x: near[0].x, y: near[0].y };
      return true;
    },
  },
  holdFast: {
    sound: 'build_place',
    use(m, A) {
      const near = forts.filter(f => f.built && dist(f, m) <= A.range);
      if (!near.length) return 'Nothing built near you';
      for (const f of near) {
        f.safeT = time + A.seconds;
        if (near.length < 14) pathRing(f, 0.7, '#8fb0d8');
      }
      pathRing(m, A.range, '#8fb0d8');
      return true;
    },
    want: (m, A) =>
      forts.some(
        f => f.built && dist(f, m) <= A.range && f.hp < f.maxhp * 0.6 && enemiesNear(f.x, f.y, 1.6).length > 1
      ),
  },
  shockTrap: {
    sound: 'build_place',
    use(m, A) {
      const at = clampToRange(m, pathAim(m).x, pathAim(m).y, A.ahead);
      if (solidAt(at.x, at.y)) return 'No room';
      shockTraps = shockTraps.filter(t => t.by !== m);
      shockTraps.push({ x: at.x, y: at.y, by: m, armT: A.arm, t: A.lasts });
      return true;
    },
    want(m, A) {
      const near = fightNear(m, 5).filter(e => !e.b.ranged);
      if (near.length < 2) return false;
      m.gazeAt = { x: near[0].x, y: near[0].y };
      return true;
    },
  },
  crescendo: {
    sound: 'fireball_boom',
    use(m, A) {
      pathBlast(m, A.radius, A.damage, A.push, 0, 'blast', '#d9665c');
      return true;
    },
    want: (m, A) => fightNear(m, A.radius * 0.8).length > 2,
  },
  sleepSong: {
    sound: 'clerical',
    use(m, A) {
      let n = 0;
      for (const e of enemiesNear(m.x, m.y, A.radius)) {
        if (!los(m.x, m.y, e.x, e.y) || !holdFoe(e, A.seconds)) continue;
        e.sleepT = e.stunT;
        n++;
      }
      pathRing(m, A.radius, '#8fb0d8', 0.7);
      return n ? true : 'Nobody here will sleep';
    },
    want: (m, A) => fightNear(m, A.radius).filter(e => !pathBoss(e)).length > 2,
  },
  grandEncore: {
    sound: 'level_up',
    use(m, A) {
      const id = m.lastSong || (instrumentOf(m).kind === 'song' ? m.instrument : null) || 'lute',
        I = D.bard.instruments[id];
      for (const p of party) {
        if (p.hp <= 0) continue;
        giveTune(p, 'song', id, A.seconds, m);
        p.sta = Math.min(maxSta(p), p.sta + maxSta(p) * A.stamina);
        pathRing(p, 0.9, I.color);
      }
      return true;
    },
    want: m => party.filter(p => p !== m && p.hp > 0 && fightNear(p, 5).length > 0).length > 1,
  },
};

/** Turn a companion to the thickest knot of foes in reach. True when at least `least` stand in it. */
function aimAtCrowd(m, range, r, least) {
  let best = null,
    most = least - 1;
  for (const e of fightNear(m, range).slice(0, 12)) {
    const n = enemiesNear(e.x, e.y, r).length;
    if (n > most) {
      most = n;
      best = e;
    }
  }
  if (best) m.gazeAt = { x: best.x, y: best.y };
  return !!best;
}
/** Barrage with no gun near: a fan of bolts from the Engineer's own hands. */
function handVolley(m, A) {
  const at = pathAim(m),
    a = Math.atan2(at.y - m.y, at.x - m.x),
    speed = 17;
  m.face = a;
  for (let i = 0; i < A.shots; i++) {
    const b = a + (i - (A.shots - 1) / 2) * 0.09,
      bolt = {
        x: m.x + Math.cos(b) * 0.4,
        y: m.y + Math.sin(b) * 0.4,
        vx: Math.cos(b) * speed,
        vy: Math.sin(b) * speed,
        team: 'party',
        kind: 'arrow',
        die: 'impale',
        dmg: swingPower(m) * A.damage,
        life: 0.55,
        r: 0.16,
        pierce: 1,
        hits: new Set(),
        src: m,
        fortShot: true,
      };
    applyAim3D(bolt, aimProjectile3D(m, m.x + Math.cos(b) * 7, m.y + Math.sin(b) * 7, speed, { angle: b }));
    placeProjectileSpawn(m, b, 0.4, bolt);
    projs.push(bolt);
  }
}

/** Use m's path ability. Returns true when it went off. */
function usePathAbility(m, id = pathCapstone(m)) {
  if (!m || !id || m.hp <= 0 || m.stunT > 0 || !pathHas(m, id)) return false;
  // a guest only asks; the host answers with what happens
  if (typeof MP !== 'undefined' && MP.running && MP.role === 'guest') return false;
  const A = PSK()[id],
    cd = m.abilityCd[id] || 0,
    why = cd > 0 ? ABILITY_NAME[id] + ': ' + Math.ceil(cd) + 's' : PATH_USE[id].use(m, A);
  if (why !== true) {
    if (m === ctrl) {
      say(m, why, '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  m.abilityCd[id] = A.cooldown;
  sfx(PATH_USE[id].sound, m);
  say(m, ABILITY_NAME[id] + '!', PATH_ABILITIES[id].color, 0.9);
  return true;
}
/** A companion uses theirs when it would do good. */
function aiPathAbility(m) {
  const id = pathCapstone(m);
  if (!id || m.abilityCd[id] > 0 || time < (m.pathThink || 0)) return;
  m.pathThink = time + 0.4;
  if (PATH_USE[id].want(m, PSK()[id])) usePathAbility(m, id);
}

/** Shock traps wait for a foe, then stun and hurt everyone around. */
function updateShockTraps(dt) {
  if (!shockTraps.length) return;
  const A = PSK().shockTrap;
  for (const t of shockTraps) {
    t.t -= dt;
    if (t.armT > 0) t.armT -= dt;
    else if (enemiesNear(t.x, t.y, A.trigger - 0.3).length) {
      t.t = 0;
      for (const e of enemiesNear(t.x, t.y, A.radius)) {
        fxLightningArc(t, e);
        holdFoe(e, A.stun);
        damage(e, A.damage * fortSkill(), { x: t.x, y: t.y, src: t.by }, { by: t.by, kb: 1, col: '#7fe3ff', die: 'arcane' }); // prettier-ignore
      }
      pathRing(t, A.radius, '#7fe3ff');
      sfx('cast_lightning', t);
    }
  }
  shockTraps = shockTraps.filter(t => t.t > 0);
}
