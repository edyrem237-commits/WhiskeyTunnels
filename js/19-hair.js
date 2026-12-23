// Placeholder anime hairstyles and the walk bob.
// The hairstyles are very simple flat, hard-edged placeholders for the designer to model properly later.
// Each style is a list of parts. A part is drawn in one of three views (front, side, back), either behind the
// head ('back' layer: long hair, tails, braids) or in front of it ('front' layer: cap, bangs, spikes).
// Coordinates are in units of the head half-width U: x runs to screen right, y runs down from the top of the head.
// Side parts are drawn for a head facing screen right and mirrored for screen left.

// ---------- placeholder hairstyles ----------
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
  rose_pink: '#d66092',
  coral: '#eb8179',
  ruby: '#b63050',
  red_orange: '#d85036',
  peach: '#e8a583',
  lilac: '#b597e2',
  violet: '#874fbf',
  plum: '#733866',
  periwinkle: '#8295e4',
  cobalt: '#4167c9',
  sky_blue: '#72bfea',
  turquoise: '#38a9ab',
  teal: '#288885',
  emerald: '#319761',
  seafoam: '#84cbb2',
  lime: '#a4ba4e',
  lemon: '#e6cb67',
  copper: '#ac5a3d',
  steel_blue: '#778fa9',
  slate: '#606673',
};
const HAIR_COLOR_IDS = Object.keys(HAIR_COLORS);
const HAIR_NEUTRAL_COLORS = new Set([
  'black',
  'dark_brown',
  'brown',
  'auburn',
  'ginger',
  'blonde',
  'ash_blonde',
  'silver',
  'white',
  'copper',
  'slate',
]);

// cap over the top and back of the head, with a fringe edge given as [x, y] points from left to right
const cap = (fringe, top = -0.35, half = 1.18, bottom = 0.55) => [
  [-half, bottom],
  [-half, top + 0.45],
  [-half * 0.75, top],
  [half * 0.75, top],
  [half, top + 0.45],
  [half, bottom],
  ...fringe.slice().reverse(),
];
// side-view cap: back of the head on the left, face on the right, fringe edge from the face back
const sideCap = (fringe, top = -0.35) => [
  [-1.2, 0.9],
  [-1.2, top + 0.45],
  [-0.85, top],
  [0.85, top],
  [1.15, top + 0.45],
  [1.15, 0.35],
  ...fringe,
];

