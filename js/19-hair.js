// Placeholder anime hairstyles (3D) and the walk bob.
// Every hairstyle is a small 3D model made of flat-shaded boxes and pyramids, in the same hard-edged look as the
// bodies and weapons. Models are drawn with a tiny z-buffer rasterizer, so hair that is behind the head or body is
// really hidden and hair beside or in front of it (long hair over the shoulders, twin tails, braids) really shows.
// The rendered image is cached per style, view, colour and size, so a party costs one drawImage per member per frame.
//
// Head-local coordinates, in head half-widths: f runs forward (the face is at f = +1), r runs to the character's
// right, u runs up. The head cube spans f, r in [-1, 1] and u in [0, 2]; the body spans f, r in [-1.6, 1.6] below
// u = 0 (down to about u = -6 in game). The model turns in 90 degree steps with the facing quadrant, so it always
// lines up with the head prism.

// ---------- hair colours ----------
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
  // bright anime colours
  pink: '#f2a0b8',
  hot_pink: '#e8506a',
  crimson: '#c41e2e',
  orange: '#f07a1a',
  lemon: '#f2dc3c',
  lime: '#8fd23a',
  emerald: '#1f9a5a',
  teal: '#1f9e9a',
  sky_blue: '#6ec3f0',
  royal_blue: '#2f5fd8',
};
const HAIR_COLOR_IDS = Object.keys(HAIR_COLORS);

// ---------- model building blocks ----------
// box: f0..f1, r0..r1, u0..u1. t: true draws it in the darker tie/clip/ribbon shade.
/** @returns {any} */
const B = (f0, f1, r0, r1, u0, u1, t = false) => ({ k: 'box', f0, f1, r0, r1, u0, u1, t });
// pyramid spike: square base of half-size w centred at (f, r, u), apex at (f + df, r + dr, u + du)
/** @returns {any} */
const P = (f, r, u, w, df, dr, du, t = false) => ({ k: 'pyr', f, r, u, w, df, dr, du, t });
// mirror a list of parts to the other side of the head (r -> -r)
function mirrorR(parts) {
  return parts.map(p => (p.k === 'box' ? { ...p, r0: -p.r1, r1: -p.r0 } : { ...p, r: -p.r, dr: -p.dr }));
}
const both = parts => [...parts, ...mirrorR(parts)];
// hair shell over the head: crown, back, both sides and a blunt fringe. Lower edges are u heights.
function cap({ top = 2.25, back = 0.4, side = 0.9, fringe = 1.35, sideF = 0.35, w = 1.12 } = {}) {
  const parts = [
    B(-w, w, -w, w, 2, top),
    B(-w, -0.55, -w, w, back, 2),
    ...both([B(-0.55, sideF, w - 0.16, w, side, 2)]),
  ];
  if (fringe < 2) parts.push(B(0.98, w, -w, w, fringe, 2));
  return parts;
}
// pointed strands hanging from the fringe: list of [r, bottom u]
const fringeTips = (tips, w = 0.2) => tips.map(([r, u]) => P(1.05, r, 1.4, w, 0.02, 0, u - 1.4));
// long hair falling down the back, over the shoulders, ending in pointed tips at u = len (negative = down the body)
function longBack(len, half = 1.75) {
  const parts = [
    B(-1.3, -0.95, -1.12, 1.12, 0, 1.9), // nape
    B(-1.9, -0.95, -half + 0.1, half - 0.1, -0.1, 0.35), // over the shoulders
    B(-1.9, -1.6, -half, half, len + 0.4, 0.1), // down the back
  ];
  for (let i = 0; i < 5; i++) {
    const r = -half + 0.35 + (i * (2 * half - 0.7)) / 4;
    parts.push(P(-1.75, r, len + 0.4, 0.33, 0, 0, -0.7));
  }
  return parts;
}
// a lock that leaves the side of the head, lies over the shoulder and falls down the chest to u = len
function drape(len, r0 = 1.0, r1 = 1.4, tip = true) {
  const parts = [
    B(0.35, 0.95, r0, r1, 0, 1.9),
    B(0.35, 1.85, r0, r1, -0.05, 0.3),
    B(1.6, 1.85, r0, r1, len + 0.3, 0.3),
  ];
  if (tip) parts.push(P(1.72, (r0 + r1) / 2, len + 0.3, (r1 - r0) / 2, 0, 0, -0.55));
  return both(parts);
}
// braid: a column of plaits from u0 down to u1 at (f, r), with a tie at the end
function braid(f, r, u0, u1, w = 0.28, seg = 0.55) {
  const parts = [];
  let i = 0;
  for (let u = u0; u > u1 + 1e-6; u -= seg, i++) {
    const lo = Math.max(u1, u - seg),
      o = i % 2 ? 0.07 : -0.07;
    parts.push(B(f - w * 0.9, f + w * 0.9, r - w + o, r + w + o, lo, u));
  }
  parts.push(B(f - w * 0.7, f + w * 0.7, r - w * 0.8, r + w * 0.8, u1 - 0.25, u1, true));
  parts.push(P(f, r, u1 - 0.25, w * 0.7, 0, 0, -0.5));
  return parts;
}
// stepped wavy sheet down the back (each step shifts sideways a little)
function wavyBack(len, half = 1.75) {
  const parts = [B(-1.3, -0.95, -1.12, 1.12, 0, 1.9), B(-1.9, -0.95, -half + 0.1, half - 0.1, -0.1, 0.35)];
  let i = 0;
  for (let u = 0.1; u > len + 1e-6; u -= 1.2, i++) {
    const o = i % 2 ? 0.14 : -0.14;
    parts.push(B(-1.9 - (i % 2) * 0.08, -1.6, -half + o, half + o, Math.max(len, u - 1.2), u));
  }
  for (let i = 0; i < 5; i++) parts.push(P(-1.75, -half + 0.35 + (i * (2 * half - 0.7)) / 4, len, 0.33, 0, 0, -0.6));
  return parts;
}

