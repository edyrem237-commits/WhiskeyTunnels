// Captions: the sounds you can hear, listed bottom right, like Minecraft's subtitles (Settings > Sound and music).
// An arrow points the way a sound comes from. With AI detection on, each caption is stamped with who made the sound.

/** Short names. A sound missing here uses its label; interface clicks have no caption. */
const CAPTION_NAMES = {
  knock: 'Knocking',
  swing: 'Sword swings',
  swing_sword: 'Sword swings',
  swing_dagger: 'Dagger slashes',
  swing_axe: 'Axe swings',
  swing_mace: 'Mace swings',
  swing_bayonet: 'Bayonet thrusts',
  swing_staff: 'Staff swings',
  swing_book: 'Tome swings',
  hit_flesh: 'Blow lands',
  hit_bone: 'Bone cracks',
  block: 'Block',
  parry: 'Parry',
  hurt: 'Party member hurt',
  enemy_death: 'Enemy dies',
  member_fall: 'Party member falls',
  step_grass: 'Footsteps',
  step_stone: 'Footsteps on stone',
  step_water: 'Wading',
  step_wood: 'Footsteps on wood',
  step_snow: 'Footsteps in snow',
  step_sand: 'Footsteps on sand',
  step_dirt: 'Footsteps on earth',
  step_ash: 'Footsteps in ash',
  step_rubble: 'Footsteps on rubble',
  bard_lute: 'Lute plays',
  bard_snare: 'Snare drum plays',
  bard_protoguitar: 'Protoguitar plays',
  bard_fife: 'Fife plays',
  bard_protosax: 'Protosax plays',
  bard_trumpet: 'Trumpet plays',
  bard_piano: 'Piano plays',
  rustle_grass: 'Grass rustling',
  rustle_grass_crouch: 'Grass rustling',
  rustle_tall: 'Tall grass rustling',
  rustle_tall_crouch: 'Tall grass rustling',
  rustle_wheat: 'Wheat rustling',
  rustle_wheat_crouch: 'Wheat rustling',
  rustle_flowers: 'Flowers rustling',
  rustle_flowers_crouch: 'Flowers rustling',
  rustle_leaves: 'Leaves rustling',
  rustle_leaves_crouch: 'Leaves rustling',
  rustle_needles: 'Branches rustling',
  rustle_needles_crouch: 'Branches rustling',
  draw_weapon: 'Weapon drawn',
  ready_item: 'Item readied',
  winded: 'Out of breath',
  cast_fire: 'Fire spell',
  cast_water: 'Water spell',
  cast_air: 'Air spell',
  cast_earth: 'Earth spell',
  fireball_boom: 'Explosion',
  glyph_draw: 'Quill scratching',
  glyph_light: 'Light glyph',
  glyph_dark: 'Dark glyph',
  clerical: 'Healing magic',
  burst_tick: 'Glyph point hit',
  burst_miss: 'Glyph point missed',
  no_mana: 'Spell fizzles',
  enemy_windup: 'Enemy winds up',
  arrow_shot: 'Arrow shot',
  bow_shot: 'Bow shot',
  mage_bolt: 'Skeleton mage casts',
  zombie_groan: 'Zombie groans',
  zombie_attack: 'Zombie attacks',
  zombie_death: 'Zombie dies',
  skeleton_rattle: 'Skeleton rattles',
  chop: 'Chopping',
  tree_fall: 'Tree falls',
  plant: 'Seed planted',
  build_place: 'Building',
  build_remove: 'Piece removed',
  build_denied: 'Cannot build here',
  fort_hit: 'Fortification hit',
  fort_break: 'Fortification breaks',
  ballista: 'Ballista fires',
  container_open: 'Container opens',
  heal_item: 'Healing',
  descend: 'Descending',
  wave_start: 'Wave starts',
  wave_clear: 'Wave cleared',
  level_up: 'Level up',
  coin: 'Coins',
  musket_shot: 'Musket shot',
  musket_cock: 'Musket cocks',
  musket_snap: 'Musket snaps',
  powder_pour: 'Powder pours',
  ramrod: 'Ramrod',
  splash_in: 'Splash',
  jump: 'Jump',
  land: 'Landing',
  land_water: 'Splash landing',
  slide: 'Sliding',
  amb_bird: 'Bird sings',
  amb_crow: 'Crow caws',
  amb_owl: 'Owl hoots',
  amb_wolf: 'Wolf howls',
  amb_leaves: 'Leaves rustle',
  amb_drip: 'Water drips',
  amb_rumble: 'Distant rumble',
  amb_creak: 'Creaking',
  horde_near: 'Horde close by',
  horde_far: 'Horde in the distance',
  firewall: 'Fire burns',
  // cued by name in loopCaptions() and js/16-audio.js
  rain: 'Rain',
  wind: 'Wind',
  thunder: 'Thunder',
  page: 'Page turns',
};
const CAPTION_TIME = 3000, // ms on screen
  CAPTION_MAX = 6;