const HAIR_STYLES = {
  // ----- male -----
  m_spiky: {
    label: 'Spiky',
    group: 'male',
    parts: {
      front: [
        {
          p: [
            [-1.15, 0.7],
            [-1.45, 0.05],
            [-1.2, -0.1],
            [-1.5, -0.7],
            [-0.95, -0.55],
            [-1.0, -1.2],
            [-0.5, -0.75],
            [-0.2, -1.45],
            [0.15, -0.8],
            [0.6, -1.35],
            [0.65, -0.7],
            [1.25, -1.0],
            [1.0, -0.4],
            [1.5, -0.2],
            [1.2, 0.15],
            [1.15, 0.7],
            [0.9, 0.3],
            [0.55, 0.65],
            [0.2, 0.25],
            [-0.2, 0.6],
            [-0.6, 0.25],
            [-0.9, 0.55],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.25, 0.9],
            [-1.6, 0.3],
            [-1.3, 0.1],
            [-1.55, -0.6],
            [-1.0, -0.5],
            [-1.0, -1.15],
            [-0.5, -0.75],
            [-0.15, -1.45],
            [0.2, -0.8],
            [0.65, -1.3],
            [0.7, -0.65],
            [1.3, -0.9],
            [1.1, -0.3],
            [1.3, 0.2],
            [0.85, 0.45],
            [0.5, 0.2],
            [0.1, 0.5],
            [-0.4, 0.25],
            [-0.8, 0.5],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.15, 0.9],
            [-1.45, 0.05],
            [-1.2, -0.1],
            [-1.5, -0.7],
            [-0.95, -0.55],
            [-1.0, -1.2],
            [-0.5, -0.75],
            [-0.2, -1.45],
            [0.15, -0.8],
            [0.6, -1.35],
            [0.65, -0.7],
            [1.25, -1.0],
            [1.0, -0.4],
            [1.5, -0.2],
            [1.2, 0.15],
            [1.15, 0.9],
          ],
        },
      ],
    },
  },
  m_swept: {
    label: 'Messy / side-swept',
    group: 'male',
    parts: {
      front: [
        {
          p: [
            [-1.15, 0.75],
            [-1.3, -0.2],
            [-1.0, -0.6],
            [-0.6, -0.45],
            [-0.35, -0.85],
            [0.1, -0.6],
            [0.45, -0.9],
            [0.8, -0.55],
            [1.25, -0.4],
            [1.15, 0.3],
            [1.2, 0.8],
            [0.9, 0.5],
            [0.55, 0.95],
            [0.1, 0.45],
            [-0.45, 0.8],
            [-0.85, 0.35],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.25, 1.0],
            [-1.4, -0.1],
            [-1.05, -0.6],
            [-0.6, -0.45],
            [-0.3, -0.85],
            [0.15, -0.6],
            [0.5, -0.9],
            [0.9, -0.5],
            [1.25, -0.35],
            [1.3, 0.3],
            [0.9, 0.75],
            [0.45, 0.35],
            [0.0, 0.6],
            [-0.6, 0.45],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.15, 1.05],
            [-1.3, -0.2],
            [-1.0, -0.6],
            [-0.6, -0.45],
            [-0.35, -0.85],
            [0.1, -0.6],
            [0.45, -0.9],
            [0.8, -0.55],
            [1.25, -0.4],
            [1.15, 0.3],
            [1.2, 1.05],
            [0.7, 0.8],
            [0.2, 1.1],
            [-0.3, 0.8],
            [-0.75, 1.05],
          ],
        },
      ],
    },
  },
  m_slick: {
    label: 'Slicked back',
    group: 'male',
    parts: {
      front: [
        { p: cap([], -0.75, 1.2, 0.35) },
        // swept-back ridges
        {
          p: [
            [-0.7, -0.62],
            [-0.55, -0.1],
          ],
          line: true,
        },
        {
          p: [
            [-0.25, -0.72],
            [-0.2, -0.1],
          ],
          line: true,
        },
        {
          p: [
            [0.25, -0.72],
            [0.2, -0.1],
          ],
          line: true,
        },
        {
          p: [
            [0.7, -0.62],
            [0.55, -0.1],
          ],
          line: true,
        },
      ],
      side: [
        {
          p: [
            [-1.25, 0.8],
            [-1.3, -0.3],
            [-1.0, -0.75],
            [-0.3, -0.95],
            [0.6, -0.9],
            [1.2, -0.6],
            [1.1, -0.25],
            [0.6, -0.05],
            [-0.2, 0.1],
            [-0.75, 0.45],
          ],
        },
        {
          p: [
            [-0.9, -0.45],
            [0.6, -0.55],
          ],
          line: true,
        },
        {
          p: [
            [-1.0, -0.1],
            [0.3, -0.25],
          ],
          line: true,
        },
      ],
      back: [
        { p: cap([], -0.75, 1.2, 0.9) },
        {
          p: [
            [-0.6, -0.6],
            [-0.6, 0.8],
          ],
          line: true,
        },
        {
          p: [
            [0, -0.7],
            [0, 0.85],
          ],
          line: true,
        },
        {
          p: [
            [0.6, -0.6],
            [0.6, 0.8],
          ],
          line: true,
        },
      ],
    },
  },
  m_curtain: {
    label: 'Curtain bangs',
    group: 'male',
    parts: {
      front: [
        {
          p: cap(
            [
              [-1.18, 0.2],
              [-0.75, 0.75],
              [-0.3, 0.35],
              [0, 0.0],
              [0.3, 0.35],
              [0.75, 0.75],
              [1.18, 0.2],
            ],
            -0.4
          ),
        },
        {
          p: [
            [0, -0.38],
            [0, 0.0],
          ],
          line: true,
        },
      ],
      side: [
        {
          p: [
            [-1.22, 0.95],
            [-1.22, 0.1],
            [-0.85, -0.4],
            [0.85, -0.4],
            [1.15, 0.05],
            [1.1, 0.8],
            [0.75, 0.45],
            [0.55, 0.1],
            [-0.3, 0.3],
            [-0.8, 0.6],
          ],
        },
      ],
      back: [{ p: cap([], -0.4, 1.18, 1.0) }],
    },
  },
  m_ponytail: {
    label: 'Short ponytail / wolf',
    group: 'male',
    behind: {
      front: [
        {
          p: [
            [-0.3, 1.6],
            [0.3, 1.6],
            [0.25, 2.3],
            [-0.1, 2.6],
            [-0.3, 2.2],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.0, 0.2],
            [-1.6, 0.6],
            [-1.9, 1.5],
            [-1.55, 1.9],
            [-1.5, 1.1],
            [-1.15, 0.8],
          ],
        },
      ],
      back: [
        {
          p: [
            [-0.35, 0.6],
            [0.35, 0.6],
            [0.45, 1.8],
            [0.1, 2.6],
            [-0.35, 2.2],
            [-0.45, 1.3],
          ],
        },
      ],
    },
    parts: {
      front: [
        {
          p: [
            [-1.15, 0.8],
            [-1.3, -0.1],
            [-0.9, -0.55],
            [-0.45, -0.4],
            [-0.1, -0.8],
            [0.3, -0.5],
            [0.8, -0.7],
            [1.2, -0.2],
            [1.15, 0.8],
            [0.8, 0.45],
            [0.45, 0.75],
            [0.05, 0.35],
            [-0.4, 0.7],
            [-0.8, 0.4],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.25, 1.0],
            [-1.3, -0.1],
            [-0.9, -0.55],
            [-0.4, -0.45],
            [0.0, -0.8],
            [0.45, -0.5],
            [0.9, -0.65],
            [1.2, -0.15],
            [1.15, 0.45],
            [0.7, 0.7],
            [0.3, 0.35],
            [-0.3, 0.55],
            [-0.8, 0.5],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.15, 1.1],
            [-1.3, -0.1],
            [-0.9, -0.55],
            [-0.45, -0.4],
            [-0.1, -0.8],
            [0.3, -0.5],
            [0.8, -0.7],
            [1.2, -0.2],
            [1.15, 1.1],
            [0.7, 0.8],
            [0.3, 1.15],
            [-0.3, 0.85],
            [-0.75, 1.1],
          ],
        },
        {
          p: [
            [-0.42, 0.55],
            [0.42, 0.55],
            [0.42, 0.8],
            [-0.42, 0.8],
          ],
          tie: true,
        },
      ],
    },
  },
  // ----- female -----
  f_twintails: {
    label: 'Twin-tails',
    group: 'female',
    behind: {
      front: [
        {
          p: [
            [-1.0, 0.1],
            [-1.42, 0.44],
            [-1.66, 2.22],
            [-1.28, 2.8],
            [-1.1, 2.24],
            [-1.04, 1.02],
          ],
        },
        {
          p: [
            [1.0, 0.1],
            [1.42, 0.44],
            [1.66, 2.22],
            [1.28, 2.8],
            [1.1, 2.24],
            [1.04, 1.02],
          ],
        },
      ],
      side: [
        {
          p: [
            [-0.7, 0.0],
            [-1.38, 0.44],
            [-1.62, 1.88],
            [-1.3, 2.72],
            [-1.2, 2.2],
            [-1.15, 0.9],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.0, 0.1],
            [-1.42, 0.44],
            [-1.66, 2.22],
            [-1.28, 2.8],
            [-1.1, 2.24],
            [-1.04, 1.02],
          ],
        },
        {
          p: [
            [1.0, 0.1],
            [1.42, 0.44],
            [1.66, 2.22],
            [1.28, 2.8],
            [1.1, 2.24],
            [1.04, 1.02],
          ],
        },
      ],
    },
    parts: {
      front: [
        {
          p: cap(
            [
              [-1.18, 0.55],
              [-0.58, 0.26],
              [0.04, 0.67],
              [0.54, 0.26],
              [1.18, 0.55],
            ],
            -0.4
          ),
        },
        {
          p: [
            [-1.2, -0.05],
            [-0.95, -0.05],
            [-0.95, 0.3],
            [-1.2, 0.3],
          ],
          tie: true,
        },
        {
          p: [
            [0.95, -0.05],
            [1.2, -0.05],
            [1.2, 0.3],
            [0.95, 0.3],
          ],
          tie: true,
        },
      ],
      side: [
        {
          p: sideCap([
            [0.9, 0.35],
            [0.3, 0.5],
            [-0.4, 0.35],
            [-0.9, 0.7],
          ]),
        },
        {
          p: [
            [-1.05, -0.1],
            [-0.75, -0.1],
            [-0.75, 0.25],
            [-1.05, 0.25],
          ],
          tie: true,
        },
      ],
      back: [
        { p: cap([], -0.4, 1.18, 1.25) },
        {
          p: [
            [-1.25, -0.05],
            [-0.95, -0.05],
            [-0.95, 0.3],
            [-1.25, 0.3],
          ],
          tie: true,
        },
        {
          p: [
            [0.95, -0.05],
            [1.25, -0.05],
            [1.25, 0.3],
            [0.95, 0.3],
          ],
          tie: true,
        },
      ],
    },
  },
  f_long: {
    label: 'Long straight',
    group: 'female',
    behind: {
      front: [
        {
          p: [
            [-1.2, -0.2],
            [1.2, -0.2],
            [1.4, 3.3],
            [1.0, 3.6],
            [-1.0, 3.6],
            [-1.4, 3.3],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.25, -0.2],
            [0.2, -0.2],
            [-0.2, 3.4],
            [-0.9, 3.6],
            [-1.4, 3.2],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.2, -0.2],
            [1.2, -0.2],
            [1.45, 3.4],
            [1.0, 3.7],
            [-1.0, 3.7],
            [-1.45, 3.4],
          ],
        },
      ],
    },
    parts: {
      front: [
        // hime cut: straight blunt bangs and straight side locks
        {
          p: [
            [-1.22, 1.5],
            [-1.22, 0.1],
            [-0.85, -0.4],
            [0.85, -0.4],
            [1.22, 0.1],
            [1.22, 1.5],
            [0.8, 1.5],
            [0.8, 0.42],
            [-0.8, 0.42],
            [-0.8, 1.5],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.25, 1.6],
            [-1.25, 0.1],
            [-0.85, -0.4],
            [0.85, -0.4],
            [1.18, 0.05],
            [1.15, 0.45],
            [0.55, 0.4],
            [0.45, 1.6],
            [0.05, 1.6],
            [0.0, 0.6],
            [-0.8, 0.7],
          ],
        },
      ],
      back: [{ p: cap([], -0.4, 1.22, 1.3) }],
    },
  },
  f_ponytail: {
    label: 'High ponytail',
    group: 'female',
    behind: {
      front: [
        {
          p: [
            [0.2, -0.3],
            [1.3, -0.6],
            [1.9, 0.4],
            [1.8, 2.2],
            [1.35, 2.6],
            [1.35, 1.0],
            [0.9, 0.1],
          ],
        },
      ],
      side: [
        {
          p: [
            [-0.6, -0.4],
            [-1.5, -0.7],
            [-2.1, 0.3],
            [-2.0, 2.2],
            [-1.5, 2.6],
            [-1.55, 1.0],
            [-1.0, 0.1],
          ],
        },
      ],
      back: [
        {
          p: [
            [-0.4, -0.2],
            [0.4, -0.2],
            [0.7, 0.8],
            [0.55, 2.7],
            [0, 3.1],
            [-0.55, 2.7],
            [-0.7, 0.8],
          ],
        },
      ],
    },
    parts: {
      front: [
        {
          p: cap(
            [
              [-1.18, 0.55],
              [-0.6, 0.3],
              [0, 0.45],
              [0.6, 0.3],
              [1.18, 0.55],
            ],
            -0.45
          ),
        },
        {
          p: [
            [-0.35, -0.6],
            [0.35, -0.6],
            [0.3, -0.3],
            [-0.3, -0.3],
          ],
          tie: true,
        },
      ],
      side: [
        {
          p: sideCap(
            [
              [0.9, 0.35],
              [0.3, 0.5],
              [-0.4, 0.35],
              [-0.9, 0.7],
            ],
            -0.45
          ),
        },
        {
          p: [
            [-0.95, -0.55],
            [-0.6, -0.6],
            [-0.55, -0.25],
            [-0.9, -0.2],
          ],
          tie: true,
        },
      ],
      back: [
        { p: cap([], -0.45, 1.18, 1.2) },
        {
          p: [
            [-0.45, -0.35],
            [0.45, -0.35],
            [0.45, -0.05],
            [-0.45, -0.05],
          ],
          tie: true,
        },
      ],
    },
  },
  f_bob: {
    label: 'Bob + ahoge',
    group: 'female',
    parts: {
      front: [
        {
          p: [
            [-1.3, 1.45],
            [-1.25, 0.1],
            [-0.85, -0.4],
            [0.85, -0.4],
            [1.25, 0.1],
            [1.38, 1.12],
            [1.13, 1.49],
            [0.82, 1.58],
            [1.02, 0.98],
            [0.83, 0.37],
            [0.39, 0.56],
            [0.05, 0.72],
            [0.28, 0.32],
            [-0.51, 0.58],
            [-0.84, 0.55],
            [-0.93, 1.13],
            [-0.77, 1.56],
          ],
        },
        // ahoge: one standing cowlick
        {
          p: [
            [-0.1, -0.35],
            [-0.25, -0.9],
            [0.08, -1.29],
            [0.66, -1.14],
            [0.84, -0.85],
            [0.41, -0.98],
            [0.1, -0.82],
            [0.15, -0.4],
          ],
        },
      ],
      side: [
        {
          p: [
            [-1.35, 1.45],
            [-1.3, 0.1],
            [-0.85, -0.4],
            [0.85, -0.4],
            [1.18, 0.05],
            [1.15, 0.45],
            [0.59, 0.39],
            [-0.14, 0.54],
            [-0.17, 1.17],
            [-0.43, 1.39],
            [-0.9, 1.3],
          ],
        },
        {
          p: [
            [-0.1, -0.35],
            [-0.35, -0.9],
            [0.0, -1.35],
            [0.45, -1.25],
            [0.1, -1.05],
            [0.15, -0.4],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.3, 1.45],
            [-1.25, 0.1],
            [-0.85, -0.4],
            [0.85, -0.4],
            [1.25, 0.1],
            [1.3, 1.45],
            [0.6, 1.6],
            [0, 1.45],
            [-0.6, 1.6],
          ],
        },
        {
          p: [
            [-0.1, -0.35],
            [-0.25, -0.9],
            [0.08, -1.29],
            [0.66, -1.14],
            [0.84, -0.85],
            [0.41, -0.98],
            [0.1, -0.82],
            [0.15, -0.4],
          ],
        },
      ],
    },
  },
  f_braid: {
    label: 'Side braid / side-tail',
    group: 'female',
    behind: {
      front: [
        {
          p: [
            [0.9, 0.2],
            [1.5, 0.5],
            [1.35, 1.0],
            [1.65, 1.4],
            [1.4, 1.85],
            [1.65, 2.25],
            [1.3, 2.9],
            [1.05, 2.4],
            [1.2, 1.9],
            [0.95, 1.45],
            [1.15, 1.0],
          ],
        },
      ],
      side: [
        {
          p: [
            [0.3, 0.4],
            [0.95, 0.8],
            [0.75, 1.25],
            [1.05, 1.65],
            [0.8, 2.1],
            [1.0, 2.5],
            [0.6, 3.0],
            [0.4, 2.55],
            [0.55, 2.1],
            [0.3, 1.7],
            [0.5, 1.25],
          ],
        },
      ],
      back: [
        {
          p: [
            [0.6, 0.9],
            [1.2, 1.0],
            [1.05, 1.5],
            [1.35, 1.9],
            [1.1, 2.35],
            [1.3, 2.75],
            [0.95, 3.3],
            [0.7, 2.85],
            [0.85, 2.35],
            [0.6, 1.95],
            [0.8, 1.5],
          ],
        },
      ],
    },
    parts: {
      front: [
        {
          p: cap(
            [
              [-1.18, 0.6],
              [-0.5, 0.3],
              [0.2, 0.5],
              [0.8, 0.25],
              [1.18, 0.55],
            ],
            -0.4
          ),
        },
        {
          p: [
            [1.1, 0.35],
            [1.4, 0.35],
            [1.4, 0.65],
            [1.1, 0.65],
          ],
          tie: true,
        },
      ],
      side: [
        {
          p: sideCap([
            [0.9, 0.35],
            [0.3, 0.5],
            [-0.4, 0.35],
            [-0.9, 0.7],
          ]),
        },
        {
          p: [
            [0.35, 0.45],
            [0.65, 0.45],
            [0.65, 0.75],
            [0.35, 0.75],
          ],
          tie: true,
        },
      ],
      back: [
        { p: cap([], -0.4, 1.18, 1.25) },
        {
          p: [
            [0.7, 0.85],
            [1.05, 0.85],
            [1.05, 1.15],
            [0.7, 1.15],
          ],
          tie: true,
        },
      ],
    },
  },
};
// The rear crown sits behind the scalp. The authored part lists supply bangs and any tied lengths.
const HAIR_CROWN = {
  front: [
    {
      p: [
        [-1.02, 0.86],
        [-1.13, 0.02],
        [-0.65, -0.49],
        [0.55, -0.49],
        [1.06, -0.02],
        [1.04, 0.93],
        [0.62, 1.36],
        [-0.65, 1.36],
      ],
    },
  ],
  side: [
    {
      p: [
        [-1.12, 1.22],
        [-1.23, 0.22],
        [-0.82, -0.37],
        [0.48, -0.46],
        [0.96, -0.04],
        [0.8, 0.44],
        [0.32, 0.91],
        [-0.4, 1.3],
      ],
    },
  ],
};
const HAIR_LOCK_LENGTH = {
  m_spiky: 1.14,
  m_swept: 1.25,
  m_slick: 1.12,
  m_curtain: 1.42,
  m_ponytail: 1.28,
  f_twintails: 1.62,
  f_long: 1.95,
  f_ponytail: 1.58,
  f_bob: 1.56,
  f_braid: 1.68,
};
function hairSideLocks(id, view) {
  const length = HAIR_LOCK_LENGTH[id];
  const near = {
    p: [
      [-0.79, 0.14],
      [-1.06, 0.33],
      [-1.01, length - 0.28],
      [-0.63, length],
      [-0.76, length - 0.41],
      [-0.71, 0.67],
    ],
  };
  if (view === 'side') return [near];
  const far = {
    p: [
      [0.78, 0.14],
      [1.04, 0.35],
      [0.99, length - 0.24],
      [0.68, length - 0.09],
      [0.78, length - 0.48],
      [0.7, 0.67],
    ],
  };
  return [near, far];
}

