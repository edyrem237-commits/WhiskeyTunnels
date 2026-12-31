// The bard: instruments that make everyone nearby fight better. Numbers: `bard` in data/defaults.json.
//   song    hold to play for `songSeconds`; then everyone in range has its buff for `songLasts` seconds
//   rhythm  the buff lasts only while it is played, and right click is an accent that shoves enemies back
// A member carries at most one song and one rhythm (m.tunes.song, m.tunes.rhythm), so nothing stacks.
// m.playing is a performance under way. The player's lasts while the button is held; a companion's (auto) while aiBard
// asks for it again every frame. The piano is a building piece of Zombie Waves (js/06-build.js): a rhythm for a bard who
// sits down at it (m.playing.seat), which goes on by itself until they get up. An instrument is an entry in `bard.instruments`, a drawing in INSTRUMENT_ART and a
// sound slot 'bard_<id>' in data/sounds.json, silent until the designer gives it a file.

/** @type {string[]} */
const TUNES = Object.keys(D.bard.instruments);
/** @type {string[]} the ones a bard carries */
const INSTRUMENTS = TUNES.filter(id => id !== 'piano');
const BARD_FIGHT = 2.5; // seconds a companion bard keeps to the blade once enemies are on them
const BARD_RUN = 3; // seconds of sprinting before a companion bard takes out the fife
const BUFF_TEXT = {
  guard: v => Math.round(v * 100) + '% less damage taken',
  quick: v => Math.round(v * 100) + '% faster attacks',
  power: v => Math.round(v * 100) + '% more damage',
  pace: v => Math.round(v * 100) + '% faster movement',
  thrift: v => Math.round(v * 100) + '% lower stamina, mana and ink costs',
  reach: v => Math.round(v * 100) + '% longer range',
};

/** The piano m is playing, or null. */
const seatOf = m => (m.playing && m.playing.seat) || null;
const isBard = m => !!m && m.cid === 'bard' && !m.classless;
/** @returns {any} */
const instrumentOf = m =>
  (seatOf(m) && D.bard.instruments.piano) || D.bard.instruments[m.instrument] || D.bard.instruments[INSTRUMENTS[0]];
const tuneRange = m =>
  (seatOf(m) ? D.bard.instruments.piano.range : D.bard.range) + (hasSpike(m) ? SPK().bardRange || 0 : 0);
/** How much of a buff m has from music right now, 0 for none. */
function tuneOf(m, buff) {
  let v = 0;
  if (m && m.tunes)
    for (const k in m.tunes) {
      const t = m.tunes[k];
      const I = D.bard.instruments[t.id];
      if (t.t > 0 && (I.buff === buff || I.also === buff)) v = Math.max(v, I.amount);
    }
  return v;
}
/** How much farther m's shots and spells go under the trumpet, and by how much less their swings do. */
const shotReach = m => 1 + tuneOf(m, 'reach');
const armReach = m => 1 + tuneOf(m, 'reach') * D.bard.meleeReachShare;
const inkCostOf = (m, ink) => Math.round(ink * (1 - tuneOf(m, 'thrift')) * 10) / 10;
/** The instrument that gives a buff. */
const instrumentFor = buff => INSTRUMENTS.find(id => D.bard.instruments[id].buff === buff);
/** Is m under music that `bard` played? */
const helpedBy = (m, bard) =>
  !!m && m !== bard && !!m.tunes && isBard(bard) && Object.values(m.tunes).some(t => t.t > 0 && t.by === bard);
const playingWalk = m => {
  if (m.hand === 'instrument' || m.playing) {
    let k = m.playing ? D.bard.instruments[m.playing.id].walk : D.bard.instruments[m.instrument]?.walk || 1;
    if (m.playing && !seatOf(m) && pathHas(m, 'lightFeet')) k = Math.max(1, k);
    if (typeof traitAdd === 'function') k *= 1 + traitAdd(m, 'playWalk');
    return k;
  }
  return 1;
};
const hearers = m => party.filter(p => p.hp > 0 && dist(p, m) <= tuneRange(m));