// ---------- the hairstyles ----------
// The labels describe the cut only; no character names ship in game. Comments name the inspiration.
const HAIR_STYLES = {
  // ----- male -----
  m_spiky: {
    label: 'Spiky',
    group: 'male',
    parts: [
      ...cap({ back: 0.8, side: 1.1, fringe: 1.55, top: 2.3 }),
      P(0, 0, 2.2, 0.6, 0.1, 0, 1.6),
      P(-0.8, 0, 1.6, 0.55, -1.1, 0, 0.6),
      ...both([
        P(0.5, 0.55, 2.2, 0.5, 0.4, 0.7, 1.2),
        P(-0.5, 0.6, 2.2, 0.5, -0.6, 0.8, 1.0),
        P(0, 1.05, 1.5, 0.45, 0, 1.0, 0.3),
      ]),
      ...fringeTips([
        [-0.7, 0.95],
        [0, 1.05],
        [0.7, 0.95],
      ]),
    ],
  },
  m_swept: {
    label: 'Messy / side-swept',
    group: 'male',
    parts: [
      ...cap({ back: 0.7, side: 1.0, fringe: 1.5, top: 2.3 }),
      P(1.05, -0.6, 1.7, 0.3, 0.1, 1.5, -0.5),
      P(1.05, -0.1, 1.6, 0.3, 0.1, 1.3, -0.6),
      P(0.4, -0.5, 2.25, 0.4, 0.3, 0.9, 0.35),
      P(-0.4, -0.4, 2.25, 0.4, -0.2, 1.0, 0.4),
      P(-0.9, 0.3, 1.5, 0.35, -0.6, 0.4, -0.3),
    ],
  },
  m_slick: {
    label: 'Slicked back',
    group: 'male',
    parts: [
      ...cap({ back: 0.6, side: 1.1, fringe: 2, top: 2.35 }),
      B(0.6, 1.12, -1.12, 1.12, 2, 2.4),
      B(-1.3, -0.6, -1.0, 1.0, 1.2, 2.3),
      P(-1.2, 0, 1.8, 0.45, -0.6, 0, -0.3),
    ],
  },
  m_curtain: {
    label: 'Curtain bangs',
    group: 'male',
    parts: [
      ...cap({ back: 0.7, side: 0.9, fringe: 2, top: 2.3 }),
      ...both([B(0.98, 1.14, 0.08, 1.12, 1.15, 2.2), P(1.06, 0.9, 1.15, 0.2, 0, 0.1, -0.45)]),
    ],
  },
  m_ponytail: {
    label: 'Short ponytail / wolf',
    group: 'male',
    parts: [
      ...cap({ back: 0.3, side: 0.7, fringe: 1.4, top: 2.3 }),
      ...both([P(-0.8, 0.7, 0.4, 0.3, -0.2, 0.2, -0.5), P(-0.2, 1.05, 0.7, 0.25, 0, 0.15, -0.5)]),
      B(-1.25, -1.05, -0.32, 0.32, 0.9, 1.4, true),
      B(-1.6, -1.2, -0.28, 0.28, -0.2, 1.3),
      P(-1.4, 0, -0.2, 0.25, -0.05, 0, -0.5),
      ...fringeTips([
        [-0.55, 1.0],
        [0.3, 0.9],
      ]),
    ],
  },
  m_layered: {
    // Lelouch Lamperouge (Code Geass)
    label: 'Layered, chin-length',
    group: 'male',
    parts: [
      ...cap({ back: 0.3, side: 0.6, fringe: 1.2, top: 2.3 }),
      ...both([
        P(-0.9, 0.6, 0.3, 0.32, -0.05, 0, -0.55),
        P(-0.2, 1.06, 0.6, 0.28, 0, 0.05, -0.55),
        P(0.75, 0.85, 1.1, 0.25, 0.15, 0.05, -0.5),
      ]),
      P(-1.05, 0, 0.3, 0.35, -0.05, 0, -0.6),
      ...fringeTips([
        [-0.6, 0.55],
        [0.05, 0.7],
        [0.6, 0.6],
      ]),
    ],
  },
  m_undercut: {
    // Levi Ackerman (Attack on Titan)
    label: 'Undercut, centre part',
    group: 'male',
    parts: [
      ...cap({ back: 1.3, side: 1.3, fringe: 2, top: 2.3 }),
      B(-1.04, -0.55, -1.04, 1.04, 0.3, 1.3, true),
      ...both([B(-0.55, 0.4, 0.98, 1.04, 0.5, 1.3, true)]),
      ...both([B(0.98, 1.14, 0.1, 1.14, 1.05, 2.2), P(1.06, 0.95, 1.05, 0.18, 0, 0.05, -0.4)]),
    ],
  },
  m_messy: {
    // L Lawliet (Death Note)
    label: 'Messy, unkempt',
    group: 'male',
    parts: [
      ...cap({ back: 0.1, side: 0.5, fringe: 1.0, top: 2.35, w: 1.18 }),
      P(0.2, 0.2, 2.25, 0.4, 0.2, 0.3, 0.6),
      P(-0.5, -0.3, 2.25, 0.4, -0.5, -0.3, 0.55),
      ...both([
        P(0.4, 1.1, 1.7, 0.35, 0.2, 0.7, 0.1),
        P(-0.6, 1.1, 1.0, 0.35, -0.4, 0.6, -0.4),
        P(-1.1, 0.5, 0.4, 0.3, -0.5, 0.1, -0.5),
      ]),
      ...fringeTips([
        [-0.7, 0.6],
        [-0.15, 0.4],
        [0.45, 0.55],
        [0.85, 0.75],
      ]),
    ],
  },
  m_crop: {
    // Roronoa Zoro (One Piece)
    label: 'Short crop',
    group: 'male',
    parts: [...cap({ back: 0.9, side: 1.2, fringe: 1.85, top: 2.15, w: 1.07 })],
  },
  m_fluffy: {
    // Killua Zoldyck (Hunter x Hunter)
    label: 'Fluffy tufts',
    group: 'male',
    parts: [
      ...cap({ back: 0.5, side: 0.8, fringe: 1.3, top: 2.4, w: 1.22 }),
      P(0, 0, 2.3, 0.6, 0, 0, 0.7),
      ...both([
        P(0.55, 0.6, 2.3, 0.5, 0.25, 0.3, 0.5),
        P(-0.55, 0.6, 2.3, 0.5, -0.3, 0.35, 0.5),
        P(0, 1.15, 1.6, 0.5, 0, 0.6, 0.15),
        P(-0.6, 1.1, 0.9, 0.45, -0.2, 0.5, -0.3),
      ]),
      P(-1.15, 0, 1.4, 0.55, -0.6, 0, 0),
      ...fringeTips(
        [
          [-0.6, 0.85],
          [0, 0.95],
          [0.6, 0.85],
        ],
        0.3
      ),
    ],
  },
  m_braid: {
    // Edward Elric (Fullmetal Alchemist: Brotherhood)
    label: 'Long braid + ahoge',
    group: 'male',
    parts: [
      ...cap({ back: 0.7, side: 1.0, fringe: 1.6, top: 2.3 }),
      ...both([B(0.75, 1.14, 0.7, 1.14, 0.6, 2.1), P(0.95, 0.92, 0.6, 0.2, 0, 0, -0.4)]),
      P(0.6, 0.1, 2.3, 0.15, 0.4, -0.2, 1.0),
      B(-1.3, -1.0, -0.3, 0.3, 0.6, 1.4, true),
      B(-1.85, -1.2, -0.3, 0.3, 0.2, 0.9),
      ...braid(-1.75, 0, 0.3, -3.2, 0.26),
    ],
  },
  m_wavy: {
    // Gintoki Sakata (Gintama)
    label: 'Wavy perm',
    group: 'male',
    parts: [
      ...cap({ back: 0.6, side: 0.9, fringe: 1.4, top: 2.3, w: 1.18 }),
      B(-0.6, 0.2, -0.75, 0.05, 2.2, 2.55),
      B(0.15, 0.9, 0.1, 0.85, 2.2, 2.5),
      B(-1.1, -0.35, 0.2, 0.95, 2.15, 2.45),
      ...both([B(-0.8, 0.1, 1.1, 1.3, 1.0, 1.9), B(-1.3, -1.1, 0.2, 0.9, 0.8, 1.7)]),
      ...fringeTips(
        [
          [-0.6, 0.95],
          [0.1, 1.0],
          [0.7, 0.95],
        ],
        0.3
      ),
    ],
  },
  m_lowtail: {
    // Itachi Uchiha (Naruto)
    label: 'Low ponytail, long bangs',
    group: 'male',
    parts: [
      ...cap({ back: 0.6, side: 0.9, fringe: 1.7, top: 2.25 }),
      ...both([B(0.8, 1.14, 0.62, 1.14, -0.2, 1.95), P(0.97, 0.9, -0.2, 0.18, 0, 0, -0.4)]),
      B(-1.3, -1.0, -0.25, 0.25, 0.6, 1.0, true),
      B(-1.8, -1.2, -0.22, 0.22, 0.4, 0.9),
      B(-1.85, -1.6, -0.24, 0.24, -3.0, 0.5),
      P(-1.72, 0, -3.0, 0.22, 0, 0, -0.5),
    ],
  },
  m_upswept: {
    // Kakashi Hatake (Naruto)
    label: 'Tilted upswept',
    group: 'male',
    parts: [
      ...cap({ back: 0.8, side: 1.1, fringe: 1.4, top: 2.3 }),
      P(0.3, -0.3, 2.2, 0.55, 0.1, 0.9, 1.4),
      P(-0.4, -0.5, 2.2, 0.5, -0.3, 0.9, 1.2),
      P(0.5, 0.5, 2.1, 0.45, 0.2, 1.0, 0.8),
      P(-0.6, 0.5, 2.0, 0.45, -0.3, 1.1, 0.7),
      P(-1.0, 0, 1.5, 0.45, -0.6, 0.6, 0.4),
      ...fringeTips([
        [-0.5, 0.95],
        [0.4, 0.85],
      ]),
    ],
  },
  m_bald: {
    // Saitama (One Punch Man)
    label: 'Bald',
    group: 'male',
    parts: [],
  },
  // ----- female -----
  f_twintails: {
    label: 'Twin-tails',
    group: 'female',
    parts: [
      ...cap({ back: 0.6, side: 0.9, fringe: 1.35, top: 2.3 }),
      ...both([
        B(-0.3, 0.3, 1.1, 1.35, 1.35, 1.85, true),
        B(-0.3, 0.3, 1.3, 2.0, 1.35, 1.9),
        B(-0.35, 0.3, 1.65, 2.05, -2.9, 1.6),
        P(-0.02, 1.85, -2.9, 0.2, 0, 0, -0.6),
      ]),
      ...fringeTips([
        [-0.65, 0.95],
        [0, 1.05],
        [0.65, 0.95],
      ]),
    ],
  },
  f_long: {
    label: 'Long straight',
    group: 'female',
    parts: [
      ...cap({ back: 0.2, side: 0.2, fringe: 1.25, top: 2.25 }),
      ...both([B(0.55, 1.14, 0.98, 1.16, -0.2, 2)]),
      ...longBack(-3.6),
    ],
  },
  f_ponytail: {
    label: 'High ponytail',
    group: 'female',
    parts: [
      ...cap({ back: 0.6, side: 0.9, fringe: 1.35, top: 2.3 }),
      B(-1.25, -0.85, -0.3, 0.3, 1.9, 2.4, true),
      B(-1.75, -1.15, -0.35, 0.35, 1.7, 2.55),
      B(-1.95, -1.6, -0.38, 0.38, -2.4, 2.0),
      P(-1.78, 0, -2.4, 0.35, 0, 0, -0.6),
      ...fringeTips([
        [-0.6, 0.95],
        [0.1, 1.05],
        [0.65, 0.95],
      ]),
    ],
  },
  f_bob: {
    label: 'Bob + ahoge',
    group: 'female',
    parts: [
      ...cap({ back: -0.1, side: 0.05, fringe: 1.3, top: 2.3, sideF: 0.6, w: 1.2 }),
      P(0.3, 0, 2.3, 0.15, 0.5, 0.15, 1.0),
    ],
  },
  f_braid: {
    label: 'Side braid / side-tail',
    group: 'female',
    parts: [
      ...cap({ back: 0.5, side: 0.9, fringe: 1.35, top: 2.3 }),
      B(-0.2, 0.4, 1.1, 1.4, 0.4, 1.0, true),
      B(0.0, 1.0, 1.05, 1.45, 0.0, 0.5),
      ...braid(1.75, 1.2, 0.3, -2.4, 0.26),
      ...fringeTips([
        [-0.6, 0.95],
        [0.05, 1.05],
        [0.7, 0.9],
      ]),
    ],
  },
  f_parted: {
    // Makise Kurisu (Steins;Gate)
    label: 'Long, centre part',
    group: 'female',
    parts: [
      ...cap({ back: 0.2, side: 0.3, fringe: 2, top: 2.25 }),
      ...both([B(0.98, 1.14, 0.1, 1.14, 1.25, 2.2), P(1.06, 0.55, 1.25, 0.2, 0, 0.05, -0.4)]),
      ...drape(-1.4, 1.0, 1.35),
      ...longBack(-3.4),
    ],
  },
  f_sideswept: {
    // Mai Sakurajima (Rascal Does Not Dream of Bunny Girl Senpai)
    label: 'Long, side-swept bangs + clips',
    group: 'female',
    parts: [
      ...cap({ back: 0.2, side: 0.3, fringe: 1.75, top: 2.25 }),
      B(0.98, 1.16, -1.14, -0.3, 1.5, 1.85),
      B(0.98, 1.16, -0.4, 0.4, 1.25, 1.85),
      B(0.98, 1.16, 0.3, 1.14, 0.95, 1.85),
      B(0.6, 1.0, 1.14, 1.3, 1.3, 1.6, true),
      B(0.2, 0.6, 1.14, 1.3, 1.45, 1.75, true),
      ...drape(-2.4, 1.0, 1.4),
      ...longBack(-3.9),
    ],
  },
  f_eyebob: {
    // Rem (Re:Zero)
    label: 'Short bob over one eye',
    group: 'female',
    parts: [
      ...cap({ back: 0.1, side: 0.2, fringe: 1.55, top: 2.3, sideF: 0.6, w: 1.2 }),
      B(0.98, 1.18, 0.05, 1.2, 0.75, 1.6),
      P(1.08, 0.75, 0.75, 0.25, 0, 0, -0.35),
      B(0.6, 1.05, -1.32, -1.18, 1.35, 1.75, true),
    ],
  },
  f_sidelocks: {
    // Megumin (Konosuba)
    label: 'Short with long sidelocks',
    group: 'female',
    parts: [
      ...cap({ back: 0.4, side: 0.7, fringe: 1.3, top: 2.3 }),
      ...both([P(-0.9, 0.7, 0.4, 0.3, -0.2, 0.15, -0.45)]),
      ...drape(-1.1, 1.0, 1.3, false),
      ...both([B(1.58, 1.88, 0.98, 1.32, -1.15, -0.85, true), P(1.73, 1.15, -1.15, 0.15, 0, 0, -0.45)]),
      ...fringeTips([
        [-0.6, 0.85],
        [0.05, 0.95],
        [0.65, 0.85],
      ]),
    ],
  },
  f_verylong: {
    // Emilia (Re:Zero)
    label: 'Very long, crown braid',
    group: 'female',
    parts: [
      ...cap({ back: 0.2, side: 0.3, fringe: 1.35, top: 2.25 }),
      // crown braid: a ring of plaits round the back of the head
      B(-1.28, -1.1, -1.0, -0.35, 1.5, 1.85),
      B(-1.28, -1.1, -0.4, 0.3, 1.55, 1.9),
      B(-1.28, -1.1, 0.25, 1.0, 1.5, 1.85),
      ...both([B(-1.0, -0.3, 1.1, 1.28, 1.55, 1.9), B(-0.35, 0.3, 1.1, 1.28, 1.5, 1.85)]),
      B(0.15, 0.55, -1.32, -1.14, 1.35, 1.75, true),
      ...drape(-3.0, 1.0, 1.4),
      ...longBack(-5.0),
      ...fringeTips([
        [-0.6, 0.95],
        [0.05, 1.05],
        [0.65, 0.95],
      ]),
    ],
  },
  f_updo: {
    // Yor Forger (Spy x Family)
    label: 'Pinned updo, long sidelocks',
    group: 'female',
    parts: [
      ...cap({ back: 0.7, side: 0.9, fringe: 1.4, top: 2.25 }),
      B(-1.65, -1.05, -0.7, 0.7, 0.8, 1.8),
      B(-1.75, -1.55, -0.15, 0.15, 0.6, 2.0, true),
      B(-0.15, 0.15, -1.18, 1.18, 1.95, 2.33, true),
      ...drape(-1.9, 1.0, 1.32),
      ...fringeTips([
        [-0.55, 1.0],
        [0.1, 1.1],
        [0.6, 1.0],
      ]),
    ],
  },
  f_tribraids: {
    // Mitsuri Kanroji (Demon Slayer)
    label: 'Triple braids',
    group: 'female',
    parts: [
      ...cap({ back: 0.4, side: 0.7, fringe: 1.35, top: 2.3 }),
      B(-1.3, -1.0, -0.35, 0.35, 0.3, 1.2),
      ...braid(-1.78, 0, 0.6, -3.3, 0.3),
      ...both([B(0.0, 0.9, 1.05, 1.45, 0.0, 0.8), ...braid(1.76, 1.25, 0.35, -2.6, 0.28)]),
      ...fringeTips([
        [-0.6, 0.9],
        [0.05, 1.0],
        [0.65, 0.9],
      ]),
    ],
  },
  f_bun: {
    // Violet Evergarden (Violet Evergarden)
    label: 'Braided bun + ribbon',
    group: 'female',
    parts: [
      ...cap({ back: 0.6, side: 0.9, fringe: 1.4, top: 2.25 }),
      ...both([B(0.75, 1.14, 0.8, 1.14, 0.2, 2.0), P(0.95, 0.97, 0.2, 0.17, 0, 0, -0.4)]),
      B(-1.6, -1.05, -0.6, 0.6, 0.35, 1.25),
      B(-1.7, -1.55, -0.62, 0.62, 0.7, 0.85),
      ...both([P(-1.35, 0.15, 1.35, 0.15, -0.15, 0.55, 0.3, true), P(-1.35, 0.15, 1.3, 0.15, -0.2, 0.5, -0.35, true)]),
      ...fringeTips([
        [-0.5, 1.0],
        [0.1, 1.1],
        [0.55, 1.0],
      ]),
    ],
  },
  f_wavy: {
    // Nezuko Kamado (Demon Slayer)
    label: 'Very long wavy + bow',
    group: 'female',
    parts: [
      ...cap({ back: 0.2, side: 0.3, fringe: 1.35, top: 2.3 }),
      ...wavyBack(-4.6),
      ...both([
        B(0.55, 1.14, 0.98, 1.2, -0.3, 2),
        B(1.6, 1.9, 0.95, 1.35, -2.0, 0.3),
        B(0.35, 1.9, 0.95, 1.35, -0.05, 0.3),
      ]),
      // bow at the back
      B(-1.38, -1.18, -0.2, 0.2, 1.15, 1.55, true),
      ...both([
        P(-1.32, 0.15, 1.35, 0.17, -0.05, 0.75, 0.35, true),
        P(-1.32, 0.15, 1.3, 0.15, -0.05, 0.45, -0.55, true),
      ]),
      ...fringeTips([
        [-0.6, 0.95],
        [0.05, 1.05],
        [0.6, 0.95],
      ]),
    ],
  },
  f_clipbob: {
    // Shinobu Kocho (Demon Slayer)
    label: 'Short updo + clip',
    group: 'female',
    parts: [
      ...cap({ back: 0.5, side: 0.4, fringe: 1.35, top: 2.25, sideF: 0.6 }),
      B(-1.45, -1.0, -0.5, 0.5, 1.1, 1.85),
      ...both([P(-1.5, 0.1, 1.6, 0.15, -0.05, 0.75, 0.45, true), P(-1.5, 0.1, 1.45, 0.15, -0.05, 0.6, -0.4, true)]),
      ...both([P(0.9, 0.95, 0.4, 0.2, 0.05, 0.05, -0.35)]),
    ],
  },
};

