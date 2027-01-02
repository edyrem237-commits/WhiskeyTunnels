// Per-frame simulation: party, enemies, zombies, waves, projectiles.
// ---------- update ----------
function inputDir() {
  if (typeof mpChatCapturing === 'function' && mpChatCapturing()) return null;
  const ux = (keys[KB.right] ? 1 : 0) - (keys[KB.left] ? 1 : 0) + moveStick.x,
    uy = (keys[KB.down] ? 1 : 0) - (keys[KB.up] ? 1 : 0) + moveStick.y;
  if (!ux && !uy) return null;
  // screen direction to world direction for the iso projection
  let x = (ux / HW + uy / HH) / 2,
    y = (uy / HH - ux / HW) / 2;
  const l = Math.hypot(x, y);
  return { x: x / l, y: y / l };
}
function tickStatus(o, dt) {
  o.stunT = Math.max(0, (o.stunT || 0) - dt);
  o.slowT = Math.max(0, (o.slowT || 0) - dt);
  o.strikeStunT = Math.max(0, (o.strikeStunT || 0) - dt);
  o.flash = Math.max(0, (o.flash || 0) - dt);
  o.hurtT = Math.max(0, (o.hurtT || 0) - dt);
  // block pressed during a swing: the parry window waits for the guard to go up
  if (!(o.atk && o === ctrl && guardHeld(o))) o.parryT = Math.max(0, (o.parryT || 0) - dt);
  if (o.team === 'party') {
    tickGuard(o, dt);
    o.recoilT = Math.max(0, (o.recoilT || 0) - dt);
  }
  tickLoft(o, dt);
  if (o.burn > 0) {
    o.burn -= dt;
    o.burnTick -= dt;
    if (o.burnTick <= 0) {
      o.burnTick = 0.5;
      // burning counts for whoever lit it, so it keeps up with the target
      damage(o, 3, o, {
        col: ELCOL.fire,
        kb: 0,
        by: o.team === 'enemy' ? o.lastBy : null,
        noZombieHit: true,
        die: 'fire',
      });
    }
  }
  moveBody(o, o.kx * dt, o.ky * dt);
  o.kx *= Math.pow(0.02, dt);
  o.ky *= Math.pow(0.02, dt);
}
function nearestFoe(m, maxD) {
  const smart = m.ai && m.team === 'party';
  if (smart && focusOf(m)) return focusOf(m); // the one you told them to attack
  let best = null,
    bd = maxD,
    kept = Infinity; // how the one they already face scores
  // a companion holds fire until someone has seen you, and only defends themself while you run
  const hush = smart && stealthOn(),
    running = hush && !!(story.venture && story.venture.ran);
  /** Whether m can take e on at all. */
  const fits = e => {
    if (e.hp <= 0 || e.warded) return false;
    if (hush && e.post && (!e.aggro || (running && dist(e, m) > 2.5))) return false;
    if (e.markT > 0 && dist(e, m) > 11) return false;
    if (smart && !mayFight(m, e)) return false;
    if (supporting(m) && ctrl && dist(e, ctrl) > 6) return false;
    return !!(e.markT > 0 || sense[Math.floor(e.y) * MW + Math.floor(e.x)]);
  };
  const pick = smart && targetPick(m);
  if (pick) return pickedFoe(m, maxD, pick, fits);
  for (const e of ents) {
    if (!fits(e)) continue;
    const d = dist(e, m);
    const score = smart ? foePriority(m, e) : e.markT > 0 ? Math.min(d, 0.1) : d;
    if (smart && e === m.foeT) kept = score;
    if (score < bd) {
      bd = score;
      best = e;
    }
  }
  return smart ? keepFoe(m, best, bd, kept, maxD) : best;
}
function updateMember(m, dt) {
  if (m.cutsceneHold) {
    tickStatus(m, dt);
    return;
  }
  const bx = m.x,
    by = m.y,
    strideBefore = m.stride;
  const wasWet = !!m.inWater;
  tickWater(m, dt);
  tickDeepWater(m, dt);
  if (m.hp <= 0) return;
  if (!m.ai && !wasWet && m.inWater) sfx('splash_in', m);
  const faced = m.ai ? aiFaceBegin(m) : 0;
  const x0 = m.x,
    y0 = m.y;
  updateMemberMove(m, dt);
  if (m.ai && !m.order && dt > 0) aiStride(m, x0, y0, dt);
  if (m.ai) aiFaceEnd(m, faced, dt);
  else m.faceWant = undefined;
  // the way you walk, for whoever takes point
  if (m === ctrl && Math.hypot(m.x - bx, m.y - by) > 0.004) m.heading = Math.atan2(m.y - by, m.x - bx);
  // companions get down when you do, until the fighting starts
  if (m.ai && ctrl && stealthOn() && stealthQuiet()) m.crouch = !!ctrl.crouch;
  updateLook(m, dt);
  // walk bob, synced to the stride counter that plays footsteps (js/19-hair.js); suppressed while sliding or airborne
  const moveKeys =
    m.netRemote && typeof netInputDir === 'function'
      ? netInputDir(m)
      : !m.ai && typeof inputDir === 'function'
        ? inputDir()
        : null;
  if (m.sliding || airZ(m) > 0.02 || (!m.ai && !moveKeys && !m.order)) {
    m.bob = (m.bob || 0) * Math.exp(-BOB.settle * dt);
    if (m.bob < 0.05) m.bob = 0;
    m.bobWalk = false;
  } else updateWalkBob(m, dt, Math.hypot(m.x - bx, m.y - by), strideBefore);
  // eased crouch amount for the character art (js/24-characters.js)
  m.crouchPose += ((m.crouch || m.sliding || m.lifting || seatOf(m) ? 1 : 0) - m.crouchPose) * (1 - Math.exp(-16 * dt));
}
function updateMemberMove(m, dt) {
  tickStatus(m, dt);
  if (m.hp <= 0) return;
  updateWeapons(m, dt);
  updateClassAbility(m, dt);
  updateBard(m, dt);
  const ms = maxSta(m);
  m.staT -= dt;
  if (m.staT <= 0 && !m.blocking)
    m.sta = Math.min(
      ms,
      m.sta +
        staShare(m, SW.staminaRegen + (m.add ? m.add.staminaRegen || 0 : 0)) *
          (1 + m.mul.staminaRegen + bodyBonus(m).staminaRegen) *
          (m.crouch ? D.crouch.staminaRegen : 1) *
          homeRegen() *
          (buffVal(m, 'staminaGain') || 1) *
          (rule('staminaRegen') || 1) *
          (typeof traitSafeStaRegenMul === 'function' ? traitSafeStaRegenMul(m) : 1) *
          dt
    );
  m.sta = Math.min(m.sta, ms);
  m.mana = Math.min(maxMana(m), m.mana + (m.divinity ? 0 : SP.manaRegen * manaRegenMul(m) * dt));
  if (!book || m !== ctrl) m.ink = Math.min(m.c.ink, m.ink + GL.inkRegen * dt);
  tickDivine(m, dt);
  tickBuffs(m, dt);
  tickBlessings(m);
  updateFlurry(m, dt);
  if (typeof tickKnightSkills === 'function') tickKnightSkills(m, dt);
  if (typeof tickRangerSkills === 'function') tickRangerSkills(m, dt);
  if (typeof updateWheelStrike === 'function') updateWheelStrike(m, dt);
  if (typeof updateKnightExecution === 'function') updateKnightExecution(m, dt);
  updateSwing(m, dt, ents);
  if (m.voidDash) return; // the dash moves her (js/63-smite.js)
  if (m.stunT > 0) {
    m.blocking = false;
    return;
  }
  // under orders (js/52-command.js). Your own walking keys take you back.
  if (m.order && !m.ai && !m.netRemote && !command && inputDir()) release(m);
  if (m.order || (command && m === ctrl)) {
    m.blocking = m.sprint = m.crouch = m.sliding = false;
    m.vx = m.vy = 0;
    orderStep(m, dt);
    m.z = groundZ(m);
    return;
  }
  if (!m.ai && m.netRemote) {
    processNetEdges(m);
    stoneHandNet(m);
  }
  if (!m.ai)
    m.blocking = (m.netRemote ? netGuardHeld(m) : guardHeld(m)) && !m.atk && !m.flurry && !m.wheelSpin && !m.knightExec; // a swing under way finishes first
  let sp =
    m.c.speed *
    (1 + bodyBonus(m).speed) *
    hasteMul(m) *
    (1 + tuneOf(m, 'pace')) *
    (1 + rageOf(m) * RAGE.speed) *
    (m.slowT > 0 ? 0.5 : 1) *
    waterMul(m) *
    playingWalk(m) *
    (m.blocking ? 0.5 : 1) *
    (meleeRooted(m) ? 0 : m.atk ? 0.5 : 1) *
    (typeof rangerDrawMoveMul === 'function' ? rangerDrawMoveMul(m) : 1);
  if (book && m === ctrl) sp *= GL.castSlow;
  if (!m.ai) {
    if (m.netRemote) applyNetInToMember(m, dt);
    const scoped = m.aimTime !== null;
    const shoots = weapon(m).shape;
    if (seatOf(m)) {
      // at the piano: eyes on the keys
    } else if (shoots === 'musket' || shoots === 'crossbow' || (shoots === 'bow' && m.bowDrawing))
      steerFacing(m, dt, musketFacing(m));
    else if (!m.netRemote) steerFacing(m, dt);
    if (scoped) sp *= 0.5;
    sp *= intensityMoveMul(m);
    if (!m.netRemote) {
      m.blockDir = mouse.dir;
      m.dir = mouse.dir;
    }
    const d = m.netRemote ? netInputDir(m) : inputDir();
    const maxSp = m.c.speed * MOVE.maxMult; // strict 5x base speed velocity cap
    const gZ = groundZ(m);
    const grounded = (m.z || 0) <= gZ + 0.002 && (m.vz || 0) <= 0;
    m.coyoteT = grounded ? MOVE.coyote : Math.max(0, (m.coyoteT || 0) - dt);
    m.jumpBufT = Math.max(0, (m.jumpBufT || 0) - dt);
    m.slideGraceT = Math.max(0, (m.slideGraceT || 0) - dt);
    m.slideCdT = Math.max(0, m.slideCdT - dt);
    let vx = m.vx || 0,
      vy = m.vy || 0;
    const walkSp = sp,
      sprintSp = walkSp * D.sprint.speedMultiplier,
      crouchSp = walkSp * D.crouch.speedMultiplier * (1 + (m.add.crouchSpeed || 0));
    // Crouch: hold the key (C by default; Ctrl works too).
    // Pressed while sprinting at speed it starts a slide, which settles into a crouch.
    const wantCrouch = m.netRemote ? netCrouchHeld(m) : crouchHeld();
    const canSprint = !!(
      d &&
      (m.netRemote ? netSprintHeld(m) : keys[KB.sprint]) &&
      !scoped &&
      !m.blocking &&
      !m.atk &&
      !m.playing &&
      m.sta > 0
    );
    const startingSlide =
      !m.sliding &&
      !m.inWater &&
      m.slideCdT <= 0 &&
      grounded &&
      wantCrouch &&
      canSprint &&
      Math.hypot(vx, vy) > walkSp * MOVE.slideStartMult &&
      (godmode || m.sta >= actionCost(m, SLIDE_STAM_COST));
    const sliding = startingSlide || (m.sliding && grounded && !m.inWater && wantCrouch && !scoped && !m.blocking);
    m.crouch = grounded && wantCrouch && !sliding;
    // sprint: hold the sprint key while moving. Drains stamina and stops regen; not while blocking, swinging,
    // crouching or sliding (a slide has its own stamina cost)
    m.sprint = canSprint && !m.crouch && !sliding;
    if (m.crouch) sp = crouchSp;
    if (m.sprint) {
      sp = sprintSp;
      m.sta = Math.max(0, m.sta - actionCost(m, D.sprint.staminaPerSecond) * (1 - (m.add.sprintSave || 0)) * dt);
      m.staT = 0.5;
      if (m.sta <= 0) {
        say(m, 'Winded', '#8c8578');
        sfx('winded');
      }
    }
    if (sliding) {
      if (startingSlide) {
        if (!godmode) m.sta = Math.max(0, m.sta - actionCost(m, SLIDE_STAM_COST));
        m.staT = Math.max(m.staT, MOVE_STAM_DELAY);
        m.slideT = 0;
        m.slideSp = sprintSp;
        if (typeof rangerOnSlideStart === 'function') rangerOnSlideStart(m);
        if (!m.ai) sfx('slide', m);
      } else {
        if (!godmode) m.sta = Math.max(0, m.sta - actionCost(m, SLIDE_STAM_PER_SEC) * dt);
        m.staT = Math.max(m.staT, 0.25);
      }
      m.sliding = true;
      m.slideT += dt;
      m.slideGraceT = MOVE.slideJumpGrace;
      m.slideCdT = D.crouch.slideCooldown; // held full during the slide, so it counts from the slide's end
      const curSp = Math.hypot(vx, vy);
      let sdx = d ? d.x : curSp > 0.2 ? vx / curSp : Math.cos(m.face);
      let sdy = d ? d.y : curSp > 0.2 ? vy / curSp : Math.sin(m.face);
      const sl = Math.hypot(sdx, sdy) || 1;
      sdx /= sl;
      sdy /= sl;
      // Check if sliding downhill onto a lower 0.5-step elevation tile
      const aheadZ = elevAt(Math.floor(m.x + sdx * 0.65), Math.floor(m.y + sdy * 0.65));
      const downhill = aheadZ < gZ - 0.1;
      let nextSp;
      if (startingSlide) {
        // Immediate Apex slide burst on initiation
        nextSp = Math.min(maxSp, Math.max(curSp, m.slideSp * MOVE.slideMinMult));
      } else if (m.slideT <= MOVE.slidePeakWindow || downhill) {
        // 0.25s Apex peak-momentum window (extended when sliding downhill on 0.5-step slopes)
        const targetSlide = Math.min(maxSp, Math.max(curSp, m.slideSp * MOVE.slideMaxMult));
        const acc = downhill ? MOVE.downhillSlideAccel : MOVE.slideAccel;
        nextSp =
          curSp < targetSlide ? Math.min(targetSlide, curSp + acc * dt) : curSp * Math.exp(-MOVE.slideFriction * dt);
      } else {
        // Past 0.25s on flat ground: momentum decays to crouch speed, where the slide becomes a crouch
        nextSp = crouchSp + Math.max(0, curSp - crouchSp) * Math.exp(-MOVE.slideDecayFriction * dt);
        if (nextSp < crouchSp * 1.25) m.sliding = false;
      }
      vx = sdx * nextSp;
      vy = sdy * nextSp;
      m.slideTrailT = (m.slideTrailT || 0) - dt;
      if (m.slideTrailT <= 0 && nextSp > 1.2) {
        m.slideTrailT = 0.09;
        fx.push({ kind: 'puff', x: m.x, y: m.y, t: 0.22, c: '#d8d0b8' });
      }
    } else if (grounded) {
      m.sliding = false;
      m.slideT = 0;
      const tx = d ? d.x * sp : 0,
        ty = d ? d.y * sp : 0;
      // on ice it is slow to get going, to turn and to stop
      const rate = (d ? MOVE.groundAccel : MOVE.groundFriction) * (onIce(m.x, m.y) ? SP.freeze.iceGrip : 1);
      const blend = 1 - Math.exp(-rate * dt);
      vx += (tx - vx) * blend;
      vy += (ty - vy) * blend;
      if (Math.hypot(vx, vy) < 0.03 && !d) vx = vy = 0;
      if (Math.hypot(vx, vy) <= sp * 1.15) m.bhopChain = 0;
    } else {
      // Airborne: keep the take-off momentum. Steering changes direction but never adds speed past it.
      m.sliding = false;
      const drag = Math.exp(-MOVE.airDrag * dt);
      vx *= drag;
      vy *= drag;
      let limit = Math.hypot(vx, vy);
      if (m.hopSp && limit > m.hopSp) limit = m.hopSp + (limit - m.hopSp) * Math.exp(-MOVE.slideJumpBleed * dt);
      if (d) {
        vx += d.x * MOVE.airAccel * dt;
        vy += d.y * MOVE.airAccel * dt;
        limit = Math.max(limit, sp);
      }
      const airSp = Math.hypot(vx, vy);
      if (airSp > limit) {
        vx *= limit / airSp;
        vy *= limit / airSp;
      }
    }
    // Space jump (gated by stamina). Out of a slide it leaves at sprint speed plus a small share of the slide's extra speed.
    if (m.jumpBufT > 0 && (grounded || m.coyoteT > 0)) {
      const fromSlide = sliding || m.slideGraceT > 0;
      const jumpCost = actionCost(m, fromSlide ? BHOP_JUMP_STAM_COST : JUMP_STAM_COST);
      if (!godmode && m.sta < jumpCost) {
        m.jumpBufT = 0;
      } else {
        if (!godmode) m.sta = Math.max(0, m.sta - jumpCost);
        m.staT = Math.max(m.staT, MOVE_STAM_DELAY);
        m.vz = MOVE.jumpV;
        m.z = Math.max(m.z || 0, gZ) + 0.002;
        m.coyoteT = 0;
        m.jumpBufT = 0;
        m.crouch = false;
        m.hopSp = 0;
        if (fromSlide) {
          const curSp = Math.hypot(vx, vy);
          let jx = curSp > 0.15 ? vx / curSp : d ? d.x : Math.cos(m.face);
          let jy = curSp > 0.15 ? vy / curSp : d ? d.y : Math.sin(m.face);
          const jl = Math.hypot(jx, jy) || 1;
          jx /= jl;
          jy /= jl;
          m.hopSp = m.slideSp + Math.max(0, curSp - m.slideSp) * MOVE.slideJumpKeep;
          const launch = Math.min(maxSp, Math.max(curSp, m.slideSp));
          vx = jx * launch;
          vy = jy * launch;
          m.bhopChain = (m.bhopChain || 0) + 1;
          fx.push({ kind: 'ring', x: m.x, y: m.y, r: 0.55, t: 0.25, c: '#f3c76a' });
        }
        m.sliding = false;
        m.slideT = 0;
        m.slideGraceT = 0;
        if (!m.ai) sfx('jump', m);
      }
    }
    // Strictly cap horizontal velocity at 5x base speed
    const spd = Math.hypot(vx, vy);
    if (spd > maxSp) {
      const sc = maxSp / spd;
      vx *= sc;
      vy *= sc;
    }
    m.vx = vx;
    m.vy = vy;
    // Integrate vertical jump height & landing onto ground or 1-block ledges
    if (!grounded || m.vz > 0) {
      m.vz -= MOVE.gravity * dt;
      m.z = (m.z || 0) + m.vz * dt;
      const ceil = ceilingZ(m);
      if (m.z > ceil && m.vz > 0) {
        m.z = ceil;
        m.vz = 0;
      }
      const newGZ = groundZ(m);
      if (m.z <= newGZ) {
        if (!m.ai && m.vz < -1.5) sfx(m.inWater ? 'land_water' : 'land', m);
        m.z = newGZ;
        m.vz = 0;
      }
    } else {
      m.z = gZ;
    }
    if (Math.hypot(m.vx, m.vy) > 0.01) {
      const x = m.x,
        y = m.y;
      moveBody(m, m.vx * dt, m.vy * dt);
      if (grounded && !m.sliding) walkSound(m, Math.hypot(m.x - x, m.y - y));
      // a slide has its own sound; it still swishes through whatever grows where it passes
      else if (grounded && (Math.floor(m.x) !== Math.floor(x) || Math.floor(m.y) !== Math.floor(y)))
        for (const id of rustleSounds(m)) sfx(id);
    }
    return;
  }
  m.crouch = m.sliding = m.sprint = false; // player-only stances, dropped when the AI takes over
  // AI vertical Z physics: smoothly follows 0.5-step ramps/bridges and finishes any 1.0-block ledge hop
  const aiGZ = groundZ(m);
  if ((m.z || 0) > aiGZ + 0.002 || (m.vz || 0) > 0) {
    m.vz = (m.vz || 0) - MOVE.gravity * dt;
    m.z = (m.z || 0) + m.vz * dt;
    const ng = groundZ(m);
    if (m.z <= ng) {
      m.z = ng;
      m.vz = 0;
    }
  } else {
    m.z = aiGZ;
  }
  // AI companion (class formation defaults + your orders, js/54-orders.js)
  m.aiT -= dt;
  m.castT -= dt;
  if (aiDodgeBlasts(m, sp, dt)) return;
  if (!m.task && aiPraying(m)) return;
  if (venorWatching(m) && !m.task) {
    if (!aiRevive(m, sp, dt)) holdWatch(m, sp * dt);
    return;
  }
  if (runTask(m, sp, dt)) return;
  if (holding(m)) {
    // back to the spot, then fight from it without a step
    if (Math.hypot(m.holdAt.x - m.x, m.holdAt.y - m.y) > (m.held ? 1 : 0.3)) {
      m.held = false;
      m.blocking = false;
      orderWalk(m, m.holdAt, sp, dt, 0.25);
      return;
    }
    m.held = true;
    sp = 0;
  } else if (aiRevive(m, sp, dt) || aiJoinPrayer(m, sp, dt) || aiPray(m, dt)) return;
  // a badly hurt healer still falls back, but keeps casting from there
  const retreating = aiRetreat(m, sp, dt);
  if (retreating && !m.c.clerical) return;
  if (isBard(m) && aiBard(m, sp, dt)) return;
  const rts = m.rts || AI_CLASS_DEFAULTS[m.cid] || AI_CLASS_DEFAULTS.knight;
  const allow = rts.allowed || { melee: true, ranged: true, clerical: true, magic: true };
  const band = AI_DIST[rts.dist] || AI_DIST.mid;
  const w = weapon(m),
    foe = nearestFoe(m, Math.max((w.range || 0) * shotReach(m), 9));
  m.gaze = foe ? Math.atan2(foe.y - m.y, foe.x - m.x) : null;
  // block telegraphed attacks aimed at me
  m.blocking = false;
  const zombiesWinding = ents.filter(e => e.zombie && e.st === 'wind' && e.target === m).length;
  for (const e of ents)
    if (
      e.st === 'wind' &&
      e.target === m &&
      dist(e, m) < e.b.reach + 1 &&
      m.sta > 15 &&
      aiGuardWorth(e, zombiesWinding)
    ) {
      if (m.guessFor !== e) {
        m.guessFor = e;
        m.blockDir = rnd() < 0.55 ? e.dir : DIRS[ri(0, 3)];
      }
      m.blocking = true;
      m.parryT = e.t < 0.2 ? 0.1 : 0;
    }
  m.itemT -= dt;
  if (m.itemT <= 0 && m.hp < m.maxhp * 0.4 && allows(m, 'items')) {
    if (quickUse(m, 'health_potion') || quickUse(m, 'bandage')) m.itemT = 3;
    else m.itemT = 1;
  }
  // healing, stamina and holy attacks (js/53-clericai.js); true when it moved them
  if (m.c.clerical && (aiCleric(m, sp, dt, foe, allow, retreating) || retreating)) return;
  // support & offensive magic (strictly obeying the allowed flags)
  if (m.castT <= 0 && !m.channel) {
    const specialOk =
      !!foe &&
      (ents.some(e => e.hp > 0 && e.boss && dist(e, m) <= 12) ||
        enemiesNear(m.x, m.y, 10).length >= 5 ||
        enemiesNear(foe.x, foe.y, 6).length >= 5);
    const mageCast = [
      'fire_bolt',
      'firebolt',
      'lightning',
      'fireball',
      'tornado',
      'tidal_wave',
      'petrify',
      'stone_moon',
    ].filter(id => {
      const s = SP[id];
      if (!s || !spellKnown(m, id) || spellCdLeft(m, id)) return false;
      if (isSpecialSpell(id) && !specialOk) return false;
      const need = s.form === 'stream' ? s.manaPerSecond * (s.maxBurst || 4) : s.mana || s.manaPerSecond || 0;
      if (need > 0 && m.mana < manaCostOf(m, need)) return false;
      if (s.form === 'stream' && !(foe && dist(foe, m) < s.range * 0.85)) return false;
      if (s.form === 'tornado' && !(foe && dist(foe, m) <= s.range)) return false;
      if (s.form === 'wave' && !(foe && dist(foe, m) <= s.length - 0.5)) return false;
      // Petrify only on someone in the cone's reach who can still take it; the moon only with company
      if (id === 'petrify' && !(foe && dist(foe, m) <= s.range - 0.3 && !(foe.stoneT > 0 || foe.stoneRest > time))) return false; // prettier-ignore
      if (id === 'stone_moon' && (m.moon || !(foe && dist(foe, m) <= 5))) return false;
      if (s.form === 'strike' && !(foe && dist(foe, m) <= (s.range || 9))) return false;
      return true;
    });
    const specials = specialOk ? mageCast.filter(isSpecialSpell) : [];
    const pick = specials.length ? specials : mageCast;
    if (
      allow.magic &&
      foe &&
      m.c.spells &&
      pick.length &&
      los(m.x, m.y, foe.x, foe.y) &&
      castSpell(m, pick[ri(0, pick.length - 1)], foe.x, foe.y, foe.z || 0)
    ) {
      if (m.channel) m.channel.target = foe; // the flame follows them
      m.castT = 1.6 / (1 + closeCast(m));
    } else if (
      allow.magic &&
      foe &&
      m.c.glyphs &&
      !m.c.spells &&
      dist(foe, m) < 6 &&
      m.mana >= GL.dark.mana &&
      m.ink >= GL.dark.ink
    ) {
      castGlyph(m, { el: rnd() < 0.5 ? 'light' : 'dark', scale: 1, cx: foe.x, cy: foe.y });
      m.castT = 2.2 * (pathHas(m, 'quickScript') ? PSK().quickScript.companion : 1);
    }
  }
  if (foe && !m.blocking) {
    const d = dist(foe, m),
      a = Math.atan2(foe.y - m.y, foe.x - m.x);
    const high = perched(m); // shooters hold their place on a platform
    if (!m.atk) m.face = a;
    // Musketeer AI: shoot, bayonet while reloading, shoot again
    if (w.shape === 'musket' && musketeerAI(m, foe, d, a, sp, dt, allow, band)) return;
    // Ranged weapon attack if allowed
    if (w.range && allow.ranged && los(m.x, m.y, foe.x, foe.y)) {
      const keepMin = Math.max(2.5, band.min);
      if (!high && d < keepMin) moveBody(m, -Math.cos(a) * sp * dt, -Math.sin(a) * sp * dt);
      else if (!high && d > Math.min(w.range * shotReach(m) * 0.9, band.max + 2))
        moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
      if (m.sta >= actionCost(m, w.staminaCost)) startSwing(m, 'thrust');
      return;
    }
    if (!high && aiCasterFlee(m, sp * dt, allow, rts)) return;
    // Respect ordered enemy standoff distance (CLOSE / MID / FAR)
    if ((rts.dist === 'close' || focusOf(m)) && allow.melee && !w.range) {
      if (d > w.reach * 0.9) moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
    } else {
      if (!high && d < band.min) moveBody(m, -Math.cos(a) * sp * dt, -Math.sin(a) * sp * dt);
      else if (!high && d > band.max) moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
    }
    if (
      allow.melee &&
      !w.range &&
      d < w.reach + foe.r &&
      m.aiT <= 0 &&
      m.sta > actionCost(m, w.staminaCost + 5) &&
      armoredFlankOpen(foe, m)
    ) {
      startSwing(m, DIRS[ri(0, 3)]);
      m.aiT = 0.5 + rnd() * 0.5;
    }
    return;
  }
  // Musketeer AI with no enemy in sight: take the bayonet off
  if (weapon(m).shape === 'musket' && !foe) {
    m.bayonetClose = false;
    if (m.bayonetFixed && !m.bayonetAction) startBayonetRemove(m);
    aiInscribe(m, null, 0);
  }
  if (holding(m)) return;
  if (allows(m, 'build') && aiBuild(m, sp, dt)) return;
  // Out-of-combat class formation: Barbarian/frontline up front, Cleric 2nd rank, Mage/ranged in back
  const mates = party.filter(p => p !== ctrl && p.hp > 0);
  const slotIdx = Math.max(0, mates.indexOf(m));
  const lateral = (slotIdx % 2 === 0 ? 1 : -1) * (0.7 + Math.floor(slotIdx / 2) * 0.55);
  const faceX = Math.cos(ctrl.face),
    faceY = Math.sin(ctrl.face);
  // formOffset < 0 puts frontline ahead of leader, > 0 puts 2nd/rear rank behind leader
  const post = postSpot(m, slotIdx % 2 === 0 ? 1 : -1);
  const tx = post ? post.x : ctrl.x - faceX * band.formOffset - faceY * lateral;
  const ty = post ? post.y : ctrl.y - faceY * band.formOffset + faceX * lateral;
  const dtgt = Math.hypot(tx - m.x, ty - m.y);
  const dl = dist(m, ctrl);
  if (perched(ctrl) && (weapon(m).range || m.c.spells)) {
    if (!perched(m)) stepFlow(m, nextP, sp * dt); // shooters and casters come up with you and stay there
  } else if (forts.length && Math.abs(floorZAt(Math.floor(tx), Math.floor(ty), ctrl.z || 0) - (m.z || 0)) > 0.55) {
    // up or down a platform: by the steps, never over the edge
    if (Math.abs((ctrl.z || 0) - (m.z || 0)) > 0.55) stepFlow(m, nextP, sp * dt);
  } else if (dl > 7) stepFlow(m, nextP, sp * dt);
  else if (dtgt > 0.55) {
    if (los(m.x, m.y, tx, ty)) {
      const a = Math.atan2(ty - m.y, tx - m.x);
      m.face = a;
      moveBody(m, Math.cos(a) * sp * dt, Math.sin(a) * sp * dt);
    } else stepFlow(m, nextP, sp * dt);
  }
}
/** How near an enemy must be for this musketeer to go at it with the bayonet, by the ordered distance. */
function bayonetChargeRange(m, band) {
  if (perched(m) || holding(m)) return (weapon(m).reach || 1.65) + BAYONET.reachBonus; // holds the platform, stabs what comes up
  return band === AI_DIST.far ? BAYONET.closeIn : BAYONET.chargeIn;
}
// Musketeer companion AI. Returns true when it handled this frame.
// One round: fire, fix the bayonet and charge while the musket reloads, step back taking it off just as the
// reload ends, fire again. With an order against one of the two, it stays with the other.
function musketeerAI(m, foe, d, a, sp, dt, allow, band) {
  if (volleyLeft(m)) return true; // stands and empties the barrel (tickVolley)
  const left = m.reloads[weaponId(m)] || 0;
  const sees = los(m.x, m.y, foe.x, foe.y);
  const canShoot = allow.ranged && !m.inWater;
  const high = perched(m);
  const go = (dir, k = 1) => {
    if (!high) moveBody(m, Math.cos(a) * sp * k * dir * dt, Math.sin(a) * sp * k * dir * dt);
  };
  const charge = bayonetChargeRange(m, band);
  // Hysteresis, so an enemy on the edge doesn't make it start and stop. Never charges far from the leader.
  const inRange = d <= charge + (m.bayonetClose ? BAYONET.chargeSlack : 0);
  const led = d <= BAYONET.closeIn + BAYONET.chargeSlack || dist(foe, ctrl) <= BAYONET.leash;
  m.bayonetClose = allow.melee && sees && inRange && led;
  if (m.bayonetAction) {
    // Hands are busy: close in while fixing, give ground while removing
    if (m.bayonetAction === 'fixing') {
      if (m.bayonetClose && d > BAYONET.closeIn * 0.6) go(1, 0.6);
    } else if (d < BAYONET.closeIn) go(-1, 0.8);
    return true;
  }
  if (m.bayonetFixed) {
    // The shot is ready by the time the blade is off
    const shotSoon = canShoot && left <= BAYONET.removeTime;
    if (!m.bayonetClose || shotSoon) {
      if (!m.atk) startBayonetRemove(m);
      return true;
    }
    const reach = (weapon(m).reach || 1.65) + BAYONET.reachBonus;
    if (d > reach * 0.85 + foe.r * 0.5) go(1);
    else if (!m.atk) startSwing(m, 'thrust');
    return true;
  }
  // A Mage Musketeer takes the time for its runes while nobody is close
  if (canShoot && aiInscribe(m, foe, d)) return true;
  // Fix it only when there is time to use it before the next shot
  if (m.bayonetClose && (!canShoot || left >= BAYONET.minBout)) {
    startBayonetFix(m);
    return true;
  }
  // Loaded and up close: fire where it stands, then the blade
  if (m.bayonetClose && left <= 0) {
    if (!m.atk && m.sta >= actionCost(m, weapon(m).staminaCost)) startSwing(m, 'thrust');
    return true;
  }
  return false;
}
/** Tiles: a zombie this near its target needs a ticket to come closer. */
const ZOMBIE_TICKET_NEAR = 2.5;
// Zombies: no line of sight, no guarding. Each one reads the shared flow field (one lookup per frame),
// and breaks a fortification when its path runs through one.
function updateZombie(e, dt) {
  if (fallFromShip(e, dt)) return;
  tickWater(e, dt);
  if (e.burn > 0 || e.stunT > 0 || e.strikeStunT > 0 || e.loft || e.slowT > 0 || e.flash > 0 || e.hurtT > 0)
    tickStatus(e, dt);
  else if (Math.abs(e.kx) + Math.abs(e.ky) > 0.02) {
    moveBody(e, e.kx * dt, e.ky * dt);
    e.kx *= Math.pow(0.02, dt);
    e.ky *= Math.pow(0.02, dt);
  }
  if (e.hp <= 0) return;
  if (e.type === 'zombie_bomber' && e.st !== 'wind' && bomberKegSpark(e)) e.flash = 0.045;
  idleSound(e, dt);
  if (e.anim) {
    e.anim.t += dt;
    if (e.anim.t > e.anim.wind + e.anim.strike + e.anim.rec) e.anim = null;
  }
  const b = e.b;
  e.t -= dt;
  if (e.st === 'stun') {
    if (e.t <= 0 && e.stunT <= 0) e.st = 'chase';
    return;
  }
  if (e.st === 'wind') {
    if (bomberFuseFlash(e)) e.flash = 0.08; // planting fuse (slow blink)
    if (e.t <= 0) {
      if (e.type === 'zombie_bomber') {
        detonateBomberKeg(e, e.lastBy);
        return;
      }
      if (e.tf) {
        if (e.tf.hp > 0) {
          fortHit(e.tf, b.damage * (e.might || 1) * (e.type === 'zombie_armored' ? WV.armored.pieceMultiplier : 1), e);
          pathFortStruck(e.tf, e);
        }
        e.tf = null;
      } else if (e.target && e.target.hp > 0 && dist(e.target, e) < b.reach + e.target.r + 0.2) {
        const had = e.target.hp;
        meleeHit(e, e.target, b.damage, e.dir);
        if (e.target.hp < had) infect(e.target, e);
        // a runner that gets through hangs on
        if (e.type === 'zombie_runner' && e.target.hp > 0 && e.target.hp < had)
          e.target.slowT = Math.max(e.target.slowT || 0, WV.runner.slowSeconds);
      }
      if (e.st === 'stun') return; // staggered by the block
      e.st = 'rec';
      e.t = b.recover;
    }
    return;
  }
  if (e.st === 'rec') {
    if (e.t > 0) return;
    e.st = 'chase';
  }
  if (e.strikeStunT > 0 && e.st === 'wind') {
    e.st = 'chase';
    e.t = 0;
    e.anim = null;
  }
  let tgt = null,
    td = 1e9;
  for (const p of party) {
    const d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
    if (d < td) {
      td = d;
      tgt = p;
    }
  }
  if (!tgt) return;
  td = Math.sqrt(td);
  e.target = tgt;
  const sp = b.speed * zombieMoveSlow(e) * stoneMul(e) * waterMul(e) * ticketPace(e) * dt;
  const lineBlocked = forts.length > 0 && segmentFortBlocked(e.x, e.y, tgt.x, tgt.y);
  const clear = !forts.length || (!lineBlocked && !fortAt((e.x + tgt.x) / 2, (e.y + tgt.y) / 2, fortStands));
  const fortCommit = WV.fortAttackCommitSeconds ?? 0.9;
  if (e.tfCommit > 0) e.tfCommit -= dt;
  const reach = e.r + b.reach * 0.5;
  if (lineBlocked && td > b.reach + 0.3 && e.type !== 'zombie_bomber') {
    let bf = null,
      bd = 1e9;
    fortsAlongSegment(e.x, e.y, tgt.x, tgt.y, f => {
      const d = Math.hypot(f.x - e.x, f.y - e.y);
      if (d < bd) {
        bd = d;
        bf = f;
      }
    });
    if (bf) {
      if (e.tfCommit > 0 && e.tf && e.tf.built && e.tf.hp > 0 && fortOnSegment(e.tf, e.x, e.y, tgt.x, tgt.y)) bf = e.tf;
      // behind trees, rock or a ledge it can't be walked up to: follow the path instead of pressing against them
      if (!straightWay(e.x, e.y, bf.x, bf.y)) bf = null;
    }
    if (bf) {
      e.tf = bf;
      const a = Math.atan2(bf.y - e.y, bf.x - e.x);
      e.face = a;
      if (fortPen(bf, e.x, e.y, reach) <= 0 && Math.hypot(bf.x - e.x, bf.y - e.y) > b.reach + 0.4) {
        moveBody(e, Math.cos(a) * sp, Math.sin(a) * sp);
        return;
      }
      if (e.strikeStunT <= 0) {
        e.tfCommit = fortCommit;
        e.st = 'wind';
        e.t = b.windup;
        e.dir = DIRS[ri(0, 3)];
        sfx('zombie_attack', e, { priority: 3 });
      }
      return;
    }
  }
  const above = forts.length > 0 && (tgt.z || 0) - (e.z || 0) > 0.7 && perched(tgt); // out of reach up there
  const bomberBreaching = e.type === 'zombie_bomber' && (e.bombGoal?.built || e.bombCommit > 0);
  // near enough to go for them: only with a ticket (js/41-tickets.js), or it waits its turn
  if (td < ZOMBIE_TICKET_NEAR && clear && !above && e.type !== 'zombie_bomber' && !ticketFor(e, tgt, td, dt)) {
    ticketHold(e, tgt, td, Math.atan2(tgt.y - e.y, tgt.x - e.x), sp, dt);
    // waiting is not being stuck
    e.sx = e.x;
    e.sy = e.y;
    e.stuckT = 0.6;
    e.stuck = false;
    e.chokeT = 0;
    return;
  }
  if (td - tgt.r < b.reach - 0.1 && clear && !above && !bomberBreaching && e.strikeStunT <= 0) {
    const a = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    e.st = 'wind';
    e.t = b.windup;
    e.face = a;
    e.dir = DIRS[ri(0, 3)];
    sfx('zombie_attack', e);
    return;
  }
  // a fortification in the way: on the next tile of the path, or stuck against one
  e.stuckT -= dt;
  if (e.stuckT <= 0) {
    e.stuck = Math.hypot(e.x - e.sx, e.y - e.sy) < 0.15;
    e.sx = e.x;
    e.sy = e.y;
    e.stuckT = 0.6;
  }
  if (e.stuck) e.chokeT = (e.chokeT || 0) + dt;
  else e.chokeT = 0;
  const chokeOverflow = e.chokeT >= (WV.chokeOverflowSeconds ?? 1);
  if (forts.length) {
    const tx = Math.floor(e.x),
      ty = Math.floor(e.y),
      n = nextE[ty * MW + tx];
    if ((n >= 0 && fortCells[n]) || e.stuck || fortCells[ty * MW + tx] || chokeOverflow) {
      let bf = null,
        bp = -0.25;
      const y0 = chokeOverflow ? ty - 2 : ty - 1,
        y1 = chokeOverflow ? ty + 2 : ty + 1,
        x0 = chokeOverflow ? tx - 2 : tx - 1,
        x1 = chokeOverflow ? tx + 2 : tx + 1;
      for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
          if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
          const L = fortCells[yy * MW + xx];
          if (L)
            for (const f of L) {
              // what stands in the way, and platforms they would have to climb
              if (!f.built || (f.d.floor && fortBase(f) + (f.d.rise || 0) <= (e.z || 0) + 0.55)) continue;
              const pn = fortPen(f, e.x, e.y, reach);
              if (pn > bp) {
                bp = pn;
                bf = f;
              }
            }
        }
      if (bf && e.tfCommit > 0 && e.tf && e.tf.built && e.tf.hp > 0 && fortPen(e.tf, e.x, e.y, reach) > bp - 0.35)
        bf = e.tf;
      if (bf && e.strikeStunT <= 0) {
        e.tf = bf;
        e.tfCommit = fortCommit;
        e.st = 'wind';
        e.t = b.windup;
        e.face = Math.atan2(bf.y - e.y, bf.x - e.x);
        e.dir = DIRS[ri(0, 3)];
        sfx('zombie_attack', e, { priority: 3 });
        return;
      }
    }
  }
  let wall = null;
  if (e.type === 'zombie_bomber' && !e.stuck) {
    if (e.bombCommit > 0 && e.bombGoal && e.bombGoal.built && e.bombGoal.hp > 0) {
      e.bombCommit -= dt;
      wall = e.bombGoal;
    } else {
      wall = bomberGoal(e);
      if (wall) {
        e.bombGoal = wall;
        e.bombCommit = WV.bomber.goalCommitSeconds ?? 1.4;
      }
    }
  }
  if (wall) {
    e.face = Math.atan2(wall.y - e.y, wall.x - e.x);
    const atWall =
      fortPen(wall, e.x, e.y, e.r + b.reach * 0.5) > 0 ||
      Math.hypot(wall.x - e.x, wall.y - e.y) < 2.05 ||
      (e.stuck && e.bombGoal === wall);
    if (e.strikeStunT <= 0 && atWall) {
      e.tf = wall;
      e.st = 'wind';
      e.t = b.windup;
      e.dir = DIRS[ri(0, 3)];
      sfx('zombie_attack', e, { priority: 3 });
      return;
    }
    moveBody(e, Math.cos(e.face) * sp, Math.sin(e.face) * sp);
  } else if (td < 2 && clear && !above) {
    const a = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    e.face = a;
    moveBody(e, Math.cos(a) * sp, Math.sin(a) * sp);
  } else if (stepFlow(e, nextE, sp) === false) {
    const a = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    e.face = a;
    moveBody(e, Math.cos(a) * sp, Math.sin(a) * sp);
  }
}
// a magical ballista turns to the nearest enemy in range and shoots a bolt that pierces a few targets
function updateBallista(f, dt) {
  f.cd -= dt;
  if (f.cd > 0) return;
  const R = f.d.range;
  let best = null,
    bd = R * R;
  for (const e of ents) {
    if (e.hp <= 0) continue;
    const dx = e.x - f.x,
      dy = e.y - f.y;
    if (dx > R || dx < -R || dy > R || dy < -R) continue;
    const d = dx * dx + dy * dy;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  if (!best) {
    f.cd = 0.25;
    return;
  }
  best = gunFocus(f) || best;
  const a = Math.atan2(best.y - f.y, best.x - f.x),
    sp = f.d.boltSpeed;
  f.aim = a;
  f.cd = f.d.reload / overdrive(f);
  sfx('ballista', f);
  const bolt = {
    x: f.x + Math.cos(a) * 0.5,
    y: f.y + Math.sin(a) * 0.5,
    vx: Math.cos(a) * sp,
    vy: Math.sin(a) * sp,
    team: 'party',
    kind: 'ballista',
    dmg: f.d.damage * fortSkill(),
    life: R / sp + 0.1,
    r: 0.2,
    pierce: f.d.pierce,
    hits: new Set(),
    src: f,
  };
  applyAim3D(bolt, aimProjectile3D(f, best.x, best.y, sp, { hintZ: best.z || 0 }));
  placeProjectileSpawn(f, a, 0.5, bolt);
  projs.push(bolt);
}
// spawn somewhere inside tile (x, y) with the whole body inside it, so a spawn beside a tree or the
// map edge never starts the body overlapping a solid tile
function spawnInTile(type, x, y, mult) {
  const j = Math.max(0, 0.5 - EN[type].size - 0.02) * 2;
  spawnEnemy(type, x + 0.5 + (rnd() - 0.5) * j, y + 0.5 + (rnd() - 0.5) * j, mult);
}
/** Spawn one zombie of `kind` at `mult` on a map edge; returns the entity or null. */
function placeZombieEdge(forcedSide, kind, mult) {
  const S = MW;
  if (zSpawns.length) {
    const lanes = waveLanes(),
      lane = !lanes.length ? -1 : forcedSide != null ? forcedSide : pickWaveLane(lanes.length),
      spots = lane < 0 ? zSpawns : lanes[lane].spots,
      [x, y] = spots[ri(0, spots.length - 1)];
    lastSpawnEdge = lane;
    spawnInTile(kind, x, y, mult);
    const z = ents[ents.length - 1];
    z.z = elevAt(x, y);
    if (lane >= 0 && lanes[lane].drop) boardForDrop(z, x, y, spots);
    return z;
  }
  for (let t = 0; t < 12; t++) {
    const side = forcedSide != null ? forcedSide : ri(0, 3),
      k = ri(0, S - 1),
      x = side === 0 ? 0 : side === 1 ? S - 1 : k,
      y = side === 2 ? 0 : side === 3 ? S - 1 : k;
    if (solid(x, y) || fortCells[y * MW + x]) continue;
    lastSpawnEdge = side;
    spawnInTile(kind, x, y, mult);
    return ents[ents.length - 1];
  }
  return null;
}
function spawnZombieEdge(forcedSide = null, surge = false) {
  const z = placeZombieEdge(forcedSide, surge ? waveKindSurge() : waveKind(), waveHp(wave) * wavePartyHp(wave));
  if (!z) return false;
  z.aggro = true;
  return true;
}
function waveCarryQueued() {
  return waveCarryBatches.reduce((n, b) => n + b.n, 0);
}
function spawnOneCarry() {
  while (waveCarryBatches.length && waveCarryBatches[0].n <= 0) waveCarryBatches.shift();
  if (!waveCarryBatches.length) return false;
  const b = waveCarryBatches[0];
  const z = placeZombieEdge(null, waveKindFor(b.w, b.feature), waveHp(b.w) * wavePartyHp(b.w));
  if (!z) return false;
  z.aggro = true;
  z.waveCarry = true;
  z.waveCarryWave = b.w;
  z.waveCarryTotal = b.total;
  b.n--;
  return true;
}
function flushCarrySpawns() {
  while (waveCarryQueued() > 0 && ents.length < waveMaxAlive()) {
    if (!spawnOneCarry()) break;
  }
}
/** How many opening warmup rounds sit ahead of the main `waves.counts` curve. */
function wavePrelimN() {
  return (WV.prelim && WV.prelim.waves) || 0;
}
function isPrelimWave(w) {
  const n = wavePrelimN();
  return n > 0 && w <= n;
}
/** Main-curve index for display wave w (wave 4 after 3 prelims = 1). */
function waveScale(w) {
  const n = wavePrelimN();
  return n > 0 && w > n ? w - n : Math.max(1, w);
}
/** Zombies on the map at once this wave (lower during prelims). */
function waveMaxAlive() {
  return isPrelimWave(wave) && WV.prelim.maxAlive ? WV.prelim.maxAlive : WV.maxAlive;
}
function wavePartyMul(n) {
  return 1 + WV.partyStep * Math.max(0, n - 1);
}
/** How much tougher a bigger party's zombies are (size locked as the round starts). The warmup stays as it is. */
const wavePartyHp = w => (isPrelimWave(w) ? 1 : 1 + WV.partyHp * Math.max(0, waveXpLockN - 1));
/** Zombies in display wave w for n members, never over `maxPerWave` (how they grow: js/54-wavetiers.js). */
function waveSize(w, n) {
  if (isPrelimWave(w)) {
    const counts = WV.prelim.counts;
    // the first round is the same small crowd for everyone, to learn on
    return Math.round(counts[w - 1] * (w === 1 ? 1 : wavePartyMul(n)));
  }
  return Math.min(WV.maxPerWave, Math.round(tierCrowd(waveScale(w)) * wavePartyMul(n)));
}
/** How far a curve index is from 1 to the last (`waves.rounds`), for [first, last] pairs. */
const waveRampIdx = (i, r) => r[0] + (r[1] - r[0]) * clamp((i - 1) / Math.max(1, WV.rounds - 1), 0, 1);
/** Ramp across prelim waves 1..n only (runner mix, spawn pacing). */
const waveRampPrelim = (w, r) => {
  const n = wavePrelimN();
  return r[0] + (r[1] - r[0]) * clamp((w - 1) / Math.max(1, n - 1), 0, 1);
};
/** How far display wave w is on the main curve (prelims read as wave 1 for ramps). */
const waveRamp = (w, r) => waveRampIdx(waveScale(w), r);
/** Hits a zombie of round w takes from an ordinary swing at its level. */
const waveHits = w => (isPrelimWave(w) ? WV.prelim.hitsToKill : tierHits(waveScale(w)));
const waveHp = w => (waveHits(Math.max(1, w)) * WV.hitDamage) / EN.zombie.hp;
/** Living zombies that count toward clearing this wave (not carried from earlier skips). */
function waveOwnAlive() {
  return ents.reduce((n, e) => n + (e.zombie && e.hp > 0 && !e.waveCarry ? 1 : 0), 0);
}
/** This wave's own zombies still unspawned or on the map. */
function waveOwnRemaining() {
  return toSpawn + waveOwnAlive();
}
function beginWave() {
  if (typeof waveSkipResetVotes === 'function') waveSkipResetVotes();
  if (typeof powderTrailClearWave === 'function') powderTrailClearWave();
  wave++;
  rotateIslandWreck();
  const script = mode === 'devtest' && MAPS.devtest && MAPS.devtest.waves; // scripted counts, last one repeats
  waveTotal = toSpawn = script ? script[Math.min(wave, script.length) - 1] : waveSize(wave, party.length); // the fallen have left the party, so they don't count
  wphase = 'fight';
  spawnAcc = 0;
  resetWaveShare();
  pickWaveMix();
  intensityOnBeginWave();
  flushCarrySpawns();
  banner('WAVE ' + wave + (mode === 'waves' && tougherWave(wave) ? ' · TOUGHER ZOMBIES' : ''), '#e14b4b');
  sfx('wave_start');
  // N held through a break must not skip the round that just started.
  keys[KB.nextWave] = false;
  for (const code in downAs) if (downAs[code] === KB.nextWave) delete downAs[code];
  waveSkipHoldT = 0;
}
/** Ends the round after this wave's own zombies are gone. Carried zombies stay in play. Rewards wait on the ledger. */
function clearWave() {
  wphase = 'build';
  wT = mode === 'devtest' && MAPS.devtest.intermission !== undefined ? MAPS.devtest.intermission : WV.intermission;
  tickWaveLedger();
}
/** A zombie dies of nobody's doing: no XP, no kill credit. */
function crumble(e) {
  e.hp = 0;
  if (burstRoom('sound')) sfx('zombie_death', e);
  fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.4, c: e.b.color });
  FoeArt.fall(e);
  tickWaveLedger();
}
// Strays: zombies that would hold up a round rot away over `decaySeconds`. One is stuck after `stuckSeconds` on the
// same spot with no zombie attacking nearby (a crowd queueing at a wall or around the party is not stuck). Once the
// whole round has arrived, one is also lost after `lonelySeconds` far from the party with hardly any others around.
const STRAY_TICK = 0.5, // seconds between checks
  STRAY_MOVE = 1.5, // tiles from its spot that count as having moved
  STRAY_CELL = 8, // tiles; "nearby" is the cell it stands in and the eight around it
  STRAY_CROWD = 3, // this many others nearby is company
  STRAY_PARTY = 16, // tiles to the nearest member that count as company
  STRAY_FIGHT = 4; // seconds an attack keeps its surroundings from counting as stuck
