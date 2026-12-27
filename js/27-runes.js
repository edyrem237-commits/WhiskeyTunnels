// The Mage Musketeer (Ranger subclass): runes inscribed on a loaded musket, one circle each around the barrel, spent
// together by the next shot. The reload keys inscribe them once the musket is loaded. m.runes holds them.
const RUNES = {
  max: 3, // circles the barrel holds; the same rune may be taken more than once
  time: 5, // seconds to inscribe one
  queue: 0.25, // a press this late in one rune counts for the next
  // the ball bursts on everyone it hits and where it ends. `share` of the ball's damage, per rune
  explode: { share: 0.75, radius: 2, more: 0.5, knock: 9, airTime: 0.5 },
  // goes through `through` more enemies per rune, and through zombie plate
  pierce: { through: 3 },
  // a volley instead of one ball, poured out while the trigger is held, about `gap` seconds apart. Each ball flies its
  // own random way within `spreadDeg` of the aim (wider standing) at its own speed. `balls` (and `more` per further rune), each weaker, each going through `through` more
  volley: { balls: 5, more: 2, share: [0.4, 0.36, 0.34], through: 2, spreadDeg: 13, speed: [0.7, 1.15], gap: 0.13 },
  // standing: hold the trigger this long, a much wider cone, and a kick that throws you back; crouched none of that
  stand: { hold: 0.7, spread: 2.5, kick: 4, perRune: 2.5 },
  aiClose: 3, // a companion with an enemy this near fires with what it has
  aiFull: 5.5, // and takes the time for a second circle only beyond this
};
const RUNE_LIST = [
  { id: 'explode', name: 'Explosive', key: 'reloadA', col: '#ff8a3d' },
  { id: 'pierce', name: 'Piercing', key: 'reloadB', col: '#7fe3ff' },
  { id: 'volley', name: 'Volley', key: 'dumpCharge', col: '#c79bff' },
];
const runeOf = id => RUNE_LIST.find(r => r.id === id);
const isMageMusketeer = m => m.subclass === 'mage_musketeer' && !m.classless;
const newRunes = wid => ({ wid, list: [], act: '', t: 0, dur: 0, queued: '', lockedAt: -9, left: 0, balls: 0, gap: 0 });
/** The runes on the musket in m's hands, or null. */
const runesOf = m => (m.runes && holdingMusket(m) && m.runes.wid === weaponId(m) ? m.runes : null);
const runeCount = (list, id) => list.filter(r => r === id).length;
/** Balls of a volley still in the barrel. Its runes stay on until the last one is out. */
const volleyLeft = m => (runesOf(m) && runesOf(m).left) || 0;
const musketReady = m => !musketLoad(m) && !(m.reloads[weaponId(m)] > 0) && !volleyLeft(m);
/** A steady stance: crouched. Companions always brace themselves. */
const runeBraced = m => m.crouch || m.ai;
/** How much wider the shot of a Mage Musketeer on their feet goes. */
const standSpread = m => (isMageMusketeer(m) && !runeBraced(m) ? RUNES.stand.spread : 1);
/** The trigger on a loaded musket, standing: starts the hold instead of firing. */
function holdStandShot(m, wid) {
  if (!isMageMusketeer(m) || runeBraced(m) || m.standShot || volleyLeft(m) || m.loads[wid]) return false;
  if (!(m.standT > 0)) m.standT = 1e-6;
  return true;
}
/** While the button is held: fires when the time is up, or at once if they crouch. Letting go calls it off. */
function tickStandShot(m, dt) {
  if (!(m.standT > 0)) return;
  if (m !== ctrl || !mouse.l || !holdingMusket(m) || m.loads[weaponId(m)] || musketLoadPaused(m) || m.bayonetFixed) {
    m.standT = 0;
    return;
  }
  m.standT += dt;
  if (!m.crouch && m.standT < RUNES.stand.hold) return;
  m.standT = 0;
  m.standShot = true;
  startSwing(m, 'thrust');
  m.standShot = false;
}
/** The kick of the shot, on top of a plain musket's. It grows with the runes. */
function runeKick(m, a, n, share = 1) {
  const S = RUNES.stand,
    kick = share * (runeBraced(m) ? 0.3 * n : S.kick + S.perRune * n);
  m.kx -= Math.cos(a) * kick;
  m.ky -= Math.sin(a) * kick;
  if (runeBraced(m)) return;
  m.recoilT = SW.recoil.time; // the lean of a heavy blow
  powerDust(m.x, m.y, Math.ceil((8 + 4 * n) * share), 3, m.z || 0, a);
  if (m === ctrl) joltCamera(1 + 0.4 * n);
}
/** Both hands are needed, dry and steady. */
const runesPaused = m => musketLoadPaused(m) || m.bayonetFixed || !!m.sprint || !!m.dash;