// ---------- 3D hair renderer ----------
// Faces of a part in head-local [f, r, u] points, plus the outward normal and the tie flag.
function partFaces(p) {
  let v, quads;
  if (p.k === 'box') {
    const { f0, f1, r0, r1, u0, u1 } = p;
    v = [
      [f0, r0, u0],
      [f1, r0, u0],
      [f1, r1, u0],
      [f0, r1, u0],
      [f0, r0, u1],
      [f1, r0, u1],
      [f1, r1, u1],
      [f0, r1, u1],
    ];
    quads = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [3, 2, 6, 7],
      [0, 3, 7, 4],
      [1, 2, 6, 5],
    ];
  } else {
    const { f, r, u, w, df, dr, du } = p;
    v = [
      [f - w, r - w, u],
      [f + w, r - w, u],
      [f + w, r + w, u],
      [f - w, r + w, u],
      [f + df, r + dr, u + du],
    ];
    quads = [
      [0, 1, 2, 3],
      [0, 1, 4],
      [1, 2, 4],
      [2, 3, 4],
      [3, 0, 4],
    ];
  }
  const c = [0, 1, 2].map(i => v.reduce((s, q) => s + q[i], 0) / v.length);
  return quads.map(idx => {
    const pts = idx.map(i => v[i]);
    const [a, b, d] = pts;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const m = [0, 1, 2].map(i => pts.reduce((s, q) => s + q[i], 0) / pts.length);
    if (n[0] * (m[0] - c[0]) + n[1] * (m[1] - c[1]) + n[2] * (m[2] - c[2]) < 0) n = n.map(x => -x);
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    return { pts, n: n.map(x => x / len), t: p.t };
  });
}
const HAIR_FACES = {};
function hairFaces(id) {
  if (!HAIR_FACES[id]) HAIR_FACES[id] = (HAIR_STYLES[id] ? HAIR_STYLES[id].parts : []).flatMap(partFaces);
  return HAIR_FACES[id];
}
// facing quadrant -> world forward and right (x, y) of the head-local axes
const HAIR_AXES = {
  se: { f: [1, 0], r: [0, -1] },
  sw: { f: [0, 1], r: [1, 0] },
  nw: { f: [-1, 0], r: [0, 1] },
  ne: { f: [0, -1], r: [-1, 0] },
};
const HAIR_SS = 2; // supersampling: render at 2x, draw at 1x for smooth edges
const HAIR_CACHE = new Map();