// Each cut specifies a fringe, crown height, temple lock length and rear silhouette.
// These original combinations share the same head and face rig as the original ten.
const animeFringes = {
  sweep: [
    [-1, 0.65],
    [-0.55, 0.58],
    [0.36, 0.03],
    [0.22, 0.52],
    [1, 0.42],
  ],
  blunt: [
    [-1, 0.55],
    [-0.67, 0.59],
    [-0.23, 0.55],
    [0.21, 0.58],
    [0.64, 0.54],
    [1, 0.56],
  ],
  split: [
    [-1, 0.7],
    [-0.52, 0.57],
    [0, 0.08],
    [0.5, 0.55],
    [1, 0.73],
  ],
  jagged: [
    [-1, 0.46],
    [-0.7, 0.19],
    [-0.35, 0.67],
    [-0.13, 0.23],
    [0.27, 0.51],
    [0.6, 0.18],
    [1, 0.43],
  ],
  veil: [
    [-1, 0.97],
    [-0.63, 0.81],
    [0.23, 0.13],
    [0.57, 0.32],
    [1, 0.56],
  ],
  raised: [
    [-1, 0.49],
    [-0.72, 0.04],
    [-0.12, -0.05],
    [0.48, 0.06],
    [1, 0.47],
  ],
  crescent: [
    [-1, 0.46],
    [-0.56, 0.24],
    [-0.21, 0.44],
    [0.2, 0.61],
    [0.8, 0.38],
    [1, 0.47],
  ],
  offset: [
    [-1, 0.68],
    [-0.7, 0.54],
    [-0.39, 0.11],
    [-0.22, 0.27],
    [0.29, 0.5],
    [0.73, 0.66],
    [1, 0.45],
  ],
  scallop: [
    [-1, 0.45],
    [-0.81, 0.58],
    [-0.53, 0.5],
    [-0.29, 0.61],
    [0.04, 0.49],
    [0.35, 0.64],
    [0.69, 0.49],
    [1, 0.54],
  ],
  zigzag: [
    [-1, 0.53],
    [-0.77, 0.4],
    [-0.62, 0.68],
    [-0.32, 0.29],
    [-0.04, 0.63],
    [0.33, 0.28],
    [0.63, 0.57],
    [1, 0.44],
  ],
  diagonal: [
    [-1, 0.34],
    [-0.72, 0.2],
    [-0.35, 0.3],
    [0.04, 0.44],
    [0.36, 0.59],
    [0.69, 0.93],
    [1, 0.53],
  ],
  cropped: [
    [-1, 0.4],
    [-0.63, 0.18],
    [-0.21, 0.24],
    [0.03, 0.08],
    [0.53, 0.23],
    [1, 0.4],
  ],
};

/** @type {Record<string, [string, string, string, number, number, string][]>} */
const animeCuts = {
  female: [
    ['petal', 'Petal fringe and long fall', 'crescent', -0.5, 1.62, 'long'],
    ['cloud', 'Cloud buns', 'split', -0.46, 1.42, 'buns'],
    ['ribbon', 'Long ribbon tail', 'sweep', -0.5, 1.58, 'tail'],
    ['pearl', 'Pearl bob', 'blunt', -0.39, 1.51, 'bob'],
    ['plume', 'Plume half-up', 'raised', -0.64, 1.57, 'half'],
    ['orchid', 'Orchid braid', 'veil', -0.45, 1.71, 'braid'],
    ['twin_fan', 'Twin fans', 'crescent', -0.52, 1.56, 'twin'],
    ['wing', 'Winged crop', 'jagged', -0.36, 1.35, 'feather'],
    ['silk', 'Silk curtain', 'split', -0.42, 1.88, 'long'],
    ['comet', 'Comet side tail', 'cropped', -0.5, 1.65, 'side'],
    ['lantern', 'Lantern bob', 'veil', -0.53, 1.51, 'bob'],
    ['woven', 'Woven crown', 'sweep', -0.55, 1.43, 'buns'],
    ['long_v', 'Long V fringe', 'jagged', -0.45, 1.72, 'long'],
    ['clipped_tail', 'Clipped twin tails', 'blunt', -0.45, 1.51, 'twin'],
    ['soft_crop', 'Soft temple crop', 'crescent', -0.37, 1.31, 'short'],
    ['traveler', 'Low traveler tail', 'split', -0.43, 1.57, 'low'],
    ['heavy_braid', 'Heavy side braid', 'blunt', -0.54, 1.8, 'braid'],
    ['page', 'Page cut', 'cropped', -0.41, 1.51, 'bob'],
    ['lark', 'Lark half-up', 'jagged', -0.6, 1.58, 'half'],
    ['split_waves', 'Split fringe waves', 'sweep', -0.39, 1.73, 'feather'],
    // Original JRPG, fantasy anime and shōnen silhouette studies.
    ['study_bell_lob', 'Bell-shaped lob', 'blunt', -0.47, 1.66, 'lob'],
    ['study_brush_bob', 'Brushed-back bob', 'raised', -0.44, 1.35, 'bob'],
    ['study_scallop_bob', 'Scalloped chin bob', 'scallop', -0.51, 1.48, 'bob'],
    ['study_crescent_lob', 'Crescent lob', 'crescent', -0.48, 1.69, 'lob'],
    ['study_zigzag_crop', 'Zigzag pixie', 'zigzag', -0.48, 1.22, 'short'],
    ['study_diagonal_pixie', 'Diagonal pixie', 'diagonal', -0.39, 1.32, 'short'],
    ['study_split_pixie', 'Split temple pixie', 'split', -0.5, 1.18, 'short'],
    ['study_brushed_crop', 'Brushed temple crop', 'raised', -0.61, 1.22, 'short'],
    ['study_uneven_bob', 'Uneven jaw bob', 'offset', -0.41, 1.6, 'bob'],
    ['study_side_wave_bob', 'Side-wave bob', 'sweep', -0.59, 1.55, 'bob'],
    ['study_straight_veil', 'Straight veil bob', 'veil', -0.39, 1.48, 'bob'],
    ['study_stepped_lob', 'Stepped shoulder lob', 'zigzag', -0.48, 1.74, 'lob'],
    ['study_split_lob', 'Split shoulder lob', 'split', -0.58, 1.64, 'lob'],
    ['study_wind_lob', 'Wind-swept lob', 'diagonal', -0.52, 1.79, 'feather'],
    ['study_curved_mullet', 'Curved shag', 'scallop', -0.45, 1.48, 'mullet'],
    ['study_jagged_shag', 'Jagged shoulder shag', 'jagged', -0.6, 1.45, 'mullet'],
    ['study_choppy_fall', 'Choppy layered fall', 'zigzag', -0.56, 1.73, 'mane'],
    ['study_side_fall', 'Side-parted long fall', 'offset', -0.43, 1.86, 'long'],
    ['study_long_scallop', 'Long scalloped layers', 'scallop', -0.51, 1.78, 'long'],
    ['study_long_diagonal', 'Diagonal cascade', 'diagonal', -0.45, 1.88, 'mane'],
    ['study_raised_mane', 'Raised crown and mane', 'raised', -0.65, 1.51, 'mane'],
    ['study_blunt_mane', 'Blunt fringe and mane', 'blunt', -0.52, 1.65, 'mane'],
    ['study_long_feather', 'Feathered long layers', 'crescent', -0.66, 1.81, 'mane'],
    ['study_twin_braids', 'Split twin braids', 'split', -0.47, 1.51, 'twin_braid'],
    ['study_school_braids', 'Blunt twin braids', 'blunt', -0.41, 1.38, 'twin_braid'],
    ['study_scallop_braids', 'Scalloped twin braids', 'scallop', -0.52, 1.54, 'twin_braid'],
    ['study_crown_braid', 'Raised crown braid', 'raised', -0.58, 1.64, 'braid'],
    ['study_loose_braid', 'Loose fringe braid', 'offset', -0.47, 1.78, 'braid'],
    ['study_zigzag_braid', 'Zigzag fringe braid', 'zigzag', -0.62, 1.48, 'braid'],
    ['study_cropped_twins', 'Cropped fringe twin ties', 'cropped', -0.45, 1.48, 'twin_short'],
    ['study_uneven_twins', 'Uneven fringe twin ties', 'offset', -0.62, 1.65, 'twin_short'],
    ['study_loose_twins', 'Loose long twin tails', 'diagonal', -0.52, 1.56, 'twin'],
    ['study_scallop_twins', 'Scalloped long twin tails', 'scallop', -0.53, 1.64, 'twin'],
    ['study_curtain_twins', 'Curtain twin ties', 'split', -0.63, 1.67, 'twin_short'],
    ['study_cropped_buns', 'Cropped fringe mini buns', 'cropped', -0.42, 1.39, 'mini_buns'],
    ['study_scallop_buns', 'Scalloped mini buns', 'scallop', -0.45, 1.37, 'mini_buns'],
    ['study_offset_buns', 'Offset fringe high buns', 'offset', -0.57, 1.49, 'buns'],
    ['study_jagged_buns', 'Jagged fringe mini buns', 'jagged', -0.53, 1.43, 'mini_buns'],
    ['study_quiet_knot', 'Low knot and curtains', 'split', -0.43, 1.63, 'knot'],
    ['study_high_knot', 'High knot and straight fringe', 'blunt', -0.66, 1.54, 'knot'],
    ['study_raised_tail', 'Raised high ponytail', 'raised', -0.62, 1.69, 'tail'],
    ['study_jagged_tail', 'Jagged high ponytail', 'jagged', -0.63, 1.51, 'tail'],
    ['study_scallop_low', 'Scalloped low ponytail', 'scallop', -0.44, 1.63, 'low'],
    ['study_offset_low', 'Side-parted low ponytail', 'offset', -0.51, 1.72, 'low'],
    ['study_split_side', 'Split fringe side ponytail', 'split', -0.57, 1.65, 'side'],
    ['study_diagonal_tail', 'Diagonal fringe and side tie', 'diagonal', -0.41, 1.61, 'side'],
    ['study_offset_half', 'Side-parted half-up', 'offset', -0.56, 1.68, 'half'],
    ['study_veil_half', 'Veil fringe half-up', 'veil', -0.57, 1.78, 'half'],
    ['study_split_fan', 'Split fringe fan tail', 'split', -0.51, 1.78, 'fan'],
    ['study_zigzag_fan', 'Zigzag fringe fan tail', 'zigzag', -0.5, 1.66, 'fan'],
  ],
  male: [
    ['crest', 'Raised crest', 'raised', -0.83, 1.1, 'short'],
    ['loose_side', 'Loose side sweep', 'veil', -0.52, 1.3, 'short'],
    ['short_tie', 'Short tied back', 'cropped', -0.43, 1.16, 'low'],
    ['raven', 'Raven layers', 'jagged', -0.66, 1.34, 'feather'],
    ['scholar', 'Scholar part', 'split', -0.47, 1.25, 'bob'],
    ['trail', 'Trail ponytail', 'sweep', -0.56, 1.24, 'tail'],
    ['nape', 'Feathered nape', 'crescent', -0.54, 1.35, 'feather'],
    ['braided_nape', 'Braided nape', 'raised', -0.49, 1.18, 'braid'],
    ['cap_crop', 'Textured crop', 'jagged', -0.49, 1.08, 'short'],
    ['heavy_part', 'Heavy center part', 'split', -0.61, 1.42, 'long'],
    ['quiff', 'Angular quiff', 'raised', -0.78, 1.14, 'feather'],
    ['short_blunt', 'Short blunt fringe', 'blunt', -0.44, 1.09, 'short'],
    ['long_sweep', 'Long diagonal sweep', 'veil', -0.63, 1.58, 'long'],
    ['top_knot', 'High topknot', 'cropped', -0.55, 1.23, 'knot'],
    ['low_knot', 'Low knot', 'sweep', -0.45, 1.22, 'knot'],
    ['split_crop', 'Split crop', 'split', -0.46, 1.06, 'short'],
    ['brush_up', 'Brush up', 'raised', -0.9, 1.25, 'short'],
    ['taper', 'Tapered fringe', 'cropped', -0.37, 1.09, 'feather'],
    ['half_tie', 'Swept half-tie', 'crescent', -0.48, 1.39, 'half'],
    ['staggered', 'Staggered fringe', 'jagged', -0.56, 1.24, 'side'],
    // Original JRPG, fantasy anime and shōnen silhouette studies.
    ['study_broken_crop', 'Broken fringe crop', 'zigzag', -0.41, 1.16, 'short'],
    ['study_scallop_crop', 'Scalloped crop', 'scallop', -0.54, 1.18, 'short'],
    ['study_offset_crop', 'Offset fringe crop', 'offset', -0.5, 1.15, 'short'],
    ['study_diagonal_crop', 'Diagonal fringe crop', 'diagonal', -0.42, 1.13, 'short'],
    ['study_blunt_flat', 'Flat crown crop', 'blunt', -0.32, 1.11, 'short'],
    ['study_raised_flat', 'Short brushed crest', 'raised', -0.44, 1.16, 'short'],
    ['study_center_crop', 'Narrow center part', 'split', -0.38, 1.15, 'short'],
    ['study_tall_zigzag', 'Tall zigzag crest', 'zigzag', -0.92, 1.22, 'short'],
    ['study_tall_jagged', 'Tall jagged crown', 'jagged', -0.91, 1.28, 'short'],
    ['study_wide_raised', 'Wide brushed crown', 'raised', -0.72, 1.27, 'bob'],
    ['study_loose_pomp', 'Loose pompadour', 'raised', -0.88, 1.36, 'mullet'],
    ['study_temple_sweep', 'Sculpted temple sweep', 'sweep', -0.66, 1.37, 'short'],
    ['study_broken_sweep', 'Broken temple sweep', 'offset', -0.67, 1.54, 'feather'],
    ['study_deep_diagonal', 'Deep diagonal fringe', 'diagonal', -0.63, 1.45, 'bob'],
    ['study_split_wings', 'Split fringe wings', 'split', -0.61, 1.5, 'feather'],
    ['study_raised_feather', 'Brushed-back feathers', 'raised', -0.65, 1.18, 'feather'],
    ['study_scallop_feather', 'Scalloped feather cut', 'scallop', -0.57, 1.42, 'feather'],
    ['study_zigzag_feather', 'Zigzag feather cut', 'zigzag', -0.66, 1.33, 'feather'],
    ['study_taper_lob', 'Tapered shoulder cut', 'cropped', -0.49, 1.42, 'lob'],
    ['study_offset_lob', 'Offset shoulder cut', 'offset', -0.46, 1.58, 'lob'],
    ['study_veil_lob', 'Veil fringe shoulder cut', 'veil', -0.51, 1.65, 'lob'],
    ['study_split_lob', 'Middle-parted shoulder cut', 'split', -0.53, 1.73, 'lob'],
    ['study_blunt_shag', 'Blunt fringe shag', 'blunt', -0.46, 1.28, 'mullet'],
    ['study_zigzag_shag', 'Zigzag fringe shag', 'zigzag', -0.61, 1.44, 'mullet'],
    ['study_swept_shag', 'Swept-back shag', 'sweep', -0.64, 1.29, 'mullet'],
    ['study_jagged_mane', 'Jagged shoulder mane', 'jagged', -0.74, 1.6, 'mane'],
    ['study_diagonal_mane', 'Diagonal shoulder mane', 'diagonal', -0.65, 1.66, 'mane'],
    ['study_center_mane', 'Middle-parted mane', 'split', -0.55, 1.76, 'mane'],
    ['study_brushed_mane', 'Brushed-back mane', 'raised', -0.66, 1.39, 'mane'],
    ['study_short_bob', 'Short helmet bob', 'blunt', -0.37, 1.27, 'bob'],
    ['study_scallop_bob', 'Scalloped chin cut', 'scallop', -0.47, 1.47, 'bob'],
    ['study_offset_bob', 'Offset chin cut', 'offset', -0.51, 1.55, 'bob'],
    ['study_brushed_low', 'Brushed-back low tie', 'raised', -0.52, 1.25, 'low'],
    ['study_split_low', 'Center-parted low tie', 'split', -0.45, 1.53, 'low'],
    ['study_zigzag_low', 'Zigzag low tie', 'zigzag', -0.6, 1.32, 'low'],
    ['study_scallop_half', 'Scalloped half tie', 'scallop', -0.56, 1.42, 'half'],
    ['study_offset_half', 'Offset half tie', 'offset', -0.48, 1.56, 'half'],
    ['study_diagonal_half', 'Long diagonal half tie', 'diagonal', -0.61, 1.63, 'half'],
    ['study_cropped_fan', 'Cropped fan tail', 'cropped', -0.48, 1.29, 'fan'],
    ['study_raised_fan', 'Brushed-back fan tail', 'raised', -0.65, 1.32, 'fan'],
    ['study_side_tie', 'Offset fringe side tie', 'offset', -0.53, 1.47, 'side'],
    ['study_diagonal_high', 'Diagonal fringe high tie', 'diagonal', -0.59, 1.44, 'tail'],
    ['study_zigzag_high', 'Zigzag fringe high tie', 'zigzag', -0.7, 1.3, 'tail'],
    ['study_scallop_knot', 'Scalloped high knot', 'scallop', -0.62, 1.38, 'knot'],
    ['study_split_knot', 'Center-parted low knot', 'split', -0.45, 1.48, 'knot'],
    ['study_brushed_knot', 'Brush-up top knot', 'raised', -0.77, 1.21, 'knot'],
    ['study_stepped_braid', 'Stepped fringe nape braid', 'zigzag', -0.63, 1.34, 'braid'],
    ['study_scallop_braid', 'Scalloped nape braid', 'scallop', -0.49, 1.42, 'braid'],
    ['study_curtain_braid', 'Curtained nape braid', 'split', -0.52, 1.55, 'braid'],
    ['study_paired_plaits', 'Brushed crown twin plaits', 'raised', -0.58, 1.32, 'twin_braid'],
  ],
};