let strayT = 0;
/** @type {Map<number, number>} when a zombie last attacked in each cell */
const strayFights = new Map();
/** @type {Map<number, number>} zombies in each cell */
const strayCrowd = new Map();
const strayCell = e => Math.floor(e.y / STRAY_CELL) * 1000 + Math.floor(e.x / STRAY_CELL);
function tickStrays(dt) {
  strayT += dt;
  if (strayT < STRAY_TICK || devFreeze) return;
  const step = strayT;
  strayT = 0;
  strayCrowd.clear();
  for (const e of ents) {
    if (!e.zombie || e.hp <= 0) continue;
    const c = strayCell(e);
    strayCrowd.set(c, (strayCrowd.get(c) || 0) + 1);
    if (e.st === 'wind' || e.st === 'rec') strayFights.set(c, time);
  }
  for (const e of ents) {
    if (!e.zombie || e.hp <= 0 || e.dummy || e.stunT > 0) continue;
    const c = strayCell(e);
    let fight = false,
      others = -1;
    for (let y = -1000; y <= 1000; y += 1000)
      for (let x = -1; x <= 1; x++) {
        others += strayCrowd.get(c + y + x) || 0;
        const at = strayFights.get(c + y + x);
        if (at <= time && time - at < STRAY_FIGHT) fight = true;
      }
    if (fight || e.strayX === undefined || Math.hypot(e.x - e.strayX, e.y - e.strayY) > STRAY_MOVE) {
      e.strayX = e.x;
      e.strayY = e.y;
      e.stillT = 0;
    } else e.stillT += step;
    const lonely =
      toSpawn === 0 &&
      waveCarryQueued() === 0 &&
      others < STRAY_CROWD &&
      !party.some(p => p.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < STRAY_PARTY);
    e.lonelyT = lonely ? (e.lonelyT || 0) + step : 0;
    if (e.stillT < WV.stuckSeconds && e.lonelyT < WV.lonelySeconds) continue;
    e.hp -= (e.maxhp * step) / WV.decaySeconds;
    if (e.hp <= 0) crumble(e);
    else fx.push({ kind: 'puff', x: e.x, y: e.y, t: 0.4, c: e.b.color });
  }
}
function updateWaves(dt) {
  waveSkipHoldTick(dt);
  if (wphase === 'build') {
    wT -= dt;
    if (wT <= 0) beginWave();
    tickWaveLedger();
    return;
  }
  tickWaveShare(dt);
  tickStrays(dt);
  tickHordeSurge(dt);
  waveSkipAfterSpawnTick();
  while (waveCarryQueued() > 0 && ents.length < waveMaxAlive()) {
    if (!spawnOneCarry()) break;
  }
  if (toSpawn > 0 && !waveSurge) {
    // zombies keep arriving for most of the round's target length
    const spawnPortion = isPrelimWave(wave) ? WV.prelim.spawnPortion : WV.spawnPortion;
    const roundLen = isPrelimWave(wave)
      ? waveRampPrelim(wave, WV.prelim.roundSeconds)
      : waveRamp(wave, WV.roundSeconds);
    spawnAcc += (waveTotal / (roundLen * spawnPortion)) * dt;
    while (spawnAcc >= 1 && toSpawn > 0 && ents.length < waveMaxAlive()) {
      spawnAcc--;
      if (spawnZombieEdge()) toSpawn--;
      else break;
    }
  } else if (waveOwnRemaining() <= 0) clearWave(); // carried zombies and dev-test extras don't hold up the wave
  tickWaveLedger();
}
const TEXTS_MAX = 150; // floating texts kept at once
const ZOMBIE_LOD_NEAR = 36, // tiles (largest axis distance) from the nearest party member: full rate inside
  ZOMBIE_LOD_FAR = 60; // every 2nd frame between, every 4th beyond