function startRune(m, id) {
  let r = runesOf(m);
  if (!r) r = m.runes = newRunes(weaponId(m));
  if (r.act || r.list.length >= RUNES.max || !musketReady(m) || runesPaused(m)) return false;
  r.act = id;
  r.queued = '';
  r.t = r.dur = (RUNES.time * (m.crouch ? D.crouch.musketReload : 1)) / attackSpeedOf(m);
  sfx('glyph_draw', m);
  return true;
}
/** A reload key on a loaded musket. Always used up. */
function runeKey(m, k) {
  const rune = RUNE_LIST.find(r => KB[r.key] === k),
    r = runesOf(m);
  if (m.bayonetFixed) say(m, 'Take the bayonet off first', '#8c8578', 0.8);
  else if (r && r.act) {
    if (r.t <= RUNES.queue) r.queued = rune.id;
  } else if (r && r.list.length >= RUNES.max) say(m, 'The barrel holds no more', '#8c8578', 0.7);
  else startRune(m, rune.id);
  return true;
}
function tickRunes(m, dt) {
  const r = runesOf(m);
  if (!r || !r.act || runesPaused(m)) return;
  r.t -= dt;
  if (r.t > 0) return runeDrawFx(m, r);
  r.list.push(r.act);
  r.lockedAt = time;
  runeLocks(m, runeOf(r.act).col, r.list.length);
  r.act = '';
  if (r.queued) startRune(m, r.queued);
}
/** A shot leaves the barrel: puts the runes on it, spends them (a volley spends them with its last ball) and kicks. */
function fireRunes(m, wid, shot, a) {
  const r = runesOf(m),
    list = r ? r.list : [],
    V = RUNES.volley,
    vol = runeCount(list, 'volley'),
    first = !volleyLeft(m);
  if (r) r.act = ''; // a rune still being drawn is lost
  if (vol) {
    if (first) r.left = r.balls = V.balls + V.more * (vol - 1);
    r.left--;
    r.gap = V.gap * (0.4 + 1.2 * rnd());
    if (r.left) {
      // not empty yet: no reload before the last ball
      delete m.loads[wid];
      delete m.reloads[wid];
    }
  }
  runeKick(m, a, list.length, vol ? 1 / r.balls : 1);
  if (list.length) {
    putRunes(m, shot, list);
    runeMuzzle(m, a, musketPoints(m).muzzle, first ? list : ['volley']);
  }
  if (!vol || !r.left) m.runes = null;
}
/** The share of a whole shot's kick this one has: the balls of a volley split it. */
const kickShare = m => {
  const n = isMageMusketeer(m) && runesOf(m) ? runeCount(runesOf(m).list, 'volley') : 0;
  return n ? 1 / (RUNES.volley.balls + RUNES.volley.more * (n - 1)) : 1;
};
/** A volley goes on for as long as the trigger is held; companions empty the barrel. */
function tickVolley(m, dt) {
  const r = runesOf(m);
  if (!r || !r.left || musketLoadPaused(m) || m.bayonetFixed || !(m.ai || (m === ctrl && mouse.l))) return;
  r.gap -= dt;
  if (r.gap > 0) return;
  r.firing = true;
  startSwing(m, 'thrust');
  r.firing = false;
}
/** Put the runes on a ball that is about to fly. */
function putRunes(m, shot, list) {
  const n = id => runeCount(list, id),
    vol = n('volley'),
    V = RUNES.volley;
  shot.runes = { explode: n('explode'), pierce: n('pierce'), volley: vol, col: runeOf(list[list.length - 1]).col };
  shot.blasted = new Set();
  shot.pierce += n('pierce') * RUNES.pierce.through + (vol ? V.through : 0);
  if (n('pierce')) shot.heavy = true;
  shot.look = Math.max(shot.look || 1, !vol && list.length >= 3 ? 3 : 2); // the streak it leaves in the air
  if (!vol) return;
  const turn = ((rnd() * 2 - 1) * V.spreadDeg * standSpread(m) * Math.PI) / 180,
    v = V.speed[0] + rnd() * (V.speed[1] - V.speed[0]),
    c = Math.cos(turn) * v,
    s = Math.sin(turn) * v,
    { vx, vy } = shot;
  shot.vx = vx * c - vy * s;
  shot.vy = vx * s + vy * c;
  shot.life /= v;
  shot.dmg *= V.share[vol - 1];
}
/** An explosive ball bursts at (x, y). Each ball's bursts hurt an enemy once, however many it sets off. */
function runeBlast(p, x, y) {
  const n = p.runes.explode,
    E = RUNES.explode,
    radius = E.radius + E.more * (n - 1),
    gz = p.src.z || 0;
  p.blewAt = { x, y };
  for (const e of enemiesNear(x, y, radius)) {
    if (p.blasted.has(e) || !los(x, y, e.x, e.y)) continue;
    p.blasted.add(e);
    e.lastBy = p.src;
    damage(e, p.dmg * E.share * n, { x, y, src: p.src }, { col: '#ff8a3d', kb: E.knock, proj: 'bullet', die: 'blast' });
    if (e.hp > 0) loftEnemy(e, E); // off their feet; heavies barely
  }
  if (burstRoom('sound')) sfx('fireball_boom', { x, y });
  runeBoom(x, y, radius, p.runes.volley ? 0.4 : 1 + 0.35 * (n - 1), gz);
}
/** What a burst looks like: flash, fireball, sparks, debris, smoke and a cracked, scorched floor. k: how big. */
function runeBoom(x, y, radius, k, gz) {
  const some = n => Math.round(n * k),
    all = 6.2832;
  powerGlow(x, y, gz, 20, 170 * Math.min(1.7, k + 0.35), 1, 0.4, GLOW_FIRE);
  fireFlash(x, y, 5 + 5 * k, 0.45);
  fxGlint(x, y, 22, 60 + 60 * k, '#fffdf0', gz, 0.16);
  fxAdd({ kind: 'concussion_ring', x, y, gz, r0: 0.3, r1: radius * 1.5, t: 0.4, dur: 0.4 });
  fxRing(x, y, 0.2, radius, 8, '#ff8a3d', 0.45, gz);
  fxRing(x, y, 0.1, radius * 0.6, 4, '#fff0c8', 0.3, gz);
  // the fireball rolls outward and up
  for (let i = 0; i < some(22); i++) {
    const a = fxRand(0, all),
      v = fxRand(0.5, 1.9) * radius,
      d = fxRand(0.3, 0.65);
    fxAdd({ kind: 'pw_fire', x, y, gz, z: fxRand(4, 24), vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: fxRand(30, 170), drag: 2.4, r: fxRand(18, 36) * Math.min(1.3, 0.6 + 0.4 * k), t: d, dur: d }); // prettier-ignore
  }
  for (let i = 0; i < some(34); i++)
    fxSpark(x, y, 14, fxRand(0, all), fxRand(3, 11), fxRand(60, 280), { gz, bounces: 2, dur: fxRand(0.4, 1) });
  for (let i = 0; i < some(10); i++)
    fxSmoke(x, y, 16, fxRand(0, all), fxRand(1, 4.5), fxRand(35, 95), { gz, c: SOOT[i % SOOT.length], sz: fxRand(10, 18), dur: fxRand(0.9, 1.8) }); // prettier-ignore
  powerChunks(x, y, some(9), gz, Math.min(1.3, k));
  powerDust(x, y, some(14), 5, gz);
  // one mark on the floor for bursts that share a spot
  if (!fx.some(f => f.kind === 'scorch' && Math.hypot(f.x - x, f.y - y) < 0.9)) {
    fxAdd({ kind: 'scorch', x, y, gz, r: radius * 0.8, seed: Math.random() * 90, t: 3.4, dur: 3.4 });
    fxAdd({ kind: 'pw_crack', x, y, gz, r: radius * 0.95, seed: Math.random() * 6, n: 9, c: '#ff8a3d', t: 2, dur: 2 });
  }
  const d = Math.hypot(x - ctrl.x, y - ctrl.y);
  if (d < 12) joltCamera(Math.min(2.2, (0.7 + 0.8 * k) * (1 - d / 16)));
}
/** While a rune is drawn: sparks fly off the stroke and light is drawn in to the barrel. */
function runeDrawFx(m, r) {
  if (Math.random() > 0.55) return;
  const p = musketPoints(m).muzzle,
    c = runeOf(r.act).col,
    gz = m.z || 0,
    a = fxRand(0, 6.2832),
    far = fxRand(0.7, 1.1),
    d = 0.35;
  fxAdd({ kind: 'mote', x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far, gz, z: p.z + fxRand(-14, 26), vx: (-Math.cos(a) * far) / d, vy: (-Math.sin(a) * far) / d, vz: 0, sz: 4.5, c, cross: true, t: d, dur: d }); // prettier-ignore
}
/** A finished circle snaps onto the barrel. n: how many there are now. */
function runeLocks(m, c, n) {
  const p = musketPoints(m).muzzle,
    gz = m.z || 0;
  sfx('glyph_light', m);
  fxGlint(p.x, p.y, p.z, 30 + 12 * n, c, gz, 0.22);
  powerGlow(p.x, p.y, gz, p.z, 60 + 30 * n, 0.8, 0.3, [c + 'ff', c + '66', c + '00']);
  fxRing(m.x, m.y, 0.25, 0.8 + 0.35 * n, 3, c, 0.4, gz);
  for (let i = 0; i < 6 + 4 * n; i++)
    fxAdd({ kind: 'mote', x: p.x, y: p.y, gz, z: p.z, vx: fxRand(-2.4, 2.4), vy: fxRand(-2.4, 2.4), vz: fxRand(-20, 90), drag: 3, sz: 4.5, c, cross: true, t: 0.5, dur: 0.5 }); // prettier-ignore
  if (n >= RUNES.max) {
    powerDust(m.x, m.y, 10, 2.6, gz);
    if (m === ctrl) joltCamera(0.5);
  }
}
/** The shot: the circles burst off the barrel one after another, through a tongue of fire that grows with them. */
function runeMuzzle(m, a, p, list) {
  const n = list.length,
    gz = m.z || 0,
    ux = Math.cos(a),
    uy = Math.sin(a);
  powerShot(m, a, n >= 3 ? 3 : 2, p);
  list.forEach((id, i) => {
    const c = runeOf(id).col;
    for (let k = 0; k < 2; k++) {
      const d = 0.4 + 0.12 * i + 0.1 * k,
        on = 0.3 + 0.75 * i;
      fxAdd({ kind: 'pw_ring', x: p.x + ux * on, y: p.y + uy * on, vx: ux * (3 + 2 * k), vy: uy * (3 + 2 * k), gz, z: p.z, a: screenAngle(ux, uy), r: (44 + 20 * i) * (k ? 0.65 : 1), c, t: d, dur: d }); // prettier-ignore
    }
    powerGlow(p.x + ux * i * 0.6, p.y + uy * i * 0.6, gz, p.z, 90 + 30 * i, 0.7, 0.3, [c + 'ff', c + '55', c + '00']);
    for (let k = 0; k < 9; k++) {
      const b = a + fxRand(-0.5, 0.5),
        v = fxRand(3, 9),
        d = fxRand(0.3, 0.6);
      fxAdd({ kind: 'mote', x: p.x, y: p.y, gz, z: p.z, vx: Math.cos(b) * v, vy: Math.sin(b) * v, vz: fxRand(-20, 60), drag: 2, sz: 5, c, cross: true, t: d, dur: d }); // prettier-ignore
    }
  });
  if (m === ctrl) joltCamera(0.6 + 0.4 * n);
}
/** The ball is spent: an explosive one bursts there too, unless it just did. */
function runeBallEnds(p) {
  if (!p.runes || !p.runes.explode) return;
  // a step back, out of the wall it struck
  const v = Math.hypot(p.vx, p.vy) || 1,
    x = p.x - (p.vx / v) * 0.4,
    y = p.y - (p.vy / v) * 0.4;
  if (!p.blewAt || Math.hypot(p.blewAt.x - x, p.blewAt.y - y) > 1) runeBlast(p, x, y);
}
function runeTrail(p) {
  if (Math.random() > (p.runes.volley ? 0.4 : 0.9)) return;
  const d = fxRand(0.25, 0.45);
  fxAdd({ kind: 'mote', x: p.x, y: p.y, gz: p.z ?? undefined, z: p.z != null ? 0 : 18, vx: fxRand(-0.4, 0.4), vy: fxRand(-0.4, 0.4), vz: fxRand(5, 30), sz: 3.5, c: p.runes.col, cross: true, t: d, dur: d }); // prettier-ignore
}

