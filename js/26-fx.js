// Layered spell, blackpowder and spark effects. Everything here is visual only, so it uses Math.random and never the
// seeded rnd() (replays must stay identical). Heights (z, vz, grav) are in screen pixels above the effect's floor.
const FX_MAX = 900;
const FX_INK = '#241512';
const FX_NEW = new Set([
  'spark_streak',
  'bp_smoke',
  'ink_smoke',
  'flame_shard',
  'glint',
  'blast_cone',
  'mote',
  'pillar',
  'cyclone',
  'chunk',
  'stone_spire',
  'bolt',
  'halo',
  'scorch',
  'earth_crack',
  'seal',
  'concussion_ring',
  'ring2',
  'beam_back',
  'delayed_crackle',
  'wisp',
  'pw_glow',
  'pw_smoke',
  'pw_fire',
  'pw_wave',
  'pw_crack',
  'pw_streak',
  'pw_ring',
  'pw_mist',
  'pw_spike',
  'pw_beam',
]);
const fxAdd = f => {
  if (fx.length < FX_MAX) fx.push(f);
};
const fxRand = (a, b) => a + Math.random() * (b - a);

function fxSpark(x, y, z, a, speed, vz, o = {}) {
  const dur = o.dur || fxRand(0.45, 0.95);
  fxAdd({
    kind: 'spark_streak',
    x,
    y,
    z,
    gz: o.gz,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    vz,
    drag: o.drag ?? 1.5,
    grav: o.grav ?? 330,
    bounce: o.bounce ?? 0.5,
    bounces: o.bounces ?? 2,
    len: o.len ?? 1,
    sz: o.sz ?? fxRand(2, 3.6),
    t: dur,
    dur,
  });
}
function fxSmoke(x, y, z, a, speed, vz, o = {}) {
  const dur = o.dur || fxRand(1.1, 2);
  fxAdd({
    kind: 'bp_smoke',
    x,
    y,
    z,
    gz: o.gz,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    vz,
    drag: o.drag ?? 4,
    sz: o.sz ?? fxRand(8, 15),
    grow: o.grow ?? 2.5,
    rot: Math.random() * 6.28,
    vrot: fxRand(-2.2, 2.2),
    c: o.c || '#1f1c1a',
    alpha: o.alpha ?? 0.9,
    t: dur,
    dur,
  });
}
function fxGlint(x, y, z, sz, c, gz, dur = 0.12) {
  fxAdd({ kind: 'glint', x, y, z, gz, sz, c, t: dur, dur });
}
function fxRing(x, y, r0, r1, w, c, dur, gz) {
  fxAdd({ kind: 'ring2', x, y, gz, r0, r1, w, c, t: dur, dur });
}
function fxHitSparks(x, y, z, a, n, gz) {
  fxGlint(x, y, z, 14, '#fffdf0', gz, 0.1);
  for (let i = 0; i < n; i++)
    fxSpark(x, y, z, a + fxRand(-1.3, 1.3), fxRand(2, 6), fxRand(40, 140), { gz, bounces: 1, dur: fxRand(0.3, 0.6) });
}

// the barrel's muzzle and lockplate in world space (z in pixels), from the same pose the musket is drawn in
function musketPoints(m) {
  const w = weapon(m),
    pose = musketPose(m);
  const rig = weaponRigidPose(m, { shape: 'musket', len: w.reach }, pose, m.face, pose.handZ);
  const f = rig.L * rig.modelScale * 0.18;
  return {
    muzzle: { x: rig.tip.x, y: rig.tip.y, z: rig.tip.z * WU_Z },
    lock: {
      x: rig.hand.x + rig.fwd.x * f,
      y: rig.hand.y + rig.fwd.y * f,
      z: (rig.hand.z + rig.fwd.z * f) * WU_Z + 3,
    },
  };
}
const SOOT = ['#0a0908', '#141210', '#1f1c1a', '#2c2825', '#3b3530', '#4d4640'];

/** Chunky blaze + dark_smoke like the flamethrower; scorch only on the ground (no rings or cracks). */
function gunpowderStreamBurst(x, y, n, speedLo, speedHi) {
  const smokeCols = ['#1c1917', '#2b2623', '#3b3530'],
    blazeCols = ['#e14b4b', '#ff8a3d', '#f3c76a'];
  for (let i = 0; i < n; i++) {
    const a = fxRand(0, 6.28),
      sp = fxRand(speedLo, speedHi);
    const bdur = fxRand(0.26, 0.54);
    fxAdd({
      kind: 'blaze',
      x: x + fxRand(-0.45, 0.45),
      y: y + fxRand(-0.45, 0.45),
      z: fxRand(3, 12),
      vx: Math.cos(a) * sp * 0.55,
      vy: Math.sin(a) * sp * 0.55,
      vz: fxRand(30, 56),
      size: fxRand(8, 17),
      c: blazeCols[i % blazeCols.length],
      t: bdur,
      dur: bdur,
    });
    const sdur = fxRand(0.85, 2.2);
    fxAdd({
      kind: 'dark_smoke',
      x: x + fxRand(-0.5, 0.5),
      y: y + fxRand(-0.5, 0.5),
      z: fxRand(10, 26),
      vx: Math.cos(a) * sp * 0.32,
      vy: Math.sin(a) * sp * 0.32,
      vz: fxRand(22, 44),
      size: fxRand(11, 22),
      c: smokeCols[i % smokeCols.length],
      t: sdur,
      dur: sdur,
    });
  }
}

