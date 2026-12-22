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
  ],
};

function animeRearShape(rear, view, top) {
  const profile = view === 'side';
  const pair = view !== 'side';
  const at = profile ? -0.83 : rear === 'buns' ? 1.11 : 0.96;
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
  if (rear === 'twin' || rear === 'buns') {
    const length = rear === 'twin' ? tail : bun;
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
  if (rear === 'tail' || rear === 'side' || rear === 'low' || rear === 'half') {
    const origin = rear === 'side' ? at : profile ? -0.75 : 0.19;
    const fall = rear === 'low' ? 0.62 : rear === 'half' ? 0.28 : 0;
    return [
      shape(
        (profile ? mirrored(tail) : tail).map(([x, y]) => [x, y + fall]),
        origin
      ),
      ribbon(origin, 0.12 + fall),
    ];
  }
  if (rear === 'braid') {
    const origin = profile ? -0.85 : 0.85;
    const links = [0, 1, 2, 3, 4].map(n => {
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
        origin
      );
    });
    return [...links, ribbon(origin, 2.66)];
  }
  const length = { short: 1.22, bob: 1.62, long: 3.12, feather: 1.88 }[rear];
  const right = profile ? 0.6 : 1.15;
  return [
    {
      p: [
        [-1.24, 0.1],
        [-0.76, top],
        [0.47, top],
        [right, 0.15],
        [right + 0.16, length - 0.4],
        [right - 0.2, length],
        [0.35, length - 0.19],
        [-0.28, length],
        [-1.09, length - 0.14],
        [-1.32, length - 0.63],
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