let simFrame = 0,
  lodSeed = 0;
/** 1, 2 or 4: how often a zombie is simulated, by its distance to the nearest living party member. */
function zombieLodStep(e) {
  let d = 1e9;
  for (const p of party) {
    if (p.hp <= 0) continue;
    const dd = Math.max(Math.abs(p.x - e.x), Math.abs(p.y - e.y));
    if (dd < d) d = dd;
  }
  return d < ZOMBIE_LOD_NEAR ? 1 : d < ZOMBIE_LOD_FAR ? 2 : 4;
}
/** Party members and nearby zombies get full crowd separation; farther zombies separate less often and in a smaller neighborhood. */
function sepBodyActive(o) {
  if (!o.zombie) return true;
  const step = zombieLodStep(o);
  if (step === 1) return true;
  if (o.lodPh === undefined) o.lodPh = lodSeed++ & 3;
  return (simFrame + o.lodPh) % step === 0;
}
function sepNeighborRad(o) {
  if (!o.zombie) return 1;
  return zombieLodStep(o) >= 4 ? 0 : 1;
}
function sepPairOk(A, B) {
  if (!A.zombie || !B.zombie) return true;
  const step = Math.max(zombieLodStep(A), zombieLodStep(B));
  if (step === 1) return true;
  const ph = ((A.lodPh ?? 0) + (B.lodPh ?? 0)) & 3;
  return (simFrame + ph) % step === 0;
}
function updateEnemy(e, dt) {
  if (devFreeze || e.dummy) {
    // dev lab: stands where it is, but still burns, slows and flashes
    tickStatus(e, dt);
    e.kx = e.ky = 0;
    e.anim = null;
    if (e.dummy) {
      // a dummy can't be shoved off its spot
      e.x = e.sx;
      e.y = e.sy;
    }
    return;
  }
  if (e.spun) return spunFoe(e, dt);
  if (e.zombie) return updateZombie(e, dt);
  tickWater(e, dt);
  tickStatus(e, dt);
  if (e.hp <= 0) return;
  if (e.anim) {
    e.anim.t += dt;
    if (e.st === 'stun' || e.anim.t > e.anim.wind + e.anim.strike + e.anim.rec) e.anim = null;
  }
  const b = e.b;
  // stamina comes back after a short pause from the last block
  if (e.maxSta > 0 && e.sta < e.maxSta) {
    if (e.staT > 0) e.staT -= dt;
    else e.sta = Math.min(e.maxSta, e.sta + (b.staminaRegen ?? 8) * dt);
  }
  let tgt = null,
    td = 1e9;
  for (const p of party) {
    const d = dist(p, e);
    if (d < td) {
      td = d;
      tgt = p;
    }
  }
  if (!tgt) return;
  e.target = tgt;
  if (e.flees) return foeFlees(e, dt);
  if (e.warded) {
    e.face = Math.atan2(tgt.y - e.y, tgt.x - e.x); // the prince watches
    return;
  }
  if (e.march && td > 5 && e.st !== 'stun') return foeMarch(e, dt);
  if (e.post && stealthOn()) {
    if (stealthThink(e, dt)) return;
  } else if (!e.aggro && sense[Math.floor(e.y) * MW + Math.floor(e.x)] && td < 9) e.aggro = true;
  if (!e.aggro && e.st !== 'stun') return;
  idleSound(e, dt);
  e.t -= dt;
  if (e.st === 'stun') {
    foeInterrupt(e);
    if (e.t <= 0 && e.stunT <= 0) e.st = 'chase';
    return;
  }
  if (e.st === 'charge') return foeCharge(e, dt);
  const a = Math.atan2(tgt.y - e.y, tgt.x - e.x);
  // guard against the controlled player's wind-ups
  e.blocking = false;
  for (const p of party)
    if (p.atk && p.atk.t < p.atk.wind && dist(p, e) < p.atk.reach + 1) {
      if (e.guardFor !== p.atk) {
        e.guardFor = p.atk;
        e.guarding = rnd() < b.guard;
        e.blockDir = rnd() < 0.5 ? p.atk.dir : DIRS[ri(0, 3)];
      }
      if (e.guarding && e.sta > 0) e.blocking = true;
    }
  if (e.st === 'wind') {
    if (e.t <= 0 && e.special) foeSpecial(e);
    else if (e.t <= 0) {
      if (b.ranged) sfx(b.bolt === 'arrow' || !b.bolt ? 'arrow_shot' : 'mage_bolt', e);
      if (b.ranged) {
        const ebolt = {
          x: e.x,
          y: e.y,
          vx: Math.cos(e.face) * (b.boltSpeed || 9),
          vy: Math.sin(e.face) * (b.boltSpeed || 9),
          team: 'enemy',
          kind: b.bolt || 'arrow',
          dmg: b.damage,
          life: 1.4,
          r: 0.1,
          src: e,
        };
        const at = foeAim(e, tgt);
        e.face = Math.atan2(at.y - e.y, at.x - e.x);
        ebolt.vx = Math.cos(e.face) * (b.boltSpeed || 9);
        ebolt.vy = Math.sin(e.face) * (b.boltSpeed || 9);
        applyAim3D(ebolt, aimProjectile3D(e, at.x, at.y, b.boltSpeed || 9, { hintZ: tgt.z || 0, angle: e.face }));
        placeProjectileSpawn(e, e.face, PROJ.spawnForward, ebolt);
        projs.push(ebolt);
      } else if (e.tf) {
        fortHit(e.tf, b.damage * (e.might || 1), e);
        pathFortStruck(e.tf, e);
        e.tf = null;
      } else if (dist(tgt, e) < b.reach + tgt.r + 0.2) meleeHit(e, tgt, b.damage, e.dir);
      if (e.st === 'stun') return; // staggered by the block
      e.st = 'rec';
      e.t = b.recover;
      if (b.ai === 'skirmisher') {
        e.backT = 0.6;
        e.circT = 0;
      }
    }
    return;
  }
  if (e.st === 'rec') {
    if (e.t <= 0) e.st = 'chase';
    else return;
  }
  e.st = 'chase';
  const sees = td < 12 && los(e.x, e.y, tgt.x, tgt.y),
    sp = b.speed * (e.slowT > 0 ? 0.5 : 1) * stoneMul(e) * waterMul(e) * ticketPace(e) * dt;
  if (forts.length && !b.ranged && foeBreaksFort(e, tgt, td)) return;
  // a melee attack takes a ticket (js/41-tickets.js); a heavy asks from as far as its rush reaches
  const go = b.ranged || !sees || td > (b.ai === 'heavy' && !(e.cdB > 0) ? 6.5 : 4) || ticketFor(e, tgt, td, dt);
  if (foeThink(e, tgt, td, a, sp, dt, sees, go)) return;
  if (!go && td < 4) return ticketHold(e, tgt, td, a, sp, dt);
  if (b.ranged) {
    if (sees && td < b.reach && e.t <= 0) {
      e.st = 'wind';
      e.t = b.windup;
      e.face = a;
      return;
    }
    if (sees && td < 4) moveBody(e, -Math.cos(a) * sp, -Math.sin(a) * sp);
    else if (!sees || td > 6) stepFlow(e, nextE, sp);
  } else {
    if (td - tgt.r < b.reach - 0.1 && sees) {
      e.st = 'wind';
      e.t = b.windup;
      e.face = a;
      e.dir = DIRS[ri(0, 3)];
      sfx('enemy_windup', e);
      e.anim = {
        set: 'enemy',
        dir: e.dir,
        face: a,
        t: 0,
        wind: b.windup,
        strike: 0.12,
        rec: Math.min(0.35, b.recover * 0.5),
      };
      return;
    }
    if (sees && td < 4) {
      e.face = a;
      moveBody(e, Math.cos(a) * sp, Math.sin(a) * sp);
    } else stepFlow(e, nextE, sp);
  }
}
// everything in the 3x3 tiles around a point, from this frame's hash
// keep only the items that pass, without making a new array (no garbage each frame)
function keepIf(arr, ok) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (ok(arr[i])) arr[n++] = arr[i];
  arr.length = n;
  return arr;
}
const nearBuf = [],
  allBuf = [];