function animeRearShape(rear, view, top) {
  const profile = view === 'side';
  const pair = view !== 'side';
  const at = profile ? -0.83 : rear === 'buns' || rear === 'mini_buns' ? 1.11 : 0.96;
  const shape = (points, x) => ({ p: points.map(([u, v]) => [x + u, v]) });
  const tail = [
    [-0.24, 0.09],
    [0.14, -0.06],
    [0.49, 0.46],
    [0.64, 1.47],
    [0.44, 2.64],
    [0.14, 2.85],
    [0.23, 2.15],
    [-0.05, 1.2],
  ];
  const bun = [
    [-0.43, 0.18],
    [-0.38, -0.33],
    [-0.1, -0.59],
    [0.29, -0.54],
    [0.5, -0.21],
    [0.45, 0.25],
    [0.09, 0.44],
  ];
  const ribbon = (x, y) => ({
    p: [
      [x - 0.22, y - 0.09],
      [x + 0.17, y - 0.09],
      [x + 0.18, y + 0.1],
      [x - 0.22, y + 0.1],
    ],
    tie: true,
  });
  const mirrored = points => points.map(([u, v]) => [-u, v]).reverse();
  if (['twin', 'twin_short', 'buns', 'mini_buns'].includes(rear)) {
    const length =
      rear === 'twin'
        ? tail
        : rear === 'twin_short'
          ? tail.map(([x, y]) => [x * 1.2, y * 0.64])
          : rear === 'mini_buns'
            ? bun.map(([x, y]) => [x * 0.76, y * 0.76 - 0.14])
            : bun;
    const piece = shape(profile ? mirrored(length) : length, at);
    if (!pair) return [piece, ribbon(at, 0.12)];
    return [piece, shape(mirrored(length), -at), ribbon(at, 0.12), ribbon(-at, 0.12)];
  }
  if (rear === 'knot')
    return [
      shape(
        bun.map(([x, y]) => [x * 0.73, y * 0.75 + (top < -0.5 ? -0.69 : 0.82)]),
        profile ? -0.74 : 0.04
      ),
    ];
  if (['tail', 'side', 'low', 'half', 'fan'].includes(rear)) {
    const origin = rear === 'side' ? at : profile ? -0.75 : 0.19;
    const fall = rear === 'low' ? 0.62 : rear === 'half' ? 0.28 : 0;
    const plume =
      rear === 'fan'
        ? [
            [-0.18, 0.04],
            [0.2, 0.02],
            [0.68, 0.68],
            [0.88, 1.68],
            [0.51, 1.51],
            [0.5, 2.16],
            [0.12, 1.76],
            [-0.2, 2],
            [-0.21, 1.4],
            [-0.36, 1.58],
            [-0.33, 0.74],
          ]
        : tail;
    return [
      shape(
        (profile ? mirrored(plume) : plume).map(([x, y]) => [x, y + fall]),
        origin
      ),
      ribbon(origin, 0.12 + fall),
    ];
  }
  if (rear === 'braid' || rear === 'twin_braid') {
    const origin = profile ? -0.85 : 0.85;
    const links = x =>
      [0, 1, 2, 3, 4].map(n => {
        const y = 0.65 + n * 0.39;
        return shape(
          [
            [-0.29, y],
            [0, y - 0.14],
            [0.27, y],
            [0.23, y + 0.28],
            [0, y + 0.45],
            [-0.24, y + 0.27],
          ],
          x
        );
      });
    const braid = [...links(origin), ribbon(origin, 2.66)];
    return rear === 'twin_braid' && !profile ? [...braid, ...links(-origin), ribbon(-origin, 2.66)] : braid;
  }
  const length = { short: 1.22, bob: 1.62, long: 3.12, feather: 1.88, lob: 2.04, mullet: 2.28, mane: 2.86 }[rear];
  const right = profile ? (rear === 'mullet' ? 0.24 : 0.6) : rear === 'mane' ? 1.43 : 1.15;
  const left = rear === 'mane' ? -1.43 : -1.24;
  const scallop = rear === 'mullet' || rear === 'mane' ? 0.39 : 0.19;
  return [
    {
      p: [
        [left, 0.1],
        [-0.76, top],
        [0.47, top],
        [right, 0.15],
        [right + 0.16, length - 0.4],
        [right - 0.2, length],
        [0.35, length - scallop],
        [-0.28, length],
        [-1.09, length - 0.14],
        [left - 0.08, length - 0.63],
      ],
    },
  ];
}

function animeCap(fringe, top, profile) {
  const bangs = animeFringes[fringe];
  const p = profile ? sideCap(bangs, top) : cap(bangs, top);
  if (fringe === 'raised' || fringe === 'jagged') {
    const crown =
      fringe === 'raised'
        ? [
            [-0.86, top + 0.13],
            [-0.64, top - 0.37],
            [-0.12, top - 0.43],
            [0.52, top - 0.18],
            [0.88, top + 0.18],
          ]
        : [
            [-0.88, top + 0.26],
            [-0.96, top - 0.08],
            [-0.48, top + 0.09],
            [-0.33, top - 0.35],
            [0.02, top - 0.12],
            [0.47, top - 0.29],
            [0.57, top + 0.01],
            [0.87, top - 0.08],
            [0.93, top + 0.23],
          ];
    p.splice(1, 4, ...crown);
  } else if (fringe === 'crescent' || fringe === 'split') {
    p.splice(
      1,
      4,
      [-1.06, top + 0.24],
      [-0.77, top],
      [-0.3, top - 0.16],
      [0.06, top - 0.06],
      [0.44, top - 0.12],
      [0.85, top + 0.04],
      [1.03, top + 0.27]
    );
  }
  return p;
}

