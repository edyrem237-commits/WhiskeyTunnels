// Swings (hold to strike), blocking, damage, levels and the skill tree.
// ---------- combat ----------
function say(o, s, c, t = 0.8) {
  if (o.team === 'party') o[s === 'Winded' ? 'windedUntil' : 'talkUntil'] = time + t;
  // clear of a weapon held overhead (js/07-guard.js)
  texts.push({ x: o.x, y: o.y, gz: o.z, z: o.team === 'party' && o.guardT ? 3 : 1.6, s, c, t });
}
function useSta(m, n) {
  if (!n) return true; // free actions (musket shots) don't interrupt regen either
  if (m.sta < n) return false;
  m.sta -= n;
  m.staT = 0.7;
  return true;
}
function velocity(m) {
  return SW.minVelocity + (1 - SW.minVelocity) * clamp(m.sta / maxSta(m), 0, 1);
}

// Aim in screen space: the projected barrel, cone and bullets share a shoulder-height origin.
const MUSKET_Z = 18;
/**
 * World aim angle from member m to the height-aware cursor point (pickWorld), so aiming at an upstairs or
 * downstairs floor points at the tile actually under the cursor instead of its flat z = 0 projection.
 */
function cursorAimAngle(m) {
  const c = cursorWorld();
  const dx = c.x - m.x,
    dy = c.y - m.y;
  return Math.hypot(dx, dy) > 0.05 ? Math.atan2(dy, dx) : m.face;
}
function screenBearing(face) {
  const x = Math.cos(face),
    y = Math.sin(face);
  return Math.atan2((x + y) * HH, (x - y) * HW);
}
function worldBearing(angle) {
  const x = Math.cos(angle) / HW,
    y = Math.sin(angle) / HH;
  return Math.atan2(y - x, y + x);
}
function musketFacing(m) {
  return cursorAimAngle(m);
}

// ---------- musket bayonet: fix / remove (1.0s each), bayonet thrust, reload pause ----------
// Placeholder tuning; the designer can move these into data later.
const BAYONET = {
  fixTime: 1.0, // seconds to fix the bayonet
  removeTime: 1.0, // seconds to remove it
  meleeTime: 0.45, // thrust animation length (reload is paused for this long)
  meleeCd: 0.7, // seconds between thrusts
  damage: 0.16, // fraction of the musket's damage per thrust (Musket 100 dmg -> 16 per 0.7 s, ~22.9 DPS)
  reachBonus: 0.6, // extra reach from the blade past the muzzle
  staCost: 8,
  aimRaise: 0.16, // seconds for the ready -> aimed pose blend to cover most of the way
  closeIn: 3.0, // AI ordered to stay far: uses the bayonet on enemies this close (tiles)
  chargeIn: 6.0, // AI at other distances: charges an enemy this close while the musket reloads
  chargeSlack: 1.5, // AI: ...and keeps at it until the enemy is this much further away
  leash: 9, // AI: only charges enemies within this many tiles of the leader
  minBout: 2.6, // AI: seconds of reload left that make fixing the bayonet worth it
};
const holdingMusket = m => !!m && m.team === 'party' && weapon(m).shape === 'musket';
/** 0..1 progress through the current fix/remove animation. */
function bayonetProgress(m) {
  if (!m.bayonetAction) return m.bayonetFixed ? 1 : 0;
  const dur = m.bayonetAction === 'fixing' ? BAYONET.fixTime : BAYONET.removeTime;
  const done = clamp(1 - (m.bayonetTimer || 0) / dur, 0, 1);
  return m.bayonetAction === 'fixing' ? done : 1 - done;
}
/** How far the bayonet is seated on the muzzle (0 = off, 1 = fixed), for drawing. */
const bayonetSeat = m => (holdingMusket(m) ? bayonetProgress(m) : 0);
/** Start fixing (if off) or removing (if fixed) the bayonet. Returns true when an animation started. */
function toggleBayonet(m) {
  if (!holdingMusket(m) || m.bayonetAction || m.stunT > 0) return false;
  m.bayonetAction = m.bayonetFixed ? 'removing' : 'fixing';
  m.bayonetTimer = m.bayonetFixed ? BAYONET.removeTime : BAYONET.fixTime;
  m.aimTime = null;
  if (m === ctrl) sfx('draw_weapon', m);
  return true;
}
function startBayonetFix(m) {
  return !m.bayonetFixed && !m.bayonetAction && toggleBayonet(m);
}
function startBayonetRemove(m) {
  return !!m.bayonetFixed && !m.bayonetAction && toggleBayonet(m);
}
/** Bayonet thrust: a forward melee lunge along the facing. */
function bayonetThrust(m) {
  if (m.bayonetMeleeT > 0 || m.bayonetCd > 0 || m.stunT > 0) return false;
  const w = weapon(m);
  if (!useSta(m, actionCost(m, BAYONET.staCost))) {
    if (m === ctrl) {
      say(m, 'Winded', '#8c8578');
      sfx('winded');
    }
    return false;
  }
  const reach = ((w.reach || 1.65) + BAYONET.reachBonus) * armReach(m);
  m.bayonetMeleeT = BAYONET.meleeTime;
  m.bayonetMeleeDur = BAYONET.meleeTime;
  m.bayonetCd = BAYONET.meleeCd;
  m.atk = {
    dir: 'thrust',
    t: 0,
    wind: 0.1,
    strike: 0.12,
    rec: BAYONET.meleeTime - 0.22,
    dmg: w.damage * BAYONET.damage * (1 + (m.mul ? m.mul.damage || 0 : 0)),
    reach,
    face: m.face,
    hit: new Set(),
    hold: false,
    wid: null,
    shape: 'sword',
    col: '#cfd6de',
    bayonet: true,
  };
  moveBody(m, Math.cos(m.face) * 0.12, Math.sin(m.face) * 0.12);
  return true;
}
const bayonetMeleeActive = m => (m.bayonetMeleeT || 0) > 0;
/** Musket shot spread: hip fire (LMB without RMB) is wide; shouldering the musket (RMB) narrows it over 1.2s. */
const musketSpread = m =>
  (steadiness(m) *
    standSpread(m) *
    (weapon(m).spreadMul ?? 1) *
    (m.aimTime === null ? MUSKET_HIP_SPREAD_DEG : 20 - 15 * clamp(m.aimTime / 1.2, 0, 1)) *
    Math.PI) /
  180;
/**
 * Aiming a weapon with `aimView` moves the view from your character toward the cursor, up to that many tiles.
 * The pull comes from where the cursor is on screen, so the view can't run away from it.
 */
function updateAimView(dt) {
  const reach = ctrl && ctrl.aimTime !== null ? weapon(ctrl).aimView || (weapon(ctrl).shape === 'crossbow' ? 5 : 0) : 0;
  let x = reach ? mouse.sx - VW / 2 : 0,
    y = reach ? mouse.sy - VH / 2 : 0;
  const tiles = Math.hypot(x / HW, y / HH) / Math.SQRT2;
  if (tiles > reach) {
    x *= reach / tiles;
    y *= reach / tiles;
  }
  const k = 1 - Math.exp(-10 * dt);
  aimPan.x += (x - aimPan.x) * k;
  aimPan.y += (y - aimPan.y) * k;
}
/** Crouching steadies bows and muskets: multiplies their spread and sway. */
const steadiness = m => (m.crouch ? D.crouch.spread : 1);
const MUSKET_HIP_SPREAD_DEG = 20;
function updateBayonet(m, dt, musket) {
  m.bayonetCd = Math.max(0, (m.bayonetCd || 0) - dt);
  if (m.bayonetMeleeT > 0) m.bayonetMeleeT = Math.max(0, m.bayonetMeleeT - dt);
  if (m.bayonetAction) {
    if (!musket) {
      // Switching away from the musket cancels an unfinished fix / removal
      m.bayonetAction = null;
      m.bayonetTimer = 0;
    } else {
      m.bayonetTimer -= dt;
      if (m.bayonetTimer <= 1e-9) {
        m.bayonetFixed = m.bayonetAction === 'fixing';
        if (m === ctrl) say(m, m.bayonetFixed ? 'Bayonet fixed' : 'Bayonet removed', '#f0ede4', 0.7);
        m.bayonetAction = null;
        m.bayonetTimer = 0;
      }
    }
  }
}
// Mount & Blade bow draw curve: tightens to sweet spot (0.55s–1.8s), then arm fatigue/sway degrades accuracy.
const BOW_DRAW = {
  fullDraw: 0.55,
  sweetEnd: 1.8,
  maxOverhold: 4.0,
  baseSpreadDeg: 16,
  sweetSpreadDeg: 1.8,
  maxSpreadDeg: 18,
  maxSwayDeg: 8,
  minSpeedFrac: 0.7, // partial draws launch slower; scales linearly with draw power up to full draw
};
function bowDrawMetrics(t, steady = 1) {
  const dt = Math.max(0, t || 0);
  let spreadDeg,
    power,
    swayRad = 0,
    phase = 'drawing',
    over = 0;
  if (dt <= BOW_DRAW.fullDraw) {
    const frac = dt / BOW_DRAW.fullDraw;
    spreadDeg = BOW_DRAW.baseSpreadDeg - (BOW_DRAW.baseSpreadDeg - BOW_DRAW.sweetSpreadDeg) * frac;
    power = 0.55 + 0.45 * frac;
    phase = 'drawing';
  } else if (dt <= BOW_DRAW.sweetEnd) {
    spreadDeg = BOW_DRAW.sweetSpreadDeg;
    power = 1.0;
    phase = 'sweet';
  } else {
    over = clamp((dt - BOW_DRAW.sweetEnd) / (BOW_DRAW.maxOverhold - BOW_DRAW.sweetEnd), 0, 1);
    spreadDeg = BOW_DRAW.sweetSpreadDeg + (BOW_DRAW.maxSpreadDeg - BOW_DRAW.sweetSpreadDeg) * over;
    power = 1.0 - 0.12 * over;
    swayRad = ((Math.sin(dt * 17) * 0.65 + Math.cos(dt * 29) * 0.35) * over * BOW_DRAW.maxSwayDeg * Math.PI) / 180;
    phase = 'overhold';
  }
  spreadDeg *= steady;
  swayRad *= steady;
  return {
    t: dt,
    spreadDeg,
    spreadRad: (spreadDeg * Math.PI) / 180,
    swayRad,
    power,
    phase,
    over,
  };
}
function updateWeapons(m, dt) {
  const shape = weapon(m).shape;
  const musket = shape === 'musket';
  const crossbow = shape === 'crossbow';
  const bow = shape === 'bow';
  if (m.team === 'party') updateBayonet(m, dt, musket);
  if (m.team === 'party') updateMusketLoad(m, dt);
  if (m.team === 'party') updateCrossbowLoad(m, dt);
  if (m.runes) {
    tickRunes(m, dt);
    tickVolley(m, dt);
  }
  if (m.standT > 0) tickStandShot(m, dt);
  // Wading in water stops the musket reload, and so do your own bayonet thrusts. Companions reload through theirs,
  // so they are back to shooting soon.
  const reloadPaused = musket && ((bayonetMeleeActive(m) && !m.ai) || !!m.inWater);
  for (const id in m.reloads) {
    if (IT[id] && IT[id].shape === 'musket' && !musket) continue;
    if (reloadPaused && IT[id] && IT[id].shape === 'musket') continue;
    // AI crossbows span on a timer while held; the player spans by hand (js/27-crossbow.js).
    const spanning = IT[id] && IT[id].shape === 'crossbow';
    if (spanning && !m.ai) continue;
    if (spanning && (weaponId(m) !== id || m.stunT > 0 || m.sprint)) continue;
    m.reloads[id] -= spanning && m.crouch ? dt / D.crouch.musketReload : dt;
    if (m.reloads[id] < 1e-8) delete m.reloads[id];
  }
  const blocked =
    m.ai ||
    m.stunT > 0 ||
    buildOn ||
    invOpen ||
    skillsOpen ||
    memOpen ||
    book ||
    radial ||
    orderMenu ||
    healRad ||
    aiming ||
    burst;
  if (m.aimTime !== null) {
    if (!(musket || crossbow) || blocked || (musket && (m.bayonetFixed || m.bayonetAction))) m.aimTime = null;
    else if (crossbow && !crossbowReady(m)) m.aimTime = null;
    else m.aimTime += dt / (crossbow && m.crouch ? D.crouch.spread : 1);
  }
  if (m.team === 'party') {
    // Pose blend: low ready (0) -> shouldered aim (1) while RMB is held
    const want = (musket || crossbow) && m.aimTime !== null ? 1 : 0;
    const k = 1 - Math.exp(-dt / (BAYONET.aimRaise * 0.5));
    m.aimBlend = (m.aimBlend || 0) + (want - (m.aimBlend || 0)) * k;
    if (Math.abs(want - m.aimBlend) < 0.005) m.aimBlend = want;
  }
  if (m.bowDrawing) {
    if (!bow || blocked) {
      m.bowDrawing = false;
      m.bowDraw = null;
    } else {
      m.bowDraw = (m.bowDraw || 0) + dt;
    }
  }
}
// Dual Wield: attacks are 35% quicker and deal 25% less damage while toggled on.
const DUAL_WIELD_SPEED = 0.35;
const DUAL_WIELD_DAMAGE = 0.75;
// Skill bonuses and Dual Wield stack additively on attack speed.
const attackSpeedOf = m =>
  1 +
  (m.mul ? m.mul.attackSpeed || 0 : 0) +
  (m.team === 'party' && dualWielding(m) ? DUAL_WIELD_SPEED : 0) +
  rageOf(m) * RAGE.attackSpeed +
  tuneOf(m, 'quick');