/** A song takes the place of the old one. A rhythm waits until the one before it stops, so two bards don't fight over it. */
function giveTune(m, kind, id, seconds, by) {
  const had = (m.tunes ||= {})[kind];
  if (kind === 'rhythm' && had && had.t > 0 && had.by !== by) return;
  if (had && had.id !== id) fadeTune(m, had);
  m.tunes[kind] = { id, t: seconds, by };
}

/** E or the wheel: take out an instrument, or change to the next one (step -1: the one before). */
function nextInstrument(m, step = 1) {
  if (m.hp <= 0 || m.stunT > 0 || m.atk || buildOn || invOpen) return;
  stopPlaying(m);
  const at = INSTRUMENTS.indexOf(m.instrument);
  const id =
    m.hand === 'instrument'
      ? INSTRUMENTS[(at + step + INSTRUMENTS.length) % INSTRUMENTS.length]
      : INSTRUMENTS[Math.max(0, at)];
  readyHand(m, 'instrument');
  m.instrument = id;
  say(m, instrumentOf(m).name, '#e9e4d4', 0.7);
}
function startPlaying(m, auto = false) {
  if (m.playing || m.hp <= 0 || m.stunT > 0 || m.atk) return;
  if (!m.instrument) m.instrument = INSTRUMENTS[0];
  m.hand = 'instrument';
  m.blocking = false;
  m.playing = { id: m.instrument, t: 0, heard: 0, auto, keep: true };
  if (instrumentOf(m).kind === 'song' && hasTune(m.instrument)) sfx('bard_' + m.instrument, m);
}
function stopPlaying(m) {
  if (!m.playing) return;
  const back = m.playing.auto || m.playing.seat;
  m.playing = null;
  if (back && m.hand === 'instrument') m.hand = 'weapon';
}
/** A hard hit breaks a song off. A rhythm goes on. */
function breakSong(m, dmg) {
  if (D.bard.instruments[m.playing.id].kind !== 'song' || dmg <= m.maxhp * D.bard.breakShare) return;
  stopPlaying(m);
  say(m, 'Song broken', '#ff6b6b', 0.8);
}
/** The player's playing ends with the button, and with anything that takes the hands or the eyes away. */
const playingOver = (m, p) =>
  m.hp <= 0 ||
  m.stunT > 0 ||
  m.hand !== 'instrument' ||
  (p.seat && !seatHolds(m, p.seat)) ||
  (p.auto
    ? !m.ai || !p.keep
    : m !== ctrl || !(p.seat || mouse.l) || (p.seat && !!inputDir()) || buildOn || invOpen || !!dialogue);

function updateBard(m, dt) {
  if (m.tunes) for (const k in m.tunes) if ((m.tunes[k].t -= dt) <= 0) delete m.tunes[k];
  m.runT = m.sprint ? Math.min(4, (m.runT || 0) + dt) : Math.max(0, (m.runT || 0) - dt * 3);
  if (!isBard(m)) return;
  if (m.accentCd > 0) m.accentCd -= dt;
  if (m.bladeT > 0) m.bladeT -= dt;
  const p = m.playing;
  if (!p) {
    if (m.ai && m.hand === 'instrument') m.hand = 'weapon'; // the AI took over a bard who was holding one
    return;
  }
  if (playingOver(m, p)) return stopPlaying(m);
  p.keep = false;
  if (p.seat) Object.assign(m, stoolOf(p.seat), { face: pianoFace(p.seat), vx: 0, vy: 0 });
  p.t += dt;
  if ((p.heard -= dt) <= 0) {
    p.heard = 0.5;
    stealthNoise(m, D.bard.noise);
  }
  const I = D.bard.instruments[p.id];
  if (I.kind === 'rhythm')
    for (const o of hearers(m))
      giveTune(o, 'rhythm', p.id, 0.3 + (pathHas(m, 'fadingNote') ? PSK().fadingNote.seconds : 0), m);
  else if (p.t >= D.bard.songSeconds) {
    for (const o of hearers(m)) {
      const lasts = D.bard.songLasts + (typeof traitAdd === 'function' ? traitAdd(m, 'songExtend') : 0);
      giveTune(o, 'song', p.id, lasts, m);
      texts.push({ x: o.x, y: o.y, z: 1.5, s: I.name, c: I.color, t: 1 });
    }
    fx.push({ kind: 'ring', x: m.x, y: m.y, r: tuneRange(m), t: 0.5, c: I.color });
    m.lastSong = p.id;
    if (m === ctrl) say(m, BUFF_TEXT[I.buff](I.amount) + ', ' + D.bard.songLasts + 's', '#f0ede4', 1.6);
    stopPlaying(m);
  }
}

