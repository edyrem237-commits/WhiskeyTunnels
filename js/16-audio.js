// Game side of the sound system (the manager itself is js/sound.js, shared with the editor).
// sfx(id, at) plays a sound; game code calls it where things happen. audioFrame() runs once per frame for
// everything that is a state rather than an event: the listener position, footsteps, ambience, the zombie horde beds,
// the firewall loop, and UI sounds for panels opening and closing.
WT_SND.init();
WT_SND.user = Object.assign({ master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 }, SET.vol || {});

/** Play sound id; `at` (anything with x and y in tiles) makes it positional. Leave `at` out for UI sounds. */
function sfx(id, at, o) {
  if (typeof attractMutesSfx === 'function' && attractMutesSfx()) return;
  if (typeof captionCue === 'function') captionCue(id, at);
  if (at && typeof stealthSound === 'function') stealthSound(id, at);
  if (at) return WT_SND.play(id, at.x, at.y, o);
  return WT_SND.play(id, undefined, undefined, o);
}
/** Idle noises: an enemy rolls a timer and makes its idle sound when it runs out (zombie groans, skeleton rattles). */
function idleSound(e, dt) {
  e.idleT = (e.idleT ?? 1 + WT_noise() * AUD.idleMax) - dt;
  if (e.idleT > 0) return;
  e.idleT = AUD.idleMin + WT_noise() * (AUD.idleMax - AUD.idleMin);
  if (e.zombie) sfx('zombie_groan', e);
  else if (e.b.undead && e.aggro) sfx('skeleton_rattle', e);
}

// horde beds: tuning for zombie waves
const AUD = {
  idleMin: 4, // seconds between an enemy's idle noises
  idleMax: 12,
  nearRadius: 7, // zombies this close feed the near bed
  farRadius: 50, // ...and these the far bed
  nearFull: 14, // zombie count that makes a bed full volume
  farFull: 80,
  hordeEvery: 0.2, // seconds between horde counts
  stepDistance: 1.15, // tiles per step, about 0.36s at knight walking speed
  crouchStep: 0.45, // footstep volume while crouching...
  runStep: 1.3, // ...and while sprinting
  headStand: 2.1, // height of the head, for brushing low leaves
  headCrouch: 1.25,
  leafReach: [1.15, 1.5], // tiles from a trunk's middle where its crown can brush you (crown radius, held in this range)
  ambEvery: [5, 14], // seconds between random environment sounds (animals, drips...)
  ambDist: [9, 18], // how far away (tiles) they play, in a random direction
  ambSurface: ['amb_bird', 'amb_bird', 'amb_crow', 'amb_owl', 'amb_wolf', 'amb_leaves'], // repeats = more often
  ambDungeon: ['amb_drip', 'amb_drip', 'amb_rumble', 'amb_creak'],
};
const aud = {
  hordeT: 0,
  near: 0,
  far: 0,
  farPan: 0,
  ambT: 3,
  hand: '',
  ctrl: null,
  prev: {
    inv: false,
    held: false,
    prop: false,
    skills: false,
    radial: false,
    mem: false,
    book: false,
    build: false,
    rh: -1,
    hh: -1,
  },
};