for (const [group, cuts] of Object.entries(animeCuts)) {
  for (const [key, label, fringe, top, lock, rear] of cuts) {
    const id = (group === 'female' ? 'f_' : 'm_') + key;
    const back = animeRearShape(rear, 'back', top);
    HAIR_STYLES[id] = {
      label,
      group,
      behind: { front: animeRearShape(rear, 'front', top), side: animeRearShape(rear, 'side', top), back },
      parts: {
        front: [{ p: animeCap(fringe, top, false) }],
        side: [{ p: animeCap(fringe, top, true) }],
        back: [{ p: cap([], top, 1.13, 1.15) }],
      },
    };
    HAIR_LOCK_LENGTH[id] = lock;
  }
}

const HAIR_IDS = Object.keys(HAIR_STYLES);
const hairIdsFor = group => HAIR_IDS.filter(id => group === 'all' || HAIR_STYLES[id].group === group);
// Female and Male have their own catalogs. Unspecified and Nonbinary offer both.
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
  const i = Math.max(0, party?.indexOf(o) ?? 0);
  return defaultHair(o.gender, i);
}
/** A hair color is one of HAIR_COLORS or, from edit mode, any '#rrggbb'. */
const hairHex = id => HAIR_COLORS[id] || (/^#[0-9a-f]{6}$/i.test(id) ? id : HAIR_COLORS.dark_brown);
function hairColorOf(o) {
  if (o.hairColor && (HAIR_COLORS[o.hairColor] || o.hairColor[0] === '#')) return hairHex(o.hairColor);
  const i = Math.max(0, party?.indexOf(o) ?? 0);
  return HAIR_COLORS[defaultHairColor(i)];
}
// Step to the next style in the member's gender group (used by pickers and tests).
function cycleHair(o, dir = 1) {
  const list = hairIdsFor(hairGroupFor(o.gender));
  const i = list.indexOf(hairOf(o));
  o.hair = list[(i + dir + list.length) % list.length];
  return o.hair;
}

// ---------- facial hair (10 beards + 10 mustaches) ----------
const BEARD_STYLES = {
  none: { label: 'None' },
  stubble: { label: 'Stubble' },
  goatee: { label: 'Goatee' },
  chin_curtain: { label: 'Chin Curtain' },
  van_dyke: { label: 'Van Dyke' },
  full_trim: { label: 'Full Trim' },
  lumberjack: { label: 'Lumberjack' },
  forked: { label: 'Forked' },
  braided: { label: 'Braided' },
  mutton_chops: { label: 'Mutton Chops' },
  wizard: { label: 'Wizard' },
};
const BEARD_IDS = Object.keys(BEARD_STYLES);

const MUSTACHE_STYLES = {
  none: { label: 'None' },
  pencil: { label: 'Pencil' },
  chevron: { label: 'Chevron' },
  handlebar: { label: 'Handlebar' },
  walrus: { label: 'Walrus' },
  horseshoe: { label: 'Horseshoe' },
  brush: { label: 'Brush' },
  imperial: { label: 'Imperial' },
  fu_manchu: { label: 'Fu Manchu' },
  scruff: { label: 'Scruff' },
  curl: { label: 'Curl' },
};
const MUSTACHE_IDS = Object.keys(MUSTACHE_STYLES);

const beardOf = o => (o.beard && BEARD_STYLES[o.beard] ? o.beard : 'none');
const mustacheOf = o => (o.mustache && MUSTACHE_STYLES[o.mustache] ? o.mustache : 'none');

function facialFacet(pts, fill, line = 0) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) {
    ctx.strokeStyle = '#241512';
    ctx.lineWidth = line;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function drawBeard(id, i, color) {
  if (!id || id === 'none' || i > 4) return;
  const step = Math.PI / 4;
  const profile = i === 0 || i === 4;
  const side = Math.cos(i * step);
  const dark = shade(color, 0.62);
  const hi = shade(color, 1.24);
  ctx.save();
  if (i === 4) {
    ctx.translate(128, 0);
    ctx.scale(-1, 1);
  }
  const cx = profile ? 79 : 64 + side * 11;
  const lw = 2.8;
  const pt = (lx, ly) => [
    profile ? (lx < 0 ? 79 + lx * 0.85 : 79 + lx * 0.42) : cx + lx * (1 - Math.abs(side) * 0.16),
    ly,
  ];
  const poly = (pts, fill = color, line = lw) =>
    facialFacet(
      pts.map(([x, y]) => pt(x, y)),
      fill,
      line
    );

  if (id === 'stubble') {
    ctx.globalAlpha = 0.38;
    poly(
      [
        [-25, 57],
        [-18, 69],
        [0, 78],
        [18, 69],
        [25, 57],
        [20, 62],
        [11, 71],
        [0, 73],
        [-11, 71],
        [-20, 62],
      ],
      dark,
      0
    );
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = shade(color, 0.45);
    for (let k = -14; k <= 14; k += 4) {
      const [x, y] = pt(k, 72 + (Math.abs(k) < 7 ? 2 : -2));
      ctx.fillRect(x - 0.8, y, 1.6, 2.2);
    }
    ctx.globalAlpha = 1;
  } else if (id === 'goatee') {
    poly(
      [
        [-9, 71],
        [9, 71],
        [6, 82],
        [0, 88],
        [-6, 82],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [8, 72],
        [5, 81],
        [0, 86],
      ],
      dark,
      0
    );
    poly(
      [
        [-6, 73],
        [-2, 73],
        [-2, 81],
        [-4, 79],
      ],
      hi,
      0
    );
  } else if (id === 'chin_curtain') {
    poly(
      [
        [-25, 55],
        [-21, 56],
        [-17, 68],
        [0, 74],
        [17, 68],
        [21, 56],
        [25, 55],
        [22, 69],
        [11, 79],
        [0, 81],
        [-11, 79],
        [-22, 69],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 74],
        [17, 68],
        [21, 56],
        [24, 56],
        [21, 69],
        [11, 79],
        [0, 80],
      ],
      dark,
      0
    );
  } else if (id === 'van_dyke') {
    poly(
      [
        [-3, 71],
        [3, 71],
        [2, 76],
        [-2, 76],
      ],
      color,
      2.1
    );
    poly(
      [
        [-10, 74],
        [10, 74],
        [5, 83],
        [0, 91],
        [-5, 83],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 75],
        [8, 75],
        [4, 83],
        [0, 89],
      ],
      dark,
      0
    );
    poly(
      [
        [-6, 76],
        [-2, 76],
        [-2, 82],
      ],
      hi,
      0
    );
  } else if (id === 'full_trim') {
    poly(
      [
        [-26, 56],
        [-19, 61],
        [-10, 71],
        [10, 71],
        [19, 61],
        [26, 56],
        [23, 72],
        [13, 83],
        [0, 86],
        [-13, 83],
        [-23, 72],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [11, 72],
        [20, 62],
        [25, 58],
        [22, 72],
        [13, 83],
        [0, 85],
      ],
      dark,
      0
    );
    poly(
      [
        [-19, 65],
        [-10, 73],
        [-6, 79],
        [-14, 77],
      ],
      hi,
      0
    );
  } else if (id === 'lumberjack') {
    poly(
      [
        [-27, 56],
        [-19, 62],
        [-9, 71],
        [9, 71],
        [19, 62],
        [27, 56],
        [28, 74],
        [20, 90],
        [9, 96],
        [-9, 96],
        [-20, 90],
        [-28, 74],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [10, 72],
        [20, 63],
        [26, 58],
        [27, 74],
        [19, 89],
        [9, 95],
        [0, 95],
      ],
      dark,
      0
    );
    poly(
      [
        [-21, 66],
        [-11, 74],
        [-9, 87],
        [-17, 81],
      ],
      hi,
      0
    );
  } else if (id === 'forked') {
    poly(
      [
        [-25, 56],
        [-17, 63],
        [-8, 71],
        [8, 71],
        [17, 63],
        [25, 56],
        [23, 74],
        [17, 90],
        [10, 102],
        [4, 88],
        [0, 83],
        [-4, 88],
        [-10, 102],
        [-17, 90],
        [-23, 74],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [9, 72],
        [18, 64],
        [24, 58],
        [22, 74],
        [16, 89],
        [10, 100],
        [4, 87],
        [0, 82],
      ],
      dark,
      0
    );
    poly(
      [
        [-18, 66],
        [-10, 74],
        [-10, 91],
        [-15, 82],
      ],
      hi,
      0
    );
  } else if (id === 'braided') {
    poly(
      [
        [-24, 57],
        [-17, 63],
        [-9, 71],
        [9, 71],
        [17, 63],
        [24, 57],
        [21, 72],
        [10, 83],
        [6, 106],
        [0, 111],
        [-6, 106],
        [-10, 83],
        [-21, 72],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [10, 72],
        [20, 62],
        [23, 59],
        [20, 72],
        [9, 83],
        [5, 105],
        [0, 109],
      ],
      dark,
      0
    );
    poly(
      [
        [-7, 94],
        [7, 94],
        [6, 99],
        [-6, 99],
      ],
      '#d4a353',
      2.0
    );
    poly(
      [
        [-6, 85],
        [6, 89],
        [-6, 93],
      ],
      dark,
      0
    );
  } else if (id === 'mutton_chops') {
    poly(
      [
        [-28, 52],
        [-18, 56],
        [-12, 66],
        [-10, 78],
        [-22, 81],
        [-29, 69],
      ],
      color,
      lw
    );
    poly(
      [
        [-18, 58],
        [-13, 67],
        [-12, 77],
        [-18, 78],
      ],
      dark,
      0
    );
    if (!profile) {
      poly(
        [
          [28, 52],
          [18, 56],
          [12, 66],
          [10, 78],
          [22, 81],
          [29, 69],
        ],
        color,
        lw
      );
      poly(
        [
          [18, 58],
          [13, 67],
          [12, 77],
          [18, 78],
        ],
        dark,
        0
      );
    }
  } else if (id === 'wizard') {
    poly(
      [
        [-25, 57],
        [-17, 64],
        [-8, 71],
        [8, 71],
        [17, 64],
        [25, 57],
        [24, 75],
        [16, 95],
        [8, 110],
        [0, 121],
        [-8, 110],
        [-16, 95],
        [-24, 75],
      ],
      color,
      lw
    );
    poly(
      [
        [0, 72],
        [9, 72],
        [18, 65],
        [24, 59],
        [23, 75],
        [15, 94],
        [7, 109],
        [0, 119],
      ],
      dark,
      0
    );
    poly(
      [
        [-17, 69],
        [-7, 77],
        [-4, 106],
        [-11, 95],
        [-16, 81],
      ],
      hi,
      0
    );
  }
  ctx.restore();
}