// ---------- the piano ----------
const stoolOf = f => (f.turn ? { x: f.x, y: f.y + 0.74 } : { x: f.x + 0.74, y: f.y });
const pianoFace = f => (f.turn ? -Math.PI / 2 : Math.PI);
/** Still at the keys: the piano stands and nothing has knocked them off the stool. */
const seatHolds = (m, f) => forts.includes(f) && dist(m, stoolOf(f)) < 0.5 && airZ(m) < 0.1;
/** Why m can't sit down at a finished piano, or ''. */
function seatTaken(m, f) {
  const s = stoolOf(f),
    on = fortOn(Math.floor(s.x), Math.floor(s.y));
  if (party.some(p => p !== m && seatOf(p) === f)) return 'Someone is playing';
  if (solidAt(s.x, s.y) || (on && fortStands(on)) || Math.abs(groundZ(s) - fortBase(f)) > 0.3)
    return 'No room at the keys';
  return '';
}
function sitDown(m, f, auto = false) {
  stopPlaying(m);
  if (m.hp <= 0 || m.stunT > 0 || m.atk) return false;
  Object.assign(m, stoolOf(f), { hand: 'instrument', blocking: false, crouch: false, sliding: false, vx: 0, vy: 0 });
  m.playing = { id: 'piano', t: 0, heard: 0, auto, keep: true, seat: f };
  return true;
}
/** The nearest finished piano within reach of m. */
const pianoBy = m => forts.find(f => f.kind === 'piano' && f.built && dist(m, stoolOf(f)) < D.bard.pianoReach);
/** The interact key: sit down at the piano, or get up from it. */
function pianoInteract(m) {
  if (seatOf(m)) {
    stopPlaying(m);
    return true;
  }
  const f = !buildOn && isBard(m) && pianoBy(m);
  if (!f) return false;
  const no = seatTaken(m, f);
  if (no) say(m, no, '#8c8578', 0.8);
  else sitDown(m, f);
  return true;
}
/** A piano a companion can get to: close to them and to you, free, and with no enemy at it. */
const pianoFor = m =>
  forts.find(f => {
    if (f.kind !== 'piano' || !f.built) return false;
    if (seatOf(m) === f) return dist(f, ctrl) < tuneRange(m);
    const s = stoolOf(f);
    return (
      dist(m, s) < 8 &&
      dist(f, ctrl) < D.bard.instruments.piano.range * 0.7 &&
      !seatTaken(m, f) &&
      los(m.x, m.y, s.x, s.y) &&
      !enemiesNear(s.x, s.y, 2.5).length
    );
  });
/** What the piano can do for whoever stands beside it. */
function drawPianoLabel() {
  if (!ctrl || !forts.length || buildOn || seatOf(ctrl)) return;
  const f = pianoBy(ctrl);
  if (f && isBard(ctrl)) label(f.x, f.y, 58 * ZS, '[' + keyName(KB.interact) + '] PLAY', '#e9e4d4');
}