function nearHash(all, x, y) {
  // the result array is reused: use it before the next call
  const out = nearBuf,
    tx = Math.floor(x),
    ty = Math.floor(y);
  out.length = 0;
  for (let yy = ty - 1; yy <= ty + 1; yy++)
    for (let xx = tx - 1; xx <= tx + 1; xx++) {
      if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
      for (let j = hashHead[yy * MW + xx]; j >= 0; j = hashNext[j]) if (all[j].team === 'enemy') out.push(all[j]);
    }
  return out;
}
function updateWeatherAndTime(dt) {
  if (wavesMode() && !waveMapNow()?.endlessDay) {
    dayTime = (dayTime + dt) % CYCLE_SECONDS;
  }
  weather.windPhase += dt;
  if (weather.flashT > 0) weather.flashT = Math.max(0, weather.flashT - dt);
  weather.timer -= dt;
  if (weather.timer <= 0) {
    weather.type = WEATHER_TYPES[Math.floor(rnd() * WEATHER_TYPES.length)];
    weather.timer = 75 + rnd() * 60;
    weather.lightningT = 3 + rnd() * 8;
    rollWeatherWind();
  }
  if (weather.type === 'thunder') {
    weather.lightningT -= dt;
    if (weather.lightningT <= 0) {
      weather.lightningT = 5 + rnd() * 11;
      if (!isDungeonUnderground()) {
        weather.flashT = 0.34;
        weather.boltId++;
      }
      if (typeof playWeatherThunder === 'function') playWeatherThunder(isDungeonUnderground());
    }
  }
  tickWeatherFx(dt);
  if (typeof tickWaveMapFx === 'function') tickWaveMapFx(dt);
}
/** Effects and floating words run out. */
function tickFx(dt) {
  for (const f of fx) {
    f.t -= dt;
    if (f.kind === 'foefall') fallDead(f, dt);
    if (f.kind === 'smoke' || f.kind === 'dark_smoke' || f.kind === 'blaze') {
      f.x += (f.vx || 0) * dt;
      f.y += (f.vy || 0) * dt;
      f.z = (f.z || 0) + (f.vz || 0) * dt;
      f.vx = (f.vx || 0) * Math.pow(0.2, dt);
      f.vy = (f.vy || 0) * Math.pow(0.2, dt);
    } else if (f.kind === 'splash') {
      f.x += (f.vx || 0) * dt;
      f.y += (f.vy || 0) * dt;
      f.vz = (f.vz || 0) - 140 * dt;
      f.z = Math.max(0, (f.z || 0) + f.vz * dt);
    } else if (FX_NEW.has(f.kind)) fxStep(f, dt);
  }
  keepIf(fx, f => f.t > 0);
  for (const t of texts) {
    t.t -= dt;
    t.z += dt * 0.8;
  }
  keepIf(texts, t => t.t > 0);
  // a burning horde makes thousands of damage numbers: drop the oldest numbers past the cap, never words
  let over = texts.length - TEXTS_MAX;
  if (over > 0) keepIf(texts, t => over <= 0 || !t.num || !over--);
}
function update(dt) {
  audioFrame(dt);
  tickLastFalls(dt);
  if (state !== 'play' || settingsOpen() || editOn) return;
  syncDeckMask();
  if (typeof cutsceneTick === 'function' && cutscene) {
    cutsceneTrySkip(dt);
    if (typeof cutsceneAmbientTick === 'function') cutsceneAmbientTick(dt);
    if (cutsceneTick(dt)) return;
  }
  if (dialogue) return; // dialogue and story prompts freeze time
  if (treeOpen()) return; // so does the skill tree
  time += dt;
  syncAirships();
  if (typeof tickRangerWorld === 'function') tickRangerWorld(dt);
  if (typeof MP !== 'undefined' && MP.role === 'guest' && MP.running) {
    if (typeof mpBindGuestCtrl === 'function') mpBindGuestCtrl();
    const w = screenToWorld(mouse.sx, mouse.sy);
    mouse.x = w.x;
    mouse.y = w.y;
    const cw = cursorWorld(mouse.sx, mouse.sy);
    mouse.wx = cw.x;
    mouse.wy = cw.y;
    mouse.wz = cw.z;
    guestNetSendInput(dt);
    guestInterpTick(dt);
    if (typeof mpGuestAnimTick === 'function') mpGuestAnimTick(dt);
    updateAimView(dt);
    tickFx(dt);
    bannerT -= dt;
    if (wavesMode()) waveSkipHoldTick(dt);
    return;
  }
  if (typeof MP !== 'undefined' && MP.role === 'host' && MP.running) {
    if (typeof mpBindHostCtrl === 'function') mpBindHostCtrl();
    hostNetTick(dt);
  }
  bannerT -= dt;
  updateAimView(dt);
  const w = screenToWorld(mouse.sx, mouse.sy);
  mouse.x = w.x;
  mouse.y = w.y;
  const cw = cursorWorld(mouse.sx, mouse.sy);
  mouse.wx = cw.x;
  mouse.wy = cw.y;
  mouse.wz = cw.z;
  if (aiming && mouse.l && SP[curSpell()].manaPerTile && ctrl.c.spells) layFire(ctrl, dt);
  tickIslandSalvage(dt);
  tickCommand(dt);
  tickOrders();
  updateWeatherAndTime(dt);
  updateBook();
  if (!spectating()) {
    tickBuildEffort(ctrl, dt);
    tickOverdrive(ctrl);
  }
  if (healDown !== null && !healRad && keys[KB.healing] && time - healDown > 0.25 && HEALS.length)
    healRad = { cx: clamp(mouse.sx, 120, VW - 120), cy: clamp(mouse.sy, 120, VH - 120), hover: -1 };
  updateBurst();
  updateTraps(dt);
  const W = wavesMode();
  updateFlow(dt);
  if (W && !visDirty && !partyVisChanged()) {
    // waves: fog only moves with the party or when forts/fires change
  } else {
    computeVis();
    visDirty = 0;
    if (W) snapshotPartyVis();
  }
  if (attractBusy) {
    // the main menu's fight sends its own zombies
  } else if (W) {
    updateWaves(dt);
    tickWaveKit(dt);
  } else growSaplings(s => time >= s.at);
  for (const m of party.slice()) updateMember(m, dt);
  updateStealthNoise(dt);
  if (state !== 'play') return;
  updateDowned(dt);
  if (state !== 'play') return;
  tickIntensity(dt);
  tickQuips();
  updateTreePopup();
  tickMarks(dt);
  // Simulation LOD: zombies far from every party member (off screen even at 1440p) think and move every 2nd frame,
  // and very far ones every 4th, with the skipped time added on, so they cover the same ground at the same pace.
  // Each zombie keeps its own phase, so the work is spread evenly across frames.
  simFrame++;
  tickTickets();
  for (const e of ents) {
    if (e.zombie) {
      const step = zombieLodStep(e);
      if (step > 1) {
        if (e.lodPh === undefined) e.lodPh = lodSeed++ & 3;
        e.lodDt = (e.lodDt || 0) + dt;
        if ((simFrame + e.lodPh) % step) continue;
        const ldt = Math.min(e.lodDt, 0.2);
        e.lodDt = 0;
        updateEnemy(e, ldt);
        continue;
      }
      if (e.lodDt) {
        // just came close: catch up the time it skipped
        const ldt = Math.min(e.lodDt + dt, 0.2);
        e.lodDt = 0;
        updateEnemy(e, ldt);
        continue;
      }
    }
    updateEnemy(e, dt);
  }
  if (forts.length) updateSpikes(dt);
  for (const f of forts) if (f.built && f.kind === 'ballista') updateBallista(f, dt);
  updateFieldForts(dt);
  tickBarriers(dt);
  tickAngels(dt);
  // separation through a spatial hash (one bucket per tile), so crowds of thousands stay cheap
  allBuf.length = 0;
  for (const m of party) allBuf.push(m);
  for (const e of ents) allBuf.push(e);
  const all = allBuf,
    N = all.length;
  if (!hashNext || hashNext.length < N || pushX.length < N) {
    hashNext = new Int32Array(N * 2);
    pushX = new Float32Array(N * 2);
    pushY = new Float32Array(N * 2);
  }
  pushX.fill(0, 0, N);
  pushY.fill(0, 0, N);
  hashHead.fill(-1);
  for (let i = 0; i < N; i++) {
    const o = all[i],
      tx = Math.floor(o.x),
      ty = Math.floor(o.y);
    if (tx < 0 || ty < 0 || tx >= MW || ty >= MH) {
      hashNext[i] = -1;
      continue;
    }
    const c = ty * MW + tx;
    hashNext[i] = hashHead[c];
    hashHead[c] = i;
  }
  for (let i = 0; i < N; i++) {
    const A = all[i];
    if (A.hp <= 0 || !sepBodyActive(A)) continue;
    const tx = Math.floor(A.x),
      ty = Math.floor(A.y),
      rad = sepNeighborRad(A);
    for (let yy = ty - rad; yy <= ty + rad; yy++)
      for (let xx = tx - rad; xx <= tx + rad; xx++) {
        if (xx < 0 || yy < 0 || xx >= MW || yy >= MH) continue;
        for (let j = hashHead[yy * MW + xx]; j >= 0; j = hashNext[j]) {
          if (j <= i) continue;
          const B = all[j];
          if (B.hp <= 0 || !sepPairOk(A, B)) continue;
          const dx = B.x - A.x,
            dy = B.y - A.y,
            m = A.r + B.r;
          if (dx > m || dx < -m || dy > m || dy < -m) continue;
          const d = Math.hypot(dx, dy);
          if (d > 0 && d < m) {
            const p = (m - d) / 2;
            pushX[i] -= (dx / d) * p;
            pushY[i] -= (dy / d) * p;
            pushX[j] += (dx / d) * p;
            pushY[j] += (dy / d) * p;
          }
        }
      }
  }
  // apply each body's summed push with one moveBody (one collision pass per body instead of one per overlap)
  for (let i = 0; i < N; i++) {
    if (pushX[i] || pushY[i]) moveBody(all[i], pushX[i], pushY[i]);
  }
  keepIf(ents, e => e.hp > 0);
  projDebugTick(dt);
  projLoop: for (const p of projs) {
    if (!p.id) p.id = ++nextProjId;
    // Frame-start position (3D) for tracers, kept across all sub-steps of this frame.
    p.px = p.x;
    p.py = p.y;
    p.pz = p.z;
    const speed2d = Math.hypot(p.vx, p.vy);
    // Curved 3D arcs subdivide to follow the parabola; straight shots use one exact continuous sweep.
    const nSub = p.aim3d && p.arc > 0.05 ? Math.max(1, Math.ceil((speed2d * dt) / 0.5)) : 1;
    const sdt = dt / nSub;
    const recordStop = (reason, x, y, z) => {
      if (typeof mpRecordProjStop === 'function') mpRecordProjStop(p, reason, x, y, z);
    };
    for (let sub = 0; sub < nSub && p.life > 0; sub++) {
      let x0 = p.x,
        y0 = p.y;
      const z0 = p.z != null ? p.z : (p.src && p.src.z) || 0;
      const stepDist = speed2d * sdt;
      let x1 = x0 + p.vx * sdt,
        y1 = y0 + p.vy * sdt;
      const nextTraveled = (p.traveled || 0) + stepDist;
      const z1 = p.aim3d ? aim3DHeight(p, nextTraveled) : z0;

      if (sub === 0) fxTrail(p);
      if (p.kind === 'water' && rnd() < sdt * 10) addPuddle(x0 + (x1 - x0) * 0.5, y0 + (y1 - y0) * 0.5, 0.45, 10);
      if (p.kind === 'fire' && rnd() < sdt * 18) emitFireFx(x0 + (x1 - x0) * 0.5, y0 + (y1 - y0) * 0.5, 1);
      if (p.kind === 'fire' && typeof ignitePowderAt === 'function')
        ignitePowderAt(x0 + (x1 - x0) * 0.5, y0 + (y1 - y0) * 0.5, p.src);

      let wallHit = sweepProjectileWorld(x0, y0, z0, x1, y1, z1, p);
      if (wallHit && wallHit.slipped) {
        p._slips = (p._slips || 0) + 1;
        const slipInfo = wallHit;
        x0 += slipInfo.shiftX;
        y0 += slipInfo.shiftY;
        x1 += slipInfo.shiftX;
        y1 += slipInfo.shiftY;
        p.x = x0;
        p.y = y0;
        projDebugRecord(p, x0 - slipInfo.shiftX, y0 - slipInfo.shiftY, z0, x0, y0, z0, { slip: slipInfo });
        wallHit = sweepProjectileWorld(x0, y0, z0, x1, y1, z1, p);
      }
      const tLimit = wallHit ? wallHit.t : 1;

      if (p.kind === 'water' && fireTiles.size) {
        const steps = Math.max(1, Math.ceil((stepDist * tLimit) / 0.35));
        for (let k = 0; k <= steps; k++) {
          const tf = (tLimit * k) / steps;
          const fx0 = x0 + (x1 - x0) * tf,
            fy0 = y0 + (y1 - y0) * tf;
          if (fireTiles.has(Math.floor(fy0) * MW + Math.floor(fx0))) {
            p.x = fx0;
            p.y = fy0;
            p.z = z0 + (z1 - z0) * tf;
            p.life = 0;
            projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: 'fire' });
            recordStop('fire', p.x, p.y, p.z);
            explode(p);
            continue projLoop;
          }
        }
      }

      // Swept enemy hit check clipped to [0, tLimit] so shots never hit enemies behind a wall.
      const hitR = projectileEnemyRadius(p);
      const foes = p.team === 'party' ? ents : party;
      const hitList = [];
      const minX = Math.min(x0, x0 + (x1 - x0) * tLimit) - hitR;
      const maxX = Math.max(x0, x0 + (x1 - x0) * tLimit) + hitR;
      const minY = Math.min(y0, y0 + (y1 - y0) * tLimit) - hitR;
      const maxY = Math.max(y0, y0 + (y1 - y0) * tLimit) + hitR;
      for (const t of foes) {
        if (t.hp <= 0 || (p.hits && p.hits.has(t))) continue;
        const rad = (t.r || 0.3) + hitR;
        if (t.x < minX - rad || t.x > maxX + rad || t.y < minY - rad || t.y > maxY + rad) continue;
        const tHit = sweepSegEnemy(x0, y0, x1, y1, t.x, t.y, rad);
        if (tHit == null || tHit > tLimit) continue;
        const ix = x0 + (x1 - x0) * tHit,
          iy = y0 + (y1 - y0) * tHit,
          zAt = z0 + (z1 - z0) * tHit;
        if (!projectileHitsHeight({ aim3d: p.aim3d, z: zAt }, t)) continue;
        // Strict no-shoot-through-wall guard between impact point and target chest
        const losZ = Math.max(zAt, (t.z || 0) + 0.25);
        if (sweepProjectileWorld(ix, iy, losZ, t.x, t.y, (t.z || 0) + 0.5, p, { worldR: 0, noSlip: true })) continue;
        hitList.push({ t, tHit, ix, iy, zAt });
      }
      if (hitList.length > 1) hitList.sort((a, b) => a.tHit - b.tHit);

      for (const h of hitList) {
        const t = h.t;
        p.x = h.ix;
        p.y = h.iy;
        p.z = h.zAt;
        if (p.team === 'party' && p.src && p.src.team === 'party') {
          t.lastBy = p.src; // kill credit (mana per kill)
          // Ranger level 5 Quick Nock: an arrow hit readies an instant full-draw shot.
          if (p.kind === 'arrow' && !p.heavy && spikeIs(p.src, 'ranger')) p.src.quickNockT = SPK().quickNockTime || 1.5;
        }
        if (p.kind === 'ballista' && p.src.by) t.lastBy = p.src.by; // a ballista kills for whoever built it
        if (p.team === 'enemy' && t.blocking && t.sta > 0) {
          const refl = typeof knightReflectProjectile === 'function' ? knightReflectProjectile(t, p) : null;
          if (refl) {
            t.sta -= p.dmg * gap(attackerOf(p), t) * SW.blockCostPerDamage * 0.5;
            t.staT = 0.7;
            if (typeof waveShareOnBlock === 'function') waveShareOnBlock(t, p.dmg);
            say(t, 'Parry!', '#7fe3ff', 0.5);
            guardCaught(t, t.blockDir, SW.guard.parryHold);
            projs.push(refl);
            p.life = 0;
            projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: 'parry' });
            recordStop('parry', p.x, p.y, p.z);
            continue projLoop;
          }
          t.sta -= p.dmg * gap(attackerOf(p), t) * SW.blockCostPerDamage;
          t.staT = 0.7;
          if (typeof waveShareOnBlock === 'function') waveShareOnBlock(t, p.dmg);
          say(t, 'Block', '#9fb0c8', 0.5);
          guardCaught(t, t.blockDir);
          p.life = 0;
          projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: 'block' });
          recordStop('block', p.x, p.y, p.z);
          continue projLoop;
        }
        if (p.aoe) {
          if (p.killPierce > 0 && ballPasses(p, t)) continue;
          explode(p);
          p.life = 0;
          projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: 'enemy' });
          recordStop('enemy', p.x, p.y, p.z);
          continue projLoop;
        }
        if (p.form) {
          // data-driven spell bolt (js/20-spells.js)
          spellHit(t, p.s || SP[p.spell], p.kind, { x: p.x - p.vx, y: p.y - p.vy, src: p.src }, p.dmg);
          p.hits.add(t); // the others of a split cast pass this one by
          boltLands(p);
          if (p.kind === 'fire' && p.burn && !p.side) igniteTile(Math.floor(t.x), Math.floor(t.y), false, p.src);
          if (p.pierce > 0) {
            p.pierce--;
            if (p.falloff) p.dmg *= p.falloff;
            continue;
          }
          p.life = 0;
          projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: 'enemy' });
          recordStop('enemy', p.x, p.y, p.z);
          continue projLoop;
        }
        const opening = openingShot(p, t);
        const dealt = p.dmg * (opening ? 1 + ML.openingShot : 1);
        damage(
          t,
          dealt,
          { x: p.x - p.vx, y: p.y - p.vy, vx: p.vx, vy: p.vy, src: p.kind === 'ballista' ? p.src.by : p.src },
          {
            col: ELCOL[p.kind] || '#fff',
            kb: p.kind === 'air' ? SP.air.knockback : p.heavy ? 6 : 1.5,
            heavy: p.heavy,
            proj: p.kind,
            die: p.die,
            spell: p.spell,
            exposeBack: p.kind === 'air' && t.type === 'zombie_armored',
            fortShot: !!p.fortShot,
          }
        );
        if (typeof rangerOnProjectileHit === 'function') rangerOnProjectileHit(p, t, dealt);
        if (typeof rangerHeartseekerOnHit === 'function') rangerHeartseekerOnHit(p, t);
        if (p.runes && p.runes.explode) runeBlast(p, t.x, t.y);
        if (p.kind === 'bullet' || p.kind === 'arrow')
          fxHitSparks(t.x, t.y, 22, Math.atan2(p.vy, p.vx), p.kind === 'bullet' ? 16 : 6, t.z || 0);
        if (p.look >= 2) powerImpact(p);
        if (p.kind === 'fire') {
          t.burn = p.burn ?? 3;
          igniteTile(Math.floor(t.x), Math.floor(t.y), false, p.src);
        }
        if (p.kind === 'water') t.slowT = SP.water.slowTime;
        if (p.kind === 'void') t.slowT = Math.max(t.slowT || 0, DM.slowSeconds);
        if (p.kind === 'earth') {
          t.stunT = SP.earth.stun;
          if (t.team === 'enemy') {
            t.st = 'stun';
            t.t = SP.earth.stun;
          }
        }
        if (p.pierce > 0) {
          p.pierce--;
          p.hits.add(t);
          continue;
        }
        p.life = 0;
        projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: 'enemy' });
        recordStop('enemy', p.x, p.y, p.z);
        continue projLoop;
      }

      if (wallHit) {
        p.x = wallHit.x;
        p.y = wallHit.y;
        p.z = wallHit.z;
        p.life = 0;
        projDebugRecord(p, x0, y0, z0, p.x, p.y, p.z, { stop: wallHit.kind });
        recordStop(wallHit.kind, p.x, p.y, p.z);
        if (wallHit.kind === 'fort' && wallHit.fort) {
          if (p.team === 'enemy') fortHit(wallHit.fort, p.dmg * 0.5, p.src);
          if (p.spell === 'fire_bolt') boltLands(p);
          continue projLoop;
        }
        if (p.kind === 'fire' && !p.aoe) igniteTile(wallHit.tx, wallHit.ty, false, p.src);
        boltLands(p);
        if (p.aoe) {
          p.x += (wallHit.nx || 0) * 0.06;
          p.y += (wallHit.ny || 0) * 0.06;
          explode(p);
          continue projLoop;
        }
        if (p.kind === 'earth')
          fx.push({
            kind: 'puff',
            x: p.x + (wallHit.nx || 0) * 0.06,
            y: p.y + (wallHit.ny || 0) * 0.06,
            t: 0.3,
            c: ELCOL.earth,
          });
        continue projLoop;
      }

      p.x = x1;
      p.y = y1;
      p.z = z1;
      if (p.aim3d) p.traveled = nextTraveled;
      p.life -= sdt;
      projDebugRecord(p, x0, y0, z0, x1, y1, z1, p.life <= 0 ? { stop: 'expire' } : null);
      if (p.life <= 0) recordStop('expire', p.x, p.y, p.z);
    }
  }
  for (const p of projs) if (p.life <= 0 && p.aoe) explode(p);
  for (const p of projs) if (p.life <= 0 && p.kind === 'ice') iceLands(p);
  for (const p of projs) if (p.life <= 0 && p.runes) runeBallEnds(p);
  keepIf(projs, p => p.life > 0);
  updateZones(dt);
  updateSpellWorld(dt);
  updateHeld(dt);
  updateFireTiles(dt);
  if (puddles && puddles.length) {
    for (const pd of puddles) pd.t -= dt;
    fadingMotes(dt);
    keepIf(puddles, pd => pd.t > 0);
  }
  tickFx(dt);
  // exits
  if (openProp && Math.hypot(openProp.x + 0.5 - ctrl.x, openProp.y + 0.5 - ctrl.y) > 2.2) closeInv();
  updateVoid(dt);
  if (story) updateStory(dt);
  else updateDelve(dt);
  if (state !== 'play') return;
  updateLoot(dt);
  const tt = tileAt(Math.floor(ctrl.x), Math.floor(ctrl.y));
  if (!W && !story && (tt === 4 || tt === 5)) takeStairs();
}