// Render a style into a cached canvas. S: head half-width on screen (px), headH: head height (px),
// bodyU: body bottom in u (negative). Returns { cv, ox, oy }: the canvas and where the head's base centre sits in it.
function hairImage(id, view, col, S, headH, bodyU) {
  const key = id + '|' + view + '|' + col + '|' + S.toFixed(2) + '|' + headH.toFixed(2) + '|' + bodyU.toFixed(2);
  let img = HAIR_CACHE.get(key);
  if (img) return img;
  if (HAIR_CACHE.size > 300) HAIR_CACHE.clear();
  const ax = HAIR_AXES[view] || HAIR_AXES.se,
    k = HAIR_SS,
    uz = (headH / 2) * k;
  // head-local point -> [screen x, screen y, depth] in supersampled px (larger depth = nearer the camera)
  const proj = ([f, r, u]) => {
    const wx = f * ax.f[0] + r * ax.r[0],
      wy = f * ax.f[1] + r * ax.r[1];
    const sx = ((wx - wy) * S * k) / 2,
      g = ((wx + wy) * S * k) / 4;
    return [sx, g - u * uz, g + u * uz];
  };
  const faces = hairFaces(id).map(fc => ({ ...fc, q: fc.pts.map(proj) }));
  const occ = [B(-1, 1, -1, 1, 0, 2), B(-1.6, 1.6, -1.6, 1.6, bodyU, 0)]
    .flatMap(partFaces)
    .map(fc => ({ ...fc, q: fc.pts.map(proj) }));
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const fc of faces)
    for (const [x, y] of fc.q) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  const cv = document.createElement('canvas');
  if (!faces.length) {
    cv.width = cv.height = 1;
    img = { cv, ox: 0, oy: 0 };
    HAIR_CACHE.set(key, img);
    return img;
  }
  const pad = 4 * k,
    ox = Math.ceil(pad - x0),
    oy = Math.ceil(pad - y0),
    W = Math.ceil(x1 - x0 + 2 * pad),
    H = Math.ceil(y1 - y0 + 2 * pad);
  cv.width = W;
  cv.height = H;
  const pen = cv.getContext('2d'),
    data = pen.createImageData(W, H),
    px = data.data,
    zb = new Float32Array(W * H).fill(-Infinity);
  const line = Math.max(1.0, S * 0.045) * k;
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const base = rgb(col),
    tieCol = rgb(shade(col, 0.5));
  // fill one convex face: depth-test every pixel, black within `line` px of its edges
  function raster(fc, colour) {
    const q = fc.q.map(([x, y, z]) => [x + ox, y + oy, z]);
    const [a, b, c] = q;
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) < 1e-6) return; // seen edge-on
    // depth plane z = a.z + dzx*(x - a.x) + dzy*(y - a.y)
    const dzx = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / det,
      dzy = ((c[2] - a[2]) * (b[0] - a[0]) - (b[2] - a[2]) * (c[0] - a[0])) / det;
    let area = 0;
    for (let i = 0; i < q.length; i++) {
      const p = q[i],
        n = q[(i + 1) % q.length];
      area += p[0] * n[1] - n[0] * p[1];
    }
    const sg = area > 0 ? 1 : -1;
    const edges = q.map((p, i) => {
      const n = q[(i + 1) % q.length],
        ex = n[0] - p[0],
        ey = n[1] - p[1],
        len = Math.hypot(ex, ey) || 1;
      return [p[0], p[1], (ex / len) * sg, (ey / len) * sg];
    });
    const bx0 = Math.max(0, Math.floor(Math.min(...q.map(p => p[0])))),
      bx1 = Math.min(W - 1, Math.ceil(Math.max(...q.map(p => p[0])))),
      by0 = Math.max(0, Math.floor(Math.min(...q.map(p => p[1])))),
      by1 = Math.min(H - 1, Math.ceil(Math.max(...q.map(p => p[1]))));
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++) {
        const cx = x + 0.5,
          cy = y + 0.5;
        let d = Infinity;
        for (const [ex0, ey0, ux, uy] of edges) {
          const e = (cx - ex0) * uy - (cy - ey0) * ux; // signed distance, positive inside
          if (-e < d) d = -e;
        }
        if (d < 0) continue;
        const z = a[2] + dzx * (cx - a[0]) + dzy * (cy - a[1]);
        const i = y * W + x;
        if (z < zb[i] - 0.02 * S * k) continue;
        zb[i] = z;
        if (!colour) continue; // occluder: depth only
        const o = i * 4,
          c2 = d < line ? [0, 0, 0] : colour;
        px[o] = c2[0];
        px[o + 1] = c2[1];
        px[o + 2] = c2[2];
        px[o + 3] = 255;
      }
  }
  for (const fc of occ) raster(fc, null);
  for (const fc of faces) {
    // world normal: horizontal part turned with the facing, light from above and the camera side
    const [nf, nr, nu] = fc.n,
      nx = nf * ax.f[0] + nr * ax.r[0],
      ny = nf * ax.f[1] + nr * ax.r[1];
    const lum =
      0.62 + 0.53 * Math.max(0, nu) + 0.2 * Math.max(0, nx) - 0.15 * Math.max(0, -nu) - 0.1 * Math.max(0, -ny);
    const src = fc.t ? tieCol : base;
    raster(
      fc,
      src.map(v => Math.max(0, Math.min(255, Math.round(v * lum))))
    );
  }
  pen.putImageData(data, 0, 0);
  img = { cv, ox, oy };
  HAIR_CACHE.set(key, img);
  return img;
}
// draw a style with its head base centre at screen (x, y) on the current ctx
function drawHairAt(id, view, col, x, y, S, headH, bodyU) {
  const { cv, ox, oy } = hairImage(id, view, col, S, headH, bodyU);
  if (cv.width < 2) return;
  ctx.drawImage(cv, x - ox / HAIR_SS, y - oy / HAIR_SS, cv.width / HAIR_SS, cv.height / HAIR_SS);
}