/** Seconds from the nearest beat of a rhythm. */
function offBeat(p) {
  const b = D.bard.beat,
    k = p.t % b;
  return Math.min(k, b - k);
}
/** Right click in a rhythm: shove back whoever is close, harder on the beat. Returns true when it went off. */
function bardAccent(m) {
  const p = m.playing,
    A = D.bard.accent;
  if (!p || D.bard.instruments[p.id].kind !== 'rhythm') return false;
  if (m.accentCd > 0) {
    if (m === ctrl) say(m, 'Accent: ' + Math.ceil(m.accentCd) + 's', '#8c8578', 0.6);
    return false;
  }
  const good = offBeat(p) <= A.beatWindow,
    k = good ? A.onBeat : 1;
  m.accentCd = A.cooldown;
  for (const e of enemiesNear(m.x, m.y, A.range)) {
    if (!los(m.x, m.y, e.x, e.y)) continue;
    const a = Math.atan2(e.y - m.y, e.x - m.x),
      heft = e.boss ? 0 : e.b.ai === 'heavy' || e.type === 'zombie_armored' ? 0.4 : 1;
    let push = A.push * k;
    if (typeof traitAdd === 'function' && traitAdd(m, 'accentExecute') && e.maxhp > 0 && e.hp / e.maxhp < 0.3)
      push *= 1 + traitAdd(m, 'accentExecute');
    e.kx += Math.cos(a) * push * heft;
    e.ky += Math.sin(a) * push * heft;
    if (heft === 1) e.stunT = Math.max(e.stunT || 0, A.stun * k);
    e.aggro = true;
  }
  fx.push({ kind: 'ring', x: m.x, y: m.y, r: A.range * (good ? 1.2 : 1), t: 0.35, c: '#f0ede4' });
  if (good && typeof traitAdd === 'function' && traitAdd(m, 'wardOnBeat')) {
    const w = traitAdd(m, 'wardOnBeat');
    for (const o of hearers(m)) if (o !== m) addBuff(o, 'ward', w, w, m);
  }
  pathAccent(m, good);
  if (m === ctrl) {
    say(m, good ? 'On the beat!' : 'Accent', '#f0ede4', 0.7);
    joltCamera(good ? 3 : 1.5);
  }
  sfx('block', m);
  return true;
}
const accentWait = m => (m.accentCd > 0 ? ' ' + Math.ceil(m.accentCd) : '');

// ---------- companions ----------
/**
 * A companion bard renews the song before enemies arrive (the lute when someone is badly hurt, else the protoguitar),
 * plays the fife while you keep sprinting with no enemy near, plays the snare drum while two or more others are fighting in range,
 * shoves off whoever gets close, and otherwise fights with the blade. True when the music took this frame.
 */
