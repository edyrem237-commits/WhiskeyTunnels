// How the party falls: knocked off their feet, dying on the ground while the clock runs, propped up by whoever lifts
// them, and the last fall. Rules are in js/43-downed.js; everything here is drawing, worked out from the seconds since
// it began, except for the `memberfall` effect that remembers a body and the curtain that waits for it.
const FALL = { knock: 1.2, last: 7, fade: 1.5, curtainDown: 2.1, curtainStand: 2.7 };

/** Hair nobody chose goes by the place in the party, so it is settled before anyone falls out of it. */
function keepLooks() {
  for (const m of party) [m.hair, m.hairColor] = [hairOf(m), hairColorOf(m)];
}
/** Somebody of ours died: leave the body for a while. `down`: they were lying there already. */
function memberFall(m, down) {
  fx = fx.filter(f => f.kind !== 'memberfall' || f.m !== m);
  fx.push({ kind: 'memberfall', m, x: m.x, y: m.y, z: m.z || 0, a: fallHeading(m), t: FALL.last, dur: FALL.last, down: !!down }); // prettier-ignore
}
/** The way a body goes over: along the blow that felled it, else backwards. */
const fallHeading = m => (Math.hypot(m.kx || 0, m.ky || 0) > 0.2 ? Math.atan2(m.ky, m.kx) : m.face + Math.PI);
/** The game over screens wait until the last one standing has gone down. */
const fallShowing = () =>
  (state === 'dead' || state === 'wave_revive') &&
  fx.some(f => f.kind === 'memberfall' && f.dur - f.t < (f.down ? FALL.curtainDown : FALL.curtainStand));
/** A lost run still shows the place while the last body is there (js/12-render.js). */
const lastFallHere = () => !!ctrl && state !== 'menu' && fx.some(f => f.kind === 'memberfall');
/** The run stands still once it is lost, but the fall that lost it plays out. */
function tickLastFalls(dt) {
  if (state !== 'dead' && state !== 'wave_revive') return;
  for (const f of fx) if (f.kind === 'memberfall') f.t = Math.max(0.01, f.t - dt);
}