// Count only distance covered by walking, excluding knockback, teleports and walking into a wall.
// A step is the sound of the ground, plus a rustle when there is greenery at the feet or leaves at head height.
function walkSound(m, distance) {
  m.stride += distance;
  if (m.stride < AUD.stepDistance) return;
  m.stride %= AUD.stepDistance;
  const volume = m.crouch ? AUD.crouchStep : m.sprint ? AUD.runStep : 1;
  sfx(groundStepSound(m), undefined, { volume });
  for (const id of rustleSounds(m)) sfx(id, undefined, { volume: m.sprint ? AUD.runStep : 1 });
}
/** The footstep for the ground under m. */
function groundStepSound(m) {
  const tx = Math.floor(m.x),
    ty = Math.floor(m.y);
  if (m.inWater) return 'step_water';
  if (deckAt(tx, ty)) return 'step_wood';
  if (dungeonDecor.some(o => o.kind === 'debris' && tx === o.x && ty === o.y)) return 'step_rubble';
  const t = tileAt(tx, ty);
  if (t === 3 || t === 4 || t === 5 || t === 9 || isDungeonUnderground()) return 'step_stone';
  const b = biomeNameAt(tx, ty);
  if (t === 13 || t === 14 || b === 'ash') return 'step_ash';
  if (b === 'snow') return 'step_snow';
  if (b === 'desert') return 'step_sand';
  if (b === 'field' || t === 12) return 'step_dirt';
  return 'step_grass';
}
/** Rustles for m: the plant on its tile, and the closest tree or sapling whose leaves reach it. */
function rustleSounds(m) {
  const tx = Math.floor(m.x),
    ty = Math.floor(m.y),
    low = m.crouch || m.sliding ? '_crouch' : '',
    out = [];
  if (isDungeonUnderground() || tx < 0 || ty < 0 || tx >= MW || ty >= MH) return out;
  const plant = flora && plantKindAt(ty * MW + tx);
  if (plant && !m.inWater) {
    const kind = plant === PLANTS.wheat ? 'wheat' : plant.tall ? 'tall' : plant.flower ? 'flowers' : 'grass';
    out.push('rustle_' + kind + low);
  }
  const leaves = leavesAt(m);
  if (leaves) out.push(leaves + low);
  return out;
}
/**
 * 'rustle_leaves' or 'rustle_needles' when a crown hangs where m's body is: m is within the crown's reach of the
 * trunk, and the lowest leaves are no higher than m's head (lower while crouching). Saplings count when stepped in.
 */
function leavesAt(m) {
  const tx = Math.floor(m.x),
    ty = Math.floor(m.y),
    head = (m.z || 0) + (m.crouch || m.sliding ? AUD.headCrouch : AUD.headStand);
  if (tileAt(tx, ty) === 10) return 'rustle_leaves';
  let found = null,
    best = Infinity;
  for (let y = ty - 2; y <= ty + 2; y++)
    for (let x = tx - 2; x <= tx + 2; x++) {
      if (tileAt(x, y) !== 2 || !flora) continue;
      const T = treeKindAt(y * MW + x);
      if (!T) continue;
      const size = TREE_SIZES[floraVariant(x, y, TREE_SIZES.length)],
        reach = clamp(T.crownWidth * 0.5 * size, AUD.leafReach[0], AUD.leafReach[1]),
        d = Math.hypot(m.x - x - 0.5, m.y - y - 0.5);
      if (d > reach || d >= best || elevAt(x, y) + T.trunkHeight * size > head) continue;
      best = d;
      found = T.crown === 'cone' ? 'rustle_needles' : 'rustle_leaves';
    }
  return found;
}

