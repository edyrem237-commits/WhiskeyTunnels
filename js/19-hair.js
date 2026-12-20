// Hairstyle and palette registry; volumetric meshes are built in js/23-avatar.js.
const HAIR_COLORS = {
  black: '#1d1b1a',
  dark_brown: '#3b2718',
  brown: '#6b4423',
  auburn: '#8e3b22',
  ginger: '#c4622d',
  blonde: '#d9b45a',
  ash_blonde: '#cfc39a',
  silver: '#bdb8ad',
  white: '#e6e1d3',
  dark_blue: '#2b3a55',
};
const HAIR_COLOR_IDS = Object.keys(HAIR_COLORS);

const HAIR_STYLES = {
  m_spiky: { label: 'Spiky', group: 'male' },
  m_swept: { label: 'Messy / side-swept', group: 'male' },
  m_slick: { label: 'Slicked back', group: 'male' },
  m_curtain: { label: 'Curtain bangs', group: 'male' },
  m_ponytail: { label: 'Short ponytail / wolf', group: 'male' },
  f_twintails: { label: 'Twin-tails', group: 'female' },
  f_long: { label: 'Long straight', group: 'female' },
  f_ponytail: { label: 'High ponytail', group: 'female' },
  f_bob: { label: 'Bob + ahoge', group: 'female' },
  f_braid: { label: 'Side braid / side-tail', group: 'female' },
};
const HAIR_IDS = Object.keys(HAIR_STYLES);
const hairIdsFor = group => HAIR_IDS.filter(id => group === 'all' || HAIR_STYLES[id].group === group);
// Which styles a gender offers: Female / Male get their own five, Unspecified and Nonbinary get all ten.
const hairGroupFor = gender => (gender === 'Female' ? 'female' : gender === 'Male' ? 'male' : 'all');

// Deterministic defaults so every party member shows hair right away.
const HAIR_DEFAULTS = {
  female: ['f_bob', 'f_long', 'f_ponytail', 'f_twintails', 'f_braid'],
  male: ['m_spiky', 'm_swept', 'm_slick', 'm_curtain', 'm_ponytail'],
  all: ['m_spiky', 'f_twintails', 'm_swept', 'f_long', 'm_slick', 'f_ponytail'],
};
const HAIR_DEFAULT_COLORS = ['dark_brown', 'blonde', 'black', 'auburn', 'silver', 'ginger'];
function defaultHair(gender, index) {
  const list = HAIR_DEFAULTS[hairGroupFor(gender)];
  return list[index % list.length];
}
const defaultHairColor = index => HAIR_DEFAULT_COLORS[index % HAIR_DEFAULT_COLORS.length];

// The style a member wears: its own choice if valid, otherwise the default for its gender and party slot.
function hairOf(o) {
  if (o.hair && HAIR_STYLES[o.hair]) return o.hair;
  const i = Math.max(0, party.indexOf(o));
  return defaultHair(o.gender, i);
}
function hairColorOf(o) {
  if (o.hairColor && HAIR_COLORS[o.hairColor]) return HAIR_COLORS[o.hairColor];
  const i = Math.max(0, party.indexOf(o));
  return HAIR_COLORS[defaultHairColor(i)];
}
// Step to the next style in the member's gender group (used by pickers and tests).
function cycleHair(o, dir = 1) {
  const list = hairIdsFor(hairGroupFor(o.gender));
  const i = list.indexOf(hairOf(o));
  o.hair = list[(i + dir + list.length) % list.length];
  return o.hair;
}

// Intercardinal isometric facing quadrant: the body/head prism is viewed diagonally (45 deg), so its 4 faces point
// down-right ('se', +x), down-left ('sw', +y), up-right ('ne', -y) and up-left ('nw', -x) on screen.
function hairView(face) {
  const fx = Math.cos(face) - Math.sin(face), // screen x of the facing direction (iso)
    fy = Math.cos(face) + Math.sin(face); // screen y
  if (fy >= -1e-9) return fx >= -1e-9 ? 'se' : 'sw';
  return fx >= -1e-9 ? 'ne' : 'nw';
}

// ---------- walk bob ----------
// Party members bob up and down while walking, driven by the same stride counter that plays the footstep sound
// (walkSound in js/16-audio.js): the foot lands (bob 0) exactly when a step plays, and the body is highest
// half-way between steps.
const BOB = {
  height: 6, // px at ZS = 1 (about 8 px on screen), placeholder tuning
  settle: 14, // how quickly (1/s) the bob eases back to 0 after stopping
};
function updateWalkBob(m, dt, walked, strideBefore) {
  if (m.team !== 'party') return;
  const step = AUD.stepDistance;
  // AI companions do not play footsteps, but keep the same stride counter so they bob at the same cadence
  if (m.ai && walked > 0) m.stride = ((m.stride || 0) + walked) % step;
  const advanced = m.ai ? walked > 0.0005 : m.stride !== strideBefore;
  if (advanced) {
    const phase = ((m.stride || 0) % step) / step; // 0 right after a footstep
    m.bob = BOB.height * ZS * Math.sin(Math.PI * phase);
    m.bobWalk = true;
  } else if (m.bob) {
    m.bob *= Math.exp(-BOB.settle * dt);
    if (m.bob < 0.05) m.bob = 0;
    m.bobWalk = false;
  }
}
const bobOf = o => (o.team === 'party' && o.bob) || 0;