// ---------- drawing ----------
const MemberFalls = (() => {
  // A pose is made for a body going over to the right and mirrored for the left. `roll` turns the whole body about its
  // feet, `lie` is how far it rests on its side, hands are [x, y] from the feet in the doll's own units.
  const STAND = { roll: 0, lie: 0, crouch: 0, hop: 0, lean: 0, head: 0, step: 0, a: [30, -62], b: [-30, -62] },
    REEL = {
      roll: 0.2,
      lie: 0,
      crouch: 0.1,
      hop: 5,
      lean: 0.24,
      head: -0.34,
      step: 0.7,
      a: [52, -112],
      b: [-46, -104],
    },
    KNEEL = { roll: 0.05, lie: 0, crouch: 1.7, hop: 0, lean: 0.12, head: 0.26, step: 0.2, a: [22, -46], b: [-24, -38] },
    LIE = { roll: 1.5, lie: 1, crouch: 0.5, hop: 0, lean: 0.08, head: 0.1, step: 0.45, a: [30, -100], b: [4, -64] },
    SIT = { roll: 0.42, lie: 0.35, crouch: 1.7, hop: 0, lean: -0.1, head: -0.12, step: 0.3, a: [34, -52], b: [4, -64] },
    GASP = {
      roll: 1.24,
      lie: 0.9,
      crouch: 0.7,
      hop: 1,
      lean: -0.22,
      head: -0.4,
      step: 0.6,
      a: [-86, -118],
      b: [6, -70],
    },
    DEAD = { roll: 1.62, lie: 1, crouch: 0.15, hop: 0, lean: 0.04, head: 0.3, step: 0.25, a: [44, -128], b: [34, -58] };
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1),
    ease = k => k * k * (3 - 2 * k),
    inn = k => k * k;
  function mix(p, q, k) {
    const at = (u, v) => u + (v - u) * k,
      out = {};
    for (const key in p)
      out[key] = key === 'a' || key === 'b' ? p[key].map((u, i) => at(u, q[key][i])) : at(p[key], q[key]);
    return out;
  }
  /** Through `keys`, a list of [second, pose, easing], at t. */
  function along(keys, t) {
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const [t0, p] = keys[i],
      [t1, q, how] = keys[i + 1];
    return mix(p, q, (how || ease)(seg(t, t0, t1)));
  }
  /** The small bounce of a body that hit the ground at `at`. */
  function bounce(p, t, at) {
    const k = seg(t, at, at + 0.26);
    if (k > 0 && k < 1) {
      p.hop += Math.sin(Math.PI * k) * 6;
      p.roll -= Math.sin(Math.PI * k) * 0.12;
    }
    return p;
  }
  /** Knocked down: the blow throws them back, the knees go, they topple. */
  function knocked(t) {
    const p = along([[0, STAND], [0.16, REEL], [0.5, KNEEL], [0.64, KNEEL], [0.92, LIE, inn], [9, LIE]], t); // prettier-ignore
    p.mood = 'hurt';
    return bounce(p, t, 0.92);
  }
  /** Dying: short breaths, a try to get up every few seconds, a cough. All of it weaker as `left` (1 to 0) runs out. */
  function dying(t, left) {
    const p = mix(LIE, LIE, 0),
      breath = Math.sin(t * (2 + left * 3.2)),
      turn = (t % 5) / 5,
      push = Math.sin(Math.PI * seg(turn, 0.1, 0.48)) * (0.15 + left * 0.85),
      cough = turn > 0.66 && turn < 0.84 ? Math.sin(t * 34) * (0.3 + left * 0.7) : 0,
      shake = Math.sin(t * 41) * push;
    p.lean += breath * 0.035 + cough * 0.05 - push * 0.16;
    p.head += breath * 0.03 + cough * 0.09 - push * 0.3 + (1 - left) * 0.14;
    p.roll -= push * 0.3 - shake * 0.012;
    p.crouch += push * 0.5 + cough * 0.06;
    p.step += Math.sin(t * 1.3) * 0.12 * left + push * 0.3;
    p.a = [p.a[0] - push * 14 + shake * 1.5, p.a[1] - push * 72 + breath];
    p.b = [p.b[0] + breath * 1.5 + cough * 3, p.b[1] + breath];
    p.mood = cough || push > 0.35 || (left < 0.2 && turn > 0.5) ? 'hurt' : 'low health';
    return p;
  }
  /** Lifted: propped up further the longer they are held. */
  function lifted(p, k) {
    const q = mix(p, SIT, ease(k));
    q.mood = k > 0.45 ? 'low health' : p.mood;
    return q;
  }
  /** The end for someone lying there: one last breath with a hand to the sky, and it falls. */
  function lastBreath(t) {
    const p = along([[0, LIE], [0.6, GASP], [1.05, GASP], [1.38, DEAD, inn], [9, DEAD]], t); // prettier-ignore
    if (t < 1.05) p.a[0] += Math.sin(t * 38) * 2.5 * seg(t, 0.2, 0.7);
    p.mood = t < 0.3 ? 'hurt' : t < 1.1 ? 'low health' : 'death';
    return bounce(p, t, 1.38);
  }
  /** The end for the last one standing: to the knees, a moment there, then over. */
  function lastStand(t) {
    const p = along([[0, STAND], [0.18, REEL], [0.55, KNEEL], [1.35, KNEEL], [1.72, DEAD, inn], [9, DEAD]], t); // prettier-ignore
    if (t > 0.55 && t < 1.35) {
      const k = Math.sin(Math.PI * seg(t, 0.55, 1.35));
      p.roll -= k * 0.12;
      p.head -= k * 0.5; // looks up once
    }
    p.mood = t < 0.6 ? 'hurt' : t < 1.4 ? 'low health' : 'death';
    return bounce(p, t, 1.72);
  }

  /** Draw m in a pose, with the ground under the middle of the body at (x, y, z). `a` is the way it falls. */
  function paint(m, x, y, z, a, pose, alpha) {
    const s = toScreenZ(x, y, z),
      right = Math.cos(a) - Math.sin(a) >= 0 ? 1 : -1,
      nearer = Math.cos(a) + Math.sin(a) > 0 ? 1 : -1, // towards the camera: the head comes to lie lower
      u = Dolls.scale,
      own = { face: m.face, previewMotion: m.previewMotion };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.34)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 2 * ZS, (9 + 15 * pose.lie) * ZS, (5 + 2 * pose.lie) * ZS, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(s.x - right * 84 * u * pose.lie, s.y - pose.hop * ZS - (4 + 5 * nearer) * pose.lie * ZS);
    ctx.rotate(right * (pose.roll + 0.2 * nearer * pose.lie));
    const p = toScreen(m.x, m.y);
    ctx.translate(-p.x, -p.y);
    try {
      // three quarters to the camera, so the face can be read
      if (pose.roll > 0.12 || pose.crouch > 1) m.face = right > 0 ? 0 : Math.PI / 2;
      m.fallPose = {
        crouch: pose.crouch,
        mood: pose.mood,
        step: pose.step,
        lean: right * pose.lean,
        head: right * pose.head,
        follow: right * (pose.head * 0.5 - pose.lean),
      };
      Dolls.prepare(m);
      const hand = ([hx, hy], side) => Dolls.hand(m, { x: p.x + right * hx * u, y: p.y + hy * u }, side);
      hand(pose.b, -right);
      Dolls.body(m, 30 * ZS);
      hand(pose.a, right);
    } finally {
      m.fallPose = null;
      m.face = own.face;
      ctx.restore();
    }
  }
  /** What they held flies out of the hand and lies beside them. `at` is where they stood. */
  function weaponDown(m, at, a, t, alpha) {
    const id = (m.hand === 'weapon' || m.hand === 'secondary') && m.eq[m.hand];
    if (!id || !IT[id]) return;
    const s = toScreenZ(at.x, at.y, at.z || 0),
      small = IT[id].shape === 'book' ? 0.45 : 0.8, // in proportion to the body, not to be picked up
      k = seg(t, 0.12, 0.62),
      out = a + Math.PI * 0.6;
    if (t < 0.12) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(s.x, s.y);
    ctx.scale(small, small);
    ctx.translate(-s.x, -s.y);
    drawFloorItem({
      item: id,
      x: at.x + Math.cos(out) * 0.95 * k,
      y: at.y + Math.sin(out) * 0.95 * k,
      z: (at.z || 0) + (1 - k) * 0.6 + Math.sin(Math.PI * k) * 0.5,
      a: a + (1 - k) * 9,
      rest: k >= 1,
    });
    ctx.restore();
  }
  function drawDown(d) {
    const m = d.m,
      t = DOWN.time - d.t,
      a = d.a ?? 0;
    groundRing(m.x, m.y, m.z || 0, 0.7, '#e14b4b', d.t / DOWN.time, 2);
    if (d.held) groundRing(m.x, m.y, m.z || 0, 0.85, '#7fe3ff', d.p / DOWN.hold, 4);
    weaponDown(m, d.at || m, a, t, 1);
    let pose = t < FALL.knock ? knocked(t) : dying(t - FALL.knock, clamp(d.t / DOWN.time, 0, 1));
    if (t >= FALL.knock && t < FALL.knock + 0.4) {
      const mood = pose.mood;
      pose = mix(knocked(FALL.knock), pose, ease((t - FALL.knock) / 0.4));
      pose.mood = mood;
    }
    if (d.p > 0) pose = lifted(pose, clamp(d.p / DOWN.hold, 0, 1));
    paint(m, m.x, m.y, m.z || 0, a, pose, 1);
  }
  function drawLast(f) {
    const t = f.dur - f.t,
      alpha = clamp(f.t / FALL.fade, 0, 1);
    weaponDown(f.m, f, f.a, f.down ? 9 : t, alpha);
    paint(f.m, f.x, f.y, f.z, f.a, f.down ? lastBreath(t) : lastStand(t), alpha);
  }
  return {
    /** Sort the fallen among the living (js/12-render.js). */
    queue() {
      for (const d of downed) dpush(d.m.x + d.m.y - 0.1).held = { fallen: d };
      for (const f of fx)
        if (f.kind === 'memberfall' && !(f.m.hp > 0) && !downed.some(d => d.m === f.m))
          dpush(f.x + f.y - 0.1).held = { fallen: f };
    },
    draw: o => (o.kind === 'memberfall' ? drawLast(o) : drawDown(o)),
  };
})();