// ---------- weather audio (recorded rain and wind loops through low-pass filters) with dungeon muffling ----------
const weatherAud = { rain: null, wind: null };
/** The running rain and wind loops, or null until audio is on and their recordings are loaded. */
function ensureWeatherNodes() {
  const S = WT_SND;
  if (!S.ctx || S.ctx.state !== 'running') return null;
  if (weatherAud.rain) return weatherAud;
  if (!S.buffers.weather_rain || !S.buffers.weather_wind) return null;
  weatherAud.rain = weatherLoop('weather_rain');
  weatherAud.wind = weatherLoop('weather_wind');
  return weatherAud;
}
function weatherLoop(id) {
  const ac = WT_SND.ctx,
    src = WT_SND.loopSource(id),
    filter = ac.createBiquadFilter(),
    gain = ac.createGain();
  filter.type = 'lowpass';
  gain.gain.value = 0;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  return { filter, gain };
}
function updateWeatherAudio() {
  const wt = weather ? weather.type : 'sunny';
  const rainAmt = weather && weather.rain > 0 ? weather.rain : 0;
  const underground = isDungeonUnderground();
  const sheltered = !!(typeof interior !== 'undefined' && interior);
  const muffled = underground || sheltered;
  const active = state === 'play' && (wt === 'rainy' || wt === 'thunder' || wt === 'windy');
  let lowpassHz = wt === 'windy' ? 950 : wt === 'thunder' ? 12000 : 9000;
  const rainPeak = wt === 'thunder' ? 0.17 : wt === 'rainy' ? 0.12 : 0;
  let targetGain = rainPeak ? rainPeak * (0.42 + 0.58 * rainAmt) : 0;
  let windTarget = wt === 'windy' ? 0.085 : wt === 'thunder' ? 0.045 : wt === 'rainy' ? 0.015 : 0;
  let windHz = wt === 'windy' ? 2200 : 1400;
  if (underground) {
    lowpassHz = 360;
    targetGain *= 0.38;
    windTarget *= 0.25;
    windHz = 190;
  } else if (sheltered) {
    lowpassHz = Math.min(lowpassHz, 1200);
    targetGain *= 0.5;
    windTarget *= 0.35;
    windHz = Math.min(windHz, 800);
  }
  if (!active) {
    targetGain = 0;
    windTarget = 0;
  }
  const vol = (WT_SND.user.master ?? 1) * (WT_SND.user.ambience ?? 1);
  weatherAudioState.active = active;
  weatherAudioState.type = wt;
  weatherAudioState.muffled = muffled;
  weatherAudioState.lowpassHz = lowpassHz;
  weatherAudioState.gain = targetGain * vol;
  const nodes = ensureWeatherNodes();
  if (!nodes) return;
  const now = WT_SND.ctx.currentTime;
  nodes.rain.filter.frequency.setTargetAtTime(lowpassHz, now, 0.15);
  nodes.rain.gain.gain.setTargetAtTime(targetGain * vol, now, 0.15);
  nodes.wind.filter.frequency.setTargetAtTime(windHz, now, 0.35);
  nodes.wind.gain.gain.setTargetAtTime(windTarget * vol, now, 0.25);
}
function playWeatherThunder(muffled) {
  if (typeof captionCue === 'function') captionCue('thunder');
  WT_SND.play(muffled ? 'thunder_muffled' : 'thunder');
}
function playPageTurnSfx() {
  if (typeof captionCue === 'function') captionCue('page');
  WT_SND.play('page_turn');
}
function audioFrame(dt) {
  updateWeatherAudio();
  const S = WT_SND;
  if (!S.ctx || S.ctx.state !== 'running') return;
  S.setMusic(musicSlot());
  if (typeof attractMutesSfx === 'function' && attractMutesSfx()) {
    S.stopLoops();
    return;
  }
  if (state !== 'play' || !ctrl) {
    S.stopLoops();
    return;
  }
  S.setListener(ctrl.x, ctrl.y);
  // ambience
  const surface = !isDungeonUnderground();
  S.setLoop('amb_surface', surface ? 1 : 0);
  S.setLoop('amb_dungeon', surface ? 0 : 1);
  // Ready an item or weapon.
  if (aud.ctrl === ctrl && ctrl.hand !== aud.hand)
    sfx(ctrl.hand === 'heal' || ctrl.hand === 'instrument' ? 'ready_item' : 'draw_weapon');
  aud.ctrl = ctrl;
  aud.hand = ctrl.hand;
  // random environment sounds from somewhere around you: animals in the forest, drips and rumbles below
  aud.ambT -= dt;
  if (aud.ambT <= 0) {
    aud.ambT = AUD.ambEvery[0] + WT_noise() * (AUD.ambEvery[1] - AUD.ambEvery[0]);
    const list = surface ? AUD.ambSurface : AUD.ambDungeon,
      a = WT_noise() * Math.PI * 2,
      r = AUD.ambDist[0] + WT_noise() * (AUD.ambDist[1] - AUD.ambDist[0]);
    sfx(list[Math.floor(WT_noise() * list.length)], { x: ctrl.x + Math.cos(a) * r, y: ctrl.y + Math.sin(a) * r });
  }
  // horde beds: count zombies near and far (and which way the far ones are), a few times a second
  aud.hordeT -= dt;
  if (aud.hordeT <= 0) {
    aud.hordeT = AUD.hordeEvery;
    let n = 0,
      f = 0,
      px = 0;
    const R1 = AUD.nearRadius ** 2,
      R2 = AUD.farRadius ** 2;
    for (const e of ents) {
      if (!e.zombie || e.hp <= 0) continue;
      const dx = e.x - ctrl.x,
        dy = e.y - ctrl.y,
        d = dx * dx + dy * dy;
      if (d < R1) n++;
      else if (d < R2) {
        f++;
        px += S.panOf(e.x, e.y);
      }
    }
    aud.near = Math.min(1, n / AUD.nearFull);
    aud.far = Math.min(1, Math.sqrt(f / AUD.farFull));
    aud.farPan = f ? px / f : 0;
  }
  const surgeBed = typeof waveSurge !== 'undefined' && waveSurge ? waveSurge.bed : 1;
  S.setLoop('horde_near', Math.min(1, aud.near * surgeBed));
  S.setLoop('horde_far', Math.min(1, aud.far * surgeBed), aud.farPan);
  // firewall: louder with more fire close by
  let fire = 0,
    fpan = 0;
  for (const z of zones)
    for (const p of z.pts) {
      const d = Math.hypot(p.x - ctrl.x, p.y - ctrl.y);
      if (d < 14) {
        const w = 1 - d / 14;
        fire += w;
        fpan += S.panOf(p.x, p.y) * w;
      }
    }
  S.setLoop('firewall', Math.min(1, fire / 12), fire ? fpan / fire : 0);
  bardAudio();
  // UI: panels opening and closing, hovering radial slots, picking up and putting down items
  const P = aud.prev,
    now = {
      inv: invOpen,
      held: !!held,
      prop: !!openProp,
      skills: skillsOpen,
      radial: !!radial,
      orders: !!orderMenu,
      mem: memOpen,
      book: !!book,
      build: buildOn,
      scores: scoresOpen,
      rh: radial ? radial.hover : -1,
      hh: healRad ? healRad.hover : -1,
    };
  if (now.prop && !P.prop) sfx('container_open');
  else if (now.inv !== P.inv) sfx(now.inv ? 'ui_open' : 'ui_close');
  for (const k of ['skills', 'radial', 'orders', 'mem', 'book', 'build', 'scores'])
    if (now[k] !== P[k] && !(k === 'radial' && now.mem)) sfx(now[k] ? 'ui_open' : 'ui_close');
  if (now.held !== P.held && invOpen) sfx(now.held ? 'inv_pick' : 'inv_place');
  if ((now.rh !== P.rh && now.rh >= 0) || (now.hh !== P.hh && now.hh >= 0)) sfx('ui_hover');
  aud.prev = now;
}

/** Which music slot fits now. A wave fight falls back to the waves slot when it has no track. */
function musicSlot() {
  if (state === 'menu' || state === 'attract') return 'music_menu';
  if (state !== 'play' && state !== 'dead') return null;
  if (wavesMode())
    return wphase === 'fight' && WT_SND.hasMusic('music_wave_fight') ? 'music_wave_fight' : 'music_waves';
  return !isDungeonUnderground() ? 'music_surface' : 'music_dungeon';
}

// menu and settings buttons click
addEventListener(
  'click',
  e => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (t && t.closest && t.closest('button, a.btn')) WT_SND.click();
  },
  true
);