function aiBard(m, sp, dt) {
  if (!m.rts || m.rts.allowed.music === false || m.bladeT > 0) return false;
  if (stealthOn() && stealthQuiet()) return false; // not a note until the fighting starts
  const foe = nearestFoe(m, 14);
  if (m.atk) return false;
  if (!foe) {
    const fife = instrumentFor('pace');
    if (m.playing && m.playing.id !== fife) stopPlaying(m);
    if (ctrl.runT > (m.playing ? 0 : BARD_RUN)) {
      if (!m.playing) {
        m.instrument = fife;
        startPlaying(m, true);
      }
      if (m.playing) m.playing.keep = true;
    }
    return false; // keep up with the party while playing
  }
  const near = dist(foe, m),
    others = hearers(m).filter(p => p !== m),
    song = instrumentFor(hearers(m).some(p => p.hp < p.maxhp / 2) ? 'guard' : 'power'),
    rhythm = instrumentFor('quick'),
    old = p => !(p.tunes && p.tunes.song && p.tunes.song.t > 4);
  let want = null;
  if (m.playing && D.bard.instruments[m.playing.id].kind === 'song')
    want = m.playing.id; // finish it
  else if (near > 2.5 && (old(m) || others.some(old))) want = song;
  else if (others.length >= 2) want = rhythm;
  if (!want) return false;
  if (
    near < 1.8 &&
    !(
      m.playing &&
      (m.playing.id === rhythm || m.playing.seat) &&
      (bardAccent(m) || m.accentCd > D.bard.accent.cooldown - 1)
    )
  ) {
    m.bladeT = BARD_FIGHT; // too close to play: the blade for a while
    return false;
  }
  const piano = want === rhythm && pianoFor(m);
  if (piano) {
    const s = stoolOf(piano),
      d = dist(m, s);
    if (seatOf(m) !== piano) {
      if (d < 0.6) return sitDown(m, piano, true);
      stopPlaying(m);
      m.blocking = false;
      m.face = Math.atan2(s.y - m.y, s.x - m.x);
      moveBody(m, Math.cos(m.face) * sp * dt, Math.sin(m.face) * sp * dt);
      return true;
    }
    m.playing.keep = true;
    return true;
  }
  if (m.playing && m.playing.id !== want) stopPlaying(m);
  if (!m.playing) {
    m.instrument = want;
    startPlaying(m, true);
    if (!m.playing) return false;
  }
  m.playing.keep = true;
  m.blocking = false;
  const a = Math.atan2(foe.y - m.y, foe.x - m.x);
  m.face = a;
  if (dist(m, ctrl) > tuneRange(m) * 0.6) stepFlow(m, nextP, sp * dt);
  else if (near < 3.5) moveBody(m, -Math.cos(a) * sp * dt, -Math.sin(a) * sp * dt);
  return true;
}

// ---------- sound ----------
/** Has the designer given this instrument a tune? */
const hasTune = id => !!(WT_SND.buffers['bard_' + id] || []).length;
/** Rhythms are loops, as loud as the closest bard playing one. */
function bardAudio() {
  for (const id of TUNES) {
    if (D.bard.instruments[id].kind !== 'rhythm') continue;
    let best = 0,
      pan = 0;
    for (const m of party) {
      if (!m.playing || m.playing.id !== id) continue;
      const v = m === ctrl ? 1 : WT_SND.atten(m.x, m.y);
      if (v > best) {
        best = v;
        pan = m === ctrl ? 0 : WT_SND.panOf(m.x, m.y);
      }
    }
    if (best && hasTune(id) && !WT_SND.loops['bard_' + id]) captionCue('bard_' + id);
    WT_SND.setLoop('bard_' + id, best, pan);
  }
}