// ---------- companions ----------
/** The rune a companion takes next: bursts against one enemy, a bursting, piercing volley against a crowd. */
function aiRune(m, foe) {
  const have = runesOf(m) ? runesOf(m).list.length : 0,
    crowd = !foe || enemiesNear(foe.x, foe.y, 2.5).length >= 3;
  return crowd ? RUNE_LIST[[0, 2, 1][have % 3]].id : 'explode';
}
/** A companion with a loaded musket: true while it still wants another circle before it fires. */
function aiInscribe(m, foe, d) {
  if (!isMageMusketeer(m) || !allows(m, 'runes') || !musketReady(m) || runesPaused(m)) return false;
  const have = runesOf(m) ? runesOf(m).list.length : 0,
    want = !foe ? RUNES.max : d > RUNES.aiFull ? 2 : d > RUNES.aiClose ? 1 : 0;
  if (have >= want) return false;
  if (!runesOf(m) || !runesOf(m).act) startRune(m, aiRune(m, foe));
  return true;
}

// ---------- drawing ----------
const RUNE_CAM = 1 / Math.sqrt(3); // the camera looks down the (1, 1, 1) corner
/** Two directions across the barrel, turned a little to the camera where the circles would be seen edge-on. */
function runePlane(fwd) {
  const k = RUNE_CAM,
    d = (fwd.x + fwd.y + fwd.z) * k,
    to = d > -0.1 ? Math.max(d, 0.4) : Math.min(d, -0.4),
    across = Math.sqrt((1 - to * to) / Math.max(1e-6, 1 - d * d)),
    n = ['x', 'y', 'z'].map(q => (fwd[q] - d * k) * across + to * k),
    flat = Math.hypot(n[0], n[1]) || 1,
    u = { x: n[1] / flat, y: -n[0] / flat, z: 0 };
  return { u, v: { x: u.y * n[2], y: -u.x * n[2], z: u.x * n[1] - u.y * n[0] } };
}
/**
 * The circles stand round the barrel, one inside the other, square to it. `half` is which side of the barrel to draw:
 * the far half goes under the musket and the near half over it.
 */