function drawMustache(id, i, color) {
  if (!id || id === 'none' || i > 4) return;
  const step = Math.PI / 4;
  const profile = i === 0 || i === 4;
  const side = Math.cos(i * step);
  const dark = shade(color, 0.62);
  const hi = shade(color, 1.24);
  ctx.save();
  if (i === 4) {
    ctx.translate(128, 0);
    ctx.scale(-1, 1);
  }
  const mx = profile ? 87 : 64 + side * 11 + side * 5;
  ctx.translate(mx, 67);
  ctx.scale(profile ? 0.62 : 1 - Math.abs(side) * 0.14, 1);
  const lw = 2.4;

  if (id === 'pencil') {
    facialFacet(
      [
        [-11, 1],
        [-5, -2.5],
        [0, -1],
        [5, -2.5],
        [11, 1],
        [6, 1.5],
        [0, 0.6],
        [-6, 1.5],
      ],
      color,
      2.0
    );
  } else if (id === 'chevron') {
    facialFacet(
      [
        [-14, 3],
        [-10, -3],
        [0, -4],
        [10, -3],
        [14, 3],
        [8, 3.5],
        [0, 2],
        [-8, 3.5],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -3.5],
        [9, -2.5],
        [13, 2.5],
        [7, 3],
        [0, 1.8],
      ],
      dark,
      0
    );
    facialFacet(
      [
        [-10, -1.5],
        [-3, -2.5],
        [-3, 0.2],
        [-9, 0.6],
      ],
      hi,
      0
    );
  } else if (id === 'handlebar') {
    facialFacet(
      [
        [-20, -4],
        [-17, -6],
        [-13, 0],
        [-6, -3],
        [0, -1.5],
        [6, -3],
        [13, 0],
        [17, -6],
        [20, -4],
        [16, 4],
        [7, 3],
        [0, 1.5],
        [-7, 3],
        [-16, 4],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -1.2],
        [6, -2.8],
        [13, 0.5],
        [17, -5.2],
        [19.5, -3.5],
        [15.5, 3.5],
        [7, 2.5],
        [0, 1.2],
      ],
      dark,
      0
    );
  } else if (id === 'walrus') {
    facialFacet(
      [
        [-15, 7],
        [-14, -2],
        [-6, -4.5],
        [6, -4.5],
        [14, -2],
        [15, 7],
        [9, 8.5],
        [0, 6.5],
        [-9, 8.5],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -4],
        [6, -4],
        [13.5, -1.5],
        [14.5, 6.5],
        [8.5, 8],
        [0, 6],
      ],
      dark,
      0
    );
    facialFacet(
      [
        [-11, -1],
        [-4, -3],
        [-3, 3],
        [-10, 4],
      ],
      hi,
      0
    );
  } else if (id === 'horseshoe') {
    facialFacet(
      [
        [-14, 14],
        [-13, -2],
        [-6, -4],
        [6, -4],
        [13, -2],
        [14, 14],
        [9, 14],
        [8.5, 2],
        [0, 1.5],
        [-8.5, 2],
        [-9, 14],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -3.5],
        [12.5, -1.5],
        [13.5, 13.5],
        [9.5, 13.5],
        [9, 1.5],
        [0, 1],
      ],
      dark,
      0
    );
  } else if (id === 'brush') {
    facialFacet(
      [
        [-9, -3],
        [9, -3],
        [9.5, 3],
        [-9.5, 3],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -2.8],
        [8.8, -2.8],
        [9.2, 2.8],
        [0, 2.8],
      ],
      dark,
      0
    );
    facialFacet(
      [
        [-7, -1.8],
        [-2, -1.8],
        [-2, 0.4],
        [-7, 0.4],
      ],
      hi,
      0
    );
  } else if (id === 'imperial') {
    facialFacet(
      [
        [-21, -7],
        [-15, -3],
        [-8, -3.5],
        [0, -2],
        [8, -3.5],
        [15, -3],
        [21, -7],
        [17, 1],
        [10, 4],
        [0, 2],
        [-10, 4],
        [-17, 1],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -1.8],
        [8, -3.2],
        [15, -2.8],
        [20, -6.2],
        [16.5, 0.8],
        [10, 3.6],
        [0, 1.8],
      ],
      dark,
      0
    );
  } else if (id === 'fu_manchu') {
    facialFacet(
      [
        [-14, 21],
        [-12, 1],
        [-5, -3],
        [5, -3],
        [12, 1],
        [14, 21],
        [10, 19],
        [8, 2.5],
        [0, 1],
        [-8, 2.5],
        [-10, 19],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -2.8],
        [5, -2.8],
        [11.5, 1],
        [13.5, 20],
        [10.3, 18.5],
        [8.2, 2.2],
        [0, 0.8],
      ],
      dark,
      0
    );
  } else if (id === 'scruff') {
    facialFacet(
      [
        [-12, 2],
        [-9, -2.5],
        [-4, -1.5],
        [0, -3.5],
        [4, -1.5],
        [9, -2.5],
        [12, 2],
        [7, 3],
        [2, 1.5],
        [-2, 3],
        [-7, 2],
      ],
      color,
      2.0
    );
  } else if (id === 'curl') {
    facialFacet(
      [
        [-16, -2],
        [-13, -5],
        [-10, -1],
        [-4, -3],
        [0, -1.5],
        [4, -3],
        [10, -1],
        [13, -5],
        [16, -2],
        [12, 3.5],
        [6, 2],
        [0, 1.5],
        [-6, 2],
        [-12, 3.5],
      ],
      color,
      lw
    );
    facialFacet(
      [
        [0, -1.2],
        [4, -2.8],
        [10, -0.8],
        [13, -4.5],
        [15.5, -1.8],
        [11.8, 3.2],
        [6, 1.8],
        [0, 1.2],
      ],
      dark,
      0
    );
  }
  ctx.restore();
}

// ---------- face variations (eyes, brows, mouths, blemishes, accessories) ----------
const EYE_STYLES = {
  // male (15)
  m_default: { label: 'Classic (M)', group: 'male' },
  m_sharp: { label: 'Sharp', group: 'male' },
  m_narrow: { label: 'Narrow', group: 'male' },
  m_fierce: { label: 'Fierce', group: 'male' },
  m_tired: { label: 'Tired', group: 'male' },
  m_stoic: { label: 'Stoic', group: 'male' },
  m_wide: { label: 'Wide (M)', group: 'male' },
  m_scar_brow: { label: 'Brooding', group: 'male' },
  m_slanted: { label: 'Slanted', group: 'male' },
  m_round: { label: 'Round (M)', group: 'male' },
  m_sleepy: { label: 'Sleepy', group: 'male' },
  m_smirk: { label: 'Sly', group: 'male' },
  m_diamond: { label: 'Diamond', group: 'male' },
  m_hollow: { label: 'Hollow', group: 'male' },
  m_hawk: { label: 'Hawk', group: 'male' },
  // female (15)
  f_default: { label: 'Classic (F)', group: 'female' },
  f_doe: { label: 'Doe', group: 'female' },
  f_cat: { label: 'Cat Eye', group: 'female' },
  f_lash: { label: 'Long Lash', group: 'female' },
  f_sparkle: { label: 'Sparkle', group: 'female' },
  f_droopy: { label: 'Droopy', group: 'female' },
  f_almond: { label: 'Almond', group: 'female' },
  f_tsurime: { label: 'Tsurime', group: 'female' },
  f_shy: { label: 'Shy', group: 'female' },
  f_wide: { label: 'Wide (F)', group: 'female' },
  f_almond_sharp: { label: 'Sharp Almond', group: 'female' },
  f_star: { label: 'Starry', group: 'female' },
  f_crescent: { label: 'Happy Arc', group: 'female' },
  f_half_lid: { label: 'Half-Lid', group: 'female' },
  f_doll: { label: 'Doll', group: 'female' },
  // special
  nekomimi: { label: 'Nekomimi (>.<)', group: 'all' },
};
const EYE_IDS = Object.keys(EYE_STYLES);

const BROW_STYLES = {
  default: { label: 'Default' },
  thick: { label: 'Thick' },
  thin: { label: 'Thin' },
  arched: { label: 'Arched' },
  straight: { label: 'Straight' },
  angry: { label: 'Angry' },
  sad: { label: 'Sad' },
  raised: { label: 'Raised' },
  slit: { label: 'Slit' },
  short: { label: 'Short' },
  bushy: { label: 'Bushy' },
  curved: { label: 'Curved' },
  sharp: { label: 'Sharp' },
  worried: { label: 'Worried' },
  mono: { label: 'Joined' },
  stub: { label: 'Stub' },
};
const BROW_IDS = Object.keys(BROW_STYLES);

const MOUTH_STYLES = {
  // male (15)
  m_default: { label: 'Classic (M)', group: 'male' },
  m_grin: { label: 'Grin (M)', group: 'male' },
  m_smirk: { label: 'Smirk (M)', group: 'male' },
  m_frown: { label: 'Frown (M)', group: 'male' },
  m_scowl: { label: 'Scowl', group: 'male' },
  m_line: { label: 'Flat Line', group: 'male' },
  m_open_grin: { label: 'Open Grin', group: 'male' },
  m_fang: { label: 'Fang (M)', group: 'male' },
  m_wry: { label: 'Wry', group: 'male' },
  m_snarl: { label: 'Snarl', group: 'male' },
  m_pursed: { label: 'Pursed', group: 'male' },
  m_shout: { label: 'Shout', group: 'male' },
  m_crooked: { label: 'Crooked', group: 'male' },
  m_clench: { label: 'Clenched', group: 'male' },
  m_yawn: { label: 'Yawn', group: 'male' },
  // female (15)
  f_default: { label: 'Classic (F)', group: 'female' },
  f_smile: { label: 'Smile', group: 'female' },
  f_grin: { label: 'Grin (F)', group: 'female' },
  f_pout: { label: 'Pout', group: 'female' },
  f_smirk: { label: 'Smirk (F)', group: 'female' },
  f_oh: { label: 'Surprised (o)', group: 'female' },
  f_shy: { label: 'Shy', group: 'female' },
  f_fang: { label: 'Fang (F)', group: 'female' },
  f_kiss: { label: 'Kiss', group: 'female' },
  f_wavy: { label: 'Wavy', group: 'female' },
  f_giggle: { label: 'Giggle', group: 'female' },
  f_frown: { label: 'Frown (F)', group: 'female' },
  f_parted: { label: 'Parted', group: 'female' },
  f_tiny: { label: 'Tiny Smile', group: 'female' },
  f_happy: { label: 'Beaming', group: 'female' },
  // special
  nekomimi: { label: 'Nekomimi (3)', group: 'all' },
};
const MOUTH_IDS = Object.keys(MOUTH_STYLES);

const BLEMISH_STYLES = {
  none: { label: 'None' },
  scar_eye_l: { label: 'Eye Scar (L)' },
  scar_eye_r: { label: 'Eye Scar (R)' },
  scar_cheek_l: { label: 'Cheek Scar (L)' },
  scar_cheek_r: { label: 'Cheek Scar (R)' },
  scar_cross: { label: 'Cross Scar' },
  scar_nose: { label: 'Nose Scar' },
  scar_lip: { label: 'Lip Scar' },
  freckles: { label: 'Freckles' },
  mole_eye_l: { label: 'Mole Eye (L)' },
  mole_eye_r: { label: 'Mole Eye (R)' },
  mole_lip: { label: 'Mole Lip' },
  blush_lines: { label: 'Anime Blush' },
  birthmark_cheek: { label: 'Birthmark' },
  bruise_cheek: { label: 'Bruise' },
  crack_paint: { label: 'War Paint' },
};
const BLEMISH_IDS = Object.keys(BLEMISH_STYLES);

const FACE_ACC_STYLES = {
  none: { label: 'None' },
  earring_hoop: { label: 'Hoop Earrings' },
  earring_stud: { label: 'Stud Earrings' },
  earring_drop: { label: 'Drop Earrings' },
  ear_cuff: { label: 'Ear Cuff' },
  nose_ring: { label: 'Nose Ring' },
  nose_stud: { label: 'Nose Stud' },
  lip_ring: { label: 'Lip Ring' },
  monocle: { label: 'Monocle' },
  glasses_round: { label: 'Round Glasses' },
  glasses_rect: { label: 'Rect Glasses' },
  eyepatch_l: { label: 'Eyepatch (L)' },
  eyepatch_r: { label: 'Eyepatch (R)' },
  bandage_nose: { label: 'Nose Bandage' },
  bandage_cheek: { label: 'Cheek Bandage' },
  hairpin_cross: { label: 'Cross Pin' },
};
const FACE_ACC_IDS = Object.keys(FACE_ACC_STYLES);