/** By name: { id, side, until }. */
const captions = new Map();
const captionBox = el('div', { id: 'captions', 'aria-live': 'polite', hidden: true });
document.body.append(captionBox);
let captionSig = '';

/** A sound was made. `at` (x, y in tiles) says where; too far away to hear means no caption. */
function captionCue(id, at) {
  if (!SET.captions || state !== 'play') return;
  const d = (WT_SND.defs.sounds || {})[id];
  if (d && (d.bus === 'ui' || d.bus === 'music')) return;
  let side = '';
  if (at && ctrl) {
    if (Math.hypot(at.x - ctrl.x, at.y - ctrl.y) >= (WT_SND.mix.maxDistance || 24)) return;
    const across = at.x - at.y - (ctrl.x - ctrl.y); // left to right on screen
    side = across < -2 ? '<' : across > 2 ? '>' : '';
  }
  const name = CAPTION_NAMES[id] || (d && d.label) || id;
  captions.delete(name); // newest at the bottom
  captions.set(name, { id, side, until: performance.now() + CAPTION_TIME });
  while (captions.size > CAPTION_MAX) captions.delete(captions.keys().next().value);
  drawCaptions();
}
/** Sounds that go on: kept listed for as long as they are heard. */
function loopCaptions() {
  if (!SET.captions || state !== 'play' || !ctrl || editOn) return;
  const keep = (id, at) => {
    const c = captions.get(CAPTION_NAMES[id]);
    if (c) c.until = performance.now() + CAPTION_TIME;
    else captionCue(id, at);
  };
  const w = weather && weather.type;
  if (w === 'rainy' || w === 'thunder') keep('rain');
  if (w === 'windy') keep('wind');
  if (aud.near > 0.05) keep('horde_near');
  else if (aud.far > 0.05) keep('horde_far');
  const fire = zones.flatMap(z => z.pts).find(p => Math.hypot(p.x - ctrl.x, p.y - ctrl.y) < 14);
  if (fire) keep('firewall', fire);
}
function drawCaptions() {
  const now = performance.now();
  for (const [name, c] of captions) if (c.until < now) captions.delete(name);
  const show = SET.captions && state === 'play' && captions.size > 0 && !settingsOpen() && !editOn;
  captionBox.hidden = !show;
  if (!show) return;
  // stay above the dialogue box
  captionBox.style.bottom = (dialogue && dialogue.kind === 'talk' ? VH - dialogueBox().y + 30 : 44) + 'px';
  const rows = [...captions].map(([name, c]) => ({
    name,
    side: c.side,
    o: SET.aiDetect ? (CAPTION_WEATHER.has(c.id) ? originOf('weather') : soundOrigin(c.id)) : null,
  }));
  const sig = JSON.stringify(rows.map(r => [r.name, r.side, r.o && r.o.origin]));
  if (sig === captionSig) return placeCaptions();
  captionSig = sig;
  captionBox.replaceChildren(
    ...rows.map(r =>
      el(
        'div',
        {},
        el('i', {}, r.side === '<' ? '‹' : ''),
        el('span', {}, r.name),
        el('i', {}, r.side === '>' ? '›' : ''),
        r.o && originBadge(r.o)
      )
    )
  );
  placeCaptions();
}
/** Step left of the AI detection panel when the two would cover each other (small screen, or a dialogue box). */
function placeCaptions() {
  captionBox.style.right = '14px';
  if (originPanel.hidden) return;
  if (captionBox.getBoundingClientRect().top < originPanel.getBoundingClientRect().bottom + 4)
    captionBox.style.right = originPanel.offsetWidth + 20 + 'px';
}
const CAPTION_WEATHER = new Set(['rain', 'wind', 'thunder', 'page']);
setInterval(() => {
  loopCaptions();
  drawCaptions();
}, 200);