const dualDamageOf = m => (m.team === 'party' && dualWielding(m) ? DUAL_WIELD_DAMAGE : 1);
// While dual wielding, swings alternate between the ready hand and the other hand.
function swingWeaponId(m) {
  if (m.team === 'party' && dualWielding(m) && m.dualHand && m.dualHand !== m.hand && m.eq[m.dualHand])
    return m.eq[m.dualHand];
  return weaponId(m);
}
function startSwing(m, dir) {
  if (m.playing || m.hand === 'instrument') return; // both hands are on the instrument (js/63-bard.js)
  if (m === ctrl && guardHeld(m)) return; // no attacking from behind the guard
  if (m.atk) {
    // a click during a combo step asks for the next one
    if (m === ctrl && !m.ai && m.atk.pose) m.swingQueued = true;
    return;
  }
  if (m.stunT > 0 || !m.c.sword) return;
  const v = velocity(m);
  const wid = swingWeaponId(m),
    w = IT[wid] || UN;
  if (m.team === 'party' && w.shape === 'musket' && (m.bayonetFixed || m.bayonetAction)) {
    // Bayonet fixed: LMB thrusts with the bayonet; shooting is off (also while fixing / removing)
    if (m.bayonetFixed && !m.bayonetAction) bayonetThrust(m);
    return;
  }
  if (w.shape === 'musket' && m.inWater) {
    if (m === ctrl) {
      m.clickAt = time;
      sfx('musket_snap', m);
      say(m, 'Wet powder: cannot fire in water', '#8fd6f5', 1.0);
    }
    return;
  }
  if (w.shape === 'musket' && volleyLeft(m) && !m.runes.firing) return; // it is pouring out already (tickVolley)
  if (w.shape === 'musket' && m.team === 'party' && !m.ai && !musketTrigger(m, wid)) return;
  if (w.shape === 'musket' && holdStandShot(m, wid)) return;
  // Level 5 Quick Nock (Ranger bow): a hit lets the next arrow fly at once, at full draw, with no draw or reload.
  const quickNock = w.shape === 'bow' && m.quickNockT > 0 && spikeIs(m, 'ranger');
  if (!quickNock && (m.reloads[wid] > 0 || !crossbowReady(m, wid))) return;
  const swingCost = actionCost(m, w.staminaCost);
  if (!useSta(m, swingCost)) {
    if (m === ctrl) {
      say(m, 'Winded', '#8c8578');
      sfx('winded');
    }
    return;
  }
  if (w.range) {
    const crossbow = w.shape === 'crossbow';
    const musketSpike = w.shape === 'musket' && spikeIs(m, 'ranger');
    m.quickNockT = 0;
    if (crossbow && !m.ai) m.loads[wid] = newCrossbowLoad();
    else if (w.shape !== 'musket')
      m.reloads[wid] = quickNock ? 0 : crossbow ? crossbowReload(m, w) : w.reload / attackSpeedOf(m);
    else if (m.ai) m.reloads[wid] = musketAutoReload(m, w);
    else m.loads[wid] = newMusketLoad();
    if (m.team === 'party' && dualWielding(m) && dualOffId(m))
      m.dualHand = m.dualHand === 'secondary' ? 'weapon' : 'secondary';
    const bow = w.shape === 'bow';
    m.firedAt = time;
    const musket = w.shape === 'musket';
    const bowMetrics =
      bow && quickNock
        ? bowDrawMetrics(BOW_DRAW.fullDraw, steadiness(m))
        : bow && !m.ai && m.bowDraw !== null
          ? bowDrawMetrics(m.bowDraw, steadiness(m))
          : null;
    if (quickNock && m === ctrl) say(m, 'Quick Nock', '#f3c76a', 0.45);
    let angle = m.face;
    if (musket && !m.ai) {
      angle = worldBearing(screenBearing(m.face) + (rnd() * 2 - 1) * musketSpread(m));
    } else if (crossbow && !m.ai) {
      angle = worldBearing(screenBearing(m.face) + (rnd() * 2 - 1) * crossbowSpread(m));
    } else if (bowMetrics) {
      angle = worldBearing(screenBearing(m.face) + bowMetrics.swayRad + (rnd() * 2 - 1) * bowMetrics.spreadRad);
      m.bowDrawing = false;
      m.bowDraw = null;
    }
    sfx(bow ? (m.team === 'party' ? 'bow_shot' : 'arrow_shot') : musket ? 'musket_shot' : 'ballista', m);
    if (musket && WT_SND.muffle) WT_SND.muffle(); // brief global muffling right after the shot's crack
    if (musket) {
      const pose = musketPose(m);
      const barrel = weaponRigidPose(m, { shape: w.shape, len: w.reach }, pose, m.face, pose.handZ);
      const { x: mx, y: my, z: muzzleHeight } = barrel.tip;
      const muzzleZ = muzzleHeight * WU_Z - sinkPx(m, 30 * ZS);
      fx.push({ kind: 'muzzle', x: mx, y: my, gz: m.z || 0, z: muzzleZ, t: 0.11, dur: 0.11 });
      const cols = ['#e9e4d4', '#cfc9bc', '#9e9789', '#6e685e'];
      for (let i = 0; i < 12; i++) {
        const spA = angle + (rnd() - 0.5) * 0.85;
        const spd = 1.3 + rnd() * 2.8;
        const dur = 0.65 + rnd() * 0.45;
        fx.push({
          kind: 'smoke',
          gz: m.z || 0,
          x: mx + (rnd() - 0.5) * 0.22,
          y: my + (rnd() - 0.5) * 0.22,
          z: muzzleZ + (rnd() - 0.5) * 6,
          vx: Math.cos(spA) * spd,
          vy: Math.sin(spA) * spd,
          vz: 18 + rnd() * 16,
          size: 10 + rnd() * 8,
          c: cols[i % cols.length],
          t: dur,
          dur,
        });
      }
      const rx = -Math.cos(angle),
        ry = -Math.sin(angle);
      const pts = musketPoints(m);
      musketBlastFx(m, angle, pts.muzzle, pts.lock);
      const recMul = (m.crouch ? D.crouch.musketRecoil : 1) * kickShare(m);
      moveBody(m, rx * 0.14 * recMul, ry * 0.14 * recMul);
      m.kx += rx * 5.2 * recMul;
      m.ky += ry * 5.2 * recMul;
    }
    const tl = Math.min(w.range * 0.45, bow || crossbow ? 3.2 : 4.5);
    fx.push({
      kind: 'tracer',
      x0: m.x,
      y0: m.y,
      x1: m.x + Math.cos(angle) * tl,
      y1: m.y + Math.sin(angle) * tl,
      z0: (m.z || 0) + PROJECTILE_LAUNCH_Z,
      z1: (m.z || 0) + PROJECTILE_LAUNCH_Z,
      c: bow || crossbow ? '#e9e4d4' : '#fff0a8',
      t: bow ? 0.16 : 0.12,
      dur: bow ? 0.16 : 0.12,
      w: bow ? 2 : 3,
    });
    const shotSpeed =
      w.projectileSpeed * (bowMetrics ? BOW_DRAW.minSpeedFrac + (1 - BOW_DRAW.minSpeedFrac) * bowMetrics.power : 1);
    const cw = cursorWorld();
    const aim = aimProjectile3D(m, cw.x, cw.y, shotSpeed, { floorZ: cw.z, angle });
    const look = powerLook(m); // stronger looks in the campaign's power tiers (js/64-powershots.js)
    if (look >= 2 && !musket) powerShot(m, angle, look);
    const shot = {
      team: 'party',
      src: m,
      x: m.x,
      y: m.y,
      px: m.x,
      py: m.y,
      kind: bow || crossbow ? 'arrow' : 'bullet',
      heavy: crossbow, // punches through zombie plate and shoves what it hits
      vx: Math.cos(angle) * shotSpeed,
      vy: Math.sin(angle) * shotSpeed,
      r: 0.15,
      life: (w.range * shotReach(m)) / shotSpeed,
      dmg: w.damage * (1 + m.mul.damage) * dualDamageOf(m) * (bowMetrics ? bowMetrics.power : 1),
      // Projectile collision counts extra targets beyond the first hit.
      pierce: w.maxTargets - 1 + (musketSpike ? SPK().musketPierce || 1 : 0),
      hits: new Set(),
      look,
    };
    applyAim3D(shot, aim);
    if (m.ai && m.team === 'party') {
      // AI shooters aim along their own facing; use the floor along that line instead of the player's cursor.
      applyAim3D(
        shot,
        aimProjectile3D(m, m.x + Math.cos(angle) * w.range, m.y + Math.sin(angle) * w.range, shotSpeed, { angle })
      );
    }
    if (musket && isMageMusketeer(m)) fireRunes(m, wid, shot, angle);
    projs.push(shot);
    return;
  }
  const swordBonus = w.shape === 'sword' && m.mul ? m.mul.swordDamage || 0 : 0;
  const atkSpeed = attackSpeedOf(m);
  const sp = (m.c.meleeSpeed || 1) * w.speed * atkSpeed * (0.6 + 0.4 * v);
  if (m.team === 'party' && dualWielding(m) && dualOffId(m))
    m.dualHand = m.dualHand === 'secondary' ? 'weapon' : 'secondary';
  const rip = !!(m.riposteT > 0 && m.riposteId && m.riposteId.hp > 0 && m.riposteId.stunT > 0);
  if (rip) consumeRiposte(m);
  // Level 5 Follow-through: right after a strike lands, the next swing skips most of its wind-up (not stacked with riposte).
  const follow = !rip && m.followT > 0 && hasFollowThrough(m);
  m.followT = 0;
  if (follow && m === ctrl) say(m, 'Follow-through', '#f3c76a', 0.45);
  const C = CI();
  const windMul =
    (1 - Math.min(0.5, (m.mul && m.mul.windup) || 0)) *
    (rip ? C.riposteWindup || 0.12 : follow ? SPK().followWindup || 0.1 : 1);
  // Level 5 Cleave (Barbarian): two-handed swings cover a wider arc with more reach.
  const cleave = spikeIs(m, 'barbarian') && w.twoHanded;
  m.atk = {
    dir,
    t: 0,
    follow,
    riposte: rip,
    cleave,
    cost: swingCost,
    refunded: 0,
    wind: (SW.windup / sp) * windMul,
    strike: 0.13 / Math.sqrt(sp),
    rec: SW.recover / sp,
    dmg:
      w.damage *
      (m.c.meleeDamage || 1) *
      v *
      (1 + (m.mul ? m.mul.damage : 0) + swordBonus + rageOf(m) * RAGE.damage) *
      dualDamageOf(m),
    reach: w.reach * (cleave ? SPK().cleaveReach || 1.2 : 1) * armReach(m),
    face: m.face,
    hit: new Set(),
    hold: m === ctrl && !m.ai,
    wid: m.team === 'party' && dualWielding(m) ? wid : null, // which weapon this swing uses
    shape: w.shape || 'sword',
    col: w.color || '#e9e4d4',
  };
  m.swingQueued = false;
  if (!applyKnightRiposteSwing(m, m.atk)) choreograph(m, m.atk);
  if (m.team === 'party') m.guardT = 0;
}
/** The share of a swing's damage left for the next enemy once it has gone through `n` others. */
const pierceShare = n => Math.max(SW.pierce.min, SW.pierce.keep ** n);
function updateSwing(m, dt, foes) {
  const a = m.atk;
  if (!a) return;
  // hold to strike: the player's wind-up holds while left click is held; letting go strikes
  if (a.hold && (m !== ctrl || !mouse.l)) {
    // letting go of a held combo step aims it again
    if (a.comboStep && a.held) aimSwing(m, a);
    a.hold = false;
  }
  if (a.freeze > 0) {
    // a combo cut drags through what it hits, others stop dead
    a.freeze -= dt;
    if (!a.fig) return;
    a.t += dt * 0.2;
  } else a.t += dt;
  if (a.mpCosmetic) {
    stepSwing(m, a);
    if (!a.sw && a.t > a.wind) a.sw = true;
    if (a.t > a.wind + a.strike + a.rec) m.atk = null;
    return;
  }
  if (a.hold && a.t >= a.wind) {
    a.t = a.wind;
    a.face = m.face;
    a.held = true;
  }
  stepSwing(m, a);
  if (a.execution) {
    if (a.t > a.wind + a.strike + a.rec) {
      m.atk = null;
      if (typeof endKnightExecution === 'function') endKnightExecution(m);
    }
    return;
  }
  if (!a.sw && a.t > a.wind) {
    a.sw = true;
    const swSnd = a.bayonet
      ? 'swing_bayonet'
      : a.shape && WT_SND.defs && WT_SND.defs.sounds['swing_' + a.shape]
        ? 'swing_' + a.shape
        : 'swing';
    sfx(swSnd, m);
    // a combo step draws its own smear with the weapon (js/07-melee.js)
    if (!a.fig)
      fx.push({
        kind: 'slash',
        x: m.x,
        y: m.y,
        z: m.z || 0,
        face: a.face,
        dir: a.dir,
        reach: a.reach,
        shape: a.shape || 'sword',
        c: a.col || '#e9e4d4',
        t: 0.18,
        dur: 0.18,
      });
  }
  if (a.t > a.wind && a.t < a.wind + a.strike && (!a.fig || swingBeat(m, a))) {
    const fin = typeof knightFinisherArc === 'function' ? knightFinisherArc(m, a) : null;
    const arc =
      (fin ? fin.arc : null) || (a.arc || (a.dir === 'thrust' ? 0.45 : 1.15)) * (a.cleave ? SPK().cleaveArc || 1.4 : 1);
    let reach = swingReach(a);
    if (fin) {
      reach = fin.reach * (a.dir === 'thrust' ? 1.2 : 1);
      if (fin.dmg) a.dmg = fin.dmg;
    }
    const struck = foes.filter(e => {
      if (e.hp <= 0 || a.hit.has(e) || dist(e, m) - e.r > reach) return false;
      const ang = Math.atan2(e.y - m.y, e.x - m.x);
      return Math.abs(Math.atan2(Math.sin(ang - a.face), Math.cos(ang - a.face))) <= arc;
    });
    // the enemy the swing was aimed at takes the full blow, then the nearest
    if (struck.length > 1)
      struck.sort((p, q) => Number(q === a.aimed) - Number(p === a.aimed) || dist(p, m) - dist(q, m));
    for (const e of struck) {
      const dmg = a.dmg * pierceShare(a.hit.size);
      a.hit.add(e);
      const look = powerLook(m);
      meleeHit(m, e, dmg, a.dir, look >= 2 ? (a.kb ?? 3) * powerKnock(m) : a.kb);
      if (look >= 2) powerHit(m, e, look);
      swingImpact(a, m);
    }
    if (m.team === 'party' && !a.chop && !m.ai) {
      // cut the tree you are swinging at (a weapon with chopRadius also cuts every tree near it)
      for (let d = 0.4; d <= a.reach + 0.3; d += 0.2) {
        const tx = Math.floor(m.x + Math.cos(a.face) * d),
          ty = Math.floor(m.y + Math.sin(a.face) * d),
          t = tileAt(tx, ty);
        if (t === 2) {
          a.chop = true;
          chopSwing(m, weapon(m), a.dmg, tx, ty);
          break;
        }
        if (solidT(t)) break;
      }
    }
  }
  if (a.t > a.wind + a.strike + a.rec || linksNow(m, a)) {
    if (!a.flurry) noteSwingEnd(m, a);
    m.atk = null;
    chainSwing(m, a);
  }
}
/** Stop an attacker in its tracks for `secs`. */
function stagger(att, secs) {
  att.stunT = Math.max(att.stunT || 0, secs);
  if (att.atk) att.atk = null;
  if (att.st) {
    att.st = 'stun';
    att.t = att.stunT;
    att.anim = null;
  }
}
/** Too big to be put off a swing by a plain hit (data: sword.flinch). */
function flinchResists(e) {
  const F = SW.flinch,
    b = e.b || {};
  return (
    F.immuneFlags.some(k => e[k] || b[k]) || F.immuneAi.includes(b.ai) || F.immuneTypes.includes(e.type) || !!e.dummy
  );
}
/**
 * A light enemy hit in its wind-up loses that attack and stands a moment. Not a stun: `stunT` stays put, so it opens
 * no Riposte or Execution. After one it can't be put off again for `immunity` seconds, so it gets its swing in.
 */