function drawRuneCircles(o, rig, half) {
  const r = runesOf(o);
  if (!r || (!r.list.length && !r.act)) return;
  const len = rig.L * rig.modelScale,
    { fwd, hand } = rig,
    { u: right, v: up } = runePlane(fwd),
    all = r.act ? [...r.list, r.act] : r.list;
  ctx.save();
  ctx.lineCap = 'round';
  all.forEach((id, i) => {
    const rune = runeOf(id),
      drawing = i >= r.list.length,
      done = drawing ? 1 - r.t / r.dur : 1,
      ease = 1 - Math.pow(1 - done, 3),
      since = time - r.lockedAt,
      last = !drawing && i === r.list.length - 1,
      // a circle is drawn wide and closes in on the barrel; it snaps when it locks, then all of them breathe
      size = drawing
        ? 1.9 - 0.9 * ease
        : 1 + (since < 0.35 ? (last ? 0.4 : 0.15) * (1 - since / 0.35) : 0) + 0.04 * Math.sin(time * 5 + i),
      spin = time * (i % 2 ? -1 : 1) * (1 + 0.8 * all.length) * (drawing ? 1.6 : 1) + i,
      R = (0.24 + 0.17 * i) * size,
      f = len * (0.72 + 0.07 * i),
      cx = hand.x + fwd.x * f,
      cy = hand.y + fwd.y * f,
      cz = hand.z + fwd.z * f,
      // a point of the circle's plane: angle and radius
      at = (a, k) => {
        const c = Math.cos(a) * k,
          s = Math.sin(a) * k,
          x = right.x * c + up.x * s,
          y = right.y * c + up.y * s,
          z = right.z * c + up.z * s,
          q = proj3(cx + x, cy + y, cz + z);
        return { x: q.x, y: q.y, near: x + y + z * 0.8 >= 0 };
      },
      line = (pts, w, alpha) => {
        ctx.lineWidth = w;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let j = 1; j < pts.length; j++) {
          if ((pts[j - 1].near || pts[j].near) !== (half === 'near')) continue;
          ctx.moveTo(pts[j - 1].x, pts[j - 1].y);
          ctx.lineTo(pts[j].x, pts[j].y);
        }
        ctx.stroke();
      },
      ring = k => {
        const pts = [];
        for (let j = 0; j <= 40 * done; j++) pts.push(at(spin + (j / 40) * 6.2832, k));
        return pts;
      };
    ctx.strokeStyle = rune.col;
    const outer = ring(R);
    const flash = last && since < 0.35 ? 1 - since / 0.35 : 0;
    line(outer, 7 + 9 * flash, 0.24 + 0.4 * flash);
    line(outer, 2 + 2 * flash, 0.95);
    if (drawing && outer.length && outer[outer.length - 1].near === (half === 'near')) {
      // the point that writes it
      const tip = outer[outer.length - 1];
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 3.2, 0, 6.2832);
      ctx.fill();
    }
    line(ring(R - 0.05), 1, 0.7);
    // the marks between the two lines, or reaching over them, tell the runes apart
    const marks = id === 'explode' ? 8 : id === 'pierce' ? 4 : 5;
    for (let j = 0; j < marks * done; j++) {
      const a = spin + (j / marks) * 6.2832;
      if (id === 'explode') line([at(a - 0.16, R), at(a, R + 0.06), at(a + 0.16, R)], 1.5, 0.95);
      else if (id === 'pierce') line([at(a, R - 0.05), at(a, R + 0.09)], 2.4, 0.95);
      else {
        const dot = [];
        for (let q = 0; q <= 6; q++) {
          const t = (q / 6) * 6.2832;
          dot.push(at(a + (Math.cos(t) * 0.035) / R, R + Math.sin(t) * 0.035));
        }
        line(dot, 1.6, 0.95);
      }
    }
  });
  ctx.restore();
}
/**
 * One small strip under a Mage Musketeer, always in the same place: the reload as five marks, then the barrel's three
 * places and the keys that fill them, then the balls a volley has left. A red edge means standing: a wide shot and a
 * hard kick. Words appear only when there is something to do about them. On a phone the buttons carry the names.
 */