function gunpowderBlastFx(x, y, z, radius) {
  const gz = z != null ? z : surfaceZAt(x, y);
  const R = clamp(radius, 1.2, 3.4);
  fireFlash(x, y, R * 4.2, 0.45);
  gunpowderStreamBurst(x, y, 40, 1.8, 7.2);
  fxGlint(x, y, gz, 10 * R, '#fffdf0', gz, 0.08);
  fxAdd({ kind: 'scorch', x, y, r: R * 0.95, seed: Math.random() * 90, plain: true, t: 3.6, dur: 3.6 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.28 + fxRand(-0.15, 0.15),
      spd = fxRand(3.2, 8.5);
    fxAdd({
      kind: 'chunk',
      x,
      y,
      z: 18,
      gz,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: fxRand(55, 145),
      grav: 320,
      drag: 1.2,
      sz: fxRand(4, 7),
      rot: a,
      vrot: fxRand(-8, 8),
      t: fxRand(0.85, 1.5),
      dur: fxRand(0.85, 1.5),
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = fxRand(0, 6.28),
      spd = fxRand(3.5, 9);
    fxAdd({
      kind: 'mote',
      x,
      y,
      gz,
      z: 24,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: fxRand(35, 110),
      grav: 280,
      drag: 1.8,
      sz: fxRand(3, 5),
      c: '#4a4f58',
      t: fxRand(0.65, 1.1),
      dur: fxRand(0.65, 1.1),
    });
  }
  for (let i = 0; i < 44; i++) {
    const fountain = i % 2 === 0;
    fxSpark(
      x,
      y,
      14,
      Math.random() * 6.28,
      fountain ? fxRand(1.6, 5.8) : fxRand(3.5, 10),
      fountain ? fxRand(130, 290) : fxRand(32, 88),
      {
        gz,
        drag: fountain ? 1 : 2,
        bounce: fxRand(0.5, 0.66),
        bounces: fountain ? 2 : 1,
        dur: fxRand(0.55, 1.25),
        len: fountain ? 1 : 1.35,
      }
    );
  }
}

// A musket shot: pan sparks and priming smoke at the lock, a muzzle blast, a torrent of sparks and a plume of black soot.
function musketBlastFx(m, a, muzzle, lock) {
  const gz = m.z || 0,
    ux = Math.cos(a),
    uy = Math.sin(a),
    px = -uy,
    py = ux;
  fxGlint(lock.x, lock.y, lock.z, 15, '#ffe07a', gz);
  for (let i = 0; i < 20; i++)
    fxSpark(lock.x, lock.y, lock.z, a + fxRand(-1.3, 1.3), fxRand(1.2, 4.6), fxRand(60, 170), {
      gz,
      bounces: 1,
      dur: fxRand(0.3, 0.65),
      sz: fxRand(1.8, 3),
    });
  for (let i = 0; i < 5; i++)
    fxSmoke(lock.x, lock.y, lock.z, a + Math.PI / 2, fxRand(0.2, 0.7), fxRand(30, 55), {
      gz,
      sz: fxRand(5, 9),
      grow: 2,
      drag: 2.8,
      alpha: 0.8,
      dur: fxRand(0.7, 1.1),
    });
  fxAdd({ kind: 'blast_cone', x: muzzle.x, y: muzzle.y, z: muzzle.z, gz, ang: a, t: 0.14, dur: 0.14 });
  fxAdd({
    kind: 'concussion_ring',
    x: muzzle.x + ux * 0.3,
    y: muzzle.y + uy * 0.3,
    gz,
    r0: 0.16,
    r1: 1.25,
    t: 0.3,
    dur: 0.3,
  });
  for (let i = 0; i < 70; i++) {
    const core = i < 42;
    fxSpark(
      muzzle.x + ux * Math.random() * 0.18,
      muzzle.y + uy * Math.random() * 0.18,
      muzzle.z + fxRand(-3, 3),
      a + fxRand(-1, 1) * (core ? 0.26 : 0.67),
      core ? fxRand(5.5, 15) : fxRand(2.4, 8.2),
      (core ? 18 : 50) + fxRand(0, 110),
      {
        gz,
        drag: core ? 1.8 : 1.3,
        bounce: fxRand(0.48, 0.66),
        bounces: 2 + (i % 2),
        dur: fxRand(0.5, 1.15),
        sz: fxRand(2, 4),
        len: core ? 1.35 : 0.95,
      }
    );
  }
  for (let k = 0; k < 10; k++) {
    const d = fxRand(0.4, 2.2),
      b = a + fxRand(-0.33, 0.33);
    fxAdd({
      kind: 'delayed_crackle',
      x: muzzle.x + Math.cos(b) * d,
      y: muzzle.y + Math.sin(b) * d,
      z: muzzle.z + fxRand(0, 15),
      gz,
      delay: fxRand(0.07, 0.35),
      ang: b,
      t: 3,
      dur: 3,
    });
  }
  for (let i = 0; i < 30; i++) {
    const spread = fxRand(-0.5, 0.5) * (0.26 + (i / 30) * 0.7);
    const spd = fxRand(4.8, 11.3) * (1 - Math.abs(spread) * 0.4);
    const col =
      SOOT[Math.min(SOOT.length - 1, Math.floor((Math.abs(spread) * 1.4 + Math.random() * 0.55) * SOOT.length))];
    fxSmoke(
      muzzle.x + ux * fxRand(0.06, 0.28),
      muzzle.y + uy * fxRand(0.06, 0.28),
      muzzle.z,
      a + spread,
      spd,
      fxRand(11, 37),
      {
        gz,
        drag: fxRand(4, 5),
        sz: fxRand(8.5, 16.5),
        grow: fxRand(2.45, 3.3),
        c: col,
        alpha: 0.93,
        dur: fxRand(1.35, 2.35),
      }
    );
  }
  for (const side of [-1, 1])
    for (let k = 0; k < 5; k++) {
      const lat = fxRand(1.3, 2.8),
        fwd = fxRand(1.2, 3);
      fxAdd({
        kind: 'bp_smoke',
        x: muzzle.x + ux * 0.08,
        y: muzzle.y + uy * 0.08,
        z: muzzle.z,
        gz,
        vx: ux * fwd + px * side * lat,
        vy: uy * fwd + py * side * lat,
        vz: fxRand(14, 34),
        drag: 3.7,
        sz: fxRand(9, 14),
        grow: 2.5,
        rot: Math.random() * 6.28,
        vrot: side * 2.3,
        c: SOOT[k % 4],
        alpha: 0.9,
        t: fxRand(1.15, 1.9),
        dur: 1.9,
      });
    }
  const look = powerLook(m);
  if (look >= 2) powerShot(m, a, look, muzzle);
  // the hot barrel keeps curling a little smoke for a moment
  fxAdd({ kind: 'wisp', x: m.x, y: m.y, src: m, gap: 0.1, t: 1.35, dur: 1.35 });
}

// ---------- elements ----------
/** Light and sparks at the caster's hands. `plain` is for the simplest spells: a few sparks and no ring. */
function fxCast(m, el, a, plain = false) {
  const ox = m.x + Math.cos(a) * 0.5,
    oy = m.y + Math.sin(a) * 0.5,
    gz = m.z || 0;
  if (!plain) fxRing(m.x, m.y, 0.25, 0.95, 2.4, ELCOL[el] || '#e9e4d4', 0.45, gz);
  fxGlint(ox, oy, 26, 16, '#fffdf0', gz, 0.14);
  if (el === 'fire')
    for (let i = 0; i < (plain ? 5 : 24); i++)
      fxSpark(ox, oy, 26, a + fxRand(-0.9, 0.9), fxRand(2, 6.6), fxRand(60, 170), { gz, dur: fxRand(0.45, 0.85) });
  else if (el === 'clerical')
    fxAdd({ kind: 'halo', x: m.x, y: m.y, gz, z: 40, vz: 55, r: 0.34, c: '#fff6c0', t: 0.7, dur: 0.7 });
  const col = el === 'water' ? '#8fd6f5' : el === 'air' ? '#ffffff' : el === 'earth' ? '#d9ab6c' : '#fff6c0';
  if (el !== 'fire')
    for (let i = 0; i < 8; i++)
      fxAdd({
        kind: 'mote',
        x: ox,
        y: oy,
        gz,
        z: 26,
        vx: Math.cos(a + fxRand(-1.2, 1.2)) * fxRand(1, 3),
        vy: Math.sin(a + fxRand(-1.2, 1.2)) * fxRand(1, 3),
        vz: fxRand(20, 70),
        grav: el === 'water' ? 260 : 0,
        drag: 1.5,
        sz: fxRand(3.5, 5),
        c: col,
        cross: el === 'clerical',
        t: 0.55,
        dur: 0.55,
      });
}
/** Where a bolt ends on a body, a wall or the ground: at the higher power tiers js/64-power.js takes over. */
function boltLands(p) {
  // a top-tier Firebolt passing through: only the first enemy gets the big blast, the rest a small spark
  const spark = p.spell === 'fire_bolt' && p.look >= 3 && p.landed;
  p.landed = true;
  if (spark) fireboltBurst(p);
  else if (p.look >= 2) powerImpact(p);
  else if (p.spell === 'fire_bolt') fireboltBurst(p);
}
/** A tier 1 Firebolt bursting: a small splash of flame, kept well under the tier 2 blast. Only for show. */
function fireboltBurst(p) {
  // a touch back along its flight, so it shows on the near face of what it struck
  const x = p.x - p.vx * 0.015,
    y = p.y - p.vy * 0.015,
    gz = surfaceZAt(x, y),
    z = p.z != null ? Math.max(0, p.z - gz) : 18,
    back = Math.atan2(-p.vy, -p.vx);
  fireFlash(x, y, 4, 0.22);
  fxGlint(x, y, z, 30, '#fffdf0', gz, 0.14);
  fxRing(x, y, 0.15, 0.85, 3, '#ff8a3d', 0.3, gz);
  fxAdd({ kind: 'scorch', x, y, r: 0.4, seed: Math.random() * 90, t: 2, dur: 2 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28,
      d = fxRand(0.22, 0.42);
    fxAdd({ kind: 'flame_shard', x, y, gz, z, vx: Math.cos(a) * fxRand(0.6, 2), vy: Math.sin(a) * fxRand(0.6, 2), vz: fxRand(20, 100), drag: 2, sz: fxRand(8, 13), c: ['#fffdf0', '#ffe07a', '#ff8a3d', '#e14b4b'][i % 4], t: d, dur: d }); // prettier-ignore
  }
  for (let i = 0; i < 14; i++)
    fxSpark(x, y, z, back + fxRand(-1.6, 1.6), fxRand(1.5, 5), fxRand(30, 140), { gz, bounces: 1, dur: fxRand(0.3, 0.7) }); // prettier-ignore
  for (let i = 0; i < 4; i++)
    fxSmoke(x, y, z, i * 1.6, fxRand(0.3, 1), fxRand(25, 55), { gz, c: '#332c27', alpha: 0.5, sz: 7, dur: fxRand(0.5, 0.8) }); // prettier-ignore
}
// a spell in flight sheds a few particles of its element
function fxTrail(p) {
  if (p.runes) runeTrail(p);
  if (p.look >= 2) return powerTrail(p);
  const gz = p.z != null ? p.z : undefined,
    z = p.z != null ? 0 : 18;
  if (p.kind === 'fire' && Math.random() < 0.8)
    fxSpark(
      p.x + fxRand(-0.07, 0.07),
      p.y + fxRand(-0.07, 0.07),
      z,
      Math.random() * 6.28,
      fxRand(0.6, 1.8),
      fxRand(20, 90),
      { gz, bounces: 1, dur: fxRand(0.3, 0.55), sz: 2.2 }
    );
  else if (p.kind === 'water' && Math.random() < 0.3)
    fxAdd({
      kind: 'mote',
      x: p.x,
      y: p.y,
      gz,
      z,
      vx: 0,
      vy: 0,
      vz: 30,
      grav: 260,
      sz: 4,
      c: '#8fd6f5',
      t: 0.4,
      dur: 0.4,
    });
  else if (p.kind === 'air' && Math.random() < 0.3)
    fxAdd({
      kind: 'mote',
      x: p.x,
      y: p.y,
      gz,
      z,
      vx: fxRand(-0.4, 0.4),
      vy: fxRand(-0.4, 0.4),
      vz: 10,
      sz: 3.5,
      c: '#ffffff',
      t: 0.35,
      dur: 0.35,
    });
  else if (p.kind === 'earth' && Math.random() < 0.3)
    fxAdd({
      kind: 'chunk',
      x: p.x,
      y: p.y,
      gz,
      z,
      vx: fxRand(-0.5, 0.5),
      vy: fxRand(-0.5, 0.5),
      vz: 30,
      grav: 330,
      bounce: 0.4,
      bounces: 1,
      sz: 3.5,
      t: 0.5,
      dur: 0.5,
    });
}
function fxImpact(el, x, y, r, a = 0) {
  const R = clamp(r || 1, 0.6, 2.4),
    big = R >= 1.4;
  if (el === 'fire') {
    fxAdd({ kind: 'scorch', x, y, r: R * 0.95, seed: Math.random() * 90, t: 3.4, dur: 3.4 });
    fxGlint(x, y, 14, 30 * R, '#fffdf0', undefined, 0.18);
    fxRing(x, y, 0.2, R * 1.4, 3.4, '#fff6c0', 0.3);
    fxRing(x, y, 0.35, R * 1.15, 2.5, '#ff8a3d', 0.55);
    fxAdd({ kind: 'pillar', x, y, r: R * 0.7, h: 84 * R, cols: ['#e14b4b', '#ff8a3d', '#fffdf0'], t: 0.52, dur: 0.52 });
    const smoke = ['#151210', '#221d1a', '#332c27', '#453c36'],
      flame = ['#fffdf0', '#ffe07a', '#ff8a3d', '#e14b4b'];
    for (let i = 0; i < 10; i++) {
      const d = fxRand(0.85, 1.35);
      fxAdd({
        kind: 'ink_smoke',
        x,
        y,
        z: fxRand(10, 24),
        vx: Math.cos(i) * fxRand(0.8, 2.9),
        vy: Math.sin(i) * fxRand(0.8, 2.9),
        vz: fxRand(40, 85),
        drag: 2.4,
        sz: fxRand(10, 17),
        grow: 2.3,
        c: smoke[i % 4],
        t: d,
        dur: d,
      });
    }
    for (let i = 0; i < 10; i++) {
      const d = fxRand(0.3, 0.55);
      fxAdd({
        kind: 'flame_shard',
        x: x + fxRand(-0.35, 0.35),
        y: y + fxRand(-0.35, 0.35),
        z: 4,
        vx: Math.cos(i * 2.1) * fxRand(0.5, 2),
        vy: Math.sin(i * 2.1) * fxRand(0.5, 2),
        vz: fxRand(70, 150),
        drag: 1,
        sz: fxRand(12, 19),
        c: flame[i % 4],
        t: d,
        dur: d,
      });
    }
    for (let i = 0; i < (big ? 70 : 36); i++) {
      const fountain = i % 2 === 0;
      fxSpark(
        x,
        y,
        12,
        Math.random() * 6.28,
        fountain ? fxRand(1.8, 6.2) : fxRand(3.8, 10.6),
        fountain ? fxRand(140, 310) : fxRand(35, 90),
        {
          drag: fountain ? 1 : 2.1,
          bounce: fxRand(0.52, 0.68),
          bounces: 2 + (i % 2),
          dur: fxRand(0.65, 1.4),
          len: fountain ? 1.05 : 1.4,
        }
      );
    }
  } else if (el === 'water') {
    fxAdd({ kind: 'pillar', x, y, r: R * 0.6, h: 70 * R, cols: ['#3993cc', '#8fd6f5', '#d8f0ff'], t: 0.5, dur: 0.5 });
    const rc = ['#d8f0ff', '#7cc6ee', '#4ba8e1'];
    for (let k = 0; k < 3; k++) fxRing(x, y, 0.22 + k * 0.2, R * 1.3 - k * 0.2, 3 - k * 0.6, rc[k], 0.52 + k * 0.13);
    const wc = ['#d8f0ff', '#8fd6f5', '#4ba8e1', '#245f8f'];
    for (let i = 0; i < 22; i++) {
      const a2 = Math.random() * 6.28,
        d = fxRand(0.6, 1);
      fxAdd({
        kind: 'mote',
        x,
        y,
        z: 8,
        vx: Math.cos(a2) * fxRand(1.5, 4.9),
        vy: Math.sin(a2) * fxRand(1.5, 4.9),
        vz: fxRand(110, 210),
        grav: 360,
        ripple: i % 3 === 0,
        sz: 4.4,
        c: wc[i % 4],
        t: d,
        dur: d,
      });
    }
  } else if (el === 'air') {
    fxAdd({ kind: 'cyclone', x, y, r: R * 0.75, h: 76, t: 0.7, dur: 0.7 });
    fxRing(x, y, 0.2, R * 1.5, 3, '#ffffff', 0.32);
    for (let i = 0; i < 16; i++)
      fxAdd({
        kind: 'mote',
        x,
        y,
        cx: x,
        cy: y,
        a: (i / 16) * 6.28,
        r: 0.3 + (i % 4) * 0.3,
        vr: 1.3,
        va: 9,
        z: 4 + (i % 5) * 9,
        vz: 70,
        sz: 4.2,
        c: i % 2 ? '#ffffff' : '#7fe3ff',
        t: 0.62,
        dur: 0.62,
      });
    let n = 0;
    for (const e of ents) {
      if (n >= 3) break;
      if (e.hp <= 0 || Math.hypot(e.x - x, e.y - y) > 3.1) continue;
      n++;
      const pts = [];
      for (let s = 0; s <= 6; s++) {
        const k = s / 6;
        pts.push({
          x: x + (e.x - x) * k + (s % 6 ? fxRand(-0.2, 0.2) : 0),
          y: y + (e.y - y) * k + (s % 6 ? fxRand(-0.2, 0.2) : 0),
          z: 24 + Math.sin(k * 3.14) * 14,
        });
      }
      fxAdd({ kind: 'bolt', x, y, pts, t: 0.24, dur: 0.24 });
    }
  } else if (el === 'earth') {
    fxAdd({ kind: 'earth_crack', x, y, r: R * 1.1, seed: Math.random() * 50, t: 3.2, dur: 3.2 });
    fxRing(x, y, 0.2, R * 1.2, 3.4, '#d9ab6c', 0.36);
    fxAdd({ kind: 'stone_spire', x, y, w: 14, h: 68 * Math.min(R, 1.6), delay: 0, t: 1.45, dur: 1.45 });
    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * 6.28 + 0.25,
        d = (0.8 + (i % 2) * 0.25) * Math.min(R, 1.4);
      fxAdd({
        kind: 'stone_spire',
        x: x + Math.cos(b) * d,
        y: y + Math.sin(b) * d,
        w: 10,
        h: 43 + (i % 3) * 8,
        delay: 0.04 + i * 0.025,
        t: 1.4 + i * 0.025,
        dur: 1.35,
      });
    }
    for (let i = 0; i < 14; i++) {
      const a2 = Math.random() * 6.28;
      fxAdd({
        kind: 'chunk',
        x,
        y,
        z: 8,
        vx: Math.cos(a2) * fxRand(1.6, 4.7),
        vy: Math.sin(a2) * fxRand(1.6, 4.7),
        vz: fxRand(110, 210),
        grav: 400,
        bounce: 0.42,
        bounces: 2,
        sz: fxRand(4, 7),
        t: 1.1,
        dur: 1.1,
      });
    }
  } else if (el === 'clerical') {
    fxAdd({ kind: 'beam_back', x, y, r: R * 0.55, h: 190, t: 0.68, dur: 0.68 });
    fxAdd({ kind: 'seal', x, y, r: R * 1.25, t: 1.8, dur: 1.8 });
    fxRing(x, y, 0.2, R * 1.4, 3, '#fff6c0', 0.4);
    fxAdd({ kind: 'halo', x, y, z: 30, vz: 60, r: 0.3, c: '#fff6c0', t: 0.8, dur: 0.8 });
    for (let i = 0; i < 20; i++) {
      const b = (i / 20) * 6.28,
        d = fxRand(0.85, 1.4),
        rr = fxRand(0.3, R);
      fxAdd({
        kind: 'mote',
        x: x + Math.cos(b) * rr,
        y: y + Math.sin(b) * rr,
        z: fxRand(4, 20),
        vx: 0,
        vy: 0,
        vz: fxRand(70, 140),
        sz: 4.5 + (i % 3) * 1.5,
        c: i % 2 ? '#fff6c0' : '#7ee07e',
        cross: true,
        t: d,
        dur: d,
      });
    }
  }
}

// ---------- per frame ----------
function fxStep(f, dt) {
  if (f.kind === 'delayed_crackle') {
    f.delay -= dt;
    if (f.delay > 0) return;
    f.t = 0;
    fxGlint(f.x, f.y, f.z, 11, '#ffe07a', f.gz, 0.09);
    for (let s = 0; s < 4; s++)
      fxSpark(f.x, f.y, f.z, f.ang + fxRand(-1.4, 1.4), fxRand(1.5, 4.7), fxRand(35, 110), {
        gz: f.gz,
        bounces: 1,
        dur: 0.35,
        sz: 2.2,
      });
    return;
  }
  if (f.kind === 'wisp') {
    f.gap -= dt;
    if (f.gap > 0) return;
    f.gap = 0.09;
    if (!f.src || f.src.hp <= 0 || weapon(f.src).shape !== 'musket') {
      f.t = 0;
      return;
    }
    const p = musketPoints(f.src).muzzle;
    fxSmoke(p.x, p.y, p.z + 1, Math.random() * 6.28, fxRand(0, 0.25), fxRand(30, 45), {
      gz: f.src.z || 0,
      drag: 1.5,
      sz: 4,
      grow: 2.2,
      c: '#26221f',
      alpha: 0.55,
      dur: 0.8,
    });
    return;
  }
  if (f.cx !== undefined) {
    f.a += f.va * dt;
    f.r += f.vr * dt;
    f.x = f.cx + Math.cos(f.a) * f.r;
    f.y = f.cy + Math.sin(f.a) * f.r;
    f.z += f.vz * dt;
    return;
  }
  if (f.vx !== undefined) {
    if (f.drag) {
      const k = Math.exp(-f.drag * dt);
      f.vx *= k;
      f.vy *= k;
    }
    if (f.kind === 'bp_smoke') {
      f.vx += 0.44 * dt;
      f.vy -= 0.25 * dt;
      f.rot += (f.vrot || 0) * dt * 0.5;
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
  }
  if (f.vz !== undefined) {
    if (f.grav) f.vz -= f.grav * dt;
    f.z = (f.z || 0) + f.vz * dt;
    if (f.z < 0) {
      f.z = 0;
      if (f.bounces > 0 && Math.abs(f.vz) > 20) {
        f.bounces--;
        f.vz = Math.abs(f.vz) * f.bounce;
        f.vx = f.vx * 0.72 + fxRand(-0.5, 0.5);
        f.vy = f.vy * 0.72 + fxRand(-0.5, 0.5);
        if (f.kind === 'spark_streak' && Math.random() < 0.4) fxGlint(f.x, f.y, 2, 6, '#ffe07a', f.gz, 0.07);
      } else if (f.ripple) {
        f.ripple = false;
        fxRing(f.x, f.y, 0.08, 0.38, 1.4, '#8fd6f5', 0.26, f.gz);
        f.t = 0;
      } else {
        f.vz = 0;
        f.vx = (f.vx || 0) * 0.8;
        f.vy = (f.vy || 0) * 0.8;
      }
    }
  }
}

// ---------- drawing ----------
function fxFloorPt(f, x, y) {
  return toScreenZ(x, y, f.gz != null ? f.gz : surfaceZAt(f.x, f.y));
}
function fxRingPts(f, r) {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * 6.283;
    pts.push(fxFloorPt(f, f.x + Math.cos(a) * r, f.y + Math.sin(a) * r));
  }
  return pts;
}
// decals and the back veil of beams: drawn on the floor, under the characters
function fxDrawGround(f) {
  if (f.kind === 'pw_crack') return drawPowerCrack(f);
  const k = Math.max(0, f.t / f.dur),
    u = 1 - k;
  ctx.save();
  if (f.kind === 'ring2' || f.kind === 'concussion_ring') {
    const r = f.r0 + (f.r1 - f.r0) * (1 - Math.pow(1 - u, 2));
    ctx.globalAlpha = Math.max(0, k * 0.9);
    ctx.lineWidth = f.w || 2;
    poly(fxRingPts(f, r), null, f.c || '#ffe07a');
  } else if (f.kind === 'scorch') {
    const fade = Math.min(1, f.t);
    ctx.globalAlpha = 0.55 * fade;
    poly(fxRingPts(f, f.r * 0.85), '#141110');
    if (!f.plain) {
      ctx.globalAlpha = 0.8 * fade * Math.min(1, f.t / 2);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ff8a3d';
      for (let i = 0; i < 6; i++) {
        const a = f.seed + (i / 6) * 6.283;
        const p0 = fxFloorPt(f, f.x, f.y),
          p1 = fxFloorPt(f, f.x + Math.cos(a + 0.16) * f.r * 0.5, f.y + Math.sin(a + 0.16) * f.r * 0.5),
          p2 = fxFloorPt(f, f.x + Math.cos(a - 0.1) * f.r * 0.9, f.y + Math.sin(a - 0.1) * f.r * 0.9);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }
  } else if (f.kind === 'earth_crack') {
    ctx.globalAlpha = 0.85 * Math.min(1, f.t);
    for (let i = 0; i < 7; i++) {
      const a = f.seed + (i / 7) * 6.283;
      const p0 = fxFloorPt(f, f.x, f.y),
        p1 = fxFloorPt(f, f.x + Math.cos(a + 0.16) * f.r * 0.48, f.y + Math.sin(a + 0.16) * f.r * 0.48),
        p2 = fxFloorPt(f, f.x + Math.cos(a - 0.12) * f.r * 0.94, f.y + Math.sin(a - 0.12) * f.r * 0.94);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = FX_INK;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = '#c89656';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  } else if (f.kind === 'seal') {
    const fade = u < 0.12 ? u / 0.12 : Math.max(0, 1 - (u - 0.55) / 0.45);
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = fade * 0.85;
    poly(fxRingPts(f, f.r), 'rgba(126,224,126,0.12)', '#7ee07e');
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = fade * 0.9;
    for (const off of [0, Math.PI / 8]) {
      const pts = [];
      for (let i = 0; i < 4; i++) {
        const a = off + f.t * 0.9 + (i / 4) * 6.283;
        pts.push(fxFloorPt(f, f.x + Math.cos(a) * f.r * 0.72, f.y + Math.sin(a) * f.r * 0.72));
      }
      poly(pts, null, '#fff6c0');
    }
  } else if (f.kind === 'beam_back') {
    const s = fxFloorPt(f, f.x, f.y),
      w = f.r * HW * (1.15 - u * 0.55);
    ctx.globalAlpha = k * 0.28;
    ctx.fillStyle = '#7ee07e';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, w * 0.72, w * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = k * 0.42;
    poly(
      [
        { x: s.x - w * 0.62, y: s.y },
        { x: s.x - w * 0.38, y: s.y - f.h },
        { x: s.x + w * 0.38, y: s.y - f.h },
        { x: s.x + w * 0.62, y: s.y },
      ],
      '#7ee07e'
    );
    ctx.globalAlpha = k * 0.68;
    poly(
      [
        { x: s.x - w * 0.28, y: s.y },
        { x: s.x - w * 0.14, y: s.y - f.h },
        { x: s.x + w * 0.14, y: s.y - f.h },
        { x: s.x + w * 0.28, y: s.y },
      ],
      '#fff6c0'
    );
  }
  ctx.restore();
}
const FX_GROUND = new Set(['pw_crack', 'ring2', 'concussion_ring', 'scorch', 'earth_crack', 'seal', 'beam_back']);
const fxIsGround = f => FX_GROUND.has(f.kind);

// Organic 6-point cel-shaded puff with shadow crescent and dark ink outline.
function drawSmokeBlob(x, y, sz, rot, fill, ink = FX_INK) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    const r = sz * (i % 2 === 0 ? 1.05 : 0.78);
    pts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.86 });
  }
  poly(pts, fill, ink);
  ctx.fillStyle = 'rgba(20,12,10,0.28)';
  ctx.beginPath();
  ctx.moveTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.lineTo(pts[4].x, pts[4].y);
  ctx.lineTo(x, y + sz * 0.1);
  ctx.closePath();
  ctx.fill();
}
// everything else, drawn over the characters. s is the floor point under the effect.
function fxDraw(f, s) {
  if (f.kind.startsWith('pw_')) return powerFxDraw(f, s);
  const k = Math.max(0, f.t / f.dur),
    u = 1 - k,
    y = s.y - (f.z || 0);
  ctx.save();
  if (f.kind === 'spark_streak') {
    const kk = 0.036 * (f.len || 1);
    const tx = s.x - (f.vx - f.vy) * HW * kk,
      ty = y - (f.vx + f.vy) * HH * kk + f.vz * kk;
    const tail = k > 0.55 ? '#ffe07a' : k > 0.25 ? '#ff8a3d' : '#e14b4b';
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = FX_INK;
    ctx.lineWidth = f.sz + 1.6;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(s.x, y);
    ctx.stroke();
    ctx.strokeStyle = tail;
    ctx.lineWidth = f.sz;
    ctx.stroke();
    ctx.fillStyle = k > 0.4 ? '#fffdf0' : '#ffe07a';
    ctx.fillRect(s.x - f.sz * 0.55, y - f.sz * 0.55, f.sz * 1.1, f.sz * 1.1);
  } else if (f.kind === 'bp_smoke' || f.kind === 'ink_smoke') {
    const sz = f.sz * (1 + u * (f.grow - 1)) * 0.58,
      fade = f.kind === 'bp_smoke' && u < 0.07 ? u / 0.07 : Math.pow(k, 0.85);
    ctx.globalAlpha = Math.min(f.alpha || 0.88, fade * (f.alpha || 0.88) * 1.1);
    drawSmokeBlob(s.x, y, sz, f.rot ?? 0.785, f.c, FX_INK);
  } else if (f.kind === 'flame_shard') {
    const sz = f.sz * (0.45 + 0.75 * k);
    ctx.globalAlpha = Math.min(0.96, k * 1.3);
    poly(
      [
        { x: s.x, y: y - sz * 1.45 },
        { x: s.x + sz * 0.48, y: y - sz * 0.3 },
        { x: s.x, y: y + sz * 0.25 },
        { x: s.x - sz * 0.48, y: y - sz * 0.3 },
      ],
      f.c,
      FX_INK
    );
  } else if (f.kind === 'glint') {
    const sz = f.sz * k;
    ctx.globalAlpha = k;
    poly(
      [
        { x: s.x, y: y - sz * 1.1 },
        { x: s.x + sz * 0.19, y: y - sz * 0.19 },
        { x: s.x + sz * 1.1, y: y },
        { x: s.x + sz * 0.19, y: y + sz * 0.19 },
        { x: s.x, y: y + sz * 1.1 },
        { x: s.x - sz * 0.19, y: y + sz * 0.19 },
        { x: s.x - sz * 1.1, y: y },
        { x: s.x - sz * 0.19, y: y - sz * 0.19 },
      ],
      f.c
    );
    poly(
      [
        { x: s.x, y: y - sz * 0.65 },
        { x: s.x + sz * 0.11, y: y - sz * 0.11 },
        { x: s.x + sz * 0.65, y: y },
        { x: s.x + sz * 0.11, y: y + sz * 0.11 },
        { x: s.x, y: y + sz * 0.65 },
        { x: s.x - sz * 0.11, y: y + sz * 0.11 },
        { x: s.x - sz * 0.65, y: y },
        { x: s.x - sz * 0.11, y: y - sz * 0.11 },
      ],
      '#fffdf0'
    );
  } else if (f.kind === 'blast_cone') {
    const ux = Math.cos(f.ang),
      uy = Math.sin(f.ang),
      px = -uy,
      py = ux,
      len = 1.35 * (0.65 + u * 0.55),
      gz = f.gz != null ? f.gz : surfaceZAt(f.x, f.y);
    const at = (a, b) => {
      const p = toScreenZ(f.x + ux * a + px * b, f.y + uy * a + py * b, gz);
      return { x: p.x, y: p.y - f.z };
    };
    ctx.globalAlpha = k;
    poly([at(0, 0), at(0.28, 0.28), at(len, 0), at(0.28, -0.28)], '#ff8a3d', FX_INK);
    poly([at(0, 0), at(0.18, 0.14), at(len * 0.68, 0), at(0.18, -0.14)], '#fffdf0');
  } else if (f.kind === 'mote') {
    const sz = f.sz * (0.6 + 0.4 * k);
    ctx.globalAlpha = Math.min(1, k * 1.4);
    if (f.cross) {
      poly(
        [
          { x: s.x, y: y - sz * 1.15 },
          { x: s.x + sz * 0.24, y: y - sz * 0.24 },
          { x: s.x + sz * 1.15, y: y },
          { x: s.x + sz * 0.24, y: y + sz * 0.24 },
          { x: s.x, y: y + sz * 1.15 },
          { x: s.x - sz * 0.24, y: y + sz * 0.24 },
          { x: s.x - sz * 1.15, y: y },
          { x: s.x - sz * 0.24, y: y - sz * 0.24 },
        ],
        f.c
      );
    } else {
      poly(
        [
          { x: s.x, y: y - sz * 0.95 },
          { x: s.x + sz * 0.68, y: y },
          { x: s.x, y: y + sz * 0.62 },
          { x: s.x - sz * 0.68, y: y },
        ],
        f.c,
        FX_INK
      );
      ctx.fillStyle = '#fffdf0';
      ctx.fillRect(s.x - 1, y - sz * 0.4, 2, 2);
    }
  } else if (f.kind === 'pillar') {
    const h = f.h * Math.sin(Math.min(1, u * 1.9) * Math.PI * 0.5),
      w = f.r * HW * (1.1 - u * 0.5);
    ctx.globalAlpha = Math.min(0.92, k * 1.35);
    poly(
      [
        { x: s.x - w * 0.58, y: s.y },
        { x: s.x - w * 0.34, y: s.y - h * 0.72 },
        { x: s.x, y: s.y - h * 1.06 },
        { x: s.x + w * 0.34, y: s.y - h * 0.72 },
        { x: s.x + w * 0.58, y: s.y },
      ],
      f.cols[0],
      FX_INK
    );
    poly(
      [
        { x: s.x - w * 0.32, y: s.y },
        { x: s.x - w * 0.19, y: s.y - h * 0.68 },
        { x: s.x, y: s.y - h * 0.96 },
        { x: s.x + w * 0.19, y: s.y - h * 0.68 },
        { x: s.x + w * 0.32, y: s.y },
      ],
      f.cols[1]
    );
    poly(
      [
        { x: s.x - w * 0.15, y: s.y },
        { x: s.x - w * 0.08, y: s.y - h * 0.56 },
        { x: s.x, y: s.y - h * 0.8 },
        { x: s.x + w * 0.08, y: s.y - h * 0.56 },
        { x: s.x + w * 0.15, y: s.y },
      ],
      f.cols[2]
    );
  } else if (f.kind === 'cyclone') {
    for (let layer = 0; layer < 7; layer++) {
      const lf = layer / 6,
        zz = lf * f.h * (0.6 + 0.4 * Math.min(1, u * 2.5)),
        rr = (0.26 + lf * f.r) * (0.85 + 0.25 * u),
        rot = time * 14 * (layer % 2 ? -1 : 1) + layer;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = rot + (i / 7) * 5.1,
          p = toScreenZ(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr, f.gz != null ? f.gz : surfaceZAt(f.x, f.y));
        if (i) ctx.lineTo(p.x, p.y - zz);
        else ctx.moveTo(p.x, p.y - zz);
      }
      ctx.globalAlpha = k * (0.8 - lf * 0.3);
      ctx.strokeStyle = layer % 2 ? '#9aa6b2' : '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  } else if (f.kind === 'chunk') {
    const sz = f.sz;
    ctx.globalAlpha = Math.min(1, k * 2);
    poly(
      [
        { x: s.x, y: y - sz * 1.3 },
        { x: s.x + sz, y: y - sz * 0.3 },
        { x: s.x, y: y + sz * 0.4 },
        { x: s.x - sz, y: y - sz * 0.3 },
      ],
      '#cfa063',
      FX_INK
    );
    poly(
      [
        { x: s.x, y: y + sz * 0.4 },
        { x: s.x - sz, y: y - sz * 0.3 },
        { x: s.x - sz * 0.6, y: y - sz * 0.1 },
      ],
      '#6e4d27'
    );
  } else if (f.kind === 'stone_spire') {
    const lt = f.dur - f.t - (f.delay || 0);
    if (lt > 0) {
      const v = lt / (f.dur - (f.delay || 0)),
        emerge = v < 0.16 ? v / 0.16 : v > 0.78 ? Math.max(0, 1 - (v - 0.78) / 0.22) : 1,
        h = f.h * emerge;
      if (h > 2) {
        const tip = { x: s.x, y: s.y - h };
        const L = { x: s.x - f.w, y: s.y },
          R = { x: s.x + f.w, y: s.y },
          F = { x: s.x, y: s.y + f.w * 0.5 };
        poly([L, F, tip], '#8c6538', FX_INK);
        poly([F, R, tip], '#cfa063', FX_INK);
      }
    }
  } else if (f.kind === 'bolt') {
    ctx.globalAlpha = k;
    const gz = f.gz != null ? f.gz : surfaceZAt(f.x, f.y);
    ctx.beginPath();
    f.pts.forEach((pt, i) => {
      const p = toScreenZ(pt.x, pt.y, gz);
      if (i) ctx.lineTo(p.x, p.y - pt.z);
      else ctx.moveTo(p.x, p.y - pt.z);
    });
    ctx.strokeStyle = '#7fe3ff';
    ctx.lineWidth = 4.2 * (f.w || 1);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 * (f.w || 1);
    ctx.stroke();
  } else if (f.kind === 'halo') {
    const gz = f.gz != null ? f.gz : surfaceZAt(f.x, f.y);
    ctx.globalAlpha = Math.min(1, k * 1.5);
    ctx.lineWidth = 2.4;
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283,
        p = toScreenZ(f.x + Math.cos(a) * f.r, f.y + Math.sin(a) * f.r, gz);
      pts.push({ x: p.x, y: p.y - f.z });
    }
    poly(pts, null, f.c);
  }
  ctx.restore();
}