const eyeOf = o => (o.eyes && EYE_STYLES[o.eyes] ? o.eyes : o.gender === 'Female' ? 'f_default' : 'm_default');
const browOf = o => (o.brows && BROW_STYLES[o.brows] ? o.brows : 'default');
const mouthOf = o => (o.mouth && MOUTH_STYLES[o.mouth] ? o.mouth : o.gender === 'Female' ? 'f_default' : 'm_default');
const blemishOf = o => (o.blemish && BLEMISH_STYLES[o.blemish] ? o.blemish : 'none');
const faceAccOf = o =>
  Array.isArray(o.faceAcc) ? o.faceAcc.filter(id => id && id !== 'none' && FACE_ACC_STYLES[id]).slice(0, 3) : [];

function drawRoundRect(x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawCustomEyes(styleId, o, eyes, center, side, profile, gaze, ink) {
  const isFem = styleId.startsWith('f_') || o.gender === 'Female';
  const irisCol = o.cid === 'knight' ? '#6099c0' : isFem ? '#c96f8f' : '#68a796';

  if (styleId === 'nekomimi' || styleId === 'f_crescent') {
    for (const sign of eyes) {
      const x = center + sign * (14 - Math.abs(side) * 6);
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = styleId === 'nekomimi' ? 3.2 : 2.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (styleId === 'nekomimi') {
        const dir = -sign || side || 1; // points inward: > <
        // >.< squeezed happy anime eyes
        ctx.moveTo(x - dir * 7, 49);
        ctx.lineTo(x + dir * 5, 55);
        ctx.lineTo(x - dir * 7, 61);
      } else {
        ctx.moveTo(x - 7, 56);
        ctx.quadraticCurveTo(x, 46, x + 7, 56);
      }
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  for (const sign of eyes) {
    const x = center + sign * (14 - Math.abs(side) * 6);
    const dir = sign || -side || 1;
    let w = profile ? 7 : (isFem ? 10 : 9) - Math.max(0, -sign * side * 2);
    let top = 50;
    let bottom = isFem ? 63 : 61;
    let slant = 0;
    let lash = isFem ? 2.6 : 2.5;
    let irisScale = 1;
    let sparkle = false;
    let star = false;
    let pupilOnly = false;
    let lid = false;

    switch (styleId) {
      case 'm_sharp':
      case 'f_almond_sharp':
        top = 51;
        bottom = 60;
        slant = -2.5 * dir;
        lash = 3.1;
        break;
      case 'm_narrow':
        top = 53;
        bottom = 59;
        lash = 2.8;
        break;
      case 'm_fierce':
      case 'm_hawk':
        top = 51;
        bottom = 59;
        slant = -3.8 * dir;
        lash = 3.2;
        irisScale = 0.85;
        break;
      case 'm_tired':
      case 'm_sleepy':
      case 'f_half_lid':
        top = 54;
        bottom = 62;
        lid = true;
        break;
      case 'm_stoic':
        top = 52;
        bottom = 60;
        break;
      case 'm_wide':
      case 'f_wide':
      case 'f_doll':
        w += 1;
        top = 47;
        bottom = 64;
        irisScale = 1.15;
        break;
      case 'm_scar_brow':
        top = 51;
        bottom = 60;
        slant = -2 * dir;
        break;
      case 'm_slanted':
      case 'f_tsurime':
        top = 50;
        bottom = 61;
        slant = -3.5 * dir;
        lash = 3.0;
        break;
      case 'm_round':
      case 'f_doe':
        top = 48;
        bottom = 63;
        irisScale = 1.12;
        break;
      case 'm_smirk':
        top = 53;
        bottom = 60;
        slant = -1.8 * dir;
        break;
      case 'm_diamond':
        top = 49;
        bottom = 61;
        irisScale = 0.8;
        break;
      case 'm_hollow':
        top = 49;
        bottom = 62;
        pupilOnly = true;
        break;
      case 'f_cat':
        top = 49;
        bottom = 62;
        slant = -2.2 * dir;
        lash = 3.4;
        break;
      case 'f_lash':
        top = 49;
        bottom = 63;
        lash = 3.5;
        break;
      case 'f_sparkle':
        top = 48;
        bottom = 64;
        sparkle = true;
        break;
      case 'f_droopy':
      case 'f_shy':
        top = 51;
        bottom = 63;
        slant = 2.6 * dir;
        break;
      case 'f_almond':
        top = 50;
        bottom = 62;
        break;
      case 'f_star':
        top = 48;
        bottom = 64;
        star = true;
        break;
      default:
        break;
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - w, top + 2 - slant);
    ctx.quadraticCurveTo(x - 1, top - 7, x + w, top + slant);
    ctx.quadraticCurveTo(x + w - 1, bottom, x, bottom);
    ctx.quadraticCurveTo(x - w + 2, bottom, x - w, top + 2 - slant);
    ctx.closePath();
    ctx.fillStyle = '#fff5e7';
    ctx.fill();
    ctx.clip();

    const iris = x + side * 2 + gaze * 2;
    const iw = 10 * irisScale;
    const ih = Math.max(8, bottom - top + 1) * irisScale;
    if (pupilOnly) {
      drawRoundRect(iris - 2.5, (top + bottom) / 2 - 3, 5, 6, 2.5, ink);
    } else {
      drawRoundRect(iris - iw / 2, top - 2, iw, ih, 4, ink);
      drawRoundRect(iris - iw * 0.35, top + 2, iw * 0.7, ih * 0.72, 2, irisCol);
      drawRoundRect(iris - 2, top + 1, 4, Math.min(8, ih * 0.55), 2, ink);
      drawRoundRect(iris - 3, top + 1, 3, 3, 1, '#fff9e6');
      if (sparkle) drawRoundRect(iris + 1.2, bottom - 5, 2.2, 2.2, 1, '#fff9e6');
      if (star) {
        ctx.fillStyle = '#fff6c2';
        ctx.beginPath();
        ctx.moveTo(iris, top + 3);
        ctx.lineTo(iris + 1.6, top + 6.5);
        ctx.lineTo(iris + 4.5, top + 7.5);
        ctx.lineTo(iris + 1.6, top + 8.5);
        ctx.lineTo(iris, top + 12);
        ctx.lineTo(iris - 1.6, top + 8.5);
        ctx.lineTo(iris - 4.5, top + 7.5);
        ctx.lineTo(iris - 1.6, top + 6.5);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (lid) {
      ctx.fillStyle = '#e7af84';
      ctx.fillRect(x - w - 2, top - 8, w * 2 + 4, 12);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(x - w - 1, top + 1 - slant);
    ctx.quadraticCurveTo(x - 1, top - 8, x + w + 1, top - 1 + slant);
    ctx.strokeStyle = ink;
    ctx.lineWidth = lash;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (styleId === 'f_cat' || styleId === 'f_lash') {
      ctx.beginPath();
      ctx.moveTo(x + dir * (w + 0.5), top + (dir > 0 ? slant : -slant));
      ctx.lineTo(x + dir * (w + 4.5), top - 3.5);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
    if (styleId === 'm_tired' || styleId === 'm_sleepy') {
      ctx.beginPath();
      ctx.moveTo(x - 5, bottom + 2.2);
      ctx.quadraticCurveTo(x, bottom + 3.8, x + 5, bottom + 2.2);
      ctx.strokeStyle = '#9a654b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
}

function drawCustomBrows(styleId, eyes, center, side, profile, fierce, tired, ink) {
  if (styleId === 'mono' && !profile) {
    ctx.save();
    ctx.translate(center, 42);
    ctx.rotate(fierce ? 0.08 : 0);
    drawRoundRect(-22, -2.5, 44, 5, 2, ink);
    ctx.restore();
    return;
  }
  for (const sign of eyes) {
    const dir = sign || -side || 1;
    ctx.save();
    ctx.translate(center + sign * (14 - Math.abs(side) * 6), styleId === 'raised' ? 38.5 : 42);
    let ang = dir * (fierce ? -0.4 : tired ? 0.38 : 0);
    let bw = profile ? 12 : 16;
    let bh = 4;
    if (styleId === 'thick') bh = 6;
    else if (styleId === 'thin') bh = 2.2;
    else if (styleId === 'bushy') {
      bw += 2;
      bh = 6.5;
    } else if (styleId === 'short' || styleId === 'stub') bw = 9;
    else if (styleId === 'angry' || styleId === 'sharp') ang += -0.35 * dir;
    else if (styleId === 'sad' || styleId === 'worried') ang += 0.34 * dir;
    else if (styleId === 'straight') ang = 0;

    ctx.rotate(ang);
    if (styleId === 'arched' || styleId === 'curved') {
      ctx.strokeStyle = ink;
      ctx.lineWidth = styleId === 'arched' ? 3.2 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bw / 2, 1.5);
      ctx.quadraticCurveTo(0, -4.5, bw / 2, 1.5);
      ctx.stroke();
    } else if (styleId === 'slit') {
      drawRoundRect(-bw / 2, -bh / 2, bw * 0.56, bh, 2, ink);
      drawRoundRect(bw * 0.22, -bh / 2, bw * 0.28, bh, 2, ink);
    } else {
      drawRoundRect(-bw / 2, -bh / 2, bw, bh, 2, ink);
    }
    ctx.restore();
  }
}

function drawCustomMouth(styleId, x, state, open, ink) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (state === 'low health' || state === 'hurt') {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 6, 72);
    ctx.quadraticCurveTo(x, 66, x + 6, 72);
    ctx.stroke();
    return;
  }
  if (styleId === 'nekomimi') {
    // Classic anime :3 / ω cat mouth
    ctx.strokeStyle = '#57322a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - 6, 68.5);
    ctx.quadraticCurveTo(x - 3, 73.5, x, 69);
    ctx.quadraticCurveTo(x + 3, 73.5, x + 6, 68.5);
    ctx.stroke();
    return;
  }
  if (open) {
    drawRoundRect(x - 4, 68, 8, 4, 2, ink);
    return;
  }
  ctx.strokeStyle = '#57322a';
  ctx.lineWidth = 1.9;
  switch (styleId) {
    case 'm_grin':
    case 'f_grin':
    case 'f_happy':
    case 'f_smile':
      ctx.beginPath();
      ctx.moveTo(x - 6, 69);
      ctx.quadraticCurveTo(x, styleId === 'f_happy' ? 75.5 : 73.5, x + 6, 69);
      ctx.stroke();
      break;
    case 'm_smirk':
    case 'f_smirk':
    case 'm_wry':
    case 'm_crooked':
      ctx.beginPath();
      ctx.moveTo(x - 5, 70.5);
      ctx.quadraticCurveTo(x + 1, 71.5, x + 6, 67.5);
      ctx.stroke();
      break;
    case 'm_frown':
    case 'f_frown':
    case 'm_scowl':
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 72);
      ctx.quadraticCurveTo(x, styleId === 'm_scowl' ? 67 : 68.5, x + 5.5, 72);
      ctx.stroke();
      break;
    case 'm_line':
    case 'm_clench':
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 70);
      ctx.lineTo(x + 5.5, 70);
      ctx.stroke();
      if (styleId === 'm_clench') {
        ctx.beginPath();
        ctx.moveTo(x - 3, 68.5);
        ctx.lineTo(x - 3, 71.5);
        ctx.moveTo(x + 3, 68.5);
        ctx.lineTo(x + 3, 71.5);
        ctx.stroke();
      }
      break;
    case 'm_open_grin':
    case 'f_giggle':
      ctx.fillStyle = '#5a2422';
      ctx.beginPath();
      ctx.moveTo(x - 6, 68);
      ctx.lineTo(x + 6, 68);
      ctx.quadraticCurveTo(x, 75, x - 6, 68);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    case 'm_fang':
    case 'f_fang':
      ctx.beginPath();
      ctx.moveTo(x - 5, 69.5);
      ctx.quadraticCurveTo(x, 72.5, x + 5, 69);
      ctx.stroke();
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.moveTo(x + 2.5, 70);
      ctx.lineTo(x + 4, 73.5);
      ctx.lineTo(x + 5.2, 69.5);
      ctx.closePath();
      ctx.fill();
      break;
    case 'm_snarl':
      ctx.beginPath();
      ctx.moveTo(x - 6, 72);
      ctx.lineTo(x - 2, 68.5);
      ctx.lineTo(x + 2, 71.5);
      ctx.lineTo(x + 6, 69);
      ctx.stroke();
      break;
    case 'm_pursed':
    case 'f_pout':
      ctx.beginPath();
      ctx.moveTo(x - 3.5, 70.5);
      ctx.quadraticCurveTo(x, 68.5, x + 3.5, 70.5);
      ctx.stroke();
      break;
    case 'm_shout':
    case 'm_yawn':
      drawRoundRect(x - 4.5, 67.5, 9, styleId === 'm_shout' ? 6.5 : 7.5, 3, '#4c1e1d');
      break;
    case 'f_oh':
    case 'f_parted':
      ctx.fillStyle = '#5a2422';
      ctx.beginPath();
      ctx.ellipse(x, 70.2, styleId === 'f_oh' ? 3.2 : 3.8, styleId === 'f_oh' ? 3.6 : 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'f_shy':
    case 'f_tiny':
      ctx.beginPath();
      ctx.moveTo(x - 2.8, 70);
      ctx.quadraticCurveTo(x, 71.8, x + 2.8, 69.8);
      ctx.stroke();
      break;
    case 'f_kiss':
      ctx.beginPath();
      ctx.moveTo(x - 2.5, 69);
      ctx.lineTo(x + 1.5, 70);
      ctx.lineTo(x - 2.5, 71);
      ctx.stroke();
      break;
    case 'f_wavy':
      ctx.beginPath();
      ctx.moveTo(x - 5.5, 70);
      ctx.quadraticCurveTo(x - 2.8, 67.8, x, 70);
      ctx.quadraticCurveTo(x + 2.8, 72.2, x + 5.5, 70);
      ctx.stroke();
      break;
    default:
      ctx.beginPath();
      ctx.moveTo(x - 4, 70);
      ctx.quadraticCurveTo(x, 72, x + 4, 69);
      ctx.stroke();
      break;
  }
}

function drawBlemish(id, i, center, side, profile) {
  if (!id || id === 'none' || i > 4) return;
  ctx.save();
  ctx.lineCap = 'round';
  const lx = center - (profile ? 12 : 13);
  const rx = center + (profile ? 4 : 13);
  if (id === 'scar_eye_l' || id === 'scar_eye_r') {
    const x = id === 'scar_eye_l' ? lx : rx;
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x - 2, 42);
    ctx.lineTo(x + 2.5, 66);
    ctx.stroke();
  } else if (id === 'scar_cheek_l' || id === 'scar_cheek_r') {
    const x = id === 'scar_cheek_l' ? lx : rx;
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x - 5, 60);
    ctx.lineTo(x + 5, 65);
    ctx.stroke();
  } else if (id === 'scar_cross') {
    const x = rx - 2;
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 4.5, 59);
    ctx.lineTo(x + 4.5, 65);
    ctx.moveTo(x + 4.5, 59);
    ctx.lineTo(x - 4.5, 65);
    ctx.stroke();
  } else if (id === 'scar_nose') {
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(center + side * 4 - 5, 61);
    ctx.lineTo(center + side * 4 + 5, 60);
    ctx.stroke();
  } else if (id === 'scar_lip') {
    ctx.strokeStyle = '#9a4f44';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(center + side * 4 + 3, 66);
    ctx.lineTo(center + side * 4 + 3, 74);
    ctx.stroke();
  } else if (id === 'freckles') {
    ctx.fillStyle = '#a36548';
    for (const [dx, dy] of [
      [-12, 62],
      [-9, 64],
      [-14, 65],
      [9, 62],
      [12, 64],
      [14, 65],
    ]) {
      ctx.beginPath();
      ctx.arc(center + dx * (profile ? 0.5 : 1), dy, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'mole_eye_l' || id === 'mole_eye_r') {
    ctx.fillStyle = '#3a221c';
    ctx.beginPath();
    ctx.arc(id === 'mole_eye_l' ? lx : rx, 63.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'mole_lip') {
    ctx.fillStyle = '#3a221c';
    ctx.beginPath();
    ctx.arc(center + side * 4 + 5, 72.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'blush_lines') {
    ctx.strokeStyle = 'rgba(218, 92, 102, 0.72)';
    ctx.lineWidth = 1.5;
    for (const base of profile ? [center + 2] : [lx, rx]) {
      for (const dx of [-3.5, 0, 3.5]) {
        ctx.beginPath();
        ctx.moveTo(base + dx, 63);
        ctx.lineTo(base + dx - 1.5, 66.5);
        ctx.stroke();
      }
    }
  } else if (id === 'birthmark_cheek') {
    ctx.fillStyle = 'rgba(130, 62, 66, 0.45)';
    ctx.beginPath();
    ctx.ellipse(lx + 1, 64, 5, 3.5, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'bruise_cheek') {
    ctx.fillStyle = 'rgba(92, 58, 98, 0.42)';
    ctx.beginPath();
    ctx.ellipse(rx, 63, 5.5, 3.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'crack_paint') {
    ctx.strokeStyle = '#352725';
    ctx.lineWidth = 2.2;
    for (const base of profile ? [center - 2] : [lx, rx]) {
      ctx.beginPath();
      ctx.moveTo(base - 4, 62);
      ctx.lineTo(base + 4, 64);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFaceAcc(ids, i, center, side, profile, ink) {
  if (!ids.length || i > 4) return;
  const lx = center - (profile ? 11 : 13);
  const rx = center + (profile ? 4 : 13);
  const earX = profile ? 59 : 64 - side * 28;
  const mx = center + side * (profile ? 3 : 5);
  ctx.save();
  for (const id of ids) {
    if (id === 'earring_hoop') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(earX, 62, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'earring_stud') {
      ctx.fillStyle = '#e8f0ff';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(earX, 58, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'earring_drop') {
      ctx.fillStyle = '#7ad4e6';
      ctx.strokeStyle = '#d4a353';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(earX, 60);
      ctx.lineTo(earX + 2.8, 65.5);
      ctx.lineTo(earX, 69);
      ctx.lineTo(earX - 2.8, 65.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === 'ear_cuff') {
      ctx.strokeStyle = '#d8dce3';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(earX, 52, 4.2, -0.8, 1.3);
      ctx.stroke();
    } else if (id === 'nose_ring') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mx + 2, 65.5, 2.4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'nose_stud') {
      ctx.fillStyle = '#e8f0ff';
      ctx.beginPath();
      ctx.arc(mx + 2.5, 64, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === 'lip_ring') {
      ctx.strokeStyle = '#d8dce3';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(mx - 3, 72.2, 2.2, 0, Math.PI * 2);
      ctx.stroke();
    } else if (id === 'monocle') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 2.0;
      ctx.fillStyle = 'rgba(180,225,255,0.28)';
      ctx.beginPath();
      ctx.arc(rx, 55, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx + 8.5, 57);
      ctx.quadraticCurveTo(rx + 12, 70, rx + 7, 82);
      ctx.stroke();
    } else if (id === 'glasses_round' || id === 'glasses_rect') {
      ctx.strokeStyle = '#2d2522';
      ctx.lineWidth = 2.0;
      ctx.fillStyle = 'rgba(200,235,255,0.22)';
      for (const ex of profile ? [rx] : [lx, rx]) {
        if (id === 'glasses_round') {
          ctx.beginPath();
          ctx.arc(ex, 55, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.rect(ex - 8.5, 48.5, 17, 13);
          ctx.fill();
          ctx.stroke();
        }
      }
      if (!profile) {
        ctx.beginPath();
        ctx.moveTo(lx + 8.5, 54);
        ctx.lineTo(rx - 8.5, 54);
        ctx.stroke();
      }
    } else if (id === 'eyepatch_l' || id === 'eyepatch_r') {
      const ex = id === 'eyepatch_l' ? lx : rx;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ex - 16, 44);
      ctx.lineTo(ex + 16, 54);
      ctx.stroke();
      ctx.fillStyle = '#2c2220';
      ctx.beginPath();
      ctx.ellipse(ex, 55, 9, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === 'bandage_nose') {
      drawRoundRect(center + side * 3 - 8, 59, 16, 5.5, 2, '#f0e2c8');
      ctx.strokeStyle = '#b59d78';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(center + side * 3 - 8, 59, 16, 5.5);
    } else if (id === 'bandage_cheek') {
      ctx.save();
      ctx.translate(rx, 65);
      ctx.rotate(-0.2);
      drawRoundRect(-6.5, -2.5, 13, 5, 1.5, '#f0e2c8');
      ctx.strokeStyle = '#b59d78';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-6.5, -2.5, 13, 5);
      ctx.restore();
    } else if (id === 'hairpin_cross') {
      ctx.strokeStyle = '#e6be6a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(center + 14, 34);
      ctx.lineTo(center + 24, 42);
      ctx.moveTo(center + 23, 35);
      ctx.lineTo(center + 15, 41);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Intercardinal isometric facing quadrant: the body/head prism is viewed diagonally (45 deg), so its 4 faces point
// down-right ('se', +x), down-left ('sw', +y), up-right ('ne', -y) and up-left ('nw', -x) on screen.
function hairView(face) {
  const fx = Math.cos(face) - Math.sin(face), // screen x of the facing direction (iso)
    fy = Math.cos(face) + Math.sin(face); // screen y
  if (fy >= -1e-9) return fx >= -1e-9 ? 'se' : 'sw';
  return fx >= -1e-9 ? 'ne' : 'nw';
}

function hairPath(part, cx, top, u, mirror, skewY = 0, shiftX = 0) {
  ctx.beginPath();
  part.p.forEach(([x, y], i) => {
    const lx = x + shiftX;
    const px = cx + (mirror ? -lx : lx) * u,
      py = top + (y + lx * skewY) * u;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
}
function drawHairParts(parts, cx, top, u, mirror, col, skewY = 0, shiftX = 0) {
  if (!parts) return;
  for (const part of parts) {
    hairPath(part, cx, top, u, mirror, skewY, shiftX);
    if (part.line) {
      ctx.strokeStyle = shade(col, 0.55);
      ctx.lineWidth = Math.max(1.5, u * 0.12);
      ctx.stroke();
      continue;
    }
    ctx.closePath();
    ctx.fillStyle = part.tie ? shade(col, 0.65) : col;
    ctx.fill();
    if (!part.tie) {
      // Clip the hard shadow and highlight planes to each authored lock.
      ctx.save();
      ctx.clip();
      ctx.translate(cx, top);
      ctx.scale(mirror ? -u : u, u);
      ctx.fillStyle = 'rgba(24,10,15,.58)';
      ctx.beginPath();
      ctx.moveTo(-2, 0.55);
      ctx.lineTo(-0.55, 0.38);
      ctx.lineTo(0.13, 0.67);
      ctx.lineTo(0.65, 0.24);
      ctx.lineTo(2, -0.15);
      ctx.lineTo(2, 4);
      ctx.lineTo(-2, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,207,147,.33)';
      ctx.beginPath();
      ctx.moveTo(-1.95, 0.31);
      ctx.lineTo(-0.45, -0.44);
      ctx.lineTo(0.4, -0.45);
      ctx.lineTo(0.98, -0.32);
      ctx.lineTo(0.12, -0.16);
      ctx.lineTo(-0.52, -0.15);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      hairPath(part, cx, top, u, mirror, skewY, shiftX);
      ctx.closePath();
    }
    ctx.strokeStyle = '#231410';
    ctx.lineWidth = Math.max(1.5, u * (part.tie ? 0.07 : 0.115));
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.lineWidth = 1;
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
    if (m.stride < strideBefore) m.leftStep = !m.leftStep;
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