function drawRuneHud() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || buildOn || invOpen || skillsOpen || memOpen || dialogue) return;
  if (!isMageMusketeer(ctrl) || !holdingMusket(ctrl) || ctrl.bayonetFixed || ctrl.bayonetAction) return;
  const ld = musketLoad(ctrl),
    left = volleyLeft(ctrl);
  if (!ld && !left && !musketReady(ctrl)) return;
  const w = touchOn ? 110 : 204,
    h = ld && touchOn ? 16 : 28,
    at = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0),
    x = stripLeft(at.x, w),
    y = Math.round(clamp(at.y + 56, 8, VH - 190)),
    red = '#b0544c';
  let note = '';
  ctx.save();
  drawSlate(x, y, w, h);
  ctx.textAlign = 'center';
  if (left) drawBallsLeft(x + w / 2, y + h / 2, left, runesOf(ctrl).balls);
  else if (ld) {
    note = drawReloadMarks(ld, x, y, w, h);
  } else {
    const r = runesOf(ctrl) || newRunes('');
    drawBarrel(r, x, y, w, h);
    if (r.act && ctrl.sprint) note = 'Stop sprinting to inscribe';
    const held = runeBraced(ctrl) ? 0 : clamp((ctrl.standT || 0) / RUNES.stand.hold, 0, 1);
    if (held) {
      note = 'Crouch for a steady shot';
      ctx.fillStyle = UI.paper;
      ctx.fillRect(x + 1, y + h - 3, (w - 2) * held, 2);
    }
  }
  if (!ld && !runeBraced(ctrl)) {
    ctx.fillStyle = red;
    ctx.fillRect(x, y, 4, h);
  }
  if (note) drawUiTag(x + w / 2, y + h + 14, note, { accent: ld && ld.act !== 'pan' ? red : '' });
  ctx.restore();
}
/** Five marks filling up, and on a computer the key and name of the next step. Gives back what went wrong, if anything. */
function drawReloadMarks(ld, x, y, w, h) {
  const bad = !!ld.foul || ld.act === 'burst',
    step = MUSKET_STEPS[ld.step],
    my = y + h - 9;
  if (!touchOn && step && !bad && ld.act !== 'dump') {
    ctx.font = uiText(12, true);
    ctx.fillStyle = ld.act ? UI.muted : UI.paper;
    const hold = step.id === 'pan' && !ld.act ? 'Hold ' : '';
    ctx.fillText(hold + keyName(KB[step.key]) + '   ' + step.label, x + w / 2, y + 15, w - 16);
  }
  if (ld.act === 'pan') {
    // the pour: let go while the mark is in the green
    const max = ML.panTime * 1.6,
      tol = musketPanTolerance(ctrl),
      px = v => ((w - 12) * clamp(v, 0, max)) / max;
    ctx.fillStyle = UI.lift;
    ctx.fillRect(x + 6, my - 2, w - 12, 8);
    ctx.fillStyle = '#879a5a';
    ctx.fillRect(x + 6 + px(ML.panTime - tol), my - 2, px(2 * tol), 8);
    ctx.fillStyle = UI.paper;
    ctx.fillRect(x + 5 + px(ld.pan), my - 3, 3, 10);
    return 'Let go in the green';
  }
  const n = MUSKET_STEPS.length,
    mw = (w - 12 - (n - 1) * 4) / n;
  for (let i = 0; i < n; i++) {
    const mx = x + 6 + i * (mw + 4),
      part = i < ld.step ? 1 : i === ld.step && ld.act && ld.act !== 'dump' ? clamp(1 - ld.t / ld.dur, 0, 1) : 0;
    ctx.fillStyle = UI.lift;
    ctx.fillRect(mx, my, mw, 4);
    ctx.fillStyle = bad ? '#b0544c' : UI.paper;
    ctx.fillRect(mx, my, mw * part, 4);
  }
  return ld.act || ld.foul || ld.charge !== 'ok' || ctrl.inWater ? musketLoadNote(ld) : '';
}
/** The barrel's three places. Beside them, on a computer, the keys in the runes' colours: with names while it is empty. */
function drawBarrel(r, x, y, w, h) {
  const cy = y + h / 2,
    full = r.list.length >= RUNES.max,
    empty = !r.list.length && !r.act;
  if (!touchOn && empty) {
    // `R Explosive  G Piercing  X Volley`
    ctx.font = uiText(11, true);
    ctx.textAlign = 'left';
    const words = RUNE_LIST.flatMap(k => [
        [keyName(KB[k.key]) + ' ', k.col],
        [k.name, UI.text],
      ]),
      wide = words.map(t => ctx.measureText(t[0]).width),
      total = wide.reduce((a, b) => a + b, 0) + 20,
      k = Math.min(1, (w - 16) / total);
    let tx = x + 2 + (w - total * k) / 2;
    words.forEach(([t, col], i) => {
      ctx.fillStyle = col;
      ctx.fillText(t, tx, cy + 4, wide[i] * k);
      tx += (wide[i] + (i % 2 ? 10 : 0)) * k;
    });
    return;
  }
  const side = !touchOn && !full, // the keys, or the name of the rune being inscribed
    x0 = side ? x + 26 : x + w / 2 - 28;
  for (let i = 0; i < RUNES.max; i++) {
    const cx = x0 + i * 28,
      id = r.list[i] || (i === r.list.length && r.act),
      part = r.list[i] ? 1 : id ? clamp(1 - r.t / r.dur, 0, 1) : 0;
    ctx.lineWidth = 2;
    ctx.strokeStyle = UI.edge;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, 6.2832);
    ctx.stroke();
    if (!id) continue;
    ctx.strokeStyle = ctx.fillStyle = runeOf(id).col;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, -1.5708, -1.5708 + 6.2832 * part);
    ctx.stroke();
    if (part < 1) continue;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, 6.2832);
    ctx.fill();
  }
  if (!side) return;
  ctx.font = uiText(12, true);
  if (r.act) {
    ctx.fillStyle = UI.paper;
    ctx.fillText(runeOf(r.act).name, x + 148, cy + 4, 96);
  } else
    RUNE_LIST.forEach((k, i) => {
      ctx.fillStyle = k.col;
      ctx.fillText(keyName(KB[k.key]), x + 118 + i * 30, cy + 4, 28);
    });
}
/** A mark for each ball of the volley, bright while it is still to come. */
function drawBallsLeft(cx, cy, left, balls) {
  const gap = Math.min(11, 90 / balls);
  for (let i = 0; i < balls; i++) {
    ctx.fillStyle = i < left ? runeOf('volley').col : UI.lift;
    ctx.beginPath();
    ctx.arc(cx + (i - (balls - 1) / 2) * gap, cy, 3.5, 0, 6.2832);
    ctx.fill();
  }
}