function flinch(e) {
  const F = SW.flinch;
  if (!F || e.hp <= 0 || e.st !== 'wind' || time < (e.flinchReady || 0) || flinchResists(e)) return;
  e.flinchReady = time + F.immunity;
  e.st = 'rec';
  e.t = F.seconds;
  e.anim = null;
  foeInterrupt(e);
}
/** A plain block staggers lesser enemies: not the big ones, nor those well above the blocker's level. */
const blockStuns = (att, def) =>
  att.team === 'enemy' && !att.b.sturdy && combatLevel(att) - combatLevel(def) < SW.blockStunLead;
// resolve a melee hit, including directional block and parry
function meleeHit(att, def, dmg, dir, kb = 3) {
  if (def.blocking && def.stunT <= 0) {
    const right = def.blockDir === dir;
    const bc =
      def.team === 'party' ? (def.c.blockCost || 1) * (1 - Math.min(0.7, (def.mul && def.mul.blockCost) || 0)) : 1;
    // a much stronger attacker drains a weaker guard by as much as it out-levels it
    const cost = dmg * gap(att, def) * SW.blockCostPerDamage * bc,
      had = def.sta ?? 0;
    def.sta = Math.max(0, had - cost);
    def.staT = 0.7;
    if (cost > had) {
      // not enough stamina to hold the guard: it breaks, the rest of the blow lands and the blocker staggers
      const stun = SW.guardBreakStun ?? 0.8;
      def.blocking = false;
      def.stunT = Math.max(def.stunT || 0, stun);
      if (def.team === 'enemy') {
        def.st = 'stun';
        def.t = stun;
        def.anim = null;
      } else def.atk = null;
      say(def, 'Guard broken', '#ff6b6b', 0.8);
      sfx('guard_break', def);
      if (def === ctrl) partyQuip('guard_break', def);
      {
        const mx = (att.x + def.x) / 2,
          my = (att.y + def.y) / 2;
        fxRing(mx, my, 0.15, 1.1, 3.2, '#ff6b6b', 0.35, def.z || 0);
        fxHitSparks(mx, my, 20, Math.atan2(att.y - def.y, att.x - def.x), 16, def.z || 0);
        fx.push({ kind: 'spark', x: mx, y: my, t: 0.3 });
      }
      damage(def, dmg * (1 - had / cost), att, { kb: 4 });
      return;
    }
    // a heavy only staggers to a parry made on nearly full stamina
    const braced = att.b && att.b.ai === 'heavy' && had < 0.9 * (def.team === 'party' ? maxSta(def) : def.maxSta || 1);
    if (right && def.parryT > 0 && !braced) {
      stagger(att, SW.parryStun + ((def.add && def.add.parryStun) || 0));
      markRiposte(def, att);
      say(def, 'Parry!', '#7fe3ff');
      sfx('parry', def);
      guardCaught(def, dir, SW.guard.parryHold);
      if (def === ctrl) partyQuip('parry', def);
      if (typeof knightParryShock === 'function') knightParryShock(def);
      if (typeof knightFlurryParryExtend === 'function') knightFlurryParryExtend(def);
      {
        const mx = (att.x + def.x) / 2,
          my = (att.y + def.y) / 2;
        fxRing(mx, my, 0.12, 1.05, 3.0, '#7fe3ff', 0.32, def.z || 0);
        fxGlint(mx, my, 22, 22, '#fffdf0', def.z || 0, 0.16);
        fxHitSparks(mx, my, 20, Math.atan2(att.y - def.y, att.x - def.x), 18, def.z || 0);
        fx.push({ kind: 'spark', x: mx, y: my, t: 0.3 });
      }
      return;
    }
    if (right) {
      say(def, 'Block', '#9fb0c8', 0.5);
      sfx('block', def);
      guardCaught(def, dir);
      if (def.team === 'party' && blockStuns(att, def)) {
        stagger(att, SW.blockStun);
        markRiposte(def, att);
      }
      fxHitSparks(
        (att.x + def.x) / 2,
        (att.y + def.y) / 2,
        20,
        Math.atan2(att.y - def.y, att.x - def.x),
        14,
        def.z || 0
      );
      fx.push({ kind: 'spark', x: (att.x + def.x) / 2, y: (att.y + def.y) / 2, t: 0.2 });
      return;
    }
    dmg *= Math.max(0.1, SW.wrongGuardDamage - ((def.add && def.add.wrongGuard) || 0));
    say(def, 'Wrong guard', '#ff6b6b', 0.6);
  }
  if (burstRoom('spark')) fxHitSparks(def.x, def.y, 20, Math.atan2(def.y - att.y, def.x - att.x), 8, def.z || 0);
  damage(def, dmg, att, { kb });
  if (att.team === 'party' && def.team === 'enemy') flinch(def);
}
function damage(t, dmg, src, o = {}) {
  if ((godmode || devGod) && t.team === 'party') return;
  if (t.hp <= 0) return;
  if (t.warded) return void (time - (t.wardAt || 0) > 0.8 && ((t.wardAt = time), say(t, 'Warded', '#b98cff', 0.8)));
  if (t.type === 'zombie_bomber' && t.hp > 0 && intensityRangedDetonate(t, src, o)) return;
  if (t.team === 'enemy') {
    if (supporting(o.by || src)) dmg *= SUPPORT_DAMAGE;
    if (t.markT > 0) dmg *= 1 + ABIL.markTarget.bonus;
    const by = o.by || src;
    if (by && by.add && by.add.execute && t.hp < t.maxhp * 0.3) dmg *= 1 + by.add.execute;
  }
  const att = attackerOf(src, o);
  dmg *= gap(att, t);
  if (t.team === 'enemy') dmg *= 1 + tuneOf(att, 'power');
  if (t.team === 'party') {
    dmg *= (1 - armor(t)) * (1 - tuneOf(t, 'guard'));
    if (typeof knightCoverMul === 'function') dmg *= knightCoverMul(t, src);
  }
  const plated = t.zombie && dmg > 0 && !o.heavy && plateStops(t, src);
  if (plated) dmg *= WV.armored.plate;
  dmg = Math.round(dmg);
  if (dmg <= 0) return;
  if (t.team === 'party') waveHurtBy(t, src, att);
  if (t.team === 'party' && shieldOf(t)) {
    dmg = throughShield(t, dmg);
    fx.push({ kind: 'ring', x: t.x, y: t.y, r: 0.6, t: 0.25, c: '#bfeccb' });
    if (dmg <= 0) return;
  }
  if (t.playing) breakSong(t, dmg);
  // a blow nobody saw coming lands harder; a survivor knows where it came from
  const unaware = t.team === 'enemy' && t.post && !t.aggro && stealthOn();
  if (unaware && src && src !== t) dmg *= STEALTH().sneakDamage || 1;
  if (t.team === 'enemy' && !t.dummy) addTally(att, 'damage', shown(Math.min(dmg, t.hp), t)); // no overkill
  if (t.team === 'enemy' && !t.dummy && dmg > 0) waveActed(att);
  t.hp -= dmg;
  if (t.team === 'party' && typeof knightTryLastStand === 'function') dmg = knightTryLastStand(t, dmg);
  if (t.team === 'party' && t.graceT > 0 && t.hp <= 0) t.hp = 1;
  if (
    t.hp > 0 &&
    t.type === 'zombie_armored' &&
    att &&
    att.team === 'party' &&
    ((att.atk && (att.atk.riposte || att.atk.finisher)) || o.exposeBack)
  )
    exposeArmoredBack(t, att);
  if (unaware && t.hp > 0) alarm(t, (src && src.team === 'party' ? src : src && src.src) || ctrl);
  if (t.dummy) devHit(t, Math.max(1, Math.round(shown(dmg, t))));
  if (t.team === 'enemy') {
    // whoever last hurt it gets the kill (fire keeps burning in the name of the member who lit it)
    const by = o.by || (src && (src.team === 'party' && src.c ? src : src.src));
    if (by) t.lastBy = by;
  }
  if (t.brand && src !== t) brandPay(t, att); // not from burning
  t.flash = 0.12;
  t.hurtT = 0.2;
  if (t.hp > 0 && zombieStrikeQualifies(t, dmg, src, o)) zombieStrikeHit(t);
  if (t.hp > 0 && (t.team === 'party' || burstRoom('sound')))
    sfx(t.team === 'party' ? 'hurt' : plated ? 'block' : t.b.undead && !t.zombie ? 'hit_bone' : 'hit_flesh', t);
  if (t.team === 'enemy') t.aggro = true;
  const a = Math.atan2(t.y - src.y, t.x - src.x);
  let kb = o.kb ?? 2;
  if (t.team === 'party' && kb > 0 && src !== t) {
    // a hit worth a good share of your health throws you back; a light one hardly moves you
    const R = SW.recoil;
    if (dmg > t.maxhp * R.share) {
      kb = Math.max(kb, R.push);
      t.recoilT = R.time;
      if (t === ctrl) joltCamera(R.shake);
    } else if (kb <= 3) kb = Math.min(kb, R.lightPush);
  }
  const heft = t.b && (t.b.ai === 'heavy' || t.b.ai === 'prince' || t.type === 'zombie_armored') ? 0.4 : 1;
  t.kx += Math.cos(a) * kb * heft;
  t.ky += Math.sin(a) * kb * heft;
  const strike = src !== t && !o.noZombieHit && attackerOf(src) === att; // not burning, spikes or aftershocks
  damageText(t, shown(dmg, t), att, plated ? NUMBER_DULL : o.col || (t.team === 'party' ? '#ff6b6b' : '#fff'), strike);
  if (t.hp <= 0) {
    const room = t.team === 'party' || burstRoom('sound');
    fx.push({ kind: 'puff', x: t.x, y: t.y, t: 0.4, c: t.team === 'party' ? t.c.color : t.b.color });
    if (room) sfx(t.team === 'party' ? 'member_fall' : t.zombie ? 'zombie_death' : 'enemy_death', t);
    if (t.team === 'party') memberDown(t);
    else {
      enemyDies(t, src, o, att);
      if (isMember(att) && att === src) refundSwing(att); // a kill with the swing itself
      if (isMember(att) && !o.proj && att.team === 'party') gainAggression(att, !!(att.atk && att.atk.finisher));
      onPartyKill(t.lastBy);
      waveKill(t);
      delveKill(t);
      gainXp(enemyXp(t), t.lastBy);
      if (t.b && (t.b.ai === 'heavy' || t.type === 'troll' || t.type === 'brute' || t.boss || t.elite))
        partyQuip('big_kill', t.lastBy || ctrl);
      enemyDrops(t);
    }
  }
}
// ---------- levels and skills ----------
const xpNeed = lv => Math.round(LV.xpFirst * Math.pow(LV.xpGrowth, lv - 1));
// "stat +N[%] [xMax] [at-sign Level]" entries, e.g. "manaCost +5% x3" or "overchannel +1 x1 @5".
function parseSkills(str) {
  const out = [];
  for (const part of String(str || '').split(',')) {
    const mm = part.trim().match(/^([a-zA-Z]+)\s*\+?\s*([\d.]+)\s*(%?)\s*(?:x\s*(\d+))?\s*(?:@\s*(\d+))?$/);
    if (mm)
      out.push({
        id: mm[1] + (mm[3] ? '%' : ''),
        stat: mm[1],
        amt: +mm[2],
        pct: !!mm[3],
        max: +mm[4] || 1,
        level: +mm[5] || 1,
      });
  }
  return out;
}
const SKILL_NAME = {
  hp: 'Health',
  stamina: 'Stamina',
  mana: 'Mana',
  ink: 'Ink',
  speed: 'Move speed',
  damage: 'Weapon damage',
  armor: 'Armour',
  manaRegen: 'Mana regen',
  staminaRegen: 'Stamina regen',
  manaCost: 'Spell cost reduction',
  manaIdle: 'Focused regen (3s idle)',
  manaOnKill: 'Mana per kill',
  overchannel: 'Overchannel',
};
/** Player-facing line for a stat board skill. */
function skillLabel(sk) {
  if (sk.stat === 'hp' && !/%/.test(sk.id) && ctrl) return 'HEALTH  +' + fmtNum(shown(sk.amt, ctrl)) + ' per rank';
  if (sk.stat === 'overchannel') return 'OVERCHANNEL: ' + (LV.overchannelHpPerMana || 2) + ' HP PER MISSING MANA';
  return (SKILL_NAME[sk.stat] || sk.stat).toUpperCase() + '  +' + sk.amt + (sk.pct ? '%' : '') + ' per rank';
}
/** XP for a kill: all of it to the member who made it, teamXpShare of it to everyone else alive, more to a bard who was helping. */
function gainXp(n, killer) {
  // a companion who is holding back hands you the kill
  if (supporting(killer)) killer = storyPlayer() || killer;
  const share = delving() ? DG.xpShare : LV.teamXpShare;
  for (const m of party)
    addXp(m, m === killer ? n : n * (helpedBy(killer, m) ? Math.max(share, D.bard.xpShare) : share));
}
/** After a spell gave `patient` back hp health: it pushes an infection back, and earns a Cleric XP (nobody else earns it, and overhealing counts for nothing). */
function healXp(m, hp, patient) {
  if (patient) pushInfection(patient, m, hp);
  if (hp > 0) waveActed(m);
  if (m && m.cid === 'cleric' && m.hp > 0 && hp > 0) addXp(m, hp * LV.xpPerHeal);
}
function addXp(m, n) {
  if (godmode) return; // Manual level selection stays fixed while testing.
  if (m.level >= levelCap()) return;
  m.xp += n;
  while (m.level < levelCap() && m.xp >= xpNeed(m.level)) {
    m.xp -= xpNeed(m.level);
    m.level++;
    m.points += LV.pointsPerLevel;
    applyLevelGrowth(m, 1);
    const newTier = tiered() && PT.from.includes(m.level);
    if (newTier) powerTierUp(m);
    gradeForts();
    gainLevelPerks(m, m.level - 1, m.level);
    if (m === ctrl) {
      // the tree pops up on its own once nothing is close (js/50-skilltree.js)
      if (usesTree() && !m.classless) m.treeNew = true;
      banner(
        (!newTier ? '' : canBuild() ? 'YOUR ATTACKS AND BUILDINGS GROW STRONGER · ' : 'YOUR ATTACKS GROW STRONGER · ') +
          'LEVEL ' +
          m.level +
          ' · +' +
          LV.pointsPerLevel +
          ' SKILL POINT (' +
          keyName(KB.skills) +
          ')',
        '#f0ede4'
      );
    }
    say(m, 'LEVEL ' + m.level, '#f0ede4', 1.6);
    if (m === ctrl) partyQuip('level_up', m);
    sfx('level_up');
    fx.push({ kind: 'ring', x: m.x, y: m.y, r: 1.2, t: 0.5, c: '#f3c76a' });
  }
}
/** Stat growth for `levels` level-ups (levels.hpPerLevel / staminaPerLevel / manaPerLevel), then refill if healOnLevelUp. */
function applyLevelGrowth(m, levels) {
  if (!(levels > 0)) return;
  // Per-class growth (classes.<id>.hpPerLevel ...) falls back to the shared levels numbers.
  const cl = CL[m.cid] || {};
  const per = k => (typeof cl[k] === 'number' ? cl[k] : LV[k] || 0);
  const hp = per('hpPerLevel') * levels;
  m.c.hp += hp;
  m.maxhp += hp;
  m.hp += hp;
  m.c.stamina += per('staminaPerLevel') * levels;
  if (m.c.mana > 0) m.c.mana += per('manaPerLevel') * levels;
  if (LV.healOnLevelUp) {
    m.hp = m.maxhp;
    m.sta = maxSta(m);
    m.mana = m.c.mana;
  }
}
function applySkillRank(m, sk) {
  if (sk.pct) {
    if (sk.stat in m.mul) m.mul[sk.stat] += sk.amt / 100;
  } else if (sk.stat === 'hp') {
    m.c.hp += sk.amt;
    m.maxhp += sk.amt;
    m.hp += sk.amt;
  } else if (sk.stat in m.c) m.c[sk.stat] += sk.amt;
  else if (sk.stat in m.add) m.add[sk.stat] += sk.amt;
}
function buySkill(m, sk) {
  const r = m.ranks[sk.id] || 0;
  if (m.points <= 0 || r >= sk.max || m.level < (sk.level || 1)) return false;
  m.points--;
  m.ranks[sk.id] = r + 1;
  applySkillRank(m, sk);
  return true;
}
// ---------- class perks (levels.classPerks) ----------
const LEGACY_CLASS_SKILLS = {
  knight: 'hp +10 x5, stamina +10 x5, armor +2% x5, damage +4% x5',
  mage: 'mana +10 x5, manaRegen +10% x5, manaCost +5% x3, manaIdle +25% x2, manaOnKill +3 x3, ink +8 x5, hp +6 x5, overchannel +1 x1 @5',
  cleric: 'mana +10 x5, manaRegen +10% x5, manaCost +5% x3, manaOnKill +3 x2, hp +8 x5, stamina +6 x5',
  darkpriest:
    'mana +10 x5, ink +8 x5, manaCost +5% x3, manaOnKill +3 x3, hp +8 x5, damage +4% x5, overchannel +1 x1 @5',
  barbarian: 'hp +12 x5, stamina +12 x5, damage +5% x5, speed +0.1 x3',
  engineer: 'hp +8 x5, stamina +10 x5, speed +0.1 x3, damage +4% x5',
  ranger: 'hp +10 x5, stamina +10 x5, armor +2% x5, damage +4% x5',
  bard: 'hp +8 x5, stamina +8 x5, speed +0.1 x3, damage +4% x5',
};
const PERK_SPLIT_MIG = 1;
const traitRankKey = id => 'trait:' + id;
/** Player-facing sections for the class / general / tree tabs (`levels.perkSections`). */
function perkSection(id) {
  const s = (LV.perkSections && LV.perkSections[id]) || {};
  return { title: s.title || id, desc: s.desc || '' };
}
function classPerks(m) {
  const list = LV.classPerks && LV.classPerks[m.cid];
  return Array.isArray(list) ? list : [];
}
function classPerkLabel(pk) {
  return pk.name.toUpperCase();
}
function applyClassPerkRank(m, pk) {
  const amt = pk.amt || 0;
  if (pk.mul && m.mul[pk.mul] !== undefined) m.mul[pk.mul] += amt;
  else if (pk.add && m.add[pk.add] !== undefined) {
    if (pk.add === 'wrongGuard') m.add.wrongGuard += amt / 100;
    else m.add[pk.add] += amt;
  }
}
function buyClassPerk(m, pk) {
  const key = traitRankKey(pk.id);
  const r = m.ranks[key] || 0;
  if (m.points <= 0 || r >= pk.max || m.level < (pk.level || 1)) return false;
  m.points--;
  m.ranks[key] = r + 1;
  applyClassPerkRank(m, pk);
  return true;
}
function reapplyPurchasedSkills(m) {
  for (const sk of generalSkills(m)) for (let i = 0; i < (m.ranks[sk.id] || 0); i++) applySkillRank(m, sk);
  for (const pk of classPerks(m))
    for (let i = 0; i < (m.ranks[traitRankKey(pk.id)] || 0); i++) applyClassPerkRank(m, pk);
  const atree = classSkillTree(m.cid);
  if (atree) for (const n of atree.nodes) if (m.ranks[treeRankKey(n.id)]) applyTreeNodeEffect(m, n);
  if (usesTree() && m.tree) {
    const dtree = skillTreeFor(m.cid);
    for (const n of dtree.nodes) {
      if (!m.tree[n.id]) continue;
      if (n.kind === 'prop') {
        const v = treeGain(m, n);
        applyTreeStat(m, n.stat, v);
        m.treeStats[n.stat] = (m.treeStats[n.stat] || 0) + v;
      } else if (n.spell) {
        m.known[n.spell] = true;
        slotSpell(m, n.spell);
      } else if (n.perk) applyPerk(m, n.perk);
    }
  }
}
/** Refund old class stat boards and dot-tree stat/perk dots once; works in co-op via member save. */
function migratePerkSplit(m) {
  if (!m || (m.perkSplitMig || 0) >= PERK_SPLIT_MIG) return;
  let refund = 0;
  for (const sk of parseSkills(LEGACY_CLASS_SKILLS[m.cid] || '')) {
    const r = m.ranks[sk.id] || 0;
    if (r) {
      refund += r;
      delete m.ranks[sk.id];
    }
  }
  if (usesTree() && m.tree) {
    const dtree = skillTreeFor(m.cid);
    for (const id of Object.keys(m.tree)) {
      if (!m.tree[id]) continue;
      const n = dtree.byId.get(id);
      if (n && (n.kind === 'prop' || n.perk)) {
        m.treePts = (m.treePts || 0) + 1;
        delete m.tree[id];
      }
    }
    if (m.treeStats) m.treeStats = {};
  }
  const lv = m.level,
    xp = m.xp,
    hpR = m.maxhp > 0 ? m.hp / m.maxhp : 1,
    sta = m.sta,
    mana = m.mana,
    ranks = { ...m.ranks },
    tree = m.tree ? { ...m.tree } : {},
    treePts = m.treePts || 0,
    extra = refund;
  setMemberLevel(m, 1);
  setMemberLevel(m, lv);
  m.xp = xp;
  m.points += extra;
  m.ranks = ranks;
  m.tree = tree;
  m.treePts = treePts;
  reapplyPurchasedSkills(m);
  m.hp = Math.max(1, m.maxhp * hpR);
  m.sta = Math.min(maxSta(m), sta);
  if (m.c.mana > 0) m.mana = Math.min(m.c.mana, mana);
  m.perkSplitMig = PERK_SPLIT_MIG;
  if (extra > 0 && m === ctrl) say(m, 'Perks reorganised — skill points refunded.', '#f0ede4', 2.2);
}
function migratePerkSplitParty() {
  for (const m of party) migratePerkSplit(m);
}
// ---------- class abilities (Sword Flurry — Duelist capstone; numbers in defaults.json knightSkills.swordFlurry) ----------
function knightFlurryCfg() {
  const F = /** @type {any} */ ((D.knightSkills && D.knightSkills.swordFlurry) || {});
  const hits = F.hits != null ? F.hits : 15;
  const duration = F.duration != null ? F.duration : 2;
  return {
    hits,
    duration,
    interval: duration / Math.max(1, hits),
    damageMul: F.damageMul != null ? F.damageMul : 0.35,
    cooldown: F.cooldown != null ? F.cooldown : 17,
    parryExtend: F.parryExtendSeconds != null ? F.parryExtendSeconds : 0.65,
    parryHits: F.parryBonusHits != null ? F.parryBonusHits : 4,
  };
}