// ---------- looks ----------
// Drawn round the middle of the instrument, about 40 units to a body's height; `t` is seconds of playing (0 at rest).
// Each returns where the two hands go: [right, left].
const INSTRUMENT_ART = {
  lute(t) {
    const strum = t ? Math.sin(t * 13) * 3 : 0;
    ctx.save();
    ctx.rotate(-0.42);
    facet([[2, -1.7], [19, -1.3], [19, 1.3], [2, 1.7]], '#6b4527', 1); // prettier-ignore
    facet([[18, -1.8], [24, -5], [25.5, -2.6], [19.5, 1.6]], '#4b2f1c', 1); // prettier-ignore
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.bezierCurveTo(2, -8, -13, -10, -14.5, 0);
    ctx.bezierCurveTo(-13, 10, 2, 8, 6, 0);
    ctx.fillStyle = '#b9763a';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, -0.6);
    ctx.bezierCurveTo(1, -6.8, -12, -8.4, -13.3, -0.6);
    ctx.closePath();
    ctx.fillStyle = '#dba463';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-3.5, 0, 2.3, 0, Math.PI * 2);
    ctx.fillStyle = '#3a2316';
    ctx.fill();
    ctx.fillRect(-11.5, -3, 1.4, 6);
    ctx.strokeStyle = '#f0e6cf';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (const y of [-0.9, 0, 0.9]) {
      ctx.moveTo(-11, y * 1.4);
      ctx.lineTo(19, y * 0.8);
    }
    ctx.stroke();
    ctx.restore();
    return [[-7, 5.5 + strum], [13, -4]]; // prettier-ignore
  },
  snare(t) {
    const hit = k => (t ? Math.max(0, Math.cos(((t / D.bard.beat) * 2 + k) * Math.PI)) : 0.6);
    facet([[-9, -2], [9, -2], [9, 6], [-9, 6]], '#a8453b', 1.1); // prettier-ignore
    ctx.beginPath();
    ctx.ellipse(0, 6, 9, 3, 0, 0, Math.PI);
    ctx.fillStyle = '#a8453b';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.stroke();
    ctx.strokeStyle = '#ecdcb6';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(-9 + i * 3, i % 2 ? 7.6 : 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -2, 9.4, 3.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#efe6d2';
    ctx.fill();
    ctx.strokeStyle = '#8c6a3a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const hands = [];
    for (const [side, k] of [
      [-1, 0],
      [1, 1],
    ]) {
      // prettier-ignore
      const up = hit(k) * 6,
        hx = side * 11,
        hy = -6 - up * 0.5;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(side * 1.5, -2.5 - up);
      ctx.stroke();
      ctx.strokeStyle = '#d8b27a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      hands.push([hx, hy]);
    }
    return hands;
  },
  protoguitar(t) {
    const strum = t ? Math.sin(t * 16) * 3 : 0;
    ctx.save();
    ctx.rotate(-0.34);
    facet([[2, -1.5], [21, -1.2], [21, 1.2], [2, 1.5]], '#7a4a28', 1); // prettier-ignore
    facet([[20.5, -2], [26, -2.6], [26, 2.6], [20.5, 2]], '#3a2316', 1); // prettier-ignore
    // a waisted body, held together with iron
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.bezierCurveTo(5, -7.5, -2, -7, -4, -4.6);
    ctx.bezierCurveTo(-7, -10.5, -17, -9, -17, 0);
    ctx.bezierCurveTo(-17, 9, -7, 10.5, -4, 4.6);
    ctx.bezierCurveTo(-2, 7, 5, 7.5, 5, 0);
    ctx.fillStyle = '#a8432f';
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-3, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#2a1a12';
    ctx.fill();
    facet([[-13.5, -4], [-11.5, -4], [-11.5, 4], [-13.5, 4]], '#8d939b', 0.6); // prettier-ignore
    ctx.strokeStyle = '#e8e2d2';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    for (const y of [-0.9, 0, 0.9]) {
      ctx.moveTo(-12, y * 1.5);
      ctx.lineTo(21, y * 0.8);
    }
    ctx.stroke();
    ctx.restore();
    return [[-6, 5 + strum], [15, -4]]; // prettier-ignore
  },
  fife(t) {
    const tap = t ? Math.sin(t * 15) * 0.8 : 0;
    ctx.save();
    ctx.translate(0, -20);
    ctx.rotate(0.12);
    facet([[-5, -1.9], [23, -1.9], [23, 1.9], [-5, 1.9]], '#d9b27a', 1); // prettier-ignore
    facet([[-5.4, -2.2], [-3.4, -2.2], [-3.4, 2.2], [-5.4, 2.2]], '#d8b25a', 0.6); // prettier-ignore
    facet([[21.4, -2.2], [23.4, -2.2], [23.4, 2.2], [21.4, 2.2]], '#d8b25a', 0.6); // prettier-ignore
    ctx.fillStyle = '#2a1a12';
    for (const x of [-1, 11, 12.5, 14, 15.5, 17]) {
      ctx.beginPath();
      ctx.arc(x, -0.3, 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return [[17, -9 + tap], [8, -10 - tap]]; // prettier-ignore
  },
  protosax(t) {
    const sway = t ? Math.sin(t * 5) * 0.06 : 0;
    const tube = (w, c) => {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(-1, -11);
      ctx.lineTo(3, -11.5);
      ctx.quadraticCurveTo(4.6, -11, 4.6, -8);
      ctx.lineTo(5.5, 6);
      ctx.quadraticCurveTo(7, 12, 11.5, 9);
      ctx.lineTo(13, 4);
      ctx.stroke();
    };
    ctx.save();
    ctx.rotate(sway);
    ctx.lineCap = ctx.lineJoin = 'round';
    tube(5, ink);
    tube(3.2, '#c79a3e');
    facet([[11, 5], [15, 5.8], [18, -1.5], [10, -2.6]], '#e0b654', 1.1); // prettier-ignore
    facet([[-3.4, -11.8], [-0.4, -12], [-0.4, -10], [-3.4, -10]], '#2a1a12', 0.6); // prettier-ignore
    ctx.fillStyle = '#f0dfae';
    for (const y of [-5, -2, 1, 4]) {
      ctx.beginPath();
      ctx.arc(5.2 + y * 0.05, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return [[7, 3.5], [3, -4]]; // prettier-ignore
  },
  // only for the chip on a card: the real one is a building piece
  piano() {
    facet([[-14, -9], [14, -9], [14, 11], [-14, 11]], '#6b3f2a', 1.2); // prettier-ignore
    facet([[-10, -6], [10, -6], [10, -1], [-10, -1]], '#8a5638', 0.8); // prettier-ignore
    facet([[-15, 1], [15, 1], [15, 6], [-15, 6]], '#efe8d6', 1); // prettier-ignore
    ctx.fillStyle = '#1c1512';
    for (const x of [-11, -7, 0, 4, 8]) ctx.fillRect(x, 1, 2, 3);
    return [[-6, 4], [6, 4]]; // prettier-ignore
  },
  trumpet(t) {
    const press = t ? Math.sin(t * 12) * 0.7 : 0;
    ctx.save();
    ctx.translate(0, -19);
    ctx.rotate(-0.1);
    const loop = (w, c) => {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(-3, 0);
      ctx.lineTo(17, 0);
      ctx.moveTo(4, 0);
      ctx.quadraticCurveTo(1, 5, 5, 5);
      ctx.lineTo(12, 5);
      ctx.quadraticCurveTo(16, 5, 13, 0);
      ctx.stroke();
    };
    loop(3, ink);
    loop(1.7, '#d9ae45');
    facet([[16, -1.2], [20, -2.2], [23.5, -5], [23.5, 5], [20, 2.2], [16, 1.2]], '#edc95e', 1.1); // prettier-ignore
    facet([[-4.5, -1.6], [-2.8, -1], [-2.8, 1], [-4.5, 1.6]], '#d9ae45', 0.7); // prettier-ignore
    for (const x of [6.5, 8.7, 10.9]) facet([[x - 0.8, -3], [x + 0.8, -3], [x + 0.8, 4], [x - 0.8, 4]], '#c0933a', 0.6); // prettier-ignore
    ctx.restore();
    return [[9, -15 + press], [4, -13]]; // prettier-ignore
  },
};
/** The instrument in the hands of a member who holds one. pass: behind or in front of the body. */
function drawInstrument(o, h, pass) {
  const seat = seatOf(o);
  if (seat) {
    // the hands on the keys, taking turns
    if (pass !== 'back') return;
    const z = (o.z || 0) + (seat.d.height * ZS * 0.5) / Z_PX;
    for (const side of [-1, 1]) {
      const run = Math.sin(o.playing.t * 5 + side) * 0.06 + side * 0.17,
        q = toScreenZ(seat.x + (seat.turn ? run : 0.24), seat.y + (seat.turn ? 0.24 : run), z),
        tap = Math.max(0, Math.sin((o.playing.t / D.bard.beat) * Math.PI * 2 + side * 1.57)) * 3;
      Dolls.hand(o, { x: q.x, y: q.y - tap }, side);
    }
    return;
  }
  if ((pass === 'back') !== behind(o, o.face, 1)) return;
  const id = o.instrument || INSTRUMENTS[0],
    p = toScreen(o.x, o.y),
    [dx, dy] = Dolls.offset(o, 1, h * 0.4),
    side = Math.cos(o.face) < Math.sin(o.face) ? -1 : 1, // which way they face on screen
    k = h / 40,
    x = p.x + dx + side * 2 * k,
    y = p.y + dy - h * 0.4;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side * k, k);
  const hands = INSTRUMENT_ART[id](o.playing ? o.playing.t : 0);
  ctx.restore();
  hands.forEach(([hx, hy], i) => Dolls.hand(o, { x: x + hx * side * k, y: y + hy * k }, i ? -1 : 1));
}
/** On the ground: how far the music reaches and its beat. Over the head: how far along a song is. */
function drawTunes() {
  for (const m of party) {
    const p = m.playing;
    if (!p || m.hp <= 0) continue;
    const I = D.bard.instruments[p.id],
      z = m.z || 0;
    if (m === ctrl) groundRing(m.x, m.y, z, tuneRange(m), I.color, 0, 1.5);
    const s = toScreenZ(m.x, m.y, z),
      top = s.y - 62 * ZS;
    if (I.kind === 'rhythm') {
      const k = (p.t % D.bard.beat) / D.bard.beat; // closes in on the beat
      if (m === ctrl) groundRing(m.x, m.y, z, 0.6 + (1 - k) * 0.9, m.accentCd > 0 ? '#77736a' : '#f0ede4', 0, 2);
    } else {
      ctx.fillStyle = UI.face;
      ctx.fillRect(s.x - 23, top - 1, 46, 7);
      ctx.fillStyle = I.color;
      ctx.fillRect(s.x - 22, top, 44 * clamp(p.t / D.bard.songSeconds, 0, 1), 5);
    }
    // two notes drifting up, a beat apart
    ctx.save();
    ctx.font = 'bold ' + Math.round(15 * ZS) + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = I.color;
    for (const lag of [0, 0.5]) {
      const k = (p.t / (D.bard.beat * 2) + lag) % 1;
      ctx.globalAlpha = Math.sin(k * Math.PI);
      ctx.fillText('♪', s.x + (lag ? 16 : -16) * ZS + Math.sin(k * 5) * 4, s.y - (30 + k * 30) * ZS);
    }
    ctx.restore();
  }
}
/** Beside a member's card: the song and the rhythm they are under. */
function drawTuneChips(m, x, y) {
  if (!m.tunes) return;
  if (mode === 'waves' && m.infection > 0) x += 118;
  for (const kind of ['song', 'rhythm', 'linger']) {
    const t = m.tunes[kind];
    if (!t) continue;
    const I = D.bard.instruments[t.id],
      w = kind === 'rhythm' ? 30 : 54;
    drawSlate(x, y, w, 24, I.color);
    ctx.save();
    ctx.translate(x + 15, y + 12);
    ctx.scale(0.72, 0.72);
    INSTRUMENT_ART[t.id](0);
    ctx.restore();
    if (kind !== 'rhythm') {
      ctx.textAlign = 'left';
      ctx.fillStyle = UI.paper;
      ctx.font = uiText(12, true);
      ctx.fillText(Math.ceil(t.t) + 's', x + 29, y + 16);
    }
    x += w + 4;
  }
}
/** The key line above the hotbar. */
function bardHint(m) {
  const K = a => keyName(KB[a]);
  if (seatOf(m)) return K('block') + ' accent   ' + K('interact') + ' or walk: stand up';
  if (m.hand !== 'instrument') return K('ability') + ' take out an instrument';
  const I = instrumentOf(m);
  return (
    (I.kind === 'song' ? 'hold LMB ' + D.bard.songSeconds + 's' : 'hold LMB   ' + K('block') + ' accent') +
    '   ' +
    K('ability') +
    ' or wheel next   ' +
    K('mainWeapon') +
    ' blade'
  );
}
