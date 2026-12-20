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
};
const HAIR_COLOR_IDS = Object.keys(HAIR_COLORS);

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
            [-1.9, 0.4],
            [-2.0, 2.4],
            [-1.6, 3.1],
            [-1.3, 2.3],
            [-1.35, 0.9],
          ],
        },
        {
          p: [
            [1.0, 0.1],
            [1.9, 0.4],
            [2.0, 2.4],
            [1.6, 3.1],
            [1.3, 2.3],
            [1.35, 0.9],
          ],
        },
      ],
      side: [
        {
          p: [
            [-0.7, 0.0],
            [-1.6, 0.3],
            [-1.9, 1.8],
            [-1.6, 2.9],
            [-1.2, 2.2],
            [-1.15, 0.9],
          ],
        },
      ],
      back: [
        {
          p: [
            [-1.0, 0.1],
            [-1.9, 0.4],
            [-2.0, 2.4],
            [-1.6, 3.1],
            [-1.3, 2.3],
            [-1.35, 0.9],
          ],
        },
        {
          p: [
            [1.0, 0.1],
            [1.9, 0.4],
            [2.0, 2.4],
            [1.6, 3.1],
            [1.3, 2.3],
            [1.35, 0.9],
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
              [-0.6, 0.35],
              [0, 0.45],
              [0.6, 0.35],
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
            [1.3, 1.45],
            [0.95, 1.25],
            [0.85, 0.45],
            [-0.85, 0.45],
            [-0.95, 1.25],
          ],
        },
        // ahoge: one standing cowlick
        {
          p: [
            [-0.1, -0.35],
            [-0.25, -0.9],
            [0.15, -1.35],
            [0.55, -1.2],
            [0.2, -1.05],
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
            [0.6, 0.4],
            [0.5, 1.2],
            [0.1, 1.35],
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
            [0.15, -1.35],
            [0.55, -1.2],
            [0.2, -1.05],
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
const HAIR_IDS = Object.keys(HAIR_STYLES);
const hairIdsFor = group => HAIR_IDS.filter(id => group === 'all' || HAIR_STYLES[id].group === group);
// Which styles a gender offers: Female / Male get their own five, Unspecified and Nonbinary get all ten.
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
    ctx.fillStyle = part.tie ? shade(col, 0.5) : col;
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = Math.max(1.5, u * 0.14);
    ctx.lineJoin = 'miter';
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}
// layer: 'behind' (before the body) or 'front' (after the head). Helmets, if one is ever equipped in a head slot,
// hide the hair. Uses 3/4 intercardinal views (se/sw front-diagonal, ne/nw back-diagonal) aligned to the iso head prism.
function drawHair(o, h, layer) {
  if (o.team !== 'party' || (o.eq && o.eq.head)) return;
  const style = HAIR_STYLES[hairOf(o)],
    view = hairView(o.face),
    back = view === 'ne' || view === 'nw',
    key = back ? 'back' : 'side',
    mirror = view === 'sw' || view === 'nw',
    // Tilt the hairline along the isometric prism face (-0.18 lifts the front-facing cheek along the SE/SW face slope)
    skewY = back ? 0.16 : -0.18,
    shiftX = back ? -0.1 : 0.04;
  // seen from behind (ne/nw), the back of the head faces the camera, so long hair and tails are drawn over the body
  let parts;
  if (layer === 'behind') parts = back ? null : style.behind && style.behind[key];
  else parts = back && style.behind ? [...style.behind[key], ...style.parts[key]] : style.parts[key];
  if (!parts) return;
  const s = toScreen(o.x, o.y),
    u = o.r * 0.5 * 2 * HW, // head half-width in px: the head spans r*0.5 tiles each way, 2*HW px per tile across
    top = s.y - h - 10 * ZS;
  drawHairParts(parts, s.x, top, u, mirror, o.flash > 0 || o.hurtT > 0 ? '#ffffff' : hairColorOf(o), skewY, shiftX);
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