const HAIR_IDS = Object.keys(HAIR_STYLES);
const hairIdsFor = group => HAIR_IDS.filter(id => group === 'all' || HAIR_STYLES[id].group === group);
// Which styles a gender offers: Female / Male get their own group, Unspecified and Nonbinary get every style.
const hairGroupFor = gender => (gender === 'Female' ? 'female' : gender === 'Male' ? 'male' : 'all');

// Deterministic defaults so every party member shows hair right away.
const HAIR_DEFAULTS = {
  female: ['f_twintails', 'f_long', 'f_ponytail', 'f_bob', 'f_braid'],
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

// Draw a party member's hair. Called twice per body by drawEnt: 'behind' (before the body) does nothing now, because
// the 3D model is depth-tested against the head and body; 'front' (after the head) draws the whole model.
// Helmets, if one is ever equipped in a head slot, hide the hair.
function drawHair(o, h, layer) {
  if (layer !== 'front' || o.team !== 'party' || (o.eq && o.eq.head)) return;
  const s = toScreen(o.x, o.y),
    S = o.r * 0.5 * 2 * HW, // head half-width in px: the head spans r*0.5 tiles each way, 2*HW px per tile across
    headH = 10 * ZS;
  const col = o.flash > 0 || o.hurtT > 0 ? '#ffffff' : hairColorOf(o);
  drawHairAt(hairOf(o), hairView(o.face), col, s.x, s.y - h, S, headH, (-2 * h) / headH);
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
