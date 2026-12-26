// The Mage Musketeer (Ranger subclass): runes inscribed on a loaded musket, one circle each around the barrel, spent
// together by the next shot. The reload keys inscribe them once the musket is loaded. m.runes holds them.
const RUNES = {
  max: 3, // circles the barrel holds; the same rune may be taken more than once
  time: 1.3, // seconds to inscribe one
  queue: 0.25, // a press this late in one rune counts for the next
  // the ball bursts on everyone it hits and where it ends. `share` of the ball's damage, per rune
  explode: { share: 0.6, radius: 1.5, more: 0.4 },
  // goes through `through` more enemies per rune, and through zombie plate
  pierce: { through: 3 },
  // a volley instead of one ball: `balls` (and `more` per further rune), each weaker, each going through `through` more
  volley: { balls: 5, more: 2, share: [0.4, 0.36, 0.34], through: 2, spreadDeg: 6 },
  aiClose: 3, // a companion with an enemy this near fires with what it has
  aiFull: 5.5, // and takes the time for all of its circles only beyond this
};
const RUNE_LIST = [
  { id: 'explode', name: 'Explosive', key: 'reloadA', col: '#ff8a3d' },
  { id: 'pierce', name: 'Piercing', key: 'reloadB', col: '#7fe3ff' },
  { id: 'volley', name: 'Volley', key: 'dumpCharge', col: '#c79bff' },
];
const runeOf = id => RUNE_LIST.find(r => r.id === id);
const isMageMusketeer = m => m.subclass === 'mage_musketeer' && !m.classless;
const newRunes = wid => ({ wid, list: [], act: '', t: 0, dur: 0, queued: '' });
/** The runes on the musket in m's hands, or null. */
const runesOf = m => (m.runes && holdingMusket(m) && m.runes.wid === weaponId(m) ? m.runes : null);
const runeCount = (list, id) => list.filter(r => r === id).length;
const musketReady = m => !musketLoad(m) && !(m.reloads[weaponId(m)] > 0);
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
  if (r.t > 0) return;
  r.list.push(r.act);
  const p = musketPoints(m).muzzle;
  fxGlint(p.x, p.y, p.z, 20, runeOf(r.act).col, m.z || 0, 0.2);
  sfx('glyph_light', m);
  r.act = '';
  if (r.queued) startRune(m, r.queued);
}
/** The shot takes the finished runes; one still being drawn is lost. */
function takeRunes(m) {
  const r = runesOf(m);
  m.runes = null;
  return r ? r.list : [];
}
/** Put the runes on a ball that is about to fly: returns the balls that leave the barrel. */
function runeShots(m, shot, list) {
  if (!list.length) return [shot];
  const n = id => runeCount(list, id),
    vol = n('volley'),
    V = RUNES.volley,
    balls = vol ? V.balls + V.more * (vol - 1) : 1,
    p = musketPoints(m).muzzle,
    a = Math.atan2(shot.vy, shot.vx),
    out = [];
  shot.runes = { explode: n('explode'), pierce: n('pierce'), volley: vol, col: runeOf(list[list.length - 1]).col };
  shot.pierce += n('pierce') * RUNES.pierce.through + (vol ? V.through : 0);
  if (n('pierce')) shot.heavy = true;
  if (vol) shot.dmg *= V.share[vol - 1];
  for (let i = 0; i < balls; i++) {
    const turn = ((i - (balls - 1) / 2) * V.spreadDeg * Math.PI) / 180,
      c = Math.cos(turn),
      s = Math.sin(turn);
    out.push({ ...shot, vx: shot.vx * c - shot.vy * s, vy: shot.vx * s + shot.vy * c, hits: new Set(), blasted: new Set() }); // prettier-ignore
  }
  // the circles leave the barrel ahead of the ball
  list.forEach(
    (id, i) =>
    fxAdd({ kind: 'pw_ring', x: p.x + Math.cos(a) * (0.35 + 0.45 * i), y: p.y + Math.sin(a) * (0.35 + 0.45 * i), gz: m.z || 0, z: p.z, a: screenAngle(Math.cos(a), Math.sin(a)), r: 30 + 14 * i, c: runeOf(id).col, t: 0.35 + 0.08 * i, dur: 0.35 + 0.08 * i }) // prettier-ignore
  );
  if (m === ctrl) joltCamera(0.3 + 0.25 * list.length);
  return out;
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
    damage(e, p.dmg * E.share * n, { x, y, src: p.src }, { col: '#ff8a3d', kb: 3, proj: 'bullet' });
  }
  if (burstRoom('sound')) sfx('fireball_boom', { x, y });
  fxRing(x, y, 0.2, radius, 5, '#ff8a3d', 0.35, gz);
  fxRing(x, y, 0.1, radius * 0.6, 3, '#fff0c8', 0.25, gz);
  fxGlint(x, y, 18, 46, '#ffe07a', gz, 0.16);
  const many = p.runes.volley ? 6 : 18;
  for (let i = 0; i < many; i++)
    fxSpark(x, y, 14, fxRand(0, 6.28), fxRand(2, 7), fxRand(40, 170), { gz, bounces: 1, dur: fxRand(0.3, 0.7) });
  for (let i = 0; i < many / 3; i++)
    fxSmoke(x, y, 12, fxRand(0, 6.28), fxRand(1, 4), fxRand(15, 50), { gz, c: SOOT[i % SOOT.length] });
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
    want = !foe || d > RUNES.aiFull ? RUNES.max : d > RUNES.aiClose ? 2 : 0;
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
      R = 0.24 + 0.17 * i,
      spin = time * (i % 2 ? -0.9 : 0.9) + i,
      f = len * (0.72 + 0.05 * i),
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
    line(outer, 6, 0.22);
    line(outer, 2, 0.95);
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
/** The three runes with their keys, where the reload strip was. */
function drawRuneHud() {
  if (!ctrl || state !== 'play' || ctrl.hp <= 0 || buildOn || invOpen || skillsOpen || memOpen || dialogue) return;
  if (!isMageMusketeer(ctrl) || !holdingMusket(ctrl) || !musketReady(ctrl) || ctrl.bayonetFixed || ctrl.bayonetAction)
    return;
  const r = runesOf(ctrl) || newRunes(''),
    full = r.list.length >= RUNES.max,
    at = toScreenZ(ctrl.x, ctrl.y, ctrl.z || 0),
    w = 92,
    h = 38,
    pad = 4,
    all = RUNE_LIST.length * (w + pad) - pad,
    x0 = Math.round(clamp(at.x - all / 2, 8, VW - all - 8)),
    y = Math.round(clamp(at.y + 58, 8, VH - 200));
  ctx.save();
  ctx.textAlign = 'center';
  RUNE_LIST.forEach((rune, i) => {
    const x = x0 + i * (w + pad),
      now = r.act === rune.id,
      n = runeCount(r.list, rune.id),
      o = { locked: full || (!!r.act && !now), accent: rune.col, cur: now };
    drawUiTile(x, y, w, h, o);
    if (now) {
      ctx.fillStyle = '#5a5a5e';
      ctx.fillRect(x + 4, y + 2, (w - 6) * clamp(1 - r.t / r.dur, 0, 1), h - 4);
    }
    ctx.fillStyle = uiTileInk(o);
    ctx.font = uiText(14, true);
    ctx.fillText(keyName(KB[rune.key]) + (n ? '  ×' + n : ''), x + w / 2, y + 16, w - 10);
    ctx.font = uiText(11);
    ctx.fillText(rune.name, x + w / 2, y + 31, w - 10);
  });
  ctx.restore();
}
