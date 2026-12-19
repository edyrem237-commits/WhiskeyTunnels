// Game side of the sound system (the manager itself is js/sound.js, shared with the editor).
// sfx(id, at) plays a sound; game code calls it where things happen. audioFrame() runs once per frame for
// everything that is a state rather than an event: the listener position, footsteps, ambience, the zombie horde beds,
// the firewall loop, and UI sounds for panels opening and closing.
WT_SND.init();
WT_SND.user = Object.assign({ master: 1, sfx: 1, ui: 1, ambience: 1, music: 1 }, SET.vol || {});

/** Play sound id; `at` (anything with x and y in tiles) makes it positional. Leave `at` out for UI sounds. */
function sfx(id, at, o) {
  if (at) return WT_SND.play(id, at.x, at.y, o);
  return WT_SND.play(id, undefined, undefined, o);
}
/** Idle noises: an enemy rolls a timer and makes its idle sound when it runs out (zombie groans, skeleton rattles). */
function idleSound(e, dt) {
  e.idleT = (e.idleT ?? 1 + Math.random() * AUD.idleMax) - dt;
  if (e.idleT > 0) return;
  e.idleT = AUD.idleMin + Math.random() * (AUD.idleMax - AUD.idleMin);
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
  stepEvery: 0.36, // footstep spacing while moving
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
  stepT: 0,
  ambT: 3,
  hand: '',
  ctrl: null,
  lx: 0,
  ly: 0,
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

function audioFrame(dt) {
  const S = WT_SND;
  if (!S.ctx || S.ctx.state !== 'running') return;
  S.setMusic(musicSlot());
  if (state !== 'play' || !ctrl) {
    S.stopLoops();
    return;
  }
  S.setListener(ctrl.x, ctrl.y);
  const W = wavesMode();
  // ambience
  const surface = W || depth === 0;
  S.setLoop('amb_surface', surface ? 1 : 0);
  S.setLoop('amb_dungeon', surface ? 0 : 1);
  // footsteps for the character you control
  const moved = Math.hypot(ctrl.x - aud.lx, ctrl.y - aud.ly);
  aud.lx = ctrl.x;
  aud.ly = ctrl.y;
  if (moved > 0.2 * dt && moved < 1) {
    aud.stepT -= dt;
    if (aud.stepT <= 0) {
      // stone floor, keep descent, stairs, road and dungeon floors sound like stone; the rest like grass and dirt
      const t = tileAt(Math.floor(ctrl.x), Math.floor(ctrl.y));
      sfx(t === 3 || t === 4 || t === 5 || t === 9 || depth > 0 ? 'step_stone' : 'step_grass');
      aud.stepT = AUD.stepEvery;
    }
  } else aud.stepT = 0.05;
  // weapon / healing item switch (keys 1 and 2) for the character you control
  if (aud.ctrl === ctrl && ctrl.hand !== aud.hand) sfx(ctrl.hand === 'heal' ? 'ready_item' : 'draw_weapon');
  aud.ctrl = ctrl;
  aud.hand = ctrl.hand;
  // random environment sounds from somewhere around you: animals in the forest, drips and rumbles below
  aud.ambT -= dt;
  if (aud.ambT <= 0) {
    aud.ambT = AUD.ambEvery[0] + Math.random() * (AUD.ambEvery[1] - AUD.ambEvery[0]);
    const list = surface ? AUD.ambSurface : AUD.ambDungeon,
      a = Math.random() * Math.PI * 2,
      r = AUD.ambDist[0] + Math.random() * (AUD.ambDist[1] - AUD.ambDist[0]);
    sfx(list[Math.floor(Math.random() * list.length)], { x: ctrl.x + Math.cos(a) * r, y: ctrl.y + Math.sin(a) * r });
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
  S.setLoop('horde_near', aud.near);
  S.setLoop('horde_far', aud.far, aud.farPan);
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
  // UI: panels opening and closing, hovering radial slots, picking up and putting down items
  const P = aud.prev,
    now = {
      inv: invOpen,
      held: !!held,
      prop: !!openProp,
      skills: skillsOpen,
      radial: !!radial,
      mem: memOpen,
      book: !!book,
      build: buildOn,
      rh: radial ? radial.hover : -1,
      hh: healRad ? healRad.hover : -1,
    };
  if (now.prop && !P.prop) sfx('container_open');
  else if (now.inv !== P.inv) sfx(now.inv ? 'ui_open' : 'ui_close');
  for (const k of ['skills', 'radial', 'mem', 'book', 'build'])
    if (now[k] !== P[k] && !(k === 'radial' && now.mem)) sfx(now[k] ? 'ui_open' : 'ui_close');
  if (now.held !== P.held && invOpen) sfx(now.held ? 'inv_pick' : 'inv_place');
  if ((now.rh !== P.rh && now.rh >= 0) || (now.hh !== P.hh && now.hh >= 0)) sfx('ui_hover');
  aud.prev = now;
}

/** Which music slot fits now. A wave fight falls back to the waves slot when it has no track. */
function musicSlot() {
  if (state === 'menu') return 'music_menu';
  if (state !== 'play' && state !== 'dead') return null;
  if (wavesMode())
    return wphase === 'fight' && WT_SND.hasMusic('music_wave_fight') ? 'music_wave_fight' : 'music_waves';
  return depth === 0 ? 'music_surface' : 'music_dungeon';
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