function startFlurryThrust(m) {
  const v = velocity(m),
    w = weapon(m);
  if (w.shape !== 'sword') return;
  const swordBonus = m.mul ? m.mul.swordDamage || 0 : 0;
  const { damageMul } = knightFlurryCfg();
  m.atk = {
    dir: 'thrust',
    t: 0,
    wind: 0.04,
    strike: 0.1,
    rec: 0.04,
    dmg: w.damage * (m.c.meleeDamage || 1) * v * (1 + (m.mul ? m.mul.damage : 0) + swordBonus) * damageMul,
    reach: w.reach * armReach(m),
    face: m.face,
    hit: new Set(),
    hold: false,
    flurry: true,
  };
}
// Which V abilities the member has unlocked, in tree order.
const ABILITY_IDS = ['swordFlurry', 'dualWield', 'wheelStrike', 'turnUndead'];
const ABILITY_NAME = {
  swordFlurry: 'Sword Flurry',
  dualWield: 'Dual Wield',
  wheelStrike: 'Wheel strike',
  turnUndead: 'Turn Undead',
  shoulderCharge: 'Shoulder Charge',
  throwingAxe: 'Throwing Axe',
  swivelGun: 'Swivel Volley',
  glyphTurret: 'Glyph Turret',
  fieldTurret: 'Glyph Turret',
  quickBarricade: 'Quick Barricade',
  markTarget: 'Mark Target',
};
const unlockedAbilities = m => classAbilities(m).concat(m.abilities ? ABILITY_IDS.filter(id => m.abilities[id]) : []);
// The V ability in use: the equipped one if still unlocked, else the only unlocked one.
function activeAbility(m) {
  const list = unlockedAbilities(m);
  if (m.activeAbility && list.includes(m.activeAbility)) return m.activeAbility;
  return list.length ? list[0] : null;
}
// Equip an unlocked V ability. Leaving Dual Wield switches it off.
function equipAbility(m, id) {
  if (!unlockedAbilities(m).includes(id)) return false;
  if (id !== 'dualWield') m.dualWieldOn = false;
  m.activeAbility = id;
  return true;
}
function toggleDualWield(m) {
  m.dualWieldOn = !m.dualWieldOn;
  m.dualHand = m.hand === 'secondary' ? 'secondary' : 'weapon';
  m.blocking = false;
  m.parryT = 0;
  if (m === ctrl) {
    const missing = m.dualWieldOn && !(m.eq.weapon && m.eq.secondary);
    say(
      m,
      'Dual Wield ' + (m.dualWieldOn ? 'ON' : 'OFF') + (missing ? ' (no secondary weapon)' : ''),
      m.dualWieldOn ? '#f0ede4' : '#b8b0a0',
      0.9
    );
    sfx('ui_click');
  }
  return true;
}
// Q: each class's ultimate. None are designed yet, so non-glyph classes get a placeholder notice.
function triggerUltimate(m) {
  if (!m || m.hp <= 0 || m.stunT > 0) return false;
  if (m === ctrl) {
    say(m, 'No ultimate unlocked yet', '#8c8578');
    sfx('ui_denied');
  }
  return false;
}
function triggerAbility(m) {
  if (!m || m.hp <= 0 || m.stunT > 0) return false;
  const ability = activeAbility(m);
  if (!ability) {
    if (m === ctrl) {
      say(m, 'No ability unlocked', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  if (ability === 'dualWield') return toggleDualWield(m);
  if (ability === 'wheelStrike' && typeof startWheelStrike === 'function') return startWheelStrike(m);
  if (ability === 'turnUndead') return castTurnUndeadAbility(m);
  if (ABIL[ability]) return useClassAbility(m, ability);
  if (!m.abilities || !m.abilities.swordFlurry) return false;
  if (m.flurry) return false;
  const cd = m.abilityCd ? m.abilityCd.swordFlurry || 0 : 0;
  if (cd > 0) {
    if (m === ctrl) {
      say(m, 'Sword Flurry: ' + Math.ceil(cd) + 's', '#8c8578');
      sfx('ui_denied');
    }
    return false;
  }
  if (weapon(m).shape !== 'sword') {
    if (m === ctrl) {
      say(m, 'Sword required', '#e14b4b');
      sfx('ui_denied');
    }
    return false;
  }
  m.blocking = false;
  m.parryT = 0;
  m.aimTime = null;
  const F = knightFlurryCfg();
  const hits = F.hits + ((m.add && m.add.flurryHits) || 0);
  m.abilityCd.swordFlurry = Math.max(3, F.cooldown - ((m.add && m.add.flurryCd) || 0));
  m.flurry = { left: hits - 1, timer: F.interval, interval: F.interval, timeLeft: F.duration };
  startFlurryThrust(m);
  if (m === ctrl) say(m, 'Sword Flurry!', '#f0ede4', 0.9);
  return true;
}
function updateFlurry(m, dt) {
  if (m.abilityCd && m.abilityCd.swordFlurry > 0) m.abilityCd.swordFlurry = Math.max(0, m.abilityCd.swordFlurry - dt);
  if (m.abilityCd && m.abilityCd.turnUndead > 0) m.abilityCd.turnUndead = Math.max(0, m.abilityCd.turnUndead - dt);
  if (m.followT > 0) m.followT = Math.max(0, m.followT - dt);
  if (m.quickNockT > 0) m.quickNockT = Math.max(0, m.quickNockT - dt);
  if (!m.flurry) return;
  if (m.stunT > 0 || weapon(m).shape !== 'sword') {
    m.flurry = null;
    return;
  }
  if (m.flurry.timeLeft != null) {
    m.flurry.timeLeft -= dt;
    if (m.flurry.timeLeft <= 0) {
      m.flurry = null;
      return;
    }
  }
  m.flurry.timer -= dt;
  if (m.flurry.timer <= 0) {
    if (m.flurry.left > 0) {
      m.flurry.left--;
      m.flurry.timer += m.flurry.interval;
      startFlurryThrust(m);
    } else if (!m.atk) {
      m.flurry = null;
    }
  }
}

// ---------- authored class skill trees (data/skills.json) ----------
function classSkillTree(cid) {
  const cls = window.WT_SKILLS_DEFAULT && WT_SKILLS_DEFAULT.classes && WT_SKILLS_DEFAULT.classes[cid];
  return cls && cls.tree && cls.tree.nodes && cls.tree.nodes.length ? cls.tree : null;
}
const treeRankKey = id => 'node:' + id;
const treeNodeIsPlaceholder = n => !n.entry || !n.entry.trim();
const treeNodeSoon = n => !!(n && n.soon);
function treeNodeUnlocked(m, tree, n) {
  if (treeNodeIsPlaceholder(n) || treeNodeSoon(n)) return false;
  if (m.level < (n.level || 1)) return false;
  const parents = tree.links.filter(e => e.to === n.id);
  return parents.every(e => (m.ranks[treeRankKey(e.from)] || 0) > 0);
}
// Polished entry lines (see HANDOFF.md rules) drive the effects; older raw phrasings are still accepted.
function applyTreeNodeEffect(m, n) {
  // Stat lines only: numbers inside an ability description (e.g. Dual Wield's +35% attack speed) are not passive bonuses.
  const entry = String(n.entry || '');
  const text = entry
    .split('\n')
    .filter(line => !/ability/i.test(line))
    .join('\n');
  const staRegen = text.match(/\+([\d.]+)\s*stamina\/s/i);
  if (staRegen) m.add.staminaRegen += +staRegen[1];
  const swordDmg = text.match(/\+([\d.]+)%\s*(?:dmg\s+with\s+sword|sword\s+damage)/i);
  if (swordDmg) m.mul.swordDamage += +swordDmg[1] / 100;
  const staPct = text.match(/\+([\d.]+)%\s*(?:max\s+)?stamina(?!\/s)/i);
  if (staPct) {
    const prevMax = maxSta(m);
    m.mul.stamina += +staPct[1] / 100;
    const gain = maxSta(m) - prevMax;
    if (gain > 0) m.sta = Math.min(maxSta(m), m.sta + gain);
  }
  const atkSpd = text.match(/\+([\d.]+)%\s*(?:atk|attack)\s*speed/i);
  if (atkSpd) m.mul.attackSpeed += +atkSpd[1] / 100;
  // "+5% Damage" is all damage; the Sword Damage and Dual Wield lines are matched above or excluded.
  const allDmg = text.match(/\+([\d.]+)%\s*(?:all\s+)?damage\b/i);
  if (allDmg) m.mul.damage += +allDmg[1] / 100;
  const maxHp = text.match(/\+([\d.]+)\s*max\s*hp\b/i);
  if (maxHp) {
    m.c.hp += +maxHp[1];
    m.maxhp += +maxHp[1];
    m.hp += +maxHp[1];
  }
  const armour = text.match(/\+([\d.]+)%\s*armou?r\b/i);
  if (armour) m.mul.armor += +armour[1] / 100;
  const parryWin = text.match(/parry\s+window\s*\+([\d.]+)\s*s/i);
  if (parryWin) m.add.parryWindow += +parryWin[1];
  const parryStun = text.match(/parry\s+stun\s*\+([\d.]+)\s*s/i);
  if (parryStun) m.add.parryStun += +parryStun[1];
  const blockCost = text.match(/-([\d.]+)%\s*block\s+stamina\s+cost/i);
  if (blockCost) m.mul.blockCost += +blockCost[1] / 100;
  const wrongGuard = text.match(/wrong-guard\s+damage\s+taken\s*-([\d.]+)%/i);
  if (wrongGuard) m.add.wrongGuard += +wrongGuard[1] / 100;
  const followWin = text.match(/follow-through\s+window\s*\+([\d.]+)\s*s/i);
  if (followWin) m.add.followWindow += +followWin[1];
  const windup = text.match(/-([\d.]+)%\s*wind-up\s+time/i);
  if (windup) m.mul.windup += +windup[1] / 100;
  const flurry = entry.match(/sword\s+flurry:\s*\+(\d+)\s*thrusts?,\s*-([\d.]+)\s*s\s*cooldown/i);
  if (flurry) {
    m.add.flurryHits += +flurry[1];
    m.add.flurryCd += +flurry[2];
  }
  const before = unlockedAbilities(m).length;
  if (/Sword\s+Flurry/i.test(entry) && /ability/i.test(entry)) m.abilities.swordFlurry = true;
  if (/Dual\s+Wield/i.test(entry) && /ability/i.test(entry)) m.abilities.dualWield = true;
  if (/Wheel\s+strike/i.test(entry) && /ability/i.test(entry)) m.abilities.wheelStrike = true;
  if (n.key && typeof knightSkillUnlock === 'function') knightSkillUnlock(m, n.key);
  // The first ability unlocked equips itself on V.
  if (!before && unlockedAbilities(m).length) m.activeAbility = unlockedAbilities(m)[0];
}
// Which V ability a node grants, or null.
function treeNodeAbility(n) {
  const text = String((n && n.entry) || '');
  if (!/ability/i.test(text)) return null;
  if (/Sword\s+Flurry/i.test(text)) return 'swordFlurry';
  if (/Dual\s+Wield/i.test(text)) return 'dualWield';
  if (/Wheel\s+strike/i.test(text)) return 'wheelStrike';
  return null;
}
function buyTreeNode(m, tree, n) {
  const key = treeRankKey(n.id);
  if (m.points <= 0 || m.ranks[key] || !treeNodeUnlocked(m, tree, n)) return false;
  m.points--;
  m.ranks[key] = 1;
  applyTreeNodeEffect(m, n);
  return true;
}
let skillsOpen = false;
let skillTab = 'class'; // 'class', 'general', 'paths' (authored class tree, data/skills.json), or 'tree' (dot tree, js/50-skilltree.js)
function normalizeSkillTab() {
  if (!ctrl) return;
  if (skillTab === 'tree' && !usesTree()) skillTab = 'class';
  if (skillTab === 'paths' && !classSkillTree(ctrl.cid)) skillTab = 'class';
}
/** The upgrades every class shares (`levels.generalSkills`), bought with the same skill points; mana only for casters. */
const generalSkills = m =>
  parseSkills(LV.generalSkills)
    .filter(sk => sk.stat !== 'mana' || m.c.mana > 0)
    .filter(sk => sk.stat !== 'ink' || (m.c.ink || 0) > 0)
    .map(sk => ({ ...sk, id: 'gen_' + sk.id }));
/** Tab ids on the levels screen (Class, General, optional Paths and Tree). */
function skillTabIds(cid) {
  const ids = ['class', 'general'];
  const id = cid || (ctrl && ctrl.cid);
  if (id && classSkillTree(id)) ids.push('paths');
  if (usesTree()) ids.push('tree');
  return ids;
}
/** The tabs at the top right of the skill screen. */
function skillTabs(L) {
  const ids = skillTabIds();
  return ids.map((id, i) => ({ id, x: L.x + L.w - 14 - (ids.length - i) * 104, y: L.y + 36, w: 98, h: 22 }));
}
function skillLayout() {
  const general = skillTab === 'general',
    tree = skillTab === 'paths' ? classSkillTree(ctrl.cid) : null;
  if (tree) {
    const w = Math.min(780, VW - 32),
      h = Math.min(560, VH - 32);
    const x = Math.round((VW - w - (VW >= 1160 && VH >= 700 ? 326 : 0)) / 2),
      y = Math.max(16, Math.round((VH - h) / 2));
    const board = { x: x + 20, y: y + 96, w: w - 40, h: h - 240 };
    return { x, y, w, h, tree, board, sk: [] };
  }
  // Long boards use two columns when there are many entries.
  const sk = general ? generalSkills(ctrl) : classPerks(ctrl),
    cols = sk.length > 5 && VW >= 940 ? 2 : 1,
    w = cols === 2 ? 900 : 560,
    h = 170 + Math.ceil(sk.length / cols) * 62;
  return { x: (VW - w) / 2, y: Math.max(16, (VH - h) / 2), w, h, tree: null, board: null, sk, cols, rowY: 128 };
}
function skillNodes() {
  const L = skillLayout();
  if (L.tree && L.board) {
    const bw = 84,
      bh = 36;
    return L.tree.nodes.map(node => {
      const cx = L.board.x + (node.x / 100) * L.board.w,
        cy = L.board.y + (node.y / 100) * L.board.h;
      return {
        node,
        cx,
        cy,
        x: Math.round(clamp(cx - bw / 2, L.board.x + 4, L.board.x + L.board.w - bw - 4)),
        y: Math.round(clamp(cy - bh / 2, L.board.y + 4, L.board.y + L.board.h - bh - 4)),
        w: bw,
        h: bh,
      };
    });
  }
  const cols = L.cols || 1,
    rows = Math.ceil(L.sk.length / cols),
    cw = (L.w - 40) / cols,
    general = skillTab === 'general';
  return L.sk.map((entry, i) => {
    const col = Math.floor(i / rows),
      row = i % rows;
    const base = { col, x: L.x + 40 + col * cw, y: L.y + (L.rowY || 110) + row * 62, w: cw - 40, h: 46 };
    return general
      ? { ...base, sk: entry }
      : { ...base, perk: entry, sk: { id: traitRankKey(entry.id), max: entry.max, level: entry.level || 1 } };
  });
}
function skillCloseBtn(L) {
  return { x: L.x + L.w - 112, y: L.y + 16, w: 96, h: 28 };
}
function skillClick(button) {
  if (treeOpen()) {
    treeClick(button);
    return;
  }
  const L = skillLayout();
  const close = skillCloseBtn(L);
  if (
    button === 0 &&
    mouse.sx >= close.x &&
    mouse.sx < close.x + close.w &&
    mouse.sy >= close.y &&
    mouse.sy < close.y + close.h
  ) {
    skillsOpen = false;
    sfx('ui_click');
    return;
  }
  if (button === 2 || mouse.sx < L.x || mouse.sx > L.x + L.w || mouse.sy < L.y || mouse.sy > L.y + L.h) {
    skillsOpen = false;
    return;
  }
  if (abilitySwitchClick(L.x + L.w - 320, L.y + 8)) return;
  const tab = skillTabs(L).find(
    t => mouse.sx >= t.x && mouse.sx < t.x + t.w && mouse.sy >= t.y && mouse.sy < t.y + t.h
  );
  if (tab) {
    skillTab = tab.id;
    sfx('ui_click');
    return;
  }
  // Later nodes are drawn on top, so hit-test them first where designer-placed nodes overlap (Nodes 11 and 20).
  const n = skillNodes()
    .reverse()
    .find(n => mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h);
  if (!n) return;
  if (L.tree && n.node) {
    if (treeNodeSoon(n.node)) {
      say(ctrl, 'Coming soon', '#8c8578', 0.7);
      sfx('ui_denied');
      return;
    }
    if (treeNodeIsPlaceholder(n.node)) {
      say(ctrl, 'Placeholder node', '#8c8578', 0.6);
      sfx('ui_denied');
      return;
    }
    if (ctrl.ranks[treeRankKey(n.node.id)]) {
      // Clicking a learned ability node equips that ability on V.
      const ab = treeNodeAbility(n.node);
      if (ab && unlockedAbilities(ctrl).length > 1) {
        if (activeAbility(ctrl) === ab)
          say(ctrl, ABILITY_NAME[ab] + ' already on ' + keyName(KB.ability), '#8c8578', 0.7);
        else {
          equipAbility(ctrl, ab);
          say(ctrl, ABILITY_NAME[ab] + ' equipped on ' + keyName(KB.ability), '#f0ede4', 0.9);
        }
        sfx('ui_click');
        return;
      }
      say(ctrl, 'Already learned', '#8c8578', 0.6);
      sfx('ui_denied');
      return;
    }
    if (!buyTreeNode(ctrl, L.tree, n.node)) {
      const msg =
        ctrl.points <= 0
          ? 'No skill points'
          : ctrl.level < (n.node.level || 1)
            ? 'Requires level ' + n.node.level
            : 'Unlock prior node first';
      say(ctrl, msg, '#8c8578', 0.7);
      sfx('ui_denied');
    } else sfx('ui_click');
    return;
  }
  const bought = skillTab === 'class' && n.perk ? buyClassPerk(ctrl, n.perk) : n.sk ? buySkill(ctrl, n.sk) : false;
  if (!bought) {
    const need = n.perk ? n.perk.level || 1 : n.sk.level || 1;
    const msg = ctrl.points <= 0 ? 'No skill points' : ctrl.level < need ? 'Requires level ' + need : 'Maxed';
    say(ctrl, msg, '#8c8578', 0.6);
    sfx('ui_denied');
  } else sfx('ui_click');
}
function drawSkills() {
  if (!skillsOpen || !ctrl) return;
  if (treeOpen()) {
    drawTree();
    return;
  }
  const L = skillLayout(),
    m = ctrl;
  ctx.save();
  ctx.globalAlpha = 0.78;
  woodBackdrop();
  ctx.restore();
  drawArchPanel(L.x, L.y, L.w, L.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f0ede4';
  ctx.font = uiDisplay(23);
  ctx.fillText('SKILLS: ' + m.c.name.toUpperCase(), L.x + 20, L.y + 28);
  const skillClose = skillCloseBtn(L),
    skillCloseHot =
      mouse.sx >= skillClose.x &&
      mouse.sx < skillClose.x + skillClose.w &&
      mouse.sy >= skillClose.y &&
      mouse.sy < skillClose.y + skillClose.h;
  if (!touchOn) {
    drawUiTile(skillClose.x, skillClose.y, skillClose.w, skillClose.h, { on: skillCloseHot });
    ctx.textAlign = 'center';
    ctx.fillStyle = uiTileInk({ on: skillCloseHot });
    ctx.font = 'bold 12px system-ui';
    ctx.fillText('CLOSE', skillClose.x + skillClose.w / 2, skillClose.y + 18);
    ctx.textAlign = 'left';
  }
  drawAbilitySwitch(L.x + L.w - 320, L.y + 8);
  ctx.fillStyle = '#e9e4d4';
  ctx.font = 'bold 13px system-ui';
  ctx.fillText(
    'LEVEL ' + m.level + '   POINTS ' + m.points + (usesTree() ? '   TREE POINTS ' + (m.treePts || 0) : ''),
    L.x + 20,
    L.y + 52
  );
  for (const t of skillTabs(L)) {
    const on = skillTab === t.id,
      lab = perkSection(t.id).title || t.id;
    ctx.fillStyle = on ? UI.on : UI.face;
    ctx.fillRect(t.x, t.y, t.w, t.h);
    ctx.strokeStyle = UI.edge;
    ctx.strokeRect(t.x + 0.5, t.y + 0.5, t.w - 1, t.h - 1);
    ctx.fillStyle = on ? '#000' : '#e9e4d4';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(lab.toUpperCase(), t.x + t.w / 2, t.y + 15);
    ctx.textAlign = 'left';
  }
  const full = m.level >= levelCap();
  bar(
    L.x + 20,
    L.y + 64,
    L.w - 40,
    full ? 1 : m.xp,
    full ? 1 : xpNeed(m.level),
    '#f0ede4',
    full ? 'MAX LEVEL' : 'XP ' + Math.floor(m.xp) + ' / ' + xpNeed(m.level)
  );
  // The class's level 5 power spike, reached or not.
  let detailY = 88;
  if (!m.classless && CL[m.cid].spike) {
    const on = hasSpike(m);
    ctx.fillStyle = on ? UI.on : '#8c8578';
    ctx.font = '11px system-ui';
    ctx.fillText(
      'LV ' + (LV.spikeLevel || 5) + ' POWER SPIKE' + (on ? ' (ACTIVE): ' : ': ') + (m.c.spike || CL[m.cid].spike),
      L.x + 20,
      detailY,
      L.w - 40
    );
    detailY += 14;
  }
  const sect = perkSection(skillTab);
  ctx.fillStyle = '#bfbcb6';
  ctx.font = '11px system-ui';
  ctx.fillText(sect.desc || '', L.x + 20, detailY, L.w - 40);
  const nodes = skillNodes();
  if (L.tree && L.board) {
    const B = L.board;
    ctx.fillStyle = UI.face;
    ctx.fillRect(B.x, B.y, B.w, B.h);
    ctx.strokeStyle = UI.edge;
    ctx.lineWidth = 2;
    ctx.strokeRect(B.x, B.y, B.w, B.h);
    const byId = new Map(nodes.map(n => [n.node.id, n]));
    // draw unlock links
    for (const edge of L.tree.links) {
      const a = byId.get(edge.from),
        b = byId.get(edge.to);
      if (!a || !b) continue;
      const ax = a.x + a.w / 2,
        ay = a.y + a.h / 2,
        bx = b.x + b.w / 2,
        by = b.y + b.h / 2;
      const owned = !!m.ranks[treeRankKey(edge.from)];
      ctx.strokeStyle = owned ? UI.paper : UI.edge;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      const ang = Math.atan2(by - ay, bx - ax),
        mx = (ax + bx) / 2,
        my = (ay + by) / 2;
      ctx.fillStyle = owned ? UI.paper : UI.edge;
      ctx.beginPath();
      ctx.moveTo(mx + Math.cos(ang) * 7, my + Math.sin(ang) * 7);
      ctx.lineTo(mx + Math.cos(ang + 2.4) * 6, my + Math.sin(ang + 2.4) * 6);
      ctx.lineTo(mx + Math.cos(ang - 2.4) * 6, my + Math.sin(ang - 2.4) * 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.lineWidth = 1;
    let hovered = null;
    for (const n of nodes) {
      const nd = n.node;
      const placeholder = treeNodeIsPlaceholder(nd);
      const soon = treeNodeSoon(nd);
      const owned = !!m.ranks[treeRankKey(nd.id)];
      const can = !owned && !placeholder && !soon && m.points > 0 && treeNodeUnlocked(m, L.tree, nd);
      const hov = mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h;
      if (hov) hovered = n;
      ctx.fillStyle = owned ? UI.lift : hov && can ? UI.on : placeholder ? '#12110f' : UI.face;
      ctx.fillRect(n.x, n.y, n.w, n.h);
      ctx.strokeStyle = owned ? UI.paper : can ? '#e9e4d4' : placeholder ? '#2f2c28' : UI.edge;
      ctx.lineWidth = owned || can ? 2 : 1;
      ctx.strokeRect(n.x, n.y, n.w, n.h);
      ctx.lineWidth = 1;
      const label = nd.name || (placeholder ? 'TBD #' + nd.id : nd.entry.split('\n')[0] || 'Node #' + nd.id);
      const short = label.length > 11 ? label.slice(0, 10) + '…' : label;
      ctx.fillStyle = hov && can ? '#000' : owned ? UI.paper : placeholder ? '#5e5850' : '#e9e4d4';
      ctx.font = 'bold 11px system-ui';
      ctx.fillText(short, n.x + 6, n.y + 15);
      ctx.fillStyle = hov && can ? '#000' : owned ? '#e9e4d4' : '#bfbcb6';
      ctx.font = '10px system-ui';
      const ab = owned ? treeNodeAbility(nd) : null;
      const equipped = ab && unlockedAbilities(m).length > 1 && activeAbility(m) === ab;
      ctx.fillText(
        equipped
          ? '[EQUIPPED]'
          : owned
            ? ab && unlockedAbilities(m).length > 1
              ? touchWords('CLICK: EQUIP')
              : 'LEARNED'
            : soon
              ? 'COMING SOON'
              : placeholder
                ? 'PLACEHOLDER'
                : can
                  ? touchWords('CLICK: LEARN')
                  : m.level < (nd.level || 1)
                    ? 'NEEDS LV ' + nd.level
                    : 'LV ' + (nd.level || 1),
        n.x + 6,
        n.y + 30
      );
    }
    // Keep the interactive board at full width. Short screens put details below it.
    const beside = VW >= 1160 && VH >= 700;
    const dx = beside ? L.x + L.w + 28 : L.x + 20,
      dy = beside ? L.y + 252 : B.y + B.h + 10,
      dw = beside ? 298 : L.w - 40,
      dh = beside ? L.h - 252 : 104;
    if (beside) {
      drawArchPanel(dx, L.y + 56, dw, L.h - 56);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f0ede4';
      ctx.font = uiDisplay(26);
      ctx.fillText('SKILL DETAILS', dx + dw / 2, L.y + 95);
      const icon = gameArt[m.cid];
      if (icon?.naturalWidth) ctx.drawImage(icon, dx + dw / 2 - 64, L.y + 110, 128, 128);
      ctx.textAlign = 'left';
    } else drawSlate(dx, dy, dw, dh);
    const focus =
      hovered || nodes.find(n => !m.ranks[treeRankKey(n.node.id)] && !treeNodeIsPlaceholder(n.node)) || nodes[0];
    if (focus) {
      const nd = focus.node;
      const title = (nd.name || (treeNodeIsPlaceholder(nd) ? 'Placeholder #' + nd.id : 'Node #' + nd.id)).toUpperCase();
      ctx.fillStyle = '#f0ede4';
      ctx.font = 'bold 12px system-ui';
      const fab = treeNodeAbility(nd);
      const fOwned = !!m.ranks[treeRankKey(nd.id)];
      const status = treeNodeIsPlaceholder(nd)
        ? ''
        : fOwned
          ? fab && unlockedAbilities(m).length > 1
            ? activeAbility(m) === fab
              ? '   [EQUIPPED ON ' + keyName(KB.ability) + ']'
              : touchWords('   [CLICK TO EQUIP ON ' + keyName(KB.ability) + ']')
            : '   [LEARNED]'
          : m.level < (nd.level || 1)
            ? '   [NEEDS LEVEL ' + nd.level + ']'
            : '';
      ctx.fillText(title + '  (LV ' + (nd.level || 1) + ')' + (beside ? '' : status), dx + 14, dy + 18, dw - 28);
      if (beside) ctx.fillText(status.trim(), dx + 14, dy + 40, dw - 28);
      const lines = (nd.entry || 'Empty placeholder node.').split('\n');
      ctx.fillStyle = '#e9e4d4';
      ctx.font = '11px system-ui';
      if (beside) ctx.font = '14px system-ui';
      let ly = dy + (beside ? 68 : 34);
      for (const raw of lines) {
        // Raw designer notes in parentheses are never shown to the player.
        const clean = raw.replace(/\s*\(\s*(add\b|press v\b)[^)]*\)\s*/gi, ' ').trim();
        let line = '';
        for (const word of clean.split(' ')) {
          if (ctx.measureText(line + word).width > dw - 28 && line) {
            if (ly < dy + dh - 6) ctx.fillText(line, dx + 14, ly, dw - 28);
            line = '';
            ly += beside ? 20 : 14;
          }
          line += word + ' ';
        }
        if (ly < dy + dh - 6) ctx.fillText(line, dx + 14, ly, dw - 28);
        ly += beside ? 20 : 14;
      }
    }
    ctx.fillStyle = '#bfbcb6';
    ctx.font = '11px system-ui';
    ctx.fillText(
      (unlockedAbilities(m).length > 1
        ? 'Click unlocked nodes to learn; click a learned ability to equip it on ' + keyName(KB.ability) + '. '
        : 'Click unlocked nodes to learn. ') +
        keyName(KB.skills) +
        ' or right click: close   ' +
        keyName(KB.switchChar) +
        ': next member',
      L.x + 20,
      L.y + L.h - 12
    );
    return;
  }
  ctx.strokeStyle = UI.edge;
  ctx.lineWidth = 4;
  for (let col = 0; col < (L.cols || 1); col++) {
    const cn = nodes.filter(n => n.col === col);
    if (!cn.length) continue;
    ctx.beginPath();
    ctx.moveTo(cn[0].x - 10, cn[0].y + 23);
    ctx.lineTo(cn[0].x - 10, cn[cn.length - 1].y + 23);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  for (const n of nodes) {
    const r = m.ranks[n.sk.id] || 0,
      maxed = r >= n.sk.max,
      gated = m.level < (n.sk.level || 1),
      can = !maxed && !gated && m.points > 0,
      hov = mouse.sx >= n.x && mouse.sx < n.x + n.w && mouse.sy >= n.y && mouse.sy < n.y + n.h;
    ctx.fillStyle = UI.edge;
    ctx.fillRect(n.x - 10, n.y + 21, 10, 4);
    ctx.fillStyle = hov && can ? UI.on : r ? '#2a2724' : UI.face;
    ctx.fillRect(n.x, n.y, n.w, n.h);
    ctx.strokeStyle = maxed ? '#f0ede4' : can ? '#e9e4d4' : '#3a3631';
    ctx.lineWidth = 2;
    ctx.strokeRect(n.x, n.y, n.w, n.h);
    ctx.lineWidth = 1;
    ctx.fillStyle = hov && can ? '#000' : '#e9e4d4';
    ctx.font = 'bold 13px system-ui';
    const title = n.perk ? classPerkLabel(n.perk) : skillLabel(n.sk);
    ctx.fillText(title, n.x + 12, n.y + 20, n.w - 110);
    if (n.perk && n.perk.desc) {
      ctx.fillStyle = hov && can ? '#1a1816' : '#9a9488';
      ctx.font = '10px system-ui';
      ctx.fillText(n.perk.desc, n.x + 12, n.y + 34, n.w - 24);
    }
    for (let k = 0; k < n.sk.max; k++) {
      ctx.fillStyle = k < r ? (hov && can ? '#000' : '#f0ede4') : hov && can ? '#c9a43a' : '#3a3631';
      ctx.fillRect(n.x + 12 + k * 18, n.y + 28, 14, 10);
    }
    ctx.textAlign = 'right';
    ctx.font = '11px system-ui';
    ctx.fillText(
      maxed ? 'MAXED' : gated ? 'NEEDS LV ' + n.sk.level : can ? touchWords('CLICK: +1') : r + ' / ' + n.sk.max,
      n.x + n.w - 12,
      n.y + 20
    );
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = '#bfbcb6';
  ctx.font = '11px system-ui';
  ctx.fillText(
    touchWords(keyName(KB.skills) + ' or right click: close   ' + keyName(KB.switchChar) + ': next member'),
    L.x + 20,
    L.y + L.h - 14
  );
}
/** `down`: they were lying there and nobody came. */
function memberDied(m, down = false) {
  if (attractBusy) return void (m.hp = m.maxhp);
  addTally(m, 'deaths');
  if (!(mode === 'waves' && m.infection >= 1 && party.some(p => p.hp > 0))) memberFall(m, down); // else they turn
  say(m, m.c.name + ' falls', '#e14b4b', 1.6);
  keepLooks();
  party = party.filter(p => p.hp > 0);
  if (story && !story.fallen?.includes(m)) (story.fallen = story.fallen || []).push(m); // revived back home (21-story.js)
  // a campaign ends with the created character, whoever else still stands
  const lost = !!story && m.storyId === 'player';
  if (!party.length || lost) {
    if (mode === 'waves' && state !== 'dead') waveOver(m);
    if (!party.length) for (const d of downed) addTally(d.m, 'deaths'); // nobody is left to lift them
    if (story && state !== 'dead') returnToSaveSoon();
    state = 'dead';
    if (delving()) delveOver(false, m);
    return;
  }
  waveTurn(m);
  if (mode === 'waves') waveDead.push(m); // bought back at the supply post
  if (delving() && delve) delve.fallen.push(m); // back on the next floor (js/62-delve.js)
  if (ctrl === m) takeControl(party.find(canControl));
}