// spell projectile body: distinct cel-shaded anime shapes per element oriented along flight.
function fxOrb(s, k, p) {
  if (p.look >= 2) return p.aoe ? drawPowerBall(s, p) : drawPowerBolt(s, p);
  const sx = ((p.vx || 0) - (p.vy || 0)) * HW;
  const sy = ((p.vx || 0) + (p.vy || 0)) * HH;
  const ang = Math.hypot(sx, sy) > 0.01 ? Math.atan2(sy, sx) : 0;
  ctx.save();
  ctx.translate(s.x, s.y);
  if (p.kind === 'fire') {
    ctx.rotate(ang);
    const tail = k * (2.5 + 0.35 * Math.sin(time * 24));
    poly(
      [
        { x: -tail, y: 0 },
        { x: -k * 0.2, y: -k * 1.05 },
        { x: k * 1.1, y: 0 },
        { x: -k * 0.2, y: k * 1.05 },
      ],
      '#e14b4b',
      '#a82414'
    );
    poly(
      [
        { x: -tail * 0.68, y: 0 },
        { x: -k * 0.1, y: -k * 0.7 },
        { x: k * 0.9, y: 0 },
        { x: -k * 0.1, y: k * 0.7 },
      ],
      '#ff9c2e'
    );
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.arc(k * 0.15, 0, Math.max(2, k * 0.45), 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 2; i++) {
      const a = time * 14 + i * Math.PI;
      ctx.fillStyle = '#ffe680';
      ctx.fillRect(-k * 0.9 + Math.cos(a) * k * 0.55, Math.sin(a) * k * 0.85, 2.2, 2.2);
    }
  } else if (p.kind === 'ice') {
    ctx.rotate(ang);
    poly(
      [
        { x: k * 1.5, y: 0 },
        { x: 0, y: -k * 0.55 },
        { x: -k * 1.1, y: 0 },
        { x: 0, y: k * 0.55 },
      ],
      '#a9d3e8',
      FX_INK
    );
  } else if (p.kind === 'water') {
    ctx.rotate(ang);
    ctx.fillStyle = '#4ba8e1';
    ctx.strokeStyle = FX_INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(k * 1.25, 0);
    ctx.quadraticCurveTo(k * 0.1, -k * 1.1, -k * 1.4, 0);
    ctx.quadraticCurveTo(k * 0.1, k * 1.1, k * 1.25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d8f0ff';
    ctx.beginPath();
    ctx.arc(k * 0.2, -k * 0.26, Math.max(1.5, k * 0.34), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8fd6f5';
    ctx.beginPath();
    ctx.arc(-k * 1.65, 0, Math.max(1.3, k * 0.26), 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'air') {
    ctx.rotate(time * 16);
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI);
      ctx.strokeStyle = i === 0 ? '#ffffff' : '#7fe3ff';
      ctx.lineWidth = Math.max(2, k * 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, k * 1.05, -1.0, 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.8, k * 0.35), 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'earth') {
    ctx.rotate(time * 6);
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const r = k * (i % 2 ? 1.15 : 0.88);
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    poly(pts, '#cfa063', FX_INK);
    poly([pts[2], pts[3], pts[4], { x: 0, y: 0 }], '#6e4d27');
  } else if (p.kind === 'dark') {
    ctx.rotate(time * -10);
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = k * (i % 2 === 0 ? 1.3 : 0.52);
      pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    poly(pts, '#3a1954', '#9c5cff');
    ctx.fillStyle = '#e5c8ff';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.8, k * 0.38), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.rotate(time * 8);
    const col = ELCOL[p.kind] || '#e9e4d4';
    const r = k * 1.25;
    poly(
      [
        { x: 0, y: -r },
        { x: r * 0.28, y: -r * 0.28 },
        { x: r, y: 0 },
        { x: r * 0.28, y: r * 0.28 },
        { x: 0, y: r },
        { x: -r * 0.28, y: r * 0.28 },
        { x: -r, y: 0 },
        { x: -r * 0.28, y: -r * 0.28 },
      ],
      col,
      FX_INK
    );
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.6, k * 0.36), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
// the free hand of a caster channeling: a glowing faceted diamond + orbiting ring above the glove
function fxPalmOrb(x, y, col) {
  ctx.save();
  ctx.translate(x, y - 9);
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 10, 4.2, Math.sin(time * 4) * 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.rotate(time * 6);
  poly(
    [
      { x: 0, y: -7.5 },
      { x: 5.2, y: 0 },
      { x: 0, y: 7.5 },
      { x: -5.2, y: 0 },
    ],
    col,
    FX_INK
  );
  poly(
    [
      { x: 0, y: -4.2 },
      { x: 2.8, y: 0 },
      { x: 0, y: 4.2 },
      { x: -2.8, y: 0 },
    ],
    '#fffdf0'
  );
  ctx.restore();
}
